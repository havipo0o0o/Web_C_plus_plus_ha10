# Processes, threads and IPC
@hook "What is the difference between a process and a thread?" comes up in almost every interview. A good answer does not stop at "threads are lighter": it says what is shared, what is private, and what follows from that.

## 1. Definition and how it works

- **Process**: a running program with its own address space and its own open files.
- **Thread**: one flow of execution inside a process. Threads in the same process **share memory**.
- **IPC**: the ways different processes exchange data.

```diagram process-threads
1. A process has code, data, a heap and at least one thread.
2. Another thread adds only a stack and a set of registers; the rest is shared.
3. Another process has its own address space. If it crashes, process A keeps running.
4. To share data you need the operating system, for example shared memory.
```

| | Shared between threads | Private to each thread |
|---|---|---|
| Memory | code, data, heap | stack, `thread_local` |
| State | open files, current directory | registers, `errno`, priority |

### Under the hood: context switches

The operating system interrupts the running thread, saves its registers, picks another thread and loads that one's registers. The direct cost is about 1–5 µs. The **indirect** cost is usually larger: the caches and the TLB hold somebody else's data. Switching between processes also changes the page table.

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <thread>
#include <unistd.h>

int value = 1;

int main() {
    std::thread t([] { value += 10; });      // same memory
    t.join();
    std::cout << value << std::endl;

    pid_t pid = fork();
    if (pid == 0) { value += 100; _exit(0); }    // separate memory
    waitpid(pid, nullptr, 0);
    std::cout << value << std::endl;
}
```
```output
11
11
```

### `std::thread` in C++

```cpp run
#include <functional>
#include <iostream>
#include <thread>
#include <vector>

void work(int id, long long& out) {
    for (int i = 1; i <= 1000; ++i) out += i * id;
}

