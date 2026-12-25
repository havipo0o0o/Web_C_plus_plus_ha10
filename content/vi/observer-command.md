# Observer và Command
@hook Observer trả lời "ai cần biết khi việc này xảy ra?", Command trả lời "làm sao cất một việc lại để làm sau, hoặc làm ngược lại?". Trong C++, cả hai đều dễ sai ở cùng một chỗ: callback chạy khi object nó cần đã chết.

## Tổng quan

Hai câu chuyện quen thuộc:

**Đăng ký kênh.** Bạn bấm "đăng ký" một kênh video. Khi có video mới, kênh báo cho mọi người đăng ký. Chủ kênh không cần biết bạn là ai, và bạn không phải vào xem mỗi giờ. Đó là **Observer**.

**Phiếu gọi món.** Bạn gọi món, người phục vụ ghi ra phiếu. Tờ phiếu được kẹp lên bếp, xếp hàng, làm sau, hoặc hủy đi. Lời gọi món từ một câu nói đã thành một **vật cầm được**. Đó là **Command**.

Cả hai dựa trên *callback* (hàm gọi lại): bạn đưa cho người khác một hàm để họ gọi sau. Vì "gọi **sau**", câu hỏi quan trọng nhất của bài là: tới lúc đó, những thứ hàm cần dùng có **còn sống** không?

```map
Observer :: Có chuyện thì báo cho mọi bên đã đăng ký.
Khi bên nghe chết trước :: Lỗi hay gặp nhất, và cách để tự gỡ.
Command :: Biến một việc thành object: cất, chạy sau, hoàn tác.
Hàng đợi sự kiện :: Không gọi ngay, mà xếp hàng xử lý lần lượt.
```

## 1. Observer

### Là gì

**Observer** (người quan sát) có hai vai:

- **Subject** (bên phát): nơi có chuyện xảy ra. Nó giữ danh sách các bên cần báo.
- **Observer** (bên nghe): đăng ký vào danh sách, và được gọi khi có chuyện.

Điểm mấu chốt là bên phát **không biết** bên nghe là ai. Thêm một bên nghe mới thì không phải sửa bên phát.

Bạn đã gặp nó nhiều lần: nút bấm trong giao diện, signal và slot của Qt, cảm biến có số mới thì báo cho cả màn hình lẫn bộ ghi log.

### Cách dùng

```cpp run
#include <functional>
#include <iostream>
#include <utility>
#include <vector>

class Thermometer {                               // bên phát
public:
    void onChange(std::function<void(int)> f) { listeners_.push_back(std::move(f)); }
    void set(int t) {
        if (t == temp_) return;                   // không đổi thì không báo
        temp_ = t;
        for (auto& f : listeners_) f(temp_);      // gọi lần lượt từng bên
    }
private:
    int temp_ = 0;
    std::vector<std::function<void(int)>> listeners_;
};

int main() {
    Thermometer t;
    t.onChange([](int v) { std::cout << "screen: " << v << "\n"; });
    t.onChange([](int v) { if (v > 80) std::cout << "alarm!\n"; });
    t.set(25);
    t.set(25);                                    // giống giá trị cũ: im lặng
    t.set(90);
}
```
```output
screen: 25
screen: 90
alarm!
```

`Thermometer` không hề nhắc tới màn hình hay còi báo. Hai thứ đó tự đăng ký ở `main`. Muốn thêm bộ ghi log, bạn thêm một dòng `onChange` nữa.

**Gửi gì trong thông báo?** Có hai kiểu:

| | Đẩy (*push*) | Kéo (*pull*) |
|---|---|---|
| Báo thế nào | gửi luôn dữ liệu: `f(90)` | chỉ báo "có thay đổi", bên nghe tự hỏi lại |
| Hợp khi | dữ liệu nhỏ | dữ liệu lớn, hoặc mỗi bên cần một phần khác nhau |

### Bên dưới

Ở mẫu trên, "báo cho mọi người" chỉ là một **vòng `for` gọi hàm**. Không có thread mới, không có phép màu. Từ đó suy ra vài điều:

- `set` chỉ trả về khi **mọi** bên nghe đã chạy xong. Một bên ngủ 2 giây thì bên phát cũng đứng 2 giây.
- Bên nghe ném exception thì nó bay ngược vào `set`, và các bên phía sau **không được báo**.
- Bên nghe chạy trên **thread của bên phát**.

Ba cách viết phần callback:

| | Con trỏ hàm | Class có hàm ảo | `std::function` |
|---|---|---|---|
| Mang theo dữ liệu | không | có | có, qua capture |
| Nhiều sự kiện liên quan (`onOpen`, `onData`, `onClose`) | rời rạc | **gọn nhất** | mỗi sự kiện một biến |
| Một sự kiện đơn lẻ | được | phải viết cả class | **gọn nhất** |
| Có thể cấp phát heap | không | tùy cách tạo | có, khi capture lớn |

