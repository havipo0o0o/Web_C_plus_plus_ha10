# Bit, mặt nạ và endian
@hook Đếm số bit 1, bật tắt một cờ, kiểm tra lũy thừa của 2, gửi một số qua mạng cho đúng: nhóm câu hỏi ngắn này gần như luôn có mặt khi phỏng vấn C hoặc C++ hệ thống.

## Tổng quan

Mọi số nguyên trong máy là một dãy bit. Thường ta không cần nghĩ tới điều đó. Nhưng có ba việc bắt buộc phải nhìn thấy từng bit:

- **Gói nhiều thông tin nhỏ vào một số**: quyền đọc, ghi, chạy của một file; các cờ của một gói tin.
- **Nói chuyện với phần cứng**: mỗi bit của một thanh ghi bật tắt một chức năng.
- **Trao đổi dữ liệu với máy khác**: hai máy có thể xếp các byte của cùng một số theo hai thứ tự khác nhau.

```map
Sáu toán tử bit :: &, |, ^, ~, <<, >> và những cái bẫy đi kèm.
Mặt nạ bit :: Bật, tắt, đảo và kiểm tra đúng một bit.
Các mẹo hay bị hỏi :: Xóa bit 1 thấp nhất, lũy thừa của 2, đếm bit, XOR.
Endian :: Bốn byte của một số nằm trong bộ nhớ theo thứ tự nào.
Thanh ghi phần cứng :: volatile, và lỗi khi hai nơi cùng sửa một thanh ghi.
```

Trong cả bài, bit được đánh số từ **bên phải**, bắt đầu từ **0**. Bit 0 có giá trị 1, bit 3 có giá trị 8.

## 1. Sáu toán tử bit

### Là gì

| Toán tử | Nghĩa | Ví dụ với `a = 1100`, `b = 1010` |
|---|---|---|
| `a & b` | 1 khi **cả hai** là 1 | `1000` |
| `a \| b` | 1 khi **ít nhất một** bên là 1 | `1110` |
| `a ^ b` | 1 khi hai bên **khác nhau** | `0110` |
| `~a` | đảo mọi bit | `...0011` |
| `a << 1` | dịch trái, bằng nhân 2 | `11000` |
| `a >> 1` | dịch phải, bằng chia 2 | `0110` |

### Cách dùng

```cpp run
#include <bitset>
#include <iostream>

int main() {
    // 0b là số viết theo hệ 2, dấu ' chỉ để dễ đọc
    unsigned a = 0b1100, b = 0b1010;
    std::cout << std::bitset<4>(a & b) << " " << std::bitset<4>(a | b) << " "
              << std::bitset<4>(a ^ b) << " " << std::bitset<8>(~a) << "\n";
    std::cout << (a << 1) << " " << (a >> 1) << "\n";
}
```
```output
1000 1110 0110 11110011
24 6
```

### Bên dưới

Mỗi toán tử này là **một lệnh** của CPU và tốn khoảng một chu kỳ. Compiler cũng tự đổi `x % 8` thành `x & 7` và `x * 2` thành phép dịch, với số unsigned. Vì vậy hãy viết `x % 8` khi ý bạn là "chia lấy dư": nó dễ đọc hơn mà không chậm hơn.

### Lỗi hay gặp

**Quên ngoặc.** `&`, `|`, `^` có độ ưu tiên **thấp hơn** `==`. `if (x & 1 == 0)` được hiểu là `x & (1 == 0)`, tức là luôn bằng 0. Luôn viết `if ((x & 1) == 0)`.

**Nhầm `&` với `&&`.** `&&` hỏi "cả hai có khác 0 không" và dừng sớm khi vế trái sai. `2 & 1` là 0, còn `2 && 1` là `true`.

