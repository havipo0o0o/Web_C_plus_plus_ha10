# Copy và Rule of 3/5/0
@hook Class nào giữ con trỏ thô mà quên viết hàm copy thì sớm muộn cũng double free. Đây là bài code tay hay gặp nhất: "hãy viết class String".

## Tổng quan

Copy một `int` thì ai cũng hiểu: có thêm một số giống hệt. Còn copy một object đang giữ **con trỏ** thì sao? Chép con trỏ, hay chép cả thứ nó trỏ tới? Hai cách cho hai kết quả khác hẳn nhau, và compiler không hỏi bạn. Nó tự chọn cách chép con trỏ.

Với `std::string` hay `std::vector`, người viết thư viện đã lo việc này. Nhưng khi **bạn** viết một class tự quản lý bộ nhớ, bạn là người phải lo. Có năm hàm liên quan tới chuyện đó, và ba "quy tắc" giúp nhớ khi nào phải viết hàm nào.

```map
Copy nông và copy sâu :: Chép địa chỉ, hay chép cả nội dung.
Copy constructor :: Tạo object mới từ object có sẵn.
Phép gán copy :: Ghi đè lên một object đã có, và copy-and-swap.
Rule of 3 :: Viết một trong ba hàm thì phải viết cả ba.
Rule of 5 :: Thêm hai hàm move để khỏi copy thừa.
Rule of 0 :: Cách tốt nhất: không viết hàm nào.
```

Đi theo đúng thứ tự này: bạn sẽ tự tay viết một class `Str`, thấy nó hỏng, sửa từng bước, rồi cuối cùng thấy vì sao nên tránh làm tất cả những việc đó.

## 1. Copy nông và copy sâu

### Là gì

- **Copy nông** (shallow copy): chép từng thành viên y nguyên. Thành viên là con trỏ thì chép **địa chỉ**. Kết quả: hai object cùng trỏ tới một vùng nhớ.
- **Copy sâu** (deep copy): cấp phát vùng nhớ mới rồi chép **nội dung** sang. Hai object hoàn toàn độc lập.

Bản copy mà compiler tự sinh luôn là copy nông.

```diagram copy-depth
1. `a` giữ con trỏ tới một vùng trên heap.
2. Copy tự sinh: `b.p` chép địa chỉ. Cả hai cùng nghĩ mình sở hữu vùng đó.
3. `a` bị hủy và trả vùng nhớ. `b` giữ địa chỉ chết; khi `b` bị hủy thì trả lần hai.
4. Copy sâu: mỗi object một vùng riêng, hủy độc lập.
```

### Cách dùng

```cpp run
#include <iostream>
#include <vector>

struct Shallow { int* p; };                 // copy chép địa chỉ
struct Deep    { std::vector<int> v; };     // vector tự copy sâu

int main() {
    int x = 1;
    Shallow a{&x}, b = a;
    *b.p = 99;                              // sửa qua b, a cũng thấy
    std::cout << *a.p << "\n";

    Deep c{{1, 2}}, d = c;
    d.v[0] = 99;                            // chỉ d đổi
    std::cout << c.v[0] << "\n";
}
```
```output
99
1
```

### Khi nào dùng

Copy nông không phải lúc nào cũng sai. Nếu object chỉ **nhìn nhờ** dữ liệu của người khác, như `std::string_view`, thì chép địa chỉ là đúng ý. Nó chỉ sai khi object **sở hữu** vùng nhớ, tức là khi destructor có `delete`.

### Lỗi hay gặp

**Class có destructor `delete` nhưng quên hàm copy:**

```cpp bad run asan expect=AddressSanitizer
#include <iostream>

struct Buffer {
    int* data = new int[10]();
    ~Buffer() { delete[] data; }
};                                  // không có hàm copy

int main() {
    Buffer a;
    Buffer b = a;                   // cùng một con trỏ
    std::cout << b.data[0] << "\n";
}                                   // delete[] hai lần
```

