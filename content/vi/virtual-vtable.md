# Virtual, vtable và object slicing
@hook Hàm `virtual` cho phép gọi qua con trỏ lớp cha mà chạy đúng code của lớp con. Compiler làm việc đó bằng một bảng địa chỉ hàm cho mỗi class và một con trỏ ẩn trong mỗi object.

## Tổng quan

Bạn có `Shape* s` và gọi `s->draw()`. Lúc biên dịch, compiler chỉ biết `s` trỏ tới một loại `Shape` nào đó. Nó có thể là `Circle`, `Square`, hay một class mà năm sau mới có người viết. Vậy phải nhảy tới hàm `draw` nào?

Compiler không trả lời được, nên nó để lại câu hỏi cho **lúc chạy**: mỗi object mang theo một tấm danh thiếp ghi "tôi là loại gì, hàm của tôi ở đâu". Từ khóa `virtual` bật cơ chế đó lên.

```map
Hàm ảo :: Chọn hàm theo object thật, không theo kiểu con trỏ.
vtable và vptr :: Cách máy tìm ra hàm đúng lúc chạy.
override và final :: Nhờ compiler kiểm tra giúp.
Destructor ảo :: Vì sao lớp cha đa hình phải có.
Hàm thuần ảo và lớp trừu tượng :: Khai báo mà không có cách làm.
Object slicing :: Copy nhầm làm mất phần lớp con.
```

Ba phần đầu là cơ chế. Ba phần sau là những chỗ dùng sai hay gặp nhất, cũng là những câu phỏng vấn hỏi nhiều nhất.

## 1. Hàm ảo

### Là gì

**Hàm ảo** (virtual function) là hàm thành viên được chọn theo **kiểu thật của object lúc chạy**, không theo kiểu của con trỏ lúc biên dịch. Hai cách chọn có tên riêng:

- **Static binding**: hàm thường. Compiler nhìn kiểu con trỏ và chọn ngay lúc biên dịch.
- **Dynamic binding**: hàm ảo gọi qua con trỏ hoặc tham chiếu. Chọn lúc chạy.

### Cách dùng

```cpp run
#include <iostream>

struct Shape {
    void kind() const { std::cout << "Shape\n"; }                   // hàm thường
    virtual void draw() const { std::cout << "Shape::draw\n"; }     // hàm ảo
    virtual ~Shape() = default;
};
struct Circle : Shape {
    void kind() const { std::cout << "Circle\n"; }
    void draw() const override { std::cout << "Circle::draw\n"; }
};

int main() {
    Circle c;
    Shape* s = &c;      // kiểu con trỏ: Shape. Kiểu object thật: Circle
    s->kind();          // chọn theo con trỏ
    s->draw();          // chọn theo object
}
```
```output
Shape
Circle::draw
```

Cùng một con trỏ `s`, hai kết quả khác nhau. Dòng thứ nhất compiler quyết định, dòng thứ hai object quyết định.

### Khi nào dùng

Khi phải xử lý nhiều loại qua một kiểu chung, mà loại cụ thể tới lúc chạy mới biết: plugin, driver, đối tượng giả để test.

Không cần khi kiểu đã biết lúc biên dịch (dùng template), hoặc khi tập kiểu nhỏ và cố định (dùng `std::variant`).

### Lỗi hay gặp

**Gọi hàm ảo trong constructor hoặc destructor.** Nhiều người đoán sai kết quả này:

```cpp run
#include <iostream>

struct Base {
    Base() { init(); }  // gọi Base::init, không phải Derived::init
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

Khi constructor của `Base` chạy, phần `Derived` **chưa được dựng**. Nếu `Derived::init` chạy lúc này, nó sẽ dùng những thành viên còn là rác. Vì vậy C++ coi object đang là một `Base`. Cách sửa: tạo xong object rồi mới gọi `init()`, thường gói trong một hàm tạo.

**Hàm nào không thể là `virtual`?** Constructor (object chưa tồn tại thì chưa có gì để tra), hàm `static` (không có `this`), template hàm thành viên (không biết trước có bao nhiêu bản để xếp vào bảng), và hàm tự do.

## 2. vtable và vptr

### Là gì

Chuẩn C++ chỉ quy định *kết quả*, không quy định cách làm. Trên thực tế, GCC, Clang và MSVC đều dùng cùng một cách:

- **vtable** (bảng hàm ảo): mỗi **class** có hàm ảo có một bảng, chứa địa chỉ các hàm ảo của nó. Bảng được tạo lúc biên dịch và nằm trong vùng chỉ đọc.
- **vptr** (con trỏ tới bảng): mỗi **object** có một con trỏ ẩn, thường ở ngay đầu, trỏ tới bảng của class mình. Constructor gán giá trị cho nó.

### Cách dùng

Không cần viết gì, nhưng nhìn thấy được qua kích thước:

```cpp run
#include <iostream>

