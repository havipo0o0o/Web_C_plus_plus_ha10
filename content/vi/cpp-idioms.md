# Idiom riêng của C++: Pimpl, type erasure, CRTP, policy
@hook Những kỹ thuật này không có trong sách 23 pattern, vì chúng sinh ra từ chính C++: header, template, và destructor chạy đúng lúc. Phỏng vấn C++ từ middle trở lên hỏi chúng nhiều hơn cả Visitor hay Builder.

## 1. Định nghĩa và cách hoạt động

| Idiom | Vấn đề | Cách làm |
|---|---|---|
| **Pimpl** | sửa phần private làm cả dự án biên dịch lại | giấu dữ liệu sau `unique_ptr<Impl>` |
| **Type erasure** | muốn đa hình mà không bắt các kiểu kế thừa chung | giao diện ảo giấu bên trong một class thường |
| **CRTP** | lấy lại code ở class cha mà không tốn gọi ảo | `class X : public Base<X>` |
| **Policy** | ghép hành vi lúc biên dịch | mỗi hành vi là một tham số template |
| **Scope guard** | việc dọn dẹp phải chạy dù return hay ném exception | object có destructor làm việc đó |

```diagram pimpl-layout
1. Class thường: header chứa mọi thành viên, nên nơi dùng phải include cả thư viện bên trong.
2. Pimpl: header chỉ còn một con trỏ 8 byte. `Impl` được định nghĩa trong file .cpp.
3. Thêm thành viên vào `Impl`: kích thước `Widget` không đổi, nơi dùng **không phải biên dịch lại**.
4. Cái giá: thêm một lần cấp phát heap khi tạo và một lần đi theo con trỏ mỗi lần gọi.
```

### Pimpl

```cpp run
// ===== widget.h =====
#include <memory>
class Widget {
public:
    Widget();
    ~Widget();                                  // khai báo ở đây, định nghĩa trong .cpp
    Widget(Widget&&) noexcept;
    Widget& operator=(Widget&&) noexcept;
    int hits();
private:
    struct Impl;                                // kiểu chưa đầy đủ
    std::unique_ptr<Impl> p_;
};

// ===== widget.cpp =====
#include <iostream>
#include <string>
struct Widget::Impl { std::string name = "w"; int hits = 0; };
Widget::Widget() : p_(std::make_unique<Impl>()) {}
Widget::~Widget() = default;                    // tới đây Impl đã đầy đủ
Widget::Widget(Widget&&) noexcept = default;
Widget& Widget::operator=(Widget&&) noexcept = default;
int Widget::hits() { return ++p_->hits; }

int main() {
    Widget w;
    w.hits();
    std::cout << w.hits() << " " << (sizeof(Widget) == sizeof(void*)) << "\n";
}
```
```output
2 1
```

**Vì sao phải khai báo destructor?** Nếu không, compiler tự sinh destructor ngay trong header, ở nơi dùng. Tại đó `Impl` chưa đầy đủ, `unique_ptr` không biết cách `delete` nên báo lỗi `invalid application of 'sizeof' to incomplete type`.

### Type erasure: đa hình không cần kế thừa

`std::function` giữ được mọi thứ gọi được, dù các lambda không có class cha chung. Bí quyết là ba lớp: một giao diện ảo **giấu bên trong**, một template cài giao diện đó cho từng kiểu, và một class thường ở ngoài.

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

class Drawable {
    struct Concept {                                          // giao diện ẩn
        virtual ~Concept() = default;
        virtual void draw() const = 0;
        virtual std::unique_ptr<Concept> clone() const = 0;
    };
    template <class T> struct Model : Concept {               // sinh tự động cho từng kiểu
        T value;
        explicit Model(T v) : value(std::move(v)) {}
        void draw() const override { value.draw(); }
        std::unique_ptr<Concept> clone() const override { return std::make_unique<Model>(value); }
    };
    std::unique_ptr<Concept> self_;
public:
    template <class T> Drawable(T v) : self_(std::make_unique<Model<T>>(std::move(v))) {}
    Drawable(const Drawable& o) : self_(o.self_->clone()) {}
    Drawable(Drawable&&) noexcept = default;
    void draw() const { self_->draw(); }
};

