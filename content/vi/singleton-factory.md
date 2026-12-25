# Singleton, Factory, Builder, Prototype
@hook Bốn pattern này đều nói về việc **tạo object**. Mỗi cái giải quyết một rắc rối khác nhau khi tạo.

## Tổng quan

Bình thường bạn tạo object bằng cách gọi constructor: `Circle c(5);`. Cách đó tốt trong đa số trường hợp. Pattern chỉ cần khi bạn gặp một trong bốn rắc rối sau:

```map
Singleton :: Cả chương trình chỉ được có một object.
Factory :: Tới lúc chạy mới biết cần tạo loại nào.
Builder :: Quá nhiều tham số, dễ truyền nhầm.
Prototype :: Cần copy object mà không biết kiểu thật.
```

Bốn hình ảnh để nhớ:

- **Singleton**: con dấu của công ty. Chỉ có một cái, ai cần cũng phải dùng đúng cái đó.
- **Factory**: quầy bán nước. Bạn gọi tên món, người trong quầy lo pha. Bạn không cần biết công thức.
- **Builder**: phiếu đặt bánh sinh nhật. Điền từng mục có tên, cuối cùng nhân viên xem lại rồi mới làm.
- **Prototype**: máy photo chìa khóa. Không cần biết ổ khóa loại gì, đưa chìa mẫu là có chìa giống hệt.

Học từng cái một. Với mỗi pattern, hãy nhớ **rắc rối** trước, cách viết sau.

## 1. Singleton

### Là gì

**Rắc rối:** có những thứ chỉ nên tồn tại một bản, như logger, và nhiều nơi cần dùng.

**Cách giải:** class tự giữ object duy nhất của mình và cho lấy ra qua một hàm `static`. Constructor để `private` nên không ai tạo thêm được.

### Cách dùng

```cpp run
#include <iostream>

class Logger {
public:
    static Logger& instance() {
        static Logger one;                     // tạo ở lần gọi đầu tiên
        return one;
    }
    void write(const char* s) { std::cout << ++count_ << ": " << s << "\n"; }

    Logger(const Logger&) = delete;            // cấm tạo bản thứ hai
    Logger& operator=(const Logger&) = delete;
private:
    Logger() = default;
    int count_ = 0;
};

int main() {
    Logger::instance().write("start");
    Logger::instance().write("done");          // vẫn là object cũ
}
```
```output
1: start
2: done
```

Từng phần có lý do của nó:

- `static Logger one;` nằm **trong hàm**, nên chỉ được tạo ở lần gọi đầu tiên, và chỉ một lần.
- Trả về **tham chiếu**, không trả con trỏ: người gọi không phải nghĩ tới `nullptr` hay `delete`.
- Constructor `private` và copy bị `= delete`: viết `Logger x;` hay `auto x = Logger::instance();` đều không biên dịch được. Quên dòng `= delete` thì câu thứ hai âm thầm tạo ra logger thứ hai.
- Số đếm chạy tiếp `1`, `2`: hai lời gọi dùng cùng một object.

Đây là kiểu **Meyers**, cách viết chuẩn từ C++11.

### Bên dưới

```diagram singleton-first
1. Trước lần gọi đầu, chỉ có một **cờ** bằng 0. Object chưa được tạo.
2. Lần gọi đầu: cờ bằng 0 nên chạy constructor. Thread khác tới cùng lúc phải chờ.
3. Các lần sau: cờ bằng 1, trả về luôn. Chỉ tốn một lần đọc cờ.
```

Compiler tự sinh cái cờ này. Vì vậy biến `static` cục bộ an toàn khi nhiều thread cùng gọi lần đầu.

