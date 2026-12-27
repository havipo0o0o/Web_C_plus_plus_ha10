# Con trỏ, tham chiếu và const
@hook Con trỏ là một biến chứa địa chỉ. Tham chiếu là tên khác của một object đã có. Nói rõ được sự khác nhau này, và đọc đúng các kiểu có `const`, là bài kiểm tra nền tảng gần như phỏng vấn nào cũng có.

## Tổng quan

Bộ nhớ giống một dãy nhà đánh số: mỗi byte có một địa chỉ. Khai báo `int x = 7;` là chọn một căn nhà, dán tên `x` lên cửa và để số 7 vào trong.

Nhiều khi bạn cần nói tới căn nhà đó từ nơi khác mà không muốn chép đồ trong nhà ra: đưa cho một hàm để nó sửa, nối các nút của danh sách, tránh copy một object to. C++ có hai cách:

- **Con trỏ**: ghi địa chỉ ra một tờ giấy. Tờ giấy là vật riêng, viết lại địa chỉ khác lên được, để trống cũng được.
- **Tham chiếu**: đặt thêm một cái tên cho chính căn nhà đó. Không có tờ giấy nào cả.

```map
Con trỏ :: Một biến có giá trị là địa chỉ.
nullptr :: Con trỏ không trỏ tới đâu cả.
Tham chiếu :: Tên khác của một object đã có.
const với con trỏ :: Cấm sửa đích, hay cấm đổi địa chỉ?
Số học con trỏ :: Cộng 1 là tiến một phần tử, không phải một byte.
Con trỏ cấp hai và void* :: Con trỏ tới con trỏ, và con trỏ không biết kiểu.
Truyền tham số :: Khi nào dùng giá trị, tham chiếu, con trỏ.
```

## 1. Con trỏ

### Là gì

Một biến bình thường, chỉ khác ở chỗ **giá trị của nó là một địa chỉ**. Trên máy 64 bit, con trỏ nào cũng 8 byte, dù trỏ tới một `char` hay một object 1 MB.

Hai ký hiệu cần phân biệt:

- `&x` đọc là "địa chỉ của `x`".
- `*p` đọc là "thứ nằm ở địa chỉ mà `p` đang giữ".

```diagram pointer-deref
1. `int x = 7;` Biến `x` nằm ở địa chỉ 1000 (số bịa cho dễ nhìn).
2. `int* p = &x;` Biến `p` là một ô nhớ khác, ở địa chỉ 2000. Bên trong ghi số 1000.
3. `*p = 8;` CPU đọc `p` thấy 1000, đi tới địa chỉ 1000 và ghi 8 vào đó. Vậy là `x` đổi.
4. `p = &y;` Lần này sửa chính `p`: nó giữ địa chỉ khác. `x` không bị ảnh hưởng.
```

### Cách dùng

```cpp run
#include <iostream>

struct Point { int x, y; };

int main() {
    int a = 7, b = 9;
    int* p = &a;                    // p giữ địa chỉ của a
    *p = 8;                         // ghi qua con trỏ: a đổi
    std::cout << a << " " << *p << "\n";

    p = &b;                         // p trỏ sang b, a giữ nguyên
    std::cout << a << " " << *p << "\n";

    Point t{1, 2};
    Point* q = &t;
    q->x = 5;                       // viết tắt của (*q).x
    std::cout << t.x << " " << sizeof(p) << " " << sizeof(q) << "\n";
}
```
```output
8 8
8 9
5 8 8
```

### Bên dưới

`*p = 8` là hai bước: đọc giá trị của `p` để biết địa chỉ, rồi ghi vào địa chỉ đó. Nếu thứ được trỏ tới nằm xa trong bộ nhớ, bước thứ hai có thể phải chờ RAM, chậm gấp trăm lần đọc từ cache. Đó là lý do cấu trúc nhiều con trỏ như danh sách liên kết hay chậm.

### Khi nào dùng

- Đối tượng **có thể không có**, hoặc có thể đổi trong lúc chạy.
- Làm việc với mảng C và thư viện C.
- Cấu trúc dữ liệu tự nối với nhau: cây, danh sách.

Muốn **sở hữu** object trên heap thì dùng smart pointer. Con trỏ thô trong C++ hiện đại chỉ nên mang nghĩa "nhìn nhờ, không chịu trách nhiệm xóa".

### Lỗi hay gặp

**Con trỏ chưa khởi tạo.** `int* p;` chứa địa chỉ rác. Dùng `*p` là đọc ghi một chỗ ngẫu nhiên. Luôn viết `int* p = nullptr;` hoặc gán ngay.

