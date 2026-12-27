# Move semantics
@hook Move là "lấy ruột" của object sắp bỏ đi thay vì chép lại từ đầu. Chỗ hay bị hỏi nhất: `std::move` thật ra không move gì cả.

## Tổng quan

Bạn chuyển nhà. Cách thứ nhất: mua mới y hệt mọi đồ đạc cho nhà mới, rồi vứt đồ ở nhà cũ. Cách thứ hai: chở đồ sang. Trước C++11, C++ chỉ biết cách thứ nhất. Trả một `vector` một triệu phần tử ra khỏi hàm có thể phải chép cả triệu phần tử, rồi hủy ngay bản cũ.

**Move semantics** là cách thứ hai. Nhưng muốn chở đồ đi thì phải chắc là **không còn ai ở nhà cũ**. Vì vậy câu hỏi trung tâm của bài này là: làm sao compiler biết một object sắp bỏ đi?

```map
lvalue và rvalue :: Cái nào còn dùng, cái nào sắp bỏ.
Tham chiếu rvalue :: Kiểu T&& chỉ nhận những thứ sắp bỏ.
Move constructor :: Nơi việc chuyển đồ thật sự xảy ra.
std::move :: Lời tuyên bố "tôi không cần cái này nữa".
RVO và NRVO :: Trả object từ hàm mà không copy, không move.
Perfect forwarding :: Chuyển tiếp tham số mà giữ nguyên loại của nó.
```

Bốn phần đầu là một mạch: phân loại, kiểu để nhận, hàm làm việc, cách yêu cầu. Hai phần cuối là hai chỗ dùng quan trọng.

## 1. lvalue và rvalue

### Là gì

Mỗi biểu thức thuộc một loại:

- **lvalue**: có danh tính, lấy được địa chỉ, dòng sau còn dùng lại. Ví dụ `x`, `v[0]`, `*p`.
- **rvalue**: giá trị tạm hoặc sắp bỏ. Ví dụ `42`, `a + b`, `makeName()`.

Mẹo thử: đặt `&` ở trước. `&x` biên dịch được nên `x` là lvalue. `&makeName()` không biên dịch được nên nó là rvalue.

Chuẩn C++ chia kỹ hơn thành ba loại:

```diagram value-categories
1. `x` có địa chỉ, dòng sau còn dùng: **lvalue**. Không ai được lấy ruột của nó.
2. `make()` trả về một giá trị tạm, không có tên, sắp biến mất: **prvalue**.
3. `std::move(x)` vẫn là object `x`, vẫn có địa chỉ, nhưng bạn vừa nói là không cần nữa: **xvalue**.
4. Hai loại sau đều được phép lấy ruột, gọi chung là **rvalue**.
```

### Cách dùng

```cpp run
#include <iostream>
#include <string>

std::string make() { return "temp"; }
void who(std::string&)  { std::cout << "lvalue\n"; }
void who(std::string&&) { std::cout << "rvalue\n"; }

int main() {
    std::string x = "hi";
    who(x);               // có tên
    who(make());          // giá trị tạm
    who(x + "!");         // kết quả phép cộng cũng là tạm
}
```
```output
lvalue
rvalue
rvalue
```

### Lỗi hay gặp

**"Bên trái dấu bằng là lvalue, bên phải là rvalue."** Đó là nguồn gốc cái tên, không phải định nghĩa. Trong `a = b;`, `b` đứng bên phải mà vẫn là lvalue.

**Đoán sai với hằng.** `42` là prvalue. Nhưng chuỗi `"abc"` lại là **lvalue**, vì nó là một mảng nằm ở địa chỉ cố định trong chương trình.

## 2. Tham chiếu rvalue

### Là gì

`T&&` là tham chiếu **chỉ gắn được với rvalue**. Một hàm có tham số `T&&` đang nói: "chỉ đưa tôi thứ sắp bỏ đi, vì tôi sẽ lấy ruột nó".

| Tham số | Nhận lvalue | Nhận rvalue |
|---|---|---|
| `T&` | có | không |
| `const T&` | có | có, nhưng chỉ đọc |
| `T&&` | không | có |

