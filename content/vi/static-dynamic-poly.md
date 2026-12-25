# Đa hình tĩnh và động
@hook "Một lời gọi, nhiều hành vi" có tới sáu cách làm trong C++. Khác nhau ở chỗ ai chọn hàm và chọn lúc nào. Biết chọn công cụ theo lý do, không theo thói quen, là điều interviewer muốn thấy.

## Tổng quan

**Đa hình** (polymorphism) nghĩa là một cái tên, nhiều cách chạy. Bạn viết `area(x)`: `x` là hình tròn thì tính một kiểu, hình vuông thì tính kiểu khác. Câu hỏi luôn là: lời gọi này nhảy tới hàm nào, và **ai quyết định**?

Hãy hình dung chuyện ăn trưa:

- **Đa hình tĩnh**: bạn đặt món từ hôm trước. Tới nơi là có ngay, nhưng không đổi được nữa. Compiler chọn hàm lúc **biên dịch**.
- **Đa hình động**: tới quán bạn mới gọi. Linh hoạt, nhưng phải chờ một chút. Chương trình chọn hàm lúc **chạy**.

Hai từ dùng suốt bài: **kiểu tĩnh** là kiểu viết trong code, **kiểu động** là kiểu thật của object lúc chạy. Với `Base& b = derived;` thì kiểu tĩnh của `b` là `Base`, kiểu động là `Derived`.

```map
Overload :: Nhiều hàm cùng tên, chọn theo đối số.
Override và che tên hàm :: Lớp con viết lại hàm ảo, hoặc vô tình che mất hàm của cha.
Template :: Compiler viết một bản riêng cho từng kiểu.
CRTP :: Lớp cha biết lớp con là ai, không cần vtable.
std::variant :: Một hộp chứa đúng một trong vài kiểu cho trước.
Type erasure :: Giấu kiểu thật, chỉ giữ thao tác cần dùng.
```

