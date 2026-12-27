# Macro, inline, const, constexpr
@hook Bốn từ này hay bị hỏi chung vì đều dính tới hằng số và hàm nhỏ. Thật ra mỗi từ làm một việc khác hẳn nhau.

## Tổng quan

Bốn từ này hay bị lẫn vì chúng cùng xuất hiện quanh hằng số và hàm nhỏ. Hãy gắn mỗi từ với một hình ảnh:

- **Macro** là lệnh *tìm và thay* trong Word: thay chữ, không cần hiểu nghĩa.
- **const** là tem niêm phong: "đừng mở ra sửa".
- **constexpr** là đáp án in sẵn ở cuối sách: không ai phải tính lại.
- **inline** là tờ thông báo được phép photo: có nhiều bản giống nhau cũng không sao.

Một file `.cpp` đi qua bốn thời điểm: thay chữ, biên dịch, link, rồi chạy. Mỗi từ khóa trong bài thuộc về một thời điểm. Nhớ được hình này là trả lời được phần lớn câu hỏi.

```diagram when-known
1. **Thay chữ:** preprocessor xử lý `#define`. Nó chỉ thấy chữ, không hiểu kiểu.
2. **Biên dịch:** compiler tính sẵn giá trị `constexpr` và ghi thẳng vào lệnh máy.
3. **Link:** các file ghép lại. `inline` cho phép nhiều bản giống nhau, linker giữ một.
4. **Chạy:** `const` thường chỉ là lời hứa "không sửa". Giá trị có thể tới lúc chạy mới biết.
```

```map
Macro :: Thay chữ trước khi biên dịch.
const :: Hứa không sửa qua tên này.
constexpr :: Giá trị tính được ngay lúc biên dịch.
inline :: Cho phép định nghĩa trong header.
```

## 1. Macro

### Là gì

`#define` bảo preprocessor **thay chữ**. Nó chạy trước compiler nên không biết kiểu dữ liệu, không biết scope.

### Cách dùng

```cpp run
#include <iostream>

#define LIMIT 10                    // mọi chữ LIMIT thành 10
#define SQUARE(x) ((x) * (x))       // macro có tham số: nhớ đủ ngoặc

int main() {
    std::cout << SQUARE(LIMIT + 1) << "\n";    // ((10 + 1) * (10 + 1))
}
```
```output
121
```

`SQUARE(LIMIT + 1)` được thay chữ hai lần trước khi compiler nhìn thấy: `SQUARE` thành `((LIMIT + 1) * (LIMIT + 1))`, rồi `LIMIT` thành `10`. Compiler chỉ thấy `((10 + 1) * (10 + 1))`. Nó không biết từng có một cái tên `LIMIT`, nên khi báo lỗi cũng khó hiểu hơn.

### Bên dưới

```diagram macro-expand
1. `i` đang bằng 5. Macro `MAX` được gọi với đối số `i++`.
2. Preprocessor chép nguyên chữ `i++` vào mọi chỗ có tham số.
3. `i++` chạy hai lần: so sánh dùng 5, kết quả trả về là 6, và `i` thành 7.
4. Hàm thật tính đối số đúng một lần, rồi copy giá trị vào tham số.
```

### Khi nào dùng

Trong C++ hiện đại, chỉ còn ba việc mà cách khác không làm được:

- Include guard.
- Bật tắt code theo nền tảng: `#ifdef _WIN32`.
- Lấy tên biến hoặc vị trí dòng: `#x`, `__FILE__`, `__LINE__`, như trong `assert`.

Việc thứ ba dễ thấy nhất khi tự viết một macro ghi log. Dấu `#` biến tham số thành chuỗi:

```cpp run
#include <iostream>

// #x: chính chữ bạn đã viết
#define SHOW(x) std::cout << #x << " = " << (x) << "\n"

int main() {
    int apples = 3;
    SHOW(apples);
    SHOW(apples * 2);
}
```
```output
apples = 3
apples * 2 = 6
```

