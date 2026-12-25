# static, extern và linkage
@hook Từ khóa `static` có ba nghĩa khác nhau tùy chỗ đặt. Trả lời được "nghĩa nào, ở đâu" là đủ khác biệt với người chỉ nhớ "static là biến dùng chung".

## Tổng quan

`static` làm nhiều người rối vì nó có vẻ mang ba nghĩa chẳng liên quan gì nhau. Cách gỡ rối là để `static` sang một bên và hỏi hai câu về **bất kỳ biến nào**:

1. **Nó sống bao lâu?** Từ lúc nào có ô nhớ tới lúc nào ô nhớ bị thu lại. Tên gọi: *storage duration*.
2. **Ai nhìn thấy tên của nó?** Chỉ trong khối này, trong cả file, hay cả chương trình. Tên gọi: *linkage*.

Hai câu này **độc lập** với nhau. Một biến có thể sống rất lâu mà gần như không ai thấy tên. Khi đã nắm hai câu hỏi, `static`, `extern` và `inline` chỉ là các công tắc đổi câu trả lời.

```map
Storage duration :: Biến sống từ lúc nào tới lúc nào.
Linkage :: Những file nào nhìn thấy tên này.
static trong hàm :: Tên thì cục bộ, nhưng sống tới hết chương trình.
static ngoài hàm và anonymous namespace :: Giấu tên bên trong một file.
extern và inline :: Nhiều file dùng chung một biến.
static trong class :: Thuộc về class, không thuộc object nào.
```

## 1. Storage duration

### Là gì

**Thời gian sống** của ô nhớ chứa biến. C++ có bốn loại:

| Loại | Sống từ | Tới | Ví dụ |
|---|---|---|---|
| automatic (tự động) | lúc vào khối `{` | lúc ra khỏi khối `}` | biến cục bộ, tham số |
| static (tĩnh) | lúc chương trình bắt đầu | lúc chương trình kết thúc | biến toàn cục, biến `static` |
| dynamic (động) | lúc `new` | lúc `delete` | object trên heap |
| thread | lúc thread bắt đầu | lúc thread kết thúc | biến `thread_local` |

```diagram lifetime-bars
1. Chương trình chạy từ trái sang phải. **Biến toàn cục** có từ trước khi `main` bắt đầu tới sau khi `main` kết thúc.
2. **Biến cục bộ** chỉ sống trong khối chứa nó. Gọi hàm lần nữa là một biến mới.
3. **Biến static trong hàm** được khởi tạo ở lần gọi đầu, rồi sống tới hết chương trình.
4. **Object trên heap** sống từ `new` tới `delete`, không theo khối nào cả.
```

### Cách dùng

```cpp run
#include <iostream>

struct Tracer {
    const char* name;
    explicit Tracer(const char* n) : name(n) { std::cout << "+" << name << " "; }
    ~Tracer() { std::cout << "-" << name << " "; }
};

Tracer global("global");                // static: tạo trước main

void f() {
    Tracer local("local");              // automatic: mỗi lần gọi một object mới
    static Tracer kept("kept");         // static: chỉ tạo ở lần gọi đầu
}

int main() {
    std::cout << "main ";
    f();
    f();
    std::cout << "end ";
}
```
```output
+global main +local +kept -local +local -local end -kept -global
```

Đọc kết quả từ trái sang phải:

- `+global` xuất hiện **trước** chữ `main`.
- `local` được tạo và hủy hai lần, mỗi lần gọi `f` một lần.
- `kept` chỉ được tạo một lần, và mãi tới khi `main` kết thúc mới bị hủy.
- Object static bị hủy **ngược** thứ tự tạo: `kept` trước, `global` sau.

### Bên dưới