### Cách dùng

Có cả hai bản dưới đây thì compiler tự chọn: thứ còn dùng vào bản đầu, thứ sắp bỏ vào bản sau. Mọi class của thư viện chuẩn đều làm như vậy.

```cpp
void add(const std::string& s);     // nhận mọi thứ, chỉ đọc: phải copy
void add(std::string&& s);          // chỉ nhận thứ sắp bỏ: được lấy ruột
```

### Lỗi hay gặp

**Không ngờ rằng biến kiểu `T&&` lại là lvalue.** Đây là chỗ gây bối rối nhất của cả bài. Kiểu của **biến** và loại của **biểu thức** là hai chuyện khác nhau. Trong hàm dưới đây `r` có tên, dòng sau còn dùng được, nên biểu thức `r` là lvalue:

```cpp run
#include <iostream>
#include <utility>

struct T {
    T() = default;
    T(const T&)     { std::cout << "copy\n"; }
    T(T&&) noexcept { std::cout << "move\n"; }
};

void keep(T&& r) {
    T a = r;                 // r có tên, là lvalue: copy
    T b = std::move(r);      // nói rõ là không cần nữa: move
}

int main() { keep(T{}); }
```
```output
copy
move
```

Luật này bảo vệ bạn. Nếu dòng đầu tự động lấy ruột `r` thì dòng thứ hai chỉ còn một object rỗng.

## 3. Move constructor

### Là gì

**Move constructor** `T(T&& other)` và **move assignment** `T& operator=(T&& other)` là nơi việc chuyển thật sự xảy ra. Bên trong luôn có hai bước:

1. Lấy tài nguyên của nguồn.
2. Đặt nguồn về trạng thái rỗng, để destructor của nó không trả nhầm thứ vừa bị lấy.

```diagram move-vector
1. `a` giữ ba con trỏ, dữ liệu nằm trên heap.
2. Copy: cấp phát vùng mới rồi chép từng phần tử. Tốn O(n).
3. Move: `b` lấy con trỏ của `a`, `a` thành rỗng. Chỉ vài phép gán, O(1), dù có một triệu phần tử.
```

### Cách dùng

```cpp run
#include <cstddef>
#include <iostream>
#include <utility>

class Buffer {
    std::size_t n;
    int* data;
public:
    explicit Buffer(std::size_t size) : n(size), data(new int[size]{}) {}
    ~Buffer() { delete[] data; }

    // copy: cấp phát, chép hết
    Buffer(const Buffer& o) : n(o.n), data(new int[o.n]) {
        for (std::size_t i = 0; i < n; ++i) data[i] = o.data[i];
        std::cout << "copied " << n << " ints\n";
    }
    Buffer(Buffer&& o) noexcept  // move: chỉ lấy con trỏ
        : n(std::exchange(o.n, 0)), data(std::exchange(o.data, nullptr)) {
        std::cout << "moved\n";
    }
    Buffer& operator=(Buffer o) noexcept {  // dùng cho cả copy lẫn move
        std::swap(n, o.n);
        std::swap(data, o.data);
        return *this;
    }
    std::size_t size() const { return n; }
};

int main() {
    Buffer a(1000);
    Buffer b = a;                  // a còn dùng: copy
    Buffer c = std::move(a);       // a không cần nữa: move
    std::cout << a.size() << " " << b.size() << " " << c.size() << "\n";
}
```
```output
copied 1000 ints
moved
0 1000 1000
```

`std::exchange(o.data, nullptr)` làm cả hai bước trong một dòng: trả về giá trị cũ, và đặt `o.data` thành `nullptr`.

### Khi nào dùng

Thường thì bạn **không phải viết**. Class chỉ gồm `std::vector`, `std::string`, `std::unique_ptr` được compiler tự sinh hàm move đúng. Chỉ tự viết khi class giữ tài nguyên thô.

