# Adapter, Decorator, Proxy, Facade, Composite
@hook Năm pattern này nhìn code gần như giống nhau: một class bọc một class khác. Khác nhau ở mục đích. Interviewer hỏi "Decorator khác Proxy chỗ nào?" chính là để xem bạn hiểu mục đích hay chỉ nhớ sơ đồ.

## 1. Định nghĩa và cách hoạt động

| Pattern | Bọc để làm gì | Giao diện sau khi bọc |
|---|---|---|
| **Adapter** | dùng được thứ có giao diện không khớp | **đổi** sang giao diện mình cần |
| **Decorator** | thêm hành vi, chồng được nhiều lớp | giữ nguyên |
| **Proxy** | kiểm soát việc truy cập: tạo trễ, đếm, kiểm tra quyền | giữ nguyên |
| **Facade** | che một hệ thống nhiều class sau vài hàm đơn giản | mới, nhỏ hơn |
| **Composite** | xử lý một object và một nhóm object như nhau | giữ nguyên, bên trong có danh sách |

```diagram decorator-stack
1. Có một `FileWriter` ghi thẳng xuống đĩa. Nơi gọi chỉ biết giao diện `Writer`.
2. Bọc bằng `Buffered`: vẫn là `Writer`, bên trong giữ `unique_ptr<Writer>`.
3. Bọc tiếp bằng `Encrypted`. Mỗi lớp là một object riêng trên heap.
4. Lời gọi đi từ ngoài vào trong. Đổi thứ tự bọc là đổi hành vi.
```

### Decorator: ba lớp thay cho tám class

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Writer {
    virtual ~Writer() = default;
    virtual void write(const std::string& s) = 0;
};
struct Screen : Writer {
    void write(const std::string& s) override { std::cout << s << "\n"; }
};
class Upper : public Writer {
public:
    explicit Upper(std::unique_ptr<Writer> w) : inner_(std::move(w)) {}
    void write(const std::string& s) override {
        std::string t = s;
        for (char& c : t) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32);
        inner_->write(t);
    }
private:
    std::unique_ptr<Writer> inner_;               // sở hữu lớp bên trong
};
class Tagged : public Writer {
public:
    Tagged(std::unique_ptr<Writer> w, std::string tag) : inner_(std::move(w)), tag_(std::move(tag)) {}
    void write(const std::string& s) override { inner_->write(tag_ + s); }
private:
    std::unique_ptr<Writer> inner_;
    std::string tag_;
};

int main() {
    auto a = std::make_unique<Tagged>(std::make_unique<Upper>(std::make_unique<Screen>()), "log: ");
    a->write("hi");                               // gắn thẻ trước, viết hoa sau
    auto b = std::make_unique<Upper>(std::make_unique<Tagged>(std::make_unique<Screen>(), "log: "));
    b->write("hi");                               // viết hoa trước, gắn thẻ sau
}
```
```output
LOG: HI
log: HI
```

Có n tính năng tùy chọn thì kế thừa cần tới 2ⁿ class, còn Decorator cần n class.

### Adapter: bọc thư viện C

```cpp run
#include <cstdio>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>

class TempFile {                                  // đổi API kiểu C sang kiểu C++
public:
    TempFile() : f_(std::tmpfile()) { if (!f_) throw std::runtime_error("tmpfile"); }
    void write(const std::string& s) { std::fputs(s.c_str(), f_.get()); }
    std::string readAll() {
        std::rewind(f_.get());
        std::string out;
        for (int c; (c = std::fgetc(f_.get())) != EOF;) out += static_cast<char>(c);
        return out;
    }
private:
    struct Close { void operator()(std::FILE* f) const { std::fclose(f); } };
    std::unique_ptr<std::FILE, Close> f_;         // tự đóng, mã lỗi thành exception
};

