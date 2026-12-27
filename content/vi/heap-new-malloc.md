# Heap, malloc và new
@hook `new` không chỉ là xin bộ nhớ: nó xin bộ nhớ rồi chạy constructor. Biết allocator làm gì phía sau giúp bạn giải thích được vì sao cấp phát chậm, vì sao RAM không giảm sau khi `free`, và vì sao trộn `new` với `free` là lỗi.

## Tổng quan

Biến cục bộ mất đi khi hàm kết thúc, và kích thước phải biết từ trước. Nhiều lúc như vậy không đủ: đọc một file chưa biết dài bao nhiêu, hoặc tạo một object cho hàm khác dùng tiếp. Lúc đó bạn phải **xin bộ nhớ khi đang chạy**, từ vùng gọi là **heap**.

Có một ý mà cả bài xoay quanh. "Tạo một object trên heap" thật ra là **hai việc khác nhau**:

1. Xin một vùng **byte** đủ lớn.
2. **Dựng object** lên vùng byte đó, tức là chạy constructor.

`malloc` chỉ làm việc 1. `new` làm cả hai. Hầu hết câu hỏi phỏng vấn ở phần này là hỏi xem bạn có tách được hai việc đó ra không.

```map
malloc và free :: Xin và trả byte thô. Không biết gì về object.
new và delete :: Xin byte rồi chạy constructor; chạy destructor rồi trả byte.
new[] và delete[] :: Cho cả mảng, và vì sao không được viết thiếu ngoặc.
Allocator :: Bộ phận quản lý heap phía sau, và phân mảnh.
Placement new :: Chỉ dựng object lên vùng nhớ đã có sẵn.
```

## 1. malloc và free

### Là gì

Hai hàm của thư viện C. `malloc(n)` xin `n` **byte** và trả về địa chỉ đầu, kiểu `void*` ("địa chỉ của cái gì đó, tôi không biết"). `free(p)` trả lại.

`malloc` không biết bạn định để gì vào đó, nên nó **không khởi tạo gì cả**: bên trong là rác.

### Cách dùng

```cpp run
#include <cstdlib>
#include <iostream>

int main() {
    int n = 3;
    // tự tính số byte, tự ép kiểu
    int* a = static_cast<int*>(std::malloc(n * sizeof(int)));
    if (a == nullptr) return 1;  // hết bộ nhớ thì trả về nullptr
    for (int i = 0; i < n; ++i) a[i] = i * 10;  // phải gán trước khi đọc

    // nới ra 5 số, giữ 3 số cũ
    int* b = static_cast<int*>(std::realloc(a, 5 * sizeof(int)));
    if (b == nullptr) { std::free(a); return 1; }
    b[3] = b[4] = 99;
    std::cout << b[0] << " " << b[2] << " " << b[4] << "\n";
    std::free(b);
}
```
```output
0 20 99
```

| | `malloc` | `calloc` | `realloc` |
|---|---|---|---|
| Tham số | số byte | số phần tử, kích thước mỗi phần tử | con trỏ cũ, số byte mới |
| Giá trị ban đầu | rác | toàn 0 | giữ phần cũ, phần thêm là rác |
| Ghi chú | | tự kiểm tra tràn khi nhân | có thể dời sang chỗ khác |

### Khi nào dùng

Khi làm việc với thư viện C, hoặc khi tự viết bộ quản lý bộ nhớ. Code C++ bình thường không cần.

### Lỗi hay gặp

**Mất con trỏ khi `realloc` thất bại.** Viết `p = realloc(p, n)`: nếu trả về `nullptr` thì khối cũ vẫn còn, nhưng bạn vừa ghi đè mất địa chỉ của nó, nên rò rỉ. Hãy gán vào biến khác trước như ví dụ trên.

**Dùng `malloc` hoặc `realloc` cho object C++.** Constructor không chạy. Một `std::string` chưa được dựng thì bên trong là rác, gán vào nó là UB. `realloc` còn chép byte thô sang chỗ mới, làm hỏng những object có con trỏ trỏ vào chính mình.

**`free` hai lần, hoặc `free` con trỏ không phải do `malloc` trả về.** Cả hai đều phá sổ sách của allocator. `free(nullptr)` thì không sao.

## 2. new và delete

### Là gì

Toán tử của C++, làm trọn cả hai việc:

- `new T(args)`: xin `sizeof(T)` byte, rồi chạy constructor. Trả về `T*` đúng kiểu.
- `delete p`: chạy destructor, rồi trả byte.

