# Mảng, chuỗi C, memcpy
@hook Mảng và chuỗi kiểu C là nguồn của phần lớn lỗi tràn bộ đệm. Nắm chắc `sizeof`, việc mảng biến thành con trỏ và ký tự `\0` là trả lời được cả loạt câu hỏi kinh điển.

## 1. Định nghĩa và cách hoạt động

- **Mảng** `T a[N]`: `N` phần tử nằm liền nhau. `N` phải biết lúc biên dịch và là một phần của kiểu.
- **Chuỗi C**: mảng `char` kết thúc bằng ký tự `\0`. Độ dài không được lưu ở đâu cả.
- **Array decay**: trong hầu hết biểu thức, mảng tự đổi thành con trỏ tới phần tử đầu, và mất thông tin độ dài.

```diagram array-decay
1. `sizeof` tính cả `\0`, `strlen` thì không.
2. `const char* p = s;` hay khi truyền `s` vào hàm: chỉ còn lại địa chỉ của phần tử đầu.
```

```cpp run
#include <cstring>
#include <iostream>

void f(int a[10]) { std::cout << sizeof(a) << "\n"; }      // thật ra là int* a

template <std::size_t N>
void g(int (&a)[N]) { std::cout << sizeof(a) << " " << N << "\n"; }

int main() {
    int a[10] = {};
    std::cout << sizeof(a) << "\n";
    f(a);
    g(a);
    char s[] = "hello";
    std::cout << sizeof(s) << " " << std::strlen(s) << "\n";
}
```
```output
40
8
40 10
6 5
```

Mảng **không** decay khi: dùng với `sizeof`, dùng với `&`, gắn vào tham chiếu tới mảng, hoặc khi chuỗi hằng khởi tạo mảng `char`.

### Bên dưới: `a[i]` là gì

`a[i]` đúng nghĩa là `*(a + i)`, tức đọc ở địa chỉ `a + i * sizeof(T)`. Trên x86-64 thường là một lệnh, như `mov eax, [rdi + rsi*4]`. **Không có kiểm tra phạm vi nào.**

### Bên dưới: mảng 2 chiều

`int m[2][3]` là 6 số liền nhau, xếp theo từng hàng. Nó đổi thành `int (*)[3]`, không phải `int**`. `int**` là mảng các con trỏ, mỗi hàng ở một nơi riêng.

## 2. Cách dùng và lưu ý

Trong code C++ mới, dùng `std::array`, `std::vector`, `std::string` và `std::span`. Chỉ dùng kiểu C khi giao tiếp với thư viện C.

### Lỗi 1: thiếu chỗ cho `\0`

```cpp bad run asan expect=AddressSanitizer
#include <cstring>
#include <iostream>

int main() {
    const char* src = "hello";
    char* copy = new char[std::strlen(src)];       // thiếu +1
    std::strcpy(copy, src);
    std::cout << copy << "\n";
    delete[] copy;
}
```

### Lỗi 2: tin rằng `strncpy` luôn an toàn

```cpp run
#include <cstdio>
#include <cstring>
#include <iostream>

int main() {
    char a[4];
    std::memcpy(a, "abcd", 4);                       // giống kết quả của strncpy(a, "abcdef", 4)
    std::cout << (a[3] == '\0') << "\n";             // 0: không có \0

    char b[4];
    int need = std::snprintf(b, sizeof b, "%s", "abcdef");
    std::cout << b << " " << need << "\n";           // luôn có \0, và cho biết bị cắt
}
```
```output
0
abc 6
```

`strncpy` không thêm `\0` khi nguồn dài bằng hoặc hơn `n`. `snprintf` luôn thêm (khi kích thước lớn hơn 0) và trả về độ dài cần có.

### Lỗi 3: `memcpy` trên vùng chồng nhau

```cpp run good
#include <cstring>
#include <iostream>

int main() {
    char s[] = "abcdef";
    std::memmove(s + 2, s, 4);      // vùng chồng nhau: phải dùng memmove
    std::cout << s << "\n";
}
```
```output
ababcd
```

