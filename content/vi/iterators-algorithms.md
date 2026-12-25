# Iterator và thuật toán STL
@hook Iterator là cây cầu giữa container và thuật toán. Nhờ nó, một hàm `sort` hay `find` dùng được cho nhiều container, và lỗi iterator bị hỏng là loại lỗi phải nhận ra ngay khi đọc code.

## 1. Định nghĩa và cách hoạt động

- **Iterator**: object chỉ tới một vị trí trong dãy. `*it` lấy phần tử, `++it` sang phần tử kế.
- **Khoảng** (range): cặp `[begin, end)`. `end` là vị trí **sau** phần tử cuối, không được đọc.
- **Thuật toán**: hàm template trong `<algorithm>` và `<numeric>`, chỉ làm việc qua iterator nên không biết container là gì.

### Bên dưới: iterator là gì với CPU

Với `vector`, iterator chỉ bọc một con trỏ. Bật tối ưu, vòng lặp bằng iterator, bằng chỉ số và range-for ra mã máy gần như nhau.

Với `std::map`, iterator là con trỏ tới một nút, và `++it` phải đi trong cây để tìm nút kế.

### Năm loại iterator

| Loại | Làm được | Ví dụ |
|---|---|---|
| input | đọc, đi tới một lần | `istream_iterator` |
| forward | đọc nhiều lần, đi tới | `forward_list`, `unordered_map` |
| bidirectional | thêm đi lùi `--` | `list`, `map`, `set` |
| random access | thêm `it + n`, `it1 - it2`, `<` | `deque` |
| contiguous (C++20) | thêm: dữ liệu liền khối | `vector`, `array`, `string` |

Còn output iterator chỉ để ghi, như `back_inserter`.

`std::sort` cần random access, nên không dùng được cho `std::list`; `list` có hàm thành viên `sort()` riêng.

### Bên dưới: remove không xóa gì

```diagram erase-remove
1. Ta muốn bỏ mọi số 0. Thuật toán chỉ có iterator, không có container.
2. `std::remove` dồn các phần tử giữ lại về đầu và trả về vị trí kết thúc mới. Kích thước **không đổi**, phần đuôi là giá trị không xác định.
3. `erase` của container mới thật sự cắt bỏ phần đuôi.
```

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{3, 0, 5, 0, 7, 9};
    auto newEnd = std::remove(v.begin(), v.end(), 0);
    std::cout << v.size() << " " << (newEnd - v.begin()) << "\n";
    v.erase(newEnd, v.end());
    std::cout << v.size() << "\n";
    std::erase(v, 7);                  // C++20: gọn một dòng
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
6 4
4
3 5 9 
```

## 2. Cách dùng và lưu ý

Những thuật toán nên thuộc:

| Việc | Thuật toán | Độ phức tạp |
|---|---|---|
| tìm | `find`, `find_if`, `any_of`, `count_if` | O(n) |
| tìm trong dãy đã sắp | `lower_bound`, `upper_bound`, `binary_search` | O(log n) lần so sánh |
| sắp xếp | `sort`, `stable_sort` | O(n log n) |
| lấy phần tử thứ k, top k | `nth_element`, `partial_sort` | O(n) trung bình, O(n log k) |
| biến đổi, gộp | `transform`, `accumulate`, `reduce` | O(n) |
| bỏ trùng (đã sắp) | `unique` rồi `erase` | O(n) |

### Lỗi 1: xóa trong vòng lặp

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <list>

int main() {
    std::list<int> a{1, 2, 3, 4};
    for (auto it = a.begin(); it != a.end(); ++it)
        if (*it % 2 == 0) a.erase(it);   // it hỏng rồi mới ++it
    std::cout << a.size() << "\n";
}
```

`erase` trả về iterator kế tiếp. Chỉ `++` khi không xóa:

```cpp good run
#include <iostream>
#include <list>

int main() {
    std::list<int> a{1, 2, 3, 4};
    for (auto it = a.begin(); it != a.end();) {
        if (*it % 2 == 0) it = a.erase(it);
        else ++it;
    }
    std::cout << a.size() << "\n";
}
```
```output
2
```

C++20 gọn hơn: `std::erase_if(a, [](int x) { return x % 2 == 0; });`

### Lỗi 2: hàm so sánh dùng `<=`

`sort` đòi *strict weak ordering*: một phần tử không được "nhỏ hơn" chính nó. Dùng `<=` là UB, và thực tế có thể đọc ra ngoài mảng khi có nhiều phần tử bằng nhau.

### Lỗi 3: `accumulate` sai kiểu khởi đầu

