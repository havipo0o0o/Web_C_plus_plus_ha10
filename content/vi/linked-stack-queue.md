# Danh sách liên kết, stack, queue
@hook Các bài danh sách liên kết kiểm tra bạn có điều khiển được con trỏ hay không. Stack và queue thì đứng sau rất nhiều thứ: dấu ngoặc, duyệt cây, bộ đệm, undo.

## 1. Định nghĩa và cách hoạt động

- **Danh sách liên kết**: mỗi nút giữ dữ liệu và con trỏ tới nút kế (đơn), hoặc cả nút trước (đôi).
- **Stack**: vào sau ra trước (LIFO). `push`, `pop`, `top` đều O(1).
- **Queue**: vào trước ra trước (FIFO).
- **Deque**: thêm và bớt ở cả hai đầu.
- **Heap / priority_queue**: luôn lấy ra phần tử lớn nhất (hoặc nhỏ nhất), O(log n).

### Bên dưới

Mỗi nút của danh sách thường là một lần cấp phát riêng, nằm rải rác trên heap. Đi qua danh sách, CPU phải đọc xong nút này mới biết địa chỉ nút sau, nên không nạp trước được. Đó là lý do danh sách thường **chậm hơn vector** dù Big-O nói ngược lại.

`std::stack` và `std::queue` không phải container thật mà là *adapter*: chúng bọc `std::deque` và chỉ mở ra vài thao tác.

### Đảo danh sách: bài kinh điển nhất

```diagram list-reverse
1. Cần ba con trỏ. `prev` là phần đã đảo, `cur` là nút đang xử lý.
2. Nhớ nút kế vào `next` **trước**, rồi mới quay mũi tên của `cur` về `prev`.
3. Tiến cả hai con trỏ lên một nút.
4. Làm lại với nút 2.
5. Khi `cur` là null, `prev` chính là đầu mới.
```

```cpp good run
#include <iostream>

struct Node { int val; Node* next; };

Node* reverse(Node* head) {
    Node* prev = nullptr;
    while (head) {
        Node* next = head->next;   // 1. nhớ nút kế
        head->next = prev;         // 2. quay mũi tên
        prev = head;               // 3. tiến lên
        head = next;
    }
    return prev;
}

int main() {
    Node c{3, nullptr}, b{2, &c}, a{1, &b};
    for (Node* p = reverse(&a); p; p = p->next) std::cout << p->val << " ";
    std::cout << "\n";
}
```
```output
3 2 1 
```

## 2. Cách dùng và lưu ý

### Ba mẹo cho danh sách

- **Nút giả** (dummy) đứng trước đầu: khỏi xử lý riêng trường hợp đầu danh sách thay đổi.
- **Nhanh và chậm**: một con trỏ đi hai bước, một đi một bước. Dùng tìm điểm giữa, tìm chu trình.
- **Khoảng cách cố định**: cho một con trỏ đi trước n nút để tìm nút thứ n từ cuối.

### Lỗi 1: mất phần còn lại của danh sách

Gán `cur->next = prev` trước khi lưu `cur->next` cũ thì phần sau không còn ai trỏ tới: vừa sai, vừa leak.

### Lỗi 2: dùng nút sau khi xóa

```cpp bad run asan expect=AddressSanitizer
struct Node { int val; Node* next; };

void destroy(Node* p) {
    while (p) {
        delete p;
        p = p->next;      // đọc nút vừa xóa
    }
}

int main() { destroy(new Node{1, new Node{2, nullptr}}); }
```

Lưu `next` trước khi `delete`.

### Lỗi 3: gọi top, front, pop khi rỗng

Với `std::stack`, `std::queue`, `std::priority_queue`, gọi các hàm này khi rỗng là UB, không phải exception. Luôn kiểm tra `empty()`. Ngoài ra `pop()` trả về `void`, muốn lấy giá trị phải gọi `top()` hoặc `front()` trước.

### Lỗi 4: hủy danh sách dài bằng `unique_ptr` làm tràn stack

`struct Node { std::unique_ptr<Node> next; };` hủy theo kiểu đệ quy: mỗi nút hủy nút sau. Danh sách vài trăm nghìn nút có thể tràn stack. Hãy viết destructor bằng vòng lặp.

### Khi nào stack là câu trả lời

