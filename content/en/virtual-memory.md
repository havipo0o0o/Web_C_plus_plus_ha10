# Virtual memory, page tables and the TLB
@hook The address you print with `&x` is not an address in RAM. Once you understand this, you know where segfaults come from, why malloc of 1 GB succeeds on a machine with 500 MB left, and why fork is fast.

## Overview

Start two programs at the same time. Both write to address `0x5000`. Yet neither damages the data of the other. How is that possible when the machine has only one RAM?

Think of two hotels. Both have a "room 101", but these are two different rooms. The number 101 only means something **inside** its own hotel. To find out where the room really is, you have to ask the reception of that particular hotel.

Every program is a hotel. The addresses it uses are room numbers, and **the CPU and the operating system** play the reception: on every read and write they look up the real place in RAM.

```map
Virtual addresses :: Every process has its own set of room numbers.
Page tables and the TLB :: The book for looking up rooms, and a note pad to make it fast.
Page faults :: Not in the book? Call the operating system.
Lazy allocation :: Asking for memory is only a reservation, RAM comes when you use it.
Copy-on-write :: Share until somebody writes.
mmap :: Read and write a file like an array.
```

## 1. Virtual addresses

### What it is

**Virtual memory** gives each **process** (a running program) a range of addresses of its own. Such an address is called a **virtual address**. Every address you see in C++, from `&x` to the value returned by `new`, is a virtual address.

A piece of hardware inside the CPU called the **MMU** (memory management unit) turns the virtual address into a **physical address**, the real position in RAM. This happens on **every** read and write, and the program never notices.

### How to use it

Here is a way to see it with your own eyes. `fork()` splits the program into two identical processes, called parent and child. Both hold **the same** pointer `p`:

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    int x = 1;
    int* p = &x;                        // take the address before splitting
    pid_t pid = fork();                 // from here two processes go on
    if (pid == 0) {                     // the child gets 0
        *p = 2;
        std::cout << "child  sees " << *p << std::endl;
        _exit(0);
    }
    waitpid(pid, nullptr, 0);           // the parent waits for the child
    std::cout << "parent sees " << *p << std::endl;
}
```
```output
child  sees 2
parent sees 1
```

The same pointer `p`, the same number as address, but the child sees 2 while the parent still sees 1. One virtual address refers to **two different places** in RAM.

### Under the hood

An extra translation for every read and write sounds wasteful. In return we get four things:

- **Isolation**: a process has no way of writing down an address that refers to the memory of another process.
- **Permissions**: each area has its own rights (read, write, execute). This keeps the code from being overwritten.
- **Sharing**: a hundred programs use the C library, but RAM holds it only once.
- **More than RAM**: when RAM runs short, the operating system stores rarely used parts on disk. This is called **swap**.

On x86-64 a virtual address has 48 bits, that is 256 TB. The upper half belongs to the kernel and the lower half, 128 TB, to the process. No machine has that much RAM, and none needs it: these are only room numbers, not real rooms.

### When to use it

On computers and phones it is always active, and a normal program cannot switch it off. Small microcontrollers have no MMU, so there the addresses you use are real RAM addresses.

You need to understand it when you hit a segfault, when you read memory numbers in Task Manager or `top`, and when you tune a program that works on many GB of data.

### Common mistakes

**Saying that virtual memory is swap.** Swap is just one thing that virtual memory **makes possible**. Turn swap off completely and every program still runs on virtual addresses.

**Sending a pointer to another process.** The number is meaningless over there, like telling a guest of another hotel to "meet me in room 101". When you share a block of memory, send the **distance from the start of the block**.

## 2. Page tables and the TLB

### What it is

It is impossible to keep a book entry for every single byte: the book would be larger than RAM. So memory is divided into blocks:

- **Page**: a block of virtual addresses, usually **4 KB**.
- **Frame**: a block of RAM of the same size.
- **Page table**: the book that says *which virtual page is in which frame*. There is one per process, written by the operating system and stored in RAM.
- **TLB** (translation lookaside buffer): a small cache inside the CPU that remembers recent translations, so that the book does not have to be opened every time.

```diagram address-translation
1. A virtual address splits in two: the **page number** and the **offset** inside the page. Only the page number has to be translated, the offset stays the same.
2. **TLB hit**: the translation is already in the CPU. This is by far the most common case.
3. **TLB miss**: the hardware reads the page table in RAM and stores the result in the TLB for next time.
4. **Page fault**: the table does not have it either. The CPU calls in the operating system.
```

### How to use it

A page has 4096 bytes. Divide an address by 4096: the quotient is the page number and the remainder is the offset inside the page:

```cpp run
#include <cstdint>
#include <iostream>
#include <unistd.h>

