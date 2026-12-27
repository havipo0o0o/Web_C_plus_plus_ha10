# Quá trình biên dịch và link
@hook Từ file `.cpp` tới chương trình chạy được có bốn bước. Biết lỗi thuộc bước nào thì sửa trong một phút thay vì một buổi.

## Tổng quan

CPU không hiểu C++. Nó chỉ hiểu lệnh máy, tức là những con số. Vì vậy file bạn viết phải đi qua một dây chuyền, mỗi công đoạn đưa nó tới gần máy hơn một chút.

Khi gõ `g++ main.cpp calc.cpp -o app`, trông như một việc, nhưng bên trong có bốn bước nối tiếp nhau:

```diagram build-pipeline
1. Mỗi file `.cpp` là một đơn vị riêng, không biết gì về nhau.
2. **Tiền xử lý**: chèn nội dung `#include`, thay macro, bỏ các nhánh `#if` không dùng.
3. **Biên dịch và hợp ngữ**: ra object file. `main.o` ghi "cần `add`" (U), `calc.o` ghi "có `add`" (T).
4. **Link**: ghép lại, điền địa chỉ của `add` vào chỗ gọi.
```

Điểm quan trọng nhất của cả bài: compiler dịch **từng file một**, và khi dịch file này nó không hề mở file kia. Những thứ hay làm người mới bối rối, như vì sao cần header, "undefined reference" là gì, "multiple definition" từ đâu ra, đều bắt nguồn từ điểm này.

```map
Tiền xử lý :: Chèn header, thay macro. Chỉ là thao tác trên chữ.
Biên dịch :: Dịch từng file thành lệnh máy, file nào biết file đó.
Link và symbol :: Nối chỗ gọi hàm với chỗ có thân hàm.
ODR :: Luật mỗi hàm, mỗi biến chỉ có một định nghĩa.
Name mangling :: Vì sao tên hàm biến thành _Z3addii.
Thư viện tĩnh và động :: Dùng code đã dịch sẵn: chép vào, hoặc nạp lúc chạy.
```

Ba phần đầu là ba công đoạn, học theo đúng thứ tự. Ba phần sau là luật và công cụ đi kèm bước link.

## 1. Tiền xử lý

### Là gì

Công đoạn đầu tiên, do **preprocessor** làm. Nó đọc các dòng bắt đầu bằng `#` và sửa **chữ** trong file trước khi compiler nhìn thấy. Nó không hiểu C++. Với nó, file chỉ là một dãy chữ.

Có ba việc chính:

- `#include "calc.h"`: mở file `calc.h` và chép **nguyên nội dung** vào đúng dòng đó.
- `#define N 10`: từ đây trở xuống, gặp chữ `N` thì thay bằng `10`.
- `#if`, `#ifdef`: giữ lại hoặc bỏ đi một đoạn chữ.

Kết quả là một file chữ dài, gọi là **translation unit** (đơn vị biên dịch). Đó mới là thứ compiler thật sự đọc.

### Cách dùng

```cpp run
#include <iostream>             // chép cả thư viện vào ra vào đây

#define GREETING "hi"           // gặp GREETING thì thay bằng "hi"
#ifdef _WIN32
#define SYSTEM "Windows"        // chỉ giữ dòng này khi build trên Windows
#else
#define SYSTEM "not Windows"
#endif

int main() {
    std::cout << GREETING << ", " << SYSTEM << "\n";
}
```
```output
hi, not Windows
```

Tới lúc compiler đọc, dòng trong `main` đã là `std::cout << "hi" << ", " << "not Windows" << "\n";`. Hai cái tên `GREETING` và `SYSTEM` không còn tồn tại nữa.

`#include` có hai kiểu viết, khác nhau ở chỗ tìm:

| | `#include "x.h"` | `#include <x>` |
|---|---|---|
| Tìm ở | thư mục của file hiện tại trước, rồi mới tới hệ thống | thư mục hệ thống và các thư mục `-I` |
| Dùng cho | header của dự án | thư viện |

