# The heap, malloc and new
@hook `new` does more than ask for memory: it gets memory and then runs a constructor. Knowing what the allocator does behind it lets you explain why allocation is slow, why RAM usage does not drop after `free`, and why mixing `new` with `free` is a bug.

## 1. Definition and how it works

- **Heap** (the C++ standard says *free store*): memory for objects whose lifetime you decide.
- `malloc(n)`: asks for `n` raw bytes and returns a `void*`. It initializes nothing, and returns `nullptr` on failure.
- `new T(args)`: calls `operator new` to get memory, then runs `T`'s constructor. It throws `std::bad_alloc` on failure.
- `delete p`: runs the destructor, then calls `operator delete` to give the memory back.

```cpp run
#include <cstdlib>
#include <iostream>
#include <new>

struct Noisy {
    int id;
    Noisy(int i) : id(i) { std::cout << "ctor " << id << "\n"; }
    ~Noisy() { std::cout << "dtor " << id << "\n"; }
};

int main() {
    Noisy* a = new Noisy(1);                  // allocate + construct
    delete a;                                 // destroy + free

    void* raw = std::malloc(sizeof(Noisy));   // just bytes, no object yet
    Noisy* b = new (raw) Noisy(2);            // constructor only
    b->~Noisy();                              // destroy it yourself
    std::free(raw);
}
```
```output
ctor 1
dtor 1
ctor 2
dtor 2
```

### Under the hood: how the allocator manages blocks

`malloc` is library code that runs in user space. It keeps lists of free blocks and calls the operating system only when it runs out.

```diagram heap-blocks
1. The allocator has one large region that it got from the operating system.
2. Three calls to `malloc(32)`. Each block also has a small **header**, which is how `free(p)` knows the size without you passing it.
3. `free(B)`. Block B goes onto the **free list**. The RAM has not gone back to the operating system.
4. A request for 48 bytes. There is plenty of free space in total, but B's hole is only 32, so D goes somewhere else. This is **external fragmentation**.
5. `free(C)`. Two neighboring free blocks are **merged**, and can now serve a 64-byte request.
```

On glibc:

- Small blocks are kept in a per-thread cache (tcache), so getting one back is very fast and needs no lock.
- When there is no room, it asks for more with `brk` (extend the heap) or `mmap` (a separate region, by default for blocks from about 128 KB).
- `mmap` memory goes back to the operating system as soon as you call `free`. Small blocks are usually kept for reuse.

```cpp run varies
#include <cstdlib>
#include <iostream>
#include <malloc.h>

int main() {
    for (size_t n : {1, 24, 25, 100}) {
        void* p = std::malloc(n);
        std::cout << n << " -> " << malloc_usable_size(p) << "\n";   // glibc only
        std::free(p);
    }
}
```
```output
1 -> 24
24 -> 24
25 -> 40
100 -> 104
```

Asking for 1 byte really costs at least 32 (24 usable plus 8 for the header). That is **internal fragmentation**, and it is why lots of tiny blocks waste so much memory.

## 2. Usage and pitfalls

In modern C++ you hardly ever need to write `new` or `delete`:

- Many elements: `std::vector`.
- One object with a single owner: `std::make_unique<T>()`.
- Several owners: `std::make_shared<T>()`.

`malloc` is still used with C libraries, or when writing your own allocator.

### Mistake 1: mixing the pairs

```cpp bad run asan expect=AddressSanitizer
#include <string>

int main() {
    std::string* a = new std::string[3];
    delete a;                       // should be delete[] a
}
```

| Created with | Destroyed with |
|---|---|
| `new T` | `delete` |
| `new T[n]` | `delete[]` |
| `malloc`, `calloc`, `realloc` | `free` |
| placement new | call `p->~T()`, release the memory separately |

A mismatch is UB. `new[]` usually stores the element count just before the array so that `delete[]` knows how many destructors to run; plain `delete` does not look for it.

### Mistake 2: `realloc` or `memcpy` on C++ objects

`realloc` copies raw bytes and runs no constructors. With `std::string`, or a class holding a pointer into itself, the object ends up broken.

### Mistake 3: losing the pointer when `realloc` fails

