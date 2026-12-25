# RAII và exception
@hook RAII là ý tưởng quan trọng nhất của C++: gắn tài nguyên vào đời sống của object. Nhờ nó, code có exception vẫn không rò rỉ gì mà không cần `finally`.

## 1. Định nghĩa và cách hoạt động

- **RAII** (resource acquisition is initialization): constructor giành tài nguyên, destructor trả tài nguyên. Tài nguyên có thể là bộ nhớ, file, khóa, kết nối.
- **Exception**: cách báo lỗi tách khỏi đường chạy bình thường. `throw` tìm ngược lên các hàm gọi tới `catch` phù hợp.
- **Stack unwinding**: trên đường đi ngược, mọi biến cục bộ đã tạo xong đều được hủy, theo thứ tự ngược lại.

```diagram stack-unwinding
1. `main` gọi `load`, `load` gọi `parse`.
2. `parse` gặp lỗi và `throw`.
3. `parse` không có `catch`: destructor của `v` chạy, frame bị bỏ.
4. `load` cũng không có `catch`: destructor của `f` chạy, file được đóng.
5. `main` bắt được. Không có gì bị rò rỉ dù không ai viết code dọn dẹp ở giữa.
```

```cpp run
#include <iostream>
#include <stdexcept>

struct Guard {
    const char* name;
    Guard(const char* n) : name(n) { std::cout << "open " << n << "\n"; }
    ~Guard() { std::cout << "close " << name << "\n"; }
};

void parse() {
    Guard v("buffer");
    throw std::runtime_error("bad input");
}
void load() {
    Guard f("file");
    parse();
    std::cout << "never printed\n";
}

int main() {
    try { load(); }
    catch (const std::exception& e) { std::cout << "caught: " << e.what() << "\n"; }
}
```
```output
open file
open buffer
close buffer
close file
caught: bad input
```

### Bên dưới: exception tốn bao nhiêu?

GCC và Clang dùng mô hình "chi phí bằng 0 khi không ném":

- Compiler sinh **bảng** cho biết ở mỗi đoạn code cần hủy những gì và `catch` ở đâu. Đường chạy bình thường không có lệnh kiểm tra thêm.
- Khi `throw`: object exception được cấp phát riêng, thư viện tra bảng hai lượt (tìm `catch`, rồi dọn dẹp). Tốn cỡ **micro giây**, tức hàng nghìn lần một lệnh `return`.

Vì vậy exception hợp với lỗi hiếm, không dùng để điều khiển luồng bình thường.

### Bốn mức bảo đảm

| Mức | Khi có exception |
|---|---|
| không ném (`noexcept`) | không bao giờ có |
| mạnh (strong) | như chưa từng gọi, trạng thái cũ còn nguyên |
| cơ bản (basic) | không rò rỉ, object vẫn hợp lệ, nhưng giá trị có thể đã đổi |
| không bảo đảm | có thể rò rỉ hoặc hỏng |

`std::vector::push_back` cho mức mạnh; đa số hàm khác trong thư viện cho mức cơ bản.

## 2. Cách dùng và lưu ý

- Ném theo giá trị, bắt theo **`const&`**.
- Chỉ `catch` ở nơi thật sự xử lý được. Còn lại để nó đi lên.
- Đánh dấu `noexcept` cho hàm move, `swap`, destructor.
- Mỗi tài nguyên một object: đừng để một class giữ hai con trỏ thô.

### Lỗi 1: ném từ destructor

Destructor mặc định là `noexcept`, nên ném ra ngoài là gọi `std::terminate`. Nếu việc đóng có thể thất bại (ví dụ ghi nốt file), hãy cho người dùng một hàm `close()` riêng để kiểm tra lỗi, và destructor chỉ là lưới an toàn.

### Lỗi 2: rò rỉ khi constructor lỗi giữa chừng

