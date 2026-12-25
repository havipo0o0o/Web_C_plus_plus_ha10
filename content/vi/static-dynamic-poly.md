# Đa hình tĩnh và động
@hook Overload, template, hàm ảo và `std::variant` đều là "một lời gọi, nhiều hành vi". Khác nhau ở chỗ ai chọn và chọn lúc nào. Interviewer hỏi câu này để xem bạn có chọn công cụ theo lý do hay theo thói quen.

## 1. Định nghĩa và cách hoạt động

- **Đa hình tĩnh**: compiler chọn hàm lúc biên dịch. Gồm overload, template, CRTP.
- **Đa hình động**: chọn lúc chạy theo kiểu thật của object, qua hàm ảo.
- **Kiểu tĩnh**: kiểu viết trong code. **Kiểu động**: kiểu thật của object lúc chạy.
- **Overload**: cùng tên, khác tham số, cùng phạm vi. **Override**: lớp con viết lại hàm **ảo** của lớp cha, cùng chữ ký.

```diagram dispatch-ways
1. Overload hoặc template: compiler biết kiểu, sinh lời gọi thẳng và thường inline luôn.
2. Hàm ảo: đọc `vptr` trong object, đọc địa chỉ hàm trong vtable, rồi gọi gián tiếp.
3. `std::variant`: object nhớ chỉ số kiểu đang giữ, `std::visit` nhảy theo chỉ số đó.
```

```cpp run
#include <iostream>

struct Base {
    virtual void f(int) { std::cout << "Base::f(int) "; }
    void g() { std::cout << "Base::g "; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void f(int) override { std::cout << "Derived::f(int) "; }
    void g() { std::cout << "Derived::g "; }        // không ảo: chỉ che tên
};

int main() {
    Derived d;
    Base& b = d;        // kiểu tĩnh Base, kiểu động Derived
    b.f(1);             // theo kiểu động
    b.g();              // theo kiểu tĩnh
    d.g();
    std::cout << "\n";
}
```
```output
Derived::f(int) Base::g Derived::g 
```

### Bên dưới: compiler chọn overload thế nào

1. Gom mọi hàm cùng tên nhìn thấy được.
2. Bỏ các hàm không gọi được với đối số này.
3. Xếp hạng cách đổi kiểu: **khớp chính xác** > **thăng kiểu** (`char` → `int`) > **đổi kiểu chuẩn** (`int` → `double`) > **đổi kiểu tự định nghĩa**.
4. Không có hàm nào tốt nhất thì báo lỗi `ambiguous`. Bằng điểm nhau thì hàm thường thắng template.

Kiểu trả về **không** tham gia vào việc chọn.

### CRTP: đa hình không cần vtable

```cpp run
#include <iostream>

template <class D>
struct Shape {
    double doubled() const { return 2 * static_cast<const D&>(*this).area(); }   // gọi thẳng vào lớp con
};
struct Square : Shape<Square> {
    double a;
    explicit Square(double a) : a(a) {}
    double area() const { return a * a; }
};

int main() {
    Square s(3);
    std::cout << s.doubled() << " " << sizeof(Square) << "\n";      // không có vptr
}
```
```output
18 8
```

Lớp cha biết kiểu lớp con qua tham số template. Đổi lại, `Shape<Square>` và `Shape<Circle>` là hai kiểu không liên quan, nên không để chung một `vector` được.

## 2. Cách dùng và lưu ý

- Tập kiểu mở, có plugin, hoặc cần chứa lẫn lộn: hàm ảo.
- Tập kiểu cố định và biết trước: `std::variant`.
- Kiểu biết lúc biên dịch, trong vòng lặp nóng: template.

### Lỗi 1: tưởng đã override nhưng chưa

```cpp run bad
#include <iostream>

struct Base {
    virtual void draw() const { std::cout << "Base\n"; }
    virtual ~Base() = default;
};
struct Circle : Base {
    void draw() { std::cout << "Circle\n"; }      // thiếu const: đây là hàm khác
};

int main() {
    Circle c;
    const Base& b = c;
    b.draw();
}
```
```output
Base
```