int main() {
    std::vector<long long> result(3);
    std::vector<std::thread> threads;
    for (int i = 0; i < 3; ++i)
        threads.emplace_back(work, i + 1, std::ref(result[i]));   // references need std::ref
    for (auto& t : threads) t.join();                              // join or detach is required
    std::cout << result[0] << " " << result[1] << " " << result[2] << "\n";
}
```
```output
500500 1001000 1501500
```

## 2. Usage and pitfalls

- Parallel computation on shared data: threads, ideally through a **thread pool**.
- Isolation of failures or security: processes. That is why browsers use one process per site.
- C++20 has `std::jthread`: it joins automatically when destroyed and can be stopped through a `stop_token`.
- For CPU-bound work, use about `std::thread::hardware_concurrency()` threads.

### Mistake 1: forgetting `join`

Destroying a `std::thread` that is still joinable calls `std::terminate`. So does an exception thrown between creating the thread and joining it. Use `std::jthread`.

### Mistake 2: `detach` and local variables

The thread keeps running after the function returns, but the variables it refers to are gone. Avoid `detach`; pass copies or a `shared_ptr`.

### Mistake 3: capturing the loop variable by reference

`for (int i…) threads.emplace_back([&] { use(i); });`: the threads read `i` while it is changing. Write `[&, i]`.

### Mistake 4: thinking more threads are always faster

Beyond the number of cores you only add context switches. The sequential part limits the speed-up (**Amdahl's law**): with 10% sequential work, the maximum is 10 times, no matter how many cores you have.

## 3. Comparison

| | Process | Thread |
|---|---|---|
| Memory | private | shared |
| Creation | ~100 µs or more | ~10–20 µs |
| Exchanging data | through IPC | direct reads and writes, needs synchronization |
| One of them crashes | the other keeps running | the whole process dies |
| Typical bugs | protocols, serialization | data races, deadlocks |

| IPC | Speed | Use when |
|---|---|---|
| Pipe | medium | parent and child, one-way data |
| Socket | medium | different machines, or you need flexibility |
| Shared memory | fastest | large data; you synchronize it yourself |
| Message queue | medium | sending separate messages |
| Signal | | notifying an event, carries no data |

| | Concurrency | Parallelism |
|---|---|---|
| Meaning | several tasks make progress | several tasks run at the same instant |
| Needs several cores | no | yes |

## 4. Interview questions

### [pt-diff] [fresher] What is the difference between a process and a thread?
@short
A process is a running program with its own address space. A thread is a flow of execution inside a process; threads share code, data and the heap, but each has its own stack and registers. So threads are quicker to create and share data easily, but you must synchronize them, and if one crashes the whole process dies.
@detail
On Linux both are created with `clone`; the only difference is which parts are shared.
@follow Can one thread read another thread's stack? :: Technically yes if it has the address, because they share the address space. But you must be sure the variable is still alive and synchronize the access.
@trap Saying only "a thread is a lightweight process".
@key
- private memory, shared memory
- private stack and registers
- synchronization
- crashes

### [pt-join] [fresher] What is the difference between join and detach? What if you forget both?
@short
join waits for the thread to finish. detach lets it run on its own, and you can no longer wait for it. If a std::thread object is destroyed without either, the program calls std::terminate. I prefer join, or std::jthread in C++20, because detached threads easily use variables that no longer exist.
@detail
When `main` ends, detached threads are killed abruptly along with the process.
@follow How do you get a result from a thread? :: Use std::async, which returns a future, or a promise. future.get also carries an exception over from the other thread.
@trap Saying a missing join only causes a leak.
@key
- wait, let go
- std::terminate
- jthread

### [pt-context] [junior] What is a context switch, and where does the cost come from?
@short
It is when the operating system stops a thread, saves its registers and state, and loads those of another. The direct cost is a few microseconds. The indirect cost is usually larger: the new thread has to bring its data back into the cache. Switching between processes also changes the page table, which costs TLB entries.
@detail
Voluntary: the thread waits for a lock or I/O. Involuntary: its time slice ended. See them with `pidstat -w`.
@follow How do you reduce context switches? :: Keep the number of threads near the number of cores, use a thread pool, reduce lock contention, work in batches, and use asynchronous I/O instead of one thread per connection.
@trap Mentioning only the registers and forgetting the cache.
@key
- save and load registers
- cold cache and TLB
- processes cost more than threads

### [pt-zombie] [junior] What are zombie and orphan processes?
@short
A zombie is a child that has finished but whose parent has not called wait to collect the exit code, so it still occupies an entry in the process table. It uses almost no CPU or RAM, but too many exhaust the process IDs. An orphan is a child still running after its parent died; the init process adopts it and cleans up.
@detail
To fix zombies: call `waitpid`, or set `SIGCHLD` to `SIG_IGN`. You cannot kill a zombie because it is already dead; you have to deal with its parent.
@follow What about containers? :: Your program is often PID 1, so it receives every orphan without knowing how to clean up. Use a small init such as tini.
@trap Mixing up the two.
@key
- child dead, no wait yet
- keeps the exit code
- parent dead, init adopts

### [pt-ipc] [middle] What kinds of IPC are there, and how do you choose?
@short
A pipe for parent and child with one-way data. A Unix socket for two-way data without a parent-child relationship. A TCP socket when they may be on different machines. Shared memory is the fastest because nothing is copied, good for large data such as video frames, but you must synchronize it with a process-shared mutex or a semaphore. I start with a socket and move to shared memory only when measurements call for it.
@detail
Pipes and sockets copy twice: into the kernel and out again. In return the kernel handles waiting and tells you when the other side closes.
@follow What are the risks of shared memory? :: If one side crashes while holding the lock, the other hangs forever, so you need a robust mutex. And you cannot store raw pointers in it, because each side maps it at a different address; store offsets.
@trap Forgetting that shared memory still needs synchronization.
@key
- pipe, socket, shared memory
- fastest: shared memory
- synchronize yourself
- offsets instead of pointers

### [pt-amdahl] [middle] A program with 4 threads is slower than with 1. Why?
@short
Common reasons: the work is too small compared with the cost of creating threads; the threads fight over one lock and really run one at a time; false sharing; memory bandwidth is the bottleneck; or there are more threads than cores. Also, Amdahl's law says the sequential part limits the speed-up. I use perf to see whether time goes into locks or cache misses.
@detail
The formula: speed-up = 1 / (s + (1 - s) / n), where `s` is the sequential part. With `s` = 25% and 4 cores it is only 2.3 times.
@follow How do you choose the number of threads? :: For CPU-bound work, about the number of cores. For work that mostly waits for I/O, more, or better, asynchronous I/O. Then measure.
@trap A vague answer such as "because of the operating system".
@key
- thread creation cost
- lock contention, false sharing
- Amdahl
- measure

### [pt-pool] [senior] Design a thread pool. What needs care?
@short
A fixed number of threads take tasks from a shared queue protected by a mutex and a condition variable. Submit returns a future for the result or the exception. Points that need care: shutdown, meaning whether to finish or drop the remaining tasks; a bounded queue to push back under overload; an exception in a task must not kill the worker; and a task waiting for another task in the same pool can deadlock.
@detail
When the shared queue becomes the bottleneck: one queue per thread plus **work stealing**, where an idle thread takes tasks from others.

Wrap tasks in `std::packaged_task` to get a `future`.
@follow Why does waiting inside the pool deadlock? :: If every worker is waiting for the result of a task still in the queue, nobody is left to run it.
@trap Forgetting to talk about shutdown.
@key
- queue, mutex, cv
- futures, exceptions
- shutdown
- bounded queue
- deadlock from waiting on each other

### [pt-fork-thread] [senior] What is the problem with calling fork in a multithreaded program?
@short
The child has only one thread, the one that called fork. If another thread was holding a lock, such as malloc's, that lock stays locked forever in the child with nobody to release it, so the child can hang on its first malloc. The safest approach is to exec immediately and call only async-signal-safe functions before that, or to use posix_spawn.
@detail
glibc handles its own `malloc` lock, but not the locks of other libraries or yours.

The `std::cout` buffer is duplicated too: without a flush before fork, text may be printed twice.
@follow Why should the child call _exit instead of exit? :: exit runs cleanup handlers and flushes buffers copied from the parent, so output can appear twice or shared resources can be damaged. _exit ends at once.
@trap Saying the child has all of the parent's threads.
@key
- the child has one thread
- locks held forever
- exec at once, posix_spawn
- _exit, duplicated buffers

## 5. Before you walk into the interview

**Five things to remember**

1. Threads share code, data and heap; stack and registers are private.
2. Forgetting both `join` and `detach` means `std::terminate`.
3. Context switches are expensive mainly because the cache goes cold.
4. Shared memory is the fastest IPC, but you synchronize it yourself.
5. Adding threads is limited by the sequential part (Amdahl).

**Useful phrases**

| Term | How to use it |
|---|---|
| thread | Threads share the same address space. |
| context switch | Context switches make the cache cold. |
| to spawn | I spawn one thread per core. |
| isolation | Processes give you isolation. |
| overhead | Creating a thread has some overhead. |

**Further reading:** [OSTEP: Processes](https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-intro.pdf) · [std::thread](https://en.cppreference.com/w/cpp/thread/thread) · [Core Guidelines: Concurrency](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-concurrency)