int main() {
    std::cout << "page size " << sysconf(_SC_PAGESIZE) << "\n";
    alignas(4096) static char block[3 * 4096];         // exactly three pages
    auto pageOf = [](const char* p) { return reinterpret_cast<std::uintptr_t>(p) / 4096; };
    for (int i : {0, 4095, 4096, 10000})
        std::cout << "byte " << i << ": page +" << pageOf(block + i) - pageOf(block)
                  << ", offset " << i % 4096 << "\n";
}
```
```output
page size 4096
byte 0: page +0, offset 0
byte 4095: page +0, offset 4095
byte 4096: page +1, offset 0
byte 10000: page +2, offset 1808
```

Byte 4095 and byte 4096 are neighbours in the array but belong to **two different pages**. In RAM these two pages can be very far apart.

Because 4096 is 2¹², the hardware does not need to divide. It cuts off the last 12 bits as the offset, and the rest is the page number.

### Under the hood

**Why does the table need several levels?** This is a popular senior question, and the interviewer is waiting for you to do the calculation. An address has 48 bits. Take away 12 bits of offset and 36 bits of page number remain. A flat table needs 2³⁶ entries of 8 bytes, which is **512 GB for each process**. Impossible.

```diagram page-tree
1. A flat table needs room for every page, even for pages that are never used.
2. Instead there is a **tree with four levels**. Each level uses 9 bits to choose one of 512 entries, and that entry points to the table of the next level. Branches that are not used are never created.
```

Four levels of 9 bits plus 12 bits of offset: 4 × 9 + 12 = 48. Each table has 512 entries × 8 bytes = 4 KB, exactly one page. That these numbers fit so nicely is no accident.

The price: every TLB miss needs up to **four** reads from memory just to translate the address. This is why the TLB matters so much.

**How much does the TLB cover?** Its first level has about 64 to 100 entries. With 4 KB pages that covers roughly 256 to 400 KB. A program that reads here and there across many GB misses all the time.

**When the CPU switches to another process**, the old translations are no longer right. Older CPUs had to empty the TLB. Newer ones tag each entry with the process (PCID on x86, ASID on ARM), so entries can stay. Two threads of the same process share the page table, so switching between them changes nothing.

### When to use it

When `perf stat -e dTLB-load-misses` shows many TLB misses, think of **huge pages**: 2 MB instead of 4 KB. Each TLB entry then covers 512 times as much. Large databases, virtual machines and scientific computing use them a lot.

```cpp
madvise(p, bytes, MADV_HUGEPAGE);    // ask the kernel to use 2 MB pages here
```

Virtual machines benefit most. There, addresses are translated twice (from the virtual machine to the real one), and one TLB miss can cost up to 24 memory reads.

### Common mistakes

**Confusing a TLB miss with a page fault.** TLB miss: the page is in RAM, the CPU just does not remember the translation. The hardware looks it up in a few dozen cycles. Page fault: the book itself has no translation, and the operating system has to help, which is tens to hundreds of thousands of times more expensive.

**Saying that a TLB miss reads from disk.** It does not. The page table is in RAM, and part of it is even in the cache already.

## 3. Page faults

### What it is

A **page fault** happens when the CPU accesses a page for which the page table has **no valid translation**, or has one without the right permission. The CPU stops that instruction and calls the operating system.

The name sounds like an error, but most page faults are perfectly **normal**. The operating system finds out which case it is:

| Kind | Cause | What the operating system does | Takes |
|---|---|---|---|
| **Minor** | valid page that has no RAM frame attached yet | attaches a frame and lets the program go on | about 0.1–1 µs |
| **Major** | the data is on disk | reads it from disk and lets the program go on | tens of µs to a few ms |
| **Invalid** | the address was never given out, or the permission is missing | sends the signal `SIGSEGV` | the program dies |

The last row is the **segmentation fault**. So every segfault starts as a page fault, but very few page faults become a segfault.

### How to use it

Let us look at a segfault caused by a **missing permission**. The page with the string literal exists and can be read, but not written:

```cpp bad run asan expect=SEGV
#include <iostream>

