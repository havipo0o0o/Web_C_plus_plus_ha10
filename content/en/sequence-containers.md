# vector, array, deque, list
@hook All four containers keep elements in the order you put them in, but they lay them out in memory very differently. That layout decides which operations are fast and when your pointers go bad.

## 1. Definition and how it works

- **`std::array<T, N>`**: a fixed array of N elements stored inside the object itself.
- **`std::vector<T>`**: a contiguous array on the heap that grows when it is full.
- **`std::deque<T>`**: many small blocks of equal size, with a table of pointers to them.
- **`std::list<T>`**: a doubly linked list, with each element in its own heap node.

### Under the hood: how a vector grows

A `vector` object is just three pointers (24 bytes on a 64-bit machine): start of the data, end of the used part, end of the allocated part. `size` (how many there are) and `capacity` (how many fit before reallocating) follow from them.

```diagram vector-growth
1. The vector is full: `size` equals `capacity`. The object is on the stack, the data on the heap.
2. `push_back(5)`: there is no room, so a larger block is allocated and the new element is placed in its position.
3. The old elements are moved over and the pointer switches to the new block.
4. The old block is freed. Every pointer, reference and iterator into it now **dangles**.
```

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::size_t last = 0;
    for (int i = 0; i < 10; ++i) {
        v.push_back(i);
        if (v.capacity() != last) {
            last = v.capacity();
            std::cout << last << " ";
        }
    }
    std::cout << "\n";
}
```
```output
1 2 4 8 16
```

GCC and Clang (libstdc++, libc++) double the capacity; MSVC multiplies it by 1.5. The standard only requires `push_back` to be **amortized O(1)**, which means the growth must be a multiplication. If each step added a fixed amount, n insertions would cost O(n²).

Why is it amortized O(1)? With a factor of 2, adding n elements moves fewer than 1 + 2 + 4 + ... + n elements, which is under 2n. Divided by n insertions, that is a constant each.

### Under the hood: why vector usually beats list

The CPU reads memory one **cache line** at a time, usually 64 bytes. Reading one `int` of a vector brings in the 15 that follow, and the prefetcher can tell you are going to continue. In a `list` every node is somewhere else, and the CPU has to finish reading one node before it knows the address of the next.

Each `list<int>` node also spends two pointers (16 bytes) on 4 bytes of data, plus the allocator's bookkeeping.

## 2. Usage and pitfalls

- **Use `vector` by default.**
- If you know the count in advance, call `reserve(n)` so it allocates only once.
- Small, fixed size known at compile time: `std::array`.
- Adding and removing at **both ends**: `deque`.
- Iterators must stay valid while you insert and erase elsewhere, or you need to move nodes between lists with `splice`: `list`.

### Mistake 1: keeping a reference across push_back

```cpp bad run asan expect=heap-use-after-free
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int& first = v[0];
    v.push_back(4);               // new block, the old one is freed
    std::cout << first << "\n";   // first refers to the old block
}
```

To fix it, use an index instead of a reference, take the reference **after** you finish adding, or `reserve` enough room up front.

### Mistake 2: confusing reserve and resize

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a, b;
    a.reserve(5);   // room only, no elements yet
    b.resize(5);    // five elements equal to 0
    std::cout << a.size() << " " << b.size() << "\n";
    a.push_back(7);
    b.push_back(7);
    std::cout << a.size() << " " << b.size() << "\n";
}
```
```output
0 5
1 6
```

After `reserve(5)`, writing `a[0] = 7` is UB because there are no elements yet.

### Mistake 3: a move constructor without noexcept

When moving elements to a new block, `vector` uses the move constructor only if it **cannot throw**. Otherwise it copies, so that the old block is still intact if something fails halfway.

```cpp run
#include <iostream>
#include <vector>

struct Slow {
    Slow() = default;
    Slow(const Slow&) { std::cout << "copy "; }
    Slow(Slow&&) { std::cout << "move "; }
};
struct Fast {
    Fast() = default;
    Fast(const Fast&) { std::cout << "copy "; }
    Fast(Fast&&) noexcept { std::cout << "move "; }
};

int main() {
    std::vector<Slow> a(1);
    a.reserve(10);
    std::vector<Fast> b(1);
    b.reserve(10);
    std::cout << "\n";
}
```
```output
copy move 
```

