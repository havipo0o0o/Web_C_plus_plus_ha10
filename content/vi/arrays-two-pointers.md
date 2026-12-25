# Mảng, hai con trỏ, cửa sổ trượt
@hook Phần lớn bài mảng và chuỗi trong phỏng vấn có lời giải O(n²) dễ thấy và lời giải O(n) dùng một trong vài mẫu quen thuộc. Bài này giúp bạn nhận ra mẫu nào.

## Tổng quan

Đề bài: "tìm hai số trong mảng có tổng bằng 11". Cách ai cũng nghĩ ra là thử mọi cặp: hai vòng lặp, O(n²). Với 100 000 số là 5 tỷ cặp, chạy mất cả chục giây.

Điều đáng nói là phần lớn các cặp đó **thử cũng vô ích**. Các mẫu trong bài này đều dựa trên một ý: tìm ra lý do để *bỏ qua hàng loạt* khả năng mà chắc chắn không bỏ sót đáp án.

Có bốn mẫu, và chúng giải được phần lớn bài mảng, chuỗi trong phỏng vấn:

```map
Hai con trỏ từ hai đầu :: Mảng đã sắp, tìm cặp. Hoặc so đầu với cuối.
Con trỏ đọc và con trỏ ghi :: Sửa mảng tại chỗ, không cần mảng thứ hai.
Cửa sổ trượt :: Tìm một đoạn liên tiếp dài nhất hoặc ngắn nhất.
Tổng tiền tố :: Tổng của mọi đoạn chỉ bằng một phép trừ.
```

Từ "con trỏ" ở đây chỉ là **chỉ số** (số thứ tự trong mảng), không phải con trỏ của C++.

## 1. Hai con trỏ từ hai đầu

### Là gì

Đặt một chỉ số ở đầu, một chỉ số ở cuối, rồi cho chúng tiến lại gần nhau. Mỗi bước loại hẳn **một phần tử** không thể nằm trong đáp án.

```diagram two-pointers
1. Mảng đã sắp. Cộng số nhỏ nhất với số lớn nhất: 12, thừa. Số 11 đi với ai cũng thừa, nên bỏ nó.
2. 1 cộng 8 là 9, thiếu. Số 1 đã đi với số lớn nhất còn lại mà vẫn thiếu, nên bỏ nó.
3. 3 cộng 8 là 11. Tìm thấy sau ba bước.
```

### Cách dùng

In ra từng bước để nhìn thấy hai chỉ số di chuyển:

```cpp run
#include <iostream>
#include <vector>

bool hasPair(const std::vector<int>& a, int t) {     // a đã sắp tăng dần
    int l = 0, r = static_cast<int>(a.size()) - 1;
    while (l < r) {
        int s = a[l] + a[r];
        std::cout << a[l] << "+" << a[r] << "=" << s << " ";
        if (s == t) return true;
        if (s < t) ++l;                              // thiếu: bỏ số nhỏ nhất
        else --r;                                    // thừa: bỏ số lớn nhất
    }
    return false;
}

int main() {
    std::cout << (hasPair({1, 3, 4, 8, 11}, 11) ? "yes" : "no") << "\n";
    std::cout << (hasPair({1, 3, 4, 8}, 100) ? "yes" : "no") << "\n";
}
```
```output
1+11=12 1+8=9 3+8=11 yes
1+8=9 3+8=11 4+8=12 no
```

Mỗi vòng lặp, `l` tăng hoặc `r` giảm, nên tối đa `n` vòng: O(n) thời gian, O(1) bộ nhớ.

### Bên dưới

**Vì sao không bỏ sót?** Người phỏng vấn rất hay hỏi câu này. Lập luận: khi `a[l] + a[r] < t`, thì `a[r]` đang là số **lớn nhất** còn lại. `a[l]` ghép với số lớn nhất mà vẫn thiếu, thì ghép với ai cũng thiếu. Vậy `a[l]` không thể thuộc đáp án nào, bỏ đi là an toàn. Trường hợp thừa thì ngược lại.

