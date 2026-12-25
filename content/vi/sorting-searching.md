# Sắp xếp và tìm kiếm
@hook Bạn hiếm khi tự viết sort trong công việc, nhưng rất hay bị yêu cầu viết quicksort, merge sort hay tìm nhị phân trên bảng. Chúng kiểm tra bạn có nghĩ chặt chẽ về biên và đệ quy không.

## Tổng quan

Cho bạn một cuốn từ điển mà các từ xếp **lộn xộn**. Muốn tra một từ, chỉ còn cách đọc từ trang đầu. Cuốn từ điển thật thì mở giữa ra, thấy lố thì lật ngược lại, vài lần là tới. Khác nhau duy nhất: một cuốn đã được **sắp xếp**.

Đó là lý do sắp xếp đáng để học. Nó không chỉ để hiển thị cho đẹp. Dữ liệu có thứ tự thì tìm nhanh hơn, gom được phần tử trùng, và dùng được [hai con trỏ](#/vi/l/arrays-two-pointers).

```map
Sắp xếp và tính ổn định :: Sắp theo khóa nào, và hai phần tử bằng nhau thì sao.
Quicksort :: Chọn một mốc, dồn nhỏ sang trái, lớn sang phải.
Merge sort :: Chia đôi, sắp từng nửa, rồi trộn lại.
std::sort và các hàm cùng nhóm :: Trong công việc thì gọi hàm nào.
Tìm nhị phân :: Mỗi lần so sánh bỏ đi một nửa.
Tìm nhị phân trên đáp án :: Không có mảng nào vẫn chia đôi được.
```

## 1. Sắp xếp và tính ổn định

### Là gì

Sắp xếp là đưa các phần tử về đúng thứ tự theo một **khóa** (key): tuổi, tên, giá. Có hai từ luôn được hỏi kèm:

- **Ổn định** (stable): hai phần tử có khóa **bằng nhau** thì giữ nguyên thứ tự ban đầu.
- **Tại chỗ** (in-place): chỉ cần thêm rất ít bộ nhớ.

### Cách dùng

Cách sắp dễ hiểu nhất là **insertion sort**, giống như cầm bài trên tay: rút lá kế tiếp, đẩy các lá lớn hơn sang phải, rồi cắm vào chỗ trống.

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a{5, 2, 4, 1};
    for (std::size_t i = 1; i < a.size(); ++i) {
        int x = a[i];                                   // lá bài vừa rút
        std::size_t j = i;
        while (j > 0 && a[j - 1] > x) {  // đẩy lá lớn hơn sang phải
            a[j] = a[j - 1];
            --j;
        }
        a[j] = x;                                       // cắm vào chỗ trống
        for (int v : a) std::cout << v << " ";
        std::cout << "\n";
    }
}
```
```output
2 5 4 1 
2 4 5 1 
1 2 4 5 
```

Sau vòng thứ `i`, `i + 1` phần tử đầu đã có thứ tự. Xấu nhất là O(n²), khi mảng xếp ngược.

### Khi nào dùng

**Cần ổn định khi sắp nhiều lần theo nhiều tiêu chí.** Muốn danh sách theo phòng, trong mỗi phòng theo tên: sắp theo tên trước, rồi sắp *ổn định* theo phòng.

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct Emp { std::string name; int room; };

int main() {
    std::vector<Emp> v{{"Dung", 2}, {"An", 1}, {"Chi", 2}, {"Binh", 1}};
    std::sort(v.begin(), v.end(), [](const Emp& a, const Emp& b) { return a.name < b.name; });
    std::stable_sort(v.begin(), v.end(), [](const Emp& a, const Emp& b) { return a.room < b.room; });
    for (const Emp& e : v) std::cout << e.room << e.name << " ";
    std::cout << "\n";
}
```
```output
1An 1Binh 2Chi 2Dung 
```

Insertion sort tuy O(n²) nhưng cực nhanh với vài chục phần tử, hoặc khi mảng **gần như đã sắp**. Vì vậy `std::sort` cũng dùng nó cho các đoạn ngắn.

### Lỗi hay gặp

**Tưởng `std::sort` là ổn định.** Không phải. Nó có thể đổi chỗ các phần tử bằng nhau, và tệ hơn: với mảng nhỏ nó *trông như* ổn định, tới dữ liệu thật mới sai. Cần ổn định thì gọi `std::stable_sort`, hoặc thêm vị trí ban đầu vào khóa để không còn hai phần tử nào bằng nhau.

