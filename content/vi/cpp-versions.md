# Từ C++11 tới C++26 có gì mới
@hook "Dự án của bạn dùng C++ mấy? Có gì hay?" là câu gần như chắc chắn gặp. Trả lời tốt là nói được **vấn đề** mà mỗi tính năng giải quyết, không phải đọc thuộc một danh sách.

## Tổng quan

Từ 2011, cứ **ba năm** có một phiên bản C++ mới: 11, 14, 17, 20, 23, 26. Bản mới gần như không phá code cũ, nên bạn có thể nâng dần.

Không cần thuộc hết. Cho phỏng vấn, hãy nắm chắc theo thứ tự này:

1. **C++11**: bắt buộc. Người phỏng vấn coi đây là C++ bình thường.
2. **C++17**: phần lớn dự án hiện nay dùng bản này.
3. **C++20**: nói được bốn tính năng lớn là gì và giải quyết việc gì.
4. **C++23 và C++26**: biết tên vài thứ là điểm cộng.

```map
Phiên bản hoạt động thế nào :: -std, giá trị mặc định của compiler, và cách hỏi một tính năng có chưa.
C++11, nền móng :: Những thứ người phỏng vấn coi là C++ bình thường.
C++14 và C++17 :: Gọn hơn và ít chỗ sai hơn.
C++20, bước lớn thứ hai :: Concepts, ranges, và rất nhiều thứ nhỏ dùng hằng ngày.
Coroutine :: Hàm có thể dừng giữa chừng rồi chạy tiếp.
Module :: Thay cho #include.
C++23 và C++26 :: Vài cái tên đáng biết.
```

## 1. Phiên bản hoạt động thế nào

### Là gì

Chuẩn C++ là một **văn bản**. Compiler làm theo văn bản đó, mỗi nơi một tốc độ. Vì vậy có ba câu hỏi khác nhau:

- Chuẩn có tính năng đó từ năm nào?
- Compiler của bạn đã hỗ trợ chưa?
- Bạn đã **bật** chuẩn đó chưa, bằng cờ `-std=c++20`?

```diagram cpp-timeline
1. **C++11** đổi cách viết C++: move, smart pointer, lambda, `auto`, thread.
2. **C++14 và C++17** làm cho gọn: `make_unique`, structured binding, `optional`, `string_view`, `if constexpr`.
3. **C++20** là bước lớn thứ hai: concepts, ranges, coroutine, module.
4. **C++23** bổ sung thư viện, **C++26** thêm reflection và contracts.
```

### Cách dùng

```cpp run
#include <iostream>
#include <version>                       // các macro cho biết thư viện có gì

int main() {
    std::cout << __cplusplus << "\n";    // 201703 là C++17, 202002 là C++20
#ifdef __cpp_lib_expected
    std::cout << "std::expected\n";
#else
    std::cout << "no std::expected\n";   // có từ C++23, còn đây đang bật C++20
#endif
}
```
```output
202002
no std::expected
```

Dùng macro kiểu `__cpp_lib_expected`, đừng so phiên bản compiler. Nó trả lời đúng câu bạn cần hỏi.

### Bên dưới

Có hai loại tính năng:

- **Ngôn ngữ** (lambda, concepts): chỉ cần compiler đủ mới.
- **Thư viện** (`std::format`): cần cả thư viện chuẩn đủ mới, **trên cả máy chạy**. Biên dịch ở máy mới rồi đem sang máy cũ sẽ gặp lỗi `GLIBCXX_3.4.30 not found`.

Nếu không ghi `-std`: GCC 11 tới 15 dùng C++17, từ GCC 16 dùng C++20. Hãy luôn ghi rõ trong file build.

### Lỗi hay gặp

**Nói "em biết C++20" rồi chỉ kể được `auto`.** Hãy chọn hai tính năng bạn thật sự đã dùng và kể một tình huống.

**Nhầm năm.** `make_unique` là C++14, không phải 11. `optional` là 17. `span` và `format` là 20. `expected` và `print` là 23.

## 2. C++11, nền móng

### Là gì