**Chặn chèn hai lần.** Giả sử `a.h` và `b.h` đều chèn `point.h`, còn `main.cpp` chèn cả `a.h` lẫn `b.h`. Lúc đó `struct Point` xuất hiện hai lần trong cùng một đơn vị biên dịch, và compiler báo `redefinition of 'struct Point'`. Vì vậy mỗi header cần một **include guard**:

```cpp
#ifndef POINT_H                 // lần đầu: chưa có POINT_H nên đi tiếp
#define POINT_H                 // đánh dấu là đã chèn
struct Point { int x, y; };
#endif                          // lần sau: nhảy thẳng tới đây, không chép gì
```

Viết `#pragma once` ở dòng đầu header cũng cho kết quả đó, gọn hơn và không lo trùng tên. Nó không nằm trong chuẩn nhưng mọi compiler phổ biến đều hỗ trợ.

### Bên dưới

Lệnh `g++ -E main.cpp` dừng lại ngay sau bước này và in ra kết quả. Khi không hiểu một macro biến thành cái gì, đây là cách nhìn thẳng vào nó.

Bạn sẽ thấy một file 10 dòng có `#include <iostream>` phình lên vài chục nghìn dòng. Dự án có 500 file `.cpp` thì compiler phải đọc lại chừng ấy dòng 500 lần. Đây là lý do lớn nhất làm C++ build chậm.

### Lỗi hay gặp

**`fatal error: calc.h: No such file or directory`.** Preprocessor không tìm thấy file. Sửa đường dẫn, hoặc thêm thư mục bằng `-I`.

**Hai header chèn lẫn nhau.** `a.h` chèn `b.h`, `b.h` lại chèn `a.h`. Include guard chặn được vòng lặp vô hạn, nhưng một trong hai file sẽ được đọc khi file kia chưa có gì, nên báo "chưa khai báo". Cách sửa: ở một bên, bỏ `#include` và chỉ viết khai báo trước `class A;` (giải thích ở phần sau).

**Đặt tên file trùng với header của hệ thống.** Đừng gọi header của mình là `math.h`, `string.h` hay `time.h`. Chỉ cần lệnh build có `-I.` là các header chuẩn có thể vớ nhầm file của bạn, và bạn nhận hàng trăm dòng lỗi ở những file chưa từng mở.

## 2. Biên dịch

### Là gì

Compiler nhận **một** đơn vị biên dịch, kiểm tra cú pháp và kiểu, rồi sinh lệnh máy. Kết quả là một **object file** (`main.o`, trên Windows là `main.obj`). File này đã là lệnh máy nhưng chưa chạy được, vì còn thiếu các hàm nằm ở file khác.

Khi dịch `main.cpp`, compiler không mở `calc.cpp`. Vậy làm sao nó biết `add(1, 2)` viết đúng? Nhờ **khai báo**:

- **Khai báo** (declaration) là lời hứa: "có một hàm tên `add`, nhận hai `int`, trả về `int`". Chừng đó đủ để kiểm tra lời gọi.
- **Định nghĩa** (definition) là hàng thật: có thân hàm, có ô nhớ cho biến.

Header sinh ra vì lý do này. Nó là chỗ để chung các lời hứa, để file nào cần thì chép về.

### Cách dùng

```cpp run
#include <iostream>

int add(int a, int b);                  // khai báo: hứa là hàm này có ở đâu đó

int main() {
    std::cout << add(2, 3) << "\n";     // compiler mới thấy lời hứa, và vậy là đủ
}

int add(int a, int b) {                 // định nghĩa: thực hiện lời hứa
    return a + b;
}
```
```output
5
```

Ở đây thân hàm nằm ngay bên dưới, nhưng nó có thể nằm ở một file khác. Compiler dịch `main` xong mà không cần quan tâm.

| | Khai báo | Định nghĩa |
|---|---|---|
| Hàm | `int f(int);` | `int f(int x) { return x; }` |
| Biến toàn cục | `extern int n;` | `int n = 5;` |
| Class | `class A;` | `class A { ... };` |
| Được viết mấy lần | bao nhiêu cũng được | một lần (xem phần ODR) |

