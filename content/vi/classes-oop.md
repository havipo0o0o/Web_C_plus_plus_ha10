# Class và 4 tính chất OOP
@hook Bốn tính chất OOP là câu mở đầu quen thuộc. Trả lời bằng định nghĩa thì ai cũng làm được; ghi điểm là khi bạn nói được object thật sự chứa gì, `this` từ đâu ra và khi nào **không** nên kế thừa.

## Tổng quan

Thử viết phần mềm ngân hàng chỉ với biến và hàm rời: có một biến `balance`, vài chục hàm, và hàm nào cũng sửa được `balance`. Một ngày số dư thành âm. Ai đã làm việc đó? Phải đọc hết mọi hàm mới biết.

**Lập trình hướng đối tượng** (OOP) giải quyết bằng cách gom dữ liệu với những hàm được phép đụng tới nó thành một khối, gọi là **class**. Muốn đổi số dư thì chỉ có một cửa. Từ ý đó phát triển thành bốn tính chất mà phỏng vấn nào cũng hỏi:

```map
Class và object :: Bản thiết kế, và thứ được làm ra từ nó.
Constructor và destructor :: Chuyện gì chạy lúc object sinh ra và mất đi.
Con trỏ this :: Hàm thành viên biết đang làm việc cho object nào.
Đóng gói :: Giữ dữ liệu bên trong, chỉ cho sửa qua cửa chính.
Kế thừa :: Class mới xây trên class có sẵn.
Đa hình :: Một lời gọi, nhiều cách làm.
Trừu tượng :: Chỉ cho thấy làm được gì, giấu cách làm.
```

Ba phần đầu là nền móng. Bốn phần sau là bốn tính chất, và chúng dựa vào nhau theo đúng thứ tự này.

## 1. Class và object

### Là gì

- **Class** là bản thiết kế: nói object sẽ có dữ liệu gì và làm được gì. Bản thân nó không chiếm bộ nhớ lúc chạy.
- **Object** là thứ làm ra từ bản thiết kế, chiếm bộ nhớ thật. Một class làm ra được bao nhiêu object cũng được, mỗi object có dữ liệu riêng.

Dữ liệu trong class gọi là **thành viên dữ liệu**, hàm gọi là **hàm thành viên** (member function, method).

### Cách dùng

```cpp run
#include <iostream>
#include <string>

class Dog {
public:                                     // ai cũng dùng được
    explicit Dog(std::string n) : name(std::move(n)) {}
    void bark() const { std::cout << name << ": woof\n"; }
private:                                    // chỉ hàm của Dog dùng được
    std::string name;
};

int main() {
    Dog a("Rex"), b("Milo");                // hai object, hai cái tên riêng
    a.bark();
    b.bark();
}
```
```output
Rex: woof
Milo: woof
```

### Bên dưới

Object chỉ chứa **thành viên dữ liệu**, xếp theo thứ tự khai báo, cộng byte đệm. Hàm không nằm trong object. Vì vậy `Dog` to đúng bằng một `std::string`, dù có một hay một trăm hàm.

Trong C++, `struct` và `class` là cùng một thứ, chỉ khác mặc định: `struct` để `public`, `class` để `private`.

### Lỗi hay gặp

**`Dog d();` không tạo object.** Compiler đọc dòng đó là "khai báo một **hàm** tên `d`, không tham số, trả về `Dog`". Viết `Dog d;` hoặc `Dog d{};`.

**Quên dấu `;` sau `}` của class.** Lỗi báo ra thường nằm ở dòng kế tiếp, nhìn không liên quan.

## 2. Constructor và destructor

### Là gì

- **Constructor** chạy khi object được tạo. Nhiệm vụ: đưa object vào trạng thái dùng được ngay.
- **Destructor** (`~Dog`) chạy khi object hết đời. Nhiệm vụ: trả lại thứ object đang giữ, như bộ nhớ, file, khóa.

### Cách dùng

Khởi tạo thành viên trong **danh sách khởi tạo**, phần nằm sau dấu hai chấm:

```cpp run
#include <iostream>
#include <string>

class User {
    std::string name;
    int level = 1;                              // giá trị mặc định ngay tại đây
public:
    User(std::string n, int l) : name(std::move(n)), level(l) {}
    explicit User(std::string n) : User(std::move(n), 1) {}     // gọi lại constructor kia
    void show() const { std::cout << name << " " << level << "\n"; }
};

int main() {
    User("Ann", 5).show();
    User("Bob").show();
}
```
```output
Ann 5
Bob 1
```

