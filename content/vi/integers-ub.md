# Kiểu số và undefined behavior
@hook Vì sao `-1 < 1u` là false, và vì sao compiler được phép xóa đoạn kiểm tra tràn số của bạn? Đây là nơi hay ra câu "đoán output" nhất.

## Tổng quan

Số nguyên trong toán học thì vô hạn. Số nguyên trong máy thì không: mỗi biến chỉ có một số bit cố định, ví dụ `int` thường là 32 bit. Từ đó sinh ra ba câu hỏi:

- Số âm lưu bằng bit kiểu gì?
- Tính ra số lớn quá, hết chỗ thì sao?
- Cộng hoặc so sánh hai biến khác kiểu thì tính theo kiểu nào?

Câu trả lời của C++ hay khác với điều người mới nghĩ. Thử đoán ba dòng này trước khi đọc tiếp:

```cpp
std::cout << (-1 < 1u);                 // không phải 1
std::cout << (0.1 + 0.2 == 0.3);        // không phải 1
int x = 2147483647; ++x;                // không được phép xảy ra
```

Học xong bài này bạn giải thích được cả ba.

```map
Kích thước các kiểu số :: Mỗi kiểu có bao nhiêu bit, chuẩn hứa gì và không hứa gì.
Số có dấu và bù 2 :: Cách máy lưu số âm.
Số không dấu :: Không có số âm, hết chỗ thì quay vòng.
Ngầm đổi kiểu :: Compiler tự đổi kiểu trước khi tính. Nguồn của nhiều lỗi nhất.
Undefined behavior :: Khi phá luật, chuẩn không hứa gì nữa.
Số thực :: Vì sao 0.1 + 0.2 không bằng 0.3.
```

## 1. Kích thước các kiểu số

### Là gì

Số bit quyết định kiểu chứa được những số nào. Có N bit thì có 2^N giá trị khác nhau. Ví dụ 8 bit có 256 giá trị: từ 0 tới 255 nếu không dấu, từ -128 tới 127 nếu có dấu.

Điều bất ngờ: chuẩn C++ **không** nói `int` là 32 bit. Nó chỉ đặt mức tối thiểu, còn con số thật do hệ máy quyết định:

| Kiểu | Chuẩn đảm bảo | Linux, macOS 64 bit | Windows 64 bit |
|---|---|---|---|
| `char` | ít nhất 8 bit | 8 | 8 |
| `short` | ít nhất 16 bit | 16 | 16 |
| `int` | ít nhất 16 bit | 32 | 32 |
| `long` | ít nhất 32 bit | **64** | **32** |
| `long long` | ít nhất 64 bit | 64 | 64 |

Dòng `long` là chỗ dễ sai nhất: cùng một code, trên Linux chứa được số tỷ tỷ, sang Windows thì tràn ở mức 2 tỷ.

### Cách dùng

```cpp run
#include <cstdint>
#include <iostream>
#include <limits>

int main() {
    std::cout << sizeof(char) << " " << sizeof(int) << " " << sizeof(long long) << "\n";   // tính bằng byte
    std::cout << std::numeric_limits<int>::min() << " " << std::numeric_limits<int>::max() << "\n";

    std::int64_t big = 3'000'000'000;       // đúng 64 bit ở mọi nơi. Dấu ' chỉ để dễ đọc
    std::cout << big << "\n";
}
```
```output
1 4 8
-2147483648 2147483647
3000000000
```

- `sizeof` trả về số **byte**. `sizeof(char)` luôn là 1.
- `std::numeric_limits<T>` cho biết số nhỏ nhất và lớn nhất của kiểu `T`.
- `std::int32_t`, `std::uint64_t`... trong `<cstdint>` có **đúng** số bit ghi trong tên.

### Khi nào dùng

- Số đếm, phép tính thường ngày: `int`.
- Có thể vượt 2 tỷ (tiền, thời gian tính bằng mili giây, tích của hai `int`): `std::int64_t`.
- Ghi ra file, gửi qua mạng, thanh ghi phần cứng: luôn dùng kiểu có số bit trong tên, vì hai bên phải hiểu giống nhau.

