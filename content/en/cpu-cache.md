# Caches, pipelines and branch prediction
@hook Two pieces of code with the same Big-O can differ by a factor of 10, just because of the order in which they read memory. This topic shows that you understand the machine, not only the language.

## Overview

Two functions add up all the numbers in a large matrix. Same number of additions, same O(n²), same result. Yet one is several times slower than the other. The only difference is **the order in which they read memory**.

The reason: a CPU computes very fast, but getting data from RAM is very slow. While it waits for a single read from RAM, a CPU could do a few hundred calculations.

Imagine you are cooking. Things on the counter are within reach. Things in the fridge are a few steps away. The supermarket takes half a morning. Nobody drives to the supermarket for **one** egg and then goes back for the second: you buy the whole carton. The CPU treats RAM in exactly the same way.

```map
Caches and cache lines :: A small, fast store inside the CPU, filled 64 bytes at a time.
Locality :: Reading neighbours is fast, jumping around is slow.
AoS and SoA :: Arrange data the way the loop uses it.
Pipelines and branch prediction :: The CPU guesses the result of an if and runs ahead.
False sharing :: Two threads fighting over one cache line.
Measuring performance :: Find the slow spot before you fix anything.
```

## 1. Caches and cache lines

### What it is

A **cache** is a small but very fast memory right inside the CPU. It keeps **copies** of recently used data, so that the next access does not have to go to RAM.

- **Cache hit**: the data is already in the cache.
- **Cache miss**: it is not there, so the CPU has to look one level further away.
- **Cache line**: the smallest unit that is loaded, usually **64 bytes**. Reading a single byte brings in all 64 bytes around it. This is the carton of eggs.

```diagram cache-levels
1. The CPU needs `a[0]`. The first time, none of the three cache levels has it and it goes all the way to RAM.
2. RAM returns **the whole cache line** holding 16 adjacent `int`s, not just one number.
3. The next 15 reads are found in L1, almost for free.
4. If you use only one number and then jump to another line, 64 bytes are loaded and 4 are used. The rest is wasted.
```

### How to use it

You do not give orders to the cache. The hardware takes care of everything. Your job is to know which pieces of data share **the same line**. Divide the address by 64 and you get the number of the line:

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    alignas(64) int a[40] = {};       // starts exactly at a line
    auto lineOf = [&](int i) {
        auto here = reinterpret_cast<std::uintptr_t>(&a[i]);
        auto first = reinterpret_cast<std::uintptr_t>(&a[0]);
        return here / 64 - first / 64;
    };
    for (int i : {0, 1, 15, 16, 31, 32})
        std::cout << "a[" << i << "] line " << lineOf(i) << "\n";
}
```
```output
a[0] line 0
a[1] line 0
a[15] line 0
a[16] line 1
a[31] line 1
a[32] line 2
```

An `int` has 4 bytes, so one line holds exactly 16 of them. Reading `a[0]` pulls the 15 numbers after it into the cache as well. `a[16]` is already on the next line.

### Under the hood

There are several levels of cache. The closer to the core, the smaller and the faster:

| | L1 | L2 | L3 | RAM |
|---|---|---|---|---|
| Typical size | 32–48 KB | 0.5–2 MB | 8–100 MB | many GB |
| Latency (CPU cycles) | 4–5 | 12–16 | 40–70 | 200 or more |
| Belongs to | one core | one core | shared by the cores | shared |

**Why not make L1 really big?** The bigger the store, the longer it takes to find something in it. It also costs chip area and power. Several levels are the compromise: the things used most often sit in the fastest store.

**When the cache is full**, a line that has not been used for a while is pushed out to make room. **On a write**, the CPU loads the line into the cache and changes the copy there. RAM is usually updated later, when the line is pushed out.

There are three reasons for a cache miss, and interviewers sometimes ask for their names:

- **Compulsory**: the very first touch, nobody has loaded the data yet.
- **Capacity**: the data in use is larger than the cache, so one piece pushes out another.
- **Conflict**: each line may only be placed in a few spots, so two lines can fight over a spot although the cache has room elsewhere.

### When to use it

Every program uses the cache, there is nothing to switch on. You need to *think* about it when a loop runs very often over a large block of data, from a few hundred KB upwards. With a few dozen elements everything fits into L1 and any approach is fast.

### Common mistakes

**Thinking that reading little costs little.** Reading 1 byte in each of 1000 distant places costs 1000 loads. Reading 16,000 adjacent `int`s also touches just 1000 lines, and there the CPU even loads ahead for you.

**Forgetting that code lives in the cache too.** L1 has two halves: one for data and one for instructions. A function that is duplicated too often (by templates or forced inlining) can overflow the instruction half and become slower.

## 2. Locality

### What it is

A cache only helps because programs usually have two habits, together called **locality**:

- **In time**: what was just used will soon be used again. For example a loop counter.
- **In space**: after one place, the place next to it will be used. For example walking through an array.

Code that follows both habits is called *cache friendly*.

### How to use it

C++ stores two-dimensional arrays **row by row**: all of row 0, then row 1. So going along a row is one smooth walk, while going down a column jumps over a whole row with every step.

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
                // same number of additions
                sum += byRow ? a[i * n + j] : a[j * n + i];
        auto us = std::chrono::duration_cast<std::chrono::microseconds>(
            std::chrono::steady_clock::now() - start);
        std::cout << (byRow ? "row    " : "column ") << sum << "  " << us.count() << " us\n";
    };
    measure(true);
    measure(false);
}
```