```diagram new-steps
1. `new Dog("Rex")` bắt đầu bằng việc gọi `operator new`: xin byte thô, chưa có object nào.
2. Rồi constructor chạy trên vùng byte đó. Bây giờ mới có một `Dog`.
3. `delete p`: destructor chạy trước, để object tự dọn những gì nó giữ.
4. Cuối cùng `operator delete` trả vùng byte về heap. `p` vẫn chứa địa chỉ cũ, nhưng không được dùng nữa.
```

### Cách dùng

```cpp run
#include <iostream>
#include <string>

struct Dog {
    std::string name;
    explicit Dog(std::string n) : name(std::move(n)) { std::cout << "ctor " << name << "\n"; }
    ~Dog() { std::cout << "dtor " << name << "\n"; }
};

int main() {
    Dog* p = new Dog("Rex");        // xin bộ nhớ + constructor
    std::cout << p->name << "\n";
    delete p;                       // destructor + trả bộ nhớ

    int* a = new int;               // chưa khởi tạo: rác
    int* b = new int();             // có ngoặc: bằng 0
    std::cout << *b << "\n";
    delete a;
    delete b;
}
```
```output
ctor Rex
Rex
dtor Rex
0
```

Trong code thật, hãy để `std::make_unique<Dog>("Rex")` gọi `new` và tự `delete` giúp bạn. Xem bài [Smart pointer](#/vi/l/smart-pointers).

### Bên dưới

`new` không phải là một hàm mà là cú pháp, compiler dịch ra thành hai bước. Phần xin bộ nhớ là một hàm thật, tên `operator new`, mặc định gọi `malloc` bên trong. Bạn có thể tự viết lại nó cho một class hoặc cho cả chương trình.

Nếu constructor ném exception, compiler tự trả lại vùng nhớ vừa xin, nên không rò rỉ. Destructor lúc đó **không** chạy, vì object chưa được dựng xong.

Hết bộ nhớ thì `new` ném `std::bad_alloc`, không trả về `nullptr`. Muốn nhận `nullptr` thì viết `new (std::nothrow) T`.

### Khi nào dùng

Gần như không bao giờ trực tiếp. Nhiều phần tử: `std::vector`. Một chủ: `std::make_unique`. Nhiều chủ: `std::make_shared`. Chỉ còn gặp `new` khi viết cấu trúc dữ liệu cấp thấp.

### Lỗi hay gặp

**Trộn `new` với `free`, hoặc `malloc` với `delete`.** `free` không chạy destructor, nên thứ mà object đang giữ bị rò rỉ. Và không ai hứa hai bên dùng chung sổ sách. Đây là UB.

**Kiểm tra `if (p == nullptr)` sau `new`.** Thừa, vì `new` không trả về null mà ném exception.

## 3. new[] và delete[]

### Là gì

`new T[n]` tạo mảng `n` object liền nhau, chạy constructor từng cái. `delete[] p` chạy destructor từng cái, theo thứ tự ngược lại, rồi trả bộ nhớ.

### Cách dùng

```cpp run
#include <iostream>

struct Item {
    Item()  { std::cout << "+"; }
    ~Item() { std::cout << "-"; }
};

int main() {
    Item* a = new Item[3];          // 3 constructor
    delete[] a;                     // 3 destructor
    std::cout << "\n";
}
```
```output
+++---
```

### Bên dưới

`delete[]` chỉ nhận một con trỏ. Làm sao nó biết phải gọi bao nhiêu destructor? Vì `new[]` đã ghi số đó lại:

```diagram array-cookie
1. `new Item[3]` xin nhiều hơn 3 phần tử một chút: 8 byte ở đầu để ghi con số 3. Con trỏ bạn nhận được trỏ tới **sau** con số đó.
2. `delete[] a` lùi lại 8 byte, đọc được số 3, chạy ba destructor rồi trả cả khối.
3. `delete a` không biết chuyện này: chỉ chạy một destructor, rồi trả một địa chỉ **sai**, lệch 8 byte so với địa chỉ thật.
```

Với kiểu không có destructor như `int`, compiler không cần ghi số phần tử. Vì vậy `new int[3]` rồi `delete` có khi chạy trót lọt, nhưng vẫn là UB.

### Khi nào dùng

Dùng `std::vector<T>`. Nó nhớ kích thước, tự lớn lên, tự dọn. Cần mảng kích thước cố định lúc chạy mà không muốn vector: `std::make_unique<T[]>(n)`.

### Lỗi hay gặp

**Thiếu cặp ngoặc vuông khi xóa:**

```cpp bad run asan expect=AddressSanitizer
#include <string>

int main() {
    std::string* a = new std::string[3];
    delete a;                       // phải là delete[] a
}
```

Nhớ theo cặp:

| Tạo bằng | Hủy bằng |
|---|---|
| `new T` | `delete` |
| `new T[n]` | `delete[]` |
| `malloc`, `calloc`, `realloc` | `free` |
| placement new | gọi `p->~T()`, bộ nhớ trả riêng |

## 4. Allocator

### Là gì

Bộ phận trong thư viện chuẩn **quản lý heap**: nhớ chỗ nào đang dùng, chỗ nào trống. Nó như người giữ kho: xin hệ điều hành những mảng lớn, rồi cắt nhỏ ra phát cho bạn. Hệ điều hành không biết gì về từng lần `malloc` của bạn.

### Bên dưới

```diagram heap-blocks
1. Allocator có một vùng lớn, xin từ hệ điều hành.
2. Ba lần `malloc(32)`. Mỗi khối có thêm một **header** nhỏ, nhờ đó `free(p)` biết kích thước mà không cần bạn đưa vào.
3. `free(B)`. Khối B vào **free list**. RAM chưa trả về hệ điều hành.
4. Xin 48 byte. Tổng chỗ trống thừa sức, nhưng lỗ của B chỉ 32 nên D phải nằm chỗ khác. Đó là **phân mảnh ngoài**.
5. `free(C)`. Hai khối trống nằm cạnh nhau được **gộp lại**, giờ vừa cho yêu cầu 64 byte.
```

Từ hình này trả lời được ba câu hỏi hay gặp:

**`free(p)` biết khối lớn bao nhiêu bằng cách nào?** Đọc header nằm ngay trước `p`.

**Vì sao RAM không giảm sau khi `free`?** Khối nhỏ được giữ lại trong free list để phát tiếp, không trả hệ điều hành. Trên Linux, khối lớn được xin riêng bằng `mmap` và trả về ngay khi `free`. Ngưỡng "lớn" mặc định là 128 KB, và glibc tự nâng nó lên khi chương trình hay xin rồi trả khối lớn.

**Vì sao cấp phát heap chậm?** Phải tìm khối vừa, cập nhật sổ sách, có khi phải khóa vì nhiều thread cùng xin, và đôi lúc phải gọi hệ điều hành. Allocator hiện đại giữ một kho nhỏ riêng cho mỗi thread nên phần lớn lần xin không cần khóa. Thêm một cái giá ẩn: các khối nằm rải rác nên CPU cache kém hiệu quả.

**Phân mảnh** có hai loại:

- **Phân mảnh ngoài**: tổng chỗ trống đủ, nhưng vụn thành nhiều lỗ nhỏ.
- **Phân mảnh trong**: khối được phát lớn hơn yêu cầu. Xem tận mắt:

```cpp run varies
#include <cstdlib>
#include <iostream>
#include <malloc.h>

int main() {
    for (std::size_t n : {1, 24, 25, 100}) {
        void* p = std::malloc(n);
        // chỉ có trên Linux
        std::cout << n << " -> " << malloc_usable_size(p) << "\n";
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

Xin 1 byte vẫn được 24 byte dùng được, cộng 8 byte header. Tức là một triệu số `int` cấp phát riêng lẻ tốn chừng 32 MB, thay vì 4 MB nếu nằm trong một `std::vector`.

### Khi nào dùng

Bình thường bạn không phải nghĩ tới allocator. Khi công cụ đo cho thấy cấp phát là điểm nóng, thử theo thứ tự:

1. Bớt số lần cấp phát: `reserve` trước cho vector, dùng lại buffer cũ, để object nhỏ trên stack.
2. Gom lại: một mảng lớn thay cho nhiều object rời.
3. **Pool**: giữ sẵn nhiều khối cùng kích thước, lấy và trả đều O(1).
4. **Arena**: cấp phát bằng cách tăng con trỏ, trả tất cả một lần khi xong việc.
5. Đổi cả allocator: jemalloc, tcmalloc, mimalloc.

### Lỗi hay gặp

**Kết luận bị rò rỉ chỉ vì RAM không giảm.** Có thể allocator đang giữ lại để dùng tiếp. Dùng LeakSanitizer hoặc heap profiler để biết chắc.

**Cấp phát trong đoạn code phải đúng thời hạn** như xử lý âm thanh, điều khiển thiết bị. Thời gian `malloc` không cố định. Hãy cấp phát hết từ lúc khởi động.

## 5. Placement new

### Là gì

`new (địa_chỉ) T(args)` chỉ làm **việc thứ hai**: chạy constructor trên vùng nhớ bạn đã có sẵn, không xin gì thêm. Đây là bằng chứng rõ nhất rằng cấp phát và dựng object là hai việc tách biệt.

### Cách dùng

```cpp run
#include <cstdlib>
#include <iostream>
#include <new>

struct Noisy {
    int id;
    explicit Noisy(int i) : id(i) { std::cout << "ctor " << id << "\n"; }
    ~Noisy() { std::cout << "dtor " << id << "\n"; }
};

int main() {
    // việc 1: chỉ là byte, chưa có object
    void* raw = std::malloc(sizeof(Noisy));
    Noisy* p = new (raw) Noisy(2);            // việc 2: dựng object lên đó
    std::cout << p->id << "\n";
    p->~Noisy();                              // làm ngược lại: tự gọi destructor
    std::free(raw);                           // rồi mới trả byte
}
```
```output
ctor 2
2
dtor 2
```

### Bên dưới

`std::vector` hoạt động nhờ cách này. Nó xin chỗ cho 8 phần tử nhưng mới chỉ có 3 object thật. `push_back` dựng object thứ tư bằng placement new lên chỗ trống kế tiếp. Nhờ vậy `reserve(8)` không tạo ra object nào.

### Khi nào dùng

Khi tự viết container, pool, hoặc để object vào vùng nhớ chia sẻ giữa các tiến trình. Ngoài ra hầu như không cần.

### Lỗi hay gặp

**Gọi `delete p`.** Sẽ trả một vùng nhớ không phải do `new` cấp. Phải gọi destructor bằng tay rồi trả vùng nhớ theo đúng cách đã xin.

**Vùng nhớ không đủ căn lề.** Địa chỉ phải chia hết cho `alignof(T)`. Mảng `char` bình thường không đảm bảo, hãy viết `alignas(T) std::byte buf[sizeof(T)];`. Xem bài [struct, union và alignment](#/vi/l/struct-alignment).

## 6. Kết hợp và so sánh

**`malloc` và `new` đặt cạnh nhau.** Đây là câu hỏi mở màn quen thuộc:

| | `malloc` / `free` | `new` / `delete` |
|---|---|---|
| Là gì | hàm thư viện | toán tử của ngôn ngữ |
| Việc 1: xin và trả byte | có | có |
| Việc 2: constructor, destructor | **không** | **có** |
| Kiểu trả về | `void*`, phải ép kiểu | `T*` đúng kiểu |
| Kích thước | tự tính | compiler tính |
| Khi hết bộ nhớ | trả `nullptr` | ném `std::bad_alloc` |
| Đổi kích thước | `realloc` | không có |
| Tùy biến | thay cả allocator | viết lại `operator new` |

**Ghép tất cả: một `vector` thu nhỏ.** Nó xin byte thô (phần 1), dựng object khi cần (phần 5), hủy từng cái rồi trả bộ nhớ (phần 2 và 3):

```cpp run
#include <iostream>
#include <new>
#include <string>
#include <utility>

template <class T>
class SmallBox {
    // chỗ cho 4 phần tử, chưa có object nào
    T* data = static_cast<T*>(::operator new(4 * sizeof(T)));
    int count = 0;
public:
    SmallBox() = default;
    SmallBox(const SmallBox&) = delete;
    SmallBox& operator=(const SmallBox&) = delete;
    bool add(T v) {
        if (count == 4) return false;
        new (data + count) T(std::move(v));  // dựng object lên ô kế tiếp
        ++count;
        return true;
    }
    const T& last() const { return data[count - 1]; }
    int size() const { return count; }
    ~SmallBox() {
        while (count > 0) data[--count].~T();  // hủy từng object, ngược thứ tự
        ::operator delete(data);                                 // rồi trả byte
    }
};

int main() {
    SmallBox<std::string> b;
    b.add("one");
    b.add("a string that is long enough to live on the heap");
    std::cout << b.size() << " " << b.last().size() << "\n";
}
```
```output
2 48
```

**Khi hết bộ nhớ thì làm gì?** Đa số chương trình không cứu được, nên cách hợp lý là để `std::bad_alloc` bay lên, ghi log rồi thoát gọn. Hai chỗ đáng xử lý riêng: yêu cầu lớn do người dùng đưa vào (từ chối yêu cầu đó, chương trình chạy tiếp), và hệ thống nhúng (cấp phát hết từ lúc khởi động). Trên Linux, `malloc` thường vẫn thành công dù RAM không đủ, rồi tiến trình bị hệ điều hành tắt khi thật sự chạm vào bộ nhớ.

## 7. Câu hỏi phỏng vấn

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

## 8. Trước khi vào phòng phỏng vấn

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
