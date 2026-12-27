# vector, array, deque, list
@hook Bốn container này đều giữ phần tử theo thứ tự bạn đặt vào, nhưng xếp chúng trong bộ nhớ rất khác nhau. Cách xếp đó quyết định thao tác nào nhanh và khi nào con trỏ của bạn bị hỏng.

## Tổng quan

Bạn cần chứa một dãy: danh sách điểm thi, hàng đợi in, các dòng của một file. Thư viện chuẩn cho bốn lựa chọn chính. Chúng dùng gần giống nhau, nên câu hỏi thật sự là: **các phần tử nằm ở đâu trong bộ nhớ?**

Hãy nghĩ tới chỗ ngồi:

- `vector`: một dãy ghế liền nhau trong rạp. Đi dọc rất nhanh. Hết ghế thì cả nhóm phải dời sang dãy dài hơn.
- `array`: cũng là dãy ghế liền, nhưng số ghế cố định từ đầu.
- `deque`: nhiều dãy ngắn bằng nhau, có sơ đồ chỉ dãy nào ở đâu. Thêm người ở hai đầu không ai phải dời.
- `list`: mỗi người ngồi một nơi, chỉ nhớ người trước và người sau mình. Chen vào giữa thì dễ, tìm người thứ 100 thì phải hỏi lần lượt.

```map
std::vector :: Mảng liền khối, tự lớn lên. Lựa chọn mặc định.
std::array :: Mảng cỡ cố định, nằm ngay tại chỗ.
std::deque :: Nhiều khối nhỏ, thêm bớt nhanh ở cả hai đầu.
std::list :: Từng nút rời nối bằng con trỏ.
Khi nào con trỏ và iterator bị hỏng :: Lỗi hay gặp nhất với container.
```

## 1. std::vector

### Là gì

`std::vector<T>` là **mảng liền khối trên heap, tự lớn lên khi đầy**. Đây là container dùng nhiều nhất trong C++.

Bản thân object `vector` rất nhỏ, chỉ có ba con trỏ (24 byte): đầu dữ liệu, cuối phần đang dùng, cuối vùng đã xin. Từ đó có hai con số phải phân biệt:

- `size()`: **đang có** bao nhiêu phần tử.
- `capacity()`: **chứa được** bao nhiêu trước khi phải xin vùng mới.

### Cách dùng

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{3, 1, 2};
    v.push_back(9);                     // thêm vào cuối
    v.pop_back();                       // bỏ phần tử cuối
    v.insert(v.begin() + 1, 7);         // chèn vào giữa: dời mọi thứ phía sau
    for (int x : v) std::cout << x << " ";
    std::cout << "| " << v[0] << " " << v.back() << " " << v.size() << "\n";
}
```
```output
3 7 1 2 | 3 2 4
```

`v[i]` không kiểm tra chỉ số, sai là UB. `v.at(i)` có kiểm tra và ném `std::out_of_range`.

### Bên dưới

Điều gì xảy ra khi thêm vào một vector đã đầy?

```diagram vector-growth
1. Vector đầy: `size` bằng `capacity`. Object nằm trên stack, dữ liệu nằm trên heap.
2. `push_back(5)`: hết chỗ nên cấp khối mới lớn hơn, rồi đặt phần tử mới vào đúng vị trí của nó.
3. Chuyển các phần tử cũ sang, đổi con trỏ sang khối mới.
4. Giải phóng khối cũ. Mọi con trỏ, tham chiếu, iterator tới khối cũ giờ đều **treo**.
```

Khối mới to bao nhiêu? In `capacity` ra để thấy:

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::size_t last = 0;
    for (int i = 0; i < 100; ++i) {
        v.push_back(i);
        if (v.capacity() != last) std::cout << (last = v.capacity()) << " ";
    }
    std::cout << "\n";
}
```
```output
1 2 4 8 16 32 64 128 
```

Mỗi lần gấp đôi. (GCC và Clang nhân 2, MSVC nhân 1,5.)

**Vì sao phải nhân, không cộng thêm 10 chỗ mỗi lần?** Tính thử công chuyển đồ khi thêm n phần tử:

