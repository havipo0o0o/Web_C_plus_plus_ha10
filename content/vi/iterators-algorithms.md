# Iterator và thuật toán STL
@hook Iterator là cây cầu giữa container và thuật toán. Nhờ nó, một hàm `sort` hay `find` dùng được cho nhiều container, và lỗi iterator bị hỏng là loại lỗi phải nhận ra ngay khi đọc code.

## Tổng quan

Thư viện chuẩn có hơn 10 container và hơn 100 thuật toán. Nếu viết riêng `find` cho `vector`, `find` cho `list`, `find` cho `map` thì phải cần hơn 1000 hàm.

STL giải bằng một lớp đứng giữa là **iterator**. Container chỉ cần biết đưa ra iterator. Thuật toán chỉ cần biết dùng iterator. Hai bên không cần biết tới nhau.

Hãy hình dung ngón tay chỉ trên trang sách: đang chỉ vào một chữ, đọc được chữ đó, dịch sang chữ kế tiếp. Dù là sách giấy, bảng tin hay cuộn giấy, cách dùng ngón tay vẫn như nhau.

```map
Iterator và khoảng :: Chỉ vào một vị trí. Cặp begin và end tạo thành một khoảng.
Các loại iterator :: Chỉ đi tới, đi lùi được, hay nhảy xa được?
Thuật toán :: Những hàm có sẵn nên thuộc.
Hàm so sánh :: Nói cho sort biết cái nào đứng trước.
Xóa phần tử :: Vì sao remove không xóa gì cả.
Ranges :: Cách viết gọn hơn của C++20.
```

## 1. Iterator và khoảng

### Là gì

**Iterator** là object chỉ vào một vị trí trong dãy. Ba thao tác cơ bản: `*it` lấy phần tử, `++it` sang phần tử kế, `it1 == it2` hỏi có cùng vị trí không. Giống hệt cách dùng con trỏ.

Hai iterator tạo thành một **khoảng** (range), viết là `[begin, end)`. `end` là vị trí **sau** phần tử cuối cùng, không có phần tử nào ở đó và không được đọc.

```diagram iterator-range
1. `begin` chỉ vào phần tử đầu, `end` chỉ vào chỗ sau phần tử cuối.
2. Đi từng bước bằng `++it`. Dừng khi `it == end`.
3. `find` không thấy thì trả về `end`. Vì `end` không phải phần tử nào, nó dùng làm dấu hiệu "không có" rất tiện.
4. Khoảng rỗng thì `begin == end`, nên vòng lặp tự không chạy. Không cần viết trường hợp riêng.
```

### Cách dùng

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <vector>

int main() {
    std::vector<int> v{7, 2, 9, 4};
    for (auto it = v.begin(); it != v.end(); ++it) std::cout << *it << " ";
    std::cout << "\n";
    // compiler viết lại thành đúng vòng lặp trên
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";

    std::map<std::string, int> m{{"b", 2}, {"a", 1}};
    for (auto it = m.begin(); it != m.end(); ++it) std::cout << it->first << it->second << " ";
    std::cout << "\n";
}
```
```output
7 2 9 4 
7 2 9 4 
a1 b2 
```

Hai container khác hẳn nhau, nhưng vòng lặp viết y như nhau.

### Bên dưới

Với `vector`, iterator thật ra chỉ bọc một con trỏ. Bật tối ưu thì vòng lặp bằng iterator, bằng chỉ số và `for (int x : v)` ra mã máy gần như nhau.

Với `map`, iterator giữ con trỏ tới một nút, và `++it` phải đi trong cây để tìm nút kế.

**`++it` hay `it++`?** `it++` phải giữ lại một bản copy của giá trị cũ để trả về. Với con trỏ thì compiler xóa được khác biệt đó, với iterator phức tạp thì chưa chắc. Mặc định dùng `++it`.

### Lỗi hay gặp

**Đọc `*v.end()`.** Không có phần tử nào ở đó, là UB. Luôn kiểm tra kết quả của `find` với `end()` trước khi dùng.

**Trộn iterator của hai container.** `std::sort(a.begin(), b.end())` biên dịch bình thường và là UB.

## 2. Các loại iterator

### Là gì

Không phải iterator nào cũng làm được như nhau. `vector` nhảy thẳng tới phần tử thứ 100 được, `list` thì phải đi 100 bước. Chuẩn chia theo khả năng, loại sau làm được mọi việc của loại trước:

| Loại | Làm thêm được | Ví dụ |
|---|---|---|
| input | đọc và đi tới, một lượt duy nhất | đọc từ bàn phím, file |
| forward | đi tới nhiều lượt | `forward_list`, `unordered_map` |
| bidirectional | đi lùi `--it` | `list`, `map`, `set` |
| random access | nhảy `it + n`, tính khoảng cách `it2 - it1` | `deque` |
| contiguous (C++20) | dữ liệu liền khối | `vector`, `array`, `string` |

Ngoài ra có output iterator, chỉ để ghi, như `back_inserter` ở phần sau.

### Cách dùng

```cpp run
#include <algorithm>
#include <iostream>
#include <iterator>
#include <list>
#include <vector>

