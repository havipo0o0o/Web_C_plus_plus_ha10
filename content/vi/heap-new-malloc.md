# Heap, malloc và new
@hook `new` không chỉ là xin bộ nhớ: nó xin bộ nhớ rồi chạy constructor. Biết allocator làm gì phía sau giúp bạn giải thích được vì sao cấp phát chậm, vì sao RAM không giảm sau khi `free`, và vì sao trộn `new` với `free` là lỗi.

## 1. Định nghĩa và cách hoạt động

- **Heap** (chuẩn C++ gọi là *free store*): vùng nhớ cho object có thời gian sống do bạn quyết định.
- `malloc(n)`: xin `n` byte thô, trả `void*`, không khởi tạo gì. Lỗi thì trả `nullptr`.
- `new T(args)`: gọi `operator new` để xin bộ nhớ, rồi chạy constructor của `T`. Lỗi thì ném `std::bad_alloc`.
- `delete p`: chạy destructor, rồi gọi `operator delete` để trả bộ nhớ.

```cpp run
#include <cstdlib>
#include <iostream>
#include <new>

struct Noisy {
    int id;
    Noisy(int i) : id(i) { std::cout << "ctor " << id << "\n"; }
    ~Noisy() { std::cout << "dtor " << id << "\n"; }
};

int main() {
    Noisy* a = new Noisy(1);                  // xin bộ nhớ + constructor
    delete a;                                 // destructor + trả bộ nhớ

    void* raw = std::malloc(sizeof(Noisy));   // chỉ là byte, chưa có object
    Noisy* b = new (raw) Noisy(2);            // placement new: chỉ constructor
    b->~Noisy();                              // phải tự gọi destructor
    std::free(raw);
}
```
```output
ctor 1
dtor 1
ctor 2
dtor 2
```

### Bên dưới: allocator quản lý các khối

`malloc` là code trong thư viện C, chạy ở user space. Nó giữ danh sách các khối trống và chỉ gọi hệ điều hành khi hết chỗ.

```diagram heap-blocks
1. Allocator có một vùng lớn, xin từ hệ điều hành.
2. Ba lần `malloc(32)`. Mỗi khối có thêm một **header** nhỏ, nhờ đó `free(p)` biết kích thước mà không cần bạn đưa vào.
3. `free(B)`. Khối B vào **free list**. RAM chưa trả về hệ điều hành.
4. Xin 48 byte. Tổng chỗ trống thừa sức, nhưng lỗ của B chỉ 32 nên D phải nằm chỗ khác. Đó là **phân mảnh ngoài**.
5. `free(C)`. Hai khối trống nằm cạnh nhau được **gộp lại**, giờ vừa cho yêu cầu 64 byte.
```

Trên glibc:

- Khối nhỏ được giữ trong cache riêng của mỗi thread (tcache), nên lấy lại rất nhanh và không cần khóa.
- Hết chỗ thì xin thêm bằng `brk` (nới heap) hoặc `mmap` (vùng riêng, mặc định cho khối từ khoảng 128 KB).
- Bộ nhớ `mmap` được trả về hệ điều hành ngay khi `free`. Khối nhỏ thì thường được giữ lại để dùng tiếp.

```cpp run varies
#include <cstdlib>
#include <iostream>
#include <malloc.h>

int main() {
    for (size_t n : {1, 24, 25, 100}) {
        void* p = std::malloc(n);
        std::cout << n << " -> " << malloc_usable_size(p) << "\n";   // chỉ có trên glibc
        std::free(p);
    }
}
```
```output
1 -> 24
24 -> 24
25 -> 40
100 -> 104
```

Xin 1 byte vẫn tốn ít nhất 32 byte thật (24 dùng được, 8 cho header). Đó là **phân mảnh trong**, và là lý do nhiều khối nhỏ xíu rất tốn bộ nhớ.

## 2. Cách dùng và lưu ý

Trong C++ hiện đại, bạn gần như không cần viết `new` hay `delete`:

- Nhiều phần tử: `std::vector`.
- Một object có chủ duy nhất: `std::make_unique<T>()`.
- Nhiều chủ: `std::make_shared<T>()`.