**`int* a, b;`** Dấu `*` chỉ thuộc về `a`, còn `b` là `int`. Mỗi dòng khai báo một biến.

**Con trỏ treo** (dangling): object đã chết mà con trỏ vẫn giữ địa chỉ cũ. Nhìn con trỏ không thể biết được. Xem bài [Lỗi bộ nhớ và cách dò](#/vi/l/memory-bugs).

## 2. nullptr

### Là gì

Giá trị đặc biệt nói rằng "con trỏ này **không trỏ tới đâu cả**". Nhờ nó, bạn phân biệt được "chưa có" với "có".

### Cách dùng

```cpp run
#include <iostream>

const char* findName(int id) {
    if (id == 1) return "Ann";
    return nullptr;                             // không tìm thấy
}

int main() {
    for (int id : {1, 2}) {
        const char* name = findName(id);
        // con trỏ trong if: khác null là đúng
        if (name) std::cout << name << "\n";
        else std::cout << "nobody\n";
    }
}
```
```output
Ann
nobody
```

### Bên dưới

Bên trong, null thường là địa chỉ 0. Hệ điều hành cố ý không cấp trang nhớ ở quanh địa chỉ 0, nên đọc vào đó thì CPU báo lỗi và bạn nhận segmentation fault. Nhưng chuẩn nói đó là UB, không hứa sẽ crash: compiler được phép giả định bạn không bao giờ làm vậy.

Vì sao không viết `NULL` hay `0` như trong C? Vì chúng là số nguyên, gây chọn nhầm hàm:

```cpp run good
#include <iostream>

void f(int)   { std::cout << "int\n"; }
void f(char*) { std::cout << "pointer\n"; }

int main() {
    f(0);            // chọn bản int
    f(nullptr);      // đúng ý
}
```
```output
int
pointer
```

`nullptr` có kiểu riêng là `std::nullptr_t`, chỉ đổi được sang con trỏ, không đổi sang số.

### Lỗi hay gặp

**Kiểm tra sau khi đã dùng.** Compiler lập luận: "đã đọc `*p` thì `p` không thể null", nên xóa luôn phép kiểm tra:

```cpp bad
int n = *p;                 // dùng trước
if (p == nullptr) return;   // compiler được phép bỏ dòng này
```

**Nghĩ rằng khác null là an toàn.** Con trỏ treo cũng khác null. `if (p)` chỉ trả lời "có phải null không", không trả lời "object còn sống không".

## 3. Tham chiếu

### Là gì

`int& r = x;` khai báo `r` là **tên khác của `x`**. Từ đó trở đi, viết `r` hay viết `x` là như nhau. Vì vậy:

- Phải gắn với một object **ngay khi khai báo**.
- **Không bao giờ gắn lại** sang object khác được.
- Không có tham chiếu "rỗng".

```diagram pointer-reference
1. `x` và `y` nằm ở hai địa chỉ khác nhau.
2. `p` là biến thứ ba, chứa địa chỉ của `x`.
3. `p = &y` đổi nội dung của `p`. `x` không bị ảnh hưởng.
4. `r` là tên khác của `x`. Vì vậy `r = y` **chép 9 vào `x`**, không làm `r` chuyển sang `y`.
```

### Cách dùng

```cpp run
#include <iostream>
#include <vector>

int main() {
    int x = 7, y = 9;
    int& r = x;
    r = y;                                      // chép giá trị 9 vào x
    std::cout << x << " " << (&r == &x) << "\n";

    std::vector<int> v{1, 2, 3};
    for (int& e : v) e *= 10;                   // có &: sửa thẳng phần tử
    for (int e : v) e = 0;                      // không &: chỉ sửa bản copy
    std::cout << v[0] << " " << v[2] << "\n";
}
```
```output
9 1
10 30
```

`&r == &x` đúng, vì lấy địa chỉ của `r` chính là lấy địa chỉ của `x`.

### Bên dưới

Chuẩn không nói tham chiếu có chiếm bộ nhớ hay không. Trong thực tế:

- Tham chiếu cục bộ thường biến mất: compiler dùng thẳng object gốc.
- Tham số `T&` và thành viên kiểu `T&` được cài **như một con trỏ**, tốn 8 byte.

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

Bấm "Xem assembly": hai hàm sinh ra **cùng một lệnh**, `add DWORD PTR [rdi], 1`. Khác biệt giữa con trỏ và tham chiếu nằm ở luật của ngôn ngữ, không nằm ở lệnh máy.

### Lỗi hay gặp

**Tham chiếu treo.** Không null không có nghĩa là luôn hợp lệ. Object chết thì tham chiếu hỏng theo:

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int& first = v[0];
    v.resize(1000);                 // vector dời sang chỗ mới, first treo
    std::cout << first << "\n";
}
```

**Giữ tham chiếu tới object tạm qua một hàm.** `const std::string& s = pick(a, std::string("x"));` nếu `pick` trả về tham chiếu tới tham số thì object tạm đã chết ở cuối dòng.

## 4. const với con trỏ

### Là gì

Có hai thứ có thể bị khóa: **object được trỏ tới** và **chính con trỏ**. Vị trí của chữ `const` cho biết khóa cái nào. Cách đọc: bắt đầu từ tên biến, đi **từ phải sang trái**.

```diagram pointer-const
1. `const int* p`: khóa nằm ở số. Không sửa được số qua `p`, nhưng `p` trỏ sang chỗ khác được.
2. `int* const p`: khóa nằm ở `p`. Sửa được số, nhưng `p` không đổi đích được nữa.
3. `const int* const p`: khóa cả hai.
```

### Cách dùng

| Khai báo | Đọc từ phải sang trái | Sửa `*p`? | Đổi `p`? |
|---|---|---|---|
| `const int* p` | p là con trỏ tới int hằng | không | có |
| `int const* p` | y như dòng trên | không | có |
| `int* const p` | p là con trỏ hằng tới int | có | không |
| `const int* const p` | p là con trỏ hằng tới int hằng | không | không |

```cpp run
#include <iostream>

