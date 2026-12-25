# Linked lists, stacks and queues
@hook Linked-list questions test whether you can handle pointers. Stacks and queues sit behind many things: matching brackets, tree traversal, buffers and undo.

## 1. Definition and how it works

- **Linked list**: each node holds data and a pointer to the next node (singly linked), or to the previous one as well (doubly linked).
- **Stack**: last in, first out (LIFO). `push`, `pop` and `top` are all O(1).
- **Queue**: first in, first out (FIFO).
- **Deque**: add and remove at both ends.
- **Heap / priority_queue**: always removes the largest (or smallest) element, O(log n).

### Under the hood

Each list node is usually its own allocation, scattered over the heap. When walking the list, the CPU must finish reading one node before it knows the address of the next, so it cannot prefetch. That is why a list is often **slower than a vector** even when Big-O says otherwise.

`std::stack` and `std::queue` are not real containers but *adapters*: they wrap a `std::deque` and expose only a few operations.

### Reversing a list: the classic question

```diagram list-reverse
1. You need three pointers. `prev` is the part already reversed, and `cur` is the node being handled.
2. Save the next node in `next` **first**, and only then point `cur` back at `prev`.
3. Move both pointers one node forward.
4. Repeat for node 2.
5. When `cur` is null, `prev` is the new head.
```

```cpp good run
#include <iostream>

struct Node { int val; Node* next; };

Node* reverse(Node* head) {
    Node* prev = nullptr;
    while (head) {
        Node* next = head->next;   // 1. remember the next node
        head->next = prev;         // 2. flip the arrow
        prev = head;               // 3. move on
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

## 2. Usage and pitfalls

### Three tricks for lists

- **Dummy node** in front of the head: no special case when the head changes.
- **Fast and slow**: one pointer moves two steps, the other one. Use it to find the middle or a cycle.
- **Fixed gap**: let one pointer go n nodes ahead to find the n-th node from the end.

### Mistake 1: losing the rest of the list

If you assign `cur->next = prev` before saving the old `cur->next`, nothing points to the rest any more: it is both wrong and a leak.

### Mistake 2: using a node after deleting it

```cpp bad run asan expect=AddressSanitizer
struct Node { int val; Node* next; };

void destroy(Node* p) {
    while (p) {
        delete p;
        p = p->next;      // reads the node just deleted
    }
}

int main() { destroy(new Node{1, new Node{2, nullptr}}); }
```

Save `next` before the `delete`.

### Mistake 3: calling top, front or pop when empty

For `std::stack`, `std::queue` and `std::priority_queue`, calling these on an empty container is UB, not an exception. Always check `empty()`. Also, `pop()` returns `void`, so call `top()` or `front()` first to get the value.

### Mistake 4: destroying a long `unique_ptr` list overflows the stack

`struct Node { std::unique_ptr<Node> next; };` is destroyed recursively: each node destroys the next. A list of a few hundred thousand nodes can overflow the stack. Write the destructor as a loop.

### When a stack is the answer

When the problem needs "the most recent thing not finished yet": matching brackets, evaluating expressions, the next greater element, undo, or turning recursion into a loop.

```cpp good run
#include <iostream>
#include <stack>
#include <vector>

