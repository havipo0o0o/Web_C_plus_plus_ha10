# Adapter, Decorator, Proxy, Facade, Composite
@hook Năm pattern này nhìn code gần như giống nhau: một class bọc một class khác. Khác nhau ở mục đích. Interviewer hỏi "Decorator khác Proxy chỗ nào?" chính là để xem bạn hiểu mục đích hay chỉ nhớ sơ đồ.

## Tổng quan

*Design pattern* là một cách giải đã được đặt tên cho một vấn đề hay gặp. Đặt tên để nói cho nhanh: thay vì tả nửa trang, bạn nói "chỗ này dùng Adapter" là đồng nghiệp hiểu.

Năm pattern trong bài đều làm một việc: đặt một class **đứng trước** class khác. Hãy nghĩ tới những thứ quen thuộc:

- **Cục chuyển ổ cắm** khi đi du lịch: phích không vừa ổ, thêm cục chuyển là vừa. Đó là *Adapter*.
- **Mặc thêm áo**: áo len, rồi áo mưa bên ngoài. Bạn vẫn là bạn, chỉ thêm tính năng ấm và chống nước. Đó là *Decorator*.
- **Bảo vệ ở cổng**: muốn gặp giám đốc phải qua bảo vệ. Đó là *Proxy*.
- **Lễ tân khách sạn**: bạn gọi một số duy nhất, họ lo gọi taxi, nhà hàng, giặt đồ. Đó là *Facade*.
- **Hộp quà chứa hộp quà**: hỏi hộp nào cũng được "bên trong đáng giá bao nhiêu?". Đó là *Composite*.

```map
Adapter :: Đổi giao diện không vừa thành giao diện mình cần.
Decorator :: Thêm tính năng bằng cách bọc nhiều lớp.
Proxy :: Đứng chắn trước để kiểm soát việc truy cập.
Facade :: Một cửa đơn giản cho cả hệ thống phức tạp.
Composite :: Một món và một nhóm món được dùng như nhau.
```

## 1. Adapter

### Là gì

**Adapter** (bộ chuyển đổi) bọc một class có giao diện **không khớp**, để dùng được nó ở nơi đang chờ một giao diện khác.

Ví dụ code của bạn hỏi nhiệt độ bằng độ C qua hàm `celsius()`. Thư viện cảm biến mua về lại chỉ có `readFahrenheit()`. Bạn không sửa được thư viện, và cũng không muốn sửa hàng chục chỗ trong code của mình.

### Cách dùng

```cpp run
#include <iostream>

struct Thermometer {                              // giao diện code mình đang dùng
    virtual ~Thermometer() = default;
    virtual double celsius() = 0;
};
class OldSensor {  // thư viện ngoài, không sửa được
public:
    int readFahrenheit() { return 212; }
};

class OldSensorAdapter : public Thermometer {
public:
    explicit OldSensorAdapter(OldSensor& s) : sensor_(s) {}
    double celsius() override { return (sensor_.readFahrenheit() - 32) * 5 / 9.0; }
private:
    OldSensor& sensor_;                           // giữ object cũ bên trong
};

void show(Thermometer& t) { std::cout << t.celsius() << " C\n"; }

int main() {
    OldSensor sensor;
    OldSensorAdapter adapter(sensor);
    show(adapter);                                // show() không biết gì về độ F
}
```
```output
100 C
```

Mọi hiểu biết về thư viện cũ nằm gọn trong **một class**. Đổi sang cảm biến khác thì viết adapter khác, còn `show` và phần còn lại giữ nguyên.

**Adapter cho thư viện C.** Đây là dạng gặp nhiều nhất khi đi làm. Thư viện C trả về con trỏ phải tự đóng, và báo lỗi bằng số. Adapter tốt đổi luôn cả hai thứ đó:

