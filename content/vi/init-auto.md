# Khởi tạo, auto và suy luận kiểu
@hook `vector<int> a(5, 1)` và `vector<int> a{5, 1}` cho hai kết quả khác hẳn. Người phỏng vấn thích phần này vì ai cũng viết hằng ngày, nhưng ít người giải thích được.

## Tổng quan

Tạo một biến gồm hai câu hỏi: **giá trị đầu tiên là gì**, và **kiểu của nó là gì**. C++ có nhiều cách viết cho câu thứ nhất, và `auto` để khỏi phải viết câu thứ hai.

Phần này nhỏ nhưng gây nhiều lỗi thật: biến chưa khởi tạo chạy đúng ở máy bạn và sai ở máy khách, `auto` lặng lẽ tạo bản sao, một cặp ngoặc thừa biến biến thành hàm.

```map
Các cách khởi tạo :: int x; khác int x{}; ở đâu.
Ngoặc nhọn :: Cấm mất dữ liệu, và luật ưu tiên initializer_list.
Aggregate :: struct chỉ có dữ liệu, và cách khởi tạo theo tên của C++20.
auto :: Compiler tự điền kiểu, nhưng bỏ const và &.
decltype :: Hỏi kiểu chính xác của một biểu thức, giữ nguyên & và const.
```

## 1. Các cách khởi tạo

### Là gì

| Cách viết | Tên gọi | `int` | Class có constructor |
|---|---|---|---|
| `T x;` | default | **giá trị rác** (biến cục bộ) | gọi constructor không tham số |
| `T x{};` | value | `0` | gọi constructor không tham số |
| `T x(a);` | direct | `a` | gọi constructor hợp nhất |
| `T x = a;` | copy | `a` | chỉ dùng constructor **không** `explicit` |
| `T x{a};` | list | `a`, cấm làm mất dữ liệu | ưu tiên constructor nhận `initializer_list` |

`T x = a;` tuy có dấu `=` nhưng **không phải phép gán**. Object chưa tồn tại thì không có gì để gán: đây vẫn là gọi constructor.

### Cách dùng

```cpp run good
#include <iostream>
#include <string>

// giá trị mặc định viết ngay tại chỗ khai báo
struct Point { int x{}; int y{}; };

int counter;  // biến toàn cục: luôn được đặt về 0 trước khi main chạy

int main() {
    int a{};                              // 0
    Point p;                              // x và y đều là 0 nhờ {} ở trên
    std::string s;                        // chuỗi rỗng, không phải rác
    int* q{};                             // nullptr
    std::cout << a << p.x << p.y << counter << s.size() << (q == nullptr) << "\n";
}
```
```output
000001
```

### Bên dưới

`int x;` trong hàm chỉ **dành chỗ** 4 byte trên stack, không ghi gì vào đó. Bạn sẽ đọc được thứ mà hàm chạy trước để lại. Biến toàn cục và `static` thì khác: chúng nằm trong vùng bss, được hệ điều hành cho sẵn toàn số 0.

Đọc một biến rác là **UB**, nên compiler được phép làm điều lạ, không chỉ là "ra số bất kỳ". (C++26 giảm nhẹ: vẫn là lỗi, nhưng không còn là UB.)

### Lỗi hay gặp

**Constructor quên một thành viên.** Class có constructor tự viết thì `T x{}` không tự đặt mọi thứ về 0 nữa. Viết giá trị mặc định ngay tại thành viên, như `Point` ở trên, thì constructor nào cũng đúng.

**Tin rằng "chạy thử thấy 0 là được".** Stack mới thường toàn số 0, nên lỗi chỉ lộ ra khi hàm được gọi lần thứ hai, hoặc ở bản tối ưu. `-Wall -Wuninitialized` và MemorySanitizer giúp bắt sớm.

## 2. Ngoặc nhọn

### Là gì

Khởi tạo bằng `{}` có từ C++11, dùng được ở mọi nơi. Nó có hai điểm riêng:

- **Cấm narrowing**: `int x{3.7};` và `char c{300};` là lỗi biên dịch. Với `=` hay `( )` thì số bị cắt mà không ai báo.
- **Ưu tiên `std::initializer_list`**: class có constructor nhận danh sách thì `{}` luôn chọn nó, nếu các phần tử đổi kiểu được.