- Cộng 10: cứ 10 lần thêm lại phải chuyển toàn bộ. Tổng là 10 + 20 + 30 + ... + n, tức O(n²).
- Nhân 2: tổng là 1 + 2 + 4 + ... + n, nhỏ hơn 2n. Chia đều cho n lần thêm thì mỗi lần là một hằng số.

Vì vậy `push_back` là **O(1) khấu hao** (amortized): từng lần riêng lẻ có thể tốn O(n), nhưng trung bình trên cả dãy là O(1).

**Liền khối nghĩa là nhanh.** CPU đọc bộ nhớ từng cục 64 byte. Đọc một `int` là có luôn 15 `int` kế bên, và CPU còn đoán được bạn sẽ đi tiếp nên tải trước. Xem [Cache, pipeline](#/vi/l/cpu-cache).

### Khi nào dùng

**Mặc định dùng `vector`**, chỉ đổi khi có lý do rõ ràng. Biết trước số lượng thì gọi `reserve(n)` để chỉ xin bộ nhớ một lần.

Trong hệ thống thời gian thực, "trung bình O(1)" chưa đủ: chính lần chuyển nhà sẽ gây giật. Hãy `reserve` mức tối đa lúc khởi động, hoặc dùng mảng cố định.

### Lỗi hay gặp

**Nhầm `reserve` với `resize`.**

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a, b;
    a.reserve(5);                 // chỉ xin chỗ, chưa có phần tử nào
    b.resize(5);                  // tạo 5 phần tử bằng 0
    a.push_back(7);
    b.push_back(7);
    std::cout << a.size() << " " << b.size() << "\n";
}
```
```output
1 6
```

Sau `reserve(5)` mà viết `a[0] = 7` là UB: chỗ thì có, nhưng chưa có phần tử nào ở đó.

**Gọi `reserve(size() + 1)` trước mỗi lần thêm.** Tưởng là cẩn thận, thật ra phá cơ chế nhân đôi: lần nào cũng chuyển nhà, tổng O(n²).

**`std::vector<bool>` không phải vector bình thường.** Nó nén mỗi giá trị thành 1 bit, nên `bool& x = v[0];` không biên dịch được. Cần mảng cờ thì dùng `std::vector<char>` hoặc `std::bitset`.

**Hàm move thiếu `noexcept`.** Lúc chuyển nhà, vector sẽ copy thay vì move. Lý do ở bài [RAII và exception](#/vi/l/raii-exceptions).

## 2. std::array

### Là gì

`std::array<T, N>` là mảng **cố định N phần tử**, `N` phải biết lúc biên dịch. Dữ liệu nằm **ngay trong object**, không có con trỏ, không có heap. Khai báo trong hàm thì cả mảng nằm trên stack.

### Cách dùng

```cpp run
#include <array>
#include <iostream>

int main() {
    std::array<int, 4> a{4, 8, 15, 16};
    std::array<int, 4> b = a;                     // copy được bằng dấu =
    b[0] = 99;
    std::cout << a[0] << " " << b[0] << " " << a.size() << "\n";
    std::cout << (a == b) << " " << sizeof(a) << "\n";     // so sánh từng phần tử
}
```
```output
4 99 4
0 16
```

Đó là ba việc mảng C không làm được: nhớ kích thước, copy bằng `=`, và so sánh bằng `==`. Nó cũng không tự biến thành con trỏ khi truyền vào hàm.

### Khi nào dùng

Kích thước nhỏ, cố định, biết trước: tọa độ 3 chiều, bảng 7 ngày trong tuần, bộ đệm 256 byte.

### Lỗi hay gặp

**Mảng quá to trên stack.** `std::array<int, 10'000'000>` là 40 MB nằm trên stack 8 MB: tràn ngay. Dữ liệu lớn thì dùng `vector`.

**Tưởng rằng move thì nhanh.** Dữ liệu nằm trong object nên move cũng phải chép từng phần tử.

## 3. std::deque

### Là gì

`std::deque<T>` (đọc là "đéc", *double-ended queue*) là hàng đợi hai đầu: thêm và bớt nhanh ở **cả đầu lẫn cuối**, mà vẫn truy cập được `d[i]`.

### Cách dùng

```cpp run
#include <deque>
#include <iostream>

