# Mảng, chuỗi C, memcpy
@hook Mảng và chuỗi kiểu C là nguồn của phần lớn lỗi tràn bộ đệm. Nắm chắc `sizeof`, việc mảng biến thành con trỏ và ký tự `\0` là trả lời được cả loạt câu hỏi kinh điển.

## Tổng quan

Mảng là cấu trúc dữ liệu đơn giản nhất: nhiều phần tử cùng kiểu, xếp sát nhau. Sự đơn giản đó có cái giá. Mảng kiểu C **không mang theo độ dài của mình**: đưa cho hàm khác là hàm đó chỉ thấy một địa chỉ, không biết có bao nhiêu phần tử, và không ai kiểm tra khi bạn đi quá.

Chuỗi trong C cũng chỉ là một mảng `char`, với một quy ước: gặp ký tự `\0` thì dừng. Mất ký tự đó là chương trình đọc lan sang bộ nhớ bên cạnh.

Hầu như mọi lỗi ở đây đều quy về một câu: **ai biết mảng này dài bao nhiêu?** Hãy mang câu hỏi đó theo khi đọc từng phần.

```map
Mảng :: Các phần tử nằm liền nhau, truy cập bằng chỉ số.
Array decay :: Mảng tự biến thành con trỏ và quên mất độ dài.
Mảng hai chiều :: Thật ra vẫn là một dãy dài.
Chuỗi C :: Mảng ký tự kết thúc bằng \0.
memcpy và memmove :: Chép byte thô, và khi hai vùng chồng nhau.
```

Trong code mới, bạn nên dùng `std::array`, `std::vector`, `std::string` và `std::span`. Nhưng phỏng vấn vẫn hỏi mảng C, vì nó cho biết bạn có hiểu bộ nhớ hay không.

## 1. Mảng

### Là gì

`T a[N]` là `N` object kiểu `T` nằm **liền nhau** trong bộ nhớ, không có khoảng trống ở giữa. `N` phải biết lúc biên dịch và là **một phần của kiểu**: `int[3]` và `int[4]` là hai kiểu khác nhau.

### Cách dùng

```cpp run
#include <array>
#include <iostream>

int main() {
    int a[5] = {1, 2, 3};               // phần thiếu tự bằng 0
    std::cout << a[2] << " " << a[4] << "\n";

    std::size_t n = sizeof(a) / sizeof(a[0]);       // 20 byte chia 4 byte
    std::cout << n << " " << std::size(a) << "\n";  // std::size: cách viết hiện đại

    std::array<int, 3> b{7, 8, 9};      // cùng layout, nhưng là object đàng hoàng
    auto c = b;                         // copy được, mảng C thì không
    std::cout << c.size() << " " << c[0] << "\n";
}
```
```output
3 0
5 5
3 7
```

- `int a[5];` trong hàm mà không có `{}` thì chứa rác.
- `sizeof(a)` là số **byte** của cả mảng, không phải số phần tử.

### Bên dưới

`a[i]` đúng nghĩa là `*(a + i)`: lấy địa chỉ đầu, cộng `i * sizeof(T)`, rồi đọc. Trên x86-64 đó thường là **một** lệnh, như `mov eax, [rdi + rsi*4]`. Vì vậy truy cập phần tử nào cũng nhanh như nhau, O(1).

**Không có phép kiểm tra phạm vi nào.** `a[100]` của mảng 5 phần tử vẫn tính ra một địa chỉ và đọc ở đó. Đọc được gì là chuyện may rủi.

### Khi nào dùng

Kích thước cố định, biết trước, nhỏ. Khi đó hãy dùng `std::array<T, N>`: vẫn nằm tại chỗ, không tốn thêm gì, mà copy được, biết `size()`, và có `at()` để kiểm tra phạm vi.

### Lỗi hay gặp

**Đi quá một phần tử.** `for (int i = 0; i <= n; ++i)`: mảng `n` phần tử có chỉ số từ 0 tới `n - 1`. Dùng vòng `for (int x : a)` thì không có chỉ số nào để viết sai.

**`int a[n];` với `n` là biến.** Một số compiler cho phép, nhưng đó không phải C++ chuẩn, và `n` lớn thì tràn stack. Dùng `std::vector<int> a(n);`.

## 2. Array decay

### Là gì

Trong hầu hết biểu thức, mảng **tự đổi thành con trỏ tới phần tử đầu**. Sau khi đổi, thông tin về độ dài mất hẳn. Hiện tượng này gọi là *decay* (thoái hóa).

Mảng **không phải** là con trỏ. Mảng là cả dãy ô nhớ, con trỏ là một ô 8 byte chứa địa chỉ. Chỉ là mảng rất dễ biến thành con trỏ.