## 2. Quicksort

### Là gì

Chọn một phần tử làm mốc, gọi là **pivot**. Dồn mọi phần tử nhỏ hơn sang trái, phần còn lại sang phải. Lúc này pivot đã đứng **đúng vị trí cuối cùng** của nó. Rồi làm y như vậy với từng bên.

```diagram partition
1. Chọn một phần tử làm **pivot**. Ở đây là số cuối cùng.
2. **Phân hoạch**: dồn phần tử nhỏ hơn sang trái, phần còn lại sang phải. Pivot vào đúng vị trí cuối cùng của nó.
3. Làm lại với từng bên. Không cần bước trộn.
```

### Cách dùng

Phần khó nhất là bước phân hoạch. Nó chính là mẫu [con trỏ đọc và con trỏ ghi](#/vi/l/arrays-two-pointers), chỉ khác là đổi chỗ thay vì chép đè:

```cpp run
#include <iostream>
#include <utility>
#include <vector>

// đoạn từ lo tới hi, tính cả hai đầu
int partitionStep(std::vector<int>& a, int lo, int hi) {
    int pivot = a[hi], w = lo;
    for (int r = lo; r < hi; ++r)
        if (a[r] < pivot) std::swap(a[w++], a[r]);  // nhỏ hơn: đưa về phần đầu
    std::swap(a[w], a[hi]);  // đặt pivot vào ranh giới
    return w;
}

int main() {
    std::vector<int> a{7, 2, 9, 1, 5, 4};
    int p = partitionStep(a, 0, 5);
    for (int x : a) std::cout << x << " ";
    std::cout << "| pivot at " << p << "\n";
}
```
```output
2 1 4 7 5 9 | pivot at 2
```

Đi từng bước: gặp 7 bỏ qua. Gặp 2, đổi với ô 0. Gặp 9 bỏ qua. Gặp 1, đổi với ô 1. Gặp 5 bỏ qua. Cuối cùng đổi pivot 4 vào ô 2. Quicksort hoàn chỉnh chỉ là gọi bước này, rồi đệ quy vào hai bên của ô 2.

### Bên dưới

Mỗi tầng đệ quy, bước phân hoạch đi qua khoảng `n` phần tử. Số tầng thì tùy may rủi:

- Pivot chia **đều**: log n tầng, tổng O(n log n).
- Pivot chia **lệch** hoàn toàn (một bên rỗng): `n` tầng, tổng O(n²), và stack cũng sâu `n`.

Quicksort duyệt tuần tự nên rất hợp cache. Đó là lý do nó thường nhanh hơn heapsort dù cùng O(n log n).

**Quickselect.** Chỉ cần phần tử lớn thứ `k`? Phân hoạch xong, so vị trí pivot với `k` rồi **chỉ đi vào một bên**. Việc giảm dần `n + n/2 + n/4 + ...` nên trung bình O(n). Trong C++ là `std::nth_element`.

### Lỗi hay gặp

**Luôn chọn phần tử đầu hoặc cuối làm pivot.** Gặp mảng **đã sắp** (rất hay gặp ngoài đời) thì mỗi lần chỉ loại được đúng một phần tử: O(n²). Chữa bằng cách chọn pivot ngẫu nhiên, hoặc trung vị của ba phần tử đầu, giữa, cuối.

**Rất nhiều phần tử bằng nhau.** Với `a[r] < pivot`, mọi phần tử bằng pivot dồn hết về một bên, lại thành O(n²). Chữa bằng cách phân hoạch **ba phần**: nhỏ hơn, bằng, lớn hơn.

**Đệ quy quá sâu.** Đệ quy vào nửa **nhỏ**, còn nửa lớn xử lý bằng vòng lặp, thì stack không bao giờ vượt O(log n).

## 3. Merge sort

### Là gì

Hai xấp bài đã sắp thì gộp lại rất dễ: so hai lá trên cùng, lấy lá nhỏ hơn, lặp lại. **Merge sort** dựa đúng vào ý đó: chia đôi mảng, sắp từng nửa (bằng chính cách này), rồi **trộn**.

```diagram merge-step
1. So phần tử đầu của hai nửa, lấy cái nhỏ hơn.
2. Nửa vừa bị lấy tiến lên một ô, rồi so tiếp.
3. Mỗi lần so là đặt được một phần tử vào kết quả, nên trộn `n` phần tử mất O(n).
4. Một nửa đã hết thì chép nốt phần còn lại, không cần so nữa.
```

### Cách dùng

STL có sẵn bước trộn là `std::merge` và `std::inplace_merge`. Dùng nó để xem merge sort làm gì theo từng tầng, từ các đoạn dài 1 trở lên:

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a{5, 2, 8, 6, 1, 7, 3, 4};
    const int n = static_cast<int>(a.size());
    for (int len = 1; len < n; len *= 2) {  // mọi đoạn dài len đã có thứ tự
        for (int lo = 0; lo + len < n; lo += 2 * len) {
            auto from = a.begin() + lo;
            std::inplace_merge(from, from + len, a.begin() + std::min(lo + 2 * len, n));
        }
        for (int i = 0; i < n; ++i) std::cout << a[i] << ((i + 1) % (2 * len) == 0 ? " | " : " ");
        std::cout << "\n";
    }
}
```
```output
2 5 | 6 8 | 1 7 | 3 4 | 
2 5 6 8 | 1 3 4 7 | 
1 2 3 4 5 6 7 8 | 
```

Tám phần tử cần đúng ba tầng, vì 8 = 2 × 2 × 2.

### Bên dưới

Luôn chia đôi đều nên **luôn** có log n tầng, mỗi tầng trộn O(n). Tổng là O(n log n) với mọi dữ liệu, không có trường hợp xấu. Cái giá là O(n) bộ nhớ cho mảng tạm.

### Khi nào dùng

- Cần **ổn định**. `std::stable_sort` thường là merge sort.
- Danh sách liên kết: trộn chỉ cần nối lại con trỏ, không cần mảng tạm.
- Dữ liệu **không vừa RAM**. File 100 GB mà máy có 4 GB: đọc từng khối vừa RAM, sắp, ghi ra đĩa. Rồi trộn mọi khối cùng lúc, mỗi lúc chỉ cần giữ phần đầu của từng khối. Gọi là *external merge sort*.

### Lỗi hay gặp

**Khi hai phần tử bằng nhau lại lấy bên phải.** Như vậy là đảo thứ tự ban đầu, và mất tính ổn định. Bằng nhau thì luôn lấy bên trái.

**Cấp phát mảng tạm mới ở mỗi lời gọi.** Đúng kết quả nhưng chậm, vì xin heap hàng triệu lần. Hãy tạo một mảng tạm duy nhất rồi truyền xuống.

## 4. std::sort và các hàm cùng nhóm

### Là gì

Trong công việc, bạn gọi hàm có sẵn. Điều cần biết là **đừng làm nhiều hơn mức cần**: chỉ cần 3 phần tử nhỏ nhất thì không phải sắp cả triệu.

| Cần gì | Dùng gì | Độ phức tạp |
|---|---|---|
| sắp hết | `std::sort` | O(n log n) |
| sắp hết, giữ thứ tự khi bằng nhau | `std::stable_sort` | O(n log n) |
| k phần tử nhỏ nhất, có thứ tự | `std::partial_sort` | O(n log k) |
| phần tử thứ k, trung vị | `std::nth_element` | O(n) trung bình |
| top k của dữ liệu tới liên tục | `priority_queue` giữ k phần tử | O(n log k) |

### Cách dùng

```cpp run
#include <algorithm>
#include <iostream>
#include <numeric>
#include <string>
#include <vector>