Khi bài cần "cái gần nhất chưa xử lý xong": khớp ngoặc, tính biểu thức, phần tử lớn hơn kế tiếp, undo, hoặc biến đệ quy thành vòng lặp.

```cpp good run
#include <iostream>
#include <stack>
#include <vector>

// Với mỗi phần tử: số lớn hơn gần nhất bên phải
std::vector<int> nextGreater(const std::vector<int>& a) {
    std::vector<int> out(a.size(), -1);
    std::stack<int> waiting;                    // chỉ số chưa có đáp án
    for (int i = 0; i < static_cast<int>(a.size()); ++i) {
        while (!waiting.empty() && a[waiting.top()] < a[i]) {
            out[waiting.top()] = a[i];
            waiting.pop();
        }
        waiting.push(i);
    }
    return out;
}

int main() {
    for (int x : nextGreater({2, 1, 5, 3, 4})) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
5 5 -1 4 -1 
```

Mỗi chỉ số vào và ra stack đúng một lần, nên O(n) dù có vòng `while` bên trong. Mẫu này gọi là **monotonic stack**.

## 3. So sánh

| | Mảng / `vector` | Danh sách liên kết |
|---|---|---|
| Truy cập phần tử thứ i | O(1) | O(n) |
| Thêm vào đầu | O(n) | O(1) |
| Thêm, xóa khi đã có vị trí | O(n) | O(1) |
| Bộ nhớ thêm | phần capacity dư | một hoặc hai con trỏ mỗi nút, cộng chi phí cấp phát |
| Cache | rất tốt | kém |
| Địa chỉ phần tử | có thể đổi | không đổi |

| | `stack` | `queue` | `priority_queue` |
|---|---|---|---|
| Lấy ra | mới nhất | cũ nhất | lớn nhất |
| Thêm, bớt | O(1) | O(1) | O(log n) |
| Bọc quanh | `deque` | `deque` | `vector` dạng heap |
| Dùng cho | ngoặc, DFS, undo | BFS, bộ đệm | top k, Dijkstra, lập lịch |

## 4. Câu hỏi phỏng vấn

### [ls-array-list] [fresher] So sánh mảng và danh sách liên kết.
@short
Mảng nằm liền khối, truy cập theo chỉ số O(1), nhưng chèn giữa phải dời phần tử O(n). Danh sách liên kết chèn và xóa O(1) khi đã có vị trí, nhưng muốn tới vị trí đó phải đi từng nút O(n). Trên thực tế mảng thường nhanh hơn vì tận dụng cache.
@detail
Danh sách có ích khi: cần địa chỉ phần tử không đổi, cắt nối cả đoạn trong O(1) (`splice`), hoặc giữ sẵn iterator tới giữa danh sách như trong LRU cache.
@follow Vì sao chèn vào list là O(1) mà người ta vẫn khuyên dùng vector? :: Vì phải tìm vị trí trước, mất O(n) với nhiều cache miss. Dời phần tử trong vector là copy một khối liên tục, CPU làm rất nhanh.
@trap Nói "list chèn O(1) nên luôn nhanh hơn".
@key
- truy cập O(1) so với O(n)
- chèn O(n) so với O(1) khi có vị trí
- cache khiến mảng nhanh hơn trên thực tế

### [ls-stack-queue] [fresher] Stack và queue khác nhau thế nào? Cho ví dụ thực tế.
@short
Stack là vào sau ra trước, ví dụ nút undo hoặc các lời gọi hàm lồng nhau. Queue là vào trước ra trước, ví dụ hàng đợi in hoặc hàng đợi công việc giữa các thread. Cả hai thêm và lấy ra đều O(1).
@detail
Trong C++, `std::stack` và `std::queue` là adapter bọc `std::deque`. Có thể đổi: `std::stack<int, std::vector<int>>`.
@follow Cài queue bằng hai stack thế nào? :: Một stack để vào, một stack để ra. Khi stack ra rỗng thì đổ hết từ stack vào sang, thứ tự tự đảo lại. Mỗi phần tử bị chuyển tối đa một lần nên O(1) khấu hao.
@trap Nói `pop()` trả về phần tử. Trong C++ nó trả về `void`.
@key
- LIFO và FIFO
- ví dụ thực tế cho từng loại
- thêm và lấy ra O(1)