int main() {
    int x = 1, y = 2;

    const int* a = &x;      // hứa không sửa số
    a = &y;                 // đổi đích thì được
    // *a = 5;              // lỗi biên dịch

    int* const b = &x;      // hứa không đổi đích
    *b = 10;                // sửa số thì được
    // b = &y;              // lỗi biên dịch

    std::cout << *a << " " << x << "\n";
}
```
```output
2 10
```

**`const` ở cuối hàm thành viên** cùng một ý: `int size() const;` hứa rằng hàm không sửa object. Bên trong hàm, `this` có kiểu `const T*`. Chỉ hàm có `const` mới gọi được trên object `const`. Thành viên khai báo `mutable` được miễn luật này, dùng cho thứ không ảnh hưởng tới giá trị nhìn từ ngoài: cache, mutex.

### Khi nào dùng

Đánh dấu `const` cho mọi thứ không cần sửa. Người đọc biết ngay hàm nào chỉ đọc, và compiler bắt lỗi giúp bạn.

### Lỗi hay gặp

**Nghĩ rằng `const int* p` làm số được trỏ tới thành hằng.** Nó chỉ cấm sửa **qua `p`**. Người khác giữ `int*` tới cùng chỗ vẫn sửa được, nên hai lần đọc `*p` có thể ra hai giá trị khác nhau.

**`const` chỉ có hiệu lực một tầng.** Trong object `const`, thành viên `int* data` trở thành `int* const`: không đổi được `data`, nhưng vẫn sửa được `data[0]`.

## 5. Số học con trỏ

### Là gì

Con trỏ cộng trừ được với số nguyên. `p + 1` là **phần tử kế tiếp**, tức là tiến thêm `sizeof(T)` byte chứ không phải 1 byte. Nhờ vậy con trỏ dùng để đi trên mảng.

```diagram pointer-step
1. `int a[4]`, mỗi phần tử 4 byte. `p = a` trỏ tới phần tử đầu, địa chỉ 1000.
2. `p + 1` là địa chỉ 1004, đúng phần tử thứ hai. Compiler tự nhân với `sizeof(int)`.
3. `a + 4` là vị trí **ngay sau** phần tử cuối. Được phép giữ địa chỉ này để so sánh, không được đọc.
```

### Cách dùng

```cpp run
#include <iostream>

