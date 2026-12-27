# Nạp chồng toán tử và friend
@hook Viết được `operator<<`, `operator==` và `operator++` cho class của mình là bài code rất hay gặp. Nói được vì sao cái này là thành viên còn cái kia là hàm tự do thì bạn đã trả lời ở mức junior trở lên.

## Tổng quan

Với `int`, bạn viết `a + b`, `a == b`, `std::cout << a`. Với class của mình thì mặc định không viết được như vậy: compiler không biết cộng hai phân số nghĩa là gì.

**Nạp chồng toán tử** (operator overloading) là cách dạy cho nó: bạn viết một hàm có tên đặc biệt, ví dụ `operator+`, và từ đó `a + b` là lời gọi hàm ấy.

Hầu hết toán tử của bạn sẽ là hàm nằm **ngoài** class, nhưng lại cần đọc dữ liệu `private` bên trong. Chữ `friend` sinh ra cho việc đó. Vì vậy hai chủ đề này luôn đi cùng nhau.

```map
Toán tử là hàm :: a + b chỉ là một cách viết khác của lời gọi hàm.
friend :: Cho một hàm hay một class bên ngoài được đọc phần private.
Số học và so sánh :: Viết += rồi suy ra +, viết == và <=> rồi compiler lo phần còn lại.
In ra và đọc vào :: operator<< và operator>>: vì sao phải là hàm tự do và phải trả về luồng.
Tăng, chỉ số, gọi hàm, mũi tên :: ++ trước và sau, [], (), và -> cho iterator, container và smart pointer.
Đổi kiểu và hằng tự định nghĩa :: explicit, operator bool, và cách viết 5_km.
```

## 1. Toán tử là hàm

### Là gì

Khi ít nhất một toán hạng là class (hoặc enum), compiler đổi biểu thức thành lời gọi hàm. Có hai chỗ để đặt hàm đó:

| Bạn viết | Hàm thành viên | Hàm tự do |
|---|---|---|
| `a + b` | `a.operator+(b)` | `operator+(a, b)` |
| `-a` | `a.operator-()` | `operator-(a)` |
| `a == b` | `a.operator==(b)` | `operator==(a, b)` |
| `a[i]` | `a.operator[](i)` | không được |

Bạn **không** đổi được: độ ưu tiên (`*` luôn trước `+`), số toán hạng, và ý nghĩa với kiểu có sẵn (`1 + 2` mãi là 3). Cũng không tạo được toán tử mới như `**`.

```diagram operator-chain
1. `std::cout << a << b` được đọc từ trái sang phải.
2. Trước hết compiler gọi `operator<<(std::cout, a)`.
3. Hàm đó in `a` rồi **trả về chính `std::cout`**.
4. Kết quả đó làm vế trái cho lần in tiếp theo. Trả về `void` thì chuỗi `<<` đứt ngay ở đây.
```

### Cách dùng

```cpp run
#include <iostream>

struct Vec {
    double x = 0, y = 0;
    Vec operator-() const { return {-x, -y}; }  // một toán hạng: thành viên
};

// hai toán hạng ngang hàng: hàm tự do
Vec operator+(Vec a, Vec b) { return {a.x + b.x, a.y + b.y}; }
Vec operator*(double k, Vec v) { return {k * v.x, k * v.y}; }

int main() {
    Vec a{1, 2}, b{3, 4};
    Vec c = a + 2 * b;  // operator+(a, operator*(2, b))
    Vec d = operator+(a, -b);  // gọi thẳng bằng tên cũng được
    std::cout << c.x << " " << c.y << "\n" << d.x << " " << d.y << "\n";
}
```
```output
7 10
-2 -2
```

### Bên dưới

Không có gì đặc biệt lúc chạy: đó là lời gọi hàm bình thường. Hàm nhỏ như `operator+` ở trên được compiler nhúng thẳng vào nơi gọi (inline), nên cộng hai `Vec` cũng chỉ là hai lệnh cộng số thực.

### Khi nào dùng

