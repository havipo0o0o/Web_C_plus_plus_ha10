# Lambda, function pointer, std::function
@hook Lambda không phải phép màu: compiler biến nó thành một class nhỏ có `operator()`. Hiểu điều đó thì trả lời được capture nằm ở đâu, tốn bao nhiêu và khi nào bị treo.

## Tổng quan

Nhiều lúc bạn muốn đưa **một hành động** cho hàm khác: "sắp xếp theo tuổi", "tải xong thì làm việc này", "đếm những đơn hàng trên 100 nghìn". Người viết `std::sort` không thể biết trước bạn muốn so sánh kiểu gì, nên hàm đó nhận hành động như một tham số.

Thứ gì viết thêm `()` ở sau để gọi được thì gọi chung là **callable**. C++ có mấy cách tạo ra nó. Bài này đi theo đúng thứ tự chúng ra đời, vì mỗi cách bù cho chỗ thiếu của cách trước.

```map
Con trỏ hàm :: Địa chỉ của một hàm. Đơn giản, nhưng không mang theo dữ liệu.
Functor :: Object gọi được như hàm, nên mang được dữ liệu.
Lambda :: Cách viết ngắn để tạo functor ngay tại chỗ dùng.
Capture :: Lambda mang biến bên ngoài theo bằng cách nào.
std::function :: Một chiếc hộp chứa được mọi loại kể trên.
Con trỏ tới thành viên và std::invoke :: Gọi một hàm thành viên được chọn lúc chạy.
```

## 1. Con trỏ hàm

### Là gì

Hàm sau khi biên dịch là một dãy lệnh nằm trong vùng code, nên nó có địa chỉ. **Con trỏ hàm** là biến giữ địa chỉ đó. Gọi qua con trỏ nghĩa là nhảy tới địa chỉ nó đang giữ.

### Cách dùng

```cpp run
#include <iostream>

int add(int a, int b) { return a + b; }
int mul(int a, int b) { return a * b; }

using Op = int (*)(int, int);        // hàm nhận hai int, trả về int

int apply(Op f, int a, int b) { return f(a, b); }

int main() {
    Op p = add;                      // tên hàm tự đổi thành địa chỉ
    std::cout << p(3, 4) << "\n";
    p = mul;
    std::cout << p(3, 4) << "\n";
    std::cout << apply(add, 10, 5) << " " << sizeof(p) << "\n";
}
```
```output
7
12
15 8
```

Không dùng `using` thì phải viết `int (*p)(int, int)`. Cặp ngoặc quanh `*p` là bắt buộc: `int *p(int, int)` lại là khai báo một **hàm** trả về `int*`.

### Bên dưới

Lời gọi qua con trỏ là **gọi gián tiếp**: CPU phải đọc địa chỉ từ biến rồi mới nhảy. Lúc biên dịch, compiler thường không biết đó là hàm nào nên không chèn thẳng thân hàm vào (inline) được.

### Khi nào dùng

- Làm việc với API của C: `qsort`, `pthread_create`, callback của driver.
- Bảng lệnh: một mảng con trỏ hàm, chọn theo mã số.

### Lỗi hay gặp

**Muốn hàm nhớ thêm một con số.** "Đếm những số lớn hơn `n`", với `n` do người dùng nhập. Con trỏ hàm chỉ là một địa chỉ, không có chỗ cất `n`. API của C đành thêm một tham số `void* user_data` để bạn tự gửi dữ liệu kèm theo. C++ có cách gọn hơn, là phần tiếp theo.

**Gọi qua con trỏ null.** Là UB, thường crash. Kiểm tra trước khi gọi callback do người khác đưa vào.

## 2. Functor

### Là gì

**Functor** (function object) là object của một class có `operator()`. Bạn viết `f(5)`, C++ hiểu là `f.operator()(5)`.

Vì là object nên nó có thành viên, và thành viên chính là chỗ cất dữ liệu mà con trỏ hàm không có.

### Cách dùng

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

