# Atomics and memory order
@hook This is the hardest part of threading and where mid-level and senior candidates differ. You do not need every rule by heart, but you should be able to explain why acquire/release is needed and why `volatile` is no substitute.

## 1. Definition and how it works

- **`std::atomic<T>`**: reads, writes and updates happen as a whole. Nobody sees a half-finished state, and it is not a data race.
- **Memory order**: how far **other** reads and writes around the atomic operation may be reordered.
- **happens-before**: the guarantee that one action is complete and visible before another.

Why does reordering exist? The compiler rearranges instructions to optimize, and the CPU writes through a **store buffer**, so other cores see the writes later. Within one thread you never notice. Between two threads you do.

```diagram publish-order
1. The most common pattern: write the data, then raise a flag saying it is ready.
2. With `relaxed`, thread B may see the flag before it sees the data.
3. **release** when writing the flag: every write above it must be complete first.
4. **acquire** when reading the flag: if it sees `true`, it sees everything A wrote before that.
```

```cpp run
#include <atomic>
#include <iostream>
#include <thread>

int data = 0;                       // an ordinary variable
std::atomic<bool> ready{false};

int main() {
    std::thread b([] {
        while (!ready.load(std::memory_order_acquire)) std::this_thread::yield();
        std::cout << data << "\n";                       // guaranteed to be 42
    });
    data = 42;
    ready.store(true, std::memory_order_release);
    b.join();
}
```
```output
42
```

### The levels

| Level | Guarantees | Used for |
|---|---|---|
| `relaxed` | atomicity only, no ordering | statistics counters |
| `acquire` (load) / `release` (store) | as in the picture above | flags, locks, queues |
| `acq_rel` | both, for read-modify-write operations | decreasing a reference count |
| `seq_cst` (default) | additionally one order that all threads agree on | when you are not sure |

### Under the hood: what does the CPU do?

- An atomic add on x86 is `lock xadd`. The core takes exclusive ownership of the cache line (the **MESI** protocol) and releases it when done. It does not lock the whole bus.
- x86 already keeps a fairly strict order, so an acquire load and a release store are plain `mov`s. A `seq_cst` store needs `xchg`, which costs more.
- ARM is weaker and needs special instructions (`ldar`, `stlr`). Code with missing acquire/release may work on your laptop and fail on a phone.

### Compare-and-swap (CAS)

`compare_exchange_weak(expected, desired)`: if the value equals `expected`, change it to `desired`. Otherwise write the current value into `expected` and return `false`. All lock-free algorithms are built on this.

```cpp run asm
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<int> best{0};

void raiseTo(int v) {
    int cur = best.load(std::memory_order_relaxed);
    while (cur < v && !best.compare_exchange_weak(cur, v, std::memory_order_relaxed)) {
        // failed: cur was refreshed, try again
    }
}

int main() {
    std::thread a([] { for (int i = 0; i <= 5000; ++i) raiseTo(i); });
    std::thread b([] { for (int i = 0; i <= 7000; ++i) raiseTo(i); });
    a.join();
    b.join();
    std::cout << best << "\n";
}
```
```output
7000
```

## 2. Usage and pitfalls

- Start with a mutex. Use atomics for single variables: counters and flags.
- Keep the default `seq_cst`. Relax it only when measurements call for it and you can explain why it is correct.
- Use `weak` for CAS in a loop and `strong` for a single attempt.
- Two atomics constantly written by different threads: separate them with `alignas(64)` to avoid false sharing.

### Mistake 1: using `volatile` to synchronize threads

`volatile` only makes the compiler perform every read and write. It is not atomic, gives no ordering between threads, and is still a data race. It is meant for hardware registers.

### Mistake 2: splitting one operation into two

`if (x > 0) --x;` with an atomic `x` is two operations, and another thread can get in between. So is `x = x + 1`, while `x += 1` and `++x` are atomic. To check and then change, use CAS.

### Mistake 3: `relaxed` for a "data is ready" flag

If the data itself is an ordinary variable, this is a data race. It must be release and acquire.

### Mistake 4: ABA

CAS only compares values. If a pointer goes from A to B and back to A (the old node was deleted and its address reused), the CAS succeeds although the data is different. Cures are a version number next to it, hazard pointers or RCU.

## 3. Comparison

| | `volatile` | `atomic` | `mutex` |
|---|---|---|---|
| Atomic | no | yes | the whole block of code |
| Ordering between threads | no | yes, depending on the memory order | yes |
| Protects several variables together | no | no | yes |
| Use for | hardware registers | flags, counters | the general case |

| | Lock-based | Lock-free | Wait-free |
|---|---|---|---|
| One thread is paused | may block all others | some thread always makes progress | every thread finishes in a bounded number of steps |
| Difficulty | moderate | very hard | hardest |

| | `compare_exchange_weak` | `compare_exchange_strong` |
|---|---|---|
| Fails although the values are equal | possible (on ARM) | no |
| Use when | inside a loop | a single attempt |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
