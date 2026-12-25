# struct, union và alignment
@hook Vì sao một struct gồm hai `char` và một `double` lại chiếm 24 byte? Câu này kiểm tra bạn có hiểu CPU đọc bộ nhớ thế nào, và nó quyết định bao nhiêu dữ liệu vừa trong cache.

## 1. Định nghĩa và cách hoạt động

- **Alignment** (căn lề) của kiểu `T`: địa chỉ của mọi object `T` phải chia hết cho `alignof(T)`. Thường `alignof(int)` là 4, `alignof(double)` là 8.
- **Padding**: byte đệm compiler chèn vào giữa hoặc cuối struct để mọi thành viên được căn đúng.
- **union**: các thành viên dùng chung một vùng nhớ; mỗi lúc chỉ một thành viên đang sống.

Ba quy tắc tính `sizeof`:

1. Mỗi thành viên đặt ở vị trí chia hết cho alignment của nó.
2. Alignment của struct bằng alignment lớn nhất trong các thành viên.
3. `sizeof` được làm tròn lên cho chia hết cho alignment của struct, để mảng các struct vẫn căn đúng.

```diagram struct-padding
1. Mỗi hàng là 8 byte. `b` phải nằm ở vị trí chia hết cho 8 nên có 7 byte đệm phía trước. Cuối struct lại đệm 7 byte để phần tử kế tiếp trong mảng cũng căn đúng.
2. Xếp thành viên từ lớn tới nhỏ: vẫn dữ liệu đó, chỉ còn 16 byte.
```

```cpp run
#include <cstddef>
#include <iostream>

struct Bad  { char a; double b; char c; };
struct Good { double b; char a; char c; };
struct Mix  { char a; short b; int c; char d; };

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

### Bên dưới: vì sao CPU cần căn lề?

- Giá trị căn đúng thì không bao giờ nằm vắt qua hai cache line, nên đọc một lần là xong.
- Trên x86-64, đọc lệch thường vẫn chạy và gần như không chậm hơn, trừ khi vắt qua cache line hoặc trang.
- Trên một số CPU khác, hoặc với lệnh vector đòi căn lề, đọc lệch gây lỗi ngay.
- Thao tác atomic chỉ đảm bảo khi căn đúng.

Trong C++, truy cập một object qua con trỏ lệch là **UB** trên mọi CPU, vì compiler được quyền giả định là đã căn đúng.

### Bên dưới: union và `std::variant`

```cpp run
#include <cstdint>
#include <iostream>
#include <variant>

union U { std::int32_t i; double d; char c[5]; };

int main() {
    std::cout << sizeof(U) << "\n";                 // to bằng thành viên lớn nhất, làm tròn

    std::variant<int, double> v = 2.5;              // giống union, nhưng nhớ đang giữ kiểu nào
    std::cout << v.index() << " " << std::get<double>(v) << " " << sizeof(v) << "\n";
}
```
```output
8
1 2.5 16
```

`variant` tốn thêm chỗ để ghi kiểu đang giữ. Đổi lại, đọc sai kiểu thì ném exception thay vì là UB.

## 2. Cách dùng và lưu ý

- Có nhiều triệu object: xếp thành viên từ lớn tới nhỏ.
- Hai thread ghi hai biến khác nhau: tách ra hai cache line bằng `alignas(64)`.
- Cần layout cố định cho file hoặc mạng: ghi từng trường, đừng ghi cả struct.

### Lỗi 1: so sánh struct bằng `memcmp`

```cpp run bad
#include <cstring>
#include <iostream>

struct P { char a; int b; };

int main() {
    alignas(P) unsigned char m1[sizeof(P)], m2[sizeof(P)];
    std::memset(m1, 0x00, sizeof m1);
    std::memset(m2, 0xFF, sizeof m2);                 // byte đệm khác nhau
    char a = 1; int b = 2;
    std::memcpy(m1, &a, 1); std::memcpy(m1 + offsetof(P, b), &b, 4);
    std::memcpy(m2, &a, 1); std::memcpy(m2 + offsetof(P, b), &b, 4);
    std::cout << (std::memcmp(m1, m2, sizeof(P)) == 0) << "\n";   // 0 dù a và b bằng nhau
}
```
```output
0
```

Byte đệm có giá trị tùy ý. Hãy so từng thành viên, hoặc để compiler làm: `bool operator==(const P&) const = default;` (C++20).

### Lỗi 2: đọc thành viên khác của union

Ghi `u.d` rồi đọc `u.i` là UB trong C++ (trong C thì được). Muốn xem lại các bit theo kiểu khác, dùng `std::bit_cast` (C++20) hoặc `memcpy`.

```cpp run good
#include <bit>
#include <cstdint>
#include <iostream>

int main() {
    std::cout << std::hex << std::bit_cast<std::uint32_t>(1.0f) << "\n";
}
```
```output
3f800000
```

### Lỗi 3: lạm dụng `#pragma pack`

Bỏ padding khiến thành viên bị lệch. Lấy địa chỉ hoặc tham chiếu tới thành viên đó rồi dùng là UB, và chậm trên một số CPU. Chỉ dùng khi buộc phải khớp một định dạng có sẵn.

### Lỗi 4: tin vào thứ tự của bit-field

`unsigned flag : 1;` tiết kiệm chỗ, nhưng thứ tự các bit do compiler quyết định, và không lấy địa chỉ của nó được. Đọc thanh ghi phần cứng thì dùng dịch bit và mặt nạ sẽ chắc hơn.

## 3. So sánh

| | `struct` | `union` | `std::variant` |
|---|---|---|---|
| Thành viên sống cùng lúc | tất cả | một | một |
| Kích thước | tổng cộng padding | thành viên lớn nhất, làm tròn | lớn nhất + chỉ số, làm tròn |
| Biết đang giữ kiểu nào | không cần | tự nhớ | có sẵn |
| Chứa `std::string` | được | phải tự gọi constructor, destructor | được |

| | `struct` | `class` |
|---|---|---|
| Quyền mặc định | public | private |
| Kế thừa mặc định | public | private |
| Còn lại | giống hệt nhau | giống hệt nhau |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