struct GreaterThan {
    int limit;                                       // dữ liệu mang theo
    bool operator()(int x) const { return x > limit; }
};

int main() {
    GreaterThan big{10};
    std::cout << big(12) << " " << big(7) << "\n";   // gọi như hàm

    std::vector<int> v{4, 12, 7, 30, 9};
    std::cout << std::count_if(v.begin(), v.end(), GreaterThan{10}) << "\n";
    std::cout << std::count_if(v.begin(), v.end(), GreaterThan{5}) << "\n";
}
```
```output
1 0
2
4
```

Cùng một class, hai object với hai giá trị `limit` cho ra hai phép lọc khác nhau.

### Bên dưới

Mỗi functor có **kiểu riêng**. Khi đưa vào template như `std::count_if`, compiler nhìn kiểu là biết chính xác `operator()` nào sẽ chạy, nên inline được. Vì vậy functor thường **nhanh hơn** con trỏ hàm, dù trông phức tạp hơn.

### Khi nào dùng

Khi hành động cần tên rõ ràng, dùng lại ở nhiều nơi, hoặc có thêm hàm khác. Thư viện chuẩn có sẵn nhiều functor: `std::less`, `std::greater`, `std::hash`.

### Lỗi hay gặp

**Quên `const` ở `operator()`.** Nhiều thuật toán và container giữ functor dưới dạng `const`, khi đó lời gọi không biên dịch được.

**Viết cả một class chỉ cho một phép so sánh dùng một lần.** Người đọc phải nhảy đi chỗ khác xem `GreaterThan` làm gì. Lambda sinh ra để giải quyết chuyện này.

## 3. Lambda

### Là gì

**Lambda** là cách viết ngắn để tạo functor ngay tại chỗ dùng. Nhìn vào `[limit](int x) { return x > limit; }`:

- `[limit]` là phần **capture**: mang theo những biến nào ở bên ngoài.
- `(int x)` là tham số, như hàm thường.
- `{ ... }` là thân hàm. Kiểu trả về được tự suy ra.

Compiler đọc xong thì tự viết ra một class không tên có `operator()`, và tạo luôn một object của class đó. Object này gọi là **closure**.

### Cách dùng

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct Person { std::string name; int age; };

int main() {
    std::vector<Person> v{{"An", 31}, {"Binh", 25}, {"Chi", 40}};

    std::sort(v.begin(), v.end(),
              [](const Person& a, const Person& b) { return a.age < b.age; });
    for (const auto& p : v) std::cout << p.name << " ";
    std::cout << "\n";

    int limit = 30;
    std::cout << std::count_if(v.begin(), v.end(),
                               [limit](const Person& p) { return p.age > limit; }) << "\n";
}
```
```output
Binh An Chi 
2
```

Cách so sánh nằm ngay cạnh lời gọi `sort`, đọc một lượt là hiểu.

### Bên dưới

Tự viết lại class mà compiler sinh ra, rồi so sánh:

```cpp run
#include <iostream>

int main() {
    int x = 5, y = 7;

    auto f = [x, &y](int n) { return x + y + n; };

    struct Same {                    // compiler sinh ra gần giống thế này
        int x;
        int& y;
        int operator()(int n) const { return x + y + n; }
    };
    Same g{x, y};
    std::cout << f(10) << " " << g(10) << "\n";

    auto empty = [](int n) { return n; };
    std::cout << sizeof(empty) << " " << sizeof(f) << " " << sizeof(g) << "\n";
}
```
```output
22 22
1 16 16
```

Từ đó suy ra ba điều hay bị hỏi:

- Lambda là một **object bình thường**: có kích thước, copy được, cất vào biến được. Biến capture theo tham chiếu tốn 8 byte, y như một con trỏ.
- Mỗi lambda có **một kiểu riêng không tên**, kể cả khi hai lambda viết giống hệt nhau. Vì vậy phải khai báo bằng `auto`.
- Lambda **không capture gì** thì đổi được sang con trỏ hàm thường, nên đưa được cho API của C.

