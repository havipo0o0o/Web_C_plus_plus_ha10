# Memory bugs and how to find them
@hook "It runs correctly" does not mean there is no memory bug. Interviewers like to ask which memory bugs you have met and how you found them, so this lesson covers both.

## Overview

Many languages have a garbage collector and check array indexes. C++ does not: you have full control over memory, and in return full responsibility. The most unpleasant part is that a bug usually **does not show up where it was made**. The program writes one byte too far now, and crashes two minutes later in an unrelated function.

The five bugs below cover almost every case. This picture shows the whole family:

```diagram memory-bugs
1. `p` is on the stack and points to an `int` on the heap.
2. `q` is a copy of the pointer. There is still only one object.
3. `delete p` followed by assigning null only saves `p`. `q` still holds the old address and **dangles**. `delete q` would now be a double free.
4. Another case: the last pointer is lost before `delete`. The memory **leaks**.
5. Writing `a[4]` of a 4-element array damages the data next to it, or the allocator's own records.
```

```map
Memory leaks :: Taken and never given back.
Dangling pointers :: Using something that is already destroyed.
Double free :: Giving the same thing back twice.
Buffer overflow :: Reading or writing outside the range.
Uninitialized variables :: Using a value nobody assigned.
Tools that find them :: Let the machine search instead of guessing.
```

For every bug learn three things: **what it is**, why it can **hide**, and how to write code in which it **cannot happen**.

## 1. Memory leaks

### What it is

A **memory leak**: heap memory that is requested and never returned, with no pointer left that could be used to return it. It stays occupied until the program ends.

In a program that runs for one second nobody notices. In a service that runs for a month, RAM grows until the operating system kills it.

### How to use it

The most common cause is an **early exit**: a `return` or an exception that skips the `delete`.

```cpp bad run asan expect=LeakSanitizer
#include <cstdio>

bool process(int n) {
    char* line = new char[100];
    std::snprintf(line, 100, "job %d", n);
    if (n < 0) return false;        // delete[] is missing
    std::puts(line);
    delete[] line;
    return true;
}

int main() {
    for (int n = -3; n <= 3; ++n) process(n);
}
```

The report says 300 bytes lost in 3 allocations, exactly the three negative numbers. The fix is not to add `delete[]` to every branch, but to hand the cleanup to an object:

```cpp good run
#include <cstdio>
#include <string>

bool process(int n) {
    std::string line = "job " + std::to_string(n);      // cleans up on every way out
    if (n < 0) return false;
    std::puts(line.c_str());
    return true;
}

int main() {
    for (int n = -1; n <= 1; ++n) process(n);
}
```
```output
job 0
job 1
```

### Under the hood

When a program exits, the operating system takes back **all** of its memory. So a leak does not damage the machine, it only hurts programs that run for a long time.

A leak detector works when the program ends: it scans the stack, registers, global variables and the heap for pointers. Any block that no pointer refers to is reported as a leak.

### Common mistakes

**A leak that still has pointers.** A cache that only grows, a queue nobody empties, a list of callbacks that are never removed. Everything is still reachable, so the tools **report nothing**, yet RAM keeps growing. Watch RAM over time, then use a heap profiler to see what holds the most.

