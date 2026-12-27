# vector, array, deque, list
@hook All four containers keep elements in the order you put them in, but they lay them out in memory very differently. That layout decides which operations are fast and when your pointers go bad.

## Overview

You need to hold a sequence: exam scores, a print queue, the lines of a file. The standard library offers four main choices. They are used in almost the same way, so the real question is: **where in memory do the elements live?**

Think of seating:

- `vector`: one row of adjacent seats in a cinema. Walking along it is fast. When the seats run out, the whole group moves to a longer row.
- `array`: also a row of adjacent seats, but the number of seats is fixed from the start.
- `deque`: many short rows of equal length, with a plan showing where each row is. Adding people at either end makes nobody move.
- `list`: everyone sits somewhere else and only remembers the person before and after. Squeezing in is easy, but finding person number 100 means asking one after another.

```map
std::vector :: A contiguous array that grows by itself. The default choice.
std::array :: An array of fixed size, stored in place.
std::deque :: Several small blocks, fast at both ends.
std::list :: Separate nodes joined by pointers.
When pointers and iterators go bad :: The most common mistake with containers.
```

## 1. std::vector

### What it is

`std::vector<T>` is a **contiguous array on the heap that grows when it is full**. It is the most used container in C++.

The `vector` object itself is tiny, just three pointers (24 bytes): the start of the data, the end of the used part, and the end of the reserved block. That gives two numbers you must keep apart:

- `size()`: how many elements **there are**.
- `capacity()`: how many **fit** before a new block is needed.

### How to use it

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{3, 1, 2};
    v.push_back(9);                     // add at the end
    v.pop_back();                       // remove the last one
    // insert in the middle: shifts everything after it
    v.insert(v.begin() + 1, 7);
    for (int x : v) std::cout << x << " ";
    std::cout << "| " << v[0] << " " << v.back() << " " << v.size() << "\n";
}
```
```output
3 7 1 2 | 3 2 4
```

`v[i]` does not check the index, a wrong one is UB. `v.at(i)` checks and throws `std::out_of_range`.

### Under the hood

What happens when you add to a vector that is full?

```diagram vector-growth
1. The vector is full: `size` equals `capacity`. The object is on the stack, the data on the heap.
2. `push_back(5)`: there is no room, so a larger block is allocated and the new element is placed in its position.
3. The old elements are moved over and the pointer switches to the new block.
4. The old block is freed. Every pointer, reference and iterator into it now **dangles**.
```

How big is the new block? Print `capacity` to see:

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::size_t last = 0;
    for (int i = 0; i < 100; ++i) {
        v.push_back(i);
        if (v.capacity() != last) std::cout << (last = v.capacity()) << " ";
    }
    std::cout << "\n";
}
```
```output
1 2 4 8 16 32 64 128 
```

It doubles every time. (GCC and Clang multiply by 2, MSVC by 1.5.)

**Why multiply and not add 10 places each time?** Work out how much has to be carried over while adding n elements:

- Adding 10: every 10 insertions the whole content moves. The total is 10 + 20 + 30 + ... + n, which is O(n²).
- Doubling: the total is 1 + 2 + 4 + ... + n, less than 2n. Spread over n insertions, that is a constant each.

That is why `push_back` is **amortized O(1)**: a single call may cost O(n), but the average over the whole sequence is O(1).

**Contiguous means fast.** The CPU reads memory in chunks of 64 bytes. Reading one `int` brings the 15 next to it along, and the CPU guesses that you will go on and loads ahead. See [Caches and pipelines](#/en/l/cpu-cache).

### When to use it

**Use `vector` by default** and switch only for a clear reason. If you know the number in advance, call `reserve(n)` so that memory is requested only once.

In a real-time system "O(1) on average" is not enough: the one call that moves everything causes a stutter. `reserve` the maximum at start-up or use a fixed array.

### Common mistakes

**Mixing up `reserve` and `resize`.**

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a, b;
    a.reserve(5);                 // only reserves room, no elements yet
    b.resize(5);                  // creates 5 elements equal to 0
    a.push_back(7);
    b.push_back(7);
    std::cout << a.size() << " " << b.size() << "\n";
}
```
```output
1 6
```

After `reserve(5)`, writing `a[0] = 7` is UB: there is room, but no element lives there yet.

**Calling `reserve(size() + 1)` before every insertion.** It looks careful but defeats the doubling: everything moves every time, O(n²) in total.

**`std::vector<bool>` is not an ordinary vector.** It packs each value into 1 bit, so `bool& x = v[0];` does not compile. For an array of flags use `std::vector<char>` or `std::bitset`.

**A move function without `noexcept`.** When the vector moves house it will copy instead of move. The reason is in [RAII and exceptions](#/en/l/raii-exceptions).

## 2. std::array

### What it is

`std::array<T, N>` is an array of **exactly N elements**, where `N` must be known at compile time. The data sits **inside the object**, with no pointer and no heap. Declare it in a function and the whole array is on the stack.

### How to use it

```cpp run
#include <array>
#include <iostream>