Lỗi không nằm ở dòng nào có chữ sai cả. Nó nằm ở hàm **không được viết ra**.

## 2. Copy constructor

### Là gì

Hàm chạy khi **tạo object mới** từ một object cùng kiểu có sẵn. Chữ ký: `T(const T& other)`.

Nó chạy ở những chỗ này, có chỗ không dễ nhận ra:

- `Str b(a);` và `Str b = a;` (đang tạo `b`, nên là constructor, dù có dấu `=`).
- Truyền object theo giá trị vào hàm.
- Đưa object vào container: `v.push_back(a)`.

### Cách dùng

```cpp run
#include <cstring>
#include <iostream>

class Str {
    char* p;
public:
    Str(const char* s) : p(new char[std::strlen(s) + 1]) { std::strcpy(p, s); }
    Str(const Str& o) : p(new char[std::strlen(o.p) + 1]) {     // xin vùng mới, đủ chỗ cho \0
        std::strcpy(p, o.p);                                    // chép nội dung
        std::cout << "copy\n";
    }
    Str& operator=(const Str&) = delete;                        // chưa viết thì cấm, đỡ dùng nhầm
    ~Str() { delete[] p; }
    const char* c_str() const { return p; }
};

void show(Str s) { std::cout << s.c_str() << "\n"; }            // nhận theo giá trị: có copy

int main() {
    Str a("hi");
    Str b = a;                      // copy lần 1
    show(b);                        // copy lần 2
}
```
```output
copy
copy
hi
```

Đi từng bước trong copy constructor: đo độ dài chuỗi nguồn, xin vùng nhớ mới cho **object này**, chép nội dung sang. Hai object giờ có hai vùng riêng, mỗi destructor trả vùng của mình.

### Bên dưới

Tham số phải là **tham chiếu**. Viết `Str(Str o)` thì để truyền `o` vào phải copy nó, tức là lại gọi copy constructor, và cứ thế mãi. Compiler không cho phép viết như vậy.

`const` để copy được cả object hằng và object tạm.

### Lỗi hay gặp

**Quên một thành viên.** Đã tự viết thì phải lo **mọi** thành viên và cả lớp cha (`: Base(o)`). Sau này thêm thành viên mới mà quên sửa hàm copy là lỗi rất khó thấy.

**Tưởng `Str b = a;` là phép gán.** Không. Có tên kiểu đứng trước nghĩa là đang tạo object, nên copy constructor chạy.

## 3. Phép gán copy

### Là gì

Chạy khi gán vào một object **đã tồn tại**: `b = a;`. Chữ ký: `T& operator=(const T& other)`. Khó hơn copy constructor ở chỗ `b` đang giữ đồ cũ, phải dọn trước.

### Cách dùng

Cách viết theo phản xạ có hai lỗi:

```cpp bad
Str& operator=(const Str& o) {
    delete[] p;                                 // tự gán a = a: vừa xóa mất nguồn
    p = new char[std::strlen(o.p) + 1];         // new ném exception: object đã hỏng
    std::strcpy(p, o.p);
    return *this;
}
```

Tự gán xảy ra thật, thường ẩn trong chỉ số: `v[i] = v[j]` khi `i == j`. Thêm `if (this != &o)` chữa được lỗi thứ nhất nhưng không chữa được lỗi thứ hai.

**Copy-and-swap** chữa cả hai bằng một ý đơn giản: làm bản copy **trước**, xong xuôi rồi mới tráo.

```diagram copy-swap
1. `b = a`. Tham số `o` nhận theo giá trị, nên nó đã là một bản copy hoàn chỉnh của `a`. Nếu copy thất bại thì `b` chưa bị đụng tới.
2. Tráo con trỏ của `b` và `o`. Không cấp phát gì, không thể thất bại.
3. Hàm kết thúc, `o` hết đời và dọn giúp vùng nhớ **cũ** của `b`.
```

