# Sorting and searching
@hook You rarely write a sort at work, but you are often asked to write quicksort, merge sort or binary search on a whiteboard. They test whether you think carefully about boundaries and recursion.

## Overview

Imagine a dictionary whose words are in **random order**. To look up a word you can only read from page one. With a real dictionary you open the middle, turn back if you went too far, and arrive after a few tries. The only difference: one of them is **sorted**.

That is why sorting is worth learning. It is not just for a pretty display. With ordered data you search faster, equal elements end up side by side, and you can use [two pointers](#/en/l/arrays-two-pointers).

```map
Sorting and stability :: Which key to sort by, and what happens to equal elements.
Quicksort :: Pick a pivot, smaller ones to the left, larger ones to the right.
Merge sort :: Split in two, sort each half, merge them.
std::sort and its relatives :: Which function to call at work.
Binary search :: Every comparison drops one half.
Binary search on the answer :: Halving works even without an array.
```

## 1. Sorting and stability

### What it is

Sorting puts elements into order by some **key**: age, name, price. Two words always come up with it:

- **Stable**: elements with **equal** keys keep their original order.
- **In-place**: only very little extra memory is needed.

### How to use it

The easiest method to understand is **insertion sort**. It is how you hold a hand of cards: draw the next card, push the larger ones to the right, and put it into the gap.

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a{5, 2, 4, 1};
    for (std::size_t i = 1; i < a.size(); ++i) {
        int x = a[i];                                   // the card just drawn
        std::size_t j = i;
        while (j > 0 && a[j - 1] > x) {                 // push larger cards right
            a[j] = a[j - 1];
            --j;
        }
        a[j] = x;                                       // put it into the gap
        for (int v : a) std::cout << v << " ";
        std::cout << "\n";
    }
}
```
```output
2 5 4 1 
2 4 5 1 
1 2 4 5 
```

After round `i`, the first `i + 1` elements are in order. The worst case is O(n²), when the array is in reverse order.

### When to use it

**You need stability when you sort several times by different keys.** For a list by room, and by name within each room: sort by name first, then do a *stable* sort by room.

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct Emp { std::string name; int room; };

int main() {
    std::vector<Emp> v{{"Dung", 2}, {"An", 1}, {"Chi", 2}, {"Binh", 1}};
    std::sort(v.begin(), v.end(), [](const Emp& a, const Emp& b) { return a.name < b.name; });
    std::stable_sort(v.begin(), v.end(), [](const Emp& a, const Emp& b) { return a.room < b.room; });
    for (const Emp& e : v) std::cout << e.room << e.name << " ";
    std::cout << "\n";
}
```
```output
1An 1Binh 2Chi 2Dung 
```

Insertion sort may be O(n²), but it is extremely fast for a few dozen elements or when the array is **almost sorted**. That is why `std::sort` uses it for short pieces too.

### Common mistakes

**Thinking that `std::sort` is stable.** It is not. It may swap equal elements, and what is worse, for small arrays it *looks* stable and only goes wrong on real data. If you need stability, call `std::stable_sort`, or add the original position to the key so that no two elements are equal.

## 2. Quicksort

### What it is

Pick one element as a reference point, the **pivot**. Move everything smaller to the left and the rest to the right. Now the pivot stands in its **final position**. Then do the same with each side.

```diagram partition
1. Pick one element as the **pivot**. Here it is the last number.
2. **Partition**: move smaller elements to the left and the rest to the right. The pivot lands in its final position.
3. Repeat on each side. No merge step is needed.
```

### How to use it