int main() {
    std::deque<int> d{1, 2, 3};
    d.push_front(0);                    // vector không có hàm này
    d.push_back(4);
    d.pop_front();
    for (int x : d) std::cout << x << " ";
    std::cout << "| " << d[1] << "\n";
}
```
```output
1 2 3 4 | 2
```

### Bên dưới

```diagram deque-blocks
1. Phần tử nằm trong nhiều **khối cùng cỡ**. Một bảng nhỏ giữ con trỏ tới từng khối.
2. `push_front(0)`: khối đầu đã đầy thì xin thêm một khối nữa ở phía trước. Không phần tử nào phải dời chỗ.
3. `d[5]`: tính ra khối nào, ô nào trong khối, rồi mới đọc. Vẫn O(1), nhưng hai bước thay vì một.
```

### Khi nào dùng

Hàng đợi: việc mới vào cuối, lấy việc ở đầu. `std::queue` và `std::stack` mặc định dùng `deque` ở bên trong. Nó cũng hợp khi dãy rất dài và bạn không muốn có lần nào phải chuyển toàn bộ.

### Lỗi hay gặp

**Dùng `v.erase(v.begin())` của vector làm hàng đợi.** Mỗi lần lấy ở đầu là dời toàn bộ phần còn lại, O(n). Đổi sang `deque`.

**Đưa `&d[0]` cho hàm C như một mảng.** Dữ liệu của `deque` **không liền khối**, chỉ `vector`, `array` và `string` mới dùng kiểu đó được.

## 4. std::list

### Là gì

`std::list<T>` là **danh sách liên kết đôi**: mỗi phần tử là một nút riêng trên heap, giữ địa chỉ của nút trước và nút sau.

```diagram list-nodes
1. Mỗi nút giữ hai con trỏ và một giá trị. Các nút nằm rải rác trên heap.
2. Chèn `15` vào giữa: tạo nút mới rồi sửa bốn con trỏ. Không phần tử nào phải dời.
3. Duyệt: phải đọc xong nút này mới biết nút sau ở đâu. CPU không đoán trước được, nên hay phải chờ RAM.
```

### Cách dùng

```cpp run
#include <iostream>
#include <iterator>
#include <list>

