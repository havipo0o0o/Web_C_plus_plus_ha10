# Cast và RTTI
@hook C++ có bốn loại cast vì ép kiểu có bốn mục đích khác nhau. Chọn đúng loại cho thấy bạn biết mình đang nói gì với compiler, và biết khi nào ép kiểu là dấu hiệu thiết kế sai.

## 1. Định nghĩa và cách hoạt động

| Cast | Dùng để | Kiểm tra |
|---|---|---|
| `static_cast` | đổi giữa các kiểu có liên quan: số, cha và con, `void*` | lúc biên dịch |
| `dynamic_cast` | đi xuống hoặc đi ngang trong cây kế thừa có hàm ảo | **lúc chạy** |
| `const_cast` | thêm hoặc bỏ `const` | không |
| `reinterpret_cast` | hiểu lại các bit theo kiểu khác | không |

- **RTTI** (run-time type information): dữ liệu compiler sinh ra cho mỗi class có hàm ảo, để biết kiểu thật lúc chạy. `dynamic_cast` và `typeid` dùng nó.

```diagram cast-check
1. Con trỏ `Animal*` đang trỏ tới một `Dog`.
2. `static_cast` tin lời bạn. Đúng kiểu thì ổn.
3. Sai kiểu thì **không ai báo**, và dùng con trỏ đó là UB.
4. `dynamic_cast` đi theo `vptr` tới thông tin kiểu, thấy không phải `Cat` nên trả `nullptr`.
```

```cpp run
#include <iostream>
#include <typeinfo>

struct Animal { virtual ~Animal() = default; };
struct Dog : Animal { int tail = 1; };
struct Cat : Animal {};

int main() {
    Dog d;
    Animal* a = &d;                                       // lên lớp cha: tự động
    std::cout << static_cast<Dog*>(a)->tail << " ";       // mình đảm bảo
    std::cout << (dynamic_cast<Cat*>(a) == nullptr) << " ";
    std::cout << (typeid(*a) == typeid(Dog)) << " ";
    try {
        (void)dynamic_cast<Cat&>(*a);                     // tham chiếu không null được nên ném
    } catch (const std::bad_cast&) {
        std::cout << "bad_cast\n";
    }
}
```
```output
1 1 1 bad_cast
```

### Bên dưới: mỗi cast sinh ra lệnh gì

- `static_cast` giữa số: một lệnh đổi kiểu, như `cvttsd2si` cho `double` → `int`.
- `static_cast` giữa con trỏ cha và con: thường không có lệnh nào; với đa kế thừa thì cộng hoặc trừ một khoảng cố định.
- `const_cast`, `reinterpret_cast` với con trỏ: không có lệnh nào.
- `dynamic_cast`: gọi hàm thư viện, đi theo vtable tới `type_info` rồi duyệt cây kế thừa. Chậm hơn nhiều so với một lời gọi ảo.

### Strict aliasing

Compiler được giả định rằng hai con trỏ khác kiểu **không** trỏ cùng một chỗ. Đọc `float` qua `int*` là UB, dù cả hai đều 4 byte.

Ngoại lệ: `char*`, `unsigned char*` và `std::byte*` được đọc byte của mọi object.

```cpp run good
#include <bit>
#include <cstdint>
#include <cstring>
#include <iostream>

int main() {
    float f = 1.0f;
    // std::uint32_t bad = *reinterpret_cast<std::uint32_t*>(&f);   // UB
    std::uint32_t a;
    std::memcpy(&a, &f, sizeof a);                    // hợp lệ mọi phiên bản
    std::uint32_t b = std::bit_cast<std::uint32_t>(f);   // C++20, dùng được trong constexpr
    std::cout << std::hex << a << " " << (a == b) << "\n";
}
```
```output
3f800000 1
```

## 2. Cách dùng và lưu ý

- Mặc định dùng `static_cast`. Cần ép kiểu nhiều là dấu hiệu nên xem lại thiết kế.
- `dynamic_cast` khi thật sự không biết kiểu, và luôn xử lý trường hợp thất bại.
- `reinterpret_cast` chỉ ở ranh giới phần cứng, hệ điều hành, byte thô.
- Tránh cast kiểu C `(T)x`: nó thử lần lượt nhiều loại, kể cả `reinterpret_cast` và bỏ `const`, mà không báo gì.