int main() {
    const std::vector<int> a{7, 2, 9, 1, 5, 8, 3};

    auto b = a;
    // chỉ sắp 3 số nhỏ nhất
    std::partial_sort(b.begin(), b.begin() + 3, b.end());
    std::cout << b[0] << b[1] << b[2] << "\n";

    auto c = a;
    std::nth_element(c.begin(), c.begin() + 3, c.end());  // chỉ đặt đúng ô số 3
    std::cout << "median " << c[3] << "\n";

    std::vector<std::string> name{"Chi", "An", "Binh"};
    std::vector<int> idx(name.size());
    std::iota(idx.begin(), idx.end(), 0);                      // 0 1 2
    std::sort(idx.begin(), idx.end(), [&](int x, int y) { return name[x] < name[y]; });
    // sắp chỉ số, không đụng dữ liệu
    for (int i : idx) std::cout << i << name[i] << " ";
    std::cout << "\n";
}
```
```output
123
median 5
1An 2Binh 0Chi 
```

Cách cuối, **sắp chỉ số**, hữu ích khi mỗi phần tử rất to: chỉ dời các số `int` thay vì dời cả object 1 KB nhiều lần.

### Bên dưới

`std::sort` thường là **introsort**: chạy quicksort, thấy đệ quy sâu bất thường thì chuyển sang heapsort để tránh O(n²), và dùng insertion sort cho đoạn ngắn.

Khi khóa là **số nguyên nhỏ** (điểm số 0 tới 100), có cách không cần so sánh: *counting sort* đếm mỗi giá trị xuất hiện mấy lần rồi viết lại, O(n + k) với `k` là số giá trị khác nhau.

### Lỗi hay gặp

**Hàm so sánh dùng `<=`.** Là UB và có thể đọc ra ngoài mảng. Xem [hàm so sánh](#/vi/l/iterators-algorithms).

**Dùng `nth_element` rồi tưởng phần đầu đã có thứ tự.** Nó chỉ hứa: bên trái không lớn hơn, bên phải không nhỏ hơn. Trong từng bên vẫn lộn xộn.

## 5. Tìm nhị phân

### Là gì

Trên dãy **đã sắp**, so giá trị cần tìm với phần tử ở giữa. Mỗi lần so loại được một nửa. Một triệu phần tử chỉ cần khoảng 20 lần.

Bản nên học thuộc không phải "tìm x", mà là **"tìm vị trí đầu tiên có giá trị không nhỏ hơn x"**. Nó trả lời được nhiều câu hơn: có x không, x đứng ở đâu, muốn chèn x thì chèn chỗ nào.

```diagram binary-search
1. Giữ khoảng `[lo, hi)` còn có thể chứa đáp án. So phần tử giữa với giá trị cần tìm.
2. Phần tử giữa đủ lớn thì nó có thể là đáp án: đặt `hi = mid`, không phải `mid - 1`.
3. Dừng khi `lo == hi`. Đó là vị trí đầu tiên có giá trị không nhỏ hơn giá trị cần tìm.
```

### Cách dùng

```cpp run
#include <iostream>
#include <vector>

