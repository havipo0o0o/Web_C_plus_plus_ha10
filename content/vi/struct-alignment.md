# struct, union và alignment
@hook Vì sao một struct gồm hai `char` và một `double` lại chiếm 24 byte? Câu này kiểm tra bạn có hiểu CPU đọc bộ nhớ thế nào, và nó quyết định bao nhiêu dữ liệu vừa trong cache.

## Tổng quan

Khi gom nhiều biến vào một `struct`, bạn nghĩ kích thước là tổng của chúng. Hai `char` (1 byte) và một `double` (8 byte) là 10 byte. Compiler lại trả lời 24:

```cpp run
#include <iostream>

struct Bad { char a; double b; char c; };       // 1 + 8 + 1 = 10?

int main() { std::cout << sizeof(Bad) << "\n"; }
```
```output
24
```

14 byte kia đi đâu? Compiler chèn vào để **căn lề**, vì CPU thích đọc dữ liệu ở những địa chỉ "tròn". Bài này đi từ lý do của CPU, tới luật tính kích thước, rồi tới các công cụ điều khiển.

```map
struct :: Gom nhiều biến thành một kiểu mới.
Alignment :: Mỗi kiểu đòi một loại địa chỉ.
Padding :: Byte đệm chèn vào để đủ căn lề, và cách tính sizeof.
alignas và pack :: Đòi căn lề nhiều hơn, hoặc bỏ đệm.
Bit-field :: Đóng gói vài bit vào một số.
union :: Nhiều thành viên dùng chung một chỗ.
```

## 1. struct

### Là gì

`struct` gom nhiều biến có liên quan thành **một kiểu mới**. Các thành viên nằm trong bộ nhớ **theo đúng thứ tự khai báo**, địa chỉ tăng dần.

### Cách dùng

```cpp run
#include <iostream>
#include <string>

struct Player {
    std::string name;
    int score = 0;                              // giá trị mặc định
    void add(int n) { score += n; }             // có hàm như class
    bool operator==(const Player&) const = default;     // C++20: so từng thành viên
};

struct Empty {};

int main() {
    Player p{"Ann", 5};                         // khởi tạo theo thứ tự khai báo
    p.add(3);
    Player q = p;                               // copy cả khối
    std::cout << q.score << " " << (p == q) << " " << sizeof(Empty) << "\n";
}
```
```output
8 1 1
```

**`struct` khác `class` ở đâu?** Trong C++ chỉ khác mặc định: `struct` để `public`, `class` để `private` (áp dụng cho cả thành viên và kế thừa). Còn lại giống hệt. Thói quen chung: `struct` cho gói dữ liệu đơn giản, `class` khi có quy tắc cần bảo vệ.

### Bên dưới

Tên thành viên chỉ tồn tại lúc biên dịch. `p.score` thành "địa chỉ của `p` cộng 32 byte". Khoảng cách cố định đó gọi là **offset**, xem được bằng `offsetof(Player, score)`.

Class rỗng có `sizeof` bằng 1 chứ không phải 0, để hai object khác nhau luôn có địa chỉ khác nhau. Khi làm lớp cha, phần rỗng đó thường được bỏ đi, không tốn chỗ.

### Lỗi hay gặp

**Thành viên chưa khởi tạo.** `struct P { int x; }; P p;` thì `p.x` là rác. Viết giá trị mặc định ngay trong struct, hoặc `P p{};`.

## 2. Alignment

### Là gì

**Alignment** (căn lề) của một kiểu là con số mà địa chỉ của mọi object kiểu đó phải **chia hết**. `alignof(int)` thường là 4: `int` chỉ được nằm ở địa chỉ 0, 4, 8, 12... `alignof(double)` thường là 8. `char` là 1, tức là ở đâu cũng được.

```diagram align-access
1. CPU không đọc từng byte lẻ. Hãy hình dung bộ nhớ như các ngăn 8 byte, mỗi lần CPU lấy trọn một ngăn.
2. `double` nằm ở địa chỉ 8: vừa khít một ngăn, đọc một lần.
3. `double` nằm ở địa chỉ 5: vắt qua hai ngăn. Phải đọc hai lần rồi ghép lại, và có CPU từ chối luôn.
```

