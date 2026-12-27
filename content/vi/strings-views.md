# string, string_view và span
@hook `std::string` sở hữu ký tự của nó. `string_view` và `span` chỉ nhìn vào dữ liệu của người khác, nên rất rẻ, và rất dễ trỏ vào thứ đã bị hủy.

## Tổng quan

Trong C, chuỗi chỉ là một con trỏ tới ký tự đầu tiên. Người viết phải tự nhớ ba việc: chuỗi dài bao nhiêu, ai xin bộ nhớ, ai trả. Quên một việc là tràn, rò rỉ hoặc crash. `std::string` lo cả ba.

Nhưng nhiều hàm chỉ cần **xem** chuỗi: đếm chữ, tìm một từ. Tạo hẳn một `string` mới chỉ để xem thì phí. Vì vậy C++17 thêm `string_view`, và C++20 thêm `span` cho mảng.

Với mọi chuỗi, hãy hỏi một câu: **ai là chủ của các ký tự này?**

- `string` là **chủ nhà**: có nhà riêng, sửa được, và dọn nhà khi đi.
- `string_view` chỉ cầm **tờ giấy ghi địa chỉ**: rất nhẹ, nhưng nhà bị phá thì tờ giấy thành vô dụng.

```map
std::string :: Chuỗi sở hữu bộ nhớ của mình.
Small string optimization :: Chuỗi ngắn nằm ngay trong object, không cần heap.
std::string_view :: Chỉ nhìn, không sở hữu.
std::span :: Cùng ý tưởng đó cho mảng bất kỳ.
Nối chuỗi và đổi sang số :: Những chỗ chậm hoặc sai mà không ngờ.
```

## 1. std::string

### Là gì

Class giữ một dãy ký tự liền khối, tự xin và tự trả bộ nhớ, biết độ dài của mình, và luôn có thêm một ký tự `\0` ở cuối để đưa được cho hàm C.

| | `const char*` | `std::string` |
|---|---|---|
| Là gì | một địa chỉ | object sở hữu bộ nhớ |
| Lấy độ dài | phải đếm tới `\0`, O(n) | `size()`, O(1) |
| `==` so sánh | địa chỉ | nội dung |
| Sửa, nối thêm | không | được |

### Cách dùng

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string s = "hello";
    s += " world";                                  // nối thêm vào cuối
    s[0] = 'H';
    std::cout << s << " " << s.size() << "\n";

    std::cout << s.find("wor") << " " << s.substr(6, 3) << "\n";
    if (s.find("xyz") == std::string::npos) std::cout << "not found\n";
    std::cout << (s == "Hello world") << "\n";      // so nội dung
}
```
```output
Hello world 11
6 wor
not found
1
```

### Bên dưới

Bên trong giống `vector<char>`: một con trỏ, một độ dài, một `capacity`. Hết chỗ thì xin khối lớn hơn theo cấp số nhân rồi chép sang. Vì vậy mọi quy tắc về con trỏ hỏng của `vector` cũng đúng với `string`.

### Khi nào dùng

Khi cần **giữ** chuỗi: thành viên của class, phần tử trong container, giá trị trả về của hàm.

### Lỗi hay gặp

**`if (s.find("x"))`.** `find` trả về **vị trí**. Thấy ở đầu chuỗi thì ra 0, tức `false`. Không thấy thì ra `npos`, một số rất lớn, tức `true`. Hoàn toàn ngược. Luôn so với `std::string::npos`, hoặc dùng `starts_with` (C++20), `contains` (C++23).

**Giữ kết quả của `c_str()` qua một lần sửa.** `const char* p = s.c_str(); s += "...";` có thể làm `s` chuyển sang vùng nhớ khác, và `p` thành con trỏ treo.

**Tưởng `size()` là số chữ.** `std::string` chỉ biết byte. Với UTF-8, một chữ có dấu chiếm 2 hoặc 3 byte:

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string s = "Việt";
    std::cout << s.size() << "\n";     // V, i, t mỗi chữ 1 byte, còn ệ là 3 byte
}
```
```output
6
```

Vì vậy `s[2]` không phải chữ `ệ` mà là một phần ba của nó, và cắt bằng `substr` có thể cắt đôi một chữ. So sánh, nối và tìm chuỗi con thì vẫn đúng. Cần đếm hay cắt theo chữ thì dùng thư viện Unicode như ICU.

