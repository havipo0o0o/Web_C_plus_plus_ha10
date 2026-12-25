# Memory layout của chương trình
@hook Khi chạy, chương trình được chia thành các vùng nhớ riêng: code, dữ liệu tĩnh, heap và stack. Biết một biến nằm ở vùng nào là biết nó sống bao lâu, có sửa được không và cấp phát tốn bao nhiêu.

## 1. Định nghĩa và cách hoạt động

**Memory layout** là cách hệ điều hành sắp xếp không gian địa chỉ của một process. Hình dưới là dạng thường gặp trên Linux x86-64. Chuẩn C++ không quy định các vùng này; chuẩn chỉ nói về *storage duration* (thời gian sống). Vùng nhớ là cách compiler và hệ điều hành hiện thực điều đó.

```diagram memory-map
1. Không gian địa chỉ của một process, địa chỉ cao ở trên.
2. Bốn vùng tĩnh có kích thước biết từ lúc link, tồn tại suốt chương trình.
3. `new int(7)` lấy một ô trên heap. Ô này sống tới khi bạn gọi `delete`.
4. Biến `p` nằm trên stack, bên trong chứa địa chỉ của ô trên heap. Đó là hai vùng nhớ khác nhau.
5. Mỗi vùng có quyền riêng. Ghi vào `.rodata` hay chạy code trên stack đều bị CPU chặn.
```

| Vùng | Chứa gì | Sống bao lâu | Quyền |
|---|---|---|---|
| `.text` | Mã máy của các hàm | Cả chương trình | đọc, chạy |
| `.rodata` | Chuỗi hằng, hằng số toàn cục | Cả chương trình | chỉ đọc |
| `.data` | Biến toàn cục và `static` có giá trị đầu khác 0 | Cả chương trình | đọc, ghi |
| `.bss` | Biến toàn cục và `static` bằng 0 hoặc không ghi giá trị đầu | Cả chương trình | đọc, ghi |
| heap | Vùng do `new`, `malloc` cấp | Tới khi `delete`, `free` | đọc, ghi |
| stack | Biến cục bộ, địa chỉ trả về | Tới khi ra khỏi scope hoặc hàm | đọc, ghi |

### Bên dưới: từ file trên đĩa tới RAM

File chạy (ELF trên Linux) chứa sẵn nội dung của `.text`, `.rodata` và `.data`. Với `.bss`, file chỉ ghi **độ dài**, vì nội dung toàn số 0 thì không cần lưu.

```diagram elf-bss
1. `.text`, `.rodata`, `.data` được ánh xạ từ file. `.bss` trong file chỉ là một con số.
2. Khi nạp chương trình, kernel cấp các trang toàn số 0 cho `.bss`. Mảng 1 MB bằng 0 không làm file to thêm 1 MB.
```

Khi bạn chạy chương trình:

1. Kernel tạo không gian địa chỉ ảo và ánh xạ các vùng của file vào đó. Dữ liệu chưa được đọc hết vào RAM ngay.
2. CPU chạm vào một trang chưa có trong RAM thì sinh **page fault**. Kernel nạp trang đó rồi cho chạy tiếp.
3. Code khởi động chạy constructor của biến toàn cục, rồi mới gọi `main`.

### Bên dưới: stack và heap khác nhau ở cấp CPU

**Stack:** cấp phát chỉ là trừ một thanh ghi. Hàm có 32 byte biến cục bộ thường bắt đầu bằng:

```asm
sub  rsp, 32     ; cấp phát: dời con trỏ stack xuống 32 byte
...
add  rsp, 32     ; giải phóng: dời lên lại
ret
```

Đỉnh stack được dùng liên tục nên gần như luôn nằm trong L1 cache.

**Heap:** `new` gọi allocator. Allocator tìm khối trống đủ lớn, ghi lại thông tin quản lý, có khi phải khóa để an toàn giữa các thread, và đôi lúc phải xin thêm trang từ kernel qua system call. Vì vậy cấp phát heap thường chậm hơn stack nhiều lần, và thời gian không cố định.

