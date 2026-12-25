# Iterators and STL algorithms
@hook Iterators are the bridge between containers and algorithms. They let one `sort` or `find` work on many containers, and an invalidated iterator is a bug you should recognize as soon as you read the code.

## 1. Definition and how it works

- **Iterator**: an object that refers to a position in a sequence. `*it` gives the element and `++it` moves to the next one.
- **Range**: a pair `[begin, end)`. `end` is the position **after** the last element and must not be read.
- **Algorithm**: a function template in `<algorithm>` or `<numeric>` that works only through iterators, so it does not know what the container is.

### Under the hood: what an iterator is to the CPU

For a `vector`, an iterator just wraps a pointer. With optimization on, loops using iterators, indexes and range-for compile to nearly the same machine code.

For a `std::map`, an iterator is a pointer to a node, and `++it` has to walk the tree to find the next one.

### Five iterator categories

| Category | Can do | Example |
|---|---|---|
| input | read, move forward, one pass | `istream_iterator` |
| forward | read many times, move forward | `forward_list`, `unordered_map` |
| bidirectional | adds moving back with `--` | `list`, `map`, `set` |
| random access | adds `it + n`, `it1 - it2`, `<` | `deque` |
| contiguous (C++20) | adds: the data is contiguous | `vector`, `array`, `string` |

There are also output iterators, which only write, such as `back_inserter`.

`std::sort` needs random access, so it does not work on a `std::list`; `list` has its own `sort()` member function.

### Under the hood: remove does not remove anything

```diagram erase-remove
1. We want to drop every 0. The algorithm only has iterators, not the container.
2. `std::remove` moves the elements to keep to the front and returns the new end. The size does **not** change, and the tail holds unspecified values.
3. Only the container's `erase` really cuts off the tail.
```

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{3, 0, 5, 0, 7, 9};
    auto newEnd = std::remove(v.begin(), v.end(), 0);
    std::cout << v.size() << " " << (newEnd - v.begin()) << "\n";
    v.erase(newEnd, v.end());
    std::cout << v.size() << "\n";
    std::erase(v, 7);                  // C++20: one line does it
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
6 4
4
3 5 9 
```

## 2. Usage and pitfalls

Algorithms worth knowing by heart:

| Task | Algorithm | Complexity |
|---|---|---|
| search | `find`, `find_if`, `any_of`, `count_if` | O(n) |
| search a sorted sequence | `lower_bound`, `upper_bound`, `binary_search` | O(log n) comparisons |
| sort | `sort`, `stable_sort` | O(n log n) |
| k-th element, top k | `nth_element`, `partial_sort` | O(n) average, O(n log k) |
| transform, combine | `transform`, `accumulate`, `reduce` | O(n) |
| remove duplicates (sorted) | `unique` then `erase` | O(n) |

### Mistake 1: erasing inside a loop

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <list>

int main() {
    std::list<int> a{1, 2, 3, 4};
    for (auto it = a.begin(); it != a.end(); ++it)
        if (*it % 2 == 0) a.erase(it);   // it is dead, then ++it
    std::cout << a.size() << "\n";
}
```

`erase` returns the next iterator. Only `++` when you did not erase:

```cpp good run
#include <iostream>
#include <list>

int main() {
    std::list<int> a{1, 2, 3, 4};
    for (auto it = a.begin(); it != a.end();) {
        if (*it % 2 == 0) it = a.erase(it);
        else ++it;
    }
    std::cout << a.size() << "\n";
}
```
```output
2
```

C++20 is shorter: `std::erase_if(a, [](int x) { return x % 2 == 0; });`

### Mistake 2: a comparator that uses `<=`

`sort` requires a *strict weak ordering*: an element must not be "less than" itself. Using `<=` is UB, and in practice it can read outside the array when many elements are equal.

### Mistake 3: the wrong initial type for `accumulate`

```cpp run
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<double> v{0.5, 0.5, 0.5};
    std::cout << std::accumulate(v.begin(), v.end(), 0) << " "
              << std::accumulate(v.begin(), v.end(), 0.0) << "\n";
}
```
```output
0 1.5
```

The type of the sum comes from the initial value. `0` is an `int`, so the fraction is cut off at every step. Likewise, use `0LL` for large sums.

### Mistake 4: writing where nothing exists

`std::copy(a.begin(), a.end(), b.begin())` writes out of bounds when `b` is empty. Use `std::back_inserter(b)`.

## 3. Comparison

When iterators and references become invalid:

| Container | On insertion | On erasure |
|---|---|---|
| `vector`, `string` | all if it reallocates; otherwise from the insertion point | from the erased element on |
| `deque` | all iterators; references survive insertion at either end | in the middle: all; at either end: only the erased element (and `end`) |
| `list`, `forward_list` | none | only the erased element |
| `map`, `set` | none | only the erased element |
| `unordered_*` | iterators if it rehashes, references survive | only the erased element |

