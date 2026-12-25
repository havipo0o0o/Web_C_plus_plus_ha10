# SOLID
@hook Ai cũng đọc được năm cái tên. Interviewer chỉ tin khi bạn chỉ ra được đoạn code vi phạm, nói hậu quả là gì, rồi sửa nó. Bài này đi qua từng nguyên tắc theo đúng thứ tự đó, và nói cả lúc không nên áp dụng.

## Tổng quan

Code viết lần đầu thường chạy ổn. Khó khăn đến sau: sếp muốn thêm một kiểu thanh toán, khách muốn đổi mẫu hóa đơn. Bạn sửa một chỗ, và ba chỗ khác hỏng theo.

Hãy nghĩ tới dây điện trong nhà. Nếu cái quạt được **hàn chết** vào tường, đổi quạt là phải đục tường. Nếu có **ổ cắm**, bạn rút ra cắm cái mới vào. SOLID là năm lời khuyên về việc đặt ổ cắm ở đâu trong code, để khi yêu cầu thay đổi thì **số chỗ phải sửa là ít nhất**.

```map
S: một lý do để sửa :: Mỗi class chỉ phục vụ một nhóm người.
O: thêm mà không sửa :: Tính năng mới nằm trong code mới.
L: class con giữ lời hứa :: Thay class cha bằng class con mà không ai bị bất ngờ.
I: giao diện nhỏ :: Không ai phải nhận thứ mình không dùng.
D: phụ thuộc vào giao diện :: Phần quan trọng không dính vào chi tiết.
```