> [!note] Con số nên nhớ
> Trên Linux, stack của thread chính thường giới hạn 8 MB (xem bằng `ulimit -s`). Trên Windows, mặc định là 1 MB. Heap thì chỉ bị giới hạn bởi bộ nhớ ảo và RAM.

## 2. Cách dùng và lưu ý

### Xem địa chỉ thật

Chạy đoạn này rồi so sánh các địa chỉ: `text`, `rodata`, `data`, `bss` nằm gần nhau; stack nằm rất xa.

```cpp run varies
#include <cstdio>

int g_init = 42;        // .data
int g_zero;             // .bss
const int g_const = 7;  // .rodata

int main() {
    static int s = 1;          // .data, dù khai báo trong hàm
    int local = 2;             // stack
    int* p = new int(3);       // p trên stack, số 3 trên heap
    const char* str = "hi";    // str trên stack, "hi" trong .rodata

    std::printf("text    %p\n", (void*)&main);
    std::printf("rodata  %p  %p\n", (void*)&g_const, (void*)str);
    std::printf("data    %p  %p\n", (void*)&g_init, (void*)&s);
    std::printf("bss     %p\n", (void*)&g_zero);
    std::printf("heap    %p\n", (void*)p);
    std::printf("stack   %p  %p\n", (void*)&local, (void*)&p);
    delete p;
}
```

### Chọn vùng nào?

- **Mặc định dùng stack.** Nhanh, tự giải phóng, không thể leak.
- **Dùng heap** khi object phải sống lâu hơn hàm tạo ra nó, khi kích thước chỉ biết lúc chạy, hoặc khi quá lớn cho stack. Nên để `std::vector`, `std::string`, `std::unique_ptr` quản lý thay vì tự gọi `new`.
- **Hạn chế biến toàn cục.** Mọi nơi đều sửa được nên khó tìm lỗi, và nhiều thread dùng chung thì phải đồng bộ.

### Lỗi 1: trả về địa chỉ biến cục bộ

```cpp bad run asan expect=stack-use-after
#include <iostream>

int* make() {
    int x = 5;
    int* p = &x;
    return p;        // x hết đời khi hàm kết thúc
}

int main() {
    int* p = make();
    std::cout << *p << "\n";   // đọc vùng nhớ không còn hợp lệ
}
```

Stack frame của `make` đã bị thu hồi. Ô nhớ cũ có thể còn số 5, có thể đã bị hàm khác ghi đè, nên lỗi lúc có lúc không. Cách sửa là trả về giá trị:

```cpp good run
#include <iostream>

int make() {
    int x = 5;
    return x;        // copy giá trị ra ngoài
}

int main() {
    std::cout << make() << "\n";
}
```
```output
5
```

### Lỗi 2: mảng quá lớn trên stack

`int a[10'000'000];` trong hàm cần khoảng 40 MB, vượt giới hạn 8 MB nên chương trình thường crash ngay. Dùng `std::vector<int> a(10'000'000);`: phần quản lý vài chục byte nằm trên stack, dữ liệu nằm trên heap.

### Lỗi 3: sửa chuỗi hằng

`char* s = "hi";` không hợp lệ từ C++11. Nếu cố ép kiểu rồi ghi `s[0] = 'H'` thì đó là UB; trên Linux thường bị segfault vì `.rodata` chỉ đọc. Cần sửa thì dùng `char s[] = "hi";` hoặc `std::string`.

## 3. So sánh

| | Stack | Heap | Vùng tĩnh (`.data`, `.bss`) |
|---|---|---|---|
| Ai giải phóng | Tự động khi ra khỏi scope | Bạn, hoặc smart pointer | Hệ điều hành khi chương trình kết thúc |
| Tốc độ cấp phát | Một lệnh cộng trừ | Chậm hơn, không cố định | Không tốn lúc chạy |
| Kích thước | Nhỏ, có giới hạn | Lớn | Cố định từ lúc link |
| Giá trị khi không khởi tạo | Rác | `new int` là rác, `new int()` là 0 | 0 |
| Giữa các thread | Mỗi thread một stack | Dùng chung | Dùng chung |
| Lỗi hay gặp | Tràn stack, địa chỉ treo | Leak, double free, phân mảnh | Race, thứ tự khởi tạo |

