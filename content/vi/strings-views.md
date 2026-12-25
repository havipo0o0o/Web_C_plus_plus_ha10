# string, string_view và span
@hook `std::string` sở hữu ký tự của nó. `string_view` và `span` chỉ nhìn vào dữ liệu của người khác, nên rất rẻ, và rất dễ trỏ vào thứ đã bị hủy.

## 1. Định nghĩa và cách hoạt động

- **`std::string`**: chuỗi ký tự co giãn được, tự quản lý bộ nhớ, luôn có `\0` ở cuối.
- **`std::string_view`** (C++17): một con trỏ và một độ dài, nhìn vào chuỗi có sẵn, chỉ đọc.
- **`std::span<T>`** (C++20): cùng ý tưởng cho mảng bất kỳ, và có thể sửa phần tử nếu `T` không `const`.

### Bên dưới: SSO

```diagram string-sso
1. Chuỗi ngắn nằm **ngay trong object**, không cần heap. Đây là *small string optimization* (SSO).
2. Chuỗi dài hơn ngưỡng phải cấp phát heap. Object chỉ còn giữ con trỏ, độ dài và capacity.
3. `string_view` trỏ thẳng vào các ký tự đó. Copy nó chỉ là copy 16 byte.
```

Trên thư viện của GCC, `sizeof(std::string)` là 32 và chuỗi tối đa **15 ký tự** nằm trong object. Thư viện của Clang là 24 byte và 22 ký tự. Chuẩn C++ không quy định các con số này.

```cpp run varies
#include <iostream>
#include <string>
#include <string_view>

int main() {
    std::string a = "short";
    std::string b(26, 'x');
    std::cout << sizeof a << " " << a.capacity() << "\n";
    std::cout << sizeof b << " " << b.capacity() << "\n";
    std::cout << sizeof(std::string_view) << "\n";
}
```
```output
32 15
32 26
16
```

### Bên dưới: vì sao string_view rẻ

`substr` của `std::string` tạo một chuỗi mới: copy ký tự và có thể cấp phát. `substr` của `string_view` chỉ đổi con trỏ và độ dài, nên là O(1).

Trên Linux x86-64, `string_view` truyền theo giá trị nằm gọn trong hai thanh ghi. Vì vậy hãy viết `void f(std::string_view s)`, không cần `const&`.

## 2. Cách dùng và lưu ý

| Hàm của bạn | Tham số nên dùng |
|---|---|
| chỉ đọc chuỗi trong lúc chạy | `std::string_view` |
| cần giữ lại một bản | `std::string` theo giá trị, rồi `std::move` vào thành viên |
| cần gọi API C đòi `\0` | `const std::string&` |
| đọc một dãy số bất kỳ | `std::span<const int>` |

```cpp good run
#include <iostream>
#include <span>
#include <vector>

int sum(std::span<const int> a) {
    int s = 0;
    for (int x : a) s += x;
    return s;
}

int main() {
    int raw[] = {1, 2, 3};
    std::vector<int> v{4, 5, 6, 7};
    std::cout << sum(raw) << " " << sum(v) << " " << sum(std::span(v).first(2)) << "\n";
}
```
```output
6 22 9
```

### Lỗi 1: string_view trỏ vào chuỗi tạm

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <string>
#include <string_view>

std::string makeName() { return "a name long enough to live on the heap"; }