// vị trí đầu tiên có a[i] >= x
int lowerBound(const std::vector<int>& a, int x) {
    int lo = 0, hi = static_cast<int>(a.size());
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        std::cout << "[" << lo << "," << hi << ") sees " << a[mid] << "; ";
        if (a[mid] < x) lo = mid + 1;                  // quá nhỏ: bỏ cả mid
        else hi = mid;  // có thể là đáp án: giữ mid
    }
    return lo;
}

int main() {
    std::vector<int> a{1, 3, 5, 7, 9, 11, 13};
    for (int x : {9, 4, 99}) {
        int p = lowerBound(a, x);
        std::cout << x << " -> " << p << "\n";
    }
}
```
```output
[0,7) sees 7; [4,7) sees 11; [4,5) sees 9; 9 -> 4
[0,7) sees 7; [0,3) sees 3; [2,3) sees 5; 4 -> 2
[0,7) sees 7; [4,7) sees 11; [6,7) sees 13; 99 -> 7
```

Số 4 không có trong mảng, nhưng kết quả 2 cho biết nó *sẽ* đứng ở đó. Số 99 ra 7, bằng kích thước mảng, nghĩa là mọi phần tử đều nhỏ hơn. Muốn biết "có x không" thì kiểm tra thêm `p < a.size() && a[p] == x`.

### Bên dưới

**Điều luôn đúng** trong suốt vòng lặp: mọi phần tử bên trái `lo` đều nhỏ hơn `x`, mọi phần tử từ `hi` trở đi đều không nhỏ hơn `x`. Khi `lo` gặp `hi`, ranh giới chính là đáp án. Nói được câu này là chứng minh được code đúng.

Với CPU, tìm nhị phân không thân thiện lắm: nó nhảy xa trong bộ nhớ, và rẽ trái hay phải gần như ngẫu nhiên nên CPU đoán sai khoảng một nửa. Mảng vài chục phần tử thì duyệt thẳng có thể nhanh hơn.

### Khi nào dùng

Mảng đã sắp và **hỏi nhiều lần**. Hỏi đúng một lần thì đừng sắp: sắp mất O(n log n), trong khi duyệt thẳng chỉ O(n). Trong code thật dùng `std::lower_bound`.

**Mảng đã sắp nhưng bị xoay** (`4 5 6 7 0 1 2`) vẫn tìm được trong O(log n). Mẹo: cắt ở đâu thì **ít nhất một nửa vẫn có thứ tự**, và với nửa đó ta biết chắc x có nằm trong hay không.

```cpp run
#include <iostream>
#include <vector>

