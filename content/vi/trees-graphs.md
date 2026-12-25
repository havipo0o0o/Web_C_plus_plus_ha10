# Cây và đồ thị
@hook Thư mục, DOM, bản đồ, phụ thuộc giữa các thư viện đều là cây hoặc đồ thị. Chỉ cần nắm chắc DFS và BFS, bạn giải được phần lớn câu hỏi về chúng.

## Tổng quan

Mảng và danh sách xếp dữ liệu thành một hàng. Nhưng nhiều thứ ngoài đời không nằm thành hàng: thư mục chứa thư mục con, công ty có trưởng phòng và nhân viên, các thành phố nối với nhau bằng đường.

- **Cây** là quan hệ cha con. Từ gốc tới mỗi nút chỉ có **một** đường đi, không có vòng.
- **Đồ thị** thì tự do hơn: ai nối với ai cũng được, đi vòng cũng được.

Hầu hết câu hỏi quy về một việc: **đi thăm hết mọi nút, không sót và không lặp**. Có đúng hai cách đi cơ bản, và phần còn lại của bài là áp dụng chúng.

```map
Cây nhị phân :: Mỗi nút có tối đa hai con.
Duyệt theo chiều sâu (DFS) :: Đi hết một nhánh rồi mới quay lại.
Duyệt theo tầng (BFS) :: Gần thăm trước, xa thăm sau.
Cây nhị phân tìm kiếm :: Trái nhỏ hơn, phải lớn hơn.
Heap :: Luôn biết ngay phần tử lớn nhất.
Đồ thị :: Đỉnh, cạnh, và chuyện đi vòng.
Đường đi ngắn nhất :: Cạnh như nhau thì BFS, có trọng số thì Dijkstra.
```

## 1. Cây nhị phân

### Là gì

Cây mà mỗi nút có tối đa hai con, gọi là con trái và con phải. Vài từ cần biết: **gốc** là nút trên cùng, **lá** là nút không có con, **chiều cao** là số tầng từ gốc tới lá xa nhất.

Điểm mấu chốt: con trái của một nút cũng là gốc của một **cây nhỏ hơn**. Cây được định nghĩa bằng chính nó, nên code về cây hầu như luôn là đệ quy.

### Cách dùng

Mọi hàm đệ quy trên cây chỉ cần trả lời hai câu:

1. Cây **rỗng** thì trả về gì?
2. Giả sử đã có kết quả của hai cây con, **ghép** chúng thế nào?

```cpp run
#include <algorithm>
#include <climits>
#include <iostream>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

int count(const Node* n)   { return n ? 1 + count(n->left) + count(n->right) : 0; }
int height(const Node* n)  { return n ? 1 + std::max(height(n->left), height(n->right)) : 0; }
int largest(const Node* n) {
    return n ? std::max({n->val, largest(n->left), largest(n->right)}) : INT_MIN;
}

int main() {
    Node d{4}, e{5}, b{2, &d, &e}, c{3}, a{1, &b, &c};  // 1 ở gốc, 2 và 3 là con
    std::cout << count(&a) << " " << height(&a) << " " << largest(&a) << "\n";
}
```
```output
5 3 5
```

Đọc `height`: cây rỗng cao 0. Không rỗng thì lấy cây con cao hơn, cộng thêm 1 cho chính nút này. Đừng cố lần theo từng lời gọi trong đầu. Hãy *tin* là hai lời gọi con trả về đúng, rồi kiểm tra phép ghép.

### Bên dưới

