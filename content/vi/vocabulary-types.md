# optional, variant, expected và tuple
@hook Hàm trả về -1 khi không tìm thấy, và một ngày nào đó -1 là giá trị hợp lệ. Nhóm kiểu này để **kiểu trả về nói lên sự thật**, nên compiler nhắc được người gọi.

## Tổng quan

Rất nhiều lỗi đến từ việc nhét hai ý nghĩa vào một giá trị: `-1` vừa là số vừa là "không có", `nullptr` vừa là con trỏ vừa là "lỗi". Thư viện chuẩn có sẵn vài kiểu nhỏ, mỗi kiểu nói đúng một điều:

| Kiểu | Nói rằng | Từ bản |
|---|---|---|
| `std::optional<T>` | có một `T`, **hoặc không có gì** | 17 |
| `std::expected<T, E>` | có một `T`, **hoặc một lỗi** `E` | 23 |
| `std::variant<A, B>` | có **đúng một** trong các kiểu này | 17 |
| `std::tuple<A, B>` | có **tất cả** các thứ này | 11 |
| `std::any` | có một thứ, kiểu gì cũng được | 17 |

```map
std::optional :: Một giá trị có thể vắng mặt.
std::variant :: Đúng một trong vài kiểu cho trước.
std::expected :: Một giá trị, hoặc lý do vì sao không có.
pair, tuple và structured binding :: Gom vài giá trị, rồi tách ra có tên.
std::any :: Giữ được mọi kiểu, và vì vậy ít khi cần.
```

## 1. std::optional

### Là gì

`std::optional<T>` là một cái hộp: hoặc chứa một `T`, hoặc rỗng. Nó hợp với mọi câu hỏi mà "không có" là câu trả lời **bình thường**: tìm người theo tên, đọc một dòng cấu hình có thể không được ghi.

### Cách dùng

```cpp run good
#include <iostream>
#include <map>
#include <optional>
#include <string>

std::optional<int> ageOf(const std::map<std::string, int>& m, const std::string& name) {
    auto it = m.find(name);
    if (it == m.end()) return std::nullopt;              // rỗng
    return it->second;  // tự bọc lại thành optional
}

int main() {
    std::map<std::string, int> m{{"An", 20}, {"Baby", 0}};
    // *a chỉ dùng khi đã biết là có
    if (auto a = ageOf(m, "An")) std::cout << *a << "\n";
    std::cout << ageOf(m, "Chi").value_or(-1) << "\n";  // giá trị thay thế
    std::cout << ageOf(m, "Baby").has_value() << "\n";  // có, dù giá trị là 0
}
```
```output
20
-1
1
```

| Cách lấy | Khi rỗng thì |
|---|---|
| `*o`, `o->x` | **UB**, không kiểm tra gì |
| `o.value()` | ném `std::bad_optional_access` |
| `o.value_or(d)` | trả về `d` |

### Bên dưới

Giá trị nằm **ngay trong** optional, cạnh một `bool`. Không có cấp phát heap. Vì phải căn lề, `optional<int>` chiếm 8 byte và `optional<double>` chiếm 16 byte.

```diagram optional-variant
1. `optional<int>` rỗng: chỗ cho `int` đã có sẵn nhưng chưa có object nào trong đó. Cờ là 0.
2. Gán `o = 5`: tạo `int` ngay tại chỗ, cờ thành 1. Không đụng tới heap.
3. `variant<int, string>` cũng vậy, nhưng chỗ chứa rộng bằng kiểu **lớn nhất**, và cờ được thay bằng **chỉ số** kiểu đang giữ.
4. Gán một chuỗi: hủy `int` cũ, tạo `string` đúng chỗ đó, chỉ số thành 1.
```

### Khi nào dùng

Dùng khi người gọi chỉ cần biết **có hay không**. Cần biết **vì sao không có** thì dùng `std::expected` hoặc exception.

### Lỗi hay gặp

**`if (o)` hỏi "có giá trị không", không hỏi "giá trị có đúng không".** Với `std::optional<bool> debug = false;` thì `if (debug)` là **đúng**. Viết `if (debug.value_or(false))`.

