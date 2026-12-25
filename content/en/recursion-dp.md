# Recursion and dynamic programming
@hook Dynamic programming sounds scary, but it is just recursion with a memory. If you can write down the recursive formula, the rest is almost mechanical.

## Overview

You are standing in a very long line and want to know your position. You cannot see the front, so you ask the person before you: "what number are you?". They do not know either and ask the person before them. The very first person can answer at once: "I am number 1". The answer travels back, and everybody adds 1.

That is **recursion**: solve a big problem by having the same problem solved in a smaller size.

The trouble is that sometimes the same question is asked millions of times. **Dynamic programming** (DP) adds just one thing: once a question has been answered, **write the answer down**.

```map
Recursion :: A function that calls itself on a smaller problem.
Backtracking :: Try a choice, go on, then undo it to try another.
Memoization :: Recursion with a memory, nothing is computed twice.
Filling a table :: A loop that goes from small problems to large ones.
Two-dimensional tables :: When a subproblem needs two numbers to describe it.
Greedy algorithms :: Take what looks best right now, and when you may do so.
```

## 1. Recursion

### What it is

A function that calls itself. Every recursive function has exactly two parts:

- The **base case**: the problem is small enough to answer at once, with no further call.
- The **recursive step**: reduce it to a **smaller** problem, then combine the result.

```diagram recursion-calls
1. To compute `fact(3)` you need `fact(2)`. This call stops and waits.
2. `fact(2)` cannot answer yet either and waits for `fact(1)`.
3. `fact(1)` is the base case and answers at once.
4. With that answer, `fact(2)` finishes what it had started: 2 times 1.
5. Finally `fact(3)` can compute 3 times 2. The first call is the last to finish.
```

### How to use it

Print something on the way in and on the way out to see exactly what the picture shows:

```cpp run
#include <iostream>
#include <string>

long fact(int n, int depth = 0) {
    std::string pad(depth * 2, ' ');
    std::cout << pad << "fact(" << n << ")?\n";
    long r = n <= 1 ? 1 : n * fact(n - 1, depth + 1);
    std::cout << pad << "= " << r << "\n";
    return r;
}

int main() { fact(3); }
```
```output
fact(3)?
  fact(2)?
    fact(1)?
    = 1
  = 2
= 6
```

**How to write a recursive function:** do not follow every single call. Write the base case, then *assume that the function already works for smaller problems*, and only take care of combining.

### Under the hood