### [ls-reverse] [junior] Đảo ngược danh sách liên kết đơn.
@short
Đi một lượt với ba con trỏ: trước, hiện tại, kế tiếp. Ở mỗi nút, em lưu nút kế, trỏ nút hiện tại về nút trước, rồi tiến lên. Kết thúc thì con trỏ trước là đầu mới. O(n) thời gian, O(1) bộ nhớ.
@detail
Bản đệ quy ngắn nhưng tốn O(n) stack:

`Node* r = reverse(head->next); head->next->next = head; head->next = nullptr; return r;`

Nhớ trường hợp danh sách rỗng và có một nút.
@follow Đảo từng nhóm k nút thì sao? :: Đếm đủ k nút trước, đảo đoạn đó bằng cách trên, nối đầu cũ của đoạn với kết quả của phần sau. Phần dư ít hơn k giữ nguyên.
@trap Copy giá trị ra mảng rồi ghi ngược lại, trong khi đề muốn đổi con trỏ.
@key
- ba con trỏ prev, cur, next
- lưu next trước khi đổi
- O(n) thời gian, O(1) bộ nhớ

### [ls-cycle] [junior] Phát hiện danh sách liên kết có chu trình?
@short
Dùng hai con trỏ, một đi một bước, một đi hai bước. Nếu có chu trình thì con trỏ nhanh sẽ gặp con trỏ chậm. Nếu không thì con trỏ nhanh tới null. O(n) thời gian và O(1) bộ nhớ, tốt hơn cách lưu các nút đã thăm vào set.
@detail
Vì sao chắc chắn gặp: khi cả hai đã vào chu trình, khoảng cách giữa chúng giảm đúng 1 sau mỗi bước, nên không thể nhảy qua nhau.
@follow Tìm nút bắt đầu chu trình? :: Sau khi gặp nhau, đưa một con trỏ về đầu, rồi cho cả hai cùng đi một bước. Chỗ gặp lại chính là nút bắt đầu. Lý do: quãng từ đầu tới đó bằng quãng từ điểm gặp tới đó, cộng một số nguyên vòng.
@trap Quên kiểm tra `fast && fast->next` trước khi nhảy hai bước.
@key
- con trỏ nhanh và chậm
- gặp nhau thì có chu trình
- O(n) thời gian, O(1) bộ nhớ

### [ls-brackets] [middle] Kiểm tra chuỗi ngoặc có hợp lệ không?
@short
Dùng stack. Gặp ngoặc mở thì đẩy vào. Gặp ngoặc đóng thì đỉnh stack phải là ngoặc mở cùng loại, nếu stack rỗng hoặc khác loại là sai. Cuối cùng stack phải rỗng. O(n) thời gian và bộ nhớ.
@detail
Ba trường hợp phải thử: `"("` (còn thừa mở), `")"` (stack rỗng), `"([)]"` (đan chéo).

Nếu chỉ có một loại ngoặc thì một biến đếm là đủ: không được âm giữa chừng và phải về 0.
@follow Tính biểu thức "3+4*2" thế nào? :: Dùng hai stack, một cho số, một cho phép toán, tính trước khi gặp phép toán có độ ưu tiên thấp hơn hoặc bằng. Đây là thuật toán shunting-yard.
@trap Chỉ đếm số ngoặc mở và đóng bằng nhau: `")("` sẽ được coi là đúng.
@key
- stack chứa ngoặc mở
- đỉnh phải khớp loại
- kiểm tra rỗng lúc đóng và lúc kết thúc

### [ls-lru] [middle] Thiết kế LRU cache với get và put O(1).
@short
Kết hợp bảng băm và danh sách liên kết đôi. Danh sách giữ thứ tự dùng gần đây, đầu là mới nhất. Bảng băm ánh xạ khóa tới vị trí nút trong danh sách. Khi `get` hoặc `put`, chuyển nút lên đầu. Khi đầy thì bỏ nút cuối và xóa khóa của nó khỏi bảng băm.
@detail
Vì sao cần cả hai: bảng băm tìm O(1) nhưng không có thứ tự; danh sách đôi cắt nối O(1) nhưng không tìm nhanh được.