```cpp run
#include <cstdio>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>

class TempFile {
public:
    TempFile() : f_(std::tmpfile()) {
        // mã lỗi thành exception
        if (!f_) throw std::runtime_error("cannot create a temp file");
    }
    void write(const std::string& s) { std::fputs(s.c_str(), f_.get()); }
    std::string readAll() {
        std::rewind(f_.get());
        std::string out;
        for (int c; (c = std::fgetc(f_.get())) != EOF;) out += static_cast<char>(c);
        return out;
    }
private:
    struct Close { void operator()(std::FILE* f) const { std::fclose(f); } };
    std::unique_ptr<std::FILE, Close> f_;         // tự đóng, không bao giờ quên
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

- `fopen`, `fclose` kiểu C được thay bằng constructor và destructor ([RAII](#/vi/l/raii-exceptions)).
- `unique_ptr` với *deleter* riêng (`Close`) giữ con trỏ `FILE*`. Nơi dùng không bao giờ nhìn thấy `FILE*`.

### Bên dưới

Có hai cách viết adapter:

| | Object adapter | Class adapter |
|---|---|---|
| Cách nối | **giữ** object cũ làm thành viên | **kế thừa** `private` từ class cũ |
| Đổi được object bên trong | có | không |
| Dùng được hàm `protected` của class cũ | không | có |
| Dùng nhiều không | rất nhiều | hiếm |

Chi phí gần như bằng không: thêm một lời gọi hàm. Nếu adapter không có hàm ảo thì compiler thường inline mất luôn.

Thư viện chuẩn có sẵn vài adapter: `std::stack`, `std::queue` và `std::priority_queue` bọc một container rồi chỉ chừa lại vài hàm ([bài stack và queue](#/vi/l/linked-stack-queue)). `std::reverse_iterator` bọc một iterator để `++` thành đi lùi.

### Khi nào dùng

- Ở **biên** của hệ thống: thư viện ngoài chỉ xuất hiện trong đúng một file. Đổi thư viện thì sửa đúng file đó.
- Nối code cũ với giao diện mới mà không phải viết lại code cũ.
- Khi thiết kế, hãy bắt đầu từ **điều code mình cần**, không phải từ danh sách hàm của thư viện. Nếu không, adapter chỉ là bản chép tên hàm.

### Lỗi hay gặp

**Để thư viện lọt ra ngoài.** Header của adapter `#include` header của thư viện, hoặc hàm public trả về kiểu của thư viện. Vậy là mọi nơi dùng adapter vẫn phụ thuộc vào thư viện. Giấu đi bằng [Pimpl](#/vi/l/cpp-idioms).

**Ném exception xuyên qua code C.** Bạn đưa một callback C++ cho thư viện C. Callback ném exception, và nó phải đi qua các hàm C vốn không biết exception là gì. Kết quả là hành vi không xác định, thường là chương trình bị dừng. Callback phải bắt hết bên trong và đổi thành mã lỗi:

```cpp good
extern "C" int on_data(const char* data, void* user) noexcept {
    try {
        static_cast<Handler*>(user)->handle(data);
        return 0;
    } catch (...) {
        return -1;                                // C chỉ hiểu mã lỗi
    }
}
```

**Đổi tên mà quên đổi nghĩa.** Hàm cũ trả `-1` khi lỗi, adapter chuyển thẳng `-1` ra ngoài như một nhiệt độ thật. Đơn vị, giá trị báo lỗi và quyền sở hữu đều phải được dịch sang.

## 2. Decorator

### Là gì

**Decorator** (lớp trang trí) bọc một object để **thêm hành vi**, và vẫn giữ **nguyên giao diện**. Vì giao diện không đổi, bạn bọc được nhiều lớp chồng lên nhau, và nơi dùng không hề biết.

```diagram decorator-stack
1. Có một `FileWriter` ghi thẳng xuống đĩa. Nơi gọi chỉ biết giao diện `Writer`.
2. Bọc bằng `Buffered`: vẫn là `Writer`, bên trong giữ `unique_ptr<Writer>`.
3. Bọc tiếp bằng `Encrypted`. Mỗi lớp là một object riêng trên heap.
4. Lời gọi đi từ ngoài vào trong. Đổi thứ tự bọc là đổi hành vi.
```

**Vì sao không kế thừa?** Ba tính năng bật tắt tùy ý (đệm, mã hóa, nén) mà dùng kế thừa thì cần class cho **từng tổ hợp**: 2 × 2 × 2 = 8 class. Decorator chỉ cần 3 class, tổ hợp do nơi dùng tự ghép.

### Cách dùng

Công thức cho mỗi lớp: **vừa là** `Writer`, **vừa giữ** một `Writer`.

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Writer {
    virtual ~Writer() = default;
    virtual void write(const std::string& s) = 0;
};
struct Screen : Writer {                          // lõi thật
    void write(const std::string& s) override { std::cout << s << "\n"; }
};

