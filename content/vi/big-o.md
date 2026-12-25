# Độ phức tạp Big-O
@hook Big-O cho biết thời gian hoặc bộ nhớ tăng ra sao khi dữ liệu lớn lên. Gần như mọi bài code trong phỏng vấn đều kết thúc bằng câu "độ phức tạp của cách này là bao nhiêu?".

## Tổng quan

Bạn viết một hàm tìm người trùng tên trong danh sách. Thử với 100 người thì xong ngay. Đưa lên hệ thống thật với một triệu người thì chạy cả tiếng. Code không có lỗi nào, chỉ là **số bước tăng quá nhanh**.

Đo bằng đồng hồ thì kết quả phụ thuộc máy, compiler và dữ liệu. Ta cần một cách nói đúng cho mọi máy: *dữ liệu gấp đôi thì việc phải làm gấp mấy lần?* Đó là Big-O.

Hãy hình dung việc tìm một tên trong danh bạ giấy. Lật từng trang thì danh bạ dày gấp đôi là mất gấp đôi thời gian. Mở ra ở giữa, bỏ đi nửa không chứa tên cần tìm, rồi lại mở giữa nửa còn lại, thì danh bạ dày gấp đôi chỉ thêm **một** lần mở.

```map
Big-O :: Số bước tăng nhanh tới đâu khi dữ liệu lớn lên.
Cách đếm số bước :: Nhìn vòng lặp mà tính ra Big-O.
Đếm bước của hàm đệ quy :: Vẽ cây gọi hàm rồi cộng từng tầng.
Tốt nhất, trung bình, xấu nhất :: Cùng một hàm nhưng có ba con số.
Chi phí khấu hao :: Thỉnh thoảng đắt, tính chung vẫn rẻ.
Độ phức tạp bộ nhớ :: Tốn thêm bao nhiêu RAM, kể cả stack.
```

## 1. Big-O

### Là gì

Gọi `n` là kích thước dữ liệu. **Big-O** là cách viết gọn tốc độ tăng của số bước theo `n`: chỉ giữ phần tăng nhanh nhất, và bỏ hằng số đứng trước.

Ví dụ một hàm làm `3n² + 10n + 7` bước. Với `n = 1000`, ba phần lần lượt là 3 000 000, 10 000 và 7. Phần `n²` chiếm hơn 99% nên hai phần kia không đáng kể. Số 3 cũng bỏ, vì nó thay đổi theo máy và theo cách viết. Hàm này là **O(n²)**, đọc là "ô n bình phương".

```diagram growth-rates
1. **O(1)** không phụ thuộc n. **O(log n)** tăng rất chậm: n gấp đôi chỉ thêm một bước.
2. **O(n)**: n gấp đôi thì việc gấp đôi. Thường là một vòng lặp.
3. **O(n log n)**: mức của các thuật toán sắp xếp tốt.
4. **O(n²)**: n gấp đôi thì việc gấp bốn. **O(2ⁿ)**: thêm **một** phần tử là việc gấp đôi.
```

### Cách dùng

Cách dễ hiểu nhất là cho `n` gấp đôi rồi xem số bước đổi thế nào:

```cpp run
#include <iostream>

long halving(int n) {                      // mỗi bước bỏ một nửa
    long c = 0;
    for (int i = n; i > 1; i /= 2) ++c;
    return c;
}
long oneLoop(int n) {
    long c = 0;
    for (int i = 0; i < n; ++i) ++c;
    return c;
}
long twoLoops(int n) {
    long c = 0;
    for (int i = 0; i < n; ++i)
        for (int j = 0; j < n; ++j) ++c;
    return c;
}

int main() {
    for (int n : {1000, 2000, 4000})
        std::cout << n << ": " << halving(n) << " | " << oneLoop(n) << " | " << twoLoops(n) << "\n";
}
```
```output
1000: 9 | 1000 | 1000000
2000: 10 | 2000 | 4000000
4000: 11 | 4000 | 16000000
```

Đọc theo cột. Cột đầu mỗi lần chỉ thêm 1: O(log n). Cột giữa gấp đôi: O(n). Cột cuối gấp bốn: O(n²).

### Bên dưới