| Tính năng | Trước đó khổ thế nào | Học ở bài |
|---|---|---|
| `unique_ptr`, `shared_ptr` | tự `delete`, quên là rò rỉ | [Smart pointer](#/vi/l/smart-pointers) |
| move semantics | trả về `vector` lớn là sao chép hết | [Move](#/vi/l/move-semantics) |
| lambda | phải viết class chỉ để đưa vào `std::sort` | [Lambda](#/vi/l/lambda-function) |
| `auto`, range-for | viết tên kiểu iterator dài cả dòng | [auto](#/vi/l/init-auto) |
| `nullptr` | `NULL` là số 0, gọi nhầm hàm nhận `int` | [Con trỏ](#/vi/l/pointers-references) |
| `thread`, `mutex`, `atomic` | mỗi hệ điều hành một thư viện | [Race, mutex](#/vi/l/race-mutex) |
| `override`, `final` | gõ sai một chữ là thành hàm mới | [Hàm ảo](#/vi/l/virtual-vtable) |
| `enum class`, `constexpr`, `static_assert` | macro và số nguyên trần | [Macro, const](#/vi/l/macro-inline-constexpr) |

### Cách dùng

Cùng một việc, trước và sau C++11:

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct ByLength {  // C++98: cả một class cho một phép so sánh
    bool operator()(const std::string& a, const std::string& b) const { return a.size() < b.size(); }
};

int main() {
    std::vector<std::string> v;                            // C++98
    v.push_back("ccc"); v.push_back("a"); v.push_back("bb");
    std::sort(v.begin(), v.end(), ByLength());
    for (std::vector<std::string>::const_iterator it = v.begin(); it != v.end(); ++it) std::cout << *it << " ";

    std::vector<std::string> w{"ccc", "a", "bb"};          // C++11
    std::sort(w.begin(), w.end(), [](const std::string& a, const std::string& b) { return a.size() < b.size(); });
    for (const auto& s : w) std::cout << s << " ";
    std::cout << "\n";
}
```
```output
a bb ccc a bb ccc 
```

### Bên dưới

**range-for** chỉ là cách viết gọn. Compiler đổi `for (auto x : v)` thành:

```cpp
auto&& r = v;                            // giữ thứ đứng sau dấu hai chấm
auto it = r.begin(), end = r.end();      // chỉ hỏi end một lần
for (; it != end; ++it) {
    auto x = *it;
    // thân vòng lặp
}
```

Từ đó suy ra được hai điều. Class nào có `begin()` và `end()` đều dùng được. Và thêm bớt phần tử của `v` trong vòng lặp là nguy hiểm, vì `it` và `end` đã được lấy từ trước.

### Lỗi hay gặp

**Lặp trên một phần của object tạm:**

```cpp bad
// items() trả về tham chiếu vào bên trong Report
for (int x : loadReport().items())
    use(x);
```

Tới C++20, chỉ kết quả cuối cùng được giữ sống. Object `Report` tạm bị hủy **trước khi** vòng lặp chạy, nên `x` đọc vùng nhớ đã trả. C++23 sửa điều này bằng cách giữ mọi object tạm tới hết vòng lặp. Với chuẩn cũ hơn, hãy lưu `Report` vào một biến trước.

## 3. C++14 và C++17

### Là gì

**C++14** nhỏ: `std::make_unique`, lambda có tham số `auto`, hàm trả về `auto`, dấu `'` trong số (`1'000'000`).

**C++17** là bản đa số dự án đang dùng:

| Tính năng | Dùng để |
|---|---|
| structured binding | `auto [name, age] = person;` |
| `if` có khởi tạo | biến chỉ sống trong `if` |
| `std::optional`, `std::variant` | "có thể không có giá trị", "một trong vài kiểu" |
| `std::string_view` | đọc chuỗi mà không sao chép |
| `if constexpr` | bỏ hẳn một nhánh lúc biên dịch |
| `inline` cho biến | định nghĩa biến toàn cục ngay trong header |
| `std::filesystem` | đường dẫn, duyệt thư mục |
| `[[nodiscard]]` | cảnh báo khi quên dùng kết quả |

### Cách dùng

```cpp run
#include <iostream>
#include <map>
#include <optional>
#include <string>
#include <type_traits>

std::optional<int> findAge(const std::map<std::string, int>& m, const std::string& name) {
    // it chỉ sống trong if này
    if (auto it = m.find(name); it != m.end()) return it->second;
    return std::nullopt;
}

template <class T>
std::string show(const T& x) {
    if constexpr (std::is_same_v<T, std::string>) return "'" + x + "'";
    else return std::to_string(x);  // với string, nhánh này không được biên dịch
}

int main() {
    std::map<std::string, int> ages{{"An", 20}, {"Binh", 25}};
    for (const auto& [name, age] : ages) std::cout << show(name) << show(age) << " ";
    std::cout << findAge(ages, "Chi").value_or(-1) << "\n";
}
```
```output
'An'20 'Binh'25 -1
```

### Bên dưới

C++17 còn đổi một điều không nhìn thấy: `return Widget();` **chắc chắn** không sao chép, cũng không move. Object được tạo thẳng ở chỗ người gọi. Trước đó đây chỉ là tối ưu mà compiler được phép làm.

### Lỗi hay gặp

**`if` thường thay cho `if constexpr`.** Với `if` thường, cả hai nhánh đều phải biên dịch được cho mọi `T`, nên `std::to_string(x)` với `x` là chuỗi sẽ báo lỗi.

## 4. C++20, bước lớn thứ hai

### Là gì

**Bốn tính năng lớn**, nên thuộc:

| | Giải quyết việc gì |
|---|---|
| **Concepts** | nói rõ template cần kiểu thế nào, lỗi biên dịch ngắn lại |
| **Ranges** | nối các bước lọc, biến đổi mà không cần biến tạm |
| **Coroutine** | hàm tạm dừng được, viết code bất đồng bộ như code tuần tự |
| **Module** | thay `#include`, biên dịch nhanh hơn, macro không lọt ra ngoài |

**Những thứ nhỏ nhưng dùng hằng ngày:** `std::span`, `std::format`, `operator<=>`, `std::jthread`, designated initializers, `contains()` cho `map` và `set`, `starts_with()` cho chuỗi, `std::erase_if`.

### Cách dùng

```cpp run
#include <concepts>
#include <iostream>
#include <ranges>
#include <vector>

template <std::integral T>                                 // chỉ nhận số nguyên
T gcd(T a, T b) { return b == 0 ? a : gcd(b, a % b); }

struct Version {
    int major, minor;
    auto operator<=>(const Version&) const = default;  // có đủ < <= > >= == !=
};

int main() {
    std::cout << gcd(12, 18) << " " << (Version{1, 9} < Version{2, 0}) << "\n";

    std::vector<int> v{1, 2, 3, 4, 5, 6};
    auto result = v | std::views::filter([](int x) { return x % 2 == 0; })
                    | std::views::transform([](int x) { return x * x; });
    // tới đây mới tính, từng phần tử một
    for (int x : result) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
6 1
4 16 36 
```

`gcd(1.5, 2.0)` sẽ báo ngay "không thỏa `std::integral`" ở chỗ gọi, thay vì một trang lỗi từ bên trong template.

### Khi nào dùng

Muốn thuyết phục nhóm nâng lên C++20 thì nói về **concepts** và **span** trước: lợi ngay, không phải đổi cách tổ chức code. Module và coroutine cần chuẩn bị nhiều hơn.

### Lỗi hay gặp

**Trả về một view trỏ vào biến cục bộ.** View không giữ dữ liệu. Hàm trả về `v | std::views::filter(...)` với `v` là biến cục bộ thì view đó bị treo.

## 5. Coroutine

### Là gì

Hàm bình thường chạy từ đầu tới cuối rồi mất hết biến cục bộ. **Coroutine** có thể **dừng ở giữa, trả quyền chạy cho người gọi, rồi chạy tiếp đúng chỗ đó** với các biến còn nguyên.

Hàm nào có `co_yield`, `co_await` hoặc `co_return` trong thân thì là coroutine:

- `co_yield x`: đưa ra một giá trị rồi dừng.
- `co_await việc`: dừng tới khi việc đó xong, ví dụ chờ dữ liệu từ mạng.
- `co_return x`: kết thúc.

```diagram coro-frame
1. Gọi `evens()`: chưa chạy dòng nào. Một **coroutine frame** được tạo trên heap để giữ biến cục bộ và chỗ dừng.
2. `resume()`: chạy tới `co_yield 0`, cất giá trị 0 vào frame rồi dừng.
3. Người gọi đọc giá trị và làm việc khác. Stack của `evens` đã mất, nhưng `i` vẫn còn trong frame.
4. `resume()` lần nữa: chạy tiếp ngay sau `co_yield`, `i` thành 2, dừng lần hai.
```

### Cách dùng

C++20 chỉ cho **cơ chế**, phần lớp bọc phải tự viết. C++23 có sẵn `std::generator`. Đây là bản tối giản, chạy được với C++20:

```cpp run
#include <coroutine>
#include <exception>
#include <iostream>
#include <utility>

class Numbers {
public:
    struct promise_type {  // compiler tìm đúng tên này
        int current = 0;
        Numbers get_return_object() { return Numbers{Handle::from_promise(*this)}; }
        // vừa gọi thì dừng ngay
        std::suspend_always initial_suspend() { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        // co_yield v gọi hàm này
        std::suspend_always yield_value(int v) { current = v; return {}; }
        void return_void() {}
        void unhandled_exception() { std::terminate(); }
    };
    using Handle = std::coroutine_handle<promise_type>;

    explicit Numbers(Handle h) : h_(h) {}
    Numbers(Numbers&& o) noexcept : h_(std::exchange(o.h_, nullptr)) {}
    ~Numbers() { if (h_) h_.destroy(); }  // giải phóng frame
    bool next() { h_.resume(); return !h_.done(); }
    int value() const { return h_.promise().current; }
private:
    Handle h_;
};

Numbers evens() {
    // vòng lặp vô tận, nhưng mỗi lần chỉ chạy một bước
    for (int i = 0;; i += 2) co_yield i;
}

int main() {
    Numbers g = evens();
    for (int k = 0; k < 4 && g.next(); ++k) std::cout << g.value() << " ";
    std::cout << "\n";
}
```
```output
0 2 4 6 
```

Khi phỏng vấn, không ai bắt viết `promise_type` từ trí nhớ. Cần nói được: frame nằm trên heap, giữ biến cục bộ và điểm dừng; `resume()` là một lời gọi hàm bình thường.

### Bên dưới

Coroutine **không phải thread**. Nó chạy trên chính thread gọi `resume()`, và chỉ dừng ở chỗ bạn viết `co_await` hoặc `co_yield`. Vì vậy một thread giữ được hàng trăm nghìn coroutine đang chờ, mỗi cái chỉ tốn một frame nhỏ (thường vài chục tới vài trăm byte), trong khi mỗi thread cần stack riêng cỡ MB và phải nhờ hệ điều hành chuyển qua lại.

### Khi nào dùng

Server có rất nhiều kết nối, phần lớn thời gian ngồi chờ mạng; đọc file lớn từng phần; tạo dãy giá trị khi cần tới. Việc tính toán nặng thì coroutine không giúp nhanh hơn: vẫn chỉ có một thread.

### Lỗi hay gặp

**Tham số là tham chiếu.** Frame chỉ cất lại **tham chiếu**, không cất object. `task(std::string("tạm"))` với tham số `const std::string&` thì khi chạy tiếp, chuỗi đã bị hủy. Nhận tham số **theo giá trị**.

## 6. Module

### Là gì

`#include` là **chép chữ**: mỗi file `.cpp` nhận lại cả chục nghìn dòng của `<vector>`, `<string>` rồi đọc lại từ đầu. Macro trong header này còn làm hỏng header kia.

**Module** được biên dịch **một lần** thành một file nhị phân, các file khác nạp lại rất nhanh. Chỉ những gì có chữ `export` mới thấy được từ bên ngoài.

### Cách dùng

```cpp
// file math.cppm
export module math;
int helper(int x) { return x * 2; }  // không export: bên ngoài không thấy
export int twice(int x) { return helper(x); }

// file main.cpp
import math;  // không chép chữ, macro không lọt qua
int main() { return twice(21) - 42; }
```

### Khi nào dùng

Nên biết để trả lời, chưa cần vội dùng: hệ thống build phải biên dịch module theo đúng thứ tự phụ thuộc. CMake hỗ trợ từ 3.28, còn trong GCC module vẫn được ghi là thử nghiệm và phải bật bằng `-fmodules`. Trộn cả hai cách trong thời gian chuyển đổi là bình thường.

## 7. C++23 và C++26

### Là gì

**C++23** chủ yếu bổ sung thư viện: `std::expected` (giá trị hoặc lỗi), `std::print`, `std::generator`, `views::zip`, `views::enumerate`, `std::flat_map`, `m[row, col]`, và tham số `this` viết rõ ràng.

**C++26** có ba thứ lớn:

- **Reflection**: chương trình hỏi được về chính nó lúc biên dịch, ví dụ lấy tên của giá trị enum, tự sinh code đọc ghi JSON.
- **Contracts**: ghi điều kiện của hàm vào chính khai báo, `pre(x > 0)`.
- **`std::execution`**: khung chung cho việc bất đồng bộ và song song.

Nội dung kỹ thuật của C++26 đã được ủy ban chốt trong năm 2026, còn bước phê duyệt chính thức và việc các compiler làm xong thì cần thêm thời gian.

### Cách dùng

C++23, chạy được với `-std=c++23`:

```cpp
#include <expected>
#include <print>
#include <ranges>
#include <string>
#include <vector>

std::expected<int, std::string> toInt(const std::string& s) {
    if (s.empty()) return std::unexpected("empty");
    return std::stoi(s);
}

int main() {
    // 42 empty
    std::println("{} {}", toInt("42").value_or(-1), toInt("").error());
    std::vector<std::string> names{"An", "Binh"};
    std::vector<int> ages{20, 25};
    // An:20 Binh:25
    for (auto [n, a] : std::views::zip(names, ages)) std::print("{}:{} ", n, a);
}
```

C++26, chạy được với GCC 16 và `-std=c++26 -freflection -fcontracts`: lấy tên của một giá trị enum mà không cần viết `switch`.

```cpp
#include <iostream>
#include <meta>
#include <string_view>

enum class Color { Red, Green };

template <class E>
constexpr std::string_view nameOf(E v) {
    template for (constexpr auto e : std::define_static_array(std::meta::enumerators_of(^^E)))
        if (v == [:e:]) return std::meta::identifier_of(e);
    return "?";
}
int half(int x) pre(x % 2 == 0) { return x / 2; }  // contract: chỉ nhận số chẵn

// Green 4
int main() { std::cout << nameOf(Color::Green) << " " << half(8) << "\n"; }
```

### Khi nào dùng

Bị hỏi "bạn mong chờ gì ở C++ mới?" thì chọn **một** thứ và nói lý do từ công việc của mình, ví dụ: "reflection, vì nhóm em đang phải viết tay hàm đổi enum ra chuỗi".

## 8. Kết hợp và so sánh

**Muốn làm việc này thì cần bản nào?**

| Việc | Trước | Nay | Từ bản |
|---|---|---|---|
| Trả về "không tìm thấy" | `-1`, `nullptr`, tham số ra | `std::optional` | 17 |
| Trả về giá trị hoặc lỗi | mã lỗi, exception | `std::expected` | 23 |
| Nhận mảng và kích thước | `int* p, int n` | `std::span<int>` | 20 |
| In có định dạng | `printf`, `<<` | `std::format`, `std::print` | 20, 23 |
| Giới hạn kiểu của template | `enable_if` | `concept`, `requires` | 20 |
| So sánh object | viết 6 toán tử | `<=> = default` | 20 |
| Thread tự join, dừng được | `std::thread` và cờ `atomic` | `std::jthread` | 20 |

**Nâng một dự án cũ lên chuẩn mới:**

1. Nâng **compiler** trước, giữ nguyên `-std`. Sửa hết cảnh báo mới.
2. Đổi `-std`, chạy toàn bộ test, đo lại hiệu năng.
3. Dùng tính năng mới dần dần, ở code mới. `clang-tidy` có nhóm luật `modernize-*` sửa giúp.

Thứ hay làm hỏng code cũ: `auto_ptr` và `random_shuffle` bị xóa ở C++17; `concept`, `requires` thành từ khóa ở C++20; chuỗi `u8"..."` đổi kiểu ở C++20.

## 9. Câu hỏi phỏng vấn

### [vs-which] [fresher] Bạn đang dùng phiên bản C++ nào? Kể vài tính năng bạn hay dùng.
@short
Em dùng C++17 là chính và đang học C++20. Hằng ngày em dùng smart pointer để không phải tự delete, auto và range-for cho gọn, lambda với các thuật toán của STL, structured binding khi duyệt map, và optional cho hàm có thể không tìm thấy kết quả. Ở C++20 em thích span và concepts.
@detail
Hãy thay bằng thứ **bạn thật sự đã dùng**. Người phỏng vấn sẽ hỏi tiếp đúng vào thứ bạn vừa kể.
@follow Kể một lần tính năng mới giúp bạn tránh được lỗi. :: Ví dụ: đổi hàm trả về -1 thành optional thì compiler nhắc mọi chỗ gọi phải kiểm tra, và em tìm ra hai chỗ đã quên.
@trap Nói "em biết hết" hoặc kể tính năng mà không giải thích được.
@key
- nói bản đang dùng
- vài tính năng, mỗi cái một lý do
- trung thực

### [vs-cpp11] [fresher] Theo bạn, thay đổi lớn nhất của C++11 là gì?
@short
Theo em là move semantics cùng smart pointer. Trước đó trả về một vector lớn có thể phải sao chép, và ai giữ con trỏ thì phải nhớ delete. Nhờ move, unique_ptr mới tồn tại được, và mình có thể viết C++ mà gần như không cần new, delete. Ngoài ra còn lambda, auto và thư viện thread chuẩn.
@detail
`auto_ptr` cũ cố làm việc của `unique_ptr` khi chưa có move: `a = b` lặng lẽ lấy mất con trỏ của `b`. Vì vậy nó bị xóa hẳn ở C++17.
@follow C++11 có định nghĩa về bộ nhớ khi chạy đa luồng không? :: Có, đó là memory model. Trước C++11, chuẩn không nói gì về thread nên code đa luồng phải dựa vào từng compiler.
@trap Chỉ kể auto và range-for.
@key
- move semantics
- smart pointer
- lambda, auto, thread
- memory model

### [vs-rangefor] [junior] Vòng for (auto x : v) hoạt động thế nào bên dưới? Class của bạn cần gì để dùng được?
@short
Compiler đổi nó thành vòng lặp với iterator: lấy begin và end một lần, lặp tới khi hai cái bằng nhau, mỗi vòng gán x bằng giá trị mà iterator trỏ tới. Class của em cần có begin và end, là hàm thành viên hoặc hàm tự do cùng namespace. Kiểu trả về phải có toán tử so sánh khác, tăng lên và lấy giá trị.
@detail
Mảng C cũng dùng được vì compiler biết kích thước. Con trỏ `int*` thì không, vì không biết hết ở đâu; hãy bọc nó bằng `std::span`.
@follow Xóa phần tử của v trong vòng lặp này thì sao? :: Iterator và end đã lấy từ trước nên có thể hỏng, đó là UB. Dùng std::erase_if, hoặc vòng lặp iterator thường và nhận lại giá trị erase trả về.
@trap Nói nó dùng chỉ số từ 0 tới size.
@key
- đổi thành vòng lặp iterator
- cần begin(), end()
- !=, ++, *

### [vs-17] [junior] Tính năng nào của C++17 bạn thấy hữu ích nhất? Vì sao?
@short
Em chọn std::optional. Trước đó hàm tìm kiếm trả về -1 hoặc nullptr, và người gọi rất dễ quên kiểm tra. Với optional, ngay kiểu trả về đã nói rằng có thể không có giá trị. Em cũng hay dùng structured binding để đặt tên cho hai phần của phần tử map, và string_view để nhận chuỗi mà không sao chép.
@detail
`string_view` không giữ dữ liệu, nên không được cất nó lâu hơn chuỗi gốc. Nhắc được nhược điểm này cho thấy bạn đã dùng thật.
@follow optional khác con trỏ có thể null ở điểm nào? :: optional chứa giá trị ngay bên trong nó, không cấp phát heap và không có câu hỏi ai phải giải phóng.
@trap Kể một danh sách dài mà không nói lý do.
@key
- chọn một thứ, nói vấn đề nó giải quyết
- optional, structured binding, string_view
- nêu cả nhược điểm

### [vs-20] [middle] Bốn tính năng lớn của C++20 là gì? Mỗi cái giải quyết vấn đề nào?
@short
Concepts nói rõ template cần kiểu dữ liệu thế nào, nên lỗi biên dịch ngắn và đúng chỗ. Ranges cho nối các bước lọc và biến đổi, tính dần khi cần mà không tạo container tạm. Coroutine là hàm tạm dừng được, giúp viết code bất đồng bộ như code tuần tự. Module thay cho include, biên dịch nhanh hơn và macro không lọt ra ngoài.
@detail
Hai cái đầu dùng được ngay hôm nay. Coroutine cần thêm thư viện (`std::generator` ở C++23, hoặc cppcoro, Asio). Module còn phụ thuộc nhiều vào hệ thống build.
@follow Khái niệm lazy trong ranges nghĩa là gì? :: Tạo view chưa tính gì cả. Chỉ khi lặp tới phần tử nào thì phần tử đó mới được lọc và biến đổi. Chỉ lấy vài kết quả đầu của một dãy rất dài thì gần như toàn bộ phần sau không bị đụng tới.
@trap Nói coroutine là một loại thread nhẹ chạy song song.
@key
- concepts: ràng buộc rõ, lỗi ngắn
- ranges: nối bước, tính dần
- coroutine: tạm dừng được
- module: thay include

### [vs-coroutine] [middle] Coroutine là gì? Khác thread thế nào?
@short
Coroutine là hàm có thể dừng giữa chừng và chạy tiếp sau, các biến cục bộ vẫn còn vì nằm trong một frame trên heap. Nó không tự chạy song song: nó chạy trên thread nào gọi resume, và chỉ dừng ở chỗ co_await hay co_yield. Thread thì do hệ điều hành cắt ở bất kỳ đâu và có stack riêng. Vì rất nhẹ, một thread phục vụ được rất nhiều coroutine đang chờ mạng.
@detail
Coroutine của C++ là loại **stackless**: chỉ dừng được ngay trong thân của chính nó, không dừng được từ một hàm thường mà nó gọi.
@follow Coroutine có cần mutex không? :: Nếu mọi coroutine chạy trên một thread thì không, vì chúng chỉ nhường nhau ở chỗ co_await. Nếu chúng được chạy tiếp trên nhiều thread thì vẫn cần đồng bộ như thường.
@trap Nói coroutine giúp tính toán nhanh hơn nhờ dùng nhiều nhân CPU.
@key
- dừng và chạy tiếp
- frame trên heap
- không phải song song
- hợp với việc chờ nhiều

### [vs-module] [middle] Module giải quyết những vấn đề gì của #include?
@short
Include chép nguyên văn header vào từng file, nên cùng một header bị đọc lại hàng trăm lần và biên dịch rất lâu. Macro trong header lọt ra ngoài và có thể làm hỏng code khác, thứ tự include cũng có thể gây lỗi. Module được biên dịch một lần thành file nhị phân, chỉ xuất ra những gì có chữ export, và macro không đi qua.
@detail
C++23 còn có `import std;` để nạp cả thư viện chuẩn một lần. Trước khi có module, cách giảm thời gian biên dịch là forward declaration, pimpl và precompiled header.
@follow Vì sao chưa nhiều dự án dùng? :: Module phải được biên dịch theo thứ tự phụ thuộc, nên hệ thống build, công cụ trong IDE và thư viện bên thứ ba đều phải hỗ trợ. Phần này vẫn đang hoàn thiện.
@trap Nói module thay cho namespace.
@key
- include là chép chữ
- biên dịch một lần
- chỉ thấy phần export
- macro không lọt

### [vs-dangling] [senior] for (auto& s : getConfig().names()) có an toàn không?
@short
Tùy names trả về gì và đang dùng chuẩn nào. Nếu names trả về tham chiếu vào bên trong config thì tới C++20 đây là lỗi: config là object tạm, bị hủy trước khi vòng lặp chạy, nên s đọc vùng nhớ đã trả. C++23 kéo dài đời của mọi object tạm trong phần khởi tạo của vòng for. Em sẽ lưu config vào biến trước, đúng ở mọi chuẩn.
@detail
Người viết class có thể chặn từ gốc: khai báo `const auto& names() const &;` và `auto names() &&` trả về theo giá trị. Khi gọi trên object tạm, bản thứ hai được chọn.
@follow Công cụ nào tìm được lỗi này? :: AddressSanitizer bắt lúc chạy, báo heap-use-after-free. GCC có cảnh báo -Wdangling-reference, Clang có -Wdangling, nhưng không bắt được mọi trường hợp.
@trap Nói "an toàn vì tham chiếu kéo dài đời object tạm". Chỉ object được gắn trực tiếp mới được kéo dài.
@key
- object tạm bị hủy trước vòng lặp
- C++23 đã sửa
- lưu vào biến

### [vs-upgrade] [senior] Bạn được giao nâng một dự án lớn từ C++14 lên C++20. Kế hoạch và rủi ro?
@short
Em tách thành từng bước để biết lỗi đến từ đâu. Đầu tiên nâng compiler nhưng giữ chuẩn cũ, sửa cảnh báo mới. Sau đó lên C++17, rồi C++20, mỗi bước chạy hết test, sanitizer và đo hiệu năng. Rủi ro gồm hàm đã bị xóa như auto_ptr, từ khóa mới, thư viện bên thứ ba chưa hỗ trợ, và máy chạy có thư viện chuẩn quá cũ. Tính năng mới thì dùng dần ở code mới, không viết lại hàng loạt.
@detail
Nâng compiler còn làm lộ UB có sẵn: code cũ "chạy được" vì compiler cũ chưa tối ưu tới đó. Vì vậy nên chạy UBSan **trước** khi nâng.
@follow Máy khách hàng dùng Linux cũ thì sao? :: Build trên đúng bản Linux cũ đó với compiler mới, link tĩnh libstdc++, hoặc gửi kèm thư viện. Rồi chạy thử trên máy sạch.
@trap Đổi cờ -std, thấy biên dịch được là xong.
@key
- compiler trước, chuẩn sau
- từng bước, đủ test và sanitizer
- thư viện ngoài, máy chạy
- không viết lại hàng loạt

### [vs-abi] [senior] Một thư viện biên dịch bằng -std=c++11 có link được với chương trình -std=c++20 không?
@short
Với cùng một compiler thì thường là được, vì GCC và Clang cố giữ ABI không đổi giữa các chuẩn. Nhưng có điều kiện: kiểu đi qua ranh giới phải có cùng cách xếp trong bộ nhớ. Rủi ro thật là struct trong header có ifdef theo phiên bản, khác cờ biên dịch, khác compiler, hoặc khác thư viện chuẩn. Nếu không kiểm soát được bên kia, em cho giao diện chỉ dùng kiểu C.
@detail
Ví dụ có thật: từ GCC 5, `std::string` có cách xếp mới. Hai bên khác giá trị macro `_GLIBCXX_USE_CXX11_ABI` thì không link được, tên hàm có `[abi:cxx11]`.
@follow Vì sao -D_GLIBCXX_DEBUG chỉ bật ở một bên thì hỏng? :: Cờ đó đổi cách xếp của vector và iterator để kiểm tra lỗi. Hai bên hiểu cùng một object theo hai cách khác nhau, tức vi phạm ODR.
@trap Trả lời "được" hoặc "không" mà không nói điều kiện.
@key
- thường được với cùng compiler
- cùng cách xếp dữ liệu
- cờ và thư viện chuẩn khác nhau là rủi ro
- giao diện C

## 10. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Hai bước lớn là C++11 và C++20.
2. Bốn cái tên của C++20: concepts, ranges, coroutine, module.
3. range-for là vòng lặp iterator viết gọn.
4. Coroutine không phải thread; frame của nó nằm trên heap.
5. Kể tính năng nào thì nói luôn vấn đề nó giải quyết.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| feature-test macro | PHI-chờ tét-s(t) MÁ-crô | We check a feature-test macro before using std::expected. |
| backward compatibility | BÉC-wợt cờm-pe-tơ-BI-lơ-ti | C++ cares a lot about backward compatibility. |
| coroutine | CÔ-ru-tin | A coroutine can suspend and resume. |
| lazy evaluation | LÂY-zi i-ve-liu-ÂY-sần | Views use lazy evaluation. |
| constraint | cần-s-TRÂY-n(t) | A concept puts a constraint on the template parameter. |
| deprecated | ĐÉ-prờ-cây-tịt | auto_ptr was deprecated in C++11 and removed in C++17. |

**Đọc thêm:** [Compiler nào hỗ trợ gì](https://en.cppreference.com/w/cpp/compiler_support) · [Feature-test macro](https://en.cppreference.com/w/cpp/feature_test) · [Coroutine](https://en.cppreference.com/w/cpp/language/coroutines) · [C++ trong GCC](https://gcc.gnu.org/projects/cxx-status.html) · [Tường thuật các buổi họp chuẩn](https://herbsutter.com/)
