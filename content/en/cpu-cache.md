# Caches, pipelines and branch prediction
@hook Two pieces of code with the same Big-O can differ by 10x just because of the order in which they read memory. This topic shows that you understand the machine and not only the language.

## 1. Definition and how it works

- **Cache**: a small, fast memory inside the CPU holding copies of recently used data.
- **Cache line**: the unit of loading, usually **64 bytes**. Reading 1 byte still brings in all 64.
- **Locality**: programs tend to reuse data they just used (temporal) and data nearby (spatial). Caches depend on this.

```diagram cache-levels
1. The CPU needs `a[0]`. The first time, all three levels miss and it goes all the way to RAM.
2. RAM returns the whole cache line, holding 16 adjacent `int`s.
3. The next 15 reads hit L1. The CPU also loads the following lines ahead of time (**prefetching**).
4. Going down a column: every read jumps to another line and the rest is wasted.
```

### Under the hood: pipelines and branch prediction

A CPU does not finish one instruction before starting the next. It splits instructions into overlapping steps (a **pipeline**), runs several per cycle, and may **reorder** those that do not depend on each other.

At an `if`, the CPU does not know the outcome yet, so it **guesses** and runs ahead. A right guess is almost free. A wrong one throws that work away and costs about 15–20 cycles. Random data is hard to predict; sorted data is easy.

```cpp run varies
#include <chrono>
#include <iostream>
#include <vector>

int main() {
    const int n = 2048;
    std::vector<int> a(n * n, 1);
    auto measure = [&](bool byRow) {
        auto start = std::chrono::steady_clock::now();
        long long sum = 0;
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j)
                sum += byRow ? a[i * n + j] : a[j * n + i];    // same number of additions
        auto us = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now() - start);
        std::cout << (byRow ? "row    " : "column ") << sum << "  " << us.count() << " us\n";
    };
    measure(true);
    measure(false);
}
```

Press Run to see it: same sum, same O(n²), but going by column is several times slower. The numbers change from run to run.

### Laying out data: AoS and SoA

- **AoS** (array of structs): each element is a complete struct.
- **SoA** (struct of arrays): each field is its own array.

```cpp run
#include <iostream>
#include <vector>

struct Particle {                  // AoS
    float x, y, z;
    char name[52];
};

struct Particles {                 // SoA
    std::vector<float> x, y, z;
};

int main() {
    const int line = 64;
    std::cout << sizeof(Particle) << "\n";
    std::cout << line / sizeof(Particle) << " x per line (AoS)\n";
    std::cout << line / sizeof(float) << " x per line (SoA)\n";
}
```
```output
64
1 x per line (AoS)
16 x per line (SoA)
```

If a loop only needs `x`, SoA loads 16 times less, and the compiler can use SIMD instructions more easily.

## 2. Usage and pitfalls

- Choose `std::vector` by default: the data is contiguous and prefetching works well.
- Walk two-dimensional arrays by row, because C++ stores them by row.
- Separate frequently used (hot) fields from rarely used (cold) ones.
- Measure before changing: `perf stat -e cache-misses,branch-misses ./app`.

### Mistake 1: looking only at Big-O

Erasing in the middle of a `std::list` is O(1), but **finding** the spot means hopping through nodes, each a possible cache miss. For a few thousand small elements, `vector` usually still wins.

### Mistake 2: measuring an unoptimized build

Measuring at `-O0` measures the debug build. Always measure with `-O2`, run several times, and use the result so the compiler does not remove the loop.

### Mistake 3: false sharing

Two threads write two **different** variables in the **same** cache line. The line bounces between cores, and it runs slower than a single thread. Separate them with `alignas(64)`.

### Mistake 4: optimizing branches too early

Writing unreadable code to avoid an `if` when the CPU already predicts it 99% of the time. Do it only when `branch-misses` shows a problem.

## 3. Comparison

