# Danh sách liên kết, stack, queue
@hook Các bài danh sách liên kết kiểm tra bạn có điều khiển được con trỏ hay không. Stack và queue thì đứng sau rất nhiều thứ: dấu ngoặc, duyệt cây, bộ đệm, undo.

## Tổng quan

Trong `vector`, các phần tử đứng sát nhau thành hàng. Chèn một người vào đầu hàng thì mọi người phía sau phải lùi một bước.

**Danh sách liên kết** thì khác. Nó giống trò tìm kho báu: mỗi tờ giấy ghi một món đồ, kèm địa chỉ của tờ giấy kế tiếp. Muốn chèn thêm một chặng, chỉ cần sửa địa chỉ trên một tờ giấy. Đổi lại, muốn tới chặng thứ mười thì phải đi đủ chín chặng trước.

Còn **stack** và **queue** không nói về cách nằm trong bộ nhớ, mà là *luật*: trong những thứ đang chờ, thứ nào được lấy ra trước.

```map
Danh sách liên kết :: Mỗi nút giữ địa chỉ của nút kế.
Đảo ngược danh sách :: Quay từng mũi tên mà không làm mất phần còn lại.
Con trỏ nhanh và con trỏ chậm :: Tìm điểm giữa, phát hiện vòng.
Stack :: Vào sau ra trước.
Queue :: Vào trước ra trước.
Bộ đệm vòng :: Một queue nằm gọn trong mảng cố định.
```

## 1. Danh sách liên kết

### Là gì

Một chuỗi các **nút** (node). Mỗi nút gồm dữ liệu và một con trỏ tới nút kế. Nút cuối trỏ tới `nullptr`. Chương trình chỉ cần giữ con trỏ tới nút đầu, gọi là `head`.

Danh sách **đơn** chỉ có con trỏ tới nút sau. Danh sách **đôi** có thêm con trỏ về nút trước, nên đi lùi được và tự gỡ một nút ra được.

```diagram list-insert
1. Muốn chèn 15 sau 10. Tạo nút mới trước, chưa động vào danh sách.
2. Cho nút mới trỏ tới 20. Lúc này có hai mũi tên cùng trỏ vào 20, chưa mất gì.
3. Cho 10 trỏ tới nút mới. Xong, chỉ sửa đúng hai con trỏ.
4. Làm **ngược thứ tự** thì địa chỉ của 20 bị ghi đè trước khi kịp dùng. Cả phần sau mất dấu.
```

### Cách dùng

```cpp run
#include <iostream>

struct Node { int val; Node* next; };

void insertAfter(Node* prev, int x) {
    prev->next = new Node{x, prev->next};  // đọc prev->next cũ xong mới ghi đè
}
void print(const Node* p) {
    for (; p; p = p->next) std::cout << p->val << " ";
    std::cout << "\n";
}
void destroy(Node* p) {
    while (p) {
        Node* next = p->next;                   // nhớ trước khi xóa
        delete p;
        p = next;
    }
}

int main() {
    Node* head = new Node{10, new Node{20, new Node{30, nullptr}}};
    insertAfter(head, 15);
    print(head);
    head = new Node{5, head};                   // thêm vào đầu: O(1)
    print(head);
    destroy(head);
}
```
```output
10 15 20 30 
5 10 15 20 30 
```

Dòng `new Node{x, prev->next}` gộp cả bước 2 và 3 trong hình: nút mới được tạo với địa chỉ cũ, xong rồi `prev->next` mới đổi.

### Bên dưới