int main() {
    const char* text = "hello";                // lives on a read-only page
    std::cout << text << std::endl;            // reading is fine
    const_cast<char*>(text)[0] = 'H';          // writing is not allowed
    std::cout << text << std::endl;
}
```

The program prints `hello` and dies on the line that writes. The report contains `SEGV` and `WRITE memory access`: it says precisely that a **write** was refused.

To count the page faults of a program on Linux:

```text
/usr/bin/time -v ./app      // look at the minor and major page faults
```

### Under the hood

When a page fault happens, the machine goes through these steps:

1. The CPU stops in the middle of the instruction and switches to kernel mode.
2. The operating system looks through the areas the process has asked for. Is the address inside one of them? Is the access allowed?
3. If it is valid: find a free frame, read from disk if necessary, write the entry into the page table.
4. **Run the same instruction again** from the start. Now there is a translation and it succeeds.

The program never knows that it was interrupted.

**Why does a null pointer kill the program at once?** Because the operating system deliberately never gives out page number 0. Reading `*p` with a null `p` touches that page. **Why does infinite recursion end in a segfault too?** Because below the stack there is an empty page that stands guard (the *guard page*). An overflowing stack runs into it.

**Why is the first start of a program slower than the next?** The first time, code and libraries must be read from disk: major faults. Later they are still in the **page cache** (the part of RAM in which the operating system keeps the contents of files), so there are only minor faults.

### Common mistakes

**Treating a page fault as a segfault.** Even a tiny program has hundreds of page faults while starting, and nothing is wrong.

**Believing that every bad access causes a segfault.** Permissions apply to **whole 4 KB pages**. Reading a few bytes past the end of an array usually stays inside a valid page, so the CPU notices nothing. The program goes on with corrupted data and dies somewhere completely different. The same goes for using a pointer after `free`: the allocator usually keeps the page, so access is still allowed. This is why you need [AddressSanitizer](#/en/l/memory-bugs).

## 4. Lazy allocation

### What it is

When you ask for memory, the operating system **only makes a note** that this range of addresses is yours. No RAM frame is attached yet. That happens when you **touch** each page for the first time.

It is like reserving tables for 100 guests. The restaurant writes down the name but only sets out the chairs when the guests arrive.

```diagram lazy-pages
1. Ask for 4 pages: you have 4 page numbers, but RAM is still completely empty.
2. Touch page 0 for the first time: a page fault, and the operating system attaches a frame.
3. Touch page 2: another page fault, another frame.
4. Nobody touched pages 1 and 3, so they cost no RAM.
```

### How to use it

We count page faults before and after touching the memory. `mmap` asks the operating system for memory directly, and a large `malloc` calls it too:

```cpp run
#include <iostream>
#include <sys/mman.h>
#include <sys/resource.h>

long faults() {                            // minor faults so far
    rusage u{};
    getrusage(RUSAGE_SELF, &u);
    return u.ru_minflt;
}

