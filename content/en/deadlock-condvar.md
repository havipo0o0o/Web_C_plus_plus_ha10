# Deadlock and condition_variable
@hook Two topics that always come together: how threads **wait for each other properly**, and what happens when they wait forever. "Write a producer-consumer queue" is the most common threading exercise in interviews.

## 1. Definition and how it works

**Deadlock**: threads wait for each other in a circle, so none can continue. It needs all **four Coffman conditions**:

1. Mutual exclusion: only one thread can hold the resource.
2. Hold and wait: holding one while asking for another.
3. No preemption: it cannot be taken away.
4. Circular wait.

Break **one** and deadlock is impossible. The easiest is the fourth: lock in the same order everywhere.

```diagram deadlock-cycle
1. Thread A locks mutex 1.
2. At the same time, thread B locks mutex 2.
3. A also needs mutex 2, and B also needs mutex 1. Both wait forever.
4. If everybody locks 1 before 2, B waits at the very start while holding nothing.
```

```cpp run
#include <iostream>
#include <mutex>
#include <thread>

struct Account { std::mutex m; int balance = 100; };

void transfer(Account& from, Account& to, int amount) {
    std::scoped_lock lock(from.m, to.m);     // locks both, never deadlocks
    from.balance -= amount;
    to.balance += amount;
}

int main() {
    Account a, b;
    std::thread t1([&] { for (int i = 0; i < 1000; ++i) transfer(a, b, 1); });
    std::thread t2([&] { for (int i = 0; i < 1000; ++i) transfer(b, a, 1); });
    t1.join();
    t2.join();
    std::cout << a.balance << " " << b.balance << "\n";
}
```
```output
100 100
```

`scoped_lock` locks one mutex and then **tries** the other. If that fails, it lets go and starts again, so it never holds one while waiting for the other.

### Condition variables: waiting for a condition

Instead of asking "any work yet?" over and over, the thread sleeps until it is told.

`cv.wait(lock, condition)` does three things:

1. It checks the condition. If true, it continues at once without sleeping.
2. If false, it **unlocks and sleeps** in one step that nobody can get in between.
3. When woken, it locks again and checks again from the start.

```cpp run
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <queue>
#include <thread>

std::mutex m;
std::condition_variable cv;
std::queue<int> jobs;
bool done = false;

void consumer() {
    int sum = 0;
    while (true) {
        std::unique_lock<std::mutex> lock(m);
        cv.wait(lock, [] { return !jobs.empty() || done; });   // always with a condition
        if (jobs.empty()) break;                               // no work left and finished
        sum += jobs.front();
        jobs.pop();
    }
    std::cout << sum << "\n";
}

int main() {
    std::thread t(consumer);
    for (int i = 1; i <= 10; ++i) {
        { std::lock_guard<std::mutex> lock(m); jobs.push(i); }
        cv.notify_one();
    }
    { std::lock_guard<std::mutex> lock(m); done = true; }
    cv.notify_all();
    t.join();
}
```
```output
55
```

### Under the hood: why check the condition again?

- **Spurious wakeup**: the standard allows `wait` to return although nobody notified.
- **Somebody was faster**: you were notified, but another thread took the element before you got the lock back.

## 2. Usage and pitfalls

- Several locks: `std::scoped_lock(a, b)`. Locks nested across functions: agree on an order and write it down.
- Change the condition **while holding the lock**, then `notify`.
- `notify_one` when a single thread can handle it; `notify_all` when shared state changes, such as shutdown.
- Always have a way out: a `done` flag, or `std::stop_token` with `condition_variable_any`.

### Mistake 1: `wait` without a condition

A bare `cv.wait(lock);` fails in two ways: it wakes when nothing is there, or it sleeps forever because the signal came **before** it started waiting (a lost wakeup). Signals are not stored.

### Mistake 2: changing the flag without the lock

Even if the flag is `atomic`, change it under the lock. Otherwise the notification can land exactly between the other thread's check and its going to sleep.

### Mistake 3: calling a callback while holding a lock

The callback may call back into your object and lock the same mutex. Copy the list, unlock, and only then call.

### Mistake 4: joining while holding a lock

A destructor that holds a lock and calls `join`, while the other thread needs that lock to finish: a deadlock with only one mutex.

## 3. Comparison

| | Deadlock | Livelock | Starvation |
|---|---|---|---|
| What threads do | sleep, waiting for each other | keep running without progress | wait forever because others always go first |
| CPU | near 0% | high | depends |
| Cure | lock ordering, `scoped_lock` | random back-off before retrying | fair locks, queues |

| | condition_variable | Semaphore | `future` | Polling loop + sleep |
|---|---|---|---|---|
| Waits for | any condition | counter > 0 | one result, once | anything |
| An early signal | is lost, so you need a condition variable | is counted | is kept | does not exist |
| CPU while waiting | none | none | none | some, and it reacts late |

| | `notify_one` | `notify_all` |
|---|---|---|
| Wakes | one thread | every thread |
| Use when | each signal is one identical piece of work | shutting down, or threads wait for different conditions |
| Risk | waking the wrong thread | many threads wake only to sleep again |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
