# Trees and graphs
@hook Folders, the DOM, maps and library dependencies are all trees or graphs. With a firm grasp of DFS and BFS you can solve most of the questions about them.

## Overview

Arrays and lists put data in a row. Many things in life are not in a row: folders contain folders, a company has managers and staff, cities are connected by roads.

- A **tree** is a parent and child relation. There is exactly **one** way from the root to each node, and there are no cycles.
- A **graph** is freer: anybody can be connected to anybody, and you may go round in circles.

Most questions come down to one job: **visit every node, missing none and repeating none**. There are exactly two basic ways to walk, and the rest of the lesson applies them.

```map
Binary trees :: Every node has at most two children.
Depth-first search (DFS) :: Finish one branch before turning back.
Breadth-first search (BFS) :: Near nodes first, far nodes later.
Binary search trees :: Smaller on the left, larger on the right.
Heaps :: The largest element is always at hand.
Graphs :: Vertices, edges, and going round in circles.
Shortest paths :: BFS if all edges are equal, Dijkstra if they have weights.
```

## 1. Binary trees

### What it is

A tree in which each node has at most two children, called left and right. A few words to know: the **root** is the node at the top, a **leaf** is a node without children, and the **height** is the number of levels from the root to the farthest leaf.

The key point: the left child of a node is itself the root of a **smaller tree**. A tree is defined in terms of itself, and so code for trees is almost always recursive.

### How to use it

Every recursive function on a tree only has to answer two questions:

1. What do I return for an **empty** tree?
2. Assuming I already have the results of both subtrees, how do I **combine** them?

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
    // 1 is the root, 2 and 3 are its children
    Node d{4}, e{5}, b{2, &d, &e}, c{3}, a{1, &b, &c};
    std::cout << count(&a) << " " << height(&a) << " " << largest(&a) << "\n";
}
```
```output
5 3 5
```

Read `height`: an empty tree has height 0. Otherwise take the taller subtree and add 1 for this node. Do not try to follow every call in your head. *Trust* that both child calls return the right result and check how they are combined.

### Under the hood

The height decides everything. A **balanced** tree with a million nodes is only about 20 levels high. A **lopsided** one (every node has just one child) is a million levels high, and recursion on it overflows the stack, because each level is a [stack frame](#/en/l/stack-frame).

### Common mistakes

**Computing the height again and again.** Checking whether a tree is balanced (both sides differ by at most 1) by calling `height` at every node is O(n²) for a lopsided tree. Do both jobs in one walk:

```cpp good run
#include <algorithm>
#include <cstdlib>
#include <iostream>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