**Khai báo trước một class.** `class Foo;` chỉ nói "Foo là một class". Vậy đã đủ để dùng `Foo*` và `Foo&`, vì con trỏ nào cũng to như nhau, compiler không cần biết bên trong `Foo` có gì. Muốn tạo object, gọi hàm thành viên hay viết `sizeof(Foo)` thì mới cần định nghĩa đầy đủ. Header nào chỉ cần con trỏ thì dùng khai báo trước thay cho `#include`, build sẽ nhanh hơn.

### Bên dưới

Trong object file có ba thứ:

1. **Lệnh máy** của các hàm trong file.
2. **Bảng symbol**: danh sách tên mà file này có, và tên nó còn thiếu.
3. **Chỗ trống cần điền** (relocation): ở lệnh gọi `add`, compiler chưa biết `add` nằm ở địa chỉ nào, nên để trống và ghi chú "điền địa chỉ của `add` vào đây".

Bước này gồm hai bước nhỏ: compiler dịch C++ ra assembly (dừng ở đây bằng `g++ -S`), rồi assembler đổi assembly thành lệnh máy (`g++ -c`).

### Lỗi hay gặp

**`'add' was not declared in this scope`.** Compiler chưa thấy lời hứa nào về `add`. Thiếu `#include`, gõ sai tên, hoặc khai báo nằm **bên dưới** chỗ dùng (compiler đọc từ trên xuống).