Press Run. Both lines show **the same sum**, but the microseconds are far apart. The numbers change from run to run and from machine to machine.

Explained in cache lines: along a row, only every 16th read has to load a line. Down a column, each read is `2048 * 4 = 8192` bytes away from the previous one, so every single read lands on a different line. By the time you come back for the next column, the old line has long been pushed out of L1.

### Under the hood

**Prefetching.** The CPU has a unit that watches the addresses you read. When it sees you walking in even steps, it **loads the following lines in advance**, before you ask for them. That is why walking through an array hardly ever waits for RAM.

**Why a `list` does not benefit.** To know where the next node is, the CPU must first finish reading this node, because the address is stored **inside** it. There is nothing to guess, it can only wait for one node after the other. This kind of access is called *pointer chasing*.

```cpp run varies
#include <chrono>
#include <iostream>
#include <list>
#include <random>
#include <vector>

template <class C>
void measure(const char* name, const C& c) {
    auto start = std::chrono::steady_clock::now();
    long long sum = 0;
    for (int x : c) sum += x;
    auto us = std::chrono::duration_cast<std::chrono::microseconds>(
        std::chrono::steady_clock::now() - start);
    std::cout << name << " " << sum << "  " << us.count() << " us\n";
}

int main() {
    std::mt19937 rng(1);
    std::list<int> l;
    for (int i = 0; i < 200000; ++i) l.push_back(rng() % 1000);
    l.sort();  // only relinks: the nodes stay where they are
    std::vector<int> v(l.begin(), l.end());    // same content, same order
    measure("vector", v);
    measure("list  ", l);
}
```

The same numbers in both. After `sort()`, nodes that are neighbours in the list are scattered in RAM, just like in a list that has seen many insertions and removals in a real program.

### When to use it

- Choose `std::vector` by default. Its elements are adjacent, so both the cache line and prefetching work for you.
- Let the innermost loop follow the direction in which the data lies. Matrix multiplication is the classic example, and swapping two `for` loops is all it takes:

```cpp
// slow: with k innermost, b[k][j] walks down a column
for (int i = 0; i < n; ++i)
    for (int j = 0; j < n; ++j)
        for (int k = 0; k < n; ++k) c[i][j] += a[i][k] * b[k][j];

// fast: with j innermost, both c and b walk along rows
for (int i = 0; i < n; ++i)
    for (int k = 0; k < n; ++k)
        for (int j = 0; j < n; ++j) c[i][j] += a[i][k] * b[k][j];
```

For very large matrices, split them into blocks that fit into the cache and multiply block by block (*cache blocking*).

### Common mistakes