Ba khai báo trông giống nhau nhưng khác vùng nhớ:

| Khai báo trong hàm | Con trỏ hoặc mảng | Ký tự | Sửa được ký tự? |
|---|---|---|---|
| `const char* s = "hi";` | `s` trên stack | `.rodata` | Không |
| `char s[] = "hi";` | mảng 3 byte trên stack | stack (bản copy) | Có |
| `std::string s = "hi";` | object trên stack | trong object nếu chuỗi ngắn, trên heap nếu dài | Có |

**Quy tắc chọn:** sống ngắn và nhỏ thì để trên stack; sống lâu, lớn hoặc chưa biết kích thước thì dùng container hoặc smart pointer; chỉ dùng biến tĩnh khi thật sự cần một bản duy nhất.

## 4. Câu hỏi phỏng vấn

### [ml-regions] [fresher] Chương trình C++ có những vùng nhớ nào? Mỗi vùng chứa gì?
@short
Có bốn nhóm chính. Code nằm ở `.text`. Dữ liệu tĩnh gồm `.rodata` cho hằng số, `.data` cho biến toàn cục và static có giá trị đầu, `.bss` cho biến toàn cục và static bằng 0. Heap chứa vùng cấp phát động bằng `new` hoặc `malloc`. Stack chứa biến cục bộ và địa chỉ trả về của hàm.
@detail
Nên trả lời kèm **thời gian sống**, vì đó là điều interviewer muốn nghe tiếp:

- `.text`, `.rodata`, `.data`, `.bss` tồn tại suốt chương trình.
- Heap sống tới khi bạn giải phóng.
- Stack tự thu hồi khi hàm kết thúc.

Nói thêm được rằng đây là quy ước của hệ điều hành và định dạng file, còn chuẩn C++ chỉ định nghĩa storage duration, bạn sẽ gây ấn tượng tốt.
@follow Biến `static` khai báo trong hàm nằm ở đâu? :: Ở `.data` hoặc `.bss`, giống biến toàn cục, không nằm trên stack. Khác biệt là chỉ hàm đó nhìn thấy nó, và nó được khởi tạo một lần.
@trap Nói "biến static nằm trên stack vì khai báo trong hàm". Chỗ khai báo quyết định *phạm vi nhìn thấy*, không quyết định vùng nhớ.
@key
- .text chứa mã máy
- .data chứa global/static có giá trị đầu khác 0, .bss chứa phần bằng 0
- .rodata chứa hằng và chuỗi hằng, chỉ đọc
- heap cho cấp phát động, stack cho biến cục bộ
- nêu được thời gian sống của ít nhất stack và heap

### [ml-stack-heap] [fresher] Stack và heap khác nhau thế nào?
@short
Stack tự động cấp và thu hồi theo hàm, rất nhanh nhưng nhỏ, thường vài MB. Heap do mình chủ động cấp và giải phóng, lớn hơn nhiều, dùng khi dữ liệu phải sống lâu hơn hàm hoặc chưa biết kích thước. Đổi lại heap chậm hơn và có thể bị leak hoặc phân mảnh.
@detail
Bốn điểm khác nhau nên nói theo thứ tự:

1. **Ai quản lý:** stack tự động; heap do lập trình viên hoặc smart pointer.
2. **Tốc độ:** stack chỉ dời thanh ghi con trỏ stack; heap phải tìm khối trống.
3. **Kích thước:** stack nhỏ và cố định theo thread; heap giới hạn bởi bộ nhớ.
4. **Lỗi điển hình:** stack bị tràn; heap bị leak, double free, phân mảnh.
@follow Khi nào bạn bắt buộc phải dùng heap? :: Khi object phải sống lâu hơn hàm tạo ra nó, khi kích thước chỉ biết lúc chạy, khi quá lớn cho stack, hoặc khi giữ object đa hình qua con trỏ lớp cha. Trong C++ hiện đại, tôi dùng vector hoặc unique_ptr thay vì gọi new trực tiếp.
@trap Chỉ nói "stack nhanh, heap chậm" mà không giải thích được vì sao.
@key
- stack tự động thu hồi, heap phải giải phóng
- stack nhanh vì chỉ dời con trỏ stack
- stack nhỏ có giới hạn, heap lớn
- heap có nguy cơ leak hoặc phân mảnh, stack có nguy cơ tràn

