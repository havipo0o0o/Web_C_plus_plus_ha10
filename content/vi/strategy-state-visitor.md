# Strategy, State, Visitor, Template Method
@hook Bốn pattern này cùng xử lý một chuyện: phần nào của code thay đổi, và thay đổi theo hướng nào. Đây cũng là chỗ C++ hiện đại khác sách cũ nhiều nhất: lambda, template và std::variant thay được phần lớn cây class.

## Tổng quan

Trong một chương trình luôn có phần **đứng yên** và phần **hay đổi**. Bốn pattern trong bài là bốn cách tách phần hay đổi ra. Câu hỏi đầu tiên luôn là: **cái gì đang thay đổi?**

- **Đường tới chỗ làm**: đi xe máy, xe buýt hay đi bộ. Đích không đổi, bạn **chọn cách đi**. Đó là *Strategy*.
- **Cái quạt có ba nấc**: cùng bấm một nút, nhưng đang tắt thì lên nấc 1, đang nấc 3 thì tắt. Cùng một hành động, kết quả **tùy trạng thái hiện tại**. Đó là *State*.
- **Người thu tiền điện đi từng nhà**: các ngôi nhà vẫn vậy, hôm nay là người thu tiền, mai là người kiểm tra đồng hồ. **Việc mới ghé thăm những thứ cũ**. Đó là *Visitor*.
- **Tờ đơn in sẵn**: các mục và thứ tự cố định, bạn chỉ **điền vào chỗ trống**. Đó là *Template Method*.

```map
Strategy :: Thay cách làm một việc.
State :: Hành vi tùy vào trạng thái hiện tại.
Visitor và std::variant :: Thêm phép toán mới cho một nhóm kiểu cố định.
Template Method :: Khung cố định, chừa chỗ trống cho class con.
```

## 1. Strategy

### Là gì

**Strategy** (chiến lược) tách **cách làm một việc** ra ngoài, để thay được mà không sửa nơi dùng.

Sách cũ vẽ một class cha `ShippingFee` và ba class con. Trong C++ hiện đại, nếu chiến lược chỉ là **một hàm**, bạn truyền thẳng một lambda.

### Cách dùng

```cpp run
#include <functional>
#include <iostream>
#include <utility>

class Checkout {
public:
    using ShippingFee = std::function<int(int)>;  // chiến lược: khối lượng -> phí
    explicit Checkout(ShippingFee fee) : fee_(std::move(fee)) {}
    int total(int price, int weight) const { return price + fee_(weight); }
private:
    ShippingFee fee_;
};

int main() {
    Checkout standard([](int kg) { return 5 * kg; });

    int freeUpTo = 3;  // chiến lược mang theo dữ liệu riêng
    Checkout member([freeUpTo](int kg) { return kg <= freeUpTo ? 0 : 5 * (kg - freeUpTo); });

    std::cout << standard.total(100, 4) << " " << member.total(100, 4) << "\n";
}
```
```output
120 105
```

- Khách thường: 4 kg × 5 = 20, tổng 120.
- Thành viên: miễn phí 3 kg đầu, chỉ trả 1 kg × 5 = 5, tổng 105.

`Checkout` không hề biết có "thành viên". Thêm cách tính mới thì viết thêm một lambda ở nơi tạo.

**Bạn đã dùng Strategy từ lâu rồi.** Hàm so sánh đưa cho `std::sort` chính là một chiến lược: thuật toán đứng yên, cách so sánh thay đổi.

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> v{"banana", "fig", "apple"};
    std::sort(v.begin(), v.end());                // mặc định: theo bảng chữ cái
    std::cout << v[0] << "\n";
    std::sort(v.begin(), v.end(), [](const auto& a, const auto& b) { return a.size() < b.size(); });
    std::cout << v[0] << "\n";                    // giờ là chữ ngắn nhất
}
```
```output
apple
fig
```

### Bên dưới

Hai mẫu trên chọn chiến lược ở **hai thời điểm khác nhau**:

| | `std::function` (Checkout) | Tham số template (`std::sort`) |
|---|---|---|
| Chọn lúc | chạy | biên dịch |
| Đổi chiến lược sau khi tạo | được | không |
| Lời gọi | gián tiếp, thường không inline | inline được |
| Cỡ | 32 byte trên GCC 64 bit, có thể thêm heap | thường không tốn gì |

Đây là lý do `std::sort` thường nhanh hơn `qsort` của C: `qsort` nhận **con trỏ hàm**, nên mỗi lần so sánh là một lần nhảy đi. Với `std::sort`, compiler thấy được thân hàm so sánh và chèn thẳng vào vòng lặp.

### Khi nào dùng

- Có từ ba cách làm trở lên, hoặc cách làm đến từ bên ngoài (cấu hình, người dùng chọn).
- Muốn test phần lõi với một chiến lược giả đơn giản.
- Chỉ có hai cách và không bao giờ thêm: một câu `if` dễ đọc hơn.

### Lỗi hay gặp

**Gọi một chiến lược chưa gán.** `std::function` rỗng vẫn gọi được về mặt cú pháp, và ném exception lúc chạy:

```cpp bad run expect=bad_function_call
#include <functional>
#include <iostream>

