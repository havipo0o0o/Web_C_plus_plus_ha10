# Cast và RTTI
@hook C++ có bốn loại cast vì "đổi kiểu" có bốn nghĩa khác nhau. Chọn đúng loại cho thấy bạn biết mình đang nói gì với compiler, và biết khi nào ép kiểu là dấu hiệu của thiết kế sai.

## Tổng quan

Trong bộ nhớ chỉ có các bit. **Kiểu** là thứ nói cho compiler biết các bit đó nghĩa là gì: cùng 4 byte, có thể là một số nguyên, một số thực, hay bốn ký tự. **Cast** (ép kiểu) là yêu cầu "hãy coi cái này là kiểu khác".

Nhưng "coi là kiểu khác" có thể là bốn việc rất khác nhau:

- đổi **giá trị**: số 3.7 thành số 3;
- đi lại trong **cây kế thừa**: "con vật này thật ra là một con chó";
- gỡ nhãn **chỉ đọc** (`const`);
- giữ nguyên các **bit** và đọc chúng theo nghĩa khác.

Ngôn ngữ C dùng chung một cách viết `(T)x` cho cả bốn. C++ tách thành bốn từ khóa, để người đọc hiểu ý bạn và để compiler báo lỗi khi bạn làm khác điều mình nói.

```map
static_cast :: Đổi giữa các kiểu có liên quan. Dùng mặc định.
dynamic_cast và RTTI :: Hỏi kiểu thật của object lúc chạy.
const_cast :: Thêm hoặc gỡ const.
reinterpret_cast :: Đọc lại địa chỉ hoặc bit theo kiểu khác.
Strict aliasing và bit_cast :: Vì sao không được đọc float qua con trỏ int.
Cast kiểu C :: Vì sao nên tránh.
```

Nhiều phép đổi không cần cast: `int` sang `double`, `Dog*` sang `Animal*` tự xảy ra. Đó là **đổi kiểu ngầm** (implicit conversion). Cast là để nói ra những phép đổi mà compiler không dám tự làm.

## 1. static_cast

### Là gì

`static_cast<T>(x)` đổi `x` sang kiểu `T` khi hai kiểu **có quan hệ hợp lý**. Mọi kiểm tra diễn ra lúc biên dịch: không liên quan thì compiler từ chối. Ba việc thường dùng:

- số sang số: `double` sang `int`, `enum class` sang `int`;
- đi trong cây kế thừa: lên lớp cha (thật ra tự động), hoặc xuống lớp con khi **bạn đảm bảo** kiểu;
- `void*` trở lại kiểu cũ.

### Cách dùng

```cpp run
#include <iostream>

enum class Color { red = 1, green = 2 };
struct Animal { };
struct Dog : Animal { int tail = 1; };

int main() {
    int sum = 7, n = 2;
    std::cout << sum / n << " " << static_cast<double>(sum) / n << "\n";          // chia nguyên, chia thực
    std::cout << static_cast<int>(3.9) << " " << static_cast<int>(-3.9) << "\n";  // cắt phần lẻ, không làm tròn
    std::cout << static_cast<int>(Color::green) << "\n";

    Dog d;
    Animal* a = &d;                        // lên lớp cha: tự động
    Dog* back = static_cast<Dog*>(a);      // xuống lớp con: lời hứa của mình
    std::cout << back->tail << "\n";
}
```
```output
3 3.5
3 -3
2
1
```

### Bên dưới

- **Giữa các số**: CPU làm thật một lệnh, như `cvttsd2si` để đổi `double` sang `int`. Dãy bit thay đổi hoàn toàn, vì 3.0 và 3 được lưu khác hẳn nhau.
- **Giữa con trỏ cha và con**: thường không sinh lệnh nào, vì phần của lớp cha nằm ngay đầu object.
- **Với đa kế thừa**: phần của lớp cha thứ hai nằm ở giữa object, nên compiler phải cộng thêm một khoảng. Con trỏ **đổi giá trị**:

