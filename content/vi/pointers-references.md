# Con trỏ, tham chiếu và const
@hook Con trỏ là một biến chứa địa chỉ. Tham chiếu là tên khác của một object đã có. Nói rõ được sự khác nhau này, và đọc đúng các kiểu có `const`, là bài kiểm tra nền tảng gần như phỏng vấn nào cũng có.

## 1. Định nghĩa và cách hoạt động

- **Con trỏ** (`T*`): một object thật, có địa chỉ riêng, giá trị là địa chỉ của object khác hoặc `nullptr`. Trên máy 64 bit nó chiếm 8 byte, dù trỏ tới kiểu gì.
- **Tham chiếu** (`T&`): tên khác của một object. Phải gắn ngay khi khai báo và không gắn lại được.
- `&x` lấy địa chỉ của `x`. `*p` truy cập object mà `p` trỏ tới.

```diagram pointer-reference
1. `x` và `y` nằm ở hai địa chỉ khác nhau.
2. `p` là biến thứ ba, chứa địa chỉ của `x`.
3. `p = &y` đổi nội dung của `p`. `x` không bị ảnh hưởng.
4. `r` là tên khác của `x`. Vì vậy `r = y` **chép 9 vào `x`**, không làm `r` chuyển sang `y`.
```

```cpp run
#include <iostream>

int main() {
    int x = 7, y = 9;
    int* p = &x;
    int& r = x;

    p = &y;                 // p trỏ sang y
    r = y;                  // chép giá trị vào x

    std::cout << x << " " << *p << " " << (&r == &x) << "\n";
}
```
```output
9 9 1
```

### Bên dưới: tham chiếu thành lệnh máy gì?

Chuẩn không nói tham chiếu có chiếm bộ nhớ hay không. Trên thực tế:

- Tham chiếu cục bộ thường biến mất: compiler dùng thẳng object gốc.
- Tham số `T&` và thành viên kiểu `T&` được cài như một con trỏ, tốn 8 byte.

```cpp run asm
#include <iostream>

void incPtr(int* p) { ++*p; }
void incRef(int& r) { ++r; }

struct HasRef { int& r; };

int main() {
    int a = 1;
    incPtr(&a);
    incRef(a);
    std::cout << a << " " << sizeof(HasRef) << "\n";
}
```
```output
3 8
```

Xem assembly: hai hàm sinh ra **cùng một lệnh**, `add DWORD PTR [rdi], 1`.

### Đọc kiểu có `const`: từ phải sang trái

| Khai báo | Đọc là | Đổi `*p`? | Đổi `p`? |
|---|---|---|---|
| `const int* p` | con trỏ tới int hằng | không | có |
| `int const* p` | giống dòng trên | không | có |
| `int* const p` | con trỏ hằng tới int | có | không |
| `const int* const p` | con trỏ hằng tới int hằng | không | không |

`const` ở ngoài cùng (của chính `p`) gọi là *top-level const*; `const` của vùng được trỏ tới gọi là *low-level const*.

### Số học con trỏ

`p + 1` tiến thêm `sizeof(T)` byte, không phải 1 byte. Chỉ hợp lệ trong cùng một mảng, kể cả vị trí ngay sau phần tử cuối (được giữ, không được đọc).

## 2. Cách dùng và lưu ý

- Tham số chỉ đọc: `const T&` cho object lớn, theo giá trị cho kiểu nhỏ.
- Tham số cần sửa: `T&`.
- Đối số **có thể không có**: `T*`, và kiểm tra `nullptr`.
- Sở hữu object: smart pointer, không dùng con trỏ thô.

### Lỗi 1: tham chiếu treo

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int& first = v[0];
    v.resize(1000);                 // cấp phát lại, first treo
    std::cout << first << "\n";
}
```

Tham chiếu không null không có nghĩa là luôn hợp lệ. Object chết thì tham chiếu cũng hỏng theo.

### Lỗi 2: giải tham chiếu null

`*p` khi `p` là `nullptr` là UB, dù thường biểu hiện là segfault. Compiler còn có thể bỏ luôn đoạn kiểm tra `if (p)` nếu nó đứng **sau** chỗ đã dùng `*p`.

### Lỗi 3: `NULL` và `0` với overload

```cpp run good
#include <iostream>

void f(int)   { std::cout << "int\n"; }
void f(char*) { std::cout << "pointer\n"; }