`p = realloc(p, n)`: if it returns `nullptr` the old block still exists, but you have lost its address, so it leaks. Assign to a temporary first.

### Mistake 4: forgetting that `new int` is uninitialized

`new int` gives garbage, `new int()` gives 0. The same goes for `new int[n]` and `new int[n]()`.

## 3. Comparison

| | `malloc` / `free` | `new` / `delete` |
|---|---|---|
| What it is | library functions | language operators |
| Constructor, destructor | not called | called |
| Returns | `void*`, needs a cast | `T*`, the right type |
| Size | you compute it | the compiler computes it |
| Out of memory | returns `nullptr` | throws `std::bad_alloc` |
| Resizing | `realloc` | none |
| Customizing | replace the whole allocator | overload `operator new` |

| | `malloc` | `calloc` | `realloc` |
|---|---|---|---|
| Arguments | byte count | element count, size | old pointer, new size |
| Initial value | garbage | all zero | old part kept, new part garbage |
| Note | | checks the multiplication for overflow | may move the block |

## 4. Interview questions

### [hp-new-malloc] [fresher] What is the difference between new and malloc?
@short
malloc is a library function. It only gets raw bytes, returns a void pointer, and returns null on failure. new is a C++ operator. It gets memory and then runs the constructor, returns the right type, and throws bad_alloc on failure. In the same way, delete runs the destructor and free does not. You must not mix the two pairs.
@detail
`new` is usually implemented on top of `malloc`, so they are about equally fast; `new` just adds the constructor.

If you want `new` to return null instead of throwing, use `new (std::nothrow) T`.
@follow What if you malloc space for a std::string and assign to it? :: Undefined behavior. There is no string object there because no constructor has run, so the assignment reads garbage pointers inside it.
@trap Only saying "new is C++ and malloc is C".
@key
- new calls the constructor
- typed pointer versus void*
- bad_alloc versus nullptr
- never mix delete and free

### [hp-delete-array] [fresher] What is the difference between delete and delete[]?
@short
delete is for a single object; delete[] is for an array created with new[]. delete[] runs the destructor of every element and then releases the memory. Using the wrong one is undefined behavior, even for an array of int. In practice I use a vector so I do not have to think about it.
@detail
For a class with a destructor, the compiler usually stores the element count just before the array. `delete[]` reads it and steps back to the real start of the block. Plain `delete` hands the allocator the wrong address.
@follow An int array has no destructors, so is plain delete fine? :: It is still UB according to the standard. You often see no symptom, but ASan reports it and nothing is guaranteed.
@trap Saying "delete only removes the first element and the rest leak". The real result can be a corrupted heap.
@key
- new with delete, new[] with delete[]
- delete[] runs every destructor
- a mismatch is UB
- prefer vector

### [hp-free-size] [junior] How does free(p) know how big the block is?
@short
The allocator keeps that information itself. In glibc each block has a small header just before the address you got, with its size and state. free steps back and reads it. That is why writing past the end of the neighboring block corrupts the header, and the program may crash in a completely unrelated free.
@detail
Other allocators do it differently: jemalloc and tcmalloc split pages by size class, so they find the size from the page address with no header per block.
@follow Why are heap overflows hard to find? :: Because the crash happens far from the bad write. AddressSanitizer puts forbidden zones around every block, so it reports the write itself.
@trap Saying "free scans until it finds a terminator".
@key
- the allocator stores the size
- header just before the block (glibc)
- an overflow corrupts the header

### [hp-free-os] [junior] Does free give the RAM back to the operating system?
@short
Usually not right away. The allocator keeps small blocks for later requests, so the memory you see in top does not go down. Large blocks that came from mmap are returned immediately. So memory that does not drop after free is not necessarily a leak.
@detail
To tell them apart, repeat the same work many times. A leak keeps growing; an allocator holding on to memory grows and then levels off.

glibc's `malloc_trim(0)` asks it to give free space back.
@follow Why doesn't the allocator return it at once? :: Because calling the operating system is expensive, and the next allocation would have to ask again and then take page faults on the new pages.
@trap Concluding that there is a leak just because RSS did not drop.
@key
- small blocks are kept for reuse
- large blocks use mmap and go back at once
- RAM not dropping is not proof of a leak