int main() {
    std::list<int> a{10, 20, 30};
    auto it = std::next(a.begin());         // đứng ở 20
    a.insert(it, 15);                       // chèn trước 20, it vẫn dùng được
    a.push_front(5);
    std::cout << *it << "\n";

    std::list<int> b{99};
    b.splice(b.end(), a, it);               // chuyển nút 20 sang b, không copy
    for (int x : a) std::cout << x << " ";
    std::cout << "| ";
    for (int x : b) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
20
5 10 15 30 | 99 20 
```

`list` không có `a[i]`: muốn tới phần tử thứ 100 phải đi qua 99 nút.

### Bên dưới

Mỗi nút `list<int>` tốn 16 byte cho hai con trỏ để chứa 4 byte dữ liệu, chưa kể byte đệm và phần quản lý của allocator.

Vì vậy, dù duyệt `vector` và `list` đều là O(n), `vector` thường nhanh hơn **nhiều lần**. Big-O đếm số bước, không đếm giá mỗi bước. Với `list`, mỗi bước có thể là một lần chờ RAM. Muốn tự đo thì biên dịch với `-O2`, dùng dữ liệu lớn hơn cache, và nhớ dùng kết quả để compiler không xóa mất vòng lặp.

### Khi nào dùng

Hiếm. Chỉ khi cần đúng những thứ này:

- Iterator phải **còn dùng được** sau khi thêm, xóa ở chỗ khác.
- Chuyển nút giữa các danh sách bằng `splice` mà không copy.

Ví dụ kinh điển là **LRU cache**: một `list` giữ thứ tự dùng gần đây, và một `unordered_map` từ khóa tới iterator trong `list`. Cả đọc lẫn ghi đều O(1).

**`std::forward_list`** là danh sách liên kết **đơn**: mỗi nút chỉ có một con trỏ, nên đỡ tốn 8 byte mỗi nút. Đổi lại chỉ đi được một chiều, chỉ chèn được **sau** một vị trí (`insert_after`), và không có `size()`, vì đếm số nút là O(n). Dùng khi có rất nhiều danh sách mà phần lớn rỗng hoặc rất ngắn, ví dụ các ngăn của một bảng băm.

### Lỗi hay gặp

**Chọn `list` vì "chèn giữa là O(1)".** Chỉ đúng khi **đã có iterator** ở chỗ cần chèn. Phải đi tìm chỗ đó thì vẫn O(n), và là O(n) chậm.

## 5. Khi nào con trỏ và iterator bị hỏng

### Là gì

**Invalidation**: sau một thao tác trên container, con trỏ, tham chiếu hoặc iterator bạn đang giữ không còn trỏ vào thứ hợp lệ nữa. Dùng tiếp là UB. Đây là lỗi hay gặp nhất với `vector`.

### Cách dùng

```cpp bad run asan expect=heap-use-after-free
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int& first = v[0];
    v.push_back(4);               // hết chỗ: chuyển sang khối mới, trả khối cũ
    std::cout << first << "\n";   // first vẫn trỏ vào khối cũ
}
```

Chương trình có thể vẫn in ra 1 nếu bạn không bật công cụ kiểm tra, nên lỗi này hay lọt tới tay khách hàng.

### Bên dưới

Nhìn cách xếp trong bộ nhớ là tự suy ra được bảng này:

| Sau khi | vector | deque | list |
|---|---|---|---|
| thêm ở cuối | hỏng hết nếu phải chuyển nhà | iterator hỏng, tham chiếu còn | còn nguyên |
| chèn ở giữa | hỏng từ chỗ chèn về sau, hoặc hỏng hết | hỏng hết | còn nguyên |
| xóa ở giữa | hỏng từ chỗ xóa về sau | hỏng hết | chỉ phần tử bị xóa |

Vì sao `push_back` của `deque` làm hỏng iterator mà tham chiếu thì không? Phần tử không dời chỗ nên tham chiếu còn đúng. Nhưng iterator còn giữ vị trí trong **bảng khối**, mà bảng đó có thể phải thay bằng bảng lớn hơn.

### Lỗi hay gặp

**Thêm phần tử trong lúc đang duyệt.** `for (int x : v) v.push_back(x);` hỏng iterator ngay ở lần chuyển nhà đầu tiên.

**Xóa trong lúc duyệt rồi `++it`.** Phải dùng giá trị trả về: `it = v.erase(it);`, và chỉ `++it` khi không xóa. Gọn hơn là `std::erase_if(v, điều_kiện)` của C++20, và nhanh hơn: O(n) thay vì O(n²).

**Ba cách tránh lỗi này:** giữ **chỉ số** thay cho con trỏ, lấy tham chiếu **sau** khi thêm xong, hoặc `reserve` đủ chỗ từ đầu.

## 6. Kết hợp và so sánh

| | `array` | `vector` | `deque` | `list` |
|---|---|---|---|---|
| Bộ nhớ | liền khối, trong object | liền khối, trên heap | nhiều khối | từng nút rời |
| `x[i]` | O(1) | O(1) | O(1), chậm hơn chút | không có |
| Thêm ở cuối | không | O(1) khấu hao | O(1) | O(1) |
| Thêm ở đầu | không | O(n) | O(1) | O(1) |
| Chèn ở giữa | không | O(n) | O(n) | O(1) khi đã có iterator |
| Duyệt | rất nhanh | rất nhanh | khá nhanh | chậm |

**Chọn thế nào?** Trả lời theo thứ tự:

1. Kích thước cố định, nhỏ, biết lúc biên dịch? `std::array`.
2. Thêm hoặc lấy ở **đầu** dãy? `std::deque`.
3. Phải giữ iterator qua nhiều lần thêm, xóa? `std::list`.
4. Còn lại, tức là hầu hết: `std::vector`.

**`push_back` hay `emplace_back`?** `push_back` nhận một object có sẵn rồi copy hoặc move vào. `emplace_back` nhận **tham số của constructor** và dựng object ngay trong container. Đã có sẵn object thì hai cách như nhau.

**Một ví dụ dùng ba container, mỗi cái đúng việc.** Tính trung bình ba lần đo gần nhất:

```cpp run
#include <array>
#include <deque>
#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Reading {
    std::string name;
    double value;
    Reading(std::string n, double v) : name(std::move(n)), value(v) {}
};