### Khi nào dùng

Hành động ngắn, dùng một lần, ngay tại chỗ. Dài quá chục dòng hoặc cần dùng lại thì viết hàm có tên.

Khi ghi tham số là `auto`, `operator()` trở thành một hàm template, nên một lambda dùng được cho nhiều kiểu. Đó là **generic lambda**:

```cpp
auto less = [](const auto& a, const auto& b) { return a < b; };
// chuyển tiếp nguyên loại
auto call = [](auto&& x) { use(std::forward<decltype(x)>(x)); };
// C++20: gọi tên được T
auto same = []<class T>(T&& x) { use(std::forward<T>(x)); };
```

### Lỗi hay gặp

**Tưởng hai lambda giống nhau thì cùng kiểu.** `auto f = [] {}; f = [] {};` không biên dịch được.

**Gọi lại chính mình.** Trong thân lambda chưa có tên để gọi. Trước C++23 phải truyền chính nó vào như một tham số `auto&& self`. C++23 cho viết `[](this auto self, int n)`.

## 4. Capture

### Là gì

Phần `[ ]` quyết định lambda **mang theo** những gì. Vì lambda là object, mỗi biến được capture trở thành **một thành viên** của nó:

- `[x]` theo **giá trị**: chép `x` vào ngay lúc **tạo** lambda.
- `[&x]` theo **tham chiếu**: dùng chính biến `x` ở ngoài.

### Cách dùng

```cpp run
#include <iostream>

int main() {
    int a = 1, b = 1;
    auto f = [a, &b] { std::cout << a << " " << b << "\n"; };

    a = 100;                        // lambda vẫn giữ bản copy cũ
    b = 100;                        // lambda thấy thay đổi
    f();

    auto counter = [n = 0]() mutable { return ++n; };   // tạo thành viên mới
    counter();
    counter();
    std::cout << counter() << "\n";
}
```
```output
1 100
3
```

`operator()` mặc định là `const`, nên không sửa được bản copy bên trong. Thêm `mutable` thì sửa được, và lần gọi sau vẫn nhớ. Biến gốc ở ngoài không bao giờ bị `mutable` làm thay đổi.

| Viết | Nghĩa |
|---|---|
| `[]` | không mang theo gì |
| `[x]`, `[&x]` | copy `x`, tham chiếu tới `x` |
| `[=]`, `[&]` | tự lấy mọi biến có dùng, theo giá trị hoặc tham chiếu |
| `[p = std::move(p)]` | tạo thành viên mới và move vào (C++14) |
| `[this]` | mang theo **con trỏ** `this` |
| `[*this]` | copy cả object (C++17) |

### Khi nào dùng

- Lambda dùng **ngay tại chỗ** (`std::sort`, `find_if`): `[&]` vừa tiện vừa an toàn.
- Lambda **sống lâu hơn** hàm hiện tại (callback, thread, cất vào thành viên): lấy theo giá trị, và viết rõ từng biến để người đọc thấy.

### Lỗi hay gặp

**Tham chiếu tới biến đã chết.** Lambda ra khỏi hàm, còn biến thì không:

```cpp bad run asan expect=AddressSanitizer
#include <functional>
#include <iostream>

std::function<int()> makeCounter() {
    int n = 0;
    return [&n] { return ++n; };        // n chết khi hàm trả về
}

int main() {
    auto c = makeCounter();
    std::cout << c() << "\n";
}
```

Sửa thành `[n = 0]() mutable { return ++n; }`: con số nằm hẳn trong lambda.

**`[=]` trong hàm thành viên không copy thành viên.** `clicks` thật ra là `this->clicks`, nên thứ được mang theo là con trỏ `this`:

```cpp bad run asan expect=AddressSanitizer
#include <functional>
#include <iostream>
#include <memory>

struct Button {
    int clicks = 3;
    std::function<int()> handler() { return [=, this] { return clicks; }; }
};

int main() {
    auto b = std::make_unique<Button>();
    auto h = b->handler();
    b.reset();                          // Button bị hủy
    std::cout << h() << "\n";           // đọc vùng nhớ đã trả
}
```

