# Deadlock and condition_variable
@hook Two topics that always come together: how threads **wait for each other correctly**, and what happens when they wait for each other forever. "Write a producer-consumer queue" is the most common threading exercise.

## Overview

When several [threads](#/en/l/process-thread-ipc) work on one task, sooner or later they have to **wait for each other**. This lesson is about the two sides of waiting.

**Waiting the wrong way.** Two children want to draw. One holds the pencil, the other holds the paper. Each says: "give me yours first". Nobody gives in, and both sit there forever. That is a **deadlock**.

**Waiting the right way.** You order a coffee and get a little pager. You sit down and relax instead of asking "is it ready?" at the counter every minute. When it is ready the pager buzzes and you go and get it. That is a **condition_variable**.

```map
Deadlock :: Threads waiting for each other in a circle.
Preventing deadlock :: Lock in a fixed order, or lock everything at once.
condition_variable :: Sleep until somebody calls you.
False wakeups and lost signals :: Why wait always needs a condition.
Producer-consumer queues :: One side creates work, the other side does it.
```

## 1. Deadlock

### What it is

A **deadlock** is when two or more threads wait for each other **in a circle**, so that none of them can go on. The program does not crash and reports no error. It just stands still.

```diagram deadlock-cycle
1. Thread A locks [mutex](#/en/l/race-mutex) 1.
2. At the same time thread B locks mutex 2.
3. A also needs mutex 2, and B also needs mutex 1. Both go to sleep, and nobody is awake to unlock anything.
4. If everybody locks 1 first and then 2, B has to wait right at the start, while it **holds nothing yet**. A finishes and then it is B's turn.
```

### How to use it

A program with a deadlock hangs, so it cannot be run here for you to watch. This sample uses a lock that **knows how to give up**: `try_lock_for` waits at most 50 ms and then reports failure. An ordinary `std::mutex` would stay on that line forever.

```cpp run
#include <atomic>
#include <chrono>
#include <functional>
#include <iostream>
#include <latch>
#include <mutex>
#include <thread>

std::timed_mutex pen, paper;
std::latch holding(2), tried(2);  // a latch waits until 2 threads have arrived
std::atomic<int> stuck = 0;

void draw(std::timed_mutex& first, std::timed_mutex& second) {
    std::lock_guard lock(first);              // hold one thing
    holding.arrive_and_wait();  // until the other one holds something too
    if (second.try_lock_for(std::chrono::milliseconds(50))) second.unlock();
    else ++stuck;  // an ordinary lock would hang here forever
    tried.arrive_and_wait();
}

int main() {
    std::thread a(draw, std::ref(pen), std::ref(paper));
    std::thread b(draw, std::ref(paper), std::ref(pen));   // the opposite order
    a.join();
    b.join();
    std::cout << stuck << " of 2 threads could not continue\n";
}
```
```output
2 of 2 threads could not continue
```

Each thread holds exactly what the other one needs. The two lines in `main` that start the threads show the root of the problem: the two sides lock in **opposite order**.

In a real program there is no `latch` forcing both sides into this corner. It only happens when the timing is just right, so the code can run well for months and then hang on a busy day.

### Under the hood

A deadlock needs **four conditions** at the same time, known as the *Coffman conditions*. Compare them with the two children:

| Condition | Meaning | In the example |
|---|---|---|
| Mutual exclusion | only one can hold each thing | there is only one pencil |
| Hold and wait | holding one thing while asking for another | holding the pencil, demanding the paper |
| No preemption | nobody can take something out of another's hands | no snatching |
| Circular wait | A waits for B and B waits for A | each child waits for the other |

Because **all four** are needed, breaking just **one** of them is enough to be free of deadlocks.

### Common mistakes

**Answering only "the program hangs".** You must say that they wait for each other in a circle, and give the example with two locks.

**Confusing it with an endless loop.** An endless loop keeps the CPU at 100%. In a deadlock all threads sleep and the CPU is close to 0%. This is the first clue when a server hangs.

**Thinking that it takes two mutexes.** One is enough. Lock the same `std::mutex` twice in one thread. Or let a destructor hold a lock and call `join`, while the other thread needs that very lock to finish. Or let a job in a [thread pool](#/en/l/process-thread-ipc) wait for another job that is queued behind it.

## 2. Preventing deadlock

### What it is

Preventing deadlock means designing the program so that at least one of the four conditions **never** occurs:

| Condition | How to break it | Common? |
|---|---|---|
| Mutual exclusion | do not share data, or use atomics | where possible |
| **Hold and wait** | lock everything at once with `std::scoped_lock` | **very** |
| No preemption | `try_lock`: if it fails, release everything and start again | rare |
| **Circular wait** | everybody locks in **the same order** | **very** |

### How to use it

**Option 1: lock everything at once.** Two threads swap things between two shelves in opposite directions, a thousand times each:

```cpp run
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

struct Shelf {
    std::mutex m;
    std::vector<int> items;
};

void swapItems(Shelf& a, Shelf& b) {
    std::scoped_lock lock(a.m, b.m);  // locks both, the order does not matter
    std::swap(a.items, b.items);
}

int main() {
    Shelf left, right;
    left.items = {1, 2, 3};
    std::thread t1([&] { for (int i = 0; i < 1000; ++i) swapItems(left, right); });
    std::thread t2([&] { for (int i = 0; i < 1000; ++i) swapItems(right, left); });
    t1.join();
    t2.join();
    std::cout << left.items.size() + right.items.size() << " items, no deadlock\n";
}
```
```output
3 items, no deadlock
```

**Option 2: agree on an order.** When the locks are spread over functions that call each other, you cannot lock them all at once. Make a rule such as "the lock of `Bank` first, then the lock of `Account`" and write it down. Two objects of the same type have no natural order, so use their **addresses**:

```cpp
void lockInOrder(Shelf& a, Shelf& b) {
    Shelf* first = &a;
    Shelf* second = &b;
    if (std::less<Shelf*>{}(second, first)) std::swap(first, second);
    std::lock_guard l1(first->m);  // the lower address is always locked first
    std::lock_guard l2(second->m);
    // work with both
}
```

### Under the hood

How does `scoped_lock` avoid a deadlock when two threads pass the mutexes in opposite order? It locks one and then only **tries** (`try_lock`) the other. If that fails, it **releases the one it holds** and starts again. So it never sleeps while holding something.

If you write something like this yourself, beware of **livelock**. Two people meet in a narrow corridor, both step to the left, then both step to the right, and so on forever. Everybody is busy and nobody gets past. The cure is to wait a **random** time before trying again.

### When to use it

- Several locks needed **in one place**: `std::scoped_lock(a, b)`. The simplest way.
- Locks at **several levels of functions**: a fixed order. Large projects even give each mutex a level number, and the debug build checks that locks are only taken from higher to lower levels.
- Best of all, **reduce the places that hold two locks**, and hold locks very briefly.

### Common mistakes

**Calling a callback while holding a lock.** A callback is somebody else's code. It may call back into your object and lock the same mutex, or lock another mutex in the opposite order. The fix: **copy the list, unlock, and only then call**.

```cpp
void notifyAll() {
    std::vector<std::function<void()>> copy;
    {
        std::lock_guard lock(m);
        copy = callbacks;                     // only copy under the lock
    }
    for (auto& f : copy) f();                 // call while holding nothing
}
```

A consequence worth mentioning: a callback may still be called right **after** it was unregistered. Say so in the documentation, or hold the listeners by [`weak_ptr`](#/en/l/observer-command). Do not patch it with a `recursive_mutex`: the hang goes away, but now a callback can change the list while you are walking through it.

**Locking in the order of the parameters.** A function `f(a, b)` that locks `a` and then `b` looks very orderly. But when somebody calls `f(b, a)` at the same time, that is the opposite order.

**Forgetting that both objects may be the same.** `std::scoped_lock(a.m, a.m)` with one and the same mutex is undefined behavior. A function that takes two objects has to consider being given the same one twice.

## 3. condition_variable

### What it is

**`std::condition_variable`** lets a thread **sleep** until some condition becomes true, and lets another thread **wake it up**. It always comes with two more things, and leaving out either is a bug:

- a **variable** that records the condition (for example `ready`, or whether a queue is empty);
- a **mutex** that protects this variable.

The `condition_variable` itself remembers nothing. It is only the bell.

```diagram condvar-wait
1. The consumer locks the mutex and then checks the queue. Empty, no work yet.
2. `wait` **unlocks and falls asleep in a single step**. Nobody can get in between.
3. The producer can take the mutex, adds a job to the queue and calls `notify`.
4. The consumer wakes up, **locks again**, **checks the condition again**, and only then takes the job.
```

### How to use it

```cpp run
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <string>
#include <thread>

std::mutex m;
std::condition_variable cv;
std::string drink;
bool ready = false;                           // the condition, protected by m

void customer() {
    std::unique_lock lock(m);
    cv.wait(lock, [] { return ready; });      // sleep until ready is true
    std::cout << "enjoying " << drink << "\n";
}

int main() {
    std::jthread t(customer);
    {
        std::lock_guard lock(m);
        drink = "coffee";
        ready = true;  // change the condition under the lock
    }
    cv.notify_one();                          // ring the bell
}
```
```output
enjoying coffee
```

`cv.wait(lock, condition)` does three things:

1. Check the condition. If it is true, go on at once without sleeping at all.
2. If it is false, unlock and fall asleep, in one step that nobody can interrupt.
3. When woken up: lock again and go back to step 1.

Thanks to step 1 it does not matter which thread runs first. If `main` finishes the coffee before the customer sits down, the customer sees that `ready` is already `true` and starts drinking.

### Under the hood

**Why must it be a `unique_lock`?** Because `wait` has to unlock and lock again along the way. `lock_guard` cannot do that, so passing one does not compile.

**Does a sleeping thread use the CPU?** No. The operating system takes it off the list of threads that may run and only puts it back on a `notify`. This is the big difference from a loop that keeps asking and sleeping.

**`notify` inside or outside the lock?** Both are correct. Outside is usually slightly better, because the thread that wakes up does not have to wait for you to unlock. There is one exception: if the other side may wake up and **destroy the object** containing the `cv`, call `notify` while you still hold the lock.

| | `notify_one` | `notify_all` |
|---|---|---|
| Wakes | one thread | all waiting threads |
| Use it when | each signal is one job that anybody can do | the shared state has changed, as when shutting down |
| Risk | it may wake somebody waiting for something else | many threads wake up and go back to sleep |

### When to use it

| You are waiting for | Use |
|---|---|
| any condition on data protected by a lock | `condition_variable` |
| one result, exactly once | `std::future` |
| N threads to arrive at one point | `std::latch`, `std::barrier` (C++20) |
| a free place, or signals that can be counted | a [semaphore](#/en/l/race-mutex) |

### Common mistakes

**Asking and sleeping in a loop.** `while (!ready) sleep(10ms);` looks simple but has three problems: it uses the CPU while nothing happens, it reacts up to 10 ms late, and reading `ready` without a lock is a [data race](#/en/l/race-mutex).

**Using `notify_one` when threads wait for different conditions.** The signal may wake somebody who does not need it. That thread checks, sees it is not its turn and goes back to sleep. The one that really needed the signal is never called.

## 4. False wakeups and lost signals

### What it is

These are the two traps that make a condition **mandatory** for `wait`:

- **False wakeup** (*spurious wakeup*): `wait` returns although **nobody** called `notify`. The C++ standard allows this. And even after a real call, another thread may have been quicker and taken the element before you got the lock back.
- **Lost signal** (*lost wakeup*): `notify` is called while **nobody is waiting yet**. The signal is not stored anywhere, it is gone. A thread that starts waiting afterwards may sleep forever.

```diagram lost-wakeup
1. The consumer checks the flag and sees: not done. It is about to fall asleep.
2. **At that very moment** the producer changes the flag (without the lock) and calls `notify`. Nobody is asleep yet, so nobody receives it.
3. The consumer falls asleep. The signal has passed, and there will be no other.
4. If changing the flag requires **holding the lock**, the producer cannot get in between. From the check to falling asleep is one solid block.
```

### How to use it

Let us ring the bell before anybody sits down to wait. Once we wait without a condition, once with one:

```cpp run
#include <chrono>
#include <condition_variable>
#include <iostream>
#include <mutex>

int main() {
    std::mutex m;
    std::condition_variable cv;
    bool ready = false;

    {
        std::lock_guard lock(m);
        ready = true;
    }
    cv.notify_one();  // nobody is waiting: the bell rings in an empty room

    auto limit = std::chrono::milliseconds(50);
    std::unique_lock lock(m);
    bool heard = cv.wait_for(lock, limit) == std::cv_status::no_timeout;
    bool seen = cv.wait_for(lock, limit, [&] { return ready; });

    std::cout << std::boolalpha;
    std::cout << "waiting for the bell:      " << heard << "\n";
    std::cout << "looking at the condition:  " << seen << "\n";
}
```
```output
waiting for the bell:      false
looking at the condition:  true
```

`wait_for` is `wait` with a time limit. The first time it only listens for the bell: after 50 ms there was still nothing. An ordinary `wait` would have slept forever. The second time it **looks at the variable** and sees at once that everything is ready.

### Under the hood

`cv.wait(lock, pred)` is really just a short way of writing this loop:

```cpp
while (!pred()) cv.wait(lock);
```

The one word `while` takes care of both traps. After a false wakeup the check says no, so it sleeps again. If the signal came early the check says yes, so it does not sleep at all.

But the `while` only helps if the variable is **changed under the lock**. The reason is in the picture above: the consumer holds the lock all the way from checking to falling asleep. Whoever wants to change the flag needs that lock, so the change can only happen **before** the check or **after** the consumer is asleep. No gap is left.

### Common mistakes

**Writing `if` instead of `while`.** After one false wakeup you carry on with an empty queue, and `pop` on an empty queue is undefined behavior.

**"The flag is atomic, so it needs no lock."** An atomic only guarantees that reads and writes of the flag are not torn. It does not close the gap between checking and falling asleep. You still have to change the flag under the lock.

**"That is so rare, we can ignore it."** In a program that does something a billion times, a rare bug happens every day. And it will be the hardest one to find.

## 5. Producer-consumer queues

### What it is

The **producer** creates work and the **consumer** does it. Between them is a queue. Thanks to the queue, the two sides do not have to run at the same speed and do not need to know each other.

Examples are everywhere: a network thread receiving requests and threads handling them, a thread decoding video and one drawing it, a program and its logging thread.

### How to use it

One producer, two consumers. The hard part is not taking a job, but knowing **when to stop**:

```cpp run
#include <atomic>
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <queue>
#include <thread>

std::mutex m;
std::condition_variable cv;
std::queue<int> jobs;                         // m protects jobs and done
bool done = false;
std::atomic<int> sum = 0;

void consumer() {
    while (true) {
        int job;
        {
            std::unique_lock lock(m);
            cv.wait(lock, [] { return !jobs.empty() || done; });
            if (jobs.empty()) return;         // woken by done, nothing left
            job = jobs.front();
            jobs.pop();
        }                                     // unlock before doing the job
        sum += job;
    }
}

int main() {
    std::thread a(consumer), b(consumer);
    for (int i = 1; i <= 100; ++i) {
        { std::lock_guard lock(m); jobs.push(i); }
        cv.notify_one();                      // one new job: call one worker
    }
    { std::lock_guard lock(m); done = true; }
    cv.notify_all();                          // closing time: call everybody
    a.join();
    b.join();
    std::cout << sum << "\n";
}
```
```output
5050
```

Notice that the waiting condition has **two** parts: there is a job, **or** we are done. Without the second part the consumers would sleep forever once the work is finished, and `join` would never return. The order of the checks matters too: `jobs.empty()` is asked first, so all remaining jobs still get done.

C++20 offers a shorter way. `std::jthread` comes with a stop request, and `condition_variable_any` knows how to listen to it, so no `done` flag is needed:

```cpp run
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <queue>
#include <thread>

int main() {
    std::mutex m;
    std::condition_variable_any cv;
    std::queue<int> jobs;
    int sum = 0;
    {
        std::jthread worker([&](std::stop_token stop) {
            std::unique_lock lock(m);
            // false: asked to stop and no jobs left
            while (cv.wait(lock, stop, [&] { return !jobs.empty(); })) {
                sum += jobs.front();
                jobs.pop();
            }
        });
        for (int i = 1; i <= 10; ++i) {
            { std::lock_guard lock(m); jobs.push(i); }
            cv.notify_one();
        }
    }  // jthread: request stop, wait for the rest
    std::cout << sum << "\n";
}
```
```output
55
```

### Under the hood

**The queue needs a limit.** If the producer is faster than the consumers, the queue grows until RAM runs out. When it is full, the producer has to **wait**. This is called *backpressure*: the pressure goes back to the side that creates the work.

Now there are two kinds of waiting threads, waiting for two **different** things:

| Who waits | For what | Who calls |
|---|---|---|
| a consumer | the queue **has an element** | the producer, after adding |
| the producer | the queue **has room** | a consumer, after taking |

That is why you need **two** `condition_variable`s. With only one and `notify_one`: a consumer takes an element and announces "there is room", but the bell wakes **another consumer**. It sees an empty queue and goes back to sleep. The producer is never called. The whole program stands still.

You will write the bounded queue with its `close()` function in the coding practice. It is the most common threading exercise, so practise until you can write it without looking.

### When to use it

When the two sides run at different speeds, or when slow work (writing to disk, calling the network) must not slow down the main work. With exactly **one** producer and **one** consumer and extreme speed requirements, a [lock-free ring buffer](#/en/l/atomics-memory-order) can take its place.

### Common mistakes

**Forgetting how to stop.** The consumer sleeps waiting for work that never comes, and the program cannot exit. Interviewers almost always ask about this.

**Working while still holding the lock.** There are ten consumers, but only one can work at a time. Take the element, unlock, then process it.

**Stopping with `notify_one`.** Two consumers are asleep and only one is woken up to go home. The other sleeps forever.

## 6. Putting it together

**Three ways of not making progress:**

| | Deadlock | Livelock | Starvation |
|---|---|---|---|
| What the threads do | sleep, waiting for each other | run all the time without getting anything done | wait forever because others always go first |
| CPU | close to 0% | high | depends |
| Cure | lock order, `scoped_lock` | wait a random time, then retry | fair locks, a queue |

**Four ways of waiting:**

| | condition_variable | Semaphore | `future` | Asking and sleeping |
|---|---|---|---|---|
| Waits for | any condition | a counter above 0 | one result, once | anything |
| An early signal is | lost, so you need a condition variable next to it | counted | kept | there is no signal |
| Uses CPU while waiting | no | no | no | yes, and it reacts late |

**Everything in one example: a logger running in the background.** Many threads call `log`, one separate thread does the writing, and on destruction no line is lost:

```cpp run
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

class Logger {
    std::mutex m;
    std::condition_variable_any cv;
    std::vector<std::string> pending;         // protected by m
    // stands in for a file, only the worker touches it
    std::vector<std::string> file;
    std::jthread worker;  // declared LAST: everything else is ready

    void run(std::stop_token stop) {
        std::unique_lock lock(m);
        while (cv.wait(lock, stop, [&] { return !pending.empty(); })) {
            std::vector<std::string> batch;
            batch.swap(pending);              // take the whole batch
            lock.unlock();  // writing is slow: do it without the lock
            for (auto& line : batch) file.push_back(std::move(line));
            lock.lock();
        }
    }

public:
    Logger() : worker([this](std::stop_token s) { run(s); }) {}
    ~Logger() {
        worker.request_stop();
        worker.join();                        // no lock is held during join
        std::cout << file.size() << " lines written\n";
    }
    void log(std::string line) {
        {
            std::lock_guard lock(m);
            pending.push_back(std::move(line));
        }
        cv.notify_one();
    }
};

int main() {
    Logger logger;
    std::vector<std::jthread> threads;
    for (int t = 0; t < 3; ++t)
        threads.emplace_back([&] { for (int i = 0; i < 100; ++i) logger.log("hello"); });
}
```
```output
300 lines written
```

Every decision here avoids one of the bugs in this lesson:

1. `worker` is declared last, so by the time the thread starts, `m`, `cv` and `pending` already exist.
2. `wait` has a condition and a stop request, so no signal is lost and it can always exit.
3. The whole batch is taken and the lock released before writing, so threads calling `log` do not wait for the disk.
4. The destructor calls `join` without holding the lock, so it does not cause a deadlock itself.

**A running system hangs and you suspect a deadlock. What do you do?**

1. Look at the CPU. Close to 0%: think of a deadlock or waiting for I/O. At 100%: think of a livelock or a loop.
2. Attach gdb to the process with `gdb -p PID`, then `thread apply all bt` prints the stack of **every** thread. Threads that all stand in a function locking a mutex are the suspects.
3. Find out who holds which lock. In glibc a mutex has a field `__owner` with the number of the thread holding it. Draw arrows for "who waits for whom", and when you see a circle you have found it.
4. Save the evidence with `gcore PID` **before** restarting the service. Restarting right away destroys all traces.
5. Run the tests with ThreadSanitizer. It reports a *lock-order-inversion* (two locks taken in two different orders) **even if** that run did not hang.

## 7. Interview questions

### [dc-what] [fresher] What is a deadlock? Give an example.
@short
It is when two or more threads wait for each other in a circle, so none can continue. For example, thread A holds lock 1 and waits for lock 2, while thread B holds lock 2 and waits for lock 1. The program stands still with the CPU near zero. The simplest prevention is to lock in the same order everywhere.
@detail
One thread can deadlock with itself by locking a `std::mutex` twice (formally that is UB).
@follow How is it different from an infinite loop? :: An infinite loop uses 100% of a CPU. In a deadlock all the threads are asleep.
@trap Saying only "the program hangs".
@key
- circular waiting
- example with two locks
- same lock order

### [dc-cv] [fresher] What is a condition_variable for?
@short
It lets a thread sleep until some condition becomes true, with another thread waking it up. For example, a consumer waits until the queue has an element. Compared with looping and sleeping, it uses no CPU and reacts immediately. It always works together with a mutex and a condition stored in a variable.
@detail
Use `unique_lock`, not `lock_guard`, because `wait` has to unlock and lock again.
@follow Why is the mutex needed? :: So that no other thread can get in between checking the condition and going to sleep. Otherwise the signal would be lost.
@trap Saying the condition_variable stores the condition itself.
@key
- sleep and be woken
- mutex, condition
- no CPU used

### [dc-conditions] [junior] What are the four conditions for deadlock, and how do you prevent it?
@short
Mutual exclusion, hold and wait, no preemption, and circular wait. All four are needed, so breaking one is enough. In practice I break circular wait with a fixed lock order, or hold and wait by using scoped_lock to take all the locks at once. I also keep locks short and never call unknown code while holding one.
@detail
If there is no natural order, compare the mutex addresses with `std::less`.
@follow How does try_lock help? :: If you cannot get a lock, release everything and retry, so you never hold and wait. Back off for a random time, otherwise it easily becomes a livelock.
@trap Listing the four conditions without saying how to break them.
@key
- four conditions
- break one
- lock order
- scoped_lock

### [dc-spurious] [junior] What is a spurious wakeup, and how do you handle it?
@short
It is when wait returns although nobody called notify, which the standard allows. So you must check the condition again after waking, with a while loop or the wait that takes a condition. You would need that even without spurious wakeups, because another thread may have taken the element first.
@detail
`cv.wait(lock, pred)` is exactly `while (!pred()) cv.wait(lock);`.
@follow What if you use if instead of while? :: You may continue with an empty queue, and pop on an empty queue is UB.
@trap Saying "it is rare, so ignore it".
@key
- waking without notify
- while, a condition
- another thread took it first

### [dc-lost] [middle] What is a lost wakeup, and why change the condition while holding the lock?
@short
It is when notify happens before anyone is waiting, so the signal is lost and a thread that starts waiting later sleeps forever. If you change the flag without the lock there is a gap: the consumer has just seen false and is about to sleep when the producer sets the flag and notifies. Holding the lock for the change closes the gap, because the consumer holds it from the check until it sleeps.
@detail
Calling `notify` inside or outside the lock is correct either way. Outside avoids waking a thread that immediately has to wait for the lock.
@follow When should you notify while holding the lock? :: When the condition_variable may be destroyed as soon as the condition is true, for example if the other thread wakes up and deletes the object that contains it.
@trap Thinking an atomic flag is enough.
@key
- signals are not stored
- the gap between check and sleep
- change the flag under the lock

### [dc-queue] [middle] How would you design a producer-consumer queue?
@short
One queue, one mutex and two condition variables: one says there is an element, the other says there is room. push waits when full, pop waits when empty, always with a condition. I add close: set a flag and notify_all, and pop returns an empty optional once it is closed and drained. The size is bounded so a fast producer cannot exhaust the RAM.
@detail
Move the element out and unlock before `notify`.

To optimize: take several elements per lock, or use a lock-free queue when there is exactly one producer and one consumer.
@follow Why two condition variables? :: With one and notify_one, the "there is room" signal may wake another consumer instead of the producer, and the program gets stuck.
@trap Forgetting shutdown, so consumers sleep forever when the program ends.
@key
- a mutex, two cvs
- wait with a condition
- bounded size
- close, notify_all

### [dc-debug] [senior] A running system hangs and you suspect a deadlock. What do you do?
@short
I attach gdb and run thread apply all bt to see where every thread stands. If several are stuck in lock, I look at which mutex each holds and waits for; in glibc a mutex has an owner field with the thread id. I save a core dump with gcore before restarting the service. Then I run the tests under ThreadSanitizer, which reports inconsistent lock orders.
@detail
TSan reports a *lock-order-inversion* even if that particular run did not hang.

CPU near 0% suggests a deadlock or waiting for I/O. CPU at 100% suggests a livelock or a loop.
@follow How do you prevent it in the long run? :: Give each mutex a level and have debug builds check that locks are only taken from high to low, add a watchdog, and reduce the places that hold two locks.
@trap Restarting at once and losing all the evidence.
@key
- gdb, thread apply all bt
- mutex owner
- gcore before restarting
- TSan lock-order-inversion

### [dc-callback] [senior] Why not call a callback while holding a lock, and how do you fix it?
@short
Because you do not know what it does: it may call back into your object and lock the same mutex, take another mutex in the opposite order, or run for a long time. I copy the list of callbacks under the lock, unlock, and then call them. The consequence is that a callback may run just after it was unregistered, so document that or hold it through a weak_ptr.
@detail
Do not patch it with a `recursive_mutex`: the hang goes away, but the callback can now modify the list while you iterate over it.
@follow What is the general rule? :: While holding a lock, run only code you fully control. That includes destructors and copy functions of user-supplied types.
@trap Answering "use a recursive_mutex".
@key
- calls back in, lock order
- copy, unlock, call
- lifetime, weak_ptr
- no recursive_mutex

## 8. Before you walk into the interview

**Five things to remember**

1. Deadlock needs four conditions; break circular wait with a lock order.
2. Several mutexes: `std::scoped_lock(a, b)`.
3. Always `wait` with a condition.
4. Change the condition under the lock, then notify.
5. A queue needs a bound and a way to close.

**Useful phrases**

| Term | How to use it |
|---|---|
| deadlock | Both threads wait forever: that is a deadlock. |
| lock ordering | A fixed lock order prevents the cycle. |
| spurious wakeup | The predicate handles spurious wakeups. |
| to notify | The producer notifies one consumer. |
| bounded queue | I would use a bounded queue. |

**Further reading:** [std::condition_variable](https://en.cppreference.com/w/cpp/thread/condition_variable) · [OSTEP: Condition variables](https://pages.cs.wisc.edu/~remzi/OSTEP/threads-cv.pdf) · [OSTEP: Concurrency bugs](https://pages.cs.wisc.edu/~remzi/OSTEP/threads-bugs.pdf)
