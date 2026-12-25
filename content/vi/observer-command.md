# Observer và Command
@hook Observer trả lời "ai cần biết khi việc này xảy ra?", Command trả lời "làm sao cất một việc lại để làm sau, hoặc làm ngược lại?". Trong C++, cả hai đều dễ sai ở cùng một chỗ: callback chạy khi object nó cần đã chết.

## 1. Định nghĩa và cách hoạt động

- **Observer**: một bên (*subject*) giữ danh sách bên nghe (*observer*) và gọi từng bên khi có sự kiện. Subject không biết bên nghe là ai.
- **Command**: đóng gói một việc cần làm thành **object**. Nhờ vậy cất được vào hàng đợi, ghi lại, gửi sang thread khác, hoặc hoàn tác.

Signal/slot của Qt, callback nút bấm, event loop, thread pool và nút Undo đều là hai pattern này.

```diagram observer-lifetime
1. `Subject` giữ con trỏ tới hai bên nghe. Có sự kiện thì gọi lần lượt.
2. `B` bị hủy mà quên gỡ. Danh sách vẫn giữ địa chỉ cũ.
3. Lần báo tiếp theo đi vào vùng nhớ đã giải phóng: use-after-free.
4. Cách sửa: `connect` trả về một object `Connection`. `B` hủy thì `Connection` hủy theo và tự gỡ.
```

### Observer với kết nối RAII

```cpp run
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
        Connection(Connection&&) = default;           // weak_ptr nguồn thành rỗng sau khi move
        ~Connection() { if (auto s = slots_.lock()) s->erase(id_); }
    private:
        std::weak_ptr<Slots> slots_;                  // Button chết trước cũng không sao
        int id_;
    };
    [[nodiscard]] Connection onClick(std::function<void()> f) {
        slots_->emplace(next_, std::move(f));
        return Connection(slots_, next_++);
    }
    void click() {
        auto copy = *slots_;                          // callback có thể gỡ hoặc thêm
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
    }                                                 // beep tự gỡ ở đây
    b.click();
    std::cout << "\n";
}
```
```output
save beep 
save 
```

`[[nodiscard]]` rất quan trọng: nếu bỏ qua giá trị trả về, kết nối bị hủy ngay và callback không bao giờ chạy.

### Command với hoàn tác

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
    void undo() override { doc_.erase(doc_.size() - text_.size()); }   // đủ dữ liệu để làm ngược
private:
    std::string& doc_;
    std::string text_;
};

int main() {
    std::string doc;
    std::vector<std::unique_ptr<Command>> done;
    auto run = [&](std::unique_ptr<Command> c) { c->execute(); done.push_back(std::move(c)); };
    run(std::make_unique<Append>(doc, "Hello"));
    run(std::make_unique<Append>(doc, " world"));
    std::cout << doc << "\n";
    done.back()->undo();
    done.pop_back();
    std::cout << doc << "\n";
}
```
```output
Hello world
Hello
```

Không cần hoàn tác thì `std::function<void()>` hoặc `std::move_only_function` (C++23) đã là một Command. Hàng đợi việc của thread pool chính là `queue<function<void()>>`.

### Bên dưới: đồng bộ hay bất đồng bộ

- **Đồng bộ** (gọi ngay trong `notify`): bên nghe chậm làm chậm subject, và lỗi của bên nghe ném ngược về subject.
- **Bất đồng bộ** (đưa vào hàng đợi): subject đi tiếp ngay, nhưng khi callback chạy thì **trạng thái đã khác** và object có thể đã chết. Vì vậy hãy copy dữ liệu vào sự kiện thay vì đưa tham chiếu.

## 2. Cách dùng và lưu ý

- Gửi đủ dữ liệu trong sự kiện (*push*) khi dữ liệu nhỏ. Gửi "có thay đổi" rồi để bên nghe tự hỏi (*pull*) khi dữ liệu lớn hoặc mỗi bên cần phần khác nhau.
- Ghi rõ: callback chạy ở thread nào, có theo thứ tự không, có được gỡ trong callback không.
- Hàng đợi việc nên có **giới hạn**. Bên gửi nhanh hơn bên xử lý thì bộ nhớ tăng mãi.

### Lỗi 1: lambda capture this rồi object chết

```cpp bad
void Panel::init(Button& b) {
    b.onClickForever([this] { refresh(); });   // Panel chết, Button vẫn gọi
}
```

Giữ `Connection` làm thành viên của `Panel`, và khai báo nó **cuối cùng** để bị hủy **đầu tiên**, trước các thành viên mà callback dùng tới.

### Lỗi 2: giữ khóa trong lúc gọi callback

Callback gọi lại `connect` hoặc `disconnect`: tự khóa chính mình, deadlock. Copy danh sách khi đang giữ khóa, nhả khóa, rồi mới gọi.

### Lỗi 3: sửa danh sách trong lúc duyệt

`push_back` hoặc `erase` vào `vector` đang duyệt làm iterator mất hiệu lực. Duyệt trên bản copy, hoặc đánh dấu để xóa sau.

### Lỗi 4: undo không trả đúng trạng thái cũ

"Xóa" rồi undo mà không lưu nội dung đã xóa thì không khôi phục được. Command phải lưu **trạng thái cũ** lúc `execute`, không phải lúc được tạo.

### Lỗi 5: vòng lặp sự kiện

A đổi thì báo B, B đổi lại A, và lặp mãi. Chỉ báo khi giá trị **thật sự khác** giá trị cũ.

## 3. So sánh

| | Con trỏ thô | `weak_ptr` | Kết nối RAII |
|---|---|---|---|
| Bên nghe chết trước | UB | bỏ qua được | tự gỡ |
| Yêu cầu | nhớ tự gỡ | bên nghe phải nằm trong `shared_ptr` | giữ object kết nối |
| Dùng được với lambda | không | khó | có |
| Dọn danh sách | thủ công | lúc báo | ngay lúc hủy |

| | Observer | Hàng đợi sự kiện / pub-sub |
|---|---|---|
| Bên gửi biết danh sách nghe | có | không, qua trung gian |
| Lúc gọi | ngay | sau |
| Giữa các process | không | có, ví dụ MQTT, ZeroMQ |
| Theo dõi luồng chạy | khá dễ | khó hơn |

| | Command dạng class | `std::function` |
|---|---|---|
| Hoàn tác | có | không |
| Tên, ghi log, lưu ra file | dễ | khó |
| Code phải viết | nhiều | một lambda |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
