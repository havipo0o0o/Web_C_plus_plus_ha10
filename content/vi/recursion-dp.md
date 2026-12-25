# Đệ quy và quy hoạch động
@hook Quy hoạch động nghe đáng sợ, nhưng thực chất là đệ quy cộng với trí nhớ. Nếu bạn viết được công thức đệ quy, phần còn lại gần như máy móc.

## 1. Định nghĩa và cách hoạt động

- **Đệ quy**: hàm giải bài toán bằng cách gọi chính nó trên bài nhỏ hơn. Phải có **trường hợp gốc** để dừng.
- **Quay lui** (backtracking): thử một lựa chọn, đi tiếp, rồi **hoàn tác** để thử lựa chọn khác.
- **Quy hoạch động** (dynamic programming, DP): lưu kết quả bài con để không tính lại. Dùng được khi có:
  1. **Bài con trùng lặp**: cùng một bài con xuất hiện nhiều lần.
  2. **Cấu trúc con tối ưu**: đáp án tối ưu ghép được từ đáp án tối ưu của bài con.
- **Tham lam** (greedy): mỗi bước chọn cái tốt nhất trước mắt và không quay lại. Nhanh, nhưng phải chứng minh được là đúng.

```diagram dp-table
1. Đếm số cách leo 5 bậc, mỗi lần 1 hoặc 2 bậc. Đệ quy trần tính lại cùng một bài con nhiều lần.
2. Thay vào đó, lập bảng và điền trường hợp gốc: 1 cách cho bậc 1, 2 cách cho bậc 2.
3. Mỗi ô là tổng hai ô trước. Mỗi bài con chỉ tính đúng một lần.
4. Nhìn lại công thức: mỗi ô chỉ cần hai ô liền trước, nên không cần giữ cả bảng.
```

### Bên dưới: hai cách viết

- **Từ trên xuống** (top-down, memoization): đệ quy cộng bảng nhớ. Dễ viết, chỉ tính bài con thật sự cần, nhưng tốn stack.
- **Từ dưới lên** (bottom-up): vòng lặp điền bảng. Không có chi phí gọi hàm, truy cập tuần tự nên hợp cache, và dễ rút gọn bộ nhớ.

```cpp run
#include <iostream>
#include <vector>

long long calls = 0;

long long naive(int n) { ++calls; return n <= 2 ? n : naive(n - 1) + naive(n - 2); }

long long memo(int n, std::vector<long long>& seen) {
    ++calls;
    if (n <= 2) return n;
    if (seen[n]) return seen[n];
    return seen[n] = memo(n - 1, seen) + memo(n - 2, seen);
}

int main() {
    long long a = naive(30);
    std::cout << a << " " << calls << "\n";
    calls = 0;
    std::vector<long long> seen(31);
    long long b = memo(30, seen);
    std::cout << b << " " << calls << "\n";
}
```
```output
1346269 1664079
1346269 57
```

Từ hơn 1,6 triệu lời gọi xuống 57.

## 2. Cách dùng và lưu ý

**Năm bước giải bài DP:**

1. **Trạng thái**: `dp[i]` nghĩa là gì? Nói thành một câu đầy đủ.
2. **Công thức**: `dp[i]` tính từ những ô nào?
3. **Gốc**: ô nào biết ngay?
4. **Thứ tự**: điền sao cho ô cần dùng đã có sẵn.
5. **Đáp án**: nằm ở ô nào?

Phần khó nhất là bước 1. Nếu công thức ra lằng nhằng, thường là do trạng thái chưa đúng.

### Ví dụ: đổi tiền

Ít đồng xu nhất để được số tiền `x`. `dp[x]` = số đồng ít nhất để được đúng `x`.

```cpp good run
#include <algorithm>
#include <iostream>
#include <vector>

int fewestCoins(const std::vector<int>& coins, int amount) {
    const int INF = amount + 1;                  // lớn hơn mọi đáp án
    std::vector<int> dp(amount + 1, INF);
    dp[0] = 0;
    for (int x = 1; x <= amount; ++x)
        for (int c : coins)
            if (c <= x) dp[x] = std::min(dp[x], dp[x - c] + 1);
    return dp[amount] == INF ? -1 : dp[amount];
}

int main() {
    std::cout << fewestCoins({1, 3, 4}, 6) << " " << fewestCoins({5}, 3) << "\n";
}
```
```output
2 -1
```

Tham lam sẽ lấy 4 + 1 + 1, tức 3 đồng. Đáp án đúng là 3 + 3, tức 2 đồng.

### Lỗi 1: thiếu hoặc sai trường hợp gốc

Đệ quy không dừng sẽ làm tràn stack. Kiểm tra với n = 0 và n = 1 trước tiên.

### Lỗi 2: tràn số ở giá trị vô cùng

Đặt `INT_MAX` làm vô cùng rồi cộng 1 là tràn số, tức UB. Dùng giá trị vừa đủ lớn như `amount + 1`.

### Lỗi 3: sai chiều duyệt trong bài cái túi

Với mảng một chiều, mỗi món **dùng một lần** thì duyệt sức chứa **từ lớn xuống nhỏ**. Duyệt từ nhỏ lên thì một món bị dùng nhiều lần (đó lại là đáp án của bài "không giới hạn số lần").

### Lỗi 4: quên hoàn tác khi quay lui

Đẩy vào `path` thì phải `pop_back` sau khi đệ quy trở về. Thiếu nó, các nhánh sau chứa dữ liệu của nhánh trước.

## 3. So sánh

| | Chia để trị | Quy hoạch động | Tham lam | Quay lui |
|---|---|---|---|---|
| Bài con | độc lập | trùng lặp | chỉ một | mọi lựa chọn |
| Ví dụ | merge sort | cái túi, LIS | xếp lịch theo giờ kết thúc | hoán vị, N quân hậu |
| Độ phức tạp | thường O(n log n) | số trạng thái × việc mỗi trạng thái | thường O(n log n) | thường lũy thừa |
| Luôn tối ưu | – | có | chỉ khi chứng minh được | có |

| Dấu hiệu trong đề | Thử |
|---|---|
| "có bao nhiêu cách" | DP cộng |
| "lớn nhất, nhỏ nhất", mỗi bước có lựa chọn | DP min/max |
| "liệt kê tất cả" | quay lui |
| hai chuỗi | DP hai chiều `dp[i][j]` |
| n ≤ 20 | quay lui hoặc DP trên tập con |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
