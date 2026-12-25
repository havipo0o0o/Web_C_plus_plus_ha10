# Arrays, two pointers, sliding window
@hook Most array and string questions have an obvious O(n²) answer and an O(n) one built on a few familiar patterns. This lesson helps you recognize which pattern applies.

## 1. Definition and how it works

- **Two pointers**: two indexes moving over one sequence, where each step rules out a part that cannot contain the answer.
- **Sliding window**: two indexes `l` and `r` enclose a contiguous range. `r` extends it, and `l` shrinks it when the range breaks the condition.
- **Prefix sum**: precompute the sums from the start, so the sum of any range is one subtraction.

"Pointer" here just means an index, not a C++ pointer.

```diagram sliding-window
1. Find the longest stretch with no repeated letter. `r` moves right and the window grows.
2. A second `b` appears: the window breaks the condition.
3. Move `l` past the old `b`. The window is valid again.
4. Continue to the end. Each index moves at most n steps, so the total is O(n).
```

### Under the hood: why these patterns are fast

There are two reasons. In terms of the algorithm, the number of steps drops from n² to n because neither index ever goes back. In terms of the CPU, the data is read **sequentially**, which makes the most of cache lines and prefetching.

### Why two pointers from both ends are correct

The array is sorted and you want two numbers that add up to `t`. If `a[l] + a[r] < t`, then `a[l]` plus **any** remaining element is less than `t`, because `a[r]` is the largest. So you can drop `a[l]` for good without losing an answer. Interviewers very often ask for this argument.

```cpp good run
#include <iostream>
#include <vector>

bool hasPair(const std::vector<int>& a, int t) {   // a is sorted ascending
    int l = 0, r = static_cast<int>(a.size()) - 1;
    while (l < r) {
        int s = a[l] + a[r];
        if (s == t) return true;
        if (s < t) ++l;
        else --r;
    }
    return false;
}

int main() { std::cout << hasPair({1, 3, 4, 8, 11}, 12) << hasPair({1, 3, 4, 8}, 100) << "\n"; }
```
```output
10
```

## 2. Usage and pitfalls

Quick recognition:

| Sign in the problem | Pattern to try |
|---|---|
| sorted array, find a pair or a triple | two pointers from both ends |
| "longest/shortest contiguous subarray such that..." | sliding window |
| "range sum", many queries, or negative numbers | prefix sums, possibly with a hash table |
| modify in place, O(1) memory | a read pointer and a write pointer |
| count occurrences, find duplicates | a hash table, or a 256-slot counting array for characters |

The sliding window template:

```cpp good run
#include <algorithm>
#include <iostream>
#include <string>

// Longest stretch with at most k 'x'
int longest(const std::string& s, int k) {
    int best = 0, bad = 0;
    for (int l = 0, r = 0; r < static_cast<int>(s.size()); ++r) {
        if (s[r] == 'x') ++bad;              // 1. take in s[r]
        while (bad > k)                      // 2. shrink until valid
            if (s[l++] == 'x') --bad;
        best = std::max(best, r - l + 1);    // 3. record
    }
    return best;
}

int main() { std::cout << longest("aaxaxaaa", 1) << "\n"; }
```
```output
5
```

