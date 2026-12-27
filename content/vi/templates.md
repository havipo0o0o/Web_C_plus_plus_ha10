# Template
@hook Template là công thức để compiler viết code cho bạn. Câu "vì sao template phải để trong header" gần như chắc chắn gặp, và câu trả lời đúng cho thấy bạn hiểu cách biên dịch.

## Tổng quan

Bạn viết hàm `largest` cho `int`. Rồi cần bản cho `double`, cho `std::string`, cho ngày tháng. Chép ra bốn lần thì bốn hàm giống hệt nhau, chỉ khác tên kiểu, và sửa một lỗi phải sửa bốn chỗ.

**Template** là cái khuôn: viết một lần, để trống chỗ ghi kiểu bằng chữ `T`. Khi ai đó dùng với `int`, compiler điền `int` vào chỗ trống và viết ra hàm thật. Giống khuôn bánh: khuôn không ăn được, cái bánh đổ ra mới ăn được. Bản thân template **không có lệnh máy nào** cho tới khi được dùng.

```map
Hàm template :: Một hàm viết một lần cho nhiều kiểu.
Class template :: Class có chỗ trống cho kiểu, như std::vector.
Instantiation và header :: Code thật sinh ra lúc nào, và vì sao phải để ở header.
Specialization :: Bản viết riêng cho vài kiểu đặc biệt.
if constexpr :: Chọn nhánh ngay lúc biên dịch.
Concepts và SFINAE :: Nói rõ kiểu nào được phép dùng.
Variadic template :: Nhận số lượng tham số bất kỳ.
```

Ba phần đầu là nền, phỏng vấn mức nào cũng hỏi. Bốn phần sau là các công cụ thêm vào khi các kiểu cần được đối xử khác nhau.

## 1. Hàm template

### Là gì

Hàm có một hoặc nhiều **kiểu để trống**. Dòng `template <class T>` báo rằng `T` là tên của chỗ trống. Viết `typename T` cũng được, ở đây hai từ như nhau.

```diagram template-instances
1. Định nghĩa template: compiler mới chỉ kiểm tra cú pháp.
2. Gọi với `int`: compiler suy ra `T = int` và sinh ra `max<int>`.
3. Gọi với `double`: sinh thêm một hàm khác hẳn.
4. Hai đối số cho hai kiểu khác nhau: suy ra mâu thuẫn, không biên dịch được. Viết `max<double>(1, 2.5)`.
```

### Cách dùng

```cpp run
#include <iostream>
#include <string>

template <class T>
T largest(T a, T b) { return b > a ? b : a; }

int main() {
    std::cout << largest(3, 7) << "\n";                           // T = int
    std::cout << largest(2.5, 1.5) << "\n";                       // T = double
    std::cout << largest<std::string>("pear", "apple") << "\n";   // ghi rõ T
    std::cout << largest<double>(1, 2.5) << "\n";  // 1 đổi thành 1.0
}
```
```output
7
2.5
pear
2.5
```

### Bên dưới

Hai dòng đầu không ghi `T`. Compiler nhìn đối số rồi tự đoán, gọi là **suy kiểu** (template argument deduction).

Khi tham số viết theo giá trị (`T a`), compiler bỏ `const` và dấu `&`: đưa vào một `const int&` thì `T` vẫn là `int`. Muốn giữ lại thì viết `const T&` hoặc `T&&`.

### Lỗi hay gặp

**Hai đối số khác kiểu.** `largest(1, 2.5)`: đối số đầu bảo `T` là `int`, đối số sau bảo là `double`. Compiler không chọn thay bạn, nó báo lỗi. Ghi rõ `largest<double>`.

**Đưa chuỗi ký tự vào.** `largest("pear", "apple")` suy ra `T = const char*`, nên phép `>` so sánh **địa chỉ** chứ không so chữ. Biên dịch được, chạy ra kết quả vô nghĩa. Ghi rõ `largest<std::string>`.

## 2. Class template

### Là gì

Class có chỗ trống. `std::vector<T>` là class template, còn `std::vector<int>` mới là một class thật. `vector<int>` và `vector<double>` là **hai class khác nhau**, không họ hàng gì.

