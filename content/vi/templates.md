# Template
@hook Template là công thức để compiler viết code cho bạn. Câu "vì sao template phải để trong header" gần như chắc chắn gặp, và câu trả lời đúng cho thấy bạn hiểu cách biên dịch.

## 1. Định nghĩa và cách hoạt động

- **Template**: khuôn để sinh hàm hoặc class theo kiểu. Bản thân nó **không** có lệnh máy.
- **Instantiation**: compiler thay tham số cụ thể vào và sinh code thật.
- **Specialization**: bản viết riêng cho một kiểu hoặc một nhóm kiểu.
- **Concept** (C++20): điều kiện có tên cho tham số template.

```diagram template-instances
1. Định nghĩa template: compiler mới chỉ kiểm tra cú pháp.
2. Gọi với `int`: compiler suy ra `T = int` và sinh ra `max<int>`.
3. Gọi với `double`: sinh thêm một hàm khác hẳn.
4. Hai đối số cho hai kiểu khác nhau: suy ra mâu thuẫn, không biên dịch được. Viết `max<double>(1, 2.5)`.
```

```cpp run
#include <iostream>

template <class T>
T largest(T a, T b) { return b > a ? b : a; }

template <class T, int N>
struct Stack {                                 // tham số có thể là số
    T data[N];
    int size = 0;
    static inline int pushes = 0;              // mỗi bản một biến riêng
    void push(const T& v) { data[size++] = v; ++pushes; }
};

int main() {
    std::cout << largest(3, 7) << " " << largest<double>(1, 2.5) << "\n";
    Stack<int, 4> a;
    Stack<int, 8> b;                           // kiểu khác với a
    a.push(1); a.push(2); b.push(3);
    std::cout << Stack<int, 4>::pushes << Stack<int, 8>::pushes << " " << sizeof(a) << " " << sizeof(b) << "\n";
}
```
```output
7 2.5
21 20 36
```

### Bên dưới: vì sao code nằm ở header?

Compiler xử lý từng file `.cpp` riêng. Muốn sinh `max<int>` trong `main.cpp`, nó phải **thấy thân** của template ngay lúc đó. Nếu thân nằm ở `max.cpp` thì `main.cpp` chỉ để lại một tên chưa có địa chỉ, còn `max.cpp` không biết ai cần `max<int>` nên không sinh ra. Kết quả: lỗi link `undefined reference`.

Nhiều file cùng sinh `max<int>` thì linker giữ lại một bản. Cách khác: khai báo `extern template` và sinh sẵn các kiểu cần trong một file `.cpp`.

### Bên dưới: chọn theo kiểu lúc biên dịch

```cpp run
#include <concepts>
#include <iostream>
#include <string>
#include <type_traits>

template <class T>
concept Number = std::integral<T> || std::floating_point<T>;

template <Number T>
std::string kind(const T&) { return "number"; }
template <class T>
std::string kind(const T&) { return "other"; }

template <class T>
std::string describe(const T& x) {
    if constexpr (std::is_pointer_v<T>) return "pointer to " + std::to_string(*x);   // nhánh sai bị bỏ hẳn
    else return kind(x);
}

int main() {
    int n = 5;
    std::cout << describe(n) << ", " << describe(&n) << ", " << describe(std::string("s")) << "\n";
}
```
```output
number, pointer to 5, other
```

`if constexpr` bỏ hẳn nhánh không dùng, nên `*x` không gây lỗi khi `T` là `int`.

## 2. Cách dùng và lưu ý

- Bắt đầu bằng code cho một kiểu cụ thể, rồi mới tổng quát hóa khi có kiểu thứ hai.
- Ràng buộc tham số bằng concept: lỗi ngắn hơn và hiện đúng chỗ gọi.
- Ưu tiên overload hơn specialization cho hàm.
- Phần code không phụ thuộc `T` thì tách ra hàm thường.

### Lỗi 1: thiếu `typename`, `template`

`typename T::value_type x;` cần `typename`, vì compiler chưa biết `T::value_type` là kiểu hay giá trị. C++20 bỏ yêu cầu này ở nhiều chỗ, như kiểu trả về, nhưng không phải trong thân hàm.

### Lỗi 2: specialization hàm không tham gia overload

```cpp run bad
#include <iostream>

template <class T> void f(T)  { std::cout << "T\n"; }
template <>        void f(int*) { std::cout << "special\n"; }     // chuyên biệt hóa của bản T
template <class T> void f(T*) { std::cout << "T*\n"; }

int main() {
    int x = 0;
    f(&x);
}
```
```output
T*
```

Compiler chọn giữa các **template gốc** trước, thấy `f(T*)` khớp hơn, rồi mới xem bản được chọn có specialization không. Viết hàm thường `void f(int*)` thì đúng ý.

### Lỗi 3: code phình to

`Matrix<double, 3, 4>` và `Matrix<double, 3, 5>` là hai bộ code riêng. Hàng trăm tổ hợp làm file chạy to lên, tốn instruction cache và thời gian biên dịch.

### Lỗi 4: `auto` và suy kiểu bỏ mất `const`, tham chiếu

`template <class T> void f(T x)`: gọi với `const int&` thì `T` là `int`. Muốn giữ thì viết `const T&` hoặc `T&&`.

## 3. So sánh

| | Template | Hàm ảo | Macro |
|---|---|---|---|
| Quyết định lúc | biên dịch | chạy | trước khi biên dịch |
| Kiểm tra kiểu | có | có | không |
| Inline | dễ | khó | luôn chèn chữ |
| Kích thước code | mỗi kiểu một bản | một bản | mỗi chỗ dùng một bản |
| Gỡ lỗi | được | được | rất khó |

| Cách ràng buộc | Từ | Ưu, nhược |
|---|---|---|
| SFINAE, `std::enable_if` | C++11 | chạy ở mọi nơi, khó đọc, lỗi dài |
| `if constexpr` | C++17 | gọn, khi khác nhau trong thân hàm |
| Concept, `requires` | C++20 | rõ nhất, tham gia chọn overload |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
