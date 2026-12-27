# Stack frames and function calls
@hook Every function call gets a small area on the stack, which is dropped when the function returns. Understand this and you understand why local variables are fast, and why returning their address is a bug.

## Overview

When `main` calls `area`, and `area` calls `square`, the machine has to remember several things at once: each function has its own variables, and when `square` is done, execution must go back to the **exact spot** in `area`.

The solution is neat: each call gets its own piece of memory, piled on top of the previous one. The function called last finishes first, so the top piece is always the first to go. That is the **stack**.

```diagram frames-lifo
1. The program starts. The stack holds only the frame of `main`.
2. `main` calls `area`. A new frame is placed right below. `main` is paused, but its variables are untouched.
3. `area` calls `square`. There are three frames now, and only the function at the top of the stack is running.
4. `square` returns. Its frame is dropped and `area` continues exactly where it stopped.
```

New frames are drawn **below** because on x86, ARM and almost every common machine the stack grows toward lower addresses.

```map
The stack frame :: What the memory of one call contains.
The function call :: What the CPU does step by step to go and to come back.
Passing arguments :: Whether arguments travel in registers or on the stack.
Return values and RVO :: Returning a large object without copying it.
Stack overflow :: When the pile gets too high.
```

## 1. The stack frame

### What it is

A **stack frame** is the part of the stack that belongs to **one function call**. It contains:

- The **return address**: which instruction to jump to when the function is done.
- **Local variables** that the compiler could not keep in registers.
- **Saved registers**: if the called function wants to use a register that belongs to its caller, it must save the old value and restore it.
- **Arguments** that did not fit in registers.

A **register** is one of a few dozen storage cells inside the CPU itself, the fastest memory there is. On x86-64 the register `rsp` (stack pointer) always points to the top of the stack.

Note the word "call": a recursive function that calls itself 5 times has 5 frames, each with its own set of variables.

### How to use it

```cpp run
#include <iostream>

void countdown(int n) {             // each call has its own n
    if (n == 0) return;
    countdown(n - 1);
    std::cout << n << " ";  // this call's n is untouched by the inner call
}

int main() {
    countdown(3);
    std::cout << "\n";
}
```
```output
1 2 3
```

Why does it print `1 2 3` and not `3 2 1`? The call with `n = 3` stops and waits for `n = 2`, which waits for `n = 1`. The innermost call finishes first, so it prints first. Three variables `n` exist at the same time, in three different frames.

### Under the hood

A frame does not have to exist. The compiler creates one only **when needed**: a small function with few variables fits entirely in registers and never touches the stack. An inlined function has no call at all, so it has no frame either.

### Common mistakes

**Keeping a pointer or reference to a local variable after the function ends.** The frame has been given back, and the next function called will overwrite it. Returning an `int&` to a local, or running a `[&]` lambda after the function is done, is the same bug:

```cpp bad run asan expect=null
#include <iostream>

int* broken() {
    int x = 42;
    return &x;          // x dies when the function returns
}

int main() { std::cout << *broken() << "\n"; }
```

Here GCC spots the bug and makes the function return a null pointer, so the program reports a null pointer read. Another compiler may return the old address and still print 42 because nobody has overwritten it yet. Both are UB. The fix: return the value.

## 2. The function call

### What it is

Calling a function means jumping somewhere else in the code, doing some work and coming back to the same spot with a result. Two machine instructions do the main part: `call` to go and `ret` to come back.

### Under the hood

```diagram stack-frame
1. `main` is running. `rsp` points to the top of its frame.
2. The `call` instruction pushes the **return address** and jumps to `square`.
3. `square` lowers `rsp` to make room for its locals. Allocation is just one subtraction.
4. The `int` result goes into the `eax` register.
5. `ret` pops the return address and `rsp` goes back. Nothing is erased; that memory is simply no longer yours.
```

Step 5 holds the point people forget: the old data **is still there** until somebody overwrites it. That is why using the address of a local variable sometimes looks like it works.