### Mistake 1: `size()` is unsigned

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::cout << (v.size() - 1 > 1000) << "\n";    // 0 - 1 wraps around
}
```
```output
1
```

`for (int i = 0; i < v.size() - 1; ++i)` reads out of bounds when the vector is empty. Convert to `int` first (`static_cast<int>(v.size())`, or C++20's `std::ssize(v)`), or write `i + 1 < v.size()`.

### Mistake 2: overflow when adding

`a[l] + a[r]`, or the sum of the whole array, can exceed an `int`. Signed overflow is UB. Use `long long`.

### Mistake 3: a sliding window with negative numbers

Finding a range with sum ≥ t by sliding a window works only when every number is **non-negative**, because then extending never lowers the sum. With negative numbers, switch to prefix sums.

### Mistake 4: forgetting the edge cases

Always run these in your head: an empty array, one element, all elements equal, and an answer at the very start or end.

## 3. Comparison

| | Two pointers | Sliding window | Prefix sums | Hash table |
|---|---|---|---|---|
| Time | O(n), plus O(n log n) if you must sort | O(n) | O(n) setup, O(1) per query | O(n) average |
| Extra memory | O(1) | O(1) or by alphabet size | O(n) | O(n) |
| Requires | order or monotonicity | a contiguous range, monotonicity | an operation with an inverse | hashable keys |
| Keeps original indexes | lost if you must sort | yes | yes | yes |

**How to choose:** ask "is it a contiguous range?" first. If so, a window or prefix sums. If not, sort and use two pointers, or use a hash table.

## 4. Interview questions

### [tp-what] [fresher] What is the two-pointer technique? Give an example.
@short
It uses two indexes moving over one sequence, so you avoid checking every pair. For example, to check a palindrome, one index starts at the front and one at the back; you compare and move toward the middle. Each element is looked at once, so it is linear time and constant space.
@detail
Three common forms:

- **Opposite ends**: both move toward the middle, as in palindromes or finding a pair in a sorted array.
- **Same direction**: one reads and one writes, as in removing duplicates in place.
- **Fast and slow**: find the middle or a cycle in a linked list.
@follow How would you check a palindrome ignoring case and punctuation? :: Let each pointer skip characters that are not letters or digits, using `std::isalnum`, then compare `std::tolower`. Remember to cast to `unsigned char` before calling them.
@trap Building a reversed copy and comparing, without mentioning that it takes O(n) memory.
@key
- two indexes over one sequence
- O(n) instead of O(n²)
- O(1) memory
- gives an example

### [tp-inplace] [fresher] How do you reverse an array in place?
@short
Swap the first element with the last, then move both indexes toward the middle and stop when they meet. That takes n over 2 swaps, so linear time and constant space. In real code I would use std::reverse.
@detail
```cpp good
void reverseArray(int* a, int n) {
    for (int l = 0, r = n - 1; l < r; ++l, --r) {
        int t = a[l];
        a[l] = a[r];
        a[r] = t;
    }
}
```

The condition `l < r` also covers n = 0, n = 1 and odd n.
@follow How do you rotate an array right by k positions with O(1) memory? :: Reverse the whole array, then the first k elements, then the rest. Remember to take k %= n first.
@trap Looping over all n instead of n/2: the array is reversed twice and ends up unchanged.
@key
- swap both ends and move inward
- stop when l >= r
- O(n) time, O(1) space

### [tp-window] [junior] When do you use a sliding window, and why is it still O(n) with a while loop inside?
@short
I use it to find the longest or shortest contiguous range that satisfies a condition. The right pointer extends the window, and the left pointer shrinks it when the condition breaks. The left pointer only increases, at most n times over the whole run, so there are at most 2n steps in total.
@detail
It works when the condition is **monotonic**: once the window breaks it, extending further keeps breaking it, and only shrinking helps.

"No repeated characters", "at most k distinct characters" and "sum ≤ t with non-negative numbers" are all monotonic.
@follow What if the window has a fixed length k? :: That is easier: add the new element and drop the one k positions back. A moving average is an example.
@trap Answering O(n²) because there are two loops.
@key
- contiguous range
- r extends, l shrinks
- l only increases, so O(n) in total

### [tp-prefix] [junior] What problem do prefix sums solve?
@short
You precompute the sum of the first i elements, so the sum of any range is the difference of two values. Setup takes linear time, and then each query is constant time. It is ideal when there are many range-sum queries on an array that does not change.
@detail
Use `p[0] = 0` and `p[i+1] = p[i] + a[i]`. The sum of `a[l..r]` is `p[r+1] - p[l]`.

It extends to two dimensions: the sum of a rectangle needs four values.
@follow How do you count subarrays whose sum is k when there are negative numbers? :: Make one pass, keeping the current prefix sum `s` and a hash table counting the sums seen so far. At each step add how many times `s - k` has appeared. O(n).
@trap Forgetting `p[0] = 0`, which breaks ranges that start at 0.
@key
- p[i] is the sum of the first i elements
- a range sum is the difference of two values
- O(n) setup, O(1) per query

### [tp-sorted-pair] [middle] Find a pair with a given sum in a sorted array, and prove your approach is right.
@short
I put a pointer at each end. If the sum is too small, I move the left one up; if it is too large, I move the right one down. It is correct because when the sum is too small, the left element was already paired with the largest one left and still fell short, so it cannot be part of any other pair. Each step removes one element, so it is linear.
@detail
This is an **invariant** argument: if an answer exists, it is always inside the current `[l, r]`.

If the array is not sorted: use a hash table with O(n) memory, or sort first in O(n log n) and lose the original indexes.
@follow How do you extend it to three numbers that sum to 0? :: Sort, fix the first element, and use two pointers on the rest: O(n²). Skip equal values to avoid duplicate triples.
@trap Writing correct code but not being able to explain why nothing is missed.
@key
- two pointers from both ends
- each step safely rules out one element
- O(n) time, O(1) memory

### [tp-dutch] [middle] How do you sort an array of only 0s, 1s and 2s in one pass?
@short
With three pointers, known as the Dutch national flag problem. low is where the next 0 goes, high is where the next 2 goes, and mid scans. On a 0, swap with low; on a 2, swap with high; on a 1, just move on. One pass, linear time, constant space.
@detail
The easy detail to get wrong: after swapping with `high`, do **not** advance `mid`, because the element you got has not been examined. After swapping with `low`, advance both, because the element you got is certainly a 1 or the same element.

This is also quicksort's three-way partition for many equal keys.
@follow Is there a simpler way? :: Count the 0s, 1s and 2s and write them back. Two passes, still O(n). But it does not work when the elements are objects that carry other data.
@trap Advancing `mid` after swapping with `high`.
@key
- three regions: 0, 1, 2
- do not advance mid after swapping with high
- one pass, O(n) time, O(1) memory

### [tp-kadane-window] [senior] Find the shortest subarray with sum at least K when there are negative numbers.
@short
A plain sliding window fails, because with negative numbers the sum is not monotonic. I use prefix sums and a deque of indexes whose prefix sums are increasing. At each position, I pop from the front the indexes that already give a sum of at least K, and from the back those with a sum greater than or equal to the current one. Each index enters and leaves once, so it is linear.
@detail
Two observations make it work:

1. If `p[j] - p[i] >= K`, then `i` already has its best answer and can be dropped.
2. If `i < j` and `p[i] >= p[j]`, then `i` is useless: `j` is both closer and gives a larger sum.

This structure is a **monotonic deque**, also used for "the maximum of every window of length k".
@follow What if every number is positive? :: A plain sliding window is enough, with O(n) time and O(1) memory.
@trap Using a sliding window without asking whether there can be negative numbers.
@key
- negative numbers break monotonicity
- prefix sums with a monotonic deque
- each index enters and leaves once, O(n)

### [tp-approach] [senior] How do you approach an unfamiliar array problem in an interview?
@short
First I clarify the problem: the size, whether there are negative numbers or duplicates, whether it is sorted, whether I may modify the array. Then I state the naive solution and its complexity, look for repeated work, and propose a pattern that fits. I trace a small example by hand before coding, and check the edge cases afterwards.
@detail
Interviewers grade your **reasoning** more than the result. Say out loud what you are weighing.

Each clarifying question should lead to a decision: "sorted" suggests two pointers, "n ≤ 20" suggests trying every subset, "many queries" suggests precomputing.
@follow What if you are completely stuck? :: Say where you are stuck, solve a smaller or simpler version, and try a few examples to find a pattern. A long silence is the worst option.
@trap Jumping into code before understanding the problem.
@key
- clarify the problem
- naive solution first, then improve
- trace an example, check edge cases

## 5. Before you walk into the interview

**Five things to remember**

1. "Contiguous subarray" suggests a sliding window or prefix sums.
2. "Sorted" suggests two pointers or binary search.
3. With negative numbers, a sum-based sliding window no longer works.
4. Watch out for `v.size() - 1` when the vector is empty.
5. Always explain **why no answer is missed**.

**Useful phrases**

| Term | How to use it |
|---|---|
| two pointers | I will use two pointers, one from each end. |
| sliding window | A sliding window keeps the longest valid range. |
| subarray | A subarray is contiguous. |
| in place | We can do it in place with constant extra space. |
| edge case | Let me check the edge cases. |

**Further reading:** [std::reverse](https://en.cppreference.com/w/cpp/algorithm/reverse) · [std::partial_sum](https://en.cppreference.com/w/cpp/algorithm/partial_sum) · [std::ssize](https://en.cppreference.com/w/cpp/iterator/size)