Chiều cao quyết định mọi thứ. Cây **cân bằng** có một triệu nút chỉ cao khoảng 20. Cây **lệch** (nút nào cũng chỉ có một con) thì cao đúng một triệu, và đệ quy trên nó sẽ tràn stack, vì mỗi tầng là một [stack frame](#/vi/l/stack-frame).

### Lỗi hay gặp

**Tính đi tính lại chiều cao.** Kiểm tra cây có cân bằng không (hai bên lệch nhau tối đa 1) bằng cách gọi `height` ở từng nút là O(n²) với cây lệch. Gộp hai việc vào một lượt đi:

```cpp good run
#include <algorithm>
#include <cstdlib>
#include <iostream>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

int check(const Node* n) {  // chiều cao, hoặc -1 nếu có chỗ lệch
    if (!n) return 0;
    int l = check(n->left), r = check(n->right);
    if (l < 0 || r < 0 || std::abs(l - r) > 1) return -1;
    return 1 + std::max(l, r);
}

int main() {
    Node c{3}, b{2, &c}, a{1, &b}, y{5}, x{4, &y, &c};
    std::cout << check(&x) << " " << check(&a) << "\n";
}
```
```output
2 -1
```

## 2. Duyệt theo chiều sâu (DFS)

### Là gì

**DFS** (depth-first search) đi sâu xuống một nhánh tới tận cùng, rồi mới lùi lại thử nhánh khác. Giống như đi mê cung mà luôn rẽ trái, gặp ngõ cụt thì quay lại ngã rẽ gần nhất.

```diagram bfs-dfs
1. Một cây nhỏ. Có hai cách cơ bản để thăm mọi nút.
2. **DFS** đi hết một nhánh rồi mới quay lại. Dùng đệ quy, bộ nhớ O(h).
3. **BFS** thăm từng tầng. Dùng queue, bộ nhớ bằng tầng rộng nhất.
```

### Cách dùng

Trên cây nhị phân có ba thứ tự, khác nhau đúng một điểm: **xử lý nút lúc nào** so với hai cây con.

```cpp run
#include <iostream>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

void pre(const Node* n)  { if (!n) return; std::cout << n->val << " "; pre(n->left); pre(n->right); }
void in(const Node* n)   { if (!n) return; in(n->left); std::cout << n->val << " "; in(n->right); }
void post(const Node* n) { if (!n) return; post(n->left); post(n->right); std::cout << n->val << " "; }

int main() {
    Node n1{1}, n3{3}, n5{5}, n7{7}, n2{2, &n1, &n3}, n6{6, &n5, &n7}, root{4, &n2, &n6};
    pre(&root);  std::cout << "\n";
    in(&root);   std::cout << "\n";
    post(&root); std::cout << "\n";
}
```
```output
4 2 1 3 6 5 7 
1 2 3 4 5 6 7 
1 3 2 5 7 6 4 
```

### Khi nào dùng

| Thứ tự | Thăm | Dùng khi |
|---|---|---|
| Trước (preorder) | nút, trái, phải | copy cây, ghi cây ra file |
| Giữa (inorder) | trái, nút, phải | lấy khóa **tăng dần** từ cây tìm kiếm |
| Sau (postorder) | trái, phải, nút | xóa cây, tính chiều cao, tổng |

Cách nhớ: cần biết kết quả của con trước thì xử lý nút **sau** cùng. Xóa cây cũng vậy: phải xóa con trước, xóa nút trước thì mất luôn đường tới con.

### Lỗi hay gặp

**Đệ quy trên cây rất lệch.** Sâu tới hàng trăm nghìn tầng thì tràn stack. Khi đó phải viết bằng vòng lặp với một `std::stack` tự quản lý, nằm trên heap nên rộng rãi hơn nhiều.

## 3. Duyệt theo tầng (BFS)

### Là gì

**BFS** (breadth-first search) thăm hết các nút ở tầng 1, rồi tầng 2, rồi tầng 3. Giống ném đá xuống nước, sóng lan ra từng vòng: chỗ gần tới trước. Công cụ của nó là [queue](#/vi/l/linked-stack-queue). Xem bước 3 của hình ở mục trước.

### Cách dùng

```cpp run
#include <cstddef>
#include <iostream>
#include <queue>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

void levels(const Node* root) {
    std::queue<const Node*> q;
    if (root) q.push(root);
    while (!q.empty()) {
        for (std::size_t k = q.size(); k > 0; --k) {  // đúng số nút của tầng này
            const Node* n = q.front();
            q.pop();
            std::cout << n->val << " ";
            if (n->left) q.push(n->left);                  // con đứng cuối hàng
            if (n->right) q.push(n->right);
        }
        std::cout << "| ";
    }
    std::cout << "\n";
}

int main() {
    Node d{4}, e{5}, b{2, &d, &e}, c{3}, a{1, &b, &c};
    levels(&a);
}
```
```output
1 | 2 3 | 4 5 | 
```

Lúc bắt đầu mỗi vòng `while`, queue chứa **đúng một tầng**. Vòng `for` lấy hết tầng đó ra, và mỗi nút lấy ra thì đẩy con của nó vào cuối. Hết vòng `for`, trong queue lại là đúng một tầng mới.

### Khi nào dùng

Khi cần xử lý theo tầng, hoặc cần thứ **gần nhất**: ít bước nhất, ít lần chuyển tàu nhất, người quen gần nhất.

### Lỗi hay gặp

**Viết `for (i = 0; i < q.size(); ++i)`.** `q.size()` thay đổi khi đẩy con vào, nên ranh giới tầng bị trộn lẫn. Phải lấy kích thước **một lần** trước vòng lặp, như trên.

## 4. Cây nhị phân tìm kiếm

### Là gì

**Cây nhị phân tìm kiếm** (BST) là cây nhị phân có thêm một luật: với mỗi nút, **mọi** khóa bên trái đều nhỏ hơn nó, **mọi** khóa bên phải đều lớn hơn nó. Nhờ luật này, mỗi lần so sánh bỏ được cả một nhánh.

```diagram bst-search
1. Với mỗi nút, cả nhánh trái nhỏ hơn và cả nhánh phải lớn hơn.
2. Tìm 6: nhỏ hơn 8 thì sang trái, lớn hơn 3 thì sang phải. Ba bước là tới.
3. Thêm 7: đi như đang tìm nó. Hết đường ở đâu thì treo nút mới vào đó.
4. Cây này **sai**: 9 lớn hơn cha của nó là 6, nhưng lại nằm trong nhánh trái của 8.
```

### Cách dùng

Thêm cùng bảy số, chỉ khác thứ tự:

```cpp run
#include <algorithm>
#include <iostream>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

Node* insert(Node* n, int x) {
    if (!n) return new Node{x};  // hết đường: đặt ở đây
    if (x < n->val) n->left = insert(n->left, x);
    else if (x > n->val) n->right = insert(n->right, x);
    return n;
}
bool contains(const Node* n, int x) {
    while (n && n->val != x) n = x < n->val ? n->left : n->right;
    return n != nullptr;
}
int height(const Node* n) { return n ? 1 + std::max(height(n->left), height(n->right)) : 0; }
void destroy(Node* n) { if (n) { destroy(n->left); destroy(n->right); delete n; } }

int main() {
    Node *a = nullptr, *b = nullptr;
    for (int x : {4, 2, 6, 1, 3, 5, 7}) a = insert(a, x);
    for (int x : {1, 2, 3, 4, 5, 6, 7}) b = insert(b, x);    // đã sắp sẵn
    std::cout << contains(a, 5) << contains(a, 9) << "\n";
    std::cout << height(a) << " " << height(b) << "\n";
    destroy(a);
    destroy(b);
}
```
```output
10
3 7
```

Cây thứ hai cao 7 tầng cho 7 nút: nó đã biến thành danh sách liên kết, tìm mất O(n).

### Bên dưới

Để không bị lệch, các thư viện dùng cây **tự cân bằng**. `std::map` và `std::set` thường là cây đỏ đen, luôn giữ chiều cao cỡ log n. Xem [map](#/vi/l/maps-hash).

**Xóa một nút có hai con** là phần khó nhất: thay khóa của nó bằng khóa **nhỏ nhất của nhánh phải**, rồi xóa nút kia. Nút kia không có con trái nên xóa dễ.

### Khi nào dùng

Khi vừa thêm bớt liên tục, vừa cần **thứ tự**: phần tử nhỏ nhất, phần tử kế tiếp, mọi khóa trong một khoảng. Không cần thứ tự thì bảng băm nhanh hơn.

### Lỗi hay gặp

**Kiểm tra BST bằng cách chỉ so cha với con.** Bước 4 của hình là phản ví dụ: từng cặp cha con đều hợp lệ mà cả cây vẫn sai. Mỗi nút phải nằm trong một **khoảng** do mọi tổ tiên của nó quy định. Có một bài sửa lỗi đúng về chỗ này ở cuối trang.

## 5. Heap

### Là gì

**Heap** (đống) là cây nhị phân chỉ giữ một luật nhẹ hơn BST nhiều: **cha không nhỏ hơn con**. Vì vậy phần tử lớn nhất luôn ở gốc. Hai con thì ai lớn hơn ai cũng được.

Nó trùng tên với vùng nhớ heap, nhưng là hai thứ không liên quan.

```diagram heap-array
1. Cha luôn lớn hơn con, nên số lớn nhất nằm ở gốc.
2. Cả cây nằm gọn trong một mảng, không cần con trỏ nào. Con của ô `i` ở ô `2i + 1` và `2i + 2`.
3. Thêm 8: đặt vào ô trống cuối mảng.
4. 8 lớn hơn cha là 5 nên đổi chỗ. 8 nhỏ hơn 9 nên dừng. Nhiều nhất là log n lần đổi.
```

### Cách dùng

```cpp run
#include <cstddef>
#include <functional>
#include <iostream>
#include <queue>
#include <utility>
#include <vector>

void push(std::vector<int>& h, int x) {
    h.push_back(x);                                      // ô trống cuối
    std::size_t i = h.size() - 1;
    while (i > 0 && h[(i - 1) / 2] < h[i]) {  // lớn hơn cha thì nổi lên
        std::swap(h[(i - 1) / 2], h[i]);
        i = (i - 1) / 2;
    }
}

int main() {
    std::vector<int> h{9, 7, 5, 3, 6, 1};
    push(h, 8);
    for (int x : h) std::cout << x << " ";
    std::cout << "\n";

    std::priority_queue<int> big;                        // lớn nhất ở đỉnh
    // nhỏ nhất ở đỉnh
    std::priority_queue<int, std::vector<int>, std::greater<>> small;
    for (int x : {5, 1, 8, 3}) { big.push(x); small.push(x); }
    std::cout << big.top() << " " << small.top() << "\n";
}
```
```output
9 7 8 3 6 1 5 
8 1
```

Trong công việc bạn dùng `std::priority_queue`. Mặc định nó đưa phần tử **lớn nhất** lên đỉnh, muốn nhỏ nhất thì thêm `std::greater<>`.

### Bên dưới

**Lấy phần tử lớn nhất ra:** đưa phần tử cuối mảng lên gốc, rồi cho nó chìm xuống, mỗi lần đổi chỗ với con lớn hơn. Thêm và bớt đều O(log n), xem đỉnh là O(1). Dựng heap từ `n` phần tử có sẵn (`std::make_heap`) chỉ mất O(n).

### Khi nào dùng

Khi liên tục cần "cái lớn nhất (nhỏ nhất) trong những thứ **hiện có**", trong lúc dữ liệu vẫn tới thêm: lập lịch công việc, trộn nhiều dãy đã sắp, thuật toán Dijkstra bên dưới.

Muốn giữ **k số lớn nhất** thì dùng heap có số *nhỏ nhất* ở đỉnh. Nghe ngược, nhưng khi có số mới, cần biết ngay ai là người yếu nhất để loại.

### Lỗi hay gặp

**Tưởng heap là mảng đã sắp.** Kết quả ở trên là `9 7 8 3 6 1 5`, không theo thứ tự. Chỉ phần tử đầu là đáng tin.

**Sửa độ ưu tiên của phần tử đang nằm trong `priority_queue`.** Không có hàm nào làm việc đó. Cách thông dụng: đẩy thêm bản mới, và khi lấy ra gặp bản cũ thì bỏ qua.

## 6. Đồ thị

### Là gì

Một tập **đỉnh** (vertex) và các **cạnh** (edge) nối chúng. Cạnh có thể một chiều (**có hướng**) hoặc hai chiều, có thể mang theo **trọng số** như độ dài đường.

Cách lưu thông dụng nhất là **danh sách kề**: mỗi đỉnh có một mảng ghi hàng xóm của nó.

```diagram graph-adj
1. Năm đỉnh, bốn cạnh. Đỉnh 4 không nối với ai.
2. Danh sách kề ghi hàng xóm của từng đỉnh. Cạnh hai chiều thì được ghi ở cả hai đỉnh.
3. BFS từ đỉnh 0: 1 và 2 cách một bước, 3 cách hai bước. Không bao giờ tới được đỉnh 4.
```

### Cách dùng

DFS trên đồ thị giống trên cây, chỉ thêm mảng **đã thăm**, vì có thể đi vòng về chỗ cũ. Đếm xem đồ thị gồm mấy phần rời nhau:

```cpp run
#include <iostream>
#include <vector>
using Graph = std::vector<std::vector<int>>;

void visit(const Graph& g, int u, std::vector<bool>& seen) {
    seen[u] = true;  // đánh dấu trước khi đi tiếp
    for (int v : g[u])
        if (!seen[v]) visit(g, v, seen);
}

int parts(const Graph& g) {
    std::vector<bool> seen(g.size());
    int n = 0;
    for (int u = 0; u < static_cast<int>(g.size()); ++u)
        if (!seen[u]) {  // chưa ai tới đây: một phần mới
            ++n;
            visit(g, u, seen);
        }
    return n;
}

int main() {
    std::cout << parts({{1, 2}, {0, 3}, {0, 3}, {1, 2}, {}}) << "\n";
}
```
```output
2
```

**Tìm vòng trong đồ thị có hướng** cần ba trạng thái thay vì hai: chưa thăm, **đang nằm trên đường đi hiện tại**, và đã xong. Chỉ khi gặp lại đỉnh *đang trên đường đi* mới là vòng:

```cpp run
#include <iostream>
#include <vector>
using Graph = std::vector<std::vector<int>>;
enum State { New, OnPath, Done };

bool cycleFrom(const Graph& g, int u, std::vector<State>& st) {
    st[u] = OnPath;
    for (int v : g[u])
        if (st[v] == OnPath || (st[v] == New && cycleFrom(g, v, st))) return true;
    st[u] = Done;                                        // rời đường đi
    return false;
}
bool hasCycle(const Graph& g) {
    std::vector<State> st(g.size(), New);
    for (int u = 0; u < static_cast<int>(g.size()); ++u)
        if (st[u] == New && cycleFrom(g, u, st)) return true;
    return false;
}

int main() {
    std::cout << hasCycle({{1}, {2}, {0}});              // 0 -> 1 -> 2 -> 0
    // 0 -> 1 -> 3, 0 -> 2 -> 3
    std::cout << hasCycle({{1, 2}, {3}, {3}, {}}) << "\n";
}
```
```output
10
```

Ở đồ thị thứ hai, đỉnh 3 được gặp hai lần, nhưng lần sau nó đã `Done` nên không phải vòng. Đây là cách phát hiện các module phụ thuộc vòng quanh.

### Khi nào dùng

| Cách lưu | Bộ nhớ | Hỏi "u nối với v không" | Chọn khi |
|---|---|---|---|
| danh sách kề | O(V + E) | phải dò | mặc định |
| ma trận kề | O(V²) | O(1) | ít đỉnh, nhiều cạnh |

(`V` là số đỉnh, `E` là số cạnh. Cả DFS lẫn BFS đều mất O(V + E).)

Đồ thị có hướng **không có vòng** thì xếp được các đỉnh thành hàng sao cho mọi cạnh đi từ trước ra sau, gọi là **sắp xếp topo**. Ví dụ thứ tự build các thư viện. Ý tưởng: lặp lại việc lấy ra những đỉnh không còn phụ thuộc ai.

### Lỗi hay gặp

**Quên mảng đã thăm.** Gặp vòng là chạy mãi không dừng, rồi tràn stack.

**Chỉ xuất phát từ đỉnh 0.** Bỏ sót các phần rời, như đỉnh 4 trong hình. Phải lặp qua mọi đỉnh chưa thăm.

## 7. Đường đi ngắn nhất

### Là gì

Hai bài khác nhau hay bị trộn lẫn:

- Mọi cạnh **như nhau**, cần ít cạnh nhất: chỉ cần BFS.
- Mỗi cạnh có **độ dài** riêng: cần Dijkstra.

**Dijkstra** giữ khoảng cách tạm của mọi đỉnh. Mỗi bước, nó *chốt* đỉnh có khoảng cách tạm nhỏ nhất, rồi xem đi qua đỉnh đó thì hàng xóm có gần hơn không.

```diagram dijkstra
1. Xuất phát từ A. Từ A tới B mất 4, tới C mất 1.
2. C đang gần nhất nên chốt. Đi qua C thì tới B chỉ mất 1 + 2 = 3, ngắn hơn đường thẳng.
3. Chốt B. Đi qua B thì tới D mất 3 + 5 = 8, tốt hơn 9 đang có.
4. Chốt D. Đường ngắn nhất là A, C, B, D với độ dài 8.
```

### Cách dùng

```cpp run
#include <climits>
#include <functional>
#include <iostream>
#include <queue>
#include <utility>
#include <vector>
using Pair = std::pair<int, int>;
using Graph = std::vector<std::vector<Pair>>;            // {đỉnh tới, độ dài}

std::vector<int> dijkstra(const Graph& g, int s) {
    std::vector<int> dist(g.size(), INT_MAX);
    // {khoảng cách, đỉnh}
    std::priority_queue<Pair, std::vector<Pair>, std::greater<>> q;
    dist[s] = 0;
    q.push({0, s});
    while (!q.empty()) {
        auto [d, u] = q.top();                           // đỉnh gần nhất còn lại
        q.pop();
        if (d > dist[u]) continue;  // bản cũ, đã có đường ngắn hơn
        for (auto [v, w] : g[u])
            if (d + w < dist[v]) {
                dist[v] = d + w;
                q.push({dist[v], v});
            }
    }
    return dist;
}

int main() {
    enum { A, B, C, D };
    Graph g{{{B, 4}, {C, 1}}, {{D, 5}}, {{B, 2}, {D, 8}}, {}};
    for (int d : dijkstra(g, A)) std::cout << d << " ";
    std::cout << "\n";
}
```
```output
0 3 1 8 
```

### Bên dưới

**Vì sao chốt được ngay đỉnh nhỏ nhất?** Mọi đường khác tới đỉnh đó phải đi qua một đỉnh còn xa hơn, rồi cộng thêm đoạn nữa. Độ dài không âm thì không thể ngắn hơn được. Lập luận này cũng cho thấy vì sao **cạnh âm** làm Dijkstra sai.

### Khi nào dùng

| Tình huống | Thuật toán | Độ phức tạp |
|---|---|---|
| mọi cạnh như nhau | BFS | O(V + E) |
| độ dài không âm | Dijkstra | O((V + E) log V) |
| có cạnh âm | Bellman-Ford | O(V · E) |
| giữa mọi cặp đỉnh | Floyd-Warshall | O(V³) |
| biết hướng của đích (bản đồ) | A* | tùy ước lượng |

### Lỗi hay gặp

**Dùng DFS để tìm đường ngắn nhất.** DFS tìm ra *một* đường, không chắc là ngắn nhất.

**Trong BFS, đánh dấu lúc lấy ra khỏi queue.** Một đỉnh có thể bị đẩy vào rất nhiều lần trước khi được lấy ra. Phải đánh dấu ngay lúc **đẩy vào**.

## 8. Kết hợp và so sánh

| | DFS | BFS |
|---|---|---|
| Cấu trúc | đệ quy hoặc stack | queue |
| Bộ nhớ | theo độ sâu | theo độ rộng |
| Đường ít cạnh nhất | không | **có** |
| Hợp với | tìm vòng, sắp xếp topo, thử mọi khả năng | theo tầng, gần trước xa sau |
| Thời gian | O(V + E) | O(V + E) |

| Đề có dấu hiệu | Nghĩ tới |
|---|---|
| bản đồ ô vuông, vùng liền nhau | mỗi ô là một đỉnh, DFS hoặc BFS |
| "ít bước nhất" | BFS |
| "việc này phải xong trước việc kia" | sắp xếp topo |
| khóa theo thứ tự, trong khoảng | BST, `std::map` |
| "k lớn nhất", dữ liệu tới liên tục | heap |

**Khi các cạnh tới dần dần.** Mỗi lần có cạnh mới lại chạy BFS để hỏi "hai đỉnh này đã nối với nhau chưa" thì quá phí. **Union-Find** làm việc đó gần như O(1). Mỗi nhóm bầu ra một đại diện, và hỏi cùng nhóm nghĩa là hỏi cùng đại diện:

```cpp run
#include <iostream>
#include <numeric>
#include <utility>
#include <vector>

class Groups {
    std::vector<int> boss_;                              // cấp trên của mỗi người
public:
    // tự làm đại diện
    explicit Groups(int n) : boss_(n) { std::iota(boss_.begin(), boss_.end(), 0); }
    int find(int x) {
        // nhớ thẳng đại diện cho lần sau
        if (boss_[x] != x) boss_[x] = find(boss_[x]);
        return boss_[x];
    }
    bool join(int a, int b) {
        a = find(a);
        b = find(b);
        if (a == b) return false;                        // đã cùng nhóm
        boss_[a] = b;
        return true;
    }
};

int main() {
    Groups g(4);
    for (auto [a, b] : {std::pair{0, 1}, {2, 3}, {1, 2}, {0, 3}}) std::cout << g.join(a, b);
    std::cout << "\n";
}
```
```output
1110
```

Cạnh cuối trả về 0: đỉnh 0 và 3 đã cùng nhóm từ trước, nên thêm cạnh này là tạo ra **vòng**. Đổi lại, Union-Find không tách nhóm ra được, và không cho biết đường đi giữa hai đỉnh.

## 9. Câu hỏi phỏng vấn

### [tg-traversal] [fresher] Có những cách duyệt cây nhị phân nào?
@short
Có bốn cách. Ba cách theo chiều sâu là trước, giữa và sau, khác nhau ở lúc xử lý nút gốc so với hai cây con. Cách thứ tư là theo từng tầng, dùng queue. Duyệt giữa trên cây tìm kiếm nhị phân cho các khóa theo thứ tự tăng dần.
@detail
Tất cả đều O(n) thời gian. Duyệt sâu tốn O(h) bộ nhớ, duyệt tầng tốn tới O(n) vì tầng cuối có thể chứa nửa số nút.
@follow Xóa cây thì dùng thứ tự nào? :: Duyệt sau: xóa hai cây con trước, rồi mới xóa nút. Xóa nút trước thì mất con trỏ tới con.
@trap Nhầm duyệt trước với duyệt giữa.
@key
- trước, giữa, sau và theo tầng
- duyệt giữa trên BST ra thứ tự tăng
- theo tầng dùng queue

### [tg-bst] [fresher] Cây nhị phân tìm kiếm là gì? Tìm kiếm mất bao lâu?
@short
Là cây nhị phân mà mọi khóa bên trái nhỏ hơn nút và mọi khóa bên phải lớn hơn. Khi tìm, mỗi bước chọn một bên nên mất O(h). Cây cân bằng thì O(log n), nhưng nếu thêm khóa theo thứ tự tăng dần thì cây thành danh sách và mất O(n).
@detail
Vì thế thực tế dùng cây tự cân bằng như đỏ đen hoặc AVL. `std::map` là ví dụ.
@follow Xóa một nút có hai con thế nào? :: Thay khóa của nó bằng khóa nhỏ nhất của cây con phải (nút kế tiếp theo thứ tự), rồi xóa nút kế tiếp đó. Nút này có tối đa một con nên xóa dễ.
@trap Nói thẳng O(log n) mà không nói điều kiện cân bằng.
@key
- trái nhỏ hơn, phải lớn hơn, áp dụng cho cả cây con
- O(h)
- cân bằng O(log n), lệch O(n)

### [tg-bfs-dfs] [junior] Khi nào dùng BFS, khi nào dùng DFS?
@short
BFS khi cần đường đi ít cạnh nhất hoặc xử lý theo từng tầng. DFS khi cần đi hết một nhánh, như tìm chu trình, sắp xếp topo, hoặc thử mọi khả năng. Cả hai đều O(V + E). BFS tốn bộ nhớ theo độ rộng, DFS theo độ sâu.
@detail
Vì sao BFS cho đường ngắn nhất: nó thăm hết mọi đỉnh cách nguồn k cạnh trước khi thăm đỉnh cách k + 1 cạnh.
@follow Viết DFS không đệ quy? :: Thay queue của BFS bằng stack. Thứ tự thăm có thể khác bản đệ quy một chút, vì con được đẩy vào theo thứ tự ngược.
@trap Dùng DFS cho đường ngắn nhất.
@key
- BFS: đường ngắn nhất không trọng số, theo tầng
- DFS: chu trình, topo, quay lui
- O(V + E)
- bộ nhớ theo độ rộng so với độ sâu

### [tg-valid-bst] [junior] Kiểm tra một cây có phải BST không?
@short
Đệ quy kèm khoảng cho phép. Gốc không bị giới hạn. Sang trái thì cận trên là giá trị nút hiện tại, sang phải thì cận dưới là giá trị đó. Nút nào ra ngoài khoảng là sai. Cách khác là duyệt giữa và kiểm tra dãy tăng nghiêm ngặt. Cả hai O(n).
@detail
Dùng `long long` cho cận hoặc con trỏ tới nút làm cận, để giá trị `INT_MIN`, `INT_MAX` không bị xử lý sai.
@follow Vì sao so với con trực tiếp không đủ? :: Ví dụ gốc 5, con phải 8, con trái của 8 là 3. Từng cặp cha con đều hợp lệ, nhưng 3 nằm bên phải của 5.
@trap Chỉ so nút với hai con của nó.
@key
- truyền khoảng min, max xuống
- hoặc duyệt giữa phải tăng nghiêm ngặt
- không chỉ so con trực tiếp

### [tg-cycle] [middle] Phát hiện chu trình trong đồ thị có hướng?
@short
Dùng DFS với ba trạng thái: chưa thăm, đang nằm trên đường đi hiện tại, và đã xong. Nếu gặp cạnh trỏ tới một đỉnh đang trên đường đi thì có chu trình. Hai trạng thái không đủ, vì gặp lại một đỉnh đã xong là bình thường.
@detail
Cách khác: thuật toán Kahn. Liên tục bỏ các đỉnh không còn cạnh vào. Nếu còn đỉnh không bỏ được thì có chu trình.

Với đồ thị **vô hướng** thì đơn giản hơn: gặp đỉnh đã thăm mà không phải cha thì có chu trình, hoặc dùng Union-Find.
@follow Ứng dụng thực tế? :: Phát hiện phụ thuộc vòng giữa các module, và phát hiện deadlock trong đồ thị chờ khóa.
@trap Chỉ dùng một mảng `visited` cho đồ thị có hướng.
@key
- ba trạng thái
- cạnh tới đỉnh đang trên đường đi là chu trình
- hoặc thuật toán Kahn

### [tg-topo] [middle] Sắp xếp topo là gì? Cài đặt thế nào?
@short
Là xếp các đỉnh của đồ thị có hướng không chu trình sao cho mọi cạnh đều đi từ trước ra sau, ví dụ thứ tự build các thư viện phụ thuộc nhau. Em dùng thuật toán Kahn: đếm số cạnh vào, đẩy các đỉnh có số đó bằng 0 vào queue, lấy ra và giảm số cạnh vào của hàng xóm. O(V + E).
@detail
Nếu số đỉnh lấy ra ít hơn V thì đồ thị có chu trình, không có thứ tự nào.

Cách khác: DFS, ghi đỉnh khi xong, rồi đảo ngược danh sách.
@follow Muốn build song song thì sao? :: Mọi đỉnh cùng nằm trong queue tại một thời điểm không phụ thuộc nhau, nên có thể chạy cùng lúc. Xử lý theo từng tầng cho biết số đợt tối thiểu.
@trap Quên kiểm tra trường hợp có chu trình.
@key
- thứ tự sao cho mọi cạnh đi từ trước ra sau
- chỉ cho đồ thị có hướng không chu trình
- Kahn: đếm cạnh vào và queue
- phát hiện chu trình

### [tg-dijkstra] [senior] Dijkstra hoạt động thế nào? Vì sao không dùng được với trọng số âm?
@short
Luôn lấy đỉnh có khoảng cách tạm nhỏ nhất ra khỏi hàng đợi ưu tiên, chốt nó, rồi cập nhật các hàng xóm. Nó đúng vì mọi đường khác tới đỉnh đó phải đi qua đỉnh xa hơn, mà trọng số không âm nên không thể ngắn hơn. Có cạnh âm thì lập luận này sai, phải dùng Bellman-Ford.
@detail
`std::priority_queue` không có thao tác giảm khóa. Cách thường làm: đẩy thêm bản mới, và bỏ qua bản cũ khi lấy ra:

`if (d > dist[u]) continue;`

Độ phức tạp O((V + E) log V). Nhớ dùng `std::greater` để có min-heap.
@follow A* khác gì Dijkstra? :: A* cộng thêm ước lượng khoảng cách còn lại tới đích, nên ưu tiên hướng về phía đích. Nếu ước lượng không bao giờ vượt quá thực tế thì kết quả vẫn tối ưu.
@trap Quên bỏ qua các bản cũ trong hàng đợi, làm chương trình chậm đi nhiều.
@key
- lấy đỉnh gần nhất, chốt, cập nhật hàng xóm
- hàng đợi ưu tiên, O((V + E) log V)
- trọng số âm phá lập luận tham lam
- Bellman-Ford cho trọng số âm

### [tg-union-find] [senior] Union-Find là gì? Khi nào dùng nó thay cho BFS?
@short
Là cấu trúc quản lý các nhóm rời nhau với hai thao tác: tìm đại diện của nhóm và gộp hai nhóm. Với nén đường đi và gộp theo kích thước, mỗi thao tác gần như O(1). Dùng khi các cạnh **tới dần** và cần hỏi liên tục hai đỉnh có cùng nhóm không, còn BFS phải duyệt lại từ đầu mỗi lần.
@detail
```cpp good
struct DSU {
    std::vector<int> parent, size;
    explicit DSU(int n) : parent(n), size(n, 1) {
        for (int i = 0; i < n; ++i) parent[i] = i;
    }
    int find(int x) {
        while (parent[x] != x) x = parent[x] = parent[parent[x]];
        return x;
    }
    bool unite(int a, int b) {
        a = find(a); b = find(b);
        if (a == b) return false;
        if (size[a] < size[b]) { int t = a; a = b; b = t; }
        parent[b] = a;
        size[a] += size[b];
        return true;
    }
};
```

Ứng dụng: thuật toán Kruskal tìm cây khung nhỏ nhất, đếm thành phần liên thông, phát hiện chu trình trong đồ thị vô hướng.
@follow Nó không làm được gì? :: Không tách nhóm hay xóa cạnh được, và không cho biết đường đi giữa hai đỉnh.
@trap Quên nén đường đi, khiến `find` có thể thành O(n).
@key
- find và unite trên các nhóm rời nhau
- nén đường đi, gộp theo kích thước, gần O(1)
- hợp khi cạnh thêm dần

## 10. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. DFS dùng stack hoặc đệ quy, BFS dùng queue.
2. Đường ngắn nhất không trọng số thì dùng BFS.
3. Đồ thị phải có `visited`, đánh dấu khi **đẩy vào**.
4. BST: O(h), không phải lúc nào cũng O(log n).
5. Duyệt giữa BST cho thứ tự tăng dần.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| breadth-first search | BRÉTTH fơst sớt-ch | Breadth-first search gives the shortest path. |
| depth-first search | ĐÉPTH fơst sớt-ch | I will use depth-first search with recursion. |
| adjacency list | ờ-JÂY-xờn-xi list | I store the graph as an adjacency list. |
| height | HAIT | The cost is proportional to the height of the tree. |
| topological order | to-pờ-LO-ji-cồ OR-đờ | We build modules in topological order. |

**Đọc thêm:** [std::queue](https://en.cppreference.com/w/cpp/container/queue) · [Breadth-first search (Wikipedia)](https://en.wikipedia.org/wiki/Breadth-first_search) · [Dijkstra (Wikipedia)](https://en.wikipedia.org/wiki/Dijkstra%27s_algorithm)
