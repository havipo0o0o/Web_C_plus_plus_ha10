# map và unordered_map
@hook Cả hai đều tra giá trị theo khóa. `map` giữ khóa theo thứ tự bằng một cây cân bằng, `unordered_map` bỏ thứ tự để đổi lấy tốc độ nhờ bảng băm.

## Tổng quan

Bạn có một danh bạ: từ **tên** tìm ra **số điện thoại**. Để trong `vector` thì phải dò từng người, một triệu người là một triệu lần so. Có hai cách làm nhanh hơn nhiều:

- **Danh bạ giấy sắp theo vần.** Mở ở giữa, so tên, bỏ đi nửa sai, rồi lặp lại. Một triệu người chỉ cần khoảng 20 lần so. Đó là ý tưởng của `std::map`.
- **Tủ nhiều ngăn kéo.** Từ tên tính ra ngay số ngăn, mở thẳng ngăn đó. Đó là `std::unordered_map`. Nhanh hơn nữa, nhưng các ngăn không theo vần gì cả.

```map
std::map :: Khóa luôn theo thứ tự, nhờ một cây cân bằng.
std::unordered_map :: Từ khóa tính ra chỗ để. Nhanh, không có thứ tự.
Hàm băm và đụng độ :: Hai khóa rơi vào cùng một ngăn thì sao?
Load factor và rehash :: Tủ chật thì đổi sang tủ lớn hơn.
Khóa tự viết :: Dùng struct của bạn làm khóa.
set và vector đã sắp :: Hai lựa chọn hay bị quên.
```

## 1. std::map

### Là gì

`std::map<K, V>` giữ các cặp khóa và giá trị, **luôn sắp theo khóa**. Tìm, thêm, xóa đều O(log n). Mỗi khóa chỉ xuất hiện một lần.

### Cách dùng

```cpp run
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"pear", 3}, {"apple", 5}, {"melon", 1}};
    stock["kiwi"] = 8;                      // thêm
    stock["apple"] = 6;                     // ghi đè
    stock.erase("pear");

    for (const auto& [name, qty] : stock)   // luôn theo thứ tự khóa
        std::cout << name << "=" << qty << " ";
    std::cout << "\n";

    auto it = stock.lower_bound("b");       // khóa đầu tiên không nhỏ hơn "b"
    std::cout << it->first << " " << stock.begin()->first << "\n";
}
```
```output
apple=6 kiwi=8 melon=1 
kiwi apple
```

Hai việc cuối, tìm theo khoảng (`lower_bound`) và lấy khóa nhỏ nhất (`begin()`), là thứ mà bảng băm không làm được.

### Bên dưới

Thư viện nào cũng dùng **cây đỏ đen**, một loại cây tìm kiếm nhị phân tự cân bằng:

```diagram rb-tree
1. Mọi khóa bên trái nhỏ hơn nút, mọi khóa bên phải lớn hơn. Hai màu là cách đánh dấu để cây tự giữ cho các nhánh dài gần bằng nhau.
2. Tìm `5`: lớn hơn 4 nên đi phải, nhỏ hơn 6 nên đi trái. Mỗi lần so bỏ được khoảng nửa cây.
3. Đọc từ trái sang phải là ra thứ tự tăng dần. Vì vậy duyệt `map` luôn có thứ tự.
4. Vì sao không dùng cây thường? Thêm khóa tăng dần thì nó thành một chuỗi dài, tìm kiếm thành O(n).
```

Mỗi phần tử là **một nút riêng trên heap**, giữ ba con trỏ (cha, trái, phải), màu và cặp dữ liệu. Với một triệu phần tử, một lần tìm đi qua khoảng 20 nút, và mỗi nút có thể là một lần chờ RAM.

### Khi nào dùng

- Cần duyệt theo thứ tự, tìm theo khoảng, lấy khóa nhỏ nhất hoặc lớn nhất.
- Cần thời gian ổn định: `map` không có trường hợp xấu O(n).

### Lỗi hay gặp