Chỗ trống có thể là kiểu, cũng có thể là **con số**, như số `4` trong `std::array<int, 4>`.

### Cách dùng

```cpp run
#include <iostream>

template <class T, int N>
class Stack {
    T data[N];
    int count = 0;
public:
    static inline int pushes = 0;         // mỗi Stack<...> có một biến riêng
    bool push(const T& v) {
        if (count == N) return false;     // đầy
        data[count++] = v;
        ++pushes;
        return true;
    }
    int size() const { return count; }
};

int main() {
    Stack<int, 2> a;
    Stack<double, 8> b;
    a.push(1);
    a.push(2);
    std::cout << a.push(3) << "\n";
    b.push(1.5);
    std::cout << a.size() << " " << b.size() << "\n";
    std::cout << Stack<int, 2>::pushes << " " << Stack<double, 8>::pushes << "\n";
    std::cout << sizeof(a) << " " << sizeof(b) << "\n";
}
```
```output
0
2 1
2 1
12 72
```

Đọc hai dòng cuối: biến `static` đếm riêng cho từng class, và kích thước cũng khác nhau. Đó là bằng chứng `Stack<int, 2>` và `Stack<double, 8>` là hai class.

### Bên dưới

Hàm thành viên chỉ được sinh ra **khi có người gọi**. Nhờ vậy một kiểu thiếu phép `<` vẫn để trong `std::list` được, miễn là bạn không gọi `sort()`.

### Lỗi hay gặp

**Thiếu `typename`.** Trong template, compiler chưa biết `T::value_type` là một kiểu hay một biến, nên phải nói cho nó:

```cpp
template <class C>
void f(const C& c) {
    typename C::value_type first = *c.begin();   // thiếu typename: lỗi
}
```

C++20 cho bỏ `typename` ở những chỗ chỉ có thể là kiểu: kiểu trả về của hàm, kiểu của thành viên, sau `using X =`. Khai báo **biến trong thân hàm** thì vẫn phải viết. Cùng lý do đó, đôi khi phải viết `obj.template get<int>()`: nếu không, compiler hiểu dấu `<` là phép so sánh.

## 3. Instantiation và header

### Là gì

**Instantiation** là lúc compiler thay `T` bằng kiểu thật và sinh ra code. Việc này xảy ra ở **nơi dùng**, và ngay lúc đó compiler phải **nhìn thấy toàn bộ thân** của template.

Đó là lý do định nghĩa template nằm ở **header**.

### Cách dùng

Thử làm như hàm thường, khai báo ở `.h` và viết thân ở `.cpp`:

```cpp bad
// max.h
template <class T> T largest(T a, T b);        // chỉ khai báo

// max.cpp
template <class T> T largest(T a, T b) { return b > a ? b : a; }

// main.cpp
#include "max.h"
int main() { return largest(1, 2); }           // lỗi link: undefined reference
```

Sửa bằng cách chuyển thân hàm vào `max.h`. Vậy là đủ.

### Bên dưới

Đi theo từng file, nhớ rằng compiler xử lý **từng file `.cpp` riêng**:

1. `main.cpp`: thấy khai báo nhưng không thấy thân, nên không sinh được `largest<int>`. Nó để lại cái tên và tin rằng file khác có.
2. `max.cpp`: thấy thân, nhưng trong file này không ai dùng với `int`. Không có đơn đặt hàng thì không sinh gì.
3. Linker: đi tìm `largest<int>` và không thấy ở đâu cả.

Còn nếu nhiều file cùng sinh ra `largest<int>` thì sao? Template được miễn luật "một định nghĩa", giống hàm `inline`: linker giữ lại một bản.

### Khi nào dùng

Có một cách để thân nằm ở `.cpp`: khi biết trước vài kiểu cần dùng, đặt hàng sẵn trong `max.cpp` bằng dòng `template int largest<int>(int, int);`. Đó là **explicit instantiation**. Ghép với `extern template` ở header, cách này giúp dự án lớn biên dịch nhanh hơn.

### Lỗi hay gặp