### Cách dùng

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    std::cout << alignof(char) << " " << alignof(short) << " " << alignof(int) << " " << alignof(double) << "\n";

    double d = 0;
    auto address = reinterpret_cast<std::uintptr_t>(&d);    // xem địa chỉ như một con số
    std::cout << address % alignof(double) << "\n";         // luôn chia hết
}
```
```output
1 2 4 8
0
```

### Bên dưới

Hình ngăn 8 byte là cách nói đơn giản. Trên CPU ngày nay, đơn vị thật là cache line 64 byte:

- Giá trị căn đúng thì không bao giờ vắt qua hai cache line, nên đọc một lần là xong.
- Trên x86-64, đọc lệch vẫn chạy và gần như không chậm hơn, trừ khi vắt qua ranh giới cache line hoặc trang nhớ.
- Một số CPU khác, và một số lệnh vector, báo lỗi ngay khi đọc lệch.
- Thao tác atomic chỉ được đảm bảo khi căn đúng.

Biến thường, `new` và `malloc` đều tự trả về địa chỉ căn đúng cho các kiểu thông thường. Bạn chỉ gặp địa chỉ lệch khi tự ép con trỏ.

### Lỗi hay gặp

**Ép một địa chỉ bất kỳ thành con trỏ kiểu lớn hơn.** Đọc 4 byte ở giữa một gói tin mạng:

```cpp bad
int n = *reinterpret_cast<const int*>(buffer + 5);     // địa chỉ lệch: UB trên mọi CPU

int m;
std::memcpy(&m, buffer + 5, sizeof m);                 // đúng, và cũng chỉ ra một lệnh máy
```

Kể cả khi CPU cho phép đọc lệch, C++ vẫn coi đây là UB, vì compiler được quyền giả định con trỏ `int*` luôn căn đúng.

## 3. Padding

### Là gì

**Padding** là các byte đệm compiler chèn vào giữa hoặc cuối struct để thành viên nào cũng căn đúng. Bạn không dùng được chúng, giá trị bên trong là tùy ý.

### Cách dùng

Tính `sizeof` bằng tay theo ba bước:

1. Đặt từng thành viên vào vị trí gần nhất **chia hết cho alignment của nó**. Nhảy qua bao nhiêu byte thì bấy nhiêu là đệm.
2. Alignment của cả struct bằng alignment **lớn nhất** trong các thành viên.
3. Làm tròn kích thước lên cho chia hết cho con số đó.

```diagram struct-padding
1. Mỗi hàng là 8 byte. `b` phải nằm ở vị trí chia hết cho 8 nên có 7 byte đệm phía trước. Cuối struct lại đệm 7 byte để phần tử kế tiếp trong mảng cũng căn đúng.
2. Xếp thành viên từ lớn tới nhỏ: vẫn dữ liệu đó, chỉ còn 16 byte.
```

Tự tính ba struct dưới đây rồi chạy để so:

```cpp run
#include <cstddef>
#include <iostream>

struct Bad  { char a; double b; char c; };          // a ở 0, b ở 8, c ở 16, làm tròn lên 24
struct Good { double b; char a; char c; };          // b ở 0, a ở 8, c ở 9, làm tròn lên 16
struct Mix  { char a; short b; int c; char d; };    // a ở 0, b ở 2, c ở 4, d ở 8, làm tròn lên 12