int main() {
    int a[4] = {10, 20, 30, 40};
    int* p = a;  // mảng tự đổi thành con trỏ tới phần tử đầu
    // p[2] chính là *(p + 2)
    std::cout << *p << " " << *(p + 2) << " " << p[2] << "\n";

    int sum = 0;
    // a + 4 chỉ dùng làm mốc dừng
    for (const int* it = a; it != a + 4; ++it) sum += *it;
    std::cout << sum << "\n";

    std::cout << (&a[3] - &a[1]) << "\n";  // hiệu hai con trỏ là số phần tử
}
```
```output
10 30 30
100
2
```

Vòng `for` dùng con trỏ ở trên chính là mẫu của iterator trong thư viện chuẩn: `begin` là `a`, `end` là `a + 4`.

### Lỗi hay gặp

**Đi ra ngoài mảng.** Chỉ được tính toán trong một mảng, thêm đúng một vị trí sau phần tử cuối. Đọc `*(a + 4)`, hoặc chỉ cần tính `a + 5`, đã là UB.

**Trừ hoặc so sánh `<` hai con trỏ của hai mảng khác nhau.** Kết quả không có nghĩa.

**Cộng trừ trên `void*`.** Không biết kích thước phần tử nên chuẩn không cho phép.

## 6. Con trỏ cấp hai và void*

### Là gì

Hai loại con trỏ này gặp nhiều trong code C, nên interviewer hay hỏi:

- **Con trỏ cấp hai** `int**`: một tờ giấy ghi địa chỉ của **một tờ giấy khác**. Nó trỏ tới một biến con trỏ, chứ không trỏ tới số nguyên.
- **`void*`**: một địa chỉ **không kèm kiểu**. Nó nói "có thứ gì đó ở đây" nhưng không nói đó là gì, nên không đọc được cho tới khi bạn ép về kiểu đúng.

### Cách dùng

**Con trỏ cấp hai** để hàm sửa được chính con trỏ của người gọi. Con trỏ cũng được truyền theo giá trị như mọi biến khác, nên gán vào bản sao thì bên ngoài không thấy gì:

```cpp run
#include <iostream>

void wrong(int* p, int* target) { p = target; }     // chỉ đổi bản sao
void byPointer(int** p, int* target) { *p = target; }   // kiểu C
void byReference(int*& p, int* target) { p = target; }  // kiểu C++

int main() {
    int a = 1, b = 2;
    int* p = &a;
    wrong(p, &b);
    std::cout << *p << " ";
    byPointer(&p, &b);
    std::cout << *p << " ";
    byReference(p, &a);
    std::cout << *p << "\n";
}
```
```output
1 2 1
```

Tham số `char** argv` của `main` cũng là con trỏ cấp hai: nó trỏ tới phần tử đầu của một mảng các chuỗi C.

**`void*`** để viết một hàm dùng cho mọi kiểu. `malloc` trả về `void*` vì nó không biết bạn định để gì vào đó. Mọi con trỏ tới object tự đổi thành `void*`, còn chiều về thì phải ép kiểu:

```cpp run
#include <iostream>

void addOne(void* data) {
    int* n = static_cast<int*>(data);   // bạn phải tự biết đây là int
    ++*n;
}

int main() {
    int x = 41;
    addOne(&x);
    std::cout << x << "\n";
}
```
```output
42
```

### Khi nào dùng

Trong C++ gần như không cần tự viết: thay `int**` bằng `int*&` hoặc giá trị trả về, thay `void*` bằng template, `std::variant` hoặc `std::any`. Bạn vẫn gặp cả hai ở ranh giới với thư viện C, ví dụ tham số `void* user` của các callback.

### Lỗi hay gặp

**Ép `void*` về sai kiểu.** Compiler không giúp được gì vì thông tin kiểu đã mất. Đọc `double` qua một `int*` là UB.

**Nghĩ `int**` là mảng hai chiều.** `int m[3][4]` là 12 số nằm liền nhau. `int**` trỏ tới một **con trỏ**. Truyền `m` cho hàm nhận `int**` là lỗi biên dịch; ép kiểu cho qua thì chương trình đọc các số nguyên như thể chúng là địa chỉ rồi crash.

## 7. Truyền tham số

### Là gì

Nơi con trỏ và tham chiếu được dùng nhiều nhất. Mặc định, C++ **copy** đối số vào tham số. Muốn hàm làm việc với object gốc thì truyền tham chiếu hoặc con trỏ.

### Cách dùng

```cpp run
#include <iostream>
#include <string>

void swapInts(int& a, int& b) { int t = a; a = b; b = t; }          // cần sửa: T&
// object lớn, chỉ đọc: const T&
std::size_t length(const std::string& s) { return s.size(); }
void setTitle(std::string& out, const char* title) {  // có thể không có: con trỏ
    out = title ? title : "untitled";
}