`memcpy` giả định hai vùng không chồng nhau. Chồng nhau là UB, dù có lúc vẫn ra đúng.

### Lỗi 4: so sánh chuỗi C bằng `==`

`p == "abc"` so địa chỉ, không so nội dung. Dùng `strcmp(p, "abc") == 0`, hoặc đổi sang `std::string_view`.

### Lỗi 5: sửa chuỗi hằng

`"abc"` nằm ở vùng chỉ đọc. `char* p = "abc";` không còn biên dịch hợp lệ từ C++11. Muốn sửa thì chép ra: `char s[] = "abc";`.

## 3. So sánh

| | `T a[N]` | `std::array<T, N>` | `std::vector<T>` |
|---|---|---|---|
| Nơi chứa phần tử | tại chỗ | tại chỗ | heap |
| Kích thước | biết lúc biên dịch | biết lúc biên dịch | đổi được lúc chạy |
| Biến thành con trỏ | tự động | không | không |
| Gán, trả về từ hàm | không | có | có |
| Kiểm tra phạm vi | không | `at()` | `at()` |

| | `memcpy` | `memmove` | `strcpy` | `std::copy` |
|---|---|---|---|---|
| Dừng khi | đủ số byte | đủ số byte | gặp `\0` | hết phạm vi |
| Vùng chồng nhau | UB | được | UB | chỉ khi đích ở trước nguồn |
| Dùng cho | kiểu trivially copyable | kiểu trivially copyable | chuỗi C | mọi kiểu |

## 4. Câu hỏi phỏng vấn

### [ac-sizeof-strlen] [fresher] sizeof và strlen khác nhau thế nào?
@short
sizeof là toán tử, cho số byte của kiểu hoặc biến, thường tính xong lúc biên dịch. strlen là hàm, đếm ký tự cho tới khi gặp ký tự kết thúc, nên tốn O(n) lúc chạy và không đếm ký tự đó. Với char s[] = "hello" thì sizeof là 6, strlen là 5. Với con trỏ thì sizeof chỉ cho 8.
@detail
Gọi `strlen` trong điều kiện vòng lặp có thể biến thuật toán O(n) thành O(n²). Hãy tính một lần trước vòng lặp.
@follow strlen trên mảng không có \0 thì sao? :: Nó đọc tiếp ra ngoài mảng cho tới khi tình cờ gặp byte 0. Đó là UB.
@trap Dùng `sizeof(p)` để tính độ dài chuỗi khi `p` là con trỏ.
@key
- sizeof lúc biên dịch, tính cả \0
- strlen lúc chạy, O(n), không tính \0
- với con trỏ sizeof là 8

### [ac-array-pointer] [fresher] Mảng có phải là con trỏ không?
@short
Không. Mảng là một khối phần tử liền nhau, còn con trỏ là một biến chứa địa chỉ. Chúng hay bị nhầm vì mảng tự đổi thành con trỏ tới phần tử đầu trong hầu hết biểu thức. Khác nhau thấy rõ ở sizeof, ở toán tử lấy địa chỉ, và ở chỗ không gán được cho mảng.
@detail
`&a` có kiểu `int (*)[10]` còn `a` khi decay là `int*`. Cùng địa chỉ, nhưng `&a + 1` nhảy qua cả mảng.
@follow extern int* a trong khi file khác định nghĩa int a[10] thì sao? :: Sai: chương trình lấy các byte đầu của mảng làm địa chỉ rồi thường crash. Phải khai báo `extern int a[];`.
@trap Nói "tên mảng là con trỏ hằng".
@key
- mảng là khối phần tử
- decay thành con trỏ
- sizeof và & cho thấy khác nhau

