# Big-O complexity
@hook Big-O tells you how time or memory grows as the data grows. Almost every coding question in an interview ends with "what is the complexity of that?".

## 1. Definition and how it works

**Big-O** describes how fast the number of steps grows as the input size `n` grows, ignoring constants and smaller terms. `3n² + 10n + 7` is O(n²).

- **Time**: the number of basic operations.
- **Space**: the extra memory, not counting the input. Do not forget the stack used by recursion.

Strictly, O is an **upper bound**, Ω is a lower bound, and Θ is both. In an interview, "the complexity is O(n)" usually means Θ(n), a tight bound.

```diagram growth-rates
1. **O(1)** does not depend on n. **O(log n)** grows very slowly: doubling n adds just one step.
2. **O(n)**: doubling n doubles the work. Usually a single loop.
3. **O(n log n)**: where good sorting algorithms are.
4. **O(n²)**: doubling n makes four times the work. **O(2ⁿ)**: adding **one** element doubles the work.
```

### Under the hood: from Big-O to real time

As a rough yardstick, a CPU does about 10⁸ to 10⁹ simple operations per second.

| n | What still finishes in about 1 second |
|---|---|
| 20 | O(2ⁿ) |
| 500 | O(n³) |
| 10,000 | O(n²) |
| 1,000,000 | O(n log n) |
| 100,000,000 | O(n) |

When a problem gives you a limit for n, this table already hints at the algorithm.

### How to work it out quickly

- Two blocks in sequence: **add**, keep the largest.
- Nested loops: **multiply**.
- Halving at each step: **log n**.
- Recursion: number of nodes in the call tree × work per node.

```cpp run
#include <iostream>

int main() {
    int n = 1024;
    long a = 0, b = 0, c = 0;
    for (int i = 1; i < n; i *= 2) ++a;                 // log n
    for (int i = 0; i < n; ++i)
        for (int j = i; j < n; ++j) ++b;                // n(n+1)/2 = O(n²)
    for (int i = 1; i <= n; ++i)
        for (int j = i; j <= n; j += i) ++c;            // n/1 + n/2 + ... = O(n log n)
    std::cout << a << " " << b << " " << c << "\n";
}
```
```output
10 524800 7262
```

The third loop looks like O(n²), but the sum `n/1 + n/2 + … + n/n` is only about `n ln n`.

## 2. Usage and pitfalls

In an interview, go in this order: the naive approach and its complexity, where it wastes work, a better approach, then **both time and space**.

### Mistake 1: forgetting the work inside library calls

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

// Looks like one loop, but it is O(n²)
int countDistinct(const std::vector<int>& a) {
    std::vector<int> seen;
    for (int x : a)
        if (std::find(seen.begin(), seen.end(), x) == seen.end())   // O(n)
            seen.push_back(x);
    return static_cast<int>(seen.size());
}