Khi toán tử làm **đúng điều người đọc đoán**: số phức, phân số, ma trận, thời gian, tiền, con trỏ thông minh, iterator. Nếu phải giải thích `+` nghĩa là gì, hãy đặt một cái tên: `merge(a, b)` rõ hơn `a + b` khi gộp hai cấu hình.

### Lỗi hay gặp

**Nạp chồng `&&`, `||` hoặc dấu phẩy.** Bản có sẵn của `&&` dừng ngay khi vế trái sai (short-circuit). Bản của bạn là hàm, nên **cả hai vế luôn được tính**. `p && p->ok()` với kiểu của bạn sẽ crash khi `p` rỗng.

**Làm `a + b` thay đổi `a`.** Người đọc tin rằng phép cộng không sửa toán hạng. Việc sửa tại chỗ là của `+=`.

## 2. friend

### Là gì

`friend` là lời của **class** nói: "hàm này không phải thành viên của tôi, nhưng tôi cho nó chạm vào phần `private`". Quyền đó do class **tự trao**; người ngoài không tự nhận được.

Ba điều hay bị hỏi:

- **không đối xứng**: A cho B làm bạn không có nghĩa là B cho A;
- **không bắc cầu**: bạn của bạn không phải là bạn;
- **không kế thừa**: bạn của lớp cha không phải là bạn của lớp con.

### Cách dùng

```cpp run
#include <iostream>
#include <string>

class Account {
    std::string owner;
    int balance;
    friend class Auditor;  // cả class Auditor được đọc
public:
    Account(std::string o, int b) : owner(std::move(o)), balance(b) {}

    // định nghĩa ngay trong class: vẫn là hàm tự do, không có this
    friend bool operator==(const Account& a, const Account& b) {
        return a.owner == b.owner && a.balance == b.balance;
    }
};

class Auditor {
public:
    static int total(const Account& a, const Account& b) { return a.balance + b.balance; }
};

int main() {
    Account a("An", 10), b("Binh", 20);
    std::cout << (a == a) << (a == b) << " " << Auditor::total(a, b) << "\n";
    // std::cout << a.balance;  // lỗi: main không phải là bạn
}
```
```output
10 30
```

`operator==` viết ngay trong class như trên có tên là **hidden friend**. Compiler chỉ tìm thấy nó khi một toán hạng là `Account`, nên nó không chen vào những phép so sánh khác, và danh sách gợi ý khi báo lỗi cũng ngắn đi.

### Bên dưới

`friend` chỉ tồn tại lúc biên dịch. Nó không thêm dữ liệu, không đổi kích thước object, không chậm hơn.

### Khi nào dùng

- Toán tử hai ngôi cần đọc phần riêng: `operator==`, `operator<<`.
- Hai class viết ra để làm việc với nhau trong cùng một file, như `List` và `List::Iterator`.

### Lỗi hay gặp

**Dùng `friend` để test chọc vào ruột class.** Test nên gọi phần `public`. Cần xem ruột nhiều quá thì class đó đang làm quá nhiều việc.

**Nói `friend` phá tính đóng gói.** Không hẳn: `friend` viết trong class nên người giữ class vẫn kiểm soát. Thêm `getBalance()` cho cả thế giới còn mở nhiều hơn.

## 3. Số học và so sánh

### Là gì

Có một thói quen giúp code ngắn và không bao giờ lệch nhau:

- viết `operator+=` là **hàm thành viên**, sửa tại chỗ và trả về `*this`;
- viết `operator+` là **hàm tự do**, nhận vế trái **theo giá trị**, dùng lại `+=`.

Với so sánh, từ C++20 chỉ cần hai hàm: `operator==` và `operator<=>`. Dấu `<=>` (hay gọi là **spaceship**, tàu vũ trụ) trả lời một lần cả ba câu: nhỏ hơn, bằng, hay lớn hơn. Compiler tự suy ra `!=`, `<`, `<=`, `>`, `>=`.

### Cách dùng

