# Sắp xếp và tìm kiếm
@hook Bạn hiếm khi tự viết sort trong công việc, nhưng rất hay bị yêu cầu viết quicksort, merge sort hay tìm nhị phân trên bảng. Chúng kiểm tra bạn có nghĩ chặt chẽ về biên và đệ quy không.

## 1. Định nghĩa và cách hoạt động

- **Sắp xếp ổn định** (stable): hai phần tử bằng nhau giữ nguyên thứ tự ban đầu.
- **Tại chỗ** (in-place): chỉ dùng thêm rất ít bộ nhớ.
- **Tìm nhị phân**: trên dãy đã sắp, mỗi lần so sánh loại bỏ một nửa.

### Quicksort

```diagram partition
1. Chọn một phần tử làm **pivot**.
2. **Phân hoạch**: dồn phần tử nhỏ hơn sang trái, phần còn lại sang phải. Pivot vào đúng vị trí cuối cùng của nó.
3. Làm lại với từng bên. Không cần bước trộn.
```

Chia đều thì có log n tầng, tổng O(n log n). Chia lệch hoàn toàn thì có n tầng, tổng O(n²). Điều này xảy ra khi luôn chọn phần tử đầu làm pivot trên mảng đã sắp.

### Merge sort

Chia đôi, sắp từng nửa, rồi **trộn** hai nửa đã sắp trong O(n). Luôn chia đều nên luôn O(n log n), đổi lại cần O(n) bộ nhớ tạm.

### Tìm nhị phân

```diagram binary-search
1. Giữ khoảng `[lo, hi)` còn có thể chứa đáp án. So phần tử giữa với giá trị cần tìm.
2. Phần tử giữa đủ lớn thì nó có thể là đáp án: đặt `hi = mid`, không phải `mid - 1`.
3. Dừng khi `lo == hi`. Đó là vị trí đầu tiên có giá trị không nhỏ hơn giá trị cần tìm.
```

### Bên dưới: CPU nhìn thấy gì

- Quicksort duyệt tuần tự từ hai phía nên rất hợp cache. Đó là lý do nó thường nhanh hơn heapsort dù cùng O(n log n).
- Tìm nhị phân nhảy xa trong bộ nhớ, và nhánh rẽ trái hay phải gần như ngẫu nhiên nên CPU đoán sai khoảng một nửa. Với mảng nhỏ, duyệt tuyến tính có thể nhanh hơn.

## 2. Cách dùng và lưu ý

Khung tìm nhị phân nên thuộc lòng, dùng khoảng nửa mở `[lo, hi)`:

```cpp good run
#include <iostream>
#include <vector>

// Vị trí đầu tiên có a[i] >= x
int lowerBound(const std::vector<int>& a, int x) {
    int lo = 0, hi = static_cast<int>(a.size());
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] < x) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}

int main() {
    std::vector<int> a{1, 3, 5, 7, 9, 11, 13};
    std::cout << lowerBound(a, 9) << " " << lowerBound(a, 4) << " " << lowerBound(a, 99) << "\n";
}
```
```output
4 2 7
```

### Lỗi 1: tràn số khi tính giữa

`(lo + hi) / 2` tràn `int` khi tổng vượt 2 147 483 647. Viết `lo + (hi - lo) / 2`, hoặc `std::midpoint` của C++20.

### Lỗi 2: lặp vô hạn

Lỗi này đến từ việc trộn hai kiểu biên. Nếu viết `lo = mid` trong khi `mid` làm tròn xuống, thì với `hi = lo + 1` sẽ có `mid == lo` và khoảng không bao giờ nhỏ lại.

Quy tắc kiểm tra: **mỗi nhánh phải làm khoảng nhỏ đi ít nhất 1**.

### Lỗi 3: quicksort gặp dữ liệu xấu

- Pivot luôn là phần tử đầu, mảng đã sắp: O(n²) và đệ quy sâu n, có thể tràn stack.
- Rất nhiều phần tử bằng nhau: phân hoạch hai phần kiểu đơn giản cũng thành O(n²). Dùng phân hoạch **ba phần**.

Cách phòng: chọn pivot ngẫu nhiên hoặc trung vị của ba phần tử, và đệ quy vào nửa nhỏ trước.

### Lỗi 4: tìm nhị phân trên dữ liệu chưa sắp

Kết quả vô nghĩa và không có cảnh báo nào. Dãy phải được sắp theo **cùng** phép so sánh dùng khi tìm.

### Mẫu mạnh hơn: tìm nhị phân trên đáp án

Khi đề hỏi "giá trị nhỏ nhất sao cho làm được", và làm được với x thì cũng làm được với mọi giá trị lớn hơn x, hãy tìm nhị phân trên chính x. Không cần mảng nào cả.

```cpp good run
#include <iostream>

// Số nguyên x lớn nhất có x * x <= n
int isqrt(int n) {
    int lo = 0, hi = n;                       // đáp án nằm trong [lo, hi]
    while (lo < hi) {
        int mid = hi - (hi - lo) / 2;         // làm tròn lên vì có lo = mid
        if (mid <= n / mid) lo = mid;
        else hi = mid - 1;
    }
    return lo;
}

int main() { std::cout << isqrt(17) << " " << isqrt(2147483647) << " " << isqrt(0) << "\n"; }
```
```output
4 46340 0
```

## 3. So sánh

| Thuật toán | Trung bình | Xấu nhất | Bộ nhớ | Ổn định | Ghi nhớ |
|---|---|---|---|---|---|
| Bubble | O(n²) | O(n²) | O(1) | có | chỉ để dạy học |
| Insertion | O(n²) | O(n²) | O(1) | có | rất nhanh với n nhỏ hoặc gần sắp |
| Selection | O(n²) | O(n²) | O(1) | không | ít lần đổi chỗ nhất |
| Merge | O(n log n) | O(n log n) | O(n) | có | hợp với danh sách liên kết, dữ liệu trên đĩa |
| Quick | O(n log n) | O(n²) | O(log n) | không | nhanh nhất trên thực tế |
| Heap | O(n log n) | O(n log n) | O(1) | không | đảm bảo xấu nhất, kém cache |
| Counting | O(n + k) | O(n + k) | O(n + k) | có | số nguyên trong khoảng nhỏ |

| Cần gì | Dùng gì |
|---|---|
| sắp hết | `std::sort` |
| giữ thứ tự khi bằng nhau | `std::stable_sort` |
| k phần tử nhỏ nhất, có thứ tự | `std::partial_sort` |
| phần tử thứ k, trung vị | `std::nth_element` |
| top k của luồng dữ liệu | `priority_queue` kích thước k |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