`malloc` còn dùng khi làm việc với thư viện C, hoặc khi tự viết allocator.

### Lỗi 1: trộn các cặp

```cpp bad run asan expect=AddressSanitizer
#include <string>

int main() {
    std::string* a = new std::string[3];
    delete a;                       // phải là delete[] a
}
```

| Tạo bằng | Hủy bằng |
|---|---|
| `new T` | `delete` |
| `new T[n]` | `delete[]` |
| `malloc`, `calloc`, `realloc` | `free` |
| placement new | gọi `p->~T()`, bộ nhớ trả riêng |

Sai cặp là UB. `new[]` thường lưu số phần tử ngay trước mảng để `delete[]` biết gọi bao nhiêu destructor; `delete` thường không biết điều đó.

### Lỗi 2: `realloc` hoặc `memcpy` trên object C++

`realloc` chép byte thô và không gọi constructor. Với `std::string` hay class có con trỏ tự trỏ vào mình thì object bị hỏng.

### Lỗi 3: mất con trỏ khi `realloc` thất bại

`p = realloc(p, n)`: nếu trả `nullptr` thì khối cũ vẫn còn, nhưng bạn đã mất địa chỉ nên bị leak. Gán vào biến tạm trước.

### Lỗi 4: quên rằng `new int` chưa khởi tạo

`new int` cho giá trị rác, `new int()` cho 0. Tương tự với `new int[n]` và `new int[n]()`.

## 3. So sánh

| | `malloc` / `free` | `new` / `delete` |
|---|---|---|
| Là gì | hàm thư viện | toán tử của ngôn ngữ |
| Constructor, destructor | không gọi | có gọi |
| Kiểu trả về | `void*`, phải ép kiểu | `T*` đúng kiểu |
| Kích thước | tự tính | compiler tính |
| Khi hết bộ nhớ | trả `nullptr` | ném `std::bad_alloc` |
| Đổi kích thước | `realloc` | không có |
| Tùy biến | thay cả allocator | nạp chồng `operator new` |

| | `malloc` | `calloc` | `realloc` |
|---|---|---|---|
| Tham số | số byte | số phần tử, kích thước | con trỏ cũ, kích thước mới |
| Giá trị ban đầu | rác | toàn 0 | giữ phần cũ, phần mới là rác |
| Ghi chú | | kiểm tra tràn phép nhân | có thể dời sang chỗ khác |

## 4. Câu hỏi phỏng vấn

### [hp-new-malloc] [fresher] new khác malloc thế nào?
@short
malloc là hàm thư viện, chỉ xin byte thô, trả về void* và trả null khi lỗi. new là toán tử của C++: nó xin bộ nhớ rồi chạy constructor, trả về đúng kiểu, và ném bad_alloc khi lỗi. Tương ứng, delete chạy destructor còn free thì không. Không được trộn hai cặp này.
@detail
`new` thường được cài trên `malloc`, nên về tốc độ gần như nhau, chỉ thêm chi phí constructor.

Muốn `new` trả null thay vì ném, dùng `new (std::nothrow) T`.
@follow Dùng malloc cho std::string rồi gán luôn thì sao? :: UB. Chưa có object string nào ở đó vì constructor chưa chạy; toán tử gán sẽ đọc các con trỏ rác bên trong.
@trap Chỉ nói "new là của C++, malloc là của C".
@key
- new gọi constructor
- đúng kiểu và void*
- bad_alloc và nullptr
- không trộn delete với free

### [hp-delete-array] [fresher] delete khác delete[] thế nào?
@short
delete dùng cho một object, delete[] dùng cho mảng tạo bằng new[]. delete[] gọi destructor cho mọi phần tử rồi mới trả bộ nhớ. Dùng sai là hành vi không xác định, kể cả với mảng int. Trong thực tế em dùng vector để khỏi phải nhớ.
@detail
Với class có destructor, compiler thường cất số phần tử ngay trước mảng. `delete[]` đọc số đó và lùi con trỏ về đầu khối thật. `delete` thì trả sai địa chỉ cho allocator.
@follow Mảng int không có destructor thì dùng delete có sao không? :: Vẫn là UB theo chuẩn. Trên thực tế thường không thấy lỗi, nhưng ASan báo và không có gì đảm bảo.
@trap Nói "delete chỉ xóa phần tử đầu, còn lại bị leak". Hậu quả thật có thể là hỏng heap.
@key
- new đi với delete, new[] với delete[]
- delete[] gọi mọi destructor
- sai cặp là UB
- ưu tiên vector