int main() {
    std::function<int(int)> fee;                  // chưa gán gì
    std::cout << fee(4) << "\n";                  // ném std::bad_function_call
}
```

Kiểm tra ngay trong constructor, hoặc cho một chiến lược mặc định. Đừng để lỗi nổ ra ở lần tính tiền đầu tiên.

**Chiến lược giữ tham chiếu tới biến đã chết.** `[&freeUpTo]` trong mẫu đầu tiên sẽ sai nếu `Checkout` sống lâu hơn hàm tạo ra nó. Capture bản sao ([bài lambda](#/vi/l/lambda-function)).

**Dựng cả cây class cho một dòng code.** `IFeeStrategy`, `StandardFeeStrategy`, `MemberFeeStrategy`, mỗi class một file, mỗi file một hàm một dòng. Chỉ dùng class khi chiến lược có **nhiều hàm** phải đi cùng nhau.

## 2. State

### Là gì

**State** (trạng thái) là khi cùng một lời gọi cho kết quả khác nhau **tùy object đang ở trạng thái nào**, và chính object **tự chuyển** từ trạng thái này sang trạng thái khác khi có sự kiện. Mô hình này còn gọi là **máy trạng thái** (*state machine*).

```diagram state-machine
1. Kết nối mạng bắt đầu ở `Idle` (nghỉ).
2. Có lệnh `connect`: chuyển sang `Connecting` (đang nối). Trạng thái này có dữ liệu riêng: số lần đã thử.
3. `fail`: thử lại, vẫn là `Connecting` nhưng số lần tăng. Hết lượt thì về `Idle`.
4. `ok`: sang `Online`. Chỉ ở đây mới có `session` (mã phiên làm việc).
```

**Trước khi viết code, hãy lập bảng.** Hàng là trạng thái, cột là sự kiện. Bảng bắt bạn trả lời cả những ô mà bình thường sẽ quên:

| | `connect` | `ok` | `fail` | `close` |
|---|---|---|---|---|
| **Idle** | → Connecting(1) | bỏ qua | bỏ qua | bỏ qua |
| **Connecting** | bỏ qua | → Online | thử lại, hoặc → Idle | → Idle |
| **Online** | bỏ qua | bỏ qua | → Idle | → Idle |

### Cách dùng

**Cách 1: `enum class` và `switch`.** Đủ dùng khi có ít trạng thái và không trạng thái nào có dữ liệu riêng:

```cpp run
#include <iostream>

enum class Fan { Off, Low, High };

Fan press(Fan f) {  // cùng một nút, kết quả tùy trạng thái
    switch (f) {
        case Fan::Off:  return Fan::Low;
        case Fan::Low:  return Fan::High;
        case Fan::High: return Fan::Off;
    }
    return Fan::Off;
}

int main() {
    Fan f = Fan::Off;
    for (int i = 0; i < 4; ++i) {
        f = press(f);
        std::cout << static_cast<int>(f) << " ";
    }
    std::cout << "\n";
}
```
```output
1 2 0 1
```

Không viết nhánh `default`: khi đó, thêm một trạng thái mới mà quên xử lý thì `-Wall` sẽ cảnh báo.

**Cách 2: mỗi trạng thái là một struct, gom vào `std::variant`.** Dùng khi các trạng thái có dữ liệu khác nhau. `std::variant<A, B, C>` là một hộp chứa **đúng một** trong ba kiểu tại một thời điểm.

```cpp run
#include <iostream>
#include <string>
#include <variant>

struct Idle {};
struct Connecting { int tries; };  // chỉ Connecting mới có số lần thử
struct Online { std::string session; };           // chỉ Online mới có session
using State = std::variant<Idle, Connecting, Online>;

struct Connect {};
struct Fail {};
struct Ok { std::string session; };
using Event = std::variant<Connect, Fail, Ok>;

// gộp nhiều lambda làm một
template <class... F> struct overload : F... { using F::operator()...; };

// (trạng thái, sự kiện) -> trạng thái mới
State next(const State& s, const Event& e) {
    return std::visit(overload{
        [](const Idle&, const Connect&) -> State { return Connecting{1}; },
        [](const Connecting& c, const Fail&) -> State {
            if (c.tries >= 2) return Idle{};
            return Connecting{c.tries + 1};
        },
        [](const Connecting&, const Ok& ok) -> State { return Online{ok.session}; },
        [](const Online&, const Fail&) -> State { return Idle{}; },
        // các ô "bỏ qua"
        [](const auto& same, const auto&) -> State { return same; },
    }, s, e);
}