int main() {
    std::string_view v = makeName();   // string tạm chết ở dấu ;
    std::cout << v << "\n";
}
```

Tương tự với `string_view` làm thành viên của class: chuỗi gốc phải sống lâu hơn object. Muốn giữ lại thì lưu `std::string`.

### Lỗi 2: tưởng `data()` của view có `\0`

`std::string_view("hello world").substr(0, 5).data()` vẫn trỏ vào `hello world`. Đưa nó cho `printf("%s")` hay `atoi` sẽ đọc quá phần của view. Cần `\0` thì tạo `std::string(v)`; cần đổi ra số thì dùng `std::from_chars`.

### Lỗi 3: con trỏ và view hỏng khi string thay đổi

Mọi thao tác làm `string` cấp phát lại, như `append`, `+=`, đều làm hỏng `c_str()`, iterator và `string_view` đã lấy trước đó. Quy tắc giống hệt `vector`.

### Lỗi 4: nối chuỗi trong vòng lặp

`s = s + x;` tạo chuỗi mới mỗi vòng, tổng cộng O(n²). `s += x;` nối vào cuối, O(1) khấu hao cho mỗi ký tự. Biết độ dài thì gọi `reserve` trước.

## 3. So sánh

| | `const char*` | `std::string` | `std::string_view` |
|---|---|---|---|
| Sở hữu bộ nhớ | không | có | không |
| Biết độ dài | không, phải đếm O(n) | có, O(1) | có, O(1) |
| Có `\0` ở cuối | quy ước là có | luôn có | không chắc |
| Copy | rẻ | có thể cấp phát | rẻ |
| Rủi ro | dangling, tràn | ít nhất | dangling |

**Quy tắc chọn:** lưu trữ dùng `string`, tham số chỉ đọc dùng `string_view`, và đừng trả về `string_view` trừ khi chắc chắn dữ liệu gốc còn sống.

## 4. Câu hỏi phỏng vấn

### [sv-string-cstr] [fresher] std::string khác const char* thế nào?
@short
`std::string` là một class sở hữu bộ nhớ, tự cấp phát, tự giải phóng và biết độ dài. `const char*` chỉ là con trỏ tới ký tự, kết thúc bằng `\0`, muốn biết độ dài phải đếm. So sánh `==` trên `string` là so nội dung, còn trên `const char*` là so địa chỉ.
@detail
Từ `string` sang C: `s.c_str()`. Con trỏ này chỉ dùng được khi `s` còn sống và chưa bị thay đổi.

Từ `const char*` sang `string`: tự chuyển, nhưng truyền `nullptr` vào là UB.
@follow Chuỗi "abc" trong code nằm ở đâu? :: Ở vùng chỉ đọc, thường là `.rodata`, và sống suốt chương trình. Kiểu của nó là `const char[4]`. Ghi vào đó là UB.
@trap So sánh hai `const char*` bằng `==` rồi tưởng là so nội dung.
@key
- string sở hữu và tự giải phóng bộ nhớ
- string biết độ dài, const char* phải đếm
- == của const char* so địa chỉ
- c_str() để lấy chuỗi C

### [sv-param] [fresher] Nên truyền chuỗi vào hàm bằng kiểu nào?
@short
Nếu hàm chỉ đọc, em dùng `std::string_view` theo giá trị, vì nó nhận được cả `string` lẫn chuỗi C mà không copy. Trước C++17 thì dùng `const std::string&`. Nếu hàm cần giữ lại chuỗi, em nhận `std::string` theo giá trị rồi move vào thành viên.
@detail
Với `const std::string&`, gọi `f("một chuỗi rất dài ...")` phải tạo một `string` tạm, có thể cấp phát heap. `string_view` thì không.
@follow Khi nào không nên dùng string_view? :: Khi bên trong phải gọi API C cần `\0`, hoặc khi cần lưu lại lâu dài. Lúc đó đằng nào cũng phải tạo string.
@trap Truyền `std::string` theo giá trị cho hàm chỉ đọc.
@key
- string_view cho tham số chỉ đọc
- không copy, nhận cả string lẫn chuỗi C
- nhận theo giá trị rồi move khi cần giữ lại

### [sv-sso] [junior] Small string optimization là gì?
@short
Là kỹ thuật lưu chuỗi ngắn ngay trong object `std::string` thay vì cấp phát trên heap. Nhờ vậy chuỗi ngắn tạo và hủy rất nhanh và thân thiện với cache. Với GCC, ngưỡng là 15 ký tự. Đây là lựa chọn của thư viện, không phải quy định của chuẩn.
@detail
Object có một vùng dùng chung: khi ngắn thì chứa ký tự, khi dài thì chứa capacity.

Hệ quả: move một chuỗi ngắn **không** rẻ hơn copy, vì vẫn phải chép các byte trong object. Move chuỗi dài chỉ đổi con trỏ.
@follow Sau khi move một string ngắn, con trỏ c_str() cũ còn đúng không? :: Không nên dùng nữa. Các ký tự nằm trong object cũ, còn object mới có bản riêng ở địa chỉ khác. Đây cũng là lý do swap hai string làm hỏng con trỏ và iterator.
@trap Nói "std::string luôn nằm trên heap" hoặc "luôn nằm trên stack".
@key
- chuỗi ngắn lưu trong object, không cấp phát
- nhanh hơn, tốt cho cache
- ngưỡng tùy thư viện (GCC 15)
- move chuỗi ngắn vẫn phải chép byte

### [sv-dangling] [junior] string_view nguy hiểm ở chỗ nào?
@short
`string_view` không sở hữu dữ liệu, nên nó không giữ cho chuỗi gốc sống. Nếu chuỗi gốc bị hủy hoặc cấp phát lại, view trở thành dangling và đọc nó là UB. Lỗi hay gặp nhất là gán view từ một hàm trả về `string` tạm.
@detail
An toàn: dùng làm tham số hàm, vì đối số còn sống tới khi hàm trả về.

Đáng ngờ: trả về view, lưu view vào thành viên, đưa view sang thread khác.

View tới chuỗi viết thẳng trong code thì luôn an toàn, vì chuỗi đó sống suốt chương trình.
@follow Compiler có bắt được không? :: Một phần. Clang có cảnh báo cho vài trường hợp gán từ tạm. AddressSanitizer bắt được lúc chạy nếu vùng nhớ đã giải phóng. Không nên dựa hoàn toàn vào chúng.
@trap Nói "string_view là bản nhanh hơn của string, cứ thay hết".
@key
- không sở hữu dữ liệu
- chuỗi gốc hủy hoặc đổi thì view dangling
- không gán từ string tạm
- dùng làm tham số thì an toàn

### [sv-null] [middle] Vì sao không được đưa string_view::data() cho hàm C?
@short
Vì hàm C đọc tới khi gặp `\0`, còn `string_view` chỉ có con trỏ và độ dài, không đảm bảo có `\0` ở vị trí cuối. Ví dụ view là 5 ký tự đầu của chuỗi dài hơn thì hàm C sẽ đọc luôn phần sau, hoặc đọc ra ngoài mảng. Em sẽ tạo một `std::string` rồi dùng `c_str()`.
@detail
Với `printf` có thể dùng `%.*s` kèm độ dài: `printf("%.*s", int(v.size()), v.data());`.

Đổi ra số thì dùng `std::from_chars(v.data(), v.data() + v.size(), out)`: không cần `\0`, không cấp phát, không phụ thuộc locale.
@follow Vì sao string_view không có hàm c_str()? :: Để không ai hiểu nhầm. Có `c_str()` nghĩa là hứa có `\0`, mà view không hứa được điều đó.
@trap Nói "data() và c_str() như nhau". Chỉ đúng với `std::string` từ C++11.
@key
- view không đảm bảo có \0
- hàm C đọc quá phần của view
- tạo std::string rồi c_str(), hoặc from_chars

### [sv-span] [middle] std::span là gì? Dùng khi nào?
@short
`std::span` là cặp con trỏ và độ dài trỏ vào một dãy liền khối, như mảng C, `std::array` hay `vector`. Nó thay cho cặp tham số con trỏ và kích thước, nên khó truyền nhầm độ dài. `span<const T>` là chỉ đọc. Giống `string_view`, nó không sở hữu dữ liệu.
@detail
Có hai dạng: độ dài lúc chạy (`span<int>`) và độ dài cố định (`span<int, 3>`), dạng sau chỉ cần lưu con trỏ.

`first(n)`, `last(n)`, `subspan(pos, n)` cắt lát mà không copy.

`operator[]` của span không kiểm tra biên. `at()` chỉ có từ C++26.
@follow span<const int> khác const span<int> thế nào? :: Cái đầu không cho sửa phần tử. Cái sau chỉ không cho đổi span trỏ sang chỗ khác, phần tử vẫn sửa được. Giống khác biệt giữa `const int*` và `int* const`.
@trap Nói "span là một container".
@key
- con trỏ và độ dài trên dãy liền khối
- không sở hữu
- thay cho cặp con trỏ và kích thước
- span<const T> để chỉ đọc

### [sv-concat] [middle] Nối nhiều chuỗi sao cho hiệu quả?
@short
Dùng `+=` hoặc `append` vào một chuỗi, và `reserve` trước nếu ước lượng được độ dài. Tránh `s = s + x` trong vòng lặp vì mỗi lần tạo chuỗi mới và copy lại từ đầu, tổng là O(n²). Từ C++20 có `std::format` khi cần định dạng.
@detail
`a + b + c + d` trên một dòng thì không tệ như người ta nghĩ: kết quả tạm là rvalue nên các phép cộng sau nối thẳng vào nó.

`ostringstream` tiện nhưng thường chậm hơn `append`, vì phải qua lớp stream và locale.
@follow Vì sao `+=` là O(1) khấu hao? :: Vì capacity tăng theo cấp số nhân, giống vector. Tổng số byte phải copy khi cấp phát lại tỷ lệ với độ dài cuối cùng.
@trap Nói "dùng + hay += như nhau".
@key
- += hoặc append
- reserve khi biết độ dài
- s = s + x trong vòng lặp là O(n²)

### [sv-lookup] [senior] Tra `unordered_map<string, V>` bằng string_view có vấn đề gì?
@short
Mặc định `find` nhận đúng kiểu khóa, nên phải tạo `std::string` từ view, có thể cấp phát mỗi lần tra. Cách giải là *heterogeneous lookup*: với `map` dùng comparator `std::less<>`, với `unordered_map` từ C++20 cung cấp hàm băm và phép so sánh có khai báo `is_transparent`.
@detail
```cpp good run
#include <iostream>
#include <string>
#include <string_view>
#include <unordered_map>