### Mistake 4: `vector<bool>` is not an ordinary vector

`std::vector<bool>` packs each value into one bit. `v[0]` returns a proxy object, not a `bool&`, so `bool& x = v[0];` does not compile, while `auto x = v[0];` stays tied to the vector. If you want ordinary flags, use `std::vector<char>` or `std::bitset`.

## 3. Comparison

| | array | vector | deque | list |
|---|---|---|---|---|
| Memory | contiguous, in the object | contiguous, on the heap | several blocks | separate nodes |
| Access `[i]` | O(1) | O(1) | O(1), slower than vector | not available |
| Add at back | no | amortized O(1) | O(1) | O(1) |
| Add at front | no | O(n) | O(1) | O(1) |
| Add in the middle | no | O(n) | O(n) | O(1) once you have the iterator |
| Cache use | excellent | excellent | fair | poor |

| After | vector | deque | list |
|---|---|---|---|
| `push_back` | all invalid if it reallocates | iterators invalid, references fine | all still valid |
| erase in the middle | invalid from there to the end | all invalid | only the erased element |

| | `size()` | `capacity()` | `reserve(n)` | `resize(n)` | `shrink_to_fit()` |
|---|---|---|---|---|---|
| Meaning | elements present | slots allocated | allocate slots in advance | change the number of elements | ask to give back spare slots, not binding |

## 4. Interview questions

### [sc-array-vs-vector] [fresher] How does std::vector differ from a plain array and std::array?
@short
A plain array and std::array have a size fixed at compile time, and the data sits right where you declare it. std::vector keeps its data on the heap and grows as needed. std::array improves on a plain array because it knows its size, can be copied, and does not decay to a pointer.
@detail
- `int a[5]` passed to a function becomes an `int*` and loses its size.
- `std::array<int, 5>` costs no extra bytes compared with a plain array, has `size()`, can be compared, and works with STL algorithms.
- `std::vector<int>` adds the cost of heap allocation in exchange for a flexible size.

All three are contiguous, so element access is about equally fast.
@follow What is the difference between `v[i]` and `v.at(i)`? :: `at` checks the index and throws `std::out_of_range`. `[]` does not check, and a bad index is UB.
@trap Saying "vector is slower than an array". Element access is equivalent; the difference is in allocation.
@key
- array and plain array have fixed size, vector can change
- vector keeps its data on the heap
- a plain array decays to a pointer, std::array does not
- all three are contiguous

### [sc-size-capacity] [fresher] What is the difference between a vector's size and capacity? And between reserve and resize?
@short
Size is the number of elements the vector holds; capacity is how many it can hold before it has to reallocate. reserve only increases the capacity and creates no elements. resize changes the size by adding or removing elements. When I know the count in advance, I call reserve to avoid repeated allocations.
@detail
`reserve(n)` does nothing when n is below the current capacity. `clear()` sets the size to 0 but keeps the capacity, so reusing a vector is cheap.

To actually give memory back, call `shrink_to_fit()`, although the standard treats it only as a request.
@follow Should you call reserve in a loop before each insertion? :: No. Calling `reserve(size() + 1)` every time can defeat the doubling, so it reallocates on every step and the total becomes O(n²).
@trap Writing `v.reserve(10); v[0] = 1;`. That is UB because the size is still 0.
@key
- size counts elements, capacity counts allocated slots
- reserve creates no elements
- resize changes the number of elements
- reserve avoids reallocations

### [sc-growth] [junior] What happens when you push_back into a full vector?
@short
The vector allocates a larger block, usually 1.5 or 2 times as big, moves or copies the elements over, and frees the old block. Because it grows geometrically, push_back is still amortized constant time. All existing pointers, references and iterators become invalid.
@detail
The steps: allocate the new block, construct the new element there, transfer the old elements, destroy the old ones, free the old block.

A single `push_back` can be O(n). A system that needs steady latency should `reserve` up front.
@follow Why double instead of adding 10 slots each time? :: With a fixed increment you move everything again every 10 insertions, which totals O(n²). With multiplication the total number of moves is under 2n.
@trap Saying just "O(1)" and leaving out "amortized", or forgetting that iterators become invalid.
@key
- allocates a larger block
- moves or copies the elements, then frees the old block
- amortized O(1) because growth is geometric
- old pointers and iterators are invalid

