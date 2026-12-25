# Lambda, function pointer, std::function
@hook Lambda không phải phép màu: compiler biến nó thành một class nhỏ có `operator()`. Hiểu điều đó thì trả lời được capture nằm ở đâu, tốn bao nhiêu và khi nào bị treo.

## 1. Định nghĩa và cách hoạt động

- **Con trỏ hàm**: địa chỉ của một hàm trong vùng text. Không mang theo dữ liệu.
- **Functor**: object có `operator()`, nên gọi được như hàm.
- **Lambda**: cú pháp ngắn để tạo functor. Object sinh ra gọi là *closure*.
- **`std::function<R(Args...)>`**: vỏ bọc chứa được **mọi** thứ gọi được có chữ ký phù hợp.

```diagram lambda-closure
1. Capture theo giá trị thành một thành viên. Capture theo tham chiếu thực tế là một con trỏ.
2. `std::function` giấu kiểu của lambda: giữ con trỏ tới code gọi và code copy/hủy, kèm vùng đệm nhỏ.
3. Lambda không vừa vùng đệm thì `std::function` cấp phát trên heap.
```

```cpp run
#include <functional>
#include <iostream>

int main() {
    int x = 5, y = 7;

    auto f = [x, &y](int n) { return x + y + n; };

    struct Same {                                    // compiler sinh ra gần giống thế này
        int x;
        int& y;
        int operator()(int n) const { return x + y + n; }
    };
    Same g{x, y};

    x = 100;                                         // f giữ bản copy cũ
    y = 1;                                           // f thấy thay đổi
    std::cout << f(10) << " " << g(10) << "\n";

    auto empty = [](int n) { return n; };
    std::cout << sizeof(empty) << " " << sizeof(f) << " " << sizeof(std::function<int(int)>) << "\n";
}
```
```output
16 16
1 16 32
```

Mỗi lambda có **một kiểu riêng**, kể cả khi hai lambda viết giống hệt nhau. Vì vậy khi truyền vào template, compiler biết chính xác hàm nào và inline được.

### Các kiểu capture

| Viết | Nghĩa |
|---|---|
| `[]` | không capture |
| `[x]` | copy `x` |
| `[&x]` | tham chiếu tới `x` |
| `[=]` / `[&]` | tự capture mọi biến có dùng, theo giá trị / tham chiếu |
| `[p = std::move(p)]` | tạo thành viên mới, move vào (C++14) |
| `[this]` | capture con trỏ `this` |
| `[*this]` | copy cả object (C++17) |

`operator()` mặc định là `const`. Muốn sửa bản copy bên trong thì thêm `mutable`.

## 2. Cách dùng và lưu ý

- Lambda dùng ngay tại chỗ (`std::sort`, `find_if`): `[&]` là tiện và an toàn.
- Lambda **sống lâu hơn** hàm hiện tại (callback, thread, lưu vào thành viên): capture theo giá trị, viết rõ từng biến.
- Tham số nhận hàm: dùng template khi cần nhanh; dùng `std::function` khi phải lưu lại hoặc nằm trong giao diện ảo.

### Lỗi 1: capture tham chiếu tới biến đã chết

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

Sửa: `[n]() mutable { return ++n; }`, hoặc viết gọn hơn `[n = 0]() mutable { return ++n; }`.

### Lỗi 2: `[=]` trong hàm thành viên không copy thành viên

`[=] { return value_; }` thực ra capture `this`. Object bị hủy trước khi callback chạy là use-after-free. Từ C++20, capture `this` ngầm qua `[=]` bị coi là lỗi thời. Viết rõ `[v = value_]`, `[*this]`, hoặc `[self = weak_from_this()]`.

### Lỗi 3: `std::function` rỗng

Gọi một `std::function` chưa gán sẽ ném `std::bad_function_call`. Kiểm tra `if (f)`.

### Lỗi 4: dùng `std::function` trong vòng lặp nóng

Mỗi lần gọi là một lời gọi gián tiếp, không inline được. Nhận tham số bằng template `template <class F> void each(F&& f)`.

## 3. So sánh

| | Con trỏ hàm | Lambda / functor | `std::function` |
|---|---|---|---|
| Mang dữ liệu | không | có | có |
| Kích thước | 8 | tùy capture, từ 1 | 32 (libstdc++) |
| Inline | hiếm khi | có | không |
| Cấp phát heap | không | không | khi object lớn |
| Lưu nhiều loại trong một `vector` | cùng chữ ký | không | được |
| Dùng với API C | được | chỉ khi không capture | không |

| | `std::function` | `std::move_only_function` (C++23) | `std::function_ref` (C++26) |
|---|---|---|---|
| Sở hữu | có | có | không |
| Chứa lambda chỉ move được | không | được | được |
| Dùng cho | lưu lại, copy được | hàng đợi tác vụ | tham số hàm |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