**Code phình to.** `Matrix<double, 3, 4>` và `Matrix<double, 3, 5>` là hai bộ code riêng. Vài trăm tổ hợp thì file chạy to lên và biên dịch lâu. Thứ tự xử lý:

1. Đo trước: `-ftime-trace` của Clang cho biết template nào tốn thời gian.
2. Tách phần không phụ thuộc `T` ra hàm thường.
3. Dùng `extern template` cho các kiểu hay gặp, bớt `#include` trong header.

## 4. Specialization

### Là gì

Khuôn chung hợp với hầu hết kiểu, trừ vài kiểu cần cách làm riêng. **Specialization** là bản viết riêng đó:

- **Full**: ấn định mọi chỗ trống, ví dụ "đúng kiểu `bool`".
- **Partial**: ấn định một phần, ví dụ "mọi con trỏ `T*`". Chỉ class template mới có.

### Cách dùng

```cpp run
#include <iostream>

template <class T> struct Kind       { static constexpr const char* name = "value"; };
template <class T> struct Kind<T*>   { static constexpr const char* name = "pointer"; };
template <>        struct Kind<bool> { static constexpr const char* name = "yes or no"; };

int main() {
    std::cout << Kind<int>::name << "\n";       // bản chung
    std::cout << Kind<int*>::name << "\n";      // partial: mọi con trỏ
    std::cout << Kind<bool>::name << "\n";      // full: chỉ bool
}
```
```output
value
pointer
yes or no
```

Compiler luôn chọn bản **cụ thể nhất** khớp với kiểu.

### Khi nào dùng

Hay gặp nhất: viết `std::hash<MyKey>` để kiểu của bạn làm khóa cho `unordered_map`. Với **hàm** thì nên dùng overload thay vì specialization, vì lý do dưới đây.

### Lỗi hay gặp

**Specialization của hàm không tham gia chọn overload.** Kết quả trái với trực giác:

```cpp bad run
#include <iostream>

template <class T> void f(T)    { std::cout << "T\n"; }
// bản riêng của f(T)
template <>        void f(int*) { std::cout << "special\n"; }
template <class T> void f(T*)   { std::cout << "T*\n"; }

int main() {
    int x = 0;
    f(&x);
}
```
```output
T*
```

Compiler chọn giữa các **khuôn gốc** trước: `f(T)` và `f(T*)`. Khuôn thứ hai khớp hơn nên thắng. Bản "special" thuộc về khuôn thứ nhất, vốn đã thua, nên không ai nhìn tới. Viết hàm thường `void f(int*)` thì ra đúng ý.

**`std::vector<bool>`.** Đây là một specialization nổi tiếng vì gây phiền. Nó nén mỗi phần tử thành một bit, nên không lấy được địa chỉ của phần tử, và `auto x = v[0];` cho một object đại diện chứ không phải `bool`.

## 5. if constexpr

### Là gì

Lệnh `if` có điều kiện được tính **lúc biên dịch** (C++17). Trong template, nhánh không được chọn bị **bỏ hẳn**, không sinh code, và được phép chứa code không hợp lệ với kiểu hiện tại.

### Cách dùng

```cpp run
#include <iostream>
#include <string>
#include <type_traits>

template <class T>
std::string text(const T& x) {
    if constexpr (std::is_pointer_v<T>)
        return "pointer to " + text(*x);          // *x chỉ có nghĩa với con trỏ
    else if constexpr (std::is_arithmetic_v<T>)
        return std::to_string(x);
    else
        return std::string(x);
}

int main() {
    int n = 5;
    std::cout << text(n) << "\n" << text(&n) << "\n" << text("hi") << "\n";
}
```
```output
5
pointer to 5
hi
```

### Bên dưới

Bỏ chữ `constexpr` đi là không biên dịch được. Với `if` thường, **cả ba nhánh** đều phải hợp lệ cho mọi kiểu. Khi `T` là `int` thì `*x` là lỗi, dù nhánh đó không bao giờ chạy.

### Khi nào dùng

Khi các kiểu chỉ khác nhau một đoạn trong thân hàm. Trước C++17, chỗ này phải viết nhiều overload với những thủ thuật khó đọc.