```cpp run
#include <compare>
#include <iostream>
#include <set>

class Money {
    long long cents = 0;
public:
    explicit Money(long long c) : cents(c) {}
    // sửa tại chỗ
    Money& operator+=(const Money& o) { cents += o.cents; return *this; }
    // a là bản copy
    friend Money operator+(Money a, const Money& b) { return a += b; }
    auto operator<=>(const Money&) const = default;  // so từng thành viên
    long long value() const { return cents; }
};

int main() {
    Money a(150), b(250);
    Money c = a + b + Money(1);
    std::cout << c.value() << "\n";
    std::cout << (a < b) << (a == b) << (a != b) << (a >= b) << "\n";
    std::set<Money> s{b, a, a};  // set cần <, đã có
    std::cout << s.size() << " " << s.begin()->value() << "\n";
}
```
```output
401
1010
2 150
```

`= default` so các thành viên theo thứ tự khai báo: khác nhau ở thành viên đầu thì dừng ngay. Nó cũng sinh luôn `operator==`.

Trước C++20, cách viết gọn nhất là mượn `std::tie`:

```cpp run
#include <iostream>
#include <string>
#include <tuple>

struct Person {
    std::string last, first;
    int age;
    friend bool operator<(const Person& a, const Person& b) {
        return std::tie(a.last, a.first, a.age) < std::tie(b.last, b.first, b.age);
    }
};

int main() {
    Person a{"Le", "An", 30}, b{"Le", "Binh", 20};
    std::cout << (a < b) << (b < a) << "\n";  // cùng họ thì so tên
}
```
```output
10
```

### Bên dưới

`<=>` trả về một object nhỏ cỡ 1 byte. Kiểu của nó nói lên loại so sánh: `std::strong_ordering` cho số nguyên và chuỗi, còn số thực là `std::partial_ordering`, vì `NaN` không nhỏ hơn, không bằng, cũng không lớn hơn số nào.

### Lỗi hay gặp

**`operator+` là hàm thành viên.** Khi đó `money + 5` chạy được nhờ đổi kiểu ngầm, còn `5 + money` thì không, vì số `5` không có hàm thành viên. Hàm tự do đối xử với hai vế như nhau.

**Quên `const`.** `bool operator==(const T& o)` mà thiếu `const` ở cuối thì không so sánh được object hằng, và nhiều thuật toán của STL sẽ không biên dịch.

