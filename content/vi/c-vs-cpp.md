# C và C++ khác nhau ở đâu
@hook Dự án nhúng, driver và thư viện hệ thống luôn trộn C với C++. Người phỏng vấn hỏi phần này để biết bạn có đọc được code C cũ, và nối được hai bên mà không gây lỗi.

## Tổng quan

C++ bắt đầu từ C và đến giờ vẫn biên dịch được phần lớn code C. Nhưng "phần lớn" không phải "tất cả", và cùng một dòng code đôi khi có **nghĩa khác nhau** ở hai ngôn ngữ.

Khác biệt lớn nhất nằm ở cách nghĩ:

- **C**: dữ liệu là dữ liệu, hàm là hàm. Bạn tự nhớ gọi hàm khởi tạo, tự nhớ dọn dẹp.
- **C++**: dữ liệu đi kèm hành vi. Constructor và destructor chạy tự động, nên việc dọn dẹp không phụ thuộc trí nhớ của ai.

```map
Cùng một dòng, hai kết quả :: Những chỗ C cho qua mà C++ thì không, và ngược lại.
Dọn dẹp khi có lỗi :: C dùng goto cleanup, C++ dùng RAII.
Hướng đối tượng bằng C :: struct, con trỏ hàm và bảng hàm tự viết.
Nối C với C++ :: extern "C", header dùng chung, và callback có void*.
Bọc thư viện C :: Một class nhỏ giữ handle, để phần còn lại viết bằng C++ sạch.
```

Trong bài, đoạn nào ghi `// C` là code C thuần, tôi đã biên dịch bằng GCC ở chế độ C. Các đoạn có nút **Chạy** là C++.

## 1. Cùng một dòng, hai kết quả

### Là gì

Đây là danh sách hay gặp nhất khi đưa file `.c` sang `.cpp`:

| | C | C++ |
|---|---|---|
| `int* p = malloc(4);` | được, `void*` tự đổi | lỗi, phải ép kiểu |
| `sizeof('a')` | 4, vì `'a'` là `int` | 1, vì `'a'` là `char` |
| `void f();` | nhận **bao nhiêu tham số cũng được** (tới C17) | không nhận tham số nào |
| `const int N = 10;` ở ngoài hàm | các file khác thấy được | chỉ file này thấy |
| `enum Color c = 1;` | được | lỗi |
| `struct P {...}; P a;` | lỗi, phải viết `struct P a;` | được |
| đọc thành viên khác của `union` | được phép | UB |

### Cách dùng

```cpp run
#include <cstdio>
#include <cstdlib>

struct Point { int x, y; };
enum Color { RED, GREEN };

int main() {
    int* p = static_cast<int*>(std::malloc(4 * sizeof(int)));  // C++ bắt nói rõ
    Point a{1, 2};  // không cần chữ struct
    Color c = static_cast<Color>(1);
    std::printf("%zu %zu %d %d\n", sizeof('a'), sizeof(1 < 2), a.y, c == GREEN);
    std::free(p);
}
```
```output
1 1 2 1
```

Chạy hai biểu thức `sizeof` đó bằng compiler C thì cả hai đều ra 4: trong C, kết quả của `1 < 2` cũng là `int`.

Vài thứ **chỉ có ở C** (GCC cho dùng trong C++ như phần mở rộng, nhưng không nên dựa vào):

```cpp
// C
// hứa hai vùng nhớ không chồng nhau
void add(int n, int* restrict out, const int* restrict in);

int n = 3;
int scratch[n];  // VLA: mảng trên stack có kích thước lúc chạy

// flexible array member: phần đuôi dài tùy lúc cấp phát
struct Packet { size_t len; char data[]; };
struct Packet* p = malloc(sizeof *p + 100);
```

### Bên dưới

Vì sao C++ khó tính hơn với `void*`? Trong C, đổi qua lại `void*` là chuyện hằng ngày vì không có template. C++ có `new` và template để không phải dùng `void*`, nên mỗi lần đổi từ `void*` về kiểu thật là một chỗ đáng nghi, và nó bắt bạn viết ra.

