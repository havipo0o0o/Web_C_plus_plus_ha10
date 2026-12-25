# The heap, malloc and new
@hook `new` does more than request memory: it requests memory and then runs a constructor. Knowing what the allocator does behind the scenes explains why allocation is slow, why RAM does not drop after `free`, and why mixing `new` with `free` is a bug.

## Overview

A local variable disappears when its function ends, and its size must be known in advance. Often that is not enough: you read a file of unknown length, or create an object that another function will keep using. Then you must **request memory while running**, from the region called the **heap**.

One idea runs through the whole lesson. "Creating an object on the heap" is really **two different jobs**:

1. Request a block of **bytes** that is large enough.
2. **Build the object** in those bytes, which means running a constructor.

`malloc` only does job 1. `new` does both. Most interview questions on this topic check whether you can tell the two jobs apart.

```map
malloc and free :: Request and return raw bytes. They know nothing about objects.
new and delete :: Request bytes and run the constructor; run the destructor and return the bytes.
new[] and delete[] :: For whole arrays, and why you must not forget the brackets.
The allocator :: The part that manages the heap behind the scenes, and fragmentation.
Placement new :: Only builds an object, in memory that already exists.
```

## 1. malloc and free

### What it is

Two functions from the C library. `malloc(n)` requests `n` **bytes** and returns the address of the first one as a `void*` ("the address of something, I do not know what"). `free(p)` gives them back.

`malloc` does not know what you plan to store, so it **initializes nothing**: the contents are garbage.

### How to use it

```cpp run
#include <cstdlib>
#include <iostream>

int main() {
    int n = 3;
    int* a = static_cast<int*>(std::malloc(n * sizeof(int)));   // compute the bytes and cast yourself
    if (a == nullptr) return 1;                                 // nullptr means out of memory
    for (int i = 0; i < n; ++i) a[i] = i * 10;                  // assign before reading

    int* b = static_cast<int*>(std::realloc(a, 5 * sizeof(int)));   // grow to 5, the first 3 are kept
    if (b == nullptr) { std::free(a); return 1; }
    b[3] = b[4] = 99;
    std::cout << b[0] << " " << b[2] << " " << b[4] << "\n";
    std::free(b);
}
```
```output
0 20 99
```

| | `malloc` | `calloc` | `realloc` |
|---|---|---|---|
| Parameters | number of bytes | number of elements, size of each | old pointer, new number of bytes |
| Initial value | garbage | all zeros | keeps the old part, the rest is garbage |
| Note | | checks the multiplication for overflow | may move to another place |

### When to use it

When you work with a C library, or when you write your own memory manager. Ordinary C++ code does not need it.

### Common mistakes

**Losing the pointer when `realloc` fails.** With `p = realloc(p, n)`, a `nullptr` result means the old block still exists, but you have just overwritten its address, so it leaks. Assign to another variable first, as in the example.

**Using `malloc` or `realloc` for C++ objects.** No constructor runs. A `std::string` that was never built contains garbage, and assigning to it is UB. `realloc` also copies raw bytes to a new place, which breaks objects that hold a pointer into themselves.

**Calling `free` twice, or on a pointer that did not come from `malloc`.** Both corrupt the allocator's bookkeeping. `free(nullptr)` is harmless.

## 2. new and delete

### What it is

C++ operators that do both jobs:

- `new T(args)`: request `sizeof(T)` bytes, then run the constructor. Returns a properly typed `T*`.
- `delete p`: run the destructor, then return the bytes.

```diagram new-steps
1. `new Dog("Rex")` starts by calling `operator new`: it gets raw bytes, there is no object yet.
2. Then the constructor runs on those bytes. Only now is there a `Dog`.
3. `delete p`: the destructor runs first, so the object can clean up what it holds.
4. Finally `operator delete` returns the bytes to the heap. `p` still contains the old address, but must not be used any more.
```

### How to use it

```cpp run
#include <iostream>
#include <string>

struct Dog {
    std::string name;
    explicit Dog(std::string n) : name(std::move(n)) { std::cout << "ctor " << name << "\n"; }
    ~Dog() { std::cout << "dtor " << name << "\n"; }
};

int main() {
    Dog* p = new Dog("Rex");        // memory + constructor
    std::cout << p->name << "\n";
    delete p;                       // destructor + memory back

    int* a = new int;               // uninitialized: garbage
    int* b = new int();             // with parentheses: 0
    std::cout << *b << "\n";
    delete a;
    delete b;
}
```
```output
ctor Rex
Rex
dtor Rex
0
```

