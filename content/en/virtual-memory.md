# Virtual memory, page tables and the TLB
@hook The address you print with `&x` is not an address in RAM. Once you see that, you understand where segfaults come from, why malloc of 1 GB succeeds with 500 MB free, and why fork is fast.

## 1. Definition and how it works

**Virtual memory**: every process sees its own private address space. Hardware (the **MMU**) translates virtual addresses to physical ones on every access.

- **Page**: a block of virtual addresses, usually 4 KB. **Frame**: a block of RAM of the same size.
- **Page table**: the translation table of one process, managed by the operating system.
- **TLB**: a small cache inside the CPU that holds recent translations.

```diagram address-translation
1. A virtual address splits in two: the page number and the offset inside the page.
2. **TLB hit**: the translation is already in the CPU. This is by far the most common case.
3. **TLB miss**: the hardware reads the page table in RAM and stores the result in the TLB.
4. **Page fault**: the table has no translation yet. The operating system handles it and restarts the instruction.
```

### Three kinds of page fault

| Kind | Cause | Cost |
|---|---|---|
| Minor | valid page without RAM attached yet (first touch, copy-on-write) | about 0.1–1 µs |
| Major | the data is on disk (swap, a mapped file) | tens of µs to several ms |
| Invalid | the address was never allocated, or wrong permissions | `SIGSEGV`: segmentation fault |

### Under the hood: lazy allocation

`mmap` or a large `malloc` only **records** a range of addresses. RAM is attached the first time each page is **touched**.

```cpp run
#include <iostream>
#include <sys/mman.h>
#include <sys/resource.h>

long faults() {
    rusage u{};
    getrusage(RUSAGE_SELF, &u);
    return u.ru_minflt;
}

int main() {
    const std::size_t page = 4096, pages = 1000;
    char* p = static_cast<char*>(mmap(nullptr, page * pages, PROT_READ | PROT_WRITE,
                                      MAP_PRIVATE | MAP_ANONYMOUS, -1, 0));
    if (p == MAP_FAILED) return 1;
    madvise(p, page * pages, MADV_NOHUGEPAGE);

    long before = faults();
    long mapped = faults() - before;                          // not touched: no RAM used yet
    for (std::size_t i = 0; i < pages; ++i) p[i * page] = 1;  // one page fault per page
    long touched = faults() - before;

    std::cout << std::boolalpha << (mapped < 10) << " " << (touched >= 1000) << "\n";
    munmap(p, page * pages);
}
```
```output
true true
```

### Copy-on-write

`fork` does not copy RAM. Both processes share the frames, marked read-only. The first one to write causes a page fault, and the operating system copies **just that page**.

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    int x = 1;
    int* p = &x;
    pid_t pid = fork();
    if (pid == 0) {
        *p = 2;                                       // a write: the OS copies this page
        std::cout << "child " << x << std::endl;
        _exit(0);
    }
    waitpid(pid, nullptr, 0);
    std::cout << "parent " << x << std::endl;         // same virtual address, different frame
}
```
```output
child 2
parent 1
```

## 2. Usage and pitfalls

Virtual memory gives you four things: **isolation** between processes, **permissions** per page (read, write, execute), **sharing** of libraries, and more address space than RAM.

- Large files with random access: consider `mmap`.
- Gigabytes of data with scattered access: 2 MB huge pages reduce TLB misses.
- Real-time programs: `mlock` and touch every page in advance to avoid page faults at a bad moment.

### Mistake 1: thinking a successful malloc means there is enough RAM

Linux may promise more than the real RAM (**overcommit**). You only run out when touching it, and then the **OOM killer** ends a process. There is no `bad_alloc` to catch at that point.

### Mistake 2: believing a bad access always segfaults

Permissions are per page. Going a few bytes past an array usually stays inside a valid page, so the program carries on with corrupted data. That is why you need ASan.

### Mistake 3: mixing up TLB misses and page faults

A TLB miss is handled by hardware in tens of cycles, and the page is still in RAM. A page fault has to enter the operating system.

### Mistake 4: misreading memory numbers

VIRT (VSZ) is all the address space requested; it is often huge and nothing to worry about. RES (RSS) is the RAM in use, including shared libraries. PSS splits the shared part evenly, so it is the closest to reality.

## 3. Comparison

| | TLB hit | TLB miss | Minor fault | Major fault |
|---|---|---|---|---|
| Handled by | hardware | hardware (x86, ARM) | operating system | operating system and disk |
| Page in RAM | yes | yes | not in the table yet | no |
| Cost | ~0–1 cycle | 20–100 cycles | ~1 µs | up to several ms |

| | `read()` | `mmap` |
|---|---|---|
| Copies data | kernel → your buffer | no |
| Read errors | returns an error code | `SIGBUS` |
| One sequential pass | good | about equal or worse |
| Random access, several processes | worse | good |

| | Paging | Segmentation |
|---|---|---|
| Block size | fixed | variable |
| Fragmentation | internal: the unused part of the last page | external |
| Today | used everywhere | almost gone on x86-64 |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