int findRotated(const std::vector<int>& a, int x) {
    int lo = 0, hi = static_cast<int>(a.size()) - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] == x) return mid;
        if (a[lo] <= a[mid]) {  // nửa trái có thứ tự
            if (a[lo] <= x && x < a[mid]) hi = mid - 1;
            else lo = mid + 1;
        } else {  // nửa phải có thứ tự
            if (a[mid] < x && x <= a[hi]) lo = mid + 1;
            else hi = mid - 1;
        }
    }
    return -1;
}

int main() { std::cout << findRotated({4, 5, 6, 7, 0, 1, 2}, 0) << " " << findRotated({4, 5, 6, 7, 0, 1, 2}, 3) << "\n"; }
```
```output
4 -1
```

### Lỗi hay gặp

**Tràn số khi tính giữa.** `(lo + hi) / 2` tràn `int` khi tổng vượt 2 147 483 647. Viết `lo + (hi - lo) / 2`, hoặc `std::midpoint` của C++20.

**Lặp vô hạn.** Do trộn hai kiểu biên. Nếu viết `lo = mid` trong khi `mid` làm tròn **xuống**, thì khi `hi = lo + 1` sẽ có `mid == lo`, và khoảng không nhỏ đi nữa. Quy tắc kiểm tra: **mỗi nhánh phải làm khoảng nhỏ đi ít nhất 1**. Hãy thử trong đầu với khoảng còn đúng hai phần tử.

**Mảng chưa sắp, hoặc sắp theo tiêu chí khác.** Không có cảnh báo nào, chỉ có kết quả vô nghĩa.

## 6. Tìm nhị phân trên đáp án

### Là gì

Có những bài không có mảng nào để tìm, nhưng **đáp án** là một con số, và các câu trả lời "được hay không" xếp thành dãy có quy luật:

```text
x:    10   11   12   13   14   15   16   17
      no   no   no   no   no   yes  yes  yes
```

Đã được với 15 thì chắc chắn được với 16, 17. Vậy cứ tìm nhị phân chữ `yes` đầu tiên, y như tìm trong mảng đã sắp.

### Cách dùng

Bài: có các kiện hàng phải chở **theo đúng thứ tự**, trong nhiều nhất `days` ngày, mỗi ngày một chuyến. Tàu nhỏ nhất phải chở được bao nhiêu?

```cpp run
#include <iostream>
#include <numeric>
#include <vector>

// tàu cỡ cap có kịp không?
bool enough(const std::vector<int>& w, int days, int cap) {
    int used = 1, load = 0;
    for (int x : w) {
        if (x > cap) return false;
        if (load + x > cap) { ++used; load = 0; }  // đầy: để sang ngày sau
        load += x;
    }
    return used <= days;
}

int smallestShip(const std::vector<int>& w, int days) {
    int lo = 1, hi = std::accumulate(w.begin(), w.end(), 0);  // hi chắc chắn được
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (enough(w, days, mid)) hi = mid;  // được: thử nhỏ hơn
        else lo = mid + 1;
    }
    return lo;
}