**Đổi ra thời gian thật.** Lấy mốc thô: một CPU làm khoảng 10⁸ tới 10⁹ thao tác đơn giản mỗi giây.

| n lớn cỡ | Cách còn chạy được trong khoảng 1 giây |
|---|---|
| 20 | O(2ⁿ) |
| 500 | O(n³) |
| 10 000 | O(n²) |
| 1 000 000 | O(n log n) |
| 100 000 000 | O(n) |

Đề bài cho giới hạn của `n` là đã gợi ý thuật toán. Thấy `n ≤ 10⁵` thì cách O(n²) mất 10¹⁰ bước, quá chậm, nên phải tìm O(n log n) hoặc O(n).

**O, Ω và Θ.** Nói chặt chẽ thì O là chặn **trên** ("không tăng nhanh hơn"), Ω là chặn **dưới**, còn Θ là cả hai. Trong phỏng vấn, câu "độ phức tạp là O(n)" thường được hiểu là Θ(n), tức con số sát nhất. Đừng trả lời O(n²) cho một vòng lặp đơn, dù về toán thì không sai.

### Lỗi hay gặp

**Chỉ nhìn Big-O mà quên máy thật.** Big-O nói về tốc độ **tăng**, không nói cách nào nhanh hơn với `n` đang có. Chèn vào giữa `list` là O(1) khi đã có vị trí, còn `vector` là O(n), nhưng `vector` thường vẫn thắng với hàng nghìn phần tử, vì dữ liệu liền khối nên hợp [cache](#/vi/l/cpu-cache). Có nghi ngờ thì đo.

**Hai kích thước mà gọi chung là n.** Duyệt hai mảng dài `n` và `m` là O(n + m). So từng cặp là O(n · m). Chỉ gọi là O(n) hay O(n²) khi hai mảng dài bằng nhau.

## 2. Cách đếm số bước

### Là gì

Bốn quy tắc đủ cho hầu hết code có vòng lặp:

| Code trông thế nào | Cách tính |
|---|---|
| hai đoạn nối tiếp | **cộng**, rồi giữ phần lớn nhất |
| vòng lặp lồng nhau, vòng trong luôn chạy `n` lần | **nhân** |
| mỗi bước chia đôi (hoặc nhân đôi) biến chạy | **log n** |
| vòng trong dài ngắn tùy vòng ngoài | **cộng tổng** số lần chạy của vòng trong |

### Cách dùng

Ba vòng lặp, ba cách tính. Hãy đoán trước khi xem kết quả:

```cpp run
#include <iostream>

int main() {
    int n = 1024;
    long a = 0, b = 0, c = 0;
    for (int i = 1; i < n; i *= 2) ++a;
    for (int i = 0; i < n; ++i)
        for (int j = i; j < n; ++j) ++b;
    for (int i = 1; i <= n; ++i)
        for (int j = i; j <= n; j += i) ++c;
    std::cout << a << " " << b << " " << c << "\n";
}
```
```output
10 524800 7262
```

- **`a`**: `i` nhận các giá trị 1, 2, 4, 8... cho tới 1024. Nhân đôi 10 lần thì tới, nên O(log n).
- **`b`**: vòng trong chạy `n` lần, rồi `n - 1`, rồi `n - 2`... Tổng là `n(n + 1)/2`, tức nửa hình vuông. Bỏ hằng số một phần hai thì vẫn là O(n²).
- **`c`**: trông giống O(n²), nhưng vòng trong nhảy từng bước `i`. Tổng là `n/1 + n/2 + n/3 + ...`, xấp xỉ `n ln n`. Đây là O(n log n), và 7262 bước nhỏ hơn 524 800 rất nhiều.

### Khi nào dùng

Với mỗi đoạn code vừa viết, tự hỏi: thân vòng lặp trong cùng chạy **tổng cộng** bao nhiêu lần? Đừng đếm số chữ `for`.

### Lỗi hay gặp

**Quên việc nằm trong hàm thư viện.** Đoạn dưới chỉ có một vòng lặp, nhưng `find` trên `vector` lại đi từ đầu, nên cả hàm là O(n²):

```cpp bad run
#include <algorithm>
#include <iostream>
#include <vector>

int countDistinct(const std::vector<int>& a) {
    std::vector<int> seen;
    for (int x : a)
        // O(n) ẩn ở đây
        if (std::find(seen.begin(), seen.end(), x) == seen.end())
            seen.push_back(x);
    return static_cast<int>(seen.size());
}

int main() { std::cout << countDistinct({3, 1, 3, 2, 1}) << "\n"; }
```
```output
3
```

Những hàm hay bị quên: `find` trên `vector`, `erase` và `insert` ở giữa, `substr`, so sánh hai chuỗi, copy cả container khi truyền tham số.

**Thấy hai vòng lồng nhau là nói O(n²).** Ở [cửa sổ trượt](#/vi/l/arrays-two-pointers), vòng `while` bên trong chỉ đẩy một chỉ số đi tới, tổng cộng nhiều nhất `n` lần cho cả hàm. Cộng lại vẫn là O(n).

## 3. Đếm bước của hàm đệ quy

### Là gì

Hàm đệ quy không có vòng lặp để đếm. Thay vào đó, hãy vẽ **cây gọi hàm**: mỗi nút là một lời gọi, ghi việc nó tự làm. Rồi cộng từng tầng.

```diagram recursion-cost
1. Merge sort với 8 phần tử. Ở mỗi đoạn, việc trộn mất đúng số bước bằng độ dài của đoạn.
2. Mỗi đoạn chia đôi, tới khi còn một phần tử. 8 chia đôi được 3 lần, tức log₂ 8.
3. Tầng nào cộng lại cũng ra 8. Có log n tầng, nên tổng là **n log n**.
```

Người ta viết gọn thành công thức truy hồi: `T(n) = 2T(n/2) + n`, tức là "hai bài một nửa, cộng thêm n việc của riêng mình".

### Cách dùng

Đếm thử để thấy một lời gọi và hai lời gọi khác nhau xa thế nào:

```cpp run
#include <iostream>

long work = 0;
void bothHalves(int n) {          // như merge sort
    if (n <= 1) return;
    work += n;                    // việc của riêng đoạn này
    bothHalves(n / 2);
    bothHalves(n / 2);
}
void oneHalf(int n) {             // như quickselect lúc bình thường
    if (n <= 1) return;
    work += n;
    oneHalf(n / 2);
}

int main() {
    bothHalves(1024);
    std::cout << work << "\n";
    work = 0;
    oneHalf(1024);
    std::cout << work << "\n";
}
```
```output
10240
2046
```

Hàm đầu: 10 tầng, mỗi tầng 1024 việc. Hàm sau: `1024 + 512 + 256 + ...`, luôn nhỏ hơn hai lần số đầu tiên, nên chỉ là O(n).

Những công thức nên nhớ:

| Công thức | Kết quả | Gặp ở đâu |
|---|---|---|
| `T(n/2) + 1` | O(log n) | tìm nhị phân |
| `T(n/2) + n` | O(n) | quickselect trung bình |
| `2T(n/2) + 1` | O(n) | duyệt cây cân bằng |
| `2T(n/2) + n` | O(n log n) | merge sort |
| `T(n-1) + n` | O(n²) | quicksort gặp dữ liệu xấu |
| `2T(n-1) + 1` | O(2ⁿ) | liệt kê mọi tập con |

### Lỗi hay gặp

**"Có hai lời gọi đệ quy nên là 2ⁿ".** Chỉ đúng khi mỗi lời gọi nhỏ đi **một**. Nếu nhỏ đi **một nửa** thì cây chỉ có log n tầng, và tổng số nút chỉ là O(n).

## 4. Tốt nhất, trung bình, xấu nhất

### Là gì

Cùng một `n`, số bước còn tùy **nội dung** dữ liệu. Tìm một số bằng cách duyệt từ đầu: may thì thấy ngay, xui thì đi hết mà không có.

### Cách dùng

```cpp run
#include <iostream>
#include <vector>

int steps(const std::vector<int>& a, int x) {
    int c = 0;
    for (int v : a) {
        ++c;
        if (v == x) break;
    }
    return c;
}

int main() {
    std::vector<int> a(1000);
    for (int i = 0; i < 1000; ++i) a[i] = i;
    std::cout << steps(a, 0) << " " << steps(a, 499) << " " << steps(a, -1) << "\n";
}
```
```output
1 500 1000
```

Tốt nhất O(1), trung bình khoảng `n/2` tức O(n), xấu nhất O(n).

| | Tốt nhất | Trung bình | Xấu nhất | Khi nào xấu nhất |
|---|---|---|---|---|
| quicksort | O(n log n) | O(n log n) | O(n²) | pivot luôn nhỏ nhất hoặc lớn nhất |
| tra `unordered_map` | O(1) | O(1) | O(n) | mọi khóa rơi vào một bucket |
| insertion sort | O(n) | O(n²) | O(n²) | mảng xếp ngược |

### Khi nào dùng

Khi trả lời, nói rõ đang nói tới trường hợp nào: "trung bình O(1), xấu nhất O(n) khi mọi khóa đụng nhau". Hệ thống phải đáp ứng đúng giờ (điều khiển xe, âm thanh) thì nhìn vào xấu nhất. Server nhận dữ liệu từ người lạ cũng vậy, vì kẻ xấu có thể cố ý gửi đúng dữ liệu xấu nhất.

### Lỗi hay gặp

**"Big-O nghĩa là trường hợp xấu nhất".** Hai khái niệm này độc lập. Big-O là cách viết tốc độ tăng của một hàm số. Hàm số đó có thể là chi phí tốt nhất, trung bình hay xấu nhất, nên mới nói được "trung bình là O(n log n)".

## 5. Chi phí khấu hao

### Là gì

**Khấu hao** (amortized) là lấy tổng chi phí của cả một chuỗi thao tác rồi chia đều cho từng thao tác. Dùng khi đa số lần rất rẻ, thỉnh thoảng mới có một lần đắt.

Ví dụ quen nhất là `push_back` của `vector`. Còn chỗ thì ghi một phần tử. Hết chỗ thì phải xin khối gấp đôi và chép hết sang.

```diagram amortized
1. Đa số lần chỉ ghi một phần tử: cột thấp.
2. Lần thứ 2, 3, 5 và 9 hết chỗ, phải chép mọi phần tử cũ sang khối mới.
3. Lần đắt ngày càng to, nhưng cũng ngày càng **thưa**. Chia đều ra thì mỗi lần chưa tới 3 việc.
```

Có thể nghĩ như để dành tiền. Mỗi lần thêm phần tử trả 3 đồng: 1 đồng để ghi, 2 đồng bỏ ống. Tới lúc phải chuyển nhà, tiền trong ống vừa đủ trả cho việc chép.

### Cách dùng

Vì sao phải **gấp đôi**, mà không phải thêm 10 chỗ mỗi lần? Đếm số lần chép là thấy:

```cpp run
#include <iostream>

long copies(int n, bool doubling) {
    long total = 0, cap = 1;
    for (long size = 0; size < n; ++size)
        if (size == cap) {                          // hết chỗ
            total += size;                          // chép mọi phần tử cũ
            cap = doubling ? cap * 2 : cap + 10;
        }
    return total;
}

int main() {
    std::cout << "x2:  " << copies(100000, true) << "\n";
    std::cout << "+10: " << copies(100000, false) << "\n";
}
```
```output
x2:  131071
+10: 499960000
```

Thêm 100 000 phần tử. Gấp đôi thì chép chừng 1,3 lần `n`. Cộng thêm 10 thì chép **500 triệu** lần, tức O(n²) cho cả chuỗi.

### Khi nào dùng

Khấu hao phù hợp khi quan tâm **tổng thời gian**. Khi quan tâm thời gian của **từng lần**, như một khung hình của game, thì lần đắt đó sẽ gây giật. Lúc ấy hãy `reserve` trước.

### Lỗi hay gặp

**Nhầm khấu hao với trung bình.** Hai từ nghe giống nhau:

- **Khấu hao** luôn đúng với mọi dữ liệu. Không có chuyện may rủi, chỉ là chia đều tổng chi phí.
- **Trung bình** dựa trên giả định dữ liệu "bình thường". Ví dụ tra `unordered_map` là O(1) trung bình, gặp dữ liệu xấu thì không còn đúng.

## 6. Độ phức tạp bộ nhớ

### Là gì

Phần bộ nhớ cấp **thêm** khi `n` tăng, không tính đầu vào. Tính cả hai chỗ: heap (mảng tạm, bảng băm) và **stack của đệ quy**.

| Cách làm | Bộ nhớ thêm |
|---|---|
| đảo mảng tại chỗ | O(1) |
| ghi nhớ mọi phần tử đã gặp vào bảng băm | O(n) |
| merge sort | O(n) cho mảng tạm |
| đệ quy | O(độ sâu) cho stack |

### Cách dùng

Đệ quy tốn bộ nhớ theo **độ sâu lớn nhất**, không theo tổng số lời gọi, vì lời gọi nào xong thì stack frame của nó được trả lại. Hai cách tính tổng 1 tới 1000:

```cpp run
#include <algorithm>
#include <iostream>

int active = 0, deepest = 0;
struct Level {                                    // đếm số lời gọi đang mở
    Level()  { deepest = std::max(deepest, ++active); }
    ~Level() { --active; }
};

long sumDown(int n) {                             // n rồi tới n - 1
    Level l;
    return n == 0 ? 0 : n + sumDown(n - 1);
}
long sumHalves(int a, int b) {                    // tổng của a..b-1, chia đôi
    Level l;
    if (b - a == 1) return a;
    int m = a + (b - a) / 2;
    return sumHalves(a, m) + sumHalves(m, b);
}

int main() {
    std::cout << sumDown(1000) << ", depth " << deepest << "\n";
    deepest = 0;
    std::cout << sumHalves(1, 1001) << ", depth " << deepest << "\n";
}
```
```output
500500, depth 1001
500500, depth 11
```

Cùng kết quả, và cách sau còn nhiều lời gọi hơn (1999 so với 1001). Nhưng nó chỉ sâu 11 tầng, nên tốn O(log n) stack thay vì O(n).

### Lỗi hay gặp

**Quên stack.** "Hàm này không tạo mảng nào nên O(1) bộ nhớ" là sai nếu nó đệ quy sâu `n`. Stack thường chỉ vài MB, nên với `n` là một triệu thì chương trình crash. Xem [stack frame](#/vi/l/stack-frame).

## 7. Kết hợp và so sánh

Bảng nên thuộc, vì hầu hết câu hỏi về độ phức tạp ghép từ đây:

| Cấu trúc | Truy cập | Tìm | Thêm | Xóa |
|---|---|---|---|---|
| `vector` | O(1) | O(n) | cuối O(1) khấu hao, giữa O(n) | cuối O(1), giữa O(n) |
| `vector` đã sắp | O(1) | O(log n) | O(n) | O(n) |
| `list` | O(n) | O(n) | O(1) khi có iterator | O(1) khi có iterator |
| `map`, `set` | – | O(log n) | O(log n) | O(log n) |
| `unordered_map` | – | O(1) trung bình | O(1) trung bình | O(1) trung bình |
| `priority_queue` | đỉnh O(1) | – | O(log n) | đỉnh O(log n) |

**Một bài, ba lời giải.** "Mảng có hai phần tử nào bằng nhau không?" là ví dụ đẹp về việc đổi bộ nhớ lấy thời gian:

```cpp run
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <unordered_set>
#include <vector>
using Vec = std::vector<int>;

bool byPairs(const Vec& a) {                      // so mọi cặp
    for (std::size_t i = 0; i < a.size(); ++i)
        for (std::size_t j = i + 1; j < a.size(); ++j)
            if (a[i] == a[j]) return true;
    return false;
}
bool bySorting(Vec a) {                           // sắp rồi so hai số cạnh nhau
    std::sort(a.begin(), a.end());
    return std::adjacent_find(a.begin(), a.end()) != a.end();
}
bool byHashing(const Vec& a) {                    // nhớ những số đã gặp
    std::unordered_set<int> seen;
    for (int x : a)
        if (!seen.insert(x).second) return true;
    return false;
}

int main() {
    Vec a{4, 8, 1, 8, 3};
    std::cout << byPairs(a) << bySorting(a) << byHashing(a) << "\n";
}
```
```output
111
```

| | Thời gian | Bộ nhớ thêm | Khi nào chọn |
|---|---|---|---|
| so mọi cặp | O(n²) | O(1) | `n` rất nhỏ |
| sắp xếp | O(n log n) | O(n) vì copy, O(1) nếu được sửa mảng gốc | bộ nhớ hạn chế |
| bảng băm | O(n) trung bình | O(n) | mặc định |

**Trình bày trong phỏng vấn** theo đúng thứ tự đó: cách ngây thơ và độ phức tạp của nó, chỗ nào đang làm lại việc cũ, cách tốt hơn, rồi nói **cả thời gian lẫn bộ nhớ**.

**Muốn giảm từ O(n²) xuống,** thử lần lượt: bảng băm để nhớ cái đã thấy, sắp xếp rồi [hai con trỏ](#/vi/l/arrays-two-pointers), cửa sổ trượt, tổng tiền tố.

**Có những giới hạn không vượt được.** Sắp xếp chỉ bằng phép so sánh thì không thể nhanh hơn O(n log n). Lý do: `n` phần tử có `n!` thứ tự khác nhau, mỗi lần so sánh chỉ trả lời có hoặc không nên giỏi lắm là loại được một nửa. Cần ít nhất log₂(n!) lần so sánh, xấp xỉ `n log n`. Muốn nhanh hơn thì phải biết thêm điều gì đó về dữ liệu: nếu là số nguyên trong khoảng nhỏ, *counting sort* chỉ đếm mỗi số xuất hiện mấy lần, mất O(n).

## 8. Câu hỏi phỏng vấn

### [bo-what] [fresher] Big-O là gì? Vì sao bỏ qua hằng số?
@short
Big-O mô tả thời gian hoặc bộ nhớ của thuật toán tăng thế nào khi đầu vào lớn lên. Ta bỏ hằng số và phần nhỏ hơn vì khi n đủ lớn, phần tăng nhanh nhất quyết định, còn hằng số phụ thuộc máy và compiler. Ví dụ 3n² cộng 10n là O(n²).
@detail
Bỏ hằng số giúp so sánh **thuật toán** chứ không phải so máy.

Nhưng hằng số vẫn quan trọng trong thực tế: khi hai cách cùng Big-O thì phải đo.
@follow O(2n) và O(n) có khác nhau không? :: Không, cùng một lớp. Duyệt hai lượt vẫn là O(n).
@trap Nói "O(n) luôn nhanh hơn O(n²)". Với n nhỏ thì chưa chắc.
@key
- tốc độ tăng theo kích thước đầu vào
- bỏ hằng số và phần nhỏ hơn
- áp dụng cho cả thời gian và bộ nhớ

### [bo-loops] [fresher] Độ phức tạp của hai vòng lặp lồng nhau luôn là O(n²)?
@short
Không. Phải đếm tổng số lần thân vòng lặp chạy. Nếu vòng trong nhân đôi mỗi bước thì là O(n log n). Nếu vòng trong chạy số lần cố định thì là O(n). Với hai con trỏ, vòng trong không quay lại từ đầu nên tổng vẫn là O(n).
@detail
Ví dụ cửa sổ trượt:

`for (r = 0; r < n; ++r) while (điều kiện) ++l;`

`l` chỉ tăng và không vượt quá n, nên tổng số lần `++l` trong **toàn bộ** chương trình tối đa là n.
@follow for i từ 1 tới n, bên trong for j từ i, mỗi bước cộng i. Độ phức tạp? :: O(n log n), vì tổng n/1 + n/2 + ... + n/n xấp xỉ n ln n.
@trap Thấy hai chữ `for` là trả lời O(n²) ngay.
@key
- đếm tổng số lần thân chạy
- vòng trong chia đôi thì log n
- hai con trỏ vẫn O(n)

### [bo-best-worst] [junior] Trường hợp tốt nhất, trung bình và xấu nhất khác nhau thế nào? Nêu ví dụ.
@short
Đó là chi phí với đầu vào thuận lợi nhất, điển hình, và bất lợi nhất. Quicksort trung bình O(n log n) nhưng xấu nhất O(n²). Tra bảng băm trung bình O(1) nhưng xấu nhất O(n). Khi trả lời em nói rõ đang nói tới trường hợp nào, và hệ thống thời gian thực thì phải nhìn vào xấu nhất.
@detail
Best case ít khi có ích: tìm tuyến tính tốt nhất là O(1) nếu phần tử ở ngay đầu, nhưng không ai thiết kế dựa vào đó.
@follow Big-O có phải là "xấu nhất" không? :: Không, đó là hai khái niệm độc lập. Big-O là chặn trên của một hàm. Hàm đó có thể là chi phí xấu nhất, trung bình hay tốt nhất.
@trap Coi Big-O đồng nghĩa với worst case.
@key
- tốt nhất, trung bình, xấu nhất
- ví dụ quicksort hoặc bảng băm
- Big-O không đồng nghĩa với xấu nhất

### [bo-amortized] [middle] Chi phí khấu hao là gì? Vì sao push_back là O(1) khấu hao?
@short
Là chi phí trung bình của mỗi thao tác trong một chuỗi thao tác bất kỳ, tính cả những lần đắt. `push_back` thường chỉ ghi một phần tử, thỉnh thoảng phải copy hết sang vùng gấp đôi. Tổng số lần copy sau n lần thêm nhỏ hơn 2n, nên trung bình mỗi lần là O(1).
@detail
Tổng: 1 + 2 + 4 + … + n/2 < n lần dời, cộng n lần ghi.

Nếu mỗi lần chỉ tăng thêm một lượng cố định k, tổng dời là n²/(2k), nên mỗi thao tác là O(n).
@follow Khấu hao có đảm bảo từng thao tác nhanh không? :: Không. Một lần push_back riêng lẻ vẫn có thể O(n). Hệ thống nhạy độ trễ phải reserve trước.
@trap Nói "khấu hao là trung bình với dữ liệu ngẫu nhiên". Khấu hao không cần giả định ngẫu nhiên.
@key
- tổng chi phí chia cho số thao tác
- gấp đôi capacity nên tổng copy là O(n)
- một thao tác riêng lẻ vẫn có thể O(n)

### [bo-space] [middle] Đệ quy tốn bao nhiêu bộ nhớ?
@short
Mỗi lời gọi chưa trả về giữ một stack frame, nên bộ nhớ tỷ lệ với độ sâu lớn nhất của đệ quy, không phải tổng số lời gọi. Tìm nhị phân đệ quy là O(log n), duyệt cây là O(h). Đệ quy sâu tới n có thể làm tràn stack, thường chỉ vài MB.
@detail
Fibonacci ngây thơ có khoảng 2ⁿ lời gọi, nhưng stack chỉ O(n) vì tại một lúc chỉ có một nhánh đang mở.

Compiler có thể biến *tail call* thành vòng lặp, nhưng C++ không đảm bảo điều này.
@follow Quicksort tốn bao nhiêu bộ nhớ? :: O(log n) stack trung bình. Xấu nhất O(n), trừ khi luôn đệ quy vào nửa nhỏ và lặp trên nửa lớn, khi đó đảm bảo O(log n).
@trap Nói thuật toán đệ quy dùng O(1) bộ nhớ vì không khai báo mảng nào.
@key
- tỷ lệ với độ sâu đệ quy
- không phải tổng số lời gọi
- nguy cơ tràn stack

### [bo-recurrence] [middle] Tính độ phức tạp của merge sort thế nào?
@short
Mỗi lần chia đôi rồi trộn mất O(n), nên T(n) = 2T(n/2) + O(n). Cây đệ quy có log n tầng, mỗi tầng tổng cộng xử lý n phần tử, nên tổng là O(n log n). Bộ nhớ thêm là O(n) cho mảng tạm.
@detail
Vẽ cây đệ quy là cách giải thích thuyết phục nhất:

- tầng 0: 1 đoạn dài n
- tầng 1: 2 đoạn dài n/2
- tầng k: 2ᵏ đoạn dài n/2ᵏ, tổng vẫn là n

Dạng tổng quát là *Master theorem* cho T(n) = aT(n/b) + O(nᵈ): so sánh `d` với `log_b(a)`.
@follow T(n) = T(n/2) + O(1) thì sao? Còn T(n) = T(n/2) + O(n)? :: Cái đầu là O(log n), như tìm nhị phân. Cái sau là O(n), vì n + n/2 + n/4 + ... < 2n, như quickselect trung bình.
@trap Thuộc kết quả nhưng không giải thích được vì sao có log n.
@key
- T(n) = 2T(n/2) + O(n)
- log n tầng, mỗi tầng n
- O(n log n) thời gian, O(n) bộ nhớ

### [bo-constants] [senior] Kể một trường hợp thuật toán Big-O tốt hơn lại chạy chậm hơn.
@short
Chèn vào giữa danh sách liên kết là O(1) khi đã có vị trí, còn vector là O(n). Nhưng thực tế vector thường nhanh hơn với hàng nghìn phần tử, vì dữ liệu liền khối, còn list phải tìm vị trí bằng cách nhảy qua các nút và bị cache miss. Vì thế em luôn đo với dữ liệu thật trước khi kết luận.
@detail
Ví dụ khác:

- Tìm tuyến tính nhanh hơn tìm nhị phân khi chỉ có vài chục phần tử.
- `std::sort` chuyển sang insertion sort O(n²) cho đoạn ngắn.
- Nhân ma trận kiểu Strassen chỉ có lợi khi ma trận rất lớn.
@follow Đo thế nào cho đúng? :: Bật tối ưu, đo nhiều lần, dùng dữ liệu có kích thước và phân bố giống thật, và chắc rằng compiler không xóa mất kết quả không dùng. Google Benchmark hỗ trợ các việc này.
@trap Nói "Big-O không quan trọng trong thực tế".
@key
- hằng số và cache
- ví dụ cụ thể
- phải đo với dữ liệu thật

### [bo-lower] [senior] Có thể sắp xếp nhanh hơn O(n log n) không?
@short
Nếu chỉ dùng phép so sánh thì không: có n! thứ tự có thể xảy ra, mỗi lần so sánh chia đôi khả năng, nên cần ít nhất log₂(n!) tức khoảng n log n lần. Nhưng nếu biết thêm về dữ liệu, như số nguyên trong khoảng nhỏ, thì counting sort hoặc radix sort chạy gần như tuyến tính.
@detail
Counting sort: O(n + k) với k là độ rộng khoảng giá trị. Radix sort: O(d · (n + b)) với d chữ số trong cơ số b.

Đổi lại cần thêm bộ nhớ, và chỉ dùng được khi khóa có cấu trúc phù hợp.
@follow Vậy sao không luôn dùng radix sort? :: Khóa phải là số hoặc chuỗi có độ dài giới hạn, cần thêm bộ nhớ, và cách truy cập kém thân thiện cache. Với n vừa phải, introsort thường ngang hoặc nhanh hơn.
@trap Nói "không, O(n log n) là giới hạn tuyệt đối".
@key
- giới hạn chỉ cho sắp xếp dựa trên so sánh
- log₂(n!) xấp xỉ n log n
- counting sort, radix sort vượt được khi biết cấu trúc khóa

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Nói cả thời gian **và** bộ nhớ, gồm cả stack của đệ quy.
2. Vòng lặp lồng nhau không tự động là O(n²): đếm tổng số lần chạy.
3. Tính cả chi phí của hàm thư viện nằm trong vòng lặp.
4. Khấu hao khác trung bình.
5. n tới 10⁶ thì cần O(n log n) trở xuống.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| time complexity | taim cờm-PLÉK-xi-ti | The time complexity is linear. |
| O(n²) | âu ợv en SKWE | The brute force is O of n squared. |
| O(n log n) | âu ợv en log en | Sorting takes O of n log n. |
| brute force | brut FO-ỡs | Let me start with the brute force. |
| trade-off | TRÂY-đóf | It is a trade-off between time and space. |

**Đọc thêm:** [Bảng độ phức tạp của container](https://en.cppreference.com/w/cpp/container) · [Big O notation (Wikipedia)](https://en.wikipedia.org/wiki/Big_O_notation)