int main() {
    std::array<int, 4> a{4, 8, 15, 16};
    std::array<int, 4> b = a;                     // can be copied with =
    b[0] = 99;
    std::cout << a[0] << " " << b[0] << " " << a.size() << "\n";
    // compares element by element
    std::cout << (a == b) << " " << sizeof(a) << "\n";
}
```
```output
4 99 4
0 16
```

These are three things a C array cannot do: remember its size, be copied with `=`, and be compared with `==`. It does not turn into a pointer when passed to a function either.

### When to use it

For small, fixed sizes that are known in advance: 3D coordinates, a table of the 7 days of the week, a 256 byte buffer.

### Common mistakes

**A huge array on the stack.** `std::array<int, 10'000'000>` is 40 MB on an 8 MB stack: an immediate overflow. Use a `vector` for large data.

**Thinking that moving it is fast.** The data is inside the object, so a move has to copy every element too.

## 3. std::deque

### What it is

`std::deque<T>` (pronounced "deck", *double-ended queue*) is a queue with two ends: adding and removing is fast at **the front and the back**, and `d[i]` still works.

### How to use it

```cpp run
#include <deque>
#include <iostream>

int main() {
    std::deque<int> d{1, 2, 3};
    d.push_front(0);                    // vector has no such function
    d.push_back(4);
    d.pop_front();
    for (int x : d) std::cout << x << " ";
    std::cout << "| " << d[1] << "\n";
}
```
```output
1 2 3 4 | 2
```

### Under the hood

```diagram deque-blocks
1. The elements live in several **blocks of equal size**. A small table holds a pointer to each block.
2. `push_front(0)`: the first block is full, so one more block is added in front. No element has to move.
3. `d[5]`: work out which block and which slot inside it, then read. Still O(1), but two steps instead of one.
```

### When to use it

Queues: new jobs go in at the back, jobs are taken from the front. `std::queue` and `std::stack` use a `deque` inside by default. It also suits very long sequences when you never want a moment where everything has to move.

### Common mistakes

**Using `v.erase(v.begin())` on a vector as a queue.** Every removal at the front shifts all the rest, O(n). Switch to `deque`.

**Passing `&d[0]` to a C function as an array.** The data of a `deque` is **not contiguous**. Only `vector`, `array` and `string` can be used that way.

## 4. std::list

### What it is

`std::list<T>` is a **doubly linked list**: every element is a separate node on the heap that holds the addresses of the node before and the node after it.

```diagram list-nodes
1. Each node holds two pointers and one value. The nodes are scattered over the heap.
2. Inserting `15` in the middle: create a new node and change four pointers. No element has to move.
3. Walking: only after reading this node do you know where the next one is. The CPU cannot guess ahead, so it often waits for RAM.
```

### How to use it

```cpp run
#include <iostream>
#include <iterator>
#include <list>