`const` ở ngoài hàm chỉ thấy trong file đó (internal linkage) để đặt được hằng số trong header mà không bị trùng định nghĩa: xem [static, extern và linkage](#/vi/l/static-linkage).

### Lỗi hay gặp

**Nói "C++ là tập cha của C".** Không đúng, bảng trên là bằng chứng. Nói "gần như tương thích" thì chính xác.

**Dùng VLA trong C++.** `int a[n];` với `n` là biến không có trong chuẩn C++. Số lớn còn làm tràn stack mà không ai báo. Dùng `std::vector`.

## 2. Dọn dẹp khi có lỗi

### Là gì

Một hàm mở file, xin bộ nhớ, rồi mới làm việc. Bước nào cũng có thể hỏng, và hỏng ở bước nào thì phải trả lại đúng những thứ đã lấy trước đó.

- C không có destructor, nên cách chuẩn là **`goto` tới khối dọn dẹp ở cuối hàm**. Linux kernel viết như vậy ở khắp nơi.
- C++ để destructor lo (**RAII**), dù hàm thoát bằng `return` hay exception.

### Cách dùng

```cpp
// C
int load(const char* path) {
    int rc = -1;
    char* buf = NULL;
    FILE* f = fopen(path, "r");
    if (!f) return -1;

    buf = malloc(64);
    if (!buf) goto close_file;  // chưa có buf nên chỉ cần đóng file
    if (!fgets(buf, 64, f)) goto free_buf;
    rc = 0;                                     // tới đây là thành công

free_buf:  // dọn theo thứ tự ngược với lúc lấy
    free(buf);
close_file:
    fclose(f);
    return rc;
}
```

Cùng việc đó trong C++, không còn nhãn nào:

```cpp run good
#include <cstdio>
#include <iostream>
#include <memory>
#include <vector>

struct Close { void operator()(std::FILE* f) const { std::fclose(f); } };
using FilePtr = std::unique_ptr<std::FILE, Close>;

bool load(const char* path) {
    FilePtr f(std::fopen(path, "r"));
    if (!f) return false;
    std::vector<char> buf(64);                  // hết hàm là tự trả
    return std::fgets(buf.data(), 64, f.get()) != nullptr;
}  // buf rồi f tự dọn, đi đường nào cũng vậy

int main() {
    std::cout << load("/no/such/file") << "\n";
}
```
```output
0
```

### Khi nào dùng

Đọc code C mà thấy `goto out;` thì đó thường là code **cẩn thận**, không phải code xấu. Chỉ nên lo khi `goto` nhảy lên trên hoặc nhảy vào giữa một khối.

### Lỗi hay gặp

**Thêm một `return` sớm vào hàm C kiểu này.** Nó bỏ qua khối dọn dẹp và gây rò rỉ. Đây là lỗi hay gặp nhất khi sửa code C cũ.

**Mang `goto` sang C++.** Compiler C++ không cho nhảy qua chỗ khai báo một object có constructor.

## 3. Hướng đối tượng bằng C

### Là gì

C không có class, nhưng ý tưởng thì viết được, và rất nhiều dự án lớn làm vậy (driver của Linux, GTK, SQLite):

| C++ | C |
|---|---|
| hàm thành viên | hàm nhận con trỏ tới struct ở tham số đầu |
| `private` | chỉ khai báo `struct Db;` trong header, giấu định nghĩa trong file `.c` |
| kế thừa | đặt struct cha làm **thành viên đầu tiên** |
| hàm ảo | một bảng con trỏ hàm |

```diagram c-object
1. Trong C: struct giữ một con trỏ `ops` tới bảng con trỏ hàm, do bạn tự gán.
2. Gọi `s->ops->area(s)`: đọc `ops`, đọc ô `area` trong bảng, rồi nhảy tới hàm. Phải tự đưa `s` vào.
3. Trong C++: compiler làm y như vậy. `ops` tên là `vptr`, bảng tên là `vtable`, và `this` được đưa vào tự động.
```

### Cách dùng

```cpp
// C
typedef struct Shape Shape;
typedef struct {                                 // bảng hàm ảo tự viết
    double      (*area)(const Shape*);
    const char* (*name)(void);
} ShapeOps;

struct Shape { const ShapeOps* ops; };           // vai trò của vptr
// lớp cha là thành viên đầu tiên
typedef struct { Shape base; double w, h; } Rect;

static double rect_area(const Shape* s) {
    const Rect* r = (const Rect*)s;              // hợp lệ vì base nằm ở đầu
    return r->w * r->h;
}
static const char* rect_name(void) { return "rect"; }
static const ShapeOps rect_ops = { rect_area, rect_name };

void rect_init(Rect* r, double w, double h) { r->base.ops = &rect_ops; r->w = w; r->h = h; }

// Shape* s = &r.base;  s->ops->area(s);
```

### Bên dưới

So với C++, mọi thứ compiler làm hộ thì ở đây bạn tự làm: gán `ops`, đưa `s` vào, ép kiểu về `Rect`. Quên gọi `rect_init` là gọi hàm qua con trỏ rác. Đổi lại, bạn thấy rõ mọi thứ, và có thể thay bảng `ops` ngay lúc chạy.

### Khi nào dùng

Nói được cách này là câu trả lời rất tốt cho "vtable là gì": nó cho thấy bạn hiểu cơ chế, không chỉ thuộc từ khóa.

### Lỗi hay gặp

**Đặt struct cha ở giữa.** `typedef struct { double w; Shape base; } Rect;` thì ép `Shape*` thành `Rect*` sẽ sai địa chỉ. Linux dùng macro `container_of` để trừ lại khoảng lệch cho đúng.

## 4. Nối C với C++

### Là gì

Compiler C++ đổi tên hàm khi biên dịch: `int add(int, int)` thành `_Z3addii`, để phân biệt các hàm trùng tên (**name mangling**). Compiler C thì giữ nguyên `add`. Hai bên không tìm thấy nhau, và linker báo `undefined reference`.

`extern "C"` bảo compiler C++: "hàm này dùng tên kiểu C". Nó **không** biến thân hàm thành code C: bên trong vẫn dùng được class và template.

### Cách dùng

Header dùng được cho cả hai ngôn ngữ luôn có dạng này:

```cpp
#ifndef SENSOR_H
#define SENSOR_H

#ifdef __cplusplus          // chỉ compiler C++ mới định nghĩa macro này
extern "C" {
#endif

typedef struct Sensor Sensor;  // kiểu giấu ruột: chỉ dùng qua con trỏ
Sensor* sensor_open(int id);
int     sensor_read(Sensor* s, int* out);        // 0 là thành công
void    sensor_close(Sensor* s);

#ifdef __cplusplus
}
#endif
#endif
```

**Callback** trong thư viện C luôn có hai phần: con trỏ hàm, và một `void*` để bạn gửi kèm dữ liệu của mình. Lambda **không capture** đổi được thành con trỏ hàm, còn dữ liệu đi qua `void*`:

```cpp run
#include <iostream>

extern "C" {
typedef void (*on_item)(int value, void* user);
// giả làm hàm của thư viện C
void for_each_item(const int* a, int n, on_item cb, void* user) {
    for (int i = 0; i < n; ++i) cb(a[i], user);
}
}

struct Stats { int sum = 0, count = 0; };

int main() {
    int a[] = {4, 5, 6};
    Stats s;
    for_each_item(a, 3, [](int v, void* user) {
        auto* st = static_cast<Stats*>(user);  // lấy lại đúng kiểu đã đưa vào
        st->sum += v;
        ++st->count;
    }, &s);
    std::cout << s.sum << " " << s.count << "\n";
}
```
```output
15 3
```

Muốn gọi hàm thành viên thì đưa `this` vào `void*`, rồi trong lambda gọi `static_cast<MyClass*>(user)->onItem(v)`.

### Bên dưới

Hai thứ không qua được ranh giới:

- **Nạp chồng**: tên kiểu C chỉ có một, nên không thể có hai hàm `extern "C"` trùng tên.
- **Exception**: code C không biết dọn stack. Exception bay qua hàm C thường gọi `std::terminate`, hoặc bỏ qua mọi bước dọn dẹp của nó.

### Lỗi hay gặp

**Ném exception từ callback do C gọi.** Bọc cả thân callback trong `try { ... } catch (...) { }`, ghi lỗi vào object, và ném lại sau khi hàm C đã trả về.

**Đưa `std::string` hay `std::vector` qua hàm `extern "C"`.** Bên kia không hiểu. Dùng con trỏ cộng kích thước, hoặc struct chỉ gồm kiểu cơ bản.

## 5. Bọc thư viện C

### Là gì

Thư viện C hay có ba hàm: `open`, `dùng`, `close`. Người dùng phải tự nhớ gọi `close`. Trong dự án C++, việc đầu tiên nên làm là bọc chúng vào **một class duy nhất**, và mọi nơi khác chỉ dùng class đó.

Class đó làm ba việc: giữ handle, đóng nó trong destructor, và đổi mã lỗi thành exception hoặc `std::optional`.

### Cách dùng

```cpp run good
#include <iostream>
#include <memory>
#include <optional>
#include <stdexcept>
#include <utility>

// Giả làm thư viện C
struct Sensor { int id; };
Sensor* sensor_open(int id) { return id < 0 ? nullptr : new Sensor{id}; }
int sensor_read(Sensor* s, int* out) { if (s->id == 0) return -1; *out = s->id * 10; return 0; }
void sensor_close(Sensor* s) { std::cout << "close " << s->id << "\n"; delete s; }

class SensorHandle {
    struct Closer { void operator()(Sensor* s) const { sensor_close(s); } };
    std::unique_ptr<Sensor, Closer> h;  // tự đóng, cấm copy, cho move
public:
    explicit SensorHandle(int id) : h(sensor_open(id)) {
        if (!h) throw std::runtime_error("cannot open sensor");
    }
    std::optional<int> read() {  // không có giá trị nghĩa là đọc hỏng
        int v;
        if (sensor_read(h.get(), &v) != 0) return std::nullopt;
        return v;
    }
};

int main() {
    SensorHandle a(4), b(0);
    std::cout << a.read().value_or(-1) << " " << b.read().value_or(-1) << "\n";
    try { SensorHandle bad(-1); } catch (const std::exception& e) { std::cout << e.what() << "\n"; }
    SensorHandle c = std::move(a);  // chuyển quyền giữ, vẫn chỉ đóng một lần
}
```
```output
40 -1
cannot open sensor
close 4
close 0
```

Để ý không có dòng destructor hay move nào phải tự viết: `unique_ptr` với **deleter riêng** đã lo hết. Đây là rule of zero.

### Khi nào dùng

Với mọi handle: `FILE*`, socket, mutex của POSIX, con trỏ từ SQLite hay OpenSSL. Handle là số nguyên (như file descriptor) thì `unique_ptr` không vừa, phải viết class nhỏ có move và destructor.

### Lỗi hay gặp

**Mở handle ra ngoài bằng `get()` rồi ai đó gọi `sensor_close`.** Sẽ đóng hai lần. Chỉ cho mượn khi thật cần, và ghi rõ là mượn.

## 6. Kết hợp và so sánh

**Đối chiếu nhanh:**

| Việc | C | C++ |
|---|---|---|
| Xin bộ nhớ | `malloc`, `free` | `std::vector`, `std::make_unique` |
| Chuỗi | `char*`, `strcpy`, `strlen` | `std::string`, `std::string_view` |
| Dọn dẹp | `goto cleanup` | destructor (RAII) |
| Báo lỗi | mã trả về, `errno` | exception, `std::optional`, `std::expected` |
| Code dùng cho nhiều kiểu | `void*`, macro | template |
| Thay hành vi lúc chạy | con trỏ hàm | hàm ảo, `std::function` |
| Tránh trùng tên | tiền tố `sensor_` | `namespace` |

**Khi nào vẫn chọn C?** Bootloader và chip quá nhỏ không có compiler C++ tốt; thư viện cần gọi được từ Python, Rust, Go (chúng đều hiểu giao diện C); dự án đã viết bằng C. Còn lại, C++ cho cùng tốc độ với ít lỗi dọn dẹp hơn.

**Nghi ngờ hay gặp: "C++ chậm hơn C".** Cùng một thuật toán thì ra gần như cùng một mã máy. C++ có trường hợp còn nhanh hơn, vì compiler nhúng được hàm so sánh vào `std::sort`, còn `qsort` phải gọi qua con trỏ hàm:

```cpp run
#include <algorithm>
#include <cstdlib>
#include <iostream>
#include <vector>

int calls = 0;
// kiểu C: nhận void*, gọi qua con trỏ hàm
int compare(const void* a, const void* b) {
    ++calls;
    int x = *static_cast<const int*>(a), y = *static_cast<const int*>(b);
    return (x > y) - (x < y);  // không viết x - y: có thể tràn số
}

int main() {
    std::vector<int> a{5, 2, 9, 1}, b = a;
    std::qsort(a.data(), a.size(), sizeof(int), compare);
    std::sort(b.begin(), b.end());                 // so sánh được nhúng thẳng vào
    std::cout << (a == b) << " " << (calls > 0) << " " << b.front() << b.back() << "\n";
}
```
```output
1 1 19
```

## 7. Câu hỏi phỏng vấn

### [cc-diff] [fresher] C và C++ khác nhau thế nào?
@short
C là ngôn ngữ thủ tục: dữ liệu và hàm tách rời, mình tự dọn dẹp. C++ thêm class, template, exception và thư viện chuẩn lớn. Khác biệt quan trọng nhất theo em là RAII: destructor tự chạy nên ít quên dọn. C++ cũng kiểm tra kiểu chặt hơn, ví dụ không tự đổi void* sang con trỏ khác. Hai bên gần tương thích chứ C++ không phải tập cha của C.
@detail
Vài ví dụ cùng một dòng mà khác nhau: `sizeof('a')` là 4 trong C và 1 trong C++; `void f();` trong C (tới C17) nghĩa là "không nói gì về tham số".
@follow C++ có chậm hơn C không? :: Không, với cùng một cách viết. Thứ có thể tốn thêm là hàm ảo, RTTI, exception khi ném, và cấp phát ngầm, và mình chỉ trả khi dùng tới.
@trap Chỉ trả lời "C++ có hướng đối tượng, C thì không".
@key
- class, template, exception, STL
- RAII thay cho dọn tay
- kiểm tra kiểu chặt hơn
- không phải tập cha

### [cc-struct] [fresher] struct trong C khác struct trong C++ thế nào?
@short
Trong C, struct chỉ có dữ liệu, và phải viết struct Point a hoặc dùng typedef. Trong C++, struct chính là class với quyền mặc định là public: có hàm thành viên, constructor, kế thừa. Struct chỉ gồm dữ liệu cơ bản thì hai bên có cùng cách xếp trong bộ nhớ, nên truyền qua lại được.
@detail
Điều kiện để dùng chung với C gọi là **standard layout**: không có hàm ảo, mọi thành viên dữ liệu cùng mức truy cập, không trộn dữ liệu ở nhiều tầng kế thừa. Kiểm tra bằng `static_assert(std::is_standard_layout_v<T>)`.
@follow Struct rỗng có kích thước bao nhiêu? :: Trong C++ là 1 byte để hai object có địa chỉ khác nhau. C chuẩn không cho struct rỗng, GCC cho phép và ra 0.
@trap Nói struct trong C++ không có constructor hay kế thừa.
@key
- C: chỉ dữ liệu
- C++: class với mặc định public
- standard layout thì dùng chung được

### [cc-malloc-cast] [junior] Vì sao int* p = malloc(4) chạy trong C mà lỗi trong C++?
@short
malloc trả về void*. C tự đổi void* sang mọi con trỏ dữ liệu, C++ thì không, vì phép đổi đó có thể sai kiểu nên phải viết ra bằng static_cast. Trong C++ em cũng không nên dùng malloc cho object có constructor, vì malloc chỉ lấy vùng nhớ chứ không tạo object. Em dùng vector hoặc make_unique.
@detail
Ngược lại, trong C **không nên** ép kiểu kết quả của `malloc`: ở chuẩn cũ, nó che mất cảnh báo khi quên `#include <stdlib.h>`.
@follow Bộ nhớ từ malloc có được delete không? :: Không, đó là UB. malloc đi với free, new đi với delete, new[] đi với delete[].
@trap Chỉ nói "vì C++ khó tính hơn" mà không nhắc tới void*.
@key
- malloc trả về void*
- C++ bắt ép kiểu rõ ràng
- malloc không gọi constructor

### [cc-extern] [junior] extern "C" để làm gì?
@short
Compiler C++ đổi tên hàm để hỗ trợ nạp chồng, còn C thì giữ nguyên tên. extern "C" bảo compiler C++ dùng tên kiểu C, để hai bên link được với nhau. Em dùng nó khi gọi thư viện C, hoặc khi viết hàm C++ cho C, Python hay chương trình khác gọi. Trong header dùng chung thì bọc nó trong ifdef __cplusplus vì compiler C không hiểu cú pháp này.
@detail
Xem tên thật bằng `nm file.o`: hàm C++ có dạng `_Z3addii`, dịch lại bằng `c++filt`.
@follow Trong hàm extern "C" có dùng được std::vector không? :: Dùng trong thân hàm thì được, vì extern "C" chỉ đổi cách đặt tên. Nhưng tham số và kiểu trả về phải là thứ C hiểu.
@trap Nói nó làm code bên trong được biên dịch như C.
@key
- name mangling
- link được C với C++
- ifdef __cplusplus
- không nạp chồng được

### [cc-oop] [middle] Bạn làm đa hình trong C như thế nào?
@short
Em dùng một struct chứa các con trỏ hàm, giống vtable. Mỗi loại object có một bảng riêng, và mỗi object giữ con trỏ tới bảng của loại mình. Gọi thì đọc bảng rồi gọi qua con trỏ hàm, đưa chính object vào tham số đầu. Struct cha đặt làm thành viên đầu tiên để ép con trỏ qua lại được. Đây đúng là cách file_operations trong Linux kernel hoạt động.
@detail
Muốn giấu dữ liệu thì header chỉ có `struct Db;` và các hàm nhận `struct Db*`. Người dùng không biết bên trong có gì nên không chạm vào được, và đổi bên trong cũng không phải biên dịch lại code của họ.
@follow So với vtable của C++ thì hơn kém gì? :: Tự do hơn, đổi được bảng lúc chạy. Nhưng mọi thứ làm tay: quên gán bảng thì gọi con trỏ rác, và không có destructor tự gọi.
@trap Nói "C không làm được đa hình".
@key
- struct chứa con trỏ hàm
- mỗi object giữ con trỏ tới bảng
- struct cha là thành viên đầu
- file_operations của Linux

### [cc-callback] [middle] Thư viện C nhận callback là con trỏ hàm. Làm sao để nó gọi hàm thành viên của bạn?
@short
Hàm thành viên cần con trỏ this nên không đổi thành con trỏ hàm thường được. Em viết một lambda không capture hoặc hàm static, và đưa this qua tham số void* mà thư viện C dành sẵn. Trong đó em static_cast void* về đúng class rồi gọi hàm thành viên. Em cũng bọc try catch, vì exception không được bay qua code C.
@detail
Nếu thư viện **không** có tham số `void*` thì phải giữ object trong biến `static` hoặc `thread_local`. Cách đó chỉ phục vụ được một object cùng lúc, và cần nói rõ hạn chế này.
@follow Lambda có capture thì sao không dùng được? :: Vì nó mang theo dữ liệu, mà con trỏ hàm chỉ là một địa chỉ code, không có chỗ để chứa.
@trap Ép kiểu con trỏ hàm thành viên thành con trỏ hàm thường.
@key
- lambda không capture hoặc static
- this đi qua void*
- không để exception qua code C

### [cc-exception] [senior] Code C++ của bạn được gọi từ code C. Xử lý exception thế nào?
@short
Không exception nào được ra khỏi ranh giới. Mỗi hàm extern "C" bọc toàn bộ thân trong try, bắt cụ thể trước rồi bắt tất cả, và đổi thành mã lỗi. Em đánh dấu hàm đó noexcept để lỡ sót thì chương trình dừng ngay thay vì chạy tiếp sai. Thông báo chi tiết em giữ trong biến thread_local và cho một hàm lấy ra, giống dlerror.
@detail
Viết một hàm chung để khỏi lặp lại `try/catch` ở mọi nơi: `template <class F> int guard(F f) noexcept { try { f(); return 0; } catch (const std::bad_alloc&) { return ERR_MEMORY; } catch (...) { return ERR_UNKNOWN; } }`.
@follow Bộ nhớ trả về cho phía C thì ai giải phóng? :: Phải có hàm của mình để giải phóng, như lib_free. Hai bên có thể dùng hai heap khác nhau, nên không được để họ gọi free.
@trap Nói "biên dịch code C bằng -fexceptions là xong". Nó giúp dọn stack đi qua được, nhưng code C vẫn bỏ qua phần dọn dẹp của nó.
@key
- try catch ở mọi hàm ranh giới
- đổi thành mã lỗi, noexcept
- thông báo qua thread_local
- bên nào cấp phát bên đó giải phóng

### [cc-embedded] [senior] Dự án firmware mới: chọn C hay C++? Nếu C++ thì giới hạn những gì?
@short
Em chọn C++ nếu có compiler tốt cho con chip đó và nhóm biết dùng, vì RAII, kiểu mạnh, constexpr và template giúp bắt lỗi lúc biên dịch mà không tốn thêm lúc chạy. Em tắt exception và RTTI, không cấp phát động sau khi khởi động, dùng std::array và bộ nhớ tĩnh, và tránh iostream vì nó kéo theo rất nhiều code. Phần gần phần cứng và phần giao tiếp với RTOS vẫn giữ giao diện C.
@detail
Cờ hay dùng: `-fno-exceptions -fno-rtti -fno-threadsafe-statics -Os`. Theo dõi kích thước từng thành phần bằng file `.map` hoặc `nm --size-sort`.
@follow Vì sao không cấp phát động? :: Thời gian của malloc không đoán trước được, heap bị phân mảnh sau nhiều ngày chạy, và hết bộ nhớ thì không có ai để báo.
@trap Nói "nhúng thì phải dùng C vì C++ nặng".
@key
- RAII, constexpr, kiểu mạnh
- tắt exception, RTTI
- không cấp phát sau khởi động
- giao diện C ở biên

## 8. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. C++ gần tương thích với C, không phải tập cha.
2. `void*` tự đổi sang con trỏ khác trong C, còn C++ thì phải `static_cast`.
3. `extern "C"` chỉ đổi cách đặt tên hàm để link được.
4. Callback C: lambda không capture cộng `void*` mang `this`.
5. Không để exception bay qua code C.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| name mangling | nêm MANG-gơ-linh | extern "C" turns off name mangling for that function. |
| opaque pointer | âu-PÂY(c) POI-n-tờ | The header only exposes an opaque pointer. |
| callback | CO(l)-béc | The C API takes a callback and a void pointer for user data. |
| backward compatible | BÉC-wợt cờm-PE-tơ-bồ | C++ is mostly backward compatible with C. |
| wrapper | RÉP-pờ | I wrote a thin RAII wrapper around the C library. |

**Đọc thêm:** [Language linkage](https://en.cppreference.com/w/cpp/language/language_linkage) · [Trộn C và C++ (ISO C++ FAQ)](https://isocpp.org/wiki/faq/mixing-c-and-cpp) · [struct trong C và flexible array member](https://en.cppreference.com/w/c/language/struct)
