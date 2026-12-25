# Program memory layout
@hook A running program is split into separate regions: code, static data, heap and stack. Once you know which region a variable lives in, you know how long it lives, whether you can modify it and what it costs to allocate.

## 1. Definition and how it works

**Memory layout** is how the operating system arranges the address space of a process. The picture shows the usual layout on Linux x86-64. The C++ standard does not define these regions; it only talks about *storage duration*. Regions are how compilers and operating systems implement it.

```diagram memory-map
1. The address space of one process, with high addresses at the top.
2. The four static regions have a size known at link time and exist for the whole program.
3. `new int(7)` takes a cell on the heap. It lives until you call `delete`.
4. The variable `p` is on the stack and holds the address of the heap cell. These are two different places.
5. Each region has its own permissions. Writing to `.rodata` or executing code on the stack is blocked by the CPU.
```

| Region | Contents | Lives until | Permissions |
|---|---|---|---|
| `.text` | Machine code of functions | The program ends | read, execute |
| `.rodata` | String literals, global constants | The program ends | read only |
| `.data` | Globals and `static`s with a non-zero initial value | The program ends | read, write |
| `.bss` | Globals and `static`s that are zero or have no initializer | The program ends | read, write |
| heap | Memory from `new` and `malloc` | `delete` or `free` | read, write |
| stack | Local variables, return addresses | The scope or function ends | read, write |

### Under the hood: from the file on disk to RAM

The executable (ELF on Linux) stores the contents of `.text`, `.rodata` and `.data`. For `.bss` it stores only the **length**, because there is no point in saving zeros.

```diagram elf-bss
1. `.text`, `.rodata` and `.data` are mapped from the file. In the file, `.bss` is just a number.
2. At load time the kernel provides zero-filled pages for `.bss`. A 1 MB array of zeros does not make the file 1 MB bigger.
```

When you start the program:

1. The kernel creates a virtual address space and maps the parts of the file into it. The data is not all read into RAM yet.
2. When the CPU touches a page that is not in RAM, it raises a **page fault**. The kernel loads the page and lets the program continue.
3. Startup code runs the constructors of global objects, then calls `main`.

### Under the hood: stack and heap at CPU level

**Stack:** allocating means subtracting from one register. A function with 32 bytes of locals often starts like this:

```asm
sub  rsp, 32     ; allocate: move the stack pointer down 32 bytes
...
add  rsp, 32     ; release: move it back up
ret
```

The top of the stack is in constant use, so it is almost always in the L1 cache.

**Heap:** `new` calls the allocator. The allocator finds a large enough free block, updates its bookkeeping, may need a lock to be thread-safe, and sometimes asks the kernel for more pages through a system call. Heap allocation is therefore usually many times slower than stack allocation, and its cost varies.

> [!note] Numbers worth remembering
> On Linux the main thread's stack is usually limited to 8 MB (see `ulimit -s`). On Windows the default is 1 MB. The heap is limited only by virtual memory and RAM.

## 2. Usage and pitfalls

### Look at real addresses

Run this and compare the addresses: `text`, `rodata`, `data` and `bss` are close together, and the stack is far away.

```cpp run varies
#include <cstdio>

int g_init = 42;        // .data
int g_zero;             // .bss
const int g_const = 7;  // .rodata

int main() {
    static int s = 1;          // .data, even though it is declared in a function
    int local = 2;             // stack
    int* p = new int(3);       // p is on the stack, the 3 is on the heap
    const char* str = "hi";    // str is on the stack, "hi" is in .rodata

    std::printf("text    %p\n", (void*)&main);
    std::printf("rodata  %p  %p\n", (void*)&g_const, (void*)str);
    std::printf("data    %p  %p\n", (void*)&g_init, (void*)&s);
    std::printf("bss     %p\n", (void*)&g_zero);
    std::printf("heap    %p\n", (void*)p);
    std::printf("stack   %p  %p\n", (void*)&local, (void*)&p);
    delete p;
}
```

### Which region should you use?