Luôn viết `override`. Khi chữ ký lệch, compiler báo lỗi ngay.

### Lỗi 2: che tên hàm

Lớp con khai báo `f(double)` thì **mọi** `f` của lớp cha bị che, kể cả khác tham số. Muốn dùng tiếp: `using Base::f;`.

### Lỗi 3: tham số mặc định của hàm ảo

```cpp run bad
#include <iostream>

struct Base { virtual void f(int n = 1) { std::cout << "B" << n; } virtual ~Base() = default; };
struct Derived : Base { void f(int n = 2) override { std::cout << "D" << n; } };

int main() {
    Derived d;
    Base& b = d;
    b.f();              // thân của Derived, giá trị mặc định của Base
    std::cout << "\n";
}
```
```output
D1
```

Giá trị mặc định được compiler điền theo kiểu tĩnh. Đừng đặt tham số mặc định cho hàm ảo.

### Lỗi 4: dùng CRTP hay template cho mọi thứ

Mỗi kiểu sinh một bản code, thời gian biên dịch tăng, và thông báo lỗi dài. Chỉ đáng khi đo thấy hàm ảo là điểm nóng.

## 3. So sánh

| | Hàm ảo | `std::variant` | Template, CRTP |
|---|---|---|---|
| Chọn lúc | chạy | chạy | biên dịch |
| Thêm kiểu mới | dễ, không sửa code cũ | phải sửa danh sách kiểu | dễ |
| Thêm thao tác mới | phải sửa mọi class | dễ, viết thêm visitor | dễ |
| Chứa lẫn lộn trong vector | qua con trỏ | trực tiếp, không cần heap | không |
| Inline | khó | thường được | được |
| Quên xử lý một kiểu | hàm thuần ảo báo lỗi | báo lỗi biên dịch | báo lỗi biên dịch |

| | Overload | Override | Che tên (hiding) |
|---|---|---|---|
| Phạm vi | cùng một | cha và con | cha và con |
| Chữ ký | khác | giống | bất kỳ |
| Cần `virtual` | không | có | không |
| Chọn theo | kiểu tĩnh của đối số | kiểu động của object | kiểu tĩnh của object |

## 4. Câu hỏi phỏng vấn

### [sp-overload-override] [fresher] Overload và override khác nhau thế nào?
@short
Overload là nhiều hàm cùng tên nhưng khác tham số trong cùng phạm vi, compiler chọn lúc biên dịch. Override là lớp con viết lại một hàm ảo của lớp cha với cùng chữ ký, và được chọn lúc chạy theo kiểu thật của object. Em luôn ghi từ khóa override để compiler kiểm tra giúp.
@detail
Chữ ký gồm cả `const` và `&`/`&&` ở cuối hàm. Lệch một chút là thành hàm mới.
@follow Hai hàm chỉ khác kiểu trả về có overload được không? :: Không, vì compiler không thể biết nên chọn hàm nào từ lời gọi.
@trap Đảo ngược hai định nghĩa vì hồi hộp. Mẹo: over**ride** là "ghi đè" lên cái cũ.
@key
- overload: khác tham số, lúc biên dịch
- override: hàm ảo, cùng chữ ký, lúc chạy
- từ khóa override

### [sp-static-dynamic] [fresher] Đa hình tĩnh và đa hình động khác nhau thế nào?
@short
Đa hình tĩnh do compiler quyết định lúc biên dịch, gồm overload và template, nên không tốn gì lúc chạy và inline được. Đa hình động quyết định lúc chạy qua hàm ảo, tốn thêm việc tra vtable nhưng linh hoạt: có thể chứa nhiều kiểu trong một danh sách và thêm kiểu mới mà không phải biên dịch lại code cũ.
@detail
Nên kể ví dụ: `std::sort` nhận hàm so sánh bằng template nên inline được; giao diện plugin dùng hàm ảo vì kiểu chưa biết trước.
@follow qsort của C chậm hơn std::sort vì sao? :: qsort gọi hàm so sánh qua con trỏ nên khó inline, còn std::sort có một bản riêng cho từng kiểu và hàm so sánh.
@trap Nói đa hình tĩnh "luôn tốt hơn vì nhanh hơn".
@key
- lúc biên dịch và lúc chạy
- overload, template và hàm ảo
- tốc độ đổi lấy linh hoạt