Trong bài này, **giao diện** (*interface*) là một class chỉ có hàm thuần ảo: nó nói "làm được gì" mà không nói "làm thế nào". Nếu chưa quen với hàm ảo, đọc bài [Virtual và vtable](#/vi/l/virtual-vtable) trước.

## 1. S: một lý do để sửa

### Là gì

Tên đầy đủ: **Single Responsibility Principle**. Mỗi class chỉ nên có **một lý do để bị sửa**.

"Một trách nhiệm" không có nghĩa là một class chỉ được có một hàm. Cách hỏi đúng là: **những ai sẽ yêu cầu sửa class này?**

Ví dụ class `Invoice` (hóa đơn) dưới đây có ba nhóm người cùng muốn sửa:

```cpp bad
class Invoice {
public:
    void add(std::string name, int price, int count);
    int total() const;            // cách tính thuế: kế toán quyết định
    void print() const;           // cách trình bày: nhóm giao diện quyết định
    void saveToMySql() const;     // cách lưu: nhóm hạ tầng quyết định
};
```

Hậu quả thấy ngay: nhóm giao diện đổi cách in, lỡ tay làm hỏng cách tính thuế. Hoặc bạn chỉ muốn test phép tính tổng, mà phải có thư viện MySQL thì mới biên dịch được.

### Cách dùng

Tách theo **người yêu cầu**: dữ liệu một nơi, phép tính một nơi, cách trình bày một nơi.

```cpp good run
#include <iostream>
#include <string>
#include <vector>

struct Line { std::string name; int price, count; };
struct Invoice { std::vector<Line> lines; };      // chỉ giữ dữ liệu

int total(const Invoice& inv, int taxPercent) {   // chỉ tính tiền
    int sum = 0;
    for (const Line& l : inv.lines) sum += l.price * l.count;
    return sum + sum * taxPercent / 100;
}

void print(std::ostream& out, const Invoice& inv, int money) {  // chỉ trình bày
    for (const Line& l : inv.lines) out << l.name << " x" << l.count << "\n";
    out << "total " << money << "\n";
}

int main() {
    Invoice inv{{{"pen", 10, 3}, {"book", 70, 1}}};
    print(std::cout, inv, total(inv, 10));
}
```
```output
pen x3
book x1
total 110
```

Hai thứ tốt lên:

- `total` test được bằng một dòng: đưa hóa đơn vào, so con số trả về. Không cần màn hình, không cần database.
- `print` nhận `std::ostream&` nên in ra màn hình, ra file hay ra chuỗi đều được mà không phải sửa.

Để ý rằng ở đây không có class nào thêm cả, chỉ có hai hàm thường. Trong C++, tách trách nhiệm không bắt buộc phải tạo class.

### Khi nào dùng

Những dấu hiệu cho thấy nên tách:

| Dấu hiệu | Ví dụ |
|---|---|
| tên class có "And", "Manager", "Utils" | `UserAndOrderManager` |
| các hàm chia thành nhóm, mỗi nhóm chỉ dùng một phần biến | nửa trên dùng `socket_`, nửa dưới dùng `font_` |
| test một việc nhỏ mà phải dựng rất nhiều thứ | tính tổng tiền mà cần database |
| hai người làm hai việc khác nhau hay sửa trùng một file | xung đột khi merge, tuần nào cũng có |

### Lỗi hay gặp

**Đếm dòng để kết luận.** Một bộ phân tích cú pháp dài 1000 dòng nhưng chỉ có một lý do để đổi thì vẫn ổn. Độ dài chỉ là gợi ý để bạn xem lại.

**Tách quá vụn.** Muốn hiểu một luồng xử lý mà phải mở mười file, mỗi file năm dòng, thì khó đọc hơn lúc đầu. Những thứ **luôn đổi cùng nhau** nên ở cạnh nhau.

**Tách code mà không tách dữ liệu.** Ba class cùng nhận con trỏ tới một struct khổng lồ rồi sửa lẫn lộn trong đó. Nhìn thì đã tách, thực ra vẫn dính.

## 2. O: thêm mà không sửa

### Là gì

Tên đầy đủ: **Open/Closed Principle**. Code nên **mở** để thêm tính năng, và **đóng** với việc sửa lại phần đã chạy ổn.

Nghe như mâu thuẫn, nhưng ổ cắm điện làm đúng như vậy: cắm thêm thiết bị mới thì được, không phải sửa lại ổ cắm.

Dấu hiệu vi phạm rõ nhất là cùng một `switch` theo kiểu xuất hiện ở **nhiều nơi**:

```cpp bad
void send(Kind k, const std::string& msg) {
    switch (k) { case Kind::Email: /*...*/ break; case Kind::Sms: /*...*/ break; }
}
int cost(Kind k) {
    switch (k) { case Kind::Email: return 0; case Kind::Sms: return 300; }
    return 0;
}
// thêm Kind::Chat: phải tìm và sửa đủ mọi switch, quên một chỗ là có lỗi
```

### Cách dùng

Gom những gì **khác nhau giữa các loại** vào một giao diện. Mỗi loại là một class.

```cpp good run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Channel {                                  // điểm mở rộng
    virtual ~Channel() = default;
    virtual void send(const std::string& msg) const = 0;
    virtual int cost() const = 0;
};
struct Email : Channel {
    void send(const std::string& m) const override { std::cout << "email: " << m << "\n"; }
    int cost() const override { return 0; }
};
struct Sms : Channel {
    void send(const std::string& m) const override { std::cout << "sms: " << m << "\n"; }
    int cost() const override { return 300; }
};

// Hàm này không biết có những loại nào
int announce(const std::vector<std::unique_ptr<Channel>>& all, const std::string& msg) {
    int money = 0;
    for (const auto& c : all) { c->send(msg); money += c->cost(); }
    return money;
}

struct Chat : Channel {  // thêm sau, announce() giữ nguyên
    void send(const std::string& m) const override { std::cout << "chat: " << m << "\n"; }
    int cost() const override { return 10; }
};

int main() {
    std::vector<std::unique_ptr<Channel>> all;
    all.push_back(std::make_unique<Email>());
    all.push_back(std::make_unique<Sms>());
    all.push_back(std::make_unique<Chat>());
    int money = announce(all, "sale today");
    std::cout << "cost " << money << "\n";
}
```
```output
email: sale today
sms: sale today
chat: sale today
cost 310
```

`Chat` ra đời sau `announce`, vậy mà `announce` vẫn dùng được nó. Nếu `Chat` quên viết `cost()`, compiler báo lỗi ngay ở dòng `make_unique<Chat>()`, vì class còn hàm thuần ảo thì không tạo object được. So với `switch`, bạn không còn phải nhớ mình đã sửa đủ chỗ chưa.

Nơi duy nhất phải biết tên `Chat` là chỗ **tạo** ra nó. Việc gom chỗ tạo vào một nơi là nội dung bài [Singleton và Factory](#/vi/l/singleton-factory).

### Bên dưới

Hàm ảo chỉ mở theo **một hướng**. Hãy nhìn bảng này: hàng là loại, cột là việc.

| | `send` | `cost` | thêm việc `retry`? |
|---|---|---|---|
| Email | có | có | phải sửa |
| Sms | có | có | phải sửa |
| Chat (mới) | thêm một class | cùng class đó | |

- Với hàm ảo, thêm một **hàng** thì dễ (một class mới), thêm một **cột** thì phải sửa mọi class.
- Với `switch` hoặc `std::variant`, ngược lại: thêm một **cột** thì dễ (một hàm mới), thêm một **hàng** thì phải sửa mọi hàm.

Không có thiết kế nào đóng với mọi thay đổi. Bạn đang **chọn một hướng** hay thay đổi nhất rồi mở theo hướng đó.

### Khi nào dùng

- Hay thêm **loại** mới: hàm ảo.
- Loại cố định, hay thêm **phép toán** mới: `enum class` kèm `switch`, hoặc [`std::variant`](#/vi/l/strategy-state-visitor). Compiler có thể nhắc chỗ quên xử lý.
- Chỉ có một `switch`, ở một nơi, ít khi đổi: **để yên**. Nó ngắn và dễ đọc nhất.

### Lỗi hay gặp

**Hiểu là "cấm sửa code cũ".** Sửa lỗi và đơn giản hóa code cũ vẫn là việc phải làm. Nguyên tắc này chỉ nói về cách **thêm biến thể mới**.

**Làm sẵn điểm mở rộng cho mọi thứ.** Bạn đoán sẽ có nhiều loại database, cuối cùng yêu cầu thật lại là nhiều loại tiền tệ. Đoán sai hướng thì vừa tốn công, vừa khó đọc hơn. Chờ tới lần thứ hai hoặc thứ ba phải sửa theo cùng một hướng rồi hãy tách.

**Có giao diện rồi vẫn hỏi kiểu.** Trong `announce` mà viết `if (dynamic_cast<Sms*>(...))` thì hàm này lại phải biết từng loại. Điểm khác nhau đó nên thành một hàm trong giao diện.

## 3. L: class con giữ lời hứa

### Là gì

Tên đầy đủ: **Liskov Substitution Principle**, đặt theo tên nhà khoa học máy tính Barbara Liskov. Ở đâu dùng được class cha thì phải **thay được bằng class con** mà chương trình vẫn đúng.

Class cha giống như một **hợp đồng**. Bạn thuê thợ sơn theo hợp đồng "sơn xong trong ngày". Công ty gửi người khác tới thay cũng được, miễn là người đó cũng sơn xong trong ngày. Người tới thay mà nói "tôi chỉ sơn khi trời nắng" là phá hợp đồng.

Một hợp đồng có ba phần. Class con **không được đòi nhiều hơn** và **không được đảm bảo ít hơn**:

| Phần | Class cha hứa | Class con vi phạm khi |
|---|---|---|
| Đầu vào | nhận mọi số tiền không quá số dư | chỉ nhận bội của 100 |
| Kết quả | rút xong thì số dư giảm | ném "không hỗ trợ", hoặc không làm gì |
| Điều luôn đúng | số dư không bao giờ âm | cho phép âm |

### Cách dùng

Tài khoản tiết kiệm có kỳ hạn cũng "là một" tài khoản, nên kế thừa nghe rất tự nhiên:

```cpp bad run
#include <iostream>
#include <stdexcept>

class Account {
public:
    explicit Account(int money) : money_(money) {}
    virtual ~Account() = default;
    // Lời hứa: amount <= balance() thì luôn rút được
    virtual void withdraw(int amount) { money_ -= amount; }
    int balance() const { return money_; }
private:
    int money_;
};
class FixedDeposit : public Account {             // tiền gửi có kỳ hạn
public:
    using Account::Account;
    void withdraw(int) override { throw std::logic_error("locked until June"); }
};

void payBill(Account& a, int bill) {              // tin vào lời hứa của Account
    if (a.balance() >= bill) a.withdraw(bill);
}

int main() {
    Account normal(500);
    payBill(normal, 200);
    std::cout << normal.balance() << "\n";
    FixedDeposit locked(500);
    try { payBill(locked, 200); }
    catch (const std::exception& e) { std::cout << "error: " << e.what() << "\n"; }
}
```
```output
300
error: locked until June
```

`payBill` không làm gì sai. Nó kiểm tra số dư đúng như lời hứa, rồi vẫn nhận exception. Lỗi nằm ở `FixedDeposit`: nó nhận là `Account` nhưng không làm được điều `Account` hứa.

Cách sửa: chỉ hứa điều mà **mọi** class con làm được. Khả năng rút tiền tách thành một giao diện riêng.

```cpp good run
#include <iostream>

struct Account {                                  // mọi tài khoản đều có số dư
    virtual ~Account() = default;
    virtual int balance() const = 0;
};
struct Withdrawable : Account {                   // chỉ loại rút được mới cài
    virtual void withdraw(int amount) = 0;
};
class Checking : public Withdrawable {
public:
    explicit Checking(int m) : money_(m) {}
    int balance() const override { return money_; }
    void withdraw(int amount) override { money_ -= amount; }
private:
    int money_;
};
class FixedDeposit : public Account {
public:
    explicit FixedDeposit(int m) : money_(m) {}
    int balance() const override { return money_; }
private:
    int money_;
};

void payBill(Withdrawable& a, int bill) {
    if (a.balance() >= bill) a.withdraw(bill);
}

int main() {
    Checking c(500);
    FixedDeposit f(500);
    payBill(c, 200);
    // payBill(f, 200);  // không biên dịch được: đúng ý mình
    std::cout << c.balance() + f.balance() << "\n";
}
```
```output
800
```

Lỗi lúc chạy đã biến thành **lỗi lúc biên dịch**. Đó là phần thưởng khi giao diện nói đúng sự thật.

### Bên dưới

Compiler chỉ kiểm tra **chữ ký**: tên hàm, tham số, kiểu trả về. Nó không đọc được lời hứa "luôn rút được". Vì vậy vi phạm Liskov biên dịch sạch sẽ, không một cảnh báo, và chỉ lộ ra khi chạy.

Có vài phần của hợp đồng mà compiler kiểm tra được, nên hãy viết chúng ra bằng code:

- `noexcept` ở hàm của class cha: hàm override phải `noexcept` theo, nếu không sẽ báo lỗi.
- `const`: hàm của class cha là `const` thì hàm override cũng phải là `const`.
- Kiểu trả về: class con được trả về kiểu **cụ thể hơn** (`Circle*` thay cho `Shape*`), không được rộng hơn.

Phần còn lại, hãy viết **một bộ test chung** cho giao diện rồi chạy với từng class con. Class nào không qua được là không thay thế được.

### Lỗi hay gặp

**Kế thừa vì ngoài đời nó "là một".** Hình vuông là hình chữ nhật trong toán học. Trong code, nếu `Rectangle` cho đổi riêng từng cạnh thì `Square` không giữ được lời hứa đó. Ví dụ kinh điển này có ở phần luyện code cuối trang.

**Class con ném "không hỗ trợ" hoặc để thân hàm rỗng.** Hàm rỗng còn tệ hơn: nơi gọi tưởng đã làm xong. Đó là dấu hiệu giao diện đang hứa quá nhiều, hãy tách nó ra.

**Nơi dùng phải hỏi "bạn là loại nào".** `if (dynamic_cast<Penguin*>(bird))` mọc lên khắp nơi vì chim cánh cụt không bay được. Tách khả năng bay thành giao diện riêng, chỉ loài bay được mới cài.

## 4. I: giao diện nhỏ

### Là gì

Tên đầy đủ: **Interface Segregation Principle**. Nhiều giao diện nhỏ tốt hơn một giao diện to. **Không ai phải phụ thuộc vào hàm mà mình không dùng.**

Hãy nghĩ tới cái điều khiển TV có 60 nút, trong khi ông bà chỉ cần nút nguồn, kênh và âm lượng. Đưa cho ông bà cái điều khiển ba nút thì không ai bấm nhầm được gì.

```cpp bad
struct Machine {
    virtual ~Machine() = default;
    virtual void print(const Doc&) = 0;
    virtual Doc scan() = 0;
    virtual void fax(const Doc&) = 0;
};
class CheapPrinter : public Machine {
    void print(const Doc& d) override { /*...*/ }
    // bị ép phải viết
    Doc scan() override { throw std::logic_error("no scanner"); }
    void fax(const Doc&) override {}  // im lặng, càng nguy hiểm
};
```

Giao diện quá to dẫn thẳng tới vi phạm Liskov ở phần trước: class con không làm được hết nên phải nói dối.

### Cách dùng

Tách theo **nhóm việc mà bên dùng cần**. Trong C++, một class kế thừa được nhiều giao diện, nên tách ra không mất gì cả.

```cpp good run
#include <iostream>
#include <string>

struct Printer { virtual ~Printer() = default; virtual void print(const std::string&) = 0; };
struct Scanner { virtual ~Scanner() = default; virtual std::string scan() = 0; };

class CheapPrinter : public Printer {
public:
    void print(const std::string& s) override { std::cout << "[" << s << "]\n"; }
};
class OfficeMachine : public Printer, public Scanner {
public:
    void print(const std::string& s) override { std::cout << "<" << s << ">\n"; }
    std::string scan() override { return "contract"; }
};

void printReport(Printer& p) { p.print("report"); }          // chỉ cần in
void copyPage(Scanner& s, Printer& p) { p.print(s.scan()); } // cần cả hai

int main() {
    CheapPrinter cheap;
    OfficeMachine office;
    printReport(cheap);
    printReport(office);
    copyPage(office, cheap);                      // quét ở máy này, in ở máy kia
}
```
```output
[report]
<report>
[contract]
```

Dòng cuối là lợi ích không ngờ tới: vì `copyPage` nhận hai giao diện riêng, bạn ghép được máy quét này với máy in kia. Với giao diện `Machine` to, bạn không nghĩ tới việc đó.

### Bên dưới

**Lợi ích riêng của C++: ít phải biên dịch lại.** Mọi file `#include "machine.h"` đều phải biên dịch lại khi file đó đổi. Thêm hàm `staple()` vào một giao diện to thì cả dự án build lại, kể cả những nơi chỉ in. Tách nhỏ thì chỉ những nơi dùng đúng phần đó phải build lại.

**Cái giá:** mỗi giao diện góp thêm một con trỏ vtable vào object. Trên máy 64 bit:

```cpp run
#include <iostream>
struct A { virtual ~A() = default; virtual void a() = 0; };
struct B { virtual ~B() = default; virtual void b() = 0; };
struct C { virtual ~C() = default; virtual void c() = 0; };
struct All : A, B, C { void a() override {} void b() override {} void c() override {} };

int main() { std::cout << sizeof(All) / sizeof(void*) << " vtable pointers\n"; }
```
```output
3 vtable pointers
```

24 byte cho mỗi object. Với một cái máy in thì không đáng kể. Với mười triệu điểm ảnh thì đáng kể.

### Khi nào dùng

- Bên dùng chỉ cần **một** hàm: khỏi cần giao diện, nhận [`std::function`](#/vi/l/lambda-function) hoặc tham số template cho gọn.
- Vài hàm **luôn được dùng cùng nhau**, như `open`, `read`, `close`: để chung một giao diện.
- Có bên chỉ đọc và bên vừa đọc vừa ghi: tách `Reader` và `Writer`. Nhìn chữ ký hàm là biết nó có thể sửa dữ liệu hay không.

### Lỗi hay gặp

**Để bên cung cấp quyết định giao diện.** Class MySQL có 100 chức năng, nên giao diện cũng có 100 hàm. Hãy làm ngược lại: nhìn **bên dùng** cần gì. Cần lưu đơn hàng thì giao diện chỉ có `save`.

**Tách tới mức mỗi hàm một giao diện.** Chữ ký hàm phải nhận năm tham số giao diện cho một việc. Nếu năm thứ đó luôn đi cùng nhau thì chúng là một.

**Quên destructor ảo ở từng giao diện.** Mỗi giao diện đều có thể là kiểu của con trỏ dùng để `delete`, nên cái nào cũng cần `virtual ~X() = default;`.

## 5. D: phụ thuộc vào giao diện

### Là gì

Tên đầy đủ: **Dependency Inversion Principle**. Phần quan trọng của chương trình (luật nghiệp vụ) không nên phụ thuộc thẳng vào chi tiết (MySQL, mạng, đồng hồ). **Cả hai cùng phụ thuộc vào một giao diện.**

```diagram dependency-inversion
1. `OrderService` tự tạo `MySqlStore`: muốn đổi hay test đều phải sửa nó.
2. Tách một giao diện `Store`. Mũi tên phụ thuộc đảo chiều về phía giao diện.
3. **Dependency injection**: nơi khởi động chương trình chọn class thật rồi truyền vào.
4. Khi test, truyền bản giả vào. `OrderService` không biết và không cần sửa.
```

Chữ "đảo ngược" (*inversion*) nằm ở hình 2. Trước đó mũi tên đi từ phần quan trọng xuống chi tiết. Sau đó `MySqlStore` là bên phải chạy theo giao diện mà `OrderService` đặt ra.

Ba từ rất hay bị lẫn:

| | Dependency **inversion** | Dependency **injection** | Service **locator** |
|---|---|---|---|
| Là gì | nguyên tắc | kỹ thuật: đưa phụ thuộc từ ngoài vào | hỏi một nơi toàn cục để lấy |
| Nói gọn | phụ thuộc vào giao diện | nhận qua constructor | tự đi lấy trong thân hàm |
| Nhìn chữ ký có biết class cần gì không | | có | không, bị giấu |
| Test | | dễ | phải dựng trạng thái toàn cục |

### Cách dùng

```cpp good run
#include <iostream>
#include <string>
#include <vector>

struct Store {                                    // bên DÙNG đặt ra giao diện này
    virtual ~Store() = default;
    virtual bool save(const std::string& order) = 0;
};

class OrderService {
public:
    explicit OrderService(Store& s) : store_(s) {}      // nhận từ ngoài vào
    std::string place(const std::string& item) {
        if (item.empty()) return "nothing to buy";
        return store_.save(item) ? "ok" : "please try again";
    }
private:
    Store& store_;
};

struct FakeStore : Store {                        // bản giả cho test
    bool online = true;
    std::vector<std::string> saved;
    bool save(const std::string& o) override {
        if (online) saved.push_back(o);
        return online;
    }
};

int main() {
    FakeStore store;                              // tạo trước, hủy sau
    OrderService service(store);
    std::cout << service.place("book") << ", saved " << store.saved.size() << "\n";
    store.online = false;                         // giả vờ mất kết nối
    std::cout << service.place("pen") << ", saved " << store.saved.size() << "\n";
    std::cout << service.place("") << "\n";
}
```
```output
ok, saved 1
please try again, saved 1
nothing to buy
```

Dòng thứ hai là thứ khó làm nhất nếu dùng database thật: làm sao để nó **mất kết nối đúng lúc**? Với bản giả thì chỉ cần đổi một biến. Test chạy trong vài mili giây và không cần cài gì.

**Không chỉ database mới là phụ thuộc.** Giờ hệ thống, số ngẫu nhiên, file, mạng, biến môi trường đều là phụ thuộc, vì chúng làm kết quả mỗi lần mỗi khác. Khi chỉ cần một hành vi, `std::function` là đủ:

```cpp run
#include <functional>
#include <iostream>
#include <utility>

class Game {
public:
    explicit Game(std::function<int()> roll) : roll_(std::move(roll)) {}
    const char* play() { return roll_() + roll_() >= 10 ? "win" : "lose"; }
private:
    std::function<int()> roll_;                   // xúc xắc: thật hoặc giả
};

int main() {
    Game lucky([] { return 6; });
    Game unlucky([] { return 1; });
    std::cout << lucky.play() << " " << unlucky.play() << "\n";
}
```
```output
win lose
```

Khi chạy thật, bạn truyền vào một lambda dùng `std::mt19937`. Khi test, bạn quyết định xúc xắc ra mặt nào.

### Bên dưới

Chọn cách truyền tùy theo **lúc nào** biết kiểu thật:

| Truyền bằng | Hợp khi | Cái giá |
|---|---|---|
| giao diện ảo | chọn lúc chạy, cần bản giả khi test | mỗi lời gọi qua vtable, thường không inline |
| tham số template | biết lúc biên dịch, vòng lặp nóng | code nằm ở header, biên dịch lâu hơn |
| `std::function` | chỉ cần một hành vi | có thể cấp phát heap khi capture lớn |

Chọn cách giữ tùy theo **ai sở hữu**: tham chiếu nếu nơi khác sở hữu và sống lâu hơn, `unique_ptr` nếu class này sở hữu, `shared_ptr` chỉ khi thật sự dùng chung ([bài smart pointer](#/vi/l/smart-pointers)).

Lợi ích về build: file chứa `OrderService` chỉ `#include "store.h"`. Sửa bên trong `MySqlStore` thì file đó không phải biên dịch lại, và cũng không cần header của MySQL.

### Lỗi hay gặp

**Tự tạo phụ thuộc trong thân hàm.**

```cpp bad
void OrderService::place(const Order& o) {
    MySqlStore store("prod-db:3306");             // không thay được khi test
    store.save(o);
}
```

Chữ ký hàm không hề nói rằng nó cần database. Người dùng chỉ biết khi test chạy và treo vì không kết nối được.

**Phụ thuộc chết trước bên dùng.** Class giữ `Store&` thì `Store` phải sống lâu hơn. Nếu không:

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <memory>

struct Store { int count = 0; virtual ~Store() = default; virtual void save() { ++count; } };
struct Service { Store& store; void place() { store.save(); } };

int main() {
    auto store = std::make_unique<Store>();
    Service service{*store};
    store.reset();                                // Store chết trước
    service.place();                              // gọi vào vùng nhớ đã trả
}
```

Trong `main`, hãy khai báo phụ thuộc **trước** và bên dùng **sau**. Biến cục bộ bị hủy theo thứ tự ngược lại, nên bên dùng luôn chết trước.

**Giao diện cho đúng một class.** `IUserService` chỉ có một `UserService`, không test nào thay nó, không ai định thay. Đó là thêm file để đọc mà không mua được gì.

## 6. Kết hợp và so sánh

### Năm nguyên tắc cạnh nhau

| Chữ | Câu hỏi để kiểm tra | Dấu hiệu vi phạm | Cách sửa thường dùng |
|---|---|---|---|
| **S** | ai sẽ yêu cầu sửa class này? | nhiều nhóm người, một file | tách theo người yêu cầu |
| **O** | thêm loại mới phải sửa mấy chỗ? | cùng một `switch` ở nhiều nơi | hàm ảo, hoặc `variant` |
| **L** | thay class con vào có ai bất ngờ không? | ném "không hỗ trợ", `dynamic_cast` | hứa ít lại, tách khả năng |
| **I** | có ai nhận hàm mình không dùng không? | hàm rỗng cho đủ | chia nhỏ theo bên dùng |
| **D** | test được mà không cần đồ thật không? | `new` hoặc tạo kết nối trong thân hàm | nhận giao diện qua constructor |

### Cả năm trong một chương trình

Một bộ theo dõi nhiệt độ: đọc cảm biến, quá nóng thì báo.

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

struct Sensor { virtual ~Sensor() = default; virtual int read() = 0; };  // I
// I
struct Alert { virtual ~Alert() = default; virtual void raise(int temp) = 0; };

class Monitor {                                   // S: chỉ quyết định khi nào báo
public:
    Monitor(Sensor& s, std::vector<std::unique_ptr<Alert>> a, int limit)  // D
        : sensor_(s), alerts_(std::move(a)), limit_(limit) {}
    void tick() {
        int t = sensor_.read();
        if (t <= limit_) return;
        for (auto& a : alerts_) a->raise(t);      // L: gọi như nhau với mọi loại
    }
private:
    Sensor& sensor_;
    std::vector<std::unique_ptr<Alert>> alerts_;
    int limit_;
};

struct FakeSensor : Sensor {                      // phát lại dãy số có sẵn
    std::vector<int> values;
    std::size_t next = 0;
    explicit FakeSensor(std::vector<int> v) : values(std::move(v)) {}
    int read() override { return values[next++]; }
};
struct Siren : Alert { void raise(int) override { std::cout << "siren!\n"; } };
struct Log : Alert {  // O: thêm loại mới, Monitor giữ nguyên
    void raise(int t) override { std::cout << "log: " << t << " degrees\n"; }
};

int main() {
    FakeSensor sensor({25, 90, 30});
    std::vector<std::unique_ptr<Alert>> alerts;
    alerts.push_back(std::make_unique<Siren>());
    alerts.push_back(std::make_unique<Log>());
    Monitor m(sensor, std::move(alerts), 80);
    for (int i = 0; i < 3; ++i) m.tick();
}
```
```output
siren!
log: 90 degrees
```

Ba lần đọc, chỉ lần 90 độ vượt ngưỡng 80 nên chỉ có một đợt báo. Bạn vừa kiểm tra được tình huống "quá nóng" mà không phải hơ nóng cái cảm biến nào.

### Kế thừa hay ghép object

Câu "ưu tiên *composition* hơn *inheritance*" hay đi kèm với SOLID:

| | Kế thừa | Ghép object (composition) |
|---|---|---|
| Quan hệ | "là một" | "có một" |
| Độ dính | chặt, class con thấy cả chi tiết `protected` | lỏng, chỉ thấy hàm public |
| Đổi khi đang chạy | không | có |
| Dùng khi | cần đa hình **và** giữ được lời hứa của cha | mọi trường hợp còn lại |

Kế thừa để thêm tính năng rất dễ bùng nổ số class. Một cái nút có thể có viền, có bóng, có thanh cuộn. Ba thứ bật tắt tùy ý là 2 × 2 × 2 = **8 class** nếu dùng kế thừa. Ghép object thì chỉ cần 3 phần rời. Mẫu [Decorator](#/vi/l/adapter-decorator) làm đúng việc này.

### Khi SOLID làm code tệ đi

Interviewer cấp cao rất thích câu này, vì nó cho thấy bạn đã làm thật:

- Giao diện chỉ có một class, factory chỉ tạo đúng một kiểu.
- Muốn hiểu một lần bấm nút phải mở mười file.
- Lời gọi ảo trong vòng lặp hàng triệu lần: không inline được, dữ liệu rải rác trên heap ([bài CPU cache](#/vi/l/cpu-cache)). Cách chữa là đặt ranh giới ảo ở mức **thô**: một lời gọi cho cả mảng, thay vì cho từng phần tử.

Cách làm an toàn: viết thẳng, đơn giản trước. Khi phải sửa lần thứ hai hoặc thứ ba theo **cùng một hướng**, hoặc khi cần test mà không test được, thì tách.

### Gặp một class 5000 dòng không có test

1. **Đừng viết lại từ đầu.** Trong 5000 dòng đó có những lần sửa lỗi mà không ai còn nhớ.
2. Viết test ghi lại hành vi **hiện tại** ở mức ngoài cùng, kể cả chỗ trông kỳ lạ.
3. Tìm nhóm biến và hàm hay đi cùng nhau, tách từng nhóm thành class riêng (**S**).
4. Đưa phụ thuộc cứng như database và thời gian ra ngoài constructor (**D**).
5. Mỗi bước nhỏ, chạy test, rồi gộp. Ưu tiên phần hay phải sửa. Phần ổn định thì để yên.

## 7. Câu hỏi phỏng vấn

### [sp-solid] [fresher] SOLID là gì?
@short
Là năm nguyên tắc thiết kế: mỗi class một trách nhiệm; mở để mở rộng, đóng với sửa đổi; class con thay được class cha; giao diện nhỏ gọn; và phụ thuộc vào giao diện thay vì class cụ thể. Mục đích chung là khi yêu cầu đổi thì phải sửa ít chỗ. Em hay dùng nhất là nguyên tắc đầu và nguyên tắc cuối.
@detail
Hãy chuẩn bị một ví dụ của chính bạn cho ít nhất hai nguyên tắc. Interviewer gần như luôn hỏi tiếp "ví dụ?".

Cách kể gọn: *trước đây class X làm cả A và B; mỗi lần đổi A thì hỏng B; em tách ra; từ đó sửa A không phải test lại B*.
@follow Dependency inversion khác dependency injection thế nào? :: Inversion là nguyên tắc: phụ thuộc vào giao diện. Injection là kỹ thuật: truyền phụ thuộc từ ngoài vào, thường qua constructor.
@trap Đọc thuộc năm cái tên mà không có ví dụ.
@key
- năm nguyên tắc
- mục đích: dễ thay đổi
- ví dụ của mình

### [so-srp] [fresher] Làm sao biết một class đang có quá nhiều trách nhiệm?
@short
Em hỏi: những ai sẽ yêu cầu sửa class này. Nếu có hai nhóm người với hai lý do khác nhau, ví dụ cách tính tiền và cách in hóa đơn, thì nên tách. Dấu hiệu khác là các hàm chia thành nhóm, mỗi nhóm chỉ dùng một phần biến, hoặc test một việc nhỏ mà phải dựng cả DB.
@detail
Tách quá nhỏ cũng có hại: một thay đổi phải mở mười file. Mục tiêu là những thứ **thay đổi cùng nhau thì ở cùng nhau**, tức là cohesion cao.
@follow Class 1000 dòng có chắc là vi phạm không? :: Không chắc. Một parser dài nhưng chỉ có một lý do để đổi vẫn ổn. Độ dài chỉ là gợi ý để xem lại.
@trap "Mỗi class chỉ nên có một hàm."
@key
- một lý do để sửa
- ai yêu cầu sửa
- cohesion
- không tách quá nhỏ

### [so-dip] [junior] Vì sao inject phụ thuộc giúp code dễ test?
@short
Vì class không tự tạo DB, mạng hay đồng hồ nữa, mà nhận qua constructor dưới dạng giao diện. Khi test, em truyền một bản giả lưu trong bộ nhớ, nên test chạy nhanh, không cần server, và ép được các tình huống khó như mất kết nối. Khi chạy thật, main truyền bản thật vào.
@detail
Nơi duy nhất biết class cụ thể nên là gần `main`, hay gọi là *composition root*.

Trong C++ phải nói rõ ai sở hữu: nhận `Store&` thì `Store` phải sống lâu hơn; nhận `unique_ptr<Store>` thì class này sở hữu.
@follow Không muốn lời gọi ảo thì làm sao? :: Dùng template: `OrderService<Store>`. Kiểu chọn lúc biên dịch, inline được, đổi lại code phải nằm trong header và mỗi kiểu sinh ra một bản.
@trap Quên nói vòng đời của phụ thuộc được truyền vào.
@key
- truyền qua constructor
- bản giả khi test
- main chọn class thật
- ai sở hữu

### [sp-composition] [junior] Vì sao nói "ưu tiên composition hơn inheritance"?
@short
Vì kế thừa tạo ràng buộc chặt nhất: class con phụ thuộc cả vào chi tiết của class cha, và quan hệ đó cố định lúc biên dịch. Ghép object thì chỉ dùng qua giao diện công khai, và đổi được khi đang chạy. Em dùng kế thừa khi thật sự cần đa hình và class con giữ đúng lời hứa của class cha, không dùng chỉ để lấy lại code.
@detail
Ví dụ: kế thừa `std::vector` để thêm một hàm là không nên, vì nó không có destructor ảo và mọi hàm của nó đều lộ ra.
@follow Cho ví dụ kế thừa làm bùng nổ số class. :: Nút có viền, có thanh cuộn, có bóng: kết hợp bằng kế thừa cần tám class. Dùng Decorator hoặc ghép thì chỉ cần ba phần.
@trap Nói "không bao giờ dùng kế thừa".
@key
- ràng buộc chặt
- đổi lúc chạy
- kế thừa để có đa hình, không phải lấy lại code

### [sp-liskov] [middle] Cho ví dụ vi phạm Liskov và cách sửa.
@short
Square kế thừa Rectangle: setWidth của Square đổi luôn chiều cao, nên hàm đặt rộng 5, cao 4 rồi chờ diện tích 20 sẽ sai. Class con đã phá lời hứa của class cha. Em sửa bằng cách không cho hai class kế thừa nhau, mà cùng cài giao diện Shape có hàm area, hoặc bỏ các hàm sửa để object không đổi được.
@detail
Dấu hiệu khác: class con ném "không hỗ trợ", làm hàm rỗng, hoặc nơi dùng phải `dynamic_cast` để xử lý riêng.

Quy tắc: class con không được đòi hỏi nhiều hơn và không được đảm bảo ít hơn class cha.
@follow Chim cánh cụt và hàm fly thì sao? :: Tách khả năng bay thành giao diện riêng, chỉ những loài bay được mới cài. Đây cũng là interface segregation.
@trap Nói "hình vuông là hình chữ nhật nên kế thừa đúng".
@key
- phá lời hứa của cha
- Square, Rectangle
- tách giao diện
- không đòi thêm, không hứa ít

### [so-ocp] [middle] Thấy một switch theo loại object ở nhiều nơi, bạn làm gì?
@short
Nếu hay thêm loại mới, em chuyển phần khác nhau thành hàm ảo trong từng class, để thêm loại chỉ là thêm một class. Nếu các loại cố định mà hay thêm phép tính mới, em giữ kiểu đóng bằng enum class hoặc variant, vì compiler báo chỗ quên xử lý. Còn nếu switch chỉ có một chỗ và ít đổi thì em để yên.
@detail
Điểm mấu chốt là hướng thay đổi: thêm **kiểu** thì dùng hàm ảo, thêm **phép toán** thì dùng `variant` và `visit`.

Với `switch` trên `enum class`, bỏ nhánh `default` để `-Wswitch` cảnh báo khi thêm giá trị mới mà quên xử lý.
@follow Vì sao không làm sẵn điểm mở rộng cho mọi thứ? :: Vì đoán sai hướng thì vừa tốn công vừa khó đọc hơn, và khi yêu cầu thật đến vẫn phải sửa. Chờ thấy thay đổi thật rồi mới tách.
@trap Mọi switch đều xấu.
@key
- hướng thay đổi nào
- hàm ảo khi thêm kiểu
- variant khi thêm phép toán
- không đoán trước

### [so-isp] [middle] Interface segregation giúp gì cụ thể trong C++?
@short
Ba điều. Class cài đặt không phải viết hàm rỗng cho những thứ nó không làm. Bản giả khi test ngắn lại. Và nơi dùng ít phụ thuộc hơn nên ít phải biên dịch lại khi giao diện thêm hàm. Một class C++ kế thừa được nhiều giao diện thuần ảo, nên tách ra không mất khả năng gì.
@detail
Ví dụ `Printer` có `print`, `scan`, `fax`. Máy in rẻ tiền phải ném lỗi ở `scan`, vậy là vi phạm luôn Liskov. Tách thành `Printer` và `Scanner`, máy đa năng cài cả hai.

Mỗi giao diện kế thừa thêm thường tốn thêm một con trỏ vtable trong object.
@follow Tách tới mức mỗi giao diện một hàm thì sao? :: Nếu bên dùng chỉ cần một hàm thì `std::function` gọn hơn. Còn những hàm luôn được dùng cùng nhau thì nên ở cùng một giao diện.
@trap Chỉ nói "chia nhỏ cho dễ nhìn".
@key
- không viết hàm rỗng
- bản giả ngắn
- ít biên dịch lại
- kế thừa nhiều giao diện

### [sp-legacy] [senior] Bạn nhận một class 5000 dòng không có test. Bạn làm gì?
@short
Em không viết lại ngay. Trước hết viết test ghi lại hành vi hiện tại ở mức ngoài cùng. Sau đó tìm chỗ tách: những nhóm biến và hàm hay đi cùng nhau thành class riêng, phụ thuộc cứng như DB và thời gian thành giao diện truyền vào. Mỗi bước nhỏ, luôn chạy test, gộp thường xuyên. Ưu tiên phần hay phải sửa, phần ổn định thì để yên.
@detail
Kỹ thuật hữu ích: *extract class*, giữ class cũ làm vỏ gọi sang class mới để nơi dùng chưa phải sửa ngay.

Nhìn lịch sử git để biết phần nào hay đổi và hay lỗi.
@follow Thuyết phục quản lý thế nào? :: Gắn với chi phí cụ thể: số lỗi và thời gian sửa ở phần đó, và làm xen kẽ với tính năng thay vì xin dừng vài tháng.
@trap "Viết lại từ đầu cho sạch."
@key
- test hành vi hiện tại trước
- bước nhỏ
- tách phụ thuộc
- ưu tiên chỗ hay đổi

### [so-overdo] [senior] Khi nào áp dụng SOLID lại làm code tệ đi?
@short
Khi trừu tượng hóa trước khi có nhu cầu: giao diện chỉ có một class, factory tạo đúng một kiểu, hay chia nhỏ tới mức muốn hiểu một luồng phải mở mười file. Trong vòng lặp nóng, lời gọi ảo còn cản inline và làm dữ liệu rải rác. Em giữ code thẳng trước, và chỉ tách khi có thay đổi thật hoặc cần để test.
@detail
Câu hỏi để quyết định: *lớp này giúp tôi tránh được thay đổi nào đã từng xảy ra, hoặc test nào không viết được nếu thiếu nó?* Không trả lời được thì chưa cần.
@follow Làm sao tách mà không mất tốc độ? :: Đặt ranh giới ảo ở mức thô, ví dụ một lời gọi cho cả mảng thay vì cho từng phần tử, hoặc dùng template ở phần nóng.
@trap Coi SOLID là luật phải tuân theo ở mọi nơi.
@key
- giao diện một class
- quá nhiều lớp
- lời gọi ảo ở vòng lặp nóng
- tách khi có nhu cầu thật

## 8. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Mục đích chung của SOLID: yêu cầu đổi thì sửa ít chỗ.
2. S: hỏi "ai sẽ yêu cầu sửa class này?".
3. L: không đòi nhiều hơn, không hứa ít hơn class cha. Compiler không kiểm tra giúp.
4. D: giao diện do bên dùng định nghĩa, truyền qua constructor, nói rõ ai sở hữu.
5. Nói được khi nào **không** cần tách.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| responsibility | ri-xpon-xơ-BÍ-li-ti | This class has more than one reason to change. |
| dependency injection | đi-PEN-đừn-xi in-DÉC-shừn | I inject the clock so I can test it. |
| to decouple | đi-CÁP-pồ | The interface decouples the two modules. |
| to violate | VAI-ơ-lết | Square violates the Liskov principle here. |
| over-engineering | âu-vờ en-dờ-NIA-rinh | One interface per class would be over-engineering. |

**Đọc thêm:** [Core Guidelines: Classes](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-class) · [Core Guidelines: Interfaces](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-interfaces)
