# map và unordered_map
@hook Cả hai đều tra giá trị theo khóa. `map` giữ khóa theo thứ tự bằng một cây cân bằng, `unordered_map` bỏ thứ tự để đổi lấy tốc độ nhờ bảng băm.

## 1. Định nghĩa và cách hoạt động

- **`std::map<K, V>`**: các cặp khóa, giá trị được sắp theo khóa. Tìm, thêm, xóa đều O(log n). Thực tế là **cây đỏ đen**.
- **`std::unordered_map<K, V>`**: bảng băm. Tìm, thêm, xóa trung bình O(1), xấu nhất O(n). Không có thứ tự.
- `set` và `unordered_set` giống hệt, chỉ là không có giá trị đi kèm.

### Bên dưới: map

Mỗi phần tử là một nút trên heap, chứa con trỏ tới cha, con trái, con phải, màu và cặp dữ liệu. Cây đỏ đen tự cân bằng nên chiều cao không quá khoảng 2·log₂(n). Với 1 triệu phần tử, một lần tìm đi qua khoảng 20 nút, và mỗi nút có thể là một lần cache miss.

### Bên dưới: unordered_map

```diagram hash-table
1. Bảng là một mảng **bucket**. Mỗi bucket dẫn tới các nút có cùng vị trí.
2. Thêm khóa `"cu"`: tính hash ra một số, rồi lấy dư theo số bucket để biết vị trí.
3. Bucket 3 đã có `"bo"`. Đây là **đụng độ** (collision), nút mới được nối thêm vào chuỗi.
4. Khi trung bình mỗi bucket có hơn 1 phần tử, bảng cấp mảng bucket lớn hơn và xếp lại mọi nút. Đó là **rehash**.
```

**Load factor** = số phần tử / số bucket. Mặc định, vượt quá 1.0 thì rehash. Một lần rehash tốn O(n) nhưng hiếm, nên trung bình thêm vẫn là O(1) khấu hao.

Chuẩn C++ buộc các phần tử phải nằm trong nút riêng để tham chiếu không bị hỏng khi rehash. Vì vậy `unordered_map` cũng không thân thiện với cache; nó chỉ ít bước hơn `map`.

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <unordered_map>

int main() {
    std::map<std::string, int> m{{"mit", 3}, {"cam", 5}, {"oi", 1}};
    for (const auto& [name, qty] : m) std::cout << name << "=" << qty << " ";
    std::cout << "\n";

    std::unordered_map<std::string, int> u(m.begin(), m.end());
    std::cout << u.at("cam") << " " << u.count("xoai") << "\n";
}
```
```output
cam=5 mit=3 oi=1 
5 0
```

## 2. Cách dùng và lưu ý

- Cần duyệt **theo thứ tự**, tìm khoảng (`lower_bound`), lấy khóa nhỏ nhất: `map`.
- Chỉ cần tra nhanh theo khóa: `unordered_map`.
- Ít phần tử, hoặc tạo một lần rồi chỉ đọc: `vector` đã sắp cộng tìm nhị phân thường nhanh hơn cả hai.
- Biết trước số lượng: gọi `reserve(n)` cho `unordered_map` để tránh rehash.

### Lỗi 1: `operator[]` lặng lẽ thêm phần tử

```cpp run
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"cam", 5}};
    if (stock["xoai"] == 0) std::cout << "none\n";   // đã thêm "xoai"
    std::cout << stock.size() << "\n";
}
```
```output
none
2
```

Chỉ muốn kiểm tra thì dùng `find`, `contains` (C++20) hoặc `at`. Vì `[]` có thể thêm nên nó không gọi được trên map `const`.

### Lỗi 2: tra hai lần

`if (m.contains(k)) use(m[k]);` tìm hai lần. Tìm một lần là đủ:

```cpp good run
#include <iostream>
#include <map>

int main() {
    std::map<int, int> m{{1, 10}};
    if (auto it = m.find(1); it != m.end())
        std::cout << it->second << "\n";
}
```
```output
10
```

### Lỗi 3: khóa tự định nghĩa thiếu hash hoặc so sánh sai

`map` cần so sánh `<`. `unordered_map` cần `==` **và** hàm băm. Quy tắc bắt buộc: **hai khóa bằng nhau phải có hash bằng nhau**. Vi phạm thì tìm không ra phần tử vừa thêm.

```cpp run
#include <iostream>
#include <unordered_map>

struct Point {
    int x, y;
    bool operator==(const Point&) const = default;
};
struct PointHash {
    std::size_t operator()(const Point& p) const {
        std::size_t h = std::hash<int>{}(p.x);
        return h ^ (std::hash<int>{}(p.y) + 0x9e3779b9 + (h << 6) + (h >> 2));
    }
};

