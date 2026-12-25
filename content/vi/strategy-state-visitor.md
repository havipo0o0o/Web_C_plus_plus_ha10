# Strategy, State, Visitor, Template Method
@hook Bốn pattern này cùng xử lý một chuyện: phần nào của code thay đổi, và thay đổi theo hướng nào. Đây cũng là chỗ C++ hiện đại khác sách cũ nhiều nhất: lambda, template và std::variant thay được phần lớn cây class.

## 1. Định nghĩa và cách hoạt động

| Pattern | Cái gì thay đổi | Ai quyết định đổi | C++ hiện đại |
|---|---|---|---|
| **Strategy** | cách làm một việc | nơi gọi chọn | `std::function`, tham số template |
| **State** | hành vi theo trạng thái hiện tại | chính object tự chuyển | `std::variant`, hoặc `enum` và bảng |
| **Visitor** | phép toán trên một nhóm kiểu cố định | người viết phép toán mới | `std::visit` |
| **Template Method** | vài bước trong một quy trình cố định | class con | hàm ảo `private` (NVI) |

```diagram variant-visit
1. `variant` chứa một trong hai kiểu, dữ liệu nằm **ngay bên trong**, kèm một chỉ số.
2. `visit` đọc chỉ số. Ở đây chỉ số là 1, tức là đang chứa `Square`.
3. Dùng chỉ số tra bảng hàm do compiler sinh sẵn (hoặc một `switch`), rồi gọi đúng bản cho `Square`.
4. Thêm `Triangle` mà quên viết bản xử lý: **không biên dịch được**. Hàm ảo thì không báo như vậy.
```

### Strategy: từ cây class xuống một lambda

```cpp run
#include <functional>
#include <iostream>
#include <utility>

class Checkout {
public:
    using ShippingFee = std::function<int(int)>;      // chiến lược: khối lượng -> phí
    explicit Checkout(ShippingFee fee) : fee_(std::move(fee)) {}
    int total(int price, int weight) const { return price + fee_(weight); }
private:
    ShippingFee fee_;
};

int main() {
    Checkout standard([](int kg) { return 5 * kg; });
    int freeUpTo = 3;
    Checkout member([freeUpTo](int kg) { return kg <= freeUpTo ? 0 : 5 * (kg - freeUpTo); });
    std::cout << standard.total(100, 4) << " " << member.total(100, 4) << "\n";
}
```
```output
120 105
```

`std::sort(v.begin(), v.end(), cmp)` cũng là Strategy, nhưng chọn **lúc biên dịch**: `cmp` là tham số template nên được inline. Vì vậy `std::sort` thường nhanh hơn `qsort`, vốn gọi qua con trỏ hàm.

### State bằng variant: trạng thái sai không biểu diễn được

```cpp run
#include <iostream>
#include <string>
#include <variant>

struct Idle {};
struct Connecting { int tries; };
struct Online { std::string session; };           // chỉ Online mới có session
using State = std::variant<Idle, Connecting, Online>;

template <class... F> struct overload : F... { using F::operator()...; };

State onFail(const State& s) {
    return std::visit(overload{
        [](const Connecting& c) -> State { if (c.tries >= 2) return Idle{}; return Connecting{c.tries + 1}; },
        [](const auto& other) -> State { return other; },     // trạng thái khác: giữ nguyên
    }, s);
}
std::string name(const State& s) {
    return std::visit(overload{
        [](const Idle&) { return std::string("idle"); },
        [](const Connecting& c) { return "connecting #" + std::to_string(c.tries); },
        [](const Online& o) { return "online " + o.session; },
    }, s);
}

int main() {
    State s = Connecting{1};
    std::cout << name(s) << "\n";
    s = onFail(s);
    std::cout << name(s) << "\n";
    s = onFail(s);
    std::cout << name(s) << "\n";
}
```
```output
connecting #1
connecting #2
idle
```

So với một class có `bool connected; int tries; string session;`, cách này không thể có tình huống "chưa kết nối mà đã có session".

### Visitor cổ điển: hai lần gọi ảo