| | L1 | L2 | L3 | RAM |
|---|---|---|---|---|
| Typical size | 32–48 KB | 0.5–2 MB | 8–100 MB | GBs |
| Latency | 4–5 cycles | 12–16 | 40–70 | 200 or more |
| Belongs to | each core | each core | shared | shared |

| | AoS | SoA |
|---|---|---|
| One field of many elements | wastes cache | excellent |
| All fields of one element | excellent | several loads |
| Writing the code | natural | longer |
| SIMD | hard | easy |

| | Cache miss | TLB miss | Page fault |
|---|---|---|---|
| What is missing | the data | the address translation | the page in RAM |
| Handled by | hardware | usually hardware | the operating system |
| Cost | up to ~100 ns | tens of cycles | ~1 µs to several ms |

## 4. Interview questions

### [cc-why] [fresher] Why does a CPU need caches?
@short
Because RAM is one to two hundred times slower than the CPU. A cache is a small, fast memory inside the CPU that keeps recently used data and data near it. Programs usually reuse that data, so most reads never go out to RAM.
@detail
There are several levels because a memory cannot be both very large and very fast: L1 is the smallest and fastest, L3 is larger and slower.
@follow Why not make L1 huge? :: The larger a cache is, the longer lookups and signals take, and it costs area and power. Several levels are the compromise.
@trap Saying the cache is part of RAM.
@key
- RAM is much slower
- keeps recent and nearby data
- L1, L2, L3

### [cc-line] [fresher] What is a cache line?
@short
It is the smallest unit moved between RAM and the cache, usually 64 bytes. When you read one int, the CPU loads the 64 bytes around it, so the 15 neighbouring ints are almost free. That is why walking an array in order is so fast.
@detail
Some CPUs use 128 bytes, such as Apple's M series. C++17 has `std::hardware_destructive_interference_size`.
@follow What if an 8-byte object straddles two lines? :: Both lines must be read. Proper alignment of basic types avoids that.
@trap Saying the CPU loads exactly the bytes it needs.
@key
- 64 bytes
- the whole line is loaded
- contiguous data benefits

### [cc-row-col] [junior] Is it faster to walk a 2D array by row or by column, and why?
@short
By row, because C++ stores the elements of a row next to each other. Reading by row uses all 16 ints of each cache line, and the CPU can predict and prefetch. Reading by column jumps to a different line each time, so on a large matrix nearly every read misses. Both are O(n²), but they can differ by 5 to 10 times.
@detail
If the matrix is small enough to fit in L1, you see no difference.

Fortran and MATLAB store by column, so there it is the other way round.
@follow How do you speed up matrix multiplication? :: Reorder the loops to i, k, j so the innermost loop walks along rows. For large matrices, work in blocks that fit in the cache.
@trap Saying "they are the same because both are O(n²)".
@key
- C++ stores by row
- 16 ints per line
- prefetching
- same Big-O, different time

### [cc-vector-list] [junior] Why is vector usually faster than list, even though list inserts in O(1)?
@short
Because vector elements are contiguous, so they benefit from cache lines and prefetching. List nodes are scattered over the heap: each step can be a cache miss, and the CPU must finish reading one pointer before it knows the next address. Each node also costs two extra pointers and one allocation.
@detail
O(1) insertion only holds when you already have an iterator at the spot. Finding it is still O(n) with a very large constant.
@follow So when does list win? :: When elements are large or cannot be moved, when iterators must stay valid, or when you splice between lists. An LRU cache is an example.
@trap Talking only about Big-O.
@key
- contiguous, prefetching
- list: a cache miss per step
- finding the spot is still O(n)