Mỗi nút là một lần xin heap riêng, nên chúng nằm **rải rác**. CPU phải đọc xong nút này mới biết địa chỉ nút sau, không nạp trước được. Vì vậy đi qua một danh sách thường chậm hơn đi qua `vector` nhiều lần, dù cùng là O(n). Xem [cache](#/vi/l/cpu-cache).

Mỗi nút còn tốn thêm: một `int` 4 byte, nhưng nút là 16 byte, chưa kể phần sổ sách của bộ cấp phát.

### Khi nào dùng

Trong công việc thì hiếm. Chọn nó khi cần **giữ địa chỉ phần tử không đổi** trong lúc thêm bớt, hoặc gỡ một phần tử ở giữa trong O(1) khi đã có sẵn con trỏ tới nó. Ví dụ điển hình là LRU cache. Còn lại hãy bắt đầu bằng `vector`.

### Lỗi hay gặp

**Đọc nút vừa xóa.** Lỗi kinh điển khi hủy danh sách:

```cpp bad run asan expect=AddressSanitizer
struct Node { int val; Node* next; };

void destroy(Node* p) {
    while (p) {
        delete p;
        p = p->next;                            // p đã bị xóa rồi
    }
}

int main() { destroy(new Node{1, new Node{2, nullptr}}); }
```

Sửa như `destroy` ở trên: lưu `next` trước khi `delete`.

**Viết riêng một nhánh cho nút đầu.** Xóa nút ở giữa thì sửa nút trước nó. Xóa nút đầu thì không có nút trước, nên phải viết trường hợp riêng, và rất hay sai. Mẹo là đặt một **nút giả** (dummy) đứng trước đầu:

```cpp good run
#include <iostream>

struct Node { int val; Node* next; };

Node* removeAll(Node* head, int x) {
    Node dummy{0, head};                        // giờ nút nào cũng có nút trước
    Node* prev = &dummy;
    while (prev->next) {
        if (prev->next->val == x) {
            Node* dead = prev->next;
            prev->next = dead->next;
            delete dead;
        } else {
            prev = prev->next;
        }
    }
    return dummy.next;
}

int main() {
    Node* head = new Node{7, new Node{1, new Node{7, new Node{2, nullptr}}}};
    head = removeAll(head, 7);
    for (Node* p = head; p; p = p->next) std::cout << p->val << " ";
    std::cout << "\n";
    while (head) head = removeAll(head, head->val);         // dọn nốt
}
```
```output
1 2 
```

**Nối nút bằng `unique_ptr` rồi để nó tự hủy.** Nút đầu hủy nút hai, nút hai hủy nút ba... là đệ quy. Danh sách vài trăm nghìn nút sẽ tràn stack. Phải viết destructor bằng vòng lặp.

## 2. Đảo ngược danh sách

### Là gì

Cho `1 → 2 → 3`, trả về `3 → 2 → 1`, không tạo nút mới. Đây là bài về con trỏ được hỏi nhiều nhất, vì nó ngắn mà để lộ ngay ai còn mơ hồ.

```diagram list-reverse
1. Cần ba con trỏ. `prev` là phần đã đảo, `cur` là nút đang xử lý.
2. Nhớ nút kế vào `next` **trước**, rồi mới quay mũi tên của `cur` về `prev`.
3. Tiến cả hai con trỏ lên một nút.
4. Làm lại với nút 2.
5. Khi `cur` là null, `prev` chính là đầu mới.
```

### Cách dùng

```cpp run
#include <iostream>

struct Node { int val; Node* next; };

Node* reverse(Node* cur) {
    Node* prev = nullptr;
    while (cur) {
        Node* next = cur->next;                 // 1. nhớ nút kế
        cur->next = prev;                       // 2. quay mũi tên
        prev = cur;                             // 3. phần đã đảo dài thêm một nút
        cur = next;                             // 4. sang nút kế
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

Lập bảng giá trị của hai con trỏ sau mỗi vòng, bạn sẽ thấy không có gì bí ẩn:

| Sau vòng | `prev` (đã đảo) | `cur` (còn lại) |
|---|---|---|
| bắt đầu | rỗng | 1 → 2 → 3 |
| 1 | 1 | 2 → 3 |
| 2 | 2 → 1 | 3 |
| 3 | 3 → 2 → 1 | rỗng |

Đọc hiểu rồi thì đóng bài lại, tự viết ở phần luyện code cuối trang. Nhìn code quen mắt khác xa với viết được.

### Bên dưới

Một cách nghĩ khác, dễ nhớ hơn: lấy từng nút khỏi danh sách cũ, gắn vào **đầu** danh sách mới. Lấy 1, rồi gắn 2 lên trước, rồi gắn 3 lên trước. Tự nhiên thành ngược. Bốn dòng trong vòng lặp làm đúng việc đó.

O(n) thời gian, O(1) bộ nhớ. Bản đệ quy ngắn hơn nhưng tốn O(n) stack.

### Lỗi hay gặp

**Quay mũi tên trước khi nhớ nút kế.** Gán `cur->next = prev` xong thì địa chỉ của phần còn lại biến mất: kết quả sai và rò rỉ bộ nhớ.

**Trả về `cur`.** Hết vòng lặp thì `cur` là `nullptr`. Đầu mới là `prev`.

## 3. Con trỏ nhanh và con trỏ chậm

### Là gì

Danh sách liên kết không cho biết độ dài, và không nhảy tới giữa được. Mẹo: cho **hai con trỏ đi khác tốc độ**, rồi suy ra thông tin từ vị trí của chúng.

```diagram fast-slow
1. Cả hai cùng xuất phát từ nút đầu.
2. Mỗi vòng, con trỏ chậm đi một bước, con trỏ nhanh đi hai bước.
3. Con trỏ nhanh tới cuối thì con trỏ chậm mới đi được nửa đường, tức là đang ở **giữa**.
4. Danh sách có vòng thì con trỏ nhanh không bao giờ tới cuối. Nó chạy vòng lại và **gặp** con trỏ chậm.
```

### Cách dùng

Cùng một vòng lặp, ba câu hỏi. Câu thứ ba dùng khoảng cách cố định thay vì tốc độ khác nhau:

```cpp run
#include <iostream>

struct Node { int val; Node* next; };

const Node* middle(const Node* head) {
    const Node *slow = head, *fast = head;
    while (fast && fast->next) {
        slow = slow->next;
        fast = fast->next->next;
    }
    return slow;
}
bool hasCycle(const Node* head) {
    const Node *slow = head, *fast = head;
    while (fast && fast->next) {
        slow = slow->next;
        fast = fast->next->next;
        if (slow == fast) return true;          // gặp nhau: có vòng
    }
    return false;                               // tới cuối: không có vòng
}
const Node* fromEnd(const Node* head, int n) {  // nút thứ n từ cuối
    const Node *ahead = head, *p = head;
    for (int i = 0; i < n; ++i) ahead = ahead->next;        // đi trước n nút
    while (ahead) { ahead = ahead->next; p = p->next; }
    return p;
}

int main() {
    Node e{5, nullptr}, d{4, &e}, c{3, &d}, b{2, &c}, a{1, &b};
    std::cout << middle(&a)->val << " " << fromEnd(&a, 2)->val << " " << hasCycle(&a) << "\n";
    e.next = &c;                                // nối đuôi về nút 3
    std::cout << hasCycle(&a) << "\n";
}
```
```output
3 4 0
1
```

### Bên dưới

**Vì sao chắc chắn gặp nhau?** Khi cả hai đã ở trong vòng, con trỏ nhanh đuổi theo con trỏ chậm. Mỗi bước, khoảng cách giữa chúng giảm đúng **một** nút. Giảm từng nút một thì không thể nhảy qua đầu nhau, nên sớm muộn cũng về 0.

Cách khác là lưu mọi nút đã thăm vào một `set`. Dễ nghĩ hơn, nhưng tốn O(n) bộ nhớ, còn cách này O(1).

### Lỗi hay gặp

**Kiểm tra thiếu.** Phải có đủ cả `fast` và `fast->next`, đúng thứ tự đó. Thiếu một cái là đọc qua con trỏ null, tùy danh sách chẵn hay lẻ.

**Quên trường hợp chẵn.** Với 4 nút, `middle` ở trên trả về nút **thứ ba**. Cần nút thứ hai (ví dụ để cắt đôi khi làm merge sort) thì cho `fast` xuất phát trước một nút.

## 4. Stack

### Là gì

**Stack** (ngăn xếp) giống chồng đĩa: đặt lên trên cùng và chỉ lấy được cái trên cùng. Vào **sau** thì ra **trước**, viết tắt là LIFO. **Queue** thì ngược lại, giống xếp hàng.

```diagram stack-queue
1. Đẩy vào 1, 2, 3 theo thứ tự đó.
2. Lấy ra một phần tử: stack trả về 3, cái mới nhất. Queue trả về 1, cái chờ lâu nhất.
3. Thêm 4: ở stack nó nằm trên đỉnh, ở queue nó đứng cuối hàng.
```

### Cách dùng

Tính biểu thức viết theo kiểu hậu tố, như `3 4 2 * +` (nghĩa là `3 + 4 * 2`). Gặp số thì cất vào stack. Gặp phép toán thì lấy hai số **gần nhất** ra tính:

```cpp run
#include <iostream>
#include <stack>
#include <string>
#include <vector>

int eval(const std::vector<std::string>& tokens) {
    std::stack<int> st;
    for (const std::string& t : tokens) {
        if (t == "+" || t == "*") {
            int b = st.top(); st.pop();         // số vào sau ra trước
            int a = st.top(); st.pop();
            st.push(t == "+" ? a + b : a * b);
        } else {
            st.push(std::stoi(t));
        }
    }
    return st.top();
}

int main() { std::cout << eval({"3", "4", "2", "*", "+"}) << "\n"; }
```
```output
11
```

Diễn biến của stack: `3`, rồi `3 4`, rồi `3 4 2`. Gặp `*` thì lấy 2 và 4 ra, đẩy 8 vào: `3 8`. Gặp `+` thì còn `11`.

### Bên dưới

`std::stack` không phải container thật mà là *adapter*: nó bọc một `std::deque` và chỉ mở ra vài thao tác. `push`, `pop`, `top` đều O(1). Bản thân các lời gọi hàm lồng nhau cũng là một stack, nên mọi đệ quy đều viết lại được bằng vòng lặp và một stack tự quản lý.

### Khi nào dùng

Khi bài toán cần **"cái gần nhất chưa xử lý xong"**: khớp dấu ngoặc, undo, nút Back của trình duyệt, tính biểu thức.

Mẫu nâng cao hay gặp là **monotonic stack**. Bài: với mỗi số, tìm số lớn hơn gần nhất ở bên phải. Hãy coi stack là những người đang *chờ câu trả lời*:

```cpp run
#include <iostream>
#include <stack>
#include <vector>

std::vector<int> nextGreater(const std::vector<int>& a) {
    std::vector<int> out(a.size(), -1);
    std::stack<int> waiting;                    // chỉ số chưa có câu trả lời
    for (int i = 0; i < static_cast<int>(a.size()); ++i) {
        while (!waiting.empty() && a[waiting.top()] < a[i]) {
            out[waiting.top()] = a[i];  // a[i] là câu trả lời cho người này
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

Số 5 tới thì trả lời luôn cho 1 và 2 đang chờ. Mỗi chỉ số vào và ra stack đúng một lần, nên tổng là O(n) dù có vòng `while` bên trong.

### Lỗi hay gặp

**Gọi `top()` hoặc `pop()` khi rỗng.** Không có exception nào, chỉ là UB. Luôn kiểm tra `empty()` trước.

**Viết `int x = st.pop();`** Không biên dịch được, vì `pop()` trả về `void`. Phải `top()` để lấy giá trị, rồi mới `pop()`.

## 5. Queue

### Là gì

**Queue** (hàng đợi): vào **trước** thì ra **trước**, viết tắt là FIFO. Dùng khi phải công bằng theo thứ tự tới: hàng đợi in, công việc giữa các thread, duyệt cây theo từng tầng.

### Cách dùng

`std::queue` có `push`, `front`, `pop`. Một câu hay hỏi là *cài queue bằng hai stack*. Nó đáng học vì cho thấy cách đảo thứ tự hai lần:

```cpp run
#include <iostream>
#include <stack>

class TwoStackQueue {
    std::stack<int> in_, out_;
public:
    void push(int x) { in_.push(x); }
    int pop() {                                 // chỉ gọi khi không rỗng
        if (out_.empty())
            while (!in_.empty()) {              // đổ sang: thứ tự tự đảo lại
                out_.push(in_.top());
                in_.pop();
            }
        int x = out_.top();
        out_.pop();
        return x;
    }
};

int main() {
    TwoStackQueue q;
    q.push(1); q.push(2); q.push(3);
    std::cout << q.pop();
    q.push(4);
    std::cout << q.pop() << q.pop() << q.pop() << "\n";
}
```
```output
1234
```

Thỉnh thoảng `pop` phải đổ cả stack, nhưng mỗi phần tử chỉ bị đổ **một** lần trong đời. Vậy là O(1) [khấu hao](#/vi/l/big-o).

### Khi nào dùng

| Cần lấy ra | Dùng |
|---|---|
| cái mới nhất | `std::stack` |
| cái cũ nhất | `std::queue` |
| ở cả hai đầu | `std::deque` |
| cái lớn nhất (hoặc nhỏ nhất) | `std::priority_queue`, xem [heap](#/vi/l/trees-graphs) |

### Lỗi hay gặp

**Dùng `vector` làm queue.** `v.erase(v.begin())` phải dời mọi phần tử còn lại, mỗi lần O(n). Dùng `std::queue`, `std::deque`, hoặc bộ đệm vòng.

## 6. Bộ đệm vòng

### Là gì

**Bộ đệm vòng** (ring buffer) là một queue nằm trong mảng có **kích thước cố định**. Có một chỉ số đọc và một chỉ số ghi. Chỉ số nào đi tới cuối mảng thì quay về đầu, như kim đồng hồ.

```diagram ring-buffer
1. Ghi A, B, C. Chỉ số ghi đứng ở ô sẽ ghi tiếp theo.
2. Đọc A và B: chỉ có chỉ số đọc tiến lên. Không phần tử nào phải dời chỗ.
3. Ghi tiếp D, E, F là hết mảng. Chỉ số ghi quay về ô 0, nơi A đã được đọc xong, và ghi G vào đó.
```

### Cách dùng

```cpp run
#include <array>
#include <cstddef>
#include <iostream>

template <typename T, std::size_t N>
class Ring {
    std::array<T, N> a_{};
    std::size_t read_ = 0, size_ = 0;
public:
    bool push(const T& x) {
        if (size_ == N) return false;           // đầy
        a_[(read_ + size_) % N] = x;            // quá cuối thì quay về đầu
        ++size_;
        return true;
    }
    bool pop(T& out) {
        if (size_ == 0) return false;           // rỗng
        out = a_[read_];
        read_ = (read_ + 1) % N;
        --size_;
        return true;
    }
};

int main() {
    Ring<char, 4> r;
    for (char c : {'A', 'B', 'C', 'D', 'E'}) std::cout << r.push(c);
    std::cout << "\n";

    char c = 0;
    r.pop(c); std::cout << c;
    r.pop(c); std::cout << c;
    r.push('F');                                // vào ô 0, nơi A vừa rời đi
    while (r.pop(c)) std::cout << c;
    std::cout << "\n";
}
```
```output
11110
ABCDF
```

E không vào được vì đã đầy, nên `push` trả về `false`. Phép `% N` là toàn bộ bí quyết của chữ "vòng".

### Bên dưới

Không cấp phát bộ nhớ khi chạy, dữ liệu liền khối, mỗi thao tác tốn thời gian như nhau. Khi `N` là lũy thừa của 2, `% N` được thay bằng `& (N - 1)`, nhanh hơn phép chia.

### Khi nào dùng

Âm thanh, gói tin mạng, log, và truyền dữ liệu giữa hai thread. Với đúng **một** thread ghi và **một** thread đọc thì không cần mutex, chỉ cần hai biến [atomic](#/vi/l/atomics-memory-order).

### Lỗi hay gặp

**Không phân biệt được đầy với rỗng.** Nếu chỉ giữ hai chỉ số đọc và ghi, thì cả lúc đầy lẫn lúc rỗng chúng đều bằng nhau. Hoặc giữ thêm số phần tử như trên, hoặc luôn chừa một ô trống như trong hình.

## 7. Kết hợp và so sánh

| | Mảng / `vector` | Danh sách liên kết |
|---|---|---|
| Truy cập phần tử thứ i | O(1) | O(n) |
| Thêm vào đầu | O(n) | O(1) |
| Thêm, xóa khi đã có vị trí | O(n) | O(1) |
| Bộ nhớ thêm | phần capacity dư | một hoặc hai con trỏ mỗi nút, cộng chi phí cấp phát |
| Cache | rất tốt | kém |
| Địa chỉ phần tử | có thể đổi | không đổi |

**Hai cấu trúc bù cho nhau: LRU cache.** Bộ nhớ đệm có giới hạn, đầy thì bỏ cái *lâu chưa dùng nhất*. Bảng băm tìm nhanh nhưng không có thứ tự. Danh sách đôi giữ được thứ tự nhưng tìm chậm. Ghép lại: bảng băm giữ **con trỏ tới nút**, nên tìm O(1), và gỡ nút đó đưa lên đầu cũng O(1). Đây là bài xây dựng ở phần luyện code.

**Ghép danh sách, nút giả và heap.** Trộn `k` danh sách đã sắp thành một. Lúc nào cũng chỉ cần biết nút **đầu** của mỗi danh sách, và lấy cái nhỏ nhất:

```cpp run
#include <iostream>
#include <queue>
#include <vector>

struct Node { int val; Node* next; };

Node* mergeAll(const std::vector<Node*>& lists) {
    // đỉnh là nút nhỏ nhất
    auto larger = [](const Node* a, const Node* b) { return a->val > b->val; };
    std::priority_queue<Node*, std::vector<Node*>, decltype(larger)> heads(larger);
    for (Node* p : lists)
        if (p) heads.push(p);

    Node dummy{0, nullptr};
    Node* tail = &dummy;
    while (!heads.empty()) {
        Node* p = heads.top();
        heads.pop();
        if (p->next) heads.push(p->next);       // nút kế vào thế chỗ
        tail->next = p;                         // nối vào cuối kết quả
        tail = p;
    }
    tail->next = nullptr;
    return dummy.next;
}

int main() {
    Node a3{7, nullptr}, a2{4, &a3}, a1{1, &a2};
    Node b2{5, nullptr}, b1{2, &b2};
    Node c1{3, nullptr};
    for (Node* p = mergeAll({&a1, &b1, &c1}); p; p = p->next) std::cout << p->val << " ";
    std::cout << "\n";
}
```
```output
1 2 3 4 5 7 
```

Heap chỉ giữ tối đa `k` nút, nên mỗi lần lấy ra là O(log k). Với tổng cộng `N` nút thì mất O(N log k) thời gian và O(k) bộ nhớ. Bước cuối của *external merge sort* (sắp dữ liệu to hơn RAM) làm đúng như vậy.

## 8. Câu hỏi phỏng vấn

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

## 9. Trước khi vào phòng phỏng vấn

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
