# Copy và Rule of 3/5/0
@hook Class nào giữ con trỏ thô mà quên viết hàm copy thì sớm muộn cũng double free. Đây là bài code tay hay gặp nhất: "hãy viết class String".

## 1. Định nghĩa và cách hoạt động

Compiler có thể tự sinh 5 hàm đặc biệt:

| Hàm | Khi nào chạy |
|---|---|
| destructor `~T()` | object hết đời |
| copy constructor `T(const T&)` | tạo object mới từ object có sẵn |
| copy assignment `operator=(const T&)` | gán vào object **đã tồn tại** |
| move constructor `T(T&&)` | tạo object mới từ object sắp bỏ đi |
| move assignment `operator=(T&&)` | gán từ object sắp bỏ đi |

- **Copy nông** (shallow): chép từng thành viên. Với con trỏ thì chỉ chép địa chỉ. Đây là việc bản tự sinh làm.
- **Copy sâu** (deep): cấp phát vùng mới rồi chép nội dung.

```diagram copy-depth
1. `a` giữ con trỏ tới một vùng trên heap.
2. Copy tự sinh: `b.p` chép địa chỉ. Cả hai cùng nghĩ mình sở hữu vùng đó.
3. `a` bị hủy và trả vùng nhớ. `b` giữ địa chỉ chết; khi `b` bị hủy thì trả lần hai.
4. Copy sâu: mỗi object một vùng riêng, hủy độc lập.
```

### Ba quy tắc

- **Rule of 3**: cần tự viết destructor, copy constructor hoặc copy assignment thì thường phải viết **cả ba**.
- **Rule of 5**: thêm hai hàm move.
- **Rule of 0**: tốt nhất là không viết hàm nào. Để thành viên tự quản lý (`std::string`, `std::vector`, `std::unique_ptr`).

```cpp run
#include <cstring>
#include <iostream>
#include <utility>

class Str {
    char* p_;
public:
    Str(const char* s) : p_(new char[std::strlen(s) + 1]) { std::strcpy(p_, s); }
    ~Str() { delete[] p_; }

    Str(const Str& o) : Str(o.p_) { std::cout << "copy "; }
    Str(Str&& o) noexcept : p_(std::exchange(o.p_, nullptr)) { std::cout << "move "; }
    Str& operator=(Str o) noexcept {            // nhận theo giá trị
        std::swap(p_, o.p_);                    // tráo ruột, o tự dọn phần cũ
        return *this;
    }
    const char* c_str() const { return p_; }
};

int main() {
    Str a("one"), b("two");
    b = a;                          // copy vào tham số, rồi swap
    b = std::move(a);               // move vào tham số, rồi swap
    std::cout << b.c_str() << "\n";
}
```
```output
copy move one
```

Đây là **copy-and-swap**: một toán tử gán lo cả copy lẫn move, tự gán vẫn đúng, và nếu cấp phát thất bại thì object cũ còn nguyên.

### Bên dưới: khi nào compiler không sinh hàm move

| Bạn tự viết | Copy | Move |
|---|---|---|
| không gì cả | có | có |
| destructor | có (đã lỗi thời) | **không** |
| hàm copy bất kỳ | tự viết một, hàm kia vẫn sinh | **không** |
| hàm move bất kỳ | **bị xóa** | tự viết |

"Không" nghĩa là `std::move(x)` vẫn biên dịch được, nhưng lặng lẽ thành **copy**.

## 2. Cách dùng và lưu ý

Theo thứ tự ưu tiên:

1. Rule of 0.
2. Không nên copy (khóa, socket, file): `T(const T&) = delete;`.
3. Mới tới tự viết cả 5.

### Lỗi 1: quên hàm copy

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
}
```

### Lỗi 2: tự gán

```cpp
Str& operator=(const Str& o) {
    delete[] p_;                                // nếu &o == this thì vừa xóa nguồn
    p_ = new char[std::strlen(o.p_) + 1];       // đọc vùng đã trả
    ...
```

Tự gán xảy ra thật: `v[i] = v[j]` khi `i == j`. Kiểm tra `if (this != &o)`, hoặc dùng copy-and-swap. Kiểm tra thôi vẫn chưa đủ: nếu `new` ném exception sau `delete[]` thì object đã hỏng.

### Lỗi 3: thêm destructor rỗng làm mất move

`~Widget() {}` hay `virtual ~Widget() = default;` trong class đều làm move tự sinh biến mất, nên `vector` phải copy khi lớn lên. Nếu cần destructor thì khai báo luôn 4 hàm kia `= default`.

### Lỗi 4: quên lớp cha hoặc một thành viên

Tự viết copy constructor thì phải tự lo **mọi** thành viên và gọi `Base(o)`. Thành viên thêm sau rất dễ bị sót.

## 3. So sánh

| | Copy constructor | Copy assignment |
|---|---|---|
| Object đích | chưa tồn tại | đã có, có tài nguyên cũ phải dọn |
| `T b = a;` | có | không |
| `b = a;` | không | có |
| Tự gán | không xảy ra | phải đúng |

| | Copy nông | Copy sâu | Dùng chung (`shared_ptr`) |
|---|---|---|---|
| Chi phí | rẻ | cấp phát + chép | tăng bộ đếm |
| Sửa một bên | bên kia đổi theo | độc lập | bên kia đổi theo |
| An toàn khi hủy | không | có | có |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