int main() {
    std::unordered_map<Point, const char*, PointHash> name;
    name[{0, 0}] = "origin";
    std::cout << name.at({0, 0}) << "\n";
}
```
```output
origin
```

Đừng viết `hash(x) ^ hash(y)` trần: `(1, 2)` và `(2, 1)` sẽ đụng nhau, và mọi điểm có x bằng y đều cho 0.

## 3. So sánh

| | map | unordered_map | vector đã sắp |
|---|---|---|---|
| Cấu trúc | cây đỏ đen | bảng băm nối chuỗi | mảng liền khối |
| Tìm | O(log n) | O(1) trung bình, O(n) xấu nhất | O(log n), cache tốt |
| Thêm, xóa | O(log n) | O(1) trung bình | O(n) |
| Duyệt theo thứ tự | có | không | có |
| Yêu cầu với khóa | `<` | `==` và hash | `<` |
| Iterator sau khi thêm | còn nguyên | hỏng nếu rehash, tham chiếu còn | hỏng |

| Cách thêm | Khi khóa đã có |
|---|---|
| `m[k] = v` | ghi đè (cần V tạo mặc định được) |
| `insert({k, v})` | giữ giá trị cũ |
| `insert_or_assign(k, v)` | ghi đè, không cần V tạo mặc định |
| `try_emplace(k, args...)` | giữ cũ, và không tạo V thừa |

## 4. Câu hỏi phỏng vấn

### [mh-diff] [fresher] map và unordered_map khác nhau thế nào?
@short
`map` giữ khóa theo thứ tự, dùng cây cân bằng, tìm kiếm O(log n). `unordered_map` dùng bảng băm, không có thứ tự, tìm kiếm trung bình O(1) nhưng xấu nhất O(n). Cần thứ tự hoặc tìm theo khoảng thì em chọn `map`, chỉ tra theo khóa thì chọn `unordered_map`.
@detail
Nói thêm yêu cầu với khóa: `map` cần phép `<`, `unordered_map` cần `==` và hàm băm.

Kiểu dựng sẵn và `std::string` đã có `std::hash`. Struct tự viết, kể cả `std::pair`, thì phải tự cung cấp.
@follow Vậy có nên luôn dùng unordered_map cho nhanh? :: Không. Với ít phần tử, map hoặc vector đã sắp có thể nhanh hơn, vì tính hash cũng tốn thời gian, nhất là với chuỗi dài. Ngoài ra map không có trường hợp xấu O(n) và cho kết quả duyệt ổn định.
@trap Nói "unordered_map luôn O(1)".
@key
- map có thứ tự, unordered_map không
- cây cân bằng O(log n) so với bảng băm O(1) trung bình
- unordered_map xấu nhất O(n)
- nêu được khi nào chọn loại nào

### [mh-bracket] [fresher] `m[key]` khác `m.at(key)` và `m.find(key)` thế nào?
@short
`m[key]` tự thêm một phần tử mặc định nếu khóa chưa có. `at` ném exception `out_of_range`. `find` trả về iterator, bằng `end()` nếu không có. Khi chỉ kiểm tra, em dùng `find` hoặc `contains` để không vô tình làm map to lên.
@detail
`[]` rất tiện để đếm: `++count[word];` hoạt động vì `int` mới được khởi tạo bằng 0.

`[]` cần V có constructor mặc định và map không `const`.
@follow Viết chương trình đếm số lần xuất hiện của mỗi từ? :: `std::unordered_map<std::string, int> c; for (std::string w; std::cin >> w;) ++c[w];`. Cần in theo thứ tự thì đổi sang std::map.
@trap Dùng `if (m[key])` để kiểm tra tồn tại.
@key
- [] tự thêm khi thiếu khóa
- at ném exception
- find trả về end()
- [] không dùng được trên map const

### [mh-tree] [junior] std::map được cài đặt bằng gì? Vì sao không dùng cây nhị phân tìm kiếm thường?
@short
Hầu hết thư viện dùng cây đỏ đen, là cây nhị phân tìm kiếm tự cân bằng. Cây thường mà thêm khóa theo thứ tự tăng dần sẽ thành một danh sách dài, tìm kiếm O(n). Cây đỏ đen giữ chiều cao cỡ log n nên luôn đảm bảo O(log n).
@detail
Chuẩn chỉ yêu cầu độ phức tạp, không bắt dùng cây đỏ đen.

So với AVL, cây đỏ đen cân bằng lỏng hơn: tìm chậm hơn chút nhưng thêm, xóa cần ít phép xoay hơn.
@follow Vì sao cơ sở dữ liệu dùng B-tree thay vì cây đỏ đen? :: B-tree chứa nhiều khóa trong một nút nên ít tầng, mỗi lần đọc đĩa hoặc cache line lấy được nhiều khóa. Cây nhị phân mỗi nút chỉ có một khóa.
@trap Nói "map dùng bảng băm giống dictionary trong Python".
@key
- cây đỏ đen, cây tìm kiếm tự cân bằng
- cây thường có thể suy biến thành danh sách O(n)
- chiều cao log n đảm bảo O(log n)

### [mh-collision] [junior] Đụng độ hash là gì và unordered_map xử lý ra sao?
@short
Là khi hai khóa khác nhau rơi vào cùng một bucket. `unordered_map` nối các phần tử cùng bucket thành chuỗi, rồi khi tìm thì so sánh từng khóa bằng `==`. Hash tốt giúp chuỗi ngắn nên trung bình O(1). Nếu mọi khóa rơi vào một bucket thì thành O(n).
@detail
Hai cách xử lý phổ biến:

- **Nối chuỗi** (chaining): `std::unordered_map` dùng cách này.
- **Địa chỉ mở** (open addressing): khi trùng thì tìm ô trống kế tiếp, dữ liệu liền khối nên cache tốt hơn. `absl::flat_hash_map` dùng cách này, đổi lại tham chiếu hỏng khi rehash.
@follow Kẻ tấn công có thể lợi dụng đụng độ không? :: Có. Gửi nhiều khóa cố ý trùng hash làm server chậm thành O(n) mỗi lần tra. Phòng bằng hàm băm có khóa ngẫu nhiên như SipHash, hoặc dùng std::map.
@trap Nói "đụng độ thì giá trị cũ bị ghi đè".
@key
- hai khóa khác nhau cùng bucket
- nối chuỗi và so sánh bằng ==
- xấu nhất O(n)

### [mh-rehash] [middle] Load factor và rehash là gì? Ảnh hưởng gì tới iterator?
@short
Load factor là số phần tử chia số bucket. Khi vượt ngưỡng, mặc định là 1, bảng cấp nhiều bucket hơn và xếp lại mọi phần tử, đó là rehash, tốn O(n). Rehash làm hỏng iterator nhưng không làm hỏng con trỏ và tham chiếu tới phần tử, vì các nút không bị dời.
@detail
Biết trước số lượng thì gọi `reserve(n)`. Nó tính số bucket cần theo load factor. Khác với `rehash(n)`, vốn nhận thẳng số bucket.

Với hệ thống nhạy độ trễ, một lần rehash trên bảng lớn có thể gây khựng thấy rõ.
@follow Có nên giảm max_load_factor không? :: Giảm thì ít đụng độ hơn nhưng tốn bộ nhớ và có thể kém cache hơn. Chỉ đổi khi đo thấy có lợi.
@trap Nói "rehash làm hỏng cả tham chiếu". Đó là của open addressing, không phải `std::unordered_map`.
@key
- load factor = số phần tử / số bucket
- vượt ngưỡng thì rehash O(n)
- iterator hỏng, tham chiếu còn
- reserve để tránh

### [mh-custom-key] [middle] Muốn dùng struct tự viết làm khóa thì cần gì?
@short
Với `map`, cần `operator<` hoặc hàm so sánh riêng tạo thành thứ tự chặt. Với `unordered_map`, cần `operator==` và hàm băm. Hai khóa bằng nhau bắt buộc phải có hash bằng nhau. Từ C++20, em khai báo `operator<=>` hoặc `operator==` bằng `= default` cho gọn.
@detail
So sánh nhiều trường trước C++20: `return std::tie(a.x, a.y) < std::tie(b.x, b.y);`.

*Strict weak ordering* nghĩa là: không có phần tử nào nhỏ hơn chính nó, và quan hệ có tính bắc cầu. Viết `<=` thay cho `<` là vi phạm, dẫn tới UB.
@follow Có sửa được khóa sau khi đã thêm vào map không? :: Không trực tiếp, vì khóa là const. Sửa khóa sẽ phá thứ tự cây. Từ C++17 dùng `extract` lấy nút ra, sửa khóa, rồi `insert` lại mà không cấp phát.
@trap Chỉ nói "cần overload ==" cho cả hai.
@key
- map cần < hoặc comparator
- unordered_map cần == và hash
- khóa bằng nhau thì hash bằng nhau
- strict weak ordering

### [mh-insert] [middle] insert, operator[], emplace và try_emplace khác nhau thế nào?
@short
`insert` và `try_emplace` không ghi đè khi khóa đã có, còn `m[k] = v` và `insert_or_assign` thì ghi đè. `m[k] = v` phải tạo giá trị mặc định rồi mới gán. `try_emplace` không tạo giá trị nếu khóa đã có, nên hợp khi giá trị đắt hoặc là `unique_ptr`.
@detail
`emplace` có thể tạo nút trước rồi mới phát hiện trùng và bỏ đi, nên tham số đã move vào có thể bị mất. `try_emplace` đảm bảo không đụng tới tham số khi khóa đã tồn tại.

`insert` trả về `pair<iterator, bool>`: `bool` cho biết có thêm thật hay không.
@follow Cách ngắn nhất để "thêm nếu chưa có và lấy tham chiếu"? :: `auto& ref = m.try_emplace(k).first->second;`, hoặc đơn giản là `m[k]` khi giá trị mặc định là đủ.
@trap Nói "insert ghi đè giá trị cũ".
@key
- insert và try_emplace không ghi đè
- [] và insert_or_assign ghi đè
- [] cần giá trị tạo mặc định được
- try_emplace không tạo giá trị thừa

### [mh-sorted-vector] [senior] Khi nào vector đã sắp thắng cả map lẫn unordered_map?
@short
Khi dữ liệu tạo một lần rồi chủ yếu đọc, hoặc khi số phần tử nhỏ. Vector liền khối nên tận dụng cache, không tốn con trỏ cho mỗi nút, và duyệt rất nhanh. Tìm nhị phân là O(log n) nhưng mỗi bước rẻ. Đổi lại thêm và xóa ở giữa là O(n).
@detail
Kiểu dùng: `push_back` hết, `sort`, bỏ trùng bằng `unique`, rồi tra bằng `lower_bound`.

C++23 có `std::flat_map` làm đúng việc này; trước đó có `boost::flat_map`.

Với vài chục phần tử, duyệt tuyến tính trên vector chưa sắp có khi còn nhanh hơn, vì nhánh dễ đoán và có thể vector hóa.
@follow Bộ nhớ khác nhau cỡ nào? :: Trên GCC 64 bit, một nút `map<int, int>` có 32 byte phần cây cộng 8 byte dữ liệu, chưa kể phần của allocator. Vector chỉ cần 8 byte cho mỗi cặp.
@trap Chỉ so Big-O mà không nói tới tỷ lệ đọc, ghi.
@key
- dữ liệu đọc nhiều, ít thay đổi, hoặc nhỏ
- liền khối nên cache tốt, ít bộ nhớ
- thêm và xóa O(n)
- nhắc lower_bound hoặc flat_map

### [mh-concurrent] [senior] Nhiều thread cùng đọc và ghi một unordered_map thì sao?
@short
Nhiều thread cùng đọc thì an toàn. Chỉ cần một thread ghi trong lúc thread khác truy cập là data race, tức UB. Thậm chí `m[key]` để đọc cũng có thể là ghi. Em bảo vệ bằng mutex, hoặc `shared_mutex` khi đọc nhiều hơn hẳn, và chia nhỏ thành nhiều map có khóa riêng nếu tranh chấp cao.
@detail
**Chia shard:** có N map, mỗi map một mutex, chọn theo hash của khóa. Hai thread chỉ chờ nhau khi trùng shard.

Cẩn thận: trả tham chiếu ra ngoài phạm vi khóa là lỗi, vì thread khác có thể xóa phần tử đó. Trả bản copy hoặc `shared_ptr`.

`shared_mutex` có chi phí riêng cao hơn mutex, nên vùng găng rất ngắn thì chưa chắc nhanh hơn.
@follow Hai thread ghi vào hai khóa khác nhau đã có sẵn thì sao? :: Nếu chỉ sửa giá trị qua `find` hoặc `at`, không thêm hay xóa phần tử, thì hai giá trị là hai object khác nhau nên không race. Dùng `[]` thì không được đảm bảo như vậy.
@trap Nói "khác khóa thì luôn an toàn".
@key
- chỉ đọc thì an toàn
- có ghi thì phải đồng bộ
- operator[] có thể là thao tác ghi
- shared_mutex hoặc chia shard

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. `map` là O(log n) có thứ tự; `unordered_map` là O(1) **trung bình**.
2. `m[k]` có thể thêm phần tử.
3. Khóa bằng nhau thì hash phải bằng nhau.
4. Rehash làm hỏng iterator, không hỏng tham chiếu.
5. Dữ liệu ít hoặc chỉ đọc: nghĩ tới `vector` đã sắp.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| hash collision | hash cơ-LI-zhừn | Two keys in the same bucket cause a collision. |
| load factor | lâud FAK-tơ | It rehashes when the load factor exceeds one. |
| red-black tree | red blak tri | std::map is usually a red-black tree. |
| worst case | WƠST kêys | The worst case is linear. |
| lookup | LÚK-ắp | Lookups are constant time on average. |

**Đọc thêm:** [std::map](https://en.cppreference.com/w/cpp/container/map) · [std::unordered_map](https://en.cppreference.com/w/cpp/container/unordered_map) · [std::hash](https://en.cppreference.com/w/cpp/utility/hash)
