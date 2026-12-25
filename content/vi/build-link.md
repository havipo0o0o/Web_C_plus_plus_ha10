# Quá trình biên dịch và link
@hook Từ file `.cpp` tới chương trình chạy được có bốn bước. Biết lỗi thuộc bước nào thì sửa trong một phút thay vì một buổi, và "undefined reference nghĩa là gì" là câu hỏi rất hay gặp.

## 1. Định nghĩa và cách hoạt động

- **Translation unit**: một file `.cpp` sau khi đã chèn mọi `#include`. Compiler xử lý từng cái **độc lập**.
- **Object file** (`.o`, `.obj`): lệnh máy cộng với bảng symbol, chưa chạy được.
- **Symbol**: tên của hàm hoặc biến mà linker nhìn thấy.
- **Linker**: ghép các object file và thư viện, điền địa chỉ cho mọi symbol.

```diagram build-pipeline
1. Mỗi file `.cpp` là một đơn vị riêng, không biết gì về nhau.
2. **Tiền xử lý**: chèn nội dung `#include`, thay macro, bỏ các nhánh `#if` không dùng.
3. **Biên dịch và hợp ngữ**: ra object file. `main.o` ghi "cần `add`" (U), `math.o` ghi "có `add`" (T).
4. **Link**: ghép lại, điền địa chỉ của `add` vào chỗ gọi.
```

### Bên dưới: name mangling

C++ cho phép nhiều hàm trùng tên, nhưng linker chỉ biết tên. Vì vậy compiler mã hóa kiểu tham số vào symbol. Với GCC và Clang:

| Khai báo | Symbol |
|---|---|
| `int add(int, int)` | `_Z3addii` |
| `double add(double, double)` | `_Z3adddd` |
| `extern "C" int add(int, int)` | `add` |

`extern "C"` tắt việc mã hóa, để code C hoặc ngôn ngữ khác gọi được. Đổi lại không overload được. Dùng `c++filt` để đọc symbol, `nm` để liệt kê.

```cpp run asm
#include <iostream>

int add(int a, int b) { return a + b; }
double add(double a, double b) { return a + b; }
extern "C" int c_add(int a, int b) { return a + b; }

int main() {
    std::cout << add(1, 2) << " " << add(1.5, 2.0) << " " << c_add(3, 4) << "\n";
}
```
```output
3 3.5 7
```

### ODR: quy tắc một định nghĩa

- Trong một đơn vị biên dịch: mỗi thứ định nghĩa nhiều nhất một lần.
- Trong cả chương trình: mỗi hàm và biến không `inline` có **đúng một** định nghĩa.
- Class, template, hàm `inline` được phép lặp ở nhiều đơn vị, nhưng phải **giống hệt nhau**. Khác nhau là UB, và thường không ai báo.

```cpp run
#include <iostream>

int counter();                      // khai báo: hứa là có ở đâu đó
int counter();                      // khai báo lại thoải mái

inline int version() { return 3; }  // inline: được định nghĩa ở nhiều .cpp

int counter() {                     // định nghĩa: chỉ một lần
    static int n = 0;
    return ++n;
}

int main() {
    counter();
    std::cout << counter() << " " << version() << "\n";
}
```
```output
2 3
```

### Thư viện tĩnh và động

- **Tĩnh** (`.a`, `.lib`): gói các object file. Linker chép phần cần dùng vào file chạy.
- **Động** (`.so`, `.dll`): nằm riêng, được nạp lúc chạy và dùng chung giữa các tiến trình. Lần gọi đầu đi qua bảng PLT/GOT để tìm địa chỉ.

## 2. Cách dùng và lưu ý

- Header chỉ chứa khai báo, class, template, hàm `inline`. Định nghĩa hàm thường để trong `.cpp`.
- Mỗi header có `#pragma once` hoặc include guard.
- Chỉ include thứ cần; dùng khai báo trước (`class Foo;`) khi chỉ cần con trỏ hoặc tham chiếu.

### Đọc lỗi: thuộc bước nào?

