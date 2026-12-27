# RAII và exception
@hook RAII là ý tưởng quan trọng nhất của C++: gắn tài nguyên vào đời sống của object. Nhờ nó, code có exception vẫn không rò rỉ gì mà không cần `finally`.

## Tổng quan

Chương trình nào cũng đi mượn: bộ nhớ, file, khóa, kết nối mạng. Mượn thì phải trả. Cách viết tự nhiên là "mượn ở đầu hàm, trả ở cuối hàm". Nhưng hàm thật có `return` sớm, có lỗi giữa chừng, và một ngày nào đó có người thêm một lối ra nữa mà quên dòng trả.

C++ giao việc trả cho **destructor**, vì destructor luôn tự chạy. Đó là RAII. Sau đó tới chuyện báo lỗi: **exception** bay thẳng từ nơi phát hiện lỗi lên nơi xử lý, qua nhiều hàm ở giữa. Hai thứ khớp với nhau rất đẹp: exception bay qua hàm nào thì đồ mượn của hàm đó được trả tự động.

```map
RAII :: Mượn ở constructor, trả ở destructor.
Exception :: Báo lỗi bằng throw, xử lý bằng catch.
Stack unwinding :: Dọn dẹp từng hàm trên đường lỗi bay lên.
Exception safety :: Lỗi giữa chừng thì dữ liệu còn ra sao?
noexcept :: Lời hứa không ném, và ai cần lời hứa đó.
```

## 1. RAII

### Là gì

**RAII** viết tắt của *resource acquisition is initialization*. Cái tên dài dòng, còn ý thì gọn: **mỗi tài nguyên được giữ bởi một object**. Constructor giành tài nguyên, destructor trả. Object còn sống thì tài nguyên còn, object chết thì tài nguyên được trả.

Mấu chốt nằm ở một luật của ngôn ngữ: destructor của biến cục bộ **luôn** chạy khi ra khỏi cặp `{ }`, dù ra bằng cách nào. Chạy hết, `return` giữa chừng, `break`, hay exception đều vậy.

### Cách dùng

```cpp run
#include <iostream>

class File {                          // bản rút gọn: in ra thay vì mở thật
    const char* name;
public:
    explicit File(const char* n) : name(n) { std::cout << "open " << name << "\n"; }
    ~File() { std::cout << "close " << name << "\n"; }
    File(const File&) = delete;       // một file chỉ được đóng một lần
    File& operator=(const File&) = delete;
};

void work(bool early) {
    File f("data.txt");
    if (early) {
        std::cout << "return early\n";
        return;                       // không cần nhớ đóng file
    }
    std::cout << "do the work\n";
}                                     // ở đây cũng không

int main() {
    work(true);
    work(false);
}
```
```output
open data.txt
return early
close data.txt
open data.txt
do the work
close data.txt
```

Hàm `work` có hai lối ra và không lối nào có dòng đóng file, vậy mà file luôn được đóng. Code dọn dẹp viết **một lần** trong class, thay vì ở mọi lối ra của mọi hàm.

Thật ra bạn đã dùng RAII hằng ngày:

| Tài nguyên | Class giữ nó |
|---|---|
| bộ nhớ heap | `std::vector`, `std::string`, `std::unique_ptr` |
| file | `std::ofstream`, `std::ifstream` |
| khóa | `std::lock_guard`, `std::unique_lock` |
| thread | `std::jthread` |

### Khi nào dùng

Với mọi thứ phải trả lại. Tài nguyên của thư viện C (như `FILE*`, socket) thì bọc vào một class nhỏ, hoặc dùng `unique_ptr` với hàm xóa riêng.

Ngôn ngữ có garbage collector vẫn cần ý tưởng này. GC chỉ lo **bộ nhớ** và không biết khi nào mới chạy, còn file và khóa thì phải trả ngay. Vì vậy Java có `try-with-resources`, tức một dạng RAII viết tay.

### Lỗi hay gặp

