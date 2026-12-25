# Linked lists, stacks and queues
@hook Linked list questions check whether you are in control of pointers. Stacks and queues stand behind many things: brackets, walking trees, buffers, undo.

## Overview

In a `vector` the elements stand side by side in a row. If somebody joins at the front, everybody behind has to take a step back.

A **linked list** is different. It is like a treasure hunt: each slip of paper names one item and the address of the next slip. To add a stop, you only change the address on one slip. In return, to reach the tenth stop you must walk past the nine before it.

A **stack** and a **queue** are not about how things lie in memory. They are a *rule*: of all the things that are waiting, which one is taken out first?

```map
Linked lists :: Every node holds the address of the next one.
Reversing a list :: Turn the arrows one by one without losing the rest.
Fast and slow pointers :: Find the middle, detect a cycle.
Stack :: Last in, first out.
Queue :: First in, first out.
Ring buffer :: A queue inside a fixed array.
```

## 1. Linked lists

### What it is

A chain of **nodes**. Each node consists of data and a pointer to the next node. The last node points to `nullptr`. The program only needs to keep a pointer to the first node, called `head`.

A **singly** linked list only has a pointer to the next node. A **doubly** linked list also points back to the previous one, so you can walk backwards, and a node can be unlinked by itself.

```diagram list-insert
1. We want to insert 15 after 10. First create the new node without touching the list.
2. Let the new node point to 20. Now two arrows point to 20 and nothing is lost.
3. Let 10 point to the new node. Done, with exactly two pointers changed.
4. In the **opposite order**, the address of 20 is overwritten before it was used. Everything behind it is lost.
```

### How to use it

```cpp run
#include <iostream>

struct Node { int val; Node* next; };

void insertAfter(Node* prev, int x) {
    // reads the old prev->next before overwriting it
    prev->next = new Node{x, prev->next};
}
void print(const Node* p) {
    for (; p; p = p->next) std::cout << p->val << " ";
    std::cout << "\n";
}
void destroy(Node* p) {
    while (p) {
        Node* next = p->next;                   // remember it before deleting
        delete p;
        p = next;
    }
}

int main() {
    Node* head = new Node{10, new Node{20, new Node{30, nullptr}}};
    insertAfter(head, 15);
    print(head);
    head = new Node{5, head};                   // insert at the front: O(1)
    print(head);
    destroy(head);
}
```
```output
10 15 20 30 
5 10 15 20 30 
```

The line `new Node{x, prev->next}` does steps 2 and 3 of the picture at once: the new node is created with the old address, and only then does `prev->next` change.

### Under the hood

