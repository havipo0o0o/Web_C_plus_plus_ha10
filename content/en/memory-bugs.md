# Memory bugs and how to find them
@hook "It runs correctly" does not mean there are no memory bugs. Interviewers like to ask which memory bugs you have met and how you found them, so this lesson covers both.

## 1. Definition and how it works

- **Memory leak**: memory that is allocated and never released, with no pointer to it left.
- **Dangling pointer**: a pointer to an object whose life is over. Using it is a **use-after-free** (heap) or **use-after-return** (stack).
- **Double free**: releasing the same memory twice.
- **Buffer overflow**: reading or writing outside an array.
- **Uninitialized read**: using a variable before giving it a value.

```diagram memory-bugs
1. `p` is on the stack and points to an `int` on the heap.
2. `q` is a copy of the pointer. There is still only one object.
3. `delete p` followed by assigning null only saves `p`. `q` still holds the old address and **dangles**. `delete q` would now be a double free.
4. Another case: the last pointer is lost before `delete`. The memory **leaks**.
5. Writing `a[4]` of a 4-element array damages the data next to it, or the allocator's own records.
```

### Under the hood: why these bugs often "work"

- Memory you just freed usually still belongs to the process with its old bytes intact, so a read gives the old value. It only goes wrong once that memory is handed to someone else.
- A write that is off by a few bytes may land in the rounded-up part of the block, and nobody notices.
- A **segmentation fault** happens only when you touch a page the process has no right to. Most memory bugs never get there.

### Under the hood: what AddressSanitizer does

With `-fsanitize=address` the compiler inserts a check before **every** read and write:

- Every 8 bytes of memory have 1 *shadow* byte that records "usable" or "forbidden".
- Every block and local array is surrounded by forbidden zones (redzones), so an overflow is caught at once.
- Freed memory is kept in a queue for a while instead of being reused, so a use-after-free is caught.

The cost: about 2 times slower and 2–3 times more RAM. That is light enough for every test run.

```cpp bad run asan expect=heap-use-after-free
#include <iostream>
#include <string>

int main() {
    std::string* p = new std::string("a string long enough for the heap");
    std::string* q = p;
    delete p;
    p = nullptr;                    // q still dangles
    std::cout << q->size() << "\n";
}
```

## 2. Usage and pitfalls

The best approach is to make these bugs **impossible to write**:

- No bare `new`/`delete`: use `vector`, `string`, `unique_ptr`.
- No separate pointer and length: use `span`.
- Initialize every variable where you declare it.
- Run the tests with sanitizers in CI.

### Reading an AddressSanitizer report

Four things to look at, in this order:

1. The **kind of bug** on the first line: `heap-buffer-overflow`, `heap-use-after-free`, `stack-use-after-return`...
2. `READ of size 4` or `WRITE of size 4` and the stack trace below it: where the bad access happened.
3. `freed by thread T0 here`: where the memory was released.
4. `previously allocated by thread T0 here`: where it was allocated.

### Mistake 1: leaking on an early exit

```cpp bad run asan expect=LeakSanitizer
#include <cstdio>

bool process(int n) {
    char* line = new char[100];
    std::snprintf(line, 100, "job %d", n);
    if (n < 0) return false;        // forgot delete[]
    std::puts(line);
    delete[] line;
    return true;
}

int main() {
    for (int n = -3; n <= 3; ++n) process(n);
}
```

An early `return` or an exception skips the `delete`. A `std::string` or `std::vector<char>` covers every exit path.

### Mistake 2: "set it to null after delete and you are done"

That protects only that one variable. Copies of the pointer still dangle, and it can hide a double free.

### Mistake 3: reading an uninitialized variable

ASan does **not** catch this. Use MemorySanitizer (Clang only) or Valgrind, and turn on `-Wall` with `-O2`, because the warning needs the optimizer's analysis.

### Mistake 4: a leak that is still reachable

A map used as a cache that only grows, or a queue nobody empties. Leak detectors stay silent because everything is still pointed to. Watch RAM over time and use a heap profiler.

## 3. Comparison

| Tool | Catches | Misses | Slowdown |
|---|---|---|---|
| AddressSanitizer | overflows, use-after-free, double free, leaks | uninitialized reads, races | 2x |
| UBSan | signed overflow, bad shifts, misalignment, null | heap bugs | small |
| ThreadSanitizer | data races | memory bugs | 5–15x |
| MemorySanitizer (Clang) | uninitialized reads | overflows | 3x |
| Valgrind Memcheck | most heap bugs, uninitialized reads, no rebuild needed | overflows of stack arrays | 10–50x |

ASan and TSan cannot be combined, so CI needs two builds. ASan and UBSan work together.

| Symptom | Think of this first |
|---|---|
| Crash inside `free` or `malloc` | an earlier overflow somewhere |
| Fine in debug, wrong in release | uninitialized variable, UB |
| A value changes by itself | overflow from a neighboring array, or a race |
| RAM grows steadily | a leak, or an unbounded cache |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
