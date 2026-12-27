# Processes, threads and IPC
@hook "What is the difference between a process and a thread" comes up in almost every interview. A good answer does not stop at "threads are lighter". It says what is shared, what is private, and what follows from that.

## Overview

You listen to music while downloading a file and typing a document. The machine does many things at once. A program can split its work in two ways: create more **processes** or create more **threads**.

Picture a company. A **process** is a company with its own office and its own key. A **thread** is an employee in that office. All employees share the filing cabinet and the whiteboard, but each has a desk of their own.

People in the same room exchange information quickly: write it on the board and everybody sees it. On the other hand, two people editing the same spot on the board make a mess, and if one of them sets the office on fire, the whole company stops working. Two separate companies are safe from each other, but to talk they have to send letters. "Sending letters" is what **IPC** is.

```map
Processes :: A running program with its own memory.
Threads :: A line of execution inside a process, sharing its memory.
std::thread and std::jthread :: Start a thread, wait for it, get the result.
Context switches :: The CPU changes from one thread to another.
Thread pools :: A few fixed threads take turns on many jobs.
IPC :: How processes talk to each other.
```

## 1. Processes

### What it is

A program on disk is just a file. When you run it, the operating system creates a **process**: a running instance of that program. Open the same program three times and there are three processes.

Each process has:

- **its own** [address space](#/en/l/virtual-memory), so it cannot read the memory of other processes;
- a list of open files, a current directory, the rights of a user;
- a number called the **PID**;
- at least one thread that runs the code.

On Linux and macOS a new process is born from an existing one with `fork()`. The old process is called the **parent**, the new one the **child**.

```diagram fork-wait
1. `fork()` creates the child. From here on parent and child run at the same time.
2. The child is finished but the parent has not asked for the result. The child becomes a **zombie**: dead, but still holding a line in the process table so that the parent can collect the exit code.
3. The parent calls `wait()` and receives the exit code. The line is removed and the zombie is gone.
4. The other way round: the parent dies first. The child becomes an **orphan**, keeps running normally and is adopted by process number 1 (*init*).
```

### How to use it

The parent creates a child, the child does its work and reports back with an **exit code**, and the parent waits and reads that code:

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    std::cout << "one process" << std::endl;
    pid_t pid = fork();                     // from here there are two processes
    if (pid == 0) {                         // the child gets 0
        std::cout << "child:  fork gave me 0" << std::endl;
        _exit(7);                           // end with exit code 7
    }
    int status = 0;                         // the parent gets the child's PID
    waitpid(pid, &status, 0);               // wait and collect the exit code
    std::cout << "parent: my child exited with " << WEXITSTATUS(status) << std::endl;
}
```
```output
one process
child:  fork gave me 0
parent: my child exited with 7
```

The part that takes getting used to: `fork()` is called **once** but returns **twice**, once in each process. The `if` is where the two go different ways.

To let the child run **another program**, call `exec` next. This is exactly how a shell runs every command you type:

```cpp
if (fork() == 0) {
    // replaces the child's code with the program ls
    execlp("ls", "ls", "-l", nullptr);
    _exit(127);                          // only reached if exec fails
}
```

When `exec` succeeds it never returns, because the old code has been replaced completely.

### Under the hood

For each process the operating system keeps a record with the PID, the page table, the list of open files and the state. `fork` copies this record. RAM is handled with [copy-on-write](#/en/l/virtual-memory), so it does not have to be copied right away.

Windows has no `fork`. The function `CreateProcess` directly creates a process running a new program.

### When to use it

Choose a process when you need **isolation**: one part may crash or be attacked while the rest must survive. This is why a browser runs each website in its own process. Processes also fit when two parts are written in different languages, or have to be updated and restarted separately.

### Common mistakes

**Forgetting `wait`.** Every finished child leaves a zombie behind. A zombie uses no CPU and hardly any RAM, but it occupies a PID, and with too many of them no new process can be created. Call `waitpid`, or set `signal(SIGCHLD, SIG_IGN)` to say that you do not need the exit code.

**Trying to `kill` a zombie.** It is dead already. You have to fix the **parent**: let it call `wait`, or end it so that init cleans up. In a container your program is usually PID 1, which means it plays the role of init without knowing how to clean up. That is why people add a tiny init such as `tini`.

**Text printed twice.** Guess what this prints:

```cpp bad run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    std::cout << "hello ";          // still in the buffer, not printed yet
    // the child copied the buffer and prints it on exit
    if (fork() == 0) return 0;
    wait(nullptr);
}                                   // the parent exits and prints its own
```
```output
hello hello
```

`fork` copies all memory, including text that is waiting to be printed. The fix: call `std::cout << std::flush` before `fork`, and let the child leave with `_exit` (no clean-up, no printing of buffers) instead of `return` or `exit`.

## 2. Threads

### What it is

A **thread** is a line of execution inside a process. Every process starts with one, the thread that runs `main`. Creating another one adds a second line of execution in **the same** memory.

```diagram process-threads
1. A process has code, data, a heap and at least one thread.
2. Another thread adds only a stack and a set of registers. The rest is **shared**.
3. Another process has its own address space. If it crashes, process A keeps running.
4. To share data, two processes need the operating system, for example shared memory.
```

This table is worth memorising, because it is the core of the answer to "what is the difference between a process and a thread":

| | Shared between threads | Private to each thread |
|---|---|---|
| Memory | code, global variables, heap | stack, `thread_local` variables |
| State | open files, current directory | registers, `errno`, priority |

### How to use it

A direct comparison: a thread and a child process change the same global variable.

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <thread>
#include <unistd.h>

int value = 1;

int main() {
    std::thread t([] { value += 10; });     // the same memory as main
    t.join();
    std::cout << "after the thread:  " << value << std::endl;

    pid_t pid = fork();
    if (pid == 0) {
        value += 100;                       // changes the child's own copy
        _exit(0);
    }
    waitpid(pid, nullptr, 0);
    std::cout << "after the process: " << value << std::endl;
}
```
```output
after the thread:  11
after the process: 11
```