### Lỗi hay gặp

**Dùng `long` để chứa số lớn.** Trên Windows nó chỉ có 32 bit. Dùng `long long` hoặc `std::int64_t`.

**Tưởng `char` luôn có dấu.** Trên x86 thường có dấu, trên ARM Linux thì không. Muốn chứa byte thô thì dùng `unsigned char`, `std::uint8_t` hoặc `std::byte`.

**In `std::uint8_t` ra màn hình.** Nó thật ra là `unsigned char`, nên `cout` in ra **ký tự** chứ không in số. Viết `static_cast<int>(x)`.

## 2. Số có dấu và bù 2

### Là gì

Bit chỉ có 0 và 1, không có dấu trừ. Máy tính dùng cách gọi là **bù 2** (two's complement) để biểu diễn số âm. Từ C++20, chuẩn quy định mọi kiểu nguyên có dấu đều dùng cách này.

Muốn có `-5`: viết số 5, **đảo mọi bit**, rồi **cộng 1**.

```diagram twos-complement
1. Số 5 trong 8 bit.
2. Lấy số đối theo bù 2: đảo mọi bit rồi cộng 1.
3. Cùng dãy bit đó, đọc là có dấu thì ra -5, đọc là không dấu thì ra 251.
4. Số lớn nhất cộng 1 thì phần cứng ra số nhỏ nhất. Nhưng trong C++, tràn `int` là UB, nên không được dựa vào điều này.
```

Mẹo đọc nhanh: bit ngoài cùng bên trái mang giá trị **âm**. Với 8 bit, nó đáng giá -128 thay vì +128. Dãy `11111011` là -128 + 64 + 32 + 16 + 8 + 2 + 1 = -5.

### Cách dùng

```cpp run
#include <bitset>
#include <iostream>

int main() {
    signed char x = -5;
    std::cout << std::bitset<8>(static_cast<unsigned char>(x)) << "\n";     // nhìn các bit của -5

    std::cout << -7 / 2 << " " << -7 % 2 << "\n";     // chia thì cắt về phía 0, phần dư theo dấu số bị chia
    std::cout << (-8 >> 1) << "\n";                   // dịch phải giữ dấu: chia 2
}
```
```output
11111011
-3 -1
-4
```

`-7 / 2` ra `-3` chứ không phải `-4`: C++ cắt bỏ phần lẻ, tức là làm tròn **về phía 0**. Phần dư đi theo để `(-7 / 2) * 2 + (-7 % 2)` vẫn bằng `-7`.

### Bên dưới

Vì sao chọn bù 2 mà không dùng một bit làm dấu cho dễ hiểu? Vì hai lý do:

1. **Một mạch cộng dùng cho mọi trường hợp.** `5 + (-5)` là `00000101 + 11111011 = 1 00000000`. Bỏ bit thứ chín vì hết chỗ, còn lại 0. CPU không cần biết số có dấu hay không, cùng một lệnh `add`.
2. **Chỉ có một số 0.** Dùng bit dấu thì sẽ có cả +0 và -0.

Hệ quả là khoảng giá trị **lệch một đơn vị**: 8 bit đi từ -128 tới +127. Số nhỏ nhất không có số đối.

### Lỗi hay gặp

**Kiểm tra số lẻ bằng `x % 2 == 1`.** Với `x = -3`, phần dư là `-1`, nên biểu thức sai. Viết `x % 2 != 0`.

**`std::abs` của số nhỏ nhất.** `std::abs(INT_MIN)` đáng ra là 2147483648, nhưng `int` chỉ tới 2147483647. Kết quả là tràn số, một lỗi UB.

## 3. Số không dấu

### Là gì

Kiểu `unsigned` chỉ có số từ 0 trở lên. Cùng 32 bit nhưng đi từ 0 tới 4294967295. Hết chỗ thì **quay vòng** như đồng hồ: qua số lớn nhất là về 0, lùi dưới 0 là lên số lớn nhất. Chuẩn quy định rõ điều này, nên nó không phải lỗi. Nói theo toán: phép tính lấy modulo 2^N.

### Cách dùng

```cpp run
#include <iostream>

int main() {
    unsigned a = 0;
    std::cout << a - 1 << "\n";                 // lùi dưới 0: lên số lớn nhất

    unsigned flags = 0b0101;                    // bật tắt từng bit
    flags |= 0b0010;                            // bật bit 1
    flags &= ~0b0001u;                          // tắt bit 0
    std::cout << flags << " " << ((flags >> 2) & 1u) << "\n";   // đọc bit 2
}
```
```output
4294967295
6 1
```

`flags` ban đầu là `0101`. Bật bit 1 thành `0111`, tắt bit 0 thành `0110`, tức là 6.

### Khi nào dùng

Khi bạn quan tâm tới **bit** chứ không phải tới số: cờ bật tắt, mã băm, mã hóa, dữ liệu giao thức. Đừng dùng `unsigned` chỉ để nói "số này không âm": nó không ngăn được ai truyền số âm vào, mà chỉ biến số âm thành số khổng lồ.

### Lỗi hay gặp

**Vòng lặp lùi không bao giờ dừng.** `i >= 0` luôn đúng với số không dấu:

```cpp bad
for (std::size_t i = v.size() - 1; i >= 0; --i)     // vô hạn, rồi đọc ngoài mảng
    std::cout << v[i];

for (std::size_t i = v.size(); i-- > 0;)            // đúng: so sánh trước, giảm sau
    std::cout << v[i];
```

**`v.size() - 1` khi vector rỗng.** `size()` trả về số không dấu, nên `0 - 1` thành 18446744073709551615. Đoạn `if (i < v.size() - 1)` lúc đó luôn đúng. Viết `if (i + 1 < v.size())`.

## 4. Ngầm đổi kiểu

### Là gì

CPU chỉ cộng hoặc so sánh được hai số **cùng kiểu**. Bạn viết `a + b` với hai kiểu khác nhau thì compiler tự đổi về một kiểu chung trước, không hỏi bạn. Có hai luật cần thuộc:

1. **Nâng lên `int`** (integer promotion): kiểu nhỏ hơn `int` như `char`, `short`, `uint8_t` được đổi thành `int` trước khi tính.
2. **Trộn có dấu với không dấu** cùng cỡ: số **có dấu bị đổi sang không dấu**.

Luật thứ hai giải thích `-1 < 1u`:

```diagram sign-convert
1. Bạn so sánh một `int` với một `unsigned`. Hai kiểu khác nhau, chưa so được.
2. Compiler đổi `x` sang `unsigned`. Dãy bit **giữ nguyên**, chỉ cách đọc thay đổi: -1 thành 4294967295.
3. Phép so sánh thật sự chạy là 4294967295 < 1, nên kết quả là `false`.
```

### Cách dùng

```cpp run
#include <cstdint>
#include <iostream>
#include <utility>

int main() {
    std::uint8_t a = 200, b = 100;
    std::cout << a + b << "\n";                         // nâng lên int rồi cộng: 300
    std::uint8_t c = static_cast<std::uint8_t>(a + b);  // cất lại vào 8 bit: 300 - 256
    std::cout << static_cast<int>(c) << "\n";
    std::cout << ~a << "\n";                            // cũng nâng lên int trước, rồi mới đảo bit

    int x = -1;
    unsigned y = 1;
    std::cout << (static_cast<unsigned>(x) < y) << "\n";    // chính là điều ngầm xảy ra trong x < y
    std::cout << std::cmp_less(x, y) << "\n";               // C++20: so sánh đúng theo toán học
}
```
```output
300
44
-201
0
1
```

Đi từng dòng:

- `a + b` ra 300, dù cả hai chỉ có 8 bit, vì phép cộng làm bằng `int`.
- Gán lại vào `uint8_t` thì chỉ giữ 8 bit cuối: 300 - 256 = 44.
- `~a`: `a` thành `int` là `000...011001000`, đảo hết 32 bit ra một số âm, -201. Muốn kết quả 8 bit thì phải ép lại: `static_cast<std::uint8_t>(~a)` ra 55.

### Bên dưới

Đổi `int` sang `unsigned` cùng cỡ thì CPU không làm gì cả: các bit y nguyên. Khác biệt nằm ở **lệnh so sánh** mà compiler chọn. Với x86, so sánh có dấu dùng `jl`, không dấu dùng `jb`.

Đổi sang kiểu nhỏ hơn thì cắt bỏ các bit cao. Đổi sang kiểu lớn hơn thì chèn thêm bit: chèn bản sao của bit dấu nếu có dấu, chèn 0 nếu không dấu.

### Lỗi hay gặp

**Nhân xong mới đổi kiểu.** Kiểu của biến nhận kết quả không ảnh hưởng tới cách tính vế phải:

```cpp bad
int w = 100000, h = 100000;
long long bad = w * h;              // nhân bằng int, tràn trước khi gán
long long good = 1LL * w * h;       // 1LL kéo cả phép tính lên 64 bit
```

**So sánh `int` với `v.size()`.** `size()` không dấu, nên `int i = -1; i < v.size()` là false. Bật `-Wall` để compiler cảnh báo, và dùng `std::ssize(v)` (C++20) khi cần kích thước có dấu.

**Mất dữ liệu mà không ai báo.** `int n = 3.9;` cho 3. Khởi tạo bằng ngoặc nhọn `int n{3.9};` thì compiler báo lỗi, vì ngoặc nhọn cấm đổi kiểu làm mất thông tin.

## 5. Undefined behavior

### Là gì

**Undefined behavior** (UB, hành vi không xác định) là việc mà chuẩn C++ nói: "bạn không được làm, và nếu làm thì tôi **không hứa gì cả**". Không phải "ra số sai". Không phải "sẽ crash". Là bất cứ điều gì, kể cả chạy đúng trên máy bạn rồi hỏng trên máy khách hàng.

Những UB hay gặp nhất:

| Hành vi | Ví dụ |
|---|---|
| Tràn số **có dấu** | `INT_MAX + 1` |
| Đọc ngoài mảng | `a[10]` khi mảng có 10 phần tử |
| Dùng con trỏ null hoặc đã `delete` | `*p` |
| Đọc biến chưa khởi tạo | `int x; std::cout << x;` |
| Dịch bit quá cỡ | `1 << 32` với `int` 32 bit |
| Chia cho 0 | `x / 0` |

Hai từ dễ nhầm với nó:

| | Undefined | Unspecified | Implementation-defined |
|---|---|---|---|
| Ý nghĩa | không đảm bảo gì | một trong vài kết quả hợp lệ, không nói cái nào | compiler chọn và ghi vào tài liệu |
| Ví dụ | tràn `int` | thứ tự tính các đối số của hàm | `sizeof(long)`, dấu của `char` |

### Cách dùng

Kiểm tra **trước** khi làm phép tính, vì tràn xong thì đã muộn:

```cpp run
#include <iostream>
#include <limits>
#include <optional>

std::optional<int> add(int a, int b) {
    constexpr int MAX = std::numeric_limits<int>::max(), MIN = std::numeric_limits<int>::min();
    if (b > 0 && a > MAX - b) return std::nullopt;      // cộng vào sẽ vượt trần
    if (b < 0 && a < MIN - b) return std::nullopt;      // cộng vào sẽ thủng đáy
    return a + b;                                       // tới đây chắc chắn an toàn
}

int main() {
    std::cout << add(2, 3).value() << " " << add(2147483647, 1).has_value() << "\n";
}
```
```output
5 0
```

`MAX - b` không bao giờ tràn khi `b > 0`, nên phép kiểm tra tự nó an toàn. Đó là mẹo: chuyển vế để bên nào cũng nằm trong khoảng cho phép.

### Bên dưới

Vì sao chuẩn không đơn giản quy định "tràn thì quay vòng"? Vì compiler muốn được **giả định UB không bao giờ xảy ra**, và dùng giả định đó để làm code nhanh hơn:

```cpp run asm
#include <iostream>

bool growsSigned(int x) { return x + 1 > x; }             // int không được tràn, nên luôn đúng
bool growsUnsigned(unsigned x) { return x + 1 > x; }      // có thể quay vòng, phải tính thật

int main() {
    std::cout << growsSigned(5) << " " << growsUnsigned(4294967295u) << "\n";
}
```
```output
1 0
```

Bấm "Xem assembly": hàm `growsSigned` chỉ còn lệnh trả về 1, không còn phép cộng hay so sánh nào. Compiler lập luận: "tràn là UB, UB không xảy ra, vậy `x + 1 > x` luôn đúng".

Lập luận đó cũng là lý do đoạn kiểm tra này **bị xóa sạch**:

```cpp bad
int sum = a + b;
if (a > 0 && b > 0 && sum < 0)      // "tràn thì ra số âm": compiler coi là không thể xảy ra
    handleOverflow();
```

### Lỗi hay gặp

**Tràn số có dấu.** Công cụ UBSan (`-fsanitize=undefined`) bắt được lúc chạy:

```cpp bad run asan expect=overflow
#include <iostream>
#include <limits>

int main() {
    int big = std::numeric_limits<int>::max();
    int sum = big + 1;                    // UB, UBSan sẽ báo
    std::cout << sum << "\n";
}
```

**"Tôi chạy thử thấy đúng".** Bản debug không tối ưu nên hay chạy đúng, tới bản release mới lộ. Đừng kết luận bằng cách chạy thử, hãy bật `-Wall -Wextra` và chạy test với ASan, UBSan.

## 6. Số thực

### Là gì

`float` (32 bit) và `double` (64 bit) lưu số theo kiểu khoa học, giống `6,02 × 10^23` nhưng cơ số 2. Mỗi số có ba phần: **dấu**, **số mũ** và **phần định trị** (các chữ số). Phần định trị có số bit cố định, nên số thực chỉ là **gần đúng**: `float` giữ được khoảng 7 chữ số, `double` khoảng 15 tới 16 chữ số.

### Cách dùng

```cpp run
#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>

bool nearlyEqual(double a, double b) {
    return std::abs(a - b) <= 1e-9 * std::max({1.0, std::abs(a), std::abs(b)});   // sai số theo độ lớn của số
}

int main() {
    std::cout << (0.1 + 0.2 == 0.3) << "\n";
    std::cout << std::setprecision(17) << 0.1 + 0.2 << "\n";        // xem đủ chữ số
    std::cout << nearlyEqual(0.1 + 0.2, 0.3) << "\n";
}
```
```output
0
0.30000000000000004
1
```

### Bên dưới

Trong hệ thập phân, 1/3 là 0,333... không bao giờ hết. Trong hệ nhị phân, 1/10 cũng vậy: `0,0001100110011...` lặp mãi. Máy phải cắt ở bit thứ 53, nên `0.1` trong máy lớn hơn 0,1 thật một chút xíu. Cộng hai số đã lệch với nhau thì độ lệch lộ ra ở chữ số thứ 17.

Những số là tổng của các lũy thừa của 2, như 0,5 hay 0,75, thì lưu được chính xác.

### Lỗi hay gặp

**So sánh bằng `==`.** Dùng sai số cho phép như `nearlyEqual`. Chọn sai số theo độ lớn của số, vì 1e-9 là quá nhỏ khi so hai số cỡ tỷ.

**Dùng `double` cho tiền.** Cộng nghìn lần 0,1 sẽ lệch. Lưu số nguyên theo đơn vị nhỏ nhất: đồng, xu.

**Dùng `float` chứa số nguyên lớn.** `float` chỉ có 24 bit định trị, nên 16777217 cất vào sẽ thành 16777216.

**So sánh với NaN.** `0.0 / 0.0` cho NaN, nghĩa là "không phải số". NaN không bằng gì cả, kể cả chính nó. Kiểm tra bằng `std::isnan(x)`.

## 7. Kết hợp và so sánh

Quay lại ba dòng ở đầu bài:

- `-1 < 1u` là false, vì -1 bị **ngầm đổi** sang **không dấu** thành 4294967295.
- `0.1 + 0.2 == 0.3` là false, vì **số thực** chỉ gần đúng.
- `++x` khi `x` là `INT_MAX` là **UB**, vì **số có dấu** không được phép tràn.

**Có dấu hay không dấu:**

| | Có dấu | Không dấu |
|---|---|---|
| Hết chỗ | UB | quay vòng, có quy định |
| Khoảng 32 bit | -2³¹ tới 2³¹-1 | 0 tới 2³²-1 |
| Dịch phải số âm | giữ dấu (C++20) | chèn số 0 |
| Compiler tối ưu | nhiều hơn, nhờ giả định không tràn | ít hơn |
| Dùng cho | đếm, tính toán, hiệu số | bit, băm, giao thức |

**Một ví dụ dùng tới mọi thứ: lấy trung bình của hai số.** Nhìn đơn giản, nhưng `(a + b) / 2` tràn khi hai số cùng lớn:

```cpp run
#include <iostream>
#include <numeric>

int main() {
    int a = 2'000'000'000, b = 2'100'000'000;
    // (a + b) / 2 tràn, vì a + b vượt 2147483647
    std::cout << a + (b - a) / 2 << "\n";           // b - a nhỏ, không tràn
    std::cout << std::midpoint(a, b) << "\n";       // C++20 làm sẵn, đúng cả khi khác dấu
}
```
```output
2050000000
2050000000
```

Lỗi này từng nằm trong hàm tìm nhị phân của nhiều thư viện nổi tiếng suốt nhiều năm.

**`enum class`: kiểu số có tên và không ngầm đổi.** Khi biến chỉ nhận vài giá trị, đừng dùng `int`:

| | `enum` | `enum class` |
|---|---|---|
| Tự đổi sang `int` | có | không |
| Tên nằm ở | tràn ra scope bên ngoài | trong enum: `Color::Red` |
| Kiểu nền mặc định | do compiler chọn | `int` |

`enum class` chặn đúng loại lỗi của phần 4: compiler không cho so sánh `Color::Red` với một con số.

**Tóm lại khi viết code:** mặc định `int`, có thể lớn thì `std::int64_t`, dữ liệu ra ngoài thì kiểu có số bit, `unsigned` chỉ cho bit. Bật `-Wall -Wextra -Wconversion` và chạy test với UBSan.

## 8. Câu hỏi phỏng vấn

### [iu-overflow] [fresher] Tràn số xảy ra thế nào với int và unsigned int?
@short
Với unsigned, kết quả quay vòng theo modulo 2 mũ N, luôn xác định: số lớn nhất cộng 1 về 0. Với int, tràn là undefined behavior. Trên phần cứng thường ra số âm, nhưng compiler được giả định nó không xảy ra và có thể tối ưu sai ý mình, nên phải kiểm tra trước khi cộng.
@detail
Kiểu nhỏ như `short` được nâng lên `int` để tính, nên phép tính không tràn; chỉ lúc gán lại mới bị cắt, và việc cắt này xác định.
@follow Kiểm tra a + b có tràn không thế nào? :: Nếu b > 0 thì kiểm tra a > INT_MAX - b, nếu b < 0 thì a < INT_MIN - b. Hoặc tính bằng long long, hoặc dùng __builtin_add_overflow của GCC.
@trap Nói "tràn int thì về số âm" như điều chắc chắn.
@key
- unsigned quay vòng
- signed là UB
- kiểm tra trước khi cộng

### [iu-minus-one] [fresher] Biểu thức -1 < 1u cho kết quả gì? Vì sao?
@short
False. Khi so sánh int với unsigned int, int bị đổi ngầm sang unsigned, nên -1 thành 4294967295, lớn hơn 1. Compiler có cảnh báo -Wsign-compare. Em tránh trộn hai loại, hoặc dùng std::cmp_less của C++20.
@detail
Lỗi thật hay gặp: `if (v.size() - 5 > 0)` luôn đúng khi vector có ít hơn 5 phần tử, vì `size()` là unsigned.
@follow Nếu là -1LL < 1u thì sao? :: True. long long 64 bit chứa được mọi giá trị unsigned 32 bit, nên vế phải được đổi sang long long.
@trap Trả lời true ngay mà không để ý chữ u.
@key
- false
- int đổi sang unsigned
- 4294967295
- -Wsign-compare

### [iu-sizes] [junior] sizeof(int) và sizeof(long) là bao nhiêu? Khi nào dùng int32_t?
@short
Chuẩn chỉ quy định tối thiểu: int ít nhất 16 bit, long ít nhất 32 bit. Thực tế int là 4 byte, còn long là 8 byte trên Linux 64 bit nhưng 4 byte trên Windows. Em dùng int32_t, uint64_t khi kích thước phải đúng: file, giao thức mạng, thanh ghi phần cứng. Còn lại dùng int.
@detail
Thứ duy nhất chắc chắn: `sizeof(char) == 1`, và `short` ≤ `int` ≤ `long` ≤ `long long`.
@follow size_t là gì? :: Kiểu không dấu đủ lớn để chứa kích thước của mọi object, là kiểu của sizeof và size(). Thường 64 bit trên máy 64 bit.
@trap Nói long luôn 8 byte.
@key
- chỉ có mức tối thiểu
- long khác nhau giữa Linux, Windows
- int32_t cho dữ liệu cố định

### [iu-ub] [junior] Undefined behavior là gì? Cho vài ví dụ.
@short
Là tình huống mà chuẩn C++ không quy định điều gì sẽ xảy ra: chương trình có thể chạy đúng, sai, hoặc crash, và có thể đổi khi đổi mức tối ưu. Ví dụ: tràn số nguyên có dấu, truy cập ngoài mảng, dùng con trỏ đã giải phóng, đọc biến chưa khởi tạo, chia cho 0, data race. Em phát hiện bằng cảnh báo compiler, ASan và UBSan.
@detail
UB ảnh hưởng cả code **trước** nó: compiler suy luận ngược từ giả định "chỗ này không xảy ra".
@follow Vì sao C++ không cấm luôn UB? :: Vì kiểm tra lúc chạy tốn thời gian, và giả định không có UB cho phép compiler tối ưu tốt hơn. Đó là đánh đổi để lấy tốc độ.
@trap Nói "chạy ra đúng trên máy em nên không sao".
@key
- chuẩn không quy định
- ví dụ cụ thể
- đổi theo mức tối ưu
- ASan, UBSan

### [iu-optimizer] [middle] Compiler dùng UB để tối ưu thế nào? Cho ví dụ nguy hiểm.
@short
Compiler giả định UB không xảy ra và suy luận từ đó. Ví dụ x + 1 > x với int được coi là luôn đúng, nên đoạn kiểm tra tràn kiểu đó bị xóa. Hoặc đã đọc *p rồi mới kiểm tra p == nullptr thì phép kiểm tra bị xóa, vì đã đọc tức là p khác null.
@detail
Lợi ích thật: `for (int i = 0; i <= n; ++i)` chắc chắn kết thúc, và chỉ số `int` được nới sẵn lên 64 bit thay vì phải mô phỏng quay vòng.

Cờ giúp phòng thủ: `-fwrapv` (tràn có dấu thì quay vòng), `-fno-delete-null-pointer-checks` (kernel Linux dùng).
@follow Vì sao lỗi chỉ xuất hiện ở bản release? :: Ở -O0 compiler dịch gần như từng dòng, nên phần cứng cho kết quả như mong đợi. Bật -O2 thì các suy luận dựa trên UB mới được áp dụng.
@trap Đổ lỗi cho compiler.
@key
- giả định không xảy ra
- xóa kiểm tra tràn, null
- chỉ lộ ở -O2
- UBSan, -fwrapv

### [iu-promotion] [middle] uint8_t a = 200, b = 100; a + b bằng bao nhiêu? ~a thì sao?
@short
a + b bằng 300, vì cả hai được nâng lên int trước khi cộng. Gán lại vào uint8_t mới bị cắt còn 44. Tương tự ~a là số int âm, bằng -201, không phải 55. Muốn 55 thì phải ép lại về uint8_t.
@detail
Bẫy với dịch bit: `uint8_t x = 0x80; x << 24` là phép dịch `int` vào bit dấu. Từ C++20 kết quả xác định, trước đó thì có vấn đề. Nên đổi sang `uint32_t` trước khi dịch.
@follow uint16_t x = 65535; x * x có gì sai? :: Cả hai lên int, tích là 4294836225, vượt INT_MAX, nên là tràn số có dấu và là UB dù kiểu gốc không dấu.
@trap Trả lời 44 cho a + b.
@key
- nâng lên int
- 300, cắt khi gán
- ~a là int âm
- ép kiểu trước khi dịch

### [iu-unsigned-debate] [senior] Nên dùng unsigned cho kích thước và chỉ số không?
@short
STL dùng size_t nên không tránh hẳn được, nhưng em không dùng unsigned chỉ để diễn tả số không âm. Nó không ngăn được giá trị âm mà biến lỗi đó thành số rất lớn, trừ hai kích thước dễ quay vòng, và trộn với signed thì sai so sánh. Để tính toán em dùng signed, như std::ssize hoặc ptrdiff_t.
@detail
Core Guidelines ES.100–107 khuyên dùng signed cho số học, unsigned cho thao tác bit.

Lập luận ngược lại: chỉ cần kiểm tra `i < n` là chặn cả số âm, và quay vòng thì xác định, không phải UB.
@follow Signed có lợi gì cho tối ưu? :: Vì tràn là UB, compiler biết chỉ số tăng đều, dễ vector hóa vòng lặp hơn so với unsigned 32 bit trên máy 64 bit.
@trap Khẳng định "luôn dùng unsigned vì chứa được gấp đôi".
@key
- không ngăn được số âm
- trừ dễ quay vòng
- std::ssize, ptrdiff_t
- unsigned cho bit

### [iu-float] [senior] Vì sao 0.1 + 0.2 khác 0.3? Bạn so sánh số thực thế nào?
@short
Vì double lưu theo hệ nhị phân với 53 bit chính xác, và 0.1 là số vô hạn tuần hoàn trong hệ hai nên phải làm tròn. Sai số cộng dồn làm tổng lệch bit cuối. Em so sánh bằng sai số tương đối kết hợp tuyệt đối, chọn theo bài toán. Tiền thì dùng số nguyên theo đơn vị nhỏ nhất.
@detail
`std::numeric_limits<double>::epsilon()` là khoảng cách tại 1.0, nên dùng thẳng nó làm ngưỡng cho số cỡ triệu là sai.

Cộng số rất lớn với số rất nhỏ làm mất số nhỏ. Cộng từ nhỏ tới lớn, hoặc dùng thuật toán Kahan.
@follow NaN có gì đặc biệt? :: NaN không bằng chính nó, và mọi so sánh thứ tự với nó đều false. Vì vậy sort một mảng có NaN bằng dấu nhỏ hơn là vi phạm yêu cầu của comparator và là UB.
@trap Trả lời "so sánh với epsilon" mà không nói tới độ lớn của số.
@key
- không biểu diễn chính xác
- 53 bit
- sai số tương đối
- tiền dùng số nguyên

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Tràn signed là UB; unsigned quay vòng.
2. `-1 < 1u` là false vì `-1` bị đổi sang unsigned.
3. Kiểu nhỏ hơn `int` được nâng lên `int` khi tính.
4. Compiler giả định UB không xảy ra và có thể xóa đoạn kiểm tra của bạn.
5. Kiểm tra tràn **trước** khi tính.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| signed overflow | saind Ô-vờ-flâu | Signed overflow is undefined behavior. |
| to wrap around | rép ờ-RAUND | Unsigned arithmetic wraps around. |
| two's complement | tuz CÓM-plơ-mần(t) | Negative numbers use two's complement. |
| integer promotion | IN-tờ-jờ prờ-MÂU-shừn | Small types are promoted to int. |
| implicit conversion | im-PLI-xịt cừn-VƠ-jừn | There is an implicit conversion to unsigned. |

**Đọc thêm:** [Undefined behavior](https://en.cppreference.com/w/cpp/language/ub) · [Implicit conversions](https://en.cppreference.com/w/cpp/language/implicit_conversion) · [Core Guidelines: Arithmetic](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#SS-numbers)
