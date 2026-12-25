# Races, mutexes, semaphores
@hook Two threads run `counter++` a million times each and the result is not two million. Explain why at the level of CPU instructions and you are halfway through the threading part of the interview.

## 1. Definition and how it works

- **Data race**: two threads access the same memory, at least one writes, and there is no synchronization. In C++ this is **undefined behavior**.
- **Race condition**: the result depends on the order of execution. It can happen even without a data race.
- **Critical section**: code that only one thread may run at a time.
- **Mutex**: the lock that protects a critical section.

```diagram race-counter
1. `counter` is 5.
2. `counter++` takes three steps: read, add, write. Thread A has only done the read.
3. Thread B does all three: reads 5, writes 6.
4. A carries on with its old value and overwrites it with 6. One increment is lost.
```

```cpp run varies
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<int> counter{0};

void add() {
    for (int i = 0; i < 10000; ++i) {
        int old = counter.load();        // separate read and write, like a plain counter++
        std::this_thread::yield();       // simulates an interruption so the bug shows up
        counter.store(old + 1);
    }
}

int main() {
    std::thread a(add), b(add);
    a.join();
    b.join();
    std::cout << counter << " / 20000\n";
}
```

Press Run: the result is below 20000 and changes from run to run. This sample uses an `atomic` for each step so that it is not UB, yet it still loses updates. That is a race condition without a data race.

### Under the hood: how does a mutex work?

On Linux a mutex is an integer plus a **futex**.

1. The lock is free: one atomic instruction changes 0 to 1, about 20 ns, **without** entering the kernel.
2. The lock is taken: call into the kernel and sleep. The thread is woken when the lock is released, which costs a few microseconds.

Unlocking also guarantees that everything this thread wrote is visible to the next thread that locks.