Sửa tùy ý định: `[c = clicks]` nếu chỉ cần con số lúc này, `[*this]` nếu cần cả object, hoặc giữ một `weak_ptr` nếu muốn biết object còn sống không.

**Đưa `unique_ptr` vào bằng `[p]`.** Không copy được nên không biên dịch. Viết `[p = std::move(p)]`. Lambda đó từ đây chỉ move được, không copy được.

## 5. std::function

### Là gì

`std::function<int(int)>` là một **chiếc hộp có kiểu cố định**, chứa được **bất cứ thứ gì** gọi được với một `int` và trả về một `int`: hàm thường, functor, lambda.

Vì sao cần nó? Mỗi lambda một kiểu riêng không tên, nên bạn không thể khai báo một `std::vector` chứa nhiều lambda khác nhau, cũng không viết được kiểu của lambda vào thành viên của class. `std::function` giấu kiểu thật đi. Kỹ thuật đó tên là **type erasure**.

```diagram function-erasure
1. `a` chứa một hàm thường: bên trong là địa chỉ của hàm.
2. `b` chứa một lambda nhỏ: dữ liệu capture nằm ngay trong object, không cần heap.
3. `c` chứa lambda mang theo một mảng lớn: không vừa, phải cấp phát trên heap.
4. Gọi cái nào cũng đi qua một con trỏ hàm bên trong. Nhìn từ ngoài, cả ba cùng một kiểu.
```

### Cách dùng

```cpp run
#include <functional>
#include <iostream>
#include <string>
#include <utility>
#include <vector>

using Handler = std::function<void(const std::string&)>;

class Button {
    std::vector<Handler> handlers;              // chứa lẫn lộn nhiều loại
public:
    void onClick(Handler f) { handlers.push_back(std::move(f)); }
    void click(const std::string& who) { for (auto& f : handlers) f(who); }
};

void logIt(const std::string& who) { std::cout << "log " << who << "\n"; }

int main() {
    Button b;
    int total = 0;
    b.onClick(logIt);                                        // hàm thường
    b.onClick([&total](const std::string&) { ++total; });    // lambda có capture
    b.click("An");
    b.click("Binh");
    std::cout << total << "\n";
}
```
```output
log An
log Binh
2
```

### Bên dưới

```diagram lambda-closure
1. Capture theo giá trị thành một thành viên. Capture theo tham chiếu thực tế là một con trỏ.
2. `std::function` giấu kiểu của lambda: giữ con trỏ tới code gọi và code copy/hủy, kèm vùng đệm nhỏ.
3. Lambda không vừa vùng đệm thì `std::function` cấp phát trên heap.
```

Vậy nó tốn ba thứ:

- **Chỗ**: 32 byte với thư viện của GCC.
- **Thời gian gọi**: mỗi lần là một lời gọi gián tiếp, không inline được.
- **Cấp phát heap**: khi thứ bên trong không vừa vùng đệm, khoảng 16 byte.

### Khi nào dùng

Hỏi một câu: **callback có phải giữ lại không?**

- Phải lưu lại, để nhiều loại chung một danh sách, hoặc nằm trong hàm ảo: `std::function`, nhận theo giá trị rồi move vào thành viên.
- Chỉ gọi trong lúc hàm đang chạy: dùng template, `template <class F> void each(F f)`. Nhanh nhất vì inline được.

### Lỗi hay gặp

**Gọi một `std::function` rỗng.** Nó ném `std::bad_function_call`. Kiểm tra bằng `if (f)`.

**Cất lambda chỉ move được.** `std::function` đòi thứ bên trong phải copy được, nên lambda giữ `unique_ptr` không vào được. C++23 có `std::move_only_function` cho việc này.

**Gọi callback khi đang giữ khóa.** Callback có thể gọi ngược lại hàm cần chính khóa đó, và chương trình treo. Chép danh sách callback ra, nhả khóa, rồi mới gọi.