int main() {
    std::cout << sizeof(Bad) << " " << offsetof(Bad, b) << " " << offsetof(Bad, c) << "\n";
    std::cout << sizeof(Good) << " " << alignof(Good) << "\n";
    std::cout << sizeof(Mix) << " " << offsetof(Mix, b) << " " << offsetof(Mix, c) << "\n";
}
```
```output
24 8 16
16 8
12 2 4
```

### Bên dưới

Vì sao phải đệm cả ở **cuối**? Vì mảng. Trong `Bad arr[2]`, phần tử thứ hai nằm ngay sau phần tử đầu. Nếu `sizeof` là 17 thì `arr[1].b` sẽ nằm ở vị trí 25, lệch. Làm tròn lên 24 thì mọi phần tử đều căn đúng.

Compiler **không được tự xếp lại** thành viên cho gọn, vì chuẩn quy định địa chỉ tăng theo thứ tự khai báo. Việc đó là của bạn.

### Khi nào dùng

Quan tâm tới padding khi có hàng triệu object. Xếp thành viên **từ lớn tới nhỏ** là cách dễ nhất. Với 10 triệu object, giảm từ 24 xuống 16 byte tiết kiệm 80 MB, và mỗi cache line chứa được nhiều object hơn nên duyệt cũng nhanh hơn.

### Lỗi hay gặp

**So sánh hai struct bằng `memcmp`.** Byte đệm có giá trị tùy ý, nên hai object bằng nhau vẫn có thể so ra khác:

```cpp run bad
#include <cstring>
#include <iostream>

struct P { char a; int b; };                          // 3 byte đệm sau a

int main() {
    alignas(P) unsigned char m1[sizeof(P)], m2[sizeof(P)];
    std::memset(m1, 0x00, sizeof m1);
    std::memset(m2, 0xFF, sizeof m2);                 // cố ý cho byte đệm khác nhau
    char a = 1; int b = 2;
    std::memcpy(m1, &a, 1); std::memcpy(m1 + offsetof(P, b), &b, 4);
    std::memcpy(m2, &a, 1); std::memcpy(m2 + offsetof(P, b), &b, 4);
    std::cout << (std::memcmp(m1, m2, sizeof(P)) == 0) << "\n";   // 0 dù a và b bằng nhau
}
```
```output
0
```

Viết `bool operator==(const P&) const = default;` để compiler so từng thành viên.

**Ghi thẳng struct ra file hoặc qua mạng.** Bên nhận có thể có alignment, thứ tự byte hoặc kích thước kiểu khác. Thêm nữa, byte đệm có thể mang theo dữ liệu nhạy cảm cũ. Hãy ghi từng trường.

## 4. alignas và pack

### Là gì

Hai công cụ kéo về hai phía:

- `alignas(N)`: đòi căn lề **chặt hơn** mặc định.
- `#pragma pack(1)`: **bỏ đệm**, các thành viên nằm sát nhau. Đây là phần mở rộng của compiler, không phải C++ chuẩn.

### Cách dùng

```cpp run
#include <iostream>

struct alignas(64) Counter { long value = 0; };     // mỗi bộ đếm chiếm trọn một cache line

#pragma pack(push, 1)
struct Header { char type; int length; };           // khớp định dạng có sẵn: 5 byte
#pragma pack(pop)

int main() {
    std::cout << sizeof(Counter) << " " << sizeof(Counter[2]) << "\n";
    std::cout << sizeof(Header) << " " << alignof(Header) << "\n";
}
```
```output
64 128
5 1
```

### Khi nào dùng

