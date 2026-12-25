# Recursion and dynamic programming
@hook Dynamic programming sounds scary, but it is really recursion plus memory. Once you can write the recurrence, the rest is almost mechanical.

## 1. Definition and how it works

- **Recursion**: a function solves a problem by calling itself on a smaller one. It needs a **base case** to stop.
- **Backtracking**: try a choice, go on, then **undo** it to try another.
- **Dynamic programming (DP)**: store the results of subproblems so you never compute them twice. It works when there are:
  1. **Overlapping subproblems**: the same subproblem appears many times.
  2. **Optimal substructure**: an optimal answer can be built from optimal answers to subproblems.
- **Greedy**: at each step take what looks best now and never go back. It is fast, but you must be able to prove it right.

```diagram dp-table
1. Count the ways to climb 5 stairs, taking 1 or 2 at a time. Plain recursion computes the same subproblem again and again.
2. Instead, make a table and fill in the base cases: 1 way for step 1, 2 ways for step 2.
3. Each cell is the sum of the previous two. Every subproblem is computed exactly once.
4. Look at the formula again: each cell needs only the two before it, so you do not have to keep the whole table.
```

### Under the hood: two ways to write it

- **Top-down (memoization)**: recursion plus a lookup table. Easy to write and computes only the subproblems you need, but it uses the stack.
- **Bottom-up**: loops that fill a table. No function-call cost, sequential access that suits the cache, and memory that is easy to reduce.

```cpp run
#include <iostream>
#include <vector>

long long calls = 0;

long long naive(int n) { ++calls; return n <= 2 ? n : naive(n - 1) + naive(n - 2); }

long long memo(int n, std::vector<long long>& seen) {
    ++calls;
    if (n <= 2) return n;
    if (seen[n]) return seen[n];
    return seen[n] = memo(n - 1, seen) + memo(n - 2, seen);
}

int main() {
    long long a = naive(30);
    std::cout << a << " " << calls << "\n";
    calls = 0;
    std::vector<long long> seen(31);
    long long b = memo(30, seen);
    std::cout << b << " " << calls << "\n";
}
```
```output
1346269 1664079
1346269 57
```

From more than 1.6 million calls down to 57.

## 2. Usage and pitfalls

**Five steps for a DP problem:**

1. **State**: what does `dp[i]` mean? Say it in one full sentence.
2. **Recurrence**: which cells does `dp[i]` come from?
3. **Base**: which cells do you know right away?
4. **Order**: fill the table so the cells you need are ready.
5. **Answer**: which cell holds it?

Step 1 is the hardest. If the recurrence gets messy, the state is usually wrong.

### Example: coin change

The fewest coins that add up to `x`. `dp[x]` = the fewest coins that make exactly `x`.

```cpp good run
#include <algorithm>
#include <iostream>
#include <vector>

int fewestCoins(const std::vector<int>& coins, int amount) {
    const int INF = amount + 1;                  // larger than any answer
    std::vector<int> dp(amount + 1, INF);
    dp[0] = 0;
    for (int x = 1; x <= amount; ++x)
        for (int c : coins)
            if (c <= x) dp[x] = std::min(dp[x], dp[x - c] + 1);
    return dp[amount] == INF ? -1 : dp[amount];
}

int main() {
    std::cout << fewestCoins({1, 3, 4}, 6) << " " << fewestCoins({5}, 3) << "\n";
}
```
```output
2 -1
```

Greedy would take 4 + 1 + 1, which is 3 coins. The right answer is 3 + 3, just 2.

### Mistake 1: a missing or wrong base case

Recursion that never stops overflows the stack. Check n = 0 and n = 1 first.

### Mistake 2: overflowing the infinity value

Using `INT_MAX` as infinity and then adding 1 is an overflow, which is UB. Use a value that is just large enough, such as `amount + 1`.

### Mistake 3: looping the wrong way in the knapsack

With a one-dimensional array, if each item may be used **once**, loop over the capacity **from large to small**. Going from small to large uses an item several times (which happens to be the answer to the "unlimited items" version).

### Mistake 4: forgetting to undo when backtracking