```cpp run
#include <iostream>

struct A { int a = 1; };
struct B { int b = 2; };
struct D : A, B { int d = 3; };

int main() {
    D obj;
    B* pb = &obj;                                                     // đổi sang lớp cha thứ hai
    char* start = reinterpret_cast<char*>(&obj);
    std::cout << reinterpret_cast<char*>(pb) - start << "\n";         // pb nằm sau 4 byte
    std::cout << (static_cast<D*>(pb) == &obj) << "\n";               // static_cast tự trừ lại
}
```
```output
4
1
```

### Khi nào dùng

Dùng mặc định, mỗi khi cần đổi kiểu. Nó còn nói với người đọc: "mất phần lẻ ở đây là có chủ ý".

### Lỗi hay gặp

**Xuống sai lớp con.** `static_cast` tin lời bạn. Hứa sai thì không ai báo lúc biên dịch, và dùng con trỏ đó là UB:

```cpp bad run asan expect=runtime
#include <iostream>

struct Base { virtual ~Base() = default; };
struct A : Base { int x = 1; };
struct B : Base { int y[100] = {}; };

int main() {
    Base* p = new A;
    std::cout << static_cast<B*>(p)->y[50] << "\n";      // object thật là A, không phải B
    delete p;
}
```

UBSan bắt được lỗi này khi class có hàm ảo. Không chắc kiểu thì dùng `dynamic_cast` ở phần sau.

**Số không vừa.** `static_cast<int>(1e20)` là UB, vì `int` không chứa nổi. Kiểm tra phạm vi trước khi đổi.

## 2. dynamic_cast và RTTI

### Là gì

`dynamic_cast<Dog*>(p)` là một **câu hỏi lúc chạy**: "object mà `p` trỏ tới có thật là `Dog` không?". Đúng thì bạn nhận con trỏ dùng được. Sai thì:

- với **con trỏ**: nhận `nullptr`;
- với **tham chiếu**: nó ném `std::bad_cast`, vì không có "tham chiếu null".

Để trả lời được, compiler kèm cho mỗi class có hàm ảo một mẩu thông tin về kiểu, gọi là **RTTI** (run-time type information). `typeid(x)` cũng đọc từ đó.

```diagram cast-check
1. Con trỏ `Animal*` đang trỏ tới một `Dog`.
2. `static_cast` tin lời bạn. Đúng kiểu thì ổn.
3. Sai kiểu thì **không ai báo**, và dùng con trỏ đó là UB.
4. `dynamic_cast` đi theo `vptr` tới thông tin kiểu, thấy không phải `Cat` nên trả `nullptr`.
```

### Cách dùng

```cpp run
#include <iostream>
#include <typeinfo>

struct Animal { virtual ~Animal() = default; };            // phải có ít nhất một hàm ảo
struct Dog : Animal { void bark() const { std::cout << "woof\n"; } };
struct Cat : Animal { };

void greet(Animal* a) {
    if (auto* d = dynamic_cast<Dog*>(a)) d->bark();        // hỏi và dùng trong một dòng
    else std::cout << "not a dog\n";
}

int main() {
    Dog d;
    Cat c;
    greet(&d);
    greet(&c);

    Animal& r = d;
    std::cout << (typeid(r) == typeid(Dog)) << "\n";       // kiểu thật của object
    try {
        (void)dynamic_cast<Cat&>(r);
    } catch (const std::bad_cast&) {
        std::cout << "bad_cast\n";
    }
}
```
```output
woof
not a dog
1
bad_cast
```

Viết `if (auto* d = dynamic_cast<Dog*>(a))` là cách gọn nhất: biến `d` chỉ tồn tại ở nhánh mà nó khác null.

### Bên dưới

Nó gọi một hàm của thư viện: đọc vptr, tới thông tin kiểu của class thật, rồi duyệt cây kế thừa để tìm kiểu được hỏi. Vì vậy nó chậm hơn nhiều so với một lời gọi hàm ảo, cỡ hàng chục tới hàng trăm chu kỳ, và cây càng sâu thì càng lâu.