### [sp-hiding] [junior] Name hiding là gì?
@short
Khi lớp con khai báo một hàm trùng tên, mọi hàm cùng tên của lớp cha bị che khi gọi qua lớp con, kể cả khác tham số. Lý do là compiler tìm tên theo từng phạm vi và dừng ở phạm vi đầu tiên có tên đó. Cách sửa là viết using Base::f trong lớp con.
@detail
Ví dụ: cha có `f(int)`, con có `f(double)`. `d.f(1)` gọi `f(double)` và đổi `1` thành `1.0`, dù `f(int)` khớp hơn.
@follow Gọi qua tham chiếu lớp cha thì sao? :: Tìm trong phạm vi lớp cha, nên thấy f(int) như bình thường.
@trap Nói lớp con và lớp cha tạo thành một nhóm overload.
@key
- che mọi hàm cùng tên
- tìm tên dừng ở phạm vi đầu tiên
- using Base::f

### [sp-override-kw] [junior] Từ khóa override và final để làm gì?
@short
override nói với compiler rằng hàm này phải ghi đè một hàm ảo, nếu không khớp thì báo lỗi. final cấm lớp con ghi đè tiếp hoặc cấm kế thừa cả class. Ngoài ý nghĩa thiết kế, final còn giúp compiler biết chắc hàm nào sẽ chạy nên gọi thẳng được.
@detail
Viết `override` rồi thì không cần viết lại `virtual`. Bật `-Wsuggest-override` để được nhắc.
@follow Khi đổi chữ ký hàm ở lớp cha, override giúp gì? :: Mọi lớp con không còn khớp sẽ báo lỗi biên dịch, thay vì lặng lẽ thành hàm mới.
@trap Nói thiếu override thì hàm không ghi đè được.
@key
- override kiểm tra chữ ký
- final cấm ghi đè, kế thừa
- final giúp gọi thẳng

### [sp-default-arg] [middle] Gọi hàm ảo có tham số mặc định qua con trỏ lớp cha thì dùng giá trị nào?
@short
Giá trị mặc định lấy theo kiểu tĩnh, tức của lớp cha, còn thân hàm lấy theo kiểu động, tức của lớp con. Kết quả là trộn hai lớp và rất dễ sai. Vì vậy em không đặt tham số mặc định cho hàm ảo; nếu cần thì viết một hàm thường ở lớp cha có giá trị mặc định rồi gọi hàm ảo bên trong.
@detail
Lý do: tham số mặc định được điền ở nơi gọi, lúc biên dịch, khi chưa biết kiểu động.

Mẫu "hàm công khai không ảo gọi hàm ảo private" gọi là NVI (non-virtual interface), còn tiện để thêm log hoặc kiểm tra chung.
@follow Còn thứ gì khác cũng theo kiểu tĩnh? :: Quyền truy cập, overload resolution và hàm không ảo.
@trap Trả lời dùng giá trị của lớp con.
@key
- mặc định theo kiểu tĩnh
- thân theo kiểu động
- NVI

### [sp-crtp] [middle] CRTP là gì? Dùng khi nào?
@short
Là lớp con kế thừa một template nhận chính lớp con làm tham số. Lớp cha ép this về lớp con rồi gọi hàm của nó, nên có đa hình mà không cần vtable. Dùng để thêm chức năng chung cho nhiều class, như đếm số object hay sinh toán tử so sánh. Nhược điểm là không có lớp cha chung để chứa lẫn lộn.
@detail
Ví dụ trong thư viện chuẩn: `std::enable_shared_from_this<T>`.

