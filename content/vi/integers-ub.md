# Kiểu số và undefined behavior
@hook Vì sao `-1 < 1u` là false, và vì sao compiler được phép xóa đoạn kiểm tra tràn số của bạn? Phần này ngắn, nhưng là nơi hay ra câu "đoán output" nhất.

## 1. Định nghĩa và cách hoạt động

- **Số có dấu** (signed): lưu theo **bù 2**, C++20 quy định rõ điều này.
- **Số không dấu** (unsigned): tính theo modulo 2^N, tràn thì quay vòng, luôn xác định.
- **Undefined behavior (UB)**: chuẩn không quy định gì cả. Compiler được giả định nó **không bao giờ xảy ra**.

```diagram twos-complement
1. Số 5 trong 8 bit.
2. Lấy số đối theo bù 2: đảo mọi bit rồi cộng 1.
3. Cùng dãy bit đó, đọc là có dấu thì ra -5, đọc là không dấu thì ra 251.
4. Số lớn nhất cộng 1 thì phần cứng ra số nhỏ nhất. Nhưng trong C++, tràn `int` là UB, nên không được dựa vào điều này.
```

### Kích thước

| Kiểu | Chuẩn đảm bảo | Linux/macOS 64 bit | Windows 64 bit |
|---|---|---|---|
| `short` | ít nhất 16 bit | 16 | 16 |
| `int` | ít nhất 16 bit | 32 | 32 |
| `long` | ít nhất 32 bit | **64** | **32** |
| `long long` | ít nhất 64 bit | 64 | 64 |

Cần đúng số bit thì dùng `std::int32_t`, `std::uint64_t`. `char` có dấu hay không tùy nền tảng (x86 có, ARM Linux không).

### Ngầm đổi kiểu

1. **Integer promotion**: kiểu nhỏ hơn `int` được nâng thành `int` trước khi tính.
2. **Trộn signed và unsigned cùng cỡ**: signed bị đổi sang unsigned.

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    std::uint8_t a = 200, b = 100;
    std::cout << a + b << "\n";                            // tính bằng int: 300
    std::uint8_t c = static_cast<std::uint8_t>(a + b);     // cắt còn 8 bit: 300 - 256
    std::cout << static_cast<int>(c) << "\n";

    int x = -1;
    unsigned y = 1;
    std::cout << std::boolalpha << (static_cast<unsigned>(x) < y) << "\n";   // điều ngầm xảy ra trong x < y
    std::cout << static_cast<unsigned>(x) << "\n";
    std::cout << -7 / 2 << " " << -7 % 2 << "\n";          // chia cắt về phía 0
}
```
```output
300
44
false
4294967295
-3 -1
```

### Bên dưới: compiler dùng UB để tối ưu

Vì tràn `int` không được phép xảy ra, compiler coi `x + 1 > x` là luôn đúng và xóa phép so sánh. Bấm "Xem assembly": hàm có dấu chỉ còn trả về 1, hàm không dấu vẫn phải so sánh.

```cpp run asm
#include <iostream>

bool growsSigned(int x) { return x + 1 > x; }             // GCC: luôn trả về true
bool growsUnsigned(unsigned x) { return x + 1 > x; }      // phải tính thật

int main() {
    std::cout << growsSigned(5) << " " << growsUnsigned(4294967295u) << "\n";
}
```
```output
1 0
```

## 2. Cách dùng và lưu ý

- Mặc định dùng `int`; cần lớn hơn 2 tỷ thì `long long` hoặc `std::int64_t`.
- Unsigned dành cho thao tác bit, hash, dữ liệu giao thức. Đừng dùng chỉ để nói "số này không âm".
- Bật `-Wall -Wextra -Wconversion`. C++20 có `std::cmp_less(-1, 1u)` cho kết quả đúng.
- `enum class` thay cho `enum`: không tự đổi sang `int`, tên không tràn ra ngoài.

### Lỗi 1: tràn số có dấu

```cpp bad run asan expect=overflow
#include <iostream>
#include <limits>

int main() {
    int big = std::numeric_limits<int>::max();
    int sum = big + 1;                    // UB, UBSan sẽ báo
    std::cout << sum << "\n";
}
```

Kiểm tra **trước** khi cộng: `if (a > INT_MAX - b)` với `b > 0`. Kiểm tra sau khi đã tràn thì muộn, và compiler có thể xóa luôn đoạn kiểm tra.

### Lỗi 2: vòng lặp lùi với unsigned

`for (size_t i = v.size() - 1; i >= 0; --i)` không bao giờ dừng, vì unsigned luôn >= 0. Vector rỗng thì `size() - 1` thành số khổng lồ. Viết `for (size_t i = v.size(); i-- > 0;)`.

### Lỗi 3: nhân trước, đổi kiểu sau

`long long area = w * h;` với `w`, `h` là `int`: phép nhân tính bằng `int` và tràn trước khi gán. Viết `1LL * w * h`.

### Lỗi 4: so sánh số thực bằng `==`

`0.1 + 0.2 == 0.3` là false, vì các số này không biểu diễn chính xác được trong hệ nhị phân. So sánh với sai số cho phép, và dùng số nguyên (đồng, xu) cho tiền.

## 3. So sánh

| | signed | unsigned |
|---|---|---|
| Tràn số | UB | quay vòng modulo 2^N |
| Miền 32 bit | -2³¹ … 2³¹-1 | 0 … 2³²-1 |
| Dịch phải số âm | giữ dấu (C++20) | chèn 0 |
| Dùng cho | số đếm, phép tính | bit, hash, giao thức |

| | Undefined | Unspecified | Implementation-defined |
|---|---|---|---|
| Ý nghĩa | không đảm bảo gì | một trong vài kết quả hợp lệ | compiler chọn và ghi tài liệu |
| Ví dụ | tràn `int`, đọc biến chưa khởi tạo | thứ tự tính đối số hàm | `sizeof(long)`, dấu của `char` |

| | `enum` | `enum class` |
|---|---|---|
| Tự đổi sang `int` | có | không |
| Tên nằm ở | scope bên ngoài | trong enum: `Color::Red` |
| Kiểu nền mặc định | do compiler chọn | `int` |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
