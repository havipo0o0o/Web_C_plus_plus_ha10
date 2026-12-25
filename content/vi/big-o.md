# Độ phức tạp Big-O
@hook Big-O cho biết thời gian hoặc bộ nhớ tăng ra sao khi dữ liệu lớn lên. Gần như mọi bài code trong phỏng vấn đều kết thúc bằng câu "độ phức tạp của cách này là bao nhiêu?".

## 1. Định nghĩa và cách hoạt động

**Big-O** mô tả tốc độ tăng của số bước khi kích thước đầu vào `n` tăng, bỏ qua hằng số và các phần nhỏ hơn. `3n² + 10n + 7` là O(n²).

- **Thời gian**: số thao tác cơ bản.
- **Bộ nhớ**: phần cấp thêm, không tính đầu vào. Đừng quên stack của đệ quy.

Chặt chẽ thì O là **chặn trên**, Ω là chặn dưới, Θ là cả hai. Trong phỏng vấn, "độ phức tạp là O(n)" thường được hiểu là Θ(n), tức chặn sát.

```diagram growth-rates
1. **O(1)** không phụ thuộc n. **O(log n)** tăng rất chậm: n gấp đôi chỉ thêm một bước.
2. **O(n)**: n gấp đôi thì việc gấp đôi. Thường là một vòng lặp.
3. **O(n log n)**: mức của các thuật toán sắp xếp tốt.
4. **O(n²)**: n gấp đôi thì việc gấp bốn. **O(2ⁿ)**: thêm **một** phần tử là việc gấp đôi.
```

### Bên dưới: đổi Big-O ra thời gian thật

Lấy mốc thô: một CPU làm khoảng 10⁸ tới 10⁹ thao tác đơn giản mỗi giây.

| n | Cách còn chạy được trong khoảng 1 giây |
|---|---|
| 20 | O(2ⁿ) |
| 500 | O(n³) |
| 10 000 | O(n²) |
| 1 000 000 | O(n log n) |
| 100 000 000 | O(n) |

Khi đề cho giới hạn của n, bảng này gợi ý luôn thuật toán cần tìm.

### Cách tính nhanh

- Hai đoạn nối tiếp: **cộng**, giữ phần lớn nhất.
- Vòng lặp lồng nhau: **nhân**.
- Mỗi bước chia đôi: **log n**.
- Đệ quy: số nút trong cây gọi hàm × việc ở mỗi nút.

```cpp run
#include <iostream>

int main() {
    int n = 1024;
    long a = 0, b = 0, c = 0;
    for (int i = 1; i < n; i *= 2) ++a;                 // log n
    for (int i = 0; i < n; ++i)
        for (int j = i; j < n; ++j) ++b;                // n(n+1)/2 = O(n²)
    for (int i = 1; i <= n; ++i)
        for (int j = i; j <= n; j += i) ++c;            // n/1 + n/2 + ... = O(n log n)
    std::cout << a << " " << b << " " << c << "\n";
}
```
```output
10 524800 7262
```

Vòng thứ ba trông như O(n²), nhưng tổng `n/1 + n/2 + … + n/n` chỉ xấp xỉ `n ln n`.

## 2. Cách dùng và lưu ý

Trong phỏng vấn, nói theo thứ tự: cách ngây thơ và độ phức tạp của nó, chỗ lãng phí, cách tốt hơn, rồi **cả thời gian lẫn bộ nhớ**.

### Lỗi 1: quên việc nằm trong hàm thư viện

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

// Trông như một vòng lặp, thật ra là O(n²)
int countDistinct(const std::vector<int>& a) {
    std::vector<int> seen;
    for (int x : a)
        if (std::find(seen.begin(), seen.end(), x) == seen.end())   // O(n)
            seen.push_back(x);
    return static_cast<int>(seen.size());
}

int main() { std::cout << countDistinct({3, 1, 3, 2, 1}) << "\n"; }
```
```output
3
```

Các hàm hay bị quên: `find` trên vector, `erase` và `insert` ở giữa, `substr`, so sánh hai chuỗi, copy cả container khi truyền tham số.

### Lỗi 2: nhầm khấu hao với trung bình

- **Khấu hao** (amortized): tổng chi phí của n thao tác chia cho n, **luôn đúng**. Ví dụ `push_back`.
- **Trung bình** (average, expected): dựa trên giả định về dữ liệu hoặc ngẫu nhiên. Ví dụ tra `unordered_map`.

### Lỗi 3: hai biến mà gọi chung là n

Duyệt hai mảng dài `n` và `m` là O(n + m); so từng cặp là O(n · m). Đừng gọi là O(n) hay O(n²) khi chúng độc lập.

### Lỗi 4: chỉ nhìn Big-O

Hai cách cùng O(n) có thể chênh nhau nhiều lần vì cache. Với n nhỏ, O(n²) đơn giản có thể thắng O(n log n). Big-O nói về **tốc độ tăng**, đo đạc mới nói về thời gian thật.

## 3. So sánh

| Cấu trúc | Truy cập | Tìm | Thêm | Xóa |
|---|---|---|---|---|
| `vector` | O(1) | O(n) | cuối O(1) khấu hao, giữa O(n) | cuối O(1), giữa O(n) |
| `vector` đã sắp | O(1) | O(log n) | O(n) | O(n) |
| `list` | O(n) | O(n) | O(1) khi có iterator | O(1) khi có iterator |
| `map`, `set` | – | O(log n) | O(log n) | O(log n) |
| `unordered_map` | – | O(1) trung bình | O(1) trung bình | O(1) trung bình |
| `priority_queue` | đỉnh O(1) | – | O(log n) | đỉnh O(log n) |

| Độ phức tạp | Dấu hiệu thường gặp |
|---|---|
| O(log n) | chia đôi, tìm nhị phân, chiều cao cây cân bằng |
| O(n) | một lượt, hai con trỏ, bảng băm |
| O(n log n) | sắp xếp trước, chia để trị, dùng heap |
| O(n²) | xét mọi cặp |
| O(2ⁿ), O(n!) | xét mọi tập con, mọi hoán vị |

**Quy tắc cải tiến:** từ O(n²) xuống, hãy thử lần lượt: bảng băm để nhớ cái đã thấy, sắp xếp rồi hai con trỏ, cửa sổ trượt, tổng tiền tố.

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