Every node is a separate heap allocation, so the nodes are **scattered**. The CPU has to finish reading one node before it knows the address of the next, so it cannot load ahead. That is why walking through a list is usually several times slower than walking through a `vector`, although both are O(n). See [caches](#/en/l/cpu-cache).

Each node also costs extra: an `int` has 4 bytes but the node has 16, not counting the bookkeeping of the allocator.

### When to use it

Rarely, in everyday work. Choose it when the **addresses of elements must not change** while others come and go, or when you have to remove an element from the middle in O(1) and already hold a pointer to it. The typical example is an LRU cache. Otherwise start with a `vector`.

### Common mistakes

**Reading a node that has just been deleted.** The classic bug when destroying a list:

```cpp bad run asan expect=AddressSanitizer
struct Node { int val; Node* next; };

void destroy(Node* p) {
    while (p) {
        delete p;
        p = p->next;                            // p is already gone
    }
}

int main() { destroy(new Node{1, new Node{2, nullptr}}); }
```

Fix it like `destroy` above: save `next` before the `delete`.

**A separate branch for the first node.** To remove a node in the middle you change the node before it. The first node has none before it, so you need a special case, and that is where bugs creep in. The trick is a **dummy node** in front of the head:

```cpp good run
#include <iostream>

struct Node { int val; Node* next; };

Node* removeAll(Node* head, int x) {
    Node dummy{0, head};  // now every node has one before it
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
    while (head) head = removeAll(head, head->val);         // clean up the rest
}
```
```output
1 2 
```

**Linking nodes with `unique_ptr` and letting them destroy themselves.** The first node destroys the second, the second destroys the third... that is recursion. A list with a few hundred thousand nodes overflows the stack. You have to write the destructor with a loop.

## 2. Reversing a list

### What it is

Given `1 → 2 → 3`, return `3 → 2 → 1` without creating new nodes. This is the most frequently asked pointer question, because it is short and immediately shows who is still unsure.

```diagram list-reverse
1. You need three pointers. `prev` is the part already reversed, and `cur` is the node being handled.
2. Save the next node in `next` **first**, and only then point `cur` back at `prev`.
3. Move both pointers one node forward.
4. Repeat for node 2.
5. When `cur` is null, `prev` is the new head.
```

### How to use it

```cpp run
#include <iostream>

struct Node { int val; Node* next; };

Node* reverse(Node* cur) {
    Node* prev = nullptr;
    while (cur) {
        Node* next = cur->next;                 // 1. remember the next node
        cur->next = prev;                       // 2. turn the arrow around
        prev = cur;  // 3. the reversed part grows by one node
        cur = next;                             // 4. on to the next node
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

Write down both pointers after each round and there is no mystery left:

| After round | `prev` (reversed) | `cur` (remaining) |
|---|---|---|
| start | empty | 1 → 2 → 3 |
| 1 | 1 | 2 → 3 |
| 2 | 2 → 1 | 3 |
| 3 | 3 → 2 → 1 | empty |

Once you understand it, close the lesson and write it yourself in the coding practice at the end of the page. Code that looks familiar is far from code you can write.

### Under the hood

Another way to think of it that is easier to remember: take the nodes off the old list one by one and attach each to the **front** of a new list. Take 1, put 2 in front of it, put 3 in front of that. It comes out reversed by itself. The four lines in the loop do exactly this.

O(n) time and O(1) memory. The recursive version is shorter but needs O(n) of stack.

### Common mistakes

**Turning the arrow before remembering the next node.** After `cur->next = prev` the address of the rest is gone: the result is wrong and memory leaks.

**Returning `cur`.** When the loop ends, `cur` is `nullptr`. The new head is `prev`.

## 3. Fast and slow pointers

### What it is

A linked list does not tell you its length and you cannot jump to its middle. The trick: let **two pointers move at different speeds** and draw conclusions from where they are.

```diagram fast-slow
1. Both start at the first node.
2. In each round the slow pointer takes one step and the fast pointer takes two.
3. When the fast pointer is at the end, the slow one has only covered half the way: it is in the **middle**.
4. If the list has a cycle, the fast pointer never reaches an end. It comes round again and **meets** the slow one.
```

### How to use it

The same loop answers several questions. The third function uses a fixed distance instead of different speeds:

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
        if (slow == fast) return true;          // they met: there is a cycle
    }
    return false;                               // reached the end: no cycle
}
const Node* fromEnd(const Node* head, int n) {  // the n-th node from the end
    const Node *ahead = head, *p = head;
    for (int i = 0; i < n; ++i) ahead = ahead->next;        // n nodes ahead
    while (ahead) { ahead = ahead->next; p = p->next; }
    return p;
}

int main() {
    Node e{5, nullptr}, d{4, &e}, c{3, &d}, b{2, &c}, a{1, &b};
    std::cout << middle(&a)->val << " " << fromEnd(&a, 2)->val << " " << hasCycle(&a) << "\n";
    e.next = &c;                                // link the tail back to node 3
    std::cout << hasCycle(&a) << "\n";
}
```
```output
3 4 0
1
```

### Under the hood

**Why must they meet?** Once both are inside the cycle, the fast pointer chases the slow one. With each step the distance between them shrinks by exactly **one** node. Shrinking one node at a time, it cannot jump over the other, so sooner or later the distance is 0.

The alternative is to store every visited node in a `set`. That is easier to come up with but takes O(n) memory, while this takes O(1).

### Common mistakes

**An incomplete check.** You need both `fast` and `fast->next`, in that order. If one is missing, you read through a null pointer, depending on whether the length is even or odd.

**Forgetting the even case.** With 4 nodes, `middle` above returns the **third** node. If you need the second one (for example to split the list for merge sort), let `fast` start one node ahead.

## 4. Stack

### What it is

A **stack** is like a pile of plates: you put things on top and can only take the top one. **Last** in is **first** out, LIFO for short. A **queue** is the opposite, like people standing in line.

```diagram stack-queue
1. Push 1, 2, 3 in that order.
2. Take one out: the stack returns 3, the newest. The queue returns 1, which has waited longest.
3. Add 4: in the stack it lies on top, in the queue it stands at the end of the line.
```

### How to use it

Evaluate an expression in postfix notation, like `3 4 2 * +` (which means `3 + 4 * 2`). A number goes onto the stack. An operator takes the two **most recent** numbers and computes with them:

```cpp run
#include <iostream>
#include <stack>
#include <string>
#include <vector>

int eval(const std::vector<std::string>& tokens) {
    std::stack<int> st;
    for (const std::string& t : tokens) {
        if (t == "+" || t == "*") {
            int b = st.top(); st.pop();  // the later number comes out first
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

What the stack looks like: `3`, then `3 4`, then `3 4 2`. At `*`, 2 and 4 come out and 8 goes in: `3 8`. After `+` only `11` is left.

### Under the hood

`std::stack` is not a real container but an *adapter*: it wraps a `std::deque` and exposes just a few operations. `push`, `pop` and `top` are all O(1). Nested function calls form a stack too, so every recursion can be rewritten as a loop with a stack you manage yourself.

### When to use it

When the problem needs **"the most recent thing not finished yet"**: matching brackets, undo, the Back button of a browser, evaluating expressions.

A more advanced pattern that comes up often is the **monotonic stack**. The task: for each number, find the nearest larger number to its right. Think of the stack as people *waiting for an answer*:

```cpp run
#include <iostream>
#include <stack>
#include <vector>

std::vector<int> nextGreater(const std::vector<int>& a) {
    std::vector<int> out(a.size(), -1);
    std::stack<int> waiting;  // indexes that still have no answer
    for (int i = 0; i < static_cast<int>(a.size()); ++i) {
        while (!waiting.empty() && a[waiting.top()] < a[i]) {
            out[waiting.top()] = a[i];          // a[i] is the answer for this one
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

When 5 arrives, it answers both 1 and 2, which were waiting. Every index enters and leaves the stack exactly once, so the total is O(n) in spite of the inner `while`.

### Common mistakes

**Calling `top()` or `pop()` on an empty stack.** There is no exception, just UB. Always check `empty()` first.

**Writing `int x = st.pop();`** This does not compile, because `pop()` returns `void`. Use `top()` to get the value and then `pop()`.

## 5. Queue

### What it is

A **queue**: **first** in is **first** out, FIFO for short. It is used when things must be handled fairly in order of arrival: print jobs, work passed between threads, visiting a tree level by level.

### How to use it

`std::queue` has `push`, `front` and `pop`. A common question is *how to build a queue from two stacks*. It is worth learning because it shows how reversing twice restores the order:

```cpp run
#include <iostream>
#include <stack>

class TwoStackQueue {
    std::stack<int> in_, out_;
public:
    void push(int x) { in_.push(x); }
    int pop() {                                 // only call it when not empty
        if (out_.empty())
            while (!in_.empty()) {              // pour over: the order reverses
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

Now and then a `pop` has to pour over a whole stack, but each element is only poured **once** in its life. So it is [amortized](#/en/l/big-o) O(1).

### When to use it

| What to take out | Use |
|---|---|
| the newest | `std::stack` |
| the oldest | `std::queue` |
| from both ends | `std::deque` |
| the largest (or smallest) | `std::priority_queue`, see [heaps](#/en/l/trees-graphs) |

### Common mistakes

**Using a `vector` as a queue.** `v.erase(v.begin())` has to shift all remaining elements, O(n) each time. Use `std::queue`, `std::deque` or a ring buffer.

## 6. Ring buffer

### What it is

A **ring buffer** is a queue inside an array of **fixed size**. There is a read index and a write index. When an index reaches the end of the array, it goes back to the start, like the hand of a clock.

```diagram ring-buffer
1. Write A, B, C. The write index stands at the cell to be written next.
2. Read A and B: only the read index moves. No element has to be shifted.
3. D, E and F fill the rest of the array. The write index goes back to cell 0, where A has already been read, and writes G there.
```

### How to use it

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
        if (size_ == N) return false;           // full
        a_[(read_ + size_) % N] = x;  // past the end, wrap around to the front
        ++size_;
        return true;
    }
    bool pop(T& out) {
        if (size_ == 0) return false;           // empty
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
    r.push('F');  // goes into cell 0, which A has just left
    while (r.pop(c)) std::cout << c;
    std::cout << "\n";
}
```
```output
11110
ABCDF
```

E does not get in because the buffer is full, so `push` returns `false`. The `% N` is the whole secret behind the word "ring".

### Under the hood

No memory is allocated while it runs, the data is contiguous, and every operation takes the same time. If `N` is a power of 2, `% N` can be replaced by `& (N - 1)`, which is faster than a division.

### When to use it

Audio, network packets, logs, and passing data between two threads. With exactly **one** writing and **one** reading thread no mutex is needed, just two [atomic](#/en/l/atomics-memory-order) variables.

### Common mistakes

**Not being able to tell full from empty.** If you only keep a read and a write index, they are equal both when the buffer is full and when it is empty. Either keep the number of elements as above, or always leave one cell free as in the picture.

## 7. Putting it together

| | Array / `vector` | Linked list |
|---|---|---|
| Access element i | O(1) | O(n) |
| Insert at the front | O(n) | O(1) |
| Insert or erase at a known position | O(n) | O(1) |
| Extra memory | unused capacity | one or two pointers per node, plus the allocation overhead |
| Cache | very good | poor |
| Address of an element | may change | never changes |

**Two structures that complement each other: the LRU cache.** A cache with limited room drops whatever has *not been used for the longest time*. A hash table finds things fast but has no order. A doubly linked list keeps the order but is slow to search. Combined, the hash table holds **pointers to the nodes**, so finding is O(1), and unlinking that node and moving it to the front is O(1) as well. It is one of the build tasks in the coding practice.

**Combining lists, a dummy node and a heap.** Merge `k` sorted lists into one. At any time you only need to know the **first** node of each list and take the smallest:

```cpp run
#include <iostream>
#include <queue>
#include <vector>

struct Node { int val; Node* next; };

Node* mergeAll(const std::vector<Node*>& lists) {
    // the top is the smallest node
    auto larger = [](const Node* a, const Node* b) { return a->val > b->val; };
    std::priority_queue<Node*, std::vector<Node*>, decltype(larger)> heads(larger);
    for (Node* p : lists)
        if (p) heads.push(p);

    Node dummy{0, nullptr};
    Node* tail = &dummy;
    while (!heads.empty()) {
        Node* p = heads.top();
        heads.pop();
        if (p->next) heads.push(p->next);       // the next node takes its place
        tail->next = p;                         // append to the result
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

The heap holds at most `k` nodes, so taking one out is O(log k). For `N` nodes in total that makes O(N log k) time and O(k) memory. The last step of an *external merge sort* (sorting data that is larger than RAM) does exactly this.

## 8. Interview questions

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

## 9. Before you walk into the interview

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