### Cách dùng

```cpp run
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<int> a(5, 1);             // 5 phần tử, mỗi phần tử là 1
    std::vector<int> b{5, 1};             // 2 phần tử: 5 và 1
    std::string s(3, 'a');                // "aaa"
    std::string t{3, 'a'};                // ký tự có mã 3, rồi 'a'
    std::cout << a.size() << b.size() << s.size() << t.size() << "\n";

    double price = 9.99;
    int cut = price;                      // mất phần lẻ, không có lỗi
    // int no{price};                     // không biên dịch được
    int yes{static_cast<int>(price)};     // nói rõ là cố ý
    std::cout << cut << yes << "\n";
}
```
```output
5232
99
```

**Khai báo nhầm thành hàm** (most vexing parse). Cái gì **có thể** hiểu là khai báo hàm thì C++ sẽ hiểu là khai báo hàm:

```cpp bad
struct Timer { Timer() {} void stop() {} };

int main() {
    Timer t();        // hàm tên t, không tham số, trả về Timer
    t.stop();         // lỗi: t không phải object
}
```

Viết `Timer t;` hoặc `Timer t{};` là hết.

### Bên dưới

`std::initializer_list` là một mảng tạm **chỉ đọc** do compiler tạo, và class chép từ đó ra. Vì vậy `std::vector<std::unique_ptr<int>> v{std::move(p)};` không biên dịch được: không ai được move khỏi mảng chỉ đọc.

### Khi nào dùng

Thói quen an toàn:

- `=` cho giá trị đơn giản: `int n = 5;`, `auto it = m.find(k);`.
- `{}` cho object, cho danh sách phần tử, và khi muốn compiler chặn mất dữ liệu.
- `( )` cho `vector` và `string` khi bạn muốn nói **kích thước**.

### Lỗi hay gặp

**Trong template, `T x{a, b}` và `T x(a, b)` khác nhau tùy `T`.** `std::make_unique` và `emplace_back` dùng `( )`, nên `make_unique<vector<int>>(5, 1)` tạo 5 phần tử.

## 3. Aggregate

### Là gì

**Aggregate** là mảng, hoặc class không có constructor tự viết, không có dữ liệu `private`, không có hàm ảo. Nó được khởi tạo thẳng bằng danh sách giá trị, theo thứ tự khai báo.

C++20 cho gọi tên từng trường: **designated initializers**.

### Cách dùng

```cpp run good
#include <iostream>
#include <string>

struct ServerConfig {
    std::string host = "localhost";
    int  port = 8080;
    int  threads = 4;
    bool tls = false;
};

void start(const ServerConfig& c) {
    std::cout << c.host << ":" << c.port << " " << c.threads << " " << c.tls << "\n";
}

int main() {
    start({});                                 // toàn giá trị mặc định
    start({.port = 443, .tls = true});         // chỉ nói những gì khác mặc định
}
```
```output
localhost:8080 4 0
localhost:443 4 1
```

So với `start("localhost", 443, 4, true)`, người đọc biết ngay `443` và `true` là gì.

### Khi nào dùng

Dùng cho hàm có nhiều tùy chọn, thay cho danh sách dài các tham số `bool`. Khi object có **điều kiện phải luôn đúng** (ví dụ port từ 1 tới 65535) thì viết class có constructor kiểm tra.

### Lỗi hay gặp

**Viết sai thứ tự.** C++ bắt các trường theo đúng thứ tự khai báo: `{.tls = true, .port = 443}` không biên dịch được. C thì cho tùy ý.

**Thêm constructor vào struct.** Nó hết là aggregate, và mọi chỗ khởi tạo theo tên đều hỏng.

## 4. auto

### Là gì

`auto` bảo compiler lấy kiểu từ giá trị ở vế phải. Kiểu vẫn **cố định từ lúc biên dịch**, không giống Python hay JavaScript.

Quy tắc quan trọng nhất: `auto` viết một mình luôn tạo **object mới**, nên nó bỏ `&` và bỏ `const` ngoài cùng.