## 2. Small string optimization

### Là gì

Phần lớn chuỗi trong chương trình rất ngắn: tên, mã, từ khóa. Mỗi chuỗi một lần xin heap thì phí. **Small string optimization** (SSO) là cách thư viện để chuỗi ngắn **ngay trong object `string`**, không đụng tới heap.

```diagram string-sso
1. Chuỗi ngắn nằm **ngay trong object**, không cần heap.
2. Chuỗi dài hơn ngưỡng phải cấp phát heap. Object chỉ còn giữ con trỏ, độ dài và capacity.
3. `string_view` trỏ thẳng vào các ký tự đó. Copy nó chỉ là copy 16 byte.
```

### Cách dùng

Không phải viết gì. Nhưng có thể kiểm tra xem ký tự nằm ở đâu:

```cpp run varies
#include <iostream>
#include <string>

bool inside(const std::string& s) {  // ký tự có nằm trong chính object không?
    auto* obj = reinterpret_cast<const char*>(&s);
    return s.data() >= obj && s.data() < obj + sizeof s;
}

int main() {
    std::string a = "short";
    std::string b = "a string that is too long to fit inside";
    std::cout << sizeof a << " " << sizeof b << "\n";
    std::cout << inside(a) << " " << inside(b) << "\n";
    std::cout << std::string().capacity() << "\n";
}
```
```output
32 32
1 0
15
```

Với thư viện của GCC: object 32 byte, chuỗi tối đa **15 ký tự** nằm bên trong. Thư viện của Clang: 24 byte và 22 ký tự. Chuẩn C++ không quy định những con số này.

### Bên dưới

Ngày xưa một số thư viện dùng cách khác, **copy-on-write**: nhiều `string` dùng chung một vùng nhớ, ai sửa thì mới chép riêng. Ngày nay không ai làm vậy nữa, vì hai lý do. C++11 đặt ra những yêu cầu mà cách đó không đáp ứng được: `s[i]` không được làm hỏng con trỏ đã lấy trước đó. Và khi có nhiều thread, bộ đếm dùng chung phải là atomic, thường đắt hơn cả việc chép một chuỗi ngắn.

### Lỗi hay gặp

**Tưởng move một `string` luôn là đổi con trỏ.** Với chuỗi ngắn, ký tự nằm trong object nên move vẫn phải chép. Con trỏ `c_str()` lấy từ object cũ cũng không còn trỏ vào nội dung mới.

**Dựa vào con số 15.** Đổi compiler là sai. Muốn tránh cấp phát thì `reserve` hoặc dùng bộ đệm riêng.

## 3. std::string_view

### Là gì

`std::string_view` (C++17) chỉ gồm **một con trỏ và một độ dài**: 16 byte. Nó nhìn vào chuỗi đã có sẵn ở đâu đó, chỉ đọc, và **không sở hữu** gì cả.

```diagram view-window
1. `s` là chủ của 11 ký tự này.
2. `v` chỉ ghi lại: bắt đầu từ chữ `w`, dài 5. Không ký tự nào được chép.
3. `s` bị hủy thì vùng chữ bị trả lại. `v` không biết điều đó và vẫn trỏ vào chỗ cũ: **dangling**.
```

### Cách dùng

```cpp run
#include <iostream>
#include <string>
#include <string_view>

int countA(std::string_view s) {  // nhận cả string lẫn chuỗi C, không chép
    int n = 0;
    for (char c : s) n += (c == 'a');
    return n;
}

int main() {
    std::string s = "banana";
    std::cout << countA(s) << " " << countA("kayak") << "\n";

    std::string_view line = "name=An";
    auto eq = line.find('=');
    std::string_view key = line.substr(0, eq);          // không tạo chuỗi mới
    std::string_view value = line.substr(eq + 1);
    std::cout << key << " -> " << value << "\n";
}
```
```output
3 2
name -> An
```

### Bên dưới

`substr` của `string` phải tạo một chuỗi mới và chép ký tự. `substr` của `string_view` chỉ đổi hai con số, nên là O(1) dù đoạn đó dài bao nhiêu.

Trên Linux x86-64, một `string_view` truyền theo giá trị nằm gọn trong hai thanh ghi. Vì vậy cứ viết `void f(std::string_view s)`, không cần `const&`.