```cpp bad run asan expect=LeakSanitizer
#include <iostream>
#include <stdexcept>

struct Pair {
    int* a;
    int* b;
    Pair(bool fail) : a(new int[1000]), b(nullptr) {
        if (fail) throw std::runtime_error("no b");      // ~Pair() không chạy, a bị rò
        b = new int[1000];
    }
    ~Pair() { delete[] a; delete[] b; }
};

int main() {
    for (int i = 0; i < 5; ++i) {
        try { Pair p(true); } catch (const std::exception& e) { std::cout << e.what() << "\n"; }
    }
}
```

Object chưa tạo xong thì destructor không chạy. Nhưng **thành viên** đã tạo xong thì được hủy, nên đổi `a` thành `std::vector<int>` là hết lỗi.

### Lỗi 3: bắt theo giá trị

`catch (std::exception e)` cắt mất phần của lớp con, `what()` trả về câu chung chung.

### Lỗi 4: `throw e;` thay vì `throw;`

Muốn ném tiếp thì viết `throw;` để giữ nguyên kiểu gốc. `throw e;` tạo bản copy theo kiểu khai báo trong `catch`.

### Lỗi 5: nuốt lỗi

`catch (...) {}` che cả lỗi lập trình. Ít nhất phải ghi log, và chỉ dùng ở ranh giới như `main`, thread, hoặc callback cho code C.

## 3. So sánh

| | Exception | Mã lỗi, `std::error_code` | `std::optional` / `std::expected` |
|---|---|---|---|
| Quên kiểm tra | không thể, chương trình dừng | dễ quên | khó quên hơn |
| Đường bình thường | không tốn | một phép so sánh | một phép so sánh |
| Khi có lỗi | chậm, cỡ micro giây | nhanh | nhanh |
| Dùng trong constructor | được | không | phải dùng hàm factory |
| Hợp với | lỗi hiếm, xử lý ở xa | API C, hệ điều hành, thời gian thực | lỗi thường gặp, xử lý ngay |

`std::expected` có từ C++23.