```diagram auto-deduce
1. `r` là tham chiếu `const` tới `x`: không có bộ nhớ riêng, chỉ được đọc.
2. `auto a = r;` cho `int a`. Đây là bản sao: sửa `a` không đụng tới `x`.
3. `auto& b = r;` cho `const int& b`. Vẫn là `x`, và `const` được giữ lại.
```

### Cách dùng

| Viết | Nghĩa | Dùng khi |
|---|---|---|
| `auto x = f();` | bản sao riêng, sửa được | giá trị nhỏ, hoặc cần giữ riêng |
| `const auto& x = f();` | chỉ đọc, không sao chép | duyệt phần tử lớn |
| `auto& x = v[0];` | tên khác của phần tử, sửa được | cần sửa tại chỗ |
| `auto&& x` | nhận mọi thứ | code template chung |

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> v{"a", "b"};
    for (auto s : v) s += "!";  // sửa trên bản sao: v không đổi
    std::cout << v[0];
    for (auto& s : v) s += "!";                      // sửa đúng phần tử
    std::cout << v[0] << "\n";

    std::map<std::string, int> age{{"An", 20}, {"Binh", 25}};
    // structured binding: đặt tên cho từng phần
    for (const auto& [name, years] : age)
        std::cout << name << years << " ";
    std::cout << "\n";
}
```
```output
aa!
An20 Binh25 
```

### Bên dưới

`auto` suy luận giống hệt cách template suy ra `T` từ tham số. Không có chi phí nào lúc chạy: mã máy của `auto n = 5;` và `int n = 5;` là một.

### Khi nào dùng

Nên dùng khi kiểu quá dài (`iterator`, lambda), khi kiểu đã rõ ở vế phải (`auto p = std::make_unique<Car>();`), và trong vòng lặp. Không nên khi người đọc phải đoán: `auto result = process(data);` không cho biết gì.

### Lỗi hay gặp

**`auto` với object đại diện (proxy).** `std::vector<bool>` trả về một object giả làm `bool`, còn trỏ vào vector:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<bool> on{true, false};
    auto first = on[0];                    // không phải bool: nó vẫn nối với on
    bool copy = on[0];                     // đây mới là bản sao
    on[0] = false;
    std::cout << first << copy << "\n";
}
```
```output
01
```

**`auto s = "hi";`** cho `const char*`, không phải `std::string`. Còn `auto x = {1};` cho `std::initializer_list<int>`.

**`auto n = v.size() - 1;`** với vector rỗng: `n` là số không dấu, nên ra một số khổng lồ.

## 5. decltype

### Là gì

`decltype(e)` cho kiểu của `e` mà **không tính** `e`. Khác với `auto`, nó giữ nguyên `const` và `&`.

- `decltype(x)` với `x` là tên biến: đúng kiểu đã khai báo.
- `decltype((x))`, có thêm ngoặc: `x` thành biểu thức, và kết quả là `T&`.

### Cách dùng

`decltype(auto)` dùng cho hàm **chuyển tiếp** kết quả của hàm khác mà không làm mất `&`:

```cpp run
#include <iostream>
#include <type_traits>
#include <vector>

std::vector<int> data{1, 2, 3};
int& at(int i) { return data[i]; }

auto           viaAuto(int i) { return at(i); }      // trả về int: bản sao
decltype(auto) viaDecl(int i) { return at(i); }      // trả về int&, giống hệt at

int main() {
    viaDecl(0) = 9;                                  // sửa được phần tử thật
    // viaAuto(0) = 9;  // không biên dịch được: chỉ là giá trị tạm
    int x = 0;
    std::cout << data[0] << " "
              << std::is_same_v<decltype(x), int> << std::is_same_v<decltype((x)), int&>
              << std::is_same_v<decltype(viaAuto(0)), int> << "\n";
}
```
```output
9 111
```

### Khi nào dùng

Bạn viết thư viện hoặc hàm bọc (đo thời gian, ghi log, thử lại) thì cần. Code ứng dụng bình thường hiếm khi cần tới.

### Lỗi hay gặp

**`return (x);` trong hàm `decltype(auto)`.** Cặp ngoặc thừa biến kết quả thành `int&` tới biến cục bộ sắp bị hủy: tham chiếu treo.