**Để thân template trong file `.cpp`.** Template không phải là hàm mà là cái khuôn để sinh hàm. Compiler phải nhìn thấy khuôn ở đúng nơi dùng thì mới sinh được, nên thân template phải nằm trong header. Xem bài [Template](#/vi/l/templates).

## 3. Link và symbol

### Là gì

**Linker** gom các object file lại thành một chương trình. Việc chính của nó là nối **chỗ cần** với **chỗ có**. **Symbol** là tên của hàm hoặc biến mà linker nhìn thấy.

```diagram symbol-resolve
1. Mỗi object file có hai danh sách: **có** gì (T) và **thiếu** gì (U).
2. `main.o` thiếu `add`, `calc.o` có `add`. Khớp: linker điền địa chỉ vào lệnh gọi.
3. `sub` thì không file nào có: `undefined reference to 'sub'`.
4. Nếu hai file cùng có `add`, linker không biết chọn file nào: `multiple definition of 'add'`.
```

### Cách dùng

Tách hai bước ra để thấy rõ:

```text
g++ -c main.cpp              // biên dịch, ra main.o
g++ -c calc.cpp              // biên dịch, ra calc.o
g++ main.o calc.o -o app     // link
```

Tách như vậy có lợi: sửa `calc.cpp` thì chỉ phải dịch lại nó rồi link lại, không đụng tới `main.cpp`. Các công cụ như CMake, Make, Ninja làm đúng việc này: xem file nào thay đổi rồi chỉ dịch lại file đó.

### Bên dưới

Lệnh `nm` in bảng symbol của một object file:

```text
$ nm main.o
                 U _Z3addii        // U: undefined, còn thiếu
0000000000000000 T main            // T: có ở đây, trong vùng .text
```

Khi gặp lỗi link, `nm` cho bạn biết ngay file nào có, file nào thiếu. Vì sao `add` hiện thành `_Z3addii` thì ở phần Name mangling.

### Lỗi hay gặp

**`undefined reference to 'add(int, int)'`.** Có lời hứa nhưng không ai thực hiện. Tìm nguyên nhân theo thứ tự này:

1. Quên đưa `calc.cpp` vào lệnh build hoặc vào CMake.
2. Khai báo rồi nhưng chưa viết thân hàm.
3. Chữ ký lệch nhau: header ghi `add(int, int)`, file `.cpp` lại viết `add(int, long)`. Với hàm thành viên thì hay quên `Foo::` ở trước tên.
4. Thiếu thư viện, ví dụ chưa có `-lcalc`.

**`multiple definition of 'add(int, int)'`.** Có hai định nghĩa. Thường là do viết thân hàm trong header mà không có `inline`. Phần ODR giải thích kỹ.

**Đặt thư viện tĩnh trước file cần nó.** `g++ -lcalc main.o` có thể báo thiếu symbol. Linker đọc từ trái sang phải: gặp `-lcalc` khi chưa ai thiếu gì nên nó bỏ qua, tới `main.o` mới biết là cần thì đã muộn. Viết `g++ main.o -lcalc`.

## 4. ODR

### Là gì

**One Definition Rule**, luật một định nghĩa: mỗi hàm và mỗi biến có **đúng một** định nghĩa trong cả chương trình. Khai báo thì bao nhiêu lần cũng được.

Lý do dễ hiểu: có hai thân hàm `add` khác nhau thì linker biết nối vào cái nào?

Nhưng luật này có ngoại lệ, vì class, template và hàm nhỏ thường nằm trong header, mà header bị chép vào nhiều file `.cpp`:

| Thứ được định nghĩa | Trong một file `.cpp` | Trong cả chương trình |
|---|---|---|
| Hàm thường, biến toàn cục | một lần | một lần |
| Class, `enum` | một lần | nhiều lần, phải **giống hệt nhau** |
| Template, hàm `inline`, biến `inline` | một lần | nhiều lần, phải **giống hệt nhau** |

### Cách dùng

```cpp run
#include <iostream>

int counter();                          // khai báo
int counter();                          // khai báo lại, không sao

// inline: header được chép vào nhiều file cũng không sao
inline int version() { return 3; }

int counter() {                         // định nghĩa: chỉ một lần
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

Quy tắc đi kèm: **trong header chỉ để** khai báo, class, template, và hàm có `inline`. Hàm thành viên viết thân ngay trong class thì tự động là `inline`.

### Bên dưới

Với hàm `inline`, compiler đánh dấu symbol là **weak** (chữ `W` khi xem bằng `nm`). Gặp nhiều bản weak trùng tên, linker giữ một bản và bỏ các bản còn lại. Nó **không so sánh** nội dung. Vì vậy nếu các bản khác nhau, sẽ không có thông báo nào cả.

### Lỗi hay gặp

**Tưởng include guard ngăn được `multiple definition`.** Include guard chỉ ngăn chép hai lần trong **cùng một** file `.cpp`. Hai file `.cpp` khác nhau cùng chèn header thì mỗi file vẫn có một bản, và linker thấy hai bản. Phải thêm `inline`, hoặc chuyển thân hàm sang `.cpp`.

**Hai class trùng tên ở hai file `.cpp`.** Đây là lỗi khó tìm nhất trong bài:

```cpp
// list.cpp
struct Node { int value; Node() : value(0) {} };

// tree.cpp
struct Node { int value; Node* left; Node() : value(0), left(nullptr) {} };
```

Constructor viết trong class là `inline`, nên cả hai file cùng tạo symbol `Node::Node()`. Linker giữ một bản, ví dụ bản của `tree.cpp`. Khi `list.cpp` tạo `Node` 4 byte, nó gọi nhầm constructor dành cho `Node` 16 byte và ghi đè lên vùng nhớ bên cạnh. Không có lỗi biên dịch, không có lỗi link. Cách tránh: thứ gì chỉ dùng trong một file `.cpp` thì đặt vào **anonymous namespace**, xem bài [static, extern và linkage](#/vi/l/static-linkage).

## 5. Name mangling

### Là gì

C++ cho phép nhiều hàm cùng tên `add`, miễn khác tham số. Nhưng linker chỉ so **tên**, nó không biết kiểu. Hai symbol cùng tên `add` thì loạn.

Giải pháp: compiler **mã hóa kiểu tham số vào tên**. Việc này gọi là name mangling. Với GCC và Clang:

| Khai báo | Symbol | Đọc là |
|---|---|---|
| `int add(int, int)` | `_Z3addii` | `_Z`, tên dài `3` chữ, `add`, hai `i` là hai `int` |
| `double add(double, double)` | `_Z3adddd` | hai chữ `d` cuối là hai `double` |
| `extern "C" int add(int, int)` | `add` | không mã hóa |

### Cách dùng

`extern "C"` bảo compiler đừng mã hóa tên hàm này. Cần nó khi code C, Python, Rust hay một chương trình khác phải tìm hàm theo đúng tên.

```cpp run asm
#include <iostream>

int add(int a, int b) { return a + b; }                     // _Z3addii
double add(double a, double b) { return a + b; }            // _Z3adddd
extern "C" int c_add(int a, int b) { return a + b; }        // c_add

int main() {
    std::cout << add(1, 2) << " " << add(1.5, 2.0) << " " << c_add(3, 4) << "\n";
}
```
```output
3 3.5 7
```

Bấm "Xem assembly" để thấy ba tên này trong kết quả thật. Đổi ngược từ symbol ra tên dễ đọc thì dùng `c++filt _Z3addii`.

### Bên dưới

Kiểu trả về **không** nằm trong tên của hàm thường. Vì vậy hai hàm chỉ khác kiểu trả về không thể cùng tồn tại: chúng sẽ có cùng symbol.

Mỗi hãng mã hóa một kiểu. GCC và Clang giống nhau, MSVC khác hẳn. Đây là một lý do thư viện C++ build bằng MSVC không link được với code build bằng GCC.

### Lỗi hay gặp

**Gọi thư viện C mà quên `extern "C"`.** Thư viện có symbol `foo`, còn C++ lại đi tìm `_Z3fooi`, nên báo `undefined reference to 'foo(int)'` dù đã link đúng thư viện. Header của C thường tự lo việc này:

```cpp
#ifdef __cplusplus              // chỉ có khi biên dịch bằng C++
extern "C" {
#endif
int foo(int);
#ifdef __cplusplus
}
#endif
```

**Overload hàm `extern "C"`.** Không được, vì hai hàm sẽ có cùng một tên thô.

## 6. Thư viện tĩnh và động

### Là gì

Thư viện là một gói object file người khác đã dịch sẵn. Có hai cách đưa nó vào chương trình của bạn:

- **Tĩnh** (`.a`, trên Windows là `.lib`): linker **chép** phần cần dùng vào file chạy.
- **Động** (`.so`, trên Windows là `.dll`): file chạy chỉ ghi lại "cần `libcalc.so`". Tới lúc **chạy**, hệ điều hành mới tìm file đó và nạp vào.

```diagram static-shared-lib
1. **Tĩnh**: mỗi chương trình mang theo một bản riêng, cả trong file lẫn trong RAM.
2. **Động**: file chạy nhỏ. Hai chương trình dùng chung một bản code trong RAM.
3. Thư viện có bản vá: bản động chỉ cần thay file `.so`. Bản tĩnh phải link lại từng chương trình.
```

### Cách dùng

```text
ar rcs libcalc.a calc.o                     // tạo thư viện tĩnh
g++ -shared -fPIC calc.cpp -o libcalc.so    // tạo thư viện động
g++ main.o -L. -lcalc -o app                // dùng: -L là nơi tìm, -lcalc là libcalc
```

`-lcalc` tự thêm chữ `lib` ở đầu và đuôi `.so` hoặc `.a`. Có cả hai thì GCC ưu tiên bản động.

### Bên dưới

Khi biên dịch, chưa ai biết `libcalc.so` sẽ được nạp vào địa chỉ nào. Vì vậy lời gọi `add` đi vòng qua một bảng địa chỉ (tên gọi là PLT và GOT). Hệ thống tìm địa chỉ thật rồi ghi vào bảng một lần, lúc nạp thư viện hoặc ở lần gọi đầu tiên. Sau đó mỗi lần gọi chỉ là đọc bảng rồi nhảy, chi phí thêm rất nhỏ.

**ABI** (application binary interface) là thỏa thuận ở mức lệnh máy giữa chương trình và thư viện: struct to bao nhiêu byte, thành viên nằm ở vị trí nào, hàm ảo xếp thứ tự ra sao, symbol tên gì. Thay file `.so` mà ABI đổi thì chương trình cũ chạy sai, dù không có lỗi biên dịch nào. Ví dụ thư viện mới thêm một thành viên vào struct công khai: chương trình cũ vẫn cấp phát 8 byte, còn thư viện mới ghi 12 byte vào đó.

### Khi nào dùng

- **Tĩnh**: muốn giao đúng một file chạy, không lo máy người dùng thiếu gì.
- **Động**: nhiều chương trình dùng chung, muốn vá thư viện mà không build lại, hoặc nạp plugin lúc chạy.

### Lỗi hay gặp

**`error while loading shared libraries: libcalc.so: cannot open shared object file`.** Build xong, chạy mới lỗi. Linker tìm thấy thư viện nhờ `-L`, nhưng lúc chạy hệ thống không tìm ở đó. Gõ `ldd app` để xem file nào thiếu. Cách sửa: cài thư viện vào thư mục hệ thống, ghi đường dẫn vào file chạy bằng `-Wl,-rpath,...`, hoặc đặt `LD_LIBRARY_PATH` khi thử nghiệm.

## 7. Kết hợp và so sánh

**Đi theo một hàm qua cả dây chuyền.** Dự án nhỏ gồm ba file:

```cpp
// calc.h
#pragma once
int add(int a, int b);                          // chỉ khai báo
inline int twice(int x) { return 2 * x; }  // hàm nhỏ trong header thì cần inline

// calc.cpp
#include "calc.h"
int add(int a, int b) { return a + b; }         // định nghĩa duy nhất

// main.cpp
#include "calc.h"
int main() { return add(1, twice(2)); }
```

1. **Tiền xử lý**: `calc.h` được chép vào cả hai file `.cpp`. Mỗi file giờ có lời hứa về `add` và một bản `twice`.
2. **Biên dịch** `main.cpp`: thấy lời hứa nên cho gọi `add`, ghi "thiếu `_Z3addii`". `twice` có thân nên tự có, đánh dấu weak.
3. **Biên dịch** `calc.cpp`: ghi "có `_Z3addii`", và cũng có thể có một bản `twice` weak.
4. **Link**: nối `_Z3addii` với `calc.o`, giữ một bản `twice`. Xong.

**Nhìn lỗi, biết bước:**

| Thông báo | Bước | Việc cần làm |
|---|---|---|
| `foo.h: No such file` | tiền xử lý | sửa đường dẫn, thêm `-I` |
| `'x' was not declared` | biên dịch | thêm `#include`, sửa tên |
| `undefined reference to 'f()'` | link | thêm file `.cpp` hoặc thư viện, viết thân hàm, sửa chữ ký |
| `multiple definition of 'f()'` | link | thêm `inline`, hoặc chuyển thân hàm sang `.cpp` |
| `cannot open shared object file` | lúc chạy | chỉ chỗ để tìm file `.so` |

**Để cái gì ở đâu?**

| Trong header | Trong `.cpp` |
|---|---|
| khai báo hàm, `extern` biến | thân hàm, định nghĩa biến |
| class, `enum` | hàm và class phụ, đặt trong anonymous namespace |
| template, hàm `inline`, `constexpr` | những `#include` mà chỉ thân hàm mới cần |

**Thư viện tĩnh hay động:**

| | Tĩnh | Động |
|---|---|---|
| Kích thước file chạy | lớn | nhỏ |
| Cập nhật thư viện | phải link lại | thay file `.so`, nếu ABI không đổi |
| RAM khi nhiều tiến trình dùng | mỗi tiến trình một bản | dùng chung phần code |
| Triển khai | một file, đơn giản | phải kèm đúng phiên bản |
| Gọi hàm | trực tiếp | thêm một bước gián tiếp |

**Dự án build quá lâu thì sao?** Giờ bạn đã biết thời gian mất ở đâu, nên các cách chữa đều có lý do: bớt `#include` trong header và dùng khai báo trước (bớt chữ phải đọc lại), precompiled header hoặc C++20 modules (đọc một lần), `ccache` (không dịch lại thứ không đổi), build song song, và giảm template sinh lặp ở nhiều file.

## 8. Câu hỏi phỏng vấn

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

## 9. Trước khi vào phòng phỏng vấn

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