Chú ý: chỉ việc **tạo** là an toàn. Hai thread cùng gọi `write` thì `++count_` vẫn là [data race](#/vi/l/race-mutex). Muốn dùng từ nhiều thread, `Logger` phải có mutex bên trong.

### Khi nào dùng

Rất ít: logger, hoặc thứ gắn với phần cứng duy nhất. Nếu chỉ "tiện vì gọi được ở mọi nơi" thì **đừng dùng**: đó là biến toàn cục trá hình, khó thay khi test. Hãy tạo một object trong `main` rồi truyền xuống:

```cpp good run
#include <iostream>
#include <string>
#include <vector>

struct Logger {  // class bình thường, không phải singleton
    std::vector<std::string> lines;
    void write(const std::string& s) { lines.push_back(s); }
};
class Order {
public:
    // nhìn constructor là biết cần Logger
    explicit Order(Logger& log) : log_(log) {}
    void pay() { log_.write("paid"); }
private:
    Logger& log_;
};

int main() {
    Logger log;  // vẫn chỉ có một, vì main chỉ tạo một
    Order(log).pay();
    // test kiểm tra được ngay
    std::cout << log.lines.size() << " " << log.lines[0] << "\n";
}
```
```output
1 paid
```

Với singleton, `Order` gọi `Logger::instance()` ở đâu đó trong thân hàm. Nhìn từ ngoài không biết, test này chạy xong còn để lại dữ liệu cho test sau, và không thay được bằng logger giả. Đây là chữ D trong [SOLID](#/vi/l/solid-patterns).

### Lỗi hay gặp

**Tự viết khóa hai lần kiểm tra:**

```cpp bad
static Logger* p = nullptr;
Logger* get() {
    if (!p) {                          // đọc không đồng bộ: data race
        std::lock_guard g(m);
        if (!p) p = new Logger();
    }
    return p;
}
```

Sai vì `p` không phải `atomic`. Thread khác có thể thấy `p` khác null **trước khi** constructor ghi xong dữ liệu, rồi dùng một object dở dang ([bài atomic](#/vi/l/atomics-memory-order)). Dùng `static` cục bộ là đủ.

**Dùng singleton khác trong destructor.** Các object `static` bị hủy theo thứ tự ngược với lúc tạo xong, nên cái bạn cần có thể đã chết. Cách tránh: gọi `Logger::instance()` ngay trong constructor của class cần nó. Logger được tạo xong trước thì sẽ bị hủy sau.

## 2. Factory

### Là gì

**Rắc rối:** tới lúc chạy mới biết cần loại nào, ví dụ đọc `"circle"` từ file. Nếu mọi nơi đều viết `if (kind == "circle") …` thì thêm một loại là phải sửa khắp nơi.

**Cách giải:** gom việc tạo vào **một hàm**. Nơi gọi đưa tên và nhận về con trỏ tới class cha.

### Cách dùng

```cpp run
#include <iostream>
#include <memory>
#include <string>

struct Shape {
    virtual ~Shape() = default;  // bắt buộc, vì xóa qua con trỏ cha
    virtual double area() const = 0;
};
struct Circle : Shape { double area() const override { return 3.14; } };
struct Square : Shape { double area() const override { return 1; } };

std::unique_ptr<Shape> makeShape(const std::string& kind) {    // đây là factory
    if (kind == "circle") return std::make_unique<Circle>();
    if (kind == "square") return std::make_unique<Square>();
    return nullptr;                                    // không có loại này
}

int main() {
    auto s = makeShape("circle");  // không nhắc tới class Circle
    if (s) std::cout << s->area() << "\n";
}
```
```output
3.14
```

- `main` chỉ biết `Shape`. Hai class `Circle` và `Square` có thể nằm trong file khác, và `main` không cần include.
- Tên không có trong danh sách thì nhận `nullptr`, nên phải kiểm tra `if (s)`. Nếu tên sai là lỗi nghiêm trọng (cấu hình hỏng), ném exception kèm tên đó sẽ dễ tìm lỗi hơn.
- Khi thêm `Triangle`, chỉ `makeShape` phải sửa.

### Bên dưới

Hàm trả về `unique_ptr` vì object nằm trên **heap**: kích thước `Circle` và `Square` khác nhau, nơi gọi không biết trước nên không để trên stack được. `unique_ptr` nói rõ: ai nhận thì người đó sở hữu.

### Khi nào dùng

- Loại object chọn theo cấu hình, file, hoặc người dùng.
- Muốn giấu các class cụ thể khỏi nơi dùng.

Khi số loại nhiều hoặc hay thêm, thay chuỗi `if` bằng một `map` từ tên sang hàm tạo, gọi là **registry**:

```diagram factory-registry
1. Nơi gọi chỉ đưa một cái tên, ví dụ đọc từ file cấu hình.
2. Factory tra `map` từ tên sang hàm tạo.
3. Hàm tạo dựng đúng class và trả về `unique_ptr<Shape>`: nơi gọi sở hữu object.
4. Thêm loại mới chỉ là đăng ký thêm một dòng. Factory và nơi gọi không phải sửa.
```

Registry là chữ O trong [SOLID](#/vi/l/solid-patterns): thêm loại mới bằng code mới. Bạn sẽ tự viết một cái ở phần luyện code cuối trang.

### Lỗi hay gặp

**Trả về con trỏ thô.** Nơi gọi không biết có phải `delete` không. Người thì quên, người thì `delete` hai lần.

**Class cha thiếu destructor ảo.** Xóa `Circle` qua `Shape*` là UB. Thường thì phần riêng của `Circle` không được dọn, ví dụ một `std::vector` bên trong bị rò rỉ ([bài vtable](#/vi/l/virtual-vtable)).

**Dùng factory khi đã biết loại.** Viết `makeShape("circle")` trong khi có thể viết `Circle c;` là đổi lỗi biên dịch lấy lỗi lúc chạy: gõ nhầm `"cirle"` thì compiler không biết.

**Tự đăng ký bằng biến toàn cục trong static library.** Không ai gọi tới file đó thì linker bỏ luôn, và loại ấy biến mất. Hãy đăng ký tường minh trong một hàm.

## 3. Builder

### Là gì

**Rắc rối:** `Request("api.dev", 443, true, false, 30)`. Nhìn vào không biết `true` là gì, và rất dễ đảo nhầm.

**Cách giải:** một object phụ nhận từng tham số **theo tên**, rồi `build()` kiểm tra và tạo object thật.

### Cách dùng

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>

struct Request {
    std::string host;
    int timeout;
};

class RequestBuilder {
public:
    // trả *this để gọi nối tiếp
    RequestBuilder& host(std::string h) { host_ = std::move(h); return *this; }
    RequestBuilder& timeout(int s) { timeout_ = s; return *this; }
    Request build() const {
        // kiểm tra ở một chỗ
        if (host_.empty()) throw std::invalid_argument("host is required");
        return {host_, timeout_};
    }
private:
    std::string host_;
    int timeout_ = 30;  // giá trị mặc định
};

int main() {
    Request r = RequestBuilder().host("api.dev").timeout(5).build();
    std::cout << r.host << " " << r.timeout << "\n";
    try {
        RequestBuilder().timeout(5).build();  // quên host
    } catch (const std::invalid_argument& e) {
        std::cout << e.what() << "\n";
    }
}
```
```output
api.dev 5
host is required
```

So với `Request("api.dev", 443, true, false, 30)`, dòng `RequestBuilder().host("api.dev").timeout(5).build()` đọc được như một câu. Và nếu thiếu `host`, bạn biết **ngay tại chỗ tạo**, không phải vài phút sau khi gửi thất bại ở một nơi khác.

`timeout_` có giá trị mặc định 30, nên ai không quan tâm thì không cần nhắc tới.

### Bên dưới

Mỗi hàm trả về `*this` theo **tham chiếu**, nên cả chuỗi lời gọi cùng làm việc trên một builder, không copy lần nào. Builder tạm sống tới hết câu lệnh, đủ lâu để `build()` chạy.

### Khi nào dùng

- Nhiều tham số tùy chọn **và** cần kiểm tra chúng với nhau.
- Chỉ cần đặt tên, không cần kiểm tra: C++20 có sẵn cách gọn hơn, tên là *designated initializers*:

```cpp run
#include <iostream>
#include <string>

struct Request {
    std::string host = "localhost";
    int port = 443;
    int timeout = 30;
};

int main() {
    Request r{.host = "api.dev", .timeout = 5};   // port giữ mặc định
    std::cout << r.host << " " << r.port << " " << r.timeout << "\n";
}
```
```output
api.dev 443 5
```

Các tên phải viết **đúng thứ tự khai báo** trong struct. Trong C++ hiện đại, phần lớn trường hợp chỉ cần tới đây, không cần class Builder.

### Lỗi hay gặp

**Trả về bản copy thay vì tham chiếu.** Chỉ thiếu một dấu `&`:

```cpp bad run
#include <iostream>

class Builder {
public:
    // thiếu &: trả về bản copy
    Builder timeout(int s) { timeout_ = s; return *this; }
    int build() const { return timeout_; }
private:
    int timeout_ = 30;
};

int main() {
    Builder b;
    b.timeout(5).timeout(10);          // 10 được ghi vào bản copy rồi mất
    std::cout << b.build() << "\n";
}
```
```output
5
```

Khi viết liền một dòng tới `build()`, lỗi này không lộ ra. Nó chỉ lộ khi có người tách ra nhiều dòng.

**Để lọt cấu hình sai.** Builder mà `build()` không kiểm tra gì thì chỉ là cách viết dài hơn. Kiểm tra cả **quan hệ** giữa các tham số, ví dụ bật mã hóa thì phải có chứng chỉ.

**Giữ `string_view` tới chuỗi tạm.** Chuỗi chết trước khi `build()` chạy. Hãy nhận `std::string` theo giá trị.

## 4. Prototype

### Là gì

**Rắc rối:** bạn có `Shape* s` và cần một bản copy. Nhưng `s` là `Circle` hay `Square`? Constructor không thể là hàm ảo, nên không tự copy đúng được.

**Cách giải:** nhờ chính object copy mình, qua hàm ảo `clone()`.

### Cách dùng

```cpp run
#include <iostream>
#include <memory>

struct Shape {
    virtual ~Shape() = default;
    virtual std::unique_ptr<Shape> clone() const = 0;
    virtual void print() const = 0;
};
struct Circle : Shape {
    int r;
    explicit Circle(int x) : r(x) {}
    std::unique_ptr<Shape> clone() const override {
        return std::make_unique<Circle>(*this);  // ở đây biết chắc mình là Circle
    }
    void print() const override { std::cout << "circle " << r << "\n"; }
};

int main() {
    std::unique_ptr<Shape> a = std::make_unique<Circle>(5);
    auto b = a->clone();                               // không cần biết kiểu thật
    a.reset();
    b->print();                                        // bản copy sống độc lập
}
```
```output
circle 5
```

Bên trong `Circle::clone`, `*this` chắc chắn là `Circle`, nên `make_unique<Circle>(*this)` gọi đúng copy constructor của `Circle`. Mỗi class con tự biết cách copy mình, và lời gọi ảo tìm đúng class con đó.

### Bên dưới

```diagram clone-slice
1. `s` có kiểu `Shape*` nhưng trỏ tới một `Circle` đầy đủ.
2. Copy theo kiểu cha (khi `Shape` không trừu tượng): chỉ phần `Shape` được copy, `r` bị **cắt mất** (slicing).
3. `s->clone()` là lời gọi ảo: vào đúng `Circle::clone`, copy đủ cả object.
```

Thử copy sai cách để thấy phần bị cắt:

```cpp bad run
#include <iostream>
#include <memory>

struct Animal {
    virtual ~Animal() = default;
    virtual const char* name() const { return "some animal"; }
};
struct Cat : Animal { const char* name() const override { return "cat"; } };

int main() {
    std::unique_ptr<Animal> a = std::make_unique<Cat>();
    auto b = std::make_unique<Animal>(*a);       // chỉ copy phần Animal
    std::cout << a->name() << " -> " << b->name() << "\n";
}
```
```output
cat -> some animal
```

Bản copy không còn là mèo. Để cấm hẳn lỗi này, cho class cha có ít nhất một hàm thuần ảo, vì khi đó không ai tạo được `Animal` nữa.

### Khi nào dùng

- Copy một vector các con trỏ tới class cha, như bản vẽ có nhiều hình.
- Có sẵn object mẫu và muốn nhân bản rồi chỉnh.

### Lỗi hay gặp

**Class con mới quên viết `clone()`.** Nếu nó kế thừa từ một class đã có `clone()`, bản cũ chạy và bạn nhận về **kiểu cha**. Compiler không báo. Một test ngắn cho mỗi class con là đủ bắt: `clone()` xong so sánh `typeid` của hai object.

**`clone()` copy nông.** Copy constructor mặc định chép nguyên con trỏ thô, nên hai object dùng chung một vùng nhớ. Dùng `std::vector`, `std::string` làm thành viên thì không gặp chuyện này ([Rule of Five](#/vi/l/copy-rule-of-five)).

## 5. Kết hợp và so sánh

| Pattern | Rắc rối | Dấu hiệu nhận ra | Trong C++ viết bằng |
|---|---|---|---|
| Singleton | chỉ được một object | logger, phần cứng duy nhất | `static` trong hàm |
| Factory | chưa biết tạo loại nào | chuỗi `if (kind == …)` lặp nhiều nơi | hàm trả `unique_ptr<Base>` |
| Builder | nhiều tham số | lời gọi có `true, false, 30` | hàm trả `*this`, `build()` |
| Prototype | copy khi chỉ biết class cha | cần copy `vector<unique_ptr<Base>>` | hàm ảo `clone()` |

**Bốn dạng factory**, từ đơn giản tới phức tạp. Bắt đầu từ dạng đầu:

| Dạng | Là gì | Khi nào |
|---|---|---|
| Hàm tự do | `makeShape(kind)` | mặc định |
| Registry | `map` từ tên sang hàm tạo | plugin, hay thêm loại |
| Factory method | hàm ảo để class con chọn kiểu | framework cho người khác mở rộng |
| Abstract factory | giao diện tạo cả một **bộ** object | các object phải cùng một họ |

**Factory hay Builder?** Hai cái hay bị hỏi cùng nhau:

- Factory trả lời "**loại nào**?": cho ra các class khác nhau, thường chỉ một lời gọi.
- Builder trả lời "**cấu hình thế nào**?": cho ra cùng một class, qua nhiều bước.

**Dùng chung với nhau.** Registry có thể giữ sẵn **object mẫu** thay cho hàm tạo: Factory tìm theo tên, Prototype nhân bản.

```cpp run
#include <iostream>
#include <map>
#include <memory>
#include <string>

struct Enemy {
    std::string name;
    int hp;
    std::unique_ptr<Enemy> clone() const { return std::make_unique<Enemy>(*this); }
};

class Spawner {                                                 // Factory
public:
    void add(const std::string& key, Enemy sample) { samples_[key] = std::move(sample); }
    std::unique_ptr<Enemy> make(const std::string& key) const {
        auto it = samples_.find(key);
        return it == samples_.end() ? nullptr : it->second.clone();   // Prototype
    }
private:
    std::map<std::string, Enemy> samples_;
};

int main() {
    Spawner s;
    s.add("orc", {"Orc", 50});
    auto a = s.make("orc"), b = s.make("orc");
    a->hp -= 20;  // không ảnh hưởng b
    std::cout << a->hp << " " << b->hp << " " << (s.make("elf") == nullptr) << "\n";
}
```
```output
30 50 1
```

## 6. Câu hỏi phỏng vấn

### [sp-singleton] [fresher] Viết Singleton an toàn đa luồng trong C++.
@short
Em dùng kiểu Meyers: hàm static trả về tham chiếu tới một biến static cục bộ. Từ C++11, việc khởi tạo biến này an toàn khi nhiều thread cùng gọi. Constructor để private, copy và gán thì xóa. Nó chỉ an toàn lúc tạo; dữ liệu bên trong vẫn phải tự đồng bộ.
@detail
Không cần double-checked locking tự viết. Bản cũ không dùng atomic là sai vì lệnh có thể bị đổi thứ tự.
@follow Nhược điểm của singleton? :: Là trạng thái toàn cục: phụ thuộc bị giấu, khó test, và có thể bị dùng sau khi đã hủy lúc chương trình thoát.
@trap Viết if (!p) p = new … không có đồng bộ.
@key
- static cục bộ
- C++11 an toàn khi khởi tạo
- private, delete copy
- dữ liệu vẫn cần khóa

### [sf-builder] [fresher] Builder giải quyết vấn đề gì?
@short
Khi object có nhiều tham số, nhất là nhiều cái tùy chọn và cùng kiểu, gọi constructor rất dễ truyền nhầm thứ tự. Builder cho đặt từng giá trị theo tên, phần còn lại lấy mặc định, và kiểm tra tất cả một lần trong build. Nhờ vậy không bao giờ có object dựng dở.
@detail
Các hàm đặt giá trị trả về `Builder&` để gọi nối chuỗi. `build()` thường `std::move` dữ liệu ra, nên không dùng lại builder sau đó.
@follow C++20 có cách nào gọn hơn? :: Designated initializer cho struct: `{.host = "x", .timeout = 5}`. Gọn hơn nhiều, nhưng không tự kiểm tra ràng buộc giữa các tham số.
@trap Dùng Builder cho class có hai tham số.
@key
- nhiều tham số tùy chọn
- đặt theo tên
- kiểm tra trong build
- designated initializer

### [sp-factory] [junior] Factory pattern là gì? Trong C++ nên trả về kiểu gì?
@short
Là hàm hoặc class chuyên tạo object, để nơi gọi chỉ biết giao diện mà không biết class cụ thể. Em trả về unique_ptr của class cha, vì nó nói rõ người gọi sở hữu object, và chuyển sang shared_ptr được nếu cần. Class cha phải có destructor ảo.
@detail
Bản mở rộng: map từ tên sang hàm tạo, để module mới tự đăng ký mà không sửa factory.
@follow Khi nào không cần factory? :: Khi chỉ có một class và không định thay. Lúc đó make_unique trực tiếp dễ đọc hơn.
@trap Trả về con trỏ thô mà không nói ai phải xóa.
@key
- tách việc tạo
- unique_ptr của lớp cha
- destructor ảo

### [sf-clone] [junior] Chỉ có con trỏ tới class cha, làm sao copy đúng object?
@short
Em thêm hàm ảo clone vào class cha, mỗi class con trả về một bản copy của chính nó bằng make_unique và copy constructor. Constructor không thể là ảo, vì lúc tạo phải biết chính xác kiểu. Nếu gán hoặc copy qua class cha thì bị slicing, mất phần của class con.
@detail
`unique_ptr` không hỗ trợ kiểu trả về covariant, nên `clone()` ở class con vẫn phải khai báo trả về `unique_ptr<Base>`.

Bẫy hay gặp: class cháu quên override `clone()`, thế là nhận về bản copy của class cha nó.
@follow Tránh phải viết clone ở mọi class con bằng cách nào? :: Dùng CRTP: một lớp trung gian `Cloneable<Derived>` cài clone một lần bằng `static_cast<const Derived&>(*this)`.
@trap Copy qua tham chiếu class cha: `Base b = *p;`.
@key
- hàm ảo clone
- constructor không ảo được
- slicing
- trả unique_ptr của cha

### [sf-static-guard] [middle] Vì sao biến static cục bộ an toàn đa luồng? Có tốn không?
@short
Chuẩn C++11 bắt buộc: nếu nhiều thread cùng tới, chỉ một thread khởi tạo, thread khác chờ. Compiler cài bằng một biến cờ: lần đầu thì khóa qua hàm guard, các lần sau chỉ đọc cờ rồi đi tiếp, nên gần như không tốn. Nếu constructor ném exception thì cờ không được đặt và lần gọi sau thử lại.
@detail
Trên Linux đó là `__cxa_guard_acquire` và `__cxa_guard_release` của Itanium C++ ABI. Đọc cờ dùng thứ tự acquire, trên x86 chỉ là lệnh `mov` thường.

Nếu giá trị khởi tạo là hằng số thì không cần cờ nào.
@follow Khởi tạo mà gọi đệ quy lại chính hàm đó thì sao? :: Là UB. Thực tế với GCC, chương trình thường treo hoặc ném `recursive_init_error`.
@trap "Phải khóa mutex ở mỗi lần gọi instance()."
@key
- chuẩn C++11 đảm bảo
- cờ guard
- lần sau chỉ đọc cờ
- exception thì thử lại

### [sf-registry] [middle] Thiết kế factory để thêm loại mới mà không sửa code cũ.
@short
Em dùng registry: một map từ tên sang hàm tạo, kiểu std::function trả về unique_ptr của class cha. Mỗi module gọi hàm đăng ký với tên của nó. Factory chỉ tra map, nên thêm loại mới không đụng tới factory. Em quyết định rõ trùng tên thì từ chối, và tên không có thì trả null hay báo lỗi.
@detail
Dùng `find` chứ không `operator[]`, vì `[]` tự thêm phần tử rỗng, và gọi `std::function` rỗng sẽ ném `bad_function_call`.

Nếu đăng ký từ nhiều thread khi đang chạy thì phải có khóa. Đăng ký hết lúc khởi động thì sau đó chỉ đọc, không cần khóa.
@follow Tự đăng ký bằng biến toàn cục trong từng file có rủi ro gì? :: Thứ tự khởi tạo giữa các file không xác định, nên map phải là static cục bộ. Và linker có thể bỏ file nằm trong static library vì không ai tham chiếu.
@trap Để một chuỗi if-else dài rồi gọi đó là open/closed.
@key
- map tên sang hàm tạo
- đăng ký từ ngoài
- xử lý trùng và thiếu
- find, không dùng []

### [sf-destroy-order] [senior] Singleton có thể gây lỗi gì khi chương trình thoát?
@short
Các object static bị hủy ngược với thứ tự tạo xong. Nếu một singleton dùng singleton khác trong destructor mà cái kia đã bị hủy trước thì là dùng object đã chết. Em sửa bằng cách gọi instance của cái được dùng ngay trong constructor của cái dùng nó, để nó được tạo xong trước. Hoặc cố ý không hủy, nếu object không cần dọn gì quan trọng.
@detail
Cách "cố ý không hủy": `static Logger& l = *new Logger;`. Bộ nhớ vẫn còn con trỏ tới nên LeakSanitizer không báo. Đổi lại, destructor không chạy nên dữ liệu còn trong buffer có thể không được ghi ra.

Thread chạy nền còn sống khi `main` kết thúc cũng gặp đúng lỗi này: nó dùng singleton trong lúc hoặc sau khi bị hủy.
@follow Cách nào tránh hẳn? :: Không dùng singleton: tạo các object trong main theo thứ tự rõ ràng, truyền xuống, và join mọi thread trước khi main kết thúc.
@trap "Chương trình thoát rồi thì lỗi gì cũng không sao."
@key
- hủy ngược thứ tự tạo
- dùng sau khi hủy
- tạo cái phụ thuộc trước
- thread nền

### [sf-replace-singleton] [senior] Dự án có singleton khắp nơi. Làm sao gỡ dần để test được?
@short
Em không sửa một lần. Với từng class cần test, em thêm tham số constructor nhận giao diện, giá trị mặc định vẫn là singleton, nên nơi gọi cũ không phải đổi. Test thì truyền bản giả. Sau đó bỏ dần giá trị mặc định và đẩy việc tạo object lên main. Cuối cùng instance chỉ còn được gọi ở một chỗ.
@detail
```cpp
explicit Report(Clock& c = SystemClock::instance()) : clock_(c) {}
```

Bước đệm này an toàn vì hành vi khi chạy thật không đổi. Khi review, chặn mọi lời gọi `instance()` mới.
@follow Thêm hàm setInstanceForTest có được không? :: Dùng tạm được, nhưng vẫn là trạng thái toàn cục: test chạy song song sẽ đụng nhau, và quên trả lại bản cũ thì test sau sai.
@trap Viết lại toàn bộ trong một lần merge.
@key
- từng class một
- constructor có mặc định
- đẩy việc tạo lên main
- không thêm lời gọi mới

## 7. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Singleton: `static` cục bộ, copy bị xóa. Chỉ an toàn lúc khởi tạo.
2. Factory trả `unique_ptr<Base>`, và `Base` phải có destructor ảo.
3. Registry là `map` tên → hàm tạo. Tra bằng `find`.
4. Builder khi nhiều tham số tùy chọn. Kiểm tra trong `build()`.
5. `clone()` vì constructor không thể là ảo.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| to instantiate | in-XTAN-shi-ết | The caller doesn't know which class is instantiated. |
| ownership | ÂU-nờ-ship | Returning unique_ptr makes ownership explicit. |
| registry | RÉ-ji-xtri | New types add themselves to a registry. |
| lazy initialization | LÂY-zi | A local static gives you lazy initialization. |
| mandatory | MEN-đơ-to-ri | build() checks that the mandatory fields are set. |

**Đọc thêm:** [Core Guidelines I.3: tránh singleton](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Ri-singleton) · [cppreference: static cục bộ](https://en.cppreference.com/w/cpp/language/storage_duration)