A call costs a few nanoseconds: some `mov`s, a `call` and a `ret`. The larger loss is that the compiler cannot optimize across the call. So small functions are usually **inlined**: their body is copied to the call site.

```cpp run asm
#include <iostream>

int square(int x) {
    int tmp = x * x;        // tmp usually stays in a register
    return tmp;             // the result travels in eax
}

int main() {
    int r = square(2);
    std::cout << r << "\n";
}
```
```output
4
```

Press **View assembly**: `square` is one multiplication and a `ret`. In `main` you may not find any `call square`, because the compiler has already computed 4.

**Where does a backtrace come from?** A debugger can print "main called area, area called square" because it walks the pile of frames backwards: it reads the return address of the top frame, finds which function contains that address, and repeats with the next frame. Release builds often miss some functions because they were inlined, or because the file has no debug information (`-g`).

### When to use it

Split code into functions for readability and do not worry about the cost of calls. It only matters when a profiler shows a tiny function being called hundreds of millions of times without being inlined, for example through a function pointer or a virtual function.

### Common mistakes

**Relying on the order in which arguments are evaluated.** For `f(a(), b())` the standard does not say whether `a` or `b` runs first. `f(i++, i++)` gives a result that depends on the compiler. Use separate lines when the order matters.

## 3. Passing arguments

### What it is

The caller and the called function must agree: where arguments go, where the result is found, who has to preserve which register. This set of rules is the **calling convention**. It is why two files compiled separately, even by two different compilers, can call each other.

### How to use it

The part you control is the **parameter type**:

| Parameter | The function receives | Use it when |
|---|---|---|
| `T` | a copy | small types (`int`, pointers), or you need your own copy |
| `const T&` | the address of the original, read only | large objects you only read |
| `T&` | the address of the original, writable | the function must modify the argument |
| `T*` | an address, possibly null | the argument may be absent |

```cpp run
#include <iostream>
#include <string>

void byValue(std::string s)      { s += "!"; }      // changes the copy only
void byRef(std::string& s)       { s += "!"; }      // changes the original
std::size_t read(const std::string& s) { return s.size(); }  // read only, no copy

int main() {
    std::string s = "hi";
    byValue(s);
    std::cout << s << " ";
    byRef(s);
    std::cout << s << " " << read(s) << "\n";
}
```
```output
hi hi! 3
```

### Under the hood

On Linux and macOS x86-64 (the System V convention):

- The first six integer or pointer arguments travel in `rdi, rsi, rdx, rcx, r8, r9`.
- The first eight floating point arguments travel in `xmm0` to `xmm7`.
- The rest go on the stack. The result comes back in `rax` or `xmm0`.

Windows x64 uses a different convention: the first four arguments in `rcx, rdx, r8, r9`. The convention is part of the ABI, so a library built for one system cannot be called from the other.

Passing a struct larger than 16 bytes by value means copying the whole struct onto the stack. That is why large objects should be passed as `const T&`: only an 8 byte address travels in a register.

### Common mistakes

**Passing a large object by value without noticing.** `void f(std::vector<int> v)` copies the whole array, including a heap allocation. Add `const` and `&` and you are done.

**Passing `const int&` for small types.** Not wrong, but the function must go through an address to read it, which can be slower than passing the value.

## 4. Return values and RVO

### What it is

A small result comes back in a register. What about a large object, does it have to be copied out? No. The compiler uses **RVO** (return value optimization): it creates the object **directly in the caller's place**, so there is nothing to copy.

### How to use it

Simply return by value. Do not use pointers or output parameters to "avoid the copy":

```cpp run
#include <iostream>

struct Big {
    int data[100];
    Big() { std::cout << "construct\n"; }
    Big(const Big&) { std::cout << "copy\n"; }
};

Big make() { return Big(); }      // C++17: guaranteed, no copy

int main() { Big b = make(); (void)b; }
```
```output
construct
```

There is a single `construct` line and no `copy`.

### Under the hood

```diagram rvo-slot
1. `main` already has room for `b` in its frame.
2. When it calls `make`, `main` also passes the **address of `b`** as a hidden argument.
3. `make` runs the constructor right at that address. `b` is finished without any object in between.
```

