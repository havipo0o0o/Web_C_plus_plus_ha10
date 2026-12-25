# Virtual, vtable và object slicing
@hook Hàm `virtual` cho phép gọi qua con trỏ lớp cha mà chạy đúng code của lớp con. Compiler làm việc đó bằng một bảng địa chỉ hàm cho mỗi class và một con trỏ ẩn trong mỗi object.

## 1. Định nghĩa và cách hoạt động

**Hàm ảo** (virtual function) là hàm thành viên được chọn theo **kiểu thật của object lúc chạy**, không theo kiểu của con trỏ lúc biên dịch. Đây là nền tảng của đa hình động (dynamic polymorphism).

- **Static binding:** hàm thường. Compiler biết chính xác hàm nào nên sinh lệnh gọi thẳng.
- **Dynamic binding:** hàm ảo gọi qua con trỏ hoặc tham chiếu. Địa chỉ hàm được tra lúc chạy.

```cpp run
#include <iostream>

struct Shape {
    void kind() const { std::cout << "Shape\n"; }          // hàm thường
    virtual void draw() const { std::cout << "Shape::draw\n"; }
    virtual ~Shape() = default;
};
struct Circle : Shape {
    void kind() const { std::cout << "Circle\n"; }
    void draw() const override { std::cout << "Circle::draw\n"; }
};

int main() {
    Circle c;
    Shape* s = &c;
    s->kind();   // chọn theo kiểu con trỏ: Shape
    s->draw();   // chọn theo object thật: Circle
}
```
```output
Shape
Circle::draw
```

### Bên dưới: vptr và vtable

Chuẩn C++ chỉ quy định *kết quả*, không quy định cách làm. Trên thực tế GCC, Clang và MSVC đều dùng:

- **vtable:** một bảng cho mỗi **class** có hàm ảo, chứa địa chỉ các hàm ảo của class đó. Bảng được tạo lúc biên dịch và nằm trong vùng chỉ đọc.
- **vptr:** một con trỏ ẩn trong mỗi **object**, thường ở đầu object, trỏ tới vtable của class. Constructor gán giá trị cho nó.

```diagram vtable-call
1. Hai object `Circle` dùng chung một vtable. Mỗi object chỉ tốn thêm một con trỏ `vptr`.
2. Gọi `s->area()`, bước 1: đọc `vptr` từ đầu object.
3. Bước 2: đọc ô số 0 của vtable để lấy địa chỉ hàm.
4. Bước 3: nhảy tới địa chỉ đó. Đổi object sang `Square` thì `vptr` khác, nên tới hàm khác mà lệnh gọi vẫn y nguyên.
```

Bạn xem được đúng ba bước này trong assembly:

```cpp asm
struct Shape {
    virtual double area() const = 0;
    virtual ~Shape() = default;
};
double call(const Shape* s) {
    return s->area() + 1;
}
```

### Tốn bao nhiêu?

**Bộ nhớ:** thêm 8 byte mỗi object trên máy 64 bit, có thể kèm padding.

```cpp run
#include <iostream>

struct Plain   { int x; void f() {} };
struct Virtual { int x; virtual void f() {} };

int main() {
    std::cout << sizeof(Plain) << "\n";     // chỉ có int
    std::cout << sizeof(Virtual) << "\n";   // vptr 8 + int 4 + padding 4
}
```
```output
4
16
```

**Thời gian:** hai lần đọc bộ nhớ và một lệnh nhảy gián tiếp. Thường thì:

- vptr và vtable có sẵn trong cache, CPU đoán đúng đích nhảy, nên mỗi lời gọi chỉ thêm khoảng vài chu kỳ;
- nếu cache miss hoặc đoán sai đích thì mất thêm hàng chục tới hàng trăm chu kỳ;
- mất mát lớn nhất là compiler **khó inline**, nên bỏ lỡ các tối ưu tiếp theo. Điều này đáng kể với hàm nhỏ trong vòng lặp nóng.

Khi biết chắc kiểu thật, compiler gọi thẳng hàm mà không tra bảng (**devirtualization**). Từ khóa `final` giúp compiler biết điều đó.

## 2. Cách dùng và lưu ý

**Dùng khi** cần xử lý nhiều kiểu qua một giao diện chung và kiểu cụ thể chỉ biết lúc chạy: plugin, driver, đối tượng giả để test.