| Algorithm | Hand-written loop |
|---|---|
| its name states the intent | you must read it all to understand it |
| fewer boundary bugs | easy to get a boundary wrong |
| easy to switch to a parallel version | must be rewritten |
| harder to step through | easy to put a breakpoint in |

## 4. Interview questions

### [ia-what] [fresher] What is an iterator, and why do we need it?
@short
An iterator is an object that refers to an element in a container. You read it with a star and advance it with plus-plus, much like a pointer. Because containers share this interface, one algorithm such as find works on a vector, a list or a map without knowing how they are built.
@detail
A raw pointer is a valid iterator too: `std::sort(a, a + n)` works on a C array.

The range-for `for (auto& x : v)` is shorthand for a loop over `begin()` and `end()`.
@follow How does begin() differ from cbegin()? :: `cbegin()` always returns a const_iterator, which does not let you modify the element, even if the container is not const.
@trap Saying `end()` refers to the last element.
@key
- refers to a position in a container, like a pointer
- a common interface for algorithms
- end() is one past the last element

### [ia-preinc] [fresher] How does `++it` differ from `it++`, and which should you use?
@short
Pre-increment advances and returns the object itself. Post-increment has to keep a copy of the old value to return. For an int or a pointer the compiler removes the difference, but for a complex iterator pre-increment can be cheaper. I use pre-increment by default, unless I need the old value.
@detail
How to tell them apart when writing your own: `T& operator++()` is the prefix form, `T operator++(int)` is the postfix form. The `int` parameter is only there to distinguish them.
@follow When do you need it++? :: When you need the old value, for example `*out++ = *in++;`.
@trap Saying "++it is always much faster", even for int.
@key
- ++it returns itself, it++ returns a copy of the old value
- matters for complex iterators
- use ++it by default

### [ia-erase-loop] [junior] How do you erase elements while iterating over a container?
@short
erase invalidates the iterator to the erased element, so I must not increment it. I assign the result back, it = c.erase(it), and only increment when I did not erase. For a vector I prefer the erase-remove idiom or std::erase_if, because erasing one by one is quadratic.
@detail
Inside a range-for you must not erase from the container you are iterating over.

In a `vector`, `erase` in the middle shifts everything after it. `erase_if` makes a single pass, so it is O(n).
@follow Can you write `m.erase(it++)` for a map? :: Yes, that was the pre-C++11 way: `it++` steps forward first and hands the old value to erase. For a vector it is wrong, because every later iterator is invalidated too.
@trap Erasing inside a range-for and saying "it worked when I tried it".
@key
- erase invalidates the erased iterator
- it = erase(it), no ++ after erasing
- for vector use erase-remove or erase_if

### [ia-remove] [junior] Why does the size not change after calling std::remove?
@short
Because std::remove only receives iterators. It does not know the container, so it cannot change its size. It moves the elements to keep to the front and returns the new logical end. To really remove them, you call erase from there to the end, which is called the erase-remove idiom. C++20 has std::erase and std::erase_if, which do both.
@detail
The elements after the new end still exist and are valid, but their values are unspecified, because they may have been moved from.

`std::unique` works the same way.
@follow Is remove dangerous for a vector of owning raw pointers? :: Yes. A pointer that gets overwritten is lost, and its memory leaks. Use unique_ptr, delete before removing, or use `std::partition`.
@trap Saying "remove deletes elements from the vector".
@key
- algorithms only have iterators, so they cannot change the size
- returns the new end
- you must call erase
- C++20 has std::erase

### [ia-comparator] [middle] What must a comparator for std::sort satisfy?
@short
It must be a strict weak ordering: comp(a, a) is always false, if comp(a, b) is true then comp(b, a) is false, and it is transitive. Using less-than-or-equal breaks the first rule, which is undefined behavior and can read outside the array. To compare several fields I use std::tie.
@detail
Why it can read outside: the inner part of `sort` has loops without a bounds check, which rely on reaching the pivot, where `comp` returns false. With `<=`, elements equal to the pivot still give true, so the loop runs past it.

`NaN` breaks the rules as well: sorting a `vector<double>` that contains `NaN` with `<` is UB.
@follow Write a comparator that sorts by age descending, then by name ascending. :: `return std::tie(b.age, a.name) < std::tie(a.age, b.name);`. Swap a and b for the field that should be descending.
@trap Writing `return a.x <= b.x;` or `return a.x - b.x;`. The latter gives true for any non-zero difference.
@key
- strict weak ordering
- comp(a, a) must be false
- <= causes UB
- std::tie for several fields