In real code, let `std::make_unique<Dog>("Rex")` call `new` and do the `delete` for you. See [Smart pointers](#/en/l/smart-pointers).

### Under the hood

`new` is not a function but syntax, and the compiler translates it into the two steps. The part that requests memory is a real function called `operator new`, which calls `malloc` inside by default. You can write your own version for one class or for the whole program.

If the constructor throws, the compiler returns the memory it just got, so nothing leaks. The destructor does **not** run in that case, because the object was never finished.

When memory runs out, `new` throws `std::bad_alloc` instead of returning `nullptr`. To get a `nullptr`, write `new (std::nothrow) T`.

### When to use it

Almost never directly. Many elements: `std::vector`. One owner: `std::make_unique`. Several owners: `std::make_shared`. You only meet a bare `new` when writing low level data structures.

### Common mistakes

**Mixing `new` with `free`, or `malloc` with `delete`.** `free` does not run the destructor, so whatever the object holds leaks. And nobody promises that the two use the same bookkeeping. This is UB.

**Checking `if (p == nullptr)` after `new`.** Pointless, because `new` throws instead of returning null.

## 3. new[] and delete[]

### What it is

`new T[n]` creates an array of `n` adjacent objects and runs each constructor. `delete[] p` runs each destructor in reverse order, then returns the memory.

### How to use it

```cpp run
#include <iostream>

struct Item {
    Item()  { std::cout << "+"; }
    ~Item() { std::cout << "-"; }
};

int main() {
    Item* a = new Item[3];          // 3 constructors
    delete[] a;                     // 3 destructors
    std::cout << "\n";
}
```
```output
+++---
```

### Under the hood

`delete[]` only receives a pointer. How does it know how many destructors to call? Because `new[]` wrote the number down:

```diagram array-cookie
1. `new Item[3]` requests a little more than 3 elements: 8 bytes at the front to record the number 3. The pointer you get points **after** that number.
2. `delete[] a` steps back 8 bytes, reads the 3, runs three destructors and returns the whole block.
3. `delete a` knows nothing about this: it runs one destructor and then returns the **wrong** address, 8 bytes away from the real one.
```

For a type without a destructor, such as `int`, the compiler need not record the count. So `new int[3]` followed by `delete` may appear to work, but it is still UB.

### When to use it

Use `std::vector<T>`. It remembers its size, grows by itself and cleans up. If you need an array whose size is fixed at run time and do not want a vector: `std::make_unique<T[]>(n)`.

### Common mistakes

**Forgetting the brackets when deleting:**

```cpp bad run asan expect=AddressSanitizer
#include <string>

int main() {
    std::string* a = new std::string[3];
    delete a;                       // must be delete[] a
}
```

Remember them as pairs:

| Created with | Destroyed with |
|---|---|
| `new T` | `delete` |
| `new T[n]` | `delete[]` |
| `malloc`, `calloc`, `realloc` | `free` |
| placement new | call `p->~T()`, return the memory separately |

## 4. The allocator

### What it is

The part of the standard library that **manages the heap**: it remembers which places are used and which are free. Think of a warehouse keeper: it gets large areas from the operating system and cuts them into pieces for you. The operating system knows nothing about your individual `malloc` calls.

### Under the hood

```diagram heap-blocks
1. The allocator has one large region that it got from the operating system.
2. Three calls to `malloc(32)`. Each block also has a small **header**, which is how `free(p)` knows the size without you passing it.
3. `free(B)`. Block B goes onto the **free list**. The RAM has not gone back to the operating system.
4. A request for 48 bytes. There is plenty of free space in total, but B's hole is only 32, so D goes somewhere else. This is **external fragmentation**.
5. `free(C)`. Two neighboring free blocks are **merged**, and can now serve a 64-byte request.
```

This picture answers three common questions:

**How does `free(p)` know how large the block is?** It reads the header right before `p`.

**Why does RAM not drop after `free`?** Small blocks stay on the free list to be handed out again, they do not go back to the operating system. On Linux, large blocks (from about 128 KB) are requested separately with `mmap` and returned immediately on `free`.

**Why is heap allocation slow?** It must find a block that fits, update the bookkeeping, sometimes take a lock because several threads are asking, and now and then call the operating system. Modern allocators keep a small private stock per thread, so most requests need no lock. There is also a hidden price: blocks end up scattered, so the CPU cache works less well.

**Fragmentation** comes in two kinds:

- **External**: there is enough free space in total, but it is split into many small holes.
- **Internal**: the block you get is larger than what you asked for. See for yourself:

```cpp run varies
#include <cstdlib>
#include <iostream>
#include <malloc.h>

int main() {
    for (std::size_t n : {1, 24, 25, 100}) {
        void* p = std::malloc(n);
        std::cout << n << " -> " << malloc_usable_size(p) << "\n";   // Linux only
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

A request for 1 byte still gets 24 usable bytes plus an 8 byte header. So a million separately allocated `int`s take about 32 MB, instead of 4 MB in a single `std::vector`.

### When to use it

Normally you never think about the allocator. When a profiler shows that allocation is the hot spot, try these in order:

1. Allocate less often: `reserve` for vectors, reuse old buffers, keep small objects on the stack.
2. Group things: one large array instead of many separate objects.
3. A **pool**: keep many blocks of the same size ready, so taking and returning are both O(1).
4. An **arena**: allocate by bumping a pointer, and return everything at once when the work is done.
5. Replace the whole allocator: jemalloc, tcmalloc, mimalloc.

### Common mistakes

**Concluding there is a leak just because RAM does not drop.** The allocator may be keeping memory for reuse. Use LeakSanitizer or a heap profiler to be sure.

**Allocating in code with strict deadlines**, such as audio processing or device control. The time `malloc` takes is not fixed. Allocate everything at startup.

## 5. Placement new

### What it is

`new (address) T(args)` does only **job 2**: it runs the constructor in memory you already have and requests nothing. It is the clearest proof that allocating and building an object are separate jobs.

### How to use it

```cpp run
#include <cstdlib>
#include <iostream>
#include <new>

struct Noisy {
    int id;
    explicit Noisy(int i) : id(i) { std::cout << "ctor " << id << "\n"; }
    ~Noisy() { std::cout << "dtor " << id << "\n"; }
};

int main() {
    void* raw = std::malloc(sizeof(Noisy));   // job 1: just bytes, no object yet
    Noisy* p = new (raw) Noisy(2);            // job 2: build the object there
    std::cout << p->id << "\n";
    p->~Noisy();                              // undo job 2: call the destructor yourself
    std::free(raw);                           // then undo job 1
}
```
```output
ctor 2
2
dtor 2
```

### Under the hood

This is how `std::vector` works. It requests room for 8 elements while only 3 real objects exist. `push_back` builds the fourth one with placement new in the next empty slot. That is why `reserve(8)` creates no objects.

### When to use it

When you write your own container or pool, or put an object into memory shared between processes. Otherwise you hardly ever need it.

### Common mistakes

**Calling `delete p`.** That would return memory that did not come from `new`. Call the destructor yourself, then return the memory the same way you got it.

**Memory that is not aligned well enough.** The address must be a multiple of `alignof(T)`. A plain `char` array does not guarantee it, so write `alignas(T) std::byte buf[sizeof(T)];`. See [struct, union and alignment](#/en/l/struct-alignment).

## 6. Putting it together

**`malloc` and `new` side by side.** A classic opening question:

| | `malloc` / `free` | `new` / `delete` |
|---|---|---|
| What it is | library functions | operators of the language |
| Job 1: request and return bytes | yes | yes |
| Job 2: constructor, destructor | **no** | **yes** |
| Return type | `void*`, needs a cast | a properly typed `T*` |
| Size | you compute it | the compiler computes it |
| Out of memory | returns `nullptr` | throws `std::bad_alloc` |
| Resizing | `realloc` | not available |
| Customizing | replace the whole allocator | write your own `operator new` |

**All together: a miniature `vector`.** It requests raw bytes (part 1), builds objects on demand (part 5), then destroys them one by one and returns the memory (parts 2 and 3):

```cpp run
#include <iostream>
#include <new>
#include <string>
#include <utility>

template <class T>
class SmallBox {
    T* data = static_cast<T*>(::operator new(4 * sizeof(T)));    // room for 4, no objects yet
    int count = 0;
public:
    SmallBox() = default;
    SmallBox(const SmallBox&) = delete;
    SmallBox& operator=(const SmallBox&) = delete;
    bool add(T v) {
        if (count == 4) return false;
        new (data + count) T(std::move(v));                      // build one in the next slot
        ++count;
        return true;
    }
    const T& last() const { return data[count - 1]; }
    int size() const { return count; }
    ~SmallBox() {
        while (count > 0) data[--count].~T();                    // destroy in reverse order
        ::operator delete(data);                                 // then return the bytes
    }
};

int main() {
    SmallBox<std::string> b;
    b.add("one");
    b.add("a string that is long enough to live on the heap");
    std::cout << b.size() << " " << b.last().size() << "\n";
}
```
```output
2 48
```

**What should a program do when memory runs out?** Most programs cannot recover, so the sensible approach is to let `std::bad_alloc` propagate, log it and exit cleanly. Two cases deserve special handling: a large request that came from a user (reject that request and keep running), and embedded systems (allocate everything at startup). On Linux `malloc` often succeeds even without enough RAM, and the process is killed by the operating system when it really touches the memory.

## 7. Interview questions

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

## 8. Before you walk into the interview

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
