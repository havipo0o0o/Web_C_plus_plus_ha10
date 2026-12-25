# Trees and graphs
@hook Folders, the DOM, maps and library dependencies are all trees or graphs. Master DFS and BFS and you can answer most questions about them.

## 1. Definition and how it works

- **Tree**: nodes linked by parent-child relations, with no cycles. A **binary tree** has at most two children per node.
- **Binary search tree (BST)**: every key in the left subtree is smaller than the node, and every key in the right subtree is larger.
- **Graph**: a set of vertices and edges, directed or undirected, possibly with weights and cycles.
- **Height** h: from the root to the farthest leaf. A balanced tree has h ≈ log n; a skewed one has h = n.

```diagram bfs-dfs
1. A small tree. There are two basic ways to visit every node.
2. **DFS** finishes one branch before going back. It uses recursion and O(h) memory.
3. **BFS** visits level by level. It uses a queue, and its memory is the widest level.
```

### Three DFS orders on a binary tree

| Order | Visits | Used for |
|---|---|---|
| Preorder | node, left, right | copying a tree, saving it to a file |
| Inorder | left, node, right | getting a BST's keys in **ascending** order |
| Postorder | left, right, node | deleting a tree, computing heights and sums |

### Representing a graph

- **Adjacency list** `std::vector<std::vector<int>> adj(n)`: O(V + E) memory, good for sparse graphs. This is the default.
- **Adjacency matrix**: O(V²) memory, answers "is there an edge u–v" in O(1).

### Under the hood: recursion and memory

Every recursive call takes a stack frame. A balanced tree of a million nodes is only about 20 levels deep, which is very safe. A skewed tree or a chain-like graph can be n deep and overflow the stack; then you need your own stack on the heap.

```cpp good run
#include <algorithm>
#include <iostream>
#include <queue>
#include <vector>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

int height(const Node* n) {                         // DFS, postorder
    return n ? 1 + std::max(height(n->left), height(n->right)) : 0;
}

void levels(const Node* root) {                     // BFS
    std::queue<const Node*> q;
    if (root) q.push(root);
    while (!q.empty()) {
        for (std::size_t k = q.size(); k > 0; --k) {   // exactly one level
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

## 2. Usage and pitfalls

**A template for recursion on trees:** answer two questions. What do you return for an empty tree? Given the results of both subtrees, how do you combine them?

**A template for graphs:** the same as for trees, plus a `visited` array because there may be cycles.

### Mistake 1: forgetting to mark visited, or marking too late

In BFS, mark a vertex when you **push** it, not when you pop it. If you mark late, one vertex can enter the queue many times.

```cpp good run
#include <iostream>
#include <queue>
#include <vector>