### Lỗi hay gặp

**Quên `else`.** Viết `if constexpr (...) return a; return b;` thì dòng `return b;` không thuộc nhánh nào, nên nó vẫn được biên dịch với mọi kiểu. Phải có `else` thì nó mới bị bỏ.

## 6. Concepts và SFINAE

### Là gì

Khuôn `largest` nhận mọi kiểu, kể cả kiểu không có phép `>`. Khi đó lỗi hiện ra sâu bên trong thân hàm, dài và khó hiểu. Có hai cách nói "khuôn này chỉ dành cho kiểu thỏa điều kiện":

- **Concept** (C++20): một điều kiện có **tên**, ghi ngay ở khai báo.
- **SFINAE** (*substitution failure is not an error*): thủ thuật cũ, làm cùng việc đó bằng đường vòng.

### Cách dùng

```cpp run
#include <concepts>
#include <iostream>
#include <string>

template <class T>
concept Number = std::integral<T> || std::floating_point<T>;

template <Number T>
T half(T x) { return x / 2; }                          // chỉ nhận số

template <class T>
concept HasSize = requires(const T& t) { t.size(); };  // có hàm size() là được

void info(const auto&)           { std::cout << "no size\n"; }
void info(const HasSize auto& c) { std::cout << "size " << c.size() << "\n"; }

int main() {
    std::cout << half(9) << " " << half(9.0) << "\n";
    info(42);
    info(std::string("hello"));
    // half(std::string("x"));     // lỗi ngắn gọn: constraints not satisfied
}
```
```output
4 4.5
no size
size 5
```

Với chuỗi `"hello"`, cả hai bản `info` đều gọi được. Compiler chọn bản có **điều kiện chặt hơn**.

### Bên dưới

SFINAE viết cùng ý với `half` như sau:

```cpp
template <class T, class = std::enable_if_t<std::is_arithmetic_v<T>>>
T half(T x) { return x / 2; }
```

Thử thay `T = std::string`: điều kiện sai nên `enable_if_t` không tồn tại, tức là việc thay kiểu vào **khai báo** bị hỏng. Luật SFINAE nói: đừng báo lỗi, chỉ **gạch bản này khỏi danh sách**. Khi không còn bản nào gọi được, compiler mới báo lỗi.

### Khi nào dùng

- C++20: concept, cho mọi trường hợp.
- C++17: `if constexpr` khi khác nhau trong thân hàm, `enable_if` khi cần chọn giữa các overload.

### Lỗi hay gặp

**Trông chờ SFINAE bắt lỗi trong thân hàm.** Luật này chỉ áp dụng cho phần **khai báo**. Lỗi trong thân hàm vẫn là lỗi biên dịch.

**Đặt điều kiện theo tên kiểu.** Hãy hỏi "kiểu này **làm được gì**" (`HasSize`), đừng hỏi "có phải `vector` hay `string` không". Kiểu mới có `size()` sẽ tự dùng được.

## 7. Variadic template

### Là gì

Khuôn nhận **số lượng tham số bất kỳ**. `class... Ts` là một gói kiểu, `Ts... xs` là một gói giá trị. Dấu `...` đọc là "và cứ thế". Tên gọi chung là **parameter pack**.

### Cách dùng

```cpp run
#include <iostream>
#include <string>

template <class... Ts>
auto sum(Ts... xs) { return (xs + ...); }         // x1 + (x2 + x3)

template <class... Ts>
void print(const Ts&... xs) {
    ((std::cout << xs << " "), ...);              // làm lần lượt cho từng phần tử
    std::cout << "(" << sizeof...(xs) << ")\n";
}

int main() {
    std::cout << sum(1, 2, 3.5) << "\n";
    print("age", 30, 'x', std::string("ok"));
}
```
```output
6.5
age 30 x ok (4)
```

Cách viết `(xs + ...)` tên là **fold expression** (C++17): đặt một toán tử vào giữa mọi phần tử của gói.

### Bên dưới

Trước C++17 phải đệ quy: xử lý phần tử đầu, rồi gọi lại chính hàm đó với phần còn lại, tới khi gói rỗng.