std::string name(const State& s) {
    return std::visit(overload{
        [](const Idle&) { return std::string("idle"); },
        [](const Connecting& c) { return "connecting #" + std::to_string(c.tries); },
        [](const Online& o) { return "online " + o.session; },
    }, s);
}

int main() {
    State s = Idle{};
    for (const Event& e : {Event{Connect{}}, Event{Fail{}}, Event{Ok{"A7"}}, Event{Connect{}}}) {
        s = next(s, e);
        std::cout << name(s) << "\n";
    }
}
```
```output
connecting #1
connecting #2
online A7
online A7
```

Mỗi lambda trong `next` là **một ô của bảng** (mẫu bỏ bớt cột `close` cho ngắn). Dòng cuối: đang `Online` mà có `connect` thì rơi vào nhánh "bỏ qua", đúng như bảng.

**Lợi ích lớn nhất: trạng thái sai không viết ra được.** So với cách hay gặp:

```cpp bad
struct Connection {
    bool connecting, online;                      // cả hai cùng true thì là gì?
    int tries;  // khi online thì số này nghĩa là gì?
    std::string session;                          // chưa online mà đã có session?
};
```

Với `variant`, muốn đọc `session` thì phải đang ở `Online`. Compiler giữ luật giúp bạn.

### Bên dưới

- `next` là hàm **không có tác dụng phụ**: nhận hai giá trị, trả một giá trị. Test chỉ cần so sánh, không cần mạng.
- Phần gửi nhận mạng thật nằm **bên ngoài**, chỉ dịch chuyện xảy ra thành sự kiện.
- Nhiều thread cùng tạo sự kiện? Cho tất cả vào một [hàng đợi](#/vi/l/observer-command) và một thread xử lý. Máy trạng thái không cần khóa nào.

### Khi nào dùng

| | `enum` và `switch` | `variant` | Mỗi trạng thái một class ảo |
|---|---|---|---|
| Dữ liệu riêng từng trạng thái | để chung, dễ lẫn | tách riêng | tách riêng |
| Nhìn thấy toàn bộ luồng | dễ nhất | dễ | rải ở nhiều file |
| Cấp phát heap | không | không | thường có, mỗi lần chuyển |
| Hợp với | ít trạng thái, đơn giản | trạng thái có dữ liệu | mỗi trạng thái có rất nhiều hành vi |

### Lỗi hay gặp

**Trả lời "State giống Strategy".** Sơ đồ class giống nhau, nhưng **ai quyết định đổi** thì khác. Strategy: nơi gọi chọn từ bên ngoài, các chiến lược không biết nhau. State: object tự đổi khi có sự kiện, và trạng thái này biết nó sang được trạng thái nào.

**Object trạng thái tự hủy mình.** Khi mỗi trạng thái là một class ảo giữ bằng `unique_ptr`:

```cpp bad
void Playing::pause(Player& p) {
    p.setState(std::make_unique<Paused>());  // hủy chính object đang chạy hàm này
    ++pauseCount_;                                // use-after-free
}
```

`setState` gán `unique_ptr` mới, nên object `Playing` cũ bị `delete` ngay trong lúc hàm của nó chưa xong. Cách thiết kế an toàn: hàm **trả về** trạng thái mới, để `Player` gán sau khi hàm đã kết thúc.

**Quên các ô "không hợp lệ".** Nhận `ok` khi đang `Idle` thì sao? Có thể là gói tin tới trễ của lần nối trước. Bỏ qua hay báo lỗi đều được, nhưng phải là **quyết định của bạn**, không phải tình cờ.

## 3. Visitor và std::variant

### Là gì

Bạn có một nhóm kiểu **ổn định** (chữ, ảnh trong một trang), và **việc cần làm** thì cứ thêm mãi: hôm nay đếm dung lượng, mai xuất HTML, kia kiểm tra chính tả.

Nếu mỗi việc là một hàm ảo thì mỗi lần thêm việc phải sửa **mọi class**. **Visitor** (người ghé thăm) đưa mỗi việc ra một chỗ riêng, và việc đó "ghé" qua từng object.

### Cách dùng

**Cách hiện đại: `std::variant` và `std::visit`.**

```cpp run
#include <iostream>
#include <string>
#include <variant>
#include <vector>

struct Text { std::string words; };  // struct thường, không class cha
struct Photo { int width, height; };
using Element = std::variant<Text, Photo>;

template <class... F> struct overload : F... { using F::operator()...; };