// For each element: next greater value to the right
std::vector<int> nextGreater(const std::vector<int>& a) {
    std::vector<int> out(a.size(), -1);
    std::stack<int> waiting;                    // indexes still waiting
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

Each index enters and leaves the stack exactly once, so it is O(n) despite the inner `while`. This pattern is called a **monotonic stack**.

## 3. Comparison

| | Array / `vector` | Linked list |
|---|---|---|
| Access the i-th element | O(1) | O(n) |
| Insert at the front | O(n) | O(1) |
| Insert, erase given the position | O(n) | O(1) |
| Extra memory | spare capacity | one or two pointers per node, plus allocation overhead |
| Cache | very good | poor |
| Element addresses | may change | never change |

| | `stack` | `queue` | `priority_queue` |
|---|---|---|---|
| Removes | the newest | the oldest | the largest |
| Add, remove | O(1) | O(1) | O(log n) |
| Wraps | `deque` | `deque` | a `vector` as a heap |
| Used for | brackets, DFS, undo | BFS, buffers | top k, Dijkstra, scheduling |

## 4. Interview questions

### [ls-array-list] [fresher] Compare an array and a linked list.
@short
An array is contiguous, with constant-time access by index, but inserting in the middle shifts elements, which is linear. A linked list inserts and erases in constant time once you have the position, but getting there means walking node by node. In practice arrays are usually faster because they use the cache well.
@detail
A list is useful when element addresses must not change, when you splice whole ranges in O(1) (`splice`), or when you already hold iterators into the middle, as in an LRU cache.
@follow Inserting into a list is O(1), so why do people still recommend vector? :: Because you must find the position first, which is O(n) with many cache misses. Shifting elements in a vector copies one contiguous block, which a CPU does very fast.
@trap Saying "a list inserts in O(1), so it is always faster".
@key
- access O(1) versus O(n)
- insertion O(n) versus O(1) given the position
- the cache makes arrays faster in practice

### [ls-stack-queue] [fresher] How do a stack and a queue differ? Give real examples.
@short
A stack is last in, first out, like an undo button or nested function calls. A queue is first in, first out, like a print queue or a work queue between threads. Adding and removing are constant time for both.
@detail
In C++, `std::stack` and `std::queue` are adapters over `std::deque`. You can change that: `std::stack<int, std::vector<int>>`.
@follow How do you build a queue from two stacks? :: One stack for input, one for output. When the output stack is empty, pour everything over from the input stack, which reverses the order. Each element is moved at most once, so it is amortized O(1).
@trap Saying `pop()` returns the element. In C++ it returns `void`.
@key
- LIFO and FIFO
- a real example of each
- O(1) to add and remove

### [ls-reverse] [junior] Reverse a singly linked list.
@short
I make one pass with three pointers: previous, current and next. At each node I save the next one, point the current node back to the previous one, and move on. At the end, previous is the new head. Linear time, constant space.
@detail
The recursive version is short but uses O(n) of stack:

`Node* r = reverse(head->next); head->next->next = head; head->next = nullptr; return r;`

Remember the empty list and the single-node list.
@follow What about reversing in groups of k nodes? :: Check that k nodes remain, reverse that part as above, and connect its old head to the result of the rest. A remainder shorter than k stays as it is.
@trap Copying the values into an array and writing them back, when the question wants you to change pointers.
@key
- three pointers prev, cur, next
- save next before changing it
- O(n) time, O(1) space

### [ls-cycle] [junior] How do you detect a cycle in a linked list?
@short
Use two pointers, one moving one step and one moving two. If there is a cycle, the fast one meets the slow one. If not, the fast one reaches null. It is linear time and constant space, which beats storing the visited nodes in a set.
@detail
Why they must meet: once both are in the cycle, the gap between them shrinks by exactly 1 per step, so they cannot jump over each other.
@follow How do you find where the cycle starts? :: After they meet, move one pointer back to the head and advance both one step at a time. They meet again at the start. The reason: the distance from the head to the start equals the distance from the meeting point to the start, plus a whole number of laps.
@trap Forgetting to check `fast && fast->next` before taking two steps.
@key
- fast and slow pointers
- if they meet, there is a cycle
- O(n) time, O(1) space

### [ls-brackets] [middle] How do you check whether a bracket string is valid?
@short
With a stack. Push every opening bracket. For a closing bracket, the top of the stack must be the matching opening one; if the stack is empty or the types differ, it is invalid. At the end the stack must be empty. Linear time and space.
@detail
Three cases to test: `"("` (unclosed), `")"` (empty stack), `"([)]"` (interleaved).

With a single type of bracket, a counter is enough: it must never go negative and must end at 0.
@follow How would you evaluate the expression "3+4*2"? :: Use two stacks, one for numbers and one for operators, and evaluate before pushing an operator of lower or equal precedence. This is the shunting-yard algorithm.
@trap Only counting that opening and closing brackets are equal in number: `")("` would pass.
@key
- a stack of opening brackets
- the top must match the type
- check for empty when closing and at the end

### [ls-lru] [middle] Design an LRU cache with O(1) get and put.
@short
Combine a hash table with a doubly linked list. The list keeps the order of recent use, newest at the front. The hash table maps each key to its node in the list. On a get or a put, move the node to the front. When it is full, drop the last node and remove its key from the hash table.
@detail
Why you need both: the hash table finds in O(1) but has no order; the doubly linked list relinks in O(1) but cannot search quickly.

In C++: a `std::list<std::pair<K, V>>` and a `std::unordered_map<K, list::iterator>`. `list.splice` moves a node to the front without allocating, and iterators stay valid.
@follow Why must the list node store the key as well? :: When you drop the last node, you need its key to erase the matching entry in the hash table.
@follow What if several threads share it? :: Even a `get` changes the list, so a read/write lock does not help much. Start with one mutex, then split it into several smaller caches by the key's hash if contention is high.
@trap Using a vector to keep the order: each use costs O(n).
@key
- hash table and doubly linked list
- move the node to the front on use
- drop the last node when full
- the node must hold the key

### [ls-ring] [senior] What is a ring buffer, and when does it beat an ordinary queue?
@short
It is a fixed array used as a circle, with a read index and a write index that wrap around at the end. It allocates nothing at run time, is contiguous and so cache-friendly, and every operation takes a predictable time. It suits audio, networking, logging, and passing data between two threads.
@detail
To tell full from empty when both indexes are equal: keep a counter, leave one slot unused, or let the indexes grow forever and take the remainder on access.

If the capacity is a power of 2, `i % cap` becomes `i & (cap - 1)`.
@follow With one writer thread and one reader thread, do you need a mutex? :: Not necessarily. Each index is written by only one thread, so two atomics are enough, with release when publishing and acquire when reading. Put the two indexes on different cache lines to avoid false sharing.
@trap Forgetting to say what happens when it is full: block, drop the new data, or overwrite the oldest.
@key
- fixed array, wrapping indexes
- no allocation, cache-friendly
- telling full from empty
- the policy when full

### [ls-merge-k] [senior] Merge k sorted lists into one.
@short
Use a min-heap holding the first node of each list. Repeatedly take out the smallest, append it to the result, and push its next node. With N nodes in total that is O(N log k) time and O(k) space. Another way is to merge the lists in pairs, divide-and-conquer style, which is also O(N log k) and needs no heap.
@detail
The naive way merges the lists into the result one at a time: O(N · k), because the early nodes are scanned again and again.

`priority_queue` needs a **reversed** comparison: `[](Node* a, Node* b) { return a->val > b->val; }`.
@follow Where is this used in practice? :: The last step of external merge sort, merging logs from many machines by time, and LSM trees in databases.
@trap Collecting everything into a vector and sorting: O(N log N), which wastes the fact that the lists are sorted.
@key
- a min-heap of the k first nodes
- O(N log k)
- or merge in pairs

## 5. Before you walk into the interview

**Five things to remember**

1. Save `next` before changing or deleting a node.
2. Use a dummy node when the head may change.
3. Check `fast && fast->next`.
4. In C++ `pop()` does not return the value; calling it on an empty container is UB.
5. LRU = hash table + doubly linked list.

**Useful phrases**

| Term | How to use it |
|---|---|
| linked list | I will reverse the linked list iteratively. |
| dummy node | A dummy node simplifies the head case. |
| fast and slow pointers | Fast and slow pointers detect a cycle. |
| last in, first out | A stack is last in, first out. |
| to evict | We evict the least recently used entry. |

**Further reading:** [std::list](https://en.cppreference.com/w/cpp/container/list) · [std::stack](https://en.cppreference.com/w/cpp/container/stack) · [std::priority_queue](https://en.cppreference.com/w/cpp/container/priority_queue)