int main() {
    std::list<int> a{10, 20, 30};
    auto it = std::next(a.begin());         // standing at 20
    a.insert(it, 15);                       // insert before 20, it stays valid
    a.push_front(5);
    std::cout << *it << "\n";

    std::list<int> b{99};
    b.splice(b.end(), a, it);  // move node 20 over to b without copying
    for (int x : a) std::cout << x << " ";
    std::cout << "| ";
    for (int x : b) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
20
5 10 15 30 | 99 20 
```

A `list` has no `a[i]`: to reach element number 100 you must pass 99 nodes.

### Under the hood

Each node of a `list<int>` spends 16 bytes on two pointers to store 4 bytes of data, not counting padding and the allocator's own bookkeeping.

So although walking a `vector` and a `list` are both O(n), the `vector` is usually **many times** faster. Big-O counts steps, not the price of a step. In a `list` every step may be a wait for RAM. To measure it yourself, compile with `-O2`, use data larger than the cache, and use the result so that the compiler cannot delete the loop.

### When to use it

Rarely. Only when you need exactly one of these:

- Iterators must **stay valid** while you insert and erase elsewhere.
- Moving nodes between lists with `splice`, without copying.

The classic example is an **LRU cache**: a `list` keeps the order of recent use, and an `unordered_map` leads from a key to an iterator into the `list`. Both reading and writing are O(1).

**`std::forward_list`** is a **singly** linked list: each node has just one pointer, which saves 8 bytes per node. In return you can only walk one way, you can only insert **after** a position (`insert_after`), and there is no `size()`, because counting the nodes is O(n). It fits when you have very many lists and most are empty or very short, such as the buckets of a hash table.

### Common mistakes

**Choosing `list` because "inserting in the middle is O(1)".** That is only true when you **already have an iterator** to the place. If you have to look for it, it is still O(n), and a slow O(n).

## 5. When pointers and iterators go bad

### What it is

**Invalidation**: after an operation on a container, a pointer, reference or iterator that you hold no longer refers to something valid. Using it is UB. It is the most common mistake with `vector`.

### How to use it

```cpp bad run asan expect=heap-use-after-free
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int& first = v[0];
    v.push_back(4);  // no room: moves to a new block and frees the old one
    std::cout << first << "\n";   // first still refers to the old block
}
```

Without a checking tool the program may still print 1, which is why this bug so often reaches customers.

### Under the hood

If you picture the memory layout, you can work this table out yourself:

| After | vector | deque | list |
|---|---|---|---|
| adding at the end | everything, if it has to move house | iterators go bad, references stay | nothing |
| inserting in the middle | from that place on, or everything | everything | nothing |
| erasing in the middle | from that place on | everything | only the erased element |

Why does `push_back` on a `deque` invalidate iterators but not references? The elements do not move, so references stay correct. But an iterator also stores a position in the **block table**, and that table may be replaced by a larger one.

### Common mistakes

**Adding elements while iterating.** `for (int x : v) v.push_back(x);` ruins the iterator the first time the vector moves house.

**Erasing while iterating and then `++it`.** Use the return value: `it = v.erase(it);`, and only do `++it` when you did not erase. Shorter is C++20's `std::erase_if(v, condition)`, and faster too: O(n) instead of O(n²).

**Three ways to avoid the problem:** keep an **index** instead of a pointer, take the reference **after** you have finished adding, or `reserve` enough room at the start.

## 6. Putting it together

| | `array` | `vector` | `deque` | `list` |
|---|---|---|---|---|
| Memory | contiguous, in the object | contiguous, on the heap | several blocks | separate nodes |
| `x[i]` | O(1) | O(1) | O(1), slightly slower | none |
| Add at the back | no | amortized O(1) | O(1) | O(1) |
| Add at the front | no | O(n) | O(1) | O(1) |
| Insert in the middle | no | O(n) | O(n) | O(1) once you have an iterator |
| Walking | very fast | very fast | fairly fast | slow |

**How do you choose?** Answer in this order:

1. A small, fixed size known at compile time? `std::array`.
2. Adding or removing at the **front**? `std::deque`.
3. Iterators that must survive many insertions and erasures? `std::list`.
4. Everything else, which is most cases: `std::vector`.

**`push_back` or `emplace_back`?** `push_back` takes an existing object and copies or moves it in. `emplace_back` takes **constructor arguments** and builds the object right inside the container. If you already have the object, the two are the same.

**An example with three containers, each doing its own job.** The average of the last three readings:

```cpp run
#include <array>
#include <deque>
#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Reading {
    std::string name;
    double value;
    Reading(std::string n, double v) : name(std::move(n)), value(v) {}
};

int main() {
    const std::array<double, 5> input{10, 20, 30, 40, 50};    // fixed size
    std::deque<double> window;  // add at the back, drop from the front
    std::vector<Reading> log;                                 // keeps the results
    log.reserve(input.size());  // the number is known

    for (double x : input) {
        window.push_back(x);
        if (window.size() > 3) window.pop_front();
        double sum = 0;
        for (double w : window) sum += w;
        log.emplace_back("avg", sum / window.size());  // built inside the vector
    }
    for (const auto& r : log) std::cout << r.name << "=" << r.value << " ";
    std::cout << "\n";
}
```
```output
avg=10 avg=15 avg=20 avg=30 avg=40 
```

With a `vector` in place of the `deque` the program would still be correct, but every removal at the front would shift the other two elements. For a window of 3 that hardly matters, for a window of 100 thousand it matters a lot.

## 7. Interview questions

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

## 8. Before you walk into the interview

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
