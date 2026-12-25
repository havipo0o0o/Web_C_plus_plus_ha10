# Đệ quy và quy hoạch động
@hook Quy hoạch động nghe đáng sợ, nhưng thực chất là đệ quy cộng với trí nhớ. Nếu bạn viết được công thức đệ quy, phần còn lại gần như máy móc.

## Tổng quan

Bạn đứng trong một hàng người rất dài và muốn biết mình thứ mấy. Không nhìn được tới đầu hàng, bạn hỏi người phía trước: "anh đứng thứ mấy?". Người đó cũng không biết nên lại hỏi người trước nữa. Tới người đầu tiên, họ trả lời ngay: "tôi thứ 1". Câu trả lời truyền ngược về, mỗi người cộng thêm 1.

Đó là **đệ quy**: giải bài to bằng cách nhờ giải một bài y hệt nhưng nhỏ hơn.

Vấn đề là đôi khi cùng một câu bị hỏi đi hỏi lại hàng triệu lần. **Quy hoạch động** (dynamic programming, viết tắt DP) chỉ thêm một điều: câu nào trả lời rồi thì **ghi lại**.

```map
Đệ quy :: Hàm gọi chính nó trên bài nhỏ hơn.
Quay lui :: Thử một lựa chọn, đi tiếp, rồi trả lại như cũ để thử cái khác.
Ghi nhớ kết quả :: Đệ quy có trí nhớ, không tính lại.
Lập bảng :: Vòng lặp điền từ bài nhỏ lên bài lớn.
Bảng hai chiều :: Khi bài con cần hai con số để mô tả.
Tham lam :: Chọn cái tốt nhất trước mắt, và khi nào thì được phép.
```

## 1. Đệ quy

### Là gì

Hàm gọi chính nó. Hàm đệ quy nào cũng có đúng hai phần:

- **Trường hợp gốc**: bài đủ nhỏ để trả lời ngay, không gọi tiếp.
- **Bước đệ quy**: đưa về bài **nhỏ hơn**, rồi ghép kết quả.

```diagram recursion-calls
1. Muốn tính `fact(3)` thì phải biết `fact(2)`. Lời gọi này dừng lại chờ.
2. `fact(2)` cũng chưa tính được, phải chờ `fact(1)`.
3. `fact(1)` là trường hợp gốc: trả lời ngay.
4. Có câu trả lời, `fact(2)` làm tiếp phần dở dang: 2 nhân 1.
5. Cuối cùng `fact(3)` tính được 3 nhân 2. Gọi trước thì xong sau.
```

### Cách dùng

In ra lúc vào và lúc ra để thấy đúng những gì trong hình:

```cpp run
#include <iostream>
#include <string>

long fact(int n, int depth = 0) {
    std::string pad(depth * 2, ' ');
    std::cout << pad << "fact(" << n << ")?\n";
    long r = n <= 1 ? 1 : n * fact(n - 1, depth + 1);
    std::cout << pad << "= " << r << "\n";
    return r;
}

int main() { fact(3); }
```
```output
fact(3)?
  fact(2)?
    fact(1)?
    = 1
  = 2
= 6
```

**Cách viết một hàm đệ quy:** đừng lần theo từng lời gọi. Hãy viết trường hợp gốc, rồi *giả sử hàm đã chạy đúng cho bài nhỏ hơn*, và chỉ lo phần ghép.

### Bên dưới