## 6. Kết hợp và so sánh

**Nhìn code, đoán kiểu.** Với `const std::string name = "An";` và `std::vector<int> v;`:

| Code | Kiểu |
|---|---|
| `auto a = name;` | `std::string` (bản sao, sửa được) |
| `auto& b = name;` | `const std::string&` |
| `auto c = &name;` | `const std::string*` (`const` ở trong được giữ) |
| `auto d = v.begin();` | `std::vector<int>::iterator` |
| `auto e = v[0];` | `int` |
| `auto f = 1 / 2.0;` | `double` |
| `decltype(v[0])` | `int&` |

`const` ở **trong** (thứ con trỏ trỏ tới) luôn được giữ. `const` ở **ngoài cùng** (chính biến đó) mới bị bỏ, vì bản sao mới là của bạn.

**Thứ tự khởi tạo của một object:** lớp cha, rồi các thành viên **theo thứ tự khai báo**, rồi thân constructor. Giá trị viết tại thành viên chỉ dùng khi constructor không nói gì về thành viên đó. Chi tiết ở bài [Class và 4 tính chất OOP](#/vi/l/classes-oop).

## 7. Câu hỏi phỏng vấn

### [in-forms] [fresher] int x; và int x{}; khác nhau thế nào?
@short
Với biến cục bộ, int x; không gán gì cả, nên x chứa giá trị rác và đọc nó là UB. int x{}; đặt x bằng 0. Biến toàn cục và biến static thì luôn được đặt về 0. Với class như std::string thì hai cách giống nhau vì đều gọi constructor không tham số.
@detail
Struct không có constructor cũng theo quy tắc này: `Point p;` để rác trong `x` và `y`, `Point p{};` đặt cả hai về 0. Tốt nhất là viết `int x{};` ngay trong struct.
@follow Vì sao C++ không tự đặt về 0 luôn? :: Để không tốn công khi giá trị sắp bị ghi đè, ví dụ một buffer lớn chuẩn bị nhận dữ liệu. Nguyên tắc là không trả cho thứ mình không dùng.
@trap Nói int x; luôn bằng 0.
@key
- biến cục bộ: rác, đọc là UB
- {} đặt về 0
- toàn cục và static luôn là 0

### [in-auto] [fresher] auto trong C++ là gì? Có làm chương trình chậm hay thành kiểu động không?
@short
auto để compiler tự suy ra kiểu từ giá trị khởi tạo. Kiểu được xác định lúc biên dịch và không đổi nữa, nên không chậm và không phải kiểu động. Em dùng nó khi kiểu dài như iterator, hoặc khi vế phải đã nói rõ kiểu. Cần nhớ auto tạo bản sao và bỏ tham chiếu, muốn giữ thì viết auto& hoặc const auto&.
@detail
Lợi ích phụ: `auto` bắt buộc phải có giá trị khởi tạo, nên không thể có biến rác.
@follow auto x = 5; rồi x = "a"; được không? :: Không. x là int mãi mãi, dòng thứ hai không biên dịch được.
@trap Nói auto giống var của JavaScript.
@key
- suy ra lúc biên dịch
- không có chi phí
- bỏ & và const ngoài cùng

### [in-braces] [junior] Khởi tạo bằng ngoặc nhọn có lợi gì? Khi nào không nên dùng?
@short
Ngoặc nhọn cấm narrowing, nên int x{3.7} là lỗi biên dịch thay vì mất phần lẻ. Nó cũng không bị hiểu nhầm thành khai báo hàm, và ngoặc rỗng thì đặt về 0. Em tránh nó khi muốn nói kích thước của vector hay string, vì ngoặc nhọn ưu tiên constructor nhận initializer_list.
@detail
Chuyển từ biến `int` sang `char` cũng là narrowing. Hằng số thì compiler tính được, nên `char c{65};` hợp lệ còn `char c{300};` thì không.
@follow Đổi từ int sang double có phải narrowing không? :: Có, nếu là biến, vì chuẩn coi đổi số nguyên sang số thực là có thể mất dữ liệu. Hằng số thì được nếu biểu diễn đúng.
@trap Nói hai cách hoàn toàn giống nhau.
@key
- cấm narrowing
- không nhầm với khai báo hàm
- ưu tiên initializer_list

### [in-vector] [junior] vector<int> a(5, 1) và vector<int> a{5, 1} khác nhau thế nào?
@short
Ngoặc tròn gọi constructor nhận số lượng và giá trị, nên có 5 phần tử đều bằng 1. Ngoặc nhọn là danh sách phần tử, nên có 2 phần tử là 5 và 1. Đó là do C++ ưu tiên constructor nhận initializer_list khi dùng ngoặc nhọn.
@detail
Nếu phần tử không đổi được từ `int` thì `{}` quay lại constructor thường: `std::vector<std::string> v{5};` tạo 5 chuỗi rỗng.
@follow vector<int> a{} gọi constructor nào? :: Constructor không tham số. Ngoặc rỗng không được coi là danh sách rỗng khi class có constructor mặc định.
@trap Nói cả hai đều có 5 phần tử.
@key
- ( ) là số lượng, giá trị
- { } là danh sách phần tử
- initializer_list

### [in-vexing] [middle] Widget w(); có gì sai?
@short
Nó không tạo object. C++ hiểu đây là khai báo một hàm tên w, không tham số, trả về Widget. Lỗi chỉ hiện ra khi em gọi w.run(). Cách sửa là bỏ ngoặc hoặc dùng ngoặc nhọn. Đây là most vexing parse.
@detail
Dạng khó thấy hơn: `std::vector<int> v(std::istream_iterator<int>(in), std::istream_iterator<int>());` cũng là khai báo hàm. Dùng `{}` cho tham số là hết.
@follow Trong một hàm thành viên có dòng std::unique_lock<std::mutex>(m); với m là mutex của class. Có gì sai? :: Dòng đó khai báo một biến mới tên m, che mất mutex thật, và không khóa gì cả. Nó vẫn biên dịch được nên rất nguy hiểm. Phải đặt tên: std::unique_lock<std::mutex> lk(m).
@trap Nói nó gọi constructor mặc định.
@key
- là khai báo hàm
- dùng Widget w; hoặc w{}
- most vexing parse

### [in-loop] [middle] Trong vòng for, khi nào dùng auto, auto&, const auto&, auto&&?
@short
auto sao chép từng phần tử, hợp với kiểu nhỏ như int. const auto& chỉ đọc và không sao chép, là lựa chọn mặc định của em cho string hay class. auto& khi cần sửa phần tử tại chỗ. auto&& nhận được cả giá trị tạm lẫn proxy, em dùng trong template.
@detail
Với `std::map`, viết `const std::pair<std::string, int>& p` sẽ **tạo bản sao** mỗi vòng, vì kiểu thật là `pair<const std::string, int>`. `const auto&` tránh được lỗi này.
@follow for (auto& x : v) không biên dịch với vector<bool>, vì sao? :: Vì operator* của nó trả về một object tạm đại diện cho bit, không gắn được vào tham chiếu thường. Dùng auto&& hoặc auto.
@trap Dùng auto rồi thắc mắc vì sao phần tử không đổi.
@key
- auto: bản sao
- const auto&: đọc
- auto&: sửa
- auto&&: template, proxy

### [in-decltype] [middle] decltype khác auto thế nào? decltype(auto) dùng khi nào?
@short
auto bỏ tham chiếu và const ngoài cùng, còn decltype trả về đúng kiểu, giữ cả tham chiếu và const, và không tính biểu thức. decltype(auto) là để compiler suy ra kiểu theo luật của decltype. Em dùng nó cho hàm bọc cần trả về đúng thứ hàm bên trong trả về, kể cả khi đó là tham chiếu.
@detail
`decltype(x)` là kiểu đã khai báo của `x`, còn `decltype((x))` là `T&` vì `(x)` là biểu thức lvalue.
@follow Hàm có decltype(auto) và return (local); thì sao? :: Nó trả về tham chiếu tới biến cục bộ, tức dangling. Bỏ cặp ngoặc đi là trả về giá trị.
@trap Nói decltype là cách viết khác của auto.
@key
- auto bỏ &, decltype giữ
- decltype((x)) là T&
- hàm bọc

### [in-proxy] [senior] auto có thể gây lỗi lúc chạy trong những trường hợp nào?
@short
Em nghĩ tới ba trường hợp. Một là proxy: vector<bool> hay thư viện ma trận trả về object đại diện còn trỏ vào dữ liệu gốc, nên auto giữ thứ có thể treo hoặc thay đổi. Hai là sao chép ngoài ý muốn, gồm sửa nhầm bản sao trong vòng lặp. Ba là kiểu không như mình nghĩ, như size_t không dấu khi trừ, hay const char* thay vì string. Cách sửa là viết rõ kiểu ở những chỗ đó.
@detail
Thư viện ma trận (như Eigen) dùng expression template: `auto c = a + b;` không phải ma trận mà là "lời hẹn cộng", giữ tham chiếu tới `a` và `b`. Nếu chúng là giá trị tạm thì `c` bị treo.
@follow Nhóm bạn có nên cấm auto không? :: Không. Nên thống nhất: dùng khi kiểu đã rõ hoặc quá dài, viết rõ kiểu ở ranh giới như API công khai và phép tính số.
@trap Nói auto luôn an toàn vì compiler kiểm tra kiểu.
@key
- proxy: vector<bool>, expression template
- sao chép ngoài ý muốn
- size_t không dấu

### [in-config] [senior] Một hàm có 8 tham số, trong đó 4 cái là bool. Bạn cải tiến thế nào?
@short
Lời gọi có bốn chữ true, false liền nhau thì không ai đọc được và rất dễ đổi nhầm chỗ. Em gom thành một struct tùy chọn có giá trị mặc định, gọi bằng designated initializers của C++20, nên chỉ cần nói những gì khác mặc định. Bool nào thực ra là chọn chế độ thì đổi thành enum class. Nếu có ràng buộc giữa các trường, em thêm hàm kiểm tra hoặc dùng builder.
@detail
Lợi ích về lâu dài: thêm một tùy chọn mới không phải sửa nơi gọi cũ. Nhưng struct này thay đổi kích thước, nên nếu nó nằm trong giao diện của thư viện đóng gói sẵn thì mọi bên phải biên dịch lại.
@follow Dự án chỉ có C++17 thì sao? :: Tạo struct rồi gán từng trường trước khi gọi, hoặc viết builder trả về *this. GCC và Clang cho dùng designated initializers như phần mở rộng, nhưng MSVC thì không.
@trap Thêm tham số thứ 9 có giá trị mặc định.
@key
- struct tùy chọn có mặc định
- designated initializers
- enum class thay bool
- kiểm tra ràng buộc

## 8. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. `int x;` là rác, `int x{};` là 0.
2. `vector<int>(5, 1)` có 5 phần tử, `vector<int>{5, 1}` có 2.
3. `{}` cấm mất dữ liệu và không bao giờ là khai báo hàm.
4. `auto` là bản sao: thêm `&` để giữ tham chiếu.
5. `decltype` giữ nguyên `const` và `&`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| initialization | i-ni-sờ-lai-ZÂY-sần | Uniform initialization with braces prevents narrowing. |
| narrowing conversion | NE-râu-inh cần-VƠ-sần | A narrowing conversion inside braces is a compile error. |
| type deduction | thai-p đi-ĐẮC-sần | auto uses the same type deduction rules as templates. |
| most vexing parse | mâu-s(t) VÉC-xinh pa-s | That line is the most vexing parse: it declares a function. |
| designated initializers | ĐÉ-zịc-nây-tịt i-NI-sờ-lai-zờz | Designated initializers make the call site readable. |
| proxy object | PRỐC-xi ÓP-dịch(t) | Indexing a vector of bool returns a proxy object. |

**Đọc thêm:** [Khởi tạo](https://en.cppreference.com/w/cpp/language/initialization) · [auto](https://en.cppreference.com/w/cpp/language/auto) · [decltype](https://en.cppreference.com/w/cpp/language/decltype) · [Aggregate](https://en.cppreference.com/w/cpp/language/aggregate_initialization)