**`~` trên kiểu nhỏ.** `uint8_t` tự lên `int` trước khi tính, nên `~x` là số 32 bit:

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    std::uint8_t x = 0x0F;
    int flipped = ~x;  // 0xFFFFFFF0, không phải 0xF0
    std::cout << (flipped == 0xF0) << " " << (static_cast<std::uint8_t>(~x) == 0xF0) << "\n";
}
```
```output
0 1
```

**Dịch quá số bit.** `1u << 32` với `unsigned` 32 bit là UB. Trên x86, CPU chỉ nhìn 5 bit cuối của số lần dịch nên có thể ra `1`; compiler tính sẵn thì có thể ra `0`. Muốn số 64 bit, viết `1ULL << n`.

**Dùng số có dấu cho việc thao tác bit.** Dịch phải số âm sẽ điền thêm bit 1 ở bên trái. Hãy dùng `unsigned`, `uint8_t`, `uint32_t`, `uint64_t`.

## 2. Mặt nạ bit

### Là gì

**Mặt nạ (mask)** là một số có bit 1 ở đúng những chỗ ta quan tâm. `1u << n` là mặt nạ của riêng bit `n`.

```diagram bit-mask
1. **Bật** bit 3: `x | (1u << 3)`. Phép "hoặc" với 1 luôn ra 1, với 0 thì giữ nguyên.
2. **Tắt** bit 5: `x & ~(1u << 5)`. Mặt nạ bị đảo, nên chỉ có bit 5 là 0.
3. **Đảo** bit 1: `x ^ (1u << 1)`. Khác với 1 thì đổi, khác với 0 thì giữ.
4. **Kiểm tra** bit 6: `(x >> 6) & 1u`. Đưa bit cần xem về vị trí 0 rồi che các bit khác.
```

### Cách dùng

Bốn dòng này nên viết được mà không cần nghĩ:

```cpp
x |=  (1u << n);          // bật
x &= ~(1u << n);          // tắt
x ^=  (1u << n);          // đảo
bool on = (x >> n) & 1u;  // kiểm tra
```

**Một trường nhiều bit** thì cần thêm một bước: xóa chỗ cũ rồi mới đặt giá trị mới.

```cpp run
#include <cstdint>
#include <iostream>

// Đặt giá trị v vào trường rộng w bit (1 tới 31), bắt đầu từ bit pos
constexpr std::uint32_t setField(std::uint32_t reg, int pos, int w, std::uint32_t v) {
    // w = 3 thì (1u << 3) - 1 là 111
    std::uint32_t mask = ((1u << w) - 1) << pos;
    // & mask: v quá lớn cũng không tràn sang bên cạnh
    return (reg & ~mask) | ((v << pos) & mask);
}
constexpr std::uint32_t getField(std::uint32_t reg, int pos, int w) {
    return (reg >> pos) & ((1u << w) - 1);
}

int main() {
    std::uint32_t r = setField(0xFFFF, 4, 3, 5);
    std::cout << std::hex << r << " " << getField(r, 4, 3) << "\n";
}
```
```output
ffdf 5
```

**Cờ có tên** thì dùng `enum class` và tự nạp chồng `|`, `&`. Người đọc thấy tên, compiler chặn việc trộn nhầm hai loại cờ:

```cpp run
#include <cstdint>
#include <iostream>

enum class Perm : std::uint8_t { None = 0, Read = 1 << 0, Write = 1 << 1, Exec = 1 << 2 };

constexpr Perm operator|(Perm a, Perm b) { return Perm(std::uint8_t(a) | std::uint8_t(b)); }
constexpr Perm operator&(Perm a, Perm b) { return Perm(std::uint8_t(a) & std::uint8_t(b)); }
// chỉ giữ ba bit đang dùng
constexpr Perm operator~(Perm a) { return Perm(~std::uint8_t(a) & 0b111); }
constexpr bool has(Perm all, Perm p) { return (all & p) == p; }