### [ia-invalidation] [middle] How does iterator invalidation differ between vector, list and unordered_map?
@short
In a vector, an insertion that reallocates invalidates everything, and an erase invalidates from that point on. In a list or a map, only iterators to the erased element become invalid. In an unordered_map, a rehash invalidates all iterators, but pointers and references to elements stay valid.
@detail
A way to remember it: ask "do the elements move?". Node-based containers do not move their elements, so pointers and references survive.

Using an invalid iterator is UB, and it may still "work". Build with `-D_GLIBCXX_DEBUG` to have GCC's library check for you.
@follow How do you keep a position in a vector across push_back calls? :: Store an index instead of an iterator or pointer, or `reserve` enough space first.
@trap Giving one rule for all containers.
@key
- vector: everything when it reallocates
- list, map: only the erased element
- unordered_map: a rehash invalidates iterators, not references
- keep an index instead of an iterator

### [ia-binary] [middle] How do lower_bound, upper_bound and binary_search differ?
@short
All three need a sorted range. lower_bound returns the first position that is not less than x. upper_bound returns the first position greater than x. binary_search only tells you whether x is there. The distance between lower and upper is how many times x appears.
@detail
After `lower_bound`, check `it != end && *it == x` to know whether you really found x.

For `std::set` and `std::map`, call the **member function** `s.lower_bound(x)`. The free version works but takes O(n) steps, because a tree iterator cannot jump.
@follow How do you insert into a sorted vector and keep it sorted? :: `v.insert(std::upper_bound(v.begin(), v.end(), x), x);`. Finding the position is O(log n), shifting the elements is O(n).
@trap Calling `binary_search` and then searching again to get the position.
@key
- the range must be sorted
- lower: first >= x; upper: first > x
- binary_search only returns a bool
- set/map: use the member function

### [ia-sort-impl] [senior] What algorithm does std::sort use inside?
@short
Usually introsort: it starts as quicksort, switches to heapsort if the recursion gets too deep, and uses insertion sort for small pieces. So it is fast in practice and still guarantees O(n log n) in the worst case. It is not stable; if I need stability I use stable_sort.
@detail
- Quicksort: good for the cache, but O(n²) in the worst case.
- Heapsort: guarantees O(n log n), but jumps around in memory.
- Insertion sort: very fast on short or nearly sorted sequences.

`stable_sort` is usually a merge sort that needs O(n) extra memory; if it cannot allocate that, it slows down to O(n log² n).
@follow Why is std::sort usually faster than C's qsort? :: `sort` is a template, so the comparison is inlined. `qsort` calls the comparison through a function pointer and works on `void*`.
@trap Saying "sort is quicksort, so its worst case is O(n²)". Since C++11 the standard requires O(n log n).
@key
- introsort: quicksort, heapsort, insertion sort
- O(n log n) worst case
- not stable, use stable_sort
- the comparator is inlined

### [ia-ranges] [senior] What problems do C++20 ranges solve?
@short
Ranges let you pass the container directly instead of a begin and end pair, so you cannot mix up iterators from two different containers. Projections let you sort by a field without writing a comparator. And views let you chain steps such as filter and transform lazily, without building intermediate containers.
@detail
```cpp good run
#include <algorithm>
#include <iostream>
#include <ranges>
#include <string>
#include <vector>

struct User { std::string name; int age; };

int main() {
    std::vector<User> u{{"Binh", 30}, {"An", 25}, {"Chi", 17}};
    std::ranges::sort(u, {}, &User::age);
    for (const auto& n : u | std::views::filter([](const User& x) { return x.age >= 18; })
                           | std::views::transform(&User::name))
        std::cout << n << " ";
    std::cout << "\n";
}
```
```output
An Binh 
```

A view does not own its data, so it carries the same dangling risk as `string_view`.
@follow What are the downsides of views? :: Longer compile times, harder debugging, and a `transform` followed by a `filter` may call the transformation twice for each element that is kept.
@trap Saying "views are always faster than loops".
@key
- pass a range directly, no begin/end mix-ups
- projections
- views are lazy and composable
- a view does not own its data

## 5. Before you walk into the interview

**Five things to remember**

1. A range is `[begin, end)`; never read `*end`.
2. `remove` only shifts; `erase` really removes.
3. Erasing while iterating: `it = c.erase(it)`.
4. A comparator uses `<`, never `<=`.
5. For the top k or the median you may not need a full `sort`: remember `nth_element`.

**Useful phrases**

| Term | How to use it |
|---|---|
| iterator invalidation | push_back may cause iterator invalidation. |
| past-the-end | end() returns a past-the-end iterator. |
| strict weak ordering | The comparator must be a strict weak ordering. |
| stable sort | A stable sort keeps equal elements in order. |
| predicate | erase_if takes a predicate. |

**Further reading:** [Algorithms library](https://en.cppreference.com/w/cpp/algorithm) · [Iterator invalidation table](https://en.cppreference.com/w/cpp/container#Iterator_invalidation) · [Ranges](https://en.cppreference.com/w/cpp/ranges)