int main() {
    const std::array<double, 5> input{10, 20, 30, 40, 50};    // cỡ cố định
    std::deque<double> window;  // thêm ở cuối, bỏ ở đầu
    std::vector<Reading> log;                                 // cất kết quả
    log.reserve(input.size());  // biết trước số lượng

    for (double x : input) {
        window.push_back(x);
        if (window.size() > 3) window.pop_front();
        double sum = 0;
        for (double w : window) sum += w;
        log.emplace_back("avg", sum / window.size());  // dựng ngay trong vector
    }
    for (const auto& r : log) std::cout << r.name << "=" << r.value << " ";
    std::cout << "\n";
}
```
```output
avg=10 avg=15 avg=20 avg=30 avg=40 
```

Thay `deque` bằng `vector` ở đây thì chương trình vẫn đúng, nhưng mỗi lần bỏ phần tử đầu là phải dời hai phần tử còn lại. Với cửa sổ 3 thì không đáng kể, với cửa sổ 100 nghìn thì rất khác.

## 7. Câu hỏi phỏng vấn

### [sc-array-vs-vector] [fresher] std::vector khác mảng thường và std::array thế nào?
@short
Mảng thường và `std::array` có kích thước cố định lúc biên dịch, dữ liệu nằm ngay tại chỗ khai báo. `std::vector` để dữ liệu trên heap và tự lớn lên. `std::array` tốt hơn mảng thường ở chỗ nó nhớ kích thước, copy được và không tự biến thành con trỏ.
@detail
- `int a[5]` truyền vào hàm sẽ thành `int*`, mất thông tin kích thước.
- `std::array<int, 5>` không tốn thêm byte nào so với mảng thường, có `size()`, so sánh được, dùng được với thuật toán STL.
- `std::vector<int>` thêm chi phí cấp phát heap, đổi lại kích thước linh hoạt.

Cả ba đều liền khối nên tốc độ truy cập gần như nhau.
@follow `v[i]` khác `v.at(i)` thế nào? :: `at` kiểm tra chỉ số và ném `std::out_of_range`. `[]` không kiểm tra, chỉ số sai là UB.
@trap Nói "vector chậm hơn mảng". Truy cập phần tử thì tương đương; khác biệt nằm ở lúc cấp phát.
@key
- array và mảng thường có kích thước cố định, vector thay đổi được
- vector để dữ liệu trên heap
- mảng thường bị decay thành con trỏ, array thì không
- cả ba đều liền khối

### [sc-size-capacity] [fresher] size và capacity của vector khác nhau thế nào? Còn reserve và resize?
@short
`size` là số phần tử đang có, `capacity` là số phần tử chứa được trước khi phải cấp phát lại. `reserve` chỉ tăng `capacity`, không tạo phần tử. `resize` thay đổi `size`, tạo thêm phần tử hoặc xóa bớt. Biết trước số lượng thì em gọi `reserve` để tránh cấp phát nhiều lần.
@detail
`reserve(n)` với n nhỏ hơn capacity hiện tại thì không làm gì. `clear()` đưa size về 0 nhưng capacity giữ nguyên, nên dùng lại vector rất rẻ.

Muốn trả bộ nhớ thật sự thì gọi `shrink_to_fit()`, nhưng chuẩn coi đó chỉ là lời đề nghị.
@follow Có nên gọi reserve trong vòng lặp trước mỗi lần thêm không? :: Không. Gọi `reserve(size() + 1)` mỗi lần có thể phá cơ chế nhân đôi, khiến lần nào cũng cấp phát lại, tổng chi phí thành O(n²).
@trap Viết `v.reserve(10); v[0] = 1;`. Đó là UB vì size vẫn bằng 0.
@key
- size là số phần tử, capacity là số chỗ đã cấp
- reserve không tạo phần tử
- resize thay đổi số phần tử
- reserve giúp tránh cấp phát lại

### [sc-growth] [junior] Chuyện gì xảy ra khi push_back vào vector đã đầy?
@short
Vector cấp một khối mới lớn hơn, thường gấp 1,5 hoặc 2 lần, chuyển các phần tử sang bằng move hoặc copy, rồi giải phóng khối cũ. Vì kích thước tăng theo cấp số nhân nên trung bình mỗi lần `push_back` vẫn là O(1) khấu hao. Mọi con trỏ, tham chiếu và iterator cũ đều hỏng.
@detail
Các bước: cấp khối mới, tạo phần tử mới trong khối đó, chuyển phần tử cũ, hủy phần tử cũ, trả khối cũ.

Một lần `push_back` riêng lẻ có thể là O(n). Hệ thống cần độ trễ ổn định thì nên `reserve` trước.
@follow Vì sao nhân đôi mà không cộng thêm 10 chỗ mỗi lần? :: Cộng cố định thì cứ 10 lần thêm lại phải chuyển toàn bộ, tổng là O(n²). Nhân thì tổng số lần chuyển dưới 2n.
@trap Chỉ nói "O(1)" mà quên chữ khấu hao, hoặc quên nhắc iterator bị hỏng.
@key
- cấp khối mới lớn hơn
- move hoặc copy phần tử sang rồi giải phóng khối cũ
- O(1) khấu hao nhờ tăng theo cấp số nhân
- con trỏ và iterator cũ bị hỏng

### [sc-vector-vs-list] [junior] Khi nào dùng list thay cho vector?
@short
Hiếm khi. `list` thêm và xóa O(1) khi đã có iterator, và không làm hỏng iterator khác. Nhưng nó không truy cập ngẫu nhiên được, tốn bộ nhớ cho mỗi nút và rất kém về cache. Em dùng `list` khi cần giữ iterator ổn định, ví dụ LRU cache, hoặc cần `splice`.
@detail
Sai lầm hay gặp là nghĩ "xóa giữa nhiều thì dùng list". Muốn xóa ở giữa, bạn phải *tìm* tới đó trước, mà đi trong list là O(n) với một lần cache miss ở gần như mỗi nút. Dời vài nghìn `int` trong vector thường vẫn nhanh hơn.

Với object lớn hoặc không di chuyển được thì list có lợi hơn.
@follow LRU cache dùng cấu trúc gì? :: `std::list` giữ thứ tự dùng, cộng `unordered_map` từ khóa tới iterator trong list. Cả get và put đều O(1), vì `splice` đưa nút lên đầu mà không cấp phát và không làm hỏng iterator.
@trap Trả lời "thêm xóa nhiều thì dùng list" mà không nói tới chi phí tìm vị trí và cache.
@key
- list thêm xóa O(1) khi đã có iterator
- list không truy cập ngẫu nhiên
- list kém cache, tốn bộ nhớ mỗi nút
- iterator của list ổn định, ví dụ LRU

### [sc-emplace] [junior] push_back khác emplace_back thế nào?
@short
`push_back` nhận một object có sẵn rồi copy hoặc move vào vector. `emplace_back` nhận tham số của constructor và tạo object ngay trong vùng nhớ của vector, nên bỏ được object tạm. Nếu đã có sẵn object thì hai cách như nhau.
@detail
`v.emplace_back("abc", 3)` tạo thẳng phần tử. `v.push_back(Item("abc", 3))` tạo object tạm rồi move.

Với kiểu move rẻ như `std::string`, khác biệt thường nhỏ. `push_back` có ưu điểm là chỉ chấp nhận chuyển kiểu ngầm định, nên an toàn hơn.
@follow emplace_back có thể gây bất ngờ gì? :: Nó gọi được cả constructor `explicit`. Với `vector<vector<int>>`, `v.emplace_back(10)` tạo một vector 10 phần tử, trong khi `push_back(10)` sẽ báo lỗi biên dịch.
@trap Nói "emplace_back luôn nhanh hơn".
@key
- push_back copy hoặc move object có sẵn
- emplace_back tạo tại chỗ từ tham số constructor
- không khác gì khi object đã có sẵn

### [sc-noexcept] [middle] Vì sao move constructor nên có noexcept khi dùng với vector?
@short
Khi cấp lại, vector phải đảm bảo nếu có exception thì dữ liệu cũ còn nguyên. Nếu move có thể ném lỗi giữa chừng, một nửa phần tử đã bị chuyển đi và không khôi phục được. Nên vector chỉ move khi move là `noexcept`, nếu không thì copy.
@detail
Đây là *strong exception guarantee* của `push_back`. Thư viện dùng `std::move_if_noexcept` để quyết định.

Ngoại lệ: nếu kiểu không copy được, vector vẫn phải move và chấp nhận mất đảm bảo đó.

Hậu quả thực tế: quên một từ `noexcept` khiến mỗi lần vector lớn lên phải copy sâu toàn bộ, chậm đi nhiều mà không có cảnh báo nào.
@follow Kiểm tra bằng cách nào? :: `static_assert(std::is_nothrow_move_constructible_v<T>);`. Nếu dùng `= default` và mọi thành viên đều move noexcept thì compiler tự thêm noexcept.
@trap Nói "noexcept chỉ để tối ưu nhỏ" hoặc "chỉ là tài liệu cho người đọc".
@key
- vector phải giữ dữ liệu cũ nguyên vẹn khi có exception
- move có thể ném thì vector chuyển sang copy
- noexcept cho phép dùng move khi cấp lại

### [sc-deque] [middle] deque được cài đặt thế nào? Khi nào chọn deque?
@short
deque gồm nhiều khối cùng cỡ và một bảng con trỏ tới các khối. Thêm ở đầu hay cuối chỉ cần thêm khối mới, không phải chuyển phần tử cũ. Truy cập `[i]` vẫn O(1) nhưng phải qua hai bước. Em chọn deque khi cần thêm bớt ở cả hai đầu, như hàng đợi.
@detail
`std::queue` và `std::stack` mặc định dùng deque.

Truy cập phần tử i: tính khối (chia), tính vị trí trong khối (lấy dư), đọc bảng, rồi đọc dữ liệu. Vì vậy chậm hơn vector khi duyệt dày.

Dữ liệu không liền khối nên không có `data()`, không truyền được cho API của C.
@follow Vì sao push_back của deque làm hỏng iterator nhưng không hỏng tham chiếu? :: Phần tử không bị dời đi nên tham chiếu còn đúng. Nhưng iterator giữ cả vị trí trong bảng con trỏ, mà bảng đó có thể bị cấp lại.
@trap Nói "deque là danh sách liên kết".
@key
- nhiều khối cộng bảng con trỏ
- thêm hai đầu O(1), không dời phần tử
- truy cập ngẫu nhiên O(1) nhưng chậm hơn vector
- không liền khối

### [sc-invalidation] [middle] Khi nào iterator của vector bị hỏng?
@short
Khi vector cấp phát lại, mọi iterator, con trỏ và tham chiếu đều hỏng. Khi xóa hoặc chèn mà không cấp lại, chúng hỏng từ vị trí thay đổi tới cuối. Iterator `end()` hỏng sau bất kỳ lần thêm hay xóa nào.
@detail
Những thao tác có thể cấp lại: `push_back`, `emplace_back`, `insert`, `resize`, `reserve`, `shrink_to_fit`, và phép gán.

`swap` và move vector không làm hỏng iterator tới phần tử: chúng chuyển theo sang vector mới.
@follow Xóa phần tử trong lúc duyệt thì viết sao cho đúng? :: Dùng giá trị trả về: `it = v.erase(it);` và chỉ `++it` khi không xóa. Tốt hơn là `std::erase_if(v, pred)` của C++20, chỉ O(n) thay vì O(n²).
@trap Nói "gọi reserve rồi thì iterator không bao giờ hỏng". Chèn ở giữa vẫn làm hỏng.
@key
- cấp lại thì hỏng hết
- xóa hoặc chèn làm hỏng từ vị trí đó tới cuối
- nêu được cách xóa đúng khi duyệt

### [sc-contiguous] [senior] Vì sao vector duyệt nhanh hơn list nhiều lần dù cùng là O(n)?
@short
Big-O không tính chi phí mỗi lần truy cập bộ nhớ. Vector liền khối, mỗi cache line 64 byte chứa 16 `int`, prefetch hoạt động tốt, và compiler có thể vector hóa. List phải đi theo con trỏ, địa chỉ nút sau chỉ biết khi đọc xong nút trước, nên có thể bị cache miss ở gần như mỗi phần tử.
@detail
Con số để hình dung: đọc L1 khoảng 4 chu kỳ, đọc RAM khoảng 200 chu kỳ hoặc hơn.

Hiện tượng "phải đọc xong mới biết đi đâu" gọi là *pointer chasing*. Nó chặn cả prefetch lẫn khả năng chạy lệnh song song của CPU.

List vừa tạo liên tục thì các nút có khi nằm gần nhau nên đo nhỏ thấy ổn. Sau một thời gian thêm xóa, các nút rải rác và tốc độ giảm.
@follow Đo thế nào cho đúng? :: Biên dịch `-O2`, dữ liệu lớn hơn cache, trộn thứ tự nút, dùng kết quả để compiler không xóa vòng lặp, và xem số cache miss bằng `perf stat`.
@trap Dừng ở "cùng O(n) nên như nhau".
@key
- cache line và tính cục bộ
- prefetch hoạt động với dữ liệu liền khối
- pointer chasing của list
- Big-O bỏ qua hằng số

### [sc-latency] [senior] Hệ thống thời gian thực dùng vector bị giật mỗi khi vector lớn lên. Bạn xử lý thế nào?
@short
Nguyên nhân là lần `push_back` phải cấp lại tốn O(n) cộng thời gian của allocator. Em `reserve` theo mức tối đa lúc khởi động. Nếu không có mức tối đa, em dùng deque hoặc danh sách các khối cố định để không phải chuyển phần tử cũ. Nếu có mức tối đa nhỏ thì dùng mảng cố định hoặc ring buffer.
@detail
Các hướng, từ đơn giản tới phức tạp:

1. `reserve` và dùng lại vector bằng `clear()` thay vì tạo mới.
2. Ring buffer cỡ cố định, có chính sách khi đầy: bỏ dữ liệu cũ hoặc từ chối.
3. Cấu trúc theo khối: không bao giờ chuyển phần tử.
4. Allocator riêng, như `std::pmr::monotonic_buffer_resource`, để tránh khóa và system call.

`reserve` chưa chạm vào trang nhớ, nên lần ghi đầu vẫn có page fault. Cần chặt hơn thì ghi trước vào vùng đó.
@follow O(1) khấu hao có đủ cho hệ thống thời gian thực không? :: Không. Khấu hao nói về trung bình, còn thời gian thực cần giới hạn cho trường hợp xấu nhất.
@trap Trả lời "đổi sang list". List cấp phát ở mỗi lần thêm nên độ trễ còn khó đoán hơn.
@key
- nguyên nhân là cấp lại và chuyển phần tử O(n)
- reserve trước
- cấu trúc theo khối, deque hoặc ring buffer
- khấu hao không đảm bảo trường hợp xấu nhất

## 8. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Mặc định dùng `vector`; muốn dùng thứ khác phải có lý do.
2. `reserve` tạo chỗ, `resize` tạo phần tử.
3. `push_back` là O(1) **khấu hao**, và có thể làm hỏng mọi con trỏ.
4. Move constructor phải `noexcept` thì vector mới dùng.
5. List thua vector vì cache, không phải vì Big-O.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| contiguous | cừn-TI-ghiu-ợs | A vector stores its elements contiguously. |
| amortized | A-mơ-taizd | push_back is amortized constant time. |
| reallocation | ri-a-lơ-KÊY-shừn | Reallocation invalidates all iterators. |
| invalidate | in-VA-li-đêyt | Erasing invalidates iterators after that point. |
| cache locality | kash lâu-KA-li-ti | Vectors have much better cache locality than lists. |

**Đọc thêm:** [std::vector, cppreference](https://en.cppreference.com/w/cpp/container/vector) · [Bảng iterator invalidation](https://en.cppreference.com/w/cpp/container#Iterator_invalidation) · [Vector, hackingcpp](https://hackingcpp.com/cpp/std/vector.html)
