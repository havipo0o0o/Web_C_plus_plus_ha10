# Move semantics
@hook Move là "lấy ruột" của object sắp bỏ đi thay vì chép. Chỗ hay bị hỏi: `std::move` thật ra không move gì cả.

## 1. Định nghĩa và cách hoạt động

- **lvalue**: biểu thức có danh tính, dùng lại được: `x`, `v[0]`, `*p`.
- **prvalue**: giá trị tạm chưa có tên: `42`, `make()`, `T()`.
- **xvalue**: có danh tính nhưng sắp bỏ: `std::move(x)`.
- **rvalue** = prvalue + xvalue. Tham chiếu `T&&` chỉ gắn được với rvalue.
- **Move**: chuyển tài nguyên từ object nguồn sang object đích, để nguồn ở trạng thái **hợp lệ nhưng không xác định rõ giá trị**.

```diagram move-vector
1. `a` giữ ba con trỏ, dữ liệu nằm trên heap.
2. Copy: cấp phát vùng mới rồi chép từng phần tử. Tốn O(n).
3. Move: `b` lấy con trỏ của `a`, `a` thành rỗng. Chỉ vài phép gán, O(1), dù có một triệu phần tử.
```

```cpp run
#include <iostream>
#include <string>
#include <utility>
#include <vector>

int main() {
    std::vector<std::string> v;
    std::string s = "a string that lives on the heap";
    const char* before = s.data();

    v.push_back(std::move(s));                            // lấy vùng nhớ của s
    std::cout << (v[0].data() == before) << " ";          // cùng địa chỉ: không chép

    s = "new value";                                      // gán lại thì dùng tiếp được
    std::cout << s << "\n";
}
```
```output
1 new value
```

### Bên dưới: `std::move` chỉ là ép kiểu

`std::move(x)` là `static_cast<T&&>(x)`. Nó không sinh lệnh nào. Việc chuyển thật sự xảy ra trong **move constructor** hoặc **move assignment** mà nó giúp chọn.

```cpp run
#include <iostream>
#include <utility>

struct T {
    T() = default;
    T(const T&) { std::cout << "copy "; }
    T(T&&) noexcept { std::cout << "move "; }
};

int main() {
    T a;
    const T c;
    T&& r = std::move(a);         // chưa có gì xảy ra
    T b = r;                      // r có tên nên là lvalue: copy
    T d = std::move(r);
    T e = std::move(c);           // const: không lấy ruột được, thành copy
    std::cout << "\n";
}
```
```output
copy move copy 
```

### Forwarding reference

`T&&` với `T` **được suy ra** không phải rvalue reference mà là *forwarding reference*: nhận cả lvalue lẫn rvalue.

- Truyền lvalue `X`: `T` suy ra là `X&`, và `X& &&` gộp thành `X&`.
- Truyền rvalue `X`: `T` là `X`, tham số là `X&&`.
- `std::forward<T>(x)` trả lại đúng loại ban đầu. Dùng để chuyển tiếp tham số, như `emplace_back`, `make_unique`.

## 2. Cách dùng và lưu ý

- Move khi **không cần** object nữa. Sau đó chỉ gán lại hoặc hủy.
- Hàm giữ lại tham số: nhận theo giá trị rồi move vào thành viên.
- Hàm move phải `noexcept`.
- `std::forward` chỉ dùng với forwarding reference.

### Lỗi 1: `return std::move(local);`

Làm mất NRVO: thay vì không tốn gì, bạn phải trả một lần move. Viết `return local;`, compiler tự tránh copy hoặc tự move. GCC cảnh báo bằng `-Wpessimizing-move`.

### Lỗi 2: dùng object sau khi move

```cpp run bad
#include <iostream>
#include <memory>
#include <utility>

int main() {
    auto p = std::make_unique<int>(5);
    auto q = std::move(p);
    std::cout << (p == nullptr) << " " << *q << "\n";   // *p ở đây sẽ là lỗi
}
```
```output
1 5
```

`unique_ptr` được chuẩn đảm bảo thành null. `string` hay `vector` thì chỉ đảm bảo hợp lệ: đừng đọc giá trị của chúng. Công cụ `clang-tidy` có kiểm tra `bugprone-use-after-move`.

### Lỗi 3: move object `const`

`const std::string s; f(std::move(s));` lặng lẽ thành copy. Vì vậy đừng khai báo `const` cho biến cục bộ sắp trả về hoặc sắp move.

### Lỗi 4: nghĩ rằng move luôn nhanh

Kiểu không giữ tài nguyên trên heap thì move cũng là copy: `int`, `std::array<int, 1000>`, struct toàn số. `std::string` ngắn (SSO) cũng phải chép ký tự.

## 3. So sánh

| | Copy | Move |
|---|---|---|
| Nguồn sau đó | nguyên vẹn | hợp lệ, giá trị không xác định rõ |
| Chi phí với `vector` | O(n) + cấp phát | O(1) |
| Chi phí với `std::array` | O(n) | O(n) nếu phần tử không có gì để lấy |
| Có thể ném | có (hết bộ nhớ) | nên là `noexcept` |

| | `std::move(x)` | `std::forward<T>(x)` |
|---|---|---|
| Kết quả | luôn là rvalue | rvalue hoặc lvalue, theo `T` |
| Dùng với | biến mình không cần nữa | tham số `T&&` trong template |

| Tham số | Nhận lvalue | Nhận rvalue |
|---|---|---|
| `T&` | có | không |
| `const T&` | có | có (nhưng chỉ đọc) |
| `T&&` (kiểu cụ thể) | không | có |
| `T&&` (template suy ra) | có | có |

## 4. Câu hỏi phỏng vấn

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
Ngoại lệ cần `std::move`: trả về **thành viên** của object cục bộ (`return std::move(pair.first);`), hoặc trả về tham số kiểu tham chiếu khi thật sự muốn lấy ruột nó.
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

## 5. Trước khi vào phòng phỏng vấn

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