// Mỗi việc là một hàm riêng, không đụng vào Text và Photo
int bytes(const Element& e) {
    return std::visit(overload{
        [](const Text& t) { return static_cast<int>(t.words.size()); },
        [](const Photo& p) { return p.width * p.height * 3; },
    }, e);
}
std::string html(const Element& e) {
    return std::visit(overload{
        [](const Text& t) { return "<p>" + t.words + "</p>"; },
        [](const Photo& p) { return "<img width=" + std::to_string(p.width) + ">"; },
    }, e);
}

int main() {
    std::vector<Element> page{Text{"hello"}, Photo{10, 2}};
    for (const Element& e : page) std::cout << bytes(e) << " " << html(e) << "\n";
}
```
```output
5 <p>hello</p>
60 <img width=10>
```

**`overload` là gì?** `std::visit` cần **một** object gọi được với mọi kiểu. `overload` là một struct kế thừa tất cả lambda bạn đưa vào, nên nó có đủ các bản `operator()`, và compiler chọn bản khớp kiểu. Hai dòng này được dùng khắp nơi, đáng học thuộc.

**Cách cổ điển: gọi ảo hai lần.** Gặp trong code cũ, hoặc khi cây class đã có sẵn và không đổi sang `variant` được:

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Text;
struct Photo;
struct Visitor {                                  // mỗi kiểu một hàm
    virtual ~Visitor() = default;
    virtual void visit(const Text&) = 0;
    virtual void visit(const Photo&) = 0;
};
struct Element {
    virtual ~Element() = default;
    virtual void accept(Visitor& v) const = 0;
};
struct Text : Element { void accept(Visitor& v) const override { v.visit(*this); } };
struct Photo : Element { void accept(Visitor& v) const override { v.visit(*this); } };

struct Counter : Visitor {                        // một việc = một visitor
    int texts = 0, photos = 0;
    void visit(const Text&) override { ++texts; }
    void visit(const Photo&) override { ++photos; }
};

int main() {
    std::vector<std::unique_ptr<Element>> page;
    page.push_back(std::make_unique<Text>());
    page.push_back(std::make_unique<Photo>());
    page.push_back(std::make_unique<Text>());
    Counter c;
    for (const auto& e : page) e->accept(c);
    std::cout << c.texts << " texts, " << c.photos << " photo\n";
}
```
```output
2 texts, 1 photo
```

Một lần `e->accept(c)` gồm **hai** lời gọi ảo:

1. `accept` là hàm ảo: chọn theo **kiểu của phần tử**. Đang là `Text` thì vào `Text::accept`.
2. Trong đó, `*this` có kiểu `Text`, nên `v.visit(*this)` chọn bản nhận `Text`. `visit` cũng là hàm ảo: chọn theo **kiểu của visitor**.

Vì hàm cuối cùng phụ thuộc vào hai kiểu, nó có tên là *double dispatch* (chọn hai lần). Hai thân `accept` trông giống hệt nhau nhưng **không gộp lên class cha được**: ở class cha, `*this` có kiểu `Element`, và không có bản `visit` nào cho nó.

### Bên dưới

```diagram variant-visit
1. `variant` chứa một trong hai kiểu, dữ liệu nằm **ngay bên trong**, kèm một chỉ số.
2. `visit` đọc chỉ số. Ở đây chỉ số là 1, tức là đang chứa `Square`.
3. Dùng chỉ số tra bảng hàm do compiler sinh sẵn (hoặc một `switch`), rồi gọi đúng bản cho `Square`.
4. Thêm `Triangle` mà quên viết bản xử lý: **không biên dịch được**. Hàm ảo thì không báo như vậy.
```

Vì phải chứa vừa kiểu lớn nhất, `variant` có thể phí chỗ:

```cpp run
#include <iostream>
#include <variant>

struct Small { char c; };
struct Big { char data[100]; };

int main() {
    std::variant<Small, Big> v = Small{'x'};      // đang chứa Small
    std::cout << sizeof(v) << " bytes\n";  // 100 byte cho Big + 1 byte chỉ số
}
```
```output
101 bytes
```

Cách khác để lấy giá trị ra: `std::get<Text>(e)` ném `std::bad_variant_access` nếu sai kiểu, `std::get_if<Text>(&e)` trả về con trỏ, hoặc `nullptr` nếu sai kiểu.

### Khi nào dùng

| | Hàm ảo | `variant` và `visit` | Visitor cổ điển |
|---|---|---|---|
| Thêm **kiểu** mới | dễ: một class | sửa mọi `visit`, compiler nhắc | sửa mọi visitor, compiler nhắc |
| Thêm **việc** mới | sửa mọi class | dễ: một hàm | dễ: một visitor |
| Người ngoài thêm kiểu được không (plugin) | được | không | không |
| Dữ liệu | thường trên heap | nằm liền trong object | thường trên heap |