### Khi nào dùng

| Hàm của bạn | Tham số |
|---|---|
| chỉ đọc chuỗi trong lúc chạy | `std::string_view` |
| cần giữ lại một bản | `std::string`, rồi `std::move` vào thành viên |
| phải đưa tiếp cho hàm C | `const std::string&` |

### Lỗi hay gặp

**View nhìn vào chuỗi tạm.** Lỗi hay gặp nhất:

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <string>
#include <string_view>

std::string makeName() { return "a name long enough to live on the heap"; }

int main() {
    std::string_view v = makeName();   // chuỗi tạm chết ngay ở dấu ;
    std::cout << v << "\n";
}
```

Tương tự khi để `string_view` làm thành viên của class: chuỗi gốc phải sống lâu hơn object. Không chắc thì lưu `std::string`.

**Đưa `v.data()` cho hàm C.** Hàm C đọc tới khi gặp `\0`, mà view không hứa có `\0` ở chỗ kết thúc của nó. View "hello" cắt ra từ `"hello world"` thì `printf("%s")` in luôn cả phần sau. Vì vậy `string_view` cố ý **không có** hàm `c_str()`. Cần `\0` thì tạo `std::string(v)`.

**Tra `unordered_map<string, V>` bằng view.** `find` đòi đúng kiểu khóa, nên phải tạo một `string` mỗi lần tra. Muốn tránh thì dùng *heterogeneous lookup*: với `map` khai báo bộ so sánh `std::less<>`, với `unordered_map` (C++20) tự cung cấp hàm băm và phép so sánh có dòng `using is_transparent = void;`.

## 4. std::span

### Là gì

`std::span<T>` (C++20) là cùng ý tưởng cho **mảng bất kỳ**: một con trỏ và số phần tử, nhìn vào một dãy liền khối, không sở hữu. Khác `string_view` ở chỗ nó **sửa được phần tử**, trừ khi viết `span<const T>`.

Nó thay cho cặp tham số kiểu C `(int* a, size_t n)`, nơi rất dễ truyền nhầm độ dài.

### Cách dùng

```cpp run
#include <array>
#include <iostream>
#include <span>
#include <vector>

int sum(std::span<const int> a) {              // chỉ đọc
    int s = 0;
    for (int x : a) s += x;
    return s;
}
void doubleAll(std::span<int> a) { for (int& x : a) x *= 2; }      // sửa được

int main() {
    int raw[] = {1, 2, 3};
    std::vector<int> v{4, 5, 6, 7};
    std::array<int, 2> a{10, 20};
    std::cout << sum(raw) << " " << sum(v) << " " << sum(a) << "\n";

    doubleAll(std::span(v).first(2));          // chỉ hai phần tử đầu
    std::cout << v[0] << " " << v[1] << " " << v[2] << "\n";
}
```
```output
6 22 30
8 10 6
```

Một hàm `sum` nhận được cả mảng C, `vector` và `std::array` mà không cần template.

### Khi nào dùng

Tham số của hàm làm việc trên một dãy số liền khối: bộ đệm, ảnh, tín hiệu.

### Lỗi hay gặp

**Nhầm hai chỗ đặt `const`.** `span<const int>` là không được sửa **phần tử**. `const span<int>` là không được cho span trỏ sang **chỗ khác**, còn phần tử vẫn sửa được. Giống hệt `const int*` và `int* const`.

**Giữ `span` qua một lần `push_back`.** `vector` chuyển nhà thì `span` treo, giống mọi con trỏ khác.

## 5. Nối chuỗi và đổi sang số

### Là gì

Hai việc làm hằng ngày với chuỗi, và là hai chỗ hay có vấn đề: nối nhiều chuỗi thì dễ **chậm**, đổi chuỗi thành số thì dễ bỏ sót **lỗi**.

### Cách dùng

`a = a + x` và `a += x` trông như nhau. Đếm số ký tự phải chép để thấy khác biệt:

```cpp run
#include <cstddef>
#include <iostream>
#include <string>