int main() {
    Perm p = Perm::Read | Perm::Write;
    p = p & ~Perm::Write;  // tắt quyền ghi
    std::cout << has(p, Perm::Read) << has(p, Perm::Write) << has(p, Perm::Exec) << "\n";
}
```
```output
100
```

### Bên dưới

`setField` với các số biết trước chỉ còn **hai lệnh**: một `and` và một `or`. Không có vòng lặp, không có `if`, nên cũng không có chỗ cho CPU đoán sai nhánh.

### Khi nào dùng

Khi có nhiều giá trị đúng hoặc sai luôn đi cùng nhau, khi giao thức hay phần cứng quy định từng bit, hoặc khi cần so sánh nhiều cờ một lần. Còn class bình thường có hai ba biến `bool` thì cứ để `bool`: dễ đọc hơn nhiều.

### Lỗi hay gặp

**`x &= (1u << n)` khi muốn tắt.** Quên dấu `~` thì tắt hết các bit khác.

**Viết `1 << 31` hoặc `1 << 40`.** Số `1` là `int`. Dùng `1u` cho 32 bit, `1ULL` cho 64 bit.

## 3. Các mẹo hay bị hỏi

### Là gì

Gần như mọi mẹo đều dựa trên một nhận xét: **trừ 1 làm bit 1 thấp nhất thành 0, và mọi bit 0 phía sau nó thành 1**.

```text
x         = 1011 0100
x - 1     = 1011 0011
x & (x-1) = 1011 0000     mất đúng một bit 1, bit thấp nhất
x & -x    = 0000 0100     chỉ giữ lại bit 1 thấp nhất
```

| Cần | Viết tay | C++20 trong `<bit>` |
|---|---|---|
| Là lũy thừa của 2? | `x != 0 && (x & (x - 1)) == 0` | `std::has_single_bit(x)` |
| Đếm số bit 1 | lặp `x &= x - 1` | `std::popcount(x)` |
| Vị trí bit 1 thấp nhất | dịch phải tới khi gặp 1 | `std::countr_zero(x)` |
| Cần mấy bit để viết x | dịch phải tới khi bằng 0 | `std::bit_width(x)` |
| Làm tròn lên bội của 8 | `(x + 7) & ~7u` | |

### Cách dùng

```cpp run
#include <bit>
#include <iostream>
#include <vector>

int countBits(unsigned x) {
    int n = 0;
    while (x) { x &= x - 1; ++n; }        // mỗi vòng bỏ đúng một bit 1
    return n;
}
bool isPow2(unsigned x) { return x != 0 && (x & (x - 1)) == 0; }

int onlyOne(const std::vector<int>& a) {  // mọi số xuất hiện hai lần, trừ một số
    int r = 0;
    for (int x : a) r ^= x;               // x ^ x = 0, thứ tự không quan trọng
    return r;
}

int main() {
    std::cout << countBits(0b10110100) << " " << std::popcount(0b10110100u) << "\n";
    std::cout << isPow2(64) << isPow2(65) << isPow2(0) << "\n";
    std::cout << onlyOne({4, 7, 4, 9, 7}) << " " << ((13 + 7) & ~7) << "\n";
}
```
```output
4 4
100
9 16
```

### Bên dưới

`std::popcount` là **một lệnh** `popcnt` nếu bạn cho phép dùng CPU đời mới (`-march=x86-64-v2` trở lên). Không có cờ đó, GCC gọi một hàm phụ vì phải chạy được trên cả CPU rất cũ.

Cách `x &= x - 1` lặp đúng bằng **số bit 1**, còn cách dịch từng bit luôn lặp tới 32 lần. Người phỏng vấn hay hỏi thêm chỗ này.

### Lỗi hay gặp

**Quên số 0.** `(0 & (0 - 1)) == 0` là đúng, nên thiếu điều kiện `x != 0` thì 0 bị coi là lũy thừa của 2.

**Đổi chỗ hai số bằng XOR.** `a ^= b; b ^= a; a ^= b;` chỉ là trò đố. Nó sai khi `a` và `b` là cùng một biến, và không nhanh hơn `std::swap`.

## 4. Endian

### Là gì

Một số 32 bit chiếm 4 byte, tức 4 địa chỉ liền nhau. Byte nào nằm ở địa chỉ nhỏ nhất? Có hai cách, và cả hai đều đúng:

- **Little-endian**: byte **thấp** nhất nằm trước. x86 và hầu hết máy ARM ngày nay dùng cách này.
- **Big-endian**: byte **cao** nhất nằm trước, giống cách ta viết số. Các giao thức mạng (IP, TCP) dùng cách này, nên nó còn có tên là **network byte order**.

```diagram endian-bytes
1. Số `0x12345678` gồm bốn byte. `12` là byte cao nhất, `78` là byte thấp nhất.
2. Máy little-endian: byte thấp `78` nằm ở địa chỉ nhỏ nhất.
3. Trên mạng: byte cao `12` đi trước (big-endian).
4. Chép thẳng 4 byte đó vào `int` của máy little-endian thì đọc ra số khác. Phải đảo lại.
```

### Cách dùng

Cách chắc chắn nhất là **ghép bằng phép dịch**. Nó đúng trên mọi máy, vì chỉ nói về giá trị chứ không nói về bộ nhớ:

```cpp run good
#include <bit>
#include <cstdint>
#include <iostream>