Nó còn đi **ngang** được, từ lớp cha này sang lớp cha kia của cùng một object. Riêng `dynamic_cast<void*>(p)` trả về địa chỉ đầu của cả object.

Một số dự án tắt RTTI bằng `-fno-rtti` để file chạy nhỏ hơn. Khi đó không dùng được `dynamic_cast` đi xuống và `typeid` trên kiểu đa hình. Họ thường tự đặt một mã kiểu trong object.

### Khi nào dùng

- Thật sự không chắc kiểu. Luôn xử lý nhánh thất bại.
- Hỏi xem object có thêm một khả năng tùy chọn không, như `dynamic_cast<Saveable*>(plugin)`.

Nếu logic của chương trình đã đảm bảo kiểu, dùng `static_cast` cho nhanh và kiểm tra ở bản debug: `assert(dynamic_cast<Dog*>(a));`.

### Lỗi hay gặp

**Quên kiểm tra null.** `dynamic_cast<Dog*>(a)->bark()` khi object không phải `Dog` là dùng con trỏ null.

**Lớp cha không có hàm ảo.** Đi xuống bằng `dynamic_cast` sẽ không biên dịch được: không có vptr thì không có gì để tra.

**Chuỗi `if` hỏi kiểu ở khắp nơi:**

```cpp bad
void feed(Animal* a) {
    if (auto* d = dynamic_cast<Dog*>(a)) d->eatBone();
    else if (auto* c = dynamic_cast<Cat*>(a)) c->eatFish();
    // thêm Rabbit: phải nhớ sửa chỗ này và mọi chỗ giống vậy
}
```