The hardest part is the partition step. It is the [read and write pointer](#/en/l/arrays-two-pointers) pattern, except that it swaps instead of overwriting:

```cpp run
#include <iostream>
#include <utility>
#include <vector>

// from lo to hi, both included
int partitionStep(std::vector<int>& a, int lo, int hi) {
    int pivot = a[hi], w = lo;
    for (int r = lo; r < hi; ++r)
        // smaller: move to the front part
        if (a[r] < pivot) std::swap(a[w++], a[r]);
    std::swap(a[w], a[hi]);  // put the pivot on the border
    return w;
}

int main() {
    std::vector<int> a{7, 2, 9, 1, 5, 4};
    int p = partitionStep(a, 0, 5);
    for (int x : a) std::cout << x << " ";
    std::cout << "| pivot at " << p << "\n";
}
```
```output
2 1 4 7 5 9 | pivot at 2
```

Step by step: 7 is skipped. 2 is swapped with cell 0. 9 is skipped. 1 is swapped with cell 1. 5 is skipped. Finally the pivot 4 is swapped into cell 2. The complete quicksort just calls this step and then recurses into the two sides of cell 2.

### Under the hood

On each level of the recursion, partitioning goes through about `n` elements. The number of levels depends on luck:

- The pivot splits **evenly**: log n levels, O(n log n) in total.
- The pivot splits **completely unevenly** (one side is empty): `n` levels, O(n²) in total, and the stack is `n` deep as well.

Quicksort scans sequentially and is therefore very friendly to the cache. That is why it is usually faster than heapsort, although both are O(n log n).

**Quickselect.** Do you only need the k-th largest element? After partitioning, compare the pivot's position with `k` and **go into one side only**. The work shrinks like `n + n/2 + n/4 + ...`, so it is O(n) on average. In C++ this is `std::nth_element`.

### Common mistakes

**Always using the first or last element as the pivot.** On an array that is **already sorted** (very common in real life) each step rules out just one element: O(n²). The cure is a random pivot, or the median of the first, middle and last element.

**A great many equal elements.** With `a[r] < pivot`, everything equal to the pivot ends up on one side, and it is O(n²) again. The cure is partitioning into **three parts**: smaller, equal, larger.

**Recursion that goes too deep.** Recurse into the **smaller** half and handle the larger half with a loop, and the stack never exceeds O(log n).

## 3. Merge sort

### What it is

Two sorted piles of cards are easy to combine: compare the two top cards, take the smaller one, repeat. **Merge sort** is built on exactly this idea: split the array in two, sort each half (in the same way), then **merge**.

```diagram merge-step
1. Compare the first elements of both halves and take the smaller one.
2. The half it came from moves on by one cell, then compare again.
3. Every comparison puts one element into the result, so merging `n` elements takes O(n).
4. When one half is used up, copy the rest without comparing.
```

### How to use it

The STL has the merge step ready-made as `std::merge` and `std::inplace_merge`. Let us use it to see what merge sort does level by level, starting from pieces of length 1:

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a{5, 2, 8, 6, 1, 7, 3, 4};
    const int n = static_cast<int>(a.size());
    for (int len = 1; len < n; len *= 2) {  // every piece of length len is sorted
        for (int lo = 0; lo + len < n; lo += 2 * len) {
            auto from = a.begin() + lo;
            std::inplace_merge(from, from + len, a.begin() + std::min(lo + 2 * len, n));
        }
        for (int i = 0; i < n; ++i) std::cout << a[i] << ((i + 1) % (2 * len) == 0 ? " | " : " ");
        std::cout << "\n";
    }
}
```
```output
2 5 | 6 8 | 1 7 | 3 4 | 
2 5 6 8 | 1 3 4 7 | 
1 2 3 4 5 6 7 8 | 
```

Eight elements need exactly three levels, because 8 = 2 × 2 × 2.

### Under the hood

The array is always split evenly, so there are **always** log n levels with O(n) of merging each. The total is O(n log n) for any data, with no bad case. The price is O(n) memory for a temporary array.

### When to use it

- You need **stability**. `std::stable_sort` is usually a merge sort.
- Linked lists: merging only relinks pointers and needs no temporary array.
- Data that **does not fit into RAM**. For a 100 GB file on a machine with 4 GB: read blocks that fit into RAM, sort each one and write it to disk. Then merge all blocks at once, keeping only the beginning of each block in memory. This is called *external merge sort*.

### Common mistakes

**Taking from the right half when two elements are equal.** That reverses the original order and stability is lost. For equal elements always take the left one.

**Allocating a new temporary array in every call.** The result is right but it is slow, because it asks the heap millions of times. Create one temporary array and pass it down.

## 4. std::sort and its relatives

### What it is

At work you call a ready-made function. What matters is **not to do more than necessary**: if you only need the 3 smallest elements, there is no need to sort a million.

| What you need | What to use | Complexity |
|---|---|---|
| sort everything | `std::sort` | O(n log n) |
| sort everything, keep the order of equal elements | `std::stable_sort` | O(n log n) |
| the k smallest, in order | `std::partial_sort` | O(n log k) |
| the k-th element, the median | `std::nth_element` | O(n) on average |
| the top k of data that keeps arriving | a `priority_queue` holding k elements | O(n log k) |

### How to use it

```cpp run
#include <algorithm>
#include <iostream>
#include <numeric>
#include <string>
#include <vector>