If you push onto `path`, you must `pop_back` after the recursive call returns. Without it, later branches contain data from earlier ones.

## 3. Comparison

| | Divide and conquer | Dynamic programming | Greedy | Backtracking |
|---|---|---|---|---|
| Subproblems | independent | overlapping | just one | every choice |
| Example | merge sort | knapsack, LIS | scheduling by end time | permutations, N queens |
| Complexity | often O(n log n) | states × work per state | often O(n log n) | often exponential |
| Always optimal | – | yes | only if proven | yes |

| Sign in the problem | Try |
|---|---|
| "how many ways" | DP with sums |
| "maximum, minimum", with a choice at each step | DP with min/max |
| "list all" | backtracking |
| two strings | two-dimensional DP `dp[i][j]` |
| n ≤ 20 | backtracking or DP over subsets |

## 4. Interview questions

### [dp-recursion] [fresher] What is recursion, and how does it compare with a loop?
@short
It is a function that calls itself on a smaller problem, with a base case to stop. Recursion is concise and natural for trees and divide and conquer. The downside is that every call takes a stack frame, so deep recursion can overflow the stack. Any recursion can be rewritten as a loop with your own stack.
@detail
Two questions to check a recursive function: does it have a base case, and does each call get **closer** to it?
@follow What is tail recursion? :: It is when the recursive call is the last thing the function does. A compiler can turn it into a loop, so it uses no extra stack, but C++ does not guarantee it.
@trap Forgetting to mention the stack cost.
@key
- a function that calls itself, with a base case
- concise for trees and divide and conquer
- uses the stack, may overflow

### [dp-what] [fresher] What is dynamic programming, and when do you use it?
@short
It solves a problem by splitting it into subproblems and storing each result so nothing is computed twice. It works when the subproblems overlap and an optimal answer can be built from optimal answers to the subproblems. For example, it takes Fibonacci from exponential down to linear time.
@detail
A simple way to put it: DP is recursion plus a cache.

Complexity = number of states × work per state.
@follow How does memoization differ from bottom-up? :: Memoization is recursion that remembers, and computes only the subproblems it needs. Bottom-up fills a table with loops, uses no stack, and makes it easy to reduce memory.
@trap Answering "DP means using a two-dimensional array".
@key
- split into subproblems and store the results
- overlapping subproblems
- optimal substructure

### [dp-divide] [junior] How does dynamic programming differ from divide and conquer?
@short
Both split the problem. In divide and conquer the subproblems are independent, like the two halves in merge sort, so there is nothing to reuse. In dynamic programming the subproblems overlap, so storing results saves a lot of work.
@detail
A quick test: draw the recursion tree for a small input. If two nodes are identical, think of DP.
@follow Would memoization make merge sort faster? :: No. Each range appears only once, so nothing would ever be reused.
@trap Saying they are the same thing.
@key
- independent versus overlapping subproblems
- merge sort versus Fibonacci or knapsack
- DP stores results

### [dp-kadane] [junior] Find the contiguous subarray with the largest sum.
@short
I use Kadane's algorithm. Let cur be the largest sum of a subarray ending at the current position. At each step I either extend the previous subarray or start again from this element, whichever is larger, and I keep the best value seen. Linear time, constant space.
@detail
`cur = std::max(a[i], cur + a[i]); best = std::max(best, cur);`

This is DP where `dp[i]` is the largest sum ending at `i`, reduced to one variable.
@follow What if every number is negative? :: The answer is the largest number. So you must start with `best = a[0]`, not 0.
@trap Starting with `best = 0`, which is wrong when every number is negative.
@key
- state: subarray ending at i
- extend or start again
- start from the first element
- O(n), O(1)

### [dp-knapsack] [middle] Solve the 0/1 knapsack problem.
@short
Let dp[w] be the best value for capacity w. For each item, loop over w from large to small and take the larger of skipping it, which keeps the value, and taking it, which is dp[w - weight] plus its value. O(n times W) time and O(W) space.
@detail
Why loop backwards: `dp[w - weight]` must be the value from **before** this item. Going forwards, that cell already includes the item, so it would be used again.