**Looking only at Big-O.** Erasing in the middle of a `std::list` is O(1), but first you have to **find** the place, and every step on the way may be a wait for RAM. A `vector` has to shift elements, but shifting one contiguous block is very fast. With a few thousand small elements, `vector` usually still wins.

**`vector<vector<int>>` for a matrix.** Every row is a separate allocation, so the rows are scattered. Use one flat `vector<int>` and compute the index `i * cols + j`, as in the example above.

## 3. AoS and SoA

### What it is

The same data can be arranged in two ways:

- **AoS** (array of structs): each element sits together with all of its fields. This is the natural way to write it.
- **SoA** (struct of arrays): each field is an array of its own. All `x` are adjacent, all `y` are adjacent.

An everyday example: AoS is a folder with one sheet per person, holding name, age and address. SoA is three separate lists: names, ages, addresses. To compute the average age of the whole company, the second arrangement is much quicker to read.

```diagram aos-soa
1. AoS: each object is 64 bytes and fills a whole cache line.
2. The loop only needs `x`, but to get 3 values of `x` it has to load all 3 lines. The gray part is loaded and thrown away.
3. SoA: one line holds 16 adjacent values of `x`. Not a single byte is wasted.
```

### How to use it

```cpp run
#include <iostream>
#include <vector>

struct Particle {                      // AoS
    float x, y, z;
    char name[52];
};

struct Particles {                     // SoA
    std::vector<float> x, y, z;
};

int main() {
    const std::size_t n = 1000, line = 64;
    std::cout << sizeof(Particle) << " bytes each\n";
    std::cout << "AoS: " << n * sizeof(Particle) / line << " lines\n";
    std::cout << "SoA: " << (n * sizeof(float) + line - 1) / line << " lines\n";
}
```
```output
64 bytes each
AoS: 1000 lines
SoA: 63 lines
```

The last two lines are the number of cache lines that must be loaded to read `x` of 1000 particles. Almost 16 times fewer, just by arranging the data differently.

### Under the hood

**SIMD.** CPUs have instructions that do one calculation on 4, 8 or 16 numbers at once, provided those numbers are **adjacent**. With SoA the compiler can use these instructions by itself for simple loops. With AoS there are 60 bytes between two values of `x`, which makes it very hard.

**The middle way: separate hot from cold.** You do not always have to change everything to SoA. Often it is enough to move the **rarely used** fields elsewhere:

```cpp
struct PlayerHot {            // the per-frame loop only touches this
    float x, y, vx, vy;
    int cold;                 // index into the PlayerCold array
};                            // 20 bytes: three players per line

struct PlayerCold {           // only used when the profile is opened
    std::string name, bio, avatarUrl;
};
```

### When to use it

| | AoS | SoA |
|---|---|---|
| One field of very many elements | wastes cache | very good |
| All fields of one element | very good | loads many lines |
| SIMD | hard | easy |
| Writing and maintaining | natural | longer |

When you design data for millions of objects, go in this order:

1. **Which fields** does the hot loop need? Keep only those next to each other.
2. Use **indices** instead of pointers. An index has 4 bytes, a pointer has 8, and an index stays right when the `vector` moves its data.
3. **Group by kind and process whole batches** instead of calling a virtual function through every pointer. An array of `unique_ptr<Shape>` makes the CPU wait for the object and for the function address.
4. Measure again to make sure it really is faster.

### Common mistakes

**Changing everything to SoA.** The code becomes much harder to read, and if you always use all fields of an object it even gets slower. Only do it where you have measured a hot spot.

**Letting the arrays drift apart.** Remove element 5 from the `x` array but forget the `y` array, and all particles behind it are mixed up. Hide the arrays in a class and only add or remove through its functions.

## 4. Pipelines and branch prediction

### What it is

**Pipeline**: the CPU splits each instruction into several stages and lets the instructions **overlap**. It is like doing laundry: as soon as the first load moves to the dryer, the second load goes into the washing machine. You do not wait until the first one is folded.

There is one difficulty: at an `if`, the CPU has to finish the condition before it knows which way to go. If it waited, the pipeline would run empty. So it **guesses** a branch and starts on it. This is **branch prediction**.