### [cc-branch] [middle] What is branch prediction, and why can processing a sorted array be faster?
@short
The CPU works in a pipeline, so it has to guess the result of an if before knowing it. A right guess costs nothing; a wrong one discards the work and costs about 15 to 20 cycles. On a sorted array the condition is false for a long run and then true for a long run, which is easy to predict. On random data about half the guesses are wrong.
@detail
The compiler may replace the branch with a `cmov` or SIMD instructions, and then sorting makes no difference. So look at the assembly or measure.
@follow How do you reduce mispredictions? :: Split the cases before the loop, use arithmetic instead of an if, or a lookup table. C++20 has [[likely]] and [[unlikely]], which mostly help the compiler lay out the code.
@trap Saying "because a sorted array fits the cache better".
@key
- the pipeline must guess
- a miss costs 15–20 cycles
- sorted is predictable
- cmov removes the difference

### [cc-false-sharing] [middle] What is false sharing, and how do you find and fix it?
@short
It happens when two threads write two different variables in the same cache line. To write, a core must take ownership of the whole line, so the line keeps bouncing even though no data is really shared. The results are correct, just slow. I fix it with alignas(64), or by giving each thread a local variable and adding them up at the end.
@detail
Find it with `perf c2c`. A sign: adding threads makes it slower although there are no locks.

The classic case is an array `int count[NUM_THREADS]`.
@follow Does it happen if two threads only read the line? :: No. Each core keeps its own copy in the shared state. Only a write forces the others to drop theirs.
@trap Saying false sharing is a data race or gives wrong results.
@key
- different variables, same line
- fighting for write ownership
- slow, not wrong
- alignas(64), local variables

### [cc-profile] [senior] A loop is unusually slow. How do you find out why?
@short
I measure an optimized build first: perf record to find the hot function, then perf stat for instructions per cycle, cache misses and branch misses. Low instructions per cycle with many cache misses points to data layout; many branch misses point to the conditions. If both look fine, the problem is the algorithm. I change one thing at a time and measure again.
@detail
For microbenchmarks use Google Benchmark, whose `DoNotOptimize` stops the compiler from removing the work. Fix the CPU frequency and pin to one core for stable numbers.
@follow How can a microbenchmark mislead you? :: The data is already in the cache and the branches are well learned. In the real program other code competes for the cache, so the result can be very different.
@trap Guessing the cause and changing code before measuring.
@key
- perf record, perf stat
- IPC, cache misses, branch misses
- change one thing, measure again
- beware of microbenchmarks

### [cc-layout] [senior] How would you lay out data for a system that processes millions of objects per frame?
@short
I start from the access pattern: which fields the hot loop needs. I split those into separate arrays, SoA style, and keep rarely used parts elsewhere. I use indices instead of pointers so data stays contiguous and smaller. I group objects of the same type and process them in batches instead of making a virtual call per pointer. Then I measure to confirm.
@detail
This is the idea of *data-oriented design*, and how game engines implement ECS.

A hybrid is AoSoA: blocks of 8 or 16 elements, which suits SIMD while keeping fields close.
@follow What does it cost? :: The code is harder to read and change, and adding or removing an element must keep several arrays in sync. It is only worth it in parts measured to be hot.
@trap Applying SoA to the whole program.
@key
- from the access pattern
- split hot and cold
- indices instead of pointers
- process in batches
- measure

## 5. Before you walk into the interview

**Five things to remember**

1. A cache line is usually 64 bytes; reading 1 byte loads the whole line.
2. L1 takes about 1 ns, RAM about 80–100 ns.
3. Walk by row; use `vector` by default.
4. A branch misprediction costs 15–20 cycles.
5. False sharing: different variables, same line, slow but not wrong.

**Useful phrases**

| Term | How to use it |
|---|---|
| cache (sounds like "cash") | The data is already in the cache. |
| locality | Vectors have good spatial locality. |
| branch misprediction | A branch misprediction flushes the pipeline. |
| contiguous | The elements are contiguous in memory. |
| to profile | I would profile it before changing anything. |

**Further reading:** [What Every Programmer Should Know About Memory](https://people.freebsd.org/~lstewart/articles/cpumemory.pdf) · [Agner Fog: optimization manuals](https://www.agner.org/optimize/) · [Core Guidelines: Performance](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-performance)
