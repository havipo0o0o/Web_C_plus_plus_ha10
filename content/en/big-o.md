# Big-O complexity
@hook Big-O says how time or memory grows as the data gets larger. Almost every coding question in an interview ends with "what is the complexity of this approach?".

## Overview

You write a function that finds people with the same name in a list. With 100 people it finishes at once. On the real system with a million people it runs for an hour. There is no bug in the code. The **number of steps simply grows too fast**.

Measuring with a clock depends on the machine, the compiler and the data. We need a statement that holds on every machine: *when the data doubles, how much more work is there?* That is Big-O.

Think of finding a name in a printed phone book. Turning page after page, a book twice as thick takes twice as long. If you open it in the middle, drop the half that cannot contain the name, and open the remaining half in the middle again, then a book twice as thick costs just **one** more step.

```map
Big-O :: How fast the number of steps grows with the data.
Counting steps :: Reading the Big-O off the loops.
Counting the steps of recursion :: Draw the call tree and add up each level.
Best, average and worst case :: The same function, but three numbers.
Amortized cost :: Expensive now and then, still cheap overall.
Memory complexity :: How much extra RAM, stack included.
```

## 1. Big-O

### What it is

Let `n` be the size of the data. **Big-O** is a short way to write how the number of steps grows with `n`: keep only the part that grows fastest, and drop the constant in front of it.

Say a function takes `3n² + 10n + 7` steps. For `n = 1000` the three parts are 3,000,000, 10,000 and 7. The `n²` part makes up more than 99%, so the other two do not matter. The 3 goes as well, because it depends on the machine and on how the code is written. This function is **O(n²)**, read "O of n squared".

```diagram growth-rates
1. **O(1)** does not depend on n. **O(log n)** grows very slowly: doubling n adds just one step.
2. **O(n)**: doubling n doubles the work. Usually a single loop.
3. **O(n log n)**: where good sorting algorithms are.
4. **O(n²)**: doubling n makes four times the work. **O(2ⁿ)**: adding **one** element doubles the work.
```

### How to use it

The easiest way to get a feeling for it is to double `n` and watch how the number of steps changes:

```cpp run
#include <iostream>

long halving(int n) {                      // each step drops half
    long c = 0;
    for (int i = n; i > 1; i /= 2) ++c;
    return c;
}
long oneLoop(int n) {
    long c = 0;
    for (int i = 0; i < n; ++i) ++c;
    return c;
}
long twoLoops(int n) {
    long c = 0;
    for (int i = 0; i < n; ++i)
        for (int j = 0; j < n; ++j) ++c;
    return c;
}

int main() {
    for (int n : {1000, 2000, 4000})
        std::cout << n << ": " << halving(n) << " | " << oneLoop(n) << " | " << twoLoops(n) << "\n";
}
```
```output
1000: 9 | 1000 | 1000000
2000: 10 | 2000 | 4000000
4000: 11 | 4000 | 16000000
```

Read it column by column. The first column only gains 1 each time: O(log n). The middle one doubles: O(n). The last one becomes four times as large: O(n²).

### Under the hood

**From Big-O to real time.** As a rough guide, a CPU performs about 10⁸ to 10⁹ simple operations per second.

| n is about | What still runs in about 1 second |
|---|---|
| 20 | O(2ⁿ) |
| 500 | O(n³) |
| 10,000 | O(n²) |
| 1,000,000 | O(n log n) |
| 100,000,000 | O(n) |

So the limit for `n` in a problem statement already hints at the algorithm. If you see `n ≤ 10⁵`, an O(n²) approach needs 10¹⁰ steps, which is too slow, so look for O(n log n) or O(n).

**O, Ω and Θ.** Strictly speaking, O is an **upper** bound ("grows no faster than"), Ω is a **lower** bound, and Θ is both. In an interview, "the complexity is O(n)" is usually understood as Θ(n), the tightest statement. Do not answer O(n²) for a single loop, even though it is mathematically not wrong.

### Common mistakes