int main() {
    const std::vector<int> a{7, 2, 9, 1, 5, 8, 3};

    auto b = a;
    // only sorts the 3 smallest
    std::partial_sort(b.begin(), b.begin() + 3, b.end());
    std::cout << b[0] << b[1] << b[2] << "\n";

    auto c = a;
    std::nth_element(c.begin(), c.begin() + 3, c.end());  // only cell 3 is final
    std::cout << "median " << c[3] << "\n";

    std::vector<std::string> name{"Chi", "An", "Binh"};
    std::vector<int> idx(name.size());
    std::iota(idx.begin(), idx.end(), 0);                      // 0 1 2
    std::sort(idx.begin(), idx.end(), [&](int x, int y) { return name[x] < name[y]; });
    // sorts the indexes, not the data
    for (int i : idx) std::cout << i << name[i] << " ";
    std::cout << "\n";
}
```
```output
123
median 5
1An 2Binh 0Chi 
```

The last one, **sorting indexes**, helps when each element is very large: only `int`s are moved around instead of a 1 KB object many times.

### Under the hood

`std::sort` is usually an **introsort**: it runs quicksort, switches to heapsort when the recursion gets unusually deep to avoid O(n²), and uses insertion sort for short pieces.

If the key is a **small integer** (scores from 0 to 100), there is a way without comparisons: *counting sort* counts how often each value occurs and writes them out again, O(n + k), where `k` is the number of possible values.

### Common mistakes

**A comparison function with `<=`.** This is UB and can read outside the array. See [comparison functions](#/en/l/iterators-algorithms).

**Using `nth_element` and assuming the front part is sorted.** It only promises that nothing on the left is larger and nothing on the right is smaller. Within each side the order is arbitrary.

## 5. Binary search

### What it is

In a **sorted** sequence, compare the value you are looking for with the element in the middle. Each comparison rules out one half. A million elements need only about 20 comparisons.

The version worth memorising is not "find x" but **"find the first position whose value is not less than x"**. It answers more questions: is x there, where is it, and where would x have to be inserted?

```diagram binary-search
1. Keep a range `[lo, hi)` that may still contain the answer. Compare the middle element with the target.
2. If the middle element is large enough, it may be the answer: set `hi = mid`, not `mid - 1`.
3. Stop when `lo == hi`. That is the first position whose value is not less than the target.
```

### How to use it

```cpp run
#include <iostream>
#include <vector>

// first position with a[i] >= x
int lowerBound(const std::vector<int>& a, int x) {
    int lo = 0, hi = static_cast<int>(a.size());
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        std::cout << "[" << lo << "," << hi << ") sees " << a[mid] << "; ";
        if (a[mid] < x) lo = mid + 1;  // too small: drop mid as well
        else hi = mid;  // may be the answer: keep mid
    }
    return lo;
}

int main() {
    std::vector<int> a{1, 3, 5, 7, 9, 11, 13};
    for (int x : {9, 4, 99}) {
        int p = lowerBound(a, x);
        std::cout << x << " -> " << p << "\n";
    }
}
```
```output
[0,7) sees 7; [4,7) sees 11; [4,5) sees 9; 9 -> 4
[0,7) sees 7; [0,3) sees 3; [2,3) sees 5; 4 -> 2
[0,7) sees 7; [4,7) sees 11; [6,7) sees 13; 99 -> 7
```

The number 4 is not in the array, but the result 2 tells you where it *would* be. 99 gives 7, the size of the array, which means that all elements are smaller. To find out whether x is there, also check `p < a.size() && a[p] == x`.

### Under the hood

**What is always true** during the loop: everything to the left of `lo` is less than `x`, and everything from `hi` on is not less than `x`. When `lo` meets `hi`, the border is the answer. If you can say this sentence, you have proved the code correct.

Binary search is not very friendly to the CPU: it jumps far through memory, and whether it goes left or right is almost random, so the CPU guesses wrong about half the time. For a few dozen elements a plain scan may be faster.

### When to use it

When the array is sorted and you **ask many times**. For a single question do not sort: sorting takes O(n log n) while a plain scan takes O(n). In real code use `std::lower_bound`.

**An array that is sorted but rotated** (`4 5 6 7 0 1 2`) can still be searched in O(log n). The trick: wherever you cut it, **at least one half is still in order**, and for that half you can tell for sure whether x is inside.

```cpp run
#include <iostream>
#include <vector>