**`operator<` không nhất quán.** Nếu `a < b` và `b < a` cùng đúng thì `std::sort` và `std::map` là UB: xem [Iterator và thuật toán](#/vi/l/iterators-algorithms).

## 4. In ra và đọc vào

### Là gì

Trong `std::cout << acc`, vế trái là `std::ostream`, không phải class của bạn. Muốn làm hàm thành viên thì phải sửa `std::ostream`, mà bạn không có quyền sửa thư viện chuẩn. Vậy chỉ còn một cách: **hàm tự do**, và thường là `friend`.

### Cách dùng

```cpp run
#include <iostream>
#include <sstream>

class Point {
    int x = 0, y = 0;
public:
    Point() = default;
    Point(int a, int b) : x(a), y(b) {}

    friend std::ostream& operator<<(std::ostream& os, const Point& p) {
        // in vào os, không phải std::cout
        return os << "(" << p.x << ", " << p.y << ")";
    }
    friend std::istream& operator>>(std::istream& is, Point& p) {
        int a, b;
        if (is >> a >> b) p = Point(a, b);  // chỉ sửa p khi đọc được cả hai
        return is;
    }
};

int main() {
    Point p(1, 2);
    std::cout << p << " " << Point(3, 4) << "\n";

    std::istringstream in("7 8 x");
    // hết dữ liệu hoặc sai kiểu thì dừng
    while (in >> p) std::cout << "read " << p << "\n";
}
```
```output
(1, 2) (3, 4)
read (7, 8)
```

### Bên dưới

Bốn chi tiết trong chữ ký, mỗi cái đều có lý do:

1. `std::ostream&` chứ không phải `std::ofstream`: để dùng được với màn hình, file, và `std::ostringstream`.
2. Tham chiếu: luồng **không copy được**.
3. `const Point&`: in ra thì không được sửa object, và phải in được cả object tạm.
4. Trả về luồng: để viết tiếp `<<`, và để `while (in >> p)` hỏi được "còn đọc tốt không".

### Lỗi hay gặp

**In thẳng ra `std::cout` bên trong hàm.** Khi đó `file << p` lại in ra màn hình.

**Tự thêm `"\n"` ở cuối.** Người gọi quyết định khi nào xuống dòng, không phải class của bạn.

**Lớp con in thiếu phần của mình.** `operator<<` không phải hàm ảo. Cho nó gọi một hàm ảo `print(os)` thì lớp con đổi được.

## 5. Tăng, chỉ số, gọi hàm, mũi tên

### Là gì

Nhóm này biến object của bạn thành thứ **trông như con trỏ, mảng hoặc hàm**:

| Viết | Dùng cho | Phải là thành viên? |
|---|---|---|
| `++x`, `x++` | iterator, bộ đếm | nên |
| `a[i]` | `vector`, `map` | bắt buộc |
| `f(x)` | functor, lambda | bắt buộc |
| `p->m`, `*p` | smart pointer, iterator | `->` bắt buộc |

`++x` và `x++` cần hai hàm khác nhau, nhưng cùng tên `operator++`. C++ phân biệt bằng một mẹo: bản hậu tố có thêm tham số `int` **không dùng tới**.

### Cách dùng

```cpp run
#include <iostream>

class Counter {
    int n = 0;
public:
    Counter& operator++() { ++n; return *this; }  // ++c: tăng rồi trả chính nó
    // c++: trả bản cũ
    Counter operator++(int) { Counter old = *this; ++*this; return old; }
    int get() const { return n; }
};

int main() {
    Counter c;
    std::cout << (++c).get() << (c++).get() << c.get() << "\n";
    ++++c;  // tham chiếu nên nối được
    std::cout << c.get() << "\n";
}
```
```output
112
4
```

Bản hậu tố phải copy ra một bản cũ. Với `int` thì không đáng kể, với iterator nặng thì tốn thật. Đó là lý do nên quen tay viết `++it`.

`[]` cần **hai bản**, một cho object thường và một cho object `const`:

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

class Grid {
    std::size_t w;
    std::vector<int> data;
public:
    Grid(std::size_t h, std::size_t w_) : w(w_), data(h * w_) {}
    // đọc và ghi
    int& operator()(std::size_t r, std::size_t c) { return data[r * w + c]; }
    // chỉ đọc
    int  operator()(std::size_t r, std::size_t c) const { return data[r * w + c]; }
    // g[r][c]: trả về một hàng
    int*       operator[](std::size_t r) { return &data[r * w]; }
    const int* operator[](std::size_t r) const { return &data[r * w]; }
};

int sum(const Grid& g) { return g(0, 0) + g[1][2]; }  // gọi hai bản const

int main() {
    Grid g(2, 3);
    g(0, 0) = 5;
    g[1][2] = 7;
    std::cout << sum(g) << "\n";
}
```
```output
12
```

Trước C++23, `[]` chỉ nhận **một** chỉ số, nên ma trận hay dùng `g(r, c)`. Từ C++23 thì viết được `g[r, c]`.

### Bên dưới

`p->m` là trường hợp lạ nhất: compiler gọi `p.operator->()`, nhận về một con trỏ, rồi tự áp dụng `->` lần nữa lên kết quả. Nhờ vậy `unique_ptr` chỉ cần trả về con trỏ thô bên trong.

### Lỗi hay gặp

**Trả về tham chiếu tới biến cục bộ trong `c++`.** `Counter& operator++(int)` mà trả `old` là tham chiếu treo. Bản hậu tố luôn trả về **theo giá trị**.

**Chỉ viết `[]` không `const`.** Hàm nhận `const Grid&` sẽ không đọc được gì.

## 6. Đổi kiểu và hằng tự định nghĩa

### Là gì

Class có thể dạy compiler đổi kiểu theo hai chiều:

- **từ kiểu khác thành class**: constructor nhận một tham số;
- **từ class thành kiểu khác**: hàm `operator T()`, không ghi kiểu trả về.

Chữ `explicit` đặt trước cả hai để cấm việc đổi **ngầm**.

### Cách dùng

```cpp run
#include <iostream>

class File {
    int fd;
public:
    explicit File(int f) : fd(f) {}
    explicit operator bool() const { return fd >= 0; }  // còn dùng được không
};

// đơn vị gốc là mét
constexpr double operator""_km(long double v) { return static_cast<double>(v) * 1000; }
constexpr double operator""_m(long double v) { return static_cast<double>(v); }

int main() {
    File ok(3), broken(-1);
    if (ok) std::cout << "ok\n";  // trong if thì explicit vẫn được phép
    if (!broken) std::cout << "broken\n";
    // int n = ok + 1;  // lỗi, và đó là điều ta muốn

    std::cout << 1.5_km + 20.0_m << "\n";
}
```
```output
ok
broken
1520
```

### Bên dưới

`explicit operator bool` có một ngoại lệ được viết sẵn trong chuẩn: trong `if`, `while`, `!`, `&&`, `||` và `?:` thì compiler vẫn tự gọi nó. Gọi là đổi kiểu **theo ngữ cảnh**.

### Lỗi hay gặp

**`operator bool` không `explicit`.** Khi đó `file + 1`, `file1 == file2` và `std::cout << file` đều biên dịch được, vì `bool` đổi ngầm thành `int`. Hai file khác nhau so ra "bằng nhau" chỉ vì cả hai đều đang mở.

**Constructor một tham số không `explicit`.** `void send(Buffer b);` gọi bằng `send(42)` sẽ lặng lẽ tạo ra bộ đệm 42 byte.

## 7. Kết hợp và so sánh

**Nên đặt ở đâu:**

| Toán tử | Đặt ở | Vì sao |
|---|---|---|
| `=`, `[]`, `()`, `->`, `operator T` | thành viên | luật của ngôn ngữ |
| `+=`, `-=`, `++`, `--` | thành viên | sửa chính object đó |
| `+`, `-`, `*`, `==`, `<=>` | hàm tự do hoặc hidden friend | hai vế ngang hàng |
| `<<`, `>>` với luồng | hàm tự do | vế trái là luồng |

Riêng `==` và `<=>` viết `= default` làm thành viên cũng ổn từ C++20, vì compiler tự thử đảo hai vế.

**Không nạp chồng được:** `::`, `.`, `.*`, `?:`, `sizeof`, `typeid`, `alignof`, `noexcept` và bốn từ khóa cast.

**Ghép tất cả lại: một class phân số.** Đây là bài hay được yêu cầu viết tại chỗ.

```cpp run good
#include <iostream>
#include <numeric>
#include <stdexcept>

class Fraction {
    int n, d;  // luôn rút gọn, d luôn dương
public:
    // cố ý không explicit: số nguyên cũng là phân số
    Fraction(int num = 0, int den = 1) : n(num), d(den) {
        if (d == 0) throw std::invalid_argument("zero denominator");
        if (d < 0) { n = -n; d = -d; }
        int g = std::gcd(n, d);
        n /= g; d /= g;
    }
    Fraction& operator+=(const Fraction& o) { return *this = Fraction(n * o.d + o.n * d, d * o.d); }
    Fraction& operator*=(const Fraction& o) { return *this = Fraction(n * o.n, d * o.d); }
    friend Fraction operator+(Fraction a, const Fraction& b) { return a += b; }
    friend Fraction operator*(Fraction a, const Fraction& b) { return a *= b; }

    // đã rút gọn nên so từng phần là đúng
    friend bool operator==(const Fraction&, const Fraction&) = default;
    friend auto operator<=>(const Fraction& a, const Fraction& b) { return a.n * b.d <=> b.n * a.d; }

    friend std::ostream& operator<<(std::ostream& os, const Fraction& f) {
        os << f.n;
        return f.d == 1 ? os : os << "/" << f.d;
    }
};

int main() {
    Fraction half(1, 2), third(1, 3);
    std::cout << half + third << " " << half * third << " " << 2 * half << "\n";
    std::cout << (Fraction(2, 4) == half) << (third < half) << (half >= 1) << "\n";
}
```
```output
5/6 1/6 1
110
```

Ba điểm nên nói khi viết bài này:

1. **Bất biến** của class: luôn rút gọn và mẫu dương. Constructor giữ nó, nên mọi hàm khác được tin là nó đúng.
2. `<=>` phải tự viết: so từng thành viên sẽ cho `1/2 < 1/3`, vì 1 bằng 1 rồi 2 nhỏ hơn 3.
3. Phép nhân có thể tràn `int` với số lớn. Nói ra điều đó, và đề nghị dùng `long long` khi so sánh.

## 8. Câu hỏi phỏng vấn

### [of-what] [fresher] Nạp chồng toán tử là gì? Khi nào nên dùng?
@short
Là viết hàm có tên đặc biệt như operator+ để toán tử làm việc với class của mình. Về bản chất a + b chỉ là lời gọi hàm. Em chỉ dùng khi ý nghĩa rõ ràng với người đọc, như phân số, thời gian, tiền. Nếu phải giải thích thì em đặt một cái tên hàm bình thường.
@detail
Không đổi được độ ưu tiên, số toán hạng, và ý nghĩa với kiểu có sẵn. Ít nhất một toán hạng phải là class hoặc enum.
@follow Có làm chương trình chậm đi không? :: Không. Nó là lời gọi hàm thường, và hàm nhỏ được nhúng thẳng vào nơi gọi.
@trap Lấy ví dụ dùng `+` để thêm phần tử vào danh sách, một ý nghĩa mà người đọc không đoán ra.
@key
- hàm có tên operator
- không đổi độ ưu tiên
- chỉ khi ý nghĩa rõ ràng

### [of-friend] [fresher] friend là gì? Nó có phá tính đóng gói không?
@short
friend cho một hàm hoặc class bên ngoài đọc được phần private. Nó phải được khai báo ngay trong class, nên class vẫn kiểm soát ai được vào. Em hay dùng cho operator== và operator<<. Dùng ít và gần thì không phá đóng gói, thậm chí tốt hơn việc mở getter cho tất cả mọi người.
@detail
Tình bạn không đối xứng, không bắc cầu và không kế thừa.
@follow Hàm friend có con trỏ this không? :: Không. Nó là hàm tự do, dù được định nghĩa ngay trong thân class.
@trap Nói friend là hàm thành viên.
@key
- truy cập phần private
- class tự trao quyền
- không đối xứng, bắc cầu, kế thừa

### [of-prepost] [junior] Viết ++c và c++ cho class của bạn. Hai hàm khác nhau ở đâu?
@short
Bản tiền tố là operator++ không tham số: tăng rồi trả về tham chiếu tới chính nó. Bản hậu tố là operator++ có một tham số int giả để phân biệt: giữ lại bản copy cũ, tăng, rồi trả về bản cũ theo giá trị. Vì phải copy nên bản hậu tố chậm hơn với object nặng, và em quen viết ++it.
@detail
Viết hậu tố dựa trên tiền tố để không lặp logic: `T old = *this; ++*this; return old;`.
@follow Vì sao bản hậu tố không trả về tham chiếu? :: Vì bản cũ là biến cục bộ, trả tham chiếu tới nó là dangling.
@trap Quên tham số int, nên hai hàm trùng chữ ký và không biên dịch được.
@key
- tiền tố trả tham chiếu
- hậu tố có int giả, trả bản cũ
- hậu tố tốn một lần copy

### [of-member-free] [junior] Khi nào viết toán tử là hàm thành viên, khi nào là hàm tự do?
@short
Toán tử sửa chính object thì là thành viên, như += và ++. Bốn toán tử gán, chỉ số, gọi hàm và mũi tên thì bắt buộc là thành viên. Toán tử coi hai vế ngang nhau, như + và ==, thì là hàm tự do, để việc đổi kiểu ngầm áp dụng cho cả hai vế. Toán tử với luồng phải là hàm tự do vì vế trái không phải class của mình.
@detail
Ví dụ: `operator+` là thành viên thì `f + 1` được mà `1 + f` không được.
@follow Hàm tự do cần đọc phần private thì sao? :: Khai báo nó là friend, hoặc viết + dựa trên += là hàm public.
@trap Nói "cái nào cũng được".
@key
- sửa object: thành viên
- hai vế ngang hàng: hàm tự do
- luồng: hàm tự do

### [of-stream] [junior] Vì sao operator<< trả về std::ostream&?
@short
Để nối được nhiều lần in: cout << a << b nghĩa là lấy kết quả của cout << a rồi in tiếp b vào đó. Trả về tham chiếu vì luồng không copy được, và ta muốn in tiếp vào đúng luồng cũ. Với >> thì việc trả về luồng còn cho phép viết while (in >> x) để biết khi nào hết dữ liệu.
@detail
Tham số là `std::ostream&` thay vì một kiểu cụ thể để dùng được với file, màn hình và `std::ostringstream` trong test.
@follow Muốn lớp con tự in theo cách của nó thì làm sao? :: Cho operator<< gọi một hàm ảo print(os) const, rồi lớp con ghi đè hàm đó.
@trap In thẳng ra std::cout bên trong hàm.
@key
- nối chuỗi <<
- luồng không copy được
- while (in >> x)

### [of-spaceship] [middle] operator<=> giải quyết vấn đề gì?
@short
Trước C++20 muốn so sánh đủ sáu kiểu thì phải viết sáu hàm, dễ lệch nhau. Giờ em viết một hàm operator<=> trả về nhỏ hơn, bằng hay lớn hơn, và compiler suy ra các toán tử còn lại. Viết = default thì nó so từng thành viên theo thứ tự khai báo và sinh luôn operator==. Nếu tự viết <=> thì phải viết thêm ==.
@detail
Vì sao tự viết `<=>` thì không tự có `==`? Vì so bằng thường có cách nhanh hơn: hai `vector` khác kích thước là khác nhau ngay, không cần so phần tử nào.

Kiểu trả về: `strong_ordering`, `weak_ordering` (tương đương nhưng không giống hệt, như so chuỗi không phân biệt hoa thường), `partial_ordering` (có cặp không so được, như NaN).
@follow Class có thành viên double thì <=> mặc định trả về kiểu gì? :: partial_ordering. Khi đó mọi phép so với NaN đều ra false.
@trap Nghĩ rằng tự viết <=> là đủ, rồi ngạc nhiên vì a == b không biên dịch được.
@key
- một hàm thay cho sáu
- = default so từng thành viên
- tự viết <=> thì phải viết ==
- strong, weak, partial

### [of-bool] [middle] Vì sao operator bool nên để explicit?
@short
Vì bool tự đổi thành int. Không explicit thì các biểu thức vô nghĩa như file + 1 hay so sánh hai file đều biên dịch được và cho kết quả sai mà không ai biết. Với explicit, compiler chỉ tự gọi nó ở chỗ cần điều kiện như if, while, dấu !, nên vẫn viết được if (file).
@detail
`unique_ptr`, `shared_ptr`, `optional`, `function` và các luồng đều làm vậy.
@follow Vậy viết bool ok = file; có được không? :: Không, đó là đổi kiểu ngầm. Phải viết bool ok{file} hoặc static_cast<bool>(file).
@trap Nói explicit làm if (file) không dùng được.
@key
- bool đổi ngầm thành int
- if, while, ! vẫn được
- như unique_ptr, optional

### [of-cannot] [middle] Toán tử nào không nạp chồng được, và toán tử nào được nhưng không nên?
@short
Không được: hai chấm đôi, dấu chấm, chấm sao, hỏi chấm ba ngôi, sizeof, typeid. Được nhưng không nên: và, hoặc, dấu phẩy, vì bản tự viết là hàm nên luôn tính cả hai vế, mất tính dừng sớm. Cũng nên tránh toán tử lấy địa chỉ, vì code khác tin rằng nó trả về địa chỉ thật.
@detail
Vì có class nạp chồng `&`, thư viện chuẩn phải có `std::addressof` để lấy địa chỉ thật.
@follow Vì sao dấu chấm không được phép? :: Vì khi đó không còn cách nào chắc chắn để truy cập thành viên của chính object. Smart pointer dùng mũi tên cho object bên trong, và dấu chấm cho chính nó.
@trap Nói "mọi toán tử đều nạp chồng được".
@key
- :: . .* ?: sizeof typeid
- && || , mất dừng sớm
- & và std::addressof

### [of-hidden] [senior] Hidden friend là gì? Vì sao nhiều codebase yêu cầu viết toán tử kiểu đó?
@short
Là hàm friend được định nghĩa ngay trong thân class. Nó chỉ được tìm thấy qua tham số, tức là khi có ít nhất một toán hạng thuộc class đó. Nhờ vậy nó không xuất hiện trong mọi phép == của cả chương trình: compiler xét ít ứng viên hơn, biên dịch nhanh hơn, báo lỗi ngắn hơn, và không có chuyện đổi kiểu ngầm lôi nó vào chỗ không liên quan.
@detail
Cơ chế tìm qua tham số tên là **ADL** (argument-dependent lookup). Nó cũng là lý do `std::cout << x` tìm thấy `operator<<` trong `namespace std` mà bạn không cần `using`.
@follow Khi nào hidden friend không dùng được? :: Khi cần gọi hàm bằng tên đầy đủ, hoặc muốn giấu phần thân trong file .cpp. Khi đó khai báo hàm trong namespace và cho class khai báo friend.
@trap Nhầm hidden friend với hàm thành viên private.
@key
- friend định nghĩa trong class
- chỉ tìm thấy qua ADL
- ít ứng viên, biên dịch nhanh

### [of-temporaries] [senior] Biểu thức a + b + c + d với ma trận lớn chạy chậm. Vì sao, và bạn sửa thế nào?
@short
Mỗi dấu cộng tạo một ma trận tạm: cấp phát bộ nhớ và duyệt hết dữ liệu một lần. Ba dấu cộng là ba lần cấp phát, ba lượt duyệt. Cách đơn giản là nhận vế trái theo giá trị rồi dùng +=, để object tạm được move và dùng lại. Hoặc viết hẳn result += b, result += c. Thư viện toán như Eigen dùng expression template: dấu cộng chỉ ghi lại phép tính, tới lúc gán mới duyệt đúng một lượt.
@detail
Với `Matrix operator+(Matrix a, const Matrix& b) { a += b; return a; }`, chuỗi `a + b + c + d` chỉ cấp phát **một** lần: `a` được copy, các bước sau nhận object tạm bằng move.

Chú ý viết `return a;` thay vì `return a += b;`: `a += b` trả về tham chiếu lvalue nên kết quả bị **copy** thay vì move.
@follow Expression template có nhược điểm gì? :: Biên dịch lâu, lỗi khó đọc, và auto x = a + b giữ lại tham chiếu tới a, b thay vì một ma trận, nên có thể bị treo.
@trap Nói "compiler tự tối ưu hết các object tạm".
@key
- mỗi + một object tạm
- nhận theo giá trị, +=, return a
- expression template

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. `a + b` là lời gọi hàm. Chỉ nạp chồng khi ý nghĩa rõ ràng.
2. `+=` là thành viên và trả `*this`; `+` là hàm tự do dùng lại `+=`.
3. `operator<<` là hàm tự do, nhận và trả về `std::ostream&`.
4. `++x` trả tham chiếu, `x++` có tham số `int` giả và trả bản cũ.
5. C++20: `operator<=>` mặc định cho đủ sáu phép so sánh.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| operator overloading | Ó-pờ-rây-tờ âu-vờ-LÂU-đing | I overload operators only when the meaning is obvious. |
| friend function | f-REN(đ) phăng-shần | A friend function can access private members but has no this pointer. |
| short-circuit evaluation | sho(t) SƠ-kịt | An overloaded && loses short-circuit evaluation. |
| prefix and postfix | p-RI-phích, PÂU(s)-phích | The postfix version returns a copy of the old value. |
| three-way comparison | th-RI wây com-PE-ri-sần | The three-way comparison operator generates the other relational operators. |

**Đọc thêm:** [Nạp chồng toán tử](https://en.cppreference.com/w/cpp/language/operators) · [So sánh mặc định](https://en.cppreference.com/w/cpp/language/default_comparisons) · [friend](https://en.cppreference.com/w/cpp/language/friend)