The thread adds 10 and `main` sees it at once. The child process adds 100 to its own copy and dies, and `main` never learns about it.

### Under the hood

On Linux, threads and processes are created by **the same** system call, `clone`. They only differ in what they ask to share: with shared memory it is a thread, without it is a process. The operating system hands out CPU time to **threads**, not to processes.

Each thread gets about 8 MB of addresses for its stack. But RAM is only [attached when it is touched](#/en/l/virtual-memory), so a thousand threads reserve 8 GB of addresses and really use just a few MB.

### When to use it

When the parts of the work need **the same large block of data** or exchange information very often. Nothing has to be copied or packed, you only need correct [locking](#/en/l/race-mutex).

### Common mistakes

**Answering only "a thread is a lightweight process".** The interviewer is waiting for what is shared, what is private, and the consequences: shared memory makes it fast but needs synchronisation, and one broken thread takes down the whole process.

**Thinking that an error only affects the thread it happens in.** A segfault in one thread kills the whole process. So does an exception that leaves the thread's function, and a `try` around the creation of the thread does not catch it:

```cpp bad run expect=terminate
#include <iostream>
#include <stdexcept>
#include <thread>

int main() {
    try {
        std::thread t([] { throw std::runtime_error("oops"); });
        t.join();
    } catch (const std::exception& e) {     // never reached
        std::cout << "caught " << e.what() << "\n";
    }
}
```

Each thread has its own stack, so an exception only travels up **its own** stack. If nobody catches it by the top, `std::terminate` is called. Catch exceptions inside the thread, or use `std::async` from the next section.

**Giving another thread the address of a local variable.** Technically it can read it, because the address space is shared. But you have to be certain that the variable is **still alive** when the other thread uses it.

## 3. std::thread and std::jthread

### What it is

`std::thread` is an object that represents a thread. Create the object and the thread **starts at once**. Before the object is destroyed you must choose one of two things:

- **`join()`**: wait until the thread has finished, then go on.
- **`detach()`**: let go of it. It runs on its own and nobody can wait for it any more.

`std::jthread` (C++20) is the more convenient version: it joins by itself when destroyed and has a built-in way to ask the thread to stop.

### How to use it

Three threads, each computing a sum and writing it into its own cell:

```cpp run
#include <functional>
#include <iostream>
#include <thread>
#include <vector>

void work(int id, long long& out) {
    long long sum = 0;
    for (int i = 1; i <= 1000; ++i) sum += i * id;
    out = sum;
}

int main() {
    std::vector<long long> result(3);
    std::vector<std::thread> threads;
    for (int i = 0; i < 3; ++i)
        // the function, then its arguments
        threads.emplace_back(work, i + 1, std::ref(result[i]));
    for (auto& t : threads) t.join();  // wait for all three
    std::cout << result[0] << " " << result[1] << " " << result[2] << "\n";
}
```
```output
500500 1001000 1501500
```

Two details to notice:

- **`std::ref`**: arguments are always **copied** into the new thread, so that it does not depend on outside variables staying alive. If you really want to pass a reference, you have to say so with `std::ref`.
- **Reading `result` after `join`**: `join` guarantees that everything the thread wrote is visible. Reading earlier would be a [data race](#/en/l/race-mutex).

If you just want to **run a function and get its result**, `std::async` is shorter. It returns a `std::future`, a kind of claim ticket: `get()` waits and hands over the result. An exception thrown in the other thread is delivered here too:

```cpp run
#include <future>
#include <iostream>
#include <stdexcept>

int divide(int a, int b) {
    if (b == 0) throw std::runtime_error("division by zero");
    return a / b;
}

int main() {
    std::future<int> good = std::async(std::launch::async, divide, 10, 2);
    std::future<int> bad = std::async(std::launch::async, divide, 10, 0);
    std::cout << good.get() << "\n";
    try {
        bad.get();                                   // rethrows in this thread
    } catch (const std::exception& e) {
        std::cout << "caught: " << e.what() << "\n";
    }
}
```
```output
5
caught: division by zero
```

### Under the hood

**How does `jthread` stop a thread?** There is no safe way to kill a thread from outside, because it may be holding a lock. You can only **ask** it to stop, and it has to check for the request itself:

```cpp run
#include <chrono>
#include <iostream>
#include <thread>

int main() {
    using namespace std::chrono_literals;
    int rounds = 0;
    {
        std::jthread worker([&rounds](std::stop_token stop) {
            while (!stop.stop_requested()) {     // time to stop?
                ++rounds;
                std::this_thread::sleep_for(1ms);
            }
        });
        std::this_thread::sleep_for(20ms);
    }  // end of scope: request stop, then join
    std::cout << std::boolalpha << "worked and stopped: " << (rounds > 0) << "\n";
}
```
```output
worked and stopped: true
```

### When to use it

| You need | Use |
|---|---|
| to run a function and get its result or exception | `std::async`, then `future.get()` |
| a long-lived thread that can be stopped | `std::jthread` and `stop_token` |
| very many small jobs | a thread pool, see part 5 |
| to start something and forget about it | better not; if you must, `detach` |

### Common mistakes

**Forgetting both `join` and `detach`.** This is not a leak, the program **dies on the spot**:

```cpp bad run expect=terminate
#include <thread>

int main() {
    std::thread t([] {});
}                               // t is destroyed without join: std::terminate
```

The same happens when an exception comes between creating the thread and `join`. `std::jthread` does not have this problem.

**`detach` and then using a local variable.** The function ends, the variable is gone, and the thread is still running:

```cpp bad
void start() {
    int count = 0;
    std::thread([&count] { ++count; }).detach();   // count may be gone by now
}
```

When `main` ends, detached threads are cut off in the middle of whatever they are doing. Avoid `detach`, or pass a copy or a `shared_ptr`.

**Capturing the loop variable by reference.** All threads read the same variable `i` while the loop is increasing it. Thread number 0 may see `i` as 2:

```cpp
for (int i = 0; i < 3; ++i) threads.emplace_back([&] { use(i); });      // wrong
// right: each thread has its own i
for (int i = 0; i < 3; ++i) threads.emplace_back([&, i] { use(i); });
```

## 4. Context switches

### What it is

A machine has 8 cores and 300 running threads. The operating system lets each thread run for a moment and then changes to another one. Each change is a **context switch**.

The "context" is everything needed to continue later: the values in the registers, the current position in the code, the top of the stack. It is like reading a book when the phone rings: you put in a bookmark, take the call, and come back to exactly that page.

```diagram context-switch
1. Thread A is running. The values it is working on are in the registers of the CPU.
2. Its time is up, or A has to wait. The operating system **saves** A's registers in memory.
3. It picks thread B and **loads** B's registers into the CPU.
4. B continues as if it had never been stopped. But at first it is very slow, because the cache is full of A's data.
```

### How to use it

There are two kinds. **Voluntary**: the thread has to wait for something (a lock, the disk, the network, or `sleep`) and gives up the CPU. **Involuntary**: it has used up its time and is interrupted. You can count them:

```cpp run
#include <chrono>
#include <iostream>
#include <sys/resource.h>
#include <thread>

int main() {
    auto voluntary = [] {
        rusage u{};
        getrusage(RUSAGE_SELF, &u);
        return u.ru_nvcsw;  // times we gave up the CPU ourselves
    };
    long before = voluntary();
    for (int i = 0; i < 20; ++i)
        std::this_thread::sleep_for(std::chrono::milliseconds(1));
    std::cout << std::boolalpha << "20 sleeps, at least 20 switches: "
              << (voluntary() - before >= 20) << "\n";
}
```
```output
20 sleeps, at least 20 switches: true
```

For a program that is already running, `pidstat -w 1` prints the number of switches per second for each process.

### Under the hood

The cost has two parts, and a good answer mentions both:

- **Direct**: saving and loading registers, choosing the next thread. About 1 to 5 µs.
- **Indirect**: the new thread has to load its data into the [cache](#/en/l/cpu-cache) again. This part is usually **larger** than the direct one.

Switching between two **processes** is more expensive still, because the page table changes and the TLB is cold as well. Between two threads of one process the page table stays the same.

### When to use it

You do not call a context switch, but you can make sure there are fewer of them:

- keep the number of working threads close to the number of cores, use a thread pool;
- hold locks for a shorter time, so that fewer threads have to wait;
- combine small jobs into larger batches;
- serve thousands of connections with asynchronous I/O (`epoll`, Asio) instead of one thread per connection.

### Common mistakes

**Saying only "it saves the registers".** Forgetting the cache means forgetting the most expensive part.

**Creating more threads than cores for calculations.** 8 cores and 64 threads that calculate without a break: the total work is the same, you just add the cost of switching back and forth.

## 5. Thread pools

### What it is

Creating a thread takes about 10 to 20 µs. If a job takes only 5 µs, one thread per job is a very bad deal.

A **thread pool** creates a few threads in advance and keeps them working for the life of the program. New jobs go into a **queue**. Whichever thread is free takes the next one. It is like a restaurant kitchen: a fixed number of cooks, orders pinned to a rail, and whoever is done takes the next order.

```diagram thread-pool
1. Five jobs are waiting and three threads exist already, all of them asleep.
2. Each thread takes one job. The other two wait in the queue.
3. Thread 2 finishes first and takes job 4 right away. Nobody has to create a new thread.
4. No more jobs: the threads go back to sleep instead of being destroyed.
```

### How to use it

A complete pool takes only about 40 lines. Read it in this order: `submit` puts a job in, `loop` takes one out, the destructor cleans up.

```cpp run
#include <condition_variable>
#include <functional>
#include <future>
#include <iostream>
#include <memory>
#include <mutex>
#include <queue>
#include <stdexcept>
#include <thread>
#include <vector>

class ThreadPool {
    std::queue<std::function<void()>> jobs;
    std::mutex m;
    std::condition_variable cv;
    bool stopping = false;
    std::vector<std::thread> workers;

    void loop() {                                    // every worker runs this
        while (true) {
            std::function<void()> job;
            {
                std::unique_lock lock(m);
                // sleep until there is work
                cv.wait(lock, [&] { return stopping || !jobs.empty(); });
                if (jobs.empty()) return;            // stopping and nothing left
                job = std::move(jobs.front());
                jobs.pop();
            }  // unlock BEFORE doing the job
            job();
        }
    }

public:
    explicit ThreadPool(int n) {
        for (int i = 0; i < n; ++i) workers.emplace_back([this] { loop(); });
    }
    template <class F>
    auto submit(F f) {
        using R = std::invoke_result_t<F>;
        auto task = std::make_shared<std::packaged_task<R()>>(std::move(f));
        std::future<R> result = task->get_future();
        {
            std::lock_guard lock(m);
            jobs.push([task] { (*task)(); });
        }
        cv.notify_one();                             // wake one worker
        return result;
    }
    ~ThreadPool() {
        {
            std::lock_guard lock(m);
            stopping = true;
        }
        cv.notify_all();
        for (auto& t : workers) t.join();  // finishes the remaining jobs first
    }
};

int main() {
    ThreadPool pool(3);
    std::vector<std::future<int>> results;
    for (int i = 1; i <= 5; ++i) results.push_back(pool.submit([i] { return i * i; }));
    auto broken = pool.submit([]() -> int { throw std::runtime_error("broken job"); });

    for (auto& r : results) std::cout << r.get() << " ";
    try {
        broken.get();
    } catch (const std::exception& e) {
        std::cout << "| " << e.what() << "\n";
    }
}
```
```output
1 4 9 16 25 | broken job
```

- **`std::packaged_task`** wraps the function: when it finishes, the result or the exception goes into the `future` by itself. This way a broken job does not kill a thread of the pool.
- **Unlock before running `job()`**. If the lock were held, only one thread could work at a time and the pool would be pointless.
- **`cv.wait`** puts the thread to sleep without using the CPU. How it works is explained in the lesson on [condition_variable](#/en/l/deadlock-condvar).

### Under the hood

**How many threads?**

- For **calculations**: about as many as there are cores, `std::thread::hardware_concurrency()`.
- For jobs that mostly **wait** (network, disk): more than the number of cores, because they sleep most of the time. Asynchronous I/O is better still.

**Amdahl's law**: the part that must run sequentially limits the maximum speed. If `s` is the sequential part and there are `n` cores, the program gets at most `1 / (s + (1 - s) / n)` times faster:

| Sequential part | 4 cores | 16 cores | unlimited cores |
|---|---|---|---|
| 5% | 3.5× | 9.1× | 20× |
| 25% | 2.3× | 3.4× | 4× |
| 50% | 1.6× | 1.9× | 2× |

If just a quarter of the work cannot be split, then even a thousand cores will not make it more than 4 times faster.

**In a large pool** the common queue becomes the place where all threads fight. The solution is **work stealing**: each thread has its own queue, and whoever is idle takes some work from the others.

### When to use it

When many small, independent jobs keep coming in. In a design interview, bring up three points yourself: **how it stops** (finish or drop the remaining jobs), **whether the queue has a limit** (without one, an overload eats up all RAM), and **where errors in a job go**.

### Common mistakes

**A job in the pool waiting for another job in the same pool.** If every thread is waiting, nobody is left to run the job they wait for:

```cpp bad
ThreadPool pool(1);
pool.submit([&] {
    auto inner = pool.submit([] { return 1; });
    return inner.get();       // the only worker waits for a job queued behind it
});
```

**Thinking that more threads are always faster.** Four threads being slower than one is quite common. Check in this order: is each job too small, do the threads fight for one lock, is there [false sharing](#/en/l/cpu-cache), are there more threads than cores?

## 6. IPC

### What it is

**IPC** (inter-process communication) is how **different** processes exchange data. Because their memory is separate, every method needs the operating system at some point.

```diagram ipc-copy
1. Pipes and sockets: the sender copies data **into the kernel** and the receiver copies it **out**. Two copies, but in return the kernel takes care of waiting and tells you when the other side has closed.
2. Shared memory: the page tables of both processes point to **the same** RAM frame. Nothing is copied, but you have to synchronise yourself.
```

### How to use it

A **pipe** is a one-way tube. The `|` in the command `ls | wc -l` is exactly that. Here the parent sends and the child counts the bytes it receives:

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    int fd[2];  // fd[0] for reading, fd[1] for writing
    if (pipe(fd) != 0) return 1;
    if (fork() == 0) {
        close(fd[1]);                             // the child only reads
        char c;
        int bytes = 0;
        // ends when every write end is closed
        while (read(fd[0], &c, 1) == 1) ++bytes;
        std::cout << "child got " << bytes << " bytes" << std::endl;
        _exit(0);
    }
    close(fd[0]);                                 // the parent only writes
    ssize_t sent = write(fd[1], "hello", 5);
    close(fd[1]);                                 // says "that was all"
    wait(nullptr);
    std::cout << "parent sent " << sent << " bytes" << std::endl;
}
```
```output
child got 5 bytes
parent sent 5 bytes
```

**Shared memory**: ask for a block with `MAP_SHARED`, then let both processes add to one counter:

```cpp run
#include <atomic>
#include <iostream>
#include <new>
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    void* m = mmap(nullptr, 4096, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    if (m == MAP_FAILED) return 1;
    // put the object into the shared block
    auto* counter = new (m) std::atomic<int>(0);

    pid_t pid = fork();
    for (int i = 0; i < 1000; ++i) ++*counter;    // both processes run this line
    if (pid == 0) _exit(0);
    waitpid(pid, nullptr, 0);
    std::cout << *counter << "\n";
}
```
```output
2000
```

Compare this with the example in part 2: this time `main` does see the work of the child process, because the memory is `MAP_SHARED`. And the counter has to be a [`std::atomic`](#/en/l/atomics-memory-order), because two processes can get in each other's way exactly like two threads.

### When to use it

| Method | Good for | Note |
|---|---|---|
| **Pipe** | parent and child, one direction | the simplest |
| **Unix socket** | both directions, same machine, no need to be related | easy to move to a network later |
| **TCP socket** | possibly two different machines | you have to split the stream into messages yourself |
| **Message queue** | one packet at a time, with priorities | packet size is limited |
| **Shared memory** | large data: video frames, audio | the fastest, synchronise yourself |
| **Signal** | announcing an event: stop, reload the configuration | carries almost no data |

A safe way to choose: start with a socket. Move to shared memory only after **measuring** that the copying is what is slow.

### Common mistakes

**Forgetting to close the write end of a pipe.** The reader only knows that it is over when **every** copy of the write end is closed, including the one inside the reader itself. Remove `close(fd[1])` from the child and the program hangs forever.

**Thinking that shared memory needs no lock.** It is the place that needs one most. Use atomics, semaphores, or a mutex with the attribute `PTHREAD_PROCESS_SHARED`. If one side dies while holding the lock, the other is stuck forever, unless you use a *robust mutex*.

**Putting pointers into shared memory.** Two processes may see the same block at two different addresses. Store the **distance** from the start of the block instead. For the same reason do not put a `std::string` or `std::vector` there: they contain pointers.

## 7. Putting it together

| | Process | Thread |
|---|---|---|
| Memory | private | shared |
| Creating one | about 100 µs or more | about 10–20 µs |
| Exchanging data | through IPC | direct reads and writes, needs synchronisation |
| One of them crashes | the others keep running | the whole process dies |
| Typical problems | message formats, the other side disconnects | data races, deadlocks |

**Concurrency and parallelism.** These two are often mixed up. *Concurrency* means that several things are **in progress** at the same time, perhaps by taking turns. *Parallelism* means that several things run **at the very same moment**, which needs several cores. One person boiling rice while frying vegetables is concurrency. Two people cooking one dish each is parallelism.

**Calling `fork` in a program with several threads.** This is a popular hard question, and the place where processes and threads collide:

1. The child is a copy of the parent's memory, but it has only **one** thread, the one that called `fork`.
2. Suppose another thread was holding a lock at that very moment. In the child the lock is still **held**, but its owner does not exist.
3. If the child touches that lock, it is stuck forever. The lock may be somewhere unexpected, for example inside a logging library.

The safe way: the child calls `exec` **immediately** and uses only *async-signal-safe* functions in between (functions that may be called even in a signal handler). Or use `posix_spawn`, which does both steps for you.

**One example that uses everything: a browser.**

- Each website is a **process**. If one page crashes or is attacked, the others are safe.
- Inside each process one **thread** handles the user interface while other threads download and decode images, so the page does not freeze.
- Decoding 200 images uses a **thread pool** with about as many threads as there are cores, avoiding useless **context switches**.
- Commands and events (mouse clicks, switching tabs) go through a **socket or pipe**, because they are small. Finished pictures go through **shared memory**, because a single frame takes tens of MB.

When you are asked "process or thread?", answer along these lines: isolation calls for processes, sharing large data calls for threads, and many real systems use **both**.

## 8. Interview questions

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
The child has only one thread, the one that called fork. If another thread was holding a lock at that moment, say the one inside a logging library, that lock stays locked forever in the child with nobody to release it, so the child hangs on its first log line. The safest approach is to exec immediately and call only async-signal-safe functions before that, or to use posix_spawn.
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

## 9. Before you walk into the interview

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