int findRotated(const std::vector<int>& a, int x) {
    int lo = 0, hi = static_cast<int>(a.size()) - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] == x) return mid;
        if (a[lo] <= a[mid]) {  // the left half is in order
            if (a[lo] <= x && x < a[mid]) hi = mid - 1;
            else lo = mid + 1;
        } else {  // the right half is in order
            if (a[mid] < x && x <= a[hi]) lo = mid + 1;
            else hi = mid - 1;
        }
    }
    return -1;
}

int main() { std::cout << findRotated({4, 5, 6, 7, 0, 1, 2}, 0) << " " << findRotated({4, 5, 6, 7, 0, 1, 2}, 3) << "\n"; }
```
```output
4 -1
```

### Common mistakes

**Overflow when computing the middle.** `(lo + hi) / 2` overflows `int` when the sum exceeds 2,147,483,647. Write `lo + (hi - lo) / 2`, or C++20's `std::midpoint`.

**An endless loop.** It comes from mixing two styles of boundaries. If you write `lo = mid` while `mid` is rounded **down**, then for `hi = lo + 1` you get `mid == lo` and the range stops shrinking. The rule to check: **every branch must shrink the range by at least 1**. Try it in your head with a range of exactly two elements.

**The array is not sorted, or sorted by another key.** There is no warning, just a meaningless result.

## 6. Binary search on the answer

### What it is

Some problems have no array to search in, but the **answer** is a number, and the replies to "is it possible?" follow a pattern:

```text
x:    10   11   12   13   14   15   16   17
      no   no   no   no   no   yes  yes  yes
```

If 15 works, then 16 and 17 certainly work too. So do a binary search for the first `yes`, just as in a sorted array.

### How to use it

The task: packages must be shipped **in the given order** within at most `days` days, one trip per day. How much must the smallest possible ship be able to carry?

```cpp run
#include <iostream>
#include <numeric>
#include <vector>

// is a ship of size cap enough?
bool enough(const std::vector<int>& w, int days, int cap) {
    int used = 1, load = 0;
    for (int x : w) {
        if (x > cap) return false;
        // full: leave it for the next day
        if (load + x > cap) { ++used; load = 0; }
        load += x;
    }
    return used <= days;
}

int smallestShip(const std::vector<int>& w, int days) {
    // hi certainly works
    int lo = 1, hi = std::accumulate(w.begin(), w.end(), 0);
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (enough(w, days, mid)) hi = mid;  // works: try a smaller one
        else lo = mid + 1;
    }
    return lo;
}

int main() { std::cout << smallestShip({1, 2, 3, 4, 5, 6, 7, 8, 9, 10}, 5) << "\n"; }
```
```output
15
```

A hard optimisation problem ("what is the smallest?") has turned into a much easier one: "is this size enough?". Each check is O(n), and only about log many checks are needed.

### When to use it

The task asks for "the smallest that works" or "the largest that still works", and you can check one particular value quickly. Examples: the lowest speed that still arrives on time, the largest distance between points, an integer square root.

### Common mistakes

**Not checking that it is monotonic.** If the replies are `no yes no yes`, halving makes no sense.

**Looking for the *largest* value and forgetting to round up.** In that case the "works" branch is `lo = mid`, so you have to write `mid = hi - (hi - lo) / 2`, otherwise you get the endless loop described above.

## 7. Putting it together

| Algorithm | Average | Worst | Memory | Stable | Remember |
|---|---|---|---|---|---|
| Bubble | O(n²) | O(n²) | O(1) | yes | only for teaching |
| Insertion | O(n²) | O(n²) | O(1) | yes | very fast for small n or almost sorted data |
| Selection | O(n²) | O(n²) | O(1) | no | the fewest swaps |
| Merge | O(n log n) | O(n log n) | O(n) | yes | linked lists, data on disk |
| Quick | O(n log n) | O(n²) | O(log n) | no | fastest in practice |
| Heap | O(n log n) | O(n log n) | O(1) | no | no bad case, poor use of the cache |
| Counting | O(n + k) | O(n + k) | O(n + k) | yes | integers in a small range |

**Sort once, ask many times.** This is the most common way to combine sorting with binary search:

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> age{31, 22, 45, 28, 22, 60, 35};
    std::sort(age.begin(), age.end());                       // once, O(n log n)

    auto between = [&](int lo, int hi) {  // O(log n) per question
        auto from = std::lower_bound(age.begin(), age.end(), lo);
        auto to = std::upper_bound(age.begin(), age.end(), hi);
        return to - from;
    };
    std::cout << between(20, 30) << " " << between(40, 100) << " " << between(50, 55) << "\n";
}
```
```output
3 2 0
```