```cpp run
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<double> v{0.5, 0.5, 0.5};
    std::cout << std::accumulate(v.begin(), v.end(), 0) << " "
              << std::accumulate(v.begin(), v.end(), 0.0) << "\n";
}
```
```output
0 1.5
```

Kiểu của tổng lấy theo giá trị khởi đầu. `0` là `int`, nên mỗi bước đều bị cắt phần lẻ. Tương tự, tổng lớn thì dùng `0LL`.

### Lỗi 4: ghi vào chỗ chưa có

`std::copy(a.begin(), a.end(), b.begin())` khi `b` rỗng sẽ ghi ra ngoài. Dùng `std::back_inserter(b)`.

## 3. So sánh

Khi nào iterator và tham chiếu bị hỏng:

| Container | Khi thêm | Khi xóa |
|---|---|---|
| `vector`, `string` | hỏng hết nếu cấp phát lại; nếu không thì hỏng từ chỗ chèn | hỏng từ chỗ xóa trở đi |
| `deque` | iterator hỏng hết; thêm ở hai đầu thì tham chiếu còn | ở giữa: hỏng hết; ở hai đầu: chỉ phần tử bị xóa (và `end`) |
| `list`, `forward_list` | không hỏng | chỉ phần tử bị xóa |
| `map`, `set` | không hỏng | chỉ phần tử bị xóa |
| `unordered_*` | iterator hỏng nếu rehash, tham chiếu còn | chỉ phần tử bị xóa |

| Thuật toán | Vòng lặp viết tay |
|---|---|
| tên nói rõ ý định | phải đọc hết mới hiểu |
| ít lỗi biên | dễ sai ở biên |
| dễ đổi sang bản song song | phải viết lại |
| debug từng bước khó hơn | dễ đặt breakpoint |

## 4. Câu hỏi phỏng vấn

### [ia-what] [fresher] Iterator là gì? Vì sao cần nó?
@short
Iterator là object chỉ tới một phần tử trong container, dùng `*` để đọc và `++` để đi tiếp, giống một con trỏ. Nhờ có chung giao diện này, một thuật toán như `find` dùng được cho vector, list hay map mà không cần biết bên trong chúng ra sao.
@detail
Con trỏ thô cũng là iterator hợp lệ: `std::sort(a, a + n)` chạy được trên mảng C.

Range-for `for (auto& x : v)` là cách viết gọn của vòng lặp với `begin()` và `end()`.
@follow begin() khác cbegin() thế nào? :: `cbegin()` luôn trả về const_iterator, không cho sửa phần tử, kể cả khi container không const.
@trap Nói `end()` chỉ tới phần tử cuối cùng.
@key
- chỉ tới vị trí trong container, giống con trỏ
- giao diện chung cho thuật toán
- end() là vị trí sau phần tử cuối

### [ia-preinc] [fresher] `++it` khác `it++` thế nào? Nên dùng cái nào?
@short
`++it` tăng rồi trả về chính nó. `it++` phải giữ một bản copy của giá trị cũ để trả về. Với `int` hay con trỏ thì compiler tối ưu mất khác biệt, nhưng với iterator phức tạp thì `++it` có thể rẻ hơn. Em mặc định dùng `++it` khi không cần giá trị cũ.
@detail
Dấu hiệu khi tự viết: `T& operator++()` là tiền tố, `T operator++(int)` là hậu tố. Tham số `int` chỉ để phân biệt.
@follow Khi nào cần it++? :: Khi cần giá trị cũ, ví dụ `*out++ = *in++;`.
@trap Nói "++it luôn nhanh hơn đáng kể", kể cả với int.
@key
- ++it trả về chính nó, it++ trả bản copy cũ
- khác biệt đáng kể với iterator phức tạp
- mặc định dùng ++it

### [ia-erase-loop] [junior] Làm sao xóa phần tử khi đang duyệt container?
@short
`erase` làm hỏng iterator tới phần tử bị xóa, nên không được `++` nó nữa. Em gán lại `it = c.erase(it)`, và chỉ `++it` khi không xóa. Với vector thì nên dùng erase-remove hoặc `std::erase_if`, vì xóa từng phần tử là O(n²).
@detail
Trong range-for thì không được xóa phần tử của chính container đang duyệt.

Với `vector`, `erase` ở giữa phải dời mọi phần tử phía sau. `erase_if` chỉ đi một lượt nên O(n).
@follow Có thể viết `m.erase(it++)` cho map không? :: Được, đó là cách trước C++11: `it++` bước đi trước, trả bản cũ cho erase. Với vector thì sai, vì mọi iterator phía sau cũng hỏng.
@trap Xóa trong range-for rồi nói "chạy thử thấy đúng".
@key
- erase làm hỏng iterator bị xóa
- it = erase(it), không ++ sau khi xóa
- vector dùng erase-remove hoặc erase_if