### [sc-vector-vs-list] [junior] When would you use a list instead of a vector?
@short
Rarely. A list inserts and erases in constant time once you have an iterator, and it does not invalidate other iterators. But it has no random access, uses extra memory for every node, and is very cache-unfriendly. I use it when I need stable iterators, for example in an LRU cache, or when I need splice.
@detail
A common mistake is "if you erase in the middle a lot, use a list". To erase in the middle you first have to *get there*, and walking a list is O(n) with a cache miss at almost every node. Shifting a few thousand `int`s in a vector is usually still faster.

A list pays off more with large objects or objects that cannot be moved.
@follow What data structure does an LRU cache use? :: A `std::list` for the usage order plus an `unordered_map` from key to list iterator. Both get and put are O(1), because `splice` moves a node to the front without allocating or invalidating iterators.
@trap Answering "use a list if you insert and erase a lot" without mentioning the cost of finding the position and the cache.
@key
- list inserts and erases in O(1) once you have the iterator
- list has no random access
- list is cache-unfriendly and costs memory per node
- list iterators are stable, e.g. LRU

### [sc-emplace] [junior] What is the difference between push_back and emplace_back?
@short
push_back takes an existing object and copies or moves it into the vector. emplace_back takes constructor arguments and builds the object directly in the vector's memory, so there is no temporary. If you already have the object, the two are the same.
@detail
`v.emplace_back("abc", 3)` builds the element in place. `v.push_back(Item("abc", 3))` builds a temporary and moves it.

For types that are cheap to move, such as `std::string`, the difference is usually small. `push_back` has the advantage of accepting only implicit conversions, which makes it safer.
@follow How can emplace_back surprise you? :: It can call `explicit` constructors. With a `vector<vector<int>>`, `v.emplace_back(10)` creates a vector of 10 elements, while `push_back(10)` is a compile error.
@trap Saying "emplace_back is always faster".
@key
- push_back copies or moves an existing object
- emplace_back constructs in place from constructor arguments
- no difference if the object already exists

### [sc-noexcept] [middle] Why should a move constructor be noexcept when used with vector?
@short
When a vector reallocates, it must keep the old data intact if an exception is thrown. If moving could fail halfway, some elements would already be moved away with no way to restore them. So the vector moves only if the move constructor is noexcept; otherwise it copies.
@detail
This is the *strong exception guarantee* of `push_back`. The library uses `std::move_if_noexcept` to decide.

There is one exception: if the type cannot be copied, the vector has to move anyway and gives up the guarantee.

In practice, forgetting one `noexcept` means a deep copy of everything each time the vector grows. It is much slower, and nothing warns you.
@follow How do you check it? :: `static_assert(std::is_nothrow_move_constructible_v<T>);`. With `= default`, the compiler adds noexcept itself when every member has a noexcept move.
@trap Saying "noexcept is a minor optimization" or "it is only documentation".
@key
- the vector must keep the old data intact on an exception
- if the move may throw, the vector copies instead
- noexcept lets it move when reallocating

### [sc-deque] [middle] How is a deque implemented, and when would you choose it?
@short
A deque is a set of equal-sized blocks plus a table of pointers to them. Adding at the front or back only needs a new block, so existing elements never move. Access by index is still constant time but takes two steps. I choose it when I add and remove at both ends, as in a queue.
@detail
`std::queue` and `std::stack` use a deque by default.

To access element i: find the block (divide), find the offset in the block (remainder), read the table, then read the data. That is why it is slower than a vector when you scan all the elements.

The data is not contiguous, so there is no `data()` and you cannot pass it to a C API.
@follow Why does push_back on a deque invalidate iterators but not references? :: The elements do not move, so references stay correct. But an iterator also stores a position in the pointer table, and that table may be reallocated.
@trap Saying "a deque is a linked list".
@key
- several blocks plus a table of pointers
- O(1) at both ends without moving elements
- O(1) random access but slower than vector
- not contiguous