Two binary searches enclose the stretch to be counted. The distance between them is the answer, without going through each person.

**How do you choose in a real system?** The default is `std::sort`. Change it only for a clear reason: you need stability, you only need the top k, the key is a small number and there is a lot of data, or the data does not fit into RAM. Then measure to be sure that the change helped.

## 8. Interview questions

### [ss-binary] [fresher] How does binary search work, and what does it require?
@short
The sequence must be sorted, with constant-time access to any element. Each step compares the middle element with the target and discards half, so it takes O(log n). For a million elements that is only about 20 comparisons.
@detail
The real requirement is broader than "sorted": you only need a property that **switches from false to true exactly once** as you go from left to right.

In C++ use `std::lower_bound`. `std::binary_search` only tells you whether the value is there.
@follow Should you sort an array just to binary search it once? :: No. Sorting costs O(n log n), while a plain scan is O(n). It pays off only when you search many times.
@trap Forgetting to say that the sequence must be sorted.
@key
- sorted, with random access
- each step discards half
- O(log n)

### [ss-stable] [fresher] What is a stable sort, and when do you need one?
@short
A stable sort keeps elements with equal keys in their original order. You need it when you sort several times by different criteria, for example by name and then by department, and you still want names in order within each department. std::sort is not guaranteed to be stable; std::stable_sort is.
@detail
Merge sort and insertion sort are stable. Quicksort, heapsort and selection sort are not.

For plain `int`s nobody can tell the difference. Stability matters only when elements carry other data.
@follow How do you make an unstable algorithm stable? :: Add the original index to the key and use it to break ties. That costs O(n) extra memory.
@trap Saying `std::sort` is stable because "it worked when I tried". On small arrays it usually uses insertion sort, so it looks stable.
@key
- equal keys keep their order
- example: sorting by several criteria
- std::stable_sort; std::sort is not stable

### [ss-quick-merge] [junior] Compare quicksort and merge sort.
@short
Both are divide and conquer and O(n log n) on average. Quicksort does its work in the partition step, runs in place and suits the cache, but its worst case is quadratic and it is not stable. Merge sort does its work in the merge step, is always O(n log n) and stable, but needs O(n) extra memory.
@detail
Choose merge sort when you need stability, when sorting a linked list (merging only relinks pointers), or when the data does not fit in RAM.

Choose quicksort when the data is in RAM and you want the best average speed.
@follow How do you sort a 100 GB file with 4 GB of RAM? :: External merge sort: read chunks that fit in RAM, sort each and write it to disk, then merge k chunks at once using a min-heap.
@trap Saying quicksort is always better because it is called "quick".
@key
- partition versus merge
- worst case O(n²) versus O(n log n)
- in place versus O(n) memory
- merge is stable, quick is not

### [ss-worst] [junior] When does quicksort become O(n²), and how do you avoid it?
@short
When the pivot is always the smallest or largest element, so each step removes only one element. For example, picking the first element as the pivot on a sorted array. I avoid it with a random pivot or the median of three, and a three-way partition when there are many equal values.
@detail
The thorough solution is introsort: track the recursion depth and switch to heapsort when it exceeds about 2·log₂(n). That is what `std::sort` does.
@follow With a random pivot, is the worst case still O(n²)? :: In theory yes, but the probability is tiny, and nobody can prepare a bad input for you in advance.
@trap Only saying "a reversed array" without explaining the role of the pivot.
@key
- the pivot is always the smallest or largest
- example: sorted array with the first element as pivot
- random pivot, median of three, introsort

### [ss-kth] [middle] How do you find the k-th largest element of an unsorted array?
@short
There are three ways. Sorting everything is O(n log n). Keeping a min-heap of k elements is O(n log k), which suits a data stream. The fastest on average is quickselect: partition like quicksort but continue only into the side that contains position k, which is O(n) on average and quadratic at worst. In C++ that is std::nth_element.
@detail
Why it is O(n): n + n/2 + n/4 + … < 2n.