**`value_or` luôn tính vế trong ngoặc.** `o.value_or(loadFromDisk())` đọc đĩa kể cả khi `o` đã có giá trị.

**`std::optional<Big>` làm tham số.** Người gọi có sẵn `Big` sẽ phải sao chép nó vào optional. Tham số có thể vắng mặt thì dùng `const Big*`.

## 2. std::variant

### Là gì

`std::variant<int, std::string>` giữ một `int` **hoặc** một `std::string`, và luôn biết mình đang giữ cái nào. Nó là `union` an toàn: tự gọi constructor và destructor đúng kiểu, và không cho đọc nhầm.

### Cách dùng

Cách lấy giá trị tốt nhất là `std::visit`, vì compiler bắt bạn xử lý **mọi** kiểu. Mẹo `Overloaded` dưới đây ghép nhiều lambda thành một object, nên nhớ thuộc:

```cpp run
#include <iostream>
#include <string>
#include <variant>
#include <vector>

// kế thừa mọi lambda, dùng chung một tên
template <class... F> struct Overloaded : F... { using F::operator()...; };

// monostate: "chưa có gì"
using Json = std::variant<std::monostate, bool, double, std::string>;

std::string show(const Json& j) {
    return std::visit(Overloaded{
        [](std::monostate)       { return std::string("null"); },
        [](bool b)               { return std::string(b ? "true" : "false"); },
        [](double d)             { return std::to_string(static_cast<int>(d)); },
        [](const std::string& s) { return "\"" + s + "\""; },
    }, j);
}

int main() {
    for (const Json& j : std::vector<Json>{{}, true, 42.0, std::string("hi")}) std::cout << show(j) << " ";
    std::cout << "\n";
}
```
```output
null true 42 "hi" 
```

Chỉ quan tâm một kiểu thì dùng `std::get_if`: `if (auto* s = std::get_if<std::string>(&j)) ...`.

### Bên dưới

`std::visit` đọc chỉ số rồi nhảy tới đúng hàm, giống `switch`. Compiler thấy hết các nhánh nên thường nhúng được, còn hàm ảo thì khó hơn.

### Khi nào dùng