int main() { std::cout << countDistinct({3, 1, 3, 2, 1}) << "\n"; }
```
```output
3
```

Calls people often forget: `find` on a vector, `erase` and `insert` in the middle, `substr`, comparing two strings, and copying a whole container when passing it as an argument.

### Mistake 2: confusing amortized with average

- **Amortized**: the total cost of n operations divided by n, and it **always holds**. Example: `push_back`.
- **Average (expected)**: based on an assumption about the data or on randomness. Example: an `unordered_map` lookup.

### Mistake 3: calling two variables n

Going over two arrays of lengths `n` and `m` is O(n + m); comparing every pair is O(n · m). Do not call that O(n) or O(n²) when they are independent.

### Mistake 4: looking only at Big-O

Two O(n) approaches can differ several times over because of the cache. For small n, a simple O(n²) can beat an O(n log n). Big-O is about the **growth rate**; only measuring tells you the real time.

## 3. Comparison

| Structure | Access | Find | Insert | Erase |
|---|---|---|---|---|
| `vector` | O(1) | O(n) | end O(1) amortized, middle O(n) | end O(1), middle O(n) |
| sorted `vector` | O(1) | O(log n) | O(n) | O(n) |
| `list` | O(n) | O(n) | O(1) given an iterator | O(1) given an iterator |
| `map`, `set` | – | O(log n) | O(log n) | O(log n) |
| `unordered_map` | – | O(1) average | O(1) average | O(1) average |
| `priority_queue` | top O(1) | – | O(log n) | top O(log n) |

| Complexity | Typical signs |
|---|---|
| O(log n) | halving, binary search, height of a balanced tree |
| O(n) | one pass, two pointers, a hash table |
| O(n log n) | sort first, divide and conquer, a heap |
| O(n²) | look at every pair |
| O(2ⁿ), O(n!) | every subset, every permutation |

**How to improve:** to get below O(n²), try in order: a hash table to remember what you have seen, sorting plus two pointers, a sliding window, prefix sums.

## 4. Interview questions

### [bo-what] [fresher] What is Big-O, and why do we ignore constants?
@short
Big-O describes how an algorithm's time or memory grows as the input gets larger. We drop constants and smaller terms because, for large n, the fastest-growing term dominates, and constants depend on the machine and the compiler. For example, 3n squared plus 10n is O of n squared.
@detail
Ignoring constants lets us compare **algorithms** instead of machines.

Constants still matter in practice: when two approaches have the same Big-O, you have to measure.
@follow Is there a difference between O(2n) and O(n)? :: No, they are the same class. Two passes over the data are still O(n).
@trap Saying "O(n) is always faster than O(n²)". For small n it may not be.
@key
- growth rate with the input size
- drop constants and smaller terms
- applies to both time and space

### [bo-loops] [fresher] Are two nested loops always O(n²)?
@short
No. You have to count how many times the body runs in total. If the inner loop doubles its index each step, it is O(n log n). If the inner loop runs a fixed number of times, it is O(n). With two pointers, the inner loop never starts over, so the total is still O(n).
@detail
The sliding window, for example:

`for (r = 0; r < n; ++r) while (condition) ++l;`

`l` only increases and never passes n, so `++l` runs at most n times over the **whole** program.
@follow for i from 1 to n, and inside, j starts at i and steps by i. What is the complexity? :: O(n log n), because n/1 + n/2 + ... + n/n is about n ln n.
@trap Seeing two `for` keywords and immediately answering O(n²).
@key
- count total runs of the body
- a halving inner loop gives log n
- two pointers are still O(n)

### [bo-best-worst] [junior] How do best, average and worst case differ? Give an example.
@short
They are the costs for the most favorable, the typical, and the least favorable input. Quicksort is O(n log n) on average but O(n squared) in the worst case. A hash lookup is constant on average but linear in the worst case. When I answer, I say which case I mean, and in a real-time system the worst case is the one that counts.
@detail
The best case is rarely useful: a linear search is O(1) at best, if the element comes first, but nobody designs around that.
@follow Does Big-O mean "worst case"? :: No, they are independent ideas. Big-O is an upper bound on a function. That function can be the worst-case, average or best-case cost.
@trap Treating Big-O as a synonym for worst case.
@key
- best, average, worst
- an example such as quicksort or a hash table
- Big-O is not the same as worst case

### [bo-amortized] [middle] What is amortized cost, and why is push_back amortized O(1)?
@short
It is the average cost per operation over any sequence of operations, including the expensive ones. push_back usually writes one element, and occasionally copies everything into a block twice as large. After n insertions the total number of copies is less than 2n, so on average each one is constant time.
@detail
The total: 1 + 2 + 4 + … + n/2 < n moves, plus n writes.

If the capacity grew by a fixed amount k instead, the moves would add up to n²/(2k), making each operation O(n).
@follow Does amortized cost guarantee that each operation is fast? :: No. A single push_back can still be O(n). Latency-sensitive systems need to reserve in advance.
@trap Saying "amortized means average over random data". Amortized analysis assumes no randomness.
@key
- total cost divided by the number of operations
- doubling the capacity keeps total copies O(n)
- a single operation can still be O(n)

### [bo-space] [middle] How much memory does recursion use?
@short
Every call that has not returned keeps a stack frame, so the memory is proportional to the maximum depth of the recursion, not to the total number of calls. Recursive binary search uses O(log n), and a tree traversal uses O(h). Recursion n levels deep can overflow the stack, which is usually only a few megabytes.
@detail
Naive Fibonacci makes about 2ⁿ calls, but only O(n) stack, because just one branch is open at a time.

A compiler may turn a *tail call* into a loop, but C++ does not guarantee it.
@follow How much memory does quicksort use? :: O(log n) of stack on average. The worst case is O(n), unless you always recurse into the smaller half and loop over the larger one, which guarantees O(log n).
@trap Saying a recursive algorithm uses O(1) memory because it declares no array.
@key
- proportional to the recursion depth
- not the total number of calls
- risk of stack overflow

### [bo-recurrence] [middle] How do you work out the complexity of merge sort?
@short
Each step splits in half and merges in linear time, so T(n) equals 2T(n/2) plus O(n). The recursion tree has log n levels, and each level processes n elements in total, so it is O(n log n). It needs O(n) extra memory for the temporary array.
@detail
Drawing the recursion tree is the most convincing explanation:

- level 0: 1 piece of length n
- level 1: 2 pieces of length n/2
- level k: 2ᵏ pieces of length n/2ᵏ, still n in total

The general form is the *Master theorem* for T(n) = aT(n/b) + O(nᵈ): compare `d` with `log_b(a)`.
@follow What about T(n) = T(n/2) + O(1)? And T(n) = T(n/2) + O(n)? :: The first is O(log n), like binary search. The second is O(n), because n + n/2 + n/4 + ... < 2n, like quickselect on average.
@trap Knowing the result but not being able to explain where the log n comes from.
@key
- T(n) = 2T(n/2) + O(n)
- log n levels, n per level
- O(n log n) time, O(n) space

### [bo-constants] [senior] Give a case where the algorithm with better Big-O runs slower.
@short
Inserting into the middle of a linked list is constant time once you have the position, while a vector is linear. But in practice the vector is often faster even with thousands of elements, because its data is contiguous, while the list has to walk node by node to find the position and suffers cache misses. That is why I always measure with real data before deciding.
@detail
Other examples:

- A linear search beats a binary search over a few dozen elements.
- `std::sort` switches to the O(n²) insertion sort for short pieces.
- Strassen's matrix multiplication pays off only for very large matrices.
@follow How do you measure properly? :: Turn on optimization, repeat the measurement, use data with realistic size and distribution, and make sure the compiler does not remove an unused result. Google Benchmark helps with all of this.
@trap Saying "Big-O does not matter in practice".
@key
- constants and the cache
- a concrete example
- measure with real data

### [bo-lower] [senior] Can you sort faster than O(n log n)?
@short
Not with comparisons alone: there are n factorial possible orders, and each comparison cuts the possibilities in half, so you need at least log2 of n factorial, about n log n. But if you know more about the data, such as integers in a small range, counting sort or radix sort runs in nearly linear time.
@detail
Counting sort: O(n + k), where k is the width of the value range. Radix sort: O(d · (n + b)) for d digits in base b.

The price is extra memory, and they work only when the keys have a suitable structure.
@follow Then why not always use radix sort? :: The keys must be numbers or strings of bounded length, it needs extra memory, and its access pattern is less cache-friendly. For moderate n, introsort is often as fast or faster.
@trap Saying "no, O(n log n) is an absolute limit".
@key
- the limit applies only to comparison sorts
- log₂(n!) is about n log n
- counting sort and radix sort beat it when the key structure is known

## 5. Before you walk into the interview

**Five things to remember**

1. State both time **and** space, including the recursion stack.
2. Nested loops are not automatically O(n²): count the total number of runs.
3. Include the cost of library calls inside the loop.
4. Amortized is not the same as average.
5. For n up to 10⁶ you need O(n log n) or better.

**Useful phrases**

| Term | How to use it |
|---|---|
| time complexity | The time complexity is linear. |
| O(n²) | The brute force is O of n squared. |
| O(n log n) | Sorting takes O of n log n. |
| brute force | Let me start with the brute force. |
| trade-off | It is a trade-off between time and space. |

**Further reading:** [Container complexities](https://en.cppreference.com/w/cpp/container) · [Big O notation (Wikipedia)](https://en.wikipedia.org/wiki/Big_O_notation)