Every unfinished call keeps a [stack frame](#/en/l/stack-frame). Recursion `n` levels deep takes O(n) of stack, and a few hundred thousand levels can crash the program.

Any recursion can be rewritten as a loop with your own `std::stack`. When the recursive call is the **last** thing the function does (*tail recursion*), the compiler may turn it into a loop by itself. But C++ does not guarantee that.

### When to use it

When the data or the problem is nested: trees, folders, expressions with parentheses, divide and conquer. For walking through a sequence from start to end, a loop is clearer.

### Common mistakes

**No base case, or stepping past it.** `if (n == 1) return 1;` looks fine until somebody calls it with `n = 0`: it goes to -1, -2... and overflows the stack. Always try the smallest possible value.

**The subproblem does not get smaller.** Calling again with the same `n` never ends.

## 2. Backtracking

### What it is

**Backtracking** is recursion that *tries every possibility*. In each step: make a choice, go on, then **undo** it to try another. It is like walking through a maze with pebbles: at a dead end you pick up the pebbles and go back.

As an example, list all subsets of `{1, 2, 3}`. For each number there are exactly two choices: take it or leave it.

```diagram backtrack-tree
1. Each level is one question. A solid line means "take it", a dashed line means "leave it".
2. Take all three numbers and arrive at the first leaf, 123.
3. Go back one step, give back the 3, and follow the branch "leave 3": 12.
4. Go back two steps, give back the 2, and ask about 3 once more: 13.
5. The whole tree has been visited. Three questions with two choices each make 2 × 2 × 2 = 8 subsets.
```

### How to use it

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

void go(const std::vector<int>& a, std::size_t i, std::vector<int>& chosen) {
    if (i == a.size()) {                          // every number has been decided
        if (chosen.empty()) std::cout << "-";
        for (int x : chosen) std::cout << x;
        std::cout << " ";
        return;
    }
    chosen.push_back(a[i]);                       // choose
    go(a, i + 1, chosen);                         // go on
    chosen.pop_back();                            // undo
    go(a, i + 1, chosen);                         // the branch without a[i]
}

int main() {
    std::vector<int> chosen;
    go({1, 2, 3}, 0, chosen);
    std::cout << "\n";
}
```
```output
123 12 13 1 23 2 3 - 
```

The three lines "choose, go on, undo" are the frame of every backtracking solution.

### When to use it

When the task says "list all" or "find every way" and `n` is small. The number of possibilities usually grows exponentially: 20 numbers already have more than a million subsets.

That is why the most valuable part is **pruning**: as soon as something is certain to fail, drop it and do not go on. The classic example is to place `n` queens on an `n × n` chessboard so that no queen can take another:

```cpp run
#include <iostream>
#include <vector>
using Flags = std::vector<bool>;

int place(int row, int n, Flags& col, Flags& up, Flags& down) {
    if (row == n) return 1;                       // a queen in every row: one way
    int ways = 0;
    for (int c = 0; c < n; ++c) {
        // attacked: cut this branch
        if (col[c] || up[row + c] || down[row - c + n]) continue;
        col[c] = up[row + c] = down[row - c + n] = true;
        ways += place(row + 1, n, col, up, down);
        col[c] = up[row + c] = down[row - c + n] = false;                // undo
    }
    return ways;
}

int main() {
    for (int n : {4, 6, 8}) {
        Flags col(n), up(2 * n), down(2 * n + 1);
        std::cout << n << ": " << place(0, n, col, up, down) << "\n";
    }
}
```
```output
4: 2
6: 4
8: 92
```

Each diagonal is identified by a single number: cells on the same rising diagonal have the same `row + c`, cells on the same falling diagonal have the same `row - c`.

### Common mistakes

**Forgetting to undo.** If you push into `chosen` without `pop_back`, the next branch carries the data of the previous one. The result is wrong and no error is reported.

**Passing `chosen` by value so that nothing has to be undone.** Correct, but every call copies the whole array. Pass a reference and undo.

## 3. Memoization

### What it is

The problem: you climb `n` stairs, 1 or 2 at a time. How many ways are there? The last move comes either from step `n - 1` or from step `n - 2`. So `f(n) = f(n - 1) + f(n - 2)`.

Turning this formula directly into recursion is correct but terribly slow, because the same question is asked again and again:

```diagram dp-table
1. Count the ways to climb 5 stairs, taking 1 or 2 at a time. Plain recursion computes the same subproblem again and again.
2. Instead, make a table and fill in the base cases: 1 way for step 1, 2 ways for step 2.
3. Each cell is the sum of the previous two. Every subproblem is computed exactly once.
4. Look at the formula again: each cell needs only the two before it, so you do not have to keep the whole table.
```

**Memoization** is the cure with the least effort: keep the recursive function and give it a notebook. Look into the notebook before computing, and write the result down afterwards.

### How to use it

```cpp run
#include <iostream>
#include <vector>

long calls = 0;

long naive(int n) {
    ++calls;
    return n <= 2 ? n : naive(n - 1) + naive(n - 2);
}
long memo(int n, std::vector<long>& book) {
    ++calls;
    if (n <= 2) return n;
    if (book[n]) return book[n];                       // already in the book
    return book[n] = memo(n - 1, book) + memo(n - 2, book);
}

int main() {
    long a = naive(30);
    std::cout << a << " after " << calls << " calls\n";
    calls = 0;
    std::vector<long> book(31);
    long b = memo(30, book);
    std::cout << b << " after " << calls << " calls\n";
}
```
```output
1346269 after 1664079 calls
1346269 after 57 calls
```

From more than 1.6 million calls down to **57**, just by adding two lines.

### Under the hood

The complexity of DP always follows one formula: **number of different subproblems × work per subproblem**. Here there are `n` subproblems with one addition each, so O(n). Plain recursion is around O(1.6ⁿ).

### When to use it

Two conditions must hold:

1. **Overlapping subproblems**: the same subproblem comes up several times. Merge sort does not have this, because each piece appears only once, so a notebook would not help.
2. **Optimal substructure**: the best answer to the large problem can be built from the best answers to its subproblems.

### Common mistakes

**Using a valid value to mean "not computed yet".** Above, 0 means there is no answer yet, and that is fine because the answer is always greater than 0. If 0 is a possible answer, it would be computed again every time. In that case start with -1 or use `std::optional`.

## 4. Filling a table

### What it is

Memoization goes from the large problem down. **Filling a table** (bottom-up) does the opposite: a loop fills in the smallest problems first. Whenever a cell is needed, it is already there.

### How to use it

The problem: given some kinds of coins, what is the smallest number of coins that adds up to exactly `x`? Follow **five steps**:

1. **State**: say in one full sentence what `dp[x]` means. Here: the smallest number of coins that adds up to exactly `x`.
2. **Formula**: if the last coin is `c`, the coins before it add up to `x - c`. So `dp[x]` is the smallest `dp[x - c] + 1`.
3. **Base**: `dp[0] = 0`, no coin is needed.
4. **Order**: from small to large, because `x - c` is always less than `x`.
5. **Answer**: it is in `dp[amount]`.

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

int fewestCoins(const std::vector<int>& coins, int amount) {
    const int INF = amount + 1;  // larger than any real answer
    std::vector<int> dp(amount + 1, INF);
    dp[0] = 0;
    for (int x = 1; x <= amount; ++x)
        for (int c : coins)
            if (c <= x) dp[x] = std::min(dp[x], dp[x - c] + 1);
    for (int v : dp) std::cout << (v == INF ? std::string("-") : std::to_string(v)) << " ";
    return dp[amount] == INF ? -1 : dp[amount];
}

int main() {
    int a = fewestCoins({1, 3, 4}, 6);
    std::cout << "=> " << a << "\n";
    int b = fewestCoins({5}, 7);
    std::cout << "=> " << b << "\n";
}
```
```output
0 1 2 1 1 2 2 => 2
0 - - - - 1 - - => -1
```

Read the last cell of the first line: to reach 6, the last coin can be 1 (5 is left, which takes 2 coins), 3 (3 is left, 1 coin) or 4 (2 is left, 2 coins). The best way comes from cell 3: 1 + 1 = **2** coins.

### Under the hood

Compared with memoization, filling a table needs no stack and no function calls, and it moves sequentially, which suits the cache. It also lets you **drop most of the table**: if the formula only looks at a few previous cells, keeping just those is enough. The stairs need only two variables, O(1) memory.

### When to use it

| | Memoization (top-down) | Table (bottom-up) |
|---|---|---|
| Ease of writing | easier, close to the formula | you must work out the order |
| Subproblems | only those that are needed | all of them |
| Stack | uses it | does not |
| Saving memory | hard | easy |

### Common mistakes

**Using `INT_MAX` as infinity and adding 1.** Signed overflow is UB. Use a value that is just large enough, like `amount + 1` above.

**The wrong direction in the knapsack problem.** If each item can be taken only **once** and the table has one dimension, go through the capacities **from large to small**. Going upwards, the cell `dp[w - weight]` may already include this item, so it would be taken several times. The coin problem is the opposite: coins may be taken many times, so go from small to large.

## 5. Two-dimensional tables

### What it is

For problems where one number is not enough to describe a subproblem. The typical case has **two strings**: find the longest common subsequence (LCS), a sequence of characters that appears in both in the same order but not necessarily side by side. `git diff` is based on this problem.

`dp[i][j]` is the answer when you only look at the first `i` characters of the first string and the first `j` characters of the second.

```diagram lcs-grid
1. Compare `ABCD` (down) with `ACBD` (across). Row 0 and column 0 mean that one string is still empty, so the answer is 0.
2. The two characters are **equal**: use both, so take the cell diagonally up and left and add 1.
3. The two characters are **different**: one of them has to go, so take the larger of the cell above and the cell to the left.
4. The last cell is the answer for both strings.
```

### How to use it

```cpp run
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <string>
#include <vector>

int lcs(const std::string& a, const std::string& b) {
    std::vector<std::vector<int>> dp(a.size() + 1, std::vector<int>(b.size() + 1, 0));
    for (std::size_t i = 1; i <= a.size(); ++i)
        for (std::size_t j = 1; j <= b.size(); ++j)
            if (a[i - 1] == b[j - 1]) dp[i][j] = dp[i - 1][j - 1] + 1;
            else dp[i][j] = std::max(dp[i - 1][j], dp[i][j - 1]);
    return dp[a.size()][b.size()];
}

int main() { std::cout << lcs("ABCD", "ACBD") << " " << lcs("interview", "internet") << "\n"; }
```
```output
3 6
```

`interview` and `internet` share `intere`: in both words there is an `e` after the `r`.

### When to use it

- Two strings or two sequences: LCS, or the smallest number of edits that turns one string into another (*edit distance*).
- Grid maps: the number of paths, the path with the smallest sum.
- One sequence plus a limit: the knapsack is `dp[item][capacity]`.

### Common mistakes

**Mixing up table indexes and string indexes.** The table has an extra row 0 and column 0, so cell `dp[i][j]` belongs to the characters `a[i - 1]` and `b[j - 1]`.

**Wanting to know *which* sequence it is, not just *how long*, after dropping most of the table.** You need the whole table and walk back from the last cell: wherever you go diagonally, that character was chosen.

## 6. Greedy algorithms

### What it is

**Greedy** means taking what looks best **right now** in every step and never reconsidering. It is much faster and shorter than DP. The problem is that it is often **wrong**.

Pay 6 with coins of 1, 3 and 4. Greedy takes the largest coin first: 4 + 1 + 1, which is 3 coins. The right answer is 3 + 3, which is 2 coins.

### How to use it

For some problems greedy is right. For example: one meeting room and many meetings that overlap. What is the **largest number** of meetings that fit? Take the one that **ends earliest** first:

```cpp run
#include <algorithm>
#include <iostream>
#include <utility>
#include <vector>

int mostMeetings(std::vector<std::pair<int, int>> m) {  // {start, end}
    std::sort(m.begin(), m.end(), [](const auto& a, const auto& b) { return a.second < b.second; });
    int count = 0, freeAt = 0;
    for (auto [start, end] : m)
        if (start >= freeAt) {  // the room is free
            ++count;
            freeAt = end;
        }
    return count;
}

int main() {
    std::cout << mostMeetings({{1, 4}, {3, 5}, {0, 6}, {5, 7}, {3, 9}, {6, 10}, {8, 11}, {12, 16}}) << "\n";
}
```
```output
4
```

The four meetings are 1–4, 5–7, 8–11 and 12–16.

### When to use it

When you can **prove** it. The usual way is an *exchange argument*: take any optimal answer, replace its first choice with the greedy choice, and show that it does not get worse. For the meeting room: if you replace the first meeting by the one that ends earliest, the room is free *no later than before*, so all the following meetings still fit.

Famous greedy algorithms: Dijkstra, Kruskal, Prim, Huffman coding.

### Common mistakes

**Trusting that it "sounds reasonable".** For the meeting room, taking the *shortest* meeting first also sounds reasonable but is wrong: a short meeting that lies across the border of two long ones rules out both. Before you write code, try to find a small counterexample. Only if you cannot find one, try to prove it.

## 7. Putting it together

| | Divide and conquer | Dynamic programming | Greedy | Backtracking |
|---|---|---|---|---|
| Subproblems | independent | overlapping | just one | every choice |
| Example | merge sort | knapsack, LCS | meeting room | subsets, n queens |
| Complexity | usually O(n log n) | number of subproblems × work for each | usually O(n log n) | usually exponential |
| Always optimal | – | yes | only if proved | yes |

| The task says | Try |
|---|---|
| "how many ways" | DP with addition |
| "largest, smallest", with a choice in each step | DP with min or max |
| "list all" | backtracking |
| two strings | two-dimensional DP |
| `n` ≤ 20 | backtracking, or DP over subsets |

**From recursion to the shortest version.** This is the order in which to present it in an interview. The problem: starting at the top left corner of a grid and moving only right or down, how many paths lead to the bottom right corner?

```cpp run
#include <iostream>
#include <vector>
using Table = std::vector<std::vector<long>>;

long slow(int r, int c) {                              // 1. the formula
    return r == 0 || c == 0 ? 1 : slow(r - 1, c) + slow(r, c - 1);
}
long memo(int r, int c, Table& book) {                 // 2. add a book
    if (r == 0 || c == 0) return 1;
    long& x = book[r][c];
    if (x == 0) x = memo(r - 1, c, book) + memo(r, c - 1, book);
    return x;
}
long oneRow(int r, int c) {                            // 3. keep a single row
    std::vector<long> row(c + 1, 1);
    for (int i = 1; i <= r; ++i)
        for (int j = 1; j <= c; ++j)
            row[j] += row[j - 1];  // up (old value) + left (new value)
    return row[c];
}

int main() {
    Table book(10, std::vector<long>(10));
    std::cout << slow(9, 9) << " " << memo(9, 9, book) << " " << oneRow(9, 9) << "\n";
}
```
```output
48620 48620 48620
```

| Version | Time | Memory |
|---|---|---|
| plain formula | exponential | O(r + c) of stack |
| with a notebook | O(r · c) | O(r · c) |
| a single row | O(r · c) | O(c) |

The third version is worth a closer look. Before it is overwritten, `row[j]` still holds the value from the **row above**. `row[j - 1]` has just been computed, so it belongs to **this row**. Adding the two is exactly "the cell above plus the cell to the left".

The hardest part is always step 1, choosing the state. If the formula gets messy, usually the state is not right yet, rather than your arithmetic.

## 8. Interview questions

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

## 9. Before you walk into the interview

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
