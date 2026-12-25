# Singleton, Factory, Builder, Prototype
@hook Bốn pattern này trả lời cùng một câu hỏi: ai tạo object, tạo lúc nào, và ai giữ nó. Trong C++, câu trả lời luôn kéo theo quyền sở hữu, nên interviewer hỏi factory thật ra là đang hỏi về unique_ptr và destructor ảo.

## 1. Định nghĩa và cách hoạt động

| Pattern | Vấn đề | Trong C++ |
|---|---|---|
| **Singleton** | chỉ được có một object, dùng ở nhiều nơi | biến `static` cục bộ trong hàm |
| **Factory** | nơi gọi không nên biết class cụ thể | hàm trả về `std::unique_ptr<Base>` |
| **Builder** | object có nhiều tham số tùy chọn, dễ truyền nhầm | object trung gian, gọi nối chuỗi, `build()` ở cuối |
| **Prototype** | cần copy object mà chỉ có con trỏ tới class cha | hàm ảo `clone()` |

```diagram factory-registry
1. Nơi gọi chỉ đưa một cái tên, ví dụ đọc từ file cấu hình.
2. Factory tra `map` từ tên sang hàm tạo.
3. Hàm tạo dựng đúng class và trả về `unique_ptr<Shape>`: nơi gọi sở hữu object.
4. Thêm loại mới chỉ là đăng ký thêm một dòng. Factory và nơi gọi không phải sửa.
```

### Singleton kiểu Meyers

```cpp run
#include <iostream>

class Config {
public:
    static Config& instance() {
        static Config c;               // tạo ở lần gọi đầu, an toàn đa luồng từ C++11
        return c;
    }
    Config(const Config&) = delete;
    Config& operator=(const Config&) = delete;
    int volume = 5;
private:
    Config() { std::cout << "created\n"; }
};

int main() {
    std::cout << "start\n";
    Config::instance().volume = 7;
    std::cout << Config::instance().volume << "\n";
}
```
```output
start
created
7
```

**Bên dưới:** compiler thêm một biến cờ cạnh `c`. Mỗi lần gọi, chương trình đọc cờ. Nếu chưa khởi tạo, nó gọi `__cxa_guard_acquire` để chỉ một thread được chạy constructor, thread khác chờ. Từ lần sau chỉ còn một lần đọc cờ và một lệnh nhảy dễ đoán, nên gần như miễn phí. Destructor được đăng ký để chạy lúc chương trình thoát.

### Factory: tách "tạo" khỏi "dùng"

```cpp run
#include <iostream>
#include <memory>
#include <string>

struct Logger {
    virtual ~Logger() { std::cout << "closed\n"; }     // thiếu virtual là UB khi xóa qua con trỏ cha
    virtual void write(const std::string& s) = 0;
};
struct ConsoleLogger : Logger {
    void write(const std::string& s) override { std::cout << "[console] " << s << "\n"; }
};
struct NullLogger : Logger {
    void write(const std::string&) override {}
};

std::unique_ptr<Logger> makeLogger(const std::string& kind) {
    if (kind == "console") return std::make_unique<ConsoleLogger>();
    return std::make_unique<NullLogger>();             // không bao giờ trả về null
}

int main() {
    auto log = makeLogger("console");
    log->write("hello");
}
```
```output
[console] hello
closed
```

`NullLogger` là **Null Object**: một bản "không làm gì", nhờ đó nơi gọi không cần `if (log)` ở mọi chỗ.

### Builder: tên thay cho thứ tự

`Request("api.dev", 443, true, false, 30)`: đố ai nhớ `true` là gì. Builder đặt tên cho từng tham số và kiểm tra một lần ở cuối.

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>

class Request {
public:
    class Builder;
    std::string text() const { return (tls_ ? "https://" : "http://") + host_ + " " + std::to_string(timeout_) + "s"; }
private:
    Request() = default;                               // chỉ Builder tạo được
    std::string host_;
    int timeout_ = 30;
    bool tls_ = true;
};

