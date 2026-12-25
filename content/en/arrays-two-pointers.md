# Arrays, two pointers, sliding window
@hook Most array and string questions in interviews have an obvious O(n²) solution and an O(n) solution that uses one of a few well-known patterns. This lesson helps you see which one.

## Overview

The task: "find two numbers in the array whose sum is 11". The way everybody thinks of first is to try every pair: two loops, O(n²). With 100,000 numbers that makes 5 billion pairs and takes many seconds.

The point is that trying most of these pairs is **a waste of time**. All patterns in this lesson rest on one idea: find a reason to *skip possibilities in bulk* while being certain that no answer is missed.

There are four patterns, and they solve most of the array and string questions in interviews:

```map
Two pointers from both ends :: Sorted array, find a pair. Or compare front and back.
A read and a write pointer :: Change an array in place without a second one.
Sliding window :: Find the longest or shortest contiguous stretch.
Prefix sums :: The sum of any stretch is a single subtraction.
```

The word "pointer" here just means an **index** (a position in the array), not a C++ pointer.

## 1. Two pointers from both ends

### What it is

Put one index at the front and one at the back and let them move towards each other. Every step rules out **one element** that cannot be part of the answer.

```diagram two-pointers
1. The array is sorted. Smallest plus largest is 12, too much. 11 would be too much with anybody, so drop it.
2. 1 plus 8 is 9, too little. 1 was paired with the largest number left and it is still too little, so drop it.
3. 3 plus 8 is 11. Found after three steps.
```

### How to use it

Print every step to see the two indexes move:

```cpp run
#include <iostream>
#include <vector>

bool hasPair(const std::vector<int>& a, int t) {     // a is sorted ascending
    int l = 0, r = static_cast<int>(a.size()) - 1;
    while (l < r) {
        int s = a[l] + a[r];
        std::cout << a[l] << "+" << a[r] << "=" << s << " ";
        if (s == t) return true;
        if (s < t) ++l;  // too little: drop the smallest
        else --r;                                    // too much: drop the largest
    }
    return false;
}

int main() {
    std::cout << (hasPair({1, 3, 4, 8, 11}, 11) ? "yes" : "no") << "\n";
    std::cout << (hasPair({1, 3, 4, 8}, 100) ? "yes" : "no") << "\n";
}
```
```output
1+11=12 1+8=9 3+8=11 yes
1+8=9 3+8=11 4+8=12 no
```

In each round either `l` goes up or `r` goes down, so there are at most `n` rounds: O(n) time and O(1) memory.

### Under the hood

**Why is nothing missed?** Interviewers love this question. The argument: when `a[l] + a[r] < t`, `a[r]` is the **largest** number left. If `a[l]` is too little even with the largest one, it is too little with anybody. So `a[l]` cannot belong to any answer and it is safe to drop it. The other case works the same way in reverse.

