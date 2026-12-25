# Mảng, hai con trỏ, cửa sổ trượt
@hook Phần lớn bài mảng và chuỗi trong phỏng vấn có lời giải O(n²) dễ thấy và lời giải O(n) dùng một trong vài mẫu quen thuộc. Bài này giúp bạn nhận ra mẫu nào.

## 1. Định nghĩa và cách hoạt động

- **Hai con trỏ** (two pointers): hai chỉ số cùng đi trên một dãy, mỗi bước loại bỏ được một phần chắc chắn không chứa đáp án.
- **Cửa sổ trượt** (sliding window): hai chỉ số `l`, `r` bao một đoạn liên tiếp. `r` mở rộng, `l` thu hẹp khi đoạn vi phạm điều kiện.
- **Tổng tiền tố** (prefix sum): tính trước tổng từ đầu, để tổng của mọi đoạn là một phép trừ.

"Con trỏ" ở đây chỉ là chỉ số, không phải con trỏ C++.

```diagram sliding-window
1. Tìm đoạn dài nhất không có chữ trùng. `r` đi sang phải và cửa sổ lớn dần.
2. Gặp chữ `b` thứ hai: cửa sổ vi phạm điều kiện.
3. Đẩy `l` qua chữ `b` cũ. Cửa sổ lại hợp lệ.
4. Đi tiếp tới hết. Mỗi chỉ số đi tối đa n bước, nên tổng là O(n).
```

### Bên dưới: vì sao các mẫu này nhanh

Có hai lý do. Về thuật toán, số bước giảm từ n² xuống n vì không chỉ số nào quay lại. Về CPU, dữ liệu được đọc **tuần tự** nên cache line và prefetch được tận dụng tối đa.

### Vì sao hai con trỏ từ hai đầu là đúng

Mảng đã sắp, tìm hai số có tổng `t`. Nếu `a[l] + a[r] < t` thì `a[l]` cộng với **mọi** phần tử còn lại đều nhỏ hơn `t`, vì `a[r]` là lớn nhất. Vậy bỏ `a[l]` luôn, không mất đáp án nào. Người phỏng vấn rất hay hỏi lập luận này.

```cpp good run
#include <iostream>
#include <vector>

bool hasPair(const std::vector<int>& a, int t) {   // a đã sắp tăng
    int l = 0, r = static_cast<int>(a.size()) - 1;
    while (l < r) {
        int s = a[l] + a[r];
        if (s == t) return true;
        if (s < t) ++l;
        else --r;
    }
    return false;
}

int main() { std::cout << hasPair({1, 3, 4, 8, 11}, 12) << hasPair({1, 3, 4, 8}, 100) << "\n"; }
```
```output
10
```

## 2. Cách dùng và lưu ý

Nhận dạng nhanh:

| Đề có dấu hiệu | Thử mẫu |
|---|---|
| mảng đã sắp, tìm cặp hoặc bộ ba | hai con trỏ từ hai đầu |
| "đoạn con liên tiếp dài nhất/ngắn nhất thỏa..." | cửa sổ trượt |
| "tổng đoạn", nhiều truy vấn, hoặc có số âm | tổng tiền tố, có thể kèm bảng băm |
| sửa tại chỗ, O(1) bộ nhớ | con trỏ đọc và con trỏ ghi |
| đếm số lần, tìm trùng | bảng băm, hoặc mảng đếm 256 ô cho ký tự |

Khung của cửa sổ trượt:

```cpp good run
#include <algorithm>
#include <iostream>
#include <string>

// Đoạn dài nhất có tối đa k chữ 'x'
int longest(const std::string& s, int k) {
    int best = 0, bad = 0;
    for (int l = 0, r = 0; r < static_cast<int>(s.size()); ++r) {
        if (s[r] == 'x') ++bad;              // 1. thêm s[r]
        while (bad > k)                      // 2. thu hẹp tới khi hợp lệ
            if (s[l++] == 'x') --bad;
        best = std::max(best, r - l + 1);    // 3. ghi nhận
    }
    return best;
}

int main() { std::cout << longest("aaxaxaaa", 1) << "\n"; }
```
```output
5
```

### Lỗi 1: `size()` là số không dấu

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::cout << (v.size() - 1 > 1000) << "\n";    // 0 - 1 quay vòng
}
```
```output
1
```

`for (int i = 0; i < v.size() - 1; ++i)` với vector rỗng sẽ đọc ra ngoài mảng. Ép về `int` trước (`static_cast<int>(v.size())`, hoặc `std::ssize(v)` của C++20), hoặc viết `i + 1 < v.size()`.

### Lỗi 2: tràn số khi cộng

`a[l] + a[r]` hay tổng cả mảng có thể vượt `int`. Tràn số có dấu là UB. Dùng `long long`.

### Lỗi 3: dùng cửa sổ trượt khi có số âm

Tìm đoạn có tổng ≥ t bằng cửa sổ trượt chỉ đúng khi mọi số **không âm**, vì khi đó mở rộng thì tổng không giảm. Có số âm thì chuyển sang tổng tiền tố.

### Lỗi 4: quên trường hợp biên

Luôn thử trong đầu: mảng rỗng, một phần tử, tất cả giống nhau, đáp án nằm ở đầu hoặc cuối.

## 3. So sánh

| | Hai con trỏ | Cửa sổ trượt | Tổng tiền tố | Bảng băm |
|---|---|---|---|---|
| Thời gian | O(n), thêm O(n log n) nếu phải sắp | O(n) | O(n) chuẩn bị, O(1) mỗi truy vấn | O(n) trung bình |
| Bộ nhớ thêm | O(1) | O(1) hoặc theo số ký tự | O(n) | O(n) |
| Cần điều kiện | thứ tự hoặc tính đơn điệu | đoạn liên tiếp, đơn điệu | phép toán có nghịch đảo | khóa băm được |
| Giữ chỉ số gốc | mất nếu phải sắp | có | có | có |

**Quy tắc chọn:** hỏi "đoạn liên tiếp không?" trước. Có thì cửa sổ hoặc tổng tiền tố. Không thì sắp xếp với hai con trỏ, hoặc bảng băm.

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