- **Use the stack by default.** It is fast, cleans up by itself and cannot leak.
- **Use the heap** when the object must outlive the function that creates it, when the size is only known at run time, or when it is too big for the stack. Let `std::vector`, `std::string` or `std::unique_ptr` manage it instead of calling `new` yourself.
- **Avoid globals.** Anything can modify them, which makes bugs hard to find, and threads sharing them need synchronization.

### Mistake 1: returning the address of a local

```cpp bad run asan expect=stack-use-after
#include <iostream>

int* make() {
    int x = 5;
    int* p = &x;
    return p;        // x dies when the function returns
}

int main() {
    int* p = make();
    std::cout << *p << "\n";   // reads memory that is no longer valid
}
```

The stack frame of `make` is gone. The old cell may still hold 5 or may have been overwritten by another function, so the bug comes and goes. The fix is to return the value:

```cpp good run
#include <iostream>

int make() {
    int x = 5;
    return x;        // copies the value out
}

int main() {
    std::cout << make() << "\n";
}
```
```output
5
```

### Mistake 2: a huge array on the stack

`int a[10'000'000];` inside a function needs about 40 MB. That is over the 8 MB limit, so the program usually crashes at once. Use `std::vector<int> a(10'000'000);`: a few dozen bytes of bookkeeping sit on the stack and the data sits on the heap.

### Mistake 3: modifying a string literal

`char* s = "hi";` has been invalid since C++11. If you cast away the const and write `s[0] = 'H'`, that is UB; on Linux it usually segfaults because `.rodata` is read only. If you need to modify the text, use `char s[] = "hi";` or `std::string`.

## 3. Comparison

| | Stack | Heap | Static (`.data`, `.bss`) |
|---|---|---|---|
| Who releases it | Automatic at end of scope | You, or a smart pointer | The OS when the program ends |
| Allocation speed | One add or subtract | Slower and variable | No cost at run time |
| Size | Small and limited | Large | Fixed at link time |
| Value if uninitialized | Garbage | `new int` is garbage, `new int()` is 0 | 0 |
| Across threads | One stack per thread | Shared | Shared |
| Typical bugs | Stack overflow, dangling address | Leak, double free, fragmentation | Races, initialization order |

Three declarations that look alike but live in different places:

| Declared in a function | Pointer or array | Characters | Can you modify them? |
|---|---|---|---|
| `const char* s = "hi";` | `s` on the stack | `.rodata` | No |
| `char s[] = "hi";` | 3-byte array on the stack | stack (a copy) | Yes |
| `std::string s = "hi";` | object on the stack | inside the object if short, on the heap if long | Yes |

**How to choose:** short-lived and small goes on the stack; long-lived, large or of unknown size goes in a container or smart pointer; use statics only when you really need a single instance.

## 4. Interview questions

### [ml-regions] [fresher] What memory regions does a C++ program have, and what does each one hold?
@short
There are four main groups. Code lives in the text segment. Static data is split into rodata for constants, data for initialized globals and statics, and BSS for the ones that are zero. The heap holds memory from new or malloc. The stack holds local variables and return addresses.
@detail
Mention **lifetime** as well, because that is what the interviewer wants to hear next:

- `.text`, `.rodata`, `.data` and `.bss` exist for the whole program.
- Heap memory lives until you release it.
- Stack memory is reclaimed when the function returns.

You will make a good impression if you add that this is a convention of the operating system and file format, while the C++ standard only defines storage duration.
@follow Where does a `static` variable declared inside a function live? :: In .data or .bss, just like a global, not on the stack. The difference is that only that function can see it, and it is initialized once.
@trap Saying "the static is on the stack because it is declared in a function". Where you declare it controls its *scope*, not its region.
@key
- .text holds machine code
- .data holds non-zero globals/statics, .bss holds the zero ones
- .rodata holds constants and string literals, read only
- heap is for dynamic allocation, stack is for locals
- gives the lifetime of at least the stack and the heap