### Lỗi 1: bỏ `const` rồi ghi vào object hằng

`const int n = 5; const_cast<int&>(n) = 6;` là UB. Compiler đã có thể thay `n` bằng 5 ở mọi nơi, hoặc đặt nó trong vùng chỉ đọc. `const_cast` chỉ hợp lệ khi object gốc **không** phải const, ví dụ gọi một API C quên ghi `const`.

### Lỗi 2: `static_cast` xuống sai kiểu

```cpp bad run asan expect=runtime
#include <iostream>

struct Base { virtual ~Base() = default; };
struct A : Base { int x = 1; };
struct B : Base { int y[100] = {}; };

int main() {
    Base* p = new A;
    std::cout << static_cast<B*>(p)->y[50] << "\n";      // không phải B
    delete p;
}
```

UBSan với `-fsanitize=vptr` bắt được trường hợp này.

### Lỗi 3: `dynamic_cast` khi lớp cha không có hàm ảo

Không biên dịch được với chiều đi xuống, vì không có thông tin kiểu để tra. Lớp cha dùng đa hình phải có ít nhất destructor ảo.

### Lỗi 4: chuỗi `if (dynamic_cast<A*>...) else if (dynamic_cast<B*>...)`

Mỗi kiểu mới lại phải sửa mọi chuỗi như vậy. Nên chuyển thành hàm ảo, hoặc `std::variant` với `std::visit`.

## 3. So sánh

| | `static_cast` xuống | `dynamic_cast` xuống |
|---|---|---|
| Kiểm tra | không | có |
| Sai kiểu | UB | `nullptr` hoặc `std::bad_cast` |
| Chi phí | gần như 0 | hàng chục tới hàng trăm chu kỳ |
| Cần hàm ảo | không | có |
| Lớp cha ảo (`virtual` inheritance) | không dùng được | được |

| Muốn | Dùng |
|---|---|
| `double` → `int` có chủ ý | `static_cast<int>(x)` |
| xem bit của `float` | `std::bit_cast` hoặc `memcpy` |
| `enum class` → số | `std::to_underlying` (C++23) hoặc `static_cast` |
| `void*` trở lại kiểu cũ | `static_cast<T*>` |
| địa chỉ → số nguyên | `reinterpret_cast<std::uintptr_t>` |
| `shared_ptr<Base>` → `shared_ptr<Derived>` | `std::dynamic_pointer_cast` |

## 4. Câu hỏi phỏng vấn

### [ct-four] [fresher] Kể bốn loại cast trong C++ và khi nào dùng.
@short
static_cast cho các đổi kiểu có liên quan, như số với số hoặc cha với con khi mình chắc chắn. dynamic_cast đi xuống cây kế thừa và kiểm tra lúc chạy. const_cast thêm hoặc bỏ const. reinterpret_cast hiểu lại các bit, chỉ dùng ở mức thấp. Em mặc định dùng static_cast và tránh cast kiểu C.
@detail
Tên dài và xấu là có chủ ý: dễ tìm bằng công cụ tìm kiếm, và nhắc người đọc rằng chỗ này cần chú ý.
@follow Cast nào có thể đổi giá trị bit? :: static_cast giữa số nguyên và số thực. reinterpret_cast thì giữ nguyên bit.
@trap Nói reinterpret_cast "mạnh nhất nên dùng khi các cast khác không được".
@key
- static_cast: kiểu liên quan
- dynamic_cast: kiểm tra lúc chạy
- const_cast, reinterpret_cast
- tránh cast kiểu C

### [ct-c-style] [fresher] Vì sao không nên dùng cast kiểu C?
@short
Vì nó thử lần lượt nhiều loại cast và lấy cái đầu tiên chạy được, kể cả bỏ const hoặc hiểu lại bit, mà không báo gì. Khi kiểu dữ liệu thay đổi sau này, một cast an toàn có thể lặng lẽ thành reinterpret_cast. Cast kiểu C++ nói rõ ý định và báo lỗi khi không hợp lệ.
@detail
Ví dụ: `(Derived*)basePtr` là `static_cast` khi compiler đã thấy định nghĩa `Derived`. Nếu chỉ mới khai báo trước, nó thành `reinterpret_cast`, và sai với đa kế thừa.
@follow int(x) có an toàn hơn (int)x không? :: Không, hai cách viết cùng nghĩa. Dạng int{x} thì an toàn hơn vì cấm đổi kiểu làm mất dữ liệu.
@trap Chỉ nói "vì nó cũ".
@key
- thử nhiều loại, không báo
- có thể bỏ const
- khó tìm kiếm