## 6. Con trỏ tới thành viên và std::invoke

### Là gì

Hàm thành viên cần một object để chạy, vì nó có tham số ẩn [`this`](#/vi/l/classes-oop). Vì vậy địa chỉ của nó có kiểu riêng: `int (Dog::*)() const` đọc là "hàm thành viên const của `Dog`, trả về `int`". Đây **không** phải con trỏ hàm thường, và không đổi qua lại được.

### Cách dùng

```cpp run
#include <functional>
#include <iostream>

struct Dog {
    int age = 3;
    int years() const { return age * 7; }
};

int main() {
    Dog d;
    Dog* p = &d;
    int (Dog::*f)() const = &Dog::years;     // hàm thành viên
    int Dog::*m = &Dog::age;                 // biến thành viên cũng được

    std::cout << (d.*f)() << " " << (p->*f)() << " " << d.*m << "\n";
    // std::invoke: một cú pháp cho mọi thứ gọi được
    std::cout << std::invoke(f, d) << " " << std::invoke(m, p) << "\n";
}
```
```output
21 21 3
21 3
```

- `.*` đi với object, `->*` đi với con trỏ. Cặp ngoặc trong `(d.*f)()` là bắt buộc, vì dấu `()` được ưu tiên hơn `.*`.
- `std::invoke(f, d, ...)` tự chọn cách viết đúng: hàm thường, lambda, hàm thành viên hay biến thành viên. Thư viện chuẩn dùng nó ở khắp nơi, nên `std::thread(&Dog::bark, &d)` chạy được, và từ C++20 viết được `std::ranges::sort(dogs, {}, &Dog::age)` để xếp theo tuổi.

### Bên dưới

Hàm thành viên có thể là hàm ảo, nên con trỏ tới nó phải nhớ được cả hai trường hợp: một địa chỉ thật, hoặc một vị trí trong [vtable](#/vi/l/virtual-vtable). Thêm phần điều chỉnh `this` cho đa kế thừa, trên GCC 64-bit nó dài **16 byte**, gấp đôi con trỏ hàm thường. Gọi hàm ảo qua nó vẫn ra đúng bản của lớp con.

### Khi nào dùng

Khi phải chọn **hàm thành viên nào** lúc chạy, ví dụ bảng nối tên lệnh với hàm xử lý. Còn để đưa một hàm thành viên làm callback thì lambda dễ đọc hơn: `[&d] { return d.years(); }`.

### Lỗi hay gặp

**Quên `&` và tên class.** Phải viết đủ `&Dog::years`. Viết `Dog::years` hay `d.years` đều là lỗi biên dịch.

**Dùng `std::bind` theo thói quen cũ.** `std::bind(&Dog::years, &d)` ra đời trước khi có lambda. Nó khó đọc, báo lỗi rất dài, và **copy** tham số vào trong mà không nói: muốn truyền tham chiếu phải nhớ viết `std::ref(x)`. Từ C++14 lambda làm được mọi việc của nó.

## 7. Kết hợp và so sánh

| | Con trỏ hàm | Functor, lambda | `std::function` |
|---|---|---|---|
| Mang theo dữ liệu | không | có | có |
| Kích thước | 8 byte | tùy capture, từ 1 byte | 32 byte |
| Inline | hiếm khi | có | không |
| Cấp phát heap | không | không | khi object lớn |
| Nhiều loại trong một `vector` | cùng chữ ký thì được | không | được |
| Đưa cho API của C | được | chỉ khi không capture | không |

**Họ hàng của `std::function`:**

| | `std::function` | `std::move_only_function` (C++23) | `std::function_ref` (C++26) |
|---|---|---|---|
| Sở hữu thứ bên trong | có | có | không |
| Chứa lambda chỉ move được | không | được | được |
| Dùng cho | callback lưu lại | hàng đợi công việc | tham số hàm |

**Một chương trình dùng đủ các loại, mỗi loại đúng chỗ:**

```cpp run
#include <functional>
#include <iostream>
#include <map>
#include <string>

// API kiểu C: con trỏ hàm kèm void*
void c_each(int n, void (*f)(int, void*), void* user) {
    for (int i = 1; i <= n; ++i) f(i, user);
}
// Chỉ gọi ngay: template, inline được
template <class F>
void each(int n, F f) {
    for (int i = 1; i <= n; ++i) f(i);
}

int main() {
    int sum = 0;
    c_each(4, [](int i, void* u) { *static_cast<int*>(u) += i; }, &sum);
    std::cout << sum << "\n";

    each(4, [&sum](int i) { sum += i; });
    std::cout << sum << "\n";

    // Phải lưu lại nhiều loại: std::function
    std::map<std::string, std::function<int(int, int)>> ops;
    ops["+"] = [](int a, int b) { return a + b; };
    ops["-"] = std::minus<int>{};
    std::cout << ops["+"](7, 2) << " " << ops["-"](7, 2) << "\n";
}
```
```output
10
20
9 5
```

- Dòng gọi `c_each`: lambda không capture gì nên tự đổi thành con trỏ hàm. Biến `sum` phải đi đường vòng qua `void*`.
- Dòng gọi `each`: capture làm thay việc của `void*`, ngắn hơn và compiler kiểm tra được kiểu.
- Bảng `ops`: một lambda và một functor có sẵn, hai kiểu khác nhau, nằm chung một `map`.

## 8. Câu hỏi phỏng vấn

### [lf-what] [fresher] Lambda là gì? Bên dưới nó thành cái gì?
@short
Là cách viết ngắn một hàm ngay tại chỗ dùng. Compiler biến nó thành một class không tên có operator(), còn các biến capture thành thành viên của class đó. Vì vậy lambda là một object bình thường: có kích thước, copy được, và gọi nó thường được inline.
@detail
Hai lambda giống hệt nhau vẫn có hai kiểu khác nhau. Dùng `auto` để giữ, vì không viết tên kiểu ra được.
@follow Lambda không capture gì có gì đặc biệt? :: Nó đổi được sang con trỏ hàm thường, nên dùng được làm callback cho API C.
@trap Nói lambda "là con trỏ hàm".
@key
- class không tên có operator()
- capture là thành viên
- inline được

### [lf-capture] [fresher] Capture theo giá trị và theo tham chiếu khác nhau thế nào?
@short
Theo giá trị thì lambda giữ một bản copy tại lúc tạo, biến gốc đổi sau đó không ảnh hưởng. Theo tham chiếu thì lambda dùng chính biến gốc, thấy mọi thay đổi, nhưng biến đó phải còn sống khi lambda chạy. Lambda dùng ngay thì em dùng tham chiếu, còn lưu lại hoặc chạy ở thread khác thì dùng giá trị.
@detail
Bản copy là `const` trong thân lambda, trừ khi thêm `mutable`. Biến toàn cục và `static` không được capture, chúng luôn được dùng trực tiếp.
@follow mutable làm thay đổi biến gốc không? :: Không, chỉ cho sửa bản copy bên trong lambda. Lần gọi sau vẫn thấy giá trị đã sửa.
@trap Nói capture theo giá trị lấy giá trị lúc **gọi**. Nó lấy lúc **tạo**.
@key
- bản copy lúc tạo
- tham chiếu phải còn sống
- mutable

### [lf-dangling] [junior] Khi nào lambda gây dangling reference?
@short
Khi capture bằng tham chiếu nhưng lambda chạy sau lúc biến gốc đã chết, ví dụ trả lambda ra khỏi hàm, đưa vào thread, hoặc đăng ký callback. Capture this cũng vậy: object bị hủy trước thì callback truy cập vùng nhớ đã trả. Cách sửa là capture theo giá trị, hoặc giữ weak_ptr và kiểm tra khi chạy.
@detail
Mẫu cho callback bất đồng bộ:

`[weak = weak_from_this()] { if (auto self = weak.lock()) self->onDone(); }`
@follow Vì sao [=] không cứu được trường hợp this? :: Vì nó chỉ copy con trỏ this, không copy object. Muốn copy cả object thì dùng [*this].
@trap Nghĩ rằng `[=]` luôn an toàn.
@key
- lambda sống lâu hơn biến
- this bị capture ngầm
- weak_ptr và lock

### [lf-fnptr] [junior] Con trỏ hàm, functor và std::function khác nhau thế nào?
@short
Con trỏ hàm chỉ là địa chỉ, không mang dữ liệu. Functor là object có operator(), mang dữ liệu và inline được vì kiểu của nó đã biết lúc biên dịch. std::function bọc được mọi thứ gọi được cùng chữ ký, đổi lại to hơn, gọi gián tiếp, và có thể cấp phát heap.
@detail
Vì vậy `std::sort` với lambda thường nhanh hơn với con trỏ hàm: kiểu lambda cho compiler biết chính xác hàm so sánh.
@follow Viết kiểu con trỏ hàm nhận int trả về int thế nào? :: int (*p)(int). Viết gọn hơn: using Fn = int(*)(int);
@trap Nói std::function là cách chuẩn cho mọi tham số nhận hàm.
@key
- địa chỉ, không dữ liệu
- functor inline được
- std::function: bọc mọi thứ, tốn hơn

### [lf-function-cost] [middle] std::function tốn những gì?
@short
Ba thứ: kích thước, 32 byte với libstdc++; mỗi lần gọi là một lời gọi gián tiếp nên không inline; và cấp phát heap khi object bên trong không vừa vùng đệm nhỏ, khoảng 16 byte. Nó dùng type erasure để giấu kiểu thật. Em dùng khi cần lưu callback, còn tham số trong code nóng thì dùng template.
@detail
Với libstdc++, vùng đệm chỉ dùng khi object vừa 16 byte **và** trivially copyable. Lambda capture một `std::string` luôn phải lên heap. libc++ và MSVC có điều kiện khác.
@follow Vì sao std::function không chứa được lambda capture unique_ptr? :: Vì std::function phải copy được, mà lambda đó chỉ move được. C++23 có std::move_only_function cho việc này.
@trap Nói gọi std::function "chậm gấp trăm lần". Bản thân lời gọi chỉ vài nano giây; mất inline mới là phần lớn.
@key
- kích thước, gọi gián tiếp, heap
- vùng đệm nhỏ
- type erasure
- template trong code nóng

### [lf-init-capture] [middle] Làm sao đưa unique_ptr vào lambda?
@short
Dùng init capture của C++14: viết p bằng std::move(p) trong ngoặc vuông. Nó tạo một thành viên mới trong lambda và move con trỏ vào. Lambda đó chỉ move được chứ không copy được. Muốn move con trỏ ra khỏi lambda thì phải thêm mutable, vì thành viên mặc định là const.
@detail
Init capture cũng dùng để đổi tên, để tính sẵn (`[n = v.size()]`), hoặc để giữ tham chiếu const (`[&r = std::as_const(x)]`).
@follow Đưa lambda đó vào thread được không? :: Được, std::thread chỉ cần move được. Nhưng std::function thì không.
@trap Dùng `[&p]` cho lambda chạy ở thread khác.
@key
- [p = std::move(p)]
- lambda chỉ move được
- mutable để move ra

### [lf-member-ptr] [middle] Con trỏ tới hàm thành viên khác con trỏ hàm thường thế nào? std::invoke để làm gì?
@short
Hàm thành viên cần thêm object để chạy, nên con trỏ tới nó có kiểu riêng gắn với class và phải gọi bằng chấm sao hoặc mũi tên sao cùng một object. Nó cũng lớn hơn, vì phải nhớ được cả hàm ảo. std::invoke cho một cú pháp chung cho hàm thường, lambda, hàm thành viên và biến thành viên, nên code generic không phải viết từng trường hợp.
@detail
Trên GCC 64-bit nó dài 16 byte: địa chỉ hàm hoặc vị trí trong vtable, cộng phần điều chỉnh `this`.

`static` member function không có `this`, nên địa chỉ của nó là con trỏ hàm bình thường. Vì vậy callback của thư viện C hay dùng hàm `static` kèm một `void*` trỏ tới object.
@follow std::bind và lambda, bạn chọn cái nào? :: Lambda. std::bind copy tham số một cách âm thầm, muốn truyền tham chiếu phải nhớ std::ref, và lỗi biên dịch khó đọc. Từ C++14 lambda làm được mọi việc bind làm.
@trap Đưa thẳng &Dog::years cho hàm C nhận con trỏ hàm.
@key
- cần object, kiểu gắn với class
- .* và ->*
- nhớ được hàm ảo, 16 byte
- std::invoke: một cú pháp chung

### [lf-generic] [senior] Generic lambda hoạt động thế nào? Truyền tiếp tham số ra sao?
@short
Khi tham số ghi là auto, operator() trở thành một hàm template, nên mỗi kiểu truyền vào sinh ra một bản riêng. Muốn truyền tiếp hoàn hảo thì viết auto&& và std::forward với decltype của tham số. Từ C++20 em viết được tham số template tường minh trong lambda nên rõ hơn.
@detail
C++20: `[]<class T>(std::vector<T>& v) { ... }` cho phép ràng buộc kiểu và dùng `T` bên trong.

Mẫu `overloaded` cho `std::visit`:

`template <class... F> struct overloaded : F... { using F::operator()...; };`
@follow Đệ quy trong lambda viết thế nào? :: Trước C++23 truyền chính nó vào như tham số auto&& self. C++23 viết [](this auto self, int n). Dùng std::function cũng được nhưng tốn hơn.
@trap Nói generic lambda chọn kiểu lúc chạy.
@key
- operator() là template
- auto&&, std::forward<decltype(x)>
- tham số template trong C++20

### [lf-api] [senior] Thiết kế hàm nhận callback, bạn chọn kiểu tham số nào?
@short
Em hỏi callback có được giữ lại không. Chỉ gọi trong lúc hàm chạy thì dùng template có ràng buộc std::invocable, nhanh nhất. Nếu phải lưu lại thì nhận std::function theo giá trị rồi move vào thành viên. Nếu là hàm ảo hoặc giao diện qua thư viện thì không dùng template được, nên dùng std::function. API C thì con trỏ hàm kèm void* dữ liệu.
@detail
Tài liệu của hàm phải nói rõ: callback chạy ở thread nào, có được gọi lại vào chính object không, và ném exception thì sao.
@follow Vì sao không nên gọi callback khi đang giữ khóa? :: Callback có thể gọi ngược lại hàm cần khóa đó và gây deadlock. Chép danh sách callback ra, nhả khóa, rồi mới gọi.
@trap Luôn nhận `const std::function<...>&` mà không nghĩ tới chi phí.
@key
- có lưu lại hay không
- template với std::invocable
- std::function theo giá trị rồi move
- thread, exception, gọi lại

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Lambda là object của một class không tên; capture là thành viên.
2. Capture theo giá trị lấy giá trị lúc tạo.
3. Lambda sống lâu hơn hàm: không `[&]`, cẩn thận với `this`.
4. Template để nhanh, `std::function` để lưu.
5. Đưa `unique_ptr` vào: `[p = std::move(p)]`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| capture | CÁP-chờ | The lambda captures the counter by value. |
| closure | CLÂU-zhờ | The closure object stores the captured variables. |
| callable | CO-lờ-bồ | std::function can hold any callable with that signature. |
| type erasure | taip i-RÊY-zhờ | Type erasure costs an indirect call. |
| callback | CO-bắc | The callback may outlive the object. |

**Đọc thêm:** [Lambda expressions](https://en.cppreference.com/w/cpp/language/lambda) · [std::function](https://en.cppreference.com/w/cpp/utility/functional/function) · [Core Guidelines: F.52, F.53](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rf-reference-capture)