### [ml-uninit] [fresher] Nếu quên khởi tạo, biến toàn cục và biến cục bộ chứa giá trị gì?
@short
Biến toàn cục và static được đặt bằng 0 trước khi chương trình chạy. Biến cục bộ kiểu cơ bản như int thì có giá trị không xác định, và đọc nó là undefined behavior. Vì vậy em luôn khởi tạo biến cục bộ.
@detail
Biến toàn cục nằm trong `.bss`, vùng được kernel cấp toàn số 0, và chuẩn C++ cũng đảm bảo điều này (zero-initialization).

Biến cục bộ chỉ là một chỗ trên stack hoặc một thanh ghi. Compiler không ghi 0 vào vì như vậy tốn thời gian. Giá trị đọc được là phần còn lại của lần dùng trước, và compiler còn được phép tối ưu dựa trên giả định rằng bạn không đọc nó.

Object có constructor, như `std::string`, thì luôn được khởi tạo.
@follow Vì sao lỗi này khó phát hiện? :: Vì giá trị rác có lúc tình cờ đúng, và bản debug khác bản release. Nên bật -Wall để compiler cảnh báo, và chạy Valgrind hoặc MemorySanitizer. AddressSanitizer không bắt được loại lỗi này.
@trap Nói "biến cục bộ mặc định bằng 0". Có thể bạn từng thấy số 0 khi chạy thử, nhưng đó chỉ là tình cờ.
@key
- global/static bằng 0
- local kiểu cơ bản có giá trị không xác định
- đọc biến chưa khởi tạo là undefined behavior

### [ml-bss] [junior] Vì sao phải tách .data và .bss?
@short
Để file chạy nhỏ hơn. `.data` phải lưu giá trị đầu của từng biến trong file. `.bss` toàn số 0 nên file chỉ cần ghi độ dài, khi nạp chương trình hệ điều hành cấp sẵn các trang bằng 0.
@detail
Ví dụ `int a[1000000];` toàn cục nằm trong `.bss`, file gần như không to thêm. Đổi thành `int a[1000000] = {1};` thì cả mảng chuyển sang `.data` và file to thêm khoảng 4 MB, dù chỉ một phần tử khác 0.

Tự kiểm tra bằng lệnh `size ./app`, lệnh này in kích thước text, data và bss.
@follow Trong RAM thì .bss có tốn bộ nhớ không? :: Có chiếm không gian địa chỉ, nhưng chỉ tốn RAM thật khi trang được dùng tới. Kernel cấp từng trang khi có lần truy cập đầu tiên.
@trap Nói ".bss không tốn bộ nhớ". Nó không tốn chỗ trong *file*, còn trong RAM thì có khi được dùng tới.
@key
- .data lưu giá trị đầu trong file
- .bss chỉ lưu kích thước trong file
- hệ điều hành cấp vùng nhớ bằng 0 khi nạp
- mục đích là giảm kích thước file

### [ml-literal] [junior] `const char* s = "hi"` khác `char s[] = "hi"` thế nào về bộ nhớ?
@short
Với `const char*`, chuỗi nằm trong vùng chỉ đọc, `s` chỉ là con trỏ trỏ tới đó nên không sửa được ký tự. Với `char s[]`, chuỗi được copy vào mảng 3 byte trên stack, tính cả ký tự kết thúc, nên sửa được. `sizeof` cũng khác: con trỏ là 8 byte trên máy 64 bit, còn mảng là 3.
@detail
- `const char* s`: hai vùng nhớ. Con trỏ 8 byte trên stack, ba byte `h i \0` trong `.rodata`.
- `char s[]`: một vùng nhớ. Ba byte nằm ngay trên stack.