### [ct-dynamic] [junior] dynamic_cast hoạt động thế nào? Khi thất bại thì sao?
@short
Nó dùng thông tin kiểu gắn với vtable để kiểm tra kiểu thật lúc chạy. Với con trỏ, thất bại trả về null; với tham chiếu, nó ném bad_cast vì tham chiếu không thể null. Class phải có ít nhất một hàm ảo. Nó chậm hơn static_cast nhiều, nên không dùng trong vòng lặp nóng.
@detail
Ngoài đi xuống, nó còn đi ngang giữa hai lớp cha của cùng một object. `dynamic_cast<void*>(p)` trả về địa chỉ đầu của object đầy đủ.
@follow Tắt RTTI bằng -fno-rtti thì sao? :: dynamic_cast đi xuống và typeid trên kiểu đa hình không dùng được. Vài dự án tắt để giảm kích thước file, rồi tự gắn mã kiểu trong object.
@trap Quên kiểm tra null sau dynamic_cast.
@key
- tra kiểu lúc chạy
- null hoặc bad_cast
- cần hàm ảo
- chậm

### [ct-static-down] [junior] Khi nào dùng static_cast để xuống lớp con thay vì dynamic_cast?
@short
Khi logic chương trình đã đảm bảo kiểu, ví dụ em vừa kiểm tra một mã kiểu, hoặc trong CRTP. Lúc đó static_cast không tốn gì. Nếu có khả năng sai, sai kiểu là hành vi không xác định và không ai báo, nên phải dùng dynamic_cast. Em hay thêm assert với dynamic_cast ở bản debug.
@detail
Mẫu: `assert(dynamic_cast<Dog*>(a)); auto* d = static_cast<Dog*>(a);`
@follow Có cách nào để khỏi phải cast xuống? :: Thêm hàm ảo cho việc cần làm, hoặc giữ sẵn con trỏ đúng kiểu ngay từ lúc tạo object.
@trap Nói static_cast sẽ báo lỗi biên dịch nếu sai kiểu.
@key
- đã đảm bảo kiểu
- sai là UB
- assert ở bản debug

### [ct-aliasing] [middle] Strict aliasing là gì? Cho ví dụ vi phạm.
@short
Là quy tắc chỉ được truy cập object qua kiểu của nó, hoặc qua char, unsigned char, std::byte. Ví dụ vi phạm là đọc float qua con trỏ int. Nhờ quy tắc này compiler dám giữ giá trị trong thanh ghi, nên vi phạm có thể chạy đúng ở O0 mà sai ở O2. Cách đúng là memcpy hoặc bit_cast.
@detail
Ví dụ nơi compiler tận dụng: hàm nhận `int* i, float* f`, ghi `*i = 1; *f = 2; return *i;`. Compiler trả thẳng 1, không đọc lại.

Nhiều dự án lớn như Linux kernel tắt quy tắc này bằng `-fno-strict-aliasing`.
@follow memcpy 4 byte có tốn một lời gọi hàm không? :: Không. Compiler nhận ra kích thước cố định nhỏ và thay bằng một lệnh mov.
@trap Nói "cùng kích thước nên ép được".
@key
- chỉ truy cập qua đúng kiểu
- ngoại lệ char, std::byte
- memcpy, bit_cast
- sai khi bật tối ưu