O(n · W) is *pseudo-polynomial*: if W is 10 times larger it is 10 times slower, though W is only one digit longer.
@follow How do you find out which items were chosen? :: Keep the two-dimensional table (or a table of "taken" bits) and trace back from the last cell.
@trap Using greedy by value per weight. That is right only when items can be split.
@key
- dp over capacity
- take or skip
- loop backwards so each item is used once
- O(n · W)

### [dp-lis] [middle] How do you find the longest increasing subsequence?
@short
The quadratic way: dp[i] is the length of the longest increasing subsequence ending at i, which is 1 plus the largest dp[j] with j earlier and smaller. The O(n log n) way: keep an array tail, where tail[k] is the smallest last element of any increasing subsequence of length k + 1, and replace entries using binary search.
@detail
For each x, find `lower_bound` of x in `tail`. If it exists, replace it; otherwise append x. The answer is the length of `tail`.

`tail` is always increasing, so binary search works. But its contents are **not** an actual subsequence.
@follow What about non-decreasing instead of strictly increasing? :: Use `upper_bound` instead of `lower_bound`.
@trap Confusing a subsequence (need not be contiguous) with a subarray (contiguous).
@key
- dp[i] ending at i, O(n²)
- the tail array with binary search, O(n log n)
- a subsequence need not be contiguous

### [dp-greedy] [senior] How do you tell whether greedy works or you need DP?
@short
I look for a small counterexample to the greedy choice. For example, coins of 1, 3 and 4 for a total of 6: greedy gives 3 coins, but the best is 2. If I cannot find one, I try to prove it with an exchange argument: swap the first choice of any optimal answer for the greedy choice without making it worse.
@detail
A case where greedy is right: choosing the most non-overlapping meetings, always taking the one that ends earliest. Replacing the first meeting of an optimal answer with the one that ends earliest stays valid, and the count does not change.

In an interview, if you are unsure: offer DP first, then say "I think greedy may work here; let me look for a counterexample".
@follow Name a few well-known greedy algorithms. :: Dijkstra, Kruskal, Prim, Huffman coding.
@trap Claiming greedy is right because it works on the given example.
@key
- look for a counterexample
- exchange argument
- example: coins or scheduling

### [dp-optimize] [senior] How do you reduce the memory and time of a DP solution?
@short
For memory, I look at which cells each cell depends on. If only the previous row is needed, I keep two rows, or one row with the right loop direction. For time, I look for a faster transition, using prefix sums, a monotonic deque or binary search, and I drop redundant state dimensions.
@detail
Example: the edit distance between two strings has an n × m table, but each row needs only the one before, so it takes O(min(n, m)) memory.

The trade-off: without the table you cannot trace back the actual solution.

For the CPU: going along the rows of a contiguous array is much faster than going down the columns.
@follow When is top-down better than bottom-up? :: When only a small part of the states is ever needed, or when the order for filling the table is hard to work out.
@trap Reducing the memory and then realizing the question asks you to print the solution.
@key
- look at dependencies, keep the previous row
- speed up the transition
- you lose the ability to trace back
- row-wise access suits the cache

## 5. Before you walk into the interview

**Five things to remember**

1. DP = recursion + remembering results.
2. Say what `dp[i]` means before you write code.
3. Complexity = number of states × work per state.
4. 0/1 knapsack: loop over the capacity from large to small.
5. Greedy needs a reason; look for a counterexample.

**Useful phrases**

| Term | How to use it |
|---|---|
| dynamic programming | This is a dynamic programming problem. |
| memoization | I can speed it up with memoization. |
| overlapping subproblems | It has overlapping subproblems. |
| base case | The base case is an empty array. |
| recurrence | Let me write down the recurrence. |

**Further reading:** [Dynamic programming (Wikipedia)](https://en.wikipedia.org/wiki/Dynamic_programming) · [Kadane (Wikipedia)](https://en.wikipedia.org/wiki/Maximum_subarray_problem) · [std::next_permutation](https://en.cppreference.com/w/cpp/algorithm/next_permutation)
