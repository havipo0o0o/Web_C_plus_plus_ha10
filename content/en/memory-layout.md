# Program memory layout
@hook A running program divides its memory into regions: code, constants, static data, heap and stack. Knowing where a variable lives tells you how long it lives, whether it can change and what allocating it costs.

## Overview

When you run a program, the operating system gives it its own **address space**: a long range of addresses that only this program can see. The program does not use that range at random. It is divided into a few regions, like the rooms of a house: each has a purpose and its own rules.

```diagram memory-map
1. The address space of one process, with high addresses at the top.
2. The four static regions have a size known at link time and exist for the whole program.
3. `new int(7)` takes a cell on the heap. It lives until you call `delete`.
4. The variable `p` is on the stack and holds the address of the heap cell. These are two different places.
5. Each region has its own permissions. Writing to `.rodata` or executing code on the stack is blocked by the CPU.
```

For each region, practice asking exactly three questions: **what does it hold**, **how long does it live**, **what may you do** (read, write, execute). Those three answers cover every interview question on this topic.

```map
The code region (.text) :: The machine code of the functions. Read and execute only.
The constant region (.rodata) :: Strings written in the code, and constants. Read only.
The static data region (.data, .bss) :: Global and static variables. They live for the whole program.
The heap :: Memory requested at run time. It lives until you give it back.
The stack :: Local variables of running functions. Cleaned up when the function returns.
```

A small note: the C++ standard never mentions these regions, it only says how long variables live. Regions are how compilers and operating systems implement that. The picture shows the usual layout on 64 bit Linux. Windows and macOS use slightly different names for the same idea.

## 1. The code region (.text)

### What it is

This is where the **machine code of every function** lives. It may be read and executed, not written. It exists from the beginning to the end of the program and never changes size.

### How to use it

You do not work with it directly, but something familiar points into it: a **function pointer**. The name of a function is the address of its first instruction in `.text`.

```cpp run
#include <iostream>

int twice(int x) { return 2 * x; }      // the machine code of twice is in .text

struct Point {
    int x, y;
    // member functions live in .text too, not in the object
    int sum() const { return x + y; }
};

int main() {
    int (*f)(int) = &twice;             // f holds an address inside .text
    std::cout << f(21) << " " << sizeof(Point) << "\n";
}
```
```output
42 8
```

`sizeof(Point)` is 8, exactly two `int`s. Add ten more member functions and the object is still 8 bytes, because there is only one shared copy of their code in `.text`.

### Under the hood

The machine code is stored in the executable file, and the operating system maps that part into memory. Run the same program ten times and the ten processes still share **one** copy of the code in RAM.

The region is not writable, which protects against bugs and malware: outside data cannot modify the program's instructions. In turn, writable regions cannot be executed.

### Common mistakes