### [hp-free-size] [junior] free(p) biết khối lớn bao nhiêu bằng cách nào?
@short
Allocator tự lưu thông tin đó. Trong glibc, mỗi khối có một header nhỏ nằm ngay trước địa chỉ trả về, ghi kích thước và trạng thái. free lùi lại đọc header. Vì vậy ghi tràn khối bên cạnh sẽ làm hỏng header, và chương trình có thể chết ở một lần free chẳng liên quan.
@detail
Allocator khác làm cách khác: jemalloc và tcmalloc chia trang theo cỡ khối, nên tra cỡ từ địa chỉ trang mà không cần header cho từng khối.
@follow Vì sao lỗi tràn heap khó tìm? :: Vì nơi chương trình chết khác nơi ghi sai. AddressSanitizer đặt vùng cấm quanh mỗi khối, nên báo đúng ngay lúc ghi.
@trap Nói "free tự dò tới ký tự kết thúc".
@key
- allocator lưu kích thước
- header ngay trước khối (glibc)
- ghi tràn làm hỏng header

### [hp-free-os] [junior] Gọi free xong RAM có trả về hệ điều hành không?
@short
Thường là không ngay. Khối nhỏ được allocator giữ lại để dùng cho lần sau, nên bộ nhớ hiển thị trong top không giảm. Khối lớn cấp bằng mmap thì được trả ngay. Vì vậy RAM không giảm sau khi free chưa chắc là leak.
@detail
Muốn phân biệt: lặp lại cùng một công việc nhiều lần. Leak thì tăng mãi, còn allocator giữ lại thì tăng rồi đứng yên.

`malloc_trim(0)` của glibc yêu cầu trả bớt phần trống.
@follow Vì sao allocator không trả luôn? :: Vì gọi hệ điều hành đắt, và lần cấp phát sau lại phải xin lại, rồi chịu page fault khi chạm vào trang mới.
@trap Kết luận ngay là leak chỉ vì RSS không giảm.
@key
- allocator giữ khối nhỏ để dùng lại
- khối lớn dùng mmap, trả ngay
- không giảm RAM chưa chắc là leak

### [hp-fragment] [middle] Phân mảnh bộ nhớ là gì? Giảm bằng cách nào?
@short
Phân mảnh ngoài là khi tổng chỗ trống đủ nhưng bị chia thành nhiều lỗ nhỏ, không lỗ nào vừa yêu cầu. Phân mảnh trong là phần thừa bên trong khối do làm tròn kích thước và header. Em giảm bằng cách cấp phát ít lần hơn, reserve trước, dùng pool cho object cùng cỡ, và tránh trộn object sống lâu với object sống ngắn.
@detail
Dịch vụ chạy nhiều tháng dễ gặp nhất: mẫu cấp phát trộn nhiều cỡ và nhiều thời gian sống.

Hệ thống nhúng thường cấm cấp phát động sau khi khởi động vì lý do này.
@follow Allocator hiện đại chống phân mảnh thế nào? :: Chia theo lớp kích thước, mỗi lớp có vùng riêng, và gộp các khối trống liền kề.
@trap Chỉ định nghĩa mà không nêu được cách giảm.
@key
- phân mảnh ngoài và trong
- pool, reserve, gộp khối
- tách theo thời gian sống

### [hp-placement] [middle] Placement new là gì? Dùng ở đâu?
@short
Là dựng object vào vùng nhớ có sẵn, không cấp phát gì. Cú pháp là new (địa chỉ) T(tham số). Vùng nhớ phải đủ lớn và căn lề đúng, và mình phải tự gọi destructor. vector, optional và memory pool đều dùng nó để tách việc giữ bộ nhớ khỏi việc tạo object.
@detail
Nhờ vậy `vector::reserve(100)` có chỗ cho 100 phần tử mà chưa tạo phần tử nào.