```diagram array-decay
1. `sizeof` tính cả `\0`, `strlen` thì không.
2. `const char* p = s;` hay khi truyền `s` vào hàm: chỉ còn lại địa chỉ của phần tử đầu.
```

### Cách dùng

```cpp run
#include <cstring>
#include <iostream>
#include <span>

void f(int a[10]) { std::cout << sizeof(a) << "\n"; }      // thật ra là int* a, số 10 bị bỏ qua

template <std::size_t N>
void g(int (&a)[N]) { std::cout << sizeof(a) << " " << N << "\n"; }     // tham chiếu tới mảng: giữ được độ dài

void h(std::span<const int> s) { std::cout << s.size() << "\n"; }       // C++20: con trỏ kèm độ dài

int main() {
    int a[10] = {};
    std::cout << sizeof(a) << "\n";
    f(a);
    g(a);
    h(a);
}
```
```output
40
8
40 10
10
```

Cùng một mảng `a`, bốn kết quả:

- Trong `main`: 40 byte, đúng 10 số `int`.
- Trong `f`: 8 byte, kích thước của **một con trỏ**. Viết `int a[10]` ở tham số chỉ để trang trí, compiler đọc thành `int* a`.
- Trong `g`: 40, vì tham chiếu tới mảng không bị decay.
- Trong `h`: `std::span` gói sẵn địa chỉ và độ dài, nên không ai phải đoán.

### Bên dưới

Decay **không** tốn lệnh nào: địa chỉ của mảng cũng chính là địa chỉ của phần tử đầu, chỉ đổi kiểu. Mảng giữ nguyên là mảng trong vài trường hợp: `sizeof(a)`, `&a`, gắn vào tham chiếu tới mảng, và chuỗi hằng dùng để khởi tạo mảng `char`.

### Lỗi hay gặp

**Tính số phần tử bên trong hàm.** `sizeof(a) / sizeof(a[0])` với `a` là tham số cho 8 / 4 = 2, bất kể mảng dài bao nhiêu. Dùng `std::span`, hoặc truyền thêm độ dài.

**Trả về mảng cục bộ.** `return a;` với `int a[3]` trả về con trỏ tới vùng nhớ đã hết đời. Trả về `std::array` hoặc `std::vector`.

## 3. Mảng hai chiều

### Là gì

`int m[2][3]` là mảng 2 phần tử, mỗi phần tử lại là một mảng 3 số. Trong bộ nhớ nó vẫn chỉ là **6 số nằm liền nhau**, hết hàng này tới hàng kia.

```diagram array-2d
1. Bạn nghĩ về nó như một bảng 2 hàng, 3 cột.
2. Trong bộ nhớ là một dãy 6 số. Hàng 1 nằm ngay sau hàng 0.
3. `m[1][2]` nằm ở vị trí `1 * 3 + 2 = 5`. Muốn tính được thì phải biết **số cột**.
4. `int**` thì khác hẳn: một mảng con trỏ, mỗi hàng nằm ở một nơi riêng.
```

### Cách dùng

```cpp run
#include <iostream>
#include <vector>

int sum(const int m[][3], int rows) {               // phải ghi số cột
    int s = 0;
    for (int r = 0; r < rows; ++r)
        for (int c = 0; c < 3; ++c) s += m[r][c];   // đi hết hàng rồi mới sang hàng sau
    return s;
}

int main() {
    int m[2][3] = {{1, 2, 3}, {4, 5, 6}};
    std::cout << sum(m, 2) << " " << sizeof(m) << "\n";

    int rows = 2, cols = 3;                         // kích thước biết lúc chạy: tự tính chỉ số
    std::vector<int> v(rows * cols);
    v[1 * cols + 2] = 6;
    std::cout << v[5] << "\n";
}
```
```output
21 24
6
```

### Bên dưới

Decay chỉ bỏ **chiều ngoài cùng**: `int m[2][3]` đổi thành `int (*)[3]`, đọc là "con trỏ tới một mảng 3 số". Nó không đổi thành `int**`.