Quy tắc gọn: **kiểu** hay tăng thì dùng hàm ảo, **việc** hay tăng thì dùng `variant`.

### Lỗi hay gặp

**Nhánh `auto` nuốt mất kiểu mới.** Viết `[](const auto&) {}` "cho gọn" thì khi thêm kiểu `Video`, code vẫn biên dịch và âm thầm bỏ qua nó. Bạn vừa vứt đi lợi ích lớn nhất của `variant`. Chỉ dùng nhánh này khi "các kiểu còn lại xử lý như nhau" là chủ ý, như các ô "bỏ qua" của máy trạng thái.

**Các nhánh trả về kiểu khác nhau.** `std::visit` đòi mọi nhánh trả về **cùng một kiểu**. Một nhánh trả `const char*`, một nhánh trả `std::string` là không biên dịch được. Ghi rõ `-> std::string`.

**Quên trường hợp "mất giá trị".** Nếu đang gán kiểu mới mà constructor ném exception, `variant` có thể không còn chứa gì (`valueless_by_exception`), và `visit` ném `bad_variant_access`. Hiếm gặp, nhưng interviewer cấp cao hay hỏi.

## 4. Template Method

### Là gì

**Template Method** (phương thức khung) là khi class cha viết sẵn **trình tự các bước**, và chừa vài bước cho class con điền vào. Từ "template" ở đây nghĩa là "khuôn mẫu", không liên quan tới `template <class T>`.

### Cách dùng

Cách viết chuẩn trong C++ có tên **NVI** (*non-virtual interface*): hàm public thì **không ảo**, hàm ảo thì để **private**.

```cpp run
#include <iostream>
#include <string>

class Report {
public:
    virtual ~Report() = default;
    void print() {  // khung: không ảo, không ai đổi được thứ tự
        std::cout << "== " << title() << " ==\n";
        body();
        footer();
    }
private:
    virtual std::string title() const = 0;        // bắt buộc phải điền
    virtual void body() = 0;
    virtual void footer() {}  // tùy chọn, mặc định không làm gì
};

class Sales : public Report {
    // override được dù là private
    std::string title() const override { return "Sales"; }
    void body() override { std::cout << "42 books\n"; }
};
class Stock : public Report {
    std::string title() const override { return "Stock"; }
    void body() override { std::cout << "7 left\n"; }
    void footer() override { std::cout << "order more!\n"; }
};

int main() {
    Sales().print();
    Stock().print();
}
```
```output
== Sales ==
42 books
== Stock ==
7 left
order more!
```

**`private` mà vẫn override được à?** Được. `private` chỉ cấm **gọi** từ bên ngoài. Class con vẫn thay được phần thân. Kết quả là class con điền được chỗ trống nhưng không ai gọi riêng lẻ `body()` được, chỉ có `print()` gọi đúng thứ tự.

### Bên dưới

Lợi ích của việc để hàm public không ảo: class cha có một chỗ để làm việc **trước và sau** mọi class con. Kiểm tra điều kiện, khóa mutex, đo thời gian, ghi log, viết một lần trong `print()` là có cho tất cả. Nếu `print()` là hàm ảo, class con override rồi quên gọi `Report::print()` là mất hết những thứ đó.

### Khi nào dùng

| | Template Method | Strategy |
|---|---|---|
| Nối với nhau bằng | kế thừa | ghép object |
| Đổi lúc chạy | không | có |
| Phần thay đổi | vài bước trong một quy trình | trọn một việc |
| Nhược điểm | dính chặt vào class cha | thêm một object |

- Quy trình cố định, các bước cần dùng chung dữ liệu của class cha: Template Method.
- Chỉ có một bước thay đổi: Strategy với một lambda thường gọn hơn.

### Lỗi hay gặp

**Gọi khung từ constructor của class cha.** Rất tự nhiên khi nghĩ "tạo xong là chạy luôn":

```cpp bad run
#include <iostream>

struct Task {
    Task() { setup(); }                           // gọi hàm ảo trong constructor
    virtual ~Task() = default;
    virtual void setup() { std::cout << "Task::setup\n"; }
};
struct Upload : Task {
    void setup() override { std::cout << "Upload::setup\n"; }
};

int main() { Upload u; }
```
```output
Task::setup
```