### [ac-param] [junior] Vì sao sizeof của mảng bên trong hàm lại ra 8?
@short
Vì tham số viết là int a[10] thật ra là int* a. Mảng đổi thành con trỏ khi truyền vào, nên sizeof cho kích thước con trỏ. Em truyền kèm độ dài, hoặc tốt hơn là dùng span, hoặc nhận tham chiếu tới mảng bằng template nếu cần giữ kích thước.
@detail
GCC và Clang có cảnh báo `-Wsizeof-array-argument`.

`std::size(a)` an toàn hơn `sizeof(a)/sizeof(a[0])`, vì nó không biên dịch được khi `a` là con trỏ.
@follow std::span chứa gì? :: Một con trỏ và một độ dài. Nó không sở hữu dữ liệu, nên truyền theo giá trị.
@trap Viết số 10 trong `int a[10]` rồi nghĩ compiler sẽ kiểm tra.
@key
- tham số mảng là con trỏ
- truyền kèm độ dài hoặc span
- std::size

### [ac-memcpy] [junior] memcpy khác memmove thế nào?
@short
Cả hai chép n byte. memcpy giả định vùng nguồn và đích không chồng nhau, nếu chồng nhau là hành vi không xác định. memmove xử lý đúng cả khi chồng nhau, bằng cách chọn chép từ đầu hay từ cuối. Khi không chắc thì dùng memmove, chi phí thêm rất nhỏ.
@detail
Chép xuôi khi đích ở địa chỉ thấp hơn nguồn, chép ngược khi đích cao hơn, để không ghi đè phần nguồn chưa đọc.

Cả hai chỉ dùng được cho kiểu trivially copyable.
@follow Viết memmove thế nào? :: Ép về unsigned char*. Nếu dst < src thì chép từ đầu, ngược lại thì chép từ cuối.
@trap Dùng memcpy để chép mảng `std::string`.
@key
- memcpy cấm chồng nhau
- memmove chọn chiều chép
- chỉ cho kiểu trivially copyable

### [ac-strncpy] [middle] strcpy nguy hiểm ở đâu? Thay bằng gì?
@short
strcpy chép tới khi gặp ký tự kết thúc mà không biết đích lớn bao nhiêu, nên dễ tràn bộ đệm. strncpy giới hạn được nhưng có thể không thêm ký tự kết thúc. Trong C em dùng snprintf và kiểm tra giá trị trả về để biết có bị cắt không. Trong C++ thì dùng std::string.
@detail
`snprintf` trả về độ dài **cần có**, không tính `\0`. Trả về từ `size` trở lên nghĩa là đã bị cắt.

`strncpy` còn lấp phần thừa bằng 0, nên chép chuỗi ngắn vào bộ đệm lớn lại chậm.
@follow Tràn bộ đệm trên stack bị khai thác thế nào? :: Ghi đè địa chỉ trả về để chuyển hướng chương trình. Được giảm nhẹ bằng stack canary, ASLR và vùng stack không cho chạy code.
@trap Trả lời "dùng strncpy là an toàn".
@key
- strcpy không biết cỡ đích
- strncpy có thể thiếu \0
- snprintf kiểm tra giá trị trả về
- std::string

### [ac-2d] [middle] int m[3][4] và int** khác nhau thế nào trong bộ nhớ?
@short
int m[3][4] là 12 số nằm liền một khối, xếp theo hàng, tính địa chỉ bằng một phép nhân cộng. int** là con trỏ tới một mảng con trỏ, mỗi hàng là một khối riêng, nên đọc một phần tử phải đi qua hai lần đọc bộ nhớ và dễ bị cache miss. Vì vậy không truyền được mảng này cho hàm nhận int**.
@detail
Truyền `m` vào hàm: `void f(int (*m)[4], int rows)`, vì cần biết số cột để tính địa chỉ.