### [ia-remove] [junior] Vì sao gọi std::remove xong mà size không đổi?
@short
Vì `std::remove` chỉ nhận iterator, không biết container nên không thể đổi kích thước. Nó dồn các phần tử giữ lại về đầu và trả về vị trí kết thúc mới. Muốn xóa thật thì phải gọi `erase` từ vị trí đó tới cuối, gọi là thành ngữ erase-remove. C++20 có `std::erase` và `std::erase_if` làm cả hai.
@detail
Các phần tử phía sau vị trí mới vẫn tồn tại, hợp lệ, nhưng giá trị không xác định vì có thể đã bị move đi.

`std::unique` cũng hoạt động như vậy.
@follow Với vector chứa con trỏ thô sở hữu thì remove có nguy hiểm không? :: Có. Con trỏ bị ghi đè thì mất, vùng nhớ của nó bị leak. Dùng unique_ptr, hoặc delete trước khi remove, hoặc dùng `std::partition`.
@trap Nói "remove xóa phần tử khỏi vector".
@key
- thuật toán chỉ có iterator, không đổi được size
- trả về vị trí kết thúc mới
- phải gọi erase
- C++20 có std::erase

### [ia-comparator] [middle] Hàm so sánh cho std::sort phải thỏa điều kiện gì?
@short
Phải là *strict weak ordering*: `comp(a, a)` luôn false, nếu `comp(a, b)` true thì `comp(b, a)` false, và có tính bắc cầu. Dùng `<=` vi phạm điều đầu tiên, dẫn tới UB, có thể đọc ra ngoài mảng. So sánh nhiều trường thì em dùng `std::tie`.
@detail
Vì sao đọc ra ngoài: phần trong của `sort` có vòng lặp không kiểm tra biên, dựa vào việc sẽ gặp phần tử chốt mà `comp` trả về false. Với `<=`, phần tử bằng chốt vẫn cho true nên vòng lặp đi quá.

`NaN` cũng phá quy tắc: sắp vector `double` có `NaN` bằng `<` là UB.
@follow Viết comparator sắp theo tuổi giảm dần, trùng tuổi thì tên tăng dần? :: `return std::tie(b.age, a.name) < std::tie(a.age, b.name);`. Đổi chỗ a và b ở trường cần giảm dần.
@trap Viết `return a.x <= b.x;` hoặc `return a.x - b.x;`. Cái sau cho true với mọi số khác 0.
@key
- strict weak ordering
- comp(a, a) phải false
- <= gây UB
- std::tie cho nhiều trường

### [ia-invalidation] [middle] Iterator invalidation khác nhau thế nào giữa vector, list và unordered_map?
@short
Với vector, thêm phần tử gây cấp phát lại thì hỏng tất cả; xóa thì hỏng từ chỗ xóa về sau. Với list và map, chỉ iterator tới phần tử bị xóa là hỏng. Với unordered_map, rehash làm hỏng mọi iterator nhưng con trỏ và tham chiếu tới phần tử vẫn dùng được.
@detail
Cách nhớ: hỏi "phần tử có bị dời chỗ không?". Container dựa trên nút không dời phần tử, nên con trỏ và tham chiếu còn nguyên.

Dùng iterator đã hỏng là UB; có thể vẫn "chạy đúng". Bật `-D_GLIBCXX_DEBUG` để thư viện GCC tự kiểm tra.
@follow Cần giữ vị trí trong vector qua các lần push_back thì làm sao? :: Lưu chỉ số thay vì iterator hay con trỏ, hoặc `reserve` đủ trước.
@trap Trả lời một quy tắc chung cho mọi container.
@key
- vector: hỏng hết khi cấp phát lại
- list, map: chỉ phần tử bị xóa
- unordered_map: rehash hỏng iterator, không hỏng tham chiếu
- giữ chỉ số thay vì iterator

### [ia-binary] [middle] lower_bound, upper_bound và binary_search khác nhau thế nào?
@short
Cả ba cần dãy đã sắp. `lower_bound` trả về vị trí đầu tiên không nhỏ hơn x. `upper_bound` trả về vị trí đầu tiên lớn hơn x. `binary_search` chỉ cho biết có hay không. Hiệu giữa upper và lower là số lần x xuất hiện.
@detail
Sau `lower_bound`, muốn biết có đúng x không thì kiểm tra `it != end && *it == x`.

