# Cây và đồ thị
@hook Thư mục, DOM, bản đồ, phụ thuộc giữa các thư viện đều là cây hoặc đồ thị. Chỉ cần nắm chắc DFS và BFS, bạn giải được phần lớn câu hỏi về chúng.

## 1. Định nghĩa và cách hoạt động

- **Cây**: các nút nối theo quan hệ cha con, không có chu trình. **Cây nhị phân** có tối đa hai con mỗi nút.
- **Cây nhị phân tìm kiếm (BST)**: mọi khóa ở cây con trái nhỏ hơn nút, mọi khóa ở cây con phải lớn hơn.
- **Đồ thị**: tập đỉnh và cạnh, có hướng hoặc vô hướng, có thể có trọng số và chu trình.
- **Chiều cao** h: từ gốc tới lá xa nhất. Cây cân bằng có h ≈ log n, cây lệch có h = n.

```diagram bfs-dfs
1. Một cây nhỏ. Có hai cách cơ bản để thăm mọi nút.
2. **DFS** đi hết một nhánh rồi mới quay lại. Dùng đệ quy, bộ nhớ O(h).
3. **BFS** thăm từng tầng. Dùng queue, bộ nhớ bằng tầng rộng nhất.
```

### Ba thứ tự DFS trên cây nhị phân

| Thứ tự | Thăm | Dùng khi |
|---|---|---|
| Trước (preorder) | nút, trái, phải | copy cây, ghi cây ra file |
| Giữa (inorder) | trái, nút, phải | lấy khóa **tăng dần** từ BST |
| Sau (postorder) | trái, phải, nút | xóa cây, tính chiều cao, tổng |

### Biểu diễn đồ thị

- **Danh sách kề** `std::vector<std::vector<int>> adj(n)`: O(V + E) bộ nhớ, hợp với đồ thị thưa. Đây là mặc định.
- **Ma trận kề**: O(V²) bộ nhớ, hỏi "có cạnh u–v không" trong O(1).

### Bên dưới: đệ quy và bộ nhớ

Mỗi lời gọi đệ quy tốn một stack frame. Cây cân bằng một triệu nút chỉ sâu khoảng 20, rất an toàn. Cây lệch hoặc đồ thị dạng chuỗi có thể sâu tới n và làm tràn stack; khi đó phải dùng stack tự quản lý trên heap.

```cpp good run
#include <algorithm>
#include <iostream>
#include <queue>
#include <vector>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

int height(const Node* n) {                         // DFS, hậu thứ tự
    return n ? 1 + std::max(height(n->left), height(n->right)) : 0;
}

void levels(const Node* root) {                     // BFS
    std::queue<const Node*> q;
    if (root) q.push(root);
    while (!q.empty()) {
        for (std::size_t k = q.size(); k > 0; --k) {   // đúng một tầng
            const Node* n = q.front(); q.pop();
            std::cout << n->val << " ";
            if (n->left) q.push(n->left);
            if (n->right) q.push(n->right);
        }
        std::cout << "| ";
    }
    std::cout << "\n";
}

int main() {
    Node d{4}, e{5}, b{2, &d, &e}, c{3}, a{1, &b, &c};
    std::cout << height(&a) << "\n";
    levels(&a);
}
```
```output
3
1 | 2 3 | 4 5 | 
```

## 2. Cách dùng và lưu ý

**Khung đệ quy trên cây:** trả lời hai câu. Cây rỗng thì trả về gì? Có kết quả của hai cây con thì ghép thế nào?

**Khung trên đồ thị:** giống cây, thêm mảng `visited` vì có chu trình.

### Lỗi 1: quên đánh dấu đã thăm, hoặc đánh dấu muộn

Trong BFS, đánh dấu ngay khi **đẩy vào** queue, không phải khi lấy ra. Đánh dấu muộn thì một đỉnh có thể vào queue rất nhiều lần.

```cpp good run
#include <iostream>
#include <queue>
#include <vector>

// Số cạnh ít nhất từ s tới mỗi đỉnh, -1 nếu không tới được
std::vector<int> distances(const std::vector<std::vector<int>>& adj, int s) {
    std::vector<int> dist(adj.size(), -1);
    std::queue<int> q;
    dist[s] = 0;
    q.push(s);
    while (!q.empty()) {
        int u = q.front(); q.pop();
        for (int v : adj[u])
            if (dist[v] == -1) {
                dist[v] = dist[u] + 1;   // đánh dấu lúc đẩy vào
                q.push(v);
            }
    }
    return dist;
}

int main() {
    for (int d : distances({{1, 2}, {0, 3}, {0, 3}, {1, 2}, {}}, 0)) std::cout << d << " ";
    std::cout << "\n";
}
```
```output
0 1 1 2 -1 
```

### Lỗi 2: kiểm tra BST chỉ bằng nút con trực tiếp

So `left->val < val < right->val` ở từng nút là **chưa đủ**: một nút sâu bên trái vẫn có thể lớn hơn gốc. Phải truyền khoảng cho phép (min, max) xuống.

### Lỗi 3: dùng DFS để tìm đường ngắn nhất

DFS tìm ra **một** đường, không chắc ngắn nhất. Cạnh không trọng số thì BFS. Trọng số không âm thì Dijkstra.

### Lỗi 4: đồ thị không liên thông

Chỉ duyệt từ đỉnh 0 sẽ bỏ sót các phần khác. Bọc thêm một vòng lặp qua mọi đỉnh chưa thăm.

## 3. So sánh

| | DFS | BFS |
|---|---|---|
| Cấu trúc | đệ quy hoặc stack | queue |
| Bộ nhớ | độ sâu | độ rộng |
| Đường ngắn nhất (không trọng số) | không | **có** |
| Hợp với | chu trình, topological sort, thử mọi khả năng | theo tầng, gần nguồn trước |
| Thời gian | O(V + E) | O(V + E) |

| Tìm đường ngắn nhất | Điều kiện | Độ phức tạp |
|---|---|---|
| BFS | mọi cạnh như nhau | O(V + E) |
| Dijkstra | trọng số ≥ 0 | O((V + E) log V) |
| Bellman-Ford | có trọng số âm | O(V · E) |
| Floyd-Warshall | mọi cặp đỉnh | O(V³) |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