Lúc constructor của `Task` chạy, phần `Upload` **chưa tồn tại**, nên C++ gọi bản của `Task` ([bài vtable](#/vi/l/virtual-vtable)). Nếu `setup` là thuần ảo thì là hành vi không xác định, thường crash với dòng "pure virtual method called". Hãy tạo object xong rồi mới gọi `run()`.

**Quá nhiều chỗ trống.** Class cha có 15 hàm ảo, muốn viết class con phải đọc hết code của cha mới biết điền cái nào. Tách thành vài strategy nhỏ.

**Bước tùy chọn mà không ghi rõ.** `footer()` mặc định rỗng là tốt, nếu tài liệu nói vậy. Bước **bắt buộc** thì phải là thuần ảo, để compiler nhắc.

## 5. Kết hợp và so sánh

### Bốn pattern cạnh nhau

| Pattern | Cái gì thay đổi | Ai quyết định | C++ hiện đại viết bằng |
|---|---|---|---|
| **Strategy** | cách làm một việc | nơi gọi | `std::function`, tham số template |
| **State** | hành vi theo trạng thái | chính object, khi có sự kiện | `std::variant`, hoặc `enum` và `switch` |
| **Visitor** | việc làm trên một nhóm kiểu | người viết việc mới | `std::visit` |
| **Template Method** | vài bước trong khung | class con | hàm ảo `private` (NVI) |

### State và Strategy trong một class

Một lượt tải file: **trạng thái** là đang chờ, xong, hay hỏng. **Chiến lược** là chờ bao lâu trước khi thử lại.

```cpp run
#include <functional>
#include <iostream>
#include <string>
#include <utility>
#include <variant>

template <class... F> struct overload : F... { using F::operator()...; };

struct Trying { int errors = 0; };
struct Done {};
struct GaveUp {};

class Download {
public:
    explicit Download(std::function<int(int)> wait) : wait_(std::move(wait)) {}
    void onError() {
        auto* t = std::get_if<Trying>(&state_);
        if (!t) return;  // đã xong hoặc đã bỏ: không làm gì
        if (++t->errors > 3) { state_ = GaveUp{}; return; }
        std::cout << wait_(t->errors) << "s ";    // hỏi chiến lược
    }
    void onSuccess() { if (std::holds_alternative<Trying>(state_)) state_ = Done{}; }
    std::string status() const {
        return std::visit(overload{
            [](const Trying&) { return "trying"; },
            [](const Done&) { return "done"; },
            [](const GaveUp&) { return "gave up"; },
        }, state_);
    }
private:
    std::variant<Trying, Done, GaveUp> state_;    // object tự đổi
    std::function<int(int)> wait_;                // người dùng chọn
};

int main() {
    Download steady([](int) { return 5; });           // lần nào cũng chờ 5 giây
    Download doubling([](int n) { return 1 << n; });  // chờ gấp đôi mỗi lần
    for (int i = 0; i < 4; ++i) steady.onError();
    std::cout << steady.status() << "\n";
    for (int i = 0; i < 2; ++i) doubling.onError();
    doubling.onSuccess();
    std::cout << doubling.status() << "\n";
}
```
```output
5s 5s 5s gave up
2s 4s done
```

Nhìn hai biến thành viên là thấy ngay sự khác nhau: `state_` do object tự đổi, `wait_` do người dùng đưa vào và không đổi nữa.

### Vòng lặp một triệu object đang chậm

Câu hỏi senior hay gặp: `vector<unique_ptr<Shape>>` có một triệu phần tử, gọi `area()` cho từng cái, chạy chậm. Bạn làm gì?

1. **Đo trước.** Thường thủ phạm không phải bản thân lời gọi ảo, mà là object nằm **rải rác trên heap** nên [cache miss](#/vi/l/cpu-cache) liên tục.
2. **Gom theo kiểu**, nếu không cần giữ thứ tự: một `vector<Circle>`, một `vector<Square>`. Dữ liệu liền nhau, không còn lời gọi ảo, compiler có thể vector hóa. Đây là cách hiệu quả nhất.
3. **`vector<variant<...>>`** nếu phải giữ thứ tự: dữ liệu vẫn liền nhau. Nhưng nếu các kiểu chênh cỡ nhiều thì phí bộ nhớ.
4. Đo lại. Đổi sang `variant` không phải lúc nào cũng nhanh hơn.

### Chọn nhanh

1. Chỉ một hành vi thay đổi, chọn từ bên ngoài? **Strategy** bằng lambda.
2. Hành vi tùy vào chuyện đã xảy ra trước đó? **State**: lập bảng trước, rồi `enum` hoặc `variant`.
3. Kiểu cố định, việc cứ tăng? **`variant` và `visit`**.
4. Quy trình cố định, vài bước khác nhau, có dữ liệu chung? **Template Method** kiểu NVI.

## 6. Câu hỏi phỏng vấn

### [ss-strategy] [fresher] Strategy pattern là gì? Trong C++ viết thế nào?
@short
Là tách cách làm một việc ra ngoài để thay được mà không sửa nơi dùng, ví dụ cách tính phí giao hàng. Sách cũ dùng một giao diện và nhiều class con. Trong C++ hiện đại em thường chỉ truyền một lambda qua std::function, hoặc tham số template nếu biết lúc biên dịch. Hàm so sánh của std::sort chính là một strategy.
@detail
Dùng giao diện khi chiến lược có **nhiều hàm** liên quan nhau, hoặc cần tên để ghi log và cấu hình.
@follow Strategy khác một câu if thế nào? :: Với if, mỗi cách mới phải sửa hàm đó. Với Strategy, cách mới nằm ngoài. Nếu chỉ có hai cách và không đổi thì if tốt hơn.
@trap Vẽ cả cây class cho một hàm một dòng.
@key
- tách cách làm
- std::function hoặc template
- hàm so sánh của sort
- khi nào dùng if

### [ss-state] [fresher] State pattern khác Strategy ở đâu?
@short
Code gần giống nhau nhưng ai quyết định đổi thì khác. Với Strategy, nơi gọi chọn từ bên ngoài và các cách làm không biết nhau. Với State, object tự chuyển trạng thái khi có sự kiện, và mỗi trạng thái biết nó chuyển được sang đâu. Ví dụ kết nối mạng: đang chờ, đang kết nối, đã kết nối.
@detail
Dấu hiệu cần State: nhiều hàm trong class đều mở đầu bằng cùng một chuỗi `if (state == ...)`.
@follow Cài State đơn giản nhất bằng gì? :: `enum class` và `switch`. Thêm dữ liệu riêng cho từng trạng thái thì chuyển sang `std::variant`.
@trap Nói hai pattern giống hệt nhau.
@key
- ai quyết định đổi
- trạng thái biết nhau
- ví dụ kết nối
- enum và switch

### [ss-template-method] [junior] Template Method là gì? NVI là gì?
@short
Class cha giữ khung các bước cố định trong một hàm không ảo, và để vài bước cho class con viết. Trong C++ cách làm chuẩn là NVI: hàm public không ảo, hàm ảo để private. Nhờ vậy class cha luôn kiểm tra được điều kiện trước và sau, còn class con chỉ thay phần bên trong.
@detail
Class con override được hàm `private virtual` của class cha, dù không gọi trực tiếp được nó.

`std::pmr::memory_resource` trong chuẩn dùng NVI: `allocate` là public và không ảo, `do_allocate` là private và ảo.
@follow Template Method khác Strategy thế nào? :: Template Method dùng kế thừa và cố định lúc biên dịch. Strategy dùng ghép object và đổi được lúc chạy.
@trap Tưởng tên này liên quan tới template của C++.
@key
- khung cố định, bước thay được
- hàm public không ảo
- private virtual
- không liên quan template C++

### [ss-variant-visit] [junior] std::variant và std::visit hoạt động thế nào?
@short
variant giống union nhưng nhớ mình đang chứa kiểu nào, bằng một chỉ số. Dữ liệu nằm ngay trong object, không cấp phát heap, và destructor được gọi đúng. visit nhận một hàm xử lý được mọi kiểu, đọc chỉ số rồi gọi đúng bản. Quên một kiểu thì không biên dịch được.
@detail
Kích thước bằng kiểu lớn nhất, cộng chỉ số và phần đệm căn lề.

Mẫu `overload{...}` gom nhiều lambda thành một object có nhiều `operator()`.
@follow Lấy giá trị ra bằng cách nào khác? :: `std::get<T>` ném `bad_variant_access` nếu sai kiểu; `std::get_if<T>` nhận con trỏ và trả `nullptr` nếu sai.
@trap Nói variant cấp phát heap.
@key
- union có chỉ số
- không heap
- xử lý đủ mọi kiểu
- get, get_if

### [ss-visitor] [middle] Visitor pattern giải quyết vấn đề gì? Vì sao gọi là double dispatch?
@short
Khi có một cây kiểu ổn định và hay thêm phép toán mới, như in, tính giá trị, tối ưu trên cây biểu thức. Thêm hàm ảo thì mỗi phép toán phải sửa mọi class. Visitor đưa phép toán ra một class riêng. Double dispatch là vì hàm được gọi phụ thuộc hai kiểu lúc chạy: kiểu của nút và kiểu của visitor, nên cần hai lần gọi ảo.
@detail
C++ chỉ chọn hàm lúc chạy theo **một** object, là object đứng trước dấu chấm. Kiểu của tham số được chọn lúc biên dịch. Vì vậy `accept` phải có mặt trong từng class con: ở đó `*this` mới có kiểu tĩnh chính xác.
@follow Vì sao không viết accept một lần ở class cha? :: Vì ở class cha, `*this` có kiểu là class cha, nên overload được chọn luôn là bản cho class cha. CRTP giúp tránh lặp lại.
@trap Không giải thích được vì sao cần tới hai lần gọi.
@key
- cây kiểu ổn định
- thêm phép toán
- hai kiểu lúc chạy
- accept ở từng class

### [ss-fsm] [middle] Thiết kế máy trạng thái cho một kết nối mạng.
@short
Trước hết em liệt kê trạng thái và sự kiện thành bảng, để thấy ô nào không hợp lệ. Mỗi trạng thái là một struct chỉ chứa dữ liệu của nó, ví dụ Connecting có số lần thử, Online có socket. Hàm chuyển nhận trạng thái và sự kiện rồi trả về trạng thái mới, không có tác dụng phụ, nên test rất dễ. Phần gửi nhận mạng để ở ngoài.
@detail
Sự kiện không hợp lệ phải có quy định rõ: bỏ qua, ghi log hay báo lỗi. Đừng để `default` im lặng.

Hết giờ chờ cũng là một **sự kiện**, đưa vào từ ngoài, không gọi `sleep` bên trong.
@follow Nhiều thread cùng gửi sự kiện thì sao? :: Đưa hết vào một hàng đợi và cho một thread xử lý, nên máy trạng thái không cần khóa.
@trap Dùng nhiều biến bool rời nhau.
@key
- bảng trạng thái và sự kiện
- dữ liệu theo trạng thái
- hàm chuyển thuần túy
- sự kiện không hợp lệ

### [sp-virtual-template] [senior] Khi nào chọn giao diện ảo, template, hay std::variant để có đa hình?
@short
Giao diện ảo khi tập kiểu mở, cần thêm kiểu mới hoặc nạp plugin khi đang chạy. Template khi kiểu biết lúc biên dịch và cần tốc độ, đổi lại code nằm trong header và biên dịch lâu. variant khi tập kiểu đóng và nhỏ: không cấp phát heap, và compiler báo nếu quên xử lý một kiểu. std::function khi chỉ cần đúng một hành vi.
@detail
Đây là *expression problem*: hàm ảo dễ thêm **kiểu**, khó thêm **phép toán**. `variant` với `visit` thì ngược lại.
@follow Đổi từ hàm ảo sang variant có luôn nhanh hơn không? :: Không. Lợi chính là dữ liệu nằm liền nhau trong vector. Nếu các kiểu chênh cỡ nhiều thì variant phí bộ nhớ vì phải bằng kiểu lớn nhất. Phải đo.
@trap Mặc định một cách cho mọi bài toán.
@key
- tập kiểu mở, đóng
- lúc chạy, lúc biên dịch
- heap, inline
- expression problem

### [ss-hot-loop] [senior] Vòng lặp xử lý một triệu object đa hình đang chậm. Bạn làm gì?
@short
Em đo trước để biết chậm vì đâu. Thường không phải do bản thân lời gọi ảo, mà do object nằm rải rác trên heap nên cache miss, và do không inline được. Cách sửa tốt nhất là gom object cùng kiểu vào các vector riêng, rồi chạy từng vector: dữ liệu liền nhau, nhánh dễ đoán và vòng lặp vector hóa được. Không gom được thì thử variant trong một vector.
@detail
Các bước theo thứ tự công sức: sắp xếp theo kiểu để CPU đoán nhánh gián tiếp đúng hơn; `final` để compiler bỏ lời gọi ảo khi biết kiểu; vector riêng cho từng kiểu; đổi sang *struct of arrays*.

Xem thêm bài [Cache, pipeline](#/vi/l/cpu-cache).
@follow Khi phải giữ đúng thứ tự xử lý ban đầu thì sao? :: Không gom theo kiểu được. Khi đó dùng variant hoặc type erasure có buffer nhỏ để dữ liệu nằm liền nhau, chấp nhận nhánh khó đoán hơn.
@trap Đổi hết sang template mà không đo.
@key
- đo trước
- cache miss, không inline
- vector riêng từng kiểu
- variant, final

## 7. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Strategy: nơi gọi chọn. State: object tự chuyển.
2. Strategy trong C++ thường chỉ là một lambda. `std::sort` là ví dụ.
3. Thêm kiểu: hàm ảo. Thêm phép toán: `variant` và `visit`.
4. Visitor cổ điển cần hai lần gọi ảo, vì C++ chỉ chọn hàm theo một object.
5. NVI: public không ảo, private ảo.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| to swap out | xoáp ao | You can swap out the algorithm at run time. |
| transition | tran-ZÍ-shừn | Each event triggers a state transition. |
| exhaustive | ig-ZO-xtiv | std::visit gives you an exhaustive check. |
| double dispatch | đíp-xpát | Visitor simulates double dispatch. |
| open set | | Virtual functions suit an open set of types. |

**Đọc thêm:** [cppreference: std::variant](https://en.cppreference.com/w/cpp/utility/variant) · [cppreference: std::visit](https://en.cppreference.com/w/cpp/utility/variant/visit) · [Game Programming Patterns: State](https://gameprogrammingpatterns.com/state.html)