**Vì sao không gán trong thân constructor?** Vì khi tới dấu `{`, mọi thành viên **đã được tạo xong**. Gán lúc đó là làm hai lần: tạo rỗng rồi ghi đè. Tệ hơn, có những thứ không gán được: thành viên `const`, tham chiếu, và kiểu không có constructor mặc định.

**`explicit` để làm gì?** Constructor nhận một tham số là một cách đổi kiểu ngầm. Không có `explicit`, hàm `void greet(User u)` nhận được cả `greet(std::string("Ann"))`, có khi bạn không hề cố ý. Mặc định hãy viết `explicit`. Chỉ bỏ khi việc đổi kiểu là hiển nhiên, như từ `const char*` sang `std::string`.

### Bên dưới

```diagram ctor-order
1. Tạo object của lớp con: phần **lớp cha** được dựng trước.
2. Rồi tới các **thành viên**, theo thứ tự **khai báo**, không theo thứ tự viết trong danh sách khởi tạo.
3. Cuối cùng mới tới **thân constructor**. Lúc này mọi thứ đã sẵn sàng.
4. Khi hủy thì đi **ngược lại hoàn toàn**: thân destructor, các thành viên, rồi lớp cha.
```

```cpp run
#include <iostream>

struct Log {
    const char* n;
    Log(const char* n) : n(n) { std::cout << "+" << n << " "; }
    ~Log() { std::cout << "-" << n << " "; }
};

struct Base { Log b{"base"}; };

struct Car : Base {
    Log engine, wheels;                                         // thứ tự này quyết định
    Car() : wheels("wheels"), engine("engine") { std::cout << "car "; }     // viết ngược cũng không đổi được
};

int main() { Car c; }
```
```output
+base +engine +wheels car -wheels -engine -base
```

Có quy tắc ngược lại như vậy vì thứ tạo sau có thể đang dựa vào thứ tạo trước.

### Lỗi hay gặp

**Khởi tạo thành viên từ một thành viên chưa có giá trị:**

```cpp run bad
#include <iostream>

struct Buffer {
    int bytes;                     // khai báo trước nên khởi tạo trước
    int count;
    Buffer(int n) : count(n), bytes(count * 4) {}      // lúc tính bytes, count còn là rác
};

int main() {
    Buffer b(10);
    std::cout << b.count << "\n";                      // count đúng, còn b.bytes thì không tin được
}
```
```output
10
```

Tính từ tham số cho chắc: `bytes(n * 4)`. Compiler cảnh báo lỗi này khi bật `-Wall`.