**Không cần khi** kiểu đã biết lúc biên dịch (dùng template), hoặc tập kiểu cố định và nhỏ (cân nhắc `std::variant`).

**Bốn thói quen tốt**

- Lớp cha đa hình phải có destructor `virtual`, hoặc destructor `protected` không virtual nếu không cho xóa qua lớp cha.
- Luôn ghi `override` ở lớp con.
- Truyền object đa hình bằng con trỏ hoặc tham chiếu, không truyền theo giá trị.
- Không gọi hàm ảo trong constructor và destructor.

### Lỗi 1: thiếu virtual destructor

```cpp bad run asan expect=AddressSanitizer
#include <string>

struct Base { };                       // không có virtual ~Base()
struct Derived : Base {
    std::string name = std::string(100, 'x');
};

int main() {
    Base* b = new Derived;
    delete b;     // UB: destructor của Derived không được gọi
}
```

Compiler chọn destructor theo kiểu con trỏ là `Base`, nên phần `name` không được dọn. Theo chuẩn, đây là **undefined behavior**, không chỉ là leak. Sửa bằng cách thêm `virtual ~Base() = default;`.

### Lỗi 2: tưởng là override nhưng lại tạo hàm mới

```cpp bad run
#include <iostream>

struct Base {
    virtual void log(int) const { std::cout << "Base\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void log(int) { std::cout << "Derived\n"; }   // thiếu const: hàm khác
};

int main() {
    Derived d;
    const Base& b = d;
    b.log(1);
}
```
```output
Base
```

Chữ ký khác nhau ở `const`, nên `Derived::log` không ghi đè hàm nào. Nếu viết `void log(int) override`, compiler báo lỗi ngay. Đó là lý do nên luôn ghi `override`.

### Lỗi 3: object slicing

```diagram slicing
1. `Circle` gồm phần `Shape` và phần riêng là `r`.
2. Copy vào biến kiểu `Shape`: chỉ phần `Shape` được copy, và vptr được đặt thành bảng của `Shape`.
3. Dùng tham chiếu hoặc con trỏ thì không có bản copy nào, object còn nguyên.
```

```cpp run
#include <iostream>

struct Shape {
    virtual const char* name() const { return "Shape"; }
    virtual ~Shape() = default;
};
struct Circle : Shape {
    const char* name() const override { return "Circle"; }
};

void byValue(Shape s)      { std::cout << s.name() << "\n"; }
void byRef(const Shape& s) { std::cout << s.name() << "\n"; }

int main() {
    Circle c;
    byValue(c);   // bị cắt
    byRef(c);     // còn nguyên
}
```
```output
Shape
Circle
```

`std::vector<Shape>` cũng gây slicing. Hãy dùng `std::vector<std::unique_ptr<Shape>>`.

### Lỗi 4: gọi hàm ảo trong constructor

```cpp run
#include <iostream>

struct Base {
    Base() { init(); }                       // gọi Base::init
    virtual void init() { std::cout << "Base::init\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void init() override { std::cout << "Derived::init\n"; }
};

int main() { Derived d; }
```
```output
Base::init
```

Khi constructor của `Base` chạy, phần `Derived` chưa được tạo. Vptr lúc đó trỏ tới vtable của `Base`, và chỉ được đổi sang `Derived` khi tới lượt constructor của `Derived`.

## 3. So sánh

| | Hàm thường | Hàm ảo | Hàm thuần ảo (`= 0`) |
|---|---|---|---|
| Chọn hàm lúc nào | Biên dịch | Chạy | Chạy |
| Lớp cha có phần thân | Có | Có | Không bắt buộc, nhưng vẫn được phép |
| Lớp con phải override | Không | Không | Có, nếu muốn tạo object |
| Tạo object của lớp cha | Được | Được | Không, vì là lớp trừu tượng |

| | Overload | Override | Name hiding (che tên) |
|---|---|---|---|
| Ở đâu | Cùng scope | Lớp con, với hàm ảo của lớp cha | Lớp con, trùng tên |
| Chữ ký | Khác tham số | Phải khớp | Bất kỳ |
| Quyết định lúc | Biên dịch | Chạy | Biên dịch |

