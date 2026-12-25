# Idiom riêng của C++: Pimpl, type erasure, CRTP, policy
@hook Những kỹ thuật này không có trong sách 23 pattern, vì chúng sinh ra từ chính C++: header, template, và destructor chạy đúng lúc. Phỏng vấn C++ từ middle trở lên hỏi chúng nhiều hơn cả Visitor hay Builder.

## Tổng quan

*Idiom* (thành ngữ) là cách viết quen tay của một ngôn ngữ. Người học tiếng Anh hiểu từng chữ trong "piece of cake" mà vẫn không hiểu cả câu. Code C++ cũng vậy: bạn có thể biết hết cú pháp mà vẫn đứng hình trước dòng `class Version : Comparable<Version>`.

Bài này gồm năm "thành ngữ" hay gặp nhất. Mỗi cái trả lời một nỗi khó chịu rất cụ thể:

- "Tôi cứ quên dọn dẹp khi `return` sớm." → *Scope guard*
- "Sửa một biến private mà cả dự án biên dịch lại 20 phút." → *Pimpl*
- "Tôi muốn để `Circle` và `Label` chung một vector, mà chúng chẳng có họ hàng gì." → *Type erasure*
- "Tôi phải chép cùng một đoạn code vào 10 class." → *CRTP*
- "Tôi muốn đổi cách khóa, cách cấp phát mà không tốn thêm gì lúc chạy." → *Policy*

```map
Scope guard :: Dọn dẹp chắc chắn chạy, dù thoát kiểu gì.
Pimpl :: Giấu phần bên trong khỏi file header.
Type erasure :: Đa hình cho các kiểu không họ hàng.
CRTP :: Class cha biết class con là ai, ngay lúc biên dịch.
Policy :: Lắp hành vi vào class bằng tham số template.
```

## 1. Scope guard

### Là gì

**Scope guard** (người gác khối lệnh) là một object nhỏ mà **destructor làm việc dọn dẹp**. Object hết đời khi ra khỏi khối `{ }`, nên việc dọn chắc chắn chạy, dù bạn `return` sớm, `break`, hay có exception.