struct Plain   { int x; void f() {} };
struct Virtual { int x; virtual void f() {} };
struct Two     { int x; virtual void f() {} virtual void g() {} };

int main() {
    std::cout << sizeof(Plain) << " ";      // chỉ có int
    std::cout << sizeof(Virtual) << " ";    // vptr 8 + int 4 + đệm 4
    // thêm hàm ảo: bảng dài ra, object không to thêm
    std::cout << sizeof(Two) << "\n";
}
```
```output
4 16 16
```

### Bên dưới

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

**Tốn bao nhiêu?**

- **Bộ nhớ**: 8 byte mỗi object, có thể kèm byte đệm.
- **Thời gian**: hai lần đọc bộ nhớ và một lệnh nhảy gián tiếp. Khi mọi thứ có sẵn trong cache và CPU đoán đúng đích nhảy, chỉ thêm khoảng vài chu kỳ. Đoán sai hoặc cache miss thì mất hàng chục tới hàng trăm chu kỳ.
- **Mất cơ hội tối ưu**: compiler khó **inline** hàm ảo. Với hàm rất nhỏ gọi trong vòng lặp nóng, đây mới là cái giá lớn nhất.

Khi compiler biết chắc kiểu thật, nó gọi thẳng mà không tra bảng (**devirtualization**), ví dụ khi gọi trên chính object chứ không qua con trỏ.

### Lỗi hay gặp

**`memset(this, 0, sizeof *this)` để xóa object.** Xóa luôn vptr, lời gọi hàm ảo sau đó là crash. Tương tự với `memcpy` hai object có hàm ảo.

**Thêm hàm ảo vào giữa class của một thư viện `.so`.** Thứ tự các ô trong bảng thay đổi. Chương trình cũ, chưa biên dịch lại, vẫn gọi "ô số 2" và nhảy vào hàm khác. Thêm hàm ảo mới ở **cuối** ít hại hơn, nhưng chỉ an toàn khi không ai kế thừa class đó.

**Đa kế thừa.** Class kế thừa hai lớp cha có hàm ảo thì object có hai vptr. Đổi con trỏ sang lớp cha thứ hai làm **địa chỉ thay đổi**, compiler tự cộng độ lệch. Vì vậy đừng ép kiểu qua `void*` hay `reinterpret_cast`.

## 3. override và final

### Là gì

- `override` ghi sau hàm lớp con, nghĩa là: "tôi **cố ý** ghi đè một hàm ảo của lớp cha". Nếu không có hàm nào khớp, compiler báo lỗi.
- `final` nghĩa là "dừng ở đây": hàm này không ai được ghi đè nữa, hoặc class này không ai được kế thừa.

### Cách dùng

Đây là lỗi mà `override` sinh ra để chặn:

```cpp bad run
#include <iostream>