Vị trí của `...` quyết định thứ tự. `(... - xs)` gom từ trái: `(a - b) - c`. `(xs - ...)` gom từ phải: `a - (b - c)`. Với phép cộng số nguyên thì như nhau, với phép trừ thì khác hẳn.

### Khi nào dùng

Hàm chuyển tiếp tham số cho hàm khác: `make_unique`, `emplace_back`, `std::thread`. Chúng viết `f(std::forward<Args>(args)...)`: chuyển tiếp từng tham số, giữ nguyên loại. Xem [Move semantics](#/vi/l/move-semantics).

### Lỗi hay gặp

**Gói rỗng.** `sum()` không biên dịch được, vì phép cộng của không phần tử nào thì ra gì? Cho nó giá trị đầu: `(0 + ... + xs)`.

## 8. Kết hợp và so sánh

**Template so với hai cách khác:**

| | Template | Hàm ảo | Macro |
|---|---|---|---|
| Quyết định lúc | biên dịch | chạy | trước khi biên dịch |
| Kiểm tra kiểu | có | có | không |
| Inline | dễ | khó | luôn chèn chữ |
| Lượng code | mỗi kiểu một bản | một bản | mỗi chỗ dùng một bản |

Generics của Java khác ở chỗ chỉ có **một** bản code chung cho mọi kiểu, và kiểu bị xóa lúc chạy. C++ sinh bản riêng nên nhanh hơn và dùng được với `int`, đổi lại code to hơn.

**Kiểu cần đối xử khác nhau thì dùng gì?**

| Tình huống | Dùng |
|---|---|
| chỉ khác một đoạn trong thân hàm | `if constexpr` |
| khác hẳn cách làm, với hàm | overload, kèm concept |
| khác hẳn cách làm, với class | specialization |
| chặn kiểu không phù hợp | concept |

**Một ví dụ gom lại.** Hàm in được số, chuỗi, và cả container lồng nhau:

```cpp run
#include <concepts>
#include <iostream>
#include <string>
#include <vector>

template <class T>
concept Range = requires(const T& t) { t.begin(); t.end(); };

template <class T>
void show(const T& x) {
    if constexpr (std::same_as<T, std::string>) std::cout << '"' << x << '"';
    else if constexpr (Range<T>) {
        std::cout << "[ ";
        // dùng lại khuôn này cho phần tử
        for (const auto& e : x) { show(e); std::cout << " "; }
        std::cout << "]";
    }
    else std::cout << x;
}

template <class... Ts>
void showAll(const Ts&... xs) { ((show(xs), std::cout << "\n"), ...); }

int main() {
    std::vector<std::vector<int>> grid{{1, 2}, {3}};
    showAll(42, std::string("hi"), grid);
}
```
```output
42
"hi"
[ [ 1 2 ] [ 3 ] ]
```

`showAll` nhận ba tham số khác kiểu (variadic). Với `grid`, compiler sinh `show` cho `vector<vector<int>>`, bên trong nó cần `show` cho `vector<int>`, rồi `show` cho `int`. `std::string` cũng có `begin()` và `end()`, nên nhánh của nó phải đứng trước nhánh `Range`.

## 9. Câu hỏi phỏng vấn

### [tp-what] [fresher] Template là gì? Cho ví dụ.
@short
Là khuôn để compiler sinh hàm hoặc class cho từng kiểu, nhờ đó viết một lần dùng được cho nhiều kiểu mà vẫn kiểm tra kiểu đầy đủ. Ví dụ vector<int> và vector<string> sinh từ cùng một template. Mọi việc xảy ra lúc biên dịch, nên không tốn gì lúc chạy.
@detail
Tham số có thể là kiểu, số (`std::array<int, 5>`), hoặc một template khác.
@follow Khác gì với generics của Java? :: Java có một bản code dùng chung và xóa kiểu lúc chạy. C++ sinh một bản riêng cho mỗi kiểu, nên nhanh hơn và dùng được với int, nhưng code to hơn.
@trap Nói template chọn kiểu lúc chạy.
@key
- khuôn sinh code theo kiểu
- lúc biên dịch
- vector<int>, std::array

### [tp-header] [fresher] Vì sao định nghĩa template thường đặt trong header?
@short
Vì compiler phải thấy toàn bộ thân template tại nơi dùng thì mới sinh được code cho kiểu đó. Nếu để thân trong file cpp khác, mỗi file được biên dịch riêng nên không ai sinh ra bản cần dùng, và gặp lỗi undefined reference lúc link. Nếu biết trước các kiểu thì có thể sinh tường minh trong file cpp.
@detail
Sinh tường minh: `template class Matrix<double>;` trong `matrix.cpp`. Người dùng chỉ thấy khai báo, biên dịch nhanh hơn.
@follow Nhiều file cùng sinh ra một hàm template có bị lỗi trùng định nghĩa không? :: Không. Template được miễn như hàm inline: linker giữ một bản.
@trap Nói "vì chuẩn bắt buộc".
@key
- cần thấy thân tại nơi dùng
- mỗi file biên dịch riêng
- sinh tường minh

### [tp-spec] [junior] Template specialization là gì? Full và partial khác nhau thế nào?
@short
Là viết bản riêng cho một số kiểu. Full specialization ấn định mọi tham số, ví dụ cho đúng kiểu bool. Partial chỉ ấn định một phần, ví dụ cho mọi con trỏ T*. Class template có cả hai, hàm template chỉ có full. Với hàm thì em ưu tiên overload vì dễ đoán hơn.
@detail
Ví dụ nổi tiếng: `std::vector<bool>` lưu mỗi phần tử một bit, nên `v[0]` không trả về `bool&`. `std::hash<MyType>` là chỗ bạn hay tự viết specialization.
@follow Vì sao vector<bool> bị chê? :: Nó không hoạt động như các vector khác: không lấy được con trỏ tới phần tử, và auto x = v[0] là một object đại diện chứ không phải bool.
@trap Nói hàm template có partial specialization.
@key
- full: mọi tham số
- partial: một phần, chỉ cho class
- hàm thì overload

### [tp-typename] [junior] Khác nhau giữa class và typename trong template? Khi nào bắt buộc typename?
@short
Khi khai báo tham số thì hai từ như nhau. typename bắt buộc khi viết một tên kiểu nằm bên trong tham số template, như typename T::value_type, vì compiler chưa biết đó là kiểu hay biến. Từ C++20 nhiều chỗ hiển nhiên là kiểu thì được bỏ.
@detail
Nếu thiếu, `T::x * p;` bị hiểu là phép nhân chứ không phải khai báo con trỏ.
@follow Vì sao đôi khi phải viết obj.template get<int>()? :: Cùng lý do: compiler không biết get là template nên hiểu dấu < là phép so sánh.
@trap Nói class chỉ nhận class, typename nhận mọi kiểu.
@key
- như nhau ở tham số
- tên phụ thuộc cần typename
- không biết là kiểu hay giá trị

### [tp-sfinae] [middle] SFINAE là gì? Concepts thay thế nó thế nào?
@short
SFINAE nghĩa là thay kiểu vào khai báo mà lỗi thì compiler bỏ qua bản đó, không báo lỗi. Người ta dùng nó với enable_if để bật tắt overload theo kiểu. Concepts làm việc đó bằng điều kiện có tên ghi ngay trong khai báo, nên dễ đọc, báo lỗi ngắn, và bản ràng buộc chặt hơn được ưu tiên.
@detail
Chỉ lỗi trong **khai báo** mới được bỏ qua. Lỗi trong thân hàm vẫn là lỗi biên dịch.

Bốn cách viết concept: `template <std::integral T>`, `requires std::integral<T>`, `void f(std::integral auto x)`, và `requires` cuối hàm.
@follow Dự án C++17 thì dùng gì? :: if constexpr cho phần khác nhau trong thân hàm, enable_if hoặc void_t cho việc chọn overload.
@trap Chỉ đọc được tên đầy đủ của SFINAE.
@key
- thay kiểu lỗi thì bỏ qua
- enable_if
- concept: rõ, lỗi ngắn, có thứ tự ưu tiên

### [tp-ifconstexpr] [middle] if constexpr khác if thường thế nào?
@short
Điều kiện được tính lúc biên dịch, và trong template nhánh không chọn bị bỏ hẳn, không được sinh code. Nhờ vậy nhánh đó được phép chứa code không hợp lệ với kiểu hiện tại. Với if thường, cả hai nhánh đều phải biên dịch được dù điều kiện là hằng.
@detail
Ngoài template, nhánh bị bỏ vẫn phải đúng cú pháp và đúng kiểu.

Muốn báo lỗi khi không nhánh nào khớp: `static_assert(!sizeof(T), "unsupported type");`. Từ C++23 thì `static_assert(false)` trong nhánh bị bỏ cũng được.
@follow Nó thay được cái gì trước đây? :: Phần lớn trường hợp phải viết nhiều overload với tag dispatch hoặc enable_if.
@trap Nói chỉ khác ở tốc độ.
@key
- lúc biên dịch
- bỏ hẳn nhánh kia
- nhánh kia được phép không hợp lệ

### [tp-variadic] [senior] Variadic template và fold expression hoạt động thế nào?
@short
Variadic template nhận số tham số bất kỳ, gọi là parameter pack. Trước C++17 phải đệ quy: xử lý phần tử đầu rồi gọi lại với phần còn lại. Fold expression áp một toán tử lên cả gói trong một biểu thức, như cộng tất cả. make_unique, emplace_back và tuple đều dựa vào nó, thường kèm perfect forwarding.
@detail
`template <class... A> auto sum(A... a) { return (a + ... + 0); }`

Gọi hàm cho từng phần tử, đúng thứ tự: `(f(a), ...);`
@follow (... - a) và (a - ...) khác nhau thế nào? :: Cái đầu gom từ trái, ((a1 - a2) - a3). Cái sau gom từ phải, a1 - (a2 - a3).
@trap Nhầm với va_list của C, thứ không kiểm tra kiểu.
@key
- parameter pack
- đệ quy trước C++17
- fold expression
- kết hợp std::forward

### [tp-bloat] [senior] Dự án dùng nhiều template bị biên dịch chậm và file to. Bạn làm gì?
@short
Em đo trước: -ftime-trace của Clang cho biết template nào tốn thời gian, còn công cụ như bloaty cho biết hàm nào to. Rồi đưa phần không phụ thuộc kiểu ra hàm thường, dùng extern template cho các kiểu hay dùng, giảm include trong header, và thay template bằng type erasure ở ranh giới không cần nhanh.
@detail
Ví dụ tách phần chung: `vector<T*>` có thể dùng chung cài đặt của `vector<void*>`.

Precompiled header và module của C++20 cũng giúp, nhưng không sửa được nguyên nhân.
@follow Linker có tự gộp các hàm giống nhau không? :: Có thể. lld và gold có identical code folding, --icf, gộp các hàm có mã máy giống hệt nhau.
@trap Đề nghị bỏ hết template.
@key
- đo bằng -ftime-trace
- tách phần không phụ thuộc T
- extern template
- type erasure ở ranh giới

## 10. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Template là khuôn; code chỉ sinh ra khi dùng với kiểu cụ thể.
2. Thân template phải thấy được tại nơi dùng, nên đặt ở header.
3. Hàm: ưu tiên overload hơn specialization.
4. C++20 dùng concept thay cho `enable_if`.
5. `if constexpr` bỏ hẳn nhánh không chọn.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| instantiation | in-stan-si-ÊY-shừn | The compiler does the instantiation at the point of use. |
| specialization | s-pe-shờ-lai-ZÊY-shừn | I wrote a specialization of std::hash. |
| deduce | đi-ĐIUS | The compiler deduces T from the argument. |
| constraint | cờn-STRÊYN(t) | A concept puts a constraint on the type. |
| code bloat | câuđ blâut | Too many instantiations cause code bloat. |

**Đọc thêm:** [Templates](https://en.cppreference.com/w/cpp/language/templates) · [Constraints and concepts](https://en.cppreference.com/w/cpp/language/constraints) · [ISO C++ FAQ: Templates](https://isocpp.org/wiki/faq/templates)