Đây là dấu hiệu lớp cha **thiếu một hàm ảo**. Thêm `virtual void eat() = 0;` vào `Animal`, mỗi class tự lo phần của mình, và nơi dùng chỉ còn `a->eat();`. Nếu tập kiểu cố định mà thao tác nhiều, dùng `std::variant` hoặc Visitor: xem [Strategy, State và Visitor](#/vi/l/strategy-state-visitor).

## 3. const_cast

### Là gì

`const_cast` chỉ làm một việc: thêm hoặc **gỡ `const`** khỏi kiểu của con trỏ hay tham chiếu. Nó không đổi bit nào. Ba từ khóa cast còn lại đều không gỡ được `const`.

Điều quan trọng nhất cần nhớ: gỡ nhãn "chỉ đọc" khỏi **con trỏ** không làm cho **object** thành ghi được. Giống như bóc tờ giấy "Cấm vào" trên cửa, còn cửa có khóa hay không là chuyện khác.

### Cách dùng

Ca hợp lệ hay gặp nhất là gọi một hàm C cũ quên ghi `const`, khi bạn biết chắc nó không sửa gì:

```cpp run
#include <cstddef>
#include <iostream>
#include <string>

std::size_t old_length(char* s) {                         // đáng ra phải là const char*
    std::size_t n = 0;
    while (s[n] != '\0') ++n;
    return n;
}

std::size_t length(const std::string& s) {
    return old_length(const_cast<char*>(s.c_str()));      // hàm kia chỉ đọc, nên ổn
}

int main() { std::cout << length("hello") << "\n"; }
```
```output
5
```

### Khi nào dùng

Hiếm khi. Bỏ `const` bản thân nó không sai. Ghi qua con trỏ đó cũng hợp lệ, **nếu object gốc không phải const** và bạn chỉ đang cầm nó qua tham chiếu const.

Muốn cập nhật một biến nhớ tạm trong hàm `const` thì khai báo biến đó là `mutable`, đừng dùng `const_cast`.

### Lỗi hay gặp

**Ghi vào object vốn là const.** Đây là UB:

```cpp bad run asan expect=AddressSanitizer
#include <iostream>

const int limit = 5;                        // nằm trong vùng chỉ đọc

int main() {
    int* p = const_cast<int*>(&limit);
    *p = 6;                                 // crash ở đây
    std::cout << limit << "\n";
}
```

Biến `const` toàn cục nằm ở trang nhớ chỉ đọc, nên lệnh ghi làm chương trình crash. Nếu `limit` là biến cục bộ thì không crash, nhưng thường vẫn in ra 5: compiler tin nó mãi là 5 nên đã thay thẳng số 5 vào mọi nơi dùng.

## 4. reinterpret_cast

### Là gì

`reinterpret_cast` nói với compiler: "giữ nguyên các bit, từ giờ **coi chúng là kiểu khác**". Dùng để đổi con trỏ kiểu này sang con trỏ kiểu khác, hoặc giữa con trỏ và số nguyên. Không kiểm tra gì, thường cũng không sinh lệnh máy nào.

### Cách dùng

Việc hợp lệ hay gặp nhất là xem từng byte của một object:

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    std::uint32_t n = 0x11223344;
    auto* bytes = reinterpret_cast<unsigned char*>(&n);     // unsigned char được xem byte của mọi object
    for (int i = 0; i < 4; ++i) std::cout << std::hex << int(bytes[i]) << " ";
    std::cout << "\n";

    auto addr = reinterpret_cast<std::uintptr_t>(&n);       // địa chỉ dưới dạng số
    std::cout << addr % 4 << "\n";                          // chia hết cho 4: n được căn lề đúng
}
```
```output
44 33 22 11 
0
```

Byte thấp `44` nằm trước: máy x86 và phần lớn máy ARM lưu theo kiểu **little endian**.

### Khi nào dùng

Chỉ ở tầng thấp nhất: thanh ghi phần cứng ở địa chỉ cố định, hàm hệ điều hành nhận `sockaddr*`, xem byte thô. Thấy nó trong code nghiệp vụ bình thường thì nên nghi ngờ.

### Lỗi hay gặp

**Dùng nó vì "các cast khác không chịu biên dịch".** Compiler từ chối là để báo rằng hai kiểu không liên quan. Đó thường là tin đúng.

**Dùng với đa kế thừa.** Nó không cộng khoảng lệch như `static_cast`, nên con trỏ chỉ vào nhầm chỗ:

```cpp bad
B* p = reinterpret_cast<B*>(&obj);     // vẫn là địa chỉ của phần A
B* q = static_cast<B*>(&obj);          // đúng: đã cộng 4 byte
```

**Đi qua `void*` rồi lấy ra kiểu khác.** Đưa vào `Derived*` thì lúc lấy ra phải `static_cast<Derived*>`, không ép thẳng sang `Base*`. Bẫy này hay gặp khi truyền `this` cho callback của thư viện C.

## 5. Strict aliasing và bit_cast

### Là gì

**Strict aliasing** là quy tắc: một object chỉ được truy cập qua **đúng kiểu của nó**. Đọc một `float` qua `int*` là UB, dù cả hai đều 4 byte.

Ngoại lệ: `char*`, `unsigned char*` và `std::byte*` được xem byte của mọi object. Nhờ vậy ví dụ ở phần 4 là hợp lệ.

Khi thật sự cần xem bit của một `float`, dùng **`std::bit_cast`** (C++20), hoặc `memcpy` ở mọi phiên bản. Cả hai đều **copy** các bit sang một object mới thuộc đúng kiểu, thay vì nhìn trộm object cũ.

### Cách dùng

```cpp run good
#include <bit>
#include <cstdint>
#include <cstring>
#include <iostream>