### [ml-stack-heap] [fresher] What is the difference between the stack and the heap?
@short
The stack is allocated and released automatically with each function call. It is very fast but small, usually a few megabytes. The heap is allocated and released by the program. It is much larger, and I use it when data must outlive the function or when the size is not known in advance. The price is that it is slower and can leak or fragment.
@detail
Four differences, in a good order to say them:

1. **Who manages it:** the stack is automatic; the heap is managed by the programmer or a smart pointer.
2. **Speed:** the stack only moves the stack pointer; the heap has to find a free block.
3. **Size:** the stack is small and fixed per thread; the heap is limited by memory.
4. **Typical bugs:** the stack overflows; the heap leaks, gets freed twice or fragments.
@follow When do you have to use the heap? :: When the object must outlive the function that creates it, when the size is only known at run time, when it is too big for the stack, or when I hold a polymorphic object through a base pointer. In modern C++ I use a vector or unique_ptr rather than calling new directly.
@trap Saying only "the stack is fast, the heap is slow" without being able to explain why.
@key
- stack is reclaimed automatically, heap must be released
- stack is fast because it only moves the stack pointer
- stack is small and limited, heap is large
- heap can leak or fragment, stack can overflow

### [ml-uninit] [fresher] What value do uninitialized global and local variables have?
@short
Globals and statics are set to zero before the program starts. Local variables of basic types such as int have an indeterminate value, and reading them is undefined behavior. That is why I always initialize my locals.
@detail
Globals go in `.bss`, which the kernel provides filled with zeros, and the C++ standard guarantees this too (zero-initialization).

A local is just a place on the stack or a register. The compiler does not write a zero there because that would cost time. What you read is whatever was left from earlier use, and the compiler may also optimize on the assumption that you never read it.

Objects with a constructor, such as `std::string`, are always initialized.
@follow Why is this bug hard to find? :: Because the garbage value is sometimes right by accident, and debug and release builds behave differently. I turn on -Wall so the compiler warns me, and run Valgrind or MemorySanitizer. AddressSanitizer does not catch this kind of bug.
@trap Saying "locals default to zero". You may have seen a zero when testing, but that was luck.
@key
- globals/statics are zero
- basic-type locals have an indeterminate value
- reading an uninitialized variable is undefined behavior

### [ml-bss] [junior] Why are .data and .bss separate?
@short
To keep the executable small. The data section has to store the initial value of every variable in the file. BSS is all zeros, so the file only stores its size, and the operating system provides zeroed pages when the program loads.
@detail
For example, a global `int a[1000000];` goes in `.bss` and barely changes the file size. Change it to `int a[1000000] = {1};` and the whole array moves to `.data`, which makes the file about 4 MB bigger even though only one element is non-zero.

You can check with `size ./app`, which prints the size of text, data and bss.
@follow Does .bss use memory in RAM? :: It uses address space, but it only costs real RAM when a page is touched. The kernel provides each page on first access.
@trap Saying ".bss takes no memory". It takes no space in the *file*; in RAM it does once it is used.
@key
- .data stores initial values in the file
- .bss stores only its size in the file
- the OS provides zeroed memory at load time
- the goal is a smaller file

### [ml-literal] [junior] How do `const char* s = "hi"` and `char s[] = "hi"` differ in memory?
@short
With `const char*`, the text is in read-only memory and s is only a pointer to it, so I cannot modify the characters. With `char s[]`, the text is copied into a three-byte array on the stack, including the terminating null, so I can modify it. sizeof differs too: the pointer is 8 bytes on a 64-bit machine and the array is 3.
@detail
- `const char* s`: two places. An 8-byte pointer on the stack, and the three bytes `h i \0` in `.rodata`.
- `char s[]`: one place. The three bytes are right on the stack.

As a result, returning a `const char*` to a string literal from a function is **safe**, because the literal lives for the whole program. Returning a local array is not.
@follow Do two identical string literals have the same address? :: The standard does not guarantee it. Compilers and linkers often merge them to save space, so never compare C strings with `==`; use strcmp or std::string.
@trap Saying "modifying a string literal is a compile error". If you cast away the const it compiles, and at run time it is UB.
@key
- the pointer points to read-only memory
- the array is a modifiable copy on the stack
- modifying a literal is undefined behavior
- sizeof is different