C++23 có "deducing this" (`void f(this auto& self)`), làm được phần lớn việc này mà không cần template lớp cha.
@follow Lỗi hay gặp với CRTP? :: Viết nhầm tham số, như struct B : Shape<A>, thì static_cast là UB. Chặn bằng cách để constructor của Shape là private và cho D làm friend.
@trap Chỉ đọc được tên viết tắt.
@key
- lớp con là tham số template của cha
- static_cast về lớp con
- không vtable, không lớp cha chung

### [sp-variant] [senior] Khi nào chọn std::variant thay cho hàm ảo?
@short
Khi tập kiểu cố định và biết trước, còn thao tác thì hay thêm, ví dụ các loại sự kiện hay nút của cây cú pháp. variant chứa giá trị ngay tại chỗ nên không cấp phát heap, dữ liệu liền nhau, và quên một kiểu thì không biên dịch được. Nếu người khác cần thêm kiểu mới, như plugin, thì phải dùng hàm ảo.
@detail
Đây là bài toán *expression problem*: hàm ảo dễ thêm kiểu, khó thêm thao tác; variant thì ngược lại.

Nhược điểm của variant: mỗi phần tử to bằng kiểu lớn nhất, và đổi danh sách kiểu thì mọi nơi dùng phải biên dịch lại.
@follow Một kiểu to hơn hẳn các kiểu còn lại thì sao? :: Để unique_ptr tới kiểu to đó trong variant, để các phần tử khác không phải lớn theo.
@trap Nói variant luôn nhanh hơn. Phải đo, nhất là khi kích thước các kiểu chênh nhau nhiều.
@key
- tập kiểu đóng và mở
- không cần heap, liền nhau
- expression problem
- cỡ bằng kiểu lớn nhất

### [sp-erasure] [senior] Type erasure là gì? So với kế thừa thì được gì?
@short
Là giấu kiểu cụ thể sau một class thông thường, chỉ giữ lại những thao tác cần. std::function và std::any là ví dụ. Lợi ích là các kiểu không phải kế thừa lớp cha chung, kể cả int hay class của thư viện khác cũng dùng được, và người dùng làm việc với giá trị thay vì con trỏ. Bên trong nó vẫn dùng hàm ảo hoặc bảng con trỏ hàm.
@detail
Cấu trúc điển hình: class `Drawable` giữ `unique_ptr<Concept>`; `Model<T> : Concept` là template bọc một `T` bất kỳ và chuyển lời gọi tiếp.
@follow Chi phí so với hàm ảo thường? :: Tương đương một lời gọi gián tiếp, cộng một lần cấp phát nếu object không vừa bộ đệm nhỏ bên trong.
@trap Nhầm với template: template giữ kiểu lúc biên dịch, còn type erasure giấu kiểu lúc chạy.
@key
- giấu kiểu, giữ thao tác
- std::function, std::any
- không cần lớp cha chung
- bên trong vẫn gọi gián tiếp

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Overload chọn lúc biên dịch; override chọn lúc chạy.
2. Luôn viết `override`.
3. Hàm không ảo, tham số mặc định, quyền truy cập: đều theo kiểu tĩnh.
4. Tập kiểu mở thì hàm ảo, tập kiểu đóng thì `variant`.
5. CRTP: đa hình không vtable, đổi lại không có lớp cha chung.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| overload resolution | âu-vờ-LÂUĐ re-zơ-LU-shừn | Overload resolution happens at compile time. |
| override | âu-vờ-RAIĐ | The derived class overrides the virtual function. |
| dynamic dispatch | đai-NA-mic đi-SPÁCH | Dynamic dispatch goes through the vtable. |
| type erasure | taip i-RÊY-zhờ | std::function uses type erasure. |
| closed set | clâuzd set | A variant fits a closed set of types. |

**Đọc thêm:** [Overload resolution](https://en.cppreference.com/w/cpp/language/overload_resolution) · [CRTP](https://en.cppreference.com/w/cpp/language/crtp) · [std::visit](https://en.cppreference.com/w/cpp/utility/variant/visit)