**Gọi hàm ảo trong constructor.** Phần lớp con chưa được dựng, nên bản của lớp cha chạy. Xem bài [Virtual, vtable](#/vi/l/virtual-vtable).

## 3. Con trỏ this

### Là gì

Code của hàm thành viên chỉ có **một bản** dùng chung cho mọi object. Vậy khi gọi `a.add(5)`, làm sao hàm biết phải sửa `a` chứ không phải `b`? Vì địa chỉ của `a` được truyền ngầm vào hàm. Bên trong hàm, địa chỉ đó có tên là `this`.

```diagram object-this
1. Mỗi object chỉ chứa thành viên dữ liệu của nó.
2. Code của hàm thành viên nằm ở vùng text, **một bản dùng chung**. Thêm bao nhiêu hàm cũng không làm object to ra.
3. `a.add(5)` thực chất là `add(&a, 5)`. Địa chỉ của `a` được truyền ngầm, đó là `this`.
4. Gọi trên `b` thì vẫn code đó, chỉ khác `this`.
```

### Cách dùng

```cpp run
#include <iostream>

class Account {
    int balance = 0;
public:
    Account& add(int n) {
        this->balance += n;                     // viết balance += n cũng y như vậy
        return *this;                           // trả về chính object này để gọi nối tiếp
    }
    int  get() const { return balance; }        // const: this trỏ tới object chỉ đọc
    static int fee() { return 2; }              // static: không có this
};

int main() {
    Account a, b;
    a.add(5).add(10);
    std::cout << a.get() << " " << b.get() << " " << sizeof(Account) << " " << Account::fee() << "\n";
}
```
```output
15 0 4 2
```

### Bên dưới

`this` đi vào hàm như tham số đầu tiên, trong thanh ghi `rdi` trên Linux x86-64. Gọi hàm thành viên thường không tốn hơn gọi một hàm tự do nhận con trỏ.

Trong hàm `const`, `this` có kiểu `const Account*`. Vì vậy compiler chặn mọi dòng sửa dữ liệu, và vì vậy object `const` chỉ gọi được hàm `const`.

### Lỗi hay gặp

**Trùng tên tham số và thành viên.** `void set(int balance) { balance = balance; }` gán tham số cho chính nó. Viết `this->balance = balance;`, hoặc đặt tên khác.

**Giữ `this` lâu hơn object.** Lambda `[this]` đưa vào hàng đợi rồi chạy sau khi object đã hủy là con trỏ treo.

## 4. Đóng gói

### Là gì

**Đóng gói** (encapsulation): giữ dữ liệu trong `private`, chỉ cho thay đổi qua các hàm công khai. Mục đích không phải là giấu cho kín, mà là **giữ cho dữ liệu luôn hợp lệ**.

Điều kiện phải luôn đúng của một class gọi là **bất biến** (class invariant). Ví dụ "số dư không bao giờ âm". Constructor thiết lập nó, mỗi hàm công khai giữ nó.

### Cách dùng

```cpp run
#include <iostream>

class Account {
    int balance = 0;                                // bất biến: luôn >= 0
public:
    void deposit(int n)  { if (n > 0) balance += n; }
    bool withdraw(int n) {
        if (n <= 0 || n > balance) return false;    // cửa duy nhất để rút, nên kiểm tra một chỗ là đủ
        balance -= n;
        return true;
    }
    int get() const { return balance; }
};

int main() {
    Account a;
    a.deposit(100);
    std::cout << a.withdraw(30) << a.withdraw(500) << " " << a.get() << "\n";
    // a.balance = -1;                              // không biên dịch được
}
```
```output
10 70
```

Ba mức truy cập:

| | Hàm của class | Lớp con | Bên ngoài |
|---|---|---|---|
| `public` | được | được | được |
| `protected` | được | được | không |
| `private` | được | không | không |

### Bên dưới

Kiểm tra quyền truy cập diễn ra **lúc biên dịch**, không tốn gì lúc chạy. Trong bộ nhớ, thành viên `private` nằm cạnh thành viên `public`, không có gì bảo vệ. Đóng gói chống nhầm lẫn, không chống kẻ xấu.

### Khi nào dùng

Khi các thành viên có **ràng buộc** với nhau. Nếu giá trị nào cũng hợp lệ, như `struct Point { int x, y; };`, thì cứ để `public`.

### Lỗi hay gặp

**Viết getter và setter cho mọi thành viên.** Đó chỉ là `public` viết dài hơn. Hãy đưa ra **hành động** có nghĩa: `withdraw(50)` thay cho `setBalance(getBalance() - 50)`.

**Trả về tham chiếu tới dữ liệu bên trong.** `std::vector<int>& items()` mở toang cửa sau, ai cũng sửa được mà không qua kiểm tra. Trả về `const` tham chiếu.

## 5. Kế thừa

### Là gì

**Kế thừa** (inheritance): class mới nhận lại dữ liệu và hàm của một class có sẵn, rồi thêm hoặc đổi. Class cũ gọi là lớp cha (base), class mới gọi là lớp con (derived). Kế thừa `public` nói rằng "lớp con **là một** loại lớp cha".

### Cách dùng

```cpp run
#include <iostream>
#include <string>

class Animal {
    std::string name;
public:
    explicit Animal(std::string n) : name(std::move(n)) {}
    const std::string& who() const { return name; }
};

class Bird : public Animal {                        // Bird là một Animal
    int wings = 2;
public:
    explicit Bird(std::string n) : Animal(std::move(n)) {}      // phải dựng phần lớp cha
    int count() const { return wings; }
};

void greet(const Animal& a) { std::cout << "hi " << a.who() << "\n"; }

int main() {
    Bird b("Kiwi");
    greet(b);                                       // chỗ cần Animal thì đưa Bird được
    std::cout << b.count() << "\n";
}
```
```output
hi Kiwi
2
```

### Bên dưới

Object của lớp con **chứa nguyên một object lớp cha** ở phần đầu, rồi tới các thành viên riêng. Vì phần cha nằm ngay đầu, con trỏ `Bird*` dùng làm `Animal*` mà địa chỉ không đổi.

### Khi nào dùng

Khi thật sự có quan hệ "là một", và bạn cần xử lý nhiều loại qua cùng một kiểu cha. Nếu chỉ muốn **dùng lại code**, hãy **chứa** nó làm thành viên (composition):

| | Kế thừa | Chứa (composition) |
|---|---|---|
| Quan hệ | "là một": chim là động vật | "có một": xe có động cơ |
| Mức gắn chặt | cao, lớp cha đổi thì lớp con ảnh hưởng | thấp |
| Đổi lúc chạy | không | được, thay thành viên |
| Dùng khi | cần đa hình | muốn dùng lại chức năng |

### Lỗi hay gặp

**Kế thừa vì "có vẻ giống".** `Stack` kế thừa `vector` để dùng lại `push_back` thì cũng lộ luôn `insert` vào giữa, phá vỡ ý nghĩa của ngăn xếp. Chứa một `vector` bên trong mới đúng.

**Cây kế thừa sâu nhiều tầng.** Sửa tầng trên là không biết hỏng gì ở tầng dưới. Hai tầng là đủ cho hầu hết trường hợp: một giao diện và các class thực hiện nó.

## 6. Đa hình

### Là gì

**Đa hình** (polymorphism): cùng một lời gọi, nhưng việc được làm tùy vào **kiểu thật** của object. Code gọi không cần biết có bao nhiêu loại, và thêm loại mới cũng không phải sửa code gọi.

### Cách dùng

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Shape {
    virtual double area() const = 0;                // lớp con phải trả lời
    virtual ~Shape() = default;
};
struct Square : Shape {
    double side;
    explicit Square(double s) : side(s) {}
    double area() const override { return side * side; }
};
struct Circle : Shape {
    double r;
    explicit Circle(double x) : r(x) {}
    double area() const override { return 3 * r * r; }      // lấy pi = 3 cho dễ nhìn
};

double total(const std::vector<std::unique_ptr<Shape>>& v) {
    double s = 0;
    for (const auto& p : v) s += p->area();         // không có if nào hỏi "hình gì"
    return s;
}

int main() {
    std::vector<std::unique_ptr<Shape>> v;
    v.push_back(std::make_unique<Square>(2));
    v.push_back(std::make_unique<Circle>(1));
    std::cout << total(v) << "\n";
}
```
```output
7
```

Thêm `Triangle` vào ngày mai thì hàm `total` không phải đổi một chữ.

### Bên dưới

Từ khóa `virtual` làm mỗi object có thêm một con trỏ ẩn tới bảng hàm của class. Lời gọi `p->area()` tra bảng đó lúc chạy. Chi tiết ở bài [Virtual, vtable](#/vi/l/virtual-vtable).

Đó là đa hình **động**. Overload và template cũng là đa hình nhưng chọn hàm lúc biên dịch, gọi là đa hình **tĩnh**. Xem bài [Đa hình tĩnh và động](#/vi/l/static-dynamic-poly).

### Lỗi hay gặp

**Copy object lớp con vào biến lớp cha.** `Shape s = circle;` cắt mất phần riêng (object slicing). Đa hình chỉ hoạt động qua con trỏ hoặc tham chiếu.

**Lớp cha thiếu destructor `virtual`.** Xóa object con qua con trỏ cha khi đó là UB.

## 7. Trừu tượng

### Là gì

**Trừu tượng** (abstraction): người dùng class chỉ thấy **làm được gì**, không cần biết **làm thế nào**. Lái xe chỉ cần vô lăng và bàn đạp, không cần biết động cơ xăng hay điện.

### Cách dùng

Công cụ rõ nhất trong C++ là **giao diện**: một class chỉ có hàm thuần ảo.

```cpp run
#include <iostream>
#include <map>
#include <string>

struct Storage {                                        // chỉ nói làm được gì
    virtual void save(const std::string& k, int v) = 0;
    virtual int  load(const std::string& k) const = 0;
    virtual ~Storage() = default;
};

class MemoryStorage : public Storage {                  // một cách làm
    std::map<std::string, int> data;
public:
    void save(const std::string& k, int v) override { data[k] = v; }
    int  load(const std::string& k) const override { auto it = data.find(k); return it == data.end() ? 0 : it->second; }
};

void play(Storage& s) { s.save("score", s.load("score") + 10); }    // không biết dữ liệu nằm ở đâu

int main() {
    MemoryStorage m;
    play(m);
    play(m);
    std::cout << m.load("score") << "\n";
}
```
```output
20
```

Muốn lưu ra file thì viết thêm `FileStorage`. Hàm `play` giữ nguyên.

### Khi nào dùng

Ở ranh giới giữa các phần của chương trình: chỗ có thể đổi cách làm sau này, hoặc chỗ cần thay bằng bản giả khi viết test. Không cần giao diện cho class chỉ có một cách làm và không ai cần thay.

### Lỗi hay gặp

**Lẫn đóng gói với trừu tượng.** Đóng gói trả lời "**ai được sửa** dữ liệu này?". Trừu tượng trả lời "người dùng **cần biết** những gì?". Một class có thể đóng gói kín mà giao diện vẫn lộ hết cách làm, ví dụ hàm tên `getMysqlConnection()`.

## 8. Kết hợp và so sánh

**Bốn tính chất trong một bảng:**

| Tính chất | Trả lời câu hỏi | Công cụ trong C++ | Lợi ích |
|---|---|---|---|
| Đóng gói | ai được sửa dữ liệu? | `private`, hàm công khai | dữ liệu luôn hợp lệ |
| Trừu tượng | người dùng cần biết gì? | giao diện, hàm thuần ảo | đổi cách làm mà không ảnh hưởng nơi dùng |
| Kế thừa | loại mới giống loại cũ ở đâu? | `class B : public A` | chung một kiểu cha |
| Đa hình | gọi một kiểu, chạy nhiều cách? | `virtual`, `override` | thêm loại mới không sửa code cũ |

**Cả bốn cùng lúc, trong một ví dụ.** Hệ thống trả lương:

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

class Employee {                                                    // trừu tượng: ai cũng trả lời được pay()
    std::string name;                                               // đóng gói
public:
    explicit Employee(std::string n) : name(std::move(n)) {}
    virtual ~Employee() = default;
    const std::string& who() const { return name; }
    virtual int pay() const = 0;
};

class Monthly : public Employee {                                   // kế thừa
    int salary;
public:
    Monthly(std::string n, int s) : Employee(std::move(n)), salary(s) {}
    int pay() const override { return salary; }
};

class Hourly : public Employee {
    int hours, rate;
public:
    Hourly(std::string n, int h, int r) : Employee(std::move(n)), hours(h), rate(r) {}
    int pay() const override { return hours * rate; }
};

int main() {
    std::vector<std::unique_ptr<Employee>> team;
    team.push_back(std::make_unique<Monthly>("Ann", 1000));
    team.push_back(std::make_unique<Hourly>("Bob", 40, 20));
    for (const auto& e : team) std::cout << e->who() << " " << e->pay() << "\n";    // đa hình
}
```
```output
Ann 1000
Bob 800
```

**Khi nào không cần OOP?** Khi không có trạng thái nào phải giữ. Hàm tính thuế từ thu nhập là một hàm tự do, không cần class `TaxCalculator`. Dữ liệu thuần thì dùng `struct`.

**Muốn giấu luôn cả thành viên `private` khỏi header?** Có kỹ thuật tên Pimpl: header chỉ chứa một con trỏ tới phần cài đặt nằm trong `.cpp`. Đổi phần bên trong thì nơi dùng không phải biên dịch lại. Xem bài [Pimpl, type erasure, CRTP, policy](#/vi/l/cpp-idioms).

**Thứ tự ưu tiên khi thiết kế:** hàm tự do nếu đủ, rồi `struct`, rồi class có bất biến, rồi composition, và cuối cùng mới tới kế thừa.

## 9. Câu hỏi phỏng vấn

### [co-four] [fresher] Trình bày bốn tính chất của OOP.
@short
Đóng gói là giấu dữ liệu, chỉ cho sửa qua hàm công khai để nó luôn hợp lệ. Trừu tượng là chỉ đưa ra những gì người dùng cần. Kế thừa cho class con dùng lại và mở rộng class cha. Đa hình là cùng một lời gọi nhưng chạy đúng bản của kiểu thật. Ví dụ, gọi draw trên con trỏ Shape sẽ vẽ hình tròn hay hình vuông tùy object.
@detail
Nên dùng **một ví dụ xuyên suốt**, như `Shape`: `area_` để private (đóng gói), `draw()` là giao diện (trừu tượng), `Circle : Shape` (kế thừa), `shape->draw()` (đa hình).
@follow Tính chất nào quan trọng nhất? :: Theo em là đóng gói, vì có nó thì mới đổi được phần bên trong mà không vỡ code khác. Kế thừa thì nên dùng ít.
@trap Đọc thuộc bốn định nghĩa mà không có ví dụ.
@key
- đóng gói, trừu tượng
- kế thừa, đa hình
- một ví dụ chung cho cả bốn

### [co-this] [fresher] Con trỏ this là gì?
@short
Là con trỏ tới object đang được gọi hàm. Compiler truyền nó như một tham số ẩn, nên một bản code của hàm dùng được cho mọi object. Em dùng this khi tên tham số trùng tên thành viên, khi trả về chính object để gọi nối tiếp, và khi so sánh tự gán.
@detail
Hàm `static` không có `this` nên chỉ dùng được thành viên static. Trong hàm `const`, `this` là con trỏ tới const.
@follow delete this có hợp lệ không? :: Hợp lệ nếu object được tạo bằng new và sau đó không ai đụng tới nó nữa. Vài thư viện đếm tham chiếu dùng, còn bình thường nên tránh.
@trap Nói "this được lưu trong object".
@key
- tham số ẩn, địa chỉ của object
- hàm static không có
- không nằm trong object

### [co-init-list] [junior] Vì sao nên dùng danh sách khởi tạo thay vì gán trong thân constructor?
@short
Vì thành viên luôn được khởi tạo trước khi vào thân constructor. Gán trong thân nghĩa là tạo mặc định rồi gán lại, làm hai lần. Hơn nữa thành viên const, tham chiếu và kiểu không có constructor mặc định thì bắt buộc phải khởi tạo trong danh sách.
@detail
Thứ tự theo khai báo, không theo danh sách. Với thành viên có giá trị mặc định cố định, khởi tạo ngay tại khai báo là gọn nhất: `int count_ = 0;`.
@follow Với int thì có nhanh hơn không? :: Không khác, vì int không có constructor. Nhưng vẫn nên viết như vậy để không sót biến chưa khởi tạo.
@trap Nói danh sách khởi tạo chạy theo thứ tự mình viết.
@key
- tránh tạo rồi gán lại
- bắt buộc với const và tham chiếu
- theo thứ tự khai báo

### [co-order] [junior] Constructor và destructor chạy theo thứ tự nào khi có kế thừa?
@short
Tạo từ trong ra ngoài: lớp cha trước, rồi các thành viên theo thứ tự khai báo, rồi thân constructor của lớp con. Hủy thì ngược lại hoàn toàn. Nhờ vậy khi constructor lớp con chạy, phần của lớp cha đã sẵn sàng để dùng.
@detail
Nhiều lớp cha thì theo thứ tự ghi trong danh sách kế thừa. Lớp cha `virtual` được tạo trước tiên, bởi class dẫn xuất ngoài cùng.
@follow Constructor ném exception giữa chừng thì sao? :: Những phần đã tạo xong được hủy ngược lại, còn destructor của chính object thì không chạy.
@trap Nói lớp con được tạo trước.
@key
- cha, thành viên, thân constructor
- hủy ngược lại
- thành viên theo thứ tự khai báo

### [co-composition] [middle] Khi nào dùng kế thừa, khi nào dùng composition?
@short
Kế thừa public khi lớp con thật sự là một dạng của lớp cha và dùng thay thế được ở mọi nơi. Còn muốn dùng lại code thì em chứa object đó làm thành viên. Composition ít phụ thuộc hơn, đổi được lúc chạy và dễ test. Trong thực tế em kế thừa chủ yếu từ các giao diện chỉ có hàm thuần ảo.
@detail
Ví dụ sai kinh điển: `class Stack : public std::vector<int>`. Người dùng gọi được `insert` vào giữa, phá vỡ ý nghĩa của stack; ngoài ra vector không có destructor ảo.

Ví dụ khác: hình vuông kế thừa hình chữ nhật có `setWidth` riêng, vi phạm nguyên tắc thay thế Liskov.
@follow Kế thừa private dùng khi nào? :: Khi cần override hàm ảo hoặc cần empty base optimization mà không muốn lộ quan hệ "là một". Hiếm khi cần.
@trap Dùng kế thừa chỉ để khỏi viết lại code.
@key
- "là một" và "có một"
- thay thế được (Liskov)
- composition ít phụ thuộc hơn

### [co-explicit] [middle] explicit để làm gì? Khi nào nên bỏ?
@short
Để constructor không bị dùng cho việc đổi kiểu ngầm. Ví dụ hàm nhận Timeout có constructor từ int, không có explicit thì gọi hàm với số 5 vẫn chạy và không ai biết là giây hay mili giây. Em thêm explicit cho mọi constructor một tham số, trừ khi hai kiểu thật sự cùng nghĩa, như string từ const char*.
@detail
Từ C++11 nó áp dụng cả cho constructor nhiều tham số (chặn `f({1, 2})`) và cho toán tử đổi kiểu, như `explicit operator bool()`.
@follow explicit operator bool vẫn dùng được trong if chứ? :: Có. if, while, !, && và || là ngữ cảnh đặc biệt cho phép đổi. Nhưng cộng nó với một số thì không được.
@trap Nói explicit "bắt buộc phải gọi constructor".
@key
- chặn đổi kiểu ngầm
- constructor một tham số
- explicit operator bool

### [co-invariant] [senior] Class invariant là gì? Nó ảnh hưởng thiết kế thế nào?
@short
Là điều kiện luôn đúng về object giữa các lần gọi hàm công khai, ví dụ size không lớn hơn capacity. Constructor thiết lập nó, mỗi hàm phải giữ nó, và không được có cách nào từ ngoài phá vỡ. Nếu class không có invariant thì chỉ là dữ liệu, dùng struct là đủ. Em thiết kế để trạng thái sai không biểu diễn được.
@detail
Hệ quả:

- Constructor phải tạo object dùng được ngay. Không có kiểu "gọi `init()` sau".
- Constructor không thiết lập được thì ném exception, hoặc dùng hàm factory trả `std::optional`.
- Trả tham chiếu không const tới thành viên là mở cửa cho người ngoài phá invariant.
@follow Vì sao không nên có hàm init riêng? :: Vì có khoảng thời gian object tồn tại mà chưa hợp lệ, và mọi hàm khác phải kiểm tra trường hợp đó.
@trap Trả lời chung chung "dữ liệu phải private".
@key
- điều kiện luôn đúng
- constructor thiết lập, hàm giữ
- không có init hai bước
- không có invariant thì dùng struct

### [co-pimpl] [senior] Pimpl là gì? Đổi lại mất gì?
@short
Là giấu toàn bộ thành viên dữ liệu trong một class khai báo ở file cpp, header chỉ giữ một unique_ptr tới nó. Lợi ích là sửa phần bên trong không phải biên dịch lại nơi dùng, và giữ ABI ổn định cho thư viện. Đổi lại tốn một lần cấp phát heap, thêm một lần đi qua con trỏ, và khó inline.
@detail
Chi tiết hay vấp: destructor phải định nghĩa trong file cpp, vì ở header `Impl` chưa đầy đủ nên `unique_ptr` không biết cách hủy. Các hàm move cũng vậy.
@follow Ngoài pimpl còn cách nào giữ ABI ổn định? :: Đưa ra giao diện thuần ảo kèm hàm factory, hoặc API kiểu C với con trỏ mờ.
@trap Dùng pimpl cho mọi class kể cả class nhỏ trong vòng lặp nóng.
@key
- giấu dữ liệu trong cpp
- giảm biên dịch lại, ABI ổn định
- thêm cấp phát và một lần đi qua con trỏ
- destructor ở file cpp

## 10. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Object chỉ chứa dữ liệu; code của hàm dùng chung; `this` là tham số ẩn.
2. Thành viên khởi tạo theo thứ tự khai báo.
3. Tạo: cha → thành viên → thân. Hủy: ngược lại.
4. Ưu tiên composition; kế thừa khi thật sự "là một".
5. Đóng gói là bảo vệ invariant, không phải viết getter và setter.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| encapsulation | in-kép-siu-LÊY-shừn | Encapsulation protects the class invariants. |
| inheritance | in-HE-ri-tần(s) | I prefer composition over inheritance. |
| polymorphism | po-li-MOR-fi-zừm | Polymorphism lets one call behave differently. |
| constructor | cờn-STRĂK-tờ | The constructor establishes the invariant. |
| invariant | in-VE-ri-ần(t) | Every public function must preserve the invariant. |

**Đọc thêm:** [Constructors](https://en.cppreference.com/w/cpp/language/constructor) · [Core Guidelines: C.2](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rc-struct) · [ISO C++ FAQ: Inheritance](https://isocpp.org/wiki/faq/basics-of-inheritance)