```diagram branch-pipeline
1. The `if` instruction has to pass all three stages. Its result is known only at the end of cycle 3.
2. The CPU does not wait. It guesses branch `a` and already fetches `a1` and `a2`.
3. **Guessed right**: these two are already halfway through, no cycle is lost.
4. **Guessed wrong**: throw away `a1` and `a2` and fetch again from branch `b`. The dashed cells are wasted effort.
```

The picture has three stages to keep it readable. A real CPU has around 15–20 and runs several instructions per cycle, so one wrong guess costs about **15–20 cycles**, enough for dozens of instructions.

### How to use it

The CPU guesses from **history**. Let us write the simplest possible predictor ourselves: guess that this time will be like last time. Then count how often it is wrong on the same data, before and after sorting:

```cpp run
#include <algorithm>
#include <iostream>
#include <random>
#include <vector>

int wrongGuesses(const std::vector<int>& v) {
    bool guess = false;
    int wrong = 0;
    for (int x : v) {
        bool actual = x >= 128;        // the condition of the if
        if (actual != guess) ++wrong;
        guess = actual;                // next time guess the same
    }
    return wrong;
}

int main() {
    std::mt19937 rng(1);
    std::vector<int> v(10000);
    for (int& x : v) x = rng() % 256;
    std::cout << "random: " << wrongGuesses(v) << " wrong\n";
    std::sort(v.begin(), v.end());
    std::cout << "sorted: " << wrongGuesses(v) << " wrong\n";
}
```
```output
random: 4945 wrong
sorted: 1 wrong
```

With random data the guess is no better than tossing a coin: wrong about half the time. After sorting, the condition is false for one long stretch and then true for another, so there is exactly one wrong guess, at the change. This is the answer to the famous question "why is processing a sorted array faster?".

### Under the hood

Real predictors are much better: they remember the history of thousands of branches and even recognise repeating patterns such as "true, true, false". In ordinary code they are right more than 95% of the time.