### [ml-pointer-where] [junior] A function contains `int* p = new int(5);`. Where is p, where is the 5, and what happens when the function returns?
@short
p is a local variable, so it is on the stack. The 5 is on the heap. When the function returns, p disappears but the heap cell stays. If nobody deleted it and nobody else holds the address, that is a memory leak.
@detail
This question checks whether you separate the **pointer** from the **memory it points to**. They live in two regions and have different lifetimes.

A better version is `auto p = std::make_unique<int>(5);`. `p` is still on the stack, but its destructor calls `delete` for you, even if the function exits early because of an exception.
@follow After `delete p`, what does p contain? :: It usually still holds the old address, but that memory is no longer valid. It is a dangling pointer. Using `*p` or deleting it again is UB. Setting p to nullptr makes a second delete harmless, but it does not help other copies of p.
@trap Saying "p is on the heap because we used new".
@key
- p is on the stack
- the value 5 is on the heap
- p goes away on return but the heap memory stays
- without delete it leaks
- a smart pointer is better

### [ml-const] [middle] Is a `const` variable always in .rodata?
@short
No. A global constant whose value is known at compile time usually goes in rodata. A local const usually lives on the stack, or is folded directly into the instructions. And a global const whose value is computed at run time has to be in writable memory. const is a rule the compiler enforces, not a promise about where the data lives.
@detail
The cases:

- Global `const int a = 7;`: `.rodata`, or nowhere at all if the compiler replaces every use with 7.
- Global `const int b = readConfig();`: `.bss`, because the value is written at startup.
- Local `const int c = 7;`: stack, a register, or optimized away.

Wherever it lives, modifying an object that was declared `const` through `const_cast` is still UB.
@follow How is constexpr different? :: constexpr requires the value to be computable at compile time, so it can be used as an array size or a template argument. const only promises not to modify the variable after initialization.
@trap Answering "yes" right away. This question checks whether you separate the language rule from the implementation.
@key
- not always
- compile-time global constants are usually in .rodata
- local constants are on the stack or folded into instructions
- constants initialized at run time are in writable memory

### [ml-stack-fast] [middle] Why is stack allocation faster than heap allocation?
@short
Allocating on the stack is one instruction that moves the stack pointer, and it covers all the locals at once. A heap allocation runs the allocator: find a suitable block, update the bookkeeping, and maybe take a lock or call the operating system. Also, the top of the stack is usually already in cache, while heap blocks can be scattered.
@detail
There are two separate costs, so keep them apart:

1. **Allocation cost:** one instruction versus a whole function. Modern allocators keep a cache per thread, so the good case is quite fast, but the bad case may need a system call.
2. **Access cost:** the RAM itself is the same. The stack is faster because of *locality*: its top was just used, so it is still in L1. Contiguous heap data, as in `std::vector`, is fast to access too.
@follow How do you reduce heap allocation cost? :: Call reserve on vectors, reuse buffers, use a memory pool or std::pmr, and avoid structures that allocate many small nodes, such as std::list, when I do not need them.
@trap Saying "stack RAM is faster than heap RAM". It is the same RAM.
@key
- the stack only moves the stack pointer
- the heap has to find a block and keep records
- the heap may need a lock or a system call
- the stack has good cache locality

### [ml-threads] [middle] How are the memory regions shared in a multithreaded program?
@short
Threads in one process share the code, the globals and the heap. Each thread has its own stack and registers, plus thread-local storage. So local variables are usually safe, while shared globals and heap objects need synchronization.
@detail
The stacks of additional threads are usually allocated in the mmap area, not next to the main stack.

A separate stack does not mean it is unreachable. Threads share one address space, so if you give another thread the address of a local, it can read it. That is the source of bugs with `[&]` captures in lambdas that run on another thread after the original variable has died.