int check(const Node* n) {  // the height, or -1 if some part is uneven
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

## 2. Depth-first search (DFS)

### What it is

**DFS** goes down one branch to the very end before it backs up and tries another. It is like walking through a maze, always turning left, and going back to the nearest fork at a dead end.

```diagram bfs-dfs
1. A small tree. There are two basic ways to visit every node.
2. **DFS** finishes one branch before going back. It uses recursion and O(h) memory.
3. **BFS** visits level by level. It uses a queue, and its memory is the widest level.
```

### How to use it

On a binary tree there are three orders, and they differ in just one point: **when the node itself is handled** relative to its two subtrees.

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

### When to use it

| Order | Visits | Used for |
|---|---|---|
| Preorder | node, left, right | copying a tree, writing it to a file |
| Inorder | left, node, right | getting the keys of a search tree in **ascending** order |
| Postorder | left, right, node | deleting a tree, computing heights and sums |

A way to remember it: if you need the results of the children first, handle the node **last**. The same goes for deleting: children first, because once the node is deleted, the way to its children is lost.

### Common mistakes

**Recursion on a very lopsided tree.** With hundreds of thousands of levels the stack overflows. In that case write it as a loop with your own `std::stack`, which lives on the heap and has far more room.

## 3. Breadth-first search (BFS)

### What it is

**BFS** visits all nodes on level 1, then level 2, then level 3. It is like throwing a stone into water: the waves spread in rings and reach near places first. Its tool is a [queue](#/en/l/linked-stack-queue). See step 3 of the picture in the previous section.

### How to use it

```cpp run
#include <cstddef>
#include <iostream>
#include <queue>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

void levels(const Node* root) {
    std::queue<const Node*> q;
    if (root) q.push(root);
    while (!q.empty()) {
        // exactly the nodes of this level
        for (std::size_t k = q.size(); k > 0; --k) {
            const Node* n = q.front();
            q.pop();
            std::cout << n->val << " ";
            // the children go to the end of the line
            if (n->left) q.push(n->left);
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

At the start of each round of the `while`, the queue holds **exactly one level**. The `for` loop takes that whole level out, and each node puts its children at the end. When the `for` loop is done, the queue again holds exactly one new level.

### When to use it

When you need to work level by level, or need the **nearest** thing: the fewest moves, the fewest train changes, the closest acquaintance.

### Common mistakes

**Writing `for (i = 0; i < q.size(); ++i)`.** `q.size()` changes as children are pushed, so the levels get mixed up. Read the size **once** before the loop, as above.

## 4. Binary search trees

### What it is

A **binary search tree** (BST) is a binary tree with one more rule: for each node, **all** keys on the left are smaller and **all** keys on the right are larger. Thanks to this rule, each comparison rules out a whole branch.

```diagram bst-search
1. For each node, everything on the left is smaller and everything on the right is larger.
2. Find 6: smaller than 8, so go left. Larger than 3, so go right. Three steps.
3. Insert 7: walk as if searching for it. Where the path ends, hang the new node.
4. This tree is **wrong**: 9 is larger than its parent 6, but it is in the left branch of 8.
```

### How to use it

Insert the same seven numbers, only in a different order:

```cpp run
#include <algorithm>
#include <iostream>

struct Node { int val; Node* left = nullptr; Node* right = nullptr; };

Node* insert(Node* n, int x) {
    if (!n) return new Node{x};  // end of the road: put it here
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
    for (int x : {1, 2, 3, 4, 5, 6, 7}) b = insert(b, x);    // already sorted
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

The second tree has 7 levels for 7 nodes: it has turned into a linked list, and searching takes O(n).

### Under the hood

To avoid lopsided trees, libraries use trees that **balance themselves**. `std::map` and `std::set` are usually red-black trees, whose height always stays around log n. See [maps](#/en/l/maps-hash).

**Deleting a node with two children** is the hardest part: replace its key with the **smallest key of the right branch** and delete that other node. The other node has no left child, so it is easy to remove.

### When to use it

When you keep inserting and erasing and also need **order**: the smallest element, the next one, all keys within a range. If you do not need order, a hash table is faster.

### Common mistakes

**Checking a BST by comparing only parents with children.** Step 4 of the picture is the counterexample: every parent and child pair is fine, yet the tree as a whole is wrong. Each node must lie within a **range** set by all of its ancestors. There is a bug-fixing exercise about exactly this at the end of the page.

## 5. Heaps

### What it is

A **heap** is a binary tree with a rule that is much weaker than that of a BST: **a parent is never smaller than its children**. So the largest element is always at the root. Which of the two children is larger does not matter.

It has the same name as the heap memory area, but the two have nothing to do with each other.

```diagram heap-array
1. Parents are always larger than their children, so the largest number is at the root.
2. The whole tree fits into one array without a single pointer. The children of cell `i` are in cells `2i + 1` and `2i + 2`.
3. Insert 8: put it into the last free cell of the array.
4. 8 is larger than its parent 5, so they swap. 8 is smaller than 9, so it stops. There are at most log n swaps.
```

### How to use it

```cpp run
#include <cstddef>
#include <functional>
#include <iostream>
#include <queue>
#include <utility>
#include <vector>

void push(std::vector<int>& h, int x) {
    h.push_back(x);                                      // the last free cell
    std::size_t i = h.size() - 1;
    while (i > 0 && h[(i - 1) / 2] < h[i]) {  // larger than its parent: move up
        std::swap(h[(i - 1) / 2], h[i]);
        i = (i - 1) / 2;
    }
}

int main() {
    std::vector<int> h{9, 7, 5, 3, 6, 1};
    push(h, 8);
    for (int x : h) std::cout << x << " ";
    std::cout << "\n";

    std::priority_queue<int> big;                        // largest on top
    // smallest on top
    std::priority_queue<int, std::vector<int>, std::greater<>> small;
    for (int x : {5, 1, 8, 3}) { big.push(x); small.push(x); }
    std::cout << big.top() << " " << small.top() << "\n";
}
```
```output
9 7 8 3 6 1 5 
8 1
```

At work you use `std::priority_queue`. By default it puts the **largest** element on top. For the smallest, add `std::greater<>`.

### Under the hood

**Taking out the largest element:** move the last element of the array to the root and let it sink, swapping it with its larger child each time. Inserting and removing are both O(log n), looking at the top is O(1). Building a heap from `n` existing elements (`std::make_heap`) takes only O(n).

### When to use it

When you keep needing "the largest (smallest) of the things **currently here**" while new data still arrives: scheduling jobs, merging several sorted sequences, Dijkstra's algorithm below.

To keep the **k largest numbers**, use a heap with the *smallest* on top. It sounds backwards, but when a new number arrives you must know at once who is the weakest and has to go.

### Common mistakes

**Thinking a heap is a sorted array.** The result above is `9 7 8 3 6 1 5`, which is not in order. Only the first element can be relied on.

**Changing the priority of an element inside a `priority_queue`.** There is no function for that. The usual way is to push a new copy, and to skip the outdated copy when it comes out.

## 6. Graphs

### What it is

A set of **vertices** and the **edges** that connect them. Edges may go one way (**directed**) or both ways, and they may carry a **weight** such as the length of a road.

The most common way to store a graph is an **adjacency list**: each vertex has an array with its neighbours.

```diagram graph-adj
1. Five vertices, four edges. Vertex 4 is not connected to anybody.
2. The adjacency list notes the neighbours of each vertex. An edge that goes both ways is noted at both vertices.
3. BFS from vertex 0: 1 and 2 are one step away, 3 is two steps away. Vertex 4 is never reached.
```

### How to use it

DFS on a graph is like DFS on a tree plus an array of **visited** vertices, because you may come back to where you were. Count how many separate parts a graph has:

```cpp run
#include <iostream>
#include <vector>
using Graph = std::vector<std::vector<int>>;

void visit(const Graph& g, int u, std::vector<bool>& seen) {
    seen[u] = true;  // mark it before going on
    for (int v : g[u])
        if (!seen[v]) visit(g, v, seen);
}

int parts(const Graph& g) {
    std::vector<bool> seen(g.size());
    int n = 0;
    for (int u = 0; u < static_cast<int>(g.size()); ++u)
        if (!seen[u]) {  // nobody has been here: a new part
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

**Finding a cycle in a directed graph** needs three states instead of two: not visited, **on the current path**, and finished. It is a cycle only if you meet a vertex that is *on the current path*:

```cpp run
#include <iostream>
#include <vector>
using Graph = std::vector<std::vector<int>>;
enum State { New, OnPath, Done };

bool cycleFrom(const Graph& g, int u, std::vector<State>& st) {
    st[u] = OnPath;
    for (int v : g[u])
        if (st[v] == OnPath || (st[v] == New && cycleFrom(g, v, st))) return true;
    st[u] = Done;                                        // leaves the path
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

In the second graph, vertex 3 is met twice, but by then it is `Done`, so it is not a cycle. This is how modules that depend on each other in a circle are detected.

### When to use it

| How it is stored | Memory | "Is u connected to v?" | Choose it when |
|---|---|---|---|
| adjacency list | O(V + E) | has to be searched | the default |
| adjacency matrix | O(V²) | O(1) | few vertices, many edges |

(`V` is the number of vertices, `E` the number of edges. DFS and BFS both take O(V + E).)

In a directed graph **without cycles** the vertices can be put in a row so that every edge goes from earlier to later. This is a **topological sort**, for example the order in which to build libraries. The idea: keep taking out the vertices that no longer depend on anybody.

### Common mistakes

**Forgetting the visited array.** A cycle then keeps it running until the stack overflows.

**Starting only from vertex 0.** You miss the separate parts, like vertex 4 in the picture. Loop over all vertices not visited yet.

## 7. Shortest paths

### What it is

Two different problems that are often mixed up:

- All edges are **equal** and you want the fewest edges: BFS is enough.
- Every edge has its own **length**: you need Dijkstra.

**Dijkstra** keeps a tentative distance for every vertex. In each step it *settles* the vertex with the smallest tentative distance and then checks whether its neighbours are closer when you go through it.

```diagram dijkstra
1. Start at A. From A it is 4 to B and 1 to C.
2. C is the nearest, so settle it. Going through C, B costs only 1 + 2 = 3, shorter than the direct way.
3. Settle B. Going through B, D costs 3 + 5 = 8, better than the 9 found so far.
4. Settle D. The shortest path is A, C, B, D with length 8.
```

### How to use it

```cpp run
#include <climits>
#include <functional>
#include <iostream>
#include <queue>
#include <utility>
#include <vector>
using Pair = std::pair<int, int>;
using Graph = std::vector<std::vector<Pair>>;            // {target, length}

std::vector<int> dijkstra(const Graph& g, int s) {
    std::vector<int> dist(g.size(), INT_MAX);
    // {distance, vertex}
    std::priority_queue<Pair, std::vector<Pair>, std::greater<>> q;
    dist[s] = 0;
    q.push({0, s});
    while (!q.empty()) {
        auto [d, u] = q.top();                           // the nearest one left
        q.pop();
        if (d > dist[u]) continue;  // outdated, a shorter way is known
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

### Under the hood

**Why can the smallest vertex be settled right away?** Any other way to it would have to pass through a vertex that is even farther and then add more. With lengths that are not negative it cannot become shorter. The same argument shows why **negative edges** break Dijkstra.

### When to use it

| Situation | Algorithm | Complexity |
|---|---|---|
| all edges are equal | BFS | O(V + E) |
| lengths are not negative | Dijkstra | O((V + E) log V) |
| there are negative edges | Bellman-Ford | O(V · E) |
| between all pairs of vertices | Floyd-Warshall | O(V³) |
| the direction of the target is known (maps) | A* | depends on the estimate |

### Common mistakes

**Using DFS to find the shortest path.** DFS finds *a* path, not necessarily the shortest one.

**In BFS, marking a vertex when it leaves the queue.** It may be pushed many times before it comes out. Mark it the moment you **push** it.

## 8. Putting it together

| | DFS | BFS |
|---|---|---|
| Structure | recursion or a stack | a queue |
| Memory | by depth | by width |
| Path with the fewest edges | no | **yes** |
| Good for | finding cycles, topological sort, trying all possibilities | level by level, near before far |
| Time | O(V + E) | O(V + E) |

| The task says | Think of |
|---|---|
| a grid map, connected regions | every cell is a vertex, DFS or BFS |
| "the fewest moves" | BFS |
| "this must be done before that" | topological sort |
| keys in order, within a range | BST, `std::map` |
| "the k largest", data keeps arriving | heap |

**When the edges arrive one by one.** Running a BFS for each new edge to ask "are these two already connected?" is far too expensive. **Union-Find** does it in almost O(1). Every group elects a representative, and asking whether two are in the same group means asking whether they have the same representative:

```cpp run
#include <iostream>
#include <numeric>
#include <utility>
#include <vector>

class Groups {
    std::vector<int> boss_;  // who each one reports to
public:
    // everyone starts as their own boss
    explicit Groups(int n) : boss_(n) { std::iota(boss_.begin(), boss_.end(), 0); }
    int find(int x) {
        // remember the top boss for next time
        if (boss_[x] != x) boss_[x] = find(boss_[x]);
        return boss_[x];
    }
    bool join(int a, int b) {
        a = find(a);
        b = find(b);
        if (a == b) return false;  // already in the same group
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

The last edge returns 0: vertices 0 and 3 were already in the same group, so adding this edge creates a **cycle**. In return, Union-Find cannot split a group again, and it does not tell you the path between two vertices.

## 9. Interview questions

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

## 10. Before you walk into the interview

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