### [ct-const] [middle] const_cast khi nào hợp lệ, khi nào là UB?
@short
Bỏ const bản thân nó không sai. Sai là ghi vào object vốn được khai báo const, đó là hành vi không xác định. Nó hợp lệ khi object gốc không const và mình chỉ đang cầm nó qua tham chiếu const, ví dụ gọi thư viện C cũ nhận char* nhưng chắc chắn không sửa.
@detail
Mẫu cũ để tránh lặp code giữa hai bản `const` và không `const`: bản không const gọi bản const rồi bỏ const kết quả. C++23 "deducing this" làm việc đó gọn hơn.
@follow Muốn sửa cache trong hàm const thì sao? :: Dùng mutable cho thành viên đó, không dùng const_cast.
@trap Nói const_cast cho phép sửa mọi biến const.
@key
- bỏ const không sai, ghi vào object const thì UB
- API C cũ
- mutable thay thế

### [ct-design] [senior] Bạn thấy nhiều dynamic_cast trong code. Điều đó nói lên gì?
@short
Thường là lớp cha thiếu một hàm ảo, nên nơi dùng phải tự hỏi kiểu. Mỗi kiểu mới lại phải sửa nhiều chỗ, vi phạm nguyên tắc đóng mở. Em gom việc đó thành hàm ảo. Nếu tập kiểu cố định mà thao tác nhiều, em dùng variant hoặc visitor. Có chỗ dynamic_cast vẫn hợp lý, như hỏi xem plugin có hỗ trợ một giao diện tùy chọn không.
@detail
Visitor (double dispatch): object gọi `v.visit(*this)`, nên kiểu của object và của visitor cùng quyết định hàm chạy. Đổi lại, thêm kiểu phải sửa mọi visitor.
@follow Làm sao sửa dần trong dự án lớn? :: Thêm hàm ảo với cài đặt mặc định giữ hành vi cũ, chuyển từng nhánh vào lớp con, có test, rồi xóa chuỗi if.
@trap Đổi hết sang static_cast cho nhanh.
@key
- thiếu hàm ảo
- nguyên tắc đóng mở
- variant hoặc visitor
- hỏi giao diện tùy chọn thì hợp lý

### [ct-multi] [senior] Với đa kế thừa, ép con trỏ có làm đổi địa chỉ không?
@short
Có. Phần của lớp cha thứ hai nằm ở giữa object, nên đổi từ con trỏ lớp con sang lớp cha đó phải cộng thêm một khoảng. static_cast và dynamic_cast biết điều này, còn reinterpret_cast thì không, nên cho ra con trỏ sai. Đi qua void* cũng nguy hiểm: phải ép về đúng kiểu ban đầu.
@detail
`struct D : A, B {}`. `static_cast<B*>(&d)` khác địa chỉ với `&d` nếu `A` không rỗng. Con trỏ null được giữ nguyên là null, không bị cộng.

So sánh `&d == b` vẫn đúng, vì compiler đổi kiểu trước khi so.
@follow Truyền this qua void* cho callback C thì chú ý gì? :: Nếu lúc đưa vào là Derived*, thì lúc lấy ra phải static_cast<Derived*>, không ép thẳng sang Base*.
@trap Nói "cast con trỏ không bao giờ đổi giá trị".
@key
- lớp cha thứ hai lệch một khoảng
- static_cast điều chỉnh, reinterpret_cast không
- void* phải về đúng kiểu cũ

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Mặc định `static_cast`; `dynamic_cast` khi không chắc kiểu.
2. `dynamic_cast` thất bại: con trỏ thì null, tham chiếu thì ném.
3. Đọc bit theo kiểu khác: `std::bit_cast` hoặc `memcpy`.
4. Ghi vào object vốn const là UB.
5. Nhiều `dynamic_cast` thường nghĩa là thiếu hàm ảo.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| downcast | ĐAO-ca(st) | A downcast needs a run-time check. |
| run-time type information | răn-taim taip | dynamic_cast relies on run-time type information. |
| strict aliasing | strict Ê-li-ờ-sing | Reading a float through an int pointer breaks strict aliasing. |
| implicit conversion | im-PLI-sịt cờn-VƠ-zhừn | explicit prevents implicit conversions. |
| narrowing | NE-râu-ing | Brace initialization rejects narrowing conversions. |

**Đọc thêm:** [dynamic_cast](https://en.cppreference.com/w/cpp/language/dynamic_cast) · [reinterpret_cast và aliasing](https://en.cppreference.com/w/cpp/language/reinterpret_cast) · [std::bit_cast](https://en.cppreference.com/w/cpp/numeric/bit_cast)