struct Circle { void draw() const { std::cout << "circle "; } };      // không kế thừa gì
struct Label { std::string s; void draw() const { std::cout << s << " "; } };

int main() {
    std::vector<Drawable> v;
    v.push_back(Circle{});
    v.push_back(Label{"hello"});
    std::vector<Drawable> copy = v;                           // copy như giá trị
    for (const auto& d : copy) d.draw();
    std::cout << "\n";
}
```
```output
circle hello 
```

Lợi ích lớn: dùng được với kiểu **không sửa được**, và object cư xử như giá trị, copy và gán bình thường.

### CRTP: class cha biết class con

```cpp run
#include <iostream>

template <class Derived> struct Comparable {
    friend bool operator>(const Derived& a, const Derived& b) { return b < a; }
    friend bool operator<=(const Derived& a, const Derived& b) { return !(b < a); }
};
struct Version : Comparable<Version> {              // chỉ viết <, được thêm > và <=
    int n;
    explicit Version(int x) : n(x) {}
    friend bool operator<(const Version& a, const Version& b) { return a.n < b.n; }
};

int main() {
    Version a(1), b(2);
    std::cout << (b > a) << (a <= b) << " " << (sizeof(Version) == sizeof(int)) << "\n";
}
```
```output
11 1
```

Không vtable, không lời gọi ảo, và class cha rỗng không chiếm chỗ. `std::enable_shared_from_this<T>` là CRTP trong chuẩn. C++23 có *deducing this* thay được nhiều trường hợp. Từ C++20, riêng phép so sánh thì dùng `operator<=>`.

### Policy-based design

`std::vector<T, Allocator>` và `std::unique_ptr<T, Deleter>` cho bạn thay chính sách cấp phát và cách xóa. Policy rỗng không làm object to thêm, nhờ *empty base optimization* hoặc `[[no_unique_address]]`.

## 2. Cách dùng và lưu ý

- Pimpl hợp với **thư viện** phát hành dạng nhị phân và header được include ở rất nhiều nơi. Đừng dùng cho class nhỏ tạo hàng triệu lần.
- Type erasure hợp khi cần đa hình ở **ranh giới** mà không muốn ép người dùng kế thừa.
- Scope guard: chuẩn đã có sẵn cho phần lớn trường hợp: `lock_guard`, `unique_ptr` với deleter. Tự viết khi việc dọn không gắn với một tài nguyên.

### Lỗi 1: Pimpl quên copy sâu

`unique_ptr` làm class chỉ move được. Nếu đổi sang `shared_ptr<Impl>` để copy được, hai object lại **dùng chung** dữ liệu: sửa cái này, cái kia đổi theo. Hãy viết copy constructor tạo `Impl` mới.

### Lỗi 2: dùng object Pimpl đã bị move

Sau khi move, `p_` là `nullptr`. Gọi bất kỳ hàm nào cũng crash. Ghi rõ trong tài liệu, hoặc kiểm tra bằng `assert`.

### Lỗi 3: CRTP truyền nhầm class

```cpp bad
struct A : Base<A> {};
struct B : Base<A> {};      // chép dán quên sửa: static_cast sai kiểu, UB
```

Để constructor của `Base` là `private` và cho `friend Derived;`: viết nhầm sẽ không biên dịch được.

### Lỗi 4: constructor template nuốt mất copy

Với type erasure, `template <class T> Drawable(T&& v)` khớp hơn copy constructor khi copy một object **không const**: nó bọc `Drawable` trong `Drawable`, đệ quy vô hạn. Nhận theo giá trị `T v` như ở trên, hoặc chặn bằng `requires`.

### Lỗi 5: scope guard ném exception

Destructor mặc định là `noexcept`. Nếu việc dọn dẹp ném exception thì chương trình gọi `std::terminate`. Bắt lỗi ngay bên trong.

## 3. So sánh

| | Hàm ảo | Type erasure | CRTP | `variant` |
|---|---|---|---|---|
| Kiểu phải kế thừa | có | không | có, từ template | không |
| Chọn lúc | chạy | chạy | biên dịch | chạy, tập đóng |
| Để chung một vector | qua con trỏ | được, như giá trị | không | được |
| Chi phí gọi | ảo | ảo hoặc con trỏ hàm | không | tra bảng |
| Ví dụ trong chuẩn | `std::pmr::memory_resource` | `std::function`, `std::any` | `enable_shared_from_this` | `std::variant` |

| | Pimpl | Giao diện ảo thuần | Module C++20 |
|---|---|---|---|
| Giấu phần bên trong | có | có | có |
| Tạo object | constructor thường | qua factory | constructor thường |
| Giữ ABI khi thêm dữ liệu | có | có | không tự có |
| Chi phí | heap và một con trỏ | heap và gọi ảo | không |

## 4. Câu hỏi phỏng vấn

### [ci-raii-guard] [fresher] Scope guard là gì? Khi nào cần tự viết?
@short
Là một object mà destructor làm việc dọn dẹp, nên việc đó chắc chắn chạy khi ra khỏi khối, dù return sớm hay có exception. Chuẩn đã có lock_guard cho mutex và unique_ptr cho bộ nhớ. Em tự viết khi cần khôi phục một giá trị hoặc hoàn tác một bước mà không có class sẵn.
@detail
Bản có `dismiss()`: gọi khi mọi thứ thành công để không hoàn tác nữa, ví dụ `rollback` của transaction.
@follow Vì sao phải đặt tên cho object guard? :: `ScopeGuard{f};` là object tạm, bị hủy ngay ở cuối câu lệnh nên dọn dẹp chạy quá sớm. Thêm `[[nodiscard]]` để compiler cảnh báo.
@trap Viết phần dọn dẹp trước từng câu return.
@key
- destructor dọn dẹp
- return sớm và exception
- dismiss
- phải đặt tên

### [ci-pimpl-what] [fresher] Pimpl là gì? Được lợi gì?
@short
Là giấu toàn bộ dữ liệu private vào một struct Impl định nghĩa trong file cpp, còn header chỉ giữ một con trỏ. Lợi thứ nhất là sửa phần bên trong thì nơi dùng không phải biên dịch lại. Lợi thứ hai là header không kéo theo header của thư viện khác. Giá phải trả là một lần cấp phát heap và một lần đi theo con trỏ.
@detail
Với thư viện dạng .so hoặc .dll còn một lợi ích nữa: giữ **ABI** ổn định, thêm dữ liệu mà chương trình cũ không phải build lại.
@follow Hàm private có cần đưa vào Impl không? :: Nên. Khai báo hàm private trong header cũng buộc nơi dùng biên dịch lại khi đổi chữ ký.
@trap Nói Pimpl làm chương trình chạy nhanh hơn.
@key
- giấu dữ liệu trong cpp
- ít biên dịch lại
- ổn định ABI
- giá: heap, con trỏ

### [ci-pimpl-dtor] [junior] Vì sao Pimpl với unique_ptr phải định nghĩa destructor trong file cpp?
@short
Vì unique_ptr cần biết kiểu đầy đủ để delete. Nếu không khai báo destructor, compiler tự sinh nó ở nơi dùng header, mà ở đó Impl mới chỉ được khai báo, nên báo lỗi kiểu chưa đầy đủ. Em khai báo destructor trong header rồi viết = default trong cpp, sau khi định nghĩa Impl. Move constructor và phép gán move cũng làm như vậy.
@detail
Khai báo destructor làm mất move tự sinh, nên phải khai báo lại hai hàm move.

`shared_ptr<Impl>` không gặp lỗi này vì deleter được lưu lúc tạo, nhưng khi copy thì hai object dùng chung dữ liệu.
@follow Move constructor vì sao cũng cần kiểu đầy đủ? :: Vì nếu constructor ném exception giữa chừng thì phải hủy các thành viên đã tạo, nên compiler vẫn sinh code hủy unique_ptr.
@trap Sửa bằng cách chuyển sang con trỏ thô.
@key
- kiểu chưa đầy đủ
- = default trong cpp
- khai báo lại move
- shared_ptr khác ở đâu

### [ci-crtp] [junior] CRTP là gì? Dùng làm gì?
@short
Là class con kế thừa một template nhận chính class con làm tham số. Nhờ đó class cha biết kiểu thật và gọi hàm của class con bằng static_cast, không cần hàm ảo. Em dùng để cho nhiều class dùng chung một đoạn code, như tự sinh các phép so sánh, đếm số object của từng class, hoặc cài clone một lần.
@detail
Khác với hàm ảo: `Base<A>` và `Base<B>` là hai kiểu không liên quan, nên không để chung trong một vector được.

Mỗi class con có một bản class cha riêng, nên biến `static` trong đó cũng riêng. Đếm object theo class dựa vào điểm này.
@follow C++23 thay CRTP bằng gì? :: *Deducing this*: `template <class Self> void f(this Self&& self)`. Class cha nhận được kiểu thật của object mà không cần tham số template ở class.
@trap Nói CRTP thay thế hoàn toàn hàm ảo.
@key
- truyền chính mình vào class cha
- static_cast, không gọi ảo
- dùng chung code
- không để chung vector

### [ci-type-erasure] [middle] Type erasure là gì? std::function hoạt động thế nào?
@short
Là giấu kiểu thật sau một giao diện chung mà không bắt kiểu đó kế thừa gì. Bên trong có một class ảo trừu tượng và một template cài nó cho từng kiểu; bên ngoài là một class thường cư xử như giá trị. std::function làm đúng như vậy với phép gọi hàm. Lambda nhỏ được lưu ngay trong nó, còn lambda lớn thì cấp phát heap.
@detail
Nhiều thư viện không dùng hàm ảo mà lưu con trỏ hàm, tránh một lần đi qua vtable. libstdc++ giữ một con trỏ để gọi và một con trỏ để copy hoặc hủy.

Cùng ý tưởng: `std::any`, deleter của `shared_ptr`, `std::move_only_function`.
@follow Vì sao std::function yêu cầu kiểu copy được? :: Vì bản thân nó copy được, nên phải copy được thứ bên trong. Lambda capture `unique_ptr` thì không đưa vào được; C++23 có `std::move_only_function`.
@trap Nhầm với việc dùng `void*` rồi ép kiểu.
@key
- không cần kế thừa
- giao diện ẩn và template
- cư xử như giá trị
- buffer nhỏ, heap

### [ci-policy] [middle] Policy-based design là gì? So với Strategy?
@short
Là chọn hành vi bằng tham số template, mỗi hành vi là một class nhỏ, ví dụ cách khóa hoặc cách cấp phát. Giống Strategy nhưng quyết định lúc biên dịch, nên inline được và không tốn bộ nhớ nếu policy rỗng. Đổi lại không thay được lúc chạy, và mỗi tổ hợp là một kiểu khác nhau, làm code sinh ra nhiều hơn.
@detail
```cpp
struct NoLock { void lock() {} void unlock() {} };
template <class T, class Mutex = NoLock> class Queue;   // Queue<int> hoặc Queue<int, std::mutex>
```

Dùng `concept` để ràng buộc policy, nếu không lỗi biên dịch sẽ rất dài.
@follow Vì sao shared_ptr không có Deleter trong kiểu như unique_ptr? :: `shared_ptr` giấu deleter bằng type erasure trong control block. Kiểu gọn hơn và gán cho nhau được, đổi lại tốn bộ nhớ và một lời gọi gián tiếp.
@trap Đưa mọi lựa chọn thành template.
@key
- tham số template
- lúc biên dịch
- policy rỗng không tốn chỗ
- mỗi tổ hợp một kiểu

### [ci-abi] [senior] Bạn phát hành thư viện C++ dạng .so. Làm sao thêm tính năng mà không làm hỏng chương trình cũ?
@short
Chương trình cũ đã biên dịch sẵn kích thước object, vị trí từng thành viên và thứ tự các ô trong vtable. Nên em không được thêm thành viên vào class đã công khai, không thêm hoặc đổi thứ tự hàm ảo, không đổi chữ ký hàm. Em dùng Pimpl để dữ liệu nằm sau con trỏ, thêm hàm mới là hàm không ảo, và tăng phiên bản khi buộc phải phá.
@detail
Hàm inline trong header cũng là một phần của ABI: bản cũ đã nằm sẵn trong chương trình của người dùng.

Kiểu của STL ở giao diện công khai cũng rủi ro: `std::string` có hai ABI trong libstdc++ (`_GLIBCXX_USE_CXX11_ABI`). An toàn nhất ở ranh giới là API kiểu C với handle.

Công cụ: `abidiff` so hai bản .so, và *symbol versioning* cho phép giữ cả hàm cũ và mới.
@follow Thêm một hàm ảo vào cuối class có an toàn không? :: Chỉ khi không ai kế thừa class đó. Nếu người dùng có class con với hàm ảo riêng thì các ô trong vtable bị lệch.
@trap Chỉ nghĩ tới việc code còn biên dịch được, tức là API.
@key
- kích thước, vị trí, vtable
- Pimpl
- không thêm hàm ảo
- inline là một phần của ABI

### [ci-choose] [senior] Thiết kế hệ thống plugin xử lý ảnh. Bạn chọn kỹ thuật nào ở đâu?
@short
Ở ranh giới nạp plugin em dùng giao diện ảo thuần cùng hàm tạo và hàm hủy kiểu C, vì plugin là file riêng, có thể build bằng bản compiler khác. Bên trong chương trình em bọc lại bằng type erasure để dùng như giá trị. Trong vòng lặp từng điểm ảnh em dùng template hoặc policy để inline. Nguyên tắc chung là ảo ở mức thô, template ở mức mịn.
@detail
Mỗi lời gọi ảo nên nhận **cả ảnh hoặc cả một ô lớn**, không phải từng điểm ảnh.

Object phải được hủy trong đúng module đã tạo nó, nên plugin xuất cả `create` và `destroy`, còn chương trình giữ bằng `unique_ptr` với deleter gọi `destroy`. Không gỡ thư viện khi object của nó còn sống.
@follow Kiểm tra plugin tương thích thế nào? :: Plugin xuất một hàm trả về số phiên bản của giao diện. Chương trình kiểm tra trước khi gọi bất cứ gì khác.
@trap Dùng một kỹ thuật cho mọi tầng.
@key
- giao diện ảo ở ranh giới
- template trong vòng lặp nóng
- create và destroy cùng module
- phiên bản giao diện

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Pimpl: giảm biên dịch lại và giữ ABI. Destructor `= default` trong .cpp.
2. Type erasure: giao diện ảo giấu bên trong, ngoài là giá trị. `std::function` là ví dụ.
3. CRTP: dùng chung code không tốn gọi ảo, nhưng không để chung vector được.
4. Policy: Strategy lúc biên dịch.
5. Ảo ở ranh giới thô, template ở vòng lặp nóng.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| Pimpl | PIM-pồ | We use Pimpl to keep the ABI stable. |
| type erasure | i-RÂY-dờ | std::function is a classic example of type erasure. |
| incomplete type | in-cầm-PLÍT | unique_ptr can't delete an incomplete type. |
| compile-time | cầm-PAI taim | CRTP gives you compile-time polymorphism. |
| boundary | BAO-đờ-ri | Virtual calls are fine at a coarse boundary. |

**Đọc thêm:** [cppreference: PImpl](https://en.cppreference.com/w/cpp/language/pimpl) · [cppreference: CRTP](https://en.cppreference.com/w/cpp/language/crtp) · [Core Guidelines: I.27 Pimpl](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Ri-pimpl)