**`operator[]` lặng lẽ thêm phần tử.** Hỏi thăm một khóa chưa có là tạo luôn nó:

```cpp run
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apple", 5}};
    if (stock["mango"] == 0)                // vừa thêm "mango" với giá trị 0
        std::cout << "no mango\n";
    std::cout << stock.size() << "\n";
}
```
```output
no mango
2
```

| Cách tra | Khi khóa chưa có |
|---|---|
| `m[k]` | thêm phần tử mới, giá trị mặc định |
| `m.at(k)` | ném `std::out_of_range` |
| `m.find(k)` | trả về `m.end()` |
| `m.contains(k)` (C++20) | trả về `false` |

Vì `[]` có thể thêm nên nó không gọi được trên một `map` `const`.

**Tìm hai lần.** `if (m.contains(k)) use(m[k]);` đi từ gốc cây xuống hai lượt. Viết một lượt: `if (auto it = m.find(k); it != m.end()) use(it->second);`.

**Muốn sửa khóa.** Khóa là `const`, vì sửa nó sẽ phá thứ tự của cây. Từ C++17, dùng `extract` lấy nút ra, đổi khóa, rồi `insert` trở lại.

## 2. std::unordered_map

### Là gì

`std::unordered_map<K, V>` là một **bảng băm** (hash table). Từ khóa tính ra một con số, từ con số ra vị trí ngăn, rồi mở đúng ngăn đó. Tìm, thêm, xóa **trung bình O(1)**, xấu nhất O(n). Không có thứ tự.

### Cách dùng

```cpp run
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <unordered_map>

int main() {
    std::istringstream text("to be or not to be");
    std::unordered_map<std::string, int> count;
    for (std::string w; text >> w;) ++count[w];      // chưa có thì bắt đầu từ 0
    std::cout << count["to"] << " " << count.size() << "\n";

    // cần in theo thứ tự thì chép sang map
    std::map<std::string, int> sorted(count.begin(), count.end());
    for (const auto& [w, n] : sorted) std::cout << w << "=" << n << " ";
    std::cout << "\n";
}
```
```output
2 4
be=2 not=1 or=1 to=2 
```

Ở đây việc `[]` tự thêm phần tử lại là điều ta muốn: từ mới gặp lần đầu được tạo với giá trị 0 rồi `++` thành 1.

### Bên dưới

```diagram hash-table
1. Bảng là một mảng **bucket** (ngăn). Mỗi bucket dẫn tới các nút có cùng vị trí.
2. Thêm khóa `"cu"`: tính hash ra một số, rồi lấy dư theo số bucket để biết vị trí.
3. Bucket 3 đã có `"bo"`. Đây là **đụng độ** (collision), nút mới được nối thêm vào chuỗi.
4. Khi trung bình mỗi bucket có hơn 1 phần tử, bảng cấp mảng bucket lớn hơn và xếp lại mọi nút. Đó là **rehash**.
```

Hai phần sau nói kỹ về bước 3 và bước 4.

### Khi nào dùng

Chỉ cần tra theo khóa, số phần tử nhiều, không quan tâm thứ tự. Đây là lựa chọn cho phần lớn việc tra cứu.

### Lỗi hay gặp

**Trông chờ vào thứ tự duyệt.** Thứ tự có thể đổi sau mỗi lần thêm và khác nhau giữa các thư viện. Test so sánh kết quả in ra sẽ lúc đúng lúc sai.

**Nhiều thread cùng dùng.** Nhiều thread cùng **đọc** thì an toàn. Chỉ cần một thread ghi là phải có khóa bảo vệ. Cẩn thận: `m[key]` trông như đọc nhưng có thể thêm phần tử, tức là **ghi**. Dùng `find` hoặc `at` khi chỉ đọc.

## 3. Hàm băm và đụng độ

### Là gì

**Hàm băm** biến một khóa thành một số nguyên. Nó phải thỏa hai điều: cùng một khóa luôn ra cùng một số, và các khóa khác nhau nên ra những số rải đều.