| Thông báo | Bước | Nguyên nhân hay gặp |
|---|---|---|
| `foo.h: No such file` | tiền xử lý | thiếu đường dẫn `-I` |
| `'x' was not declared` | biên dịch | thiếu include, sai tên |
| `undefined reference to 'f()'` | link | thiếu file `.cpp` hoặc thư viện, chưa viết thân hàm, chữ ký lệch |
| `multiple definition of 'f()'` | link | định nghĩa trong header mà không `inline` |
| `cannot open shared object file` | lúc chạy | không tìm thấy `.so` |

### Lỗi 1: nghĩ include guard ngăn được trùng định nghĩa

Include guard chỉ ngăn chèn hai lần trong **cùng một** `.cpp`. Hai file `.cpp` khác nhau vẫn mỗi file có một bản, và linker báo `multiple definition`. Sửa bằng `inline`, hoặc chuyển thân hàm sang `.cpp`.

### Lỗi 2: sai thứ tự thư viện tĩnh

`g++ -lmath main.o` có thể báo thiếu symbol: linker đọc từ trái sang phải, thấy `-lmath` khi chưa ai cần gì nên bỏ qua. Viết `g++ main.o -lmath`.

### Lỗi 3: hai class trùng tên ở hai file `.cpp`

Hai file mỗi file có một `struct Node` khác nhau, đều có hàm inline: vi phạm ODR, linker chọn bừa một bản. Đặt vào **anonymous namespace**.

### Lỗi 4: hai class include lẫn nhau

`a.h` include `b.h` và ngược lại thì một bên sẽ thiếu khai báo. Dùng khai báo trước ở một bên và include trong `.cpp`.

## 3. So sánh

| | Thư viện tĩnh | Thư viện động |
|---|---|---|
| Kích thước file chạy | lớn | nhỏ |
| Cập nhật | phải link lại | thay file `.so` nếu ABI không đổi |
| RAM khi nhiều tiến trình dùng | mỗi tiến trình một bản | dùng chung phần code |
| Triển khai | một file, đơn giản | phải kèm đúng phiên bản |
| Gọi hàm | trực tiếp | thêm một bước gián tiếp |

| | Khai báo | Định nghĩa |
|---|---|---|
| Hàm | `int f(int);` | `int f(int x) { return x; }` |
| Biến toàn cục | `extern int n;` | `int n = 5;` |
| Class | `class A;` | `class A { ... };` |
| Số lần | tùy ý | theo ODR |

| | `#include "x.h"` | `#include <x>` |
|---|---|---|
| Tìm ở | thư mục hiện tại trước, rồi hệ thống | thư mục hệ thống và `-I` |
| Dùng cho | header của dự án | thư viện |

## 4. Câu hỏi phỏng vấn

### [bl-steps] [fresher] Các bước từ file .cpp tới file chạy được là gì?
@short
Có bốn bước. Tiền xử lý chèn include và thay macro. Biên dịch kiểm tra cú pháp, kiểu, tối ưu và sinh assembly. Hợp ngữ đổi assembly thành object file. Cuối cùng linker ghép các object file với thư viện, điền địa chỉ cho các symbol để ra file chạy.
@detail
Lệnh tương ứng với GCC: `-E` dừng sau tiền xử lý, `-S` ra assembly, `-c` ra object file.
@follow Vì sao sửa một file .cpp chỉ phải biên dịch lại file đó? :: Vì mỗi file là một đơn vị độc lập. Object file của các file khác vẫn dùng được, chỉ cần link lại. Sửa header thì mọi file include nó phải biên dịch lại.
@trap Gộp thành "compile rồi run".
@key
- tiền xử lý
- biên dịch, hợp ngữ
- link
- mỗi .cpp độc lập

### [bl-undefined] [fresher] Lỗi "undefined reference" nghĩa là gì? Sửa thế nào?
@short
Là lỗi của linker: có chỗ dùng một hàm hoặc biến đã khai báo, nhưng không tìm thấy định nghĩa ở object file hay thư viện nào. Em kiểm tra: đã viết thân hàm chưa, file cpp hoặc thư viện đó có trong lệnh link không, chữ ký có khớp không, và có phải là hàm C thiếu extern "C" không.
@detail
Hai trường hợp hay gây bối rối:

- Template định nghĩa trong `.cpp`.
- `undefined reference to 'vtable for X'`: còn một hàm ảo chưa có thân.
@follow Khác gì với lỗi "was not declared"? :: Đó là lỗi biên dịch: compiler chưa từng thấy tên đó, thường do thiếu include.
@trap Trả lời "thêm #include".
@key
- lỗi của linker
- có khai báo, không có định nghĩa
- thiếu file, thư viện, sai chữ ký

### [bl-guard] [junior] Include guard để làm gì? #pragma once khác gì?
@short
Để một header được chèn nhiều lần trong cùng một file cpp cũng chỉ có tác dụng một lần, tránh lỗi định nghĩa lại class. #pragma once làm cùng việc đó, ngắn hơn và không lo trùng tên macro, nhưng không nằm trong chuẩn, dù compiler nào phổ biến cũng hỗ trợ. Cả hai không ngăn được lỗi multiple definition lúc link.
@detail
Header bị chèn hai lần thường do gián tiếp: `a.h` và `b.h` cùng include `c.h`.
@follow Khi nào #pragma once gặp vấn đề? :: Khi cùng một file có hai bản copy ở hai đường dẫn, hoặc qua liên kết tượng trưng, compiler có thể coi là hai file khác nhau.
@trap Nói include guard ngăn được multiple definition.
@key
- chèn một lần trong một .cpp
- không giúp gì lúc link
- pragma once không thuộc chuẩn

### [bl-static-dynamic] [junior] Thư viện tĩnh và thư viện động khác nhau thế nào?
@short
Thư viện tĩnh được chép vào file chạy lúc link, nên triển khai đơn giản nhưng file to và muốn cập nhật phải build lại. Thư viện động nằm riêng, nạp lúc chạy, dùng chung giữa các tiến trình và thay được mà không build lại, miễn là ABI không đổi. Đổi lại phải lo đúng phiên bản và đường dẫn.
@detail
Trên Linux, `ldd app` liệt kê thư viện động mà chương trình cần. Tìm theo `RPATH`, `LD_LIBRARY_PATH`, rồi thư mục hệ thống.
@follow dlopen dùng để làm gì? :: Để nạp thư viện khi đang chạy, thường cho plugin. Hàm tạo của plugin phải là extern "C" để tìm được theo tên.
@trap Nói thư viện động luôn tiết kiệm RAM hơn, kể cả khi chỉ một chương trình dùng.
@key
- chép vào lúc link, nạp lúc chạy
- kích thước, cập nhật
- ABI, đường dẫn

### [bl-mangling] [middle] Name mangling là gì? extern "C" làm gì?
@short
Vì C++ có overload và namespace, compiler mã hóa tên đầy đủ và kiểu tham số vào symbol để linker phân biệt. Cách mã hóa tùy ABI, nên GCC và MSVC khác nhau. extern "C" tắt việc này, dùng tên trơn như C, để code C hoặc ngôn ngữ khác gọi được. Đổi lại, hàm đó không overload được.
@detail
Header dùng cho cả C và C++:

`#ifdef __cplusplus` `extern "C" {` `#endif` … rồi đóng lại tương tự.

Kiểu trả về không nằm trong symbol của hàm thường, nên hai file khai báo khác kiểu trả về vẫn link được và hỏng lúc chạy.
@follow Bên trong hàm extern "C" có dùng được class, template không? :: Được, extern "C" chỉ ảnh hưởng tới tên và cách gọi. Nhưng không để exception thoát ra khỏi nó.
@trap Nói extern "C" "biên dịch bằng trình biên dịch C".
@key
- mã hóa tham số vào tên
- phân biệt overload
- extern "C" cho C gọi
- tùy ABI

### [bl-odr] [middle] ODR là gì? Vi phạm thì sao?
@short
Là quy tắc một định nghĩa: mỗi hàm và biến thường chỉ có một định nghĩa trong cả chương trình. Class, template và hàm inline được lặp ở nhiều file nhưng phải giống hệt nhau. Trùng hàm thường thì linker báo lỗi, còn hai bản inline khác nhau thì là UB mà không ai báo, linker chọn bừa một bản.
@detail
Nguồn hay gặp trong thực tế: biên dịch hai phần với macro khác nhau (`NDEBUG`, cỡ `struct` phụ thuộc `#ifdef`), rồi link chung.