Hai phần đầu là hai từ hay bị nói ngược nhất. Phần 3 và 4 chọn hàm lúc biên dịch. Phần 5 và 6 chọn lúc chạy mà không cần cây kế thừa. Cơ chế của hàm ảo đã có bài riêng: [Virtual và vtable](#/vi/l/virtual-vtable).

## 1. Overload

### Là gì

**Overload** (nạp chồng): nhiều hàm **cùng tên, khác tham số**, trong cùng một phạm vi. Compiler nhìn số lượng và kiểu của đối số ở nơi gọi rồi chọn ngay **lúc biên dịch**. Lúc chạy không còn tốn gì thêm.

"Khác tham số" là khác số lượng, khác kiểu, hoặc với hàm thành viên thì khác `const` ở cuối. **Kiểu trả về không tính**: khai báo cả `int f()` và `double f()` là lỗi, vì nhìn lời gọi `f();` không ai biết bạn muốn hàm nào.

### Cách dùng

```cpp run
#include <iostream>
#include <string>

void show(int n)                { std::cout << "int " << n << "\n"; }
void show(double d)             { std::cout << "double " << d << "\n"; }
void show(const std::string& s) { std::cout << "string " << s << "\n"; }

int main() {
    show(3);          // khớp chính xác với int
    show(2.5);        // khớp chính xác với double
    show("hi");       // const char* đổi sang std::string
    show('a');        // không có bản char: chọn int, in 97
}
```
```output
int 3
double 2.5
string hi
int 97
```

Dòng cuối đáng chú ý: không có `show(char)`, vậy mà compiler không báo lỗi. Nó chọn `show(int)`, không chọn `show(double)`. Vì sao?

### Bên dưới

Compiler đi qua ba bước, gọi là **overload resolution**:

```diagram overload-pick
1. Gom mọi hàm tên `f` nhìn thấy được từ nơi gọi.
2. Bỏ những hàm không gọi được với đối số này. `char` không tự đổi thành `const char*`.
3. Xếp hạng phần còn lại theo mức phải đổi kiểu. `char` thành `int` nhẹ hơn `char` thành `double`, nên `f(int)` thắng.
```

Thứ hạng từ tốt tới kém:

1. **Khớp chính xác**: `int` vào `int`. Mảng thành con trỏ, thêm `const` cũng xếp ở đây.
2. **Thăng kiểu** (promotion): `char`, `short`, `bool` thành `int`; `float` thành `double`.
3. **Đổi kiểu chuẩn** (conversion): `int` thành `double`, `Derived*` thành `Base*`, con trỏ thành `bool`.
4. **Đổi kiểu tự định nghĩa**: qua constructor hoặc toán tử đổi kiểu, như `const char*` thành `std::string`.

Hai hàm ngang hạng thì compiler không đoán, nó báo lỗi `ambiguous`. Riêng khi một hàm thường và một template ngang hạng, hàm thường thắng.

### Lỗi hay gặp

**Chuỗi chui vào bản `bool`.** Bảng xếp hạng trên giải thích một lỗi rất hay gặp:

```cpp bad run
#include <iostream>
#include <string>

void note(bool b)               { std::cout << "bool " << b << "\n"; }
void note(const std::string& s) { std::cout << "string " << s << "\n"; }

int main() {
    note("disk full");      // con trỏ thành bool: hạng 3, thắng std::string hạng 4
}
```
```output
bool 1
```

`"disk full"` là mảng `char`, thành con trỏ, rồi con trỏ khác null thành `true`. Cách sửa: thêm một bản `note(const char*)` để có khớp chính xác.

**Lời gọi mơ hồ.** Có `f(int)` và `f(double)` mà gọi `f(5L)`: `long` thành `int` hay thành `double` đều là hạng 3, compiler báo `ambiguous`. Đổi kiểu rõ ràng ở nơi gọi, hoặc thêm bản cho `long`.

## 2. Override và che tên hàm

### Là gì

Đây là hai chuyện xảy ra giữa **lớp cha và lớp con**, khác hẳn overload:

- **Override** (ghi đè): lớp con viết lại một hàm **ảo** của lớp cha với **cùng chữ ký**. Hàm được chọn **lúc chạy**, theo kiểu động.
- **Che tên** (name hiding): lớp con khai báo một hàm **trùng tên** nhưng không ghi đè gì cả. Gọi qua lớp con thì **mọi** hàm cùng tên của lớp cha biến mất khỏi tầm nhìn, kể cả khi khác tham số.

Vì sao lại bị che? Compiler tìm tên theo từng phạm vi, từ trong ra ngoài, và **dừng ở phạm vi đầu tiên có tên đó**. Thấy `f` trong lớp con rồi thì nó không ngó lên lớp cha nữa. Vì vậy hàm của cha và hàm của con không tự gộp thành một nhóm overload.

### Cách dùng

```cpp run
#include <iostream>

struct Base {
    virtual void draw() const { std::cout << "Base::draw\n"; }
    void f(int)               { std::cout << "Base::f(int)\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void draw() const override { std::cout << "Derived::draw\n"; }        // ghi đè
    void f(double)             { std::cout << "Derived::f(double)\n"; }   // che f(int)
};

int main() {
    Derived d;
    Base& b = d;        // kiểu tĩnh Base, kiểu động Derived
    b.draw();           // hàm ảo: theo kiểu động
    b.f(1);             // hàm thường: theo kiểu tĩnh
    d.f(1);             // f(int) bị che, 1 đổi thành 1.0
}
```
```output
Derived::draw
Base::f(int)
Derived::f(double)
```

Nhìn dòng cuối: `f(int)` khớp hơn hẳn, nhưng compiler không hề thấy nó. Muốn các hàm của cha quay lại, dùng `using`:

```cpp
struct Derived : Base {
    using Base::f;          // đưa mọi f của cha vào phạm vi của con
    void f(double);
};
```

Bây giờ `d.f(1)` gọi `Base::f(int)`, vì cả hai hàm đã cùng một phạm vi và overload resolution làm việc bình thường.

### Khi nào dùng

- `override`: mỗi lần ghi đè, không ngoại lệ. Khi ai đó đổi chữ ký ở lớp cha, mọi lớp con không còn khớp sẽ báo lỗi biên dịch, thay vì lặng lẽ thành hàm khác.
- `final`: khi không muốn ai ghi đè tiếp. Compiler cũng nhờ đó mà gọi thẳng được.
- Che tên: đừng cố ý dùng. Đặt tên khác cho rõ.

### Lỗi hay gặp

**Lệch một chữ `const` là thành hàm khác.** Thiếu `override` thì compiler không báo gì. Ví dụ đầy đủ ở bài [Virtual và vtable](#/vi/l/virtual-vtable).

**Đặt tham số mặc định cho hàm ảo.** Kết quả trộn lẫn hai lớp:

```cpp bad run
#include <iostream>

struct Base {
    virtual void f(int n = 1) { std::cout << "Base " << n << "\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void f(int n = 2) override { std::cout << "Derived " << n << "\n"; }
};

int main() {
    Derived d;
    Base& b = d;
    b.f();              // thân của Derived, giá trị mặc định của Base
}
```
```output
Derived 1
```

Giá trị mặc định do compiler điền vào nơi gọi lúc biên dịch, khi nó chỉ biết kiểu tĩnh. Còn thân hàm chọn lúc chạy. Nếu cần giá trị mặc định, dùng mẫu **NVI** (non-virtual interface): hàm công khai không ảo, bên trong gọi hàm ảo `private`.

```cpp
class Base {
public:
    void f(int n = 1) { doF(n); }      // chỉ một nơi có giá trị mặc định
    virtual ~Base() = default;
private:
    virtual void doF(int n) = 0;       // lớp con chỉ viết phần này
};
```

Mẫu này còn tiện để thêm log hay kiểm tra chung ở một chỗ duy nhất.

## 3. Template

### Là gì

**Template** là cái khuôn để compiler **tự viết ra hàm hoặc class** cho từng kiểu bạn dùng. Gọi với `Duck` thì có một bản cho `Duck`, gọi với `Robot` thì có một bản cho `Robot`. Việc sinh ra bản riêng đó gọi là **instantiation**, xảy ra hoàn toàn lúc biên dịch.

Các kiểu không cần họ hàng gì với nhau. Chỉ cần chúng có những thao tác mà khuôn dùng tới.

### Cách dùng

```cpp run
#include <iostream>

struct Duck  { const char* speak() const { return "quack"; } };
struct Robot { const char* speak() const { return "beep"; } };      // không có lớp cha chung

template <class T>
void twice(const T& t) { std::cout << t.speak() << " " << t.speak() << "\n"; }

int main() {
    twice(Duck{});       // compiler sinh ra twice<Duck>
    twice(Robot{});      // và twice<Robot>
}
```
```output
quack quack
beep beep
```

### Bên dưới

Mỗi bản là một hàm riêng, trong đó `t.speak()` là lời gọi thẳng, nên compiler thường **inline** luôn.

Đó là lý do `std::sort` hay nhanh hơn `qsort` của C. `qsort` nhận **con trỏ hàm** so sánh, nên mỗi lần so sánh là một lời gọi gián tiếp. `std::sort` có một bản riêng với phép so sánh nằm ngay bên trong vòng lặp.

Cái giá phải trả: mỗi kiểu thêm một bản code, file chạy to ra, biên dịch lâu hơn, và code phải nằm ở header. Chi tiết ở bài [Template](#/vi/l/templates).

### Khi nào dùng

Khi kiểu đã biết lúc biên dịch: container, thuật toán, hàm tiện ích chung. Không dùng được khi kiểu tới lúc chạy mới biết, ví dụ đọc tên loại từ file cấu hình.

### Lỗi hay gặp

**Muốn để lẫn lộn trong một danh sách.** `std::vector<T>` chỉ chứa một kiểu. `Duck` và `Robot` không có gì chung nên không ở chung được. Lúc đó phải dùng hàm ảo, `std::variant` hoặc type erasure.

**Nói "đa hình tĩnh luôn tốt hơn vì nhanh hơn".** Chỉ đáng kể khi lời gọi nằm trong vòng lặp nóng. Phần lớn chương trình không khác gì, trong khi thời gian biên dịch thì tăng thật.

## 4. CRTP

### Là gì

**CRTP** (Curiously Recurring Template Pattern): lớp con kế thừa một template và **đưa chính mình làm tham số**, như `struct Square : Shape<Square>`.

Nhìn lạ, nhưng ý thì đơn giản. Bình thường lớp cha không biết lớp con là ai, nên phải hỏi vtable lúc chạy. Ở đây lớp con tự giới thiệu ngay lúc biên dịch: "con của cha là `Square` đây". Biết rồi thì lớp cha gọi thẳng, không cần tra bảng.

### Cách dùng

```cpp run
#include <iostream>

template <class D>
struct Shape {
    double doubled() const {
        const D& self = static_cast<const D&>(*this);      // tôi biết mình thật ra là D
        return 2 * self.area();                            // lời gọi thẳng
    }
};
struct Square : Shape<Square> {
    double a;
    explicit Square(double x) : a(x) {}
    double area() const { return a * a; }
};
struct Circle : Shape<Circle> {
    double r;
    explicit Circle(double x) : r(x) {}
    double area() const { return 3 * r * r; }
};

int main() {
    std::cout << Square(3).doubled() << " " << Circle(1).doubled() << "\n";
    std::cout << sizeof(Square) << "\n";                   // chỉ một double, không có vptr
}
```
```output
18 6
8
```

Đi theo `Square(3).doubled()`: hàm `doubled` nằm trong `Shape<Square>`, ở đó `D` là `Square`. `static_cast` đổi `*this` về `const Square&`, nên `self.area()` chính là `Square::area`. Mọi thứ đều biết từ lúc biên dịch.

### Khi nào dùng

Khi muốn thêm một tính năng chung cho nhiều class mà không tốn vptr: đếm số object, sinh toán tử so sánh. Thư viện chuẩn cũng dùng nó: `std::enable_shared_from_this<T>`.

C++23 có **deducing this** (viết `void f(this auto& self)`), làm được phần lớn việc này mà không cần lớp cha là template.

### Lỗi hay gặp

**Ghi nhầm tham số**, như `struct Circle : Shape<Square>`. Vẫn biên dịch được, nhưng `static_cast` ép về sai kiểu và đó là UB. Cách chặn: để constructor của `Shape` là `private` rồi viết `friend D;`, khi đó chỉ đúng `D` mới tạo được phần cha.

**Tưởng rằng có lớp cha chung.** `Shape<Square>` và `Shape<Circle>` là hai class không liên quan, nên không thể có một `std::vector` chứa con trỏ tới cả hai.

## 5. std::variant

### Là gì

`std::variant<A, B, C>` (C++17) là một cái hộp chứa **đúng một** giá trị, thuộc một trong các kiểu đã liệt kê. Có thể coi nó là `union` biết mình đang chứa gì: cạnh dữ liệu có một **chỉ số** ghi "đang là kiểu thứ mấy".

`std::visit` đọc chỉ số đó rồi gọi đúng hàm cho kiểu đang chứa. Đây là đa hình **lúc chạy**, nhưng không kế thừa, không con trỏ, không heap.

### Cách dùng

```cpp run
#include <iostream>
#include <variant>
#include <vector>

struct Circle { double r; };
struct Square { double a; };
using Shape = std::variant<Circle, Square>;

struct Area {                                          // mỗi kiểu một hàm
    double operator()(const Circle& c) const { return 3 * c.r * c.r; }
    double operator()(const Square& s) const { return s.a * s.a; }
};

int main() {
    std::vector<Shape> v{Circle{1}, Square{3}};        // giá trị nằm ngay trong vector
    for (const Shape& s : v)
        std::cout << "index " << s.index() << ", area " << std::visit(Area{}, s) << "\n";
}
```
```output
index 0, area 3
index 1, area 9
```

`Area` là một nhóm overload. Quên viết hàm cho `Square` thì chương trình **không biên dịch được**. Đó là điểm mạnh lớn: một chuỗi `if` mà quên một nhánh thì chẳng ai nhắc bạn.

### Bên dưới

Kích thước của `variant` bằng kiểu lớn nhất, cộng chỉ số, cộng byte đệm. `Shape` ở trên chiếm 16 byte: 8 cho số `double`, còn lại cho chỉ số và đệm. Các phần tử nằm liền nhau trong vector nên CPU đọc nhanh, khác với `vector` con trỏ mà mỗi object nằm một nơi trên heap.

### Khi nào dùng

Khi **tập kiểu cố định** còn **thao tác thì hay thêm**: các loại sự kiện, các nút của cây cú pháp, kết quả "giá trị hoặc lỗi". Thêm thao tác mới chỉ là viết thêm một class như `Area`, không đụng tới `Circle` hay `Square`.

Hàm ảo thì ngược lại: thêm kiểu mới rất dễ, nhưng thêm thao tác thì phải sửa mọi class. Chuyện "dễ thêm bên này thì khó thêm bên kia" có tên là **expression problem**.

### Lỗi hay gặp

**Một kiểu to hơn hẳn các kiểu khác.** Mọi phần tử đều chiếm chỗ bằng kiểu lớn nhất. `variant<int, Matrix>` với `Matrix` 10 KB thì một số `int` cũng ngốn 10 KB. Cách sửa: để `std::unique_ptr<Matrix>` trong variant.

**Lấy sai kiểu.** `std::get<Square>(s)` khi bên trong là `Circle` thì ném `std::bad_variant_access`. Không chắc thì dùng `std::get_if<Square>(&s)`: trả về con trỏ, null nghĩa là không phải kiểu đó.

## 6. Type erasure

### Là gì

**Type erasure** (xóa kiểu): giấu kiểu cụ thể sau một class bình thường, chỉ chừa ra **những thao tác cần dùng**. Ví dụ quen nhất là `std::function<int(int)>`. Nó chứa được hàm thường, lambda hay object có `operator()`, và người dùng chỉ cần biết: "gọi được với một `int`, trả về một `int`".

Điểm khác với kế thừa: các kiểu đưa vào **không cần lớp cha chung và không cần biết tới nhau**. Kể cả `int` hay class của thư viện khác cũng được.

### Cách dùng

```cpp run
#include <functional>
#include <iostream>
#include <vector>

int addOne(int x) { return x + 1; }
struct Times { int k; int operator()(int x) const { return x * k; } };

int main() {
    std::vector<std::function<int(int)>> steps;
    steps.push_back(addOne);                          // hàm thường
    steps.push_back(Times{10});                       // object gọi được
    steps.push_back([](int x) { return x - 3; });     // lambda

    int v = 1;
    for (auto& f : steps) v = f(v);                   // (1 + 1) * 10 - 3
    std::cout << v << "\n";
}
```
```output
17
```

Ba thứ chẳng liên quan gì nhau nằm chung một vector.

### Bên dưới

Bên trong vẫn là một hàm ảo, chỉ là được giấu đi. Viết một bản nhỏ để thấy:

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

class Printable {                                             // class thường, không ai phải kế thừa nó
    struct Concept { virtual ~Concept() = default; virtual void print() const = 0; };

    template <class T> struct Model : Concept {               // mỗi kiểu T một bản
        T value;
        explicit Model(T v) : value(std::move(v)) {}
        void print() const override { std::cout << value << "\n"; }
    };
    std::unique_ptr<Concept> p;
public:
    template <class T> Printable(T v) : p(std::make_unique<Model<T>>(std::move(v))) {}
    void print() const { p->print(); }
};

int main() {
    std::vector<Printable> v;
    v.push_back(42);                                          // int không kế thừa ai cả
    v.push_back(std::string("hello"));
    for (const auto& x : v) x.print();
}
```
```output
42
hello
```

Đọc từ ngoài vào: người dùng chỉ thấy `Printable`. Khi đưa `42` vào, constructor tạo `Model<int>`; đưa chuỗi vào thì tạo `Model<std::string>`. Cả hai kế thừa `Concept`. Kiểu `T` chỉ xuất hiện trong constructor, sau đó "bị xóa": thứ còn lại là một con trỏ `Concept`.

Chi phí bằng một lời gọi hàm ảo, cộng một lần cấp phát heap nếu object không vừa bộ đệm nhỏ bên trong (`std::function` có bộ đệm này).

### Khi nào dùng

Callback, danh sách việc cần chạy, hoặc API muốn nhận "thứ gì làm được việc X" mà không bắt người dùng kế thừa class của mình.

### Lỗi hay gặp

**Nhầm với template.** Template **giữ** kiểu: mỗi kiểu là một bản khác nhau. Type erasure **giấu** kiểu: mọi thứ trở thành **một kiểu duy nhất**, nên để chung một vector được. Nó dùng template ở bên trong, nhưng mục đích thì ngược lại.

## 7. Kết hợp và so sánh

**Ba con đường tới một hàm:**

```diagram dispatch-ways
1. Overload hoặc template: compiler biết kiểu, sinh lời gọi thẳng và thường inline luôn.
2. Hàm ảo: đọc `vptr` trong object, đọc địa chỉ hàm trong vtable, rồi gọi gián tiếp.
3. `std::variant`: object nhớ chỉ số kiểu đang giữ, `std::visit` nhảy theo chỉ số đó.
```

**Ba từ hay nói nhầm:**

| | Overload | Override | Che tên (hiding) |
|---|---|---|---|
| Nằm ở | cùng một phạm vi | lớp cha và lớp con | lớp cha và lớp con |
| Tham số | khác nhau | giống nhau | bất kỳ |
| Cần `virtual` | không | có | không |
| Chọn theo | kiểu tĩnh của đối số | kiểu động của object | kiểu tĩnh của object |

Mẹo nhớ: over**ride** là đè lên cái cũ, over**load** là chất thêm cái mới.

**Chọn cách nào?**

| | Hàm ảo | `std::variant` | Template, CRTP | Type erasure |
|---|---|---|---|---|
| Chọn hàm lúc | chạy | chạy | biên dịch | chạy |
| Thêm kiểu mới | dễ | phải sửa danh sách | dễ | dễ |
| Thêm thao tác mới | phải sửa mọi class | dễ | dễ | phải sửa class bọc |
| Để chung một vector | qua con trỏ | trực tiếp | không | trực tiếp |
| Cấp phát heap | thường cần | không | không | có thể |
| Inline | khó | thường được | dễ | khó |

Hỏi theo thứ tự này là ra:

1. Kiểu đã biết lúc biên dịch? Dùng overload hoặc template.
2. Lúc chạy mới biết, nhưng tập kiểu cố định? Dùng `std::variant`.
3. Người khác có thể thêm kiểu mới, như plugin? Dùng hàm ảo.
4. Như mục 3 nhưng không muốn bắt họ kế thừa? Dùng type erasure.

**Một ví dụ dùng ba cách, mỗi cách đúng chỗ của nó:**

```cpp run
#include <iostream>
#include <string>
#include <variant>
#include <vector>

struct Click { int x, y; };                                   // tập sự kiện cố định: variant
struct Key   { char c; };
using Event = std::variant<Click, Key>;

std::string text(const Click& c) { return "click " + std::to_string(c.x) + "," + std::to_string(c.y); }   // overload
std::string text(const Key& k)   { return std::string("key ") + k.c; }

struct Sink {                                                 // nơi ghi thì ai cũng thêm được: hàm ảo
    virtual ~Sink() = default;
    virtual void write(const std::string& s) = 0;
};
struct Console : Sink {
    void write(const std::string& s) override { std::cout << s << "\n"; }
};

void report(Sink& out, const std::vector<Event>& all) {
    for (const Event& e : all)
        out.write(std::visit([](const auto& x) { return text(x); }, e));
}

int main() {
    Console c;
    report(c, {Click{3, 4}, Key{'q'}});
}
```
```output
click 3,4
key q
```

Đọc dòng `out.write(std::visit(...))` và hỏi từng chỗ "ai chọn, lúc nào":

- `text(x)`: compiler chọn, theo kiểu của `x`. Lambda nhận `const auto&` là một template, nên có một bản cho `Click` và một bản cho `Key`.
- `std::visit`: chọn bản nào trong hai bản đó là việc lúc chạy, theo chỉ số trong `e`.
- `out.write`: chọn lúc chạy, theo vtable của object mà `out` đang chỉ tới.

## 8. Câu hỏi phỏng vấn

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

## 9. Trước khi vào phòng phỏng vấn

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