There are two cases, and interviewers like to ask about the difference:

| | Example | Is "no copy" guaranteed? |
|---|---|---|
| RVO | `return Big();` | yes, since C++17 |
| NRVO (a named variable) | `Big x; ... return x;` | no, but compilers usually do it |

When NRVO is not possible, for example when two branches return two different variables, the compiler moves, and only copies if there is no move.

### Common mistakes

**Writing `return std::move(x);`.** It looks faster but is slower: it prevents NRVO and forces a move. Just write `return x;`. See [Move semantics](#/en/l/move-semantics).

**Returning `const Big`.** `const` on a type returned by value prevents moving and protects nothing.

## 5. Stack overflow

### What it is

The stack has a fixed size, usually 8 MB for the main thread on Linux and 1 MB on Windows. Using more than that is a **stack overflow**, and the program is stopped at once.

### Under the hood

At the end of the stack there is a memory page that nobody may touch, the **guard page**. When a new frame reaches into it, the CPU raises an error and the operating system sends a segmentation fault. That is why you usually just see "Segmentation fault" on the screen, and not "stack overflow".

### Common mistakes

There are two main causes.

**Recursion that is too deep or has no base case:**

```cpp bad run asan expect=stack-overflow
int deep(int n) {
    volatile char buf[1024];
    buf[0] = static_cast<char>(n);
    return deep(n + 1) + buf[0];     // there is no base case
}

int main() { return deep(0); }
```

Each frame here takes a little over 1 KB, so about eight thousand nested calls use up 8 MB. Fixes: add a base case, use a loop, or keep your own `std::vector` as a stack instead of recursing.

**Local arrays that are too large.** `double m[2000][2000];` needs 32 MB. Move the data to the heap with `std::vector`.

**Raising the stack limit to make it go away.** `ulimit -s` hides the bug on your machine while other machines still crash. Fix the cause first.

## 6. Putting it together

**Follow one call from start to end.** For `int r = square(2);`:

1. `main` puts 2 into `edi` (**passing arguments**).
2. `call` saves the return address and jumps (**the function call**).
3. `square` takes room for its locals if registers are not enough (**the stack frame**).
4. The result goes into `eax`, and `ret` goes back (**return values**).
5. `main` copies `eax` into `r`.

When the result is a large object, step 1 also carries the address of the destination, and step 4 has nothing to copy (**RVO**).

**Stack and heap:**

| | Stack | Heap |
|---|---|---|
| Allocation | subtract from a register | find a free block, maybe take a lock |
| Freeing | automatic, when the function ends | `delete` or a smart pointer |
| Size | known at compile time, a few MB | at run time, as much as RAM allows |
| Cache | almost always hot | depends on where it was allocated |
| Between threads | one stack per thread | shared |
| Typical bugs | overflow, dangling addresses | leaks, double free, fragmentation |

**Recursion or a loop?** To add up 1 to n, the recursive version needs O(n) stack memory and the loop needs O(1):

```cpp run
#include <iostream>

// n frames piled up
long long sumRec(int n) { return n == 0 ? 0 : n + sumRec(n - 1); }

long long sumLoop(int n) {
    long long s = 0;
    for (int i = 1; i <= n; ++i) s += i;  // a single frame
    return s;
}

int main() {
    std::cout << sumRec(1000) << " " << sumLoop(1000) << "\n";
}
```
```output
500500 500500
```

Recursion suits tree shaped data, where the depth is small. For long, list shaped data use a loop.

**Does the compiler turn recursion into a loop by itself?** Sometimes. If the recursive call is the **very last thing** a function does (a *tail call*), the current frame is no longer needed, so with `-O2` the compiler usually reuses it and the function runs like a loop. But the C++ standard does not promise this, a `-O0` build does not do it, and a single local variable with a destructor is enough for the call not to be last any more. So do not write a function that only survives thanks to the optimizer: write the loop yourself.

**Rules to remember:** small variables on the stack, large objects passed as `const T&`, always return by value, and never let the address of a local variable outlive its function.

## 7. Interview questions

### [sf-stack-heap] [fresher] What is the difference between the stack and the heap?
@short
The stack is allocated automatically on function entry and released on exit. It is very fast but small, usually a few megabytes. The heap is memory you request and release yourself. It is larger and more flexible, but slower to allocate, and it can leak. Local variables are on the stack; objects created with new are on the heap.
@detail
Why the stack is fast: allocation just subtracts from `rsp`, and the top of the stack is almost always in the cache.

Why the heap is slower: the allocator has to find a suitable block, and may need to take a lock or ask the operating system for more memory.
@follow Where does `std::vector<int> v` declared in a function live? :: The object `v` (three pointers) is on the stack, and its elements are on the heap.
@trap Saying "the stack is faster because it is a different kind of RAM". Both are ordinary RAM.
@key
- stack automatic, heap manual
- stack small and fast, heap large and slower
- the typical bugs of each

### [sf-call] [fresher] What happens when a function is called?
@short
The arguments go into registers or onto the stack, the return address is pushed, and the CPU jumps to the function. The function makes room for its locals by lowering the stack pointer. When it finishes, the result is in a register, the stack pointer goes back, and the CPU jumps to the return address.
@detail
The function must also preserve certain registers (callee-saved, such as `rbx`, `rbp` and `r12`–`r15` on Linux). To use them it has to save them on the stack first.

If the function is inlined, none of these steps happen.
@follow What if the return address is overwritten? :: The CPU jumps somewhere else on `ret`. This is the classic buffer overflow attack. Compilers defend with stack canaries, and operating systems by forbidding code execution on the stack.
@trap Only saying "it jumps to the function" and forgetting the return address.
@key
- arguments in registers or on the stack
- return address on the stack
- room for local variables
- result in a register

### [sf-overflow] [junior] When does a stack overflow happen, and how do you fix it?
@short
When you use more than the stack you were given, usually from recursion that never stops or goes too deep, or from very large local arrays. The program hits the guard area below the stack and gets a segmentation fault. I fix it by checking the base case, turning the recursion into a loop, or moving the large array into a vector.
@detail
Raising the limit with `ulimit -s` or a linker option is only a stopgap. With larger data the bug comes back.

In a debugger the clearest sign is a backtrace that repeats the same function thousands of times.
@follow Can you catch a stack overflow with try/catch? :: No. It is not a C++ exception but a signal from the operating system, and at that point there is no stack left for normal handling.
@trap Saying "a stack overflow means you ran out of RAM".
@key
- deep recursion or large local arrays
- the stack is only a few megabytes
- switch to a loop or the heap

### [sf-return-local] [junior] Why must you not return a pointer or reference to a local variable?
@short
Because the variable's lifetime ends when the function returns, and its frame will be reused by the next call. Reading through that pointer is undefined behavior: sometimes you still see the old value, which makes it hard to notice. The right way is to return by value, since the compiler removes most of the copies anyway.
@detail
A valid exception: a local `static` variable lives for the whole program, so returning a reference to it is fine.

`-Wall` warns about the direct case (`-Wreturn-local-addr`), but it easily misses an address that passes through another function.
@follow Is returning a std::vector by value slow? :: No. RVO builds the object directly in the caller's space. Even when it does not apply, the vector is moved, which just transfers a few pointers.
@trap Saying "it worked when I ran it, so it is fine".
@key
- the local's lifetime ends on return
- the frame gets reused
- it is UB even if it looks right
- return by value

### [sf-rvo] [middle] What is RVO, and when is it guaranteed?
@short
It is when a function builds its result directly in the caller's memory, so there is no copy and no move. Since C++17, returning a temporary, such as return Big(), is guaranteed to work this way. Returning a named variable is called NRVO: the compiler may do it but does not have to, and otherwise it moves.
@detail
What blocks NRVO: `return std::move(x);`, or branches that return different variables.

Under the hood: the caller passes a hidden pointer to the space for the result, and the function constructs the object there.
@follow Can you return a class that is neither copyable nor movable? :: Since C++17, yes, if you `return` a temporary, because no copy or move takes place. With a named variable it does not compile.
@trap Writing `return std::move(local);` as an "optimization".
@key
- built directly in the caller's space
- C++17 guarantees it for temporaries
- NRVO is optional, the fallback is a move

### [sf-convention] [middle] What is a calling convention, and why does it matter?
@short
It is the agreement between a caller and a callee: which registers hold the arguments, who cleans up the stack, which registers must be preserved, and where the result goes. Both sides must follow the same one, or code from different compilers or languages cannot work together. It is part of the ABI.
@detail
x86-64 Linux passes the first 6 integer arguments in registers; Windows x64 passes 4 and always reserves 32 bytes of stack space for the callee.

In practice: functions with few parameters are cheaper, and on Linux a small struct of up to 16 bytes travels in registers, so passing it by value is good.
@follow How is the this pointer passed? :: As the first argument, in `rdi` on Linux and `rcx` on Windows.
@trap Saying "arguments are always pushed on the stack from right to left". That is an old 32-bit convention.
@key
- rules for arguments, results and registers
- part of the ABI
- x86-64 uses registers first

### [sf-inline] [senior] What does a function call cost, and when should you care?
@short
The call and return themselves are cheap, a few cycles, and the CPU predicts the return address almost perfectly. The bigger cost is that the compiler cannot see through the call, so it loses optimizations such as vectorization. I care about it in hot loops that call tiny functions through pointers or virtual calls.
@detail
The compiler inlines small functions by itself when it can see the definition. To make that work across files, put them in a header or turn on link-time optimization (`-flto`).

Too much inlining makes the code larger and can hurt the instruction cache.
@follow How do you tell whether a function was inlined? :: Look at the assembly, or run `perf` and see whether the function still shows up. Compilers also have optimization reports, such as `-fopt-info-inline`.
@trap Recommending macros instead of every small function.
@key
- call/ret are cheap, a few cycles
- losing optimization across calls is the real cost
- automatic inlining, LTO
- measure before deciding

### [sf-debug] [senior] Where does a debugger get its backtrace, and why is it often incomplete in release builds?
@short
The debugger walks back frame by frame using the saved return addresses, following the rbp chain or the unwind tables the compiler generates. Release builds usually drop the frame pointer, inline functions and strip debug info, so functions are missing or you only see addresses. If the stack was overwritten, the backtrace is meaningless.
@detail
To read core dumps from customers: build releases with `-g`, split the symbols into a separate file (`objcopy --only-keep-debug`) and keep them for each version.

`-fno-omit-frame-pointer` costs very little and lets profilers capture stacks faster and more reliably.
@follow What do you suspect when a backtrace is all "??"? :: Missing symbols, a library version mismatch, or an overwritten stack. The last one is common after a local array overflow.
@trap Saying "a backtrace is the history of functions that were called". It contains only the functions that have **not returned yet**.
@key
- walks back through return addresses
- frame pointer or unwind tables
- release builds lose frames to inlining and stripping
- keep the symbols for each build

## 8. Before you walk into the interview

**Five things to remember**

1. A frame holds the return address and locals of one call.
2. Allocating on the stack is just a subtraction.
3. Returning the address of a local is UB; returning by value is cheap thanks to RVO.
4. A stack is only a few megabytes, and each thread has its own.
5. On x86-64 the first arguments travel in registers.

**Useful phrases**

| Term | How to use it |
|---|---|
| stack frame | Each call gets its own stack frame. |
| return address | The call instruction pushes the return address. |
| local variable | Local variables live on the stack. |
| stack overflow | Deep recursion can cause a stack overflow. |
| calling convention | The calling convention decides where arguments go. |

**Further reading:** [Copy elision](https://en.cppreference.com/w/cpp/language/copy_elision) · [Compiler Explorer](https://godbolt.org) · [x86 calling conventions (Wikipedia)](https://en.wikipedia.org/wiki/X86_calling_conventions)