Nó chính là [RAII](#/vi/l/raii-exceptions) dùng cho **một hành động** thay vì một tài nguyên.

### Cách dùng

Một hàm bật cờ "đang bận", làm việc, rồi tắt cờ:

```cpp bad run
#include <iostream>

bool busy = false;

bool save(bool diskFull) {
    busy = true;
    if (diskFull) return false;                   // thoát sớm, quên tắt cờ
    // ... ghi file
    busy = false;
    return true;
}

int main() {
    save(true);
    std::cout << "busy = " << busy << "\n";
}
```
```output
busy = 1
```

Từ đây chương trình tưởng mình bận mãi mãi. Bạn có thể thêm `busy = false;` trước `return`, nhưng sang năm ai đó thêm một `return` nữa thì lỗi quay lại. Hãy để destructor lo:

```cpp good run
#include <iostream>

bool busy = false;

class SetBusy {
public:
    SetBusy() : old_(busy) { busy = true; }
    ~SetBusy() { busy = old_; }                   // luôn chạy khi ra khỏi khối
    SetBusy(const SetBusy&) = delete;             // copy thì sẽ khôi phục hai lần
    SetBusy& operator=(const SetBusy&) = delete;
private:
    bool old_;
};

bool save(bool diskFull) {
    SetBusy guard;
    if (diskFull) return false;
    return true;
}

int main() {
    save(true);
    std::cout << "busy = " << busy << "\n";
}
```
```output
busy = 0
```

Bản tổng quát hơn nhận **một lambda bất kỳ** và chạy nó trong destructor. Bạn sẽ tự viết nó ở phần luyện code cuối trang.

### Khi nào dùng

Trước khi tự viết, xem chuẩn đã có sẵn chưa:

| Cần dọn | Dùng sẵn |
|---|---|
| mở khóa mutex | `std::lock_guard`, `std::scoped_lock` |
| giải phóng bộ nhớ | `std::unique_ptr`, `std::vector` |
| đóng `FILE*`, handle của thư viện C | `std::unique_ptr` với deleter riêng |
| chờ thread kết thúc | `std::jthread` (C++20) |

Tự viết khi việc dọn **không gắn với tài nguyên nào**: khôi phục một giá trị, xóa file tạm, hoàn tác một bước đã làm.

### Lỗi hay gặp

**Quên đặt tên cho guard.** Đây là lỗi nổi tiếng nhất:

```cpp bad run
#include <iostream>

struct Guard { ~Guard() { std::cout << "clean up\n"; } };

int main() {
    Guard{};  // object tạm: chết ngay cuối dòng này
    std::cout << "working\n";
}
```
```output
clean up
working
```

Dọn dẹp chạy **trước** khi làm việc. Với mutex, `std::lock_guard<std::mutex>{m};` khóa rồi mở ngay, và phần sau chạy không có khóa nào. Phải viết `Guard g;`. Thêm `[[nodiscard]]` vào constructor thì compiler cảnh báo giúp.

**Ném exception trong lúc dọn.** Destructor mặc định là `noexcept`. Để exception bay ra khỏi nó là chương trình dừng luôn:

```cpp bad run expect=terminate
#include <stdexcept>

// noexcept ngầm
struct Guard { ~Guard() { throw std::runtime_error("clean up failed"); } };

int main() {
    try { Guard g; } catch (...) {}               // không bắt được
}
```

Bắt lỗi ngay bên trong destructor, và ghi log.

**Thứ tự khai báo ngược.** Guard khai báo **trước** thì chạy **sau cùng**. Nếu lambda dọn dẹp dùng biến `file` mà `file` khai báo sau guard, thì lúc guard chạy, `file` đã chết.

## 2. Pimpl

### Là gì

**Pimpl** (*pointer to implementation*, con trỏ tới phần cài đặt) là để header chỉ còn **một con trỏ**, và dời toàn bộ dữ liệu private sang file `.cpp`.

Vì sao cần? Trong C++, header phải ghi cả thành viên **private**, vì compiler cần biết object to bao nhiêu. Hậu quả: thêm một biến private là mọi file `#include` header đó phải biên dịch lại, dù chúng không hề dùng tới biến đó.

```diagram pimpl-layout
1. Class thường: header chứa mọi thành viên, nên nơi dùng phải include cả thư viện bên trong.
2. Pimpl: header chỉ còn một con trỏ 8 byte. `Impl` được định nghĩa trong file .cpp.
3. Thêm thành viên vào `Impl`: kích thước `Widget` không đổi, nơi dùng **không phải biên dịch lại**.
4. Cái giá: thêm một lần cấp phát heap khi tạo và một lần đi theo con trỏ mỗi lần gọi.
```

### Cách dùng

Ba phần dưới đây bình thường nằm ở ba file, ở đây gộp lại để chạy được:

```cpp run
// ===== widget.h =====
#include <memory>
class Widget {
public:
    Widget();
    ~Widget();  // khai báo ở đây, định nghĩa trong .cpp
    Widget(Widget&&) noexcept;
    Widget& operator=(Widget&&) noexcept;
    int click();
private:
    struct Impl;                                // chỉ nói là có, chưa nói gồm gì
    std::unique_ptr<Impl> p_;
};

// ===== widget.cpp =====
#include <string>
struct Widget::Impl {                           // thêm bớt thoải mái ở đây
    std::string name = "button";
    int clicks = 0;
};
Widget::Widget() : p_(std::make_unique<Impl>()) {}
Widget::~Widget() = default;                    // tới đây Impl đã đầy đủ
Widget::Widget(Widget&&) noexcept = default;
Widget& Widget::operator=(Widget&&) noexcept = default;
int Widget::click() { return ++p_->clicks; }

// ===== main.cpp =====
#include <iostream>
int main() {
    Widget w;
    w.click();
    std::cout << w.click() << " clicks\n";
    // chỉ bằng một con trỏ
    std::cout << (sizeof(Widget) == sizeof(void*)) << "\n";
}
```
```output
2 clicks
1
```

`main.cpp` không biết `Widget` có một `std::string`. Đổi nó thành cả một kết nối database thì `main.cpp` cũng không phải biên dịch lại.

### Bên dưới

**Vì sao phải khai báo destructor, dù thân chỉ là `= default`?** Đây là câu hỏi phỏng vấn số một về Pimpl.

1. Bạn không viết destructor thì compiler tự sinh, **ở nơi dùng tới nó**, tức là trong `main.cpp`.
2. Destructor đó hủy `unique_ptr<Impl>`, nên phải `delete` một `Impl`.
3. Nhưng trong `main.cpp`, `Impl` mới chỉ được khai báo tên. Muốn `delete` thì phải biết nó gồm gì.
4. Kết quả: `error: invalid application of 'sizeof' to incomplete type 'Widget::Impl'`.

Viết `Widget::~Widget() = default;` trong `.cpp`, **sau** định nghĩa `Impl`, là chuyển việc sinh code về nơi `Impl` đã đầy đủ. Move constructor và phép gán move cũng cần như vậy, vì chúng cũng có thể phải hủy một `Impl`.

**Pimpl và ABI.** Khi bạn phát hành thư viện dạng `.so` hoặc `.dll`, chương trình của khách đã **biên dịch sẵn** kích thước class của bạn. Thêm một biến là lệch hết. Với Pimpl, kích thước luôn là một con trỏ, nên thay file thư viện mới vào mà khách không cần biên dịch lại.

### Khi nào dùng

| | Pimpl | Giao diện ảo thuần | Module C++20 |
|---|---|---|---|
| Giấu phần bên trong | có | có | có |
| Cách tạo object | constructor bình thường | qua hàm factory | constructor bình thường |
| Thêm dữ liệu mà không vỡ ABI | được | được | không tự có |
| Chi phí | heap và một con trỏ | heap và lời gọi ảo | không |

- Nên dùng: thư viện phát hành cho người khác; class được `#include` ở hàng trăm nơi; class kéo theo header rất nặng.
- Không nên: class nhỏ tạo ra hàng triệu lần, như điểm ảnh hay tọa độ. Mỗi object một lần cấp phát heap là quá đắt.

### Lỗi hay gặp

**Đổi sang `shared_ptr` để copy cho dễ.** `unique_ptr` làm class chỉ move được. Đổi thành `shared_ptr` thì copy được, nhưng hai object **dùng chung** một `Impl`:

```cpp bad run
#include <iostream>
#include <memory>
#include <string>

class Profile {
    struct Impl { std::string name; };
    std::shared_ptr<Impl> p_ = std::make_shared<Impl>();
public:
    void rename(std::string n) { p_->name = std::move(n); }
    const std::string& name() const { return p_->name; }
};

int main() {
    Profile a;
    a.rename("Ann");
    Profile b = a;                                // tưởng là bản sao
    b.rename("Bob");
    std::cout << a.name() << "\n";                // a cũng bị đổi
}
```
```output
Bob
```

Giữ `unique_ptr`, và viết copy constructor tạo `Impl` mới: `p_(std::make_unique<Impl>(*o.p_))`.

**Dùng object đã bị move.** Sau `Widget b = std::move(a);`, `a.p_` là `nullptr`. Gọi `a.click()` là crash. Với class khác, object đã move thường vẫn dùng được, nên người dùng dễ bất ngờ. Ghi rõ trong tài liệu, hoặc thêm `assert(p_)`.

**Mất `const`.** Trong hàm `const`, `p_` là con trỏ hằng, nhưng **thứ nó trỏ tới** thì không. Bạn sửa được `p_->clicks` trong hàm `const` mà compiler không nói gì. Phải tự giữ kỷ luật.

## 3. Type erasure

### Là gì

**Type erasure** (xóa kiểu) là giấu kiểu thật đằng sau một class thường, để nhiều kiểu **không họ hàng** dùng chung được một chỗ.

Bạn đã dùng nó rồi: `std::function<void()>` chứa được con trỏ hàm, lambda, hay object có `operator()`. Ba thứ đó không có class cha chung nào cả. `std::any` và deleter của `shared_ptr` cũng vậy.

```diagram type-erasure
1. `Circle` và `Label` không kế thừa gì chung, nên không để vào một `vector` được.
2. `Drawable` nhận một `Circle`. Compiler sinh ra class `Model<Circle>` bọc quanh nó.
3. Nhận một `Label` thì sinh ra `Model<Label>`. Cả hai cùng cài một giao diện ẩn tên là `Concept`.
4. Bên ngoài chỉ thấy một kiểu `Drawable`, để chung vector thoải mái.
```

### Cách dùng

Có ba lớp: **vỏ** (`Drawable`), **giao diện ẩn** (`Concept`), và **bộ nối** sinh tự động cho từng kiểu (`Model<T>`).

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

class Drawable {  // vỏ: một class thường
    struct Concept {                                          // giao diện ẩn
        virtual ~Concept() = default;
        virtual void draw() const = 0;
        virtual std::unique_ptr<Concept> clone() const = 0;
    };
    template <class T> struct Model : Concept {  // sinh ra cho từng kiểu T
        T value;
        explicit Model(T v) : value(std::move(v)) {}
        void draw() const override { value.draw(); }
        std::unique_ptr<Concept> clone() const override { return std::make_unique<Model>(value); }
    };
    std::unique_ptr<Concept> self_;
public:
    template <class T> Drawable(T v) : self_(std::make_unique<Model<T>>(std::move(v))) {}
    Drawable(const Drawable& o) : self_(o.self_->clone()) {}
    Drawable(Drawable&&) noexcept = default;
    void draw() const { self_->draw(); }
};

// không kế thừa gì
struct Circle { void draw() const { std::cout << "circle\n"; } };
struct Label { std::string s; void draw() const { std::cout << s << "\n"; } };

int main() {
    std::vector<Drawable> page;
    page.push_back(Circle{});
    page.push_back(Label{"hello"});
    std::vector<Drawable> copy = page;  // copy như một giá trị
    for (const auto& d : copy) d.draw();
}
```
```output
circle
hello
```

Đi theo dòng `page.push_back(Circle{})`:

1. `push_back` cần một `Drawable`, mà bạn đưa một `Circle`. Constructor template nhận nó với `T = Circle`.
2. Constructor tạo `Model<Circle>` trên heap, cất `Circle` vào trong.
3. Từ đây, con trỏ chỉ còn kiểu `Concept*`. Chữ "Circle" đã **bị xóa** khỏi kiểu bên ngoài, chỉ còn nằm trong vtable.
4. `d.draw()` gọi ảo qua `Concept`, tới `Model<Circle>::draw`, rồi tới `Circle::draw`.

`Circle` chỉ cần **có hàm `draw()`**. Nó không cần biết `Drawable` tồn tại. Vì vậy cách này dùng được với cả những kiểu bạn không sửa được.

### Bên dưới

- Vẫn có hàm ảo và heap, chỉ là được **giấu bên trong**. Đây không phải cách để chạy nhanh hơn hàm ảo.
- `std::function` và `std::any` tối ưu thêm: thứ đủ nhỏ thì để thẳng trong object, khỏi cấp phát heap (*small buffer optimization*). Trên GCC, `std::function` chứa sẵn được 16 byte.
- `clone()` cần có vì từ `Concept*` không biết phải copy kiểu gì. Chỉ `Model<T>` biết.

### Khi nào dùng

| | Hàm ảo | Type erasure | `variant` |
|---|---|---|---|
| Kiểu phải kế thừa | có | **không** | không |
| Tập kiểu | mở | mở | đóng, biết trước |
| Để vào `vector` | qua `unique_ptr` | thẳng, như giá trị | thẳng, như giá trị |
| Copy | phải tự viết `clone` | bình thường | bình thường |
| Công viết | ít | nhiều | ít |

Chỉ cần **một** hàm? Dùng `std::function`, đừng tự viết. Cần nhiều hàm, và không muốn ép người dùng kế thừa: tự viết type erasure.

### Lỗi hay gặp

**Constructor template nuốt mất copy constructor.**

```cpp bad
template <class T> Drawable(T&& v);               // nhận mọi thứ, kể cả Drawable
Drawable(const Drawable&);

Drawable a = Circle{};
Drawable b = a;  // a không const: bản template khớp hơn
```

Copy một object **không const** thì `T&&` khớp chính xác hơn `const Drawable&`. Thế là nó bọc `Drawable` vào trong `Drawable`, thay vì copy, và có thể đệ quy vô hạn. Nhận theo giá trị `T v` như mẫu trên, hoặc chặn bằng `requires (!std::same_as<std::remove_cvref_t<T>, Drawable>)`.

**Lấy ra sai kiểu.** Với `std::any`, `std::any_cast<int>(a)` ném `std::bad_any_cast` nếu bên trong là `long`. Không có chuyển kiểu ngầm nào cả. Nếu bạn liên tục phải hỏi "bên trong là gì", hãy dùng `variant`.

**Dùng khi không cần.** Mọi kiểu đều do bạn viết và đều kế thừa được, thì một class cha với hàm ảo ngắn hơn và ai cũng đọc được.

## 4. CRTP

### Là gì

**CRTP** (*curiously recurring template pattern*, mẫu template lặp lại kỳ lạ) là class con kế thừa một template, và truyền **chính nó** làm tham số:

```cpp
struct Version : Comparable<Version> { /*...*/ };
```

Nhờ vậy class cha biết class con là kiểu gì **ngay lúc biên dịch**, và gọi được hàm của class con mà không cần hàm ảo. Mục đích chính: viết một đoạn code ở cha, **mọi class con đều có**.

### Cách dùng

Bạn chỉ viết phép `<`. Class cha tặng thêm `>`, `<=` và `>=`:

```cpp run
#include <iostream>

template <class Derived> struct Comparable {
    friend bool operator>(const Derived& a, const Derived& b) { return b < a; }
    friend bool operator<=(const Derived& a, const Derived& b) { return !(b < a); }
    friend bool operator>=(const Derived& a, const Derived& b) { return !(a < b); }
};

struct Version : Comparable<Version> {
    int n;
    explicit Version(int x) : n(x) {}
    friend bool operator<(const Version& a, const Version& b) { return a.n < b.n; }
};
struct Price : Comparable<Price> {                // dùng lại y nguyên
    double v;
    explicit Price(double x) : v(x) {}
    friend bool operator<(const Price& a, const Price& b) { return a.v < b.v; }
};

int main() {
    std::cout << (Version(2) > Version(1)) << (Price(5) >= Price(9)) << "\n";
    // class cha không tốn byte nào
    std::cout << (sizeof(Version) == sizeof(int)) << "\n";
}
```
```output
10
1
```

Class cha cũng gọi được **vào** class con bằng `static_cast`:

```cpp run
#include <iostream>
#include <string>

template <class Derived> struct Greeter {
    void greet() const {
        // an toàn: *this chắc chắn là Derived
        const auto& me = static_cast<const Derived&>(*this);
        std::cout << "Hello, " << me.name() << "\n";
    }
};
struct Cat : Greeter<Cat> { std::string name() const { return "cat"; } };
struct Robot : Greeter<Robot> { std::string name() const { return "robot"; } };

int main() {
    Cat().greet();
    Robot().greet();
}
```
```output
Hello, cat
Hello, robot
```

Trông như đa hình, nhưng `name()` không phải hàm ảo. Compiler biết chính xác phải gọi hàm nào, và thường chèn thẳng nó vào.

### Bên dưới

**Sao `Version` chưa viết xong mà đã truyền vào `Comparable<Version>` được?** Vì compiler chia làm hai lúc:

1. Khi gặp `: Comparable<Version>`, nó chỉ cần **khung** của class cha. Trong khung đó không có thành viên nào kiểu `Derived`, nên không cần biết `Version` gồm gì.
2. **Thân hàm** `greet` chỉ được sinh ra khi có người gọi. Lúc đó `Cat` đã đầy đủ.

Vì vậy viết `Derived member_;` trong class cha CRTP là không biên dịch được.

`Greeter<Cat>` và `Greeter<Robot>` là **hai class cha khác nhau**. Không có con trỏ nào trỏ được tới cả hai, nên không để chung vào một `vector`.

**C++23 có cách ngắn hơn**, tên là *deducing this*: hàm của class cha tự nhận ra kiểu thật của object, không cần tham số template ở class.

```cpp
struct Greeter {
    void greet(this const auto& self) { std::cout << "Hello, " << self.name() << "\n"; }
};
struct Cat : Greeter { std::string name() const { return "cat"; } };
```

Riêng việc so sánh thì từ C++20 chỉ cần một dòng `auto operator<=>(const Version&) const = default;`.

### Khi nào dùng

- Nhiều class cần **cùng một đoạn code**, và đoạn đó cần gọi hàm của class con.
- Trong chuẩn có `std::enable_shared_from_this<T>`: class kế thừa nó thì lấy được `shared_ptr` tới chính mình.
- Không cần để chung các kiểu vào một danh sách. Nếu cần, dùng hàm ảo ([so sánh đa hình tĩnh và động](#/vi/l/static-dynamic-poly)).

### Lỗi hay gặp

**Truyền nhầm class.**

```cpp bad
struct Cat : Greeter<Cat> { /*...*/ };
struct Dog : Greeter<Cat> { /*...*/ };            // chép dán quên sửa
```

`static_cast` ép một `Dog` thành `Cat`: hành vi không xác định, mà vẫn biên dịch được. Cách chặn: để constructor của `Greeter` là `private` và viết `friend Derived;`. Khi đó `Dog` không phải bạn của `Greeter<Cat>` nên không tạo được object.

**Quên viết hàm mà class cha cần, và nhận lại một lỗi dài.** `Cat` thiếu `name()` thì lỗi báo ở **trong** `Greeter`, không phải ở `Cat`. Với C++20, thêm `static_assert` hoặc concept vào `greet` để thông báo dễ hiểu.

**Đặt tên hàm trùng nhau rồi gọi vòng.** Class cha có `draw()` gọi `me.draw()`, còn class con quên viết `draw()`. Thế là nó gọi lại chính nó, đệ quy tới tràn stack. Đặt hai tên khác nhau, như `draw()` và `drawImpl()`.

## 5. Policy

### Là gì

**Policy** (chính sách) là một class nhỏ quyết định **một** khía cạnh hành vi, được đưa vào class lớn qua **tham số template**. Nó là [Strategy](#/vi/l/strategy-state-visitor) nhưng chọn lúc biên dịch.

Bạn dùng nó mỗi ngày mà có thể không để ý:

- `std::vector<T, Allocator>`: chính sách cấp phát.
- `std::unique_ptr<T, Deleter>`: chính sách xóa.
- `std::map<K, V, Compare>`: chính sách so sánh.

### Cách dùng

Một bộ đếm, người dùng chọn có khóa hay không:

```cpp run
#include <iostream>
#include <mutex>

struct NoLock {                                   // chính sách rỗng: không làm gì
    void lock() {}
    void unlock() {}
};

template <class Lock = NoLock>
class Counter {
public:
    void add() {
        std::lock_guard guard(lock_);  // NoLock thì dòng này biến mất khi tối ưu
        ++n_;
    }
    int value() const { return n_; }
private:
    int n_ = 0;
    [[no_unique_address]] Lock lock_;             // class rỗng không chiếm chỗ
};

int main() {
    Counter<> fast;                               // chỉ một thread
    Counter<std::mutex> safe;                     // nhiều thread
    fast.add();
    safe.add();
    std::cout << fast.value() + safe.value() << "\n";
    std::cout << (sizeof(fast) == sizeof(int)) << (sizeof(safe) > sizeof(int)) << "\n";
}
```
```output
2
11
```

Bản một thread **không trả giá gì** cho khả năng có khóa: không tốn byte nào, không tốn lệnh nào. Đó là tinh thần của C++: không dùng thì không phải trả.

### Bên dưới

**Class rỗng vì sao không tốn chỗ?** Bình thường object nào cũng phải có ít nhất 1 byte, để hai object khác nhau có hai địa chỉ khác nhau. Thành viên `NoLock` 1 byte cộng phần căn lề sẽ làm `Counter` to gấp đôi. Có hai cách tránh:

- `[[no_unique_address]]` (C++20): cho phép thành viên rỗng nằm chồng lên chỗ khác.
- Kế thừa từ policy rỗng: class cha rỗng không chiếm chỗ (*empty base optimization*). Thư viện cũ dùng cách này.

Đây cũng là lý do `unique_ptr` với deleter là lambda không capture vẫn chỉ 8 byte, còn với deleter là **con trỏ hàm** thì thành 16 byte: con trỏ hàm là dữ liệu thật, phải lưu.

### Khi nào dùng

| | Policy | Strategy bằng `std::function` |
|---|---|---|
| Chọn lúc | biên dịch | chạy |
| Chi phí | thường không | lời gọi gián tiếp |
| Đổi được sau khi tạo | không | có |
| Kiểu | `Counter<A>` khác `Counter<B>` | vẫn là một kiểu |
| Lỗi biên dịch | dài, khó đọc | ngắn |

Policy hợp với **thư viện dùng chung**, nơi mỗi người cần một kiểu tối ưu khác nhau. Code ứng dụng bình thường hiếm khi cần tự viết.

### Lỗi hay gặp

**Hàm chỉ nhận đúng một tổ hợp.** `void print(Counter<>& c)` không nhận `Counter<std::mutex>`, vì đó là kiểu khác hẳn. Hoặc viết hàm thành template, hoặc đừng để policy lộ ra ở giao diện chung.

**Quá nhiều policy.** `Cache<K, V, Lock, Evict, Alloc, Log>`: sáu tham số thì không ai nhớ thứ tự, và mỗi tổ hợp sinh ra một bản code riêng, làm file chạy phình to (*code bloat*). Giữ dưới ba, và cho giá trị mặc định.

**`shared_ptr` khác `unique_ptr` ở điểm này.** Kiểu của `shared_ptr` không có deleter: nó giấu deleter bằng **type erasure** trong control block. Đổi lại tốn thêm bộ nhớ và một lời gọi gián tiếp, nhưng hai `shared_ptr<File>` có deleter khác nhau vẫn gán cho nhau được. Interviewer rất thích so sánh hai lựa chọn này.

## 6. Kết hợp và so sánh

### Năm idiom cạnh nhau

| Idiom | Nỗi khó chịu nó giải quyết | Cái giá |
|---|---|---|
| **Scope guard** | quên dọn dẹp khi thoát sớm | gần như không |
| **Pimpl** | sửa private là cả dự án biên dịch lại | heap, một lần theo con trỏ |
| **Type erasure** | muốn chung chỗ mà không họ hàng | heap, lời gọi ảo giấu bên trong |
| **CRTP** | chép cùng đoạn code vào nhiều class | mỗi class con một bản code, khó đọc |
| **Policy** | tùy biến mà không tốn gì lúc chạy | code ở header, nhiều kiểu khác nhau |

### Ảo ở mức thô, template ở mức mịn

Đây là câu trả lời mẫu cho mọi đề "thiết kế hệ thống vừa mở rộng được vừa nhanh". Ví dụ các bộ lọc ảnh:

```cpp run
#include <functional>
#include <iostream>
#include <vector>

// type erasure: một lời gọi cho CẢ ảnh
using Filter = std::function<void(std::vector<int>&)>;

template <class F> Filter eachPixel(F f) {  // template: chèn thẳng f vào vòng lặp
    return [f](std::vector<int>& image) {
        for (int& p : image) p = f(p);
    };
}

int main() {
    std::vector<Filter> chain;                            // thêm bớt lúc chạy
    chain.push_back(eachPixel([](int p) { return p + 10; }));
    chain.push_back(eachPixel([](int p) { return 255 - p; }));

    std::vector<int> image{0, 100, 200};
    for (const Filter& f : chain) f(image);
    for (int p : image) std::cout << p << " ";
    std::cout << "\n";
}
```
```output
245 145 45
```

- Danh sách `chain` ghép được khi đang chạy, nhờ `std::function`.
- Lời gọi gián tiếp chỉ xảy ra **một lần cho mỗi bộ lọc**. Ảnh có 10 triệu điểm thì hai bộ lọc vẫn chỉ là hai lời gọi gián tiếp.
- Trong vòng lặp từng điểm, `f` là kiểu cụ thể nên được chèn thẳng vào và có thể vector hóa.

### Phát hành thư viện mà không làm hỏng chương trình của khách

Chương trình của khách đã biên dịch sẵn ba thứ về class của bạn: **kích thước**, **vị trí từng thành viên**, và **thứ tự các ô trong vtable**.

| Thay đổi trong bản mới | Có làm hỏng không |
|---|---|
| thêm hàm **không ảo** | không |
| sửa thân hàm trong `.cpp` | không |
| thêm dữ liệu vào `Impl` | không |
| thêm thành viên vào class công khai | **hỏng**: kích thước đổi |
| thêm hoặc đổi thứ tự hàm ảo | **hỏng**: các ô vtable bị lệch |
| đổi kiểu tham số của hàm | **hỏng**: tên sau *mangling* khác đi, không tìm thấy hàm |
| sửa thân hàm `inline` trong header | nguy hiểm: khách vẫn chạy bản cũ |

### Chọn nhanh

1. Việc phải làm khi thoát khối? **Scope guard**, xem chuẩn có sẵn chưa.
2. Header nặng, hoặc phải giữ ABI? **Pimpl**.
3. Nhiều kiểu không họ hàng, một danh sách? **`std::function`** nếu một hàm, **type erasure** nếu nhiều.
4. Cùng đoạn code cho nhiều class, biết lúc biên dịch? **CRTP**, hoặc *deducing this* từ C++23.
5. Thư viện cho nhiều người, mỗi người một nhu cầu? **Policy**.

## 7. Câu hỏi phỏng vấn

### [ci-raii-guard] [fresher] Scope guard là gì? Khi nào cần tự viết?
@short
Là một object mà destructor làm việc dọn dẹp, nên việc đó chắc chắn chạy khi ra khỏi khối, dù return sớm hay có exception. Chuẩn đã có lock_guard cho mutex và unique_ptr cho bộ nhớ. Em tự viết khi cần khôi phục một giá trị hoặc hoàn tác một bước mà không có class sẵn.
@detail
Bản có `dismiss()`: gọi khi mọi thứ thành công để không hoàn tác nữa, ví dụ `rollback` của transaction.
@follow Vì sao phải đặt tên cho object guard? :: `ScopeGuard{f};` là object tạm, bị hủy ngay ở cuối câu lệnh nên dọn dẹp chạy quá sớm. Thêm `[[nodiscard]]` để compiler cảnh báo.
@trap Viết phần dọn dẹp trước từng câu return.
@key
- destructor dọn dẹp
- return sớm và exception
- dismiss
- phải đặt tên

### [ci-pimpl-what] [fresher] Pimpl là gì? Được lợi gì?
@short
Là giấu toàn bộ dữ liệu private vào một struct Impl định nghĩa trong file cpp, còn header chỉ giữ một con trỏ. Lợi thứ nhất là sửa phần bên trong thì nơi dùng không phải biên dịch lại. Lợi thứ hai là header không kéo theo header của thư viện khác. Giá phải trả là một lần cấp phát heap và một lần đi theo con trỏ.
@detail
Với thư viện dạng .so hoặc .dll còn một lợi ích nữa: giữ **ABI** ổn định, thêm dữ liệu mà chương trình cũ không phải build lại.
@follow Hàm private có cần đưa vào Impl không? :: Nên. Khai báo hàm private trong header cũng buộc nơi dùng biên dịch lại khi đổi chữ ký.
@trap Nói Pimpl làm chương trình chạy nhanh hơn.
@key
- giấu dữ liệu trong cpp
- ít biên dịch lại
- ổn định ABI
- giá: heap, con trỏ

### [ci-pimpl-dtor] [junior] Vì sao Pimpl với unique_ptr phải định nghĩa destructor trong file cpp?
@short
Vì unique_ptr cần biết kiểu đầy đủ để delete. Nếu không khai báo destructor, compiler tự sinh nó ở nơi dùng header, mà ở đó Impl mới chỉ được khai báo, nên báo lỗi kiểu chưa đầy đủ. Em khai báo destructor trong header rồi viết = default trong cpp, sau khi định nghĩa Impl. Move constructor và phép gán move cũng làm như vậy.
@detail
Khai báo destructor làm mất move tự sinh, nên phải khai báo lại hai hàm move.

`shared_ptr<Impl>` không gặp lỗi này vì deleter được lưu lúc tạo, nhưng khi copy thì hai object dùng chung dữ liệu.
@follow Move constructor vì sao cũng cần kiểu đầy đủ? :: Vì nếu constructor ném exception giữa chừng thì phải hủy các thành viên đã tạo, nên compiler vẫn sinh code hủy unique_ptr.
@trap Sửa bằng cách chuyển sang con trỏ thô.
@key
- kiểu chưa đầy đủ
- = default trong cpp
- khai báo lại move
- shared_ptr khác ở đâu

### [ci-crtp] [junior] CRTP là gì? Dùng làm gì?
@short
Là class con kế thừa một template nhận chính class con làm tham số. Nhờ đó class cha biết kiểu thật và gọi hàm của class con bằng static_cast, không cần hàm ảo. Em dùng để cho nhiều class dùng chung một đoạn code, như tự sinh các phép so sánh, đếm số object của từng class, hoặc cài clone một lần.
@detail
Khác với hàm ảo: `Base<A>` và `Base<B>` là hai kiểu không liên quan, nên không để chung trong một vector được.

Mỗi class con có một bản class cha riêng, nên biến `static` trong đó cũng riêng. Đếm object theo class dựa vào điểm này.
@follow C++23 thay CRTP bằng gì? :: *Deducing this*: `template <class Self> void f(this Self&& self)`. Class cha nhận được kiểu thật của object mà không cần tham số template ở class.
@trap Nói CRTP thay thế hoàn toàn hàm ảo.
@key
- truyền chính mình vào class cha
- static_cast, không gọi ảo
- dùng chung code
- không để chung vector

### [ci-type-erasure] [middle] Type erasure là gì? std::function hoạt động thế nào?
@short
Là giấu kiểu thật sau một giao diện chung mà không bắt kiểu đó kế thừa gì. Bên trong có một class ảo trừu tượng và một template cài nó cho từng kiểu; bên ngoài là một class thường cư xử như giá trị. std::function làm đúng như vậy với phép gọi hàm. Lambda nhỏ được lưu ngay trong nó, còn lambda lớn thì cấp phát heap.
@detail
Nhiều thư viện không dùng hàm ảo mà lưu con trỏ hàm, tránh một lần đi qua vtable. libstdc++ giữ một con trỏ để gọi và một con trỏ để copy hoặc hủy.

Cùng ý tưởng: `std::any`, deleter của `shared_ptr`, `std::move_only_function`.
@follow Vì sao std::function yêu cầu kiểu copy được? :: Vì bản thân nó copy được, nên phải copy được thứ bên trong. Lambda capture `unique_ptr` thì không đưa vào được; C++23 có `std::move_only_function`.
@trap Nhầm với việc dùng `void*` rồi ép kiểu.
@key
- không cần kế thừa
- giao diện ẩn và template
- cư xử như giá trị
- buffer nhỏ, heap

### [ci-policy] [middle] Policy-based design là gì? So với Strategy?
@short
Là chọn hành vi bằng tham số template, mỗi hành vi là một class nhỏ, ví dụ cách khóa hoặc cách cấp phát. Giống Strategy nhưng quyết định lúc biên dịch, nên inline được và không tốn bộ nhớ nếu policy rỗng. Đổi lại không thay được lúc chạy, và mỗi tổ hợp là một kiểu khác nhau, làm code sinh ra nhiều hơn.
@detail
```cpp
struct NoLock { void lock() {} void unlock() {} };
template <class T, class Mutex = NoLock> class Queue;   // Queue<int> hoặc Queue<int, std::mutex>
```

Dùng `concept` để ràng buộc policy, nếu không lỗi biên dịch sẽ rất dài.
@follow Vì sao shared_ptr không có Deleter trong kiểu như unique_ptr? :: `shared_ptr` giấu deleter bằng type erasure trong control block. Kiểu gọn hơn và gán cho nhau được, đổi lại tốn bộ nhớ và một lời gọi gián tiếp.
@trap Đưa mọi lựa chọn thành template.
@key
- tham số template
- lúc biên dịch
- policy rỗng không tốn chỗ
- mỗi tổ hợp một kiểu

### [ci-abi] [senior] Bạn phát hành thư viện C++ dạng .so. Làm sao thêm tính năng mà không làm hỏng chương trình cũ?
@short
Chương trình cũ đã biên dịch sẵn kích thước object, vị trí từng thành viên và thứ tự các ô trong vtable. Nên em không được thêm thành viên vào class đã công khai, không thêm hoặc đổi thứ tự hàm ảo, không đổi chữ ký hàm. Em dùng Pimpl để dữ liệu nằm sau con trỏ, thêm hàm mới là hàm không ảo, và tăng phiên bản khi buộc phải phá.
@detail
Hàm inline trong header cũng là một phần của ABI: bản cũ đã nằm sẵn trong chương trình của người dùng.

Kiểu của STL ở giao diện công khai cũng rủi ro: `std::string` có hai ABI trong libstdc++ (`_GLIBCXX_USE_CXX11_ABI`). An toàn nhất ở ranh giới là API kiểu C với handle.

Công cụ: `abidiff` so hai bản .so, và *symbol versioning* cho phép giữ cả hàm cũ và mới.
@follow Thêm một hàm ảo vào cuối class có an toàn không? :: Chỉ khi không ai kế thừa class đó. Nếu người dùng có class con với hàm ảo riêng thì các ô trong vtable bị lệch.
@trap Chỉ nghĩ tới việc code còn biên dịch được, tức là API.
@key
- kích thước, vị trí, vtable
- Pimpl
- không thêm hàm ảo
- inline là một phần của ABI

### [ci-choose] [senior] Thiết kế hệ thống plugin xử lý ảnh. Bạn chọn kỹ thuật nào ở đâu?
@short
Ở ranh giới nạp plugin em dùng giao diện ảo thuần cùng hàm tạo và hàm hủy kiểu C, vì plugin là file riêng, có thể build bằng bản compiler khác. Bên trong chương trình em bọc lại bằng type erasure để dùng như giá trị. Trong vòng lặp từng điểm ảnh em dùng template hoặc policy để inline. Nguyên tắc chung là ảo ở mức thô, template ở mức mịn.
@detail
Mỗi lời gọi ảo nên nhận **cả ảnh hoặc cả một ô lớn**, không phải từng điểm ảnh.

Object phải được hủy trong đúng module đã tạo nó, nên plugin xuất cả `create` và `destroy`, còn chương trình giữ bằng `unique_ptr` với deleter gọi `destroy`. Không gỡ thư viện khi object của nó còn sống.
@follow Kiểm tra plugin tương thích thế nào? :: Plugin xuất một hàm trả về số phiên bản của giao diện. Chương trình kiểm tra trước khi gọi bất cứ gì khác.
@trap Dùng một kỹ thuật cho mọi tầng.
@key
- giao diện ảo ở ranh giới
- template trong vòng lặp nóng
- create và destroy cùng module
- phiên bản giao diện

## 8. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Pimpl: giảm biên dịch lại và giữ ABI. Destructor `= default` trong .cpp.
2. Type erasure: giao diện ảo giấu bên trong, ngoài là giá trị. `std::function` là ví dụ.
3. CRTP: dùng chung code không tốn gọi ảo, nhưng không để chung vector được.
4. Policy: Strategy lúc biên dịch.
5. Ảo ở ranh giới thô, template ở vòng lặp nóng.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| Pimpl | PIM-pồ | We use Pimpl to keep the ABI stable. |
| type erasure | i-RÂY-dờ | std::function is a classic example of type erasure. |
| incomplete type | in-cầm-PLÍT | unique_ptr can't delete an incomplete type. |
| compile-time | cầm-PAI taim | CRTP gives you compile-time polymorphism. |
| boundary | BAO-đờ-ri | Virtual calls are fine at a coarse boundary. |

**Đọc thêm:** [cppreference: PImpl](https://en.cppreference.com/w/cpp/language/pimpl) · [cppreference: CRTP](https://en.cppreference.com/w/cpp/language/crtp) · [Core Guidelines: I.27 Pimpl](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Ri-pimpl)
