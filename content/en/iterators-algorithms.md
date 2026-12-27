# Iterators and STL algorithms
@hook Iterators are the bridge between containers and algorithms. Thanks to them one `sort` or `find` works for many containers, and an invalidated iterator is a bug you must spot at a glance.

## Overview

The standard library has more than 10 containers and more than 100 algorithms. Writing a `find` for `vector`, a `find` for `list` and a `find` for `map` would take over 1000 functions.

The STL solves this with a layer in the middle, the **iterator**. Containers only need to know how to hand out iterators. Algorithms only need to know how to use them. The two sides need not know each other.

Picture a finger on a page: it points at a word, you can read that word, and you can move on to the next one. A book, a notice board or a scroll: you use the finger in the same way.

```map
Iterators and ranges :: Pointing at a position. A pair of begin and end makes a range.
Iterator categories :: Forward only, backwards too, or jumping anywhere?
Algorithms :: Ready-made functions worth knowing by heart.
Comparison functions :: Telling sort what comes first.
Removing elements :: Why remove does not remove anything.
Ranges in C++20 :: A shorter way to write it all.
```

## 1. Iterators and ranges

### What it is

An **iterator** is an object that points at a position in a sequence. It has three basic operations: `*it` gives the element, `++it` moves to the next one, `it1 == it2` asks whether two iterators are at the same position. Just like using a pointer.

Two iterators form a **range**, written `[begin, end)`. `end` is the position **after** the last element. There is no element there and you must not read it.

```diagram iterator-range
1. `begin` points at the first element, `end` points at the place after the last one.
2. Go step by step with `++it`. Stop when `it == end`.
3. When `find` finds nothing, it returns `end`. Since `end` is not an element, it makes a handy signal for "not there".
4. For an empty range `begin == end`, so the loop simply does not run. No special case is needed.
```

### How to use it

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <vector>

int main() {
    std::vector<int> v{7, 2, 9, 4};
    for (auto it = v.begin(); it != v.end(); ++it) std::cout << *it << " ";
    std::cout << "\n";
    // the compiler rewrites this as the loop above
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";

    std::map<std::string, int> m{{"b", 2}, {"a", 1}};
    for (auto it = m.begin(); it != m.end(); ++it) std::cout << it->first << it->second << " ";
    std::cout << "\n";
}
```
```output
7 2 9 4 
7 2 9 4 
a1 b2 
```

The two containers could hardly be more different, yet the loops look the same.

### Under the hood

For a `vector` the iterator really just wraps a pointer. With optimization on, a loop with iterators, a loop with an index and `for (int x : v)` give almost the same machine code.

For a `map` the iterator holds a pointer to a node, and `++it` has to walk through the tree to find the next one.

**`++it` or `it++`?** `it++` has to keep a copy of the old value to return it. For pointers the compiler removes the difference, for complex iterators perhaps not. Use `++it` by default.

### Common mistakes

**Reading `*v.end()`.** There is no element there, so it is UB. Always compare the result of `find` with `end()` before you use it.

**Mixing iterators of two containers.** `std::sort(a.begin(), b.end())` compiles without complaint and is UB.

## 2. Iterator categories

### What it is

Not all iterators can do the same things. A `vector` can jump straight to element number 100, a `list` has to walk 100 steps. The standard groups them by ability, and each group can do everything the one before it can:

| Category | Also allows | Examples |
|---|---|---|
| input | reading and moving forward, one pass only | reading from the keyboard, a file |
| forward | going through several times | `forward_list`, `unordered_map` |
| bidirectional | going back with `--it` | `list`, `map`, `set` |
| random access | jumping `it + n`, distances `it2 - it1` | `deque` |
| contiguous (C++20) | the data is contiguous | `vector`, `array`, `string` |

There are also output iterators that can only be written to, like `back_inserter` further below.

### How to use it

```cpp run
#include <algorithm>
#include <iostream>
#include <iterator>
#include <list>
#include <vector>