The CPU also **reorders** instructions that do not depend on each other. While one waits for RAM, others go on. With a single thread you never notice, because the result is always as if everything ran in order. With several threads you can notice, and that is why [memory order](#/en/l/atomics-memory-order) exists.

The compiler helps too: for a simple choice it replaces the `if` with a `cmov` instruction (conditional move), which needs no guess at all.

### When to use it

Only care about this after a measurement showed many `branch-misses`. Then there are several options, from easy to hard:

- Move a condition that does not change **out of** the loop.
- Group elements of the same kind (`std::partition`), then process each group without an `if`.
- Replace the `if` with arithmetic: `count += (x >= 128);` instead of `if (x >= 128) ++count;`.
- Tell the compiler which branch is rare with `[[unlikely]]` (C++20), so that it moves that code out of the way.

### Common mistakes

**Writing unreadable code to avoid an `if`.** If the CPU guesses right almost every time, removing the `if` gains nothing. Measure first.

**Sorting an array only to make it predictable.** Sorting costs O(n log n) and is itself full of unpredictable branches. It only pays off when the data is walked through many times.

**Believing that `[[likely]]` controls the predictor.** It mainly helps the compiler to arrange the code. The predictor still learns from what really happens.

## 5. False sharing

### What it is

Two threads write to two **different** variables that have nothing to do with each other. But the two variables sit on **the same cache line**. Whenever one core writes, the copy in the other core is invalidated, and the line has to travel back and forth.

It is like two people filling in two different boxes on **one single sheet of paper**. Nobody touches the other's box, but for every word they have to snatch the sheet from each other.

```diagram false-sharing
1. `a` and `b` are neighbours and share a line. Each core holds a copy.
2. Core 1 writes `a`. Before writing, it has to invalidate the copy of core 2.
3. Core 2 writes `b`. Its copy has just been invalidated, so it must fetch the line and invalidate the copy of core 1. And so on.
4. Give each variable its own line and the two cores no longer disturb each other.
```

### How to use it

To put two variables on two lines, use `alignas(64)`:

```cpp run
#include <cstddef>
#include <iostream>
#include <thread>

struct Together {
    long a = 0, b = 0;
};
struct Apart {
    alignas(64) long a = 0;            // each starts on its own line
    alignas(64) long b = 0;
};

template <class T>
void countBoth(T& c) {
    std::jthread t1([&] { for (int i = 0; i < 100000; ++i) ++c.a; });
    std::jthread t2([&] { for (int i = 0; i < 100000; ++i) ++c.b; });
}                                      // jthread waits for both here

int main() {
    Together t;
    Apart p;
    countBoth(t);
    countBoth(p);
    std::cout << t.a << " " << t.b << " | " << p.a << " " << p.b << "\n";
    std::cout << "Together: size " << sizeof(t) << ", b at " << offsetof(Together, b) << "\n";
    std::cout << "Apart:    size " << sizeof(p) << ", b at " << offsetof(Apart, b) << "\n";
}
```
```output
100000 100000 | 100000 100000
Together: size 16, b at 8
Apart:    size 128, b at 64
```

The first line shows the most important point: **both versions give the right result**. False sharing is not a correctness bug, it only makes things slow. That is why no bug-finding tool reports it.

In practice it is simpler to let each thread count in a **local variable** and add up once at the end:

```cpp
std::vector<long> total(threads);
auto work = [&](int id) {
    long local = 0;                    // lives on this thread's own stack
    for (int i = 0; i < 1000000; ++i) ++local;
    total[id] = local;                 // writes near the others only once
};
```

### Under the hood

The cores have to agree on who holds the newest version. The set of rules is called **MESI**, after the four states a line can have in a cache:

| State | Meaning | Can it be written right away? |
|---|---|---|
| **M**odified | only I have it, and I changed it | yes |
| **E**xclusive | only I have it, same as in RAM | yes |
| **S**hared | several cores hold it | no, the other copies must be invalidated first |
| **I**nvalid | this copy is no longer usable | no, it must be loaded again |

When two threads only **read** a common line, both hold it as Shared and nobody waits. Trouble starts only when somebody **writes**.

### When to use it

When several threads **write constantly** to places close to each other: per-thread counters, the read and write index of a ring buffer, the state of each worker in a thread pool.

The number 64 is right for almost all x86 machines. Apple's chips use lines of 128 bytes. C++17 has the constant `std::hardware_destructive_interference_size` so that you do not have to hard-code it.

### Common mistakes

**An array of per-thread counters.** `std::vector<long> count(8)` sounds perfectly reasonable, but 8 `long`s fit exactly on one line. This is where false sharing hides most often.

**Confusing it with a data race.** A [data race](#/en/l/race-mutex) is two threads touching **the same** variable, and the result is wrong. False sharing is two different variables, and the result is right but slow.

**Putting `alignas(64)` everywhere.** Larger objects mean that fewer of them fit into the cache, and the single-threaded parts slow down. Use it only for data that several threads write.

## 6. Measuring performance

### What it is

**Measuring performance** means finding out where the time really goes instead of guessing. The tool for this is called a **profiler**. On Linux people use `perf`, on Windows there is the profiler of Visual Studio.

Rule number one: **measure first, change later**. Even very experienced programmers often guess the wrong spot.

### How to use it

```text
perf record -g ./app      // run and record
perf report               // see which function is hottest

perf stat -e cycles,instructions,cache-misses,branch-misses ./app
```

`perf report` tells you **which function** is hot. `perf stat` tells you **why**. The first number to look at is **IPC** (instructions finished per cycle, that is `instructions / cycles`):

| You see | It means | Try |
|---|---|---|
| low IPC (below 1), many cache-misses | the CPU sits waiting for RAM | change the layout or the order of access |
| many branch-misses (more than a few %) | many wrong guesses | group the data, remove branches from the loop |
| high IPC but still slow | the CPU works at full speed but has too much to do | change the algorithm |
| idle CPU but still slow | waiting for a lock, the disk or the network | find out what the threads are waiting for |

### Under the hood

**Why measuring at `-O0` is pointless.** In a debug build every variable is written to the stack and read back after each step, and no function is inlined. You are measuring the quality of the debug build, not of your algorithm.

**The compiler may delete what you are measuring.** If the result is not used, the whole loop looks superfluous to the compiler:

```cpp asm
int measured(int n) {
    long sum = 0;
    for (int i = 0; i < n; ++i) sum += i;    // nobody uses sum
    return 0;
}
```
```asm
measured(int):
    xor eax, eax        ; return 0
    ret                 ; the loop is gone
```

Measuring this function gives "0 nanoseconds" no matter how large `n` is. The way out is to **use** the result, for example by printing it as the two timing programs above do. Libraries such as Google Benchmark offer `DoNotOptimize` for this purpose.

### When to use it

Go in this order: is there a real problem (slower than required)? → `perf record` to find the hot function → `perf stat` to find the reason → change **one** thing → measure again. If you change three things at once, you do not know which one helped, and one of them may even have made it slower, hidden by the other two.

### Common mistakes

**Measuring a debug build.** Always measure with `-O2` or the release build, exactly what you will ship.

**Measuring once and drawing conclusions.** The machine does other things too. Run it many times, take the median (the value in the middle), and look at how much the numbers scatter.

**Trusting microbenchmarks blindly** (measuring one small function in isolation). In isolation the data is already in the cache and the predictor has learned every branch. In the real program other code takes up the cache, and the result can be the opposite.

## 7. Putting it together

**Three kinds of "not there" that are easily confused.** Each lacks something different:

| | Cache miss | TLB miss | Page fault |
|---|---|---|---|
| What is missing | the data | the address translation | the page in RAM |
| Handled by | hardware | usually hardware | the operating system |
| Takes | up to about 100 ns | a few dozen cycles | 1 µs to a few ms |

The last two columns are explained in the lesson on [virtual memory](#/en/l/virtual-memory).

**Everything in one example.** A game has a million monsters, and every frame has to move those still alive. The first version anybody writes is `Enemy` below. The second one applies this whole lesson:

```cpp run
#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Enemy {                         // the first attempt
    std::string name, dialog;
    float x, vx;
    bool alive;
};

class Enemies {                        // arranged by use
    std::vector<float> x, vx;          // the hot loop only touches these
    std::vector<std::string> name, dialog;
    std::size_t alive = 0;             // [0, alive) are alive

    void swapAll(std::size_t i, std::size_t j) {  // all four arrays must swap
        std::swap(x[i], x[j]);
        std::swap(vx[i], vx[j]);
        std::swap(name[i], name[j]);
        std::swap(dialog[i], dialog[j]);
    }

public:
    void add(std::string n, float pos, float speed) {
        x.push_back(pos);
        vx.push_back(speed);
        name.push_back(std::move(n));
        dialog.emplace_back();
        swapAll(alive++, x.size() - 1);  // move it next to the living ones
    }
    // swap with the last living one
    void kill(std::size_t i) { swapAll(i, --alive); }
    void step(float dt) {              // no if, no useless fields
        for (std::size_t i = 0; i < alive; ++i) x[i] += vx[i] * dt;
    }
    void print() const {
        for (std::size_t i = 0; i < alive; ++i) std::cout << name[i] << "=" << x[i] << " ";
        std::cout << "\n";
    }
};

int main() {
    std::cout << sizeof(Enemy) << " bytes per enemy, the loop needs " << 2 * sizeof(float) << "\n";
    Enemies e;
    e.add("orc", 0, 1);
    e.add("elf", 10, 2);
    e.add("rat", 20, 3);
    e.kill(0);
    e.step(1);
    e.print();
}
```
```output
80 bytes per enemy, the loop needs 8
rat=23 elf=12
```

Four things have changed, and each is one part of the lesson:

1. Only 8 bytes per monster pass through the cache instead of 80, that is 10 times less (**AoS and SoA**).
2. The two arrays are walked through in one go, so the CPU can load ahead (**locality**).
3. Dead monsters are moved to the back, so the loop needs no `if (alive)` (**branch prediction**).
4. To split the work between threads, each thread gets one **long contiguous piece**, and they can only disturb each other at the lines right on the borders (**false sharing**).

The price is in `swapAll`: all four arrays have to be swapped, and forgetting one is a bug. So do this only for the parts you have **measured** to be hot.

## 8. Interview questions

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

## 9. Before you walk into the interview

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