Mỗi lời gọi chưa xong giữ một [stack frame](#/vi/l/stack-frame). Đệ quy sâu `n` tầng thì tốn O(n) stack, và sâu vài trăm nghìn tầng thì có thể crash.

Mọi đệ quy đều viết lại được bằng vòng lặp với một `std::stack` tự quản lý. Khi lời gọi đệ quy là việc **cuối cùng** của hàm (*tail recursion*), compiler có thể tự đổi nó thành vòng lặp. Nhưng C++ không đảm bảo điều đó.

### Khi nào dùng

Khi dữ liệu hoặc bài toán có cấu trúc lồng nhau: cây, thư mục, biểu thức có ngoặc, chia để trị. Còn duyệt một dãy từ đầu tới cuối thì vòng lặp rõ ràng hơn.

### Lỗi hay gặp

**Thiếu trường hợp gốc, hoặc đi vượt qua nó.** `if (n == 1) return 1;` trông ổn, cho tới khi ai đó gọi với `n = 0`: nó xuống -1, -2... rồi tràn stack. Luôn thử với giá trị nhỏ nhất có thể.

**Bài con không nhỏ đi.** Gọi lại với đúng `n` cũ thì không bao giờ dừng.

## 2. Quay lui

### Là gì

**Quay lui** (backtracking) là đệ quy để *thử mọi khả năng*. Ở mỗi bước: chọn một phương án, đi tiếp, rồi **hoàn tác** để thử phương án khác. Như đi mê cung có rắc sỏi: gặp ngõ cụt thì nhặt sỏi lùi lại.

Ví dụ liệt kê mọi tập con của `{1, 2, 3}`. Với mỗi số, có đúng hai lựa chọn: lấy hoặc không lấy.

```diagram backtrack-tree
1. Mỗi tầng là một câu hỏi. Nét liền là "lấy", nét đứt là "không lấy".
2. Lấy cả ba số: tới lá đầu tiên là 123.
3. Lùi một bước, trả lại số 3, rồi đi nhánh "không lấy 3": được 12.
4. Lùi hai bước, trả lại số 2, rồi lại hỏi tới số 3: được 13.
5. Đi hết cây. Ba câu hỏi, mỗi câu hai lựa chọn, nên có 2 × 2 × 2 = 8 tập con.
```

### Cách dùng

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

void go(const std::vector<int>& a, std::size_t i, std::vector<int>& chosen) {
    if (i == a.size()) {                          // đã hỏi hết mọi số
        if (chosen.empty()) std::cout << "-";
        for (int x : chosen) std::cout << x;
        std::cout << " ";
        return;
    }
    chosen.push_back(a[i]);                       // chọn
    go(a, i + 1, chosen);                         // đi tiếp
    chosen.pop_back();                            // hoàn tác
    go(a, i + 1, chosen);                         // nhánh không lấy a[i]
}

int main() {
    std::vector<int> chosen;
    go({1, 2, 3}, 0, chosen);
    std::cout << "\n";
}
```
```output
123 12 13 1 23 2 3 - 
```

Ba dòng "chọn, đi tiếp, hoàn tác" là khung chung của mọi bài quay lui.

### Khi nào dùng

Đề có chữ "liệt kê tất cả", "tìm mọi cách", và `n` nhỏ. Số khả năng thường tăng theo lũy thừa: 20 số đã có hơn một triệu tập con.

Vì vậy phần đáng giá nhất là **cắt nhánh** (pruning): thấy chắc chắn hỏng thì bỏ ngay, không đi tiếp. Ví dụ kinh điển là đặt `n` quân hậu lên bàn cờ `n × n` sao cho không quân nào ăn được nhau:

```cpp run
#include <iostream>
#include <vector>
using Flags = std::vector<bool>;

int place(int row, int n, Flags& col, Flags& up, Flags& down) {
    if (row == n) return 1;                       // mọi hàng đã có hậu: một cách
    int ways = 0;
    for (int c = 0; c < n; ++c) {
        // bị ăn: cắt nhánh
        if (col[c] || up[row + c] || down[row - c + n]) continue;
        col[c] = up[row + c] = down[row - c + n] = true;
        ways += place(row + 1, n, col, up, down);
        col[c] = up[row + c] = down[row - c + n] = false;  // hoàn tác
    }
    return ways;
}

int main() {
    for (int n : {4, 6, 8}) {
        Flags col(n), up(2 * n), down(2 * n + 1);
        std::cout << n << ": " << place(0, n, col, up, down) << "\n";
    }
}
```
```output
4: 2
6: 4
8: 92
```

Mỗi đường chéo được nhận ra bằng một con số: các ô cùng chéo lên có `row + c` bằng nhau, cùng chéo xuống có `row - c` bằng nhau.

### Lỗi hay gặp

**Quên hoàn tác.** Đẩy vào `chosen` mà không `pop_back` thì nhánh sau mang theo dữ liệu của nhánh trước. Kết quả sai mà không có lỗi nào được báo.

**Truyền `chosen` theo giá trị để khỏi phải hoàn tác.** Đúng, nhưng mỗi lời gọi copy cả mảng. Hãy truyền tham chiếu và hoàn tác.

## 3. Ghi nhớ kết quả

### Là gì

Bài: leo cầu thang `n` bậc, mỗi lần bước 1 hoặc 2 bậc, có bao nhiêu cách? Bước cuối cùng hoặc từ bậc `n - 1`, hoặc từ bậc `n - 2`. Vậy `f(n) = f(n - 1) + f(n - 2)`.

Viết thẳng công thức đó thành đệ quy thì đúng, nhưng chậm kinh khủng, vì cùng một câu bị hỏi lại rất nhiều lần:

```diagram dp-table
1. Đếm số cách leo 5 bậc, mỗi lần 1 hoặc 2 bậc. Đệ quy trần tính lại cùng một bài con nhiều lần.
2. Thay vào đó, lập bảng và điền trường hợp gốc: 1 cách cho bậc 1, 2 cách cho bậc 2.
3. Mỗi ô là tổng hai ô trước. Mỗi bài con chỉ tính đúng một lần.
4. Nhìn lại công thức: mỗi ô chỉ cần hai ô liền trước, nên không cần giữ cả bảng.
```

**Ghi nhớ kết quả** (memoization) là cách sửa ít tốn công nhất: giữ nguyên hàm đệ quy, thêm một cuốn sổ. Trước khi tính thì tra sổ, tính xong thì ghi vào.

### Cách dùng

```cpp run
#include <iostream>
#include <vector>

long calls = 0;

long naive(int n) {
    ++calls;
    return n <= 2 ? n : naive(n - 1) + naive(n - 2);
}
long memo(int n, std::vector<long>& book) {
    ++calls;
    if (n <= 2) return n;
    if (book[n]) return book[n];                       // đã có trong sổ
    return book[n] = memo(n - 1, book) + memo(n - 2, book);
}

int main() {
    long a = naive(30);
    std::cout << a << " after " << calls << " calls\n";
    calls = 0;
    std::vector<long> book(31);
    long b = memo(30, book);
    std::cout << b << " after " << calls << " calls\n";
}
```
```output
1346269 after 1664079 calls
1346269 after 57 calls
```

Từ hơn 1,6 triệu lời gọi xuống **57**, chỉ nhờ thêm hai dòng.

### Bên dưới

Độ phức tạp của DP luôn tính theo một công thức: **số bài con khác nhau × việc ở mỗi bài con**. Ở đây có `n` bài con, mỗi bài một phép cộng, nên O(n). Đệ quy trần thì cỡ O(1,6ⁿ).

### Khi nào dùng

Cần đủ hai điều kiện:

1. **Bài con trùng lặp**: cùng một bài con xuất hiện nhiều lần. Merge sort không có điều này, vì mỗi đoạn chỉ gặp một lần, nên thêm sổ vào cũng vô ích.
2. **Cấu trúc con tối ưu**: ghép được đáp án tốt nhất của bài lớn từ đáp án tốt nhất của các bài con.

### Lỗi hay gặp

**Dùng một giá trị hợp lệ làm dấu "chưa tính".** Ở trên, 0 nghĩa là chưa có, và ổn vì đáp án luôn lớn hơn 0. Bài mà đáp án có thể là 0 thì 0 sẽ bị tính lại mãi. Khi đó khởi tạo bằng -1, hoặc dùng `std::optional`.

## 4. Lập bảng

### Là gì

Ghi nhớ đi từ bài lớn xuống. **Lập bảng** (bottom-up) làm ngược lại: dùng vòng lặp, điền từ bài nhỏ nhất lên. Khi cần tới ô nào thì ô đó đã có sẵn.

### Cách dùng

Bài: có các loại đồng xu, cần ít nhất mấy đồng để được đúng số tiền `x`? Đi theo **năm bước**:

1. **Trạng thái**: nói `dp[x]` là gì bằng một câu đầy đủ. Ở đây: số đồng ít nhất để được đúng `x`.
2. **Công thức**: nếu đồng cuối cùng là `c`, thì trước đó đã có `x - c`. Vậy `dp[x]` là nhỏ nhất của `dp[x - c] + 1`.
3. **Gốc**: `dp[0] = 0`, không cần đồng nào.
4. **Thứ tự**: từ nhỏ lên lớn, vì `x - c` luôn nhỏ hơn `x`.
5. **Đáp án**: nằm ở `dp[amount]`.

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

int fewestCoins(const std::vector<int>& coins, int amount) {
    const int INF = amount + 1;                        // lớn hơn mọi đáp án
    std::vector<int> dp(amount + 1, INF);
    dp[0] = 0;
    for (int x = 1; x <= amount; ++x)
        for (int c : coins)
            if (c <= x) dp[x] = std::min(dp[x], dp[x - c] + 1);
    for (int v : dp) std::cout << (v == INF ? std::string("-") : std::to_string(v)) << " ";
    return dp[amount] == INF ? -1 : dp[amount];
}

int main() {
    int a = fewestCoins({1, 3, 4}, 6);
    std::cout << "=> " << a << "\n";
    int b = fewestCoins({5}, 7);
    std::cout << "=> " << b << "\n";
}
```
```output
0 1 2 1 1 2 2 => 2
0 - - - - 1 - - => -1
```

Đọc ô cuối dòng đầu: để được 6, đồng cuối có thể là 1 (còn 5, mất 2 đồng), là 3 (còn 3, mất 1 đồng), hoặc là 4 (còn 2, mất 2 đồng). Tốt nhất là đi từ ô số 3: 1 + 1 = **2** đồng.

### Bên dưới

So với ghi nhớ, lập bảng không tốn stack, không tốn lời gọi hàm, và đi tuần tự nên hợp cache. Nó còn cho phép **bỏ bớt bảng**: nếu công thức chỉ nhìn vài ô liền trước, giữ đúng vài ô đó là đủ. Bài cầu thang chỉ cần hai biến, O(1) bộ nhớ.

### Khi nào dùng

| | Ghi nhớ (trên xuống) | Lập bảng (dưới lên) |
|---|---|---|
| Dễ viết | dễ hơn, gần với công thức | phải nghĩ thứ tự điền |
| Bài con | chỉ tính cái cần tới | tính hết |
| Stack | tốn | không |
| Giảm bộ nhớ | khó | dễ |

### Lỗi hay gặp

**Lấy `INT_MAX` làm vô cùng rồi cộng 1.** Tràn số có dấu là UB. Dùng giá trị vừa đủ lớn, như `amount + 1` ở trên.

**Sai chiều duyệt ở bài cái túi.** Mỗi món đồ chỉ lấy được **một lần**, mà dùng bảng một chiều, thì phải duyệt sức chứa **từ lớn xuống nhỏ**. Duyệt từ nhỏ lên thì ô `dp[w - nặng]` có thể đã tính cả món này rồi, thành ra lấy nó nhiều lần. Bài đồng xu thì ngược lại: được lấy nhiều lần, nên duyệt từ nhỏ lên.

## 5. Bảng hai chiều

### Là gì

Khi một con số không đủ để mô tả bài con. Bài điển hình có **hai chuỗi**: tìm dãy con chung dài nhất (longest common subsequence, LCS), tức là dãy ký tự xuất hiện trong cả hai theo đúng thứ tự, không cần liền nhau. Lệnh `git diff` dựa trên bài này.

`dp[i][j]` là đáp án khi chỉ xét `i` ký tự đầu của chuỗi thứ nhất và `j` ký tự đầu của chuỗi thứ hai.

```diagram lcs-grid
1. So `ABCD` (dọc) với `ACBD` (ngang). Hàng 0 và cột 0 là lúc một chuỗi còn rỗng, nên đáp án là 0.
2. Hai ký tự **giống nhau**: dùng được cả hai, nên lấy ô chéo trên bên trái cộng 1.
3. Hai ký tự **khác nhau**: phải bỏ một trong hai, nên lấy số lớn hơn giữa ô trên và ô trái.
4. Ô cuối cùng là đáp án của cả hai chuỗi.
```

### Cách dùng

```cpp run
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <string>
#include <vector>

int lcs(const std::string& a, const std::string& b) {
    std::vector<std::vector<int>> dp(a.size() + 1, std::vector<int>(b.size() + 1, 0));
    for (std::size_t i = 1; i <= a.size(); ++i)
        for (std::size_t j = 1; j <= b.size(); ++j)
            if (a[i - 1] == b[j - 1]) dp[i][j] = dp[i - 1][j - 1] + 1;
            else dp[i][j] = std::max(dp[i - 1][j], dp[i][j - 1]);
    return dp[a.size()][b.size()];
}

int main() { std::cout << lcs("ABCD", "ACBD") << " " << lcs("interview", "internet") << "\n"; }
```
```output
3 6
```

`interview` và `internet` có chung `intere`: chữ `e` cuối nằm sau chữ `r` ở cả hai từ.

### Khi nào dùng

- Hai chuỗi hoặc hai dãy: LCS, số phép sửa ít nhất để biến chuỗi này thành chuỗi kia (*edit distance*).
- Bản đồ ô vuông: số đường đi, đường đi có tổng nhỏ nhất.
- Một dãy kèm một giới hạn: cái túi là `dp[món][sức chứa]`.

### Lỗi hay gặp

**Lẫn chỉ số bảng với chỉ số chuỗi.** Bảng có thêm hàng 0 và cột 0, nên ô `dp[i][j]` ứng với ký tự `a[i - 1]` và `b[j - 1]`.

**Muốn biết *dãy nào*, không chỉ *dài bao nhiêu*, mà đã bỏ bớt bảng.** Phải giữ cả bảng, rồi lần ngược từ ô cuối: ô chéo thì ký tự đó được chọn.

## 6. Tham lam

### Là gì

**Tham lam** (greedy): mỗi bước chọn cái tốt nhất **trước mắt**, không bao giờ xét lại. Nhanh và ngắn hơn DP nhiều. Vấn đề là nó thường **sai**.

Đổi 6 đồng bằng các loại 1, 3, 4. Tham lam lấy đồng lớn nhất trước: 4 + 1 + 1, tức 3 đồng. Đáp án đúng là 3 + 3, tức 2 đồng.

### Cách dùng

Có những bài tham lam đúng. Ví dụ: một phòng họp, nhiều cuộc họp chồng giờ nhau, xếp được **nhiều cuộc nhất** là bao nhiêu? Chọn cuộc **kết thúc sớm nhất** trước:

```cpp run
#include <algorithm>
#include <iostream>
#include <utility>
#include <vector>

int mostMeetings(std::vector<std::pair<int, int>> m) {  // {bắt đầu, kết thúc}
    std::sort(m.begin(), m.end(), [](const auto& a, const auto& b) { return a.second < b.second; });
    int count = 0, freeAt = 0;
    for (auto [start, end] : m)
        if (start >= freeAt) {  // phòng đã trống
            ++count;
            freeAt = end;
        }
    return count;
}

int main() {
    std::cout << mostMeetings({{1, 4}, {3, 5}, {0, 6}, {5, 7}, {3, 9}, {6, 10}, {8, 11}, {12, 16}}) << "\n";
}
```
```output
4
```

Bốn cuộc là 1–4, 5–7, 8–11 và 12–16.

### Khi nào dùng

Khi bạn **chứng minh** được. Cách thường dùng là *lập luận trao đổi*: lấy một đáp án tối ưu bất kỳ, thay lựa chọn đầu tiên của nó bằng lựa chọn tham lam, và chỉ ra rằng nó không tệ đi. Ở bài phòng họp: thay cuộc đầu tiên bằng cuộc kết thúc sớm nhất thì phòng trống *sớm hơn hoặc bằng*, nên mọi cuộc phía sau vẫn xếp được.

Các thuật toán tham lam nổi tiếng: Dijkstra, Kruskal, Prim, mã Huffman.

### Lỗi hay gặp

**Tin vào cảm giác "nghe hợp lý".** Với phòng họp, chọn cuộc *ngắn nhất* trước cũng nghe hợp lý, nhưng sai: một cuộc ngắn nằm vắt giữa hai cuộc dài sẽ loại cả hai. Trước khi viết, hãy cố tìm một phản ví dụ nhỏ. Không tìm được thì mới thử chứng minh.

## 7. Kết hợp và so sánh

| | Chia để trị | Quy hoạch động | Tham lam | Quay lui |
|---|---|---|---|---|
| Bài con | độc lập | trùng lặp | chỉ một | mọi lựa chọn |
| Ví dụ | merge sort | cái túi, LCS | xếp phòng họp | tập con, n quân hậu |
| Độ phức tạp | thường O(n log n) | số bài con × việc mỗi bài | thường O(n log n) | thường lũy thừa |
| Luôn tối ưu | – | có | chỉ khi chứng minh được | có |

| Đề có dấu hiệu | Thử |
|---|---|
| "có bao nhiêu cách" | DP cộng |
| "lớn nhất, nhỏ nhất", mỗi bước có lựa chọn | DP min hoặc max |
| "liệt kê tất cả" | quay lui |
| hai chuỗi | DP hai chiều |
| `n` ≤ 20 | quay lui, hoặc DP trên tập con |

**Đi từ đệ quy tới bản gọn nhất.** Đây là trình tự nên trình bày trong phỏng vấn. Bài: từ góc trên trái của lưới, chỉ đi sang phải hoặc xuống, có bao nhiêu đường tới góc dưới phải?

```cpp run
#include <iostream>
#include <vector>
using Table = std::vector<std::vector<long>>;

long slow(int r, int c) {                              // 1. công thức
    return r == 0 || c == 0 ? 1 : slow(r - 1, c) + slow(r, c - 1);
}
long memo(int r, int c, Table& book) {                 // 2. thêm sổ
    if (r == 0 || c == 0) return 1;
    long& x = book[r][c];
    if (x == 0) x = memo(r - 1, c, book) + memo(r, c - 1, book);
    return x;
}
long oneRow(int r, int c) {                            // 3. chỉ giữ một hàng
    std::vector<long> row(c + 1, 1);
    for (int i = 1; i <= r; ++i)
        for (int j = 1; j <= c; ++j)
            row[j] += row[j - 1];  // ô trên (số cũ) + ô trái (số mới)
    return row[c];
}

int main() {
    Table book(10, std::vector<long>(10));
    std::cout << slow(9, 9) << " " << memo(9, 9, book) << " " << oneRow(9, 9) << "\n";
}
```
```output
48620 48620 48620
```

| Bản | Thời gian | Bộ nhớ |
|---|---|---|
| công thức trần | lũy thừa | O(r + c) stack |
| thêm sổ | O(r · c) | O(r · c) |
| một hàng | O(r · c) | O(c) |

Bản thứ ba đáng dừng lại một chút. Trước khi ghi, `row[j]` vẫn là giá trị của **hàng trên**. Còn `row[j - 1]` vừa được tính xong nên là của **hàng này**. Cộng hai số đó chính là "ô trên cộng ô trái".

Phần khó nhất luôn là bước 1: chọn trạng thái. Nếu công thức ra lằng nhằng, thường là do trạng thái chưa đúng, chứ không phải do bạn tính sai.

## 8. Câu hỏi phỏng vấn

### [dp-recursion] [fresher] Đệ quy là gì? Ưu và nhược điểm so với vòng lặp?
@short
Là hàm tự gọi chính nó trên bài nhỏ hơn, với một trường hợp gốc để dừng. Đệ quy ngắn gọn và tự nhiên với cây hay chia để trị. Nhược điểm là mỗi lời gọi tốn một stack frame, nên đệ quy sâu có thể tràn stack. Mọi đệ quy đều viết lại được bằng vòng lặp với stack tự quản lý.
@detail
Hai câu hỏi để kiểm tra một hàm đệ quy: có trường hợp gốc chưa, và mỗi lời gọi có **tiến gần** tới gốc không?
@follow Tail recursion là gì? :: Là khi lời gọi đệ quy là việc cuối cùng của hàm. Compiler có thể đổi thành vòng lặp nên không tốn thêm stack, nhưng C++ không đảm bảo điều đó.
@trap Quên nói tới chi phí stack.
@key
- hàm gọi chính nó, có trường hợp gốc
- gọn với cây và chia để trị
- tốn stack, có thể tràn

### [dp-what] [fresher] Quy hoạch động là gì? Khi nào dùng?
@short
Là giải bài toán bằng cách chia thành bài con và lưu lại kết quả từng bài con để không tính lại. Dùng được khi các bài con trùng lặp và đáp án tối ưu ghép được từ đáp án tối ưu của bài con. Ví dụ tính Fibonacci từ lũy thừa xuống còn O(n).
@detail
Cách nói dễ hiểu: DP là đệ quy cộng với bộ nhớ đệm.

Độ phức tạp = số trạng thái × việc cho mỗi trạng thái.
@follow Memoization khác bottom-up thế nào? :: Memoization là đệ quy có nhớ, chỉ tính bài con cần tới. Bottom-up điền bảng bằng vòng lặp, không tốn stack và dễ giảm bộ nhớ.
@trap Trả lời "DP là dùng mảng hai chiều".
@key
- chia bài con và lưu kết quả
- bài con trùng lặp
- cấu trúc con tối ưu

### [dp-divide] [junior] Quy hoạch động khác chia để trị thế nào?
@short
Cả hai đều chia nhỏ bài toán. Chia để trị có các bài con độc lập, như hai nửa của merge sort, nên không có gì để dùng lại. Quy hoạch động có các bài con trùng nhau, nên lưu lại kết quả giúp giảm rất nhiều việc.
@detail
Kiểm tra nhanh: vẽ cây đệ quy với đầu vào nhỏ. Có hai nút giống hệt nhau thì nghĩ tới DP.
@follow Merge sort thêm memoization có nhanh hơn không? :: Không. Mỗi đoạn chỉ xuất hiện một lần nên không bao giờ dùng lại được.
@trap Nói hai cái là một.
@key
- bài con độc lập so với trùng lặp
- merge sort so với Fibonacci hoặc cái túi
- DP lưu kết quả

### [dp-kadane] [junior] Tìm đoạn con liên tiếp có tổng lớn nhất.
@short
Dùng thuật toán Kadane. Gọi `cur` là tổng lớn nhất của đoạn **kết thúc tại** vị trí hiện tại. Mỗi bước, hoặc nối tiếp đoạn cũ, hoặc bắt đầu lại từ phần tử này, lấy cái lớn hơn. Nhớ giá trị lớn nhất đã gặp. O(n) thời gian và O(1) bộ nhớ.
@detail
`cur = std::max(a[i], cur + a[i]); best = std::max(best, cur);`

Đây là DP với trạng thái `dp[i]` là tổng lớn nhất của đoạn kết thúc tại `i`, rút gọn còn một biến.
@follow Mọi số đều âm thì sao? :: Đáp án là số lớn nhất. Vì vậy phải khởi đầu `best = a[0]`, không phải 0.
@trap Khởi đầu `best = 0`, sai khi mọi số đều âm.
@key
- trạng thái: đoạn kết thúc tại i
- nối tiếp hoặc bắt đầu lại
- khởi đầu bằng phần tử đầu
- O(n), O(1)

### [dp-knapsack] [middle] Giải bài toán cái túi 0/1.
@short
Gọi `dp[w]` là giá trị lớn nhất với sức chứa w. Với mỗi món, duyệt w từ lớn xuống nhỏ và lấy lớn nhất giữa không chọn, tức giữ nguyên, và chọn, tức `dp[w - nặng] + giá trị`. O(n · W) thời gian, O(W) bộ nhớ.
@detail
Vì sao duyệt ngược: `dp[w - nặng]` phải là giá trị **trước khi** xét món này. Duyệt xuôi thì ô đó đã tính cả món này rồi, nên món bị dùng lại.

O(n · W) là *giả đa thức*: W lớn gấp 10 thì chậm gấp 10, dù chỉ dài thêm một chữ số.
@follow Muốn biết đã chọn những món nào? :: Giữ bảng hai chiều (hoặc bảng bit "có chọn không"), rồi lần ngược từ ô cuối.
@trap Dùng tham lam theo giá trị trên khối lượng. Chỉ đúng khi được cắt nhỏ món đồ.
@key
- dp theo sức chứa
- chọn hoặc không chọn
- duyệt ngược để mỗi món dùng một lần
- O(n · W)

### [dp-lis] [middle] Tìm dãy con tăng dài nhất?
@short
Cách O(n²): `dp[i]` là độ dài dãy tăng dài nhất kết thúc tại i, bằng 1 cộng lớn nhất của các `dp[j]` với j đứng trước và nhỏ hơn. Cách O(n log n): giữ mảng `tail`, trong đó `tail[k]` là phần tử cuối nhỏ nhất của các dãy tăng dài k + 1, rồi thay bằng tìm nhị phân.
@detail
Với mỗi x: tìm `lower_bound` của x trong `tail`. Có thì thay, không có thì thêm vào cuối. Đáp án là độ dài `tail`.

Mảng `tail` luôn tăng nên tìm nhị phân được. Nhưng nội dung của nó **không phải** là một dãy con thật.
@follow Dãy không giảm thay vì tăng nghiêm ngặt? :: Dùng `upper_bound` thay cho `lower_bound`.
@trap Nhầm dãy con (không cần liên tiếp) với đoạn con (liên tiếp).
@key
- dp[i] kết thúc tại i, O(n²)
- mảng tail và tìm nhị phân, O(n log n)
- dãy con không cần liên tiếp

### [dp-greedy] [senior] Làm sao biết bài này tham lam được hay phải dùng DP?
@short
Em thử tìm phản ví dụ nhỏ cho cách tham lam. Ví dụ đổi tiền với đồng 1, 3, 4 để được 6: tham lam cho 3 đồng, tối ưu là 2. Không tìm được thì em cố chứng minh bằng lập luận trao đổi: đổi lựa chọn đầu tiên của một đáp án tối ưu bất kỳ thành lựa chọn tham lam mà không làm nó tệ đi.
@detail
Ví dụ tham lam đúng: chọn nhiều cuộc họp nhất không trùng giờ, luôn chọn cuộc kết thúc sớm nhất. Đổi cuộc đầu tiên của đáp án tối ưu thành cuộc kết thúc sớm nhất thì vẫn hợp lệ và số cuộc không đổi.

Trong phỏng vấn, nếu không chắc: nói DP trước, rồi nói "em nghĩ tham lam có thể đúng, để em thử phản ví dụ".
@follow Kể vài thuật toán tham lam nổi tiếng. :: Dijkstra, Kruskal, Prim, mã Huffman.
@trap Khẳng định tham lam đúng vì nó đúng với ví dụ trong đề.
@key
- tìm phản ví dụ
- lập luận trao đổi
- ví dụ đổi tiền hoặc xếp lịch

### [dp-optimize] [senior] Làm sao giảm bộ nhớ và thời gian của một lời giải DP?
@short
Về bộ nhớ, em xem mỗi ô phụ thuộc vào những ô nào. Nếu chỉ cần hàng trước thì giữ hai hàng, hoặc một hàng với chiều duyệt đúng. Về thời gian, em tìm cách tính phần chuyển trạng thái nhanh hơn, bằng tổng tiền tố, deque đơn điệu, hoặc tìm nhị phân, và bỏ các chiều trạng thái thừa.
@detail
Ví dụ: khoảng cách chỉnh sửa giữa hai chuỗi có bảng n × m, nhưng mỗi hàng chỉ cần hàng trước, nên O(min(n, m)) bộ nhớ.

Đánh đổi: bỏ bảng thì không lần ngược được để biết phương án cụ thể.

Về CPU: duyệt theo hàng của mảng liền khối nhanh hơn nhiều so với duyệt theo cột.
@follow Khi nào top-down tốt hơn bottom-up? :: Khi chỉ một phần nhỏ trạng thái được dùng tới, hoặc thứ tự điền bảng khó xác định.
@trap Giảm bộ nhớ rồi mới nhận ra đề yêu cầu in ra phương án.
@key
- xem phụ thuộc, giữ hàng trước
- tăng tốc chuyển trạng thái
- mất khả năng lần ngược
- truy cập theo hàng hợp cache

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. DP = đệ quy + nhớ kết quả.
2. Nói rõ `dp[i]` nghĩa là gì trước khi viết code.
3. Độ phức tạp = số trạng thái × việc mỗi trạng thái.
4. Cái túi 0/1: duyệt sức chứa từ lớn xuống nhỏ.
5. Tham lam phải có lý do, hãy thử phản ví dụ.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| dynamic programming | đai-NE-mik PRÂU-gram-ming | This is a dynamic programming problem. |
| memoization | me-mơ-ai-ZÂY-shừn | I can speed it up with memoization. |
| overlapping subproblems | âu-vờ-LÁP-ping SÂB-pro-blầmz | It has overlapping subproblems. |
| base case | BÊYS kêys | The base case is an empty array. |
| recurrence | ri-KƠ-rừns | Let me write down the recurrence. |

**Đọc thêm:** [Dynamic programming (Wikipedia)](https://en.wikipedia.org/wiki/Dynamic_programming) · [Kadane (Wikipedia)](https://en.wikipedia.org/wiki/Maximum_subarray_problem) · [std::next_permutation](https://en.cppreference.com/w/cpp/algorithm/next_permutation)