class Upper : public Writer {                     // là một Writer...
public:
    explicit Upper(std::unique_ptr<Writer> w) : inner_(std::move(w)) {}
    void write(const std::string& s) override {
        std::string t = s;
        for (char& c : t) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32);
        inner_->write(t);  // làm thêm, rồi chuyển vào trong
    }
private:
    std::unique_ptr<Writer> inner_;               // ...và giữ một Writer
};
class Tagged : public Writer {
public:
    Tagged(std::unique_ptr<Writer> w, std::string tag)
        : inner_(std::move(w)), tag_(std::move(tag)) {}
    void write(const std::string& s) override { inner_->write(tag_ + s); }
private:
    std::unique_ptr<Writer> inner_;
    std::string tag_;
};

int main() {
    auto plain = std::make_unique<Screen>();
    auto upper = std::make_unique<Upper>(std::move(plain));
    Tagged a(std::move(upper), "log: ");          // Tagged ngoài, Upper trong
    a.write("hi");

    auto tagged = std::make_unique<Tagged>(std::make_unique<Screen>(), "log: ");
    Upper b(std::move(tagged));                   // Upper ngoài, Tagged trong
    b.write("hi");
}
```
```output
LOG: HI
log: HI
```

Đi theo dữ liệu, từ ngoài vào trong:

| | Lớp ngoài làm trước | Lớp trong làm sau | Ra màn hình |
|---|---|---|---|
| `a` | gắn thẻ: `log: hi` | viết hoa tất cả | `LOG: HI` |
| `b` | viết hoa: `HI` | gắn thẻ | `log: HI` |

Cùng ba class, chỉ đổi thứ tự bọc mà kết quả khác. Trong thực tế chuyện này rất quan trọng: phải **nén trước rồi mới mã hóa**, vì dữ liệu đã mã hóa trông như ngẫu nhiên nên gần như không nén được nữa.

### Bên dưới

Mỗi lớp bọc tốn:

- một object trên heap, thường 16 đến 48 byte;
- một lời gọi ảo và một lần đi theo con trỏ cho mỗi lần dùng.

Ghi file hay gửi mạng thì chi phí đó không đáng kể. Nếu là vòng lặp hàng triệu lần, có thể bọc bằng **template**: tổ hợp được chốt lúc biên dịch, nên compiler nhìn thấy hết các lớp.

```cpp run
#include <iostream>
#include <string>

struct Screen { void write(const std::string& s) { std::cout << s << "\n"; } };

template <class Inner> struct Upper {
    Inner inner;  // nằm ngay bên trong, không có con trỏ
    void write(std::string s) {
        for (char& c : s) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32);
        inner.write(s);
    }
};
template <class Inner> struct Tagged {
    Inner inner;
    void write(const std::string& s) { inner.write("log: " + s); }
};

int main() {
    Tagged<Upper<Screen>> w;                      // tổ hợp nằm trong kiểu
    w.write("hi");
    std::cout << sizeof(w) << " byte\n";
}
```
```output
LOG: HI
1 byte
```

Không heap, không hàm ảo. Object rỗng nên chỉ còn 1 byte, mức nhỏ nhất C++ cho phép.

| | Decorator bằng hàm ảo | Decorator bằng template |
|---|---|---|
| Đổi tổ hợp | khi đang chạy, ví dụ theo file cấu hình | phải biên dịch lại |
| Kiểu | mọi tổ hợp đều là `Writer` | mỗi tổ hợp một kiểu, không chung một `vector` |
| Chi phí mỗi lớp | heap và lời gọi ảo | thường không |

### Khi nào dùng

- Tính năng **tùy chọn**, bật tắt độc lập, kết hợp tự do: ghi log, đo thời gian, thử lại khi lỗi, nén.
- Class gốc không sửa được, hoặc bạn không muốn nó phình to.
- Tính năng luôn bật cho mọi object: viết thẳng vào class, đừng bọc.

### Lỗi hay gặp

**Quên chuyển tiếp một hàm.** Đây là lỗi tốn thời gian tìm nhất, vì không có gì báo:

```cpp bad run
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Writer {
    virtual ~Writer() = default;
    virtual void write(const std::string& s) = 0;
    virtual void flush() {}                       // thân mặc định rỗng: cái bẫy
};
struct Screen : Writer {
    void write(const std::string& s) override { std::cout << s << "\n"; }
};
struct Buffered : Writer {
    std::unique_ptr<Writer> inner;
    std::string buffer;
    explicit Buffered(std::unique_ptr<Writer> w) : inner(std::move(w)) {}
    void write(const std::string& s) override { buffer += s; }
    void flush() override { inner->write(buffer); buffer.clear(); }
};
struct Tagged : Writer {                          // quên override flush()
    std::unique_ptr<Writer> inner;
    explicit Tagged(std::unique_ptr<Writer> w) : inner(std::move(w)) {}
    void write(const std::string& s) override { inner->write("log: " + s); }
};