int main() { std::cout << smallestShip({1, 2, 3, 4, 5, 6, 7, 8, 9, 10}, 5) << "\n"; }
```
```output
15
```

Bài tối ưu khó ("nhỏ nhất là bao nhiêu") đã biến thành bài dễ hơn nhiều: "với cỡ này thì có được không?". Mỗi lần kiểm tra là O(n), và chỉ kiểm tra khoảng log lần.

### Khi nào dùng

Đề hỏi "nhỏ nhất sao cho làm được" hoặc "lớn nhất sao cho vẫn được", và bạn kiểm tra được một giá trị cụ thể trong thời gian ngắn. Ví dụ: tốc độ nhỏ nhất để kịp giờ, khoảng cách lớn nhất giữa các điểm, căn bậc hai nguyên.

### Lỗi hay gặp

**Không kiểm tra tính đơn điệu.** Nếu dãy câu trả lời là `no yes no yes` thì chia đôi là vô nghĩa.

**Tìm giá trị *lớn nhất* mà quên làm tròn lên.** Khi đó nhánh "được" là `lo = mid`, nên phải viết `mid = hi - (hi - lo) / 2`, không thì lặp vô hạn như đã nói ở trên.

## 7. Kết hợp và so sánh

| Thuật toán | Trung bình | Xấu nhất | Bộ nhớ | Ổn định | Ghi nhớ |
|---|---|---|---|---|---|
| Bubble | O(n²) | O(n²) | O(1) | có | chỉ để dạy học |
| Insertion | O(n²) | O(n²) | O(1) | có | rất nhanh với n nhỏ hoặc gần sắp |
| Selection | O(n²) | O(n²) | O(1) | không | ít lần đổi chỗ nhất |
| Merge | O(n log n) | O(n log n) | O(n) | có | danh sách liên kết, dữ liệu trên đĩa |
| Quick | O(n log n) | O(n²) | O(log n) | không | nhanh nhất trên thực tế |
| Heap | O(n log n) | O(n log n) | O(1) | không | không có trường hợp xấu, kém cache |
| Counting | O(n + k) | O(n + k) | O(n + k) | có | số nguyên trong khoảng nhỏ |

**Sắp một lần, hỏi nhiều lần.** Đây là cách ghép sắp xếp với tìm nhị phân hay gặp nhất:

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> age{31, 22, 45, 28, 22, 60, 35};
    std::sort(age.begin(), age.end());  // một lần, O(n log n)

    auto between = [&](int lo, int hi) {  // mỗi câu hỏi O(log n)
        auto from = std::lower_bound(age.begin(), age.end(), lo);
        auto to = std::upper_bound(age.begin(), age.end(), hi);
        return to - from;
    };
    std::cout << between(20, 30) << " " << between(40, 100) << " " << between(50, 55) << "\n";
}
```
```output
3 2 0
```

Hai lần tìm nhị phân kẹp hai đầu của đoạn cần đếm. Khoảng cách giữa chúng là đáp án, không phải duyệt qua từng người.

**Chọn thế nào trong hệ thống thật?** Mặc định là `std::sort`. Chỉ đổi khi có lý do rõ ràng: cần ổn định, chỉ cần top k, khóa là số nhỏ và dữ liệu rất lớn, hoặc dữ liệu không vừa RAM. Rồi đo lại để chắc là việc đổi có ích.

## 8. Câu hỏi phỏng vấn

### [ss-binary] [fresher] Tìm nhị phân hoạt động thế nào? Điều kiện để dùng?
@short
Dãy phải được sắp và truy cập được phần tử bất kỳ trong O(1). Mỗi bước so phần tử giữa với giá trị cần tìm rồi bỏ đi một nửa, nên mất O(log n). Với một triệu phần tử chỉ cần khoảng 20 lần so sánh.
@detail
Điều kiện thật sự rộng hơn "đã sắp": chỉ cần một tính chất **chuyển từ sai sang đúng đúng một lần** khi đi từ trái sang phải.

Trong C++ dùng `std::lower_bound`. `std::binary_search` chỉ trả về có hay không.
@follow Có nên sắp mảng rồi tìm nhị phân cho một lần tìm không? :: Không. Sắp mất O(n log n), trong khi duyệt thẳng chỉ O(n). Chỉ đáng khi tìm nhiều lần.
@trap Quên nói điều kiện dãy đã sắp.
@key
- dãy đã sắp, truy cập ngẫu nhiên
- mỗi bước bỏ một nửa
- O(log n)

### [ss-stable] [fresher] Sắp xếp ổn định là gì? Khi nào cần?
@short
Là khi các phần tử có khóa bằng nhau giữ nguyên thứ tự ban đầu. Cần khi sắp nhiều lần theo các tiêu chí khác nhau, ví dụ sắp theo tên rồi sắp theo phòng ban mà vẫn muốn tên theo thứ tự trong mỗi phòng. `std::sort` không đảm bảo ổn định, `std::stable_sort` thì có.
@detail
Merge sort và insertion sort ổn định. Quicksort, heapsort, selection sort thì không.

Với `int` trần thì ổn định hay không không ai phân biệt được. Nó chỉ có ý nghĩa khi phần tử mang thêm dữ liệu.
@follow Làm một thuật toán không ổn định thành ổn định bằng cách nào? :: Thêm vị trí ban đầu vào khóa và dùng nó để phân định khi bằng nhau. Tốn thêm O(n) bộ nhớ.
@trap Nói `std::sort` ổn định vì "chạy thử thấy đúng". Với mảng nhỏ nó thường dùng insertion sort nên trông như ổn định.
@key
- khóa bằng nhau giữ thứ tự
- ví dụ sắp nhiều tiêu chí
- std::stable_sort, std::sort không ổn định