struct Base {
    virtual void log(int) const { std::cout << "Base\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    // thiếu const: đây là một hàm khác
    void log(int) { std::cout << "Derived\n"; }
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

Nhìn lướt thì tưởng `Derived::log` đã ghi đè. Nhưng chữ ký khác nhau ở `const`, nên nó là một hàm mới, chẳng liên quan. Chương trình biên dịch được, chạy được, chỉ là chạy sai hàm. Viết thêm chữ `override` thì compiler chỉ ra lỗi ngay:

```cpp
struct Derived : Base {
    // sai một chữ là không biên dịch
    void log(int) const override { std::cout << "Derived\n"; }
};
```

**Kiểu trả về được phép khác một chút.** Hàm gốc trả về `Shape*` thì bản override được trả về `Circle*`, vì `Circle*` dùng được ở mọi nơi cần `Shape*`. Tên gọi là *covariant return type*, hay gặp nhất ở hàm `clone()`. Nó chỉ áp dụng cho con trỏ thô và tham chiếu. `unique_ptr<Circle>` và `unique_ptr<Shape>` là hai kiểu không có quan hệ kế thừa, nên với smart pointer bản override vẫn phải ghi `unique_ptr<Shape>`.

### Bên dưới

`override` chỉ là phép kiểm tra lúc biên dịch, không đổi lệnh máy. `final` thì có thể: biết không còn lớp con nào, compiler được phép gọi thẳng thay vì tra bảng.

### Khi nào dùng

`override`: **luôn luôn**, ở mọi hàm ghi đè. Bật `-Wsuggest-override` để không sót. `final`: khi class không được thiết kế để kế thừa.

### Lỗi hay gặp

**Tham số mặc định ở hàm ảo.** Thân hàm chọn theo object, nhưng giá trị mặc định lại lấy theo **kiểu con trỏ**, vì compiler điền nó lúc biên dịch. Lớp cha ghi `f(int x = 1)`, lớp con ghi `f(int x = 2)` thì gọi qua con trỏ cha sẽ chạy hàm con với `x = 1`. Đừng đổi giá trị mặc định khi override.

## 4. Destructor ảo

### Là gì

Xóa một object lớp con qua con trỏ lớp cha thì phải chạy đúng destructor của lớp con. Destructor cũng là hàm, nên cũng cần `virtual` để được chọn theo object thật.

### Cách dùng

Thiếu nó thì:

```cpp bad run asan expect=AddressSanitizer
#include <string>

struct Base { };                       // không có virtual ~Base()
struct Derived : Base {
    std::string name = std::string(100, 'x');
};

int main() {
    Base* b = new Derived;
    delete b;  // UB: destructor của Derived không được gọi
}
```

Compiler nhìn kiểu `Base*` nên chỉ gọi `~Base()`. Chuỗi `name` không ai dọn. Theo chuẩn, đây là **undefined behavior**, không chỉ là rò rỉ.

Sửa bằng một dòng:

```cpp run good
#include <iostream>
#include <memory>

struct Base { virtual ~Base() = default; };         // một dòng này là đủ
struct Derived : Base {
    ~Derived() override { std::cout << "~Derived\n"; }
};

int main() {
    std::unique_ptr<Base> b = std::make_unique<Derived>();
}
```
```output
~Derived
```

### Khi nào dùng

- Class có ít nhất một hàm ảo: destructor `public virtual`.
- Class làm cha nhưng không cho xóa qua con trỏ cha: destructor `protected`, không cần ảo.
- Class không dành để kế thừa: không cần. Thêm `virtual` chỉ làm object to ra. Vì vậy đừng kế thừa `std::vector` hay `std::string`, chúng không có destructor ảo.

### Lỗi hay gặp

**Nghĩ rằng lớp con không có gì để dọn thì không sao.** Vẫn là UB. Trường hợp `shared_ptr<Base>(new Derived)` chạy đúng nhờ `shared_ptr` nhớ cách xóa từ lúc tạo, nhưng `unique_ptr<Base>` thì không.

## 5. Hàm thuần ảo và lớp trừu tượng

### Là gì

Viết `= 0` sau một hàm ảo nghĩa là: "lớp này **không có câu trả lời**, lớp con phải trả lời". Đó là **hàm thuần ảo** (pure virtual). Class có ít nhất một hàm như vậy gọi là **lớp trừu tượng** (abstract class), và **không tạo được object** từ nó.

Hợp lý thôi: "một hình nào đó" thì diện tích là bao nhiêu? Chỉ có hình tròn, hình vuông cụ thể mới tính được.

### Cách dùng

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Shape {                                      // lớp trừu tượng
    virtual double area() const = 0;                // không có cách làm chung
    virtual ~Shape() = default;
    // vẫn có thể có hàm thường
    void describe() const { std::cout << "area " << area() << "\n"; }
};
struct Square : Shape {
    double a;
    explicit Square(double x) : a(x) {}
    double area() const override { return a * a; }
};
struct Rect : Shape {
    double w, h;
    Rect(double x, double y) : w(x), h(y) {}
    double area() const override { return w * h; }
};

int main() {
    // Shape s;                                     // lỗi biên dịch
    std::vector<std::unique_ptr<Shape>> v;
    v.push_back(std::make_unique<Square>(3));
    v.push_back(std::make_unique<Rect>(2, 5));
    for (const auto& s : v) s->describe();
}
```
```output
area 9
area 10
```

Class chỉ gồm toàn hàm thuần ảo và destructor ảo thường được gọi là **giao diện** (interface). C++ không có từ khóa riêng cho nó.

### Bên dưới

Trong vtable, ô của hàm thuần ảo trỏ tới một hàm đặc biệt của thư viện, gọi vào là chương trình dừng với dòng `pure virtual method called`. Bạn chỉ gặp nó khi hàm ảo bị gọi trong lúc constructor hoặc destructor của lớp cha đang chạy.

### Khi nào dùng

Khi muốn định nghĩa "phải làm được những gì" và bắt lớp con thực hiện đủ. Đây là cách nối các phần của chương trình mà không để chúng phụ thuộc vào nhau. Xem bài [SOLID](#/vi/l/solid-patterns).

### Lỗi hay gặp

**Lớp con quên một hàm.** Nó cũng thành lớp trừu tượng, và lỗi chỉ hiện ra ở chỗ tạo object: `cannot declare variable to be of abstract type`. Compiler liệt kê hàm còn thiếu ngay bên dưới.

**Destructor thuần ảo mà không có thân.** `virtual ~Shape() = 0;` vẫn cần định nghĩa `Shape::~Shape() {}`, vì destructor lớp con luôn gọi tới nó.

## 6. Object slicing

### Là gì

**Object slicing**: copy một object lớp con vào một biến kiểu lớp cha. Biến đó chỉ có chỗ cho phần cha, nên phần riêng của lớp con **bị cắt mất**.

```diagram slicing
1. `Circle` gồm phần `Shape` và phần riêng là `r`.
2. Copy vào biến kiểu `Shape`: chỉ phần `Shape` được copy, và vptr được đặt thành bảng của `Shape`.
3. Dùng tham chiếu hoặc con trỏ thì không có bản copy nào, object còn nguyên.
```

### Cách dùng

```cpp run
#include <iostream>

struct Shape {
    virtual const char* name() const { return "Shape"; }
    virtual ~Shape() = default;
};
struct Circle : Shape {
    const char* name() const override { return "Circle"; }
};

// tham số là một Shape mới
void byValue(Shape s)      { std::cout << s.name() << "\n"; }
// nhìn thẳng object gốc
void byRef(const Shape& s) { std::cout << s.name() << "\n"; }

int main() {
    Circle c;
    byValue(c);
    byRef(c);
}
```
```output
Shape
Circle
```

Compiler không cảnh báo gì, vì "copy phần cha" là việc hợp lệ.

### Lỗi hay gặp

**`std::vector<Shape>`.** Đưa `Circle` vào là bị cắt. Dùng `std::vector<std::unique_ptr<Shape>>`.

**`catch (std::exception e)`.** Bắt theo giá trị cũng cắt mất loại lỗi thật. Luôn viết `catch (const std::exception& e)`.

**Cách chặn từ gốc:** cho lớp cha là lớp trừu tượng (không tạo được biến kiểu đó), hoặc cấm copy bằng `Shape(const Shape&) = delete;`.

## 7. Kết hợp và so sánh

**Ba loại hàm thành viên:**

| | Hàm thường | Hàm ảo | Hàm thuần ảo (`= 0`) |
|---|---|---|---|
| Chọn hàm lúc nào | biên dịch | chạy | chạy |
| Lớp cha có phần thân | có | có | không bắt buộc |
| Lớp con phải override | không | không | có, nếu muốn tạo object |
| Tạo object của lớp cha | được | được | không |

**Một ví dụ dùng đủ bốn thói quen tốt.** Lớp cha có destructor ảo, lớp con ghi `override`, truyền bằng tham chiếu, không gọi hàm ảo trong constructor:

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

class Notifier {                                                    // giao diện
public:
    virtual ~Notifier() = default;  // 1. destructor ảo
    virtual void send(const std::string& msg) = 0;
};
class Email final : public Notifier {
public:
    // 2. override
    void send(const std::string& msg) override { std::cout << "email: " << msg << "\n"; }
};
class Sms final : public Notifier {
public:
    void send(const std::string& msg) override { std::cout << "sms: " << msg.substr(0, 5) << "\n"; }
};

// 3. tham chiếu, không bị cắt
void alert(Notifier& n, const std::string& msg) { n.send(msg); }

int main() {
    std::vector<std::unique_ptr<Notifier>> all;
    all.push_back(std::make_unique<Email>());
    all.push_back(std::make_unique<Sms>());
    for (auto& n : all) alert(*n, "disk is full");
}
```
```output
email: disk is full
sms: disk 
```

**Đi theo một lời gọi `n.send(msg)` từ đầu tới cuối:** compiler thấy `send` là hàm ảo nên sinh lệnh tra bảng → lúc chạy đọc vptr ở đầu object → đọc ô của `send` trong vtable của `Email` → nhảy tới `Email::send`. Object thứ hai đi cùng đường, chỉ khác bảng.

**Có nên dùng hàm ảo không?**

| | Virtual | Template hoặc CRTP | `std::variant` và `visit` |
|---|---|---|---|
| Kiểu biết lúc | chạy | biên dịch | chạy, trong tập cố định |
| Thêm kiểu mới | dễ, không sửa code cũ | dễ, biên dịch lại nơi dùng | phải sửa danh sách kiểu |
| Inline | khó | dễ | thường được |
| Cấp phát heap | thường cần | không | không |

Cần thêm loại mới mà không sửa code cũ thì dùng virtual. Kiểu biết trước lúc biên dịch và cần tốc độ thì dùng template. Tập kiểu nhỏ, cố định thì dùng variant. Bài [Đa hình tĩnh và động](#/vi/l/static-dynamic-poly) so sánh kỹ hơn.

## 8. Câu hỏi phỏng vấn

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

## 9. Trước khi vào phòng phỏng vấn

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