Với ma trận cỡ động, một `vector` dài `rows*cols` là lựa chọn tốt nhất cho cache.
@follow Vì sao duyệt theo hàng nhanh hơn theo cột? :: Vì các phần tử trong một hàng nằm liền nhau, dùng chung cache line. Duyệt cột thì mỗi bước nhảy sang cache line khác.
@trap Nói "mảng hai chiều là con trỏ tới con trỏ".
@key
- một khối liền, xếp theo hàng
- int** hai lần đọc bộ nhớ
- cần số cột để tính địa chỉ

### [ac-trivially] [senior] Khi nào được dùng memcpy trên một class?
@short
Khi class đó trivially copyable: không có constructor copy, move, toán tử gán hay destructor tự viết, không có hàm ảo, và mọi thành viên cũng vậy. Em kiểm tra bằng static_assert với is_trivially_copyable. Với class sở hữu tài nguyên như string, memcpy làm hai object cùng giữ một con trỏ, dẫn tới double free.
@detail
`std::vector<int>` tự dùng `memmove` khi phần tử trivially copyable, nên `std::copy` nhanh không kém `memcpy` mà an toàn hơn.

`memcpy` cũng là cách hợp lệ để đọc biểu diễn byte của một kiểu, thay cho ép con trỏ vi phạm strict aliasing.
@follow Gửi struct qua mạng bằng memcpy có ổn không? :: Chỉ khi hai bên cùng layout: padding, kích thước kiểu và thứ tự byte đều phải khớp. An toàn hơn là ghi từng trường.
@trap Nói "struct thì memcpy được, class thì không".
@key
- trivially copyable
- static_assert để kiểm tra
- class sở hữu tài nguyên thì double free
- std::copy đã tối ưu sẵn

### [ac-bounds] [senior] Đưa một dự án C++ cũ nhiều mảng C về an toàn hơn, bạn làm thế nào?
@short
Em không viết lại hết một lúc. Đầu tiên bật cảnh báo, chạy test với AddressSanitizer và fuzz các hàm nhận dữ liệu ngoài. Sau đó đổi giao diện từ cặp con trỏ, độ dài sang span và string_view, vì nơi gọi gần như không phải đổi. Cuối cùng thay bộ đệm sở hữu bằng vector, array và string.
@detail
Thứ tự ưu tiên: nơi đọc dữ liệu từ mạng, file, người dùng trước.

Bật chế độ kiểm tra của thư viện khi chạy test: `-D_GLIBCXX_ASSERTIONS`; nhiều nơi bật cả ở bản release vì chi phí thấp.
@follow Vòng lặp nóng thì có cần giữ con trỏ không? :: Thường không. operator[] của vector biên dịch ra cùng lệnh với mảng C. Đo trước khi giữ ngoại lệ.
@trap Đề nghị viết lại toàn bộ trong một lần.
@key
- cảnh báo, ASan, fuzz trước
- span, string_view ở giao diện
- vector, array, string cho bộ đệm
- làm dần, ưu tiên dữ liệu ngoài

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Mảng không phải con trỏ, nhưng tự đổi thành con trỏ và mất độ dài.
2. `sizeof("hello")` là 6, `strlen("hello")` là 5.
3. Tham số `int a[10]` chính là `int* a`.
4. `memmove` khi có thể chồng nhau; cả hai chỉ cho kiểu trivially copyable.
5. `strncpy` có thể thiếu `\0`; dùng `snprintf` hoặc `std::string`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| decay | đi-KÊY | An array decays to a pointer to its first element. |
| null terminator | năl TƠ-mi-nêy-tờ | You must leave room for the null terminator. |
| buffer overflow | BĂ-fờ ÂU-vờ-flâu | strcpy can cause a buffer overflow. |
| overlap | âu-vờ-LÁP | Use memmove when the regions overlap. |
| contiguous | cần-TI-giu-ợs | Array elements are contiguous in memory. |

**Đọc thêm:** [Array declaration](https://en.cppreference.com/w/cpp/language/array) · [std::memmove](https://en.cppreference.com/w/cpp/string/byte/memmove) · [std::span](https://en.cppreference.com/w/cpp/container/span)