**Vì sao còn nhanh với CPU?** Hai chỉ số đi tuần tự trên vùng nhớ liền khối, nên [cache](#/vi/l/cpu-cache) nạp trước được dữ liệu.

### Khi nào dùng

- Mảng **đã sắp**, tìm cặp hoặc bộ ba. Bộ ba có tổng bằng 0: cố định một số, rồi dùng hai con trỏ cho phần còn lại, O(n²).
- So đầu với cuối: chuỗi đối xứng (đọc xuôi ngược như nhau).
- Đổi chỗ đầu với cuối: đảo ngược mảng tại chỗ.

Đảo ngược còn cho một mẹo hay: **xoay** mảng sang phải `k` vị trí chỉ bằng ba lần đảo, không cần mảng phụ.

```cpp run
#include <algorithm>
#include <cctype>
#include <iostream>
#include <string_view>
#include <vector>

bool isPalindrome(std::string_view s) {              // chỉ xét chữ và số
    auto ch = [&](int i) { return static_cast<unsigned char>(s[i]); };
    int l = 0, r = static_cast<int>(s.size()) - 1;
    while (l < r) {
        if (!std::isalnum(ch(l))) ++l;
        else if (!std::isalnum(ch(r))) --r;
        else if (std::tolower(ch(l++)) != std::tolower(ch(r--))) return false;
    }
    return true;
}

int main() {
    std::cout << isPalindrome("Was it a car or a cat I saw?") << isPalindrome("hello") << "\n";

    std::vector<int> v{1, 2, 3, 4, 5};
    int k = 2;
    std::reverse(v.begin(), v.end());                // 5 4 3 2 1
    std::reverse(v.begin(), v.begin() + k);          // 4 5 | 3 2 1
    std::reverse(v.begin() + k, v.end());            // 4 5 | 1 2 3
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
10
4 5 1 2 3 
```

### Lỗi hay gặp

**Mảng chưa sắp.** Lập luận "bỏ được `a[l]`" dựa hoàn toàn vào thứ tự. Mảng chưa sắp thì sắp trước (O(n log n), và mất vị trí gốc), hoặc dùng bảng băm.

**`size() - 1` với mảng rỗng.** `size()` là số **không dấu**, nên 0 trừ 1 không ra -1 mà quay vòng thành số khổng lồ:

```cpp bad run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::cout << (v.size() - 1 > 1000) << "\n";
}
```
```output
1
```

Vì vậy `for (int i = 0; i < v.size() - 1; ++i)` với mảng rỗng sẽ đọc ra ngoài. Ép về `int` trước như trong `hasPair`, dùng `std::ssize(v)` của C++20, hoặc viết `i + 1 < v.size()`.

**Tràn số khi cộng.** `a[l] + a[r]` có thể vượt quá `int`, và tràn số có dấu là UB. Dùng `long long`.

## 2. Con trỏ đọc và con trỏ ghi

### Là gì

Cả hai chỉ số cùng đi từ trái sang phải, nhưng khác tốc độ:

- **Con trỏ đọc** xem từng phần tử, không bỏ sót.
- **Con trỏ ghi** đứng ở chỗ sẽ đặt phần tử được giữ lại tiếp theo. Mọi thứ bên trái nó là phần đã xong.

Ví dụ "dời mọi số 0 về cuối, giữ thứ tự các số khác":

```diagram read-write
1. Con trỏ đọc gặp 0: bỏ qua. Con trỏ ghi đứng yên ở ô đầu.
2. Gặp 5: chép về ô của con trỏ ghi, rồi cả hai cùng tiến.
3. Gặp 7, rồi 9: làm y như vậy. Bên trái con trỏ ghi luôn là phần đã xong.
4. Đọc hết mảng. Các ô từ con trỏ ghi trở đi được lấp bằng 0.
```

### Cách dùng

```cpp run
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <vector>

void zerosToEnd(std::vector<int>& a) {
    std::size_t w = 0;                               // chỗ ghi tiếp theo
    for (std::size_t r = 0; r < a.size(); ++r)
        if (a[r] != 0) a[w++] = a[r];
    std::fill(a.begin() + w, a.end(), 0);            // lấp phần đuôi
}

int main() {
    std::vector<int> v{0, 5, 0, 7, 9, 0};
    zerosToEnd(v);
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
5 7 9 0 0 0 
```

Con trỏ ghi không bao giờ vượt con trỏ đọc, nên không ghi đè lên thứ chưa đọc.

### Khi nào dùng

Khi đề yêu cầu "sửa tại chỗ" hoặc "O(1) bộ nhớ": lọc phần tử, bỏ phần tử trùng trong mảng đã sắp, nén chuỗi. `std::remove` và `std::unique` của STL chạy đúng theo cách này.

**Mở rộng thành ba vùng.** Mảng chỉ gồm 0, 1, 2, sắp trong một lượt. Dùng ba chỉ số `low`, `mid`, `high`, và luôn giữ đúng điều này:

| Đoạn | Chứa gì |
|---|---|
| `[0, low)` | toàn số 0 |
| `[low, mid)` | toàn số 1 |
| `[mid, high)` | chưa xét |
| `[high, n)` | toàn số 2 |

Mỗi bước xét `a[mid]`: là 0 thì đổi chỗ vào vùng đầu, là 2 thì đổi chỗ vào vùng cuối, là 1 thì cứ đi tiếp. Vùng "chưa xét" nhỏ dần tới khi hết. Hãy tự viết bài này ở phần luyện code cuối trang.

### Lỗi hay gặp

**Quên phần đuôi.** Sau vòng lặp, các ô phía sau con trỏ ghi vẫn còn giá trị cũ. Phải lấp lại hoặc cắt bỏ bằng `resize`.

**Ở bài ba vùng, đổi chỗ với vùng cuối rồi tăng `mid` luôn.** Phần tử vừa đổi về là phần tử **chưa xét**, nên `mid` phải đứng yên để xét nó.

## 3. Cửa sổ trượt

### Là gì

**Cửa sổ** là một đoạn liên tiếp từ `l` tới `r`. Thay vì tính lại từng đoạn từ đầu, ta trượt nó: thêm một phần tử ở bên phải, bỏ bớt phần tử ở bên trái, và chỉ cập nhật phần thay đổi.

```diagram sliding-window
1. Tìm đoạn dài nhất không có chữ trùng. `r` đi sang phải và cửa sổ lớn dần.
2. Gặp chữ `b` thứ hai: cửa sổ vi phạm điều kiện.
3. Đẩy `l` qua chữ `b` cũ. Cửa sổ lại hợp lệ.
4. Đi tiếp tới hết. Mỗi chỉ số đi tối đa n bước, nên tổng là O(n).
```

### Cách dùng

**Loại 1: độ dài cố định.** Dễ nhất. Ví dụ tổng lớn nhất của `k` ngày liên tiếp: mỗi bước cộng ngày mới, trừ ngày vừa rơi khỏi cửa sổ.

**Loại 2: độ dài thay đổi.** `r` luôn tiến, còn `l` chỉ tiến khi điều kiện bị vi phạm. Khung ba bước này dùng được cho rất nhiều bài:

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

int bestSumOf(const std::vector<int>& a, int k) {    // k ngày liên tiếp
    int sum = 0, best = 0;
    for (int r = 0; r < static_cast<int>(a.size()); ++r) {
        sum += a[r];
        if (r >= k) sum -= a[r - k];                 // bỏ ngày cũ nhất
        if (r >= k - 1) best = std::max(best, sum);
    }
    return best;
}

int longest(const std::string& s, int k) {  // đoạn dài nhất có tối đa k chữ x
    int best = 0, bad = 0;
    for (int l = 0, r = 0; r < static_cast<int>(s.size()); ++r) {
        if (s[r] == 'x') ++bad;                      // 1. thêm s[r]
        while (bad > k)                              // 2. thu hẹp tới khi hợp lệ
            if (s[l++] == 'x') --bad;
        best = std::max(best, r - l + 1);            // 3. ghi nhận
    }
    return best;
}

int main() {
    std::cout << bestSumOf({2, 1, 5, 1, 3, 2}, 3) << "\n";     // 5 + 1 + 3
    std::cout << longest("aaxaxaaa", 1) << "\n";
}
```
```output
9
5
```

### Bên dưới

Có vòng `while` nằm trong vòng `for`, sao vẫn là O(n)? Hãy đếm theo **chỉ số** thay vì theo vòng lặp: `r` tăng đúng `n` lần. `l` cũng chỉ tăng, không bao giờ lùi, nên tăng tối đa `n` lần **trong cả hàm**. Tổng cộng không quá `2n` bước.

### Khi nào dùng

Đề có cụm "đoạn con **liên tiếp** dài nhất (hoặc ngắn nhất) thỏa điều kiện...". Và điều kiện phải **đơn điệu**: đoạn dài đã hợp lệ thì mọi đoạn ngắn hơn nằm trong nó cũng hợp lệ (hoặc ngược lại).

### Lỗi hay gặp

**Ghi nhận đáp án sai chỗ.** Tìm đoạn **dài** nhất thì ghi nhận sau khi đã thu hẹp cho hợp lệ. Tìm đoạn **ngắn** nhất thì ghi nhận *trong lúc* thu hẹp, khi nó vẫn còn hợp lệ:

```cpp run
#include <iostream>
#include <vector>

// đoạn ngắn nhất có tổng >= t, mọi số > 0
int shortest(const std::vector<int>& a, int t) {
    int best = 0, sum = 0, l = 0;
    for (int r = 0; r < static_cast<int>(a.size()); ++r) {
        sum += a[r];
        while (sum >= t) {  // vẫn đủ: ghi nhận rồi thử ngắn hơn
            if (best == 0 || r - l + 1 < best) best = r - l + 1;
            sum -= a[l++];
        }
    }
    return best;
}

int main() { std::cout << shortest({2, 3, 1, 2, 4, 3}, 7) << "\n"; }      // 4 + 3
```
```output
2
```

**Dùng với số âm.** `shortest` ở trên dựa vào việc thêm phần tử thì tổng không giảm. Có số âm thì điều đó sai, và cửa sổ sẽ bỏ sót đáp án. Khi đó dùng tổng tiền tố.

## 4. Tổng tiền tố

### Là gì

**Tổng tiền tố** (prefix sum) là mảng `p`, trong đó `p[i]` là tổng của `i` số đầu tiên. Có nó rồi thì tổng của **mọi** đoạn chỉ là một phép trừ.

```diagram prefix-sum
1. Đi một lượt: mỗi ô của `p` bằng ô trước cộng thêm một số của `a`. `p` có nhiều hơn `a` một ô, và `p[0] = 0`.
2. Tổng từ `a[1]` tới `a[3]` là "tổng 4 số đầu" trừ "tổng 1 số đầu".
```

Giống bảng số km trên quốc lộ: muốn biết từ Vinh tới Huế bao xa, chỉ cần lấy số km ở Huế trừ số km ở Vinh, không phải đo lại đường.

### Cách dùng

Chuẩn bị mất O(n) một lần, sau đó mỗi câu hỏi "tổng từ `l` tới `r`" chỉ mất O(1).

Mẫu mạnh hơn là ghép với bảng băm. Bài: *đếm số đoạn có tổng đúng bằng k*, mảng có cả số âm. Một đoạn có tổng `k` khi `p[j] - p[i] = k`, tức là `p[i] = p[j] - k`. Vậy đi một lượt, ở mỗi vị trí hỏi: trước đây đã gặp tổng `s - k` mấy lần?

```cpp run
#include <iostream>
#include <unordered_map>
#include <vector>

int countWithSum(const std::vector<int>& a, int k) {
    std::unordered_map<long, int> seen{{0, 1}};      // tổng của 0 số đầu tiên
    long s = 0;
    int count = 0;
    for (int x : a) {
        s += x;                                      // tổng tiền tố tới đây
        if (auto it = seen.find(s - k); it != seen.end()) count += it->second;
        ++seen[s];
    }
    return count;
}

int main() { std::cout << countWithSum({3, 4, -7, 1, 3, 3, 1, -4}, 7) << "\n"; }
```
```output
4
```

Bốn đoạn đó là `3 4`, `3 4 -7 1 3 3`, `1 3 3` và `3 3 1`. Cách thử mọi đoạn là O(n²), cách này O(n).

### Khi nào dùng

- Nhiều câu hỏi về tổng đoạn trên một mảng **không đổi**.
- Bài về tổng đoạn mà có số âm.

Nếu mảng bị sửa liên tục giữa các câu hỏi, mỗi lần sửa phải tính lại `p` mất O(n). Khi đó dùng *Fenwick tree* hoặc *segment tree*, cả sửa lẫn hỏi đều O(log n).

### Lỗi hay gặp

**Lệch một ô.** `p` có `n + 1` ô, và tổng từ `l` tới `r` (tính cả hai đầu) là `p[r + 1] - p[l]`. Có ô `p[0] = 0` thì không phải viết trường hợp riêng cho đoạn bắt đầu từ đầu mảng.

**Quên `{0, 1}` trong bảng băm.** Thiếu nó thì bỏ sót mọi đoạn bắt đầu từ phần tử đầu tiên.

**Tràn số.** Tổng của nhiều `int` dễ vượt `int`. Khai báo `p` là `long long`.

## 5. Kết hợp và so sánh

| Đề có dấu hiệu | Thử mẫu |
|---|---|
| mảng đã sắp, tìm cặp hoặc bộ ba | hai con trỏ từ hai đầu |
| sửa tại chỗ, O(1) bộ nhớ | con trỏ đọc và ghi |
| đoạn **liên tiếp** dài nhất, ngắn nhất | cửa sổ trượt |
| tổng đoạn, nhiều truy vấn, hoặc có số âm | tổng tiền tố, kèm bảng băm |
| tìm trùng, đếm số lần, mảng chưa sắp | bảng băm |

| | Hai con trỏ | Cửa sổ trượt | Tổng tiền tố | Bảng băm |
|---|---|---|---|---|
| Thời gian | O(n), thêm O(n log n) nếu phải sắp | O(n) | O(n) chuẩn bị, O(1) mỗi truy vấn | O(n) trung bình |
| Bộ nhớ thêm | O(1) | O(1) hoặc theo số loại ký tự | O(n) | O(n) |
| Cần điều kiện | mảng đã sắp | đoạn liên tiếp, đơn điệu | phép tính làm ngược được (cộng thì trừ) | khóa băm được |

**Ghép hai mẫu với nhau.** Tìm đoạn **ngắn nhất** có tổng ít nhất `k`, mảng **có số âm**. Cửa sổ trượt một mình thì sai, tổng tiền tố một mình thì O(n²). Ghép lại, thêm một `deque`, thì được O(n):

```cpp run
#include <deque>
#include <iostream>
#include <vector>

int shortestAny(const std::vector<int>& a, long k) {
    std::vector<long> p(a.size() + 1);
    for (std::size_t i = 0; i < a.size(); ++i) p[i + 1] = p[i] + a[i];

    int best = -1;
    std::deque<int> start;  // các chỗ bắt đầu còn đáng xét
    for (int j = 0; j < static_cast<int>(p.size()); ++j) {
        while (!start.empty() && p[j] - p[start.front()] >= k) {
            int len = j - start.front();
            if (best == -1 || len < best) best = len;
            start.pop_front();                       // A
        }
        while (!start.empty() && p[start.back()] >= p[j]) start.pop_back();  // B
        start.push_back(j);
    }
    return best;
}

// 32 + 40 + 95
int main() { std::cout << shortestAny({84, -37, 32, 40, 95}, 167) << "\n"; }
```
```output
3
```

Hai chỗ bỏ phần tử là linh hồn của bài, và cũng là chỗ phải giải thích được:

- **A**: chỗ bắt đầu này đã đủ `k` tại `j`. Đi tiếp thì đoạn chỉ dài thêm, nên không cần nó nữa.
- **B**: `j` vừa đứng gần hơn, vừa có tổng tiền tố nhỏ hơn. Chọn `j` luôn tốt hơn chọn chỗ cũ, nên bỏ chỗ cũ.

Mỗi vị trí vào và ra `deque` đúng một lần, nên tổng là O(n).

**Khi gặp một bài lạ trong phỏng vấn,** đi theo trình tự này:

1. Hỏi lại đề: mảng dài bao nhiêu, có số âm không, có trùng không, đã sắp chưa, có được sửa không.
2. Nói cách ngây thơ và độ phức tạp của nó. Nó là điểm tựa, không phải điều xấu hổ.
3. Tìm chỗ tính đi tính lại, rồi dò bảng dấu hiệu ở trên.
4. Chạy tay một ví dụ nhỏ **trước** khi viết.
5. Viết xong thì thử mảng rỗng, một phần tử, tất cả bằng nhau, đáp án nằm ở đầu hoặc cuối.

## 6. Câu hỏi phỏng vấn

### [tp-what] [fresher] Kỹ thuật hai con trỏ là gì? Cho ví dụ.
@short
Là dùng hai chỉ số cùng đi trên một dãy để tránh xét mọi cặp. Ví dụ kiểm tra chuỗi đối xứng: một chỉ số từ đầu, một từ cuối, so sánh rồi tiến vào giữa. Mỗi phần tử chỉ được xem một lần nên O(n) thời gian và O(1) bộ nhớ.
@detail
Ba dạng hay gặp:

- **Ngược chiều**: hai đầu tiến vào giữa, như đối xứng, tìm cặp trong mảng đã sắp.
- **Cùng chiều**: một đọc, một ghi, như bỏ phần tử trùng tại chỗ.
- **Nhanh và chậm**: tìm điểm giữa hay chu trình trong danh sách liên kết.
@follow Viết hàm kiểm tra đối xứng, bỏ qua hoa thường và dấu câu? :: Cho mỗi con trỏ nhảy qua ký tự không phải chữ hay số bằng `std::isalnum`, rồi so sánh `std::tolower`. Nhớ ép sang `unsigned char` trước khi gọi.
@trap Tạo chuỗi đảo ngược rồi so sánh, quên nói là tốn O(n) bộ nhớ.
@key
- hai chỉ số trên cùng một dãy
- O(n) thay vì O(n²)
- O(1) bộ nhớ
- có ví dụ

### [tp-inplace] [fresher] Đảo ngược một mảng tại chỗ như thế nào?
@short
Đổi chỗ phần tử đầu với phần tử cuối, rồi tiến hai chỉ số vào giữa, dừng khi gặp nhau. Mất n/2 lần đổi, O(n) thời gian và O(1) bộ nhớ. Trong thực tế em dùng `std::reverse`.
@detail
```cpp good
void reverseArray(int* a, int n) {
    for (int l = 0, r = n - 1; l < r; ++l, --r) {
        int t = a[l];
        a[l] = a[r];
        a[r] = t;
    }
}
```

Điều kiện `l < r` lo luôn các trường hợp n = 0, n = 1 và n lẻ.
@follow Xoay mảng sang phải k vị trí với O(1) bộ nhớ? :: Đảo cả mảng, rồi đảo k phần tử đầu, rồi đảo phần còn lại. Nhớ lấy k %= n trước.
@trap Lặp tới hết n thay vì n/2: mảng bị đảo hai lần và trở về như cũ.
@key
- đổi chỗ hai đầu, tiến vào giữa
- dừng khi l >= r
- O(n) thời gian, O(1) bộ nhớ

### [tp-window] [junior] Cửa sổ trượt dùng cho bài nào? Vì sao có vòng while bên trong mà vẫn O(n)?
@short
Dùng cho bài tìm đoạn con liên tiếp dài nhất hoặc ngắn nhất thỏa một điều kiện. Con trỏ phải mở rộng cửa sổ, con trỏ trái thu hẹp khi điều kiện bị vi phạm. Con trỏ trái chỉ tăng, tối đa n lần trong toàn bộ quá trình, nên tổng cộng là 2n bước.
@detail
Điều kiện để dùng được là **đơn điệu**: nếu cửa sổ đã vi phạm thì mở rộng thêm vẫn vi phạm, chỉ thu hẹp mới cứu được.

"Không có ký tự trùng", "tối đa k loại ký tự", "tổng ≤ t với số không âm" đều đơn điệu.
@follow Cửa sổ có độ dài cố định k thì sao? :: Dễ hơn: thêm phần tử mới, bỏ phần tử cách đó k vị trí. Ví dụ trung bình trượt.
@trap Trả lời O(n²) vì thấy hai vòng lặp.
@key
- đoạn con liên tiếp
- r mở rộng, l thu hẹp
- l chỉ tăng nên tổng O(n)

### [tp-prefix] [junior] Tổng tiền tố giải quyết bài toán gì?
@short
Tính trước tổng của i phần tử đầu tiên, để tổng đoạn bất kỳ là hiệu của hai giá trị. Chuẩn bị mất O(n), mỗi truy vấn sau đó là O(1). Rất hợp khi có nhiều truy vấn tổng trên mảng không đổi.
@detail
Dùng `p[0] = 0` và `p[i+1] = p[i] + a[i]`. Tổng `a[l..r]` là `p[r+1] - p[l]`.

Mở rộng cho bảng hai chiều: tổng hình chữ nhật cần bốn giá trị.
@follow Đếm số đoạn con có tổng bằng k, mảng có số âm? :: Đi một lượt, giữ tổng tiền tố hiện tại `s` và bảng băm đếm các tổng đã gặp. Mỗi bước cộng thêm số lần `s - k` đã xuất hiện. O(n).
@trap Quên phần tử `p[0] = 0` nên sai với đoạn bắt đầu từ 0.
@key
- p[i] là tổng i phần tử đầu
- tổng đoạn bằng hiệu hai giá trị
- O(n) chuẩn bị, O(1) mỗi truy vấn

### [tp-sorted-pair] [middle] Tìm cặp có tổng cho trước trong mảng đã sắp. Chứng minh cách của bạn đúng.
@short
Đặt hai con trỏ ở hai đầu. Tổng nhỏ hơn đích thì tăng con trỏ trái, lớn hơn thì giảm con trỏ phải. Nó đúng vì khi tổng nhỏ hơn đích, phần tử trái đã ghép với phần tử lớn nhất còn lại mà vẫn thiếu, nên không thể thuộc cặp nào khác. Mỗi bước loại một phần tử nên O(n).
@detail
Đây là lập luận **bất biến**: nếu tồn tại đáp án, nó luôn nằm trong đoạn `[l, r]` hiện tại.

Nếu mảng chưa sắp: bảng băm O(n) bộ nhớ, hoặc sắp trước O(n log n) và mất chỉ số gốc.
@follow Mở rộng cho ba số có tổng bằng 0? :: Sắp xếp, cố định phần tử thứ nhất rồi dùng hai con trỏ cho phần còn lại: O(n²). Nhớ bỏ qua giá trị trùng để không ra bộ ba lặp.
@trap Viết code đúng nhưng không giải thích được vì sao không bỏ sót.
@key
- hai con trỏ từ hai đầu
- mỗi bước loại chắc chắn một phần tử
- O(n) thời gian, O(1) bộ nhớ

### [tp-dutch] [middle] Sắp mảng chỉ gồm 0, 1, 2 trong một lượt?
@short
Dùng ba con trỏ, gọi là *Dutch national flag*. `low` là chỗ đặt số 0 tiếp theo, `high` là chỗ đặt số 2, `mid` đi xét. Gặp 0 thì đổi với `low`, gặp 2 thì đổi với `high`, gặp 1 thì đi tiếp. Một lượt, O(n) và O(1) bộ nhớ.
@detail
Chi tiết dễ sai: khi đổi với `high`, **không** tăng `mid`, vì phần tử vừa đổi về chưa được xét. Khi đổi với `low` thì tăng cả hai, vì phần tử đổi về chắc chắn là 1 hoặc chính nó.

Đây cũng là bước phân hoạch ba phần của quicksort khi có nhiều khóa trùng.
@follow Có cách nào đơn giản hơn không? :: Đếm số lần 0, 1, 2 rồi ghi lại. Hai lượt, vẫn O(n). Nhưng không dùng được khi phần tử là object mang theo dữ liệu khác.
@trap Tăng `mid` sau khi đổi với `high`.
@key
- ba vùng: 0, 1, 2
- đổi với high thì không tăng mid
- một lượt O(n), O(1) bộ nhớ

### [tp-kadane-window] [senior] Tìm đoạn con ngắn nhất có tổng ít nhất K khi mảng có số âm?
@short
Cửa sổ trượt thường không đúng vì có số âm thì tổng không đơn điệu. Em dùng tổng tiền tố và một deque giữ các chỉ số có tổng tiền tố tăng dần. Với mỗi vị trí, lấy khỏi đầu deque các chỉ số cho tổng đủ K, và bỏ khỏi cuối các tổng lớn hơn hoặc bằng tổng hiện tại. Mỗi chỉ số vào ra một lần nên O(n).
@detail
Hai nhận xét làm nên lời giải:

1. Nếu `p[j] - p[i] >= K` thì `i` đã có đáp án tốt nhất của nó, bỏ được.
2. Nếu `i < j` và `p[i] >= p[j]` thì `i` vô dụng: `j` vừa gần hơn vừa cho tổng lớn hơn.

Cấu trúc này gọi là **monotonic deque**, cũng dùng cho bài "lớn nhất trong mọi cửa sổ độ dài k".
@follow Nếu mọi số đều dương thì sao? :: Cửa sổ trượt bình thường là đủ, O(n) thời gian và O(1) bộ nhớ.
@trap Dùng cửa sổ trượt mà không hỏi mảng có số âm không.
@key
- số âm làm mất tính đơn điệu
- tổng tiền tố với deque đơn điệu
- mỗi chỉ số vào ra một lần, O(n)

### [tp-approach] [senior] Khi gặp một bài mảng lạ trong phỏng vấn, bạn tiếp cận thế nào?
@short
Đầu tiên em hỏi lại đề: kích thước, có số âm không, có trùng không, đã sắp chưa, có được sửa mảng không. Rồi em nói cách ngây thơ và độ phức tạp, tìm chỗ tính lặp lại, và đề xuất mẫu phù hợp. Trước khi viết em chạy tay một ví dụ nhỏ, viết xong thì thử các trường hợp biên.
@detail
Người phỏng vấn chấm **cách nghĩ** nhiều hơn kết quả. Nói to những gì đang cân nhắc.

Mỗi câu hỏi làm rõ nên dẫn tới một quyết định: "mảng đã sắp" thì hai con trỏ, "n ≤ 20" thì thử mọi tập con, "nhiều truy vấn" thì tính trước.
@follow Nếu bí hoàn toàn thì sao? :: Nói rõ mình đang kẹt ở đâu, giải bài nhỏ hơn hoặc đơn giản hơn, thử vài ví dụ để tìm quy luật. Im lặng lâu là tệ nhất.
@trap Lao vào viết code ngay khi chưa hiểu đề.
@key
- hỏi làm rõ đề
- cách ngây thơ trước, rồi cải tiến
- chạy tay ví dụ, thử biên

## 7. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. "Đoạn con liên tiếp" gợi ý cửa sổ trượt hoặc tổng tiền tố.
2. "Đã sắp" gợi ý hai con trỏ hoặc tìm nhị phân.
3. Có số âm thì cửa sổ trượt theo tổng không còn đúng.
4. Cẩn thận `v.size() - 1` khi vector rỗng.
5. Luôn giải thích **vì sao không bỏ sót đáp án**.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| two pointers | tu POI-tờz | I will use two pointers, one from each end. |
| sliding window | SLAI-đinh WIN-đâu | A sliding window keeps the longest valid range. |
| subarray | SÂB-ờ-rây | A subarray is contiguous. |
| in place | in PLÊYS | We can do it in place with constant extra space. |
| edge case | ét-j KÊYS | Let me check the edge cases. |

**Đọc thêm:** [std::reverse](https://en.cppreference.com/w/cpp/algorithm/reverse) · [std::partial_sum](https://en.cppreference.com/w/cpp/algorithm/partial_sum) · [std::ssize](https://en.cppreference.com/w/cpp/iterator/size)