**Quên đặt tên cho object.** `std::lock_guard<std::mutex>{m};` tạo một object tạm và nó chết ngay cuối dòng: khóa vừa giữ đã nhả. Phải có tên: `std::lock_guard<std::mutex> lock(m);`.

**Quên cấm copy.** Class giữ tài nguyên mà copy được thì hai object cùng trả một thứ. Hãy `= delete` hai hàm copy, hoặc viết đủ năm hàm: xem [Copy và Rule of Five](#/vi/l/copy-rule-of-five).

## 2. Exception

### Là gì

**Exception** là cách báo lỗi **tách khỏi giá trị trả về**. Hàm gặp chuyện không xử lý được thì `throw` một object mô tả lỗi. Chương trình rời đường chạy bình thường, đi ngược lên các hàm gọi, tới `catch` đầu tiên nhận loại lỗi đó.

Vì sao cần? Nơi **phát hiện** lỗi thường không phải nơi **biết cách xử lý**. Hàm đọc số biết chuỗi sai, nhưng chỉ `main` mới biết nên hỏi lại người dùng hay thoát. Các hàm ở giữa không phải viết gì để chuyển tin.

### Cách dùng

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>

int parseAge(const std::string& s) {
    int n = std::stoi(s);                 // tự ném lỗi nếu s không phải số
    if (n < 0) throw std::out_of_range("negative age");
    return n;
}

int main() {
    for (const char* s : {"30", "-5", "abc"}) {
        try {
            int n = parseAge(s);
            std::cout << "age " << n << "\n";
        } catch (const std::out_of_range& e) {      // loại cụ thể đặt trước
            std::cout << "out of range: " << e.what() << "\n";
        } catch (const std::exception&) {           // loại chung đặt sau
            std::cout << "not a number\n";
        }
    }
}
```
```output
age 30
out of range: negative age
not a number
```

Đi theo từng lần lặp:

- `"30"`: không có lỗi, các `catch` bị bỏ qua.
- `"-5"`: `throw` làm hàm dừng ngay, dòng in `age` không chạy, nhảy tới `catch` đầu tiên khớp kiểu.
- `"abc"`: `std::stoi` ném `std::invalid_argument`. Nó không phải `out_of_range`, nhưng kế thừa `std::exception` nên `catch` thứ hai nhận.

Quy tắc viết: **ném theo giá trị, bắt theo `const&`**.

### Bên dưới

GCC và Clang dùng mô hình "không ném thì không tốn gì":

- Compiler ghi sẵn một **bảng** vào file chạy: ở mỗi đoạn code cần hủy những gì, `catch` nằm ở đâu. Đường chạy bình thường không có lệnh kiểm tra nào thêm.
- Khi `throw`: object lỗi được cấp phát riêng, thư viện tra bảng hai lượt, một lượt tìm `catch`, một lượt dọn dẹp. Tốn cỡ **micro giây**, tức gấp hàng nghìn lần một lệnh `return`.

### Khi nào dùng

Lỗi **hiếm**, và được xử lý ở **xa** nơi xảy ra: mất kết nối, thiếu file cấu hình, hết bộ nhớ. Đừng dùng exception để thoát vòng lặp hay báo chuyện bình thường như "không tìm thấy".

### Lỗi hay gặp

**Bắt theo giá trị.** Object lỗi bị copy vào biến kiểu lớp cha và bị cắt mất phần của lớp con:

```cpp bad run
#include <iostream>
#include <stdexcept>

int main() {
    try { throw std::runtime_error("disk full"); }
    catch (std::exception e) { std::cout << e.what() << "\n"; }        // bị cắt

    try { throw std::runtime_error("disk full"); }
    // còn nguyên
    catch (const std::exception& e) { std::cout << e.what() << "\n"; }
}
```
```output
std::exception
disk full
```

**Đặt lớp cha trước lớp con.** `catch` được thử từ trên xuống và cái đầu tiên khớp thì được chọn. Để `const std::exception&` lên đầu thì các nhánh dưới không bao giờ chạy.

**Viết `throw e;` để ném tiếp.** Nó tạo một object mới theo kiểu ghi trong `catch`, nên mất kiểu thật. Viết `throw;` không kèm gì để giữ nguyên object gốc.

**Nuốt lỗi.** `catch (...) {}` che luôn cả lỗi lập trình. Chỉ dùng ở ranh giới như `main`, đầu thread, hay hàm được code C gọi, và ít nhất phải ghi log.

## 3. Stack unwinding

### Là gì

Trên đường từ `throw` lên tới `catch`, mỗi hàm bị bỏ dở đều được **dọn dẹp**: mọi biến cục bộ đã tạo xong bị hủy, theo thứ tự ngược với lúc tạo. Quá trình này gọi là **stack unwinding**, tức cuộn ngược stack.

Đây là chỗ RAII và exception gặp nhau.

```diagram stack-unwinding
1. `main` gọi `load`, `load` gọi `parse`.
2. `parse` gặp lỗi và `throw`.
3. `parse` không có `catch`: destructor của `v` chạy, frame bị bỏ.
4. `load` cũng không có `catch`: destructor của `f` chạy, file được đóng.
5. `main` bắt được. Không có gì bị rò rỉ dù không ai viết code dọn dẹp ở giữa.
```

### Cách dùng

```cpp run
#include <iostream>
#include <stdexcept>

struct Guard {
    const char* name;
    explicit Guard(const char* n) : name(n) { std::cout << "open " << n << "\n"; }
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

Để ý thứ tự: hai dòng `close` in ra **trước** dòng `caught`. Dọn dẹp xong thì phần thân của `catch` mới chạy.

### Bên dưới

**Constructor ném giữa chừng thì những gì được dọn?** Các lớp cha và **thành viên đã tạo xong** bị hủy theo thứ tự ngược, bộ nhớ của object được trả. Nhưng destructor của **chính object đó không chạy**, vì nó chưa từng được tạo xong.

**Không có `catch` nào nhận thì sao?** Chương trình gọi `std::terminate` và dừng. Khi đó không chắc các destructor được chạy.

### Lỗi hay gặp

**Constructor giữ con trỏ thô.** Từ luật ở trên suy ra lỗi này:

```cpp bad run asan expect=LeakSanitizer
#include <iostream>
#include <stdexcept>

struct Pair {
    int* a;
    int* b;
    explicit Pair(bool fail) : a(new int[1000]), b(nullptr) {
        // ~Pair() không chạy: a bị rò
        if (fail) throw std::runtime_error("no b");
        b = new int[1000];
    }
    ~Pair() { delete[] a; delete[] b; }
};

int main() {
    for (int i = 0; i < 5; ++i) {
        try { Pair p(true); }
        catch (const std::exception& e) { std::cout << e.what() << "\n"; }
    }
}
```

Sửa: đổi `a` và `b` thành `std::vector<int>`. Lúc đó `a` là một **thành viên đã tạo xong**, nên nó tự được hủy. Quy tắc chung: một class đừng giữ quá một tài nguyên thô.

**Ném exception từ destructor.** Destructor mặc định là `noexcept`, nên ném ra ngoài là chương trình dừng ngay. Kể cả khi cho phép ném, nếu destructor đang chạy vì một lỗi khác thì sẽ có hai lỗi cùng lúc, và chương trình cũng dừng.

Thao tác đóng có thể thất bại, như ghi nốt dữ liệu ra đĩa, thì cho người dùng một hàm `close()` riêng để kiểm tra lỗi. Destructor chỉ là lưới an toàn. `std::ofstream` làm đúng như vậy: destructor của nó im lặng bỏ qua lỗi.

## 4. Exception safety

### Là gì

Không rò rỉ mới là một nửa câu chuyện. Nửa còn lại là câu hỏi: "hàm này lỗi giữa chừng thì **dữ liệu** còn ra sao?". Có ba mức bảo đảm, cộng thêm trường hợp không bảo đảm gì:

| Mức | Khi có exception thì |
|---|---|
| không ném | chuyện đó không bao giờ xảy ra |
| mạnh (strong) | như chưa từng gọi hàm, dữ liệu cũ còn nguyên |
| cơ bản (basic) | không rò rỉ, object vẫn dùng được, nhưng giá trị có thể đã đổi dở dang |
| không bảo đảm | có thể rò rỉ hoặc hỏng |

Mức mạnh giống giao dịch ngân hàng: hoặc chuyển xong cả hai bên, hoặc coi như chưa chuyển.

### Cách dùng

Công thức để đạt mức mạnh: **làm hết việc có thể lỗi trên một bản tạm, rồi tráo vào bằng một thao tác không thể lỗi**.

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

using Items = std::vector<std::string>;

void addBasic(Items& cart, const Items& more) {
    for (const auto& s : more) {
        if (s.empty()) throw std::invalid_argument("empty name");
        cart.push_back(s);              // món sau lỗi thì món trước đã vào rồi
    }
}
void addStrong(Items& cart, const Items& more) {
    Items tmp = cart;                   // 1. làm trên bản tạm
    addBasic(tmp, more);  //    lỗi ở đây thì cart chưa hề bị đụng tới
    cart.swap(tmp);                     // 2. tráo vào, không thể lỗi
}

int main() {
    Items a, b;
    try { addBasic(a, {"pen", ""}); }  catch (const std::exception&) {}
    try { addStrong(b, {"pen", ""}); } catch (const std::exception&) {}
    std::cout << a.size() << " " << b.size() << "\n";
}
```
```output
1 0
```

`a` còn sót một cây bút: đơn hàng dở dang. `b` vẫn trống như trước khi gọi.

### Khi nào dùng

Mức cơ bản là yêu cầu tối thiểu cho mọi hàm, và RAII cho bạn gần như miễn phí. Mức mạnh dành cho chỗ mà dữ liệu dở dang gây hại, vì nó tốn thêm một bản copy. `std::vector::push_back` có mức mạnh.

### Lỗi hay gặp

**Ghép hai thao tác mạnh và tưởng cả khối cũng mạnh.** Bước hai lỗi thì bước một đã xong rồi. Phải làm cả hai trên bản tạm, hoặc tự hoàn tác bước một.

**Sửa dữ liệu trước, làm việc có thể lỗi sau.** `size = n; data = new int[n];`: nếu `new` ném thì `size` đã sai trong khi `data` vẫn là vùng cũ. Đổi thứ tự lại.

## 5. noexcept

### Là gì

`noexcept` ghi sau tên hàm là một **lời hứa**: "hàm này không để exception nào thoát ra". Nếu vẫn có exception thoát ra, chương trình gọi `std::terminate` ngay, không tìm `catch` nữa.

Compiler không kiểm tra lời hứa. Hàm `noexcept` gọi một hàm có thể ném vẫn biên dịch bình thường.

### Cách dùng

Lợi ích lớn nhất không nằm ở hàm của bạn mà ở **nơi dùng nó**. Thư viện chuẩn hỏi "hàm move này có hứa không ném không?" rồi chọn cách làm khác nhau:

```cpp run
#include <iostream>
#include <vector>

struct NoPromise {
    NoPromise() = default;
    NoPromise(const NoPromise&) { std::cout << "copy "; }
    NoPromise(NoPromise&&)      { std::cout << "move "; }
};
struct Promise {
    Promise() = default;
    Promise(const Promise&)     { std::cout << "copy "; }
    Promise(Promise&&) noexcept { std::cout << "move "; }      // hứa
};

template <class T>
void grow() {
    std::vector<T> v(2);
    v.reserve(v.capacity() + 1);        // buộc vector chuyển sang vùng nhớ mới
    std::cout << "\n";
}

int main() {
    grow<NoPromise>();
    grow<Promise>();
}
```
```output
copy copy 
move move 
```

Thiếu một từ `noexcept`, vector **copy** toàn bộ phần tử.

### Bên dưới

Vì sao vector lại chọn copy? Vì nó đã hứa mức mạnh: `push_back` thất bại thì dữ liệu cũ phải còn nguyên. Nếu đang move giữa chừng mà có lỗi, một nửa phần tử cũ đã bị lấy ruột, không quay lại được. Copy thì vùng cũ còn nguyên. Nên chỉ khi move hứa không lỗi, vector mới dám move.

### Khi nào dùng

- Move constructor, move assignment, `swap`. Destructor thì mặc định đã có.
- Hàm nhỏ rõ ràng không thể lỗi, như hàm trả về một con số.

Không dùng khi sau này hàm có thể cần báo lỗi. Bỏ `noexcept` đi là thay đổi giao diện, người dùng có thể đã dựa vào nó.

### Lỗi hay gặp

**Rải `noexcept` khắp nơi cho nhanh.** Một lần hết bộ nhớ bên trong là chương trình chết, không ai kịp `catch`.

**Quên `noexcept` ở hàm move tự viết.** Chương trình vẫn đúng, chỉ chậm đi mà không ai biết. Hàm move do compiler tự sinh thì có sẵn `noexcept` nếu mọi thành viên đều có.

## 6. Kết hợp và so sánh

**Báo lỗi bằng cách nào?**

| | Exception | Mã lỗi | `std::optional`, `std::expected` |
|---|---|---|---|
| Quên kiểm tra | không thể, chương trình dừng | rất dễ quên | khó quên hơn |
| Khi không có lỗi | không tốn | một phép so sánh | một phép so sánh |
| Khi có lỗi | chậm, cỡ micro giây | nhanh | nhanh |
| Dùng trong constructor | được | không | phải qua một hàm tạo |
| Hợp với | lỗi hiếm, xử lý ở xa | API C, thời gian thực | lỗi hay gặp, xử lý ngay |

`std::expected` có từ C++23. Quan trọng nhất là cả dự án chọn **một** cách và theo thống nhất. Nhiều dự án nhúng tắt exception, vì bảng tra làm file to ra và thời gian xử lý khi ném khó dự đoán.

**Dọn dẹp bằng cách nào?**

| | RAII | `try/finally` (Java, C#) | Tự dọn bằng tay |
|---|---|---|---|
| Viết code dọn | một lần trong class | ở mọi nơi dùng | ở mọi lối ra |
| Quên được không | không | có | rất dễ |

**Một ví dụ dùng cả năm ý.** Giao dịch tự hoàn tác nếu chưa được xác nhận:

```cpp run
#include <iostream>
#include <stdexcept>

class Transaction {                          // RAII
    bool done = false;
public:
    Transaction()  { std::cout << "begin\n"; }
    ~Transaction() { if (!done) std::cout << "rollback\n"; }
    void commit() noexcept { done = true; }  // bước cuối không thể lỗi
    Transaction(const Transaction&) = delete;
    Transaction& operator=(const Transaction&) = delete;
};

void transfer(int balance, int amount) {
    Transaction t;
    if (amount > balance) throw std::runtime_error("not enough money");
    std::cout << "move " << amount << "\n";
    t.commit();  // tới được đây nghĩa là mọi việc đã xong
}

int main() {
    for (int amount : {30, 500}) {
        try { transfer(100, amount); }
        catch (const std::exception& e) { std::cout << "error: " << e.what() << "\n"; }
    }
}
```
```output
begin
move 30
begin
rollback
error: not enough money
```

Lần thứ hai: `throw` làm hàm `transfer` bị bỏ dở (exception), destructor của `t` chạy (stack unwinding), thấy chưa `commit` nên hoàn tác (RAII), số dư như chưa từng đụng tới (mức mạnh). Hàm `transfer` không có dòng nào viết cho trường hợp lỗi.

## 7. Câu hỏi phỏng vấn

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

## 8. Trước khi vào phòng phỏng vấn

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