**Đụng độ** là khi hai khóa khác nhau rơi vào cùng một ngăn. Không tránh hẳn được, vì số ngăn có hạn còn khóa thì vô vàn. `unordered_map` cho phép một ngăn chứa nhiều phần tử, nối thành chuỗi.

### Cách dùng

Hàm băm tốt hay kém khác nhau thế nào? Thử thêm 1000 khóa vào hai bảng, một bảng dùng hàm băm luôn trả về 1:

```cpp run
#include <cstddef>
#include <iostream>
#include <unordered_map>

struct BadHash {
    // khóa nào cũng ra cùng một số
    std::size_t operator()(int) const { return 1; }
};

template <class M>
std::size_t longest(const M& m) {  // ngăn đông nhất có mấy phần tử
    std::size_t best = 0;
    for (std::size_t b = 0; b < m.bucket_count(); ++b)
        if (m.bucket_size(b) > best) best = m.bucket_size(b);
    return best;
}

int main() {
    std::unordered_map<int, int> good;
    std::unordered_map<int, int, BadHash> bad;
    for (int i = 0; i < 1000; ++i) good[i] = bad[i] = i;
    std::cout << longest(good) << " " << longest(bad) << "\n";
}
```
```output
1 1000
```

Bảng thứ hai vẫn chạy đúng, nhưng cả 1000 phần tử nằm chung một ngăn. Mỗi lần tìm phải dò cả chuỗi: đây chính là trường hợp xấu nhất O(n).

### Bên dưới

Một lần tìm gồm ba bước: tính hash của khóa, mở ngăn, rồi so khóa bằng `==` với từng phần tử trong ngăn. Bước cuối là bắt buộc, vì hash bằng nhau chưa chắc khóa bằng nhau.

Tính hash cũng tốn thời gian: với chuỗi thì phải đọc hết mọi ký tự. Vì vậy với vài chục phần tử, `map` hoặc `vector` có khi nhanh hơn.

### Lỗi hay gặp

**Trộn hai trường bằng `^` trần.** `hash(x) ^ hash(y)` cho `(1, 2)` và `(2, 1)` cùng một số, và mọi điểm có `x` bằng `y` đều ra 0.

**Nhận khóa từ người lạ.** Kẻ xấu có thể gửi hàng loạt khóa cố ý trùng hash, làm server chậm lại thành O(n) mỗi lần tra (*hash flooding*). Phòng bằng hàm băm có thành phần ngẫu nhiên như SipHash, hoặc dùng `std::map`.

## 4. Load factor và rehash

### Là gì

**Load factor** = số phần tử chia số ngăn, tức trung bình mỗi ngăn có mấy phần tử. Vượt quá mức cho phép (mặc định 1.0) thì bảng xin một mảng ngăn lớn hơn và xếp lại mọi phần tử. Việc đó gọi là **rehash**.

### Cách dùng

```cpp run varies
#include <cstddef>
#include <iostream>
#include <unordered_map>

int main() {
    std::unordered_map<int, int> m;
    std::size_t last = 0;
    for (int i = 0; i < 1000; ++i) {
        m[i] = i;
        if (m.bucket_count() != last) std::cout << (last = m.bucket_count()) << " ";
    }
    std::cout << "\n";

    std::unordered_map<int, int> r;
    r.reserve(1000);                        // xin đủ ngăn ngay từ đầu
    std::size_t before = r.bucket_count();
    for (int i = 0; i < 1000; ++i) r[i] = i;
    std::cout << (before == r.bucket_count()) << "\n";     // không rehash lần nào
}
```
```output
13 29 59 127 257 541 1109 
1
```

Dòng đầu là những lần đổi tủ. Mỗi lần khoảng gấp đôi, nên giống `vector`: một lần rehash tốn O(n) nhưng hiếm, trung bình mỗi lần thêm vẫn O(1).

### Bên dưới

Khi rehash, các **nút không bị dời đi**, chỉ được nối lại vào ngăn mới. Từ đó suy ra:

- **Con trỏ và tham chiếu** tới phần tử vẫn đúng.
- **Iterator** thì hỏng.

Cái giá của lời hứa đó: mỗi phần tử phải là một nút riêng trên heap, nên `unordered_map` cũng không thân thiện với cache. Nó chỉ ít bước hơn `map`.

### Khi nào dùng

Biết trước số lượng thì gọi `reserve(n)`. Hạ `max_load_factor` xuống thì ít đụng độ hơn nhưng tốn bộ nhớ hơn, chỉ làm khi đã đo và thấy có lợi.

### Lỗi hay gặp

**Giữ iterator rồi thêm phần tử.** Lần thêm đó có thể gây rehash và iterator hỏng. Giữ con trỏ tới giá trị thì được.

## 5. Khóa tự viết

### Là gì

Muốn dùng struct của bạn làm khóa thì phải trả lời giúp container:

- `map` hỏi: "cái nào nhỏ hơn?". Cần phép `<`.
- `unordered_map` hỏi: "hai cái có bằng nhau không?" và "số băm là bao nhiêu?". Cần `==` và hàm băm.

Có một quy tắc bắt buộc: **hai khóa bằng nhau phải có hash bằng nhau**.

### Cách dùng

```cpp run
#include <compare>
#include <cstddef>
#include <functional>
#include <iostream>
#include <map>
#include <string>
#include <unordered_map>

struct Point {
    int x, y;
    auto operator<=>(const Point&) const = default;  // C++20: có luôn cả < và ==
};
struct PointHash {
    std::size_t operator()(const Point& p) const {
        std::size_t h = std::hash<int>{}(p.x);
        return h * 31 + std::hash<int>{}(p.y);          // (1, 2) khác (2, 1)
    }
};

int main() {
    std::map<Point, std::string> a;                       // cần <
    std::unordered_map<Point, std::string, PointHash> b;  // cần == và hash
    a[{1, 0}] = b[{1, 0}] = "east";
    a[{0, 1}] = b[{0, 1}] = "north";
    std::cout << a.begin()->second << " " << b.at({1, 0}) << "\n";
}
```
```output
north east
```

Trước C++20 phải tự viết `operator<` hoặc `operator==`. Với nhiều trường, cách gọn là `std::tie(x, y) < std::tie(o.x, o.y)`.

### Lỗi hay gặp

**Hash và `==` nhìn vào những thứ khác nhau.** Ví dụ `==` coi `"An"` và `"an"` là một, còn hàm băm thì phân biệt hoa thường. Hai khóa "bằng nhau" rơi vào hai ngăn khác nhau, và bạn tìm không ra thứ vừa thêm vào.

**Hàm so sánh của `map` dùng `<=`.** Với `map`, "không ai nhỏ hơn ai" nghĩa là bằng nhau. Dùng `<=` thì một khóa lại nhỏ hơn chính nó, cây rối loạn, và đó là UB. Luôn dùng `<`.

## 6. set và vector đã sắp

### Là gì

- **`std::set`** và **`std::unordered_set`**: giống hai `map` ở trên nhưng chỉ có khóa. Dùng để hỏi "đã gặp cái này chưa?".
- **`std::multimap`**, **`std::multiset`**: cho phép nhiều phần tử cùng khóa.
- **`std::vector` đã sắp** cộng tìm nhị phân: không phải container tra cứu, nhưng nhiều khi thắng cả hai loại `map`.

### Cách dùng

```cpp run
#include <algorithm>
#include <iostream>
#include <unordered_set>
#include <vector>

int main() {
    std::unordered_set<int> seen;
    for (int x : {4, 7, 4, 9, 7})
        if (!seen.insert(x).second)  // insert cho biết đã có hay chưa
            std::cout << "again " << x << "\n";

    std::vector<int> v{30, 10, 20};
    std::sort(v.begin(), v.end());
    std::cout << std::binary_search(v.begin(), v.end(), 20) << "\n";
}
```
```output
again 4
again 7
1
```