### [hp-fragment] [middle] What is memory fragmentation, and how do you reduce it?
@short
External fragmentation is when there is enough free memory in total, but it is split into small holes and none fits the request. Internal fragmentation is waste inside a block, from size rounding and headers. I reduce it by allocating less often, reserving up front, using pools for objects of the same size, and not mixing long-lived with short-lived objects.
@detail
Services that run for months are the most exposed, because they mix many sizes and lifetimes.

This is also why embedded systems often forbid dynamic allocation after startup.
@follow How do modern allocators fight fragmentation? :: They split requests into size classes, each with its own region, and merge neighboring free blocks.
@trap Giving the definition but no way to reduce it.
@key
- external and internal fragmentation
- pools, reserve, merging blocks
- separate by lifetime

### [hp-placement] [middle] What is placement new, and where is it used?
@short
It constructs an object in memory you already have and allocates nothing. The syntax is new, the address in parentheses, then the type. The memory must be large enough and correctly aligned, and you have to call the destructor yourself. vector, optional and memory pools use it to separate holding memory from creating objects.
@detail
That is how `vector::reserve(100)` has room for 100 elements without creating any.

Since C++20 there are `std::construct_at` and `std::destroy_at`, which read more clearly.
@follow What should you watch out for with a char array as the buffer? :: Alignment: write `alignas(T) unsigned char buf[sizeof(T)];`.
@trap Calling `delete` on a pointer from placement new.
@key
- constructs in existing memory
- call the destructor yourself
- large enough and aligned
- used by vector and pools

### [hp-cost] [senior] Why is heap allocation slow, and what do you do when it is a hot spot?
@short
It has to find a block, may fight over a lock between threads, sometimes calls the operating system, and scattered objects cause cache misses. First I measure with a profiler. Then I allocate less often: reserve, reuse buffers, return objects to a pool, or use an arena and release everything at once.
@detail
The tcache fast path costs only a few dozen cycles. The bigger costs are usually cache misses when you use the objects, and page faults on first touch.

`std::pmr::monotonic_buffer_resource` is an arena that ships with the standard library.
@follow What is the downside of an arena? :: You cannot free individual objects, so it only fits when everything dies together, for example per request or per frame.
@trap Writing a custom allocator before measuring.
@key
- finding a block, locks, system calls, cache misses
- measure first
- reserve, reuse, pool, arena

### [hp-oom] [senior] How should a program handle running out of memory?
@short
new throws bad_alloc, but on Linux that is rare for a 64-bit program, because the system lets you ask for more than the real RAM. When memory truly runs out, the OOM killer stops a process. So I focus on limiting input and queue sizes, and only catch bad_alloc where I request one large block based on user data.
@detail
Where you do catch it, reject that one request and keep serving. Do not log with code that itself needs to allocate.

On embedded systems, or with overcommit turned off, `bad_alloc` is real and needs a plan.
@follow Why can malloc of 100 GB succeed? :: Because the operating system only hands out virtual addresses. Real RAM is assigned when you touch each page.
@trap Saying "wrap every new in try/catch".
@key
- bad_alloc
- overcommit and the OOM killer
- limit the input
- catch only where you can handle it

## 5. Before you walk into the interview

**Five things to remember**

1. `new` = get memory + constructor; `delete` = destructor + release memory.
2. Do not mix the pairs: `delete`, `delete[]`, `free`.
3. `free` usually does not return RAM to the operating system right away.
4. Fragmentation: enough free space in total, but no single block large enough.
5. Modern code uses `vector` and smart pointers, not bare `new`.

**Useful phrases**

| Term | How to use it |
|---|---|
| allocate | new allocates memory and runs the constructor. |
| allocator | The allocator keeps freed blocks for reuse. |
| fragmentation | Mixed block sizes cause fragmentation. |
| placement new | Placement new constructs an object in existing memory. |
| undefined behavior | Mixing new and free is undefined behavior. |

**Further reading:** [new expression](https://en.cppreference.com/w/cpp/language/new) · [glibc malloc internals](https://sourceware.org/glibc/wiki/MallocInternals) · [C++ Core Guidelines: R.11](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#r11-avoid-calling-new-and-delete-explicitly)