int main() {
    TempFile f;
    f.write("abc");
    f.write("123");
    std::cout << f.readAll() << "\n";
}
```
```output
abc123
```

Adapter tốt không chỉ đổi tên hàm. Nó đổi cả **cách báo lỗi** và **quyền sở hữu** sang kiểu của code mình.

### Bên dưới: mỗi lớp bọc tốn gì

- Một object riêng trên heap, thường 16 đến 48 byte, cộng phần quản lý của allocator.
- Một lời gọi ảo và một lần đi theo con trỏ. Ba lớp là ba lần, mỗi lần có thể cache miss.
- Với I/O thì không đáng kể. Với hàm chạy hàng triệu lần mỗi giây, cân nhắc bọc bằng template: `Upper<Tagged<Screen>>` không có lời gọi ảo, đổi lại phải chốt lúc biên dịch.

### Proxy có sẵn trong chuẩn

`shared_ptr` là *smart reference*: đếm số người dùng khi copy. `std::vector<bool>::reference` là proxy cho một bit, nên `auto x = v[0];` không cho bạn một `bool`. `std::osyncstream` bọc stream để in từ nhiều thread không xen chữ vào nhau.

## 2. Cách dùng và lưu ý

- Lớp bọc giữ bên trong bằng `unique_ptr` nếu sở hữu, bằng tham chiếu nếu chỉ mượn.
- Đặt Adapter ở **biên** hệ thống: thư viện ngoài chỉ xuất hiện trong một file, đổi thư viện chỉ sửa file đó.
- Facade không cấm dùng phần bên trong. Nó cho đường đi ngắn cho việc hay làm.

### Lỗi 1: Decorator quên chuyển tiếp

Giao diện có thêm hàm `flush()` với thân mặc định rỗng, và các lớp bọc không override. Gọi `flush()` ở ngoài không tới được bên trong: mất dữ liệu mà không báo lỗi. Hàm trong giao diện nên là thuần ảo để compiler bắt lỗi này.

### Lỗi 2: Proxy tạo trễ không an toàn đa luồng

```cpp bad
const Image& get() const {
    if (!img_) img_ = std::make_unique<Image>(path_);   // hai thread cùng vào: data race
    return *img_;
}
```

Hàm `const` khiến người dùng tin là gọi được từ nhiều thread. Dùng `std::call_once` hoặc mutex.

### Lỗi 3: so sánh hoặc ép kiểu qua lớp bọc

`dynamic_cast<FileWriter*>(w)` trả `nullptr` khi `w` đã được bọc. Code cần biết class thật thì không nên nằm sau Decorator.

### Lỗi 4: cây Composite quá sâu

Hủy một danh sách `unique_ptr` lồng nhau là đệ quy. Cây sâu hàng trăm nghìn mức sẽ tràn stack khi hủy. Cây có con trỏ ngược lên cha thì con trỏ đó phải là con trỏ thô hoặc `weak_ptr`.

## 3. So sánh

| | Adapter | Decorator | Proxy | Facade |
|---|---|---|---|---|
| Giao diện | đổi | giữ | giữ | mới, gọn hơn |
| Số object bên trong | một | một | một | nhiều |
| Chồng nhiều lớp | hiếm | thường xuyên | hiếm | không |
| Ai chọn lớp trong | nơi gọi | nơi gọi | thường proxy tự tạo | facade tự tạo |
| Câu hỏi nó trả lời | dùng được không? | làm thêm gì? | có được vào không, khi nào? | làm sao cho dễ? |

| | Decorator lúc chạy | Bọc bằng template |
|---|---|---|
| Đổi tổ hợp | khi đang chạy | lúc biên dịch |
| Chi phí | heap và lời gọi ảo mỗi lớp | thường không |
| Kiểu | một kiểu `Writer` | mỗi tổ hợp một kiểu |

## 4. Câu hỏi phỏng vấn

### [ad-adapter] [fresher] Adapter là gì? Cho ví dụ thực tế.
@short
Adapter bọc một class có giao diện không khớp để nó dùng được ở nơi mình cần. Ví dụ code của em cần giao diện Logger, còn thư viện ngoài có hàm C nhận mức log dạng số. Em viết một class cài Logger và bên trong gọi thư viện đó. Khi đổi thư viện, chỉ phải sửa class này.
@detail
Trong STL, `std::stack` và `std::queue` là *container adapter*: bọc `deque` và chỉ để lộ `push`, `pop`, `top`.
@follow Object adapter khác class adapter thế nào? :: Object adapter giữ object cũ làm thành viên. Class adapter kế thừa private từ nó. Cách đầu linh hoạt hơn và hay dùng hơn.
@trap Nhầm với Facade: Adapter đổi giao diện có sẵn, Facade tạo giao diện đơn giản cho nhiều class.
@key
- giao diện không khớp
- bọc và chuyển lời gọi
- cô lập thư viện ngoài
- std::stack

### [ad-facade] [fresher] Facade dùng khi nào?
@short
Khi một việc hay làm phải gọi nhiều class theo đúng thứ tự, ví dụ mở file video, chọn codec, nối âm thanh. Em gom lại thành một class có vài hàm đơn giản. Nơi gọi chỉ phụ thuộc vào class đó, nên bên trong đổi cũng không ảnh hưởng.
@detail
Facade cũng giảm thời gian biên dịch: nơi dùng chỉ include một header nhỏ. Kết hợp với Pimpl thì header đó không lộ gì về bên trong.
@follow Rủi ro của Facade? :: Phình dần thành một class làm mọi thứ. Khi nó có hàng chục hàm, hãy tách theo nhóm việc.
@trap Coi Facade là nơi chứa mọi logic nghiệp vụ.
@key
- gom nhiều bước
- giao diện đơn giản
- giảm phụ thuộc
- coi chừng phình to

### [ad-decorator] [junior] Decorator khác kế thừa thế nào?
@short
Kế thừa thêm hành vi lúc biên dịch và cố định cho cả class. Decorator bọc từng object lúc chạy, chồng được nhiều lớp theo thứ tự tùy ý. Có ba tính năng tùy chọn thì kế thừa cần tới tám class, còn Decorator chỉ cần ba. Trong C++ mỗi lớp giữ unique_ptr tới lớp bên trong và cài cùng giao diện.
@detail
Thứ tự bọc có ý nghĩa: nén rồi mã hóa cho file nhỏ, còn mã hóa rồi mới nén thì gần như không nén được gì.
@follow Nhược điểm của Decorator? :: Nhiều object nhỏ trên heap, mỗi lớp thêm một lời gọi ảo, và khi debug phải lần qua nhiều lớp. Ngoài ra không còn ép kiểu về class gốc được.
@trap Quên rằng lớp bọc phải cài cùng giao diện với thứ nó bọc.
@key
- bọc lúc chạy
- cùng giao diện
- n class thay vì 2ⁿ
- thứ tự bọc

### [ad-vs-proxy] [junior] Decorator và Proxy có code giống nhau. Khác ở đâu?
@short
Khác ở mục đích. Decorator thêm hành vi mà nơi gọi muốn, và thường do nơi gọi tự bọc, có thể nhiều lớp. Proxy kiểm soát việc truy cập tới object thật: tạo trễ, cache, kiểm tra quyền, gọi qua mạng. Nơi gọi thường không biết mình đang cầm proxy, và proxy hay tự quản lý vòng đời của object thật.
@detail
Bốn loại proxy hay gặp: *virtual* (tạo trễ), *protection* (kiểm tra quyền), *remote* (gọi qua mạng, như stub của gRPC), *smart reference* (`shared_ptr`).
@follow Lớp cache kết quả là loại nào? :: Thường gọi là proxy, vì nó quyết định có gọi tới object thật hay không. Ranh giới không cứng, nên nói rõ mục đích quan trọng hơn đặt tên.
@trap Trả lời "giống nhau" rồi dừng.
@key
- mục đích khác nhau
- thêm hành vi, kiểm soát truy cập
- ai tạo object bên trong
- loại proxy

### [ad-lazy-proxy] [middle] Viết proxy tạo object nặng khi cần. Cần chú ý gì?
@short
Proxy giữ tham số để tạo và một unique_ptr rỗng. Lần gọi đầu tiên mới dựng object, các lần sau dùng lại. Cần chú ý ba điều: đa luồng thì dùng call_once hoặc mutex; hàm const thì thành viên phải mutable; và nếu tạo thất bại thì lỗi xuất hiện ở lần gọi đầu chứ không phải lúc khởi động.
@detail
`std::call_once` với `std::once_flag`: nếu hàm ném exception, cờ không được đặt và lần sau thử lại.

`once_flag` không copy và không move được, nên class chứa nó cũng vậy.
@follow Khi nào không nên tạo trễ? :: Khi cần biết lỗi ngay lúc khởi động, hoặc khi lần gọi đầu nằm ở chỗ nhạy về độ trễ, như vòng lặp xử lý thời gian thực.
@trap Đánh dấu mutable rồi coi như đã an toàn đa luồng.
@key
- tạo ở lần gọi đầu
- call_once
- mutable trong hàm const
- lỗi xuất hiện muộn

### [ad-composite] [middle] Composite trong C++ quản lý bộ nhớ thế nào?
@short
Nút cha giữ vector các unique_ptr tới nút con, nên hủy gốc là hủy cả cây. Con trỏ ngược từ con lên cha là con trỏ thô, chỉ để quan sát, vì cha chắc chắn sống lâu hơn con. Nếu một nút có thể thuộc nhiều cha thì mới dùng shared_ptr, và khi đó phải tránh vòng.
@detail
Giao diện chung có nên chứa `add()` không? Đặt ở class chung thì lá phải ném lỗi, vi phạm Liskov. Đặt ở riêng `Group` thì an toàn hơn, đổi lại nơi dùng phải biết mình cầm `Group`.
@follow Cây rất sâu thì hủy có vấn đề gì? :: Destructor gọi đệ quy, mỗi mức tốn một stack frame, nên có thể tràn stack. Sửa bằng cách chuyển dần các con ra một vector rồi hủy bằng vòng lặp.
@trap Dùng shared_ptr cho cả hai chiều.
@key
- vector của unique_ptr
- con trỏ cha là con trỏ thô
- hủy đệ quy
- add ở đâu

### [ad-static-decorator] [senior] Bọc bằng template thay vì hàm ảo: được gì, mất gì?
@short
Bọc bằng template thì compiler thấy hết các lớp nên inline được, không cấp phát heap, không gọi ảo. Mất khả năng đổi tổ hợp khi đang chạy, mỗi tổ hợp là một kiểu khác nhau nên không để chung một vector, code nằm ở header và biên dịch lâu hơn. Em dùng template ở phần nóng và giao diện ảo ở ranh giới ngoài.
@detail
Hai dạng: giữ thành viên `Inner inner_;`, hoặc *mixin* kế thừa từ tham số: `template <class Base> struct Upper : Base`. Dạng mixin tận dụng được *empty base optimization* khi lớp bọc không có dữ liệu.

Cần đổi lúc chạy mà vẫn nhanh: dựng tổ hợp bằng template, rồi bọc cả tổ hợp trong **một** giao diện ảo ngoài cùng.
@follow Làm sao biết có đáng đổi không? :: Đo bằng profiler. Nếu thời gian nằm ở I/O thì lời gọi ảo không đáng kể. Nếu nằm trong vòng lặp hàng triệu lần với thân hàm vài lệnh thì thường đáng.
@trap "Template luôn nhanh hơn nên luôn dùng template."
@key
- inline, không heap
- cố định lúc biên dịch
- mỗi tổ hợp một kiểu
- ảo ở ngoài, template ở trong

### [ad-third-party] [senior] Bạn thiết kế lớp bọc cho một thư viện C bên ngoài thế nào?
@short
Em bắt đầu từ những gì code mình cần, không phải từ những gì thư viện có. Header của lớp bọc không include header của thư viện, em giấu bằng Pimpl. Handle được giữ bằng unique_ptr với deleter riêng. Mã lỗi được đổi thành exception hoặc expected, và callback C phải chặn exception, vì exception đi qua code C là hành vi không xác định.
@detail
Callback kiểu C thường nhận `void* user`: truyền con trỏ tới object, bên trong một hàm `static` ép lại kiểu rồi gọi hàm thành viên. Phải hủy đăng ký callback **trước khi** object chết.

Ghi rõ thư viện có dùng được từ nhiều thread không. Nếu không, lớp bọc phải khóa hoặc cấm.
@follow Test lớp bọc này thế nào? :: Test nó với thư viện thật ở mức integration test, số lượng ít. Phần còn lại của hệ thống test với bản giả cài cùng giao diện.
@trap Để lộ kiểu của thư viện ra ngoài qua lớp bọc.
@key
- giao diện theo nhu cầu của mình
- giấu header bằng Pimpl
- unique_ptr với deleter
- không cho exception qua code C

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Adapter **đổi** giao diện; Decorator và Proxy **giữ**; Facade làm **gọn**.
2. Decorator thêm hành vi, Proxy kiểm soát truy cập.
3. Lớp bọc sở hữu bên trong bằng `unique_ptr`. Thứ tự bọc quyết định hành vi.
4. Proxy tạo trễ: `call_once`, và lỗi xuất hiện muộn.
5. Composite: `vector<unique_ptr>` đi xuống, con trỏ thô đi lên.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| to wrap | ráp | I wrap the C library behind our own interface. |
| to forward | FO-uợt | Each decorator forwards the call to the inner object. |
| on demand | on đi-MAN | The proxy loads the image on demand. |
| subsystem | XẤP-xix-tầm | The facade hides a complex subsystem. |
| to stack | xtéc | Decorators can be stacked in any order. |

**Đọc thêm:** [cppreference: std::unique_ptr](https://en.cppreference.com/w/cpp/memory/unique_ptr) · [cppreference: std::call_once](https://en.cppreference.com/w/cpp/thread/call_once)