| | Virtual | Template hoặc CRTP | `std::variant` + `visit` |
|---|---|---|---|
| Kiểu biết lúc | Chạy | Biên dịch | Chạy, trong tập cố định |
| Thêm kiểu mới | Dễ, không sửa code cũ | Dễ, cần biên dịch lại nơi dùng | Phải sửa danh sách kiểu |
| Inline | Khó | Dễ | Thường được |
| Cấp phát heap | Thường cần | Không | Không |

**Quy tắc chọn:** cần thêm kiểu mới mà không sửa code cũ thì dùng virtual; kiểu biết trước lúc biên dịch và cần tốc độ thì dùng template; tập kiểu nhỏ, cố định thì dùng variant.

## 4. Câu hỏi phỏng vấn

### [vt-what] [fresher] Virtual function là gì? Dùng để làm gì?
@short
Virtual function là hàm thành viên mà lớp con có thể ghi đè, và khi gọi qua con trỏ hoặc tham chiếu lớp cha, chương trình chạy phiên bản của object thật. Nhờ vậy code chỉ cần biết giao diện chung, ví dụ gọi `shape->draw()` mà không cần biết đó là hình tròn hay hình vuông.
@detail
Nên nói đủ ba ý: ghi đè ở lớp con, gọi qua con trỏ hoặc tham chiếu, quyết định lúc chạy.

Nếu gọi trực tiếp trên object, như `c.draw()`, thì compiler đã biết kiểu nên không cần tra vtable.
@follow Quên từ khóa virtual thì sao? :: Lời gọi qua con trỏ lớp cha sẽ chạy phiên bản của lớp cha, vì compiler chọn hàm theo kiểu con trỏ. Hàm trùng tên ở lớp con chỉ che hàm của lớp cha.
@trap Nói "virtual là hàm viết lại ở lớp con" mà không nhắc tới việc gọi qua con trỏ hoặc tham chiếu lớp cha.
@key
- lớp con ghi đè được
- gọi qua con trỏ hoặc tham chiếu lớp cha
- chọn hàm theo kiểu thật của object lúc chạy
- nêu được lợi ích hoặc ví dụ

### [vt-pure] [fresher] Pure virtual function và abstract class là gì?
@short
Pure virtual function là hàm ảo khai báo với `= 0`. Class có ít nhất một hàm như vậy là abstract class, không tạo object trực tiếp được. Lớp con phải ghi đè hết các hàm thuần ảo thì mới tạo được object. Nó thường dùng để định nghĩa interface.
@detail
C++ không có từ khóa `interface`. Người ta viết một class chỉ gồm hàm thuần ảo và một destructor ảo:

```cpp
struct Logger {
    virtual void write(std::string_view msg) = 0;
    virtual ~Logger() = default;
};
```

Vẫn khai báo được con trỏ và tham chiếu tới abstract class.
@follow Pure virtual function có thể có phần thân không? :: Có. Phần thân được định nghĩa bên ngoài class, và lớp con gọi bằng Base::f(). Trường hợp hay gặp là destructor thuần ảo: bắt buộc phải có phần thân, vì destructor của lớp con luôn gọi nó.
@trap Nói "hàm thuần ảo không bao giờ có phần thân".
@key
- khai báo = 0
- abstract class không tạo object được
- lớp con phải override hết mới tạo được object
- dùng làm interface

### [vt-dtor] [junior] Khi nào cần virtual destructor? Thiếu thì sao?
@short
Cần khi object lớp con có thể bị xóa qua con trỏ lớp cha. Nếu destructor lớp cha không virtual, `delete` qua con trỏ đó là undefined behavior; thường thì destructor lớp con không chạy nên tài nguyên bị leak. Quy tắc của em: class có hàm ảo thì destructor cũng virtual.
@detail
`delete b` làm hai việc: gọi destructor và trả bộ nhớ. Không có virtual, compiler chọn cả hai theo kiểu tĩnh `Base`.

Có virtual thì vtable dẫn tới destructor của lớp con. Destructor lớp con chạy trước, sau đó tự gọi destructor lớp cha.

