# Class và 4 tính chất OOP
@hook Bốn tính chất OOP là câu mở đầu quen thuộc. Trả lời bằng định nghĩa thì ai cũng làm được; ghi điểm là khi bạn nói được object thật sự chứa gì, `this` từ đâu ra và khi nào **không** nên kế thừa.

## 1. Định nghĩa và cách hoạt động

- **Class**: bản thiết kế, gồm dữ liệu và các hàm làm việc với dữ liệu đó.
- **Object**: một thể hiện cụ thể, chiếm bộ nhớ thật.

Bốn tính chất, mỗi cái một câu:

- **Đóng gói** (encapsulation): gom dữ liệu với hàm, chỉ cho sửa qua các hàm công khai để giữ dữ liệu luôn hợp lệ.
- **Trừu tượng** (abstraction): người dùng chỉ thấy *làm được gì*, không cần biết *làm thế nào*.
- **Kế thừa** (inheritance): class con nhận giao diện và phần cài đặt của class cha.
- **Đa hình** (polymorphism): cùng một lời gọi, hành vi khác nhau tùy kiểu thật của object.

### Bên dưới: object chứa gì, `this` là gì

```diagram object-this
1. Mỗi object chỉ chứa thành viên dữ liệu của nó.
2. Code của hàm thành viên nằm ở vùng text, **một bản dùng chung**. Thêm bao nhiêu hàm cũng không làm object to ra.
3. `a.add(5)` thực chất là `add(&a, 5)`. Địa chỉ của `a` được truyền ngầm, đó là `this`.
4. Gọi trên `b` thì vẫn code đó, chỉ khác `this`.
```

```cpp run
#include <iostream>

class Account {
    int balance_ = 0;
public:
    void add(int n) { balance_ += n; }          // this->balance_ += n
    int  balance() const { return balance_; }   // this trỏ tới const
    static int fee() { return 2; }              // không có this
};

int main() {
    Account a, b;
    a.add(5);
    std::cout << a.balance() << b.balance() << " " << sizeof(Account) << " " << Account::fee() << "\n";
}
```
```output
50 4 2
```

### Bên dưới: thứ tự tạo và hủy

```cpp run
#include <iostream>

struct Log {
    const char* n;
    Log(const char* n) : n(n) { std::cout << "+" << n << " "; }
    ~Log() { std::cout << "-" << n << " "; }
};

struct Base { Log b{"base"}; };

struct Car : Base {
    Log engine, wheels;                       // thứ tự này quyết định
    Car() : wheels("wheels"), engine("engine") { std::cout << "car "; }
};

int main() { Car c; }
```
```output
+base +engine +wheels car -wheels -engine -base
```

Tạo: lớp cha → thành viên **theo thứ tự khai báo** → thân constructor. Hủy thì ngược lại hoàn toàn. Viết danh sách khởi tạo khác thứ tự chỉ làm compiler cảnh báo (`-Wreorder`), không đổi được thứ tự.

## 2. Cách dùng và lưu ý

- Thành viên dữ liệu để `private`. Dữ liệu thuần không có điều kiện gì thì cứ dùng `struct`.
- Khởi tạo trong danh sách khởi tạo hoặc ngay tại khai báo, không gán trong thân constructor.
- Constructor một tham số: thêm `explicit`.
- Ưu tiên **chứa** (composition) hơn kế thừa.

### Lỗi 1: khởi tạo thành viên từ thành viên chưa có giá trị

```cpp run bad
#include <iostream>

struct Buffer {
    int bytes;                     // khai báo trước nên khởi tạo trước
    int count;
    Buffer(int n) : count(n), bytes(count * 4) {}      // count còn là rác
};

int main() {
    Buffer b(10);
    std::cout << b.count << "\n";                      // đừng tin b.bytes
}
```
```output
10
```

Sửa: tính từ tham số, `bytes(n * 4)`.

### Lỗi 2: `Widget w();`

Dòng này khai báo một **hàm** tên `w`, không tạo object. Viết `Widget w;` hoặc `Widget w{};`.

### Lỗi 3: thiếu `explicit`

`class String { String(int capacity); };` cho phép `String s = 10;` và truyền số `10` vào hàm nhận `String`. `explicit` chặn việc đổi kiểu ngầm đó.

### Lỗi 4: getter và setter cho mọi thành viên

Đó không phải đóng gói, chỉ là `public` viết dài hơn. Hãy đưa ra hành động có nghĩa: `withdraw(50)` có kiểm tra số dư, thay vì `setBalance(getBalance() - 50)`.

## 3. So sánh

| | Kế thừa | Chứa (composition) |
|---|---|---|
| Quan hệ | "là một" | "có một" |
| Gắn chặt | nhiều, lớp cha đổi thì lớp con ảnh hưởng | ít |
| Đổi lúc chạy | không | được, thay thành viên |
| Dùng khi | cần đa hình qua giao diện chung | muốn dùng lại chức năng |

| | Đóng gói | Trừu tượng |
|---|---|---|
| Câu hỏi | ai được sửa dữ liệu? | người dùng cần biết gì? |
| Công cụ | `private`, hàm công khai | giao diện, class trừu tượng |
| Lợi ích | dữ liệu luôn hợp lệ | đổi cách làm mà không ảnh hưởng nơi dùng |

| Kế thừa | `public` của cha thành | Nghĩa |
|---|---|---|
| `public` | `public` | là một |
| `protected` | `protected` | hiếm dùng |
| `private` | `private` | cài đặt bằng |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