Không hàm nào làm được như vậy, vì hàm chỉ nhận được **giá trị** `6`, không biết bạn đã viết `apples * 2`.

### Lỗi hay gặp

**Thiếu ngoặc.** `#define SQUARE(x) x * x` rồi gọi `SQUARE(1 + 2)` thành `1 + 2 * 1 + 2`, bằng 5 chứ không phải 9. Phải đặt ngoặc quanh **từng tham số** và quanh **cả biểu thức**.

**Macro nhiều câu lệnh trong `if`.** Chỉ câu đầu tiên thuộc về `if`:

```cpp bad run
#include <iostream>

#define FAIL() std::cout << "error\n"; ++errors

int main() {
    int errors = 0;
    bool broken = false;
    if (broken)
        FAIL();                         // ++errors nằm ngoài if
    std::cout << errors << "\n";
}
```
```output
1
```

Không có gì hỏng mà vẫn đếm một lỗi. Mẹo cũ là bọc trong `do { ... } while (0)`. Cách tốt hơn là dùng hàm.

**Đối số bị tính hai lần.** Chính là hình ở trên:

```cpp run
#include <algorithm>
#include <iostream>

#define MAX(a, b) ((a) > (b) ? (a) : (b))

int main() {
    int i = 5, j = 5;
    int m = MAX(i++, 3);            // i++ chạy hai lần
    int n = std::max(j++, 3);       // j++ chạy một lần
    std::cout << m << " " << i << "\n" << n << " " << j << "\n";
}
```
```output
6 7
5 6
```

`std::max` là hàm thật nên tính đối số một lần: kết quả 5, `j` thành 6. Với macro, `i` tăng hai lần thành 7.

**Không có scope.** Macro không quan tâm tới namespace hay class. `#define max` trong `<windows.h>` phá luôn `std::max`. Định nghĩa `NOMINMAX` trước khi include.

## 2. const

### Là gì

Lời hứa: **không sửa giá trị qua tên này**. Compiler báo lỗi nếu bạn thử sửa.

Hai điều `const` **không** nói:

- Không nói giá trị được biết từ lúc nào. Có thể tới lúc chạy mới có.
- Không nói object không bao giờ đổi. Người khác, qua một tên khác, vẫn có thể sửa nó.

### Cách dùng

```cpp run
#include <iostream>
#include <string>

void print(const std::string& s) {      // không copy, cũng không sửa
    std::cout << s << "\n";
}

int main() {
    std::string name = "An";
    const std::size_t n = name.size();  // chỉ biết lúc chạy, vẫn là const
    // n = 5;                           // lỗi biên dịch
    print(name + " " + std::to_string(n));
}
```
```output
An 2
```

- `n` là độ dài chuỗi, tới lúc chạy mới biết, mà vẫn `const` được.
- `const std::string&` nhận được cả chuỗi tạm `name + " " + ...`. Tham số `std::string&` thường thì không nhận.

**Hàm thành viên `const`.** Chữ `const` đặt **sau** dấu ngoặc là lời hứa "gọi hàm này không làm object đổi". Object `const` chỉ gọi được những hàm như vậy:

```cpp run
#include <iostream>

class Box {
public:
    int size() const { return size_; }        // hứa không sửa object
    void grow() { ++size_; }                  // không hứa gì
private:
    int size_ = 1;
};

void show(const Box& b) {
    std::cout << b.size() << "\n";
    // b.grow();                              // lỗi biên dịch: b là const
}

int main() {
    Box b;
    b.grow();
    show(b);
}
```
```output
2
```

Nếu bạn quên `const` ở `size()`, thì `show` không biên dịch được, dù `size()` không sửa gì cả. Compiler tin vào chữ ký, không tự đọc thân hàm để đoán.

### Bên dưới