int main() {
    std::vector<int> v{5, 1, 4};
    std::list<int> l{5, 1, 4};

    std::sort(v.begin(), v.end());          // cần nhảy xa
    // std::sort(l.begin(), l.end());  // lỗi biên dịch: list chỉ đi từng bước
    l.sort();                               // list có hàm riêng

    std::cout << *(v.begin() + 2) << "\n";            // nhảy thẳng, O(1)
    std::cout << *std::next(l.begin(), 2) << "\n";    // đi hai bước, O(n)
}
```
```output
5
5
```

### Bên dưới

`std::next`, `std::advance`, `std::distance` nhìn loại iterator lúc biên dịch rồi chọn cách tốt nhất: nhảy thẳng nếu được, không thì đi từng bước. Vì vậy cùng một lời gọi mà với `vector` là O(1), với `list` là O(n).

### Lỗi hay gặp

**Gọi `std::distance` trên `list` trong vòng lặp.** Mỗi lần là một lượt đi hết danh sách, tổng thành O(n²).

## 3. Thuật toán

### Là gì

Hàm template nằm trong `<algorithm>` và `<numeric>`, nhận vào một cặp iterator. Chúng không biết container là gì. Những hàm nên thuộc:

| Việc | Hàm | Độ phức tạp |
|---|---|---|
| tìm, đếm | `find`, `find_if`, `any_of`, `count_if` | O(n) |
| tìm trong dãy **đã sắp** | `lower_bound`, `upper_bound`, `binary_search` | O(log n) |
| sắp xếp | `sort`, `stable_sort` | O(n log n) |
| phần tử thứ k, top k | `nth_element`, `partial_sort` | O(n) trung bình, O(n log k) |
| biến đổi, tính gộp | `transform`, `accumulate` | O(n) |
| bỏ trùng (đã sắp) | `unique` rồi `erase` | O(n) |

### Cách dùng

```cpp run
#include <algorithm>
#include <iostream>
#include <iterator>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> v{5, 3, 8, 3, 9, 1};

    std::cout << std::count(v.begin(), v.end(), 3) << "\n";
    auto it = std::find_if(v.begin(), v.end(), [](int x) { return x > 7; });
    std::cout << *it << " at " << it - v.begin() << "\n";

    std::sort(v.begin(), v.end());                       // 1 3 3 5 8 9
    auto lo = std::lower_bound(v.begin(), v.end(), 3);   // đầu tiên >= 3
    auto hi = std::upper_bound(v.begin(), v.end(), 3);   // đầu tiên > 3
    std::cout << lo - v.begin() << " " << hi - v.begin() << " " << hi - lo << "\n";

    std::vector<int> sq;
    std::transform(v.begin(), v.end(), std::back_inserter(sq), [](int x) { return x * x; });
    std::cout << std::accumulate(sq.begin(), sq.end(), 0) << "\n";
}
```
```output
2
8 at 2
1 3 2
189
```

`lower_bound` và `upper_bound` kẹp hai đầu của đoạn có giá trị 3, nên hiệu của chúng là số lần 3 xuất hiện. `binary_search` thì chỉ trả lời có hay không.

### Bên dưới

`std::sort` thường là **introsort**: bắt đầu bằng quicksort, thấy đệ quy sâu quá thì chuyển sang heapsort, còn đoạn ngắn thì dùng insertion sort. Nhờ vậy nó nhanh trên thực tế mà vẫn đảm bảo O(n log n) trong trường hợp xấu.

Nó **không ổn định**: hai phần tử bằng nhau có thể đổi chỗ cho nhau. Cần giữ thứ tự cũ thì dùng `std::stable_sort`.

### Khi nào dùng

Trước khi viết vòng lặp, hãy nghĩ xem đã có thuật toán làm việc đó chưa. `std::any_of(...)` nói ngay ý định, còn vòng `for` với biến cờ thì phải đọc hết mới hiểu. Vòng lặp tay vẫn hợp khi mỗi bước làm nhiều việc khác nhau.

### Lỗi hay gặp

**Giá trị khởi đầu của `accumulate` sai kiểu:**

```cpp bad run
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<double> v{0.5, 0.5, 0.5};
    // 0 là int: cắt phần lẻ mỗi bước
    std::cout << std::accumulate(v.begin(), v.end(), 0) << " "
              << std::accumulate(v.begin(), v.end(), 0.0) << "\n";
}
```
```output
0 1.5
```

Kiểu của tổng lấy theo giá trị khởi đầu, không theo phần tử. Tổng số nguyên lớn thì viết `0LL`.

**Ghi vào chỗ chưa có.** `std::copy(a.begin(), a.end(), b.begin())` khi `b` rỗng là ghi ra ngoài mảng. Thuật toán không thêm phần tử được, vì nó không biết container. Dùng `std::back_inserter(b)`: một iterator mà mỗi lần ghi là một lần `push_back`.

**Tìm nhị phân trên dãy chưa sắp.** Không có cảnh báo nào, chỉ có kết quả sai.

## 4. Hàm so sánh

### Là gì

`std::sort` liên tục hỏi một câu: "`a` có **phải đứng trước** `b` không?". Mặc định nó dùng `<`. Muốn sắp kiểu khác thì đưa vào một hàm trả lời câu đó.

Câu trả lời phải nhất quán, luật gọi là **strict weak ordering**. Nói đơn giản:

- Không ai đứng trước chính mình: `comp(a, a)` luôn là `false`.
- Đã trả lời `a` trước `b` thì không được trả lời `b` trước `a`.
- `a` trước `b`, `b` trước `c` thì `a` trước `c`.

### Cách dùng

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <tuple>
#include <vector>

struct P { std::string name; int age; };

int main() {
    std::vector<P> v{{"Chi", 25}, {"An", 31}, {"Binh", 25}};

    // tuổi giảm dần, trùng tuổi thì tên tăng dần
    std::sort(v.begin(), v.end(), [](const P& a, const P& b) {
        return std::tie(b.age, a.name) < std::tie(a.age, b.name);
    });
    for (const auto& p : v) std::cout << p.name << p.age << " ";
    std::cout << "\n";
}
```
```output
An31 Binh25 Chi25 
```

