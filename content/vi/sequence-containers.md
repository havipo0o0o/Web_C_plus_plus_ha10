# vector, array, deque, list
@hook Bốn container này đều giữ phần tử theo thứ tự bạn đặt vào, nhưng xếp chúng trong bộ nhớ rất khác nhau. Cách xếp đó quyết định thao tác nào nhanh và khi nào con trỏ của bạn bị hỏng.

## 1. Định nghĩa và cách hoạt động

- **`std::array<T, N>`**: mảng cố định N phần tử, nằm ngay trong object.
- **`std::vector<T>`**: mảng liền khối trên heap, tự lớn lên khi đầy.
- **`std::deque<T>`**: nhiều khối nhỏ cùng cỡ, có một bảng con trỏ dẫn tới từng khối.
- **`std::list<T>`**: danh sách liên kết đôi, mỗi phần tử là một nút riêng trên heap.

### Bên dưới: vector lớn lên thế nào

Object `vector` chỉ có ba con trỏ (24 byte trên máy 64 bit): đầu dữ liệu, cuối phần đang dùng, cuối vùng đã cấp. Từ đó suy ra `size` (đang có bao nhiêu) và `capacity` (chứa được bao nhiêu trước khi phải cấp lại).

```diagram vector-growth
1. Vector đầy: `size` bằng `capacity`. Object nằm trên stack, dữ liệu nằm trên heap.
2. `push_back(5)`: hết chỗ nên cấp khối mới lớn hơn, rồi đặt phần tử mới vào đúng vị trí của nó.
3. Chuyển các phần tử cũ sang, đổi con trỏ sang khối mới.
4. Giải phóng khối cũ. Mọi con trỏ, tham chiếu, iterator tới khối cũ giờ đều **treo**.
```

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::size_t last = 0;
    for (int i = 0; i < 10; ++i) {
        v.push_back(i);
        if (v.capacity() != last) {
            last = v.capacity();
            std::cout << last << " ";
        }
    }
    std::cout << "\n";
}
```
```output
1 2 4 8 16
```

GCC và Clang (libstdc++, libc++) nhân đôi, MSVC nhân 1,5. Chuẩn chỉ yêu cầu `push_back` là **O(1) khấu hao** (amortized), nên hệ số phải là phép nhân. Nếu mỗi lần chỉ cộng thêm một lượng cố định, tổng chi phí của n lần thêm sẽ là O(n²).

Vì sao khấu hao là O(1)? Với hệ số 2, tổng số lần chuyển phần tử khi thêm n phần tử nhỏ hơn 1 + 2 + 4 + ... + n, tức dưới 2n. Chia cho n lần thêm thì mỗi lần là hằng số.

### Bên dưới: vì sao vector thường thắng list

CPU đọc bộ nhớ theo **cache line**, thường 64 byte. Đọc một `int` trong vector là kéo theo 15 `int` kế tiếp, và bộ prefetch đoán được bạn sẽ đi tiếp. Với `list`, mỗi nút ở một chỗ, CPU phải đợi đọc xong nút này mới biết địa chỉ nút sau.

Mỗi nút `list<int>` còn tốn hai con trỏ (16 byte) cho 4 byte dữ liệu, chưa kể phần quản lý của allocator.

## 2. Cách dùng và lưu ý

- **Mặc định dùng `vector`.**
- Biết trước số lượng thì gọi `reserve(n)` để chỉ cấp phát một lần.
- Kích thước cố định, nhỏ, biết lúc biên dịch: `std::array`.
- Thêm, bớt ở **cả hai đầu**: `deque`.
- Cần iterator còn dùng được khi thêm, xóa chỗ khác, hoặc chuyển nút giữa hai danh sách bằng `splice`: `list`.

### Lỗi 1: giữ tham chiếu rồi push_back

```cpp bad run asan expect=heap-use-after-free
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int& first = v[0];
    v.push_back(4);               // cấp khối mới, khối cũ bị giải phóng
    std::cout << first << "\n";   // first trỏ vào khối cũ
}
```

Cách sửa: dùng chỉ số thay cho tham chiếu, lấy tham chiếu **sau** khi thêm xong, hoặc `reserve` đủ chỗ từ đầu.

### Lỗi 2: nhầm reserve với resize

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a, b;
    a.reserve(5);   // chỉ có chỗ, chưa có phần tử
    b.resize(5);    // có 5 phần tử bằng 0
    std::cout << a.size() << " " << b.size() << "\n";
    a.push_back(7);
    b.push_back(7);
    std::cout << a.size() << " " << b.size() << "\n";
}
```
```output
0 5
1 6
```

Sau `reserve(5)`, viết `a[0] = 7` là UB vì chưa có phần tử nào.

### Lỗi 3: move constructor thiếu noexcept

Khi chuyển phần tử sang khối mới, `vector` chỉ dùng move nếu move **không ném exception**. Nếu không chắc, nó copy, để khi có lỗi giữa chừng thì khối cũ còn nguyên.

```cpp run
#include <iostream>
#include <vector>

struct Slow {
    Slow() = default;
    Slow(const Slow&) { std::cout << "copy "; }
    Slow(Slow&&) { std::cout << "move "; }
};
struct Fast {
    Fast() = default;
    Fast(const Fast&) { std::cout << "copy "; }
    Fast(Fast&&) noexcept { std::cout << "move "; }
};

int main() {
    std::vector<Slow> a(1);
    a.reserve(10);
    std::vector<Fast> b(1);
    b.reserve(10);
    std::cout << "\n";
}
```
```output
copy move 
```

### Lỗi 4: `vector<bool>` không phải vector bình thường

`std::vector<bool>` nén mỗi giá trị vào 1 bit. `v[0]` trả về một object đại diện, không phải `bool&`, nên `bool& x = v[0];` không biên dịch được, còn `auto x = v[0];` thì vẫn dính với vector. Cần mảng cờ bình thường thì dùng `std::vector<char>` hoặc `std::bitset`.

## 3. So sánh

| | array | vector | deque | list |
|---|---|---|---|---|
| Bộ nhớ | liền khối, trong object | liền khối, trên heap | nhiều khối | từng nút rời |
| Truy cập `[i]` | O(1) | O(1) | O(1), chậm hơn vector | không có |
| Thêm cuối | không | O(1) khấu hao | O(1) | O(1) |
| Thêm đầu | không | O(n) | O(1) | O(1) |
| Thêm giữa | không | O(n) | O(n) | O(1) nếu đã có iterator |
| Tận dụng cache | rất tốt | rất tốt | khá | kém |

| Sau khi | vector | deque | list |
|---|---|---|---|
| `push_back` | hỏng hết nếu phải cấp lại | iterator hỏng, tham chiếu còn | còn nguyên |
| xóa ở giữa | hỏng từ chỗ xóa tới cuối | hỏng hết | chỉ hỏng phần tử bị xóa |

| | `size()` | `capacity()` | `reserve(n)` | `resize(n)` | `shrink_to_fit()` |
|---|---|---|---|---|---|
| Ý nghĩa | số phần tử đang có | số chỗ đã cấp | cấp sẵn chỗ | đổi số phần tử | xin trả lại chỗ thừa, không bắt buộc |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
