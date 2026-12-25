# Lỗi bộ nhớ và cách dò
@hook "Chạy đúng" không có nghĩa là không có lỗi bộ nhớ. Interviewer hay hỏi bạn từng gặp lỗi bộ nhớ nào và tìm ra nó bằng cách gì, nên bài này tập trung vào cả hai.

## Tổng quan

Nhiều ngôn ngữ có bộ dọn rác và tự kiểm tra chỉ số mảng. C++ thì không: bạn được toàn quyền với bộ nhớ, đổi lại bạn cũng chịu trách nhiệm hoàn toàn. Điều khó chịu nhất là lỗi thường **không lộ ra ngay tại chỗ sai**. Chương trình ghi lố một byte bây giờ, rồi hai phút sau crash ở một hàm chẳng liên quan.

Năm lỗi dưới đây chiếm gần hết các trường hợp. Hình này cho thấy cả nhóm:

```diagram memory-bugs
1. `p` nằm trên stack, trỏ tới một `int` trên heap.
2. `q` là bản sao của con trỏ. Vẫn chỉ có một object.
3. `delete p` rồi gán null chỉ cứu được `p`. `q` vẫn giữ địa chỉ cũ và **bị treo**. `delete q` lúc này là double free.
4. Trường hợp khác: mất con trỏ cuối cùng khi chưa `delete`. Vùng nhớ bị **leak**.
5. Ghi vào `a[4]` của mảng 4 phần tử: hỏng dữ liệu bên cạnh, hoặc hỏng thông tin của allocator.
```

```map
Rò rỉ bộ nhớ :: Xin mà không bao giờ trả.
Con trỏ treo :: Dùng thứ đã bị hủy.
Double free :: Trả cùng một thứ hai lần.
Tràn mảng :: Đọc hoặc ghi ra ngoài phạm vi.
Biến chưa khởi tạo :: Dùng một giá trị chưa ai gán.
Công cụ dò lỗi :: Để máy tìm thay vì đoán.
```

Với mỗi lỗi, hãy nắm ba điều: nó **là gì**, vì sao nó hay **trốn được**, và viết thế nào để nó **không xảy ra được**.

## 1. Rò rỉ bộ nhớ

### Là gì

**Memory leak**: xin bộ nhớ trên heap rồi không bao giờ trả, và không còn con trỏ nào tới nó để mà trả. Vùng nhớ đó bị chiếm tới khi chương trình kết thúc.

Chương trình chạy một giây thì không ai để ý. Dịch vụ chạy cả tháng thì RAM tăng dần tới khi bị hệ điều hành tắt.

### Cách dùng

Nguyên nhân phổ biến nhất là **đường thoát sớm**: `return` hoặc exception nhảy qua dòng `delete`.

```cpp bad run asan expect=LeakSanitizer
#include <cstdio>

bool process(int n) {
    char* line = new char[100];
    std::snprintf(line, 100, "job %d", n);
    if (n < 0) return false;        // quên delete[]
    std::puts(line);
    delete[] line;
    return true;
}

int main() {
    for (int n = -3; n <= 3; ++n) process(n);
}
```

Báo cáo sẽ ghi 300 byte bị mất trong 3 lần cấp phát, đúng ba số âm. Bản sửa không phải là thêm `delete[]` vào từng nhánh, mà là giao việc dọn cho một object:

```cpp good run
#include <cstdio>
#include <string>

bool process(int n) {
    std::string line = "job " + std::to_string(n);      // tự dọn ở mọi đường thoát
    if (n < 0) return false;
    std::puts(line.c_str());
    return true;
}

int main() {
    for (int n = -1; n <= 1; ++n) process(n);
}
```
```output
job 0
job 1
```

### Bên dưới

Khi chương trình thoát, hệ điều hành thu lại **mọi** bộ nhớ của tiến trình. Vì vậy leak không làm hỏng máy, nó chỉ hại chương trình chạy lâu.

Công cụ dò leak làm việc lúc chương trình kết thúc: quét stack, thanh ghi, biến toàn cục và heap để tìm con trỏ. Khối nào không còn con trỏ nào trỏ tới thì báo là leak.