int main() {
    std::vector<int> v{5, 1, 4};
    std::list<int> l{5, 1, 4};

    std::sort(v.begin(), v.end());          // needs to jump around
    // std::sort(l.begin(), l.end());  // compile error: a list only goes step by step
    l.sort();                               // list has its own version

    std::cout << *(v.begin() + 2) << "\n";            // jumps there, O(1)
    std::cout << *std::next(l.begin(), 2) << "\n";    // walks two steps, O(n)
}
```
```output
5
5
```

### Under the hood

`std::next`, `std::advance` and `std::distance` look at the category at compile time and choose the best way: jump if possible, otherwise go step by step. So the same call is O(1) for a `vector` and O(n) for a `list`.

### Common mistakes

**Calling `std::distance` on a `list` inside a loop.** Every call walks the whole list, which adds up to O(n²).

## 3. Algorithms

### What it is

Function templates in `<algorithm>` and `<numeric>` that take a pair of iterators. They do not know the container. The ones worth knowing by heart:

| Task | Functions | Complexity |
|---|---|---|
| find, count | `find`, `find_if`, `any_of`, `count_if` | O(n) |
| find in a **sorted** sequence | `lower_bound`, `upper_bound`, `binary_search` | O(log n) |
| sort | `sort`, `stable_sort` | O(n log n) |
| the k-th element, top k | `nth_element`, `partial_sort` | O(n) on average, O(n log k) |
| transform, aggregate | `transform`, `accumulate` | O(n) |
| drop duplicates (sorted) | `unique`, then `erase` | O(n) |

### How to use it

```cpp run
#include <algorithm>
#include <iostream>
#include <iterator>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> v{5, 3, 8, 3, 9, 1};

    std::cout << std::count(v.begin(), v.end(), 3) << "\n";
    auto it = std::find_if(v.begin(), v.end(), [](int x) { return x > 7; });
    std::cout << *it << " at " << it - v.begin() << "\n";

    std::sort(v.begin(), v.end());                       // 1 3 3 5 8 9
    auto lo = std::lower_bound(v.begin(), v.end(), 3);   // the first one >= 3
    auto hi = std::upper_bound(v.begin(), v.end(), 3);   // the first one > 3
    std::cout << lo - v.begin() << " " << hi - v.begin() << " " << hi - lo << "\n";

    std::vector<int> sq;
    std::transform(v.begin(), v.end(), std::back_inserter(sq), [](int x) { return x * x; });
    std::cout << std::accumulate(sq.begin(), sq.end(), 0) << "\n";
}
```
```output
2
8 at 2
1 3 2
189
```

`lower_bound` and `upper_bound` enclose the stretch with the value 3, so their difference is the number of times 3 occurs. `binary_search` only answers yes or no.

### Under the hood

`std::sort` is usually an **introsort**: it starts as quicksort, switches to heapsort when the recursion gets too deep, and uses insertion sort for short pieces. That makes it fast in practice and still guarantees O(n log n) in the worst case.

It is **not stable**: two equal elements may swap places. If the old order must be kept, use `std::stable_sort`.

### When to use it

Before you write a loop, ask whether an algorithm for the job exists. `std::any_of(...)` states the intention at once, while a `for` loop with a flag has to be read to the end. A hand-written loop is still fine when each step does several different things.

### Common mistakes

**The wrong type for the starting value of `accumulate`:**

```cpp bad run
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<double> v{0.5, 0.5, 0.5};
    // 0 is an int: the fraction is cut off at each step
    std::cout << std::accumulate(v.begin(), v.end(), 0) << " "
              << std::accumulate(v.begin(), v.end(), 0.0) << "\n";
}
```
```output
0 1.5
```

The type of the sum comes from the starting value, not from the elements. For large integer sums write `0LL`.

**Writing where nothing exists yet.** `std::copy(a.begin(), a.end(), b.begin())` with an empty `b` writes out of bounds. An algorithm cannot add elements, because it does not know the container. Use `std::back_inserter(b)`: an iterator for which every write is a `push_back`.

**Binary search on an unsorted sequence.** There is no warning, only a wrong result.

## 4. Comparison functions

### What it is

`std::sort` keeps asking one question: "**must** `a` come **before** `b`?". By default it uses `<`. For another order you pass a function that answers the question.

The answers must be consistent. The rule is called **strict weak ordering**, and in simple words it says:

- Nobody comes before themselves: `comp(a, a)` is always `false`.
- If you said that `a` comes before `b`, you must not say that `b` comes before `a`.
- If `a` is before `b` and `b` is before `c`, then `a` is before `c`.

### How to use it

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <tuple>
#include <vector>

struct P { std::string name; int age; };

int main() {
    std::vector<P> v{{"Chi", 25}, {"An", 31}, {"Binh", 25}};

    // age descending, then name ascending
    std::sort(v.begin(), v.end(), [](const P& a, const P& b) {
        return std::tie(b.age, a.name) < std::tie(a.age, b.name);
    });
    for (const auto& p : v) std::cout << p.name << p.age << " ";
    std::cout << "\n";
}
```
```output
An31 Binh25 Chi25 
```

`std::tie` bundles the fields and compares them one by one from left to right. For a field that should be **descending**, swap `a` and `b`.

### Common mistakes

**Using `<=`.** It breaks the first rule, because `a <= a` is true. This is UB, and not only in theory:

```cpp bad run asan expect=AddressSanitizer
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v(100, 5);                       // all elements are equal
    std::sort(v.begin(), v.end(), [](int a, int b) { return a <= b; });
    std::cout << v[0] << "\n";
}
```

Inside, `sort` has a loop that says "move on until you meet an element that does not come before the pivot". With `<=` and all elements equal it never meets one, so it runs out of the array.

## 5. Removing elements

### What it is

`std::remove` does not remove anything. That sounds odd but makes sense: an algorithm only has iterators and does not know the container, so it **cannot change the size**.

```diagram erase-remove
1. We want to drop every 0. The algorithm only has iterators, not the container.
2. `std::remove` moves the elements to keep to the front and returns the new end. The size does **not** change, and the tail holds unspecified values.
3. Only the container's `erase` really cuts off the tail.
```