std::uint32_t readBE32(const unsigned char* p) {
    return std::uint32_t(p[0]) << 24 | std::uint32_t(p[1]) << 16
         | std::uint32_t(p[2]) << 8  | std::uint32_t(p[3]);
}
void writeBE32(unsigned char* p, std::uint32_t v) {
    // mỗi phép gán chỉ giữ 8 bit cuối
    p[0] = v >> 24; p[1] = v >> 16; p[2] = v >> 8; p[3] = v;
}

int main() {
    unsigned char buf[4];
    writeBE32(buf, 0x12345678);
    std::cout << std::hex << int(buf[0]) << " " << readBE32(buf) << "\n";
    // C++20: hỏi máy đang chạy
    std::cout << (std::endian::native == std::endian::little) << "\n";
}
```
```output
12 12345678
1
```

Trên Linux có sẵn `htonl` và `ntohl` (host to network long), `htons` và `ntohs` cho số 16 bit. C++23 có `std::byteswap`.

### Bên dưới

`readBE32` trông có vẻ chậm, nhưng compiler nhận ra ý định. GCC với `-O2` trên x86 chỉ sinh hai lệnh:

```asm
readBE32(unsigned char const*):
        mov     eax, DWORD PTR [rdi]     ; đọc cả 4 byte một lần
        bswap   eax                      ; đảo thứ tự byte
        ret
```

Endian chỉ nói về thứ tự **byte trong bộ nhớ**. Khi số đã nằm trong thanh ghi thì không còn khái niệm đó, và `x >> 8` cho cùng kết quả trên mọi máy.

### Lỗi hay gặp

**`*(uint32_t*)buf` để đọc gói tin.** Sai ba lần: sai endian, `buf` có thể không nằm ở địa chỉ chia hết cho 4 (một số CPU dừng chương trình), và vi phạm strict aliasing nên là UB.

**Gửi cả struct bằng `send(&header, sizeof header)`.** Bên kia có thể khác endian, khác padding, khác kích thước `long`. Ghi từng trường.

**Dùng `char` khi ghép byte.** `char` thường có dấu: byte `0x80` thành -128 và kéo theo cả đống bit 1. Dùng `unsigned char` hoặc `uint8_t`.

## 5. Thanh ghi phần cứng

### Là gì

Trên vi điều khiển, phần cứng được điều khiển qua những **địa chỉ đặc biệt**. Ghi vào địa chỉ `0x40020014` không cất dữ liệu vào RAM, mà bật tắt chân tín hiệu của chip.

Compiler không biết điều đó. Thấy bạn đọc một địa chỉ hai lần, nó sẽ bỏ bớt một lần. Từ khóa **`volatile`** nói: "mỗi lần đọc và ghi trong code đều phải thật sự xảy ra, đúng thứ tự đó".

### Cách dùng

```cpp
#define GPIOA_ODR (*reinterpret_cast<volatile std::uint32_t*>(0x40020014))

GPIOA_ODR |= (1u << 5);                        // bật đèn ở chân 5
GPIOA_ODR &= ~(1u << 5);                       // tắt đèn