| | RAII | `try/finally` (Java, C#) | Tự dọn bằng tay |
|---|---|---|---|
| Viết code dọn | một lần trong class | ở mọi nơi dùng | ở mọi đường thoát |
| Quên | không thể | có thể | rất dễ |

## 4. Câu hỏi phỏng vấn

### [re-raii] [fresher] RAII là gì? Cho ví dụ.
@short
Là gắn tài nguyên vào đời sống của object: constructor giành, destructor trả. Vì destructor luôn chạy khi ra khỏi phạm vi, kể cả khi return sớm hoặc có exception, nên không bao giờ quên trả. Ví dụ: unique_ptr cho bộ nhớ, lock_guard cho mutex, ofstream cho file.
@detail
RAII không chỉ cho bộ nhớ. Nên kể một ví dụ của chính bạn: đóng socket, trả kết nối về pool, khôi phục cờ định dạng của `std::cout`.
@follow Java có garbage collector, vậy có cần RAII không? :: GC chỉ lo bộ nhớ, và không biết khi nào chạy. File và khóa vẫn cần try-with-resources, tức một dạng RAII viết tay.
@trap Chỉ đọc tên đầy đủ mà không nói tới destructor.
@key
- constructor giành, destructor trả
- chạy cả khi có exception
- unique_ptr, lock_guard, fstream

### [re-unwind] [fresher] Chuyện gì xảy ra khi throw một exception?
@short
Chương trình dừng đường chạy hiện tại và tìm ngược lên các hàm gọi tới khi gặp catch phù hợp. Trên đường đi, biến cục bộ của từng hàm được hủy, gọi là stack unwinding. Nếu không có catch nào, chương trình gọi std::terminate và dừng.
@detail
Khi không có `catch` nào, trình biên dịch được phép **không** hủy biến cục bộ trước khi terminate. Muốn chắc chắn dọn dẹp thì bắt trong `main`.
@follow Bộ nhớ cấp bằng new trong hàm đó thì sao? :: Con trỏ thô bị hủy nhưng vùng nhớ thì không, nên bị rò rỉ. Vì vậy phải bọc trong smart pointer.
@trap Nói mọi thứ tự được dọn, kể cả con trỏ thô.
@key
- tìm catch ngược lên
- hủy biến cục bộ
- không có catch thì terminate

### [re-catch] [junior] Vì sao nên bắt exception bằng const tham chiếu?
@short
Vì bắt theo giá trị sẽ copy và cắt mất phần lớp con, nên mất thông tin và what trả về câu chung. Bắt theo tham chiếu giữ nguyên kiểu thật, và const vì mình không sửa. Khi có nhiều catch thì đặt lớp con trước lớp cha, vì catch đầu tiên khớp sẽ được chọn.
@detail
Bắt theo con trỏ còn tệ hơn: không rõ ai phải `delete`.
@follow Muốn ghi log rồi ném tiếp thì viết thế nào? :: Viết throw; không kèm gì, để giữ nguyên object gốc.
@trap Đặt `catch (const std::exception&)` lên đầu, làm các catch sau không bao giờ chạy.
@key
- tránh slicing
- lớp con trước lớp cha
- throw; để ném tiếp

### [re-dtor] [junior] Có nên ném exception từ destructor không?
@short
Không. Từ C++11 destructor mặc định là noexcept, nên exception thoát ra ngoài sẽ gọi terminate. Kể cả khi cho phép ném, nếu destructor đang chạy vì một exception khác thì có hai exception cùng lúc, và chương trình cũng dừng. Thao tác có thể lỗi thì đưa ra một hàm riêng cho người dùng gọi.
@detail
Mẫu chuẩn: `close()` có thể báo lỗi; destructor gọi `close()` trong `try/catch` và chỉ ghi log.
@follow std::ofstream xử lý lỗi khi đóng thế nào? :: Destructor đóng file và im lặng bỏ qua lỗi. Muốn biết thì gọi close() rồi kiểm tra trạng thái.
@trap Nói "được, miễn là có catch ở ngoài".
@key
- destructor là noexcept
- hai exception cùng lúc thì terminate
- hàm close riêng

### [re-ctor] [middle] Constructor ném exception thì những gì được dọn?
@short
Các lớp cha và thành viên đã tạo xong được hủy theo thứ tự ngược lại, và bộ nhớ của object được trả. Nhưng destructor của chính object đó không chạy, vì object chưa từng tồn tại. Nên nếu constructor giữ con trỏ thô thì nó bị rò rỉ. Giải pháp là mỗi tài nguyên nằm trong một thành viên RAII riêng.
@detail
Trường hợp constructor ủy quyền: khi constructor được gọi tới đã xong, object coi như đã tạo, nên nếu thân constructor ngoài ném thì destructor **có** chạy.
@follow Vì sao constructor nên ném thay vì đặt cờ lỗi? :: Vì constructor không trả về giá trị được. Đặt cờ thì mọi hàm sau đó phải kiểm tra object có hợp lệ không.
@trap Nói destructor sẽ dọn hết.
@key
- thành viên đã tạo được hủy
- destructor của object không chạy
- mỗi tài nguyên một object RAII

### [re-safety] [middle] Các mức exception safety là gì? Làm sao đạt mức mạnh?
@short
Có ba mức. Cơ bản là không rò rỉ và object vẫn hợp lệ. Mạnh là nếu thất bại thì như chưa gọi gì. Cao nhất là không bao giờ ném. Để đạt mức mạnh, em làm mọi việc có thể ném trên một bản tạm trước, rồi mới tráo vào bằng swap không ném. Copy-and-swap là ví dụ.
@detail
Mức mạnh có giá: cần thêm một bản copy. Vì vậy không phải hàm nào cũng nên có; mức cơ bản là tối thiểu.

`vector::push_back` đạt mức mạnh: cấp phát vùng mới và chuyển sang trước, xong mới bỏ vùng cũ. Đó là lý do nó chỉ dùng move khi move là `noexcept`.
@follow Hai thao tác đều mức mạnh thì gọi liền nhau có là mức mạnh không? :: Không. Cái thứ hai lỗi thì cái thứ nhất đã xong rồi, phải hoàn tác hoặc làm trên bản tạm.
@trap Chỉ kể tên mà không nêu được cách làm.
@key
- cơ bản, mạnh, không ném
- làm trên bản tạm rồi swap
- mức mạnh tốn thêm copy

### [re-noexcept] [senior] noexcept có tác dụng gì? Khi nào không nên dùng?
@short
Nó hứa hàm không để exception thoát ra; nếu vẫn thoát thì terminate ngay. Lợi ích chính là thư viện chọn cách làm khác: vector chỉ move khi move là noexcept. Em dùng cho move, swap và hàm rõ ràng không lỗi. Không dùng khi sau này có thể cần báo lỗi, vì bỏ noexcept là thay đổi giao diện.
@detail
Nó còn cho code nhỏ hơn đôi chút, vì compiler không phải sinh đường dọn dẹp ở nơi gọi.

Có dạng điều kiện: `noexcept(std::is_nothrow_move_constructible_v<T>)`.
@follow Hàm noexcept có được gọi hàm có thể ném không? :: Được, compiler không cấm. Nhưng nếu nó ném thật thì chương trình dừng.
@trap Nói compiler sẽ kiểm tra và báo lỗi lúc biên dịch.
@key
- lời hứa, vi phạm thì terminate
- vector chọn move hay copy
- là một phần của giao diện

### [re-choose] [senior] Dự án nên dùng exception hay mã lỗi?
@short
Em nhìn vào loại lỗi. Lỗi hiếm, xử lý ở xa nơi xảy ra, như mất kết nối hay hết bộ nhớ, thì exception. Lỗi thường gặp và xử lý ngay, như người dùng nhập sai, thì optional hoặc expected. Hệ thống thời gian thực hoặc dự án tắt exception thì dùng mã lỗi. Quan trọng nhất là cả dự án thống nhất.
@detail
Ranh giới cần nhớ: exception không được đi xuyên qua code C, callback của hệ điều hành, hay ra khỏi hàm của `std::thread`.

`[[nodiscard]]` giúp không quên kiểm tra mã lỗi.
@follow Vì sao nhiều dự án nhúng tắt exception? :: Kích thước bảng, thời gian xử lý khi ném khó dự đoán, và cần cấp phát bộ nhớ cho object exception.
@trap Trả lời "exception chậm nên không dùng" hoặc ngược lại, mà không phân biệt loại lỗi.
@key
- lỗi hiếm và lỗi thường gặp
- expected, optional
- thời gian thực
- thống nhất, không xuyên qua code C

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Constructor giành, destructor trả: chạy cả khi có exception.
2. Ném theo giá trị, bắt theo `const&`, ném tiếp bằng `throw;`.
3. Constructor ném thì destructor của object đó không chạy.
4. Destructor không được ném.
5. Đường bình thường gần như không tốn; đường ném tốn cỡ micro giây.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| RAII | a-ei-ai-ai | RAII ties a resource to an object's lifetime. |
| stack unwinding | stắc ăn-WAIN-đing | Stack unwinding destroys the local objects. |
| exception safety | ịc-SEP-shừn SÊYF-ti | push_back gives the strong exception safety guarantee. |
| rethrow | ri-THRÂU | Use a bare throw to rethrow the same exception. |
| scope | s-câup | The file closes when it goes out of scope. |

**Đọc thêm:** [RAII](https://en.cppreference.com/w/cpp/language/raii) · [Exceptions](https://en.cppreference.com/w/cpp/language/exceptions) · [Core Guidelines: Error handling](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-errors)