Hệ quả: trả về `const char*` trỏ tới chuỗi hằng từ hàm là **an toàn**, vì chuỗi sống suốt chương trình. Trả về mảng cục bộ thì không.
@follow Hai chuỗi hằng giống nhau có cùng địa chỉ không? :: Chuẩn không đảm bảo. Compiler và linker thường gộp lại để tiết kiệm chỗ, nên không được so sánh chuỗi C bằng `==`; phải dùng strcmp hoặc std::string.
@trap Nói "sửa chuỗi hằng sẽ báo lỗi biên dịch". Nếu bỏ const bằng cast thì vẫn biên dịch được, và lúc chạy là UB.
@key
- con trỏ trỏ tới vùng chỉ đọc
- mảng là bản copy trên stack, sửa được
- sửa chuỗi hằng là undefined behavior
- sizeof khác nhau

### [ml-pointer-where] [junior] Trong hàm có `int* p = new int(5);`. p nằm ở đâu, số 5 nằm ở đâu, và điều gì xảy ra khi hàm kết thúc?
@short
`p` là biến cục bộ nên nằm trên stack. Số 5 nằm trên heap. Khi hàm kết thúc, `p` tự mất, nhưng ô nhớ trên heap vẫn còn. Nếu chưa delete và không ai giữ địa chỉ đó thì bị memory leak.
@detail
Đây là câu kiểm tra bạn có tách được **con trỏ** và **vùng nó trỏ tới** hay không. Hai thứ nằm ở hai vùng nhớ và có thời gian sống khác nhau.

Cách tốt hơn là `auto p = std::make_unique<int>(5);`. `p` vẫn nằm trên stack, nhưng destructor của nó tự gọi `delete`, kể cả khi hàm thoát giữa chừng vì exception.
@follow `delete p` rồi thì p có giá trị gì? :: p thường vẫn giữ địa chỉ cũ nhưng vùng đó không còn hợp lệ, gọi là dangling pointer. Dùng `*p` hay delete lần nữa đều là UB. Gán p = nullptr giúp delete lần nữa an toàn, nhưng không giúp được các bản sao khác của p.
@trap Nói "p nằm trên heap vì dùng new".
@key
- p trên stack
- giá trị 5 trên heap
- hết hàm p mất nhưng vùng heap còn
- không delete thì leak
- nên dùng smart pointer

### [ml-const] [middle] Biến `const` có luôn nằm ở .rodata không?
@short
Không. Hằng toàn cục có giá trị biết lúc biên dịch thường nằm ở `.rodata`. Hằng cục bộ thường nằm trên stack hoặc được thay thẳng vào lệnh máy. Còn nếu hằng toàn cục có giá trị tính lúc chạy thì phải nằm ở vùng ghi được. `const` là quy tắc của compiler, không phải lời hứa về vùng nhớ.
@detail
Các trường hợp:

- `const int a = 7;` toàn cục: `.rodata`, hoặc không chiếm chỗ nào nếu compiler thay mọi chỗ dùng bằng số 7.
- `const int b = readConfig();` toàn cục: `.bss`, vì phải ghi giá trị vào lúc khởi động.
- `const int c = 7;` cục bộ: stack, thanh ghi, hoặc biến mất sau tối ưu.

Dù nằm ở đâu, sửa một object vốn khai báo `const` qua `const_cast` vẫn là UB.
@follow Vậy constexpr khác gì? :: constexpr yêu cầu giá trị phải tính được lúc biên dịch, nên dùng được làm kích thước mảng hay tham số template. const chỉ hứa không sửa sau khi khởi tạo.
@trap Trả lời "có" ngay. Câu này được hỏi để xem bạn phân biệt quy tắc ngôn ngữ với cách cài đặt.
@key
- không phải luôn luôn
- hằng toàn cục biết lúc biên dịch thường ở .rodata
- hằng cục bộ ở stack hoặc được thay thẳng vào lệnh
- hằng khởi tạo lúc chạy nằm ở vùng ghi được

