# Đa kế thừa và bài toán kim cương
@hook "Diamond problem là gì" là câu hỏi gần như chắc chắn gặp. Trả lời được vì sao object có hai bản lớp cha, kế thừa ảo sửa chuyện đó thế nào và tốn gì, là bạn đã hơn phần lớn ứng viên.

## Tổng quan

Bài [Class và OOP](#/vi/l/classes-oop) đã nói kế thừa là gì: class con có sẵn mọi thứ của class cha rồi thêm phần của mình. Bài này trả lời các câu hỏi tiếp theo, đúng thứ tự người phỏng vấn hay hỏi:

- kế thừa `public`, `protected`, `private` khác nhau ở đâu?
- một class có **hai** cha thì object trông thế nào trong bộ nhớ?
- hai cha đó lại có chung một ông thì chuyện gì xảy ra?

Hình dung một máy photocopy: nó vừa là máy in, vừa là máy quét. Máy in và máy quét đều là "thiết bị", có một số seri. Vậy máy photocopy có một hay hai số seri? C++ mặc định trả lời là **hai**, và đó là gốc của bài toán kim cương.

```map
Ba kiểu kế thừa :: public, protected, private: ai được nhìn thấy phần của cha.
Thứ tự tạo và hủy :: Cha trước, thành viên sau, thân constructor cuối cùng.
Đa kế thừa :: Một class có nhiều cha: object có nhiều phần, con trỏ phải dịch chỗ.
Bài toán kim cương :: Hai cha có chung một ông: object có hai bản của ông.
Kế thừa ảo :: Chỉ giữ một bản của ông, do lớp cuối cùng tạo.
Kế thừa hay chứa :: "Là một" thì kế thừa, "có một" thì khai báo thành viên.
```

## 1. Ba kiểu kế thừa

### Là gì

Khi viết `class D : public B`, chữ `public` quyết định **người ngoài nhìn phần `B` bên trong `D` thế nào**. Nó không đổi việc `D` có chứa phần `B`: phần đó luôn có mặt trong object.

| Thành viên trong cha | `: public` | `: protected` | `: private` |
|---|---|---|---|
| `public` | `public` | `protected` | `private` |
| `protected` | `protected` | `protected` | `private` |
| `private` | không chạm được | không chạm được | không chạm được |

Cách nhớ: kiểu kế thừa là **mức cao nhất** mà thành viên của cha còn giữ được. Và `private` của cha thì luôn là của riêng cha.

### Cách dùng

```cpp run
#include <iostream>

class Account {
public:
    void deposit(int n) { balance += n; }
    int total() const { return balance; }
protected:
    int balance = 0;                       // lớp con dùng được
private:
    int pin = 1234;                        // lớp con cũng không chạm được
};

class Savings : public Account {
public:
    void addInterest() { balance += balance / 10; }
    // int peek() { return pin; }          // lỗi: pin là private của Account
};

int main() {
    Savings s;
    s.deposit(100);                        // hàm public của cha vẫn là public
    s.addInterest();
    // s.balance = 0;                      // lỗi: balance là protected

    Account& a = s;                        // Savings là một Account
    a.deposit(5);
    std::cout << s.total() << "\n";
}
```
```output
115
```

Dòng `Account& a = s;` là điều quan trọng nhất của kế thừa `public`: nơi nào cần `Account` thì đưa `Savings` vào được. Đó là quan hệ **là một** (is-a).

Với kế thừa `private` thì phép đổi đó bị cấm ở bên ngoài:

```cpp run
#include <iostream>
#include <vector>

class Stack : private std::vector<int> {   // "được làm từ", không phải "là một"
public:
    void push(int x) { push_back(x); }
    int pop() { int x = back(); pop_back(); return x; }
    using std::vector<int>::empty;         // mở lại đúng một hàm của cha
};

int main() {
    Stack s;
    s.push(1);
    s.push(2);
    std::cout << s.pop() << s.pop() << s.empty() << "\n";
    // s.insert(s.begin(), 9);             // lỗi: insert đã bị giấu
    // std::vector<int>& v = s;  // lỗi: ngoài kia không được coi Stack là vector
}
```
```output
211
```

### Bên dưới

Trong bộ nhớ, ba kiểu kế thừa **giống hệt nhau**. Phần của cha nằm đầu object, phần của con nối tiếp. `public` hay `private` chỉ là luật mà compiler kiểm tra lúc biên dịch, không sinh thêm lệnh hay byte nào.

Nhờ phần cha nằm ngay đầu, đổi `Savings*` thành `Account*` không cần tính gì: cùng một địa chỉ.

### Khi nào dùng

- `public`: khi con thật sự **là một** cha, dùng thay cha ở mọi nơi. Đây là hơn 95% trường hợp.
- `private`: khi chỉ muốn **dùng lại code** của cha mà không cho ai biết. Thường thì khai báo một thành viên sẽ rõ hơn. Chỉ cần kế thừa `private` khi phải ghi đè hàm ảo của cha, hoặc cần chạm tới phần `protected`.
- `protected`: gần như không gặp.

### Lỗi hay gặp

**Quên chữ `public`.** `class D : B` là kế thừa `private`, còn `struct D : B` là `public`. Lỗi biên dịch lúc đó là "`B` is an inaccessible base of `D`".

**Để dữ liệu `protected` cho tiện.** Mọi lớp con, kể cả của người khác viết, đều sửa được `balance` mà không qua kiểm tra. Để dữ liệu `private`, và cho lớp con dùng một hàm `protected`.

## 2. Thứ tự tạo và hủy

### Là gì

Tạo một object lớp con luôn theo ba bước:

1. constructor của **các lớp cha**, theo thứ tự ghi sau dấu hai chấm khi khai báo class;
2. constructor của **các thành viên**, theo thứ tự khai báo;
3. thân constructor của chính nó.

Hủy thì **ngược lại hoàn toàn**. Giống xây nhà: móng xong mới tới tường rồi tới mái, còn dỡ thì dỡ mái trước.

### Cách dùng

```cpp run
#include <iostream>

struct Say {
    const char* n;
    Say(const char* s) : n(s) { std::cout << "+" << n << " "; }
    ~Say() { std::cout << "-" << n << " "; }
};

struct Engine { Say s{"Engine"}; };
struct Radio  { Say s{"Radio"}; };

struct Car : Engine, Radio {
    Say wheels{"wheels"};
    Say doors{"doors"};
    Car() : doors("doors"), wheels("wheels") { std::cout << "| Car | "; }
    ~Car() { std::cout << "| ~Car | "; }
};

int main() {
    Car c;
}
```
```output
+Engine +Radio +wheels +doors | Car | | ~Car | -doors -wheels -Radio -Engine 
```

Trong danh sách khởi tạo tôi cố ý viết `doors` trước `wheels`, nhưng `wheels` vẫn được tạo trước: **thứ tự khai báo** mới là thứ quyết định. GCC cảnh báo chỗ này bằng `-Wreorder`.

Lớp cha cần tham số thì con phải truyền lên trong danh sách khởi tạo. Nếu con không thêm gì mới, dùng `using` để lấy luôn mọi constructor của cha:

```cpp run
#include <iostream>
#include <string>

struct Animal {
    std::string name;
    explicit Animal(std::string n) : name(std::move(n)) {}
};

struct Dog : Animal {
    int age;
    // truyền lên cho cha
    Dog(std::string n, int a) : Animal(std::move(n)), age(a) {}
};

struct Cat : Animal {
    using Animal::Animal;                  // Cat("Tom") dùng được ngay
};

int main() {
    Dog d("Rex", 3);
    Cat c("Tom");
    std::cout << d.name << d.age << " " << c.name << "\n";
}
```
```output
Rex3 Tom
```

### Bên dưới

Compiler chèn lời gọi constructor của cha vào đầu constructor của con, và lời gọi destructor của cha vào cuối destructor của con. Bạn không viết nhưng chúng vẫn ở đó.

Khi class có hàm ảo, mỗi constructor còn gán lại `vptr` cho đúng tầng của mình. Đó là lý do gọi hàm ảo trong constructor của cha không xuống tới lớp con: lúc ấy phần con chưa tồn tại.

### Lỗi hay gặp

**Dùng thành viên chưa được tạo.** `Car() : Engine(power), power(100) {}` là sai: `Engine` được tạo trước nên lúc đó `power` còn là rác.

**Xóa qua con trỏ lớp cha không có destructor ảo.** Phần con không được hủy, và đó là UB: xem [Virtual và vtable](#/vi/l/virtual-vtable).

## 3. Đa kế thừa

### Là gì

C++ cho một class kế thừa **nhiều** class cùng lúc: `class Copier : public Printer, public Scanner`. Object chứa đủ phần của từng cha, xếp nối nhau.

Java và C# không cho làm vậy với class, chỉ cho với **interface**: loại class chỉ có hàm thuần ảo, không có dữ liệu. Trong C++, đó cũng là cách dùng đa kế thừa an toàn nhất.

### Cách dùng

```cpp run
#include <iostream>
#include <string>

struct Drawable  { virtual ~Drawable()  = default; virtual void draw() const = 0; };
struct Clickable { virtual ~Clickable() = default; virtual void click() = 0; };

// hai khả năng, không cha nào có dữ liệu
class Button : public Drawable, public Clickable {
    std::string label;
    int count = 0;
public:
    explicit Button(std::string s) : label(std::move(s)) {}
    void draw() const override { std::cout << "[" << label << " " << count << "]\n"; }
    void click() override { ++count; }
};

void press(Clickable& c) { c.click(); }  // chỉ biết khả năng nó cần
void show(const Drawable& d) { d.draw(); }

int main() {
    Button b("OK");
    press(b);
    press(b);
    show(b);
}
```
```output
[OK 2]
```

`press` không biết gì về việc vẽ, `show` không biết gì về việc bấm. Mỗi hàm chỉ phụ thuộc vào đúng khả năng nó cần.

### Bên dưới

Phần của cha thứ hai **không** nằm ở đầu object. Vì vậy đổi sang con trỏ của cha thứ hai thì compiler phải cộng thêm một khoảng:

```cpp run
#include <iostream>

struct Printer { virtual ~Printer() = default; int pages = 0; };
struct Scanner { virtual ~Scanner() = default; int dpi = 300; };
struct Copier : Printer, Scanner { int copies = 1; };

int main() {
    Copier c;
    auto at = [&](const void* p) { return static_cast<const char*>(p) - reinterpret_cast<const char*>(&c); };
    std::cout << "Printer at " << at(static_cast<Printer*>(&c)) << "\n";
    std::cout << "Scanner at " << at(static_cast<Scanner*>(&c)) << "\n";
    std::cout << sizeof(Printer) << " " << sizeof(Scanner) << " " << sizeof(Copier) << "\n";
}
```
```output
Printer at 0
Scanner at 16
16 16 32
```

- Mỗi cha có hàm ảo thì object có thêm một `vptr`. `Copier` có **hai** vptr.
- Gọi hàm ảo qua `Scanner*` mà hàm nằm ở `Copier` thì `this` phải lùi lại 16 byte. Compiler sinh một đoạn nhỏ làm việc đó, gọi là **thunk**.
- `copies` nằm lọt vào chỗ đệm cuối của phần `Scanner`, nên cả object vẫn là 32 byte.

### Khi nào dùng

- Cha là **interface** (toàn hàm thuần ảo): cứ dùng, bao nhiêu cũng được.
- Một cha có dữ liệu và code, các cha khác là interface: cũng ổn.
- Hai cha đều có dữ liệu và trạng thái: dừng lại nghĩ. Thường nên chứa một trong hai làm thành viên.

### Lỗi hay gặp

**Hai cha có hàm trùng tên.** Gọi `c.start()` thì compiler báo *ambiguous*, kể cả khi tham số khác nhau. Phải nói rõ `c.Printer::start()`, hoặc viết lại hàm đó trong lớp con.

**Ép kiểu con trỏ kiểu C sang cha thứ hai qua `void*`.** Khoảng lệch không được cộng, con trỏ chỉ vào nhầm phần: xem [Cast và RTTI](#/vi/l/casts-rtti).

## 4. Bài toán kim cương

### Là gì

`Printer` và `Scanner` cùng kế thừa `Device`. `Copier` kế thừa cả hai. Vẽ ra giấy thì thành hình thoi, nên gọi là **diamond** (kim cương).

Vì phần của mỗi cha luôn chứa đủ phần của ông, object `Copier` có **hai bản `Device`** riêng biệt. Hai hậu quả:

1. **Mơ hồ**: viết `c.serial` thì compiler không biết bản nào, và báo lỗi.
2. **Sai dữ liệu**: sửa số seri qua `Printer` mà đọc qua `Scanner` thì vẫn thấy giá trị cũ.

```diagram diamond
1. Kế thừa thường: phần `Printer` và phần `Scanner` mỗi bên mang theo một `Device` riêng.
2. `c.serial` là bản nào? Compiler không đoán, nó báo lỗi *ambiguous*.
3. Kế thừa ảo: chỉ còn **một** `Device`, nằm ở cuối object.
4. `Printer` và `Scanner` tìm nó qua `vptr`: bảng của mỗi bên ghi `Device` cách mình bao nhiêu byte.
```

### Cách dùng

```cpp run
#include <iostream>

struct Device  { int serial = 1; };
struct Printer : Device {};
struct Scanner : Device {};
struct Copier  : Printer, Scanner {};

int main() {
    Copier c;
    // c.serial = 7;  // lỗi: request for member 'serial' is ambiguous
    c.Printer::serial = 7;                 // nói rõ đi đường nào thì được
    std::cout << c.Printer::serial << " " << c.Scanner::serial << "\n";
    std::cout << sizeof(Device) << " " << sizeof(Copier) << "\n";
    // Device& d = c;  // lỗi: 'Device' is an ambiguous base of 'Copier'
}
```
```output
7 1
4 8
```

`7 1` chính là lỗi dữ liệu: một chiếc máy, hai số seri khác nhau. `sizeof` là 8 vì có hai `int`.

### Khi nào dùng

Đôi khi hai bản lại là **đúng ý**. Ví dụ một class vừa đứng trong danh sách "đang chờ" vừa đứng trong danh sách "đang chạy", mỗi danh sách cần con trỏ `next` riêng. Lúc đó hai bản của phần "nút danh sách" là cần thiết.

Còn khi hai bản cùng nói về một thứ, như số seri, thì phải gộp lại bằng kế thừa ảo, hoặc thiết kế lại để không có hình thoi.

### Lỗi hay gặp

**Nghĩ rằng chỉ là lỗi biên dịch.** `c.Printer::serial` biên dịch được, và làm nhiều người tưởng đã xong. Dữ liệu vẫn có hai bản và có thể lệch nhau.

**Đổ lỗi cho đa kế thừa.** Hai cha là interface không có dữ liệu thì không bao giờ có vấn đề này.

## 5. Kế thừa ảo

### Là gì

Thêm chữ `virtual` khi kế thừa từ ông: `struct Printer : virtual Device`. Nó nói: "nếu ai đó kế thừa tôi cùng với người khác cũng `virtual Device`, hãy **dùng chung một** `Device`". Lớp ông lúc này gọi là **virtual base**.

Chữ `virtual` phải đặt ở **hai cạnh trên** của hình thoi, tức là ở `Printer` và `Scanner`, không phải ở `Copier`.

### Cách dùng

```cpp run
#include <iostream>

struct Device {
    int serial;
    explicit Device(int s) : serial(s) { std::cout << "Device(" << s << ") "; }
};
struct Printer : virtual Device { Printer() : Device(10) { std::cout << "Printer "; } };
struct Scanner : virtual Device { Scanner() : Device(20) { std::cout << "Scanner "; } };
struct Copier  : Printer, Scanner {
    // lớp cuối cùng phải tự tạo Device
    Copier() : Device(99) { std::cout << "Copier\n"; }
};

int main() {
    Copier c;
    c.serial = 7;                                       // hết mơ hồ
    std::cout << c.Printer::serial << c.Scanner::serial << "\n";
    Device& d = c;                                      // đổi lên ông cũng được
    std::cout << d.serial << "\n";
    Printer p;  // đứng một mình thì Printer tự tạo Device
    std::cout << "\n";
}
```
```output
Device(99) Printer Scanner Copier
77
7
Device(10) Printer 
```

Đọc kỹ dòng đầu. `Printer` viết `Device(10)`, `Scanner` viết `Device(20)`, nhưng cả hai đều bị **bỏ qua**. Chỉ có một `Device` nên chỉ một người được tạo nó: **lớp cuối cùng** (most derived class), ở đây là `Copier`. Và nó được tạo **trước tiên**.

### Bên dưới

Trong object của kế thừa thường, phần `Device` nằm ở chỗ cố định so với `Printer`, nên compiler biết trước địa chỉ. Với kế thừa ảo thì không: đứng một mình, `Printer` có `Device` ngay sau nó; nằm trong `Copier`, `Device` ở tận cuối.

Vì vậy mỗi phần mang một con trỏ tới bảng, và bảng ghi "`Device` cách tôi bao nhiêu byte" (**vbase offset**). Đọc `serial` qua `Printer*` thành ba bước: đọc vptr, đọc khoảng cách trong bảng, rồi mới đọc dữ liệu.

```cpp asm
struct Device  { int serial; };
struct Plain   : Device { int a; };
struct Virtual : virtual Device { int a; };

int plain(Plain* p) { return p->serial; }       // một lệnh đọc
int virt(Virtual* p) { return p->serial; }      // ba lệnh đọc
```

Bấm **Xem assembly**: `plain` chỉ có một lệnh `mov`, `virt` có ba. Kích thước cũng tăng vì có thêm vptr:

```cpp run
#include <iostream>

struct Device { int serial = 0; };
struct P1 : Device { int p = 0; };          struct S1 : Device { int s = 0; };
struct C1 : P1, S1 { int c = 0; };
struct P2 : virtual Device { int p = 0; };  struct S2 : virtual Device { int s = 0; };
struct C2 : P2, S2 { int c = 0; };

int main() {
    std::cout << sizeof(P1) << " " << sizeof(C1) << "\n";   // thường
    std::cout << sizeof(P2) << " " << sizeof(C2) << "\n";   // ảo
}
```
```output
8 20
16 40
```

### Khi nào dùng

Dùng khi bạn thật sự có hình thoi **và** ông có dữ liệu phải dùng chung. Ví dụ có sẵn trong thư viện chuẩn: `std::iostream` kế thừa `std::istream` và `std::ostream`, cả hai kế thừa ảo từ `std::ios`, vì một luồng chỉ có một trạng thái lỗi và một bộ đệm.

### Lỗi hay gặp

**Thêm `virtual` ở `Copier`.** `struct Copier : virtual Printer, virtual Scanner` không sửa được gì: vẫn hai `Device`.

**Quên tạo ông ở lớp cuối.** Nếu `Device` không có constructor mặc định và `Copier` không gọi `Device(...)`, bạn nhận lỗi biên dịch "no matching function for call to `Device::Device()`". Mọi class kế thừa tiếp từ `Copier` cũng phải nhớ.

**`static_cast` từ ông xuống con.** Không biên dịch được với virtual base, vì khoảng cách chỉ biết lúc chạy. Phải dùng `dynamic_cast`.

## 6. Kế thừa hay chứa

### Là gì

Hai cách để class này dùng lại class kia:

- **Kế thừa** (is-a): `class Car : public Vehicle`. Ô tô **là một** phương tiện.
- **Chứa** (composition, has-a): `class Car { Engine engine; };`. Ô tô **có một** động cơ.

Lời khuyên phổ biến là "ưu tiên composition hơn kế thừa". Lý do: kế thừa là mối ràng buộc **chặt nhất** giữa hai class. Con thấy phần `protected` của cha, phụ thuộc vào cách cha gọi hàm ảo, và không đổi cha lúc chạy được.

### Cách dùng

Cùng một việc: ghi log ra nhiều nơi. Dùng kế thừa thì mỗi cách kết hợp cần một class mới: `FileLogger`, `ConsoleLogger`, `FileAndConsoleLogger`... Dùng composition thì chỉ cần ghép:

```cpp run good
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Sink { virtual ~Sink() = default; virtual void write(const std::string& s) = 0; };
struct Console : Sink { void write(const std::string& s) override { std::cout << "console: " << s << "\n"; } };
struct Memory  : Sink { std::vector<std::string> lines; void write(const std::string& s) override { lines.push_back(s); } };

class Logger {  // có nhiều Sink, không phải là một Sink
    std::vector<std::shared_ptr<Sink>> sinks;
public:
    void add(std::shared_ptr<Sink> s) { sinks.push_back(std::move(s)); }
    void log(const std::string& s) { for (auto& k : sinks) k->write(s); }
};

int main() {
    auto mem = std::make_shared<Memory>();
    Logger log;
    log.add(std::make_shared<Console>());
    log.log("start");
    log.add(mem);  // thêm nơi ghi ngay lúc chạy
    log.log("ready");
    std::cout << mem->lines.size() << "\n";
}
```
```output
console: start
console: ready
1
```

Ở đây vẫn có kế thừa: `Console` **là một** `Sink`. Kế thừa để có **giao diện chung**, composition để **ghép các phần**. Hai thứ đi cùng nhau, không loại trừ nhau.

### Khi nào dùng

Hỏi hai câu trước khi viết dấu hai chấm:

1. "Mọi nơi đang dùng cha, tôi đưa con vào thì có còn đúng không?" Không thì đừng kế thừa. Đây là nguyên tắc Liskov: xem [SOLID](#/vi/l/solid-patterns).
2. "Tôi kế thừa để **người khác gọi tôi qua cha**, hay chỉ để **mượn code** của cha?" Mượn code thì dùng thành viên.

Muốn cấm người khác kế thừa thì ghi `class Config final { ... };`.

### Lỗi hay gặp

**Kế thừa từ `std::vector`, `std::string`.** Các class này không có destructor ảo. `delete` qua con trỏ `std::vector<int>*` là UB, và mọi hàm của vector đều lộ ra ngoài, phá luật của class bạn.

**Cây kế thừa nhiều tầng.** Bốn, năm tầng thì sửa lớp gốc sẽ làm hỏng những lớp con mà bạn không biết. Giữ một hoặc hai tầng: interface ở trên, class cụ thể ở dưới.

## 7. Kết hợp và so sánh

**Kế thừa thường và kế thừa ảo:**

| | Thường | Ảo |
|---|---|---|
| Số bản của ông trong hình thoi | hai | một |
| Ai tạo ông | lớp cha trực tiếp | lớp cuối cùng |
| Đọc dữ liệu của ông | một lệnh | phải tra bảng trước |
| Kích thước | không thêm gì | thêm vptr |
| `static_cast` từ ông xuống | được | không, dùng `dynamic_cast` |

**Chọn cách nào:**

| Tình huống | Dùng |
|---|---|
| Cần nhiều khả năng khác nhau | nhiều interface không có dữ liệu |
| Chỉ muốn dùng lại code | thành viên |
| Muốn đổi cách làm lúc chạy | thành viên là con trỏ tới interface |
| Hình thoi, ông có dữ liệu dùng chung | kế thừa ảo |
| Hình thoi, ông chỉ là interface | kế thừa ảo cũng được, để đổi con trỏ không mơ hồ |

**Bỏ hẳn hình thoi.** Trong thực tế, cách hay nhất thường là không để nó xuất hiện. Máy photocopy **có** một máy in và một máy quét, và chỉ một số seri của chính nó:

```cpp run good
#include <iostream>
#include <string>

struct IPrint { virtual ~IPrint() = default; virtual void print(const std::string& s) = 0; };
struct IScan  { virtual ~IScan()  = default; virtual std::string scan() = 0; };

struct PrintUnit { void run(const std::string& s) { std::cout << "print " << s << "\n"; } };
struct ScanUnit  { std::string run() { return "page"; } };

// hai interface, không dữ liệu nào bị nhân đôi
class Copier : public IPrint, public IScan {
    int serial_ = 42;                                   // một số seri duy nhất
    PrintUnit printer_;  // dùng lại code bằng thành viên
    ScanUnit scanner_;
public:
    void print(const std::string& s) override { printer_.run(s); }
    std::string scan() override { return scanner_.run(); }
    void copy() { print(scan()); }
    int serial() const { return serial_; }
};

int main() {
    Copier c;
    c.copy();
    IPrint& p = c;  // vẫn dùng được ở nơi chỉ cần máy in
    p.print("report");
    std::cout << c.serial() << "\n";
}
```
```output
print page
print report
42
```

Đa kế thừa vẫn còn đó, nhưng chỉ với interface. Phần có dữ liệu trở thành thành viên, nên không còn gì để nhân đôi.

## 8. Câu hỏi phỏng vấn

### [id-kinds] [fresher] Kế thừa public, protected và private khác nhau thế nào?
@short
Kiểu kế thừa quyết định người ngoài nhìn thấy phần của lớp cha thế nào. Public giữ nguyên mức truy cập và thể hiện quan hệ "là một". Private biến mọi thứ của cha thành private, nghĩa là chỉ dùng lại code bên trong. Protected ở giữa và rất hiếm gặp. Thành viên private của cha thì lớp con không bao giờ chạm được.
@detail
Không ghi gì thì `class` mặc định kế thừa `private`, `struct` mặc định `public`.

Chỉ với `public`, bên ngoài mới đổi được `Derived*` sang `Base*`. Bộ nhớ của ba kiểu giống hệt nhau.
@follow Kế thừa private khác khai báo một thành viên ở đâu? :: Kế thừa private ghi đè được hàm ảo và chạm được phần protected của cha. Không cần hai điều đó thì nên dùng thành viên, vì rõ ràng hơn.
@trap Nói lớp con "không có" các thành viên private của cha. Chúng vẫn nằm trong object, chỉ là không được phép gọi tên.
@key
- public là "là một"
- private là dùng lại code
- private của cha thì con không chạm được
- mặc định class là private, struct là public

### [id-isa] [fresher] Is-a và has-a khác nhau thế nào? Cho ví dụ.
@short
Is-a là kế thừa: ô tô là một phương tiện, nên chỗ nào cần phương tiện thì đưa ô tô vào được. Has-a là chứa bên trong: ô tô có một động cơ, nên động cơ là thành viên. Em ưu tiên has-a, vì kế thừa buộc hai class vào nhau chặt hơn và không đổi được lúc chạy.
@detail
Cách thử nhanh: thay cha bằng con trong mọi chỗ đang dùng cha. Nếu có chỗ sai thì không phải is-a, dù tiếng Việt nghe rất hợp lý.
@follow Vì sao người ta nói "ưu tiên composition"? :: Vì thành viên có thể thay bằng thành viên khác, dễ thay bằng bản giả khi test, và class ngoài chỉ thấy phần public của nó.
@trap Kế thừa chỉ để khỏi viết lại vài hàm.
@key
- is-a: kế thừa public
- has-a: thành viên
- thay cha bằng con vẫn phải đúng

### [id-diamond] [junior] Diamond problem là gì? Giải quyết thế nào?
@short
Hai lớp B và C cùng kế thừa A, rồi D kế thừa cả B và C. Object D có hai bản A riêng, nên gọi thành viên của A thì compiler báo mơ hồ, và dữ liệu hai bản có thể lệch nhau. Cách sửa là cho B và C kế thừa ảo từ A, khi đó chỉ còn một bản dùng chung. Tốt hơn nữa là thiết kế lại: chỉ đa kế thừa từ interface, còn phần có dữ liệu thì làm thành viên.
@detail
Chữ `virtual` đặt ở B và C, không phải ở D.

Ví dụ thật trong thư viện chuẩn: `std::iostream` là hình thoi, với `std::ios` là virtual base.
@follow Viết d.B::x có giải quyết được không? :: Chỉ hết lỗi biên dịch. Vẫn có hai bản dữ liệu, sửa bản này không ảnh hưởng bản kia.
@trap Nói "C++ không cho đa kế thừa kiểu đó". C++ cho phép, và object thật sự có hai bản.
@key
- hai bản của lớp ông
- lỗi ambiguous và dữ liệu lệch
- virtual ở hai lớp giữa
- thiết kế lại bằng interface và thành viên

### [id-ctor-order] [junior] Với kế thừa ảo, ai gọi constructor của lớp ông?
@short
Lớp cuối cùng, tức là class của object thật sự được tạo. Lời gọi trong hai lớp ở giữa bị bỏ qua. Virtual base luôn được tạo trước tiên, rồi mới tới các lớp cha thường, tới thành viên, và thân constructor. Hủy thì ngược lại.
@detail
Nếu lớp ông không có constructor mặc định thì **mọi** lớp cuối cùng đều phải gọi nó, kể cả class kế thừa thêm ba tầng nữa. Đây là một lý do nên để virtual base không có dữ liệu, hoặc có constructor mặc định.
@follow Nếu tạo một object của lớp ở giữa thì sao? :: Khi đó chính nó là lớp cuối cùng, nên lời gọi của nó được dùng.
@trap Nói mỗi lớp cha tự gọi, nên constructor của ông chạy hai lần.
@key
- lớp cuối cùng tạo virtual base
- được tạo đầu tiên
- lời gọi ở lớp giữa bị bỏ qua

### [id-virtual-base] [middle] Bên dưới, kế thừa ảo được làm thế nào và tốn gì?
@short
Vị trí của lớp ông không còn cố định so với lớp giữa, nên mỗi phần mang một vptr trỏ tới bảng, trong bảng ghi khoảng cách tới lớp ông. Đọc một thành viên của ông thành ba lần đọc bộ nhớ thay vì một. Object to thêm vài con trỏ, và không dùng static_cast để đi xuống được.
@detail
Theo Itanium ABI mà GCC và Clang dùng, khoảng cách này gọi là *vbase offset* và nằm ngay trong vtable. MSVC dùng một bảng riêng tên *vbtable*.

Đổi `Derived*` lên virtual base cũng cần tra bảng, và khi biết chắc kiểu thật thì compiler bỏ được bước này.
@follow Có thấy chậm trong thực tế không? :: Hiếm khi, trừ vòng lặp nóng. Điều khó chịu hơn là quy tắc khởi tạo, vì lớp cuối nào cũng phải nhớ tạo lớp ông.
@trap Nói kế thừa ảo cần class có hàm ảo. Hai chữ virtual không liên quan: không có hàm ảo nào thì object vẫn có vptr để tra khoảng cách.
@key
- vbase offset trong bảng
- thêm lần đọc bộ nhớ
- object to hơn
- không static_cast xuống được

### [id-multiple] [middle] Khi nào đa kế thừa là hợp lý?
@short
Khi các lớp cha là interface, tức là chỉ có hàm thuần ảo và không có dữ liệu. Lúc đó class chỉ đang nói nó có nhiều khả năng, không có gì bị nhân đôi. Một cha có cài đặt cộng với vài interface cũng ổn. Em tránh hai cha đều có dữ liệu, và thay bằng thành viên.
@detail
Một cách dùng khác là **mixin** và policy: lớp cha nhỏ, thường là template, thêm một khả năng, như `std::enable_shared_from_this`. Xem [Idiom C++](#/vi/l/cpp-idioms).
@follow Hai interface có hàm trùng tên trùng tham số thì sao? :: Một hàm override sẽ ghi đè cả hai. Nếu cần hai cách làm khác nhau, phải thêm một lớp trung gian đổi tên cho từng bên.
@trap Nói "không bao giờ dùng đa kế thừa".
@key
- interface không dữ liệu
- nhiều nhất một cha có cài đặt
- mixin, policy
- tránh hai cha có trạng thái

### [id-vector] [middle] Vì sao không nên kế thừa từ std::vector?
@short
Vì std::vector không có destructor ảo, nên xóa object con qua con trỏ vector là hành vi không xác định. Nó cũng không có hàm ảo nào để ghi đè, nên kế thừa không giúp đổi cách làm việc. Và mọi hàm của vector lộ ra ngoài, ai cũng phá được luật của class em. Em khai báo vector làm thành viên và chỉ mở những hàm cần.
@detail
Nếu chỉ thêm vài hàm tiện ích thì viết **hàm tự do** nhận `const std::vector<T>&`. Hàm tự do dùng được cho mọi vector sẵn có, không cần đổi kiểu nào.
@follow Kế thừa private từ vector thì sao? :: An toàn hơn vì bên ngoài không đổi được sang vector. Nhưng một thành viên làm được y hệt và rõ hơn.
@trap Nói "vì vector là final". Nó không final, compiler vẫn cho kế thừa.
@key
- không có destructor ảo
- không có hàm ảo để ghi đè
- lộ mọi hàm
- dùng thành viên hoặc hàm tự do

### [id-refactor] [senior] Bạn nhận một cây kế thừa sáu tầng, sửa lớp gốc là hỏng khắp nơi. Bạn làm gì?
@short
Trước hết em viết test giữ hành vi hiện tại. Rồi em tách hai việc mà cây đó đang làm lẫn lộn: giao diện để gọi, và code để dùng lại. Giao diện thành vài interface nhỏ ở trên cùng. Code dùng lại chuyển thành class riêng và đưa vào làm thành viên. Em làm từng nhánh một, mỗi bước vẫn chạy được, và đánh dấu final ở lớp cuối để cây không mọc thêm.
@detail
Vấn đề này có tên: **fragile base class**. Lớp con phụ thuộc vào chi tiết của cha, như hàm nào gọi hàm nào, nên đổi bên trong cha cũng làm hỏng con dù giao diện không đổi.

Dấu hiệu nên tách: lớp con ghi đè hàm thành rỗng, `if` hỏi kiểu trong lớp cha, hoặc cờ `bool` trong lớp gốc chỉ một nhánh dùng.
@follow Làm sao thuyết phục nhóm dành thời gian cho việc này? :: Gắn với việc sắp làm: chỉ sửa nhánh mà tính năng tới cần, và cho xem số lỗi hay số ngày đã mất vì cây này.
@trap Đề nghị viết lại từ đầu.
@key
- test giữ hành vi trước
- tách giao diện và phần dùng lại
- composition, từng nhánh một
- fragile base class

### [id-interface-evolve] [senior] Thêm một hàm vào interface mà nhiều nhóm đang cài đặt. Làm sao để không hỏng code của họ?
@short
Thêm hàm thuần ảo thì mọi class đang cài đặt đều không biên dịch được. Em có hai cách. Một là cho hàm mới một cài đặt mặc định, nếu có hành vi mặc định hợp lý. Hai là tạo interface mới, như IPrint2 kế thừa IPrint, và nơi gọi dùng dynamic_cast để hỏi xem có hỗ trợ không. Nếu là thư viện nhị phân thì thêm hàm ảo còn làm đổi vtable, nên phải dùng cách thứ hai.
@detail
Mẫu thứ hai là cách COM của Windows và nhiều hệ thống plugin dùng hàng chục năm nay: interface đã phát hành thì **không bao giờ sửa**, chỉ thêm cái mới.
@follow Hàm mặc định có hại gì không? :: Có. Lớp con quên cài đặt thì không ai báo, và hành vi mặc định có thể sai với nó. Nên ghi log hoặc trả về lỗi "chưa hỗ trợ" rõ ràng.
@trap Chỉ nói "thêm hàm vào rồi sửa hết các class", quên rằng có class nằm ở nhóm khác hay công ty khác.
@key
- thuần ảo mới làm hỏng mọi class con
- cài đặt mặc định
- interface mới và dynamic_cast
- ABI, vtable

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Kế thừa `public` là "là một". Chỉ muốn dùng lại code thì khai báo thành viên.
2. Tạo: virtual base, cha, thành viên, thân constructor. Hủy thì ngược lại.
3. Kim cương: hai bản lớp ông, vừa mơ hồ vừa lệch dữ liệu.
4. Kế thừa ảo đặt ở hai lớp giữa; lớp cuối cùng tạo lớp ông.
5. Đa kế thừa an toàn nhất khi các cha là interface không có dữ liệu.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| multiple inheritance | MÂU-ti-pồ in-HE-ri-tần(s) | Multiple inheritance is fine when the bases are pure interfaces. |
| diamond problem | ĐAI-ờ-mần p-RO-bờ-lầm | The diamond problem gives you two copies of the base class. |
| virtual base class | VƠ-chu-ồ bây(s) | The most derived class constructs the virtual base. |
| composition over inheritance | com-pờ-ZI-shần | I prefer composition over inheritance for code reuse. |
| ambiguous | am-BI-gi-ờ(s) | The call is ambiguous because both bases define it. |

**Đọc thêm:** [Lớp dẫn xuất và virtual base](https://en.cppreference.com/w/cpp/language/derived_class) · [Kế thừa trên ISO C++ FAQ](https://isocpp.org/wiki/faq/multiple-inheritance) · [C++ Core Guidelines: class hierarchies](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-hier)