Trong C++: `std::list<std::pair<K, V>>` và `std::unordered_map<K, list::iterator>`. `list.splice` chuyển nút lên đầu mà không cấp phát, và iterator vẫn hợp lệ.
@follow Vì sao nút trong danh sách phải lưu cả khóa? :: Khi bỏ nút cuối, cần khóa để xóa mục tương ứng trong bảng băm.
@follow Cho nhiều thread dùng chung thì sao? :: Mỗi `get` cũng thay đổi danh sách nên khóa đọc/ghi không giúp gì nhiều. Bắt đầu bằng một mutex, rồi chia thành nhiều cache nhỏ theo hash của khóa nếu tranh chấp cao.
@trap Dùng vector để giữ thứ tự: mỗi lần dùng mất O(n).
@key
- bảng băm và danh sách liên kết đôi
- chuyển nút lên đầu khi dùng
- bỏ nút cuối khi đầy
- nút phải giữ khóa

### [ls-ring] [senior] Bộ đệm vòng (ring buffer) là gì? Khi nào hơn queue thường?
@short
Là mảng cố định dùng như vòng tròn, với chỉ số đọc và chỉ số ghi quay về đầu khi tới cuối. Nó không cấp phát khi chạy, dữ liệu liền khối nên hợp cache, và thời gian mỗi thao tác ổn định. Hợp cho âm thanh, mạng, log, và truyền dữ liệu giữa hai thread.
@detail
Phân biệt đầy với rỗng khi hai chỉ số bằng nhau: giữ thêm biến đếm, bỏ trống một ô, hoặc cho chỉ số tăng mãi rồi lấy dư khi truy cập.

Dung lượng là lũy thừa của 2 thì `i % cap` đổi thành `i & (cap - 1)`.
@follow Với một thread ghi và một thread đọc, có cần mutex không? :: Không nhất thiết. Mỗi chỉ số chỉ do một thread ghi, nên dùng hai biến atomic với release khi công bố và acquire khi đọc là đủ. Nên đặt hai chỉ số ở hai cache line khác nhau để tránh false sharing.
@trap Quên nói cách xử lý khi đầy: chặn, bỏ dữ liệu mới, hay ghi đè dữ liệu cũ.
@key
- mảng cố định, chỉ số quay vòng
- không cấp phát, hợp cache
- phân biệt đầy và rỗng
- chính sách khi đầy

### [ls-merge-k] [senior] Trộn k danh sách đã sắp thành một.
@short
Dùng min-heap chứa nút đầu của mỗi danh sách. Mỗi lần lấy nút nhỏ nhất ra, nối vào kết quả, rồi đẩy nút kế của nó vào. Với tổng N nút thì O(N log k) thời gian, O(k) bộ nhớ. Cách khác là trộn từng cặp theo kiểu chia để trị, cũng O(N log k) mà không cần heap.
@detail
Cách ngây thơ là trộn lần lượt từng danh sách vào kết quả: O(N · k), vì các nút đầu bị duyệt lại nhiều lần.

`priority_queue` cần hàm so sánh **đảo ngược**: `[](Node* a, Node* b) { return a->val > b->val; }`.
@follow Ứng dụng thực tế ở đâu? :: Bước cuối của external merge sort, gộp log từ nhiều máy theo thời gian, và LSM-tree trong cơ sở dữ liệu.
@trap Gom hết vào vector rồi sort: O(N log N), bỏ phí việc các danh sách đã sắp.
@key
- min-heap giữ k nút đầu
- O(N log k)
- hoặc trộn từng cặp

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Lưu `next` trước khi đổi hay xóa một nút.
2. Dùng nút giả khi đầu danh sách có thể thay đổi.
3. Kiểm tra `fast && fast->next`.
4. `pop()` trong C++ không trả về giá trị; gọi khi rỗng là UB.
5. LRU = bảng băm + danh sách liên kết đôi.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| linked list | LINK-tịd list | I will reverse the linked list iteratively. |
| dummy node | ĐÂM-mi nâud | A dummy node simplifies the head case. |
| fast and slow pointers | fast ừn slâu | Fast and slow pointers detect a cycle. |
| last in, first out | last in fơst aut | A stack is last in, first out. |
| to evict | i-VÍCT | We evict the least recently used entry. |

**Đọc thêm:** [std::list](https://en.cppreference.com/w/cpp/container/list) · [std::stack](https://en.cppreference.com/w/cpp/container/stack) · [std::priority_queue](https://en.cppreference.com/w/cpp/container/priority_queue)