`std::tie` gom các trường thành một bộ, rồi so từng trường từ trái sang phải. Trường nào cần **giảm dần** thì đổi chỗ `a` và `b`.

### Lỗi hay gặp

**Dùng `<=`.** Vi phạm luật đầu tiên, vì `a <= a` là đúng. Đây là UB, và không chỉ trên lý thuyết:

```cpp bad run asan expect=AddressSanitizer
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v(100, 5);                       // toàn phần tử bằng nhau
    std::sort(v.begin(), v.end(), [](int a, int b) { return a <= b; });
    std::cout << v[0] << "\n";
}
```

Bên trong, `sort` có vòng lặp "đi tới khi gặp phần tử không đứng trước mốc". Với `<=` và toàn phần tử bằng nhau, nó không bao giờ gặp, nên chạy ra ngoài mảng.

## 5. Xóa phần tử

### Là gì

Hàm `std::remove` không xóa gì cả. Nghe lạ, nhưng hợp lý: thuật toán chỉ có iterator, không biết container, nên **không thể đổi kích thước**.

```diagram erase-remove
1. Ta muốn bỏ mọi số 0. Thuật toán chỉ có iterator, không có container.
2. `std::remove` dồn các phần tử giữ lại về đầu và trả về vị trí kết thúc mới. Kích thước **không đổi**, phần đuôi là giá trị không xác định.
3. `erase` của container mới thật sự cắt bỏ phần đuôi.
```

### Cách dùng

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{3, 0, 5, 0, 7, 9};
    auto newEnd = std::remove(v.begin(), v.end(), 0);
    // vẫn 6, giữ lại 4
    std::cout << v.size() << " " << newEnd - v.begin() << "\n";
    v.erase(newEnd, v.end());
    std::cout << v.size() << "\n";

    std::erase(v, 7);  // C++20: một dòng là xong
    std::erase_if(v, [](int x) { return x > 8; });
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
6 4
4
3 5 
```

Cặp `erase(remove(...), end())` là thành ngữ nổi tiếng **erase-remove**. Từ C++20 chỉ cần `std::erase` và `std::erase_if`.

### Bên dưới

Xóa xong thì những iterator nào còn dùng được? Tùy container:

| Container | Khi thêm | Khi xóa |
|---|---|---|
| `vector`, `string` | hỏng hết nếu cấp phát lại, không thì từ chỗ chèn về sau | hỏng từ chỗ xóa về sau |
| `deque` | iterator hỏng hết | hỏng hết, trừ khi xóa ở hai đầu |
| `list`, `map`, `set` | không hỏng | chỉ phần tử bị xóa |
| `unordered_map` | hỏng nếu rehash, tham chiếu còn | chỉ phần tử bị xóa |

### Lỗi hay gặp

**Xóa trong vòng lặp rồi `++it`.** Sau `erase`, `it` đã hỏng:

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <list>

int main() {
    std::list<int> a{1, 2, 3, 4};
    for (auto it = a.begin(); it != a.end(); ++it)
        if (*it % 2 == 0) a.erase(it);        // it hỏng ở đây, rồi mới tới ++it
    std::cout << a.size() << "\n";
}
```