**Looking only at Big-O and forgetting the real machine.** Big-O is about **growth**. It does not say which way is faster for the `n` you have. Inserting in the middle of a `list` is O(1) once you have the position, for a `vector` it is O(n), and yet `vector` often wins for thousands of elements, because its data is contiguous and friendly to the [cache](#/en/l/cpu-cache). When in doubt, measure.

**Calling two different sizes n.** Walking through two arrays of length `n` and `m` is O(n + m). Comparing every pair is O(n · m). Only say O(n) or O(n²) if both have the same length.

## 2. Counting steps

### What it is

Four rules are enough for almost all code with loops:

| What the code looks like | How to count |
|---|---|
| two pieces one after the other | **add**, then keep the larger part |
| nested loops, the inner one always runs `n` times | **multiply** |
| every step halves (or doubles) the loop variable | **log n** |
| the length of the inner loop depends on the outer one | **add up** all runs of the inner loop |

### How to use it

Three loops, three ways of counting. Guess before you look at the result:

```cpp run
#include <iostream>

int main() {
    int n = 1024;
    long a = 0, b = 0, c = 0;
    for (int i = 1; i < n; i *= 2) ++a;
    for (int i = 0; i < n; ++i)
        for (int j = i; j < n; ++j) ++b;
    for (int i = 1; i <= n; ++i)
        for (int j = i; j <= n; j += i) ++c;
    std::cout << a << " " << b << " " << c << "\n";
}
```
```output
10 524800 7262
```

- **`a`**: `i` takes the values 1, 2, 4, 8... up to 1024. Ten doublings get there, so O(log n).
- **`b`**: the inner loop runs `n` times, then `n - 1`, then `n - 2`... The sum is `n(n + 1)/2`, half a square. Drop the constant one half and it is still O(n²).
- **`c`**: looks like O(n²), but the inner loop moves in steps of `i`. The sum is `n/1 + n/2 + n/3 + ...`, about `n ln n`. This is O(n log n), and 7262 steps are far fewer than 524,800.

### When to use it

For every piece of code you have just written, ask: how many times does the innermost loop body run **in total**? Do not count the word `for`.

### Common mistakes

**Forgetting the work inside library functions.** The code below has only one loop, but `find` on a `vector` starts from the beginning each time, so the whole function is O(n²):

```cpp bad run
#include <algorithm>
#include <iostream>
#include <vector>

int countDistinct(const std::vector<int>& a) {
    std::vector<int> seen;
    for (int x : a)
        // a hidden O(n)
        if (std::find(seen.begin(), seen.end(), x) == seen.end())
            seen.push_back(x);
    return static_cast<int>(seen.size());
}

int main() { std::cout << countDistinct({3, 1, 3, 2, 1}) << "\n"; }
```
```output
3
```

Functions that are often forgotten: `find` on a `vector`, `erase` and `insert` in the middle, `substr`, comparing two strings, copying a whole container when passing it as an argument.

**Seeing two nested loops and saying O(n²).** In a [sliding window](#/en/l/arrays-two-pointers) the inner `while` only pushes an index forward, at most `n` times over the whole function. In total it is still O(n).

## 3. Counting the steps of recursion

### What it is

A recursive function has no loop to count. Instead, draw the **call tree**: every node is a call, labelled with the work it does itself. Then add up each level.

```diagram recursion-cost
1. Merge sort with 8 elements. For each piece, merging takes as many steps as the piece is long.
2. Every piece is split in two until one element is left. 8 can be halved 3 times, which is log₂ 8.
3. Every level adds up to 8. There are log n levels, so the total is **n log n**.
```

This is written as a recurrence: `T(n) = 2T(n/2) + n`, meaning "two problems of half the size, plus n steps of my own".

### How to use it

Count it to see how different one call and two calls are:

```cpp run
#include <iostream>

long work = 0;
void bothHalves(int n) {          // like merge sort
    if (n <= 1) return;
    work += n;                    // the work of this piece
    bothHalves(n / 2);
    bothHalves(n / 2);
}
void oneHalf(int n) {             // like quickselect on a normal day
    if (n <= 1) return;
    work += n;
    oneHalf(n / 2);
}

int main() {
    bothHalves(1024);
    std::cout << work << "\n";
    work = 0;
    oneHalf(1024);
    std::cout << work << "\n";
}
```
```output
10240
2046
```

The first function has 10 levels with 1024 units of work each. The second does `1024 + 512 + 256 + ...`, which is always less than twice the first number, so it is only O(n).

Recurrences worth remembering:

| Recurrence | Result | Where you meet it |
|---|---|---|
| `T(n/2) + 1` | O(log n) | binary search |
| `T(n/2) + n` | O(n) | quickselect on average |
| `2T(n/2) + 1` | O(n) | walking a balanced tree |
| `2T(n/2) + n` | O(n log n) | merge sort |
| `T(n-1) + n` | O(n²) | quicksort on bad data |
| `2T(n-1) + 1` | O(2ⁿ) | listing all subsets |

### Common mistakes

**"There are two recursive calls, so it is 2ⁿ".** Only true if each call is smaller by **one**. If each is smaller by **half**, the tree has just log n levels and only O(n) nodes in total.

## 4. Best, average and worst case

### What it is

For the same `n`, the number of steps still depends on the **contents** of the data. Search for a number from the start of an array: with luck you find it at once, without luck you go through everything and it is not there.

### How to use it

```cpp run
#include <iostream>
#include <vector>

int steps(const std::vector<int>& a, int x) {
    int c = 0;
    for (int v : a) {
        ++c;
        if (v == x) break;
    }
    return c;
}

int main() {
    std::vector<int> a(1000);
    for (int i = 0; i < 1000; ++i) a[i] = i;
    std::cout << steps(a, 0) << " " << steps(a, 499) << " " << steps(a, -1) << "\n";
}
```
```output
1 500 1000
```

Best case O(1), average about `n/2`, which is O(n), worst case O(n).

| | Best | Average | Worst | When is it worst? |
|---|---|---|---|---|
| quicksort | O(n log n) | O(n log n) | O(n²) | the pivot is always the smallest or largest |
| lookup in `unordered_map` | O(1) | O(1) | O(n) | all keys land in one bucket |
| insertion sort | O(n) | O(n²) | O(n²) | the array is in reverse order |

### When to use it

When you answer, say which case you mean: "O(1) on average, O(n) in the worst case when all keys collide". Systems that must respond on time (car control, audio) look at the worst case. So does a server that accepts data from strangers, because an attacker can send exactly the worst data on purpose.

### Common mistakes

**"Big-O means the worst case".** The two ideas are independent. Big-O describes how a function grows. That function can be the best, average or worst cost, which is why "O(n log n) on average" makes sense.

## 5. Amortized cost

### What it is

**Amortized** cost means taking the total cost of a whole series of operations and spreading it evenly over them. It is used when most operations are very cheap and only a few are expensive.

The best-known example is `push_back` of a `vector`. If there is room, it writes one element. If not, it has to get a block twice as large and copy everything over.

```diagram amortized
1. Most pushes write just one element: a low bar.
2. Pushes 2, 3, 5 and 9 find no room and must copy all old elements to a new block.
3. The expensive ones get bigger, but also **rarer**. Spread evenly, each push costs less than 3 units.
```

Think of it as saving money. Every insertion pays 3 coins: 1 for writing the element, 2 into the piggy bank. When it is time to move house, the savings are just enough to pay for the copying.

### How to use it

Why **double** the size instead of adding 10 places each time? Counting the copies shows it:

```cpp run
#include <iostream>

long copies(int n, bool doubling) {
    long total = 0, cap = 1;
    for (long size = 0; size < n; ++size)
        if (size == cap) {                          // full
            total += size;                          // copy all old elements
            cap = doubling ? cap * 2 : cap + 10;
        }
    return total;
}

int main() {
    std::cout << "x2:  " << copies(100000, true) << "\n";
    std::cout << "+10: " << copies(100000, false) << "\n";
}
```
```output
x2:  131071
+10: 499960000
```

We add 100,000 elements. With doubling, about 1.3 times `n` elements are copied. With adding 10, it is **500 million** copies, O(n²) for the whole series.

### When to use it

Amortized cost is the right measure when you care about the **total time**. If you care about **each single operation**, like one frame of a game, the expensive one causes a visible hitch. In that case call `reserve` first.

### Common mistakes

**Mixing up amortized and average.** The two words sound alike:

- **Amortized** holds for all data. There is no luck involved, the total cost is just spread evenly.
- **Average** assumes that the data is "normal". For example, a lookup in `unordered_map` is O(1) on average, and with bad data that is no longer true.

## 6. Memory complexity

### What it is

The **extra** memory needed as `n` grows, not counting the input. Count both places: the heap (temporary arrays, hash tables) and the **stack used by recursion**.

| Approach | Extra memory |
|---|---|
| reverse an array in place | O(1) |
| remember every element seen in a hash table | O(n) |
| merge sort | O(n) for the temporary array |
| recursion | O(depth) for the stack |

### How to use it

Recursion takes memory according to its **greatest depth**, not to the total number of calls, because a finished call gives its stack frame back. Two ways to add up 1 to 1000:

```cpp run
#include <algorithm>
#include <iostream>

int active = 0, deepest = 0;
struct Level {                                    // counts the calls still open
    Level()  { deepest = std::max(deepest, ++active); }
    ~Level() { --active; }
};

long sumDown(int n) {                             // n, then n - 1
    Level l;
    return n == 0 ? 0 : n + sumDown(n - 1);
}
long sumHalves(int a, int b) {                    // sum of a..b-1, halving
    Level l;
    if (b - a == 1) return a;
    int m = a + (b - a) / 2;
    return sumHalves(a, m) + sumHalves(m, b);
}

int main() {
    std::cout << sumDown(1000) << ", depth " << deepest << "\n";
    deepest = 0;
    std::cout << sumHalves(1, 1001) << ", depth " << deepest << "\n";
}
```
```output
500500, depth 1001
500500, depth 11
```

The result is the same, and the second way even makes more calls (1999 instead of 1001). But it is only 11 levels deep, so it needs O(log n) of stack instead of O(n).

### Common mistakes

**Forgetting the stack.** "This function creates no array, so it uses O(1) memory" is wrong if it recurses `n` levels deep. The stack is usually only a few MB, so with `n` at a million the program crashes. See [stack frames](#/en/l/stack-frame).

## 7. Putting it together

A table worth knowing by heart, because most complexity questions are built from it:

| Structure | Access | Find | Insert | Erase |
|---|---|---|---|---|
| `vector` | O(1) | O(n) | end O(1) amortized, middle O(n) | end O(1), middle O(n) |
| sorted `vector` | O(1) | O(log n) | O(n) | O(n) |
| `list` | O(n) | O(n) | O(1) with an iterator | O(1) with an iterator |
| `map`, `set` | – | O(log n) | O(log n) | O(log n) |
| `unordered_map` | – | O(1) on average | O(1) on average | O(1) on average |
| `priority_queue` | top O(1) | – | O(log n) | top O(log n) |

**One problem, three solutions.** "Does the array contain two equal elements?" is a nice example of trading memory for time:

```cpp run
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <unordered_set>
#include <vector>
using Vec = std::vector<int>;

bool byPairs(const Vec& a) {                      // compare all pairs
    for (std::size_t i = 0; i < a.size(); ++i)
        for (std::size_t j = i + 1; j < a.size(); ++j)
            if (a[i] == a[j]) return true;
    return false;
}
bool bySorting(Vec a) {                           // sort, then compare neighbours
    std::sort(a.begin(), a.end());
    return std::adjacent_find(a.begin(), a.end()) != a.end();
}
bool byHashing(const Vec& a) {                    // remember the numbers seen
    std::unordered_set<int> seen;
    for (int x : a)
        if (!seen.insert(x).second) return true;
    return false;
}

int main() {
    Vec a{4, 8, 1, 8, 3};
    std::cout << byPairs(a) << bySorting(a) << byHashing(a) << "\n";
}
```
```output
111
```

| | Time | Extra memory | When to choose it |
|---|---|---|---|
| all pairs | O(n²) | O(1) | very small `n` |
| sorting | O(n log n) | O(n) for the copy, O(1) if you may change the original | memory is tight |
| hash table | O(n) on average | O(n) | the default |

**Present it in an interview** in exactly that order: the naive way and its complexity, where it repeats work it has already done, the better way, and then **both time and memory**.

**To get below O(n²),** try these in turn: a hash table to remember what you have seen, sorting followed by [two pointers](#/en/l/arrays-two-pointers), a sliding window, prefix sums.

**Some limits cannot be beaten.** Sorting by comparisons alone cannot be faster than O(n log n). The reason: `n` elements have `n!` possible orders, and a comparison only answers yes or no, so at best it rules out half of them. At least log₂(n!) comparisons are needed, which is about `n log n`. To go faster you have to know something more about the data: for integers in a small range, *counting sort* simply counts how often each number occurs and takes O(n).

## 8. Interview questions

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

## 9. Before you walk into the interview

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