**Why does the CPU like it too?** Both indexes walk sequentially through contiguous memory, so the [cache](#/en/l/cpu-cache) can load the data ahead of time.

### When to use it

- A **sorted** array and a pair or a triple to find. For triples with sum 0, fix one number and use two pointers for the rest, O(n²).
- Comparing front and back: palindromes, strings that read the same in both directions.
- Swapping front and back: reversing an array in place.

Reversing also gives a neat trick: **rotating** an array to the right by `k` positions takes just three reversals and no extra array.

```cpp run
#include <algorithm>
#include <cctype>
#include <iostream>
#include <string_view>
#include <vector>

bool isPalindrome(std::string_view s) {  // only looks at letters and digits
    auto ch = [&](int i) { return static_cast<unsigned char>(s[i]); };
    int l = 0, r = static_cast<int>(s.size()) - 1;
    while (l < r) {
        if (!std::isalnum(ch(l))) ++l;
        else if (!std::isalnum(ch(r))) --r;
        else if (std::tolower(ch(l++)) != std::tolower(ch(r--))) return false;
    }
    return true;
}

int main() {
    std::cout << isPalindrome("Was it a car or a cat I saw?") << isPalindrome("hello") << "\n";

    std::vector<int> v{1, 2, 3, 4, 5};
    int k = 2;
    std::reverse(v.begin(), v.end());                // 5 4 3 2 1
    std::reverse(v.begin(), v.begin() + k);          // 4 5 | 3 2 1
    std::reverse(v.begin() + k, v.end());            // 4 5 | 1 2 3
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
10
4 5 1 2 3 
```

### Common mistakes

**The array is not sorted.** The argument for dropping `a[l]` rests entirely on the order. If the array is not sorted, sort it first (O(n log n), and the original positions are lost) or use a hash table.

**`size() - 1` with an empty array.** `size()` is **unsigned**, so 0 minus 1 is not -1. It wraps around to a huge number:

```cpp bad run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::cout << (v.size() - 1 > 1000) << "\n";
}
```
```output
1
```

That is why `for (int i = 0; i < v.size() - 1; ++i)` reads out of bounds for an empty array. Convert to `int` first as in `hasPair`, use C++20's `std::ssize(v)`, or write `i + 1 < v.size()`.

**Overflow when adding.** `a[l] + a[r]` can exceed `int`, and signed overflow is UB. Use `long long`.

## 2. A read and a write pointer

### What it is

Both indexes go from left to right, but at different speeds:

- The **reader** looks at every element.
- The **writer** stands where the next element to keep will go. Everything to its left is finished.

For example "move all zeros to the end and keep the order of the other numbers":

```diagram read-write
1. The reader meets a 0 and skips it. The writer stays at the first cell.
2. It meets 5: copy it to the writer's cell, then both move on.
3. The same for 7 and then 9. To the left of the writer, everything is always finished.
4. The whole array has been read. The cells from the writer on are filled with 0.
```

### How to use it

```cpp run
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <vector>

void zerosToEnd(std::vector<int>& a) {
    std::size_t w = 0;                               // the next place to write
    for (std::size_t r = 0; r < a.size(); ++r)
        if (a[r] != 0) a[w++] = a[r];
    std::fill(a.begin() + w, a.end(), 0);            // fill the tail
}

int main() {
    std::vector<int> v{0, 5, 0, 7, 9, 0};
    zerosToEnd(v);
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
5 7 9 0 0 0 
```

The writer never overtakes the reader, so nothing is overwritten before it has been read.

### When to use it

When the task says "in place" or "O(1) memory": filtering elements, removing duplicates from a sorted array, compressing a string. `std::remove` and `std::unique` in the STL work exactly like this.

**Extended to three regions.** An array contains only 0, 1 and 2, and you should sort it in one pass. Use three indexes `low`, `mid` and `high`, and always keep this true:

| Range | What it contains |
|---|---|
| `[0, low)` | only 0s |
| `[low, mid)` | only 1s |
| `[mid, high)` | not looked at yet |
| `[high, n)` | only 2s |

Each step looks at `a[mid]`: swap a 0 into the first region, swap a 2 into the last region, and for a 1 just move on. The "not looked at yet" region shrinks until it is gone. Try writing it yourself in the coding practice at the end of this page.

### Common mistakes

**Forgetting the tail.** After the loop, the cells behind the writer still hold old values. Fill them, or cut them off with `resize`.

**In the three-region problem, swapping with the last region and then advancing `mid`.** The element that was swapped in has **not been looked at yet**, so `mid` must stay where it is.

## 3. Sliding window

### What it is

A **window** is a contiguous stretch from `l` to `r`. Instead of computing every stretch from scratch, slide it: add an element on the right, drop elements on the left, and update only what has changed.

```diagram sliding-window
1. Find the longest stretch with no repeated letter. `r` moves right and the window grows.
2. A second `b` appears: the window breaks the condition.
3. Move `l` past the old `b`. The window is valid again.
4. Continue to the end. Each index moves at most n steps, so the total is O(n).
```

### How to use it

**Type 1: fixed length.** The easiest one. For the largest sum over `k` days in a row, each step adds the new day and subtracts the day that has just left the window.

**Type 2: variable length.** `r` always moves on, while `l` only moves when the condition is broken. This frame with three steps works for a great many problems:

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

int bestSumOf(const std::vector<int>& a, int k) {    // k days in a row
    int sum = 0, best = 0;
    for (int r = 0; r < static_cast<int>(a.size()); ++r) {
        sum += a[r];
        if (r >= k) sum -= a[r - k];                 // drop the oldest day
        if (r >= k - 1) best = std::max(best, sum);
    }
    return best;
}

// longest stretch with at most k letters x
int longest(const std::string& s, int k) {
    int best = 0, bad = 0;
    for (int l = 0, r = 0; r < static_cast<int>(s.size()); ++r) {
        if (s[r] == 'x') ++bad;                      // 1. add s[r]
        while (bad > k)  // 2. shrink until it is valid
            if (s[l++] == 'x') --bad;
        best = std::max(best, r - l + 1);            // 3. record
    }
    return best;
}

int main() {
    std::cout << bestSumOf({2, 1, 5, 1, 3, 2}, 3) << "\n";     // 5 + 1 + 3
    std::cout << longest("aaxaxaaa", 1) << "\n";
}
```
```output
9
5
```

### Under the hood

There is a `while` inside a `for`, so why is it still O(n)? Count by **index** instead of by loop: `r` goes up exactly `n` times. `l` also only goes up and never back, so at most `n` times **over the whole function**. That makes no more than `2n` steps.

### When to use it

The task contains a phrase like "the longest (or shortest) **contiguous** stretch such that...". And the condition must be **monotonic**: if a long stretch is valid, every shorter stretch inside it is valid too (or the other way round).

### Common mistakes

**Recording the answer in the wrong place.** For the **longest** stretch, record after shrinking has made it valid. For the **shortest**, record *while* shrinking, as long as it is still valid:

```cpp run
#include <iostream>
#include <vector>

// shortest stretch with sum >= t, all numbers > 0
int shortest(const std::vector<int>& a, int t) {
    int best = 0, sum = 0, l = 0;
    for (int r = 0; r < static_cast<int>(a.size()); ++r) {
        sum += a[r];
        while (sum >= t) {  // still enough: record, then try shorter
            if (best == 0 || r - l + 1 < best) best = r - l + 1;
            sum -= a[l++];
        }
    }
    return best;
}

int main() { std::cout << shortest({2, 3, 1, 2, 4, 3}, 7) << "\n"; }      // 4 + 3
```
```output
2
```

**Using it with negative numbers.** `shortest` above relies on the sum never going down when an element is added. With negative numbers that is false, and the window misses answers. Use prefix sums instead.

## 4. Prefix sums

### What it is

The **prefix sums** are an array `p` in which `p[i]` is the sum of the first `i` numbers. Once you have it, the sum of **any** stretch is a single subtraction.

```diagram prefix-sum
1. One pass: each cell of `p` is the previous cell plus one number from `a`. `p` has one cell more than `a`, and `p[0] = 0`.
2. The sum from `a[1]` to `a[3]` is "the sum of the first 4" minus "the sum of the first 1".
```

It is like the kilometre stones along a highway: to find the distance between two towns you subtract their numbers and do not measure the road again.

### How to use it

Preparing takes O(n) once, and after that every question "what is the sum from `l` to `r`" takes O(1).

A stronger pattern combines it with a hash table. The task: *count the stretches whose sum is exactly k*, with negative numbers in the array. A stretch has sum `k` when `p[j] - p[i] = k`, that is `p[i] = p[j] - k`. So make one pass and ask at each position: how many times have we seen the sum `s - k` before?

```cpp run
#include <iostream>
#include <unordered_map>
#include <vector>

int countWithSum(const std::vector<int>& a, int k) {
    std::unordered_map<long, int> seen{{0, 1}};  // the sum of the first 0 numbers
    long s = 0;
    int count = 0;
    for (int x : a) {
        s += x;                                      // the prefix sum up to here
        if (auto it = seen.find(s - k); it != seen.end()) count += it->second;
        ++seen[s];
    }
    return count;
}

int main() { std::cout << countWithSum({3, 4, -7, 1, 3, 3, 1, -4}, 7) << "\n"; }
```
```output
4
```

The four stretches are `3 4`, `3 4 -7 1 3 3`, `1 3 3` and `3 3 1`. Trying every stretch is O(n²), this way is O(n).

### When to use it

- Many questions about sums of stretches in an array that **does not change**.
- Problems about sums of stretches with negative numbers.

If the array keeps changing between the questions, every change means recomputing `p` in O(n). In that case use a *Fenwick tree* or a *segment tree*, where both changing and asking take O(log n).

### Common mistakes

**Off by one.** `p` has `n + 1` cells, and the sum from `l` to `r` (both included) is `p[r + 1] - p[l]`. Thanks to `p[0] = 0` you need no special case for stretches that start at the beginning.

**Forgetting `{0, 1}` in the hash table.** Without it you miss every stretch that starts at the first element.

**Overflow.** The sum of many `int`s easily exceeds `int`. Declare `p` as `long long`.

## 5. Putting it together

| The task says | Pattern to try |
|---|---|
| sorted array, find a pair or a triple | two pointers from both ends |
| in place, O(1) memory | read and write pointer |
| longest or shortest **contiguous** stretch | sliding window |
| sums of stretches, many queries, or negative numbers | prefix sums, with a hash table |
| duplicates, counting, unsorted array | hash table |

| | Two pointers | Sliding window | Prefix sums | Hash table |
|---|---|---|---|---|
| Time | O(n), plus O(n log n) if you must sort | O(n) | O(n) to prepare, O(1) per query | O(n) on average |
| Extra memory | O(1) | O(1) or the number of distinct characters | O(n) | O(n) |
| Needs | a sorted array | a contiguous stretch, monotonic | an operation you can undo (add, then subtract) | a key that can be hashed |

**Combining two patterns.** Find the **shortest** stretch with a sum of at least `k` in an array **with negative numbers**. A sliding window alone is wrong, prefix sums alone are O(n²). Together, with a `deque` added, they give O(n):

```cpp run
#include <deque>
#include <iostream>
#include <vector>

int shortestAny(const std::vector<int>& a, long k) {
    std::vector<long> p(a.size() + 1);
    for (std::size_t i = 0; i < a.size(); ++i) p[i + 1] = p[i] + a[i];

    int best = -1;
    std::deque<int> start;  // starting points still worth trying
    for (int j = 0; j < static_cast<int>(p.size()); ++j) {
        while (!start.empty() && p[j] - p[start.front()] >= k) {
            int len = j - start.front();
            if (best == -1 || len < best) best = len;
            start.pop_front();                       // A
        }
        while (!start.empty() && p[start.back()] >= p[j]) start.pop_back();  // B
        start.push_back(j);
    }
    return best;
}

// 32 + 40 + 95
int main() { std::cout << shortestAny({84, -37, 32, 40, 95}, 167) << "\n"; }
```
```output
3
```

The two places where elements are dropped are the heart of the solution, and the part you must be able to explain:

- **A**: this starting point already reaches `k` at `j`. Going on would only make the stretch longer, so it is no longer needed.
- **B**: `j` is closer and also has a smaller prefix sum. Choosing `j` is always better than the older starting point, so drop the older one.

Every position enters and leaves the `deque` once, so the total is O(n).

**When you meet an unfamiliar problem in an interview,** go through these steps:

1. Ask about the task: how long is the array, are there negative numbers, are there duplicates, is it sorted, may it be changed?
2. State the naive solution and its complexity. It is a starting point and nothing to be ashamed of.
3. Find the place where work is repeated, then go through the table of hints above.
4. Work through a small example by hand **before** writing code.
5. When you are done, test an empty array, a single element, all elements equal, and an answer at the very beginning or end.

## 6. Interview questions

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

## 7. Before you walk into the interview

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
