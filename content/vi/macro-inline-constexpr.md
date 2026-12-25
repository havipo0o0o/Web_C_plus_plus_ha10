# Macro, inline, const, constexpr
@hook Bốn thứ này hay bị hỏi chung vì trông giống nhau: đều để đặt tên cho hằng số hoặc viết hàm nhỏ. Nhưng chúng hoạt động ở ba thời điểm khác nhau: trước khi biên dịch, lúc biên dịch và lúc link.

## 1. Định nghĩa và cách hoạt động

- **Macro** (`#define`): thay chữ trước khi biên dịch. Không có kiểu, không có scope.
- **`const`**: hứa không sửa qua tên này. Giá trị có thể chỉ biết lúc chạy.
- **`constexpr`** cho biến: giá trị phải tính được lúc biên dịch. Cho hàm: **có thể** chạy lúc biên dịch.
- **`inline`**: cho phép cùng một định nghĩa xuất hiện ở nhiều file `.cpp`.

```diagram macro-expand
1. `i` đang bằng 5. Macro `MAX` được gọi với đối số `i++`.
2. Preprocessor chép nguyên chữ `i++` vào mọi chỗ có tham số.
3. `i++` chạy hai lần: so sánh dùng 5, kết quả trả về là 6, và `i` thành 7.
4. Hàm thật tính đối số đúng một lần, rồi copy giá trị vào tham số.
```

```cpp run
#include <algorithm>
#include <iostream>

#define MAX(a, b) ((a) > (b) ? (a) : (b))

int main() {
    int i = 5;
    int m = MAX(i++, 3);            // i++ bị tính hai lần
    std::cout << m << " " << i << "\n";

    int j = 5;
    int n = std::max(j++, 3);       // tính một lần
    std::cout << n << " " << j << "\n";
}
```
```output
6 7
5 6
```

### Bên dưới: constexpr nằm ở đâu?

Compiler tính sẵn rồi ghi thẳng kết quả vào lệnh máy, ví dụ `mov eax, 120`. Biến `constexpr` thường không cần ô nhớ. Nếu bạn lấy địa chỉ của nó, nó mới có chỗ thật, thường ở vùng chỉ đọc.

Hàm `constexpr` chỉ **bắt buộc** chạy lúc biên dịch khi kết quả dùng ở nơi cần hằng số: kích thước mảng, `static_assert`, biến `constexpr`, tham số template.

```cpp run asm
#include <array>
#include <iostream>

constexpr int factorial(int n) {
    int r = 1;
    for (int i = 2; i <= n; ++i) r *= i;
    return r;
}

static_assert(factorial(5) == 120);          // kiểm tra ngay lúc biên dịch

int main() {
    constexpr int size = factorial(3);       // bắt buộc tính lúc biên dịch
    std::array<int, size> a{};
    int n = static_cast<int>(a.size()) - 2;
    std::cout << a.size() << " " << factorial(n) << "\n";   // gọi với giá trị lúc chạy cũng được
}
```
```output
6 24
```

### `inline` thật sự làm gì?

Ngày xưa là gợi ý "hãy chép thân hàm vào chỗ gọi". Ngày nay compiler tự quyết định việc đó, có hay không có từ khóa. Ý nghĩa còn lại là về link: nhiều bản giống nhau được phép tồn tại, linker giữ một. Hàm viết trong thân class và hàm `constexpr` tự động là `inline`. Từ C++17 biến cũng `inline` được.

## 2. Cách dùng và lưu ý

- Hằng số: `constexpr`. Trong header: `inline constexpr int kMax = 100;`.
- Hàm nhỏ: hàm thường hoặc template, đặt trong header thì thêm `inline`.
- Macro chỉ còn dùng cho: include guard, bật tắt code theo nền tảng (`#ifdef _WIN32`), và khi cần `#`, `##`, `__FILE__`, `__LINE__`.
- `consteval` (C++20): hàm **chỉ** chạy lúc biên dịch. `constinit`: biến toàn cục phải khởi tạo lúc biên dịch, nhưng sau đó vẫn sửa được.

### Lỗi 1: macro thiếu ngoặc

`#define SQUARE(x) x * x` rồi gọi `SQUARE(1 + 2)` ra `1 + 2 * 1 + 2`, bằng 5 chứ không phải 9. Phải bọc từng tham số và cả biểu thức: `((x) * (x))`.

### Lỗi 2: macro nhiều lệnh trong `if`

`#define LOG(x) a(x); b(x)` đặt sau `if` không có ngoặc nhọn: chỉ `a` thuộc về `if`. Vì vậy có mẹo `do { ... } while (0)`.

### Lỗi 3: macro không có scope

`#define max(a, b)` của `<windows.h>` phá `std::max`. Cách tránh: định nghĩa `NOMINMAX` trước khi include, hoặc viết `(std::max)(a, b)`.

### Lỗi 4: nghĩ hàm constexpr luôn chạy lúc biên dịch

`int x = factorial(5);` không có gì bắt buộc, dù khi bật tối ưu compiler thường vẫn tính trước. Muốn chắc chắn thì gán cho biến `constexpr` hoặc dùng `consteval`.

## 3. So sánh

| | `#define` | `const` | `constexpr` |
|---|---|---|---|
| Ai xử lý | preprocessor | compiler | compiler |
| Có kiểu, scope | không | có | có |
| Biết giá trị lúc biên dịch | chỉ là chữ | tùy cách khởi tạo | luôn luôn |
| Dùng làm cỡ mảng | được | được nếu là số nguyên khởi tạo bằng hằng | được |
| Debug | tên biến mất | thấy tên | thấy tên |

| | Macro dạng hàm | Hàm `inline` / template |
|---|---|---|
| Kiểm tra kiểu | không | có |
| Đối số | tính nhiều lần | tính một lần |
| Debug từng bước | không | được |
| Truy cập `__LINE__`, tên biến | được | không (C++20 có `std::source_location`) |

| | `constexpr` | `consteval` | `constinit` |
|---|---|---|---|
| Áp cho | biến, hàm | hàm | biến tĩnh, toàn cục |
| Lúc biên dịch | hàm: có thể | bắt buộc | khởi tạo: bắt buộc |
| Sửa sau đó | không | | được |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