**Thinking that member functions make objects bigger.** They do not. Only data lives inside an object. The exception is that `virtual` functions add one 8 byte pointer per object, see [Virtual functions and vtables](#/en/l/virtual-vtable).

## 2. The constant region (.rodata)

### What it is

*Read-only data*: values that are known at compile time and never change. Mostly **strings in double quotes** and **global constants**. It can only be read.

### How to use it

The next three lines look almost the same, but they put the text "hi" in three different places:

```cpp run
#include <iostream>
#include <string>

int main() {
    const char* a = "hi";       // a is on the stack and points to "hi" in .rodata
    char b[] = "hi";            // a 3 char array on the stack, a copy
    std::string c = "hi";       // an object on the stack that holds its own copy

    b[0] = 'H';                 // fine: changes the copy
    c[0] = 'H';                 // fine
    // a[0] = 'H';  // does not compile, a points to const
    std::cout << a << " " << b << " " << c << " " << sizeof(b) << "\n";
}
```
```output
hi Hi Hi 3
```

`sizeof(b)` is 3 because a C++ string literal always has one extra terminating character, `\0`.

| Declaration in a function | The pointer or array | The characters | Can you change them? |
|---|---|---|---|
| `const char* s = "hi";` | `s` on the stack | `.rodata` | no |
| `char s[] = "hi";` | a 3 byte array on the stack | the stack (a copy) | yes |
| `std::string s = "hi";` | an object on the stack | inside the object if short, on the heap if long | yes |

### Under the hood

The operating system marks these memory pages as read only, and the **hardware** enforces it. A write makes the CPU raise an error and the operating system stops the program: a segmentation fault.

The compiler may merge equal strings, so writing `"hi"` twice can give the same address.

### Common mistakes

**Casting away `const` to modify a string literal.** `char* s = "hi";` has been invalid since C++11. If you force it with a cast and write `s[0] = 'H'`, that is UB, usually a segfault on Linux.

**Thinking every `const` is in `.rodata`.** It is not. A `const` variable in a function lives on the stack like any other. Small constants are written straight into the machine code and have no storage at all. Only global constants with a value known in advance go to `.rodata`.

## 3. The static data region (.data, .bss)

### What it is

This holds **global variables** and **`static` variables**, including `static` variables declared inside functions. They live for the whole program and can be read and written. The region has two parts:

- `.data`: variables with a **nonzero** initial value, such as `int port = 8080;`.
- `.bss`: variables that are 0 or have no initial value, such as `int counter;`.

### How to use it

```cpp run
#include <iostream>

int port = 8080;            // .data
int counter;                // .bss, 0 by itself
int table[1000];            // .bss, a thousand zeros

int next() {
    static int id = 100;    // .data, although written inside a function
    return ++id;
}

int main() {
    next();
    std::cout << port << " " << counter << " " << table[999] << " " << next() << "\n";
}
```
```output
8080 0 0 102
```

`counter` and `table` were never assigned and are still 0. That is guaranteed for static variables, and **not** for local ones.

### Under the hood

Why two parts? To keep the executable small. The values in `.data` must be stored in the file. `.bss` is all zeros, so the file only records one number: "this many bytes, please".

```diagram elf-bss
1. `.text`, `.rodata` and `.data` are mapped from the file. In the file, `.bss` is just a number.
2. At load time the kernel provides zero-filled pages for `.bss`. A 1 MB array of zeros does not make the file 1 MB bigger.
```

Global objects with a constructor are created **before** `main` runs and destroyed after `main` ends.

### When to use it

For shared constants, lookup tables, or an object that truly exists only once. Avoid global variables that can change: anybody can modify them, so it is hard to find out who did, and several threads sharing them need locks.

### Common mistakes

**Expecting local variables to be 0 too.** `int x;` in a function contains garbage. Reading it is UB.

**Relying on the initialization order between `.cpp` files.** Nobody promises that order. See [static, extern and linkage](#/en/l/static-linkage).

## 4. The heap

### What it is

Memory you **request while running**. You decide when to take it (`new`, `malloc`) and when to give it back (`delete`, `free`). Objects here belong to no function, so they can outlive the function that created them.

### How to use it

```cpp run
#include <iostream>
#include <memory>
#include <vector>

std::unique_ptr<int> make() {
    auto p = std::make_unique<int>(7);      // the 7 is on the heap
    return p;                               // p leaves, the 7 lives on
}

int main() {
    auto q = make();
    // v itself is on the stack, the million ints are on the heap
    std::vector<int> v(1'000'000);
    std::cout << *q << " " << v.size() << " " << sizeof(v) << "\n";
}                                           // both give their memory back here
```
```output
7 1000000 24
```

You must be able to tell these apart: the **pointer** and the **thing it points to** are two different pieces of memory in two different regions. With `int* p = new int(5);` in a function, `p` is on the stack and the 5 is on the heap. When the function ends, `p` is gone, while the 5 stays there and nobody knows its address any more: a memory leak.

### Under the hood

`new` calls a piece of the library called the **allocator**. It finds a free block that is large enough, records some bookkeeping, and asks the operating system for more when it runs out. That is why heap allocation costs tens to hundreds of times more than the stack, and why the time varies. The lesson [The heap, malloc and new](#/en/l/heap-new-malloc) goes into detail.

One surprise: `malloc` of 1 GB succeeds and RAM usage barely moves. The operating system has only **promised** those addresses. Real RAM is provided when you touch each page for the first time.

### When to use it

- The size is only known at run time.
- The object must outlive the function that creates it.
- It is too large for the stack.

In all three cases let `std::vector`, `std::string` or `std::unique_ptr` hold the memory instead of calling `new` and `delete` yourself.

### Common mistakes

**Forgetting to free, freeing twice, or using after freeing.** The three classics, see [Memory bugs and how to find them](#/en/l/memory-bugs).

**Expecting `new int` to be 0.** `new int` gives garbage, `new int()` gives 0.

## 5. The stack

### What it is

Memory for the **local variables** of running functions. It works like a stack of plates: calling a function puts a plate on top, returning takes that plate off. You never clean up yourself.

Every thread has its own stack. It is small and limited: usually 8 MB for the main thread on Linux and 1 MB on Windows.

### How to use it

Just declare variables in a function. When the function ends, the variables are gone, so **return values**, not addresses:

```cpp good run
#include <iostream>

int make() {
    int x = 5;
    return x;        // copies the 5 out
}

int main() {
    std::cout << make() << "\n";
}
```
```output
5
```

### Under the hood

Allocating on the stack is just **one subtraction from a register**. The CPU has a register `rsp` that always points to the top of the stack. A function that needs 32 bytes for its locals begins with:

```asm
sub  rsp, 32     ; take room: move the top of the stack down by 32 bytes
...
add  rsp, 32     ; give it back: move up again
ret
```

One instruction to take, one to give back, nothing to search for. In addition, the top of the stack is used constantly, so it is almost always in the CPU cache. Those are the two reasons the stack is faster than the heap.

### When to use it

By default. If it is small, short lived and has a known size, keep it on the stack.

### Common mistakes

**Returning the address of a local variable.** Once the function ends, that place is no longer yours. The 5 may still be there, or another function may have overwritten it, so the bug comes and goes:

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

**Arrays that are too large.** `int a[10'000'000];` in a function needs about 40 MB, far beyond the 8 MB limit, so the program crashes as soon as it touches it. At the end of the stack there is a forbidden page (the guard page), and touching it is a segfault. Use `std::vector<int> a(10'000'000);` instead.

## 6. Putting it together

**Name the region of each thing.** Read the code, guess the region of each variable, then run it and look at the addresses. `text`, `rodata`, `data` and `bss` are close together, `stack` is far away:

```cpp run varies
#include <cstdio>

int g_init = 42;               // .data
int g_zero;                    // .bss
const int g_const = 7;         // .rodata

int main() {
    static int s = 1;          // .data, although declared in a function
    int local = 2;             // stack
    int* p = new int(3);       // p on the stack, the 3 on the heap
    const char* str = "hi";    // str on the stack, "hi" in .rodata

    std::printf("text    %p\n", (void*)&main);
    std::printf("rodata  %p  %p\n", (void*)&g_const, (void*)str);
    std::printf("data    %p  %p\n", (void*)&g_init, (void*)&s);
    std::printf("bss     %p\n", (void*)&g_zero);
    std::printf("heap    %p\n", (void*)p);
    std::printf("stack   %p  %p\n", (void*)&local, (void*)&p);
    delete p;
}
```

**All the regions in one table:**

| Region | Holds | Lives | Permissions |
|---|---|---|---|
| `.text` | the machine code of functions | the whole program | read, execute |
| `.rodata` | string literals, global constants | the whole program | read |
| `.data` | static variables with a nonzero initial value | the whole program | read, write |
| `.bss` | static variables that are 0 | the whole program | read, write |
| heap | whatever `new` and `malloc` hand out | until `delete`, `free` | read, write |
| mmap area (between heap and stack) | shared libraries, large `malloc` blocks, stacks of extra threads | until it is unmapped | depends on the block |
| stack | local variables, return addresses | until the function or block ends | read, write |

**The three writable regions in more detail:**

| | Stack | Heap | Static data |
|---|---|---|---|
| Who frees it | automatic | you, or a smart pointer | the operating system, when the program ends |
| Allocation speed | one subtraction | slower, varies | no cost at run time |
| Size | small, limited | large | fixed at link time |
| Without initialization | garbage | `new int` is garbage | 0 |
| Between threads | one stack per thread | shared | shared |
| Typical bugs | stack overflow, dangling address | leaks, double free, fragmentation | races, initialization order |

**What happens when you run `./app`?**

1. The operating system creates a new address space and maps the parts of the file into it. The data has not all been read into RAM yet.
2. When the CPU touches a page that is not in RAM, a **page fault** occurs, the operating system loads the page and the program continues. See [Virtual memory](#/en/l/virtual-memory).
3. Startup code runs the constructors of the global variables.
4. `main` begins, with the first frame on the stack.

**Which region should you choose?** Small and short lived goes on the stack. Large, long lived or of unknown size goes into a container or a smart pointer, and the data ends up on the heap. Use static variables only when you truly need exactly one copy.

## 7. Interview questions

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

## 8. Before you walk into the interview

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