// Fewest edges from s, -1 if unreachable
std::vector<int> distances(const std::vector<std::vector<int>>& adj, int s) {
    std::vector<int> dist(adj.size(), -1);
    std::queue<int> q;
    dist[s] = 0;
    q.push(s);
    while (!q.empty()) {
        int u = q.front(); q.pop();
        for (int v : adj[u])
            if (dist[v] == -1) {
                dist[v] = dist[u] + 1;   // mark on push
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

### Mistake 2: validating a BST by direct children only

Comparing `left->val < val < right->val` at each node is **not enough**: a node deep on the left can still be larger than the root. You must pass the allowed range (min, max) down.

### Mistake 3: using DFS for the shortest path

DFS finds **a** path, not necessarily the shortest. For unweighted edges use BFS. For non-negative weights use Dijkstra.

### Mistake 4: a graph that is not connected

Starting only from vertex 0 misses the other parts. Wrap the search in a loop over every unvisited vertex.

## 3. Comparison

| | DFS | BFS |
|---|---|---|
| Structure | recursion or a stack | a queue |
| Memory | depth | width |
| Shortest path (unweighted) | no | **yes** |
| Good for | cycles, topological sort, trying all options | levels, nearest first |
| Time | O(V + E) | O(V + E) |

| Shortest path | Condition | Complexity |
|---|---|---|
| BFS | all edges equal | O(V + E) |
| Dijkstra | weights ≥ 0 | O((V + E) log V) |
| Bellman-Ford | negative weights allowed | O(V · E) |
| Floyd-Warshall | every pair of vertices | O(V³) |

## 4. Interview questions

### [tg-traversal] [fresher] What are the ways to traverse a binary tree?
@short
There are four. Three are depth-first: preorder, inorder and postorder, which differ in when the node is processed relative to its subtrees. The fourth is level order, using a queue. An inorder traversal of a binary search tree gives the keys in ascending order.
@detail
All take O(n) time. Depth-first uses O(h) memory; level order uses up to O(n), because the last level can hold half of the nodes.
@follow Which order do you use to delete a tree? :: Postorder: delete both subtrees first, then the node. If you delete the node first, you lose the pointers to its children.
@trap Mixing up preorder and inorder.
@key
- preorder, inorder, postorder and level order
- inorder on a BST is ascending
- level order uses a queue

### [tg-bst] [fresher] What is a binary search tree, and how long does a lookup take?
@short
It is a binary tree in which every key on the left is smaller than the node and every key on the right is larger. A lookup picks one side at each step, so it takes O(h). That is O(log n) if the tree is balanced, but if you insert keys in ascending order the tree becomes a list and it takes O(n).
@detail
That is why self-balancing trees such as red-black or AVL are used in practice. `std::map` is an example.
@follow How do you delete a node with two children? :: Replace its key with the smallest key of the right subtree (its inorder successor), then delete that successor. The successor has at most one child, so removing it is easy.
@trap Saying O(log n) without mentioning that the tree must be balanced.
@key
- left smaller, right larger, for whole subtrees
- O(h)
- balanced O(log n), skewed O(n)

### [tg-bfs-dfs] [junior] When do you use BFS and when DFS?
@short
BFS when I need the path with the fewest edges or have to work level by level. DFS when I need to follow a branch to the end, for example to find cycles, do a topological sort, or try every option. Both are O(V + E). BFS uses memory proportional to the width, DFS to the depth.
@detail
Why BFS gives the shortest path: it visits every vertex k edges from the source before any vertex k + 1 edges away.
@follow How do you write DFS without recursion? :: Replace the queue of BFS with a stack. The visiting order may differ slightly from the recursive version, because children are pushed in reverse.
@trap Using DFS for the shortest path.
@key
- BFS: unweighted shortest path, levels
- DFS: cycles, topological sort, backtracking
- O(V + E)
- memory by width versus depth

### [tg-valid-bst] [junior] How do you check whether a tree is a valid BST?
@short
Recurse with an allowed range. The root has no limits. Going left, the upper bound becomes the current value; going right, the lower bound becomes that value. Any node outside its range makes the tree invalid. Alternatively, do an inorder traversal and check that the sequence is strictly increasing. Both are linear.
@detail
Use `long long` for the bounds, or pointers to nodes, so that values such as `INT_MIN` and `INT_MAX` are handled correctly.
@follow Why is comparing with the direct children not enough? :: Take root 5 with right child 8, whose left child is 3. Each parent-child pair looks fine, but 3 sits to the right of 5.
@trap Only comparing each node with its two children.
@key
- pass the min, max range down
- or an inorder traversal must be strictly increasing
- not just the direct children

### [tg-cycle] [middle] How do you detect a cycle in a directed graph?
@short
DFS with three states: unvisited, on the current path, and finished. If an edge leads to a vertex that is on the current path, there is a cycle. Two states are not enough, because reaching a finished vertex again is perfectly normal.
@detail
Another way is Kahn's algorithm. Keep removing vertices with no incoming edges. If some vertices can never be removed, there is a cycle.

For an **undirected** graph it is simpler: reaching a visited vertex that is not the parent means a cycle, or use Union-Find.
@follow Where is this used in practice? :: Detecting circular dependencies between modules, and detecting deadlock in a graph of threads waiting for locks.
@trap Using a single `visited` array for a directed graph.
@key
- three states
- an edge to a vertex on the current path is a cycle
- or Kahn's algorithm

### [tg-topo] [middle] What is a topological sort, and how do you implement it?
@short
It orders the vertices of a directed acyclic graph so that every edge goes from earlier to later, like the build order of libraries that depend on each other. I use Kahn's algorithm: count incoming edges, push the vertices with none into a queue, pop them, and decrease the counts of their neighbors. O(V + E).
@detail
If fewer than V vertices come out, the graph has a cycle and no such order exists.

Another way: DFS, record each vertex when it finishes, then reverse the list.
@follow What if you want to build in parallel? :: All vertices in the queue at the same moment are independent, so they can run together. Processing level by level gives the minimum number of rounds.
@trap Forgetting to check for a cycle.
@key
- an order where every edge goes forward
- only for directed acyclic graphs
- Kahn: incoming counts and a queue
- detects cycles

### [tg-dijkstra] [senior] How does Dijkstra work, and why does it fail with negative weights?
@short
Repeatedly take the vertex with the smallest tentative distance from a priority queue, finalize it, and update its neighbors. It is correct because any other path to that vertex must go through a vertex farther away, and with non-negative weights it cannot get shorter. A negative edge breaks that argument, so you need Bellman-Ford.
@detail
`std::priority_queue` has no decrease-key operation. The usual approach is to push a new entry and skip stale ones when they come out:

`if (d > dist[u]) continue;`

The complexity is O((V + E) log V). Remember `std::greater` to get a min-heap.
@follow How does A* differ from Dijkstra? :: A* adds an estimate of the remaining distance to the goal, so it prefers directions toward the goal. If the estimate never exceeds the real distance, the result is still optimal.
@trap Forgetting to skip stale entries in the queue, which slows the program down a lot.
@key
- take the nearest vertex, finalize, update neighbors
- priority queue, O((V + E) log V)
- negative weights break the greedy argument
- Bellman-Ford for negative weights

### [tg-union-find] [senior] What is Union-Find, and when do you use it instead of BFS?
@short
It manages disjoint groups with two operations: find a group's representative, and merge two groups. With path compression and union by size, each operation is almost constant time. I use it when edges arrive over time and I keep asking whether two vertices are connected; BFS would have to start over each time.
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

Uses: Kruskal's minimum spanning tree, counting connected components, and detecting cycles in an undirected graph.
@follow What can it not do? :: It cannot split a group or remove an edge, and it does not tell you the path between two vertices.
@trap Forgetting path compression, so `find` can become O(n).
@key
- find and unite on disjoint groups
- path compression, union by size, almost O(1)
- good when edges are added over time

## 5. Before you walk into the interview

**Five things to remember**

1. DFS uses a stack or recursion; BFS uses a queue.
2. For an unweighted shortest path, use BFS.
3. A graph needs `visited`, marked when you **push**.
4. A BST is O(h), not always O(log n).
5. An inorder traversal of a BST is in ascending order.

**Useful phrases**

| Term | How to use it |
|---|---|
| breadth-first search | Breadth-first search gives the shortest path. |
| depth-first search | I will use depth-first search with recursion. |
| adjacency list | I store the graph as an adjacency list. |
| height | The cost is proportional to the height of the tree. |
| topological order | We build modules in topological order. |

**Further reading:** [std::queue](https://en.cppreference.com/w/cpp/container/queue) · [Breadth-first search (Wikipedia)](https://en.wikipedia.org/wiki/Breadth-first_search) · [Dijkstra (Wikipedia)](https://en.wikipedia.org/wiki/Dijkstra%27s_algorithm)