int main() {
    Tagged w(std::make_unique<Buffered>(std::make_unique<Screen>()));
    w.write("hi");
    w.flush();                                    // gọi bản rỗng của Writer
    std::cout << "done\n";
}
```
```output
done
```

Dòng `log: hi` **biến mất**. `w.flush()` chạy vào thân rỗng ở class cha, nên `Buffered` ở trong không bao giờ biết là phải ghi ra. Nếu `flush` là **thuần ảo** (`= 0`), compiler đã bắt lỗi ở dòng tạo `Tagged`.

**Hỏi kiểu thật xuyên qua lớp bọc.** `dynamic_cast<Screen*>(w)` trả về `nullptr` khi đã bọc, vì object ngoài cùng là `Tagged`. Code nào cần biết class thật thì không nên đứng sau Decorator.

**Giữ lớp trong bằng tham chiếu tới object tạm.** Lớp bọc giữ `Writer&`, còn object bên trong là biến cục bộ đã ra khỏi khối. Nếu lớp bọc sở hữu bên trong thì dùng `unique_ptr`.

## 3. Proxy

### Là gì

**Proxy** (người đại diện) có **cùng giao diện** với object thật và đứng chắn phía trước. Nó quyết định **có gọi tới object thật hay không, và khi nào**.

Các loại hay gặp:

| Loại | Đứng chắn để làm gì | Ví dụ |
|---|---|---|
| tạo trễ (*lazy*) | chưa ai dùng thì chưa tạo | ảnh lớn chỉ đọc khi cuộn tới |
| nhớ kết quả (*cache*) | hỏi rồi thì trả lời luôn | tra cứu qua mạng |
| kiểm tra quyền | không đủ quyền thì chặn | xóa tài khoản |
| đại diện từ xa | gọi như hàm thường, thực ra gửi qua mạng | gRPC stub |

### Cách dùng

Proxy nhớ kết quả cho một dịch vụ chậm:

```cpp run
#include <iostream>
#include <string>
#include <unordered_map>

struct Weather {
    virtual ~Weather() = default;
    virtual int temperature(const std::string& city) = 0;
};
struct WebWeather : Weather {  // object thật: mỗi lần hỏi là một lần qua mạng
    int calls = 0;
    int temperature(const std::string& city) override {
        ++calls;
        return 20 + static_cast<int>(city.size());
    }
};
class CachedWeather : public Weather {            // cùng giao diện
public:
    explicit CachedWeather(Weather& real) : real_(real) {}
    int temperature(const std::string& city) override {
        if (auto it = seen_.find(city); it != seen_.end()) return it->second;
        return seen_[city] = real_.temperature(city);
    }
private:
    Weather& real_;
    std::unordered_map<std::string, int> seen_;
};

int main() {
    WebWeather web;
    CachedWeather w(web);
    std::cout << w.temperature("Hanoi") << " ";
    std::cout << w.temperature("Hanoi") << " ";
    std::cout << w.temperature("Hue") << "\n";
    std::cout << web.calls << " network calls\n";
}
```
```output
25 25 23
2 network calls
```

Ba câu hỏi, hai lần ra mạng. Lần thứ hai hỏi `Hanoi`, proxy tự trả lời mà object thật không hề biết.

### Bên dưới

**Proxy có sẵn trong thư viện chuẩn, và nó làm nhiều người bất ngờ.** `std::vector<bool>` nén mỗi giá trị thành 1 bit. Không có tham chiếu nào trỏ được tới một bit, nên `v[0]` trả về một **object proxy** đứng thay cho bit đó:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<bool> v{true};
    auto x = v[0];  // x KHÔNG phải bool, mà là proxy
    bool y = v[0];  // ép sang bool: một bản sao thật
    v[0] = false;
    std::cout << x << " " << y << "\n";
}
```
```output
0 1
```