### [ss-quick-merge] [junior] So sánh quicksort và merge sort.
@short
Cả hai đều chia để trị và trung bình O(n log n). Quicksort làm việc chính ở bước phân hoạch, tại chỗ, hợp cache, nhưng xấu nhất O(n²) và không ổn định. Merge sort làm việc chính ở bước trộn, luôn O(n log n), ổn định, nhưng cần O(n) bộ nhớ phụ.
@detail
Chọn merge sort khi: cần ổn định, sắp danh sách liên kết (trộn chỉ cần nối lại con trỏ), hoặc dữ liệu không vừa RAM.

Chọn quicksort khi: dữ liệu trong RAM và muốn nhanh trung bình.
@follow File 100 GB, RAM 4 GB, sắp thế nào? :: External merge sort: đọc từng khối vừa RAM, sắp rồi ghi ra đĩa, sau đó trộn k khối cùng lúc bằng một min-heap.
@trap Nói quicksort luôn tốt hơn vì có chữ "quick".
@key
- phân hoạch so với trộn
- xấu nhất O(n²) so với O(n log n)
- tại chỗ so với O(n) bộ nhớ
- ổn định: merge có, quick không

### [ss-worst] [junior] Khi nào quicksort thành O(n²)? Tránh thế nào?
@short
Khi pivot luôn là phần tử nhỏ nhất hoặc lớn nhất, nên mỗi lần chỉ loại được một phần tử. Ví dụ chọn phần tử đầu làm pivot trên mảng đã sắp. Em tránh bằng cách chọn pivot ngẫu nhiên hoặc trung vị của ba, và phân hoạch ba phần khi có nhiều giá trị trùng.
@detail
Cách triệt để là introsort: đo độ sâu đệ quy, vượt khoảng 2·log₂(n) thì chuyển sang heapsort. `std::sort` làm như vậy.
@follow Chọn ngẫu nhiên thì xấu nhất còn O(n²) không? :: Về lý thuyết vẫn còn, nhưng xác suất cực nhỏ, và không ai có thể chuẩn bị trước dữ liệu xấu cho bạn.
@trap Chỉ nói "mảng đảo ngược" mà không giải thích vai trò của pivot.
@key
- pivot luôn là nhỏ nhất hoặc lớn nhất
- ví dụ mảng đã sắp với pivot đầu
- pivot ngẫu nhiên, trung vị của ba, introsort

### [ss-kth] [middle] Tìm phần tử lớn thứ k trong mảng chưa sắp?
@short
Có ba cách. Sắp hết là O(n log n). Giữ min-heap k phần tử là O(n log k), hợp với luồng dữ liệu. Nhanh nhất trung bình là quickselect: phân hoạch như quicksort nhưng chỉ đi tiếp vào bên chứa vị trí k, trung bình O(n), xấu nhất O(n²). Trong C++ là `std::nth_element`.
@detail
Vì sao O(n): n + n/2 + n/4 + … < 2n.

Heap: đẩy phần tử vào, nếu quá k thì bỏ phần tử nhỏ nhất. Cuối cùng đỉnh heap là phần tử lớn thứ k.
@follow Vì sao dùng min-heap chứ không phải max-heap để tìm k số lớn nhất? :: Vì cần bỏ nhanh phần tử **nhỏ nhất** trong số k ứng viên, tức cần nó ở đỉnh.
@trap Chỉ nêu cách sắp hết.
@key
- sắp O(n log n)
- heap kích thước k, O(n log k)
- quickselect trung bình O(n), nth_element

### [ss-rotated] [middle] Tìm một số trong mảng đã sắp nhưng bị xoay?
@short
Vẫn dùng tìm nhị phân. Tại mỗi bước, ít nhất một nửa vẫn đang được sắp. Em so `a[lo]` với `a[mid]` để biết nửa nào, rồi kiểm tra giá trị cần tìm có nằm trong nửa đó không. Có thì đi vào, không thì sang nửa kia. Vẫn O(log n).
@detail
Ví dụ `4 5 6 7 0 1 2`: `a[lo] = 4 <= a[mid] = 7` nên nửa trái đã sắp. Tìm 0 thì không nằm trong [4, 7], nên sang phải.

