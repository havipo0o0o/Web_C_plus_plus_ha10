# Stack frames and function calls
@hook For every function call the CPU sets aside a small area on the stack, and drops it when the function returns. Understand this and you understand why local variables are fast, and why returning their address is a bug.

## 1. Definition and how it works

- **Stack**: memory that works last in, first out. Every thread has its own stack.
- **Stack frame**: the part of the stack that belongs to **one function call**. It holds the return address, local variables, saved registers and any arguments that do not fit in registers.
- **Stack pointer** (`rsp` on x86-64): the register that points to the top of the stack.

On x86, ARM and most common machines, the stack grows toward **lower addresses**.

```diagram stack-frame
1. `main` is running. `rsp` points to the top of its frame.
2. The `call` instruction pushes the **return address** and jumps to `square`.
3. `square` lowers `rsp` to make room for its locals. Allocation is just one subtraction.
4. The `int` result goes into the `eax` register.
5. `ret` pops the return address and `rsp` goes back. Nothing is erased; that memory is simply no longer yours.
```

### Under the hood: where arguments go

On x86-64 Linux (the System V ABI):

- The first 6 integer or pointer arguments: `rdi, rsi, rdx, rcx, r8, r9`.
- The first 8 floating-point arguments: `xmm0`–`xmm7`.
- The rest go on the stack. The result comes back in `rax` or `xmm0`.
- Structs larger than 16 bytes are passed on the stack; to return one, the caller provides the address of the space for it.

Windows x64 uses a different convention: the first 4 arguments go in `rcx, rdx, r8, r9`.

```cpp run asm
#include <iostream>

int square(int x) {
    int tmp = x * x;
    return tmp;
}

int main() {
    int r = square(2);
    std::cout << r << "\n";
}
```
```output
4
```

Press **View assembly** on the optimized build and you will see that `square` never touches the stack: `tmp` lives entirely in a register. A frame is something the compiler creates **when it needs one**.

### Under the hood: returning a large object without copying

```cpp run
#include <iostream>

struct Big {
    int data[100];
    Big() { std::cout << "construct\n"; }
    Big(const Big&) { std::cout << "copy\n"; }
};

Big make() { return Big(); }      // C++17: no copy, guaranteed

int main() { Big b = make(); (void)b; }
```
```output
construct
```

The caller hands the address of `b` to `make`, and `make` builds the object right there. This is **RVO** (return value optimization). For a named variable (`Big x; return x;`) the compiler may do the same, called NRVO, but it does not have to.

## 2. Usage and pitfalls

Keep variables on the stack by default. Use the heap only when the object must outlive the function, its size is not known in advance, or it is too large.

### Mistake 1: returning the address of a local variable

```cpp bad run asan expect=null
#include <iostream>

int* broken() {
    int x = 42;
    return &x;          // x dies when the function returns
}

int main() { std::cout << *broken() << "\n"; }
```

GCC spots this while compiling and returns a null pointer instead, so here the program reports a null pointer read. Another compiler may return the old address and still print 42 because the old bytes have not been overwritten yet. Both are UB. Return by value instead.

### Mistake 2: stack overflow

```cpp bad run asan expect=stack-overflow
int deep(int n) {
    volatile char buf[1024];
    buf[0] = static_cast<char>(n);
    return deep(n + 1) + buf[0];     // no base case
}

int main() { return deep(0); }
```

A stack is usually only a few megabytes: by default 8 MB for the main thread on Linux and 1 MB on Windows. The two main causes are recursion that goes too deep and huge local arrays such as `double m[2000][2000]` (32 MB).

### Mistake 3: relying on argument evaluation order

`f(i++, i++)` has no defined order. Since C++17 the two increments do not interleave, but the order is still up to the compiler. Write them on separate lines.

### Mistake 4: keeping a reference to a local variable

Returning a `const T&` to a local, or running a `[&]` lambda after its function has ended, is the same bug as mistake 1.

## 3. Comparison

| | Stack | Heap |
|---|---|---|
| Allocate | subtract from a register | find a free block, may need a lock |
| Free | automatic at the end of the scope | `delete` or a smart pointer |
| Size | known at compile time, a few MB | at run time, up to what RAM allows |
| Cache | almost always hot | depends on where it was allocated |
| Shared between threads | one stack per thread | shared |
| Typical bugs | stack overflow, dangling | leak, double free, fragmentation |

| Passing style | In the callee's frame | Use it when |
|---|---|---|
| by value | a copy | small types, or you need your own copy |
| `const T&` | usually an address | large object, read-only |
| `T&` | usually an address | you must modify the argument |
| `T*` | an address, may be null | the argument is optional |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