- `alignas(64)`: hai thread cùng ghi hai biến khác nhau. Nằm chung một cache line thì chúng làm chậm nhau (gọi là *false sharing*), tách ra hai line là hết. Xem bài [Cache, pipeline](#/vi/l/cpu-cache).
- `alignas` cũng dùng cho buffer cho lệnh vector, và cho vùng nhớ thô trước khi placement new.
- `pack`: chỉ khi buộc phải khớp một định dạng nhị phân có sẵn.

### Lỗi hay gặp

**Lấy con trỏ hoặc tham chiếu tới thành viên của struct đã pack.** `int& len = h.length;` là tham chiếu tới địa chỉ lệch. Đọc `h.length` trực tiếp thì được, vì compiler biết nó lệch và sinh code phù hợp.

**`alignas(64)` cho mọi struct.** Object 8 byte phình thành 64 byte, cache chứa được ít hơn tám lần. Chỉ dùng cho dữ liệu nhiều thread cùng ghi.

## 5. Bit-field

### Là gì

Khai báo một thành viên chỉ dài vài **bit**. Nhiều thành viên như vậy được đóng gói chung vào một số.

### Cách dùng

```cpp run
#include <iostream>

struct Date {
    unsigned day   : 5;         // 0 tới 31
    unsigned month : 4;         // 0 tới 15
    unsigned year  : 12;        // 0 tới 4095
};

int main() {
    Date d{14, 7, 2025};
    std::cout << d.day << " " << d.month << " " << d.year << " " << sizeof(d) << "\n";
}
```
```output
14 7 2025 4
```

Ba số chỉ tốn 21 bit, nằm gọn trong 4 byte thay vì 12.

### Bên dưới

CPU không đọc được từng bit. Để đọc `month`, compiler sinh lệnh đọc cả số, dịch phải 5 bit rồi giữ lại 4 bit. Để ghi thì phải đọc, sửa, ghi lại. Vì vậy bit-field tiết kiệm bộ nhớ nhưng tốn thêm lệnh.

### Khi nào dùng

Nhiều triệu object có vài cờ nhỏ, hoặc nhiều giá trị nhỏ gói trong một số.

### Lỗi hay gặp

**Dùng bit-field để khớp thanh ghi phần cứng hoặc gói tin.** Thứ tự các bit do compiler quyết định, chuẩn không hứa. Dùng dịch bit và mặt nạ thì chắc chắn.

**Hai thread ghi hai bit-field cạnh nhau.** Chúng nằm trong cùng một ô nhớ nên đây là data race, dù trông như hai biến khác nhau.

**Lấy địa chỉ.** `&d.day` không biên dịch được, vì địa chỉ chỉ có tới mức byte.

## 6. union

### Là gì

Trông như struct, nhưng các thành viên **dùng chung một vùng nhớ**. Mỗi lúc chỉ có **một** thành viên đang sống. Kích thước bằng thành viên lớn nhất, làm tròn theo alignment.

```diagram union-share
1. `struct`: mỗi thành viên một chỗ riêng. Tất cả cùng sống.
2. `union`: tất cả bắt đầu ở cùng một địa chỉ. Ghi `d` là ghi đè lên `i`.
3. `std::variant` là union kèm một ô nhớ xem **đang giữ kiểu nào**, nên không thể đọc nhầm.
```

### Cách dùng

```cpp run
#include <cstdint>
#include <iostream>
#include <string>
#include <variant>

union U { std::int32_t i; double d; char c[5]; };

int main() {
    std::cout << sizeof(U) << "\n";                 // to bằng double

    std::variant<int, double, std::string> v = 2.5;             // đang giữ double
    std::cout << v.index() << " " << std::get<double>(v) << "\n";
    v = std::string("hi");                                      // đổi sang string, tự dọn cái cũ
    if (auto* s = std::get_if<std::string>(&v)) std::cout << *s << "\n";
}
```
```output
8
1 2.5
hi
```

`union` không nhớ bạn đã ghi thành viên nào, bạn phải tự giữ một biến riêng. `std::variant` nhớ giúp, đọc sai kiểu thì ném exception thay vì là UB.

### Khi nào dùng

Trong code mới, hầu như luôn dùng `std::variant`. `union` còn gặp trong thư viện C, hệ thống nhúng, và bên trong các thư viện: `std::string` dùng nó để chứa chuỗi ngắn ngay trong object.

### Lỗi hay gặp

**Ghi thành viên này, đọc thành viên kia.** Trong C thì được, trong C++ là UB. Muốn xem các bit của một số theo kiểu khác, dùng `std::bit_cast` (C++20) hoặc `memcpy`:

```cpp run good
#include <bit>
#include <cstdint>
#include <iostream>

int main() {
    std::cout << std::hex << std::bit_cast<std::uint32_t>(1.0f) << "\n";    // các bit của số 1.0
}
```
```output
3f800000
```

**Để `std::string` trong union.** Compiler không biết thành viên nào đang sống nên không tự gọi constructor và destructor. Bạn phải làm bằng tay. Dùng `std::variant`.

## 7. Kết hợp và so sánh

| | `struct` | `union` | `std::variant` |
|---|---|---|---|
| Thành viên sống cùng lúc | tất cả | một | một |
| Kích thước | tổng cộng padding | thành viên lớn nhất, làm tròn | lớn nhất cộng chỉ số, làm tròn |
| Biết đang giữ kiểu nào | không cần | tự nhớ | có sẵn |
| Chứa `std::string` | được | tự gọi constructor, destructor | được |

**Đọc dữ liệu nhị phân từ mạng cho đúng.** Bài toán này gom hết những thứ vừa học: căn lề, padding, thứ tự byte. Đừng ép con trỏ buffer thành con trỏ struct. Hãy lấy từng trường:

```cpp run
#include <cstdint>
#include <iostream>
#include <span>

struct Packet { std::uint8_t type; std::uint16_t port; std::uint32_t length; };

std::uint32_t read(std::span<const std::uint8_t> b, std::size_t at, int bytes) {
    std::uint32_t v = 0;
    for (int i = 0; i < bytes; ++i) v = v << 8 | b[at + i];     // byte quan trọng nhất tới trước
    return v;
}

int main() {
    const std::uint8_t raw[] = {7, 0x1F, 0x90, 0, 0, 1, 0};     // 7 byte liền nhau, không có đệm
    Packet p;
    p.type = raw[0];
    p.port = static_cast<std::uint16_t>(read(raw, 1, 2));       // vị trí 1: lệch, nhưng đọc từng byte nên không sao
    p.length = read(raw, 3, 4);
    std::cout << int(p.type) << " " << p.port << " " << p.length << " " << sizeof(Packet) << "\n";
}
```
```output
7 8080 256 8
```

Gói tin dài 7 byte, còn `Packet` là 8 byte vì có một byte đệm sau `type`. Ép con trỏ thẳng thì `port` và `length` sẽ sai hết.

**Khi có hàng triệu object thì thiết kế thế nào?**

1. Xếp thành viên từ lớn tới nhỏ để bớt đệm.
2. Dùng kiểu nhỏ vừa đủ: `std::uint8_t`, `float`, chỉ số 32 bit thay cho con trỏ 64 bit.
3. Tách phần hay dùng khỏi phần ít dùng, để cache chỉ chứa thứ cần.
4. Nếu mỗi lần chỉ duyệt một trường, lưu mỗi trường thành một mảng riêng.

**Nhớ gọn:** `sizeof` là tổng cộng đệm, thứ tự khai báo quyết định đệm, `memcmp` và `memcpy` cả struct ra ngoài đều là bẫy.

## 8. Câu hỏi phỏng vấn

### [sa-struct-class] [fresher] struct và class khác nhau thế nào trong C++?
@short
Chỉ khác mức truy cập mặc định: struct là public, class là private, và kế thừa mặc định cũng theo như vậy. Còn lại giống hệt nhau, struct vẫn có constructor, hàm ảo, kế thừa. Theo thói quen, em dùng struct cho dữ liệu đơn thuần và class khi có điều kiện cần bảo vệ.
@detail
Khác với C: ở C, struct không có hàm thành viên và không có quyền truy cập.
@follow Layout trong bộ nhớ có khác nhau không? :: Không. Chỉ thành viên quyết định layout, từ khóa struct hay class thì không.
@trap Nói "struct nằm trên stack, class nằm trên heap". Đó là C#.
@key
- public và private mặc định
- kế thừa mặc định
- còn lại như nhau

### [sa-sizeof] [fresher] Vì sao sizeof của struct lớn hơn tổng các thành viên?
@short
Vì compiler chèn byte đệm để mỗi thành viên nằm ở địa chỉ chia hết cho alignment của nó, giúp CPU đọc nhanh và đúng. Ví dụ char, double, char là 24 byte chứ không phải 10. Xếp thành viên từ lớn tới nhỏ thì giảm được phần đệm, ở ví dụ này còn 16.
@detail
Tính từng bước: `a` ở 0; `b` cần chia hết cho 8 nên ở 8; `c` ở 16; tổng 17, làm tròn lên bội số của 8 là 24.
@follow Vì sao phải đệm cả ở cuối? :: Để trong mảng, phần tử thứ hai cũng bắt đầu ở địa chỉ căn đúng.
@trap Nói "sizeof bằng tổng các thành viên".
@key
- padding để căn lề
- làm tròn cuối struct
- xếp từ lớn tới nhỏ

### [sa-union] [junior] union là gì? Dùng khi nào?
@short
Là kiểu mà các thành viên dùng chung một vùng nhớ, nên kích thước bằng thành viên lớn nhất và mỗi lúc chỉ một thành viên hợp lệ. Dùng để tiết kiệm bộ nhớ khi chỉ cần một trong nhiều kiểu. Trong C++17 trở đi, em dùng std::variant vì nó nhớ kiểu đang giữ và tự hủy đúng cách.
@detail
Union có thành viên như `std::string` thì phải tự gọi constructor bằng placement new và tự gọi destructor.

`std::string` tự nó hay dùng union bên trong để chứa chuỗi ngắn tại chỗ.
@follow Dùng union để xem bit của float được không? :: Trong C++ là UB, dù GCC cho phép. Dùng std::bit_cast hoặc memcpy, compiler sinh ra cùng một lệnh.
@trap Nói đọc thành viên nào cũng được vì cùng vùng nhớ.
@key
- dùng chung vùng nhớ
- một thành viên sống tại một lúc
- std::variant an toàn hơn

### [sa-empty] [junior] sizeof của một class rỗng là bao nhiêu? Vì sao?
@short
Ít nhất là 1, trên thực tế là 1. Vì hai object khác nhau phải có địa chỉ khác nhau. Nhưng khi làm lớp cha, phần rỗng có thể chiếm 0 byte, gọi là empty base optimization. Nhờ vậy unique_ptr với deleter mặc định vẫn chỉ bằng một con trỏ.
@detail
Class rỗng nhưng có hàm ảo thì có thêm con trỏ vtable, nên là 8 byte trên máy 64 bit.

C++20 có `[[no_unique_address]]` để thành viên rỗng cũng không tốn chỗ.
@follow Hàm thành viên có làm object to hơn không? :: Không. Code của hàm nằm trong vùng text và dùng chung. Chỉ hàm ảo đầu tiên làm object có thêm một con trỏ.
@trap Trả lời 0.
@key
- là 1 vì địa chỉ phải khác nhau
- empty base optimization
- có hàm ảo thì 8

### [sa-memcmp] [middle] So sánh hai struct bằng memcmp có vấn đề gì?
@short
Byte đệm có giá trị tùy ý nên hai struct có mọi thành viên bằng nhau vẫn có thể khác byte. Số thực cũng sai: 0.0 bằng âm 0.0 nhưng khác bit, còn NaN thì ngược lại. Con trỏ thì chỉ so địa chỉ. Em viết toán tử so sánh mặc định của C++20 hoặc so từng thành viên.
@detail
Cùng lý do đó, băm cả struct theo byte cho kết quả sai: hai khóa bằng nhau lại ra hai hash khác nhau.

`std::has_unique_object_representations_v<T>` cho biết kiểu không có byte đệm.
@follow Ghi struct có padding ra file thì có rủi ro gì? :: Lộ dữ liệu cũ nằm trong byte đệm, và file không đọc được khi layout đổi.
@trap Nói "gán bằng {} là padding chắc chắn bằng 0".
@key
- byte đệm tùy ý
- 0.0 và NaN
- operator== mặc định
- băm cũng sai

### [sa-alignas] [middle] alignas dùng để làm gì? Cho ví dụ.
@short
Để yêu cầu căn lề lớn hơn mặc định. Em hay gặp hai trường hợp: căn 32 byte cho dữ liệu dùng lệnh vector, và căn 64 byte để hai biến do hai thread ghi không nằm chung cache line, tránh false sharing. Đổi lại thì tốn thêm bộ nhớ vì phải đệm.
@detail
Từ C++17, `new` cũng tôn trọng căn lề lớn hơn mặc định. Trước đó phải dùng `aligned_alloc` hoặc `posix_memalign`.

`alignas` chỉ tăng được, không giảm được.
@follow malloc đảm bảo căn lề bao nhiêu? :: Đủ cho mọi kiểu cơ bản, là 16 byte trên x86-64 Linux. Muốn hơn thì dùng aligned_alloc.
@trap Nhầm `alignas` với `#pragma pack`. Một bên tăng căn lề, một bên bỏ đệm.
@key
- tăng căn lề
- lệnh vector, false sharing
- tốn thêm bộ nhớ

### [sa-wire] [senior] Bạn nhận dữ liệu nhị phân từ mạng. Có nên ép con trỏ buffer thành con trỏ struct không?
@short
Không nên. Có bốn vấn đề: buffer có thể không căn đúng, padding khác nhau giữa các compiler, thứ tự byte có thể khác, và ép kiểu như vậy vi phạm strict aliasing. Em đọc từng trường bằng memcpy, đổi thứ tự byte, và kiểm tra độ dài trước khi đọc.
@detail
Mẫu an toàn cho số nguyên, không phụ thuộc thứ tự byte của máy:

`v = b[0] | b[1] << 8 | b[2] << 16 | uint32_t(b[3]) << 24;`

Compiler nhận ra mẫu này và gộp thành một lệnh đọc. Dự án lớn nên dùng định dạng có công cụ sinh code như Protocol Buffers hoặc FlatBuffers.
@follow memcpy từng trường có chậm không? :: Không. Với kích thước cố định nhỏ, compiler thay bằng một lệnh mov.
@trap Đề xuất `#pragma pack(1)` rồi ép con trỏ là đủ.
@key
- căn lề, padding, thứ tự byte, aliasing
- memcpy từng trường
- kiểm tra độ dài trước
- định dạng có schema

### [sa-aos-soa] [senior] Khi có hàng triệu object, bạn thiết kế layout thế nào?
@short
Em bắt đầu từ cách truy cập. Nếu vòng lặp nóng chỉ đọc một hai trường thì tách mỗi trường thành một mảng riêng, để cache line nào nạp lên cũng toàn dữ liệu cần. Nếu luôn dùng mọi trường cùng lúc thì giữ struct, xếp thành viên từ lớn tới nhỏ và tách phần ít dùng ra chỗ khác.
@detail
Ví dụ: object 64 byte nhưng chỉ cần 4 byte tọa độ. Kiểu mảng struct nạp 16 lần nhiều hơn mức cần. Tách mảng còn giúp compiler vector hóa.

Giảm cỡ kiểu cũng có ích: chỉ số `uint32_t` thay cho con trỏ 8 byte, `enum class : uint8_t` thay cho `int`.
@follow Nhược điểm khi tách mảng? :: Code khó đọc hơn, phải giữ các mảng đồng bộ, và chậm hơn khi cần truy cập ngẫu nhiên mọi trường của một object.
@trap Tối ưu layout mà không đo, hoặc không biết mẫu truy cập.
@key
- theo cách truy cập
- mảng struct và struct các mảng
- cache line toàn dữ liệu cần
- đo trước

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Thành viên đặt ở vị trí chia hết cho alignment của nó; cuối struct cũng làm tròn.
2. `char, double, char` là 24 byte; xếp lại còn 16.
3. `struct` khác `class` chỉ ở quyền truy cập và kế thừa mặc định.
4. Không `memcmp` struct, không ép buffer thành struct.
5. Xem bit theo kiểu khác thì dùng `std::bit_cast`, không dùng union.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| alignment | ơ-LAIN-mần(t) | An 8-byte alignment means the address is a multiple of eight. |
| padding | PA-đing | The compiler inserts padding between the members. |
| layout | LÊY-ao(t) | Reordering the members gives a smaller layout. |
| cache line | kásh lain | Two threads writing the same cache line slow each other down. |
| endianness | EN-đi-ần-nợs | Convert the endianness when reading from the network. |

**Đọc thêm:** [Object và alignment](https://en.cppreference.com/w/cpp/language/object) · [std::bit_cast](https://en.cppreference.com/w/cpp/numeric/bit_cast) · [std::variant](https://en.cppreference.com/w/cpp/utility/variant)