### [ml-stack-fast] [middle] Vì sao cấp phát trên stack nhanh hơn heap?
@short
Cấp phát stack chỉ là trừ con trỏ stack, một lệnh cho tất cả biến cục bộ. Cấp phát heap phải chạy allocator: tìm khối phù hợp, cập nhật dữ liệu quản lý, có thể phải khóa hoặc gọi hệ điều hành. Ngoài ra đỉnh stack thường nằm sẵn trong cache, còn khối heap có thể nằm rải rác.
@detail
Có hai phần khác nhau, nên tách rõ:

1. **Chi phí cấp phát:** một lệnh so với cả một hàm. Allocator hiện đại có cache riêng cho từng thread nên trường hợp thuận lợi cũng khá nhanh, nhưng trường hợp xấu có thể phải gọi system call.
2. **Chi phí truy cập:** bản thân RAM là như nhau. Stack nhanh hơn nhờ *tính cục bộ*: vùng đỉnh stack vừa dùng xong nên còn trong L1. Dữ liệu heap liền khối như trong `std::vector` thì truy cập cũng nhanh.
@follow Làm sao giảm chi phí cấp phát heap? :: Gọi reserve trước cho vector, dùng lại buffer, dùng memory pool hoặc std::pmr, và tránh cấu trúc cấp phát từng nút nhỏ như std::list khi không cần.
@trap Nói "RAM của stack nhanh hơn RAM của heap". Cả hai là cùng một loại RAM.
@key
- stack chỉ dời con trỏ stack
- heap phải tìm khối trống và quản lý
- heap có thể cần khóa hoặc system call
- stack có tính cục bộ cache tốt

### [ml-threads] [middle] Chương trình nhiều thread thì các vùng nhớ được chia sẻ thế nào?
@short
Các thread trong cùng process dùng chung code, dữ liệu toàn cục và heap. Mỗi thread có stack và bộ thanh ghi riêng, cùng với vùng thread-local. Vì vậy biến cục bộ thường an toàn, còn biến toàn cục và object trên heap dùng chung thì cần đồng bộ.
@detail
Stack của các thread phụ thường được cấp trong vùng mmap, không nằm chung chỗ với stack chính.

Stack riêng không có nghĩa là không truy cập được: các thread chung không gian địa chỉ, nên nếu bạn đưa địa chỉ biến cục bộ cho thread khác, thread đó vẫn đọc được. Đây là nguồn của lỗi capture `[&]` trong lambda chạy ở thread khác, khi biến gốc đã hết đời.

`thread_local int x;` tạo cho mỗi thread một bản riêng.
@follow Hai thread cùng gọi một hàm có biến static cục bộ thì sao? :: Từ C++11, việc khởi tạo biến static cục bộ là an toàn giữa các thread. Nhưng đọc và ghi sau đó thì không, vẫn cần mutex hoặc atomic.
@trap Nói "biến cục bộ luôn an toàn với thread". Không còn đúng khi địa chỉ của nó được chia sẻ.
@key
- dùng chung code, global và heap
- mỗi thread có stack và thanh ghi riêng
- dữ liệu dùng chung cần đồng bộ
- nêu được thread_local hoặc nguy cơ chia sẻ địa chỉ biến cục bộ

### [ml-lazy] [senior] Gọi malloc 1 GB thành công nhưng RAM của process gần như không tăng. Vì sao?
@short
Vì malloc chỉ nhận không gian địa chỉ ảo. Kernel chưa gắn RAM vật lý cho đến khi chương trình chạm vào từng trang. Lần ghi đầu tiên vào một trang sinh page fault, lúc đó kernel mới cấp một trang vật lý bằng 0.
@detail
Với khối lớn, malloc của glibc gọi `mmap`, trả về một vùng địa chỉ chưa có trang vật lý.

- `VIRT` trong `top` tăng 1 GB ngay, còn `RES` chỉ tăng khi bạn ghi dữ liệu.
- Linux mặc định cho phép **overcommit**, nên malloc có thể thành công dù tổng đã hứa vượt RAM. Khi thật sự hết RAM, OOM killer có thể tắt một process.
- Hệ quả: kiểm tra `malloc` khác null không đảm bảo đủ RAM để dùng.