`thread_local int x;` gives each thread its own copy.
@follow What if two threads call a function that has a static local? :: Since C++11, initializing a static local is thread-safe. Reading and writing it afterwards is not, so it still needs a mutex or an atomic.
@trap Saying "local variables are always thread-safe". That stops being true once their address is shared.
@key
- code, globals and heap are shared
- each thread has its own stack and registers
- shared data needs synchronization
- mentions thread_local or the risk of sharing a local's address

### [ml-lazy] [senior] malloc(1 GB) succeeds but the process's RAM usage barely changes. Why?
@short
Because malloc only gives us virtual address space. The kernel does not attach physical memory until the program touches each page. The first write to a page causes a page fault, and that is when the kernel provides a zeroed physical page.
@detail
For a large block, glibc's malloc calls `mmap`, which returns a range of addresses with no physical pages behind it.

- `VIRT` in `top` grows by 1 GB at once, while `RES` grows only as you write.
- Linux allows **overcommit** by default, so malloc can succeed even when the total promised exceeds RAM. If memory really runs out, the OOM killer may terminate a process.
- So checking that `malloc` did not return null does not prove there is enough RAM.

Latency-sensitive systems touch the pages in advance or use `mlock`, so that page faults do not happen in the middle of the work.
@follow Does RES drop right after free? :: Large blocks allocated with mmap usually go straight back to the kernel. Small blocks are often kept by the allocator for reuse, so RES may not drop even though nothing leaked.
@trap Concluding "it leaks" just because RES did not drop after free.
@key
- malloc gives virtual addresses
- physical pages are provided on first access
- the mechanism is a page fault
- separates VIRT from RES or mentions overcommit

### [ml-big-local] [senior] A function declares `char buf[16 * 1024 * 1024]` and segfaults on Linux. Explain it down to the operating system.
@short
The main thread's stack is usually limited to 8 MB. A 16 MB array moves the stack pointer below the valid area. The first access there causes a page fault, the kernel sees that the address is beyond the stack limit, and it sends SIGSEGV. The fix is to move the buffer to the heap, for example with a vector.
@detail
Step by step:

1. `sub rsp, 16777216` runs fine, because it is only arithmetic on a register.
2. The first write to the array, or the next function call that pushes a return address, touches a page that is not mapped.
3. Normally the kernel grows the stack when a page fault happens just below it. Here the address is beyond `RLIMIT_STACK`, so the kernel sends SIGSEGV.

That is why declaring the array without using it sometimes does not crash, especially when the optimizer removes it.

Below the stack there is a guard area, so an overflow is detected instead of overwriting other memory. A very large array can jump over it; GCC's `-fstack-clash-protection` prevents that by touching every page in turn.
@follow Is raising ulimit -s a good fix? :: Only as a stopgap, because it depends on the machine and does not apply to every thread in the same way. I would move the buffer to the heap or process the data in smaller chunks.
@trap Saying "it ran out of RAM". The machine may have gigabytes free; what was exceeded is the stack limit.
@key
- the stack has a limit, usually 8 MB
- the crash happens on access, not on declaration
- a page fault outside the valid area leads to SIGSEGV
- fix it with the heap or a vector

## 5. Before you walk into the interview

**Five things to remember**

1. A `static` inside a function is in static memory, not on the stack.
2. A pointer and the memory it points to are two different places.
3. `.bss` takes no space in the file because only its length is stored.
4. The stack is fast because it moves one register and is usually already in cache.
5. `malloc` hands out virtual addresses; real RAM comes when you touch them.

**Useful phrases**

| Term | How to use it |
|---|---|
| segment | The code lives in the text segment. |
| uninitialized | Uninitialized globals go to BSS and are zeroed. |
| allocate | Large objects should be allocated on the heap. |
| lifetime | Its lifetime ends when the function returns. |
| dangling pointer | Returning that address gives you a dangling pointer. |

**Further reading:** [Storage duration, cppreference](https://en.cppreference.com/w/cpp/language/storage_duration) · [OSTEP, Address Spaces chapter](https://pages.cs.wisc.edu/~remzi/OSTEP/) · [Memory basics, hackingcpp](https://hackingcpp.com/cpp/lang/memory_basics.html)