struct StringHash {
    using is_transparent = void;
    std::size_t operator()(std::string_view s) const {
        return std::hash<std::string_view>{}(s);
    }
};

int main() {
    std::unordered_map<std::string, int, StringHash, std::equal_to<>> port{{"http", 80}};
    std::string_view line = "http://example";
    auto it = port.find(line.substr(0, 4));   // không tạo string
    std::cout << it->second << "\n";
}
```
```output
80
```

Chuẩn đảm bảo `hash<string>` và `hash<string_view>` cho cùng kết quả trên cùng nội dung.
@follow Vì sao thư viện không bật sẵn? :: Vì có thể đổi hành vi code cũ và không phải kiểu nào cũng băm nhất quán với khóa. Người viết phải chủ động cam kết điều đó.
@trap Dùng `unordered_map<string_view, V>` để "nhanh hơn" mà quên ai giữ các chuỗi gốc.
@key
- find mặc định phải tạo string tạm
- heterogeneous lookup
- is_transparent, std::less<> hoặc hash trong suốt

### [sv-cow] [senior] Vì sao std::string hiện đại không còn dùng copy-on-write?
@short
Copy-on-write cho nhiều string dùng chung một vùng nhớ cho tới khi có ai sửa. Từ C++11 chuẩn cấm nó một cách gián tiếp, vì `operator[]` không được làm hỏng iterator hay tham chiếu đã có. Ngoài ra với đa luồng, bộ đếm tham chiếu phải là atomic, nên chi phí thường lớn hơn lợi ích. SSO và move đã giải quyết phần lớn nhu cầu.
@detail
Trong COW, gọi `s[0]` trên chuỗi không const phải tách bản riêng trước, vì người gọi có thể ghi. Việc tách đó làm hỏng con trỏ cũ.

GCC đổi sang cách mới từ bản 5, nên có hai ABI. Lỗi link nhắc tới `std::__cxx11::basic_string` thường do trộn thư viện build với hai ABI khác nhau.
@follow Cần chia sẻ một chuỗi lớn chỉ đọc cho nhiều nơi thì làm sao? :: Dùng `std::shared_ptr<const std::string>`. Ý định rõ ràng và chi phí bộ đếm chỉ trả ở nơi cần.
@trap Nói "copy string là rẻ vì có copy-on-write".
@key
- COW chia sẻ vùng nhớ tới khi ghi
- C++11 cấm gián tiếp do quy tắc invalidation
- bộ đếm atomic tốn kém khi đa luồng
- SSO và move thay thế

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. `string` sở hữu, `string_view` và `span` chỉ mượn.
2. Chuỗi ngắn nằm trong object nhờ SSO.
3. Không gán `string_view` từ một `string` tạm.
4. `string_view` không đảm bảo có `\0`.
5. Nối trong vòng lặp dùng `+=`, không dùng `s = s + x`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| non-owning | non-ÂU-ninh | string_view is a non-owning view. |
| null-terminated | nâl TƠ-mi-nây-tịd | A string_view may not be null-terminated. |
| dangling | ĐENG-gling | The view dangles once the string is destroyed. |
| contiguous | cờn-TI-ghiu-ợs | A span refers to contiguous memory. |
| to outlive | ao-LAIV | The string must outlive the view. |

**Đọc thêm:** [std::string_view](https://en.cppreference.com/w/cpp/string/basic_string_view) · [std::span](https://en.cppreference.com/w/cpp/container/span) · [std::from_chars](https://en.cppreference.com/w/cpp/utility/from_chars)