Đi theo hàng nhanh hơn đi theo cột nhiều lần với bảng lớn, vì CPU nạp bộ nhớ theo từng đoạn 64 byte liền nhau. Xem bài [Cache, pipeline](#/vi/l/cpu-cache).

### Khi nào dùng

Bảng nhỏ, kích thước cố định: mảng hai chiều hoặc `std::array<std::array<int, 3>, 2>`. Bảng lớn hoặc kích thước lúc chạy mới biết: một `std::vector` duy nhất, tự tính `r * cols + c`.

### Lỗi hay gặp

**Truyền `int m[2][3]` vào hàm nhận `int**`.** Không biên dịch được. Nếu cố ép kiểu, hàm sẽ đọc số `1` rồi coi nó là một địa chỉ.

**`vector<vector<int>>` cho bảng lớn.** Dùng được, nhưng mỗi hàng là một lần cấp phát riêng và nằm rải rác. Một vector phẳng nhanh hơn.

## 4. Chuỗi C

### Là gì

Một mảng `char` có ký tự đặc biệt `\0` (giá trị 0) đánh dấu điểm kết thúc. Độ dài **không được ghi ở đâu cả**. Muốn biết thì phải đếm từ đầu tới khi gặp `\0`.

```diagram cstring-null
1. `char s[] = "hello";` là 6 ký tự, không phải 5. Ký tự cuối là `\0`.
2. `strlen` đi từ đầu, đếm tới khi gặp `\0`: 5. Nó phải duyệt cả chuỗi, tức là O(n).
3. Nếu mất `\0`, `strlen` và `cout` không biết dừng, đọc tiếp sang bộ nhớ của người khác.
```

### Cách dùng

```cpp run
#include <cstdio>
#include <cstring>
#include <iostream>
#include <string>

int main() {
    char s[] = "hello";
    std::cout << sizeof(s) << " " << std::strlen(s) << "\n";    // 6 ô nhớ, 5 chữ

    const char* a = "abc";
    char b[] = "abc";
    std::cout << (std::strcmp(a, b) == 0) << "\n";              // so nội dung: 0 nghĩa là bằng nhau

    char small[4];
    int need = std::snprintf(small, sizeof small, "%s", "abcdef");
    std::cout << small << " " << need << "\n";                  // cắt cho vừa, luôn có \0, và báo cần bao nhiêu

    std::string t = "abc";                                      // cách nên dùng
    t += "def";
    std::cout << t << " " << t.size() << " " << (t == "abcdef") << "\n";
}
```
```output
6 5
1
abc 6
abcdef 6 1
```

### Bên dưới

Chuỗi trong ngoặc kép nằm ở vùng chỉ đọc. `const char* a = "abc"` trỏ thẳng tới đó. `char b[] = "abc"` chép ra một bản riêng trên stack nên sửa được.

`std::string` ghi độ dài ngay trong object, nên `size()` là O(1), và nó tự xin đủ chỗ khi nối thêm. Nó vẫn đặt một `\0` ở cuối để `c_str()` đưa được cho thư viện C.

### Khi nào dùng

Chỉ khi gọi thư viện C hoặc hệ điều hành. Còn lại dùng `std::string`, và `std::string_view` cho tham số chỉ đọc.

### Lỗi hay gặp

**Quên chỗ cho `\0`.** Xin `strlen(src)` byte là thiếu một:

```cpp bad run asan expect=AddressSanitizer
#include <cstring>
#include <iostream>

int main() {
    const char* src = "hello";
    char* copy = new char[std::strlen(src)];       // thiếu +1
    std::strcpy(copy, src);                        // ghi 6 byte vào chỗ chứa 5
    std::cout << copy << "\n";
    delete[] copy;
}
```

**Dùng `strcpy`, `strcat`, `sprintf`.** Chúng không biết đích rộng bao nhiêu, cứ ghi tới khi hết nguồn. Đây là lỗ hổng bảo mật kinh điển. Dùng `snprintf`, nó nhận kích thước đích.

**Tin rằng `strncpy` an toàn.** Khi nguồn dài bằng hoặc hơn `n`, nó **không** thêm `\0`:

```cpp run
#include <cstring>
#include <iostream>

int main() {
    char a[4];
    std::memcpy(a, "abcd", 4);                       // giống kết quả của strncpy(a, "abcdef", 4)
    std::cout << (a[3] == '\0') << "\n";             // 0: không có \0, in a ra là đọc lố
}
```
```output
0
```

**So sánh bằng `==`.** `p == "abc"` so hai **địa chỉ**, không so nội dung.

## 5. memcpy và memmove

### Là gì

Hai hàm chép `n` **byte** từ nguồn sang đích, không quan tâm trong đó là gì. Khác nhau ở một điểm: `memmove` cho phép hai vùng **chồng lên nhau**, `memcpy` thì không.

```diagram memmove-overlap
1. Chép 4 ký tự đầu sang vị trí 2. Vùng nguồn và vùng đích chồng nhau ở `c` và `d`.
2. Chép từ trái sang phải: `a` và `b` ghi đè lên `c` và `d` **trước khi** chúng được đọc. Kết quả hỏng.
3. `memmove` nhận ra chồng nhau nên chép từ phải sang trái. Mọi ký tự được đọc trước khi bị ghi đè.
```

### Cách dùng

```cpp run good
#include <cstring>
#include <iostream>

int main() {
    char s[] = "abcdef";
    std::memmove(s + 2, s, 4);          // chồng nhau: phải là memmove
    std::cout << s << "\n";

    int from[3] = {1, 2, 3}, to[3];
    std::memcpy(to, from, sizeof from); // hai mảng riêng: memcpy là đủ. Nhớ đơn vị là byte
    std::cout << to[2] << "\n";
}
```
```output
ababcd
3
```

### Bên dưới

`memcpy` được hứa là không chồng nhau, nên tự do chép theo thứ tự nào nhanh nhất, thường là từng khối 16, 32 byte. `memmove` phải so hai địa chỉ trước để chọn chiều, chỉ tốn thêm vài lệnh. Với kích thước nhỏ và biết trước, compiler thay luôn lời gọi bằng một hai lệnh máy.

### Khi nào dùng

Chỉ với kiểu **trivially copyable**: `int`, `double`, struct chỉ có dữ liệu thường. Kiểm tra bằng `std::is_trivially_copyable_v<T>`. Các kiểu còn lại dùng `std::copy`: nó gọi đúng phép gán của từng phần tử, và với kiểu đơn giản thì tự đổi thành `memmove`.

### Lỗi hay gặp

**`memcpy` trên object có con trỏ.** Chép byte của một `std::string` tạo ra hai object cùng tưởng mình sở hữu một vùng nhớ, dẫn tới double free.

**Nhầm số phần tử với số byte.** `memcpy(to, from, 3)` chỉ chép 3 byte, chưa hết một `int`.

**`memset(a, 1, sizeof a)` để gán 1 cho mảng `int`.** Mỗi **byte** thành 1, nên mỗi số thành 16843009. Dùng `std::fill`.

## 6. Kết hợp và so sánh

**Ai biết mảng dài bao nhiêu?** Quay lại câu hỏi ở đầu bài:

| | Độ dài nằm ở đâu | Mất khi nào |
|---|---|---|
| `int a[N]` | trong kiểu | khi decay thành con trỏ |
| `std::array<int, N>` | trong kiểu | không mất |
| `std::vector<int>` | trong object | không mất |
| chuỗi C | không lưu, phải đếm tới `\0` | khi thiếu `\0` |
| `std::string` | trong object | không mất |
| `std::span`, `std::string_view` | đi kèm con trỏ | không mất |

**Chọn loại mảng:**

| | `T a[N]` | `std::array<T, N>` | `std::vector<T>` |
|---|---|---|---|
| Phần tử nằm ở | tại chỗ | tại chỗ | heap |
| Kích thước | biết lúc biên dịch | biết lúc biên dịch | đổi được lúc chạy |
| Tự biến thành con trỏ | có | không | không |
| Gán, trả về từ hàm | không | được | được |
| Kiểm tra phạm vi | không | `at()` | `at()` |

**Chọn hàm chép:**

| | `memcpy` | `memmove` | `strcpy` | `std::copy` |
|---|---|---|---|---|
| Dừng khi | đủ số byte | đủ số byte | gặp `\0` | hết phạm vi |
| Vùng chồng nhau | UB | được | UB | chỉ khi đích ở trước nguồn |
| Dùng cho | kiểu trivially copyable | kiểu trivially copyable | chuỗi C | mọi kiểu |

**Đổi code C cũ sang an toàn hơn.** Cùng một việc, đọc tên và ghép lời chào:

```cpp
// Trước: ai cũng phải tự nhớ kích thước
void greet(char* out, const char* name) {
    char buf[16];
    strcpy(buf, "hello ");          // buf rộng 16
    strcat(buf, name);              // name dài thì tràn
    strcpy(out, buf);               // out rộng bao nhiêu?
}
```

```cpp run
#include <iostream>
#include <string>
#include <string_view>

std::string greet(std::string_view name) {      // độ dài đi kèm trong kiểu
    std::string out = "hello ";
    out += name;                                // tự xin thêm chỗ khi cần
    return out;
}

int main() {
    std::cout << greet("a name that is much longer than sixteen characters") << "\n";
}
```
```output
hello a name that is much longer than sixteen characters
```

Khi phải sửa một dự án lớn, đi từng bước: bật ASan và chạy hết test, thay các hàm không có kích thước (`strcpy`, `sprintf`) trước, đổi tham số con trỏ kèm độ dài thành `std::span`, rồi mới đổi cách lưu trữ sang `std::vector` và `std::string`.

## 7. Câu hỏi phỏng vấn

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

## 8. Trước khi vào phòng phỏng vấn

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