Khi có phần tử trùng và `a[lo] == a[mid] == a[hi]`, không biết nửa nào đã sắp. Chỉ còn cách thu hẹp từng bước, xấu nhất O(n).
@follow Tìm vị trí bị xoay thì sao? :: Tìm phần tử nhỏ nhất: so `a[mid]` với `a[hi]`. Lớn hơn thì phần tử nhỏ nhất ở bên phải, không thì ở bên trái, tính cả mid.
@trap Tìm chỗ xoay bằng một lượt O(n) rồi mới tìm nhị phân.
@key
- luôn có một nửa đang được sắp
- xác định nửa đó rồi kiểm tra khoảng
- O(log n), có trùng thì xấu nhất O(n)

### [ss-answer] [senior] Tìm nhị phân trên đáp án là gì? Cho ví dụ.
@short
Là tìm nhị phân trên khoảng giá trị của đáp án thay vì trên mảng, khi có tính đơn điệu: đã làm được với x thì làm được với mọi giá trị lớn hơn. Ví dụ tìm sức chứa nhỏ nhất của tàu để chở hết hàng trong D ngày: với mỗi sức chứa, kiểm tra tham lam trong O(n), rồi tìm nhị phân sức chứa nhỏ nhất.
@detail
Ba bước:

1. Xác định khoảng đáp án: từ kiện nặng nhất tới tổng khối lượng.
2. Viết hàm `feasible(x)` trả về được hay không.
3. Tìm x nhỏ nhất cho kết quả đúng, giống `lower_bound`.

Tổng: O(n log(khoảng giá trị)).
@follow Tính căn bậc hai nguyên của n bằng cách này? :: Tìm x lớn nhất có `x * x <= n`. Viết `x <= n / x` để tránh tràn.
@trap Không kiểm tra tính đơn điệu trước khi dùng.
@key
- tìm trên khoảng đáp án
- cần tính đơn điệu
- hàm kiểm tra feasible
- có ví dụ

### [ss-choose] [senior] Bạn chọn thuật toán sắp xếp thế nào trong một hệ thống thật?
@short
Mặc định là `std::sort`. Rồi em xem ràng buộc: cần ổn định thì `stable_sort`, chỉ cần top k thì `partial_sort` hoặc heap, khóa là số nguyên nhỏ và n rất lớn thì radix sort, dữ liệu không vừa RAM thì external merge sort, và nhiều nhân thì bản song song. Quyết định cuối cùng dựa trên đo đạc.
@detail
Các câu nên tự hỏi:

- Object lớn? Sắp mảng chỉ số hoặc con trỏ thay vì dời object.
- Dữ liệu gần như đã sắp? Insertion sort hoặc timsort tận dụng được.
- Có cần sắp không? Đôi khi chỉ cần giữ một cấu trúc đã sắp, hoặc chỉ cần bảng băm.
@follow Sắp hàng triệu struct 1 KB theo một trường int? :: Tạo mảng cặp {khóa, chỉ số}, sắp mảng đó, rồi truy cập qua chỉ số hoặc hoán vị một lần. Tránh copy 1 KB nhiều lần.
@trap Tự viết quicksort cho code sản phẩm.
@key
- mặc định std::sort
- xét ổn định, top k, kiểu khóa, bộ nhớ
- sắp chỉ số khi object lớn
- đo trước khi quyết định

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Khung tìm nhị phân nửa mở `[lo, hi)`: `lo = mid + 1` hoặc `hi = mid`.
2. `mid = lo + (hi - lo) / 2`.
3. Quicksort xấu nhất O(n²) do pivot; merge sort luôn O(n log n) nhưng tốn O(n) bộ nhớ.
4. `std::sort` không ổn định.
5. Top k thì nghĩ tới heap hoặc `nth_element`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| binary search | BAI-nờ-ri sớt-ch | Since it is sorted, I can use binary search. |
| pivot | PÍ-vợt | I pick a random pivot. |
| to partition | pa-TI-shừn | We partition the array around the pivot. |
| divide and conquer | đi-VAID ừn CONG-kơ | Merge sort is a divide-and-conquer algorithm. |
| monotonic | mo-nờ-TO-níc | The condition is monotonic, so binary search works. |

**Đọc thêm:** [std::sort](https://en.cppreference.com/w/cpp/algorithm/sort) · [std::nth_element](https://en.cppreference.com/w/cpp/algorithm/nth_element) · [std::lower_bound](https://en.cppreference.com/w/cpp/algorithm/lower_bound)