// chờ phần cứng báo có dữ liệu; thiếu volatile là treo mãi
while ((UART_SR & (1u << 5)) == 0) { }
```

### Bên dưới

`REG |= (1u << 5);` trông như một thao tác, nhưng CPU làm **ba bước**: đọc, sửa, ghi (read-modify-write).

```text
main:       đọc REG = 0000 ............................. ghi REG = 0010 0000
ngắt:                       bật bit 3, REG = 0000 1000
kết quả:    bit 3 biến mất
```

Ngắt chen vào giữa ba bước đó thì thay đổi của nó bị ghi đè. Đây chính là race condition, chỉ có một CPU cũng xảy ra.

### Khi nào dùng

Cách sửa, từ đơn giản tới tốt nhất: tắt ngắt trong lúc sửa; dùng thanh ghi riêng để bật và tắt nếu chip có (ghi 1 vào đâu thì bit đó đổi, không cần đọc trước); hoặc dùng `std::atomic` khi đó là biến trong RAM.

### Lỗi hay gặp

**Dùng `volatile` để đồng bộ hai thread.** Nó không làm phép cộng thành một bước, không ngăn CPU đổi thứ tự lệnh, và data race vẫn là UB. Giữa các thread thì dùng [std::atomic](#/vi/l/atomics-memory-order).

**Mô tả thanh ghi bằng bit-field rồi mang sang compiler khác.** Thứ tự các bit trong bit-field do compiler quyết định. Xem [struct và căn lề](#/vi/l/struct-alignment).

## 6. Kết hợp và so sánh

**Có nhiều cờ đúng hoặc sai, chọn kiểu nào?**

| | Khi nào hợp | Lưu ý |
|---|---|---|
| vài biến `bool` | class bình thường | mỗi biến 1 byte, dễ đọc nhất |
| `enum class` và mặt nạ | cờ có tên, đi qua hàm hay giao thức | phải tự viết `\|` và `&` |
| `std::bitset<N>` | N biết trước, cần `count()`, `any()` | không đổi kích thước được |
| `std::vector<bool>` | số lượng chỉ biết lúc chạy | không lấy được `bool&` tới phần tử |
| bit-field | tiết kiệm bộ nhớ trong struct nội bộ | thứ tự bit không cố định |

**Ghép lại: đọc một gói tin nhỏ.** Byte đầu chứa phiên bản (4 bit cao) và cờ (4 bit thấp), hai byte sau là độ dài theo big-endian. Đoạn code dưới dùng đủ mặt nạ, dịch, endian, và kiểm tra độ dài trước khi đọc:

```cpp run good
#include <cstdint>
#include <iostream>
#include <optional>
#include <span>

struct Header { int version; bool urgent; std::uint16_t length; };

std::optional<Header> parse(std::span<const std::uint8_t> b) {
    if (b.size() < 3) return std::nullopt;  // luôn kiểm tra trước khi đọc
    Header h;
    h.version = b[0] >> 4;                                    // 4 bit cao
    h.urgent  = (b[0] & 0x01) != 0;
    h.length  = static_cast<std::uint16_t>(b[1] << 8 | b[2]);
    // độ dài do bên kia gửi: không được tin
    if (b.size() - 3 < h.length) return std::nullopt;
    return h;
}