- Biến `const` cục bộ thường nằm trên **stack** hoặc trong thanh ghi như biến thường. Việc cấm sửa do compiler kiểm tra, CPU không biết gì.
- Biến `const` toàn cục có giá trị biết trước thường nằm ở vùng **chỉ đọc**. Ghi vào đó là segfault.

### Khi nào dùng

- Tham số chỉ đọc: `const T&`.
- Hàm thành viên không sửa object: `int size() const`.
- Biến không đổi sau khi gán lần đầu. Người đọc đỡ phải theo dõi.

### Lỗi hay gặp

**Bỏ const rồi ghi.** `const_cast` trên một object vốn khai báo `const` rồi sửa nó là UB. Compiler đã tin là giá trị không đổi nên có thể thay sẵn số cũ vào mọi chỗ.

**Nhầm const của con trỏ.** Đọc từ phải sang trái: `const int* p` là không sửa được **số**, `int* const p` là không đổi được **con trỏ**. Chi tiết ở bài [con trỏ và tham chiếu](#/vi/l/pointers-references).

**Thành viên `const` trong class.** `const int id_;` làm class không gán được nữa, và không [move](#/vi/l/move-semantics) được thành viên đó. Thường chỉ cần để `private` và không viết hàm sửa.

## 3. constexpr

### Là gì

- Với **biến**: giá trị **phải** tính được lúc biên dịch.
- Với **hàm**: **có thể** chạy lúc biên dịch, nếu đối số là hằng số.

`const` là "không đổi". `constexpr` là "biết trước". Biết trước thì đương nhiên không đổi, nên biến `constexpr` cũng là `const`. Chiều ngược lại thì không đúng.

### Cách dùng

```cpp run asm
#include <iostream>

constexpr int factorial(int n) {
    int r = 1;
    for (int i = 2; i <= n; ++i) r *= i;
    return r;
}

int main() {
    constexpr int a = factorial(5);     // chắc chắn tính lúc biên dịch
    static_assert(a == 120);            // kiểm tra luôn lúc biên dịch
    int table[factorial(3)] = {};       // dùng làm cỡ mảng được

    int n = 4;
    // factorial(n): như hàm thường
    std::cout << a << " " << sizeof(table) / sizeof(int) << " " << factorial(n) << "\n";
}
```
```output
120 6 24
```

Cùng một hàm `factorial`, ba lần gọi:

| Lời gọi | Chạy lúc nào | Vì sao |
|---|---|---|
| `constexpr int a = factorial(5)` | biên dịch | biến `constexpr` **bắt buộc** như vậy |
| `int table[factorial(3)]` | biên dịch | cỡ mảng phải là hằng số |
| `factorial(n)` | chạy | `n` là biến thường |

### Bên dưới

Compiler tự chạy hàm rồi ghi kết quả vào lệnh máy, ví dụ `mov esi, 120`. Lúc chạy không còn vòng lặp nào. Biến `constexpr` thường cũng không cần ô nhớ. Bấm **Xem assembly** ở trên để thấy số 120.

**Một lợi ích ít người nhắc: bắt lỗi UB.** Khi tính lúc biên dịch, compiler **không được phép** cho qua hành vi không xác định. Tràn số, đọc ngoài mảng, chia cho 0 đều thành lỗi biên dịch:

```cpp bad
constexpr int big = factorial(20);   // lỗi biên dịch: tràn int
int n = 20;
int alsoBig = factorial(n);          // biên dịch được, nhưng là UB: thường ra số sai
```

**`if constexpr`** chọn nhánh ngay lúc biên dịch, nhánh kia bị bỏ hẳn. Nó giúp một template xử lý mỗi kiểu một cách:

```cpp run
#include <iostream>
#include <string>
#include <type_traits>

template <class T> std::string text(const T& v) {
    if constexpr (std::is_arithmetic_v<T>) return std::to_string(v);   // số
    else return v;                                                     // chuỗi
}

int main() { std::cout << text(42) << " " << text(std::string("hi")) << "\n"; }
```
```output
42 hi
```

Dùng `if` thường thì không biên dịch được: với `T = std::string`, dòng `std::to_string(v)` vẫn bị kiểm tra dù không bao giờ chạy tới.

### Khi nào dùng

- **Hằng số** trong code: mặc định dùng `constexpr` thay cho `#define`.
- Cỡ mảng, tham số template, `case` trong `switch`.
- Bảng tra cứu tính sẵn.

### Lỗi hay gặp

**Tưởng hàm constexpr luôn chạy lúc biên dịch.** `int x = factorial(5);` không bắt buộc. Muốn chắc chắn thì gán cho biến `constexpr`, hoặc dùng `consteval` (C++20).

**Gán giá trị chỉ biết lúc chạy.** `constexpr int n = v.size();` với `v` là vector thường thì không biên dịch được. Ở đây chỉ cần `const`.

## 4. inline

### Là gì

Cho phép **cùng một định nghĩa xuất hiện ở nhiều file `.cpp`**. Linker giữ lại một bản. Nhờ vậy bạn viết được hàm ngay trong header.

Bình thường C++ có luật: mỗi hàm chỉ được định nghĩa **một lần** trong cả chương trình (*One Definition Rule*, ODR). Header được `#include` vào nhiều file, nên định nghĩa trong đó tự nhiên bị nhân lên. `inline` là lời xin phép: "các bản này giống hệt nhau, giữ một bản thôi".

Tên gọi dễ gây hiểu nhầm: ngày nay nó gần như không liên quan tới việc "chép thân hàm vào chỗ gọi".

### Cách dùng

```cpp
// ===== calc.h =====
#pragma once
// thiếu inline: lỗi "multiple definition"
inline int twice(int x) { return 2 * x; }
inline constexpr int kMax = 100;              // hằng số dùng chung, từ C++17
```

Bỏ chữ `inline` đi, từng file vẫn biên dịch bình thường. Lỗi chỉ hiện ra ở bước [link](#/vi/l/build-link), khi hai file gặp nhau:

```text
multiple definition of `twice(int)'; a.o: first defined here
```

`#pragma once` không cứu được. Nó chỉ chặn include hai lần **trong cùng một file** `.cpp`, còn ở đây là hai file khác nhau.

### Bên dưới

```diagram inline-merge
1. `a.cpp` và `b.cpp` cùng include `calc.h`, nên mỗi file có một bản `twice`.
2. Không có `inline`: linker thấy hai định nghĩa trùng tên và báo lỗi.
3. Có `inline`: bản biên dịch được đánh dấu "trùng cũng được". Linker giữ một, bỏ các bản còn lại.
```

Việc chép thân hàm vào chỗ gọi do compiler **tự quyết định** khi bật tối ưu, có hay không có từ khóa `inline`.

**Khác gì với `static`?** Cả hai đều làm hết lỗi link, nhưng theo hai cách:

| | `inline` | `static` ở header |
|---|---|---|
| Số bản trong chương trình | **một** | mỗi file `.cpp` một bản riêng |
| Biến `static` bên trong hàm | dùng chung | mỗi file một biến khác nhau, dễ gây lỗi lạ |
| Địa chỉ của hàm | giống nhau ở mọi file | khác nhau |

Trong header, chọn `inline`. `static` (hoặc namespace không tên) dành cho thứ chỉ dùng trong một file `.cpp`.

### Khi nào dùng

- Hàm thường hoặc biến hằng đặt trong header.
- **Không cần** viết cho: hàm viết ngay trong thân class, hàm `constexpr`, template. Chúng đã được phép trùng.

### Lỗi hay gặp

**Dùng inline để tăng tốc.** Compiler có thể bỏ qua. Muốn nhanh thì bật `-O2` và đo.

**Hai bản inline khác nhau.** Hai file định nghĩa `inline int f()` khác nội dung: linker giữ một bản bất kỳ mà không báo gì. Đây là vi phạm ODR. Hay gặp khi hai file `.cpp` đều có một `struct Node` viết riêng, trùng tên. Bọc chúng trong namespace không tên.

**Quên `inline` cho hàm template đã chuyên biệt hóa hoàn toàn.** `template <> int f<int>()` là hàm thường, không còn là template, nên đặt trong header thì cần `inline`.

## 5. Kết hợp và so sánh

| | Macro | `const` | `constexpr` | `inline` |
|---|---|---|---|---|
| Làm lúc nào | trước khi biên dịch | compiler kiểm tra | lúc biên dịch | lúc link |
| Trả lời câu hỏi | thay chữ gì? | có được sửa không? | có biết trước không? | có được trùng không? |
| Có kiểu, có scope | không | có | có | có |

**Bạn cần gì thì chọn cái đó:**

| Bạn cần | Dùng |
|---|---|
| Hằng số trong một file | `constexpr int kMax = 100;` |
| Hằng số trong header | `inline constexpr int kMax = 100;` |
| Biến không đổi, giá trị lúc chạy mới biết | `const` |
| Hàm nhỏ trong header | `inline`, hoặc `constexpr` nếu tính trước được |
| Bật tắt code theo nền tảng | macro |

**Hai từ mới của C++20**, học sau khi đã nắm `constexpr`:

| | Áp cho | Ý nghĩa |
|---|---|---|
| `consteval` | hàm | **chỉ** được chạy lúc biên dịch |
| `constinit` | biến toàn cục, biến `static` | khởi tạo lúc biên dịch, sau đó vẫn sửa được |

**Dùng chung với nhau.** Một dòng `inline constexpr` trả lời hai câu hỏi cùng lúc: biết trước, và được phép trùng giữa các file.

```cpp run
#include <iostream>

inline constexpr int kSide = 4;  // đặt trong header được
constexpr int area(int s) { return s * s; }  // constexpr đã kèm inline

int main() {
    const int extra = static_cast<int>(sizeof(int)) - 3;  // const: không sửa nữa
    static_assert(area(kSide) == 16);
    std::cout << area(kSide) + extra << "\n";
}
```
```output
17
```

## 6. Câu hỏi phỏng vấn

### [mc-define-const] [fresher] #define khác const thế nào? Nên dùng cái nào?
@short
#define là thay chữ trước khi biên dịch, không có kiểu, không có scope và biến mất khi debug. const là biến thật với kiểu và scope, được compiler kiểm tra. Em dùng constexpr cho hằng số biết trước lúc biên dịch, const cho giá trị chỉ biết lúc chạy, và chỉ dùng #define cho biên dịch có điều kiện.
@detail
Lỗi với macro thường báo ở chỗ dùng, với nội dung đã thay, nên khó đọc.
@follow const có luôn tốn bộ nhớ không? :: Không. Nếu giá trị biết trước và không ai lấy địa chỉ, compiler thay thẳng giá trị vào lệnh.
@trap Nói "#define nhanh hơn vì không tốn bộ nhớ".
@key
- thay chữ, không kiểu, không scope
- const được kiểm tra
- constexpr cho hằng số

### [mc-square] [fresher] #define SQUARE(x) x*x sai ở đâu?
@short
Thiếu ngoặc nên thứ tự phép tính sai: SQUARE(1+2) thành 1+2*1+2, bằng 5. Thêm ngoặc cho từng tham số và cả biểu thức thì hết lỗi này, nhưng SQUARE(i++) vẫn tính i++ hai lần và là UB. Cách đúng là viết hàm constexpr hoặc template.
@detail
`100 / SQUARE(5)` với bản chỉ bọc tham số ra `100 / (5) * (5)` = 100, nên cần cả ngoặc ngoài.
@follow Vì sao SQUARE(i++) là UB? :: Vì i bị sửa hai lần trong cùng một phép nhân mà không có thứ tự xác định giữa hai lần.
@trap Chỉ nói thiếu ngoặc, quên việc tính hai lần.
@key
- thiếu ngoặc, 5 thay vì 9
- ngoặc trong và ngoài
- i++ hai lần
- dùng hàm

### [mc-inline] [junior] inline có làm code chạy nhanh hơn không?
@short
Không chắc. Ngày nay compiler tự quyết định có chép thân hàm vào chỗ gọi hay không, dù có từ khóa inline hay không. Ý nghĩa chính của inline là cho phép hàm được định nghĩa ở nhiều file cpp mà linker không báo lỗi, nên nó cần khi viết hàm trong header.
@detail
Chép thân hàm bỏ được chi phí gọi và mở đường cho tối ưu khác. Nhưng chép quá nhiều làm code phình, tốn instruction cache.

Muốn ép: `__attribute__((always_inline))` của GCC, chỉ dùng khi đã đo.
@follow Hàm nào không inline được? :: Hàm mà compiler không thấy thân, hàm ảo gọi qua con trỏ khi không biết kiểu thật, và đệ quy sâu.
@trap "inline chắc chắn bỏ được lời gọi hàm."
@key
- compiler tự quyết
- cho phép định nghĩa ở nhiều .cpp
- cần khi đặt trong header

### [mc-constexpr] [junior] const và constexpr khác nhau thế nào?
@short
const nghĩa là không sửa được sau khi khởi tạo, giá trị có thể đến lúc chạy mới biết. constexpr đòi hỏi giá trị tính được lúc biên dịch, nên dùng được cho cỡ mảng, static_assert hay tham số template. Với hàm, constexpr nghĩa là có thể chạy lúc biên dịch nếu đối số là hằng, còn không thì chạy như hàm thường.
@detail
`const int n = readInput();` hợp lệ, còn `constexpr int n = readInput();` thì không biên dịch được.

Biến constexpr cũng là const. `constexpr const char* s` có hai phần: con trỏ là hằng và ký tự là hằng.
@follow Lợi ích của việc tính lúc biên dịch? :: Không tốn thời gian chạy, và lỗi bị bắt sớm: UB trong một biểu thức hằng thì không biên dịch được.
@trap Nói hàm constexpr luôn chạy lúc biên dịch.
@key
- const: không sửa
- constexpr: biết lúc biên dịch
- hàm constexpr: có thể
- dùng cho cỡ mảng, template

### [mc-header-constant] [middle] Đặt hằng số trong header thế nào cho đúng?
@short
Từ C++17 em viết inline constexpr trong một namespace: cả chương trình dùng chung một biến. Nếu chỉ viết const hoặc constexpr ở phạm vi namespace thì nó có internal linkage, nên vẫn link được, nhưng mỗi file cpp có một bản riêng với địa chỉ khác nhau. Trước C++17 thì khai báo extern const trong header và định nghĩa trong một file cpp.
@detail
Với số nguyên, nhiều bản không đáng lo vì giá trị được thay thẳng. Với bảng lớn hoặc chuỗi thì bản lặp làm tốn chỗ.

Còn vi phạm ODR tinh vi: hàm inline trong header dùng địa chỉ của hằng số mà mỗi file một bản.
@follow Static member constexpr thì sao? :: Từ C++17 nó tự động là inline, không cần định nghĩa lại ngoài class như trước.
@trap Viết int kMax = 100 không const trong header: lỗi multiple definition.
@key
- inline constexpr
- const có internal linkage
- mỗi file một bản
- extern trước C++17

### [mc-macro-needed] [middle] Còn trường hợp nào vẫn phải dùng macro?
@short
Khi cần thứ mà ngôn ngữ không làm được: include guard, biên dịch có điều kiện theo hệ điều hành hay cờ build, biến tên thành chuỗi bằng dấu thăng, dán tên, và assert kiểu cần in biểu thức. Lấy số dòng thì C++20 đã có std::source_location. Khi viết macro, em đặt tên viết hoa có tiền tố dự án và bọc do while(0).
@detail
`do { ... } while (0)` làm nhiều lệnh thành một câu lệnh, cần dấu `;` phía sau, nên dùng an toàn trong `if … else`.
@follow Vì sao assert là macro? :: Để in được chính biểu thức và số dòng, và để khi định nghĩa NDEBUG thì biểu thức biến mất hẳn, không tốn gì.
@trap Đặt việc cần làm thật vào trong assert: bản release sẽ mất nó.
@key
- include guard, #ifdef
- # và ##
- assert
- do while(0)

### [mc-consteval] [senior] constexpr, consteval, constinit khác nhau và dùng khi nào?
@short
constexpr cho hàm là có thể chạy lúc biên dịch. consteval là bắt buộc, gọi với giá trị lúc chạy thì lỗi biên dịch. constinit dành cho biến có vòng đời tĩnh: bắt buộc khởi tạo lúc biên dịch để tránh lỗi thứ tự khởi tạo giữa các file, nhưng sau đó biến vẫn sửa được.
@detail
Ví dụ consteval: `std::format` kiểm tra chuỗi định dạng ngay lúc biên dịch nhờ một constructor consteval.

`if constexpr` thì khác: nó chọn nhánh theo điều kiện hằng, nhánh kia không được sinh code trong template.
@follow std::is_constant_evaluated dùng để làm gì? :: Để hàm constexpr chọn thuật toán khác nhau: bản đơn giản lúc biên dịch, bản dùng SIMD hay intrinsic lúc chạy. C++23 có if consteval gọn hơn.
@trap Nói constinit làm biến thành hằng.
@key
- có thể, bắt buộc, khởi tạo
- constinit vẫn sửa được
- tránh lỗi thứ tự khởi tạo

### [mc-compile-cost] [senior] Khi nào nên tính trước lúc biên dịch, và cái giá là gì?
@short
Nên khi bảng tra hay cấu hình cố định, dùng ở đường nóng hoặc lúc khởi động, và khi muốn bắt lỗi sớm bằng static_assert. Cái giá là thời gian biên dịch, file chạy to hơn nếu bảng lớn, lỗi khó đọc và khó debug. Em đo xem phần đó có thật sự chiếm thời gian chạy không trước khi chuyển.
@detail
Bảng tra lớn chưa chắc nhanh hơn: nếu không nằm trong L1 thì một lần cache miss đắt hơn vài phép tính.

Compiler có giới hạn số bước tính (`-fconstexpr-ops-limit`).
@follow Có cấp phát động trong hàm constexpr được không? :: Từ C++20 thì được, nhưng phải giải phóng hết trước khi việc tính kết thúc. Vì vậy vector trong hàm constexpr được, còn biến constexpr kiểu vector có phần tử thì không.
@trap "Cứ constexpr hết cho nhanh."
@key
- bảng tra, cấu hình, static_assert
- thời gian biên dịch, kích thước
- cache miss
- đo trước

## 7. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Macro thay chữ trước khi biên dịch: không kiểu, không scope.
2. Đối số của macro có thể bị tính nhiều lần.
3. `inline` ngày nay là chuyện link, không phải tốc độ.
4. `const` = không sửa; `constexpr` = biết lúc biên dịch.
5. Hằng số trong header: `inline constexpr`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| preprocessor | pri-PRÂU-se-xờ | The preprocessor does plain text replacement. |
| compile time | kừm-PAI-ồ taim | The value is known at compile time. |
| to evaluate twice | i-VAL-lju-êyt | The argument is evaluated twice. |
| type-safe | taip-sêyf | constexpr is type-safe, macros are not. |
| side effect | said i-FÉC(t) | Never pass an expression with side effects to a macro. |

**Đọc thêm:** [constexpr](https://en.cppreference.com/w/cpp/language/constexpr) · [inline](https://en.cppreference.com/w/cpp/language/inline) · [Core Guidelines ES.30–33: macro](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Res-macros)