### Bên dưới

Vì sao `vector` đã sắp nhanh? Số bước vẫn là log n như cây, nhưng dữ liệu liền khối: những bước cuối nằm trong cùng một cache line. Nó cũng gọn hơn nhiều. Một nút `map<int, int>` của GCC tốn 40 byte cho 8 byte dữ liệu, chưa kể phần của allocator. Trong `vector` thì chỉ 8 byte.

### Khi nào dùng

Dữ liệu nạp một lần rồi chủ yếu đọc (bảng cấu hình, từ điển), hoặc chỉ có vài chục phần tử.

### Lỗi hay gặp

**Chèn từng phần tử vào `vector` đã sắp.** Mỗi lần chèn phải dời phần sau, tổng O(n²). Hãy thêm hết rồi `sort` một lần.

## 7. Kết hợp và so sánh

| | `map` | `unordered_map` | `vector` đã sắp |
|---|---|---|---|
| Cấu trúc | cây đỏ đen | bảng băm nối chuỗi | mảng liền khối |
| Tìm | O(log n) | O(1) trung bình, O(n) xấu nhất | O(log n), rất thân thiện cache |
| Thêm, xóa | O(log n) | O(1) trung bình | O(n) |
| Duyệt theo thứ tự | có | không | có |
| Khóa cần có | `<` | `==` và hash | `<` |
| Sau khi thêm | mọi thứ còn đúng | iterator hỏng nếu rehash | hỏng |

**Chọn thế nào?** Cần thứ tự hoặc tìm theo khoảng: `map`. Chỉ tra theo khóa: `unordered_map`. Nạp một lần rồi đọc: `vector` đã sắp.

**Bốn cách thêm:**

| Cách viết | Khi khóa đã có |
|---|---|
| `m[k] = v` | ghi đè. Giá trị phải tạo mặc định được |
| `m.insert({k, v})` | giữ giá trị cũ |
| `m.insert_or_assign(k, v)` | ghi đè |
| `m.try_emplace(k, ...)` | giữ giá trị cũ, và không tạo giá trị thừa |

`try_emplace` hợp khi giá trị đắt hoặc chỉ move được như `unique_ptr`.

**Một ví dụ dùng cả hai loại.** Danh sách người dùng cần hai kiểu tra: theo mã thì nhanh, theo tên thì có thứ tự.

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <unordered_map>

struct User { std::string name; int age; };

class Directory {
    std::unordered_map<int, User> byId;      // tra theo mã: không cần thứ tự
    std::map<std::string, int> byName;       // liệt kê theo tên: cần thứ tự
public:
    bool add(int id, const std::string& name, int age) {
        auto [it, added] = byId.try_emplace(id, User{name, age});
        if (added) byName[name] = id;
        return added;                        // mã đã có thì không ghi đè
    }
    // dùng find thay cho [] nên hàm là const được
    const User* find(int id) const {
        auto it = byId.find(id);
        return it == byId.end() ? nullptr : &it->second;
    }
    void printFrom(const std::string& start) const {
        for (auto it = byName.lower_bound(start); it != byName.end(); ++it)
            std::cout << it->first << " ";
        std::cout << "\n";
    }
};

int main() {
    Directory d;
    d.add(7, "Minh", 30);
    d.add(3, "An", 25);
    d.add(9, "Chi", 41);
    std::cout << d.add(3, "Other", 1) << " " << d.find(3)->name << " "
              << (d.find(5) == nullptr) << "\n";
    d.printFrom("B");                        // những tên từ vần B trở đi
}
```
```output
0 An 1
Chi Minh 
```

`find` trả về con trỏ tới phần tử trong `byId`. Con trỏ đó vẫn đúng khi thêm người khác, vì rehash không dời các nút. Đổi `byId` thành `vector` thì lời hứa đó mất.

## 8. Câu hỏi phỏng vấn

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

## 9. Trước khi vào phòng phỏng vấn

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