### How to use it

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{3, 0, 5, 0, 7, 9};
    auto newEnd = std::remove(v.begin(), v.end(), 0);
    // still 6, with 4 kept
    std::cout << v.size() << " " << newEnd - v.begin() << "\n";
    v.erase(newEnd, v.end());
    std::cout << v.size() << "\n";

    std::erase(v, 7);  // C++20: a single line
    std::erase_if(v, [](int x) { return x > 8; });
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
6 4
4
3 5 
```

The pair `erase(remove(...), end())` is the famous **erase-remove** idiom. Since C++20, `std::erase` and `std::erase_if` are all you need.

### Under the hood

Which iterators can still be used after a removal? It depends on the container:

| Container | On insertion | On removal |
|---|---|---|
| `vector`, `string` | all invalid on a reallocation, otherwise from the insertion point on | invalid from the erased place on |
| `deque` | all iterators invalid | all invalid, unless you erase at either end |
| `list`, `map`, `set` | none | only the erased element |
| `unordered_map` | invalid on a rehash, references stay | only the erased element |

### Common mistakes

**Erasing in a loop and then `++it`.** After `erase`, `it` is no longer valid:

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <list>

int main() {
    std::list<int> a{1, 2, 3, 4};
    for (auto it = a.begin(); it != a.end(); ++it)
        if (*it % 2 == 0) a.erase(it);  // it goes bad here, and then comes ++it
    std::cout << a.size() << "\n";
}
```

`erase` returns an iterator to the next element. Use it, and only do `++` when you did not erase:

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

For a `vector` this is correct but slow: every removal shifts what follows, O(n²) in total. `std::erase_if` makes a single pass, O(n).

**`remove` on a `vector` of raw pointers.** An overwritten pointer means a lost address, and its memory leaks. Use `vector<unique_ptr<T>>`.

## 6. Ranges in C++20

### What it is

**Ranges** (C++20) are a new version of the algorithms that solves three annoyances:

- You pass the **container** itself instead of a pair of `begin` and `end`. No more mixing up two containers.
- **Projections**: say "sort by this field" without writing a comparison function.
- **Views**: chain several filtering and transforming steps without creating containers in between.

### How to use it

```cpp run
#include <algorithm>
#include <iostream>
#include <ranges>
#include <string>
#include <vector>

struct P { std::string name; int age; };

int main() {
    std::vector<P> v{{"Chi", 25}, {"An", 31}, {"Binh", 19}};

    std::ranges::sort(v, {}, &P::age);               // sort by the field age
    for (const auto& p : v) std::cout << p.name << " ";
    std::cout << "\n";

    auto names = v | std::views::filter([](const P& p) { return p.age >= 20; })
                   | std::views::transform(&P::name);     // nothing has run yet
    for (const auto& n : names) std::cout << n << " ";    // it runs here
    std::cout << "\n";
}
```
```output
Binh Chi An 
Chi An 
```

### Under the hood

Views are **lazy**: the line that creates `names` only writes down the recipe. Each time the `for` loop asks for an element, that one element is filtered and transformed. So no memory is needed in between.

### When to use it

In projects with C++20 or later, make `std::ranges::` your default for algorithms. Views suit a few chained steps; with too many they are hard to debug and slow to compile.

### Common mistakes

**Returning a view of a local variable.** A view does not own the data, just like `string_view`. When the container dies, the view dangles.

**`transform` before `filter`.** Every element that is kept gets transformed twice. Filter first, transform afterwards.

## 7. Putting it together

| Task | The old way | Recommended since C++20 |
|---|---|---|
| sort by one field | `sort` with a comparing lambda | `std::ranges::sort(v, {}, &P::age)` |
| erase by condition | `erase(remove_if(...), end())` | `std::erase_if(v, condition)` |
| check that something exists | `find(...) != end()` | `std::ranges::contains` (C++23) |
| filter, then transform | two loops and a temporary array | `views::filter` and `views::transform` |

**An example that cleans up data.** Drop negative numbers, sort, remove duplicates, then insert one more and keep the order:

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{7, -1, 3, 7, 5, -4, 3, 9};

    std::erase_if(v, [](int x) { return x < 0; });       // 7 3 7 5 3 9
    std::sort(v.begin(), v.end());                       // 3 3 5 7 7 9
    v.erase(std::unique(v.begin(), v.end()), v.end());   // 3 5 7 9
    for (int x : v) std::cout << x << " ";

    // the place for 6 in the sorted sequence
    auto pos = std::lower_bound(v.begin(), v.end(), 6);
    v.insert(pos, 6);  // pos is invalid after this line
    std::cout << "| " << v[2] << "\n";
}
```
```output
3 5 7 9 | 6
```

The order of the steps matters. `unique` only drops equal elements that **stand next to each other**, so you must `sort` first. And like `remove` it does not change the size, so it needs `erase` as well.

## 8. Interview questions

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

## 9. Before you walk into the interview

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