### [sc-invalidation] [middle] When do vector iterators become invalid?
@short
When the vector reallocates, all iterators, pointers and references become invalid. When you erase or insert without reallocating, they are invalid from that position to the end. The end() iterator is invalid after any insertion or erasure.
@detail
Operations that may reallocate: `push_back`, `emplace_back`, `insert`, `resize`, `reserve`, `shrink_to_fit` and assignment.

`swap` and moving the vector do not invalidate iterators to elements: they follow the data to the new vector.
@follow How do you erase correctly while iterating? :: Use the return value: `it = v.erase(it);`, and only do `++it` when you did not erase. Better still, C++20's `std::erase_if(v, pred)`, which is O(n) instead of O(n²).
@trap Saying "after reserve, iterators never become invalid". Inserting in the middle still invalidates them.
@key
- reallocation invalidates everything
- erase or insert invalidates from that point to the end
- knows how to erase correctly while iterating

### [sc-contiguous] [senior] Why is scanning a vector many times faster than scanning a list when both are O(n)?
@short
Big-O ignores what each memory access costs. A vector is contiguous: a 64-byte cache line holds 16 ints, prefetching works well, and the compiler can vectorize the loop. A list follows pointers, and the next address is only known after the current node has been read, so nearly every element can be a cache miss.
@detail
Numbers to keep in mind: an L1 read takes about 4 cycles, a RAM read about 200 cycles or more.

Having to finish one read before you know where to go next is called *pointer chasing*. It defeats both prefetching and the CPU's ability to run instructions in parallel.

A freshly built list may have its nodes close together, so a small benchmark looks fine. After a while of inserting and erasing, the nodes scatter and it slows down.
@follow How do you measure it properly? :: Build with `-O2`, use data larger than the cache, shuffle the node order, use the result so the compiler does not remove the loop, and look at cache misses with `perf stat`.
@trap Stopping at "both are O(n), so they are the same".
@key
- cache lines and locality
- prefetching works on contiguous data
- pointer chasing in a list
- Big-O ignores constants

### [sc-latency] [senior] A real-time system stutters every time a vector grows. What do you do?
@short
The cause is the push_back that has to reallocate: it costs O(n) plus the allocator's time. I would reserve the maximum size at startup. If there is no known maximum, I would use a deque or a list of fixed-size blocks, so existing elements never move. If the maximum is small, a fixed array or ring buffer works.
@detail
Options from simple to complex:

1. `reserve`, and reuse the vector with `clear()` instead of creating a new one.
2. A fixed-size ring buffer with a policy for when it is full: drop the oldest data or refuse.
3. A block-based structure that never moves elements.
4. A custom allocator, such as `std::pmr::monotonic_buffer_resource`, to avoid locks and system calls.

`reserve` does not touch the pages, so the first writes still cause page faults. If you need tighter limits, write to the memory in advance.
@follow Is amortized O(1) enough for a real-time system? :: No. Amortized describes an average, while real time needs a bound on the worst case.
@trap Answering "switch to a list". A list allocates on every insertion, so its latency is even harder to predict.
@key
- the cause is reallocation and moving O(n) elements
- reserve in advance
- block-based structure, deque or ring buffer
- amortized does not bound the worst case

## 5. Before you walk into the interview

**Five things to remember**

1. Use `vector` by default; anything else needs a reason.
2. `reserve` makes room, `resize` makes elements.
3. `push_back` is **amortized** O(1) and may invalidate every pointer.
4. A vector uses your move constructor only if it is `noexcept`.
5. A list loses to a vector because of the cache, not because of Big-O.

**Useful phrases**

| Term | How to use it |
|---|---|
| contiguous | A vector stores its elements contiguously. |
| amortized | push_back is amortized constant time. |
| reallocation | Reallocation invalidates all iterators. |
| invalidate | Erasing invalidates iterators after that point. |
| cache locality | Vectors have much better cache locality than lists. |

**Further reading:** [std::vector, cppreference](https://en.cppreference.com/w/cpp/container/vector) · [Iterator invalidation table](https://en.cppreference.com/w/cpp/container#Iterator_invalidation) · [Vector, hackingcpp](https://hackingcpp.com/cpp/std/vector.html)