`shape.accept(visitor)` gọi ảo lần một để biết **kiểu của shape**; trong đó `visitor.visit(*this)` gọi ảo lần hai để biết **phép toán nào**. Gọi là *double dispatch*. Dùng khi không đổi được sang `variant`, ví dụ cây class đã có sẵn.

### Template Method kiểu C++: NVI

```cpp
class Report {
public:
    void print() { header(); body(); footer(); }  // khung cố định, không ảo
    virtual ~Report() = default;
private:
    void header();
    virtual void body() = 0;                      // class con override được dù là private
    virtual void footer() {}                      // bước tùy chọn
};
```

*Non-virtual interface*: hàm public không ảo, hàm ảo để private. Class cha giữ được chỗ để kiểm tra điều kiện, khóa mutex hay ghi log quanh lời gọi.

## 2. Cách dùng và lưu ý

- Chọn Strategy bằng câu hỏi: **đổi lúc chạy hay lúc biên dịch?** Lúc chạy: `std::function`. Lúc biên dịch: template.
- Ít trạng thái, không có dữ liệu riêng: `enum class` với `switch` là đủ và dễ đọc nhất.
- Tập kiểu cố định và hay thêm phép toán: `variant`. Hay thêm kiểu: hàm ảo.

### Lỗi 1: gọi std::function rỗng

`std::function` chưa gán mà gọi sẽ ném `std::bad_function_call`. Kiểm tra ngay trong constructor, hoặc cho một chiến lược mặc định.

### Lỗi 2: object State tự hủy mình

```cpp bad
void Opening::tick(Door& d) {
    d.setState(std::make_unique<Open>());         // hủy chính *this
    counter_ = 0;                                 // use-after-free
}
```

Trong State kiểu class, đổi trạng thái có thể hủy chính object đang chạy. Để hàm **trả về** trạng thái mới và cho `Door` gán sau khi hàm kết thúc.

### Lỗi 3: nhánh auto nuốt kiểu mới

`[](const auto&) {}` trong `visit` làm mất lợi ích lớn nhất của `variant`: thêm kiểu mới mà compiler không nhắc. Chỉ dùng khi "các kiểu còn lại giống nhau" là chủ ý.

### Lỗi 4: gọi bước ảo trong constructor

Template Method đặt trong constructor của class cha: lúc đó phần class con chưa có, nên gọi về bản của class cha, hoặc crash nếu là thuần ảo.

### Lỗi 5: variant mất giá trị

Nếu gán giá trị mới mà constructor ném exception, `variant` có thể rơi vào `valueless_by_exception`, và `visit` sẽ ném `bad_variant_access`. Hiếm gặp, nhưng interviewer senior hay hỏi.

## 3. So sánh

| | Strategy | State |
|---|---|---|
| Ai đổi | nơi gọi, từ bên ngoài | object tự đổi khi có sự kiện |
| Các lựa chọn biết nhau | không | có, vì phải chuyển sang nhau |
| Đổi thường xuyên | thường một lần lúc tạo | liên tục |

| | Hàm ảo | `variant` và `visit` | Visitor cổ điển |
|---|---|---|---|
| Thêm kiểu | dễ | sửa mọi `visit` (compiler nhắc) | sửa mọi visitor |
| Thêm phép toán | sửa mọi class | dễ | dễ |
| Dữ liệu | thường trên heap | nằm liền trong object | thường trên heap |
| Kích thước | mỗi object vừa đủ | bằng kiểu lớn nhất cộng chỉ số | mỗi object vừa đủ |

| | `enum` và `switch` | `variant` | Class cho mỗi trạng thái |
|---|---|---|---|
| Dữ liệu riêng từng trạng thái | để chung, dễ lẫn | tách riêng | tách riêng |
| Nhìn thấy toàn bộ luồng | dễ nhất | dễ | rải ở nhiều file |
| Hợp với | dưới khoảng 5 trạng thái đơn giản | trạng thái có dữ liệu | mỗi trạng thái nhiều hành vi |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