### Khi nào dùng

- Một chuyện xảy ra, **nhiều** nơi quan tâm, và danh sách đó còn thay đổi.
- Muốn phần lõi không phụ thuộc vào giao diện hay log.
- Nếu chỉ có đúng một bên nghe và không bao giờ đổi: gọi thẳng hàm. Đọc code dễ hơn, vì bấm vào là tới nơi.

### Lỗi hay gặp

**Vòng lặp báo qua báo lại.** A đổi thì báo B, B đổi theo rồi lại báo A, mãi mãi. Dòng `if (t == temp_) return;` ở mẫu trên chính là để cắt vòng này: chỉ báo khi giá trị **thật sự khác**.

**Sửa danh sách trong lúc đang duyệt.** Một bên nghe, ngay khi được gọi, lại đăng ký thêm bên nghe khác:

```cpp bad run asan expect=AddressSanitizer
#include <functional>
#include <iostream>
#include <vector>

int main() {
    std::vector<std::function<void()>> listeners;
    listeners.push_back([&] {
        listeners.push_back([] { std::cout << "new\n"; });   // vector dời chỗ
    });
    listeners.push_back([] { std::cout << "second\n"; });
    for (auto& f : listeners) f();  // bên thứ hai được đọc từ vùng nhớ cũ
}
```

`push_back` làm vector chuyển sang vùng nhớ mới, còn vòng `for` vẫn trỏ vào vùng cũ. Gỡ đăng ký trong callback cũng gây lỗi tương tự, và còn hủy luôn chính cái lambda **đang chạy**. Cách chữa: duyệt trên một **bản copy** của danh sách.