class Request::Builder {
public:
    Builder& host(std::string h) { r_.host_ = std::move(h); return *this; }
    Builder& timeout(int s) { r_.timeout_ = s; return *this; }
    Builder& tls(bool on) { r_.tls_ = on; return *this; }
    Request build() {                                  // kiểm tra một lần ở đây
        if (r_.host_.empty()) throw std::invalid_argument("host is required");
        return std::move(r_);
    }
private:
    Request r_;
};

int main() {
    std::cout << Request::Builder().host("api.dev").timeout(5).build().text() << "\n";
    try {
        Request::Builder().tls(false).build();
    } catch (const std::invalid_argument& e) {
        std::cout << e.what() << "\n";
    }
}
```
```output
https://api.dev 5s
host is required
```

Từ C++20, **designated initializer** thay được Builder khi chỉ cần đặt tên: `connect({.host = "api.dev", .timeout = 5})`. Builder vẫn đáng dùng khi phải kiểm tra tham số với nhau hoặc dựng qua nhiều bước.

### Prototype: constructor không thể là ảo

Có `const Shape& s`, bạn không biết class thật để copy. Hàm ảo `clone()` để chính object tự copy mình:

```cpp
std::unique_ptr<Shape> clone() const override { return std::make_unique<Circle>(*this); }
```

## 2. Cách dùng và lưu ý

- Mặc định cho factory: trả `std::unique_ptr<Base>`. Nơi gọi cần chia sẻ thì tự chuyển sang `shared_ptr`.
- Tên không có trong factory: trả `nullptr` nếu đó là chuyện bình thường, ném exception nếu là lỗi cấu hình. Chọn một cách và ghi rõ.
- Cần "một object" trong chương trình: tạo **một** object trong `main` rồi truyền xuống. Singleton chỉ dành cho thứ thật sự toàn cục, như logger.

### Lỗi 1: double-checked locking tự viết

```cpp bad
static Config* p = nullptr;
Config* get() {
    if (!p) {                          // đọc không đồng bộ: data race
        std::lock_guard g(m);
        if (!p) p = new Config();      // thread khác có thể thấy p trước khi object dựng xong
    }
    return p;
}
```

`p` không phải `atomic` nên đây là UB. Dùng `static` cục bộ là đủ.

### Lỗi 2: singleton dùng nhau lúc thoát

Object `static` hủy theo thứ tự ngược với lúc **tạo xong**. Nếu destructor của `Cache` ghi log mà `Logger` được tạo sau `Cache`, thì `Logger` bị hủy trước: use-after-destroy. Cách sửa: gọi `Logger::instance()` trong constructor của `Cache` để `Logger` được tạo xong trước.

### Lỗi 3: tự đăng ký bị linker bỏ

Kiểu "mỗi file .cpp tự đăng ký bằng biến toàn cục" có thể mất tác dụng khi nằm trong **static library**: không ai gọi tới file đó thì linker không lấy nó vào. Đăng ký tường minh trong một hàm, hoặc dùng `--whole-archive`.

### Lỗi 4: Builder giữ chuỗi tạm

Hàm của Builder nhận `std::string_view` hoặc `const char*` rồi lưu lại: chuỗi tạm chết trước `build()`. Hãy nhận `std::string` theo giá trị và `std::move`.

## 3. So sánh

| | Static cục bộ (Meyers) | Biến toàn cục | Truyền từ main |
|---|---|---|---|
| Lúc tạo | lần gọi đầu | trước `main`, thứ tự giữa các file không chắc | bạn quyết định |
| Đa luồng khi tạo | an toàn | trước `main` nên thường không vướng | bạn quyết định |
| Test | khó thay | khó thay | dễ |

| | Factory function | Factory method | Abstract factory | Registry |
|---|---|---|---|---|
| Là gì | một hàm tự do | hàm ảo để class con chọn kiểu | giao diện tạo cả **bộ** object | `map` tên → hàm tạo |
| Dùng khi | mặc định | framework để người dùng mở rộng | các object phải cùng một họ | plugin, đọc tên từ cấu hình |

| | Constructor nhiều tham số | Struct và designated init | Builder |
|---|---|---|---|
| Đọc ở nơi gọi | khó | rõ | rõ |
| Kiểm tra hợp lệ | có | không tự có | có, ở `build()` |
| Code phải viết | ít | ít nhất | nhiều nhất |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