Theo C++ Core Guidelines, destructor của lớp cha nên là `public virtual` hoặc `protected` không virtual. Cách thứ hai cấm hẳn việc xóa qua lớp cha.
@follow Vậy sao không để mọi destructor đều virtual? :: Vì thêm vptr làm object to hơn và class không còn trivially copyable, không còn layout tương thích với C. Class không dùng làm lớp cha đa hình thì không cần. std::string và std::vector đều không có virtual destructor.
@follow shared_ptr<Base>(new Derived) có cần virtual destructor không? :: shared_ptr nhớ cách xóa theo kiểu Derived lúc được tạo nên vẫn hủy đúng. unique_ptr<Base> thì không, nên vẫn cần. Dù vậy vẫn nên khai báo virtual cho an toàn.
@trap Chỉ nói "bị memory leak". Câu trả lời đúng là undefined behavior, leak chỉ là một biểu hiện hay gặp.
@key
- xóa lớp con qua con trỏ lớp cha
- thiếu virtual là undefined behavior
- destructor lớp con không chạy, có thể leak
- class có hàm ảo nên có virtual destructor

### [vt-mechanism] [junior] Vtable và vptr hoạt động thế nào?
@short
Mỗi class có hàm ảo có một vtable, là bảng địa chỉ các hàm ảo của class đó. Mỗi object có một con trỏ ẩn là vptr, trỏ tới vtable của class. Khi gọi hàm ảo, chương trình đọc vptr, lấy địa chỉ hàm ở đúng vị trí trong bảng, rồi nhảy tới đó.
@detail
Các chi tiết nên biết:

- Vtable là **một bảng cho mỗi class**, không phải mỗi object.
- Vị trí của mỗi hàm trong bảng cố định từ lúc biên dịch. Lớp con giữ nguyên vị trí, chỉ thay địa chỉ.
- Constructor gán vptr. Khi tạo `Derived`, vptr trỏ tới bảng của `Base` trước, rồi mới đổi sang bảng của `Derived`.
- Cạnh địa chỉ hàm còn có con trỏ tới thông tin kiểu, dùng cho `dynamic_cast` và `typeid`.
@follow Vtable nằm ở vùng nhớ nào? :: Trong vùng chỉ đọc của file chạy, thường là .rodata, hoặc .data.rel.ro khi địa chỉ phải điều chỉnh lúc nạp. Còn vptr nằm trong object, nên object ở stack hay heap thì vptr ở đó.
@trap Nói "mỗi object có một vtable riêng".
@key
- mỗi class một vtable
- mỗi object một vptr
- vtable chứa địa chỉ hàm ảo
- các bước: đọc vptr, đọc ô trong bảng, nhảy tới
- constructor gán vptr

### [vt-slicing] [junior] Object slicing là gì? Tránh thế nào?
@short
Slicing xảy ra khi copy object lớp con vào biến kiểu lớp cha. Chỉ phần lớp cha được copy, dữ liệu riêng của lớp con mất, và hàm ảo gọi trên bản copy là của lớp cha. Tránh bằng cách truyền tham chiếu hoặc con trỏ, và lưu trong container bằng `unique_ptr`.
@detail
Biến kiểu lớp cha chỉ có đủ chỗ cho lớp cha. Copy constructor của lớp cha chạy, và nó đặt vptr thành bảng của lớp cha.

Ba chỗ hay gặp: tham số truyền theo giá trị, `std::vector<Base>`, và `catch (std::exception e)` thay vì `catch (const std::exception& e)`.

Có thể chặn từ gốc bằng cách để lớp cha là abstract, hoặc `= delete` copy constructor.
@follow Vì sao bắt exception nên dùng const reference? :: Để không bị slicing, nên what() trả về đúng thông báo của lớp con, và tránh một lần copy.
@trap Nói "vptr được copy theo nên hàm ảo vẫn đúng". Vptr không được copy.
@key
- copy lớp con vào biến kiểu lớp cha
- mất phần dữ liệu riêng của lớp con
- hàm ảo chạy bản của lớp cha
- dùng tham chiếu, con trỏ hoặc unique_ptr

### [vt-ctor-call] [middle] Gọi hàm ảo trong constructor thì điều gì xảy ra?
@short
Phiên bản của class đang được tạo sẽ chạy, không xuống tới lớp con. Lúc constructor lớp cha chạy, phần lớp con chưa tồn tại, nên vptr vẫn trỏ tới vtable của lớp cha. Destructor cũng vậy, theo chiều ngược lại.
@detail
Đây là thiết kế có chủ ý: nếu gọi xuống lớp con, hàm đó sẽ dùng các thành viên chưa khởi tạo.

Nếu hàm được gọi là thuần ảo thì là UB; thực tế chương trình thường dừng với thông báo `pure virtual method called`.

Cách làm đúng khi cần bước khởi tạo theo lớp con:

- truyền dữ liệu cần thiết lên constructor của lớp cha, hoặc
- dùng hàm factory: tạo object xong rồi mới gọi `init()`.
@follow Java có như vậy không? :: Không. Trong Java, constructor lớp cha gọi hàm bị ghi đè thì bản của lớp con chạy, dù field của lớp con chưa khởi tạo xong. C++ chọn cách an toàn hơn.
@trap Nói "gây lỗi biên dịch" hoặc "chạy hàm của lớp con".
@key
- chạy phiên bản của class đang được tạo
- phần lớp con chưa được khởi tạo
- vptr lúc đó trỏ tới vtable lớp cha
- nêu được cách thay thế như factory hoặc init

### [vt-cost] [middle] Hàm ảo tốn thêm chi phí gì?
@short
Về bộ nhớ, mỗi object thêm một con trỏ, mỗi class thêm một bảng. Về thời gian, mỗi lời gọi thêm hai lần đọc bộ nhớ và một lệnh nhảy gián tiếp. Nhưng chi phí lớn nhất thường là compiler khó inline. Với đa số chương trình, chi phí này không đáng kể; em chỉ tối ưu khi đo thấy là vấn đề.
@detail
Chi phí thật tùy ngữ cảnh:

- **Gọi lặp lại cùng một kiểu:** CPU đoán đúng đích nhảy, chỉ thêm vài chu kỳ.
- **Nhiều kiểu xen kẽ, object nằm rải rác trên heap:** cache miss và đoán sai đích, tốn hơn nhiều. Phần lớn chi phí là do object nằm rải rác, không phải do `virtual`.
- **Hàm rất nhỏ trong vòng lặp nóng:** mất inline nên mất luôn vector hóa.

Cách giảm: đánh dấu `final`, gom object theo kiểu để xử lý từng nhóm, hoặc dùng template hay variant.
@follow final giúp gì? :: Báo cho compiler rằng không còn lớp con nào ghi đè nữa. Khi gọi qua kiểu đó, compiler gọi thẳng và có thể inline.
@trap Nói "hàm ảo rất chậm, nên tránh". Interviewer sẽ hỏi con số và bạn đã đo thế nào.
@key
- thêm vptr mỗi object
- hai lần đọc bộ nhớ và nhảy gián tiếp
- khó inline là chi phí quan trọng
- phụ thuộc cache và dự đoán nhánh, cần đo

### [vt-cannot] [middle] Những hàm nào không thể là virtual? Vì sao?
@short
Constructor không thể virtual, vì khi tạo object ta phải biết chính xác kiểu và vptr chưa được gán. Static member function không thể, vì không có object nên không có vptr. Member function template cũng không, vì số phiên bản không biết trước nên không xếp được vào vtable. Hàm không phải thành viên của class cũng không.
@detail
Lưu ý phân biệt:

- Hàm thành viên thường **trong class template** vẫn virtual được. Chỉ hàm mà *bản thân nó* là template thì không.
- Hàm `inline` vẫn có thể virtual; chỉ là khi gọi qua vtable thì thường không inline được.
- Hàm `private` vẫn virtual được, và lớp con vẫn ghi đè được. Mẫu Non-Virtual Interface dùng điều này.
@follow Muốn có "virtual constructor" thì làm thế nào? :: Dùng hàm ảo clone() trả về unique_ptr<Base>, hoặc một factory nhận tên hay mã kiểu rồi tạo object tương ứng.
@trap Nói "hàm private không thể virtual".
@key
- constructor, vì chưa có kiểu và vptr
- static member function, vì không có object
- member function template, vì không biết trước số phiên bản
- giải thích được ít nhất một lý do

### [vt-multiple] [senior] Đa kế thừa ảnh hưởng thế nào tới vptr và con trỏ this?
@short
Khi class kế thừa từ hai lớp cha có hàm ảo, object chứa hai phần lớp cha, mỗi phần có vptr riêng. Ép kiểu sang lớp cha thứ hai làm địa chỉ con trỏ thay đổi. Khi gọi hàm ảo qua lớp cha thứ hai, một đoạn code nhỏ gọi là thunk sẽ chỉnh lại `this` trước khi vào hàm thật.
@detail
```cpp run
#include <iostream>

struct A { virtual void a() {} virtual ~A() = default; long x = 0; };
struct B { virtual void b() {} virtual ~B() = default; long y = 0; };
struct C : A, B { void b() override {} };

int main() {
    C c;
    auto base = reinterpret_cast<char*>(&c);
    std::cout << reinterpret_cast<char*>(static_cast<A*>(&c)) - base << "\n";
    std::cout << reinterpret_cast<char*>(static_cast<B*>(&c)) - base << "\n";
    std::cout << sizeof(C) << "\n";
}
```
```output
0
16
32
```