Với `std::set` và `std::map`, gọi **hàm thành viên** `s.lower_bound(x)`. Bản tự do vẫn chạy nhưng tốn O(n) bước đi, vì iterator của cây không nhảy cóc được.
@follow Chèn vào vector đã sắp mà vẫn giữ thứ tự? :: `v.insert(std::upper_bound(v.begin(), v.end(), x), x);`. Tìm là O(log n), dời phần tử là O(n).
@trap Dùng `binary_search` rồi tìm lại lần nữa để lấy vị trí.
@key
- dãy phải được sắp trước
- lower: đầu tiên >= x; upper: đầu tiên > x
- binary_search chỉ trả bool
- set/map dùng hàm thành viên

### [ia-sort-impl] [senior] std::sort dùng thuật toán gì bên trong?
@short
Thường là introsort: bắt đầu bằng quicksort, nếu đệ quy quá sâu thì chuyển sang heapsort, và đoạn nhỏ thì dùng insertion sort. Nhờ vậy vừa nhanh trên thực tế vừa đảm bảo O(n log n) trong trường hợp xấu. Nó không ổn định, cần ổn định thì dùng `stable_sort`.
@detail
- Quicksort: tốt cho cache, nhưng xấu nhất O(n²).
- Heapsort: đảm bảo O(n log n), nhưng nhảy lung tung trong bộ nhớ.
- Insertion sort: rất nhanh cho dãy ngắn hoặc gần như đã sắp.

`stable_sort` thường là merge sort, cần thêm O(n) bộ nhớ; nếu không cấp phát được thì chậm thành O(n log² n).
@follow Vì sao std::sort thường nhanh hơn qsort của C? :: `sort` là template nên hàm so sánh được inline. `qsort` gọi hàm so sánh qua con trỏ và làm việc với `void*`.
@trap Nói "sort là quicksort nên xấu nhất O(n²)". Từ C++11 chuẩn yêu cầu O(n log n).
@key
- introsort: quicksort, heapsort, insertion sort
- xấu nhất O(n log n)
- không ổn định, có stable_sort
- comparator được inline

### [ia-ranges] [senior] Ranges của C++20 giải quyết vấn đề gì?
@short
Ranges cho phép truyền thẳng container thay vì cặp begin, end, nên không thể nhầm hai iterator của hai container khác nhau. Nó có projection để sắp theo một trường mà không cần viết comparator. Và views cho phép nối các bước như filter, transform theo kiểu lười, không tạo container trung gian.
@detail
```cpp good run
#include <algorithm>
#include <iostream>
#include <ranges>
#include <string>
#include <vector>

struct User { std::string name; int age; };

int main() {
    std::vector<User> u{{"Binh", 30}, {"An", 25}, {"Chi", 17}};
    std::ranges::sort(u, {}, &User::age);
    for (const auto& n : u | std::views::filter([](const User& x) { return x.age >= 18; })
                           | std::views::transform(&User::name))
        std::cout << n << " ";
    std::cout << "\n";
}
```
```output
An Binh 
```

View không sở hữu dữ liệu, nên có cùng rủi ro dangling như `string_view`.
@follow Views có nhược điểm gì? :: Thời gian biên dịch dài hơn, debug khó hơn, và `transform` rồi `filter` có thể gọi hàm biến đổi hai lần cho phần tử được giữ lại.
@trap Nói "views luôn nhanh hơn vòng lặp".
@key
- truyền thẳng range, không nhầm begin/end
- projection
- views lười, ghép được
- view không sở hữu dữ liệu

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Khoảng là `[begin, end)`, không đọc `*end`.
2. `remove` chỉ dồn, `erase` mới xóa.
3. Xóa khi duyệt: `it = c.erase(it)`.
4. Hàm so sánh dùng `<`, không bao giờ `<=`.
5. Cần top k hoặc trung vị thì chưa chắc phải `sort` hết: nhớ `nth_element`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| iterator invalidation | ít-tơ-rây-tờ in-va-li-ĐÂY-shừn | push_back may cause iterator invalidation. |
| past-the-end | pát đi END | end() returns a past-the-end iterator. |
| strict weak ordering | strikt wik ÓT-đơ-ring | The comparator must be a strict weak ordering. |
| stable sort | STÂY-bồ sort | A stable sort keeps equal elements in order. |
| predicate | PRE-đi-kợt | erase_if takes a predicate. |

**Đọc thêm:** [Thư viện thuật toán](https://en.cppreference.com/w/cpp/algorithm) · [Bảng iterator invalidation](https://en.cppreference.com/w/cpp/container#Iterator_invalidation) · [Ranges](https://en.cppreference.com/w/cpp/ranges)