int main() {
    int x = 1, y = 2;
    swapInts(x, y);
    std::string t;
    setTitle(t, nullptr);
    std::cout << x << " " << y << " " << length("hello") << " " << t << "\n";
}
```
```output
2 1 5 untitled
```

### Khi nào dùng

| Bạn cần | Viết |
|---|---|
| Đọc kiểu nhỏ (`int`, `double`, con trỏ) | `T` |
| Đọc object lớn | `const T&` |
| Sửa đối số của người gọi | `T&` |
| Đối số có thể không có | `T*`, nhớ kiểm tra null |
| Giữ lại một bản riêng | `T`, rồi `std::move` vào thành viên |
| Nhận quyền sở hữu | `std::unique_ptr<T>` |
| Đọc chuỗi, đọc một đoạn mảng | `std::string_view`, `std::span<const T>` |

### Lỗi hay gặp

**Truyền con trỏ theo giá trị rồi gán cho nó.** Con trỏ cũng bị copy như mọi biến khác:

```cpp bad
void reset(int* p) { p = nullptr; }  // chỉ đổi bản copy, bên ngoài không thay đổi
void reset(int*& p) { p = nullptr; }    // đúng: tham chiếu tới con trỏ
```

**Hai tham số trỏ vào cùng một object** (aliasing). `void f(int& a, const int& b)` gọi bằng `f(x, x)` thì sửa `a` là `b` đổi theo. Compiler cũng phải đề phòng chuyện đó, nên phải đọc lại `b` từ bộ nhớ sau mỗi lần ghi `a`, làm code chậm hơn. Chép `b` ra một biến cục bộ là hết cả hai vấn đề.

## 8. Kết hợp và so sánh

**Con trỏ và tham chiếu đặt cạnh nhau:**

| | Con trỏ | Tham chiếu |
|---|---|---|
| Có thể rỗng | có (`nullptr`) | không |
| Đổi sang object khác | được | không |
| Phải khởi tạo | không bắt buộc, nhưng nên | bắt buộc |
| Địa chỉ riêng | có | không lấy được |
| Cộng trừ, đi trên mảng | có | không |
| Đặt trong container | được | không, dùng `std::reference_wrapper` thay |
| Giữ object tạm sống lâu hơn | không | `const T&` cục bộ thì có |

**Chọn thế nào?** Mặc định dùng tham chiếu. Dùng con trỏ khi cần nói "có thể không có", cần đổi đích, hoặc làm việc với mảng C. Cần sở hữu thì dùng smart pointer.

**Ví dụ dùng cả bài: tìm trong mảng.** Hàm trả về con trỏ vì có thể không tìm thấy, nhận `const` vì chỉ đọc, đi bằng số học con trỏ:

```cpp run
#include <iostream>

const int* find(const int* first, const int* last, const int& value) {
    for (; first != last; ++first)              // số học con trỏ
        if (*first == value) return first;
    return nullptr;                             // không có
}

int main() {
    int a[] = {4, 8, 15, 16};
    if (const int* p = find(a, a + 4, 15))  // trả lời hai câu: có không, và ở đâu
        std::cout << "index " << p - a << "\n";
    std::cout << (find(a, a + 4, 23) == nullptr) << "\n";
}
```
```output
index 2
1
```

**Khi review code, thấy một con trỏ thô thì hỏi gì?** Ai sở hữu object này? Object sống lâu hơn con trỏ không? Null có hợp lệ không, và ai kiểm tra? Nếu trỏ vào mảng thì kích thước ở đâu? Trả lời được cả bốn câu ngay từ kiểu dữ liệu là code tốt: `unique_ptr` trả lời câu một, `T&` trả lời câu ba, `std::span` trả lời câu bốn.

## 9. Câu hỏi phỏng vấn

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

### [pr-kinds] [fresher] Null pointer, dangling pointer, wild pointer và void pointer khác nhau thế nào?
@short
Null pointer là con trỏ có chủ ý không trỏ tới đâu, kiểm tra được bằng so sánh với nullptr. Dangling pointer trỏ tới object đã bị hủy. Wild pointer là con trỏ chưa khởi tạo, chứa địa chỉ rác. Với hai loại sau, không câu if nào phát hiện được. Void pointer thì khác hẳn: nó hợp lệ, chỉ là không mang theo kiểu, nên phải ép về kiểu đúng trước khi đọc.
@detail
Cách phòng: khởi tạo mọi con trỏ ngay khi khai báo thì không có wild pointer; dùng smart pointer và tham chiếu có phạm vi rõ ràng thì ít gặp dangling pointer.

Gán `p = nullptr` sau khi `delete p` chỉ cứu được chính biến `p`. Các bản sao của nó vẫn treo.
@follow Đọc qua null pointer và qua dangling pointer, cái nào nguy hiểm hơn? :: Cả hai đều là UB. Trong thực tế null thường crash ngay tại chỗ nên dễ tìm. Dangling hay đọc được giá trị cũ, chương trình chạy tiếp với dữ liệu sai, nên khó tìm hơn nhiều.
@trap Nói kiểm tra if (p) là phát hiện được dangling pointer.
@key
- null: cố ý không trỏ, kiểm tra được
- dangling: object đã chết
- wild: chưa khởi tạo
- void*: hợp lệ, không có kiểu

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

## 10. Trước khi vào phòng phỏng vấn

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