Phần `B` bắt đầu ở byte 16, nên `B*` trỏ vào giữa object. Hệ quả:

- Không dùng `reinterpret_cast` để đổi giữa các lớp cha, vì nó không chỉnh địa chỉ.
- Ép qua `void*` thì phải ép ngược về đúng kiểu ban đầu.
@follow Bài toán kim cương được giải quyết thế nào? :: Dùng virtual inheritance để lớp cha chung chỉ có một bản. Đổi lại, vị trí của phần chung phải tra lúc chạy, và lớp ở cuối cùng chịu trách nhiệm khởi tạo nó.
@trap Nói "class C chỉ có một vptr".
@key
- mỗi lớp cha đa hình có vptr riêng
- ép sang lớp cha thứ hai làm địa chỉ thay đổi
- this phải được chỉnh, nhắc tới thunk
- cảnh báo về reinterpret_cast hoặc nêu virtual inheritance

### [vt-abi] [senior] Thư viện .so thêm một hàm ảo vào giữa class. Chương trình cũ không biên dịch lại thì sao?
@short
Chương trình cũ có thể gọi nhầm hàm hoặc crash, vì vị trí các hàm trong vtable đã được ghi cố định vào lệnh gọi lúc biên dịch. Thêm hàm ảo ở giữa làm các hàm sau dịch đi một ô. Đây là lỗi phá vỡ tương thích ABI, compiler và linker không báo gì.
@detail
Code cũ có lệnh kiểu "gọi hàm ở ô số 2". Thư viện mới đặt hàm khác vào ô đó.

Những thay đổi thường phá ABI của class: thêm, xóa hoặc đổi thứ tự hàm ảo; thêm thành viên dữ liệu; đổi lớp cha. Thêm hàm thường, không ảo, thì an toàn.

Cách phòng:

- Chỉ công khai interface ổn định, và tạo interface mới (`ILogger2`) thay vì sửa cái cũ.
- Dùng **pimpl** để giấu dữ liệu.
- Tăng số phiên bản của thư viện (soname) khi buộc phải phá ABI.
@follow Thêm hàm ảo vào cuối class thì có an toàn không? :: Không chắc. Nếu có lớp con thêm hàm ảo riêng thì ô cuối đã bị lớp con dùng, nên vẫn xung đột. Lớp con viết trong chương trình cũ cũng có vtable thiếu ô mới.
@trap Nói "chỉ cần link lại". Phải biên dịch lại mọi code dùng header của class đó.
@key
- vị trí trong vtable cố định lúc biên dịch
- thêm vào giữa làm lệch vị trí
- phá vỡ ABI, gọi nhầm hàm mà không có cảnh báo
- phải biên dịch lại, hoặc dùng pimpl hay interface mới

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Vtable theo class, vptr theo object.
2. Xóa lớp con qua con trỏ lớp cha mà thiếu virtual destructor là **UB**, không chỉ là leak.
3. Luôn ghi `override` để compiler bắt lỗi chữ ký.
4. Truyền theo giá trị gây slicing; truyền tham chiếu hoặc con trỏ.
5. Chi phí lớn nhất của hàm ảo thường là mất inline.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| virtual function | VƠ-chu-ồ FĂNG-shừn | A virtual function is resolved at run time. |
| override | âu-vờ-RAID | The derived class overrides the draw method. |
| polymorphism | pó-li-MO-fi-zừm | This is runtime polymorphism. |
| derived class | đi-RAIVD klas | The derived class destructor never runs. |
| undefined behavior | ân-đi-FAIND bi-HÊY-vi-ờ | Deleting through a base pointer without a virtual destructor is undefined behavior. |

**Đọc thêm:** [virtual, cppreference](https://en.cppreference.com/w/cpp/language/virtual) · [Itanium C++ ABI](https://itanium-cxx-abi.github.io/cxx-abi/abi.html#vtable) · [Core Guidelines C.35](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rc-dtor-virtual)