```cpp run
#include <iostream>
#include <mutex>
#include <thread>

int counter = 0;
std::mutex m;

void add() {
    for (int i = 0; i < 100000; ++i) {
        std::lock_guard<std::mutex> lock(m);    // locks here, unlocks when the block ends
        ++counter;
    }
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

## 2. Usage and pitfalls

- Always lock through RAII: `std::lock_guard`, `std::scoped_lock`, `std::unique_lock`. Do not call `lock()` and `unlock()` yourself.
- Keep the mutex next to the data it protects, in the same class, and `mutable` if `const` functions need to lock it.
- Hold a lock as briefly as possible: no I/O and no unknown callbacks while holding it.
- For a single counter, `std::atomic` is simpler and faster.
- Find data races with ThreadSanitizer: `-fsanitize=thread`.

### Mistake 1: checking and acting separately

`if (!q.empty()) q.pop();` on a queue where each function locks: between the two calls another thread may take the element. You need a `tryPop()` that locks once for both.

### Mistake 2: a temporary lock that dies at once

`std::lock_guard<std::mutex>{m};` has no variable name: it locks and unlocks on the same line. The code after it is not protected.

### Mistake 3: locking only when writing

"Reading needs no lock" is wrong: reading while another thread writes is a data race, and you may see half-finished data.

### Mistake 4: returning a reference to protected data

`const Data& get() { lock_guard g(m); return data; }`: the lock is already released when the caller starts reading. Return a copy.

## 3. Comparison

| | Mutex | Spinlock | Semaphore | Atomic |
|---|---|---|---|---|
| When busy | sleeps | spins, burning CPU | sleeps | no lock |
| Threads allowed in | 1 | 1 | up to N | |
| Has an owner | yes | depends on the implementation | no | |
| Use for | the default | very short holds, inside kernels | limiting resources, signalling | a single variable |

| | `lock_guard` | `scoped_lock` | `unique_lock` |
|---|---|---|---|
| Number of mutexes | 1 | several, deadlock-free | 1 |
| Early unlock | no | no | yes |
| Works with condition_variable | no | no | yes |

| | `mutex` | `recursive_mutex` | `shared_mutex` |
|---|---|---|---|
| Locking again in the same thread | UB | allowed | UB |
| Several readers at once | no | no | yes |
| Note | the default | often a sign of poor design | pays off only with many reads and long enough holds |

## 4. Interview questions

### [rm-counter] [fresher] What goes wrong when two threads run counter++?
@short
counter++ is not one operation but read, add, write. Two threads can read the same value and then write the same result, so one increment is lost. In C++ this is a data race, which is undefined behavior. I fix it with std::atomic or a mutex.
@detail
On x86, `add [mem], 1` is one instruction but still not atomic between cores without the `lock` prefix.
@follow Does volatile help? :: No. volatile only stops the compiler from removing reads and writes. It does not make the operation atomic and does not synchronize threads.
@trap Saying "it is fine on a single core": a thread can still be interrupted in the middle.
@key
- read, add, write
- a lost update
- a data race is UB
- atomic, mutex

### [rm-mutex] [fresher] What is a mutex, and why use lock_guard?
@short
A mutex is a lock that lets only one thread into the protected code. lock_guard locks in its constructor and unlocks in its destructor, so the lock is released even on an early return or an exception. With manual lock and unlock it is easy to miss a path, and other threads then hang forever.
@detail
C++17 recommends `std::scoped_lock`, which does what `lock_guard` does and can lock several mutexes at once.
@follow When do you need unique_lock? :: To unlock early, lock later, transfer ownership, or use it with a condition_variable.
@trap Saying a mutex locks the data: it only locks code, and anyone who forgets to lock still gets in.
@key
- one thread at a time
- RAII
- early return, exceptions

### [rm-data-race] [junior] How does a data race differ from a race condition?
@short
A data race is a language concept: two threads access the same memory, at least one writes, without synchronization, and it is UB. A race condition is a logic bug: the result is wrong because of ordering. You can have a race condition without a data race, for example checking the balance and then withdrawing, where each step locks but not both together.
@detail
A familiar example without threads: checking that a file exists and then opening it (TOCTOU).
@follow Which one does ThreadSanitizer find? :: Only data races, and only on code paths that ran. Logical race conditions need reasoning and tests.
@trap Using the two terms as synonyms.
@key
- data race: UB
- race condition: ordering, logic
- check-then-act
- TSan finds data races

### [rm-semaphore] [junior] What is the difference between a mutex and a semaphore?
@short
A mutex lets one thread in and has an owner: whoever locks it unlocks it. A semaphore is a counter that lets up to N threads in, and one thread can decrease it while another increases it. I use a mutex to protect data and a semaphore to limit a resource, say 10 connections, or to signal between threads. C++20 has counting_semaphore.
@detail
A binary semaphore looks like a mutex but has no owner, so it cannot support priority inheritance.
@follow What is priority inversion? :: A high-priority thread waits for a lock held by a low-priority one, which in turn is starved by a medium-priority thread. Priority inheritance temporarily raises the holder's priority.
@trap Saying a semaphore is a mutex for several threads and stopping there.
@key
- owner, no owner
- 1, up to N
- protect, limit, signal

### [rm-spinlock] [middle] When would you use a spinlock instead of a mutex?
@short
When the lock is held for much less time than sleeping and waking would take, and the holder is sure not to be interrupted, for example inside a kernel. In ordinary programs it is rarely right: if the holder is descheduled, the others burn their whole time slice spinning. Modern mutexes spin briefly before sleeping anyway, so my default is a mutex.
@detail
Done properly: read normally until it looks free and only then `exchange` (test-and-test-and-set), with a `pause` instruction in the loop.
@follow Why read before the exchange? :: exchange always demands write ownership of the cache line, so many spinning threads keep stealing it from each other. With plain reads, every core can hold a shared copy.
@trap "Spinlocks are faster because they avoid the kernel": an uncontended mutex does not enter the kernel either.
@key
- very short holds
- no sleep, burns CPU
- wasteful if interrupted
- mutexes spin a little too

### [rm-cost] [middle] How much does a mutex cost, and what is a futex?
@short
Without contention it is one atomic instruction, about 20 nanoseconds, with no kernel call. With contention a thread must sleep and be woken, which costs a few microseconds plus a cold cache. A futex is the Linux mechanism that keeps the fast path in user space and calls the kernel only to wait. So the expensive part is contention, not the mutex itself.
@detail
To reduce contention: hold locks for less time, split the data into parts with their own locks (sharding), or let each thread keep its own result and merge at the end.
@follow Is shared_mutex always faster when reads dominate? :: No. Every reader still writes to a shared counter, so the cache line still bounces. With short critical sections a plain mutex is often faster.
@trap Saying "mutexes are slow because they always enter the kernel".
@key
- uncontended: ~20 ns
- contended: sleep, a few µs
- futex
- reduce contention

### [rm-interface] [senior] Every function of a queue locks a mutex. Is the queue thread-safe?
@short
Each call is safe, but using them together is not. empty, front and pop are three separate locks, and another thread can slip in between. The interface must combine them into one operation, such as tryPop returning an optional, or waitAndPop. It also must not return references, because the lock no longer protects them.
@detail
Why `std::queue::pop` does not return the value: if the copy threw, the element would be lost. An `optional` plus a move handles most cases.
@follow How do you stop users from forgetting the lock? :: Hide the data and the mutex in a Synchronized class that gives access only through a function taking a lambda and runs it while holding the lock.
@trap Answering "yes, because every function locks".
@key
- each function safe, combinations not
- check-then-act
- tryPop returns an optional
- no references out

### [rm-debug] [senior] A system occasionally gives wrong results and you suspect a race. How do you find it?
@short
First I run the tests under ThreadSanitizer, because it names the two conflicting lines. I make the bug more likely by running many times with more threads than cores and random delays. In parallel I list the shared data and which lock protects each piece; wherever there is no answer is a suspect. I do not fix it by adding a sleep.
@detail
TSan slows the program 5–15 times and only sees code that ran. Clang has `GUARDED_BY` annotations with `-Wthread-safety` for compile-time checks.
@follow Why does the bug vanish when you add logging? :: Because logging takes a lock internally and changes the timing, so the threads happen to run apart. The bug is still there.
@trap Adding locks everywhere until the problem goes away.
@key
- ThreadSanitizer
- repeat, inject delays
- a clear lock for each piece of data
- no sleeps

## 5. Before you walk into the interview

**Five things to remember**

1. `counter++` is read, add, write; it is not atomic.
2. A data race is UB; a race condition is an ordering bug.
3. Lock through RAII and give the lock variable a name.
4. An uncontended mutex is cheap; contention is expensive.
5. Lock the whole check-then-act, not each step.

**Useful phrases**

| Term | How to use it |
|---|---|
| data race | A data race is undefined behavior. |
| mutex | The mutex protects the counter. |
| critical section | Keep the critical section short. |
| contention | The real cost is contention. |
| atomic | The increment is not atomic. |

**Further reading:** [std::mutex](https://en.cppreference.com/w/cpp/thread/mutex) · [OSTEP: Locks](https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks.pdf) · [ThreadSanitizer](https://clang.llvm.org/docs/ThreadSanitizer.html)