Từ C++20 có `std::construct_at` và `std::destroy_at`, đọc rõ hơn.
@follow Dùng mảng char làm bộ đệm cần chú ý gì? :: Căn lề: viết `alignas(T) unsigned char buf[sizeof(T)];`.
@trap Gọi `delete` trên con trỏ từ placement new.
@key
- dựng trên bộ nhớ có sẵn
- tự gọi destructor
- đủ lớn và đúng căn lề
- vector, pool dùng nó

### [hp-cost] [senior] Vì sao cấp phát heap chậm? Làm gì khi nó là điểm nóng?
@short
Vì phải tìm khối, có thể tranh khóa giữa các thread, đôi khi gọi hệ điều hành, và object rải rác làm cache miss. Trước hết em đo bằng profiler. Sau đó giảm số lần cấp phát: reserve, dùng lại bộ đệm, trả object về pool, hoặc dùng arena rồi giải phóng một lần.
@detail
Trường hợp nhanh của tcache chỉ khoảng vài chục chu kỳ. Phần đắt hơn thường là cache miss khi dùng object, và page fault ở lần chạm đầu tiên.

`std::pmr::monotonic_buffer_resource` là arena có sẵn trong thư viện chuẩn.
@follow Arena có nhược điểm gì? :: Không giải phóng được từng object, nên chỉ hợp khi mọi thứ cùng hết đời, ví dụ theo từng request hoặc từng khung hình.
@trap Tự viết allocator trước khi đo.
@key
- tìm khối, khóa, system call, cache miss
- đo trước
- reserve, dùng lại, pool, arena

### [hp-oom] [senior] Chương trình nên xử lý hết bộ nhớ thế nào?
@short
new ném bad_alloc, nhưng trên Linux điều đó hiếm khi xảy ra với chương trình 64 bit, vì hệ điều hành cho xin nhiều hơn RAM thật. Khi thật sự hết, OOM killer sẽ dừng một tiến trình. Nên em tập trung giới hạn kích thước đầu vào và hàng đợi, chỉ bắt bad_alloc ở nơi xin một khối lớn theo dữ liệu người dùng.
@detail
Ở nơi bắt được, hãy từ chối đúng yêu cầu đó rồi tiếp tục phục vụ. Đừng cố ghi log bằng code lại cần cấp phát bộ nhớ.

Trên hệ thống nhúng hoặc khi tắt overcommit, `bad_alloc` là chuyện thật và phải có kế hoạch.
@follow Vì sao malloc 100 GB vẫn có thể thành công? :: Vì hệ điều hành chỉ cấp địa chỉ ảo. RAM thật được gán khi bạn chạm vào từng trang.
@trap Nói "bọc try/catch quanh mọi new".
@key
- bad_alloc
- overcommit và OOM killer
- giới hạn đầu vào
- chỉ bắt ở nơi xử lý được

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. `new` = xin bộ nhớ + constructor; `delete` = destructor + trả bộ nhớ.
2. Không trộn cặp: `delete`, `delete[]`, `free`.
3. `free` thường không trả RAM về hệ điều hành ngay.
4. Phân mảnh: đủ tổng chỗ trống nhưng không có khối liền đủ lớn.
5. Code hiện đại dùng `vector` và smart pointer, không viết `new` trần.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| allocate | A-lơ-kêyt | new allocates memory and runs the constructor. |
| allocator | A-lơ-kêy-tờ | The allocator keeps freed blocks for reuse. |
| fragmentation | f-rag-mần-TÊY-shừn | Mixed block sizes cause fragmentation. |
| placement new | PLÊYS-mần niu | Placement new constructs an object in existing memory. |
| undefined behavior | ăn-đi-FAIND bi-HÊY-vơ | Mixing new and free is undefined behavior. |

**Đọc thêm:** [new expression](https://en.cppreference.com/w/cpp/language/new) · [glibc malloc internals](https://sourceware.org/glibc/wiki/MallocInternals) · [C++ Core Guidelines: R.11](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#r11-avoid-calling-new-and-delete-explicitly)