Tập kiểu **cố định và ít**: các loại sự kiện, các loại token, trạng thái của một máy trạng thái. Nếu người khác cần **thêm kiểu mới** từ bên ngoài thì dùng [hàm ảo](#/vi/l/static-dynamic-poly).

### Lỗi hay gặp

**`std::get<int>(v)` khi đang giữ chuỗi** thì ném `std::bad_variant_access`.

**`valueless_by_exception`.** Khi đổi kiểu, variant phải hủy giá trị cũ trước. Nếu constructor của giá trị mới ném exception thì variant không còn gì bên trong. Rất hiếm, nhưng người phỏng vấn hay hỏi.

**Hai kiểu giống nhau.** `variant<int, int>` hợp lệ nhưng `std::get<int>` thì không biết chọn cái nào. Dùng chỉ số, hoặc tốt hơn là tạo hai struct có tên.

## 3. std::expected

### Là gì

`std::expected<T, E>` (C++23) chứa kết quả `T` khi thành công, hoặc lỗi `E` khi thất bại. Khác với exception, lỗi hiện **ngay trong kiểu trả về** và đi theo đường trả về bình thường.

### Cách dùng

Đoạn này cần `-std=c++23`, tôi đã chạy với GCC 14:

```cpp good
#include <expected>
#include <print>
#include <string>

enum class Err { Empty, NotNumber };

std::expected<int, Err> toInt(const std::string& s) {
    if (s.empty()) return std::unexpected(Err::Empty);  // nói rõ lý do
    int v = 0;
    for (char c : s) {
        if (c < '0' || c > '9') return std::unexpected(Err::NotNumber);
        v = v * 10 + (c - '0');
    }
    return v;
}
std::expected<int, Err> half(int x) { return x / 2; }

int main() {
    auto r = toInt("84")
                 .and_then(half)  // chỉ chạy khi bước trước thành công
                 // đổi giá trị bên trong
                 .transform([](int x) { return x + 1; });
    // 43 true
    std::println("{} {}", r.value(), toInt("8x").error() == Err::NotNumber);
}
```

Chuỗi `and_then` dừng ở lỗi **đầu tiên** và mang lỗi đó tới cuối, nên không cần `if` sau từng bước. `std::optional` ở C++23 cũng có `and_then`, `transform` và `or_else`.

### Bên dưới

Bên trong là một `union` của `T` và `E` cộng một cờ. Báo lỗi chỉ là trả về một object, nên tốn vài nano giây, trong khi ném exception tốn cỡ micro giây vì phải tìm nơi bắt và dọn stack.

### Khi nào dùng

Lỗi là chuyện **thường gặp** và người gọi xử lý được ngay: phân tích dữ liệu người dùng nhập, đọc gói tin. Dự án dùng C++17 hoặc C++20 có thể lấy thư viện `tl::expected`, cách dùng gần như y hệt.

### Lỗi hay gặp

**Quên kiểm tra.** `*r` khi đang giữ lỗi là UB, giống optional. Đánh dấu hàm bằng `[[nodiscard]]` để không ai bỏ qua kết quả.

## 4. pair, tuple và structured binding

### Là gì

`std::pair<A, B>` gom hai giá trị, `std::tuple<A, B, C>` gom bao nhiêu cũng được. **Structured binding** (C++17) tách chúng ra thành các tên riêng, và cũng dùng được với struct thường và mảng.

### Cách dùng

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <tuple>
#include <utility>

struct MinMax { int min, max; };  // có tên thì tốt hơn pair<int, int>
MinMax range(int a, int b) { return a < b ? MinMax{a, b} : MinMax{b, a}; }

int main() {
    auto [lo, hi] = range(9, 4);  // hoạt động với struct thường
    std::cout << lo << hi << "\n";

    std::map<std::string, int> m;
    if (auto [it, added] = m.insert({"An", 1}); added) std::cout << it->first << " added\n";

    std::pair<int, int> p{1, 2};
    auto [a, b] = p;      a = 100;  // a là phần của một bản sao
    auto& [c, d] = p;     c = 7;  // c chính là p.first
    std::cout << p.first << " " << (std::tie(a, b) == std::make_tuple(100, 2)) << d << "\n";
}
```
```output
49
An added
7 12
```

### Bên dưới

`auto [a, b] = p;` tạo **một object ẩn** là bản sao của `p`; `a` và `b` là tên của hai thành viên trong object đó. Dấu `&` quyết định object ẩn là bản sao hay tham chiếu, không phải từng tên.

### Khi nào dùng

Dùng `pair` và `tuple` trong code template hoặc phạm vi rất nhỏ. Hàm mà người khác gọi thì trả về **struct có tên trường**: `result.max` rõ hơn `result.second` rất nhiều.

### Lỗi hay gặp

**`std::get<1>(t)` rải khắp nơi.** Đổi thứ tự một phần tử là sai hết mà compiler có thể không báo, nếu hai kiểu giống nhau.

## 5. std::any

### Là gì

`std::any` giữ một giá trị kiểu bất kỳ. Muốn lấy ra phải nói đúng kiểu: `std::any_cast<int>(a)`. Sai kiểu thì ném `std::bad_any_cast`.

### Cách dùng

```cpp run
#include <any>
#include <iostream>
#include <string>

int main() {
    std::any a = 5;
    a = std::string("hello");  // đổi kiểu thoải mái
    if (auto* s = std::any_cast<std::string>(&a)) std::cout << *s << "\n";
    // hỏi bằng con trỏ thì không ném
    std::cout << (std::any_cast<int>(&a) == nullptr) << "\n";
}
```
```output
hello
1
```

### Khi nào dùng

Hai chỗ hợp lý: một khung chương trình cho người dùng gửi kèm dữ liệu riêng mà khung không cần hiểu, và hệ thống plugin. Nó an toàn hơn `void*` vì nhớ kiểu và tự hủy. Nếu bạn liệt kê được các kiểu có thể có thì `variant` luôn tốt hơn.

### Lỗi hay gặp

**`std::any a = "hi";`** giữ `const char*`, không phải `std::string`. `any_cast<std::string>` sẽ ném.

## 6. Kết hợp và so sánh

**Chọn cách báo lỗi.** Đây là câu hỏi thiết kế rất hay gặp:

| | Dùng khi | Lúc bình thường tốn | Dễ bị bỏ quên? |
|---|---|---|---|
| exception | lỗi hiếm, nơi xử lý ở xa | gần như 0 | không: không bắt thì chương trình dừng |
| `expected<T, E>` | lỗi thường gặp, nơi gọi xử lý ngay | một lần `if` | khó, nhất là khi có `[[nodiscard]]` |
| `optional<T>` | "không có" không phải là lỗi | một lần `if` | khó |
| mã lỗi | giao diện C, dự án tắt exception | một lần `if` | **rất dễ** |
| `assert` | lỗi của lập trình viên, không phải của dữ liệu | 0 ở bản release | không |

Quan trọng nhất là **cả dự án thống nhất một quy tắc**. Trộn ba cách trong một thư viện còn tệ hơn chọn cách không tối ưu.

**Chọn kiểu trong ba câu hỏi:** Cần tất cả các giá trị cùng lúc? `struct` (hoặc `tuple`). Chỉ một trong vài kiểu? `variant`. Có thể không có? `optional`, và nếu cần lý do thì `expected`.

## 7. Câu hỏi phỏng vấn

### [vo-optional] [fresher] std::optional dùng để làm gì? So với trả về -1 hay nullptr thì tốt hơn ở đâu?
@short
optional diễn tả một giá trị có thể không có, ví dụ kết quả tìm kiếm. Trả về -1 thì phải nhớ quy ước, và sẽ sai khi -1 là giá trị hợp lệ. Trả về con trỏ thì không rõ ai phải giải phóng. Với optional, kiểu trả về nói rõ là có thể rỗng, và giá trị nằm ngay bên trong nên không tốn cấp phát heap.
@detail
Dùng `if (auto r = find(x))` rồi `*r`, hoặc `value_or(mặc định)`. `value()` thì ném exception khi rỗng.
@follow optional<bool> có gì cần để ý? :: if (o) hỏi có giá trị hay không, không hỏi giá trị đúng hay sai. Phải viết o.value_or(false) hoặc o == true.
@trap Dùng *o mà không kiểm tra. Đó là UB, không ném exception.
@key
- có hoặc không có giá trị
- rõ ràng ngay ở kiểu trả về
- không cấp phát heap

### [vo-pair] [fresher] Khi nào dùng pair, tuple, khi nào dùng struct?
@short
Em dùng struct khi các giá trị có ý nghĩa riêng, vì result.max dễ đọc hơn result.second. pair và tuple hợp với code template, hoặc chỗ rất nhỏ như chèn vào map và so sánh nhiều trường bằng std::tie. Hàm mà người khác gọi thì em trả về struct.
@detail
Từ C++17, structured binding dùng được với cả struct, nên lý do "tuple dễ tách ra hơn" không còn nữa.
@follow Hàm muốn trả về hai giá trị thì có mấy cách? :: Struct, pair hoặc tuple, hoặc tham số tham chiếu. Em chọn struct, vì tham số tham chiếu khó đọc ở chỗ gọi và phải khai báo biến trước.
@trap Trả về tuple năm phần tử rồi dùng get<3>.
@key
- struct có tên trường
- tuple cho template, std::tie

### [vo-binding] [junior] auto [a, b] = p; thì a, b là bản sao hay tham chiếu?
@short
Compiler tạo một object ẩn sao chép từ p, còn a và b là tên của hai phần bên trong object ẩn đó. Vì vậy sửa a không đổi p. Muốn sửa p thì viết auto&, muốn chỉ đọc mà không sao chép thì viết const auto&.
@detail
Dùng được với `pair`, `tuple`, mảng, và struct có mọi thành viên `public`. Số tên phải đúng bằng số thành viên.
@follow Duyệt map bằng for (auto [k, v] : m) có vấn đề gì? :: Mỗi vòng sao chép cả key lẫn value. Với chuỗi thì tốn. Dùng const auto& [k, v].
@trap Nói a và b là hai biến độc lập được khai báo riêng.
@key
- một object ẩn
- auto là bản sao
- auto& để sửa

### [vo-union] [junior] std::variant khác union ở điểm nào?
@short
Cả hai đều dùng chung một chỗ cho nhiều kiểu. Nhưng union không nhớ đang giữ kiểu nào, đọc sai là UB, và với kiểu như string thì mình phải tự gọi constructor và destructor. variant giữ thêm chỉ số, nên lấy sai kiểu sẽ ném exception, và nó tự hủy đúng kiểu. Cái giá là thêm vài byte cho chỉ số.
@detail
`variant<int, double>` chiếm 16 byte: 8 cho `double`, 1 cho chỉ số, 7 byte đệm.
@follow Variant rỗng thì biểu diễn thế nào? :: Thêm std::monostate làm kiểu đầu tiên. Variant khởi tạo mặc định sẽ giữ nó.
@trap Nói variant cấp phát bộ nhớ trên heap.
@key
- nhớ kiểu đang giữ
- tự gọi constructor, destructor
- sai kiểu thì ném

### [vo-visit] [middle] Có những cách nào để lấy giá trị trong variant? Bạn chọn cách nào?
@short
Có std::get theo kiểu hoặc chỉ số, ném exception nếu sai. Có std::get_if trả về con trỏ, null nếu sai. Và std::visit gọi đúng hàm theo kiểu đang giữ. Em ưu tiên visit với nhiều lambda ghép lại, vì khi thêm một kiểu mới vào variant, compiler báo lỗi ở mọi chỗ chưa xử lý kiểu đó.
@detail
`template <class... F> struct Overloaded : F... { using F::operator()...; };` Trước C++20 cần thêm một dòng deduction guide.
@follow Nếu trong visit có một lambda nhận const auto& thì sao? :: Nó nhận mọi kiểu còn lại, nên thêm kiểu mới sẽ không bị báo lỗi nữa. Tiện nhưng mất lợi ích lớn nhất của visit.
@trap Viết chuỗi if (holds_alternative...) dài. Thêm kiểu mới là dễ sót.
@key
- get, get_if, visit
- visit bắt xử lý đủ kiểu
- mẹo Overloaded

### [vo-expected] [middle] So sánh std::expected với exception.
@short
Exception tách code xử lý lỗi ra khỏi luồng chính và gần như không tốn gì khi không có lỗi, nhưng ném thì chậm và nhìn khai báo hàm không biết nó ném gì. expected đưa lỗi vào kiểu trả về, nên thấy rõ, chi phí ổn định, dùng được cả khi dự án tắt exception. Đổi lại người gọi phải xử lý ở từng bước, dù and_then giúp nối lại. Em dùng expected cho lỗi thường gặp như dữ liệu nhập sai, còn exception cho lỗi hiếm mà nơi gọi không xử lý được.
@detail
Constructor không có giá trị trả về nên không dùng `expected` trực tiếp được. Cách thường dùng: constructor `private` và một hàm `static expected<T, E> create(...)`.
@follow Dự án đang ở C++17 thì làm sao? :: Dùng thư viện tl::expected, cú pháp gần như giống hệt, sau này đổi sang std rất dễ.
@trap Nói exception luôn chậm nên không bao giờ dùng.
@key
- lỗi trong kiểu trả về
- chi phí ổn định
- lỗi thường gặp so với lỗi hiếm

### [vo-any] [middle] std::any, std::variant và void* khác nhau thế nào?
@short
void* chỉ là địa chỉ: không biết kiểu, không biết cách hủy, ép sai là UB. any giữ hẳn giá trị, nhớ kiểu và tự hủy, lấy sai kiểu thì ném exception, nhưng có thể cấp phát heap. variant chỉ cho phép vài kiểu biết trước, không cấp phát, và compiler kiểm tra đã xử lý đủ kiểu chưa. Em luôn thử variant trước.
@detail
`any` để giá trị nhỏ ngay bên trong nó (thường tới 8 byte), lớn hơn thì mới lên heap. Kỹ thuật bên dưới là [type erasure](#/vi/l/cpp-idioms).
@follow Bạn đã dùng any ở đâu trong thực tế? :: Nếu chưa dùng thì cứ nói thật, và nêu chỗ hợp lý: dữ liệu riêng mà người dùng gửi kèm qua một thư viện sự kiện.
@trap Dùng any vì lười liệt kê kiểu.
@key
- void* không biết kiểu
- any nhớ kiểu, có thể dùng heap
- variant: tập kiểu cố định

### [vo-inside] [senior] Tự cài đặt std::optional thì cần lo những gì? sizeof(optional<int>) là bao nhiêu?
@short
Cần một vùng nhớ đủ lớn và đúng căn lề cho T nhưng chưa tạo object, thường là union, cộng một bool. Có giá trị thì tạo object tại chỗ bằng placement new, xóa thì gọi destructor. Copy, move và gán phải xét bốn trường hợp có và không có ở hai bên. sizeof(optional<int>) là 8, vì 4 byte cho int, 1 cho bool và 3 byte đệm.
@detail
Không được viết `T value; bool has;`, vì khi đó `T` luôn được tạo, kể cả lúc rỗng, và `T` buộc phải có constructor không tham số. Bản chuẩn còn giữ tính trivial: `optional<int>` copy được bằng `memcpy`.
@follow Nếu constructor của T ném exception trong lúc gán thì sao? :: Phải đặt cờ has sau khi tạo xong. Nếu ném giữa chừng thì optional vẫn ở trạng thái rỗng, hợp lệ, và không hủy một object chưa từng tồn tại.
@trap Dùng new T trên heap rồi gọi đó là optional.
@key
- vùng nhớ thô, đúng căn lề
- placement new, gọi destructor
- cờ bool, padding
- đặt cờ sau khi tạo xong

### [vo-errors] [senior] Bạn thiết kế một thư viện dùng chung. Báo lỗi bằng cách nào?
@short
Em phân loại trước. Lỗi của lập trình viên, như gọi sai điều kiện, thì dùng assert. Lỗi bình thường của dữ liệu thì trả về expected có enum lỗi và thông tin đi kèm. Lỗi hiếm như hết bộ nhớ thì để exception. Em viết quy tắc đó vào tài liệu và áp dụng cho cả thư viện. Nếu thư viện phải dùng được từ C hoặc từ dự án tắt exception thì giao diện ngoài cùng chỉ trả mã lỗi.
@detail
Lỗi cần mang đủ ngữ cảnh để sửa được: file nào, dòng nào, mong đợi gì. Một `enum` trần thường không đủ, nên dùng `struct Error { Code code; std::string where; };`.
@follow Người dùng cứ quên kiểm tra mã lỗi thì sao? :: Thêm [[nodiscard]] để compiler cảnh báo, và chọn kiểu mà không kiểm tra thì không lấy được giá trị, như expected.
@trap Bắt mọi exception rồi chỉ ghi log và chạy tiếp.
@key
- phân loại lỗi
- một quy tắc cho cả thư viện
- mang theo ngữ cảnh
- [[nodiscard]]

## 8. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. `optional`: có hoặc không. `expected`: có, hoặc lý do. `variant`: một trong vài kiểu.
2. `*o` khi rỗng là UB, `value()` thì ném, `value_or` thì thay thế.
3. Không kiểu nào trong ba kiểu đó tự cấp phát heap.
4. `std::visit` để compiler nhắc khi thiếu một kiểu.
5. Trả về nhiều giá trị: struct có tên trường.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| vocabulary type | vâu-KÉ-biu-le-ri thai-p | std::optional is a vocabulary type for a value that may be missing. |
| alternative | on-TƠ-nờ-tiv | The variant currently holds its second alternative. |
| structured binding | s-TRẮC-chờ-đ BAI-n-đinh | I use structured bindings to unpack the pair. |
| fallback value | FO(l)-béc VÉ-liu | value_or returns the fallback value when it is empty. |
| error handling | E-rờ HÉN-đ-linh | We agreed on one error handling strategy. |

**Đọc thêm:** [std::optional](https://en.cppreference.com/w/cpp/utility/optional) · [std::variant](https://en.cppreference.com/w/cpp/utility/variant) · [std::expected](https://en.cppreference.com/w/cpp/utility/expected) · [Structured binding](https://en.cppreference.com/w/cpp/language/structured_binding)