Bật LTO với `-Wodr` để GCC cảnh báo.
@follow Phòng thế nào? :: Đặt thứ chỉ dùng trong một file cpp vào anonymous namespace, và dùng cùng một bộ cờ biên dịch cho mọi thư viện.
@trap Nói mọi vi phạm ODR đều bị linker bắt.
@key
- một định nghĩa cho hàm, biến thường
- inline, class phải giống hệt
- vi phạm có thể im lặng
- anonymous namespace

### [bl-abi] [senior] ABI là gì? Thay đổi nào làm vỡ ABI của một thư viện?
@short
ABI là giao kèo ở mức lệnh máy: layout của class, thứ tự vtable, tên symbol, cách truyền tham số. Vỡ ABI nghĩa là chương trình cũ chạy sai với thư viện mới dù không sửa code. Thêm thành viên dữ liệu, thêm hay đổi thứ tự hàm ảo, đổi chữ ký hàm đều làm vỡ. Thêm hàm thường, không ảo, thì an toàn.
@detail
Cách giữ ổn định: pimpl, giao diện C, dành sẵn chỗ trống, và đánh số phiên bản `.so` (soname).

Đổi kiểu trả về hoặc thân hàm inline cũng nguy hiểm, vì bản cũ đã được chép vào chương trình của người dùng.
@follow Sự cố nổi tiếng về ABI trong GCC là gì? :: GCC 5 đổi std::string từ copy-on-write sang SSO. Vì vậy có macro _GLIBCXX_USE_CXX11_ABI, và link lẫn hai kiểu thì báo undefined reference có chữ cxx11.
@trap Nhầm ABI với API.
@key
- mức lệnh máy, không phải code
- layout, vtable, symbol
- thêm thành viên hay hàm ảo thì vỡ
- pimpl, soname

### [bl-speed] [senior] Dự án build mất 30 phút. Bạn làm gì để giảm?
@short
Em đo trước, bằng -ftime-trace và log của Ninja, xem file nào và header nào tốn nhất. Rồi giảm phụ thuộc: khai báo trước, bỏ include thừa, pimpl cho header hay đổi. Tiếp theo là ccache, precompiled header cho thư viện ít đổi, và build song song. Khâu link chậm thì đổi sang lld hoặc mold.
@detail
Chỉ số đáng nhìn: build **tăng dần** sau khi sửa một file, vì đó là việc lập trình viên chờ nhiều nhất.

Module của C++20 giải quyết gốc rễ vấn đề include, nhưng công cụ build còn đang hoàn thiện.
@follow Unity build là gì, có hại gì? :: Gộp nhiều cpp thành một để header chỉ xử lý một lần. Nhanh khi build toàn bộ, nhưng chậm khi sửa một file, và dễ lộ xung đột tên.
@trap Trả lời "mua máy mạnh hơn" trước tiên.
@key
- đo trước
- giảm include, khai báo trước
- ccache, PCH, song song
- linker nhanh hơn

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Tiền xử lý → biên dịch → hợp ngữ → link.
2. Mỗi `.cpp` được biên dịch độc lập.
3. `undefined reference`: có khai báo, thiếu định nghĩa, lỗi của linker.
4. Include guard không ngăn được `multiple definition`.
5. `extern "C"` tắt mã hóa tên.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| translation unit | trans-LÊY-shừn IU-nịt | Each translation unit is compiled separately. |
| linker | LINH-cờ | The linker resolves the symbols. |
| undefined reference | ăn-đi-FAIND RE-frần(s) | An undefined reference means the definition is missing. |
| forward declaration | FO-wờđ đe-clờ-RÊY-shừn | A forward declaration avoids an extra include. |
| shared library | she-ờđ LAI-brơ-ri | A shared library is loaded at run time. |

**Đọc thêm:** [Phases of translation](https://en.cppreference.com/w/cpp/language/translation_phases) · [Definitions and ODR](https://en.cppreference.com/w/cpp/language/definition) · [Core Guidelines: Source files](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-source)