### Lỗi hay gặp

**Leak mà vẫn còn con trỏ.** Cache chỉ thêm không xóa, hàng đợi không ai lấy ra, danh sách callback không bao giờ gỡ. Mọi thứ vẫn còn được trỏ tới nên công cụ **không báo gì**, nhưng RAM vẫn tăng. Phải theo dõi RAM theo thời gian, rồi dùng heap profiler để xem chỗ nào giữ nhiều nhất.

**Vòng `shared_ptr`.** Hai object giữ nhau thì bộ đếm không về 0. Xem bài [Smart pointer](#/vi/l/smart-pointers).

## 2. Con trỏ treo

### Là gì

**Dangling pointer**: con trỏ (hoặc tham chiếu, iterator, `string_view`) vẫn giữ địa chỉ của một object **đã hết đời**. Giữ thì chưa sao, **dùng** nó mới là lỗi. Tên lỗi tùy vùng nhớ:

- Trên heap: *use-after-free*.
- Trên stack: *use-after-return* hoặc *use-after-scope*.

### Cách dùng

```cpp bad run asan expect=heap-use-after-free
#include <iostream>
#include <string>

int main() {
    std::string* p = new std::string("a string long enough for the heap");
    std::string* q = p;             // hai con trỏ, một object
    delete p;
    p = nullptr;                    // chỉ cứu được p, q vẫn treo
    std::cout << q->size() << "\n";
}
```

Đây là câu trả lời cho câu hỏi "gán `nullptr` sau `delete` có đủ an toàn không?". Không đủ: nó chỉ sửa đúng **một** biến, các bản sao của con trỏ không hề biết.

### Bên dưới

Vì sao lỗi này hay "chạy đúng"? Vùng vừa trả lại thường vẫn thuộc về tiến trình, các byte cũ còn nguyên. Đọc ngay thì vẫn ra số cũ. Tới khi vùng đó được phát cho object khác thì bạn đọc phải dữ liệu của người khác, hoặc tệ hơn là **ghi đè** lên nó.

**Segmentation fault** chỉ xảy ra khi chạm vào trang nhớ mà tiến trình không có quyền. Phần lớn lỗi bộ nhớ không chạm tới đó, nên không crash.

### Lỗi hay gặp

Con trỏ treo không chỉ đến từ `delete`:

- **Vector dời chỗ.** Giữ `&v[0]` rồi `push_back`: vector cấp phát lại, địa chỉ cũ hỏng.
- **Object tạm.** `std::string_view s = name + "!";` chuỗi tạm bị hủy ở cuối dòng.
- **Lambda bắt tham chiếu** `[&]` rồi chạy sau khi hàm đã xong.
- **Trả về tham chiếu tới biến cục bộ.**

Cách tránh chung: ai giữ con trỏ thì phải chắc chắn object sống lâu hơn mình. Không chắc thì giữ bản copy, hoặc dùng `shared_ptr` và `weak_ptr`.

## 3. Double free

### Là gì

Trả cùng một vùng nhớ **hai lần**. Lần thứ hai làm hỏng sổ sách của allocator, vì vùng đó có thể đã được phát cho người khác.

### Cách dùng

Trong thực tế, ít ai viết `delete p; delete p;`. Nó thường đến từ **copy ngầm** một class tự quản lý bộ nhớ:

```cpp bad run asan expect=double-free
struct Buffer {
    int* data = new int[4];
    ~Buffer() { delete[] data; }        // có destructor nhưng quên copy constructor
};

int main() {
    Buffer a;
    Buffer b = a;                       // chép con trỏ: cả hai cùng sở hữu một mảng
}                                       // b xóa, rồi a xóa lần nữa
```

Compiler tự sinh hàm copy chép từng thành viên, trong đó có con trỏ. Cách sửa gọn nhất là đổi `int* data` thành `std::vector<int>` và bỏ destructor. Xem bài [Rule of 3/5/0](#/vi/l/copy-rule-of-five).

### Bên dưới

Bình thường, allocator của Linux có kiểm tra sơ bộ và dừng chương trình với dòng `free(): double free detected`. Nhưng kiểm tra đó không bắt được hết. Nếu giữa hai lần `free` có người xin lại đúng vùng đó, lần `free` thứ hai sẽ hủy dữ liệu của người vô tội.

### Lỗi hay gặp

**Crash bên trong `malloc` hoặc `free`.** Đừng nghi ngờ thư viện. Dấu hiệu này gần như luôn có nghĩa: ai đó đã ghi tràn hoặc free hai lần **từ trước**, giờ allocator mới vấp phải.

**Gán `nullptr` sau `delete` để tránh double free.** Có tác dụng vì `delete nullptr` không làm gì, nhưng nó che mất câu hỏi thật: vì sao có hai nơi cùng nghĩ mình phải xóa?

## 4. Tràn mảng

### Là gì

**Buffer overflow**: đọc hoặc ghi ra ngoài phạm vi của mảng, dù chỉ một phần tử. Đọc thì lấy phải rác hoặc lộ dữ liệu. Ghi thì phá thứ nằm bên cạnh.

### Cách dùng

```cpp bad run asan expect=heap-buffer-overflow
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int sum = 0;
    for (std::size_t i = 0; i <= v.size(); ++i)     // phải là <
        sum += v[i];                                // v[3] không tồn tại
    std::cout << sum << "\n";
}
```

`std::vector` **không** kiểm tra chỉ số khi dùng `[]`, vì muốn nhanh như mảng thường. Dùng `v.at(i)` thì có kiểm tra và ném `std::out_of_range`. Tốt hơn nữa là vòng `for (int x : v)`, không còn chỉ số để sai.

### Bên dưới

Ghi lệch vài byte có khi rơi vào phần đệm cuối khối, không ai thấy gì. Lệch xa hơn thì đè lên header của khối kế tiếp trên heap, hoặc lên địa chỉ trả về trên stack. Trường hợp sau là cách tấn công kinh điển: kẻ xấu gửi dữ liệu quá dài để ghi đè địa chỉ trả về, khiến chương trình nhảy tới code của họ.

### Lỗi hay gặp

- Vòng lặp dùng `<=` thay vì `<`.
- `v[v.size() - 1]` khi vector rỗng.
- Các hàm C không biết kích thước đích: `strcpy`, `sprintf`, `gets`.
- Tin vào con số lấy từ file hoặc từ mạng mà không kiểm tra.

## 5. Biến chưa khởi tạo

### Là gì

Đọc một biến mà chưa ai gán giá trị. Bạn nhận được những bit còn sót lại từ người dùng trước. Đây là UB, không chỉ là "một số ngẫu nhiên".

### Cách dùng

```cpp bad
struct Config { int retries; bool verbose; };

int total;                  // biến toàn cục: tự bằng 0, an toàn
void f() {
    int count;              // biến cục bộ: rác
    Config c;               // cả hai thành viên đều rác
    if (c.verbose) ++count; // UB
}
```

Cách tránh là luôn khởi tạo **ngay lúc khai báo**:

```cpp good run
#include <iostream>

struct Config { int retries = 3; bool verbose = false; };   // giá trị mặc định ngay trong struct

int main() {
    int count = 0;
    Config c;
    int zeros[4] = {};      // cả mảng bằng 0
    std::cout << count << " " << c.retries << " " << c.verbose << " " << zeros[3] << "\n";
}
```
```output
0 3 0 0
```

### Bên dưới

Đây là thủ phạm số một của câu "bản debug chạy đúng, bản release chạy sai". Ở bản debug, biến nằm trên stack, nơi thường còn số 0 từ trước. Ở bản release, biến nằm trong thanh ghi, chứa bất cứ gì của phép tính trước đó. Compiler còn được quyền giả định bạn không bao giờ đọc nó, rồi xóa luôn một nhánh `if`.

### Lỗi hay gặp

**Trông chờ AddressSanitizer bắt lỗi này.** Nó không bắt. Cần MemorySanitizer (chỉ có trên Clang) hoặc Valgrind. Bật `-Wall` cùng `-O2`, vì cảnh báo này cần bước phân tích của trình tối ưu.

**Class quên khởi tạo một thành viên trong constructor.** Viết giá trị mặc định ngay tại chỗ khai báo thành viên là hết quên.

## 6. Công cụ dò lỗi

### Là gì

Chương trình hoặc cờ biên dịch theo dõi từng lần đọc ghi bộ nhớ, và báo **ngay tại chỗ sai** thay vì đợi tới lúc crash. Đừng dò lỗi bộ nhớ bằng cách đọc code và đoán.

### Cách dùng

Biên dịch với `g++ -g -O1 -fsanitize=address,undefined main.cpp` rồi chạy như bình thường. Khi có lỗi, đọc báo cáo theo thứ tự:

```text
ERROR: AddressSanitizer: heap-use-after-free on address 0x...      // 1. loại lỗi
READ of size 8 at 0x... thread T0                                  // 2. đọc hay ghi, và chỗ truy cập sai
    #0 main main.cpp:9
freed by thread T0 here:                                           // 3. ai đã trả
    #1 main main.cpp:7
previously allocated by thread T0 here:                            // 4. ai đã xin
    #1 main main.cpp:5
```

Bốn dòng đó kể trọn câu chuyện: xin ở dòng 5, trả ở dòng 7, dùng sai ở dòng 9.

### Bên dưới

```diagram asan-redzone
1. Chạy bình thường: `a[4]` rơi đúng vào khối bên cạnh. Dữ liệu của `b` hỏng mà không ai biết.
2. Chạy với AddressSanitizer: quanh mỗi khối có vùng cấm. Đi lố một ô là bị báo ngay, kèm số dòng.
3. Khối đã `free` cũng bị đánh dấu cấm và giữ lại một thời gian, nên dùng lại là bị bắt.
```

AddressSanitizer làm ba việc:

1. Compiler chèn một phép kiểm tra trước **mỗi** lần đọc ghi. Cứ 8 byte bộ nhớ có 1 byte phụ (*shadow*) ghi "được dùng" hay "cấm".
2. Quanh mỗi khối và mỗi mảng có một **vùng cấm**, nên đi lố một byte là đụng ngay.
3. Vùng vừa `free` bị giữ lại một thời gian thay vì phát tiếp, nên dùng lại là bị bắt.

Đổi lại, chương trình chậm khoảng 2 lần và tốn 2 tới 3 lần RAM. Đủ nhẹ để chạy mọi test.

### Khi nào dùng

| Công cụ | Bắt được | Không bắt được | Chậm khoảng |
|---|---|---|---|
| AddressSanitizer | tràn mảng, use-after-free, double free, leak | biến chưa khởi tạo, race | 2 lần |
| UBSan | tràn số có dấu, dịch bit sai, lệch căn lề, null | lỗi heap | nhỏ |
| ThreadSanitizer | data race | lỗi bộ nhớ | 5 tới 15 lần |
| MemorySanitizer (Clang) | đọc giá trị chưa khởi tạo | tràn mảng | 3 lần |
| Valgrind Memcheck | hầu hết lỗi heap, chưa khởi tạo, không cần biên dịch lại | tràn mảng trên stack | 10 tới 50 lần |

ASan đi chung với UBSan được, nhưng không đi chung với TSan. Vì vậy hệ thống kiểm thử tự động thường có hai bản build.

### Lỗi hay gặp

**"Chạy ASan không báo gì, vậy là hết lỗi."** Nó chỉ thấy những dòng code thật sự được chạy. Test không đi qua nhánh nào thì lỗi ở nhánh đó vẫn còn.

**Bật sanitizer trên bản giao cho khách.** Nó dành cho kiểm thử: chậm, tốn RAM, và không phải lớp bảo vệ an ninh.

## 7. Kết hợp và so sánh

**Từ triệu chứng đoán ra lỗi:**

| Triệu chứng | Nghĩ tới trước |
|---|---|
| Crash trong `malloc` hoặc `free` | đã ghi tràn hoặc free hai lần từ trước |
| Debug đúng, release sai | biến chưa khởi tạo, UB |
| Giá trị tự đổi | tràn mảng bên cạnh, con trỏ treo, hoặc race |
| RAM tăng đều | leak, hoặc cache không giới hạn |
| Lúc bị lúc không | con trỏ treo, race |

**Khi chương trình segfault, làm từng bước:**

1. **Tái hiện** được, càng nhỏ càng tốt.
2. Build với `-g -fsanitize=address,undefined` rồi chạy lại. Phần lớn trường hợp dừng ở đây.
3. Không build lại được thì mở core dump bằng `gdb app core`, gõ `bt` để xem chồng lời gọi, rồi xem biến ở từng frame.
4. Tìm **nơi gây ra**, không chỉ nơi crash. Con trỏ null ở hàm này thường do một hàm khác trả về.
5. Sửa xong thì thêm một test, để lỗi không quay lại.

**Làm cho lỗi không viết ra được.** Đây là câu trả lời ăn điểm nhất cho "làm sao để cả nhóm ít lỗi bộ nhớ hơn?":

| Lỗi | Thói quen chặn được |
|---|---|
| Rò rỉ, double free | không viết `new` và `delete` trần; dùng `vector`, `string`, `unique_ptr` |
| Con trỏ treo | trả về theo giá trị; rõ ai sở hữu; `weak_ptr` khi cần nhìn từ xa |
| Tràn mảng | vòng `for` theo phần tử, `std::span`, `at()` với dữ liệu bên ngoài |
| Chưa khởi tạo | khởi tạo ngay lúc khai báo, giá trị mặc định trong class |
| Tất cả | chạy test với ASan và UBSan cho mỗi lần sửa code |

## 8. Câu hỏi phỏng vấn

### [mb-kinds] [fresher] Kể các lỗi bộ nhớ thường gặp trong C++.
@short
Có năm loại hay gặp: leak là cấp phát mà không trả; dangling pointer là dùng vùng đã trả; double free là trả hai lần; tràn mảng là đọc ghi ra ngoài phạm vi; và đọc biến chưa khởi tạo. Em tránh bằng vector, string và smart pointer, và dò bằng AddressSanitizer.
@detail
Nên kèm mỗi loại một ví dụ một câu. Leak: `return` sớm trước `delete`. Dangling: giữ con trỏ tới phần tử vector rồi `push_back`.
@follow Loại nào nguy hiểm nhất? :: Ghi ra ngoài phạm vi và use-after-free, vì có thể bị khai thác để chạy code của kẻ tấn công. Leak thường chỉ làm chậm hoặc hết RAM.
@trap Chỉ kể được mỗi leak.
@key
- leak, dangling, double free
- tràn mảng, chưa khởi tạo
- phòng bằng container và smart pointer

### [mb-leak-dangling] [fresher] Memory leak và dangling pointer khác nhau thế nào?
@short
Chúng ngược nhau. Leak là vùng nhớ còn nhưng không còn con trỏ nào tới, nên không trả được. Dangling là con trỏ còn nhưng vùng nhớ đã được trả. Leak làm tốn RAM dần, còn dùng dangling pointer là hành vi không xác định, có thể crash hoặc hỏng dữ liệu.
@detail
Leak không phải UB. Chương trình vẫn đúng, chỉ tốn tài nguyên.
@follow Khi chương trình kết thúc thì leak có sao không? :: Hệ điều hành lấy lại toàn bộ RAM. Nhưng destructor không chạy, nên file chưa ghi hết hoặc kết nối có thể không đóng đúng.
@trap Nói leak cũng làm crash ngay.
@key
- có vùng nhớ, mất con trỏ
- có con trỏ, mất vùng nhớ
- leak không phải UB

### [mb-null-after] [junior] Gán con trỏ bằng nullptr sau khi delete có đủ an toàn không?
@short
Không đủ. Nó giúp xóa lần hai không sao và đọc nhầm thì crash rõ ràng, nhưng chỉ áp dụng cho đúng biến đó. Mọi bản sao khác của con trỏ vẫn trỏ vào vùng đã trả. Cách đúng là làm rõ ai sở hữu, bằng unique_ptr, và dùng weak_ptr cho nơi chỉ quan sát.
@detail
Trong destructor, gán null còn vô ích vì object sắp biến mất.
@follow Có trường hợp nào nên làm vậy? :: Khi con trỏ là thành viên còn sống tiếp và null mang nghĩa "chưa có". Nhưng unique_ptr::reset làm cả hai việc.
@trap Trả lời "đủ, vì delete nullptr là an toàn".
@key
- chỉ cứu một biến
- bản sao vẫn treo
- làm rõ quyền sở hữu

### [mb-asan] [junior] Bạn dùng công cụ gì để tìm lỗi bộ nhớ?
@short
Đầu tiên là AddressSanitizer: thêm một cờ biên dịch, chậm khoảng hai lần, báo đúng dòng truy cập sai, dòng đã trả và dòng đã cấp phát. Em bật chung với UBSan khi chạy test. Nếu không biên dịch lại được thì dùng Valgrind. Nghi có race thì dùng ThreadSanitizer.
@detail
Lệnh hay dùng: `-fsanitize=address,undefined -g -O1 -fno-omit-frame-pointer`.

Sanitizer chỉ thấy đường code **đã chạy**, nên cần test hoặc fuzzing để chạy tới chỗ lỗi.
@follow Vì sao không bật ASan trên bản cho khách hàng? :: Chậm hơn, tốn RAM hơn và không thiết kế để tăng bảo mật. Có GWP-ASan, chỉ kiểm tra ngẫu nhiên một phần rất nhỏ các lần cấp phát, dành cho bản chạy thật.
@trap Nói "em đọc lại code là thấy".
@key
- ASan với UBSan
- Valgrind khi không biên dịch lại
- TSan cho race
- chỉ thấy code đã chạy

### [mb-segv] [middle] Chương trình bị segfault. Bạn làm từng bước thế nào?
@short
Em lấy core dump hoặc chạy lại trong gdb để xem backtrace và địa chỉ gây lỗi. Địa chỉ gần 0 là con trỏ null, địa chỉ lạ là dangling hoặc bị ghi đè. Rồi em chạy lại với AddressSanitizer, vì nơi crash thường không phải nơi sai. Sửa xong thì viết test tái hiện để khỏi lặp lại.
@detail
Vài mẫu địa chỉ hữu ích:

- `0x0`–`0xfff`: truy cập thành viên qua con trỏ null.
- Địa chỉ giống chữ ASCII, như `0x6f6c6c65...`: chuỗi đã ghi đè lên con trỏ.
- Ngay dưới vùng stack: tràn stack.
@follow Lỗi chỉ xảy ra một lần mỗi tuần trên máy khách thì sao? :: Bật core dump, giữ symbol đúng phiên bản, thêm log quanh vùng nghi ngờ, rồi chạy tải nặng với ASan hoặc TSan trong môi trường thử.
@trap Sửa bằng cách thêm `if (p != nullptr)` ở nơi crash.
@key
- core dump, gdb, backtrace
- đọc địa chỉ lỗi
- chạy lại với ASan
- viết test tái hiện

### [mb-debug-release] [middle] Bản debug chạy đúng, bản release chạy sai. Vì sao?
@short
Gần như luôn do hành vi không xác định, mà tối ưu làm lộ ra. Hay gặp nhất là biến chưa khởi tạo, tràn mảng, tràn số có dấu và race. Ngoài ra assert bị tắt ở release, nên code có tác dụng phụ trong assert không chạy. Em chạy sanitizer trên bản có tối ưu rồi mới nghĩ tới lỗi compiler.
@detail
Bản debug thường không tối ưu, biến nằm trên stack với khoảng cách rộng hơn, và một số môi trường còn điền sẵn giá trị vào bộ nhớ mới. Vì vậy lỗi bị che.

Thu hẹp bằng cách đổi mức tối ưu cho từng file, hoặc dùng `git bisect`.
@follow Tắt tối ưu để hết lỗi có được không? :: Không. Lỗi vẫn còn, chỉ là tạm thời không thấy.
@trap Đổ cho compiler có bug.
@key
- UB bị tối ưu làm lộ
- chưa khởi tạo, tràn, race
- assert có tác dụng phụ
- sanitizer trên bản có tối ưu

### [mb-growth] [senior] RAM của dịch vụ tăng đều nhưng LeakSanitizer không báo gì. Điều tra thế nào?
@short
Em nghĩ tới bộ nhớ vẫn còn được trỏ tới: cache không giới hạn, hàng đợi ứ, vòng tham chiếu shared_ptr, hoặc phân mảnh. Trước hết xem số liệu: RAM có tăng theo số request không, kích thước các container là bao nhiêu. Rồi dùng heap profiler, chụp hai thời điểm và so phần chênh lệch theo stack trace.
@detail
Công cụ: heaptrack, jemalloc với `prof`, tcmalloc, hoặc Massif của Valgrind.

Nếu heap profiler nói lượng đang dùng không đổi mà RSS vẫn tăng thì nghiêng về phân mảnh, hoặc bộ nhớ cấp ngoài allocator như `mmap`.

Biện pháp lâu dài: mọi cache phải có giới hạn, và có số đo kích thước trên bảng theo dõi.
@follow LeakSanitizer có bắt vòng shared_ptr không? :: Có, nếu không còn con trỏ nào từ ngoài vào vòng. Nhưng nó chỉ báo khi chương trình thoát, nên với dịch vụ chạy mãi phải gọi kiểm tra chủ động.
@trap Khởi động lại mỗi đêm rồi coi như xong.
@key
- bộ nhớ vẫn được trỏ tới
- so hai ảnh chụp heap
- phân mảnh nếu heap không tăng
- cache có giới hạn, có số đo

### [mb-prevent] [senior] Làm sao để cả nhóm ít tạo ra lỗi bộ nhớ hơn?
@short
Em ưu tiên thứ tự tự động hơn nhắc nhở. Một là quy ước: không new/delete trần, quyền sở hữu thể hiện bằng kiểu. Hai là CI: cảnh báo coi như lỗi, test chạy với ASan, UBSan, TSan và clang-tidy. Ba là fuzz các hàm đọc dữ liệu ngoài. Mỗi lỗi tìm được phải kèm một test.
@detail
Bật dần cho dự án cũ: chỉ áp dụng quy tắc nghiêm cho file mới và file vừa sửa, để không bị ngập cảnh báo.

Bản phát hành: `-D_GLIBCXX_ASSERTIONS`, `-fstack-protector-strong`, `-D_FORTIFY_SOURCE=3`.
@follow Có nên chuyển sang ngôn ngữ an toàn bộ nhớ không? :: Đáng cân nhắc cho phần mới, tách biệt và đọc dữ liệu không tin cậy. Với code C++ đang chạy tốt, viết lại toàn bộ thường rủi ro hơn lợi ích.
@trap Chỉ trả lời "review kỹ hơn".
@key
- kiểu dữ liệu nói rõ quyền sở hữu
- CI với sanitizer, clang-tidy
- fuzzing
- mỗi lỗi một test

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Leak: còn vùng nhớ, mất con trỏ. Dangling: còn con trỏ, mất vùng nhớ.
2. Gán null chỉ cứu một biến.
3. Nơi crash thường không phải nơi sai.
4. ASan chậm khoảng 2 lần, và chỉ thấy đường code đã chạy.
5. Chuẩn bị sẵn **một câu chuyện thật** của bạn: triệu chứng, cách tìm, nguyên nhân, cách phòng lặp lại.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| memory leak | ME-mơ-ri liik | The early return caused a memory leak. |
| use-after-free | iuz ÁP-tờ frii | AddressSanitizer reported a use-after-free. |
| double free | ĐĂ-bồ frii | Two owners led to a double free. |
| core dump | co đăm(p) | I loaded the core dump in gdb. |
| reproduce | ri-prờ-ĐIUS | First I wrote a test to reproduce the bug. |

**Đọc thêm:** [AddressSanitizer](https://github.com/google/sanitizers/wiki/AddressSanitizer) · [Valgrind Memcheck](https://valgrind.org/docs/manual/mc-manual.html) · [Sanitizers trong GCC](https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html)
