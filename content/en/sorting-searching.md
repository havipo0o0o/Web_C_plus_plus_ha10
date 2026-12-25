# Sorting and searching
@hook You rarely write a sort at work, but you are often asked to write quicksort, merge sort or binary search on a whiteboard. They test whether you reason carefully about boundaries and recursion.

## 1. Definition and how it works

- **Stable sort**: two equal elements keep their original order.
- **In place**: uses very little extra memory.
- **Binary search**: on a sorted sequence, each comparison rules out half.

### Quicksort

```diagram partition
1. Pick one element as the **pivot**.
2. **Partition**: move smaller elements to the left and the rest to the right. The pivot lands in its final position.
3. Repeat on each side. No merge step is needed.
```

With even splits there are log n levels, O(n log n) in total. With completely uneven splits there are n levels, O(n²) in total. That happens when you always pick the first element as the pivot on a sorted array.

### Merge sort

Split in half, sort each half, then **merge** the two sorted halves in O(n). The split is always even, so it is always O(n log n), at the price of O(n) temporary memory.

### Binary search

```diagram binary-search
1. Keep a range `[lo, hi)` that may still contain the answer. Compare the middle element with the target.
2. If the middle element is large enough, it may be the answer: set `hi = mid`, not `mid - 1`.
3. Stop when `lo == hi`. That is the first position whose value is not less than the target.
```

### Under the hood: what the CPU sees

- Quicksort scans sequentially from both sides, which suits the cache. That is why it usually beats heapsort even though both are O(n log n).
- Binary search jumps far in memory, and whether it goes left or right is close to random, so the CPU mispredicts about half the time. On small arrays a linear scan can be faster.

## 2. Usage and pitfalls

A binary search template worth memorizing, using the half-open range `[lo, hi)`:

```cpp good run
#include <iostream>
#include <vector>

// First index with a[i] >= x
int lowerBound(const std::vector<int>& a, int x) {
    int lo = 0, hi = static_cast<int>(a.size());
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] < x) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}

int main() {
    std::vector<int> a{1, 3, 5, 7, 9, 11, 13};
    std::cout << lowerBound(a, 9) << " " << lowerBound(a, 4) << " " << lowerBound(a, 99) << "\n";
}
```
```output
4 2 7
```

### Mistake 1: overflow when computing the middle

`(lo + hi) / 2` overflows an `int` when the sum exceeds 2,147,483,647. Write `lo + (hi - lo) / 2`, or use C++20's `std::midpoint`.

### Mistake 2: an infinite loop

This comes from mixing two boundary styles. If you write `lo = mid` while `mid` rounds down, then with `hi = lo + 1` you get `mid == lo` and the range never shrinks.

A rule to check: **every branch must shrink the range by at least 1**.

### Mistake 3: quicksort on bad data

- The pivot is always the first element and the array is sorted: O(n²), with recursion n levels deep that may overflow the stack.
- Very many equal elements: a simple two-way partition also becomes O(n²). Use a **three-way** partition.

To prevent it: pick a random pivot or the median of three, and recurse into the smaller half first.

### Mistake 4: binary search on unsorted data

The result is meaningless and nothing warns you. The sequence must be sorted with the **same** comparison used for searching.

### A stronger pattern: binary search on the answer

When a problem asks for "the smallest value that works", and if x works then everything larger than x works too, binary search on x itself. You do not need an array at all.

```cpp good run
#include <iostream>

// Largest integer x with x * x <= n
int isqrt(int n) {
    int lo = 0, hi = n;                       // the answer is in [lo, hi]
    while (lo < hi) {
        int mid = hi - (hi - lo) / 2;         // round up because of lo = mid
        if (mid <= n / mid) lo = mid;
        else hi = mid - 1;
    }
    return lo;
}

int main() { std::cout << isqrt(17) << " " << isqrt(2147483647) << " " << isqrt(0) << "\n"; }
```
```output
4 46340 0
```

## 3. Comparison

| Algorithm | Average | Worst | Memory | Stable | Remember |
|---|---|---|---|---|---|
| Bubble | O(n²) | O(n²) | O(1) | yes | for teaching only |
| Insertion | O(n²) | O(n²) | O(1) | yes | very fast for small or nearly sorted input |
| Selection | O(n²) | O(n²) | O(1) | no | fewest swaps |
| Merge | O(n log n) | O(n log n) | O(n) | yes | suits linked lists and data on disk |
| Quick | O(n log n) | O(n²) | O(log n) | no | fastest in practice |
| Heap | O(n log n) | O(n log n) | O(1) | no | guaranteed worst case, poor for the cache |
| Counting | O(n + k) | O(n + k) | O(n + k) | yes | integers in a small range |

| What you need | What to use |
|---|---|
| sort everything | `std::sort` |
| keep the order of equal elements | `std::stable_sort` |
| the k smallest, in order | `std::partial_sort` |
| the k-th element, the median | `std::nth_element` |
| top k of a stream | a `priority_queue` of size k |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