int main() {
    float f = 1.0f;
    // std::uint32_t bad = *reinterpret_cast<std::uint32_t*>(&f);      // UB

    std::uint32_t a;
    std::memcpy(&a, &f, sizeof a);                       // hợp lệ ở mọi phiên bản
    std::uint32_t b = std::bit_cast<std::uint32_t>(f);   // C++20, dùng được trong constexpr
    std::cout << std::hex << a << " " << (a == b) << "\n";
}
```
```output
3f800000 1
```

### Bên dưới

Vì sao có quy tắc khó chịu này? Vì nó giúp tối ưu. Compiler được tin rằng hai con trỏ khác kiểu **không trỏ cùng một chỗ**, nên dám giữ giá trị trong thanh ghi:

```cpp asm
int f(int* i, float* x) {
    *i = 1;
    *x = 2.0f;
    return *i;          // trả thẳng 1, không đọc lại bộ nhớ
}
```

Bấm **Xem assembly** và tìm dòng `mov eax, 1`. Nếu bạn cố ý cho `i` và `x` trỏ cùng một chỗ, bản `-O2` trả về 1 còn bản `-O0` trả về một số khác. Nhiều lỗi kiểu "chỉ sai khi bật tối ưu" là từ đây.

`memcpy` 4 byte cũng không tốn một lời gọi hàm. Compiler thấy kích thước nhỏ và cố định nên thay bằng một lệnh `mov`.

### Khi nào dùng

- Xem bit của số thực, viết hàm băm: `std::bit_cast`.
- Đọc số từ gói tin mạng hoặc file: `memcpy` từ mảng byte vào biến.

### Lỗi hay gặp

**"Cùng kích thước nên ép được."** Kích thước không liên quan. Quy tắc nói về kiểu.

**Ép thẳng mảng byte thành struct.** `auto* h = reinterpret_cast<Header*>(buffer);` rất hay gặp trong code mạng. Nó vi phạm aliasing, và địa chỉ có thể không chia hết như `Header` cần. Viết `Header h; std::memcpy(&h, buffer, sizeof h);`.

Một số dự án lớn như Linux kernel chọn tắt quy tắc này bằng cờ `-fno-strict-aliasing`.

## 6. Cast kiểu C

### Là gì

Cách viết `(T)x`, hoặc `T(x)`. Compiler thử lần lượt: `const_cast`, rồi `static_cast`, rồi `reinterpret_cast`, có thể kèm bỏ `const`. **Cái đầu tiên biên dịch được thì nó lấy**, và không nói cho bạn biết đã lấy cái nào.

### Cách dùng

```cpp bad run
#include <iostream>

struct Dog { int age = 3; };
struct Car { float speed = 1.5f; };