`erase` trả về iterator của phần tử kế tiếp. Dùng nó, và chỉ `++` khi không xóa:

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

Với `vector`, cách này đúng nhưng chậm: mỗi lần xóa phải dời phần sau, tổng O(n²). `std::erase_if` chỉ đi một lượt, O(n).

**`remove` trên `vector` chứa con trỏ thô.** Con trỏ bị ghi đè là mất luôn địa chỉ, vùng nhớ của nó bị rò rỉ. Dùng `vector<unique_ptr<T>>`.

## 6. Ranges

### Là gì

**Ranges** (C++20) là bản mới của các thuật toán, giải quyết ba phiền toái:

- Truyền thẳng **container**, không phải cặp `begin`, `end`. Hết chuyện trộn nhầm hai container.
- **Projection**: nói "sắp theo trường này" mà không cần viết hàm so sánh.
- **View**: nối nhiều bước lọc, biến đổi lại với nhau mà không tạo container trung gian.

### Cách dùng

```cpp run
#include <algorithm>
#include <iostream>
#include <ranges>
#include <string>
#include <vector>

struct P { std::string name; int age; };

int main() {
    std::vector<P> v{{"Chi", 25}, {"An", 31}, {"Binh", 19}};

    std::ranges::sort(v, {}, &P::age);               // sắp theo trường age
    for (const auto& p : v) std::cout << p.name << " ";
    std::cout << "\n";

    auto names = v | std::views::filter([](const P& p) { return p.age >= 20; })
                   | std::views::transform(&P::name);     // chưa chạy gì cả
    for (const auto& n : names) std::cout << n << " ";    // tới đây mới chạy
    std::cout << "\n";
}
```
```output
Binh Chi An 
Chi An 
```

### Bên dưới

View **lười** (lazy): dòng tạo `names` chỉ ghi lại công thức. Mỗi khi vòng `for` đòi một phần tử, nó mới đi lọc và biến đổi đúng phần tử đó. Vì vậy không tốn bộ nhớ trung gian.

### Khi nào dùng

Dự án C++20 trở lên: dùng `std::ranges::` làm mặc định cho các thuật toán. View hợp khi có vài bước nối nhau; nhiều bước quá thì khó debug và biên dịch lâu.

### Lỗi hay gặp

**Trả về một view nhìn vào biến cục bộ.** View không sở hữu dữ liệu, giống `string_view`. Container chết thì view treo.

**`transform` rồi mới `filter`.** Phần tử được giữ lại sẽ bị tính biến đổi hai lần. Lọc trước, biến đổi sau.

## 7. Kết hợp và so sánh

| Việc | Cách cũ | Cách nên dùng từ C++20 |
|---|---|---|
| sắp theo một trường | `sort` và lambda so sánh | `std::ranges::sort(v, {}, &P::age)` |
| xóa theo điều kiện | `erase(remove_if(...), end())` | `std::erase_if(v, điều_kiện)` |
| kiểm tra có tồn tại | `find(...) != end()` | `std::ranges::contains` (C++23) |
| lọc rồi biến đổi | hai vòng lặp, một mảng tạm | `views::filter` và `views::transform` |

**Một ví dụ làm sạch dữ liệu.** Bỏ số âm, sắp xếp, bỏ trùng, rồi chèn thêm mà vẫn giữ thứ tự:

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{7, -1, 3, 7, 5, -4, 3, 9};

    std::erase_if(v, [](int x) { return x < 0; });       // 7 3 7 5 3 9
    std::sort(v.begin(), v.end());                       // 3 3 5 7 7 9
    v.erase(std::unique(v.begin(), v.end()), v.end());   // 3 5 7 9
    for (int x : v) std::cout << x << " ";

    // chỗ của 6 trong dãy đã sắp
    auto pos = std::lower_bound(v.begin(), v.end(), 6);
    v.insert(pos, 6);                                    // pos hỏng sau dòng này
    std::cout << "| " << v[2] << "\n";
}
```
```output
3 5 7 9 | 6
```

Thứ tự các bước là quan trọng. `unique` chỉ bỏ các phần tử trùng **đứng cạnh nhau**, nên phải `sort` trước. Và giống `remove`, nó không đổi kích thước, nên cần `erase` đi kèm.

## 8. Câu hỏi phỏng vấn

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

## 9. Trước khi vào phòng phỏng vấn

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