`x` đổi theo `v[0]` vì nó chỉ là "người đại diện" cho bit trong `v`. Với `std::vector<int>`, `auto x = v[0]` luôn là bản sao. Đây là lý do nhiều nhóm tránh `vector<bool>` ([bài container](#/vi/l/sequence-containers)).

Các proxy khác trong chuẩn: `shared_ptr` đứng trước con trỏ để đếm người dùng, `std::osyncstream` (C++20) đứng trước `cout` để chữ in từ nhiều thread không xen vào nhau.

### Khi nào dùng

- Object thật **tốn kém** để tạo hoặc để gọi, và nơi dùng không nên phải lo chuyện đó.
- Cần chặn hoặc ghi lại mọi lần truy cập tại một chỗ.
- **Đừng tạo trễ** khi bạn cần biết lỗi ngay lúc khởi động (sai đường dẫn, thiếu file), hoặc khi lần gọi đầu nằm ở chỗ nhạy về thời gian.

### Lỗi hay gặp

**Tạo trễ mà quên đa luồng.**

```cpp bad
const Image& get() const {
    if (!img_) img_ = std::make_unique<Image>(path_);   // hai thread cùng vào đây
    return *img_;
}
```

Hai thread cùng thấy `img_` rỗng thì cùng tạo và cùng ghi: [data race](#/vi/l/race-mutex). Lỗi này khó ngờ vì hàm là `const`, mà người dùng quen nghĩ rằng gọi hàm `const` từ nhiều thread thì an toàn. Cách chữa có `std::call_once` hoặc mutex. Bạn sẽ tự sửa một proxy như thế ở phần luyện code cuối trang.

**Cache không bao giờ hết hạn.** Nhiệt độ của hôm qua vẫn được trả lời hôm nay. Cache nào cũng phải trả lời được hai câu: khi nào bỏ dữ liệu cũ, và tối đa giữ bao nhiêu.

**Nơi dùng không biết lời gọi rất chậm.** Proxy từ xa trông như hàm thường nên bị gọi 1000 lần trong vòng lặp, mỗi lần một chuyến qua mạng. Hãy cho giao diện một hàm nhận cả danh sách.

## 4. Facade

### Là gì

**Facade** (mặt tiền) là một class cho vài hàm **đơn giản**, che phía sau là nhiều class phải gọi đúng thứ tự.

Khác với bốn pattern kia, Facade không bọc một object mà đứng trước **cả một nhóm**, và giao diện của nó là **mới**, nhỏ hơn nhiều.

### Cách dùng

Mua hàng cần ba bộ phận: kho, thanh toán, giao hàng. Nơi gọi chỉ muốn nói "mua cái này".

```cpp run
#include <iostream>
#include <string>

struct Stock {
    int books = 1;
    bool take() { return books > 0 ? (--books, true) : false; }
    void putBack() { ++books; }
};
struct Payment { bool charge(int wallet, int price) { return wallet >= price; } };
struct Shipping { void send() { std::cout << "book is on the way\n"; } };

class Shop {                                      // facade
public:
    std::string buyBook(int wallet) {
        if (!stock_.take()) return "sold out";
        if (!payment_.charge(wallet, 70)) {
            stock_.putBack();                     // hoàn tác bước trước
            return "not enough money";
        }
        shipping_.send();
        return "ok";
    }
private:
    Stock stock_;
    Payment payment_;
    Shipping shipping_;
};

int main() {
    Shop shop;
    for (int wallet : {20, 100, 100}) {
        std::string result = shop.buyBook(wallet);
        std::cout << result << "\n";
    }
}
```
```output
not enough money
book is on the way
ok
sold out
```

Thứ tự đúng (giữ hàng, trừ tiền, giao) và cách xử lý khi lỗi giữa chừng (trả hàng lại kho) chỉ viết **một lần**, ở một chỗ. Nếu không có `Shop`, mỗi nơi bán hàng đều phải nhớ làm bước `putBack`, và chắc chắn sẽ có nơi quên.

### Khi nào dùng

- Một việc hay làm phải gọi nhiều class theo đúng thứ tự.
- Muốn phần lớn chương trình chỉ phụ thuộc vào một cửa, để sau này sắp xếp lại bên trong mà không ảnh hưởng.
- Facade **không cấm** dùng thẳng phần bên trong. Nó cho một con đường ngắn cho việc hay làm, ai cần đặc biệt vẫn đi đường dài được.

### Lỗi hay gặp

**Phình thành class làm mọi thứ.** Lúc đầu có 3 hàm, năm sau có 60 hàm. Khi đó nó vi phạm chữ S trong [SOLID](#/vi/l/solid-patterns). Hãy tách theo nhóm việc: mua hàng, trả hàng, báo cáo.

**Nhầm với Adapter.** Adapter làm cho **vừa** một giao diện đã có sẵn mà nơi khác đang chờ. Facade tự đặt ra giao diện mới cho **dễ dùng**.

**Giấu luôn lỗi.** `buyBook` trả về `bool` thì người gọi không biết là hết hàng hay thiếu tiền. Đơn giản hóa cách gọi, nhưng đừng làm mất thông tin người ta cần.

## 5. Composite

### Là gì

**Composite** (cấu trúc cây) cho phép dùng **một món** và **một nhóm món** qua cùng một giao diện. Nhóm lại có thể chứa nhóm khác, tạo thành cây.

```diagram composite-tree
1. Hỏi giá của hộp ngoài cùng. Người hỏi không biết bên trong có gì.
2. Hộp lần lượt hỏi từng món. Sách là một món đơn, trả lời ngay: 10.
3. Món thứ hai lại là một hộp. Nó làm y như vậy với các món của nó: 2 + 5 = 7.
4. Hộp ngoài cộng lại: 10 + 7 = 17.
```

Bạn gặp nó ở cây thư mục, menu có menu con, các thành phần giao diện lồng nhau, và cây cú pháp trong compiler.

### Cách dùng

```cpp run
#include <iostream>
#include <memory>
#include <utility>
#include <vector>

struct Item {                                     // giao diện chung
    virtual ~Item() = default;
    virtual int price() const = 0;
};
class Product : public Item {                     // lá: một món
public:
    explicit Product(int p) : price_(p) {}
    int price() const override { return price_; }
private:
    int price_;
};
class Box : public Item {                         // cành: một nhóm món
public:
    void add(std::unique_ptr<Item> i) { items_.push_back(std::move(i)); }
    int price() const override {
        int sum = 0;
        // món hay hộp đều gọi như nhau
        for (const auto& i : items_) sum += i->price();
        return sum;
    }
private:
    std::vector<std::unique_ptr<Item>> items_;
};

int main() {
    auto small = std::make_unique<Box>();
    small->add(std::make_unique<Product>(2));     // bút
    small->add(std::make_unique<Product>(5));     // cốc

    Box big;
    big.add(std::make_unique<Product>(10));       // sách
    big.add(std::move(small));                    // hộp trong hộp
    std::cout << big.price() << "\n";
}
```
```output
17
```

Trong `Box::price` không có câu `if` nào hỏi "đây là món hay hộp?". Lời gọi ảo tự chọn đúng hàm, và cây sâu bao nhiêu tầng cũng dùng chính đoạn code đó.

### Bên dưới

**Ai sở hữu ai?** Cha giữ con bằng `unique_ptr`, nên hủy gốc là hủy cả cây, không cần viết destructor. Nếu con cần biết cha, nó giữ một **con trỏ thô** `Box* parent_`: chỉ để nhìn, vì cha chắc chắn sống lâu hơn con. Dùng `shared_ptr` cho cả hai chiều sẽ thành vòng tham chiếu và leak ([bài smart pointer](#/vi/l/smart-pointers)).

**Hủy cây là đệ quy.** Hủy hộp ngoài gọi hủy hộp trong, và cứ thế. Mỗi tầng tốn một [stack frame](#/vi/l/stack-frame). Cây thư mục sâu 20 tầng thì không sao. Một chuỗi lồng nhau 200.000 tầng thì tràn stack ngay trong destructor. Cách chữa là lấy dần các con ra một `vector` rồi hủy bằng vòng lặp:

```cpp good
Box::~Box() {
    std::vector<std::unique_ptr<Item>> todo = std::move(items_);
    while (!todo.empty()) {
        auto item = std::move(todo.back());
        todo.pop_back();
        if (auto* box = dynamic_cast<Box*>(item.get()))
            for (auto& child : box->items_) todo.push_back(std::move(child));
    }  // item bị hủy ở đây, lúc này đã rỗng ruột
}
```

### Khi nào dùng

- Dữ liệu tự nhiên có dạng cây, và cùng một câu hỏi hỏi được ở mọi tầng: tổng giá, tổng dung lượng, vẽ, tìm kiếm.
- Nếu chỉ có hai tầng cố định (đơn hàng và các dòng hàng), một `vector` là đủ.

### Lỗi hay gặp

**Đưa `add` lên giao diện chung.** Khi đó `Product` cũng có hàm `add`, và phải ném "không hỗ trợ". Đó là vi phạm chữ L trong [SOLID](#/vi/l/solid-patterns). Để `add` ở `Box` thôi.

**Thêm một hộp vào chính nó.** Nếu dùng `shared_ptr` mà lỡ tạo vòng, `price()` đệ quy mãi tới khi tràn stack. `unique_ptr` chặn gần hết lỗi này, vì mỗi món chỉ có một chủ.

**Tính lại cả cây mỗi lần hỏi.** Cây một triệu nút mà gọi `price()` trong mỗi khung hình thì rất chậm. Hãy nhớ kết quả ở từng hộp, và khi một món đổi thì xóa kết quả đã nhớ từ đó lên tới gốc.

## 6. Kết hợp và so sánh

### Năm pattern cạnh nhau

| | Adapter | Decorator | Proxy | Facade | Composite |
|---|---|---|---|---|---|
| Câu hỏi nó trả lời | dùng được không? | làm thêm gì? | có được vào không, khi nào? | làm sao cho dễ? | một hay nhiều? |
| Giao diện | **đổi** | giữ | giữ | **mới**, gọn hơn | giữ |
| Bên trong có | một object | một object | một object | nhiều class | một danh sách |
| Chồng nhiều lớp | hiếm | thường xuyên | hiếm | không | thành cây |
| Ví dụ | bọc thư viện C | nén, mã hóa, ghi log | cache, tạo trễ | `Shop::buyBook` | thư mục |

### Decorator và Proxy

Đây là cặp hay bị hỏi nhất, vì code giống hệt nhau: cùng giao diện, giữ một object bên trong. Khác ở **mục đích**:

- Decorator luôn gọi vào trong, và **làm thêm** việc gì đó. Nơi dùng chủ động bọc và biết mình đang bọc gì.
- Proxy có quyền **không gọi** vào trong. Nơi dùng thường không biết mình đang cầm proxy.

Ranh giới không cứng. Nếu interviewer đưa một ví dụ ở giữa, nói rõ mục đích quan trọng hơn cố đặt tên cho đúng.

### Thứ tự bọc quyết định kết quả

Ghép một decorator (ghi log) với một proxy (nhớ kết quả). Khi giao diện chỉ có một hàm, `std::function` là đủ, không cần class nào:

```cpp run
#include <functional>
#include <iostream>
#include <map>
#include <utility>

using Price = std::function<int(int)>;

Price logged(Price f) {
    return [f = std::move(f)](int id) {
        std::cout << "  ask " << id << "\n";
        return f(id);
    };
}
Price cached(Price f) {
    return [f = std::move(f), seen = std::map<int, int>{}](int id) mutable {
        if (auto it = seen.find(id); it != seen.end()) return it->second;
        return seen[id] = f(id);
    };
}

int main() {
    Price real = [](int id) { return id * 10; };
    Price a = logged(cached(real));
    Price b = cached(logged(real));
    std::cout << "log outside:\n";
    a(7); a(7);
    std::cout << "cache outside:\n";
    b(7); b(7);
}
```
```output
log outside:
  ask 7
  ask 7
cache outside:
  ask 7
```

- Log ở **ngoài**: ghi lại mọi lần có người hỏi. Hợp khi muốn biết khách quan tâm gì.
- Cache ở **ngoài**: chỉ ghi khi thật sự phải tính. Hợp khi muốn biết hệ thống phải làm việc bao nhiêu.

### Chọn nhanh

1. Giao diện không khớp với nơi đang chờ? **Adapter**.
2. Muốn thêm hành vi, có thể nhiều lớp? **Decorator**.
3. Muốn chặn, trì hoãn hoặc nhớ kết quả? **Proxy**.
4. Quá nhiều class phải gọi đúng thứ tự? **Facade**.
5. Dữ liệu lồng nhau thành cây? **Composite**.

## 7. Câu hỏi phỏng vấn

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

## 8. Trước khi vào phòng phỏng vấn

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
