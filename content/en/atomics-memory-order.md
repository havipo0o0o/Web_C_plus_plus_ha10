# Atomics and memory order
@hook This is the hardest part of multithreading, and where Middle and Senior part ways. You do not need to know every rule by heart, but you must be able to explain why acquire/release is needed and why `volatile` is no substitute.

## Overview

You put a parcel into a locker and then text your friend: "the parcel is here". If the message arrives **before** the parcel is really in the locker, your friend opens it and finds nothing.

That sounds absurd, because you put the parcel in first. But between two [threads](#/en/l/process-thread-ipc) it really happens. The compiler and the CPU are allowed to **change the order** of writes, as long as the thread itself does not notice. Another thread does notice.

So there are two separate things to worry about, and they should not be mixed up:

- **Being indivisible**: can somebody get in the middle of an operation? This is the job of `std::atomic`.
- **Order**: in which order do others see my operations? This is the job of the *memory order*.

```map
std::atomic :: A variable whose operations are all indivisible.
Compare-and-swap :: Change it only if nobody else changed it first.
Why operations are reordered :: Both the compiler and the CPU do it.
acquire and release :: Whoever gets the message is sure to find the parcel.
relaxed :: Counting correctly is enough, order does not matter.
seq_cst :: All threads agree on one common order.
```

## 1. std::atomic

### What it is

**`std::atomic<T>`** wraps a variable so that every operation on it is **indivisible**. Seen from another thread, the operation has either not happened yet or is complete. Nobody can see a half-finished state. Several threads using it at once is **not** a [data race](#/en/l/race-mutex).

The word *atomic* is used in its old sense: something that cannot be divided any further.

### How to use it

```cpp run
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<int> counter{0};

void add() {
    for (int i = 0; i < 100000; ++i) ++counter;    // one indivisible operation
}

int main() {
    std::thread a(add), b(add);
    a.join();
    b.join();
    std::cout << counter << "\n";
}
```
```output
200000
```

There is no lock, and yet no increment is lost. The operations you will use most:

| Write | Meaning | Returns |
|---|---|---|
| `x.load()` or `int v = x;` | read | the value |
| `x.store(5)` or `x = 5;` | write | |
| `x.fetch_add(3)` | add | the **old** value |
| `++x`, `x += 3` | add | the **new** value |
| `x.exchange(5)` | write a new value | the **old** value |

Look at the last column: `fetch_add` and `exchange` return the value from **before** the change. Many algorithms rely on this.

### Under the hood

On x86, `++counter` becomes `lock add`. The `lock` prefix makes the core hold on to the [cache line](#/en/l/cpu-cache) with the variable during all three steps: read, add, write. Only that **one** cache line is held, not all of memory.

- **Reading** an atomic is almost as cheap as reading an ordinary variable.
- **Changing** an atomic takes about 20 cycles when nobody competes, and much more when the cores have to snatch the line from each other.

For a large struct the hardware cannot do this in one instruction. The library then quietly uses a lock inside. You can check at compile time:

```cpp run
#include <atomic>
#include <iostream>

struct Small { int a, b; };            // 8 byte
struct Big { int a[10]; };             // 40 byte

int main() {
    std::cout << std::atomic<int>::is_always_lock_free << " "
              << std::atomic<Small>::is_always_lock_free << " "
              << std::atomic<Big>::is_always_lock_free << "\n";
}
```
```output
1 1 0
```

### When to use it

When only **a single variable** is shared: a counter, a stop flag, a pointer to the latest data. As soon as two variables have to change together, use a [mutex](#/en/l/race-mutex).

### Common mistakes

**Using `volatile` instead of an atomic.** `volatile` only tells the compiler "do not skip any read or write". It does not make operations indivisible, creates no order between threads, and is still a data race. It is meant for hardware registers. (In Java and C#, `volatile` means something else, which is where the confusion comes from.)

**Splitting one operation into two.** `x = x + 1` is a read **and then** a write: two operations with a gap in between. `x += 1` is one. In the same way `if (x > 0) --x;` is two operations, so `x` can drop below zero.

**Thinking that several atomics together are atomic.** Even if `total` and `count` are both atomic, a reader can still see the new `total` together with the old `count`.

## 2. Compare-and-swap

### What it is

The hardware has an indivisible addition. But what about **multiplication**, or "take the larger one"? There are no special instructions for these. Instead there is one that can do anything: **compare-and-swap**, **CAS** for short.

It says: *"If `x` is still the value I read, change it to the new value. If not, change nothing and tell me the current value."*

It is like editing a wiki page. You open version 5, edit it and press Save. The site says: "somebody saved version 7 while you were editing". You take the new version, make your change there and save again.

```diagram cas-loop
1. Thread A reads `x` as 5 and wants to double it to 10.
2. While A is computing, thread B changes `x` to 7.
3. A calls CAS: "if `x` is still 5, change it to 10". It is no longer 5, so this fails. `cur` receives the new value 7 by itself.
4. A computes again from 7 and calls CAS once more. This time nobody interferes and it succeeds: 14.
```

### How to use it

```cpp run
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<long> x{1};

void multiply(int k) {
    long cur = x.load();
    while (!x.compare_exchange_weak(cur, cur * k)) {
        // failed: cur already holds the new value, so just compute again
    }
}

int main() {
    std::thread a([] { for (int i = 0; i < 3; ++i) multiply(2); });
    std::thread b([] { for (int i = 0; i < 2; ++i) multiply(3); });
    a.join();
    b.join();
    std::cout << x << "\n";
}
```
```output
72
```

Doubling three times and tripling twice gives 8 × 9 = 72 in whatever order they are mixed. **Every** CAS loop has this shape:

1. read the current value into `cur`;
2. compute the new value from `cur`;
3. try to swap; on failure go back to step 2 with `cur` already updated.

### Under the hood

**`weak` and `strong`.** On some CPUs a CAS is built from a pair of instructions, "read and keep watching" and "write if nobody touched it". The pair can fail **even though the value is still equal**, just because somebody touched the cache line.

| | `compare_exchange_weak` | `compare_exchange_strong` |
|---|---|---|
| Fails although the values are equal | possible (older ARM) | no |
| Use it | in a loop, which retries anyway | for a single attempt |

**The ABA problem.** CAS only compares the **value** and does not know what happened in between. Imagine a lock-free stack with node A on top and node B below it:

1. Thread 1 reads that the top is A and the next node is B. Then it is stopped.
2. Thread 2 removes A, removes and deletes B, and puts A back.
3. Thread 1 continues and asks: "is the top still A?" It is. The CAS succeeds and the top becomes B. But B has been deleted.

The value went from A to something else and **back to A**, hence the name ABA. The cures: attach a version number that keeps growing, or delay the deletion (*hazard pointers*, *RCU*).

### When to use it

When the new value of **one** variable has to be computed from its old value and there is no ready-made `fetch_…` function. All lock-free data structures are built on this instruction.

### Common mistakes

**Forgetting that `expected` is overwritten.** On failure the first argument is replaced by the current value. In a loop this is very handy. But if you call CAS again and believe the variable still holds the original value, you are wrong.

**"CAS uses no lock, so it is always faster than a mutex."** When many threads compete, most attempts fail and are repeated, burning CPU for nothing. A mutex lets them sleep.

## 3. Why operations are reordered

### What it is

You write two lines, first one and then two. But another thread may see the effect of line two **first**. There are two culprits:

- **The compiler** rearranges instructions to make the code faster.
- **The CPU** writes through a private waiting line called the *store buffer*, and runs ahead with instructions that do not depend on each other.

The rule both must follow: **within one thread** the result must be as if everything ran in order. Nobody promises anything about what **other** threads see.

### How to use it

Do not take my word for it, look at real assembly. This function writes the data and then raises a flag:

```cpp asm
int data;
bool ready;

void publish(const int* source) {
    data = *source;                    // 1: write the data
    ready = true;                      // 2: raise the flag
}
```
```asm
publish(int const*):
    mov eax, DWORD PTR [rdi]
    mov BYTE PTR ready[rip], 1         ; raises the flag FIRST
    mov DWORD PTR data[rip], eax       ; and only then writes the data
    ret
```

GCC 14 with `-O2` really does swap the two writes. It sees two unrelated variables, so any order will do. Another thread that sees the flag and reads `data` may get garbage.

Here is an even more drastic example, a function waiting for a stop flag:

```cpp asm
#include <atomic>

bool stop = false;
std::atomic<bool> safeStop{false};

void waitPlain() { while (!stop) {} }
void waitAtomic() { while (!safeStop) {} }
```
```asm
waitPlain():
    ret                                ; the whole loop is gone
waitAtomic():
.L4:
    movzx eax, BYTE PTR safeStop[rip]  ; reads it again every time
    test al, al
    je .L4
    ret
```

With the ordinary variable the compiler reasons: no other thread is allowed to touch `stop`, and nothing in the loop changes it, so waiting is pointless. With the atomic variable it has to really read it again every time.

### Under the hood

**The store buffer.** When a core writes, the value first goes into a private waiting line and only later reaches the cache, where other cores can see it. The core does not stand still in the meantime. So it can **read** another variable while its earlier write is still invisible to everybody else. The picture in part 6 shows what that leads to.

CPUs differ in how strict they are:

| Can the CPU reorder | x86 (laptops, servers) | ARM (phones, recent Macs) |
|---|---|---|
| a write and a later write | no | yes |
| a read and a later read | no | yes |
| a read and a later write | no | yes |
| a write and a later **read** of another variable | **yes** | yes |

This is why code without proper synchronisation works on a laptop and fails on a phone.

**happens-before** is the term the C++ standard uses for what we want: "A is certainly finished and **visible** before B". Locking a mutex, `join`, starting a thread, and the acquire/release pair of the next part all create this relationship.

### When to use it

If all shared data is protected by a mutex, you **do not need** to think about any of this. Locking and unlocking takes care of it. You only have to worry when you work with atomics yourself.

### Common mistakes

**"The problem is that the other core's cache holds an old value."** The hardware always keeps the caches of the cores consistent. The problem is **order**, and the store buffer sits in front of the cache.

**"I tried it on my machine and it worked."** Your machine is x86, which is strict. And the compiler may change its mind in the next version.

## 4. acquire and release

### What it is

A pair of rules made for exactly the situation with the parcel and the message:

- **release** when **writing** the flag: everything I wrote **above** must be done first. In other words, send the message only when the parcel is in the locker.
- **acquire** when **reading** the flag: everything I read **below** must happen afterwards. In other words, read the message and then open the locker, not the other way round.

```diagram publish-order
1. The most common pattern: write the data, then raise a flag saying it is ready.
2. With `relaxed` (no constraint on order), thread B may see the flag before it sees the data.
3. **release** when writing the flag: every write above it must be complete first.
4. **acquire** when reading the flag: if it sees `true`, it sees everything A wrote before that.
```

### How to use it

```cpp run
#include <atomic>
#include <iostream>
#include <string>
#include <thread>

std::string parcel;  // an ordinary variable, not atomic
std::atomic<bool> arrived{false};

int main() {
    std::thread friendThread([] {
        while (!arrived.load(std::memory_order_acquire)) std::this_thread::yield();
        // the parcel is certainly there
        std::cout << "opened: " << parcel << "\n";
    });
    parcel = "a book";                                   // put it into the locker
    // and only then send the message
    arrived.store(true, std::memory_order_release);
    friendThread.join();
}
```
```output
opened: a book
```

What is remarkable here: `parcel` is an **ordinary** variable. Only the flag is atomic, but it brings safety to everything written before it.

### Under the hood

- The pair only works when the acquire read **sees the value** written by the release write, on **the same** atomic variable.
- A [mutex](#/en/l/race-mutex) works exactly like this: locking is an acquire and unlocking is a release. That is why data in a critical section does not need to be atomic.
- On x86 both are plain `mov` instructions and almost free. They mainly stop **the compiler** from swapping things. ARM has special instructions, `ldar` and `stlr`.

**The classic application: a ring buffer with one producer and one consumer.** No lock and no CAS, as long as each index is written by **exactly one** side:

| Step | Producer | Consumer |
|---|---|---|
| 1 | read `head` with **acquire**: is there room | read `tail` with **acquire**: is there anything |
| 2 | write the element into the cell | take the element out of the cell |
| 3 | advance `tail` with **release**: "this cell is filled" | advance `head` with **release**: "this cell is free" |

It is the parcel and the message again, in both directions. You will write it yourself in the coding practice. Remember to put `head` and `tail` on different cache lines with `alignas(64)` to avoid [false sharing](#/en/l/cpu-cache).

### When to use it

When one thread **prepares** something and then **publishes** it to another: raising a flag, publishing a pointer to a newly created object, pushing an element into a queue.

### Common mistakes

**Using `relaxed` for a flag that says "the data is ready".** The flag itself is still indivisible, but there is no order, so reading the data that goes with it is a data race.

**"release flushes the cache to RAM."** Nothing like that happens. It only constrains the order.

**release on one variable, acquire on another.** The two have to meet on the same variable to form a pair.

## 5. relaxed

### What it is

**`memory_order_relaxed`** keeps only the **indivisibility** and promises nothing about the order relative to other variables. A counter still counts correctly and loses nothing. But seeing 5 in the counter tells you nothing about any other data.

### How to use it

Counting handled requests. Nobody uses this counter to decide whether something else may be read:

```cpp run
#include <atomic>
#include <iostream>
#include <thread>
#include <vector>

std::atomic<long> handled{0};

int main() {
    {
        std::vector<std::jthread> workers;
        for (int t = 0; t < 4; ++t)
            workers.emplace_back([] {
                for (int i = 0; i < 50000; ++i)
                    handled.fetch_add(1, std::memory_order_relaxed);
            });
    }                                  // all joined before we read
    std::cout << handled << "\n";
}
```
```output
200000
```

### Under the hood

**A popular question: the counter inside [`shared_ptr`](#/en/l/smart-pointers).** Going up and going down use two different levels:

```cpp
void addRef() {
    count.fetch_add(1, std::memory_order_relaxed);
}
void dropRef() {
    if (count.fetch_sub(1, std::memory_order_acq_rel) == 1) delete object;
}
```

- **Up: `relaxed` is enough.** To copy a `shared_ptr` you must already have one, so the object is certainly alive. There is nothing to wait for.
- **Down: needs `acq_rel`** (acquire and release together). Whoever brings the counter to 0 deletes the object. Before that, all other threads must be **finished** with the object (the release part), and the one who deletes it must **see** everything they did (the acquire part). Without this, the destructor could run while the last write of another thread is not yet visible.

### When to use it

Statistics, progress bars, unique sequence numbers. How to recognise the case: **no other data** goes along with this variable.

### Common mistakes

**Changing everything to `relaxed` for speed.** On x86 a relaxed `fetch_add` and the default one produce **the same** instruction, `lock add`, so you gain nothing and add risk.

**Trusting `use_count()` with several threads.** The number may have changed right after you read it. Use it only for debugging.

## 6. seq_cst

### What it is

**`memory_order_seq_cst`** (*sequentially consistent*) is the **default** when you write nothing. It includes acquire and release and adds one more thing: there is **one common order** of all seq_cst operations, and all threads agree on it.

When do you need that extra? When two threads each **write their own variable and then read the other's**:

```diagram store-buffer
1. At first `x` and `y` are both 0. Core 1 writes `x = 1` and then reads `y`. Core 2 writes `y = 1` and then reads `x`.
2. Both writes are still in the private store buffers of the cores. RAM still holds 0 and 0.
3. Both read from RAM and **both see 0**. Each believes it came first.
4. With seq_cst the buffer has to be empty before the read may go on. At least one side must see 1, here it is both.
```

### How to use it

Run the experiment from the picture 20,000 times and count how often **both** saw 0:

```cpp run varies
#include <atomic>
#include <barrier>
#include <iostream>
#include <thread>

template <std::memory_order Write, std::memory_order Read>
int bothSawZero(int rounds) {
    std::atomic<int> x{0}, y{0};
    std::barrier sync(2);                      // lets both threads start together
    int r1 = 0, r2 = 0, count = 0;
    std::jthread other([&] {
        for (int i = 0; i < rounds; ++i) {
            sync.arrive_and_wait();
            x.store(1, Write);
            r1 = y.load(Read);
            sync.arrive_and_wait();
            if (r1 == 0 && r2 == 0) ++count;
            x = 0;
            y = 0;
        }
    });
    for (int i = 0; i < rounds; ++i) {
        sync.arrive_and_wait();
        y.store(1, Write);
        r2 = x.load(Read);
        sync.arrive_and_wait();
    }
    other.join();
    return count;
}

int main() {
    std::cout << "release/acquire: "
              << bothSawZero<std::memory_order_release, std::memory_order_acquire>(20000) << "\n";
    std::cout << "seq_cst:         "
              << bothSawZero<std::memory_order_seq_cst, std::memory_order_seq_cst>(20000) << "\n";
}
```

Press Run. The first line usually shows a few dozen to a few hundred rounds. The second one is **always** 0. This is one of the few times you can watch a CPU reorder things with your own eyes.

### Under the hood

On x86 the price is paid by the **write**. Compare the two levels:

```cpp asm
#include <atomic>

void put(std::atomic<int>& x) { x.store(1, std::memory_order_release); }
void putStrict(std::atomic<int>& x) { x.store(1); }
int get(std::atomic<int>& x) { return x.load(); }
```
```asm
put(std::atomic<int>&):
    mov DWORD PTR [rdi], 1             ; an ordinary write
    ret
putStrict(std::atomic<int>&):
    mov eax, 1
    xchg eax, DWORD PTR [rdi]          ; waits until the store buffer is empty, dozens of cycles
    ret
get(std::atomic<int>&):
    mov eax, DWORD PTR [rdi]           ; reading costs no more
    ret
```

### When to use it

Leave it at the default: write `x = 1` and `x.load()` and add nothing. Relax it only when you have **measured** that this is a hot spot and can **explain** why the weaker level is still correct.

### Common mistakes

**Saying only "seq_cst is stronger".** The interviewer is waiting for an example: two threads that write and then read crosswise, Dekker's algorithm, the store buffer.

**Mixing in weaker levels and still expecting a common order.** The common order only covers seq_cst operations. Once a `release` write is mixed in, the guarantee is gone.

## 7. Putting it together

| Level | Guarantees | Use it for |
|---|---|---|
| `relaxed` | only indivisibility | statistics |
| `acquire` (read), `release` (write) | see the message, see the parcel | flags, queues, locks |
| `acq_rel` | both, for operations that read and change | decrementing a reference count |
| `seq_cst` (default) | plus one common order for all threads | when you are not sure |

| | `volatile` | `atomic` | `mutex` |
|---|---|---|---|
| Indivisible operations | no | yes | the whole block of code |
| Order between threads | no | yes, depending on the level | yes |
| Protects several variables at once | no | no | yes |
| Use it for | hardware registers | flags, counters | the general case |

**What does lock-free mean?** Not simply "without a mutex", but a promise about **progress**:

| | With locks | Lock-free | Wait-free |
|---|---|---|---|
| One thread is stopped midway | may block all others | **at least one** thread always makes progress | **every** thread finishes in a bounded number of steps |
| Difficulty | moderate | very hard | hardest |

Lock-free does not mean faster. It is worth it when no thread may ever get stuck, for example in real-time audio.

**Everything in one example.** A server has a configuration that is read thousands of times per second and rarely changes. Readers never have to wait while a writer prepares a new one:

```cpp run
#include <atomic>
#include <iostream>
#include <memory>
#include <string>
#include <thread>
#include <vector>

struct Config {
    int version;
    std::string name;  // must always match version
};

// publishes a whole object at once
std::atomic<std::shared_ptr<const Config>> current;
std::atomic<bool> stop{false};
std::atomic<long> reads{0}, broken{0};                   // statistics only

void reader() {
    while (!stop.load(std::memory_order_relaxed)) {
        std::shared_ptr<const Config> c = current.load();
        if (c->name != "v" + std::to_string(c->version)) ++broken;
        reads.fetch_add(1, std::memory_order_relaxed);
    }
}

int main() {
    current = std::make_shared<const Config>(Config{0, "v0"});
    {
        std::vector<std::jthread> threads;
        for (int i = 0; i < 3; ++i) threads.emplace_back(reader);
        while (reads.load(std::memory_order_relaxed) == 0) std::this_thread::yield();
        for (int v = 1; v <= 1000; ++v)  // build a NEW one, then swap the pointer
            current = std::make_shared<const Config>(Config{v, "v" + std::to_string(v)});
        stop = true;
    }
    std::cout << "broken configs seen: " << broken << ", now at " << current.load()->name << "\n";
}
```
```output
broken configs seen: 0, now at v1000
```

1. `Config` has two fields that must match, so they **cannot** be two atomics. We put them into an object that is never modified and swap just **one pointer**.
2. Swapping the pointer is a **release** and reading it is an **acquire** (the default seq_cst includes both). So readers always see a completely built object.
3. `shared_ptr` keeps the old version alive until the last reader is done with it.
4. `stop` and `reads` have no data attached to them, so `relaxed` is enough.

**How to choose, in this order:** start with a **mutex** → for a single variable use an **atomic with the default order** → if you measured a hot spot and can justify it, **acquire/release** or **relaxed** → if you need a lock-free data structure, take **a proven library** and do not write your own for a real product.

## 8. Interview questions

### [am-what] [fresher] What is std::atomic for?
@short
It lets several threads read and modify a variable without a mutex. Each operation happens as a whole, so no update is lost and there is no data race. I often use it for counters and stop flags. It protects only one variable; if several must change together, use a mutex.
@detail
`std::atomic<T>` also works for a large struct, but it may use a lock internally. Check with `is_lock_free()`.
@follow Is an atomic as fast as a plain int? :: Reads are about the same on x86. Updates cost more, around 20 cycles, and much more when several cores fight over it.
@trap Saying atomics can replace a mutex everywhere.
@key
- indivisible, no lock
- counters, flags
- one variable only

### [am-volatile] [fresher] Does volatile make a variable safe between threads?
@short
No. volatile only requires the compiler to perform every read and write instead of dropping them or keeping the value in a register. It does not make operations atomic and gives no ordering between threads. It is meant for hardware registers or variables shared with a signal handler. Between threads, use std::atomic.
@detail
In Java and C#, `volatile` means something else, close to acquire/release. That is where the confusion comes from.
@follow Why does old code using volatile still work? :: Because on x86 aligned reads and writes are already atomic, and the CPU keeps a fairly strict order. It may break on ARM or with a different compiler.
@trap Answering yes.
@key
- not atomic
- no ordering
- for hardware
- use atomic

### [am-two-ops] [junior] x is an atomic<int>. Is if (x > 0) --x; safe?
@short
Not entirely. Each operation is atomic, so there is no data race, but between the check and the decrement another thread may have decremented too, so x can go negative. I use a compare_exchange loop: read the value, and if it is above zero try to change it to one less; on failure, retry.
@detail
`int cur = x; while (cur > 0 && !x.compare_exchange_weak(cur, cur - 1)) {}`

On failure `cur` receives the new value, so there is no need to read again.
@follow Is there another way? :: Use counting_semaphore with try_acquire, because this is exactly the problem of limiting slots. Or a mutex if something else must be updated too.
@trap Saying it is safe because x is atomic.
@key
- two operations
- can go negative
- a CAS loop

### [am-cas] [junior] What is compare-and-swap, and how do weak and strong differ?
@short
It is an atomic operation: if the variable still has the value I expect, change it to the new one; otherwise report failure and give me the current value. It is used in a loop to update without a lock. The weak version may fail even when the values are equal, so use it in loops. The strong one does not, so use it for a single attempt.
@detail
The reason for weak: older ARM uses a load-linked/store-conditional pair, which fails if anything touches the cache line.
@follow Is CAS always faster than a mutex? :: No. When many threads compete, most CAS attempts fail and are retried, burning CPU, while a mutex lets threads sleep.
@trap Forgetting that expected is overwritten on failure.
@key
- compare, then swap, atomically
- a retry loop
- weak may fail spuriously

### [am-acq-rel] [middle] Explain acquire and release with an example.
@short
Thread A writes the data and then stores a ready flag with release. Thread B loads the flag with acquire. If B sees true, it is guaranteed to see everything A wrote before the release. Release stops earlier writes from moving below it; acquire stops later reads from moving above it. A mutex works the same way: lock is acquire and unlock is release.
@detail
The pair only works when the acquire **reads the value** written by the release, on the same atomic variable.
@follow What if both use relaxed? :: The flag is still atomic but there is no ordering, so reading the data is a data race. It may still work on x86; on ARM you may see old data.
@trap Saying release "flushes the cache to RAM". Caches are already coherent between cores.
@key
- write data, release the flag
- acquire the flag, read data
- sees everything before the release
- a mutex does the same

### [am-refcount] [middle] Which memory orders does shared_ptr use for its counter?
@short
Incrementing can be relaxed, because whoever increments already holds a shared_ptr, so the object is certainly alive. Decrementing needs acquire-release: the release part makes sure this thread's operations on the object are finished, and the acquire part makes sure the last thread sees all of them before it runs the destructor.
@detail
With a `relaxed` decrement, the thread that destroys the object could run the destructor before another thread's last write is visible.

Another way to write it: `fetch_sub(1, release)`, with only the last owner calling `atomic_thread_fence(acquire)`.
@follow Why is use_count unreliable with several threads? :: Because the value may change right after you read it. Use it only for debugging.
@trap Saying both are relaxed because "it is only a counter".
@key
- increment relaxed
- decrement acq_rel
- the destructor sees every write

### [am-seqcst] [senior] When is acquire/release not enough, so that you need seq_cst?
@short
When two threads each write their own variable and then read the other's, as in Dekker's algorithm. With acquire-release, the read may overtake the write because the write is still in the store buffer, so both can see 0. seq_cst provides one order that all threads agree on, so at least one must see 1. On x86 this is also the only reordering that happens with ordinary memory.
@detail
An example (initially x = y = 0):

A: `x = 1; r1 = y;`, B: `y = 1; r2 = x;`. Only `seq_cst` rules out `r1 == 0 && r2 == 0`.
@follow What does seq_cst cost? :: On x86 a store becomes xchg or gets an mfence, tens of cycles; loads are unchanged. So keep the default unless the variable is on a hot path.
@trap Saying seq_cst is just "stronger" without an example.
@key
- write, then read each other's variable
- store buffer
- a single order
- Dekker

### [am-spsc] [senior] Design a lock-free queue for one producer and one consumer.
@short
A ring buffer with two atomic indices: only the consumer writes head and only the producer writes tail. The producer writes the element and then stores tail with release. The consumer loads tail with acquire, reads the element if there is one, and stores head with release to say the slot is free. Each index has one writer, so no CAS is needed. The two indices go on different cache lines.
@detail
To tell full from empty: leave one slot unused, or let the indices grow forever and take the remainder.

A further optimization: each side keeps a copy of the other's index and re-reads it only when the queue looks full or empty.
@follow What about several producers? :: They must claim slots with CAS or fetch_add and each slot needs its own sequence number, which is much harder. I would use a proven library, or a mutex if measurements say it is fast enough.
@trap Using relaxed for both indices.
@key
- ring buffer, two indices
- one writer per index
- release to publish, acquire to read
- alignas(64)

## 9. Before you walk into the interview

**Five things to remember**

1. atomic = indivisible; memory order = the order of everything around it.
2. release when publishing data, acquire when receiving it.
3. `volatile` is not for synchronizing threads.
4. Two atomic operations in a row are not one atomic operation.
5. When in doubt, use a mutex or keep the default `seq_cst`.

**Useful phrases**

| Term | How to use it |
|---|---|
| memory ordering | I would keep the default memory ordering. |
| acquire / release | The acquire load pairs with the release store. |
| happens-before | This creates a happens-before relationship. |
| compare-and-swap | We retry the compare-and-swap in a loop. |
| lock-free | Lock-free does not always mean faster. |

**Further reading:** [std::memory_order](https://en.cppreference.com/w/cpp/atomic/memory_order) · [Preshing: Acquire and release semantics](https://preshing.com/20120913/acquire-and-release-semantics/) · [Preshing: Memory reordering](https://preshing.com/20120515/memory-reordering-caught-in-the-act/)