int main() {
    const std::size_t page = 4096, pages = 1000;
    long start = faults();
    void* m = mmap(nullptr, page * pages, PROT_READ | PROT_WRITE,
                   MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (m == MAP_FAILED) return 1;
    madvise(m, page * pages, MADV_NOHUGEPAGE);  // keep 4 KB pages so we can count
    char* p = static_cast<char*>(m);
    long afterAsking = faults();

    // touch one byte per page
    for (std::size_t i = 0; i < pages; ++i) p[i * page] = 1;
    long afterTouching = faults();

    std::cout << std::boolalpha;
    std::cout << "asking for 1000 pages: under 10 faults? " << (afterAsking - start < 10) << "\n";
    std::cout << "touching 1000 pages: at least 1000 faults? "
              << (afterTouching - afterAsking >= 1000) << "\n";
    munmap(m, page * pages);
}
```
```output
asking for 1000 pages: under 10 faults? true
touching 1000 pages: at least 1000 faults? true
```

Asking for 4 MB costs next to nothing. Only touching the memory costs one page fault and one RAM frame per page.

### Under the hood

**Overcommit.** Many programs ask for a lot and use little, so Linux allows promising **more** than the real amount of RAM. If later everybody wants to use what was promised, the machine runs out of RAM in the middle of things. Then the **OOM killer** (out of memory killer) of the kernel picks a process and ends it.

**New pages are always all zeros.** The operating system clears them before handing them over, so that you cannot read old data of another process. This makes a large `calloc` almost free: the pages are zero anyway. `std::vector<char>(1 << 30)`, on the other hand, writes a zero into every element, so it touches every page and really costs 1 GB.

**Reading memory numbers correctly:**

| Number (Linux) | Meaning | Look at it when |
|---|---|---|
| VIRT, VSZ | all addresses ever asked for | hardly ever a reason to worry |
| RES, RSS | RAM in use, **including** shared libraries | you want a rough idea |
| PSS | like RES, but shared parts are divided among the users | you add up several processes |

### When to use it

You benefit from it without doing anything. There are two situations to think about:

- **Reserving a large range of addresses and using it bit by bit** is legitimate and cheap. Many allocators and garbage collectors do it.
- **Real-time applications** (audio, machine control) cannot accept a page fault in the middle of their work. Touch all pages at startup, use the flag `MAP_POPULATE`, or lock the pages into RAM with `mlock`.

### Common mistakes

**Thinking that a successful `malloc` means there is enough RAM.** Neither checking for `nullptr` nor catching `bad_alloc` saves you: asking succeeds, and the shortage only shows when you **use** the memory. The OOM killer gives no warning. The sign is a process that vanishes without explanation. Look at the output of `dmesg`.

**Panicking about a large VIRT.** With VIRT at 20 GB and RES at 50 MB, the program uses 50 MB.

**Worrying that RES does not go down after `free`.** The allocator usually keeps the pages so that the next request is faster. This is not a leak. See [the heap](#/en/l/heap-new-malloc).

## 5. Copy-on-write

### What it is

**Copy-on-write** (COW for short): two parties **share** one copy until somebody wants to change it. Only then a copy is made, and only of the part being changed.

It is like two people sharing one set of documents. Both can read it. When one of them wants to scribble on page 5, only page 5 is photocopied.

```diagram cow
1. The parent process is using three frames of RAM.
2. `fork()` creates a child process. The child only receives a **copy of the page table** pointing to the same three frames. Everything is marked read-only.
3. The child writes to page 1. The page is read-only, so there is a page fault. The operating system knows this is COW and copies just frame B.
4. The child uses the copy. The other two pages are still shared.
```

### How to use it

Count page faults in the child process and you can see it: **reading** copies nothing, and **writing** copies exactly as many pages as you write:

```cpp run
#include <iostream>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/wait.h>
#include <unistd.h>

long faults() {
    rusage u{};
    getrusage(RUSAGE_SELF, &u);
    return u.ru_minflt;
}

int main() {
    const std::size_t page = 4096, pages = 1000;
    void* m = mmap(nullptr, page * pages, PROT_READ | PROT_WRITE,
                   MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (m == MAP_FAILED) return 1;
    madvise(m, page * pages, MADV_NOHUGEPAGE);
    char* p = static_cast<char*>(m);
    // the parent really uses 1000 frames
    for (std::size_t i = 0; i < pages; ++i) p[i * page] = 1;

    pid_t pid = fork();
    if (pid == 0) {
        long t0 = faults(), sum = 0;
        // only reading
        for (std::size_t i = 0; i < pages; ++i) sum += p[i * page];
        long t1 = faults();
        // writing 100 pages
        for (std::size_t i = 0; i < 100; ++i) p[i * page] = 2;
        long t2 = faults();
        std::cout << std::boolalpha << "read " << sum << " pages, under 10 faults? " << (t1 - t0 < 10)
                  << "\nwrote 100 pages, 100 to 200 faults? " << (t2 - t1 >= 100 && t2 - t1 < 200) << std::endl;
        _exit(0);
    }
    waitpid(pid, nullptr, 0);
    std::cout << "parent still has " << int(p[0]) << std::endl;
}
```
```output
read 1000 pages, under 10 faults? true
wrote 100 pages, 100 to 200 faults? true
parent still has 1
```

If `fork` had copied all of RAM, every page would already have its own copy and writing would cause no more faults. The 100 or so page faults while writing 100 pages prove that they are copied **at the moment of writing**.

### Under the hood

Because `fork` only copies the page table, even a process with many GB splits quickly. In most cases the child calls `exec` right away to run another program and throws away all the old memory, so copying it in advance would be wasted effort.

It is not entirely free: the page table of a process with tens of GB still takes a few to a few dozen ms to copy. And each page written afterwards costs one page fault plus copying 4 KB.

### When to use it

- `fork` followed by `exec`: this is how a shell runs every command you type.
- **Taking a snapshot**: Redis calls `fork` and lets the child write all data to disk while the parent goes on serving. The child sees the data frozen at the moment of the `fork`. If the parent receives many writes during that time, RAM use can almost double.

### Common mistakes

**Saying that `fork` copies all of RAM.** Only the page table is copied.

**Thinking that parent and child share their variables.** They share only while **reading**. After a write each has its own copy, as in the example in part 1. To really share, you have to ask for shared memory, see [IPC](#/en/l/process-thread-ipc).

**Believing that today's `std::string` uses copy-on-write.** The idea is the same, and old versions of the GCC library did it. Since C++11 the rules about references and threads practically forbid it.

## 6. mmap

### What it is

**`mmap`** attaches a file (or an empty block of memory) to the address range of the process. From then on, reading and writing the file is like reading and writing an array, with no calls to `read` or `write`.

The operating system reads a page of the file only when that page is touched. Again a page fault, again lazy.

### How to use it

```cpp run
#include <cstdio>
#include <iostream>
#include <string_view>
#include <sys/mman.h>

int main() {
    std::FILE* f = std::tmpfile();  // a temporary file, deleted when closed
    if (!f) return 1;
    std::fputs("hello from a file", f);
    std::fflush(f);                            // hand the 17 bytes to the OS

    void* m = mmap(nullptr, 17, PROT_READ | PROT_WRITE, MAP_SHARED, fileno(f), 0);
    if (m == MAP_FAILED) return 1;
    char* p = static_cast<char*>(m);
    std::cout << std::string_view(p, 17) << "\n";  // read the file like an array
    p[0] = 'H';  // writing the array writes the file
    munmap(m, 17);

    std::rewind(f);
    char buf[17];
    std::size_t n = std::fread(buf, 1, sizeof buf, f);
    std::cout << std::string_view(buf, n) << "\n";  // read it again the usual way
    std::fclose(f);
}
```
```output
hello from a file
Hello from a file
```

`MAP_SHARED` means that changes go to the file and other processes see them. With `MAP_PRIVATE` only you see your changes, and that is copy-on-write once more.

### Under the hood

With `read()` the data travels in two stages: from disk into the **page cache** of the kernel, and then it is **copied** into your buffer. With `mmap` your page table points **straight** at the page cache. That saves one copy, and several processes opening the same file share a single copy in RAM.

The operating system loads programs and libraries in the same way. That is why a 200 MB program opens at once: each part is read only when it is reached.

### When to use it

| | `read()` | `mmap` |
|---|---|---|
| Copies data | kernel → your buffer | no |
| When reading the disk fails | returns an error code | signal `SIGBUS` |
| One sequential pass | good | equal or worse |
| Random access in a large file | many system calls | good |
| Several processes reading one file | one copy each | shared |

You can tell the kernel how you are going to read with `madvise`: `MADV_SEQUENTIAL` to load further ahead, `MADV_RANDOM` to stop loading ahead, `MADV_WILLNEED` to load right now.

### Common mistakes

**Saying that `mmap` is always faster.** The first touch of every page is a page fault. For one pass through a whole file, `read` with a large buffer usually does just as well.

**The file is truncated while in use.** Another process makes the file shorter, you read the part that is gone and get `SIGBUS`. There is no error code to check, the program dies.

**Thinking that written means on disk.** The data is still in the page cache. Only `msync` makes sure. Because it is hard to control when and in which order things are written, many databases manage their own buffers instead of using `mmap`.

## 7. Putting it together

**Four price levels for one memory access.** From cheap to expensive:

| | TLB hit | TLB miss | Minor fault | Major fault |
|---|---|---|---|---|
| Handled by | hardware | hardware (x86, ARM) | the operating system | the operating system and the disk |
| Is the page in RAM? | yes | yes | maybe, but not in the table | no |
| Cost of translating | 0–1 cycles | 20–100 cycles | about 1 µs | up to a few ms |

**Following one line of code from start to end.** You write `char* p = (char*)malloc(1 << 30); p[0] = 1;`. What happens?

1. `malloc` sees that the size is large and calls `mmap`. The operating system notes down 1 GB of addresses. No RAM is used yet.
2. `p[0] = 1`: the CPU splits the address into page number and offset and asks the TLB. Not there.
3. The hardware walks through the four levels of the page table. Not there either: **page fault**.
4. The operating system finds the address valid, takes a free frame, clears it to 0 and writes the entry into the table.
5. The write runs again. This time there is a translation, the 1 is written, and the TLB remembers the page.
6. `p[1]`, `p[2]`... up to `p[4095]` all hit the TLB and are almost free. One GB was requested, but only 4 KB are in use.

If you can tell these six steps fluently, you have answered most questions on this topic.

**Paging and segmentation.** Before there were pages, memory was divided into *segments* of different lengths. The name "segmentation fault" is left over from that time:

| | Paging | Segmentation |
|---|---|---|
| Block size | fixed, 4 KB | different for each segment |
| Where memory is wasted | the unused rest of the last page (internal fragmentation) | gaps between the segments (external fragmentation) |
| Today | used everywhere | almost gone on x86-64 |

**From the symptom to the cause:**

| You see | Think of |
|---|---|
| segfault at an address close to 0 | a null pointer, or accessing a member through one |
| segfault after very deep function calls | stack overflow, the guard page was hit |
| a process vanishes and `dmesg` says "Out of memory" | the OOM killer |
| slow first start, fast afterwards | major faults, later the files are in the page cache |
| the whole machine crawls and the disk is busy | not enough RAM, swapping |
| many `dTLB-load-misses` | data too scattered, consider huge pages |

## 8. Interview questions

### [vm-what] [fresher] What is virtual memory, and why do we need it?
@short
It gives every process its own address space, which hardware translates to real RAM addresses. So processes cannot read each other's memory, a program does not care which RAM is free, libraries can be shared, and with swap you can use more than the RAM you have.
@detail
Two processes can print the same address and still be using two different memory cells.
@follow What is swap? :: When RAM runs low, the operating system writes rarely used pages to disk. When they are needed again they are read back, causing a major page fault. Heavy swapping makes the machine very slow.
@trap Saying virtual memory is the same thing as swap.
@key
- private address space
- isolation, protection
- hardware translation
- larger than RAM

### [vm-segfault] [fresher] When does a segmentation fault happen?
@short
When the program accesses an address it was never given, or with the wrong permission, such as writing to read-only memory. The MMU reports it, the operating system sees it is invalid and sends SIGSEGV. Common causes are null pointers, freed pointers, stack overflow and writing to string literals.
@detail
Page 0 is deliberately left unmapped, so using a null pointer usually fails at once.
@follow Why does using a freed pointer not always segfault? :: Because the allocator usually keeps the page, so the permission is still there. The bug is still a bug; nobody reports it.
@trap Saying every out-of-bounds access segfaults.
@key
- invalid address, wrong permission
- MMU, SIGSEGV
- null, dangling, stack overflow

### [vm-pagefault] [junior] What is a page fault? Is it always an error?
@short
It is when the CPU accesses a page without a valid translation, so the operating system has to step in. Usually it is not an error. A minor fault only attaches a frame of RAM, for example on the first touch of new memory. A major fault reads from disk. Only an invalid address becomes a segmentation fault.
@detail
To count them: `/usr/bin/time -v ./app` prints both kinds.
@follow Why is the first run of a program slower than the next one? :: Because its code and libraries must be read from disk, which are major faults. The next time they are still in the page cache, so they are only minor faults.
@trap Treating a page fault as a segfault.
@key
- not always an error
- minor, major
- invalid means SIGSEGV

### [vm-malloc] [junior] Does malloc of 1 GB use 1 GB of RAM right away?
@short
No. The operating system only records the address range. Each 4 KB page gets RAM on its first touch, through a page fault. So a successful allocation does not mean there is enough RAM: Linux can overcommit, and if memory runs out later the OOM killer may end the process.
@detail
A large `calloc` is almost free too, because fresh pages from the operating system are always zero. But `std::vector<char>(1 << 30)` writes zeros to every page, so it really costs.
@follow How do you force the RAM to be there? :: Write to every page, use MAP_POPULATE, or call mlock. Real-time systems do this at startup.
@trap Saying that checking malloc for null guarantees enough memory.
@key
- only an address range
- RAM on first touch
- overcommit, OOM killer

### [vm-tlb] [middle] What is the TLB, and how does a TLB miss differ from a page fault?
@short
The TLB is a cache in the CPU that holds translations from virtual pages to physical frames. Without it, every access would walk a multi-level table in RAM. A TLB miss means the translation is not in that cache; hardware walks the page table in tens of cycles. A page fault means the page table itself has no valid translation, so the operating system is needed.
@detail
An L1 TLB usually has about 64–100 entries, covering a few hundred KB with 4 KB pages. Scattered access over gigabytes misses constantly.

With 2 MB huge pages each entry covers 512 times more.
@follow Must the TLB be flushed on a process switch? :: It used to be. Newer CPUs tag entries with a process identifier (PCID, ASID) so they can stay. Switching between threads of one process needs no flush.
@trap Saying a TLB miss reads from disk.
@key
- a cache of translations
- hardware walks the table
- page faults go to the OS
- huge pages

### [vm-cow] [middle] How does copy-on-write work, and why is fork fast?
@short
On fork the operating system copies only the page tables; the RAM frames are shared and marked read-only. Whoever writes first causes a page fault, and only then is that single page copied. So forking a process of many GB is still fast, especially when exec follows immediately and drops the old memory.
@detail
It is not free: copying the page tables of a very large process takes milliseconds. Redis takes snapshots with fork, and if there are many writes meanwhile, RAM use can nearly double.
@follow Is this related to copy-on-write std::string? :: Same idea, but in a library. C++11 effectively forbids it for std::string because of its rules on references and threads.
@trap Saying fork copies all the RAM.
@key
- shared, read-only
- a write copies one page
- only page tables are copied
- fork + exec

### [vm-multilevel] [senior] Why do page tables have several levels?
@short
Because a single level would be enormous: a 48-bit space with 4 KB pages needs 2 to the 36 entries of 8 bytes, which is 512 GB per process. A multi-level table is a tree, and unused branches are never created, so it costs only in proportion to the memory in use. In exchange, a TLB miss takes up to 4 reads.
@detail
x86-64: 4 levels of 9 bits each plus a 12-bit offset make 48 bits. Newer ones have 5 levels for 57 bits.

Each table is 512 entries × 8 bytes = 4 KB, exactly one page.
@follow What about virtual machines? :: Addresses are translated twice, guest to host, so one TLB miss can need up to 24 reads. That is why huge pages help virtual machines so much.
@trap Saying only "to save space" without working out the numbers.
@key
- one level: 512 GB
- a tree without empty branches
- 4 levels × 9 bits + 12
- a TLB miss costs more

### [vm-mmap] [senior] When would you use mmap instead of read, and what are the risks?
@short
For large files with random access, or when several processes read the same file, because nothing is copied and they share the page cache. The risks: a disk error becomes a SIGBUS signal instead of an error code, page faults stall a thread at unpredictable points, and if the file is truncated while mapped the program crashes. For one sequential pass, read with a large buffer is usually better.
@detail
For writing, only `msync` guarantees the data reached the disk, and the write order is hard to control. That is why many databases manage their own buffers instead of using `mmap`.
@follow How do you tell the kernel your access pattern? :: Use madvise with MADV_SEQUENTIAL, MADV_RANDOM or MADV_WILLNEED so it reads ahead or stops reading ahead.
@trap Saying mmap is always faster.
@key
- no copy, shared
- random access, several processes
- SIGBUS
- unpredictable page faults

## 9. Before you walk into the interview

**Five things to remember**

1. Addresses in a program are virtual and translated in 4 KB pages.
2. TLB = a cache of translations; on a miss, hardware walks the table.
3. Page faults are handled by the operating system and are usually not errors.
4. Allocation only reserves addresses; RAM comes on first touch.
5. fork uses copy-on-write.

**Useful phrases**

| Term | How to use it |
|---|---|
| address space | Each process has its own address space. |
| page fault | The first touch causes a page fault. |
| to translate | The MMU translates virtual addresses. |
| copy-on-write | fork uses copy-on-write. |
| resident memory | Resident memory is what is actually in RAM. |

**Further reading:** [OSTEP: Paging](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-paging.pdf) · [OSTEP: TLBs](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-tlbs.pdf) · [mmap(2)](https://man7.org/linux/man-pages/man2/mmap.2.html)