Với hệ thống nhạy độ trễ, người ta ghi trước vào các trang hoặc dùng `mlock` để page fault không xảy ra giữa lúc xử lý.
@follow Sau khi free, RES có giảm ngay không? :: Khối lớn cấp bằng mmap thì thường được trả lại kernel ngay. Khối nhỏ thì allocator hay giữ lại để dùng tiếp, nên RES có thể không giảm dù không bị leak.
@trap Kết luận "bị leak" chỉ vì RES không giảm sau khi free.
@key
- malloc cấp địa chỉ ảo
- trang vật lý được cấp khi truy cập lần đầu
- cơ chế là page fault
- phân biệt VIRT và RES hoặc nêu overcommit

### [ml-big-local] [senior] Hàm khai báo `char buf[16 * 1024 * 1024]` bị segfault trên Linux. Giải thích tới mức hệ điều hành.
@short
Stack của thread chính thường giới hạn 8 MB. Mảng 16 MB làm con trỏ stack nhảy xuống dưới vùng hợp lệ. Lần truy cập đầu tiên vào đó gây page fault, kernel thấy địa chỉ nằm ngoài giới hạn stack nên gửi SIGSEGV. Cách sửa là chuyển buffer lên heap, ví dụ bằng vector.
@detail
Diễn biến:

1. Lệnh `sub rsp, 16777216` chạy bình thường, vì chỉ là phép trừ trên thanh ghi.
2. Lần ghi đầu tiên vào mảng, hoặc lần gọi hàm tiếp theo phải đẩy địa chỉ trả về, chạm vào trang chưa được ánh xạ.
3. Bình thường kernel tự nới stack khi có page fault ngay dưới vùng stack. Ở đây địa chỉ vượt quá `RLIMIT_STACK`, nên kernel gửi SIGSEGV.

Vì vậy khai báo mà không dùng mảng có khi không crash, nhất là khi compiler đã bỏ mảng đi lúc tối ưu.

Dưới stack có vùng bảo vệ (guard page) để tràn stack bị phát hiện thay vì ghi đè vùng khác. Mảng rất lớn có thể nhảy qua vùng này; cờ `-fstack-clash-protection` của GCC chống việc đó bằng cách chạm lần lượt từng trang.
@follow Tăng ulimit -s có phải cách sửa tốt không? :: Chỉ là tạm thời, vì phụ thuộc máy chạy và không áp dụng cho mọi thread như nhau. Nên đưa buffer lên heap, hoặc xử lý dữ liệu theo từng phần nhỏ.
@trap Nói "hết RAM". Máy có thể còn nhiều GB trống; thứ bị vượt là giới hạn stack.
@key
- stack có giới hạn, thường 8 MB
- lỗi xảy ra khi truy cập, không phải khi khai báo
- page fault ngoài vùng hợp lệ dẫn tới SIGSEGV
- sửa bằng heap hoặc vector

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Biến `static` trong hàm nằm ở vùng tĩnh, không ở stack.
2. Con trỏ và vùng nó trỏ tới là hai chỗ khác nhau.
3. `.bss` không chiếm chỗ trong file vì chỉ ghi độ dài.
4. Stack nhanh vì chỉ dời một thanh ghi và thường có sẵn trong cache.
5. `malloc` cấp địa chỉ ảo; RAM thật chỉ được cấp khi chạm vào.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| segment | SEG-mừnt | The code lives in the text segment. |
| uninitialized | ân-i-NI-sha-laizd | Uninitialized globals go to BSS and are zeroed. |
| allocate | A-lơ-kêyt | Large objects should be allocated on the heap. |
| lifetime | LAIF-taim | Its lifetime ends when the function returns. |
| dangling pointer | ĐENG-gling POIN-tơ | Returning that address gives you a dangling pointer. |

**Đọc thêm:** [Storage duration, cppreference](https://en.cppreference.com/w/cpp/language/storage_duration) · [OSTEP, chương Address Spaces](https://pages.cs.wisc.edu/~remzi/OSTEP/) · [Memory basics, hackingcpp](https://hackingcpp.com/cpp/lang/memory_basics.html)