**Giữ mutex trong lúc gọi callback.** Bên nghe gọi lại `onChange` hoặc hàm gỡ, và hàm đó cần chính mutex này: tự khóa mình, [deadlock](#/vi/l/deadlock-condvar). Khóa, copy danh sách, **nhả khóa**, rồi mới gọi.

## 2. Khi bên nghe chết trước

### Là gì

Bên phát thường sống lâu (cửa sổ chính, cảm biến), bên nghe thì đến rồi đi (một hộp thoại). Hộp thoại đóng lại mà quên gỡ đăng ký thì trong danh sách còn một **địa chỉ chết**.

```diagram observer-lifetime
1. `Subject` giữ con trỏ tới hai bên nghe. Có sự kiện thì gọi lần lượt.
2. `B` bị hủy mà quên gỡ. Danh sách vẫn giữ địa chỉ cũ.
3. Lần báo tiếp theo đi vào vùng nhớ đã giải phóng: use-after-free.
4. Cách sửa: `connect` trả về một object `Connection`. `B` hủy thì `Connection` hủy theo và tự gỡ.
```

Trong code, lỗi trông rất vô hại:

```cpp bad run asan expect=AddressSanitizer
#include <functional>
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Button {
    std::vector<std::function<void()>> slots;
    void click() { for (auto& f : slots) f(); }
};
struct Dialog {
    std::string title = "a dialog with a long title";
    explicit Dialog(Button& b) {
        // giữ địa chỉ của Dialog
        b.slots.push_back([this] { std::cout << title << "\n"; });
    }
};

int main() {
    Button b;
    auto d = std::make_unique<Dialog>(b);
    b.click();                                    // tốt
    d.reset();                                    // đóng hộp thoại
    b.click();  // Button vẫn gọi vào Dialog đã chết
}
```

`[this]` chỉ capture một con trỏ. Nó không giữ cho `Dialog` sống.

### Cách dùng

Cách chắc nhất trong C++ là để **destructor làm việc gỡ**, theo đúng tinh thần [RAII](#/vi/l/raii-exceptions). Hàm đăng ký trả về một object `Connection`. Object đó còn thì còn đăng ký, object đó chết thì tự gỡ.

```cpp good run
#include <functional>
#include <iostream>
#include <map>
#include <memory>
#include <utility>

class Button {
    using Slots = std::map<int, std::function<void()>>;
public:
    class Connection {
    public:
        Connection(std::weak_ptr<Slots> s, int id) : slots_(std::move(s)), id_(id) {}
        // move xong, weak_ptr nguồn thành rỗng
        Connection(Connection&&) = default;
        ~Connection() { if (auto s = slots_.lock()) s->erase(id_); }
    private:
        std::weak_ptr<Slots> slots_;  // Button chết trước cũng không sao
        int id_;
    };
    [[nodiscard]] Connection onClick(std::function<void()> f) {
        slots_->emplace(next_, std::move(f));
        return Connection(slots_, next_++);
    }
    void click() {
        auto copy = *slots_;                      // duyệt trên bản copy
        for (auto& [id, f] : copy) if (slots_->count(id)) f();
    }
private:
    std::shared_ptr<Slots> slots_ = std::make_shared<Slots>();
    int next_ = 0;
};

int main() {
    Button b;
    auto save = b.onClick([] { std::cout << "save "; });
    {
        auto beep = b.onClick([] { std::cout << "beep "; });
        b.click();
        std::cout << "\n";
    }                                             // beep ra khỏi khối: tự gỡ
    b.click();
    std::cout << "\n";
}
```
```output
save beep 
save 
```

Từng chi tiết đều có lý do:

- **`std::map<int, ...>`**: mỗi đăng ký có một số riêng, nên gỡ đúng cái cần gỡ mà không ảnh hưởng cái khác.
- **`weak_ptr` trong `Connection`**: nếu `Button` chết trước thì `lock()` trả về rỗng, và destructor không làm gì.
- **`[[nodiscard]]`**: gọi `b.onClick(...)` mà bỏ kết quả đi thì `Connection` chết ngay ở cuối dòng, callback không bao giờ chạy. Từ khóa này làm compiler cảnh báo.
- **bản copy và `count(id)`**: callback được phép gỡ chính nó hoặc gỡ bên khác trong lúc đang báo.

### Bên dưới

**Đặt `Connection` ở đâu trong class?** Thành viên bị hủy theo thứ tự **ngược** với lúc khai báo ([bài class](#/vi/l/classes-oop)). Vì vậy hãy khai báo nó **cuối cùng**, để nó bị hủy **đầu tiên**:

```cpp good
class Dialog {
    std::string title_;                           // callback dùng tới
    Button::Connection click_;  // cuối cùng: gỡ trước, rồi title_ mới bị hủy
};
```

**Nhiều thread thì khó hơn.** Thread phát đã copy danh sách và sắp gọi. Đúng lúc đó thread kia gỡ đăng ký rồi hủy object. Callback vẫn chạy, trên một object đã chết. Có hai cách chắc chắn:

1. Hàm gỡ **chờ** cho tới khi callback đang chạy kết thúc rồi mới trả về.
2. Callback giữ `weak_ptr` tới object, và `lock()` trước khi dùng. Lock được thì object chắc chắn sống tới khi callback xong.

### Khi nào dùng

| | Con trỏ thô | `weak_ptr` | `Connection` kiểu RAII |
|---|---|---|---|
| Bên nghe chết trước | lỗi, hành vi không xác định | bỏ qua được | tự gỡ |
| Yêu cầu | nhớ tự gỡ | bên nghe phải nằm trong `shared_ptr` | giữ object `Connection` |
| Dùng với lambda | được, nhưng nguy hiểm | hơi dài dòng | dễ |
| Dọn danh sách | thủ công | lúc báo mới phát hiện | ngay lúc hủy |

Chọn `Connection` làm mặc định. Thêm `weak_ptr` khi có nhiều thread.

### Lỗi hay gặp

**Giữ bên nghe bằng `shared_ptr` cho "an toàn".** Khi đó danh sách giữ cho hộp thoại **sống mãi**: đóng rồi mà vẫn còn trong bộ nhớ và vẫn nhận sự kiện. Nếu hộp thoại cũng giữ nút bấm thì thành vòng, leak luôn.

**Gỡ trong destructor của class cha.** Lúc destructor của class cha chạy thì phần của class con đã bị hủy rồi. Thread khác gọi vào đúng khoảng đó là gặp object hủy dở. Phải gỡ ở class con ngoài cùng, hoặc trước khi bắt đầu hủy.

**Lambda capture tham chiếu tới biến cục bộ.** `[&count] { ++count; }` rồi hàm kết thúc: `count` không còn. Callback sống lâu hơn hàm thì capture **bản sao**, hoặc `shared_ptr`.

## 3. Command

### Là gì

**Command** (lệnh) biến **một việc cần làm** thành **một object**. Một lời gọi hàm bình thường xảy ra rồi biến mất. Một object thì cất được, xếp hàng được, ghi log được, gửi sang thread khác được, và **hoàn tác** được.

### Cách dùng

**Không cần hoàn tác** thì `std::function<void()>` đã là một Command:

```cpp run
#include <functional>
#include <iostream>
#include <queue>

int main() {
    std::queue<std::function<void()>> jobs;       // phiếu gọi món kẹp trên bếp
    jobs.push([] { std::cout << "noodles\n"; });
    jobs.push([] { std::cout << "tea\n"; });
    std::cout << jobs.size() << " orders waiting\n";
    while (!jobs.empty()) {
        jobs.front()();                           // lấy việc đầu hàng rồi gọi nó
        jobs.pop();
    }
}
```
```output
2 orders waiting
noodles
tea
```

Hai lambda được cất từ trước, tới vòng `while` mới chạy. Hàng đợi việc của [thread pool](#/vi/l/process-thread-ipc) chính là thứ này, thêm một mutex.

**Cần hoàn tác** thì mỗi lệnh phải biết làm ngược, nên dùng class:

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

struct Command {
    virtual ~Command() = default;
    virtual void execute() = 0;
    virtual void undo() = 0;
};
class Append : public Command {
public:
    Append(std::string& doc, std::string text) : doc_(doc), text_(std::move(text)) {}
    void execute() override { doc_ += text_; }
    // bỏ đúng phần đã thêm
    void undo() override { doc_.erase(doc_.size() - text_.size()); }
private:
    std::string& doc_;                            // làm việc trên tài liệu nào
    std::string text_;                            // dữ liệu để làm và làm ngược
};

int main() {
    std::string doc;
    std::vector<std::unique_ptr<Command>> done;   // các lệnh đã chạy
    auto run = [&](std::unique_ptr<Command> c) { c->execute(); done.push_back(std::move(c)); };

    run(std::make_unique<Append>(doc, "Hello"));
    run(std::make_unique<Append>(doc, " world"));
    std::cout << doc << "\n";
    done.back()->undo();                          // Ctrl+Z
    done.pop_back();
    std::cout << doc << "\n";
}
```
```output
Hello world
Hello
```

`done` là một [ngăn xếp](#/vi/l/linked-stack-queue): lệnh chạy sau được hoàn tác trước. `main` không biết `Append` làm gì, nó chỉ biết `execute` và `undo`.

### Bên dưới

Muốn có thêm **redo** (làm lại) thì cần hai ngăn xếp:

```diagram undo-stacks
1. Chạy hai lệnh: cả hai nằm trên ngăn undo, lệnh mới nhất ở trên cùng.
2. Undo: lấy lệnh trên cùng, gọi `undo()`, rồi chuyển nó sang ngăn redo.
3. Redo: lấy từ ngăn redo, gọi lại `execute()`, rồi chuyển về ngăn undo.
4. Đã undo `+ Bob`, rồi người dùng gõ `+ Ann`. Ngăn redo phải **xóa sạch**.
```

**Vì sao phải xóa ngăn redo ở bước 4?** Lệnh `+ Bob` được ghi khi tài liệu là `Hi`. Bây giờ tài liệu là `Hi Ann`. Làm lại một lệnh trên trạng thái nó không hề biết thì kết quả có thể sai, ví dụ một lệnh "xóa ký tự thứ 5". Bạn sẽ tự viết đủ undo và redo ở phần luyện code cuối trang.

**Hai cách lưu để hoàn tác:**

| | Lưu cách làm ngược | Lưu cả trạng thái cũ (*memento*) |
|---|---|---|
| Ví dụ | "xóa 6 ký tự cuối" | chụp lại toàn bộ tài liệu |
| Bộ nhớ | ít | nhiều |
| Khó viết | mỗi lệnh phải tự nghĩ cách ngược | dễ, không sai được |
| Hợp với | tài liệu lớn, lệnh đơn giản | dữ liệu nhỏ, phép biến đổi khó đảo |

### Khi nào dùng

| | Lệnh dạng class | `std::function` |
|---|---|---|
| Hoàn tác | có | không |
| Có tên, ghi log, lưu ra file | dễ | khó, lambda không có tên |
| Code phải viết | nhiều | một dòng |

- Hàng đợi việc, callback, hẹn giờ: `std::function`.
- Trình soạn thảo, phần mềm vẽ, game cần quay lại: class.
- Từ C++23 có `std::move_only_function`, nhận được lambda đang giữ `unique_ptr`. `std::function` thì không nhận, vì nó đòi copy được.

### Lỗi hay gặp

**Undo về một giá trị đoán mò.** Lệnh không lưu trạng thái cũ, nên khi hoàn tác thì trả về giá trị "mặc định":

```cpp bad run
#include <iostream>
#include <string>

struct SetColor {
    std::string& color;
    std::string next;
    void execute() { color = next; }
    void undo() { color = "white"; }              // chắc trước đó là trắng?
};

int main() {
    std::string color = "red";
    SetColor c{color, "blue"};
    c.execute();
    c.undo();
    std::cout << color << "\n";                   // phải là red
}
```
```output
white
```

Sửa: thêm `std::string old;`, và trong `execute` viết `old = color;` **trước khi** đổi. Phải lưu lúc `execute`, không phải trong constructor, vì từ lúc tạo tới lúc chạy thì màu có thể đã đổi.

**Lệnh giữ tham chiếu tới thứ chết trước nó.** `Append` giữ `std::string& doc_`. Nếu tài liệu đóng lại mà ngăn undo còn, lần undo tiếp theo là use-after-free. Để ngăn undo nằm **trong** tài liệu, chúng sẽ sống chết cùng nhau.

**Để lịch sử dài vô hạn.** Mỗi lệnh dán ảnh giữ một bản ảnh 10 MB thì 100 lệnh là 1 GB. Giới hạn số bước hoặc tổng dung lượng, và bỏ dần lệnh cũ nhất.

## 4. Hàng đợi sự kiện

### Là gì

**Hàng đợi sự kiện** (*event queue*) là khi bên phát không gọi thẳng bên nghe. Nó **bỏ sự kiện vào hàng** rồi đi tiếp. Một vòng lặp lấy từng sự kiện ra xử lý lần lượt, gọi là **event loop**.

Giống như gửi tin nhắn thay vì gọi điện. Gọi điện thì người kia phải nghe ngay và bạn phải chờ. Nhắn tin thì bạn gửi xong là làm việc khác, họ đọc sau.

### Cách dùng

Một lợi ích ít người ngờ tới là **giữ đúng thứ tự**. Ví dụ dưới: bên nghe thứ nhất, khi thấy giá trị 1, liền đổi nó thành 2. Bên nghe thứ hai là màn hình, chỉ in ra.

```cpp run
#include <functional>
#include <iostream>
#include <queue>
#include <utility>
#include <vector>

struct Direct {                                   // gọi ngay
    std::vector<std::function<void(int)>> subs;
    void send(int v) { for (auto& f : subs) f(v); }
};
struct Queued {                                   // xếp hàng, xử lý sau
    std::vector<std::function<void(int)>> subs;
    std::queue<int> events;
    void send(int v) { events.push(v); }
    void run() {
        while (!events.empty()) {
            int v = events.front();
            events.pop();
            for (auto& f : subs) f(v);
        }
    }
};

template <class Bus> void wire(Bus& bus) {
    // 1 thì đổi thành 2
    bus.subs.push_back([&bus](int v) { if (v == 1) bus.send(2); });
    bus.subs.push_back([](int v) { std::cout << v << " "; });         // màn hình
}

int main() {
    Direct d;
    wire(d);
    d.send(1);
    std::cout << "<- direct\n";

    Queued q;
    wire(q);
    q.send(1);
    q.run();
    std::cout << "<- queued\n";
}
```
```output
2 1 <- direct
1 2 <- queued
```

Với `Direct`, đi theo từng bước:

1. `send(1)` gọi bên thứ nhất. Nó gọi tiếp `send(2)` **lồng bên trong**.
2. `send(2)` báo cho cả hai bên, nên màn hình in `2`.
3. Quay lại vòng lặp cũ, màn hình mới nhận `1`.

Màn hình dừng ở số `1` trong khi giá trị thật là `2`. Với `Queued`, sự kiện `2` phải chờ `1` xử lý xong hẳn, nên thứ tự luôn đúng.

### Bên dưới

| | Gọi thẳng | Qua hàng đợi |
|---|---|---|
| Bên phát phải chờ | có, tới khi mọi bên xong | không |
| Chạy trên thread | của bên phát | của vòng lặp |
| Lỗi của bên nghe | bay ngược về bên phát | bên phát không biết |
| Dữ liệu | dùng tham chiếu được | phải **copy** vào sự kiện |
| Dò lỗi | nhìn call stack là thấy | call stack chỉ có vòng lặp |

Nếu nhiều thread cùng bỏ vào một hàng, cần mutex và `condition_variable`. Đó đúng là [hàng đợi producer và consumer](#/vi/l/deadlock-condvar).

**Pub-sub** đi thêm một bước: có một **trung gian** đứng giữa, bên gửi và bên nhận không biết nhau, có thể ở hai máy khác nhau. Ví dụ là MQTT, ZeroMQ, Kafka.

### Khi nào dùng

- Bên nghe chậm và đang làm chậm bên phát.
- Hai bên ở hai thread khác nhau. Giao diện đồ họa thường bắt buộc: chỉ thread chính được vẽ, thread khác phải gửi sự kiện tới.
- Báo lồng nhau gây sai thứ tự như ví dụ trên.

### Lỗi hay gặp

**Bỏ tham chiếu vào sự kiện.**

```cpp bad
void onMessage(EventLoop& loop) {
    std::string text = readMessage();
    loop.post([&text] { show(text); });           // tới lúc chạy, text đã chết
}
```

Viết `[text = std::move(text)]` để sự kiện mang theo dữ liệu của chính nó.

**Hàng đợi không giới hạn.** Bên gửi nhanh hơn bên xử lý thì hàng dài mãi cho tới khi hết bộ nhớ. Đặt giới hạn, và chọn trước: khi đầy thì bên gửi **chờ**, bỏ sự kiện **cũ nhất**, hay bỏ sự kiện **mới**. Màn hình thì bỏ cái cũ được. Giao dịch tiền thì không được bỏ cái nào.

**Tưởng trạng thái vẫn như lúc gửi.** Sự kiện "người dùng 5 đăng nhập" được xử lý sau 2 giây, lúc đó người dùng 5 có thể đã thoát. Khi xử lý phải kiểm tra lại, hoặc ghi đủ dữ liệu vào sự kiện từ đầu.

## 5. Kết hợp và so sánh

### Ba ý tưởng trong một chương trình

Nút bấm tạo ra **lệnh**, lệnh nằm trong **hàng đợi**, tài liệu đổi thì báo cho màn hình qua **Observer**:

```cpp run
#include <functional>
#include <iostream>
#include <queue>
#include <string>
#include <utility>

class Document {                                  // subject
public:
    void onChange(std::function<void(const std::string&)> f) { changed_ = std::move(f); }
    void append(const std::string& s) {
        text_ += s;
        if (changed_) changed_(text_);
    }
private:
    std::string text_;
    std::function<void(const std::string&)> changed_;
};
class EventLoop {
public:
    // command
    void post(std::function<void()> job) { jobs_.push(std::move(job)); }
    void run() {
        while (!jobs_.empty()) {
            // lấy ra trước, vì job có thể post thêm
            auto job = std::move(jobs_.front());
            jobs_.pop();
            job();
        }
    }
private:
    std::queue<std::function<void()>> jobs_;
};

int main() {
    Document doc;  // sống lâu hơn các lệnh dùng tới nó
    EventLoop loop;
    doc.onChange([](const std::string& t) { std::cout << "screen: " << t << "\n"; });
    loop.post([&doc] { doc.append("Hi"); });
    loop.post([&doc] { doc.append(" Bob"); });
    std::cout << "two clicks, nothing has run yet\n";
    loop.run();
}
```
```output
two clicks, nothing has run yet
screen: Hi
screen: Hi Bob
```

Đây là bộ khung thu nhỏ của mọi chương trình có giao diện: sự kiện vào hàng, vòng lặp lấy ra chạy, dữ liệu đổi thì màn hình vẽ lại.

`std::move(jobs_.front())` rồi `pop` **trước khi** gọi là có chủ ý. Trong lúc chạy, `job` có thể `post` thêm việc, nên không nên để nó vừa chạy vừa nằm trong hàng.

### Phân biệt

| | Observer | Command | Hàng đợi sự kiện |
|---|---|---|---|
| Câu hỏi | **ai** cần biết? | **việc gì** cần làm? | **khi nào** làm? |
| Object đại diện cho | người nghe | một việc | thứ tự |
| Số bên nhận | nhiều | một | tùy |
| Rủi ro chính | bên nghe chết trước | không đủ dữ liệu để hoàn tác | dữ liệu cũ, hàng đầy |

### Bốn câu phải trả lời khi nhận callback

Khi viết một hàm nhận callback, hãy ghi rõ trong tài liệu. Đây cũng là dàn ý rất tốt khi interviewer bảo bạn thiết kế:

1. Callback chạy ở **thread nào**?
2. Các bên nghe được gọi theo **thứ tự** nào, hay không hứa gì?
3. **Trong lúc** chạy callback có được đăng ký thêm hoặc gỡ không?
4. Gỡ xong rồi, có chắc callback **không chạy nữa** không?

## 6. Câu hỏi phỏng vấn

### [oc-observer-what] [fresher] Observer pattern là gì? Bạn gặp nó ở đâu?
@short
Một object giữ danh sách những bên quan tâm và gọi họ khi có thay đổi, mà không cần biết họ là ai. Nhờ vậy thêm một bên nghe mới thì không phải sửa bên phát. Ví dụ là signal và slot trong Qt, sự kiện bấm nút, hoặc cảm biến có giá trị mới thì báo cho màn hình và bộ ghi log.
@detail
Hai kiểu gửi: *push* gửi luôn dữ liệu; *pull* chỉ báo có thay đổi, bên nghe tự đọc.
@follow Observer khác pub-sub thế nào? :: Observer thì subject giữ trực tiếp danh sách bên nghe. Pub-sub có một trung gian ở giữa, hai bên không biết nhau và thường chạy bất đồng bộ.
@trap Chỉ định nghĩa mà không cho ví dụ.
@key
- danh sách bên nghe
- không biết cụ thể là ai
- push và pull
- ví dụ thực tế

### [oc-command-what] [fresher] Command pattern dùng để làm gì?
@short
Biến một việc cần làm thành object, để cất lại, xếp hàng, ghi log, chạy ở thread khác hoặc hoàn tác. Ví dụ mỗi thao tác trong trình soạn thảo là một command có execute và undo, và chương trình giữ một ngăn xếp các command đã chạy. Nếu không cần undo thì trong C++ em chỉ dùng std::function.
@detail
Nút bấm, phím tắt và menu có thể cùng dùng một command, nên logic chỉ viết một lần.
@follow Thread pool liên quan gì? :: Hàng đợi của thread pool chứa các command: mỗi phần tử là một việc, worker lấy ra và chạy mà không biết việc đó là gì.
@trap Nói Command giống hệt con trỏ hàm mà quên phần dữ liệu đi kèm.
@key
- việc cần làm thành object
- execute, undo
- hàng đợi, ghi log
- std::function

### [oc-undo] [junior] Thiết kế undo và redo thế nào?
@short
Em dùng hai ngăn xếp. Chạy một command thì đẩy vào ngăn undo và xóa sạch ngăn redo. Undo thì lấy command trên cùng, gọi undo, rồi chuyển sang ngăn redo. Redo thì ngược lại. Mỗi command tự lưu đủ dữ liệu để đảo ngược, và nên giới hạn số bước để không tốn bộ nhớ mãi.
@detail
Khi một thao tác không đảo ngược được bằng phép tính, ví dụ làm mờ ảnh, thì lưu bản chụp trạng thái cũ. Đó là pattern **Memento**. Có thể kết hợp: lưu bản chụp mỗi N bước, ở giữa chỉ lưu command.
@follow Vì sao phải xóa ngăn redo khi có thao tác mới? :: Vì các command ở đó được ghi khi tài liệu ở trạng thái khác. Áp dụng lại lên trạng thái mới có thể sai.
@trap Quên xóa ngăn redo.
@key
- hai ngăn xếp
- lưu đủ để đảo ngược
- thao tác mới xóa redo
- giới hạn số bước

### [oc-push-pull] [junior] Callback bằng con trỏ hàm, giao diện ảo, hay std::function?
@short
Con trỏ hàm thì nhẹ nhất nhưng không mang theo dữ liệu, chỉ hợp với API kiểu C. Giao diện ảo hợp khi có nhiều sự kiện liên quan với nhau, như onOpen, onData, onClose. std::function hợp khi chỉ có một sự kiện, vì nhận được lambda có capture. Đổi lại nó có thể cấp phát heap khi capture lớn.
@detail
Cỡ capture mà `std::function` giữ được không cần heap tùy thư viện: libstdc++ là 16 byte và kiểu đó phải copy được theo kiểu trivial.

C++26 có thêm `std::function_ref`: chỉ mượn, không sở hữu, nên chỉ hợp cho tham số dùng ngay trong lời gọi.
@follow Truyền hàm thành viên làm callback thế nào? :: Bọc bằng lambda: `[this] { onClick(); }`, và phải bảo đảm this còn sống khi callback chạy.
@trap Bỏ qua chuyện vòng đời của thứ được capture.
@key
- con trỏ hàm không có dữ liệu
- giao diện cho nhóm sự kiện
- std::function cho một sự kiện
- có thể cấp phát heap

### [sp-observer] [middle] Cài Observer trong C++ cần chú ý gì?
@short
Vấn đề chính là vòng đời: người nghe có thể bị hủy trước, và con trỏ thô trong danh sách thành dangling. Em trả về một object kết nối kiểu RAII, tự gỡ khi bị hủy, hoặc giữ weak_ptr và lock trước khi gọi. Ngoài ra callback có thể tự gỡ mình, nên phải duyệt trên bản copy, và nếu nhiều thread thì không giữ khóa khi gọi callback.
@detail
Subject cũng có thể bị hủy trước người nghe, nên object kết nối phải giữ `weak_ptr` tới danh sách, không phải con trỏ thô.
@follow Vì sao không giữ shared_ptr tới người nghe? :: Vì khi đó danh sách giữ người nghe sống mãi, và nếu người nghe cũng giữ subject thì thành vòng tham chiếu, gây leak.
@trap Chỉ vẽ sơ đồ class mà không nhắc tới vòng đời.
@key
- vòng đời, dangling
- kết nối RAII, weak_ptr
- duyệt bản copy
- không giữ khóa khi gọi

### [oc-reentrancy] [middle] Callback tự gỡ mình trong lúc đang được gọi. Chuyện gì xảy ra?
@short
Nếu duyệt trực tiếp trên danh sách thì có hai lỗi. Iterator mất hiệu lực, và chính object hàm đang chạy bị hủy giữa chừng, nên mọi biến nó capture thành dangling. Em duyệt trên bản copy, để hàm còn sống tới khi chạy xong, và trước mỗi lần gọi thì kiểm tra bên đó còn trong danh sách thật không.
@detail
Copy cả danh sách `std::function` mỗi lần báo có thể tốn vì phải copy capture. Có thể giữ danh sách trong `shared_ptr<const vector>` và thay cả danh sách khi thêm hoặc bớt (*copy-on-write*). Khi đó báo chỉ copy một `shared_ptr`.
@follow Còn callback gây ra sự kiện mới ngay trong lúc báo? :: Báo lồng nhau làm các bên thấy sự kiện sai thứ tự. Đưa sự kiện mới vào hàng đợi và xử lý sau khi báo xong sự kiện hiện tại.
@trap Chỉ nhắc iterator mà quên chính lambda bị hủy.
@key
- iterator mất hiệu lực
- lambda bị hủy khi đang chạy
- duyệt bản copy
- copy-on-write

### [oc-threads] [senior] Observer trong chương trình đa luồng: đảm bảo sau khi disconnect thì callback không chạy nữa?
@short
Có một khoảng hở: thread phát đã copy danh sách và sắp gọi, đúng lúc đó thread kia gọi disconnect rồi hủy object. Copy rồi nhả khóa tránh được deadlock nhưng không tránh được khoảng hở này. Em chọn một trong hai: disconnect chờ tới khi callback đang chạy kết thúc, hoặc callback giữ weak_ptr tới object và lock trước khi dùng.
@detail
Cách chờ phải xử lý trường hợp disconnect được gọi **từ chính callback đó**, nếu không sẽ tự chờ mình mãi: so sánh `std::this_thread::get_id()`.

Cách `weak_ptr` đơn giản hơn: khi `lock()` thành công thì object chắc chắn sống tới hết callback. Boost.Signals2 gọi là *tracking*.

Cách thứ ba: gửi mọi callback về **một thread** duy nhất, rồi connect và disconnect cũng ở thread đó. Qt làm vậy với `QueuedConnection`.
@follow Vì sao gỡ trong destructor của class cha là quá muộn? :: Vì lúc đó phần của class con đã bị hủy. Callback chạy ở thread khác có thể gọi vào object đang hủy dở.
@trap "Có mutex là an toàn."
@key
- khoảng hở sau khi copy
- chờ hoặc weak_ptr
- tự chờ chính mình
- gom về một thread

### [oc-event-queue] [senior] Khi nào chuyển từ gọi trực tiếp sang hàng đợi sự kiện? Cái giá là gì?
@short
Khi bên nghe chậm làm chậm bên phát, khi hai bên ở hai thread, hoặc khi báo lồng nhau gây sai thứ tự. Cái giá là khó theo dõi luồng chạy hơn, dữ liệu phải copy vào sự kiện vì lúc xử lý trạng thái đã đổi, và phải quyết định khi hàng đợi đầy thì chờ, bỏ cái cũ hay bỏ cái mới. Lỗi cũng không báo ngược về bên phát được nữa.
@detail
Chọn cách xử lý khi đầy theo loại dữ liệu: vị trí chuột thì chỉ giữ giá trị mới nhất (*coalescing*); lệnh giao dịch thì phải chờ, không được mất.

Lúc tắt chương trình phải nói rõ: xử lý hết việc còn lại hay bỏ.
@follow Debug hệ thống này thế nào? :: Gắn cho mỗi sự kiện một id và thời điểm tạo, ghi log lúc gửi và lúc xử lý, và theo dõi độ dài hàng đợi. Độ dài tăng dần là dấu hiệu bên xử lý không kịp.
@trap Dùng hàng đợi không giới hạn.
@key
- tách tốc độ hai bên
- copy dữ liệu vào sự kiện
- xử lý khi đầy
- khó theo dõi hơn

## 7. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Observer trong C++ là câu hỏi về **vòng đời**: kết nối RAII hoặc `weak_ptr`.
2. Duyệt trên bản copy. Không giữ khóa khi gọi callback.
3. Command là một việc biến thành object. Không cần undo thì dùng `std::function`.
4. Undo/redo là hai ngăn xếp. Thao tác mới xóa ngăn redo.
5. Hàng đợi sự kiện: copy dữ liệu, có giới hạn, và nói rõ khi đầy thì làm gì.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| to subscribe | xợp-XCRAIB | Listeners subscribe and get a connection object back. |
| to notify | NÂU-ti-fai | The subject notifies its observers in order. |
| re-entrancy | ri-EN-trần-xi | Re-entrancy is a problem if a callback disconnects itself. |
| to queue up | kiu ấp | Commands are queued up and executed later. |
| to revert | ri-VỚT | Each command knows how to revert itself. |

**Đọc thêm:** [cppreference: std::function](https://en.cppreference.com/w/cpp/utility/functional/function) · [cppreference: std::weak_ptr](https://en.cppreference.com/w/cpp/memory/weak_ptr) · [Game Programming Patterns: Command](https://gameprogrammingpatterns.com/command.html)