int main() {
    const std::uint8_t ok[] = {0x41, 0x00, 0x02, 'h', 'i'}, lie[] = {0x41, 0xFF, 0xFF, 'h'};
    if (auto h = parse(ok)) std::cout << h->version << " " << h->urgent << " " << h->length << "\n";
    std::cout << parse(lie).has_value() << "\n";
}
```
```output
4 1 2
0
```

## 7. Câu hỏi phỏng vấn

### [be-ops] [fresher] Bật, tắt, đảo và kiểm tra bit thứ n của một số thế nào?
@short
Em tạo mặt nạ bằng 1u dịch trái n. Bật thì dùng phép hoặc với mặt nạ. Tắt thì dùng phép và với mặt nạ đã đảo. Đảo thì dùng XOR. Kiểm tra thì dịch phải n rồi và với 1. Em dùng số unsigned để tránh rắc rối với bit dấu.
@detail
`x |= 1u << n; x &= ~(1u << n); x ^= 1u << n; bool on = (x >> n) & 1u;` Với số 64 bit phải viết `1ULL << n`.
@follow Đặt bit n thành giá trị b cho trước, không dùng if? :: x = (x & ~(1u << n)) | (unsigned(b) << n). Xóa chỗ đó trước rồi đặt giá trị mới vào.
@trap Viết x &= (1u << n) để tắt bit, quên dấu ~.
@key
- mặt nạ 1u << n
- | bật, & ~ tắt, ^ đảo
- dùng unsigned

### [be-and] [fresher] & và && khác nhau thế nào?
@short
& làm việc trên từng bit và cho ra một số. && là phép "và" logic, cho ra true hoặc false, và nếu vế trái sai thì không tính vế phải. Ví dụ 2 & 1 bằng 0, còn 2 && 1 là true.
@detail
Tính dừng sớm rất hay dùng: `if (p && p->ok())`. Thay bằng `&` thì `p->ok()` vẫn chạy khi `p` là `nullptr`.
@follow if (x & 1 == 0) sai ở đâu? :: Phép == được tính trước, nên thành x & 0, luôn bằng 0. Phải viết (x & 1) == 0.
@trap Nói hai toán tử cho cùng kết quả với mọi số.
@key
- & trên từng bit
- && logic, dừng sớm
- ưu tiên thấp hơn ==

### [be-pow2] [junior] Kiểm tra một số có phải lũy thừa của 2 thế nào? Vì sao đúng?
@short
Em kiểm tra x khác 0 và x & (x - 1) bằng 0. Lũy thừa của 2 chỉ có đúng một bit 1. Trừ đi 1 thì bit đó thành 0 và mọi bit phía sau thành 1, nên hai số không có bit 1 nào chung. Từ C++20 có sẵn std::has_single_bit.
@detail
Ví dụ: 8 là `1000`, 7 là `0111`, và là `0000`. Còn 12 là `1100`, 11 là `1011`, và là `1000` khác 0.
@follow Vì sao nhiều bảng băm chọn số bucket là lũy thừa của 2? :: Vì hash % n đổi được thành hash & (n - 1), nhanh hơn phép chia nhiều lần. Đổi lại hàm băm phải trộn tốt các bit thấp.
@trap Quên trường hợp x bằng 0.
@key
- chỉ một bit 1
- x & (x - 1) xóa bit 1 thấp nhất
- loại trường hợp 0

### [be-count] [junior] Đếm số bit 1 trong một số 32 bit. Có những cách nào?
@short
Cách đơn giản là xét từng bit, 32 vòng. Cách hay hơn là lặp x = x & (x - 1), mỗi vòng xóa một bit 1, nên chỉ lặp bằng số bit 1. Trong thực tế em dùng std::popcount của C++20, compiler đổi thành một lệnh popcnt nếu CPU hỗ trợ.
@detail
Nếu phải đếm cho rất nhiều số mà không có lệnh `popcnt`, dùng bảng tra 256 phần tử cho từng byte.
@follow Đếm số bit khác nhau giữa hai số? :: popcount(a ^ b). XOR cho 1 đúng ở những chỗ hai số khác nhau. Đó là khoảng cách Hamming.
@trap Dùng số có dấu rồi dịch phải: số âm sẽ lặp mãi vì bit 1 cứ được điền thêm vào.
@key
- x & (x - 1)
- std::popcount
- dùng unsigned

### [be-endian] [junior] Little-endian và big-endian là gì? Làm sao biết máy đang dùng loại nào?
@short
Đó là thứ tự các byte của một số trong bộ nhớ. Little-endian đặt byte thấp nhất ở địa chỉ nhỏ nhất, x86 và phần lớn ARM dùng cách này. Big-endian đặt byte cao nhất trước, các giao thức mạng dùng cách này. Để biết, em xem std::endian::native của C++20, hoặc chép số 1 vào mảng byte bằng memcpy rồi xem byte đầu có bằng 1 không.
@detail
Nhìn số qua `unsigned char*` cũng được, vì đó là kiểu được phép đọc mọi object: `unsigned x = 1; bool little = *reinterpret_cast<unsigned char*>(&x) == 1;`
@follow Chuỗi char có bị ảnh hưởng bởi endian không? :: Không, vì mỗi ký tự chỉ có 1 byte. Endian chỉ ảnh hưởng tới số dài hơn 1 byte. UTF-16 thì có bị ảnh hưởng.
@trap Dùng union để kiểm tra rồi nói đó là C++ chuẩn. Trong C thì được, trong C++ là UB.
@key
- thứ tự byte trong bộ nhớ
- x86 là little, mạng là big
- std::endian::native

### [be-network] [middle] Gửi một struct có các trường int qua socket cho máy khác. Cần lo những gì?
@short
Em không gửi thẳng vùng nhớ của struct, vì hai máy có thể khác endian, khác padding và khác kích thước kiểu. Em ghi từng trường vào một buffer byte, dùng kiểu có kích thước cố định như uint32_t và thứ tự big-endian. Bên nhận đọc từng trường theo đúng thứ tự đó, kiểm tra đủ độ dài trước khi đọc.
@detail
Nên thêm số phiên bản và độ dài ở đầu gói để sau này thêm trường mà không hỏng bản cũ. Trong dự án thật thường dùng sẵn Protocol Buffers hoặc FlatBuffers.
@follow Dùng __attribute__((packed)) cho khỏi padding thì sao? :: Hết padding nhưng vẫn sai endian. Ngoài ra lấy con trỏ tới trường lệch địa chỉ có thể làm CPU dừng chương trình.
@trap Chỉ nhắc tới htonl mà quên padding và kích thước kiểu.
@key
- endian, padding, kích thước kiểu
- ghi từng trường, uint32_t
- kiểm tra độ dài

### [be-shift] [middle] Những phép dịch bit nào nguy hiểm trong C++?
@short
Dịch một số lượng âm, hoặc bằng hay lớn hơn số bit của kiểu, là UB. Ví dụ 1u dịch 32. Dịch phải số âm từ C++20 được quy định là giữ bit dấu, trước đó thì tùy compiler. Kiểu nhỏ như uint8_t tự lên int trước khi dịch, nên kết quả có thể vượt quá 8 bit. Vì vậy em luôn dùng unsigned và kiểm tra số lần dịch.
@detail
`1 << 31` từng là UB trong C++11, còn từ C++20 chắc chắn ra số âm nhỏ nhất. Viết `1u << 31` là khỏi phải nhớ.
@follow Tạo mặt nạ n bit thấp với n có thể bằng 32? :: n >= 32 ? ~0u : (1u << n) - 1. Hoặc tính bằng số 64 bit rồi cắt lại.
@trap Nói 1 << 32 bằng 0.
@key
- dịch quá số bit là UB
- integer promotion
- dùng unsigned

### [be-volatile] [middle] volatile dùng để làm gì? Có dùng được giữa các thread không?
@short
volatile báo cho compiler rằng giá trị có thể thay đổi từ bên ngoài, nên mỗi lần đọc và ghi trong code phải thật sự xảy ra. Nó dành cho thanh ghi phần cứng và biến được sửa trong signal handler. Nó không dùng để đồng bộ thread, vì không làm thao tác thành atomic và không tạo thứ tự giữa các thread. Giữa các thread em dùng std::atomic hoặc mutex.
@detail
Hai thread cùng đọc ghi một biến `volatile int` vẫn là data race, tức UB. Java và C# có từ khóa cùng tên nhưng nghĩa khác, đó là lý do nhiều người nhầm.
@follow Biến vừa là const vừa là volatile có nghĩa không? :: Có. Đó là thanh ghi chỉ đọc: chương trình không được ghi, nhưng phần cứng có thể đổi nó.
@trap Trả lời "volatile giúp biến an toàn giữa các thread".
@key
- đọc ghi phải thật sự xảy ra
- thanh ghi, signal handler
- không thay được atomic

### [be-rmw] [senior] Hàm main và hàm ngắt cùng sửa các bit khác nhau của một thanh ghi. Thỉnh thoảng một bit bị mất. Vì sao, sửa thế nào?
@short
REG |= bit gồm ba bước: đọc, sửa, ghi. Nếu ngắt xảy ra giữa lúc đọc và lúc ghi, main sẽ ghi đè bằng giá trị cũ và làm mất bit mà ngắt vừa đặt. Dù hai bên sửa hai bit khác nhau thì vẫn là cùng một ô nhớ. Cách sửa tốt nhất là dùng thanh ghi set và clear riêng nếu chip có, vì ghi vào đó là một bước. Nếu không thì tắt ngắt trong đoạn rất ngắn đó rồi bật lại đúng trạng thái cũ.
@detail
Nhiều dòng ARM Cortex-M có thanh ghi `BSRR` cho chân GPIO: ghi 1 vào nửa thấp để bật, vào nửa cao để tắt. Khi tắt ngắt phải **khôi phục** trạng thái cũ, không bật thẳng, vì hàm có thể được gọi lúc ngắt vốn đã tắt.
@follow Nếu là biến trong RAM dùng chung giữa hai thread thì sao? :: Dùng std::atomic<uint32_t> với fetch_or và fetch_and. Mỗi lời gọi là một thao tác không chia được.
@trap Nói "thêm volatile là xong". volatile không gộp ba bước thành một.
@key
- đọc, sửa, ghi là ba bước
- cùng một ô nhớ
- thanh ghi set/clear, tắt ngắt
- khôi phục trạng thái ngắt

### [be-parse] [senior] Bạn viết bộ đọc cho một giao thức nhị phân nhận từ mạng. Thiết kế thế nào để an toàn?
@short
Em coi mọi byte nhận được là không đáng tin. Em viết một class Reader giữ span và vị trí hiện tại, mỗi hàm đọc kiểm tra còn đủ byte không rồi mới ghép số theo big-endian. Độ dài do bên kia gửi phải được so với số byte còn lại và với một giới hạn tối đa trước khi cấp phát. Cuối cùng em chạy fuzz test cùng AddressSanitizer.
@detail
Lỗi kinh điển là phép kiểm tra bị tràn số: `if (pos + len > size)` sai khi `len` rất lớn. Viết `if (len > size - pos)` với `pos <= size` luôn đúng.
@follow TCP trả về nửa gói tin thì sao? :: TCP là một dòng byte, không giữ ranh giới gói. Phải gom vào buffer, chỉ xử lý khi đã đủ độ dài ghi ở đầu gói, và giữ phần dư cho lần sau.
@trap Cấp phát ngay theo độ dài đọc được từ gói tin. Kẻ xấu gửi 4 tỉ là hết bộ nhớ.
@key
- không tin dữ liệu vào
- kiểm tra trước mỗi lần đọc
- tránh tràn số khi kiểm tra
- fuzz và ASan

## 8. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Bật `|`, tắt `& ~`, đảo `^`, kiểm tra `(x >> n) & 1u`.
2. `x & (x - 1)` xóa bit 1 thấp nhất.
3. `&` yếu hơn `==`: luôn thêm ngoặc.
4. x86 là little-endian, mạng là big-endian; ghép byte bằng phép dịch.
5. `volatile` cho phần cứng, `std::atomic` cho thread.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| bitwise operator | BIT-goai-z OP-pờ-rây-tờ | I use the bitwise AND operator to test a flag. |
| mask | mát-s(k) | I build a mask by shifting one to the left. |
| least significant bit | lít-s(t) s(ig)-NI-phi-cần(t) bít | x and x minus one clears the least significant set bit. |
| little-endian | LÍ-tồ EN-đì-ần | x86 is little-endian, so the low byte comes first. |
| network byte order | NÉT-guợc bai-t O-đờ | Multi-byte fields are sent in network byte order. |
| read-modify-write | rít MO-đì-phai rai-t | A read-modify-write sequence is not atomic. |

**Đọc thêm:** [Thư viện bit của C++20](https://en.cppreference.com/w/cpp/header/bit) · [std::endian](https://en.cppreference.com/w/cpp/types/endian) · [Các mẹo với bit](https://graphics.stanford.edu/~seander/bithacks.html) · [volatile](https://en.cppreference.com/w/cpp/language/cv)