**A cycle of `shared_ptr`.** Two objects that hold each other never reach a count of 0. See [Smart pointers](#/en/l/smart-pointers).

## 2. Dangling pointers

### What it is

A **dangling pointer** (or reference, iterator, `string_view`) still holds the address of an object that is **no longer alive**. Holding it is harmless, **using** it is the bug. The name depends on the region:

- On the heap: *use-after-free*.
- On the stack: *use-after-return* or *use-after-scope*.

### How to use it

```cpp bad run asan expect=heap-use-after-free
#include <iostream>
#include <string>

int main() {
    std::string* p = new std::string("a string long enough for the heap");
    std::string* q = p;             // two pointers, one object
    delete p;
    p = nullptr;                    // saves only p, q still dangles
    std::cout << q->size() << "\n";
}
```

This answers the question "is assigning `nullptr` after `delete` enough?". It is not: it fixes exactly **one** variable, and the copies of the pointer never hear about it.

### Under the hood

Why does this bug often "work"? The memory you just returned usually still belongs to the process, and the old bytes are untouched. Reading right away gives the old value. Once that memory is handed to another object, you read somebody else's data, or worse, **overwrite** it.

A **segmentation fault** only happens when you touch a page the process has no right to. Most memory bugs never get there, so nothing crashes.

### Common mistakes

Dangling pointers do not only come from `delete`:

- **A vector that moved.** Keep `&v[0]`, then `push_back`: the vector reallocates and the old address is broken.
- **Temporaries.** `std::string_view s = name + "!";` the temporary string is destroyed at the end of the line.
- **A lambda with `[&]`** that runs after the function has finished.
- **Returning a reference to a local variable.**

The general rule: whoever keeps a pointer must be sure the object lives longer. If you are not sure, keep a copy, or use `shared_ptr` and `weak_ptr`.

## 3. Double free

### What it is

Returning the same memory **twice**. The second time corrupts the allocator's records, because that memory may already belong to somebody else.

### How to use it

Hardly anybody writes `delete p; delete p;`. It usually comes from an **implicit copy** of a class that manages memory:

```cpp bad run asan expect=double-free
struct Buffer {
    int* data = new int[4];
    ~Buffer() { delete[] data; }        // a destructor, but no copy constructor
};

int main() {
    Buffer a;
    Buffer b = a;                       // copies the pointer: both own the same array
}                                       // b deletes, then a deletes again
```

The compiler generates a copy operation that copies each member, including the pointer. The shortest fix is to change `int* data` to `std::vector<int>` and drop the destructor. See [Rule of 3/5/0](#/en/l/copy-rule-of-five).

### Under the hood

The Linux allocator does a basic check and stops the program with `free(): double free detected`. That check does not catch everything. If somebody requested the same memory between the two calls to `free`, the second one destroys the data of an innocent owner.

### Common mistakes

**A crash inside `malloc` or `free`.** Do not suspect the library. This symptom almost always means that somebody overflowed a buffer or freed twice **earlier**, and the allocator is only now tripping over it.

**Assigning `nullptr` after `delete` to avoid a double free.** It works, because `delete nullptr` does nothing, but it hides the real question: why do two places both think they must delete it?

## 4. Buffer overflow

### What it is

Reading or writing outside an array, even by a single element. Reading gives garbage or leaks data. Writing damages whatever is next to it.

### How to use it

```cpp bad run asan expect=heap-buffer-overflow
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int sum = 0;
    for (std::size_t i = 0; i <= v.size(); ++i)     // must be <
        sum += v[i];                                // v[3] does not exist
    std::cout << sum << "\n";
}
```

`std::vector` does **not** check indexes with `[]`, because it wants to be as fast as a plain array. `v.at(i)` checks and throws `std::out_of_range`. Better still, use `for (int x : v)`, where there is no index to get wrong.

### Under the hood

Writing a few bytes too far may land in the padding at the end of the block, and nobody notices. Going further overwrites the header of the next heap block, or the return address on the stack. The latter is the classic attack: send input that is too long, overwrite the return address, and make the program jump to the attacker's code.

### Common mistakes

- A loop with `<=` instead of `<`.
- `v[v.size() - 1]` when the vector is empty.
- C functions that do not know the size of the destination: `strcpy`, `sprintf`, `gets`.
- Trusting a number that came from a file or a network without checking it.

## 5. Uninitialized variables

### What it is

Reading a variable that nobody has assigned. You get the bits left behind by whoever used the place before. This is UB, not merely "a random number".

### How to use it

```cpp bad
struct Config { int retries; bool verbose; };

int total;                  // global: 0 by itself, safe
void f() {
    int count;              // local: garbage
    Config c;               // both members are garbage
    if (c.verbose) ++count; // UB
}
```

The way to avoid it is to initialize **at the point of declaration**, always:

```cpp good run
#include <iostream>

struct Config { int retries = 3; bool verbose = false; };   // defaults inside the struct

int main() {
    int count = 0;
    Config c;
    int zeros[4] = {};      // the whole array is 0
    std::cout << count << " " << c.retries << " " << c.verbose << " " << zeros[3] << "\n";
}
```
```output
0 3 0 0
```

### Under the hood

This is the number one culprit behind "the debug build works, the release build does not". In a debug build the variable is on the stack, where zeros are often left over. In a release build it is in a register that holds whatever the previous computation left. The compiler may even assume you never read it, and remove an `if` branch.

### Common mistakes

**Expecting AddressSanitizer to catch it.** It does not. You need MemorySanitizer (Clang only) or Valgrind. Turn on `-Wall` together with `-O2`, because this warning needs the optimizer's analysis.

**A class whose constructor forgets one member.** Give members a default value where they are declared, and there is nothing to forget.

## 6. Tools that find them

### What it is

Programs or compiler flags that watch every memory access and report **at the exact place that is wrong** instead of waiting for a crash. Do not hunt memory bugs by reading code and guessing.

### How to use it

Compile with `g++ -g -O1 -fsanitize=address,undefined main.cpp` and run as usual. When there is a bug, read the report in this order:

```text
ERROR: AddressSanitizer: heap-use-after-free on address 0x...      // 1. the kind of bug
READ of size 8 at 0x... thread T0                                  // 2. read or write, and where
    #0 main main.cpp:9
freed by thread T0 here:                                           // 3. who freed it
    #1 main main.cpp:7
previously allocated by thread T0 here:                            // 4. who allocated it
    #1 main main.cpp:5
```

Those four lines tell the whole story: allocated on line 5, freed on line 7, wrongly used on line 9.

### Under the hood

```diagram asan-redzone
1. A normal run: `a[4]` lands in the neighboring block. The data of `b` is damaged and nobody knows.
2. With AddressSanitizer there is a forbidden zone around every block. One step too far is reported at once, with a line number.
3. A freed block is marked forbidden as well and held back for a while, so using it again is caught.
```

AddressSanitizer does three things:

1. The compiler inserts a check before **every** read and write. For every 8 bytes of memory there is 1 extra *shadow* byte that says "allowed" or "forbidden".
2. Around every block and every array there is a **forbidden zone**, so going one byte too far hits it at once.
3. Freed memory is held back for a while instead of being handed out again, so using it is caught.

In return the program runs about 2 times slower and needs 2 to 3 times the RAM. That is cheap enough to run every test with it.

### When to use it

| Tool | Catches | Misses | Slowdown |
|---|---|---|---|
| AddressSanitizer | overflows, use-after-free, double free, leaks | uninitialized variables, races | 2x |
| UBSan | signed overflow, bad shifts, misalignment, null | heap bugs | small |
| ThreadSanitizer | data races | memory bugs | 5x to 15x |
| MemorySanitizer (Clang) | uninitialized reads | overflows | 3x |
| Valgrind Memcheck | most heap bugs, uninitialized reads, no recompiling needed | overflows on the stack | 10x to 50x |

ASan can be combined with UBSan but not with TSan. That is why automated test systems usually have two builds.

### Common mistakes

**"ASan reports nothing, so there are no bugs."** It only sees code that really runs. If no test reaches a branch, the bug in that branch is still there.

**Turning sanitizers on in the build you ship.** They are made for testing: slow, hungry for RAM, and not a security layer.

## 7. Putting it together

**From the symptom to the bug:**

| Symptom | Suspect first |
|---|---|
| Crash inside `malloc` or `free` | an earlier overflow or double free |
| Debug works, release does not | an uninitialized variable, UB |
| A value changes by itself | an overflow next to it, a dangling pointer, or a race |
| RAM grows steadily | a leak, or a cache without a limit |
| It comes and goes | a dangling pointer, a race |

**When a program segfaults, go step by step:**

1. **Reproduce** it, as small as possible.
2. Build with `-g -fsanitize=address,undefined` and run again. Most cases end here.
3. If you cannot rebuild, open the core dump with `gdb app core`, type `bt` to see the call stack, then inspect the variables in each frame.
4. Find the **cause**, not just the crash site. A null pointer in one function was usually returned by another.
5. After fixing it, add a test so the bug cannot return.

**Make the bugs impossible to write.** This is the strongest answer to "how do you help a whole team make fewer memory bugs?":

| Bug | The habit that prevents it |
|---|---|
| Leaks, double free | no bare `new` and `delete`; use `vector`, `string`, `unique_ptr` |
| Dangling pointers | return by value; clear ownership; `weak_ptr` for looking from afar |
| Overflows | element based `for` loops, `std::span`, `at()` for outside data |
| Uninitialized | initialize at the declaration, default values in classes |
| All of them | run the tests with ASan and UBSan on every change |

## 8. Interview questions

### [mb-kinds] [fresher] Name the common memory bugs in C++.
@short
There are five common ones. A leak is memory that is never released. A dangling pointer uses memory that was already released. A double free releases it twice. A buffer overflow reads or writes outside an array. And there is reading an uninitialized variable. I avoid them with vector, string and smart pointers, and find them with AddressSanitizer.
@detail
Give a one-sentence example for each. Leak: an early `return` before `delete`. Dangling: keeping a pointer to a vector element and then calling `push_back`.
@follow Which one is the most dangerous? :: Out-of-bounds writes and use-after-free, because attackers can exploit them to run their own code. A leak usually just slows things down or uses up the RAM.
@trap Only being able to name leaks.
@key
- leak, dangling, double free
- overflow, uninitialized read
- prevent with containers and smart pointers

### [mb-leak-dangling] [fresher] What is the difference between a memory leak and a dangling pointer?
@short
They are opposites. In a leak the memory is still there but no pointer leads to it, so nobody can release it. With a dangling pointer, the pointer is still there but the memory has been released. A leak slowly uses up RAM, while using a dangling pointer is undefined behavior and can crash or corrupt data.
@detail
A leak is not UB. The program is still correct; it just wastes resources.
@follow Does a leak matter when the program ends? :: The operating system takes back all the RAM. But destructors do not run, so a file may not be fully written or a connection not closed properly.
@trap Saying a leak also crashes right away.
@key
- memory without a pointer
- pointer without memory
- a leak is not UB

### [mb-null-after] [junior] Is it enough to set a pointer to nullptr after delete?
@short
No. It makes a second delete harmless and turns a mistaken read into a clear crash, but only for that one variable. Every other copy of the pointer still points to released memory. The right fix is to make ownership clear with unique_ptr, and to use weak_ptr where code only observes.
@detail
In a destructor it is pointless anyway, because the object is about to disappear.
@follow Is there a case where you should do it? :: When the pointer is a member that lives on and null means "nothing here yet". But unique_ptr::reset does both steps.
@trap Answering "yes, because delete nullptr is safe".
@key
- saves only one variable
- copies still dangle
- make ownership clear

### [mb-asan] [junior] What tools do you use to find memory bugs?
@short
First, AddressSanitizer: one extra compiler flag, about two times slower, and it reports the bad access, where the memory was freed and where it was allocated. I turn it on together with UBSan when running the tests. If I cannot rebuild, I use Valgrind. If I suspect a race, I use ThreadSanitizer.
@detail
A typical command: `-fsanitize=address,undefined -g -O1 -fno-omit-frame-pointer`.

Sanitizers only see code that **actually ran**, so you need tests or fuzzing to reach the bug.
@follow Why not ship ASan to customers? :: It is slower, uses more RAM, and was not designed as a security feature. For production there is GWP-ASan, which randomly checks a tiny fraction of allocations.
@trap Saying "I read the code again until I see it".
@key
- ASan with UBSan
- Valgrind when you cannot rebuild
- TSan for races
- only sees code that ran

### [mb-segv] [middle] A program crashes with a segmentation fault. What do you do, step by step?
@short
I get a core dump or rerun it in gdb to see the backtrace and the faulting address. An address near zero means a null pointer; a strange one means a dangling or overwritten pointer. Then I rerun with AddressSanitizer, because the crash site is often not where the mistake is. After fixing it I add a test that reproduces it.
@detail
Some useful address patterns:

- `0x0`–`0xfff`: accessing a member through a null pointer.
- An address that looks like ASCII text, such as `0x6f6c6c65...`: a string overwrote the pointer.
- Just below the stack region: stack overflow.
@follow What if it happens once a week on a customer's machine? :: Turn on core dumps, keep the symbols for each version, add logging around the suspicious area, and run a heavy load with ASan or TSan in a test environment.
@trap Fixing it by adding `if (p != nullptr)` where it crashed.
@key
- core dump, gdb, backtrace
- read the faulting address
- rerun with ASan
- write a test that reproduces it

### [mb-debug-release] [middle] The debug build works but the release build does not. Why?
@short
Almost always undefined behavior that the optimizer exposes. The usual suspects are uninitialized variables, buffer overflows, signed overflow and races. Also, assert is turned off in release, so code with side effects inside an assert does not run. I run sanitizers on an optimized build before suspecting the compiler.
@detail
Debug builds are usually not optimized, variables sit further apart on the stack, and some environments fill new memory with a pattern. That hides the bug.

Narrow it down by changing the optimization level file by file, or with `git bisect`.
@follow Can you just turn optimization off? :: No. The bug is still there; you just do not see it for now.
@trap Blaming a compiler bug.
@key
- UB exposed by the optimizer
- uninitialized, overflow, race
- side effects inside assert
- sanitizers on an optimized build

### [mb-growth] [senior] A service's RAM grows steadily but LeakSanitizer reports nothing. How do you investigate?
@short
I think of memory that is still reachable: an unbounded cache, a backed-up queue, a shared_ptr cycle, or fragmentation. First I look at the numbers: does RAM grow with the number of requests, and how big are the containers? Then I take two snapshots with a heap profiler and compare the difference by stack trace.
@detail
Tools: heaptrack, jemalloc with `prof`, tcmalloc, or Valgrind's Massif.

If the heap profiler says live memory is flat while RSS still grows, suspect fragmentation or memory obtained outside the allocator, such as `mmap`.

The long-term fix: every cache has a limit, and its size is a metric on the dashboard.
@follow Does LeakSanitizer catch a shared_ptr cycle? :: Yes, if nothing outside points into the cycle. But it reports only when the program exits, so a service that never stops has to trigger the check itself.
@trap Restarting it every night and calling it solved.
@key
- memory that is still reachable
- compare two heap snapshots
- fragmentation if the heap is flat
- bounded caches with metrics

### [mb-prevent] [senior] How do you help a whole team create fewer memory bugs?
@short
I prefer automation to reminders. First, conventions: no bare new or delete, and ownership shown in the types. Second, CI: warnings as errors, tests with ASan, UBSan and TSan, and clang-tidy. Third, fuzz the functions that read outside data. Every bug we find comes with a test.
@detail
For an old project, roll it out gradually: apply the strict rules only to new and changed files, so nobody drowns in warnings.

For release builds: `-D_GLIBCXX_ASSERTIONS`, `-fstack-protector-strong`, `-D_FORTIFY_SOURCE=3`.
@follow Should the team move to a memory-safe language? :: It is worth considering for new, isolated parts that read untrusted data. For C++ code that works well, a full rewrite usually carries more risk than benefit.
@trap Only answering "review more carefully".
@key
- types that show ownership
- CI with sanitizers and clang-tidy
- fuzzing
- a test for every bug

## 9. Before you walk into the interview

**Five things to remember**

1. Leak: memory without a pointer. Dangling: a pointer without memory.
2. Assigning null saves only one variable.
3. The crash site is often not where the mistake is.
4. ASan is about 2 times slower and only sees code that ran.
5. Prepare **one real story** of yours: the symptom, how you found it, the cause, and how you stopped it from happening again.

**Useful phrases**

| Term | How to use it |
|---|---|
| memory leak | The early return caused a memory leak. |
| use-after-free | AddressSanitizer reported a use-after-free. |
| double free | Two owners led to a double free. |
| core dump | I loaded the core dump in gdb. |
| reproduce | First I wrote a test to reproduce the bug. |

**Further reading:** [AddressSanitizer](https://github.com/google/sanitizers/wiki/AddressSanitizer) · [Valgrind Memcheck](https://valgrind.org/docs/manual/mc-manual.html) · [Sanitizers in GCC](https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html)
