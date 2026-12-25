# Races, mutexes, semaphores
@hook Two threads each run `counter++` a million times and the result is not two million. Explain why at the level of CPU instructions and you have passed half of the threading part of the interview.

## Overview

The number 5 is written on a whiteboard. Two people are told to "add 1". The first one sees 5 and works out 6. At that very moment the second one also sees 5 and also works out 6. Both write 6 on the board. Two additions, but the number went up by one.

That is the whole problem of multithreading in one example. [Threads](#/en/l/process-thread-ipc) share memory, and something that looks like one step really consists of several smaller ones. Somebody else can get in between.

The cure is the same as in real life: keep a single pen next to the board. Only the person holding the pen may work, and puts it back when done. That pen is called a **mutex**.

```map
Data races :: Two threads touch the same memory without synchronisation.
Mutexes :: Only one thread may enter at a time.
lock_guard, scoped_lock, unique_lock :: Lock without ever forgetting to unlock.
Race conditions :: Every step is safe, the combination is still wrong.
Semaphores :: Let in at most N threads, or send a signal.
Spinlocks and the cost of locking :: Where locks are expensive, and when to wait in a loop.
```

## 1. Data races

### What it is

A **data race** needs three things at the same time:

1. two threads access **the same memory**;
2. at least one of them **writes**;
3. there is **no synchronisation** between them (no lock, no atomic).

In C++ a data race is **undefined behavior**. That is more than "the number may be wrong": in principle the program may do anything.

```diagram race-counter
1. `counter` is 5 and both threads are about to run `counter++`.
2. `counter++` takes three steps: read, add, write. Thread A has only done the read when it is stopped.
3. Thread B does all three: reads 5, writes 6.
4. A carries on with the old value in its hand and overwrites it with 6. One increment is lost.
```

### How to use it

Lose some additions yourself. This program splits `counter++` into a separate read and write to make the bug easy to see:

```cpp run varies
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<int> counter{0};

void add() {
    for (int i = 0; i < 10000; ++i) {
        int old = counter.load();        // step 1: read
        std::this_thread::yield();  // give up the CPU, as if interrupted here
        counter.store(old + 1);          // step 2: write
    }
}

int main() {
    std::thread a(add), b(add);
    a.join();
    b.join();
    std::cout << counter << " / 20000\n";
}
```

Press Run a few times: the result is always too small, and different every time. (This sample uses `atomic` for each step to avoid undefined behavior. Additions are still lost, because **the pair** of read and write is not protected.)

There are three ways to avoid data races, in the order you should try them:

1. **Do not share.** Each thread has its own data, combined at the end.
2. **Share, but nobody changes it.** Many threads reading data that never changes is always safe.
3. **Share and change it**: use [`std::atomic`](#/en/l/atomics-memory-order) for a single variable and a mutex for anything more.

### Under the hood

A slightly harder question: on x86 the compiler turns `++plain` into exactly **one** instruction. So why is it still wrong?

```cpp asm
#include <atomic>

int plain;
std::atomic<int> safe;

void addPlain() { ++plain; }
void addSafe() { ++safe; }
```
```asm
addPlain():
    add DWORD PTR plain[rip], 1        ; one instruction, but the CPU still reads, adds, writes
    ret
addSafe():
    lock add DWORD PTR safe[rip], 1    ; lock: keeps the cache line until all three are done
    ret
```

One instruction does not mean one step. Inside, the core still reads the value, adds, and writes it back. Two cores can interleave those steps. The `lock` prefix makes the core hold on to the [cache line](#/en/l/cpu-cache) during all three.

**Why does the C++ standard call this undefined behavior?** Because the compiler optimises under the assumption that nobody else touches an ordinary variable. It may read the variable **once** and keep it in a register, and your thread never sees the new value.

### Common mistakes

**Using `volatile` as a cure.** `volatile` only stops the compiler from skipping reads and writes. It does not turn three steps into one and synchronises nothing between threads.

**"Reading does not need a lock."** Wrong if another thread **writes** at that time. A read in the middle can see half-finished data: half old, half new.

**"It is fine on a single core."** A thread can still be interrupted right between the three steps, as in the picture.

**"I tried it and the result was right."** Data races depend on timing. It can work a million times on your machine and then fail on the customer's.

## 2. Mutexes

### What it is

A **mutex** (short for *mutual exclusion*) is a lock. Only one thread can hold it at a time. The code between locking and unlocking is called the **critical section**.

```diagram mutex-turns
1. Thread A gets the mutex and goes in. It is alone in there.
2. Thread B wants to go in too. The lock is taken, so B has to **sleep and wait**, using no CPU.
3. A unlocks. B is woken up, takes the lock and sees exactly the 6 that A has just written.
4. Two additions, and none is lost.
```

### How to use it

```cpp run
#include <iostream>
#include <mutex>
#include <thread>

int counter = 0;
std::mutex m;                                   // protects counter

void add() {
    for (int i = 0; i < 100000; ++i) {
        std::lock_guard<std::mutex> lock(m);    // locks here
        ++counter;
    }  // end of the block: unlocks by itself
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

Run it as often as you like, it is always exactly 200000.

In a real program put the mutex **in the same class** as the data it protects. The next example has two variables that must change **together**, so atomics alone would not do:

```cpp run
#include <iostream>
#include <mutex>
#include <thread>

class Stats {
    mutable std::mutex m;              // mutable: const functions lock too
    long sum = 0;                      // m protects both sum and count
    int count = 0;

public:
    void add(int x) {
        std::lock_guard lock(m);
        sum += x;
        ++count;  // nobody can see sum changed but count not yet
    }
    double average() const {
        std::lock_guard lock(m);
        return count ? double(sum) / count : 0;
    }
};

int main() {
    Stats s;
    std::thread a([&] { for (int i = 1; i <= 50; ++i) s.add(i); });
    std::thread b([&] { for (int i = 51; i <= 100; ++i) s.add(i); });
    a.join();
    b.join();
    std::cout << s.average() << "\n";
}
```
```output
50.5
```

### Under the hood

Many people say "a mutex is slow because it has to enter the kernel". Most of the time that is not true. On Linux a mutex is an integer plus a kernel mechanism called a **futex**:

1. **The lock is free**: one atomic instruction changes the number from 0 to 1. About 20 ns, **without** entering the kernel.
2. **The lock is taken**: call the kernel and go to sleep. When somebody unlocks, the kernel wakes the thread. This costs a few µs plus a [context switch](#/en/l/process-thread-ipc).

So the expensive thing is **contention** (many threads wanting one lock), not the mutex itself.

Unlocking does one more important thing: everything this thread has written is visible to the **next** thread that takes the lock. That is why variables inside a critical section do not need to be atomic.

### When to use it

Make the mutex your default when more than one variable has to change together, or when the data is a container. For **one** counter, `std::atomic<int>` is simpler and faster.

Hold the lock as briefly as possible: do not read files, do not use the network, and do not call somebody else's unknown function while holding it.

### Common mistakes

**Thinking that a mutex locks data.** It only locks **the code** that asks for it. A thread that forgets to lock can still touch the data, and nothing stops it.

**Returning a reference to protected data.** The lock is released as soon as the function ends, and only then does the caller start reading:

```cpp bad
const std::vector<int>& get() const {
    std::lock_guard lock(m);
    return data;                       // unlocks here, the reference escapes
}
```

The fix: return a **copy**, that is, change the return type to `std::vector<int>`.

**Locking twice in the same thread.** Function A locks `m` and calls function B, which also locks `m`: this is undefined behavior and usually hangs. `std::recursive_mutex` allows it, but needing one is usually a sign that you should split off an internal function that does not lock.

## 3. lock_guard, scoped_lock, unique_lock

### What it is

These three classes apply [RAII](#/en/l/raii-exceptions) to locks: the constructor locks, the destructor unlocks. Whether the function returns early or throws an exception, the lock is **always** released. So there is almost never a reason to call `m.lock()` and `m.unlock()` yourself.

### How to use it

Let us throw an exception while holding the lock. If it were not released, the second call would hang forever:

```cpp run
#include <iostream>
#include <mutex>
#include <stdexcept>

std::mutex m;

void work(bool fail) {
    std::lock_guard lock(m);
    if (fail) throw std::runtime_error("failed");
    std::cout << "worked\n";
}

int main() {
    try {
        work(true);
    } catch (const std::exception& e) {
        std::cout << "caught: " << e.what() << "\n";
    }
    work(false);                       // gets the lock, because it was released
}
```
```output
caught: failed
worked
```

The most important trick for short locking: **take the data out under the lock, process it outside**.

```cpp
std::vector<Job> batch;
{
    std::lock_guard lock(m);
    batch.swap(inbox);                 // just swaps three pointers, very fast
}                                      // unlocks here
for (Job& j : batch) process(j);       // the slow part: nobody has to wait
```

### Under the hood

`lock_guard` only holds a reference to the mutex, so it costs nothing compared with calling `lock` and `unlock` yourself. `unique_lock` also keeps a `bool` to remember whether it currently holds the lock. That allows it to unlock early, lock again, or hand ownership to another object.

### When to use it

| | `lock_guard` | `scoped_lock` | `unique_lock` |
|---|---|---|---|
| How many mutexes | 1 | several at once, avoiding [deadlock](#/en/l/deadlock-condvar) | 1 |
| Unlock early, lock again | no | no | yes |
| Transfer ownership (move) | no | no | yes |
| Works with `condition_variable` | no | no | yes |
| Use it when | the normal case | you need two or more locks | you need to wait or unlock early |

### Common mistakes

**Forgetting to name the variable.** This line compiles, but locks and unlocks **on the same line**:

```cpp bad
std::lock_guard<std::mutex>{m};        // a temporary, dead at the semicolon
++counter;                             // not protected
```

Write `std::lock_guard lock(m);` instead.

**Calling `lock()` yourself and returning early.** One branch without `unlock()` and all other threads are stuck forever, and the bug only shows when that branch is taken.

## 4. Race conditions

### What it is

A **race condition** is a **logic** error: the result is wrong because the steps run in an unexpected order. It can happen even when there is **no** data race.

An everyday example: a website says "1 ticket left". Two people see it and both press Buy. Each action is fine on its own, but between **looking** and **buying** the situation has changed. This pattern is called **check-then-act**.

| | Data race | Race condition |
|---|---|---|
| What it is | two threads touch one memory location without synchronisation | the result depends on the order of execution |
| Belongs to | the rules of the language: UB | the logic of the program |
| Found by | ThreadSanitizer | reasoning and tests |
| Fixed by | an atomic or a lock | locking **the whole group** of operations |

### How to use it

A popular question: "Every function of this queue locks the mutex. Is it thread-safe?" Each function is, but **combinations** are not:

```cpp bad
if (!q.empty())            // lock, look, unlock
    x = q.pop();           // another thread may have taken it in between
```

The fix is to put both actions into **one** function with **one** lock:

```cpp run
#include <atomic>
#include <iostream>
#include <mutex>
#include <optional>
#include <queue>
#include <thread>

template <class T>
class SafeQueue {
    std::queue<T> q;
    std::mutex m;

public:
    void push(T x) {
        std::lock_guard lock(m);
        q.push(std::move(x));
    }
    std::optional<T> tryPop() {             // look and take under one lock
        std::lock_guard lock(m);
        if (q.empty()) return std::nullopt;
        T x = std::move(q.front());
        q.pop();
        return x;
    }
};

int main() {
    SafeQueue<int> q;
    for (int i = 0; i < 1000; ++i) q.push(1);

    std::atomic<int> taken = 0;
    auto worker = [&] { while (auto x = q.tryPop()) taken += *x; };
    {
        std::jthread a(worker), b(worker), c(worker);
    }                                       // waits for all three
    std::cout << taken << "\n";
}
```
```output
1000
```

`std::optional` answers both questions at once: was there an element, and if so, which one. Three threads compete, and no element is lost or taken twice.

### Under the hood

**A design in which nobody can forget the lock.** Hide the data and the mutex in a class with a single way in: hand it a function, and it runs that function while holding the lock.

```cpp run
#include <iostream>
#include <map>
#include <mutex>
#include <string>

template <class T>
class Synchronized {
    T value;
    std::mutex m;

public:
    template <class F>
    auto with(F f) {
        std::lock_guard lock(m);
        return f(value);                    // the whole of f runs under the lock
    }
};

int main() {
    Synchronized<std::map<std::string, int>> stock;
    stock.with([](auto& s) { s["ticket"] = 1; });

    auto buy = [](auto& s) {                // check and sell as one block
        if (s["ticket"] == 0) return false;
        --s["ticket"];
        return true;
    };
    std::cout << stock.with(buy) << stock.with(buy) << "\n";
}
```
```output
10
```

The first buyer succeeds (1), the second does not (0). There is no way to touch the `map` without going through the lock.

**Why does `std::queue::pop()` not return the value?** If it removed the element and then copied it for you, and the copy threw an exception, the element would be lost. So the standard library splits this into `front()` and `pop()`. With several threads you have to join them again yourself, as `tryPop` does above.

### Common mistakes

**"I already use atomics, why is it still wrong?"** Two atomic operations next to each other do **not** make one atomic operation. `if (balance >= 80) balance -= 80;` with an atomic `balance` can still make the account negative. You will fix exactly this bug yourself in the coding practice at the end of the page.

**Checking that a file exists and then opening it.** Between the two steps the file can be deleted. This bug even has its own name, TOCTOU (*time of check to time of use*). Just open it and look at the error.

## 5. Semaphores

### What it is

A **semaphore** is a **counter** of how many places are left. It has two operations:

- **`acquire()`**: ask for a place. If there is one, the counter goes down. If not, sleep and wait.
- **`release()`**: give a place back. The counter goes up and one waiting thread is woken.

It is like the display at a car park: "3 spaces free". When it is full, the next car has to wait until one leaves.

```diagram semaphore
1. There are three database connections, so the counter starts at 3.
2. T1 and T2 call `acquire`, and each time the counter goes down by 1.
3. T3 takes the last place. The counter is 0, so T4 has to sleep and wait.
4. T2 is done and calls `release`. T4 is woken up and takes its place.
```

### How to use it

**Limiting how many threads run at once.** Ten threads, but at most three may be inside:

```cpp run
#include <algorithm>
#include <chrono>
#include <iostream>
#include <mutex>
#include <semaphore>
#include <thread>
#include <vector>

std::counting_semaphore<3> slots(3);
std::mutex m;
int inside = 0, most = 0;

void useConnection() {
    slots.acquire();                                             // ask for a slot
    { std::lock_guard lock(m); most = std::max(most, ++inside); }
    std::this_thread::sleep_for(std::chrono::milliseconds(2));   // do the work
    { std::lock_guard lock(m); --inside; }
    slots.release();                                             // give it back
}

int main() {
    std::vector<std::jthread> threads;
    for (int i = 0; i < 10; ++i) threads.emplace_back(useConnection);
    threads.clear();  // wait for all of them
    std::cout << std::boolalpha << "never more than 3 inside: " << (most <= 3) << "\n";
}
```
```output
never more than 3 inside: true
```

**Signalling between two threads.** Start with 0 places, so the waiting side sleeps until the other one calls `release`:

```cpp run
#include <iostream>
#include <semaphore>
#include <thread>

std::binary_semaphore ready(0);        // no signal yet
int data = 0;

int main() {
    std::jthread consumer([] {
        ready.acquire();               // wait for the signal
        std::cout << "got " << data << "\n";
    });
    data = 42;
    ready.release();                   // "the data is ready"
}
```
```output
got 42
```

### Under the hood

The key difference from a mutex: a semaphore has **no owner**. One thread calls `acquire` and another calls `release`, which is perfectly normal, as in the signalling example. A mutex must be unlocked by the thread that locked it.

Because it does not know who holds it, a semaphore cannot cure **priority inversion**. This is what happens: a **high** priority thread waits for a lock held by a **low** priority thread. The low one does not get to run, because a **medium** priority thread is using the CPU. So the most important thread waits for one that has nothing to do with it. This bug once made the Mars Pathfinder reset itself on Mars. A mutex can turn on *priority inheritance*: the priority of the thread holding the lock is raised for a while.

### When to use it

| | Mutex | Semaphore |
|---|---|---|
| Threads allowed in | 1 | up to N |
| Has an owner | yes, whoever locks must unlock | no |
| Used to | **protect data** | **limit** a resource, **send a signal** |

### Common mistakes

**Answering "a semaphore is a mutex for several threads" and stopping there.** Also mention ownership and signalling.

**Forgetting `release` when an exception is thrown.** `std::counting_semaphore` has no ready-made class like `lock_guard`. Write a small class that calls `release` in its destructor.

**Protecting data with a semaphore whose N is greater than 1.** N threads are inside at once, so shared data still needs a mutex. Look at the first example: `inside` and `most` have a mutex of their own.

## 6. Spinlocks and the cost of locking

### What it is

When a lock is taken, a mutex puts the thread to **sleep**. A **spinlock** does something else: it **loops**, asking "free yet? free yet?" until it gets the lock. It saves the effort of sleeping and waking, but burns CPU while waiting.

It is like waiting for a lift: stand at the door and keep pressing the button, or sit down until somebody calls you. If the lift is sure to come within two seconds, standing there makes sense.

### How to use it

First, measure what a mutex really costs:

```cpp run varies
#include <chrono>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

double nsPerLock(int threads) {
    const int total = 400000;
    std::mutex m;
    long counter = 0;
    auto start = std::chrono::steady_clock::now();
    {
        std::vector<std::jthread> ts;
        for (int t = 0; t < threads; ++t)
            ts.emplace_back([&] {
                for (int i = 0; i < total / threads; ++i) {
                    std::lock_guard lock(m);
                    ++counter;
                }
            });
    }
    std::chrono::duration<double, std::nano> ns = std::chrono::steady_clock::now() - start;
    return ns.count() / total;
}

int main() {
    std::cout << "1 thread:  " << nsPerLock(1) << " ns per lock\n";
    std::cout << "4 threads: " << nsPerLock(4) << " ns per lock\n";
}
```

Press Run. With one thread, locking and unlocking takes a few to a few dozen nanoseconds. With four threads competing, **the same amount of work** costs clearly more. More threads make it slower, because all they do is queue up for each other.

The spinlock itself is something you will write in the coding practice. The idea: a `std::atomic<bool>`, and an operation repeated in a loop that says "set it to `true` and tell me the old value". An old value of `false` means the lock was free and is now yours.

### Under the hood

**Why does a good spinlock "read first, change later"?** The instruction that changes the value (`exchange`) always demands the **right to write** the cache line, even when it fails. Eight threads spinning with `exchange` are eight cores tearing at one line. So people only **read** until the lock looks free, because many cores can hold a copy for reading, and only then try `exchange` once.

**`std::shared_mutex`** (a reader-writer lock) lets many **readers** in together, while a writer enters alone. That sounds very attractive, but every reader still has to **write** to the counter of "how many are reading". The cache line of that counter is then fought over again. With a short critical section an ordinary mutex is usually still faster.

### When to use it

- **Spinlock**: only if the lock is held extremely briefly **and** its holder is certain not to be interrupted. That is true in a kernel and rarely true in ordinary programs. Modern mutexes spin for a moment before sleeping anyway, so use a mutex by default.
- **`shared_mutex`**: when there are far more reads than writes **and** each read takes long enough.

When you have measured heavy contention, try these in order: hold the lock **for a shorter time** → **split** the data and give each part its own lock (*sharding*) → give each thread **its own result** and combine them at the end.

### Common mistakes

**"A spinlock is faster because it does not enter the kernel."** A mutex without contention does not enter the kernel either.

**Using a spinlock in an ordinary program.** If the operating system stops the thread holding the lock, all others spin uselessly through their entire time on the CPU.

**Switching to `shared_mutex` without measuring.** Very often it gets slower.

## 7. Putting it together

| | Mutex | Spinlock | Semaphore | Atomic |
|---|---|---|---|---|
| When it is taken | sleeps | loops, burning CPU | sleeps | there is no lock |
| Threads allowed in | 1 | 1 | up to N | no limit |
| Has an owner | yes | depends on the implementation | no | no |
| Use it for | the default | extremely short locks, kernels | limiting resources, signalling | a single variable |

**Everything in one example.** A cache: many threads ask for data, each item may be loaded only **once**, and there are at most two downloads at a time.

```cpp run
#include <atomic>
#include <chrono>
#include <future>
#include <iostream>
#include <map>
#include <mutex>
#include <semaphore>
#include <thread>
#include <vector>

class Cache {
    std::map<int, std::shared_future<int>> items;      // m protects this map
    std::mutex m;
    std::counting_semaphore<2> slots{2};  // at most two downloads at once
    std::atomic<int> loads{0};  // a single variable: atomic is enough

    int load(int id) {
        slots.acquire();
        ++loads;
        std::this_thread::sleep_for(std::chrono::milliseconds(5));
        slots.release();
        return id * 100;
    }

public:
    int get(int id) {
        std::promise<int> mine;
        std::shared_future<int> result;
        bool first = false;
        {
            std::lock_guard lock(m);  // look up and sign up under ONE lock
            auto it = items.find(id);
            if (it == items.end()) {
                first = true;
                it = items.emplace(id, mine.get_future().share()).first;
            }
            result = it->second;
        }  // unlock before the download
        if (first) mine.set_value(load(id));
        return result.get();                           // latecomers wait here
    }
    int loadCount() const { return loads; }
};

int main() {
    Cache cache;
    std::atomic<int> sum = 0;
    {
        std::vector<std::jthread> threads;
        for (int i = 0; i < 12; ++i)
            threads.emplace_back([&, i] { sum += cache.get(i % 3); });
    }
    std::cout << "sum " << sum << ", loads " << cache.loadCount() << "\n";
}
```
```output
sum 1200, loads 3
```

Twelve threads ask for three items. Each item is loaded once, even when several threads ask at the same moment. Four decisions in the code:

1. The **mutex** protects the `map`, because that is a container and not a single variable.
2. "If it is not there, sign up for it" is **check-then-act**, so it sits inside one lock.
3. The slow part (the download) is **outside** the lock. Threads asking for other items do not have to wait.
4. The **semaphore** limits the number of downloads and the **atomic** counts them.

**You suspect a race. How do you find it?** Answer step by step:

1. Run the tests with **ThreadSanitizer**: `g++ -fsanitize=thread -g app.cpp`. It points at the two lines of code that collide (a sample report is at the end).
2. TSan only sees code paths that **were executed**, and slows the program down 5 to 15 times. So make the bug more likely: run many times, use more threads than cores, add random delays.
3. List all shared data and write down **which lock protects it**. Wherever you cannot answer, you have a suspect. Clang can help at compile time with `GUARDED_BY` annotations and the flag `-Wthread-safety`.
4. Do **not** fix it by adding a `sleep`. That only makes the bug rarer. It is also why adding a log line sometimes makes the bug "disappear": logging takes a lock inside and shifts the timing.

A ThreadSanitizer report looks like this. Read the two lines with `#0`: those are the two places that collide.

```text
WARNING: ThreadSanitizer: data race
  Write of size 4 at 0x55d0 by thread T2:
    #0 add() app.cpp:8
  Previous write of size 4 at 0x55d0 by thread T1:
    #0 add() app.cpp:8
```

## 8. Interview questions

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

## 9. Before you walk into the interview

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