int main() {
    const int n = 1000;
    std::size_t copied = 0;

    std::string a;
    for (int i = 0; i < n; ++i) {
        a = a + "x";                 // tạo chuỗi mới, chép lại từ đầu
        copied += a.size();
    }
    std::cout << "a = a + x: " << copied << "\n";

    std::string b;
    b.reserve(n);                    // biết trước độ dài
    for (int i = 0; i < n; ++i) b += "x";
    std::cout << "b += x: " << b.size() << "\n";
}
```
```output
a = a + x: 500500
b += x: 1000
```

Cách đầu là O(n²), gấp 500 lần với chỉ 1000 ký tự. `+=` là O(1) khấu hao, vì `string` cũng lớn lên theo cấp số nhân như `vector`.

Đổi chuỗi thành số thì có hai hàm nên biết. `std::stoi` tiện nhưng ném exception và bỏ qua phần thừa phía sau. `std::from_chars` (C++17) nhanh hơn, không ném, nhận được cả đoạn của `string_view`, và cho biết đọc tới đâu:

```cpp run
#include <charconv>
#include <iostream>
#include <string_view>
#include <system_error>

int main() {
    for (std::string_view s : {"42", "42abc", "abc"}) {
        int n = 0;
        auto [end, err] = std::from_chars(s.data(), s.data() + s.size(), n);
        if (err != std::errc{}) std::cout << "not a number\n";
        else std::cout << n << ", used " << end - s.data() << " of " << s.size() << "\n";
    }
}
```
```output
42, used 2 of 2
42, used 2 of 5
not a number
```

### Khi nào dùng

- Ghép nhiều mảnh: `+=` vào một chuỗi, `reserve` trước nếu ước lượng được.
- Có định dạng: `std::format("{}: {:.2f}", name, x)` của C++20, gọn và kiểm tra kiểu lúc biên dịch.

### Lỗi hay gặp

**Quên kiểm tra phần thừa.** Dòng giữa ở trên: `"42abc"` vẫn đổi được thành 42. Với dữ liệu người dùng nhập, phải kiểm tra đã đọc hết chuỗi chưa.

## 6. Kết hợp và so sánh

| | `const char*` | `std::string` | `std::string_view` |
|---|---|---|---|
| Sở hữu bộ nhớ | không | có | không |
| Biết độ dài | không | có | có |
| Có `\0` ở cuối | theo quy ước | luôn có | không chắc |
| Copy | rẻ | có thể cấp phát | rẻ |
| Rủi ro chính | tràn, treo | ít nhất | treo |

**Quy tắc chọn:** cất giữ thì `string`, tham số chỉ đọc thì `string_view`, dãy số thì `span`. Đừng trả về `string_view` từ một hàm, trừ khi chắc chắn dữ liệu gốc còn sống.

Cần chia sẻ một chuỗi lớn chỉ đọc cho nhiều nơi cùng giữ thì dùng `std::shared_ptr<const std::string>`.

**Một ví dụ dùng cả ba, mỗi loại đúng việc.** Đọc cấu hình dạng `khóa=giá trị;...`:

```cpp run
#include <iostream>
#include <map>
#include <span>
#include <string>
#include <string_view>

using Config = std::map<std::string, std::string>;    // cất lâu dài: string

Config parse(std::string_view text) {                 // chỉ đọc: string_view
    Config out;
    while (!text.empty()) {
        auto end = text.find(';');
        auto item = text.substr(0, end);              // nhìn một đoạn, chưa chép
        if (auto eq = item.find('='); eq != item.npos)
            // tới đây mới chép
            out[std::string(item.substr(0, eq))] = item.substr(eq + 1);
        text.remove_prefix(end == text.npos ? text.size() : end + 1);
    }
    return out;
}

// mảng bất kỳ: span
void print(std::span<const char* const> keys, const Config& c) {
    for (const char* k : keys) std::cout << k << ": " << c.at(k) << "\n";
}

int main() {
    const char* keys[] = {"host", "port"};
    print(keys, parse("port=8080;host=local;debug"));
}
```
```output
host: local
port: 8080
```

Hàm `parse` cắt chuỗi thành từng mảnh mà không chép gì. Chỉ hai cặp thật sự cần giữ mới được chép thành `string`, vì chúng phải sống lâu hơn `text`. Mảnh `debug` không có dấu `=` nên bị bỏ qua, không tốn lần cấp phát nào.

## 7. Câu hỏi phỏng vấn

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

## 8. Trước khi vào phòng phỏng vấn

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