int main() {
    const Dog d;
    // Car* c = static_cast<Car*>(&d);     // lỗi biên dịch: đúng điều mình cần biết
    Car* c = (Car*)&d;                     // im lặng: vừa bỏ const, vừa đổi sang kiểu không liên quan
    std::cout << (c != nullptr) << "\n";
}
```
```output
1
```

Một cặp ngoặc làm hai việc nguy hiểm mà không có cảnh báo nào. Dùng `c->speed` sau đó là UB.

### Khi nào dùng

Trong C thì không có lựa chọn khác. Trong C++ thì tránh. Muốn đổi số cho gọn, viết `double{n}`: dạng ngoặc nhọn **cấm** những phép đổi làm mất dữ liệu (gọi là *narrowing*). Còn `int(x)` thì y hệt `(int)x`.

### Lỗi hay gặp

**Hôm nay an toàn, mai thì không.** `(Derived*)basePtr` là `static_cast` khi compiler đã thấy định nghĩa của `Derived`. Ai đó bỏ dòng include, chỉ để lại `class Derived;`, thì cùng dòng code đó lặng lẽ trở thành `reinterpret_cast`, và sai địa chỉ với đa kế thừa.

**Khó tìm.** Không thể tìm chuỗi `(T)` trong cả dự án, còn `static_cast` thì tìm được ngay. Tên dài và xấu là có chủ ý. Cờ `-Wold-style-cast` giúp GCC báo mọi cast kiểu C.

## 7. Kết hợp và so sánh

**Bốn cast cạnh nhau:**

| | Dùng để | Kiểm tra | Sai thì |
|---|---|---|---|
| `static_cast` | kiểu có liên quan | lúc biên dịch | xuống sai lớp con là UB |
| `dynamic_cast` | xuống hoặc ngang cây kế thừa | lúc chạy | `nullptr` hoặc `std::bad_cast` |
| `const_cast` | thêm, gỡ `const` | không | ghi vào object const là UB |
| `reinterpret_cast` | đọc lại bit, địa chỉ | không | gần như luôn là UB |

**Xuống lớp con: `static_cast` hay `dynamic_cast`?**

| | `static_cast` | `dynamic_cast` |
|---|---|---|
| Ai đảm bảo kiểu | bạn | chương trình kiểm tra |
| Chi phí | gần như 0 | hàng chục tới hàng trăm chu kỳ |
| Cần hàm ảo | không | có |
| Kế thừa ảo (`virtual` inheritance) | không dùng được | dùng được |

**Muốn gì thì dùng gì:**

| Muốn | Dùng |
|---|---|
| `double` thành `int` có chủ ý | `static_cast<int>(x)` |
| `enum class` thành số | `std::to_underlying` (C++23) hoặc `static_cast` |
| `void*` trở lại kiểu cũ | `static_cast<T*>` |
| xem bit của `float` | `std::bit_cast` hoặc `memcpy` |
| địa chỉ thành số nguyên | `reinterpret_cast<std::uintptr_t>` |
| `shared_ptr<Base>` thành `shared_ptr<Derived>` | `std::dynamic_pointer_cast` |

**Một ví dụ dùng đúng chỗ từng loại.** Thư viện C gọi lại hàm của bạn, đưa kèm một `void*` và một mảng byte:

```cpp run
#include <cstdint>
#include <cstring>
#include <iostream>

enum class Kind : std::uint8_t { text = 1, number = 2 };

struct Handler    { virtual ~Handler() = default;    virtual void on(int value) = 0; };
struct Resettable { virtual ~Resettable() = default; virtual void reset() = 0; };        // khả năng tùy chọn

struct Sum : Handler, Resettable {
    int total = 0;
    void on(int value) override { total += value; std::cout << "total " << total << "\n"; }
    void reset() override { total = 0; std::cout << "reset\n"; }
};

void callback(void* user, const unsigned char* buf) {
    auto* h = static_cast<Handler*>(user);                    // 1. về đúng kiểu lúc đưa vào
    auto kind = static_cast<Kind>(buf[0]);                    // 2. số thành enum
    int value;
    std::memcpy(&value, buf + 1, sizeof value);               // 3. byte thành int, không vi phạm aliasing
    if (kind == Kind::number) h->on(value);
    if (auto* r = dynamic_cast<Resettable*>(h)) r->reset();   // 4. hỏi khả năng tùy chọn, đi ngang
}

int main() {
    unsigned char packet[5] = {2};
    int v = 40;
    std::memcpy(packet + 1, &v, sizeof v);

    Sum s;
    Handler* h = &s;             // đổi sang Handler* trước khi thành void*
    callback(h, packet);
}
```
```output
total 40
reset
```

Đọc lại bốn chỗ đánh số:

1. `main` đưa vào `Handler*`, nên lấy ra cũng phải là `Handler*`. Nếu đưa thẳng `&s` (kiểu `Sum*`) mà lấy ra `Handler*` là sai quy tắc, dù có thể chạy đúng vì `Handler` nằm đầu.
2. `buf[0]` là số 2. `static_cast` nói rõ ta cố ý coi nó là `Kind`.
3. Bốn byte sau đó là một `int`, nhưng nằm ở địa chỉ lẻ. `memcpy` tránh cả lỗi aliasing lẫn lỗi căn lề.
4. `Handler` không biết gì về `Resettable`. `dynamic_cast` hỏi object thật và tìm thấy lớp cha thứ hai.

## 8. Câu hỏi phỏng vấn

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

## 9. Trước khi vào phòng phỏng vấn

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