Cẩn thận: tự khai báo destructor hoặc hàm copy thì compiler **không tự sinh** hàm move nữa. Class lặng lẽ quay về copy. Xem [Copy và Rule of Five](#/vi/l/copy-rule-of-five).

### Lỗi hay gặp

**Quên đặt nguồn về rỗng.** Hai object cùng giữ một con trỏ, và cả hai destructor cùng `delete` nó: double free.

**Quên `noexcept`.** `std::vector` sẽ chọn copy khi cấp phát lại. Lý do ở bài [RAII và exception](#/vi/l/raii-exceptions).

**Nghĩ rằng move luôn nhanh.** Chỉ nhanh khi có thứ nằm **ngoài** object để lấy. `int`, `std::array<int, 1000>`, struct toàn số thì move cũng là copy. `std::string` ngắn cũng vậy, vì chữ của nó nằm ngay trong object.

## 4. std::move

### Là gì

`std::move(x)` **không move gì cả**. Nó chỉ là một phép ép kiểu: `static_cast<T&&>(x)`. Nó không sinh ra lệnh máy nào. Nghĩa của nó là một lời tuyên bố: "tôi không cần `x` nữa, ai muốn lấy ruột thì lấy".

Có ai lấy hay không là do hàm nhận. Nếu nơi nhận không có bản `T&&` thì kết quả vẫn là copy.

### Cách dùng

```cpp run
#include <iostream>
#include <string>
#include <utility>
#include <vector>

int main() {
    std::string s = "a string that is long enough to live on the heap";
    const char* before = s.data();

    (void)std::move(s);                 // chỉ ép kiểu: không có gì xảy ra
    std::cout << s.size() << "\n";

    std::vector<std::string> v;
    v.push_back(std::move(s));          // push_back có bản nhận rvalue: lấy ruột
    // cùng địa chỉ: không chép chữ nào
    std::cout << (v[0].data() == before) << "\n";

    s = "new value";                    // gán giá trị mới thì lại dùng được
    std::cout << s << "\n";
}
```
```output
48
1
new value
```

### Khi nào dùng

Khi biến có tên và đây là **lần dùng cuối** của nó: đưa vào container, chuyển quyền sở hữu `unique_ptr`, hoặc cất tham số vào thành viên:

```cpp
class User {
    std::string name;
public:
    // nhận theo giá trị rồi move
    explicit User(std::string n) : name(std::move(n)) {}
};
```

Cách này gọn: đưa lvalue vào tốn một copy và một move, đưa rvalue vào tốn hai move. Viết hai bản `const std::string&` và `std::string&&` thì tiết kiệm thêm một move, ít khi đáng công.

Với **setter gọi đi gọi lại**, nhận `const std::string&` có khi lại tốt hơn: phép gán copy dùng lại được vùng nhớ cũ của `name`, không phải cấp phát.

### Lỗi hay gặp

**Dùng object sau khi đã move.** Object đó vẫn **hợp lệ nhưng không rõ giá trị**. Chỉ nên làm ba việc: gán giá trị mới, để nó bị hủy, hoặc gọi hàm không cần điều kiện gì như `clear()`. Riêng `unique_ptr` và `shared_ptr` được đảm bảo thành null, nên:

```cpp bad run asan expect=null
#include <iostream>
#include <memory>
#include <utility>

int main() {
    auto p = std::make_unique<int>(5);
    auto q = std::move(p);
    std::cout << *p << "\n";        // p đã là null
}
```

**Move một object `const`.** `const std::string s;` rồi `f(std::move(s))`: không thể lấy ruột một thứ không được sửa, nên nó lặng lẽ thành copy. Đừng ghi `const` cho biến cục bộ mà bạn sắp trả về hoặc sắp move.

## 5. RVO và NRVO

### Là gì

Trả về một object từ hàm thì có tốn copy không? Thường là **không tốn gì cả**, kể cả move:

- **RVO** (return value optimization): hàm trả về giá trị tạm, như `return T{};`. Compiler dựng nó thẳng vào chỗ của người nhận. Từ C++17 đây là điều **bắt buộc**.
- **NRVO** (named RVO): hàm trả về biến cục bộ có tên, `T t; return t;`. Compiler **được phép** làm tương tự. GCC và Clang hầu như luôn làm.

Khi NRVO không làm được, `t` tự động được coi là rvalue nên vẫn chỉ tốn một lần move. Cơ chế "đưa địa chỉ người nhận vào hàm" có hình ở bài [Stack frame](#/vi/l/stack-frame).

### Cách dùng

```cpp run
#include <iostream>
#include <utility>

struct T {
    T()             { std::cout << "create "; }
    T(const T&)     { std::cout << "copy "; }
    T(T&&) noexcept { std::cout << "move "; }
};

T rvo()  { return T{}; }
T nrvo() { T t; return t; }
T bad()  { T t; return std::move(t); }     // tưởng là giúp, thật ra cản

int main() {
    T a = rvo();  std::cout << "\n";
    T b = nrvo(); std::cout << "\n";
    T c = bad();  std::cout << "\n";
}
```
```output
create 
create 
create move 
```

### Lỗi hay gặp

**`return std::move(t);`** Dòng cuối ở trên cho thấy kết quả: tốn thêm một lần move. NRVO chỉ áp dụng khi sau `return` là **tên của biến cục bộ**. `std::move(t)` không còn là tên biến, nên compiler không được phép dựng thẳng nữa. GCC cảnh báo bằng `-Wpessimizing-move`.

**Trả về tham số.** `T f(T x) { return x; }` không có NRVO, vì tham số do người gọi tạo. Nhưng `return x;` vẫn tự move, nên cũng không cần viết `std::move`.

## 6. Perfect forwarding

### Là gì

Có những hàm chỉ đứng giữa: nhận tham số rồi đưa tiếp cho hàm khác, như `make_unique` đưa tham số cho constructor. Vấn đề là tham số có **tên**, nên bên trong hàm nó luôn là lvalue. Rvalue đi qua người trung gian sẽ thành copy.

**Perfect forwarding** là chuyển tiếp mà lvalue vẫn là lvalue, rvalue vẫn là rvalue. Cần hai mảnh:

- `T&&` với `T` **được suy ra** ngay ở hàm template đó. Đây không phải tham chiếu rvalue mà là **forwarding reference**: nhận được cả hai loại.
- `std::forward<T>(x)`: trả `x` về đúng loại lúc được đưa vào.

### Cách dùng

```cpp run
#include <iostream>
#include <string>
#include <utility>

void sink(const std::string&) { std::cout << "copy it\n"; }
void sink(std::string&&)      { std::cout << "take it\n"; }

template <class T>
void plain(T&& x)   { sink(x); }                       // x có tên: luôn là lvalue
template <class T>
void perfect(T&& x) { sink(std::forward<T>(x)); }      // giữ đúng loại

int main() {
    std::string s = "hi";
    plain(s);
    plain(std::string("tmp"));
    perfect(s);
    perfect(std::string("tmp"));
}
```
```output
copy it
copy it
copy it
take it
```

Chỉ dòng cuối khác nhau: chuỗi tạm đi qua `perfect` vẫn được nhận ra là thứ sắp bỏ.

### Bên dưới

Thông tin "lvalue hay rvalue" được cất trong chính `T`:

- Đưa vào lvalue `std::string`: `T` được suy ra là `std::string&`. Tham số thành `std::string& &&`, và quy tắc **gộp tham chiếu** rút gọn nó thành `std::string&`.
- Đưa vào rvalue: `T` là `std::string`, tham số là `std::string&&`.

Quy tắc gộp chỉ có một câu: `&&` gặp `&&` thì ra `&&`, mọi trường hợp khác ra `&`. `std::forward<T>(x)` là `static_cast<T&&>(x)`, nên nó đọc lại đúng thông tin đó.

### Khi nào dùng

Trong hàm bọc và hàm tạo: `make_unique`, `emplace_back`. Code hằng ngày hiếm khi cần.

### Lỗi hay gặp

**Thấy `&&` là nghĩ tới forwarding reference.** Chỉ đúng khi viết đúng dạng `T&&` và `T` được suy ra tại chính hàm đó. `const T&&` thì không phải. Hàm `void push(T&& x)` trong `template <class T> class Box` cũng không phải, vì `T` đã cố định từ lúc bạn viết `Box<int>`.

**Dùng `std::move` với forwarding reference.** Người gọi đưa vào một biến họ còn dùng, còn bạn lấy ruột nó. Với `T&&` suy ra thì luôn dùng `std::forward`.

## 7. Kết hợp và so sánh

**Copy và move:**

| | Copy | Move |
|---|---|---|
| Nguồn sau đó | nguyên vẹn | hợp lệ, không rõ giá trị |
| Với `std::vector` | O(n) và một lần cấp phát | O(1) |
| Với `std::array` | O(n) | O(n) |
| Có thể ném exception | có (hết bộ nhớ) | nên là `noexcept` |

**`std::move` và `std::forward`:**

| | `std::move(x)` | `std::forward<T>(x)` |
|---|---|---|
| Kết quả | luôn là rvalue | tùy `T`: lvalue hoặc rvalue |
| Dùng với | biến mình không cần nữa | tham số `T&&` trong template |

**Theo chân một cái tên qua nhiều tầng.** Đoạn code này dùng mọi ý trong bài. Hãy thử đoán từng dòng trước khi xem kết quả:

```cpp run
#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Name {                                   // chuỗi biết kể chuyện
    std::string s;
    Name(const char* p) : s(p)                  { std::cout << "create "; }
    Name(const Name& o) : s(o.s)                { std::cout << "copy "; }
    Name(Name&& o) noexcept : s(std::move(o.s)) { std::cout << "move "; }
};
struct User {
    Name name;
    explicit User(Name n) : name(std::move(n)) {}
};

Name load() { Name n("Ann"); return n; }

int main() {
    User a(load());            std::cout << "\n";     // 1
    Name bob("Bob");           std::cout << "\n";     // 2
    User b(bob);               std::cout << "\n";     // 3
    User c(std::move(bob));    std::cout << "\n";     // 4

    std::vector<User> v;
    v.reserve(2);
    v.push_back(a);            std::cout << "\n";     // 5
    v.emplace_back("Cam");     std::cout << "\n";     // 6
}
```
```output
create move 
create 
copy move 
move move 
copy 
create move 
```

1. `load` trả về biến có tên: NRVO dựng nó thẳng vào tham số `n`, nên chỉ có `create`. Sau đó `n` được move vào `name`.
2. Tạo `bob` bình thường.
3. `bob` là lvalue, còn dùng tiếp: copy vào `n`, rồi move vào `name`.
4. `std::move(bob)`: move vào `n`, rồi move vào `name`. Từ đây đừng đọc `bob` nữa.
5. `a` là lvalue: cả `User` được copy.
6. `emplace_back` chuyển tiếp `"Cam"` tới constructor của `User` nằm ngay trong vector: tạo `n`, move vào `name`. Không có `User` tạm nào.

## 8. Câu hỏi phỏng vấn

### [mv-what] [fresher] Move semantics là gì? Giải quyết vấn đề gì?
@short
Là khả năng chuyển tài nguyên từ object sắp bỏ đi sang object mới, thay vì chép. Ví dụ move một vector chỉ chuyển vài con trỏ, nên O(1) thay vì O(n). Nhờ nó, trả object lớn từ hàm hay đưa vào container không tốn copy, và có những kiểu chỉ move được như unique_ptr.
@detail
Trước C++11, muốn tránh copy phải dùng tham số ra, `swap` hoặc con trỏ.
@follow Kiểu nào không được lợi gì từ move? :: Kiểu không giữ tài nguyên ngoài, như int hay struct toàn số. Move chúng chính là copy.
@trap Nói "move là di chuyển vùng nhớ sang chỗ khác". Dữ liệu trên heap đứng yên, chỉ chủ sở hữu đổi.
@key
- chuyển tài nguyên thay vì chép
- O(1) thay vì O(n)
- kiểu chỉ move được

### [mv-stdmove] [fresher] std::move làm gì?
@short
Bản thân nó không move gì cả. Nó chỉ ép kiểu thành rvalue reference, để compiler chọn move constructor hoặc move assignment. Việc chuyển tài nguyên nằm trong các hàm đó. Nếu class không có hàm move, hoặc object là const, thì kết quả là copy.
@detail
Cài đặt của nó là một dòng: `static_cast<std::remove_reference_t<T>&&>(t)`.
@follow Gọi std::move(x); trên một dòng riêng thì sao? :: Không có gì xảy ra, x giữ nguyên.
@trap Trả lời "nó di chuyển object".
@key
- chỉ là ép kiểu
- giúp chọn hàm move
- const hoặc không có move thì copy

### [mv-lr] [junior] Phân biệt lvalue và rvalue.
@short
lvalue là biểu thức có danh tính, có thể lấy địa chỉ và dùng lại, như tên biến. rvalue là giá trị tạm hoặc sắp bỏ, như kết quả trả về của hàm. Điểm hay nhầm: một biến kiểu rvalue reference thì bản thân nó là lvalue, vì nó có tên, nên muốn chuyển tiếp phải gọi std::move lần nữa.
@detail
Lý do quy tắc đó: biến có tên có thể được dùng ở dòng sau, nên compiler không được tự ý lấy ruột nó.
@follow Chuỗi "abc" là lvalue hay rvalue? :: Là lvalue, vì nó là một mảng có địa chỉ cố định. Các hằng khác như 42 thì là prvalue.
@trap Nói "lvalue là bên trái dấu bằng, rvalue là bên phải".
@key
- có danh tính hay tạm
- biến T&& có tên là lvalue
- lấy địa chỉ được hay không

### [mv-after] [junior] Object sau khi bị move còn dùng được không?
@short
Nó vẫn hợp lệ nhưng giá trị không xác định rõ. Em có thể gán giá trị mới hoặc để nó bị hủy, và gọi những hàm không có điều kiện trước, như clear hay empty. Không nên đọc nội dung cũ. Riêng unique_ptr và shared_ptr được đảm bảo thành null.
@detail
Khi tự viết move constructor, phải để nguồn ở trạng thái mà destructor chạy được, thường là đặt con trỏ về null.
@follow Trên thực tế string sau move thường thế nào? :: Thường là rỗng, nhưng đừng dựa vào đó.
@trap Nói object đã bị hủy sau khi move. Destructor của nó vẫn chạy như thường.
@key
- hợp lệ, giá trị không rõ
- gán lại hoặc hủy
- unique_ptr thành null

### [mv-return] [middle] Vì sao không nên viết return std::move(x)?
@short
Vì nó cản NRVO. Khi viết return x, compiler có thể dựng thẳng object ở chỗ người gọi, không copy cũng không move. Kể cả khi không làm được, chuẩn quy định coi x như rvalue nên vẫn move. Thêm std::move làm biểu thức không còn là tên biến, nên mất khả năng đó.
@detail
Ngoại lệ cần `std::move`: trả về **thành viên** của object cục bộ (`return std::move(pair.first);`), hoặc trả về thứ nhận qua tham chiếu thường `T&` khi thật sự muốn lấy ruột nó. Tham số kiểu `T&&` thì từ C++20 `return x` cũng tự move, còn trước đó phải viết `std::move`.
@follow Trả về tham số nhận theo giá trị thì sao? :: Không có NRVO cho tham số, nhưng return x vẫn tự move, nên cũng không cần viết std::move.
@trap Nói nên thêm std::move "cho chắc".
@key
- cản NRVO
- return x tự move
- ngoại lệ: trả về thành viên

### [mv-noexcept] [middle] Vì sao move constructor nên là noexcept?
@short
Vì vector chỉ dùng move khi cấp phát lại nếu move không ném exception. Lý do là push_back hứa: nếu thất bại thì dữ liệu cũ còn nguyên. Nếu đang move giữa chừng mà ném thì nửa dữ liệu đã bị lấy ruột, không hoàn tác được. Nên khi move có thể ném, vector chọn copy, và chậm đi nhiều.
@detail
Thư viện dùng `std::move_if_noexcept`. Nếu kiểu không copy được thì vẫn move, và khi đó mất bảo đảm mạnh.

Kiểm tra: `static_assert(std::is_nothrow_move_constructible_v<T>);`
@follow Move tự sinh có noexcept không? :: Có, nếu move của mọi thành viên và lớp cha đều noexcept.
@trap Nói noexcept chỉ để tài liệu cho đẹp.
@key
- vector chọn move hay copy
- bảo đảm mạnh của push_back
- move_if_noexcept

### [mv-forward] [senior] Perfect forwarding là gì? Hoạt động thế nào?
@short
Là chuyển tiếp tham số cho hàm khác mà giữ nguyên lvalue hay rvalue và const. Tham số viết là T&& với T được suy ra, gọi là forwarding reference: nhận lvalue thì T suy ra là kiểu tham chiếu, và quy tắc gộp biến nó thành lvalue reference. Bên trong gọi std::forward<T> để trả lại đúng loại ban đầu. emplace_back và make_unique dùng cách này.
@detail
Quy tắc gộp tham chiếu: chỉ `&& &&` cho ra `&&`, còn lại đều thành `&`.

Bẫy: constructor nhận forwarding reference có thể "cướp" lời gọi copy constructor khi truyền object không const. Chặn bằng `requires (!std::same_as<std::remove_cvref_t<U>, Self>)`.
@follow const T&& có phải forwarding reference không? :: Không. Chỉ đúng dạng T&& với T suy ra trực tiếp tại hàm đó. Trong class template, T&& của tham số class cũng không phải.
@trap Dùng std::move thay cho std::forward, làm lấy ruột cả biến của người gọi.
@key
- giữ lvalue, rvalue
- T suy ra, gộp tham chiếu
- std::forward<T>
- emplace_back, make_unique

### [mv-sink] [senior] Setter nhận chuỗi nên viết thế nào cho hiệu quả?
@short
Cách gọn là nhận theo giá trị rồi move vào thành viên: truyền lvalue tốn một copy và một move, truyền rvalue tốn hai move. Cách nhanh nhất là hai bản, const T& và T&&. Với setter gọi nhiều lần thì const T& có khi tốt hơn, vì phép gán copy dùng lại được vùng nhớ cũ của chuỗi, không phải cấp phát.
@detail
Constructor thì nhận theo giá trị rồi move hầu như luôn tốt, vì chưa có vùng nhớ cũ để dùng lại.

Với kiểu move cũng tốn (như `std::array` lớn), nhận theo giá trị là chép hai lần.
@follow Còn std::string_view làm tham số? :: Được, nhưng luôn phải chép vào thành viên, kể cả khi người gọi có string tạm sẵn để move.
@trap Nói một cách luôn là tốt nhất.
@key
- theo giá trị rồi move
- hai bản overload
- setter: gán copy dùng lại vùng nhớ
- tùy chi phí move

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. `std::move` chỉ ép kiểu; hàm move mới làm việc.
2. Biến có tên luôn là lvalue, kể cả kiểu `T&&`.
3. Không viết `return std::move(x);`.
4. Hàm move phải `noexcept`, nếu không `vector` sẽ copy.
5. `T&&` với `T` suy ra là forwarding reference, đi với `std::forward`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| move constructor | muuv cờn-STRĂK-tờ | The move constructor steals the resources. |
| rvalue reference | A-va-liu RE-frần(s) | An rvalue reference binds to temporaries. |
| moved-from | muuvđ frum | A moved-from object is valid but unspecified. |
| perfect forwarding | PƠ-fịc(t) FO-wờ-đing | emplace_back uses perfect forwarding. |
| copy elision | CO-pi i-LI-zhừn | Copy elision avoids both the copy and the move. |

**Đọc thêm:** [Value categories](https://en.cppreference.com/w/cpp/language/value_category) · [std::move](https://en.cppreference.com/w/cpp/utility/move) · [std::forward](https://en.cppreference.com/w/cpp/utility/forward)