```cpp run
#include <cstring>
#include <iostream>
#include <utility>

class Str {
    char* p;
public:
    Str(const char* s) : p(new char[std::strlen(s) + 1]) { std::strcpy(p, s); }
    Str(const Str& o) : Str(o.p) {}
    Str& operator=(Str o) noexcept {            // nhận theo giá trị: bản copy đã có sẵn
        std::swap(p, o.p);                      // tráo ruột
        return *this;
    }                                           // o hết đời, dọn vùng cũ
    ~Str() { delete[] p; }
    const char* c_str() const { return p; }
};

int main() {
    Str a("one"), b("two");
    b = a;
    Str& same = a;
    a = same;                                   // tự gán vẫn đúng
    std::cout << a.c_str() << " " << b.c_str() << "\n";
}
```
```output
one one
```

### Bên dưới

Trả về `*this` để viết được `a = b = c`, giống như với `int`.

Phép gán kiểu này đạt **mức an toàn mạnh** khi có exception: hoặc gán xong hoàn toàn, hoặc object giữ nguyên như chưa có gì. Xem bài [RAII và exception](#/vi/l/raii-exceptions).

### Lỗi hay gặp

**Lẫn hai hàm với nhau:**

| | Copy constructor | Phép gán copy |
|---|---|---|
| Object đích | chưa tồn tại | đã có, có đồ cũ phải dọn |
| `T b = a;` | có | không |
| `b = a;` | không | có |
| Tự gán | không xảy ra | phải đúng |

## 4. Rule of 3

### Là gì

Nếu bạn phải tự viết **một** trong ba hàm sau thì gần như chắc chắn phải viết **cả ba**: destructor, copy constructor, phép gán copy.

Lý do: cần tự viết destructor nghĩa là class đang sở hữu thứ gì đó mà compiler không biết dọn. Compiler đã không biết dọn thì cũng không biết copy cho đúng.

### Cách dùng

Đây là danh sách phải kiểm khi thấy `delete` trong một destructor:

```cpp
class Str {
public:
    ~Str();                         // 1. trả tài nguyên
    Str(const Str&);                // 2. copy sâu
    Str& operator=(const Str&);     // 3. dọn cũ rồi copy sâu
};
```

Có những thứ **không nên copy được**: một cái khóa, một kết nối mạng, một file đang mở. Khi đó nói thẳng ra bằng `= delete`, compiler sẽ chặn ngay lúc biên dịch:

```cpp run
#include <iostream>
#include <type_traits>

class Connection {
    int id;
public:
    explicit Connection(int i) : id(i) {}
    Connection(const Connection&) = delete;             // cấm copy
    Connection& operator=(const Connection&) = delete;
    int get() const { return id; }
};

int main() {
    Connection c(7);
    // Connection d = c;                                // lỗi: use of deleted function
    std::cout << c.get() << " " << std::is_copy_constructible_v<Connection> << "\n";
}
```
```output
7 0
```

### Lỗi hay gặp

**Chỉ viết hai trên ba.** Hay thiếu nhất là phép gán. Code vẫn biên dịch, vẫn chạy, cho tới ngày có người viết `a = b;`.

## 5. Rule of 5

### Là gì

Từ C++11 có thêm hai hàm **move**. Tự viết ba hàm kia thì nên viết luôn cả năm, nếu không object của bạn sẽ bị copy ở những chỗ đáng ra chỉ cần chuyển giao.

Move là gì? Khi nguồn sắp bị bỏ đi, thay vì chép nội dung thì **lấy luôn** con trỏ của nó rồi để nó rỗng. Xem bài [Move semantics](#/vi/l/move-semantics).

| Hàm | Khi nào chạy |
|---|---|
| destructor `~T()` | object hết đời |
| copy constructor `T(const T&)` | tạo mới từ object có sẵn |
| phép gán copy `operator=(const T&)` | gán vào object đã có |
| move constructor `T(T&&)` | tạo mới từ object sắp bỏ đi |
| phép gán move `operator=(T&&)` | gán từ object sắp bỏ đi |

### Cách dùng

```cpp run
#include <cstring>
#include <iostream>
#include <utility>

class Str {
    char* p;
public:
    Str(const char* s) : p(new char[std::strlen(s) + 1]) { std::strcpy(p, s); }
    ~Str() { delete[] p; }                                                      // delete nullptr thì không sao

    Str(const Str& o) : Str(o.p) { std::cout << "copy "; }
    Str(Str&& o) noexcept : p(std::exchange(o.p, nullptr)) { std::cout << "move "; }    // lấy con trỏ, để nguồn rỗng
    Str& operator=(Str o) noexcept {                                            // một hàm lo cả gán copy lẫn gán move
        std::swap(p, o.p);
        return *this;
    }
    const char* c_str() const { return p; }
};

int main() {
    Str a("one"), b("two");
    b = a;                          // copy vào tham số, rồi tráo
    b = std::move(a);               // move vào tham số, rồi tráo
    std::cout << b.c_str() << "\n";
}
```
```output
copy move one
```

`std::exchange(o.p, nullptr)` trả về giá trị cũ của `o.p` và gán `nullptr` cho nó, gọn trong một bước. Để nguồn rỗng là **bắt buộc**, nếu không cả hai destructor cùng trả một vùng.

### Bên dưới

Khi bạn tự viết một hàm, compiler thôi sinh vài hàm khác:

| Bạn tự viết | Hàm copy | Hàm move |
|---|---|---|
| không gì cả | có | có |
| destructor | có (nhưng đã lỗi thời) | **không** |
| hàm copy bất kỳ | hàm copy còn lại vẫn sinh | **không** |
| hàm move bất kỳ | **bị xóa** | tự viết |

"Không" ở cột move rất dễ gây hiểu nhầm: `std::move(x)` vẫn biên dịch được, nhưng lặng lẽ thành **copy**.

### Lỗi hay gặp

**Thêm một destructor rỗng làm chương trình chậm đi.** `~Widget() {}` trông vô hại nhưng làm mất hai hàm move tự sinh. Từ đó mỗi lần `vector<Widget>` lớn lên, mọi phần tử bị copy thay vì move. Cần destructor (ví dụ để `virtual`) thì khai báo luôn bốn hàm kia bằng `= default`.

**Quên `noexcept` ở move constructor.** `std::vector` sẽ không dám dùng nó khi dời chỗ, và quay về copy.

## 6. Rule of 0

### Là gì

Cách tốt nhất: **không viết hàm nào trong năm hàm**. Để từng thành viên tự lo cho mình. Thành viên biết tự copy, tự move, tự dọn thì class chứa chúng cũng vậy.

### Cách dùng

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Student {                            // không destructor, không copy, không move
    std::string name;
    std::vector<int> scores;
};

int main() {
    Student a{"Ann", {8, 9}};
    Student b = a;                          // copy sâu, tự động
    b.scores.push_back(10);
    Student c = std::move(b);               // move, tự động
    std::cout << a.scores.size() << " " << c.scores.size() << " " << c.name << "\n";
}
```
```output
2 3 Ann
```

### Khi nào dùng

Mặc định, cho mọi class. Chọn thành viên theo ý bạn muốn:

| Muốn khi copy | Dùng thành viên |
|---|---|
| mỗi object một bản riêng | `std::vector`, `std::string`, giá trị thường |
| không cho copy, chỉ move | `std::unique_ptr` |
| dùng chung một bản | `std::shared_ptr` |

Chỉ class làm đúng **một việc là quản lý một tài nguyên** mới cần viết năm hàm. Đừng để class nghiệp vụ vừa tính lương vừa `delete`.

### Lỗi hay gặp

**Đổi `T*` thành `shared_ptr<T>` cho khỏi double free.** Hết crash thật, nhưng giờ hai bản copy dùng chung dữ liệu: sửa bên này, bên kia đổi theo. Hãy chắc chắn đó là điều bạn muốn.

## 7. Kết hợp và so sánh

| | Copy nông | Copy sâu | Dùng chung (`shared_ptr`) |
|---|---|---|---|
| Chi phí | rẻ | cấp phát và chép | tăng bộ đếm |
| Sửa một bên | bên kia đổi theo | độc lập | bên kia đổi theo |
| An toàn khi hủy | không | có | có |

**Thứ tự lựa chọn khi viết một class:**

1. **Rule of 0**: thành viên tự quản lý.
2. Không nên copy thì `= delete` hai hàm copy.
3. Bắt buộc tự quản lý tài nguyên: viết đủ năm hàm, dùng copy-and-swap, `noexcept` cho move.

**Copy object đa hình thì sao?** Có `Shape*` trỏ tới một `Circle`, muốn copy. `Shape s = *p;` chỉ chép phần `Shape` (bị cắt). Copy constructor không thể là `virtual`, nên cần một hàm ảo tự viết, thường tên `clone`:

```cpp run
#include <iostream>
#include <memory>

struct Shape {
    virtual ~Shape() = default;
    virtual std::unique_ptr<Shape> clone() const = 0;                   // mỗi class tự biết copy mình
    virtual const char* name() const = 0;
};
struct Circle : Shape {
    int r = 5;
    std::unique_ptr<Shape> clone() const override { return std::make_unique<Circle>(*this); }
    const char* name() const override { return "Circle"; }
};

int main() {
    std::unique_ptr<Shape> a = std::make_unique<Circle>();
    auto b = a->clone();                                                // copy đủ cả object
    std::cout << b->name() << " " << (a != b) << "\n";
}
```
```output
Circle 1
```

**Copy-on-write là gì?** Một mẹo lười: khi copy thì tạm dùng chung, tới lúc có người **ghi** mới tách bản riêng. `std::string` từng làm vậy, nhưng C++11 bỏ vì khi có nhiều thread, việc hỏi "có ai dùng chung không" ở mỗi lần truy cập tốn hơn phần tiết kiệm được. Hệ điều hành thì vẫn dùng ý tưởng này cho `fork`, xem bài [Virtual memory](#/vi/l/virtual-memory).

**Trong phòng phỏng vấn, khi được yêu cầu "viết class String":** nói trước bạn sẽ viết năm hàm và vì sao, viết copy-and-swap, nhớ `+ 1` cho `\0`, để nguồn rỗng sau move, rồi kết bằng câu "trong dự án thật em dùng `std::string` theo Rule of 0".

## 8. Câu hỏi phỏng vấn

### [cr-shallow-deep] [fresher] Shallow copy và deep copy khác nhau thế nào?
@short
Shallow copy chép từng thành viên, nên với con trỏ thì hai object cùng trỏ một vùng nhớ. Deep copy cấp phát vùng mới và chép nội dung, nên hai object độc lập. Copy mặc định của compiler là shallow, vì vậy class giữ con trỏ thô và tự delete sẽ bị double free.
@detail
Với thành viên là `std::string` hay `std::vector`, bản mặc định gọi hàm copy của chúng, nên kết quả vẫn là copy sâu.
@follow Shallow copy có khi nào đúng không? :: Có, khi con trỏ chỉ để quan sát, không sở hữu. string_view là ví dụ.
@trap Nói copy mặc định "chép từng byte". Nó copy từng thành viên bằng hàm copy của thành viên đó.
@key
- chép địa chỉ hay chép nội dung
- mặc định copy từng thành viên
- hậu quả double free

### [cr-ctor-assign] [fresher] Copy constructor và copy assignment khác nhau thế nào?
@short
Copy constructor tạo một object mới từ object có sẵn. Copy assignment gán vào object đã tồn tại, nên phải dọn tài nguyên cũ và phải đúng khi tự gán. T b = a gọi copy constructor dù có dấu bằng, còn b = a trên dòng riêng thì gọi assignment.
@detail
Truyền tham số theo giá trị và trả về theo giá trị cũng dùng constructor, không dùng assignment.
@follow Vì sao tham số copy constructor phải là tham chiếu? :: Vì truyền theo giá trị sẽ cần copy tham số, tức lại gọi chính copy constructor, vô hạn. Compiler không cho viết như vậy.
@trap Nói `T b = a;` là phép gán.
@key
- tạo mới và gán vào cái đã có
- assignment phải dọn cái cũ, tự gán
- T b = a là constructor

### [cr-rule3] [junior] Rule of 3, Rule of 5, Rule of 0 là gì?
@short
Rule of 3: nếu phải tự viết destructor, copy constructor hoặc copy assignment thì gần như chắc chắn cần cả ba, vì class đang quản lý tài nguyên. Rule of 5 thêm hai hàm move. Rule of 0 là tốt nhất: dùng các thành viên tự quản lý như string, vector, unique_ptr, và không viết hàm nào.
@detail
Mỗi class chỉ nên làm một việc: hoặc quản lý tài nguyên (viết đủ 5), hoặc làm nghiệp vụ (viết 0).
@follow Class có hàm ảo thì sao? :: Lớp cha cần destructor ảo, mà khai báo nó lại làm mất move tự sinh. Nên khai báo cả năm là default, hoặc cấm copy để tránh slicing.
@trap Đọc tên năm hàm mà không nói vì sao chúng đi cùng nhau.
@key
- quản lý tài nguyên thì cần đủ
- thêm hai hàm move
- Rule of 0 là mặc định

### [cr-delete] [junior] Làm sao cấm copy một class? Khi nào cần?
@short
Khai báo copy constructor và copy assignment bằng từ khóa delete. Cần khi copy không có nghĩa: mutex, kết nối mạng, file đang mở, hoặc class đại diện cho một thứ duy nhất. Nếu vẫn muốn chuyển quyền sở hữu thì cho phép move. Class có thành viên unique_ptr thì tự động không copy được.
@detail
Trước C++11 người ta khai báo hai hàm này `private` và không định nghĩa, lỗi chỉ hiện lúc link. Dùng `= delete` thì báo lỗi rõ ràng ngay lúc biên dịch.
@follow Cấm copy thì move có còn tự sinh không? :: Không. Khai báo hàm copy, kể cả là delete, làm mất move tự sinh. Muốn có thì viết T(T&&) = default.
@trap Nói để copy constructor `private` là cách hiện đại.
@key
- = delete
- mutex, file, socket
- cho phép move nếu cần

### [cr-self-assign] [middle] Viết copy assignment an toàn cần chú ý gì?
@short
Ba điều: đúng khi tự gán, không mất dữ liệu cũ nếu cấp phát thất bại, và trả về tham chiếu tới chính object. Cách gọn nhất là copy-and-swap: nhận tham số theo giá trị, tráo ruột với nó, và để destructor của tham số dọn phần cũ. Nếu không, em cấp phát vùng mới trước, xong mới xóa vùng cũ.
@detail
Nhược điểm của copy-and-swap: luôn cấp phát lại, kể cả khi vùng cũ đủ chỗ. `std::vector` thật dùng lại vùng cũ để nhanh hơn, chấp nhận mức bảo đảm yếu hơn.
@follow swap phải thế nào? :: Không được ném exception và chỉ tráo con trỏ. Gọi std::swap trên cả object bên trong operator= sẽ đệ quy vô hạn.
@trap Chỉ thêm `if (this != &o)` rồi coi như xong.
@key
- tự gán
- an toàn khi có exception
- copy-and-swap
- trả về *this

### [cr-lost-move] [middle] Vì sao thêm một destructor lại có thể làm chương trình chậm đi?
@short
Vì khai báo destructor làm compiler không tự sinh hai hàm move nữa. std::move vẫn biên dịch được nhưng rơi về copy. Khi vector lớn lên, mọi phần tử bị copy thay vì move. Cách sửa là xóa destructor thừa, hoặc khai báo tường minh cả năm hàm là default.
@detail
Kiểm tra bằng `static_assert(std::is_nothrow_move_constructible_v<T>);`. Lưu ý: `is_move_constructible` vẫn đúng khi class chỉ copy được, nên thêm `nothrow` mới phát hiện được phần lớn trường hợp.
@follow Hàm move cần noexcept để làm gì? :: Để vector dám dùng move khi cấp phát lại. Nếu move có thể ném giữa chừng thì vector chọn copy để giữ được dữ liệu cũ.
@trap Nói destructor rỗng là vô hại.
@key
- destructor chặn move tự sinh
- rơi về copy âm thầm
- = default cả năm
- noexcept

### [cr-cow] [senior] Copy-on-write là gì? Vì sao std::string bỏ nó?
@short
Là các bản copy dùng chung dữ liệu, chỉ chép thật khi có bên muốn sửa. Copy rẻ, nhưng bộ đếm phải là atomic nên tốn khi nhiều thread, và chỉ gọi operator[] không const cũng đã phải tách ra. C++11 đặt quy tắc về tham chiếu và iterator khiến cách này không còn phù hợp chuẩn, nên thư viện chuyển sang SSO.
@detail
Ý tưởng vẫn dùng tốt ở chỗ khác: `fork` của Linux dùng copy-on-write theo trang nhớ. Trong code của mình có thể làm bằng `shared_ptr<const Data>`.
@follow Lợi ích lớn nhất của dữ liệu bất biến dùng chung là gì? :: Nhiều thread đọc cùng lúc không cần khóa, và copy chỉ là tăng một bộ đếm.
@trap Nói std::string hiện nay vẫn dùng copy-on-write.
@key
- dùng chung tới khi sửa
- bộ đếm atomic tốn
- C++11 không còn cho phép với string
- fork, shared_ptr<const T>

### [cr-poly-copy] [senior] Copy một object đa hình qua con trỏ lớp cha thế nào?
@short
Constructor không ảo được, nên em thêm hàm ảo clone trả về unique_ptr của lớp cha, mỗi lớp con tự copy chính nó. Đồng thời để copy của lớp cha là protected hoặc delete, để không ai vô tình cắt mất phần lớp con. Nếu số kiểu cố định thì variant đơn giản hơn, vì copy được sẵn.
@detail
`std::unique_ptr<Shape> clone() const override { return std::make_unique<Circle>(*this); }`

Nhược điểm: mỗi lớp con phải nhớ viết. Có thể dùng CRTP để viết một lần.
@follow Vì sao không để copy của lớp cha là public? :: Vì Shape s = *ptr biên dịch được và cắt mất phần lớp con, một lỗi rất khó thấy.
@trap Dùng `dynamic_cast` qua từng kiểu rồi copy.
@key
- hàm ảo clone
- chặn slicing bằng protected hoặc delete
- variant khi số kiểu cố định

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Copy mặc định chép từng thành viên; con trỏ thì chỉ chép địa chỉ.
2. `T b = a;` là constructor, `b = a;` là assignment.
3. Rule of 0 trước, Rule of 5 khi tự quản lý tài nguyên.
4. Tự khai báo destructor thì mất move tự sinh.
5. Luyện viết class `String` bằng tay tới khi xong trong 15 phút.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| shallow copy | SHE-lâu CO-pi | A shallow copy leads to a double free here. |
| deep copy | điip CO-pi | A deep copy allocates its own memory. |
| copy assignment | CO-pi ơ-SAIN-mần(t) | Copy assignment must handle self-assignment. |
| rule of zero | ruul ợv ZI-râu | I follow the rule of zero whenever I can. |
| resource | ri-SOS | This class owns a resource, so it needs all five. |

**Đọc thêm:** [Rule of three/five/zero](https://en.cppreference.com/w/cpp/language/rule_of_three) · [Core Guidelines: C.20](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rc-zero) · [Copy assignment](https://en.cppreference.com/w/cpp/language/copy_assignment)