With the heap: push each element, and when there are more than k, pop the smallest. At the end the top of the heap is the k-th largest.
@follow Why a min-heap rather than a max-heap for the k largest? :: Because you need to discard the **smallest** of the k candidates quickly, so it has to be on top.
@trap Only offering the full sort.
@key
- sorting: O(n log n)
- heap of size k: O(n log k)
- quickselect: O(n) on average, nth_element

### [ss-rotated] [middle] How do you search in a sorted array that has been rotated?
@short
Binary search still works. At every step at least one half is still sorted. I compare a[lo] with a[mid] to see which half, then check whether the target falls inside it. If it does I go there, otherwise I take the other half. It is still O(log n).
@detail
Example `4 5 6 7 0 1 2`: `a[lo] = 4 <= a[mid] = 7`, so the left half is sorted. The target 0 is not in [4, 7], so go right.

With duplicates and `a[lo] == a[mid] == a[hi]`, you cannot tell which half is sorted. You can only shrink one step at a time, O(n) in the worst case.
@follow How do you find the rotation point? :: Find the smallest element: compare `a[mid]` with `a[hi]`. If it is larger, the smallest is on the right; otherwise it is on the left, including mid.
@trap Finding the rotation point with an O(n) scan before doing the binary search.
@key
- one half is always sorted
- identify that half and check the range
- O(log n), or O(n) worst case with duplicates

### [ss-answer] [senior] What is binary search on the answer? Give an example.
@short
You binary search over the range of possible answers instead of over an array, when the answer is monotonic: if x works, everything larger works too. For example, find the smallest ship capacity that delivers all packages within D days: for each capacity, check greedily in linear time, and binary search for the smallest capacity that works.
@detail
Three steps:

1. Find the range of answers: from the heaviest package to the total weight.
2. Write a function `feasible(x)` that says whether it can be done.
3. Find the smallest x that gives true, just like `lower_bound`.

In total: O(n log(value range)).
@follow How do you compute the integer square root of n this way? :: Find the largest x with `x * x <= n`. Write it as `x <= n / x` to avoid overflow.
@trap Using it without checking that the condition is monotonic.
@key
- search over the range of answers
- needs monotonicity
- a feasible check
- gives an example

### [ss-choose] [senior] How do you choose a sorting algorithm in a real system?
@short
My default is std::sort. Then I look at the constraints: stable_sort if I need stability, partial_sort or a heap if I only need the top k, radix sort if the keys are small integers and n is huge, external merge sort if the data does not fit in RAM, and a parallel version if there are many cores. The final decision comes from measuring.
@detail
Questions to ask yourself:

- Large objects? Sort an array of indexes or pointers instead of moving the objects.
- Nearly sorted data? Insertion sort or timsort takes advantage of that.
- Do you need to sort at all? Sometimes keeping a sorted structure, or a hash table, is enough.
@follow How would you sort millions of 1 KB structs by an int field? :: Build an array of {key, index} pairs, sort that, then access through the indexes or permute once. This avoids copying 1 KB many times.
@trap Writing your own quicksort for production code.
@key
- std::sort by default
- consider stability, top k, key type, memory
- sort indexes when objects are large
- measure before deciding

## 9. Before you walk into the interview

**Five things to remember**

1. The half-open binary search template `[lo, hi)`: `lo = mid + 1` or `hi = mid`.
2. `mid = lo + (hi - lo) / 2`.
3. Quicksort is O(n²) at worst because of the pivot; merge sort is always O(n log n) but needs O(n) memory.
4. `std::sort` is not stable.
5. For the top k, think of a heap or `nth_element`.

**Useful phrases**

| Term | How to use it |
|---|---|
| binary search | Since it is sorted, I can use binary search. |
| pivot | I pick a random pivot. |
| to partition | We partition the array around the pivot. |
| divide and conquer | Merge sort is a divide-and-conquer algorithm. |
| monotonic | The condition is monotonic, so binary search works. |

**Further reading:** [std::sort](https://en.cppreference.com/w/cpp/algorithm/sort) · [std::nth_element](https://en.cppreference.com/w/cpp/algorithm/nth_element) · [std::lower_bound](https://en.cppreference.com/w/cpp/algorithm/lower_bound)