int main() {
    f(0);            // chọn int
    f(nullptr);      // đúng ý
}
```
```output
int
pointer
```

`nullptr` có kiểu riêng `std::nullptr_t`, chỉ đổi được sang con trỏ, không đổi sang số nguyên.

### Lỗi 4: `int* a, b;`

Dấu `*` chỉ thuộc về `a`. `b` là `int`. Mỗi dòng khai báo một biến.

## 3. So sánh

| | Con trỏ | Tham chiếu |
|---|---|---|
| Có thể rỗng | có (`nullptr`) | không |
| Đổi sang object khác | được | không |
| Phải khởi tạo | không bắt buộc, nhưng nên | bắt buộc |
| Địa chỉ riêng | có | không lấy được |
| Cộng trừ, mảng | có | không |
| Đặt trong container | được | không (`std::reference_wrapper` thay thế) |
| Giữ object tạm sống lâu hơn | không | `const T&` cục bộ thì có |

**Quy tắc chọn:** mặc định dùng tham chiếu; dùng con trỏ khi cần "không có" hoặc cần đổi đích.

## 4. Câu hỏi phỏng vấn

### [pr-diff] [fresher] Con trỏ và tham chiếu khác nhau thế nào?
@short
Con trỏ là một biến chứa địa chỉ, có thể null, có thể đổi sang trỏ object khác. Tham chiếu là tên khác của một object, phải gắn ngay khi khai báo, không null và không gắn lại được. Em dùng tham chiếu làm mặc định cho tham số, và dùng con trỏ khi đối số có thể không có.
@detail
Bên dưới, tham số kiểu tham chiếu thường được truyền như con trỏ, nên tốc độ như nhau. Khác nhau nằm ở ý nghĩa và mức an toàn.
@follow Tham chiếu có tốn bộ nhớ không? :: Chuẩn không quy định. Tham chiếu cục bộ thường bị tối ưu mất, nhưng làm thành viên của class thì tốn chỗ như một con trỏ.
@trap Nói "tham chiếu luôn an toàn". Nó vẫn treo được khi object gốc đã chết.
@key
- null được và không null
- đổi đích được và không
- phải khởi tạo
- mặc định tham chiếu, con trỏ khi có thể không có

### [pr-const] [fresher] Phân biệt const int* p và int* const p.
@short
Đọc từ phải sang trái. const int* p là con trỏ tới int hằng: đổi được p nhưng không sửa được giá trị qua p. int* const p là con trỏ hằng tới int: sửa được giá trị nhưng không đổi được p. Muốn cấm cả hai thì viết const int* const p.
@detail
`const int*` chỉ hứa "không sửa **qua con trỏ này**". Object gốc vẫn có thể bị sửa bằng đường khác.
@follow Hàm nhận const int* có gọi được với int* không? :: Được, thêm const là an toàn và tự động. Chiều ngược lại thì không.
@trap Nói "const int* nghĩa là giá trị không bao giờ đổi".
@key
- đọc phải sang trái
- const của vùng trỏ tới và của con trỏ
- chỉ cấm sửa qua con trỏ đó

### [pr-nullptr] [junior] Vì sao nên dùng nullptr thay cho NULL?
@short
Vì NULL thực chất là số 0 hoặc hằng tương tự, nên khi có hai hàm nhận int và con trỏ thì có thể gọi nhầm bản int. nullptr có kiểu riêng, chỉ đổi được sang con trỏ, nên chọn đúng overload và rõ nghĩa hơn khi đọc.
@detail
Trong template càng rõ: `0` được suy ra là `int`, rồi không đổi được sang con trỏ nữa; `nullptr` suy ra `std::nullptr_t` và vẫn dùng được.
@follow delete nullptr có sao không? :: Không sao, chuẩn nói rõ là không làm gì.
@trap Nói "chỉ là cách viết mới cho đẹp".
@key
- NULL là số nguyên
- chọn đúng overload
- std::nullptr_t

### [pr-param] [junior] Khi nào truyền theo giá trị, theo const tham chiếu, theo tham chiếu, theo con trỏ?
@short
Kiểu nhỏ như int, double thì truyền theo giá trị. Object lớn chỉ đọc thì dùng const tham chiếu để khỏi copy. Cần sửa đối số thì dùng tham chiếu. Đối số có thể không có thì dùng con trỏ. Nếu hàm giữ lại một bản cho riêng mình, em nhận theo giá trị rồi move vào.
@detail
Mốc thường dùng: tới khoảng hai lần cỡ con trỏ (16 byte) thì truyền theo giá trị. Truyền qua thanh ghi thì khỏi phải đọc bộ nhớ, và compiler tối ưu dễ hơn vì không lo bị trùng địa chỉ.

`std::string_view` và `std::span` truyền theo giá trị.
@follow Trả về nhiều kết quả thì sao? :: Trả về struct hoặc std::optional thay vì tham số ra, vì nơi gọi đọc dễ hơn.
@trap Dùng `const int&` cho mọi tham số vì "tham chiếu nhanh hơn".
@key
- nhỏ thì theo giá trị
- lớn, chỉ đọc thì const&
- sửa thì &, có thể không có thì *
- giữ lại thì theo giá trị rồi move

### [pr-dangling] [middle] Dangling reference là gì? Cho ví dụ ngoài việc trả về biến cục bộ.
@short
Là tham chiếu tới object đã hết đời. Ví dụ hay gặp: giữ tham chiếu tới phần tử vector rồi push_back làm vector cấp phát lại; string_view trỏ vào string tạm; lambda capture bằng tham chiếu nhưng chạy sau khi hàm đã kết thúc. Đọc qua đó là hành vi không xác định.
@detail
Cách tránh: giữ chỉ số thay vì tham chiếu, giữ bản copy, hoặc dùng `shared_ptr`/`weak_ptr` khi thời gian sống không rõ.

AddressSanitizer bắt được phần lớn các trường hợp này lúc chạy.
@follow const T& gắn với object tạm có treo không? :: Khi là biến cục bộ thì không, object tạm được kéo dài đời sống theo tham chiếu. Nhưng làm thành viên class, hoặc trả về từ hàm, thì không được kéo dài.
@trap Nói "tham chiếu không null nên không thể sai".
@key
- object gốc đã hết đời
- vector cấp phát lại
- lambda, string_view
- ASan, giữ chỉ số hoặc bản copy

### [pr-const-method] [middle] const ở cuối hàm thành viên nghĩa là gì? mutable dùng khi nào?
@short
Nghĩa là hàm hứa không đổi trạng thái nhìn thấy được của object, và chỉ hàm như vậy mới gọi được trên object const. Bên dưới, this trở thành con trỏ tới const. mutable cho phép sửa một thành viên trong hàm const, dùng cho thứ không thuộc trạng thái logic như cache hoặc mutex.
@detail
`const` chỉ áp cho lớp ngoài: nếu thành viên là `int* p` thì trong hàm const vẫn sửa được `*p`. Muốn chặn cả bên trong thì tự viết hai bản hàm, hoặc dùng container giữ giá trị.
@follow Vì sao vector có hai bản operator[]? :: Bản const trả const T&, bản thường trả T&, để dùng được cho cả vector const và vector thường.
@trap Dùng const_cast để sửa trong hàm const. Nếu object vốn là const thì là UB.
@key
- hứa không đổi object
- this trỏ tới const
- mutable cho cache, mutex
- const không lan xuống vùng được trỏ

### [pr-alias] [senior] Aliasing ảnh hưởng tới tối ưu thế nào?
@short
Khi hai con trỏ có thể trỏ cùng một chỗ, compiler phải đọc lại từ bộ nhớ sau mỗi lần ghi, nên không giữ được giá trị trong thanh ghi và khó vector hóa. Trong vòng lặp nóng, em chép giá trị ra biến cục bộ trước, hoặc dùng phần mở rộng __restrict khi chắc chắn không trùng.
@detail
Ví dụ: `for (i) sum_out += a[i];` với `int& sum_out`. Compiler không biết `sum_out` có nằm trong `a` không, nên phải ghi ra bộ nhớ ở mỗi vòng. Dùng biến cục bộ `int s` rồi gán một lần.

Quy tắc strict aliasing giúp compiler giả định hai con trỏ khác kiểu không trùng nhau, trừ `char`, `unsigned char` và `std::byte`.
@follow C++ có từ khóa restrict không? :: Không, đó là của C99. GCC, Clang, MSVC có `__restrict` dạng mở rộng.
@trap Nói "tham chiếu thì không bị aliasing".
@key
- hai con trỏ cùng một chỗ
- phải đọc lại bộ nhớ, khó vector hóa
- biến cục bộ, __restrict
- strict aliasing

### [pr-ownership] [senior] Trong code review, thấy con trỏ thô bạn kiểm tra gì?
@short
Em hỏi ba điều: ai sở hữu object, nó có thể null không, và object có sống lâu hơn con trỏ không. Con trỏ thô chỉ nên nghĩa là "nhìn, không sở hữu". Nếu nó sở hữu thì đổi sang unique_ptr. Nếu không bao giờ null thì đổi sang tham chiếu. Nếu là một dãy thì dùng span.
@detail
Mục tiêu là để kiểu dữ liệu nói thay comment:

- `unique_ptr<T>`: chuyển quyền sở hữu.
- `T&`: mượn, chắc chắn có.
- `T*`: mượn, có thể không có.
- `span<T>`: mượn một dãy, có kèm độ dài.
@follow API C trả về con trỏ phải free thì sao? :: Bọc ngay vào unique_ptr với deleter riêng ở chỗ nhận, để phần còn lại của code không phải nhớ.
@trap Yêu cầu thay mọi con trỏ thô bằng shared_ptr.
@key
- ai sở hữu, null được không, sống tới khi nào
- con trỏ thô là không sở hữu
- unique_ptr, tham chiếu, span

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Con trỏ là object chứa địa chỉ; tham chiếu là tên khác.
2. Gán vào tham chiếu là gán vào object gốc.
3. Đọc `const` từ phải sang trái.
4. Tham chiếu không null nhưng vẫn có thể treo.
5. Con trỏ thô trong code hiện đại nghĩa là "không sở hữu".

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| pointer | POIN-tờ | A pointer stores an address and can be null. |
| reference | RE-frần(s) | A reference is an alias for an existing object. |
| dereference | đi-RE-frần(s) | Dereferencing a null pointer is undefined behavior. |
| dangling | ĐENG-gling | The reference dangles after the vector reallocates. |
| ownership | ÂU-nờ-síp | A raw pointer should not express ownership. |

**Đọc thêm:** [Reference declaration](https://en.cppreference.com/w/cpp/language/reference) · [Pointer declaration](https://en.cppreference.com/w/cpp/language/pointer) · [Core Guidelines: truyền tham số](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rf-conventional)