Loại nào nằm ở vùng nhớ đó: automatic trên stack hoặc trong thanh ghi, static ở `.data` hoặc `.bss`, dynamic trên heap. Vùng `.data` và `.bss` được dành sẵn ngay khi nạp chương trình, nên biến static không tốn công cấp phát. Xem bài [Memory layout](#/vi/l/memory-layout).

Biến static kiểu số nếu không ghi giá trị thì bằng **0**. Biến cục bộ thì chứa **rác**.

### Lỗi hay gặp

**Giữ địa chỉ của biến automatic sau khi khối kết thúc.** Ô nhớ đã bị thu lại, con trỏ thành con trỏ treo. Đây là lỗi kinh điển "trả về địa chỉ biến cục bộ".

**Dùng object static khi chương trình đang thoát.** `global` và `kept` bị hủy sau `main`. Nếu destructor của object này dùng object kia mà object kia đã bị hủy trước, đó là UB.

## 2. Linkage

### Là gì

**Phạm vi mà cái tên có hiệu lực** khi các file được link lại với nhau. Có ba mức:

- **Không có linkage**: tên chỉ dùng trong khối chứa nó. Biến cục bộ và tham số thuộc loại này.
- **Internal linkage**: cả file `.cpp` dùng được, file khác không thấy.
- **External linkage**: cả chương trình dùng được. Hai file nói cùng một tên là nói về cùng một thứ.

### Cách dùng

```cpp run
#include <iostream>

int total = 5;                  // external: file khác có thể dùng
static int secret = 7;          // internal: chỉ file này thấy
const int LIMIT = 10;           // const ở ngoài hàm thì mặc định là internal

int main() {
    int local = 1;              // không có linkage: ra khỏi khối là hết
    std::cout << total + secret + LIMIT + local << "\n";
}
```
```output
23
```

Cả `total`, `secret` và `LIMIT` đều **sống** như nhau, tức là cả chương trình. Chúng chỉ khác nhau ở chỗ **ai thấy tên**. Đây chính là điểm hai câu hỏi độc lập với nhau.

### Bên dưới

Tên có external linkage được ghi vào bảng symbol của object file, loại mà linker cho file khác nối tới. Tên có internal linkage thì chỉ ghi chú nội bộ, linker không đem ra so với file khác, nên hai file cùng có `secret` vẫn không đụng nhau. Biến cục bộ thì hoàn toàn không có symbol. Xem bài [Quá trình biên dịch và link](#/vi/l/build-link).

### Lỗi hay gặp

**Nhầm linkage với quyền truy cập.** `private` là luật trong class, do compiler kiểm tra. Linkage là chuyện của linker giữa các file. Hai thứ không liên quan.

**Hai file cùng có biến toàn cục `total`.** Cả hai đều external nên linker báo `multiple definition`. Nếu mỗi file cần biến riêng, cho nó internal linkage. Nếu muốn chung một biến, dùng `extern`.

## 3. static trong hàm

### Là gì

Biến khai báo `static` bên trong hàm có **tên cục bộ** nhưng **sống tới hết chương trình**. Lần gọi sau thấy lại giá trị của lần gọi trước.

### Cách dùng

```cpp run asm
#include <iostream>

int load() {
    std::cout << "load\n";
    return 100;
}

int nextId() {
    static int id = load();     // dòng này chỉ chạy ở lần gọi đầu
    return ++id;                // dòng này chạy mọi lần
}

int main() {
    std::cout << "main\n";
    nextId();
    std::cout << nextId() << "\n";
}
```
```output
main
load
102
```

Để ý thứ tự: `main` in trước `load`. Nghĩa là biến **không** được khởi tạo lúc chương trình bắt đầu, mà đúng lúc hàm chạy tới dòng đó lần đầu.

### Bên dưới

Biến nằm ở `.data` hoặc `.bss`, không nằm trên stack. Bên cạnh nó, compiler đặt thêm một **cờ** (guard). Mỗi lần chạy tới dòng khai báo:

1. Đọc cờ. Đã khởi tạo rồi thì đi tiếp, tốn chừng một lệnh so sánh.
2. Chưa thì **khóa** lại, khởi tạo, bật cờ, mở khóa.

Nhờ bước khóa, từ C++11 việc khởi tạo **an toàn khi nhiều thread** cùng gọi hàm: một thread làm, các thread khác chờ. Nếu giá trị đầu là hằng số, như `static int n = 0;`, thì không cần cờ, giá trị có sẵn trong `.data` hoặc `.bss`.

### Khi nào dùng

- Kết quả tính một lần rồi dùng mãi, như một bảng tra.
- Object chỉ cần một bản trong chương trình, tạo khi cần. Đây là cách viết [Singleton](#/vi/l/singleton-factory) gọn nhất.

### Lỗi hay gặp

**Tưởng dùng biến cũng an toàn đa luồng.** Chỉ việc **khởi tạo** được bảo vệ. Dòng `++id` ở trên, khi hai thread cùng gọi, là data race. Cần `std::atomic<int>` hoặc mutex.

**Trả về con trỏ tới buffer static.** Lần gọi sau ghi đè kết quả lần trước. Vài hàm cũ của C như `ctime`, `strtok` mắc đúng lỗi này:

```cpp bad
char* a = std::ctime(&t1);
char* b = std::ctime(&t2);      // a và b trỏ cùng một buffer, nên a cũng đổi
```

**Hàm khó test.** Hàm nhớ trạng thái thì kết quả phụ thuộc vào những lần gọi trước đó. Nếu được, đưa trạng thái ra làm tham số hoặc thành viên của một class.

## 4. static ngoài hàm và anonymous namespace

### Là gì

Đặt `static` trước biến hoặc hàm **ở ngoài mọi hàm** thì nó đổi câu trả lời thứ hai: tên có **internal linkage**, chỉ file này thấy. Nó không đổi thời gian sống, vì biến ngoài hàm vốn đã sống cả chương trình.

**Anonymous namespace** (namespace không tên) làm cùng việc, và là cách C++ hiện đại khuyên dùng.

### Cách dùng

```cpp run
#include <iostream>

namespace {                             // mọi thứ bên trong chỉ file này thấy
    int hits = 0;
    struct Entry { int id; };           // static không làm được với class
    void touch(Entry& e) { e.id += 10; ++hits; }
}

int main() {
    Entry e{1};
    touch(e);                           // dùng như bình thường, không cần tiền tố
    std::cout << e.id << " " << hits << "\n";
}
```
```output
11 1
```

### Bên dưới

Compiler đặt cho namespace không tên một cái tên nội bộ riêng của từng file, rồi tự động mở nó ra trong file đó. File khác không đoán được tên nên không gọi được, và không thể trùng.

Có thêm một cái lợi về tốc độ: biết chắc không ai bên ngoài gọi, compiler được phép inline hẳn hàm vào chỗ gọi rồi bỏ hàm gốc.

### Khi nào dùng

Mọi hàm phụ, class phụ, hằng số chỉ dùng trong một file `.cpp`. Hãy coi đây là mặc định: giấu được thì giấu.

### Lỗi hay gặp

**`static int counter;` trong header.** Mỗi file `.cpp` chèn header sẽ có **một biến riêng**. File này tăng, file kia không thấy, không có thông báo lỗi nào. Muốn chung một biến, đọc phần sau.

**Anonymous namespace trong header.** Cùng một lỗi như trên: mỗi file một bản, chương trình phình ra và dễ vi phạm ODR.

## 5. extern và inline

### Là gì

Hai cách để **nhiều file dùng chung một biến**:

- `extern int n;` là **khai báo**: "có biến `n` ở một file khác". Nó không tạo ô nhớ. Đúng một file phải viết định nghĩa `int n = 5;`.
- `inline int n = 5;` (C++17) là **định nghĩa** đặt được trong header. Nhiều file cùng có, linker giữ một.

```diagram linkage-files
1. Biến toàn cục thường có **external linkage**.
2. `extern` nói "có ở file khác". File `b.cpp` không tạo ô nhớ mới.
3. Biến toàn cục `static`: mỗi file một biến riêng, dù trùng tên.
4. Biến `inline` (C++17) đặt trong header: mọi file dùng chung một biến.
```

### Cách dùng

```cpp
// Cách cũ: tách khai báo và định nghĩa
// config.h
extern int verbosity;               // chỉ là lời hứa
// config.cpp
int verbosity = 1;                  // ô nhớ thật nằm ở đây

// Cách mới từ C++17: tất cả trong header
// config.h
inline int verbosity = 1;
inline constexpr int MAX_USERS = 100;   // hằng số dùng chung cũng viết như vậy
```

`extern` cũng nằm trong `extern "C"`, nhưng đó là chuyện khác: tắt việc mã hóa tên hàm.

### Bên dưới

Với `extern`, compiler ghi vào object file "thiếu `verbosity`", linker nối tới file có định nghĩa. Với `inline`, mỗi object file có một bản đánh dấu weak, linker giữ đúng một. Kết quả cuối cùng như nhau: một ô nhớ.

### Khi nào dùng

- Hằng số dùng chung: `inline constexpr` trong header.
- Biến sửa được dùng chung: hãy tránh. Ai cũng sửa được thì khó biết ai đã sửa, khó test, và nhiều thread đụng vào là data race. Truyền nó qua tham số, hoặc gói trong một class.

### Lỗi hay gặp

**Viết `extern int n = 5;` trong header.** Có giá trị khởi tạo thì nó thành định nghĩa, và `multiple definition` quay lại.

**Dựa vào thứ tự khởi tạo giữa các file.** Trong **một** file, biến toàn cục được khởi tạo từ trên xuống. Giữa **các** file thì không ai hứa thứ tự nào. Nếu `b.cpp` khi khởi tạo lại dùng `logger` của `a.cpp`, có ngày `logger` chưa tồn tại. Lỗi này nổi tiếng tới mức có tên riêng: *static initialization order fiasco*. Cách chữa là đổi biến toàn cục thành biến static trong hàm (phần 3), vì nó được tạo đúng lúc có người gọi:

```cpp
Logger& logger() {
    static Logger instance;         // tạo ở lần gọi đầu, không bao giờ quá muộn
    return instance;
}
```

## 6. static trong class

### Là gì

Thành viên `static` thuộc về **class**, không thuộc object nào. Cả nghìn object thì vẫn chỉ có một biến. Hàm thành viên `static` gọi được mà không cần object, nên nó **không có `this`**.

### Cách dùng

```cpp run
#include <iostream>

class Session {
public:
    Session() { ++alive; }
    Session(const Session&) { ++alive; }        // bản copy cũng phải đếm
    ~Session() { --alive; }
    static int count() { return alive; }        // gọi bằng Session::count(), không có this
private:
    inline static int alive = 0;                // C++17: định nghĩa ngay tại đây
};

int main() {
    Session a;
    {
        Session b = a;
        std::cout << Session::count() << " ";   // a và b
    }
    std::cout << Session::count() << " " << sizeof(Session) << "\n";
}
```
```output
2 1 1
```

`sizeof(Session)` bằng 1, kích thước của một class rỗng. Biến `alive` không nằm trong object.

Trước C++17 phải viết hai chỗ: `static int alive;` trong class (khai báo) và `int Session::alive = 0;` trong đúng một file `.cpp` (định nghĩa).

### Bên dưới

Biến static của class thật ra là một biến toàn cục có tên nằm trong class: cùng ở `.data` hoặc `.bss`, cùng thời gian sống. Hàm static thì là một hàm thường, chỉ khác là được quyền đụng tới phần `private`.

| | Hàm static của class | Hàm tự do | Hàm thành viên |
|---|---|---|---|
| Có `this` | không | không | có |
| Truy cập `private` | có | không | có |
| Được `virtual`, `const` ở cuối | không | không | được |

### Khi nào dùng

- Hằng số của riêng class: `static constexpr int MAX = 10;`.
- Hàm tạo object có tên rõ nghĩa: `Color::fromHex("#fff")`.
- Hàm callback đưa cho thư viện C, vì nó có kiểu như hàm thường.

### Lỗi hay gặp

**`undefined reference to 'Session::alive'`.** Đã khai báo trong class nhưng quên dòng định nghĩa trong `.cpp`. Thêm `inline` là xong.

**Dùng thành viên thường trong hàm static.** Không có `this` thì không biết `x` của object nào, nên không biên dịch được. Truyền object vào làm tham số.

## 7. Kết hợp và so sánh

Bây giờ ba nghĩa của `static` chỉ còn là một bảng nhỏ:

| `static` đặt ở | Nó đổi điều gì | Kết quả |
|---|---|---|
| trong hàm | **thời gian sống** | sống cả chương trình, tên vẫn cục bộ |
| ngoài hàm | **linkage** | chỉ file này thấy, thời gian sống như cũ |
| trong class | **chủ sở hữu** | thuộc về class, không có `this` |

**Hai câu hỏi, đặt vào một bảng:**

| Biến | Sống bao lâu | Ai thấy tên | Giá trị mặc định (kiểu số) |
|---|---|---|---|
| cục bộ | hết khối | trong khối | rác |
| `static` trong hàm | cả chương trình | trong hàm | 0 |
| toàn cục | cả chương trình | mọi file | 0 |
| `static` toàn cục, anonymous namespace | cả chương trình | một file | 0 |

**Mỗi file một bản hay cả chương trình một bản?**

| | `static`, anonymous namespace | `extern` | `inline` |
|---|---|---|---|
| Linkage | internal | external | external |
| Số bản | mỗi file một | một, ở file định nghĩa | một |
| Để trong header | không nên | được, vì chỉ là khai báo | được |

**Dùng chung trong một file.** Một bộ ghi log nhỏ dùng tới gần hết những thứ vừa học:

```cpp run
#include <iostream>
#include <string>

inline constexpr int LEVEL = 1;                     // hằng số dùng chung giữa các file

namespace {                                         // chuyện riêng của file này
    std::string prefix(int n) { return "[" + std::to_string(n) + "] "; }
}

class Logger {
public:
    static Logger& get() {                          // hàm static của class: gọi không cần object
        static Logger instance;                     // static trong hàm: tạo khi cần, một lần
        return instance;
    }
    void log(int level, const std::string& s) {
        if (level >= LEVEL) std::cout << prefix(++lines) << s << "\n";
    }
private:
    Logger() = default;
    int lines = 0;                                  // thành viên thường: mỗi object một bản
};

int main() {
    Logger::get().log(1, "start");
    Logger::get().log(0, "detail");                 // mức thấp, bị bỏ qua
    Logger::get().log(2, "stop");
}
```
```output
[1] start
[2] stop
```

**Chọn thế nào?**

1. Biến cục bộ là đủ thì dùng biến cục bộ.
2. Chỉ một file cần: anonymous namespace.
3. Hằng số cho nhiều file: `inline constexpr` trong header.
4. Một object duy nhất cho cả chương trình: biến static trong hàm.
5. Biến toàn cục sửa được: cách cuối cùng, sau khi đã thử truyền tham số.

## 8. Câu hỏi phỏng vấn

### [sl-meanings] [fresher] Từ khóa static có những ý nghĩa gì?
@short
Có ba nghĩa tùy chỗ đặt. Trong hàm: biến sống suốt chương trình, giữ giá trị giữa các lần gọi, chỉ khởi tạo một lần. Ngoài hàm: biến hay hàm chỉ thấy được trong file cpp đó. Trong class: thành viên thuộc về class, mọi object dùng chung, gọi được mà không cần object.
@detail
Hai nghĩa đầu cũng có trong C. Nghĩa thứ ba chỉ có trong C++.
@follow Biến static cục bộ nằm ở đâu trong bộ nhớ? :: Ở vùng data nếu có giá trị đầu khác 0, ở bss nếu bằng 0. Không nằm trên stack.
@trap Chỉ nêu một nghĩa.
@key
- trong hàm: sống lâu
- ngoài hàm: internal linkage
- trong class: thuộc class

### [sl-extern] [fresher] extern dùng để làm gì?
@short
extern khai báo một biến được định nghĩa ở file khác, không tạo ô nhớ mới. Em đặt extern int x trong header và int x = 5 trong đúng một file cpp. Nếu không file nào định nghĩa thì linker báo undefined reference. Hàm thì mặc định đã là extern.
@detail
`extern int x = 5;` là định nghĩa luôn, vì có giá trị khởi tạo. Đặt trong header sẽ gây multiple definition.
@follow C++17 có cách nào gọn hơn? :: Có, inline int x = 5 trong header: khai báo và định nghĩa ở một chỗ, linker giữ một bản.
@trap Nhầm extern với extern "C".
@key
- khai báo, không tạo ô nhớ
- định nghĩa ở đúng một .cpp
- inline variable từ C++17

### [sl-static-member] [junior] Static member function có gì đặc biệt?
@short
Nó không có con trỏ this, nên gọi được qua tên class mà không cần object, và chỉ truy cập trực tiếp được thành viên static. Nó không thể là virtual hay const. Kiểu con trỏ tới nó là con trỏ hàm thường, nên hay dùng làm callback cho thư viện C hoặc làm hàm factory.
@detail
Nó vẫn truy cập được phần private của class qua một object được truyền vào.
@follow Static data member khởi tạo ở đâu? :: Trước C++17 phải định nghĩa một lần ngoài class, trong file cpp. Từ C++17 viết inline static ngay trong class. Hằng số constexpr cũng vậy.
@trap Nói static member làm object to hơn.
@key
- không có this
- không virtual, const
- con trỏ hàm thường
- factory, callback

### [sl-local-thread] [junior] Biến static cục bộ có an toàn khi nhiều thread cùng gọi không?
@short
Việc khởi tạo thì an toàn từ C++11: một thread khởi tạo, các thread khác chờ. Nhưng sau đó đọc và sửa biến thì không được bảo vệ gì, vẫn phải dùng mutex hoặc atomic. Đây là nền tảng của Singleton kiểu Meyers.
@detail
Chi phí: mỗi lần gọi đọc một cờ guard. Nếu giá trị đầu là hằng số thì không có guard.
@follow Nếu khởi tạo ném exception thì sao? :: Biến coi như chưa khởi tạo, và lần gọi sau thử lại.
@trap Nói "static thread-safe" mà không tách khởi tạo và sử dụng.
@key
- khởi tạo an toàn từ C++11
- sửa thì không
- guard
- Meyers singleton

### [sl-duration-linkage] [middle] Storage duration khác linkage thế nào?
@short
Storage duration nói biến sống bao lâu: automatic, static, thread hay dynamic. Linkage nói tên đó được nhìn thấy từ đâu: không có, internal hay external. Hai thứ độc lập: static cục bộ sống cả chương trình nhưng không có linkage, còn static toàn cục cũng sống cả chương trình nhưng có internal linkage.
@detail
`const` ở phạm vi namespace có internal linkage theo mặc định, nên đặt hằng số trong header không gây lỗi link. Trong C thì ngược lại, nó là external.
@follow thread_local là gì? :: Mỗi thread có một bản riêng, sống tới khi thread kết thúc. Hay dùng cho bộ sinh số ngẫu nhiên hoặc buffer tạm, tránh phải khóa.
@trap Coi "static" và "toàn cục" là một.
@key
- sống bao lâu
- thấy từ đâu
- độc lập nhau
- ví dụ static cục bộ

### [sl-fiasco] [middle] Static initialization order fiasco là gì? Tránh thế nào?
@short
Thứ tự khởi tạo biến toàn cục ở các file cpp khác nhau là không xác định. Nếu biến này dùng biến kia khi khởi tạo thì có thể đọc object chưa được tạo. Em tránh bằng cách bọc biến trong hàm trả về static cục bộ, để nó được tạo ở lần dùng đầu tiên. Với giá trị hằng thì dùng constinit hoặc constexpr.
@detail
Triệu chứng khó chịu: đổi thứ tự file trong lệnh link là lỗi xuất hiện hoặc biến mất. ASan có tùy chọn `check_initialization_order=1`.
@follow Còn lúc hủy thì sao? :: Vấn đề tương tự: destructor chạy ngược thứ tự tạo, object khác có thể đã bị hủy. Một cách là cố ý không hủy, cấp phát bằng new và giữ con trỏ static.
@trap Trả lời "đặt tên file theo thứ tự".
@key
- giữa các .cpp không xác định
- hàm trả về static cục bộ
- constinit
- cả lúc hủy

### [sl-global] [senior] Vì sao nên hạn chế biến toàn cục? Bạn thay bằng gì?
@short
Vì nó là phụ thuộc ẩn: nhìn chữ ký hàm không biết hàm đọc hay sửa gì. Test phải dọn trạng thái giữa các ca, chạy song song thì phải khóa, và thứ tự khởi tạo dễ lỗi. Em truyền phụ thuộc qua constructor hoặc tham số. Hằng số toàn cục thì không sao.
@detail
Trường hợp chấp nhận được: logger, bộ đếm thống kê, thứ có đúng một bản theo bản chất và không ảnh hưởng tới logic.

Với code cũ, chuyển từng bước: gom biến vào một struct ngữ cảnh, rồi truyền struct đó xuống.
@follow Singleton có khác gì biến toàn cục không? :: Nó giải quyết được thứ tự khởi tạo và chặn tạo bản thứ hai, nhưng vẫn là trạng thái toàn cục, nên các vấn đề về test và phụ thuộc ẩn còn nguyên.
@trap Nói "dùng singleton là hết vấn đề".
@key
- phụ thuộc ẩn
- khó test, race
- truyền qua constructor
- hằng số thì được

### [sl-plugin] [senior] Biến inline hoặc static trong header có luôn chỉ một bản khi dùng thư viện động không?
@short
Không chắc. Trong một file chạy thì linker gộp thành một. Với thư viện động thì tùy nền tảng: trên Linux, symbol thường được gộp lúc nạp, trừ khi bị ẩn bằng visibility hidden hoặc nạp bằng dlopen kiểu RTLD_LOCAL. Trên Windows, mỗi DLL có bản riêng trừ khi export rõ ràng. Muốn chắc thì định nghĩa trong một file cpp của một thư viện.
@detail
Hậu quả thực tế: hai "singleton", hai bộ đếm, hoặc `dynamic_cast` và `catch` thất bại vì `type_info` bị nhân đôi.
@follow Kiểm tra thế nào? :: In địa chỉ của biến từ từng module, hoặc dùng nm và xem symbol có loại u hay V, và có bị ẩn không.
@trap Khẳng định inline đảm bảo một bản trong mọi trường hợp.
@key
- một bản trong một file chạy
- DLL có bản riêng
- visibility, RTLD_LOCAL
- định nghĩa trong một .cpp

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. `static` có ba nghĩa: trong hàm, ngoài hàm, trong class.
2. Storage duration = sống bao lâu; linkage = thấy từ đâu.
3. Khởi tạo static cục bộ an toàn đa luồng, sửa thì không.
4. Thứ tự khởi tạo giữa các `.cpp` không xác định; dùng hàm trả về static cục bộ.
5. Dùng chung trong header: `inline`, không phải `static`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| storage duration | XTO-rịt điu-RÊY-shừn | A local static has static storage duration. |
| internal linkage | in-TƠ-nồ LINH-kịt | At file scope, static gives internal linkage. |
| initialization order | i-ni-sha-lai-ZÊY-shừn O-đờ | The initialization order across files is unspecified. |
| to outlive | aut-LIV | The object outlives the function call. |
| hidden dependency | HÍ-đừn đi-PEN-đừn-xi | A global is a hidden dependency. |

**Đọc thêm:** [Storage duration và linkage](https://en.cppreference.com/w/cpp/language/storage_duration) · [Static members](https://en.cppreference.com/w/cpp/language/static) · [ISO C++ FAQ: initialization order](https://isocpp.org/wiki/faq/ctors#static-init-order)
