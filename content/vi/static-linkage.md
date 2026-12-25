# static, extern và linkage
@hook Từ khóa `static` có ba nghĩa khác nhau tùy chỗ đặt. Trả lời được "nghĩa nào, ở đâu" là đủ khác biệt với người chỉ nhớ "static là biến dùng chung".

## 1. Định nghĩa và cách hoạt động

Mỗi biến có hai tính chất **độc lập** với nhau:

- **Storage duration**: sống bao lâu. Automatic (hết khối), static (cả chương trình), dynamic (tới khi `delete`), thread (hết thread).
- **Linkage**: tên được nhìn thấy từ đâu. Không có (trong khối), internal (trong một `.cpp`), external (cả chương trình).

| `static` đặt ở | Ý nghĩa |
|---|---|
| Trong hàm | sống cả chương trình, khởi tạo ở lần chạy qua đầu tiên |
| Ngoài hàm | internal linkage: chỉ file này thấy |
| Thành viên của class | thuộc về class, không thuộc object nào |

```diagram linkage-files
1. Biến toàn cục thường có **external linkage**.
2. `extern` nói "có ở file khác". File `b.cpp` không tạo ô nhớ mới.
3. Biến toàn cục `static`: mỗi file một biến riêng, dù trùng tên.
4. Biến `inline` (C++17) đặt trong header: mọi file dùng chung một biến.
```

### Bên dưới: biến static cục bộ

Biến nằm ở `.data` hoặc `.bss`, không nằm trên stack. Nếu giá trị đầu phải tính lúc chạy, compiler thêm một cờ (guard). Mỗi lần đi qua, hàm đọc cờ; lần đầu thì khóa, khởi tạo, rồi bật cờ. Từ C++11 việc này **an toàn khi nhiều thread** cùng vào.

```cpp run asm
#include <iostream>

int load() {
    std::cout << "load\n";
    return 100;
}

int nextId() {
    static int id = load();     // chỉ chạy ở lần gọi đầu
    return ++id;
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

### Static member

```cpp run
#include <iostream>

class Session {
public:
    Session() { ++alive; }
    Session(const Session&) { ++alive; }      // bản copy cũng phải đếm
    ~Session() { --alive; }
    static int count() { return alive; }      // không có this
private:
    inline static int alive = 0;              // C++17: định nghĩa ngay tại đây
};

int main() {
    Session a;
    {
        Session b = a;
        std::cout << Session::count() << " ";
    }
    std::cout << Session::count() << " " << sizeof(Session) << "\n";
}
```
```output
2 1 1
```

`sizeof` bằng 1: biến `alive` không nằm trong object.

## 2. Cách dùng và lưu ý

- Hàm và biến chỉ dùng trong một `.cpp`: đặt trong **anonymous namespace**. Nó làm được cả với class, còn `static` thì không.
- Tránh biến toàn cục sửa được: khó test, khó biết ai sửa, và dễ race.
- Biến toàn cục dùng chung nhiều file: `inline` trong header (C++17), hoặc `extern` trong header và định nghĩa ở một `.cpp`.

### Lỗi 1: thứ tự khởi tạo giữa các file

Biến toàn cục trong **một** file khởi tạo theo thứ tự viết. Giữa **các** file thì không xác định. Nếu `b.cpp` dùng `logger` của `a.cpp` khi khởi tạo, có thể nó chưa tồn tại. Tên gọi của lỗi này là *static initialization order fiasco*. Cách sửa: trả về biến static cục bộ.

`Logger& logger() { static Logger instance; return instance; }`

### Lỗi 2: `static` trong header

`static int counter;` trong header tạo một bản cho **mỗi** `.cpp`. File này tăng, file kia không thấy. Dùng `inline int counter;`.

### Lỗi 3: hàm giữ trạng thái trong static

Hàm trả về con trỏ tới buffer static, như `strtok`, `ctime`: lần gọi sau ghi đè kết quả lần trước, và nhiều thread gọi cùng lúc là data race. Việc **khởi tạo** an toàn, còn việc **sửa** sau đó thì không.

### Lỗi 4: dùng object static khi chương trình đang thoát

Object static bị hủy sau khi `main` kết thúc, ngược thứ tự tạo. Destructor của object này dùng object kia đã bị hủy là UB.

## 3. So sánh

| | Biến cục bộ | Static cục bộ | Biến toàn cục |
|---|---|---|---|
| Nằm ở | stack hoặc thanh ghi | `.data` / `.bss` | `.data` / `.bss` |
| Sống | hết khối | tới hết chương trình | cả chương trình |
| Khởi tạo | mỗi lần vào | lần đầu chạy qua | trước `main` |
| Giá trị mặc định (kiểu số) | rác | 0 | 0 |
| Ai thấy tên | trong khối | trong khối | theo linkage |

| | `static` toàn cục | Anonymous namespace | `extern` | `inline` biến |
|---|---|---|---|---|
| Linkage | internal | internal | external | external |
| Áp cho class | không | được | không | không |
| Số bản trong chương trình | mỗi file một | mỗi file một | một, ở file định nghĩa | một |

| | Static member function | Hàm tự do | Member function |
|---|---|---|---|
| Có `this` | không | không | có |
| Truy cập private | có | không | có |
| `virtual`, `const` | không | không | được |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
