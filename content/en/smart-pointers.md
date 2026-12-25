# Smart pointers
@hook Smart pointers answer "who is responsible for destroying this object?" with a type. Interviewers like to go deep on the control block of `shared_ptr` and on what happens with threads.

## 1. Definition and how it works

- `std::unique_ptr<T>`: **one** owner. It cannot be copied, only moved.
- `std::shared_ptr<T>`: **many** owners, with a count. The last owner destroys the object.
- `std::weak_ptr<T>`: observes a `shared_ptr`'s object without keeping it alive. To use it you must `lock()` it.

```diagram shared-ptr
1. A `shared_ptr` is two pointers: one to the object and one to the **control block** that holds the counters.
2. A copy adds an owner: `strong` goes up by one, atomically.
3. `b` lets go and `strong` is back to 1. A `weak_ptr` only increments `weak`; it does not keep the object alive.
4. The last owner leaves: `strong` reaches 0 and the object is destroyed **immediately**. The control block stays until `weak` is 0 too, which is how `lock()` knows the object is dead.
```

```cpp run
#include <iostream>
#include <memory>

struct T {
    ~T() { std::cout << "~T "; }
};

int main() {
    std::cout << sizeof(std::unique_ptr<T>) << " " << sizeof(std::shared_ptr<T>) << "\n";

    auto a = std::make_shared<T>();
    std::weak_ptr<T> w = a;
    auto b = a;
    std::cout << a.use_count() << " ";
    b.reset();
    std::cout << a.use_count() << " ";
    a.reset();                                         // the last owner
    std::cout << (w.lock() == nullptr) << "\n";
}
```
```output
8 16
2 1 ~T 1
```

### Under the hood: `unique_ptr` costs nothing

With the default deleter, a `unique_ptr` is just one pointer. Using `*p` or `p->x` compiles to the same instructions as a raw pointer.

### Under the hood: `make_shared` versus `shared_ptr(new T)`

| | `shared_ptr<T>(new T)` | `make_shared<T>()` |
|---|---|---|
| Allocations | 2: object, control block | 1: both together |
| Cache | two places | next to each other |
| Object's memory is released | when `strong` is 0 | when `weak` is 0 **as well** |
| Custom deleter | yes | no |

## 2. Usage and pitfalls

- Use `unique_ptr` by default. Use `shared_ptr` only when you really cannot tell who lives longest.
- A function that only **uses** the object takes `T&` or `T*`, not a smart pointer.
- A function that **takes ownership** takes a `unique_ptr<T>` by value.
- A factory returns a `unique_ptr`: the caller can turn it into a `shared_ptr` if needed.

### Mistake 1: a reference cycle

```cpp bad run asan expect=LeakSanitizer
#include <iostream>
#include <memory>

struct Node {
    std::shared_ptr<Node> next;
    std::shared_ptr<Node> prev;         // should be a weak_ptr
    ~Node() { std::cout << "never printed\n"; }
};

int main() {
    auto a = std::make_shared<Node>();
    auto b = std::make_shared<Node>();
    a->next = b;
    b->prev = a;
}                                       // each keeps the other alive
```

The rule: a parent holds its child with `shared_ptr`/`unique_ptr`, and the child points back with a `weak_ptr` or a raw pointer.

### Mistake 2: two control blocks for one object

`shared_ptr<T> a(p); shared_ptr<T> b(p);` creates two independent counters, so you get a double free. Wrap a raw pointer **once**, right at the `new`. If a member function needs a `shared_ptr` to its own object, inherit from `std::enable_shared_from_this` and call `shared_from_this()`.

### Mistake 3: thinking `shared_ptr` makes the object thread-safe

- The counter is atomic: two threads copying two **different** `shared_ptr`s to the same object are safe.
- Two threads writing to **one** `shared_ptr` variable is a data race. Use `std::atomic<std::shared_ptr<T>>` (C++20) or a mutex.
- The data inside the object is not protected at all.

### Mistake 4: checking `expired()` and then calling `lock()`

Between the two calls, another thread may destroy the object. Just use `if (auto p = w.lock())`.

## 3. Comparison

| | `unique_ptr` | `shared_ptr` | `weak_ptr` | raw pointer |
|---|---|---|---|---|
| Owns | alone | shared | no | should not |
| Size | 8 | 16 | 16 | 8 |
| Copy | no | atomic increment | increments `weak` | cheap |
| Keeps the object alive | yes | yes | no | no |
| Knows the object is dead | | | `lock()` returns null | no |
| Works with arrays | `unique_ptr<T[]>` | since C++17 | | |

**Rule for choosing:** object on the stack → `unique_ptr` → `shared_ptr`. Stop at the first that is enough.

## 4. Interview questions

### [sm-three] [fresher] Name the three smart pointers and when to use each.
@short
unique_ptr is sole ownership. It costs nothing over a raw pointer, and I use it by default. shared_ptr is shared ownership with reference counting, for when several places hold an object and nobody knows who finishes last. weak_ptr observes a shared_ptr's object without keeping it alive. I use it to break cycles and to build caches.
@detail
Give one example each: `unique_ptr` for an object from a factory; `shared_ptr` for a configuration used by several asynchronous tasks; `weak_ptr` for a list of observers.
@follow What about auto_ptr? :: It was removed in C++17. Its copy was really a move, which caused bugs inside containers.
@trap Saying "use shared_ptr for everything to be safe".
@key
- unique_ptr by default
- shared_ptr counts references
- weak_ptr breaks cycles

### [sm-unique-move] [fresher] Why can't you copy a unique_ptr, and how do you pass one to a function?
@short
Because a copy would create two owners and delete the object twice. To transfer ownership, use std::move, after which the old pointer is null. If the function only uses the object, pass a reference with star p. If it takes ownership, make the parameter a unique_ptr by value.
@detail
Returning a `unique_ptr` from a function needs no `std::move`: a local variable is moved automatically.
@follow Is const unique_ptr<T>& a good parameter type? :: No. It forces callers to have a unique_ptr and gives the function nothing. Use const T& or const T*.
@trap Calling `p.get()` and building another unique_ptr from it.
@key
- a single owner
- std::move transfers ownership
- take T& if you only use it

### [sm-control] [junior] How does shared_ptr count references, and where is the counter?
@short
The counter is in a control block on the heap, shared by all the copies. It holds the number of owners, the number of weak_ptrs and the deleter. Copying increments the owner count atomically and destroying decrements it; at zero the object is destroyed. That is why a shared_ptr is twice the size of a raw pointer: one pointer to the object and one to the control block.
@detail
Moving a `shared_ptr` does not touch the counter, so it is cheaper than copying. When passing it down just to use the object, take a `const T&` and avoid the increments.
@follow Why not keep the counter in the object? :: So it works with any existing type. Putting it inside is called an intrusive pointer; it is faster, but you have to change the class.
@trap Saying the counter is a static variable in the class.
@key
- control block on the heap
- atomic increment and decrement
- two pointers, 16 bytes

### [sm-weak] [junior] What problem does weak_ptr solve?
@short
When two objects hold shared_ptrs to each other, the counters never reach zero, so they leak. Changing one direction to a weak_ptr breaks the cycle, because it does not keep the object alive. To use it, call lock: it returns a shared_ptr if the object still exists, or null if it has been destroyed.
@detail
Other uses: caches that should not keep data alive forever, and callbacks that must check whether an object still exists before calling it.
@follow Is lock safe while another thread destroys the object? :: Yes. lock increments the counter atomically, and only if it has not reached zero.
@trap Saying you can use a weak_ptr directly with `->`.
@key
- reference cycles
- does not keep the object alive
- lock returns null when it is dead

### [sm-make] [middle] Why use make_shared, and when should you not?
@short
make_shared allocates the object and the control block together, so it is faster, better for the cache, and hides the new. Avoid it when you need a custom deleter, or when the object is large and a weak_ptr lives long: they share one block, so the object's memory is released only when the last weak_ptr is gone.
@detail
The old reason about exception safety, `f(shared_ptr<A>(new A), shared_ptr<B>(new B))`, is gone since C++17, because evaluating one argument no longer interleaves with another.
@follow What does make_unique gain over new? :: Nothing in allocation; it is shorter and hides the new. It is available since C++14.
@trap Saying the destructor is delayed until the weak_ptrs are gone. The destructor runs at once; only the memory stays.
@key
- one allocation
- better cache use
- weak_ptr holds the memory, custom deleter

### [sm-thread] [middle] Is shared_ptr thread-safe?
@short
Only partly. The counter is atomic, so if each thread has its own copy, the counting is safe and the object is destroyed exactly once. But two threads writing to the same shared_ptr variable is a data race. And the data inside the object needs its own locking as usual.
@detail
Decrementing uses release ordering, and the decrement that reaches zero uses acquire, so that every change made by other threads is visible before the destruction.
@follow Is the atomic cost significant? :: A few nanoseconds with one thread, but when many threads copy the same shared_ptr they fight over one cache line and it gets clearly slower.
@trap Answering just "yes, because the counter is atomic".
@key
- the counter is safe
- the same shared_ptr variable is not
- lock the data inside yourself

### [sm-deleter] [senior] What are custom deleters for, and how do they affect size?
@short
They manage resources that are not released with delete, such as a FILE, a socket or a C library handle. With unique_ptr the deleter is part of the type: an empty struct takes no space, a function pointer adds 8 bytes. With shared_ptr the deleter is stored in the control block, so neither the type nor the size changes.
@detail
The best pattern:

`struct FileCloser { void operator()(std::FILE* f) const { std::fclose(f); } };`

`using File = std::unique_ptr<std::FILE, FileCloser>;`

A `unique_ptr` does not call the deleter when the pointer is null.
@follow Why does shared_ptr<Base>(new Derived) destroy correctly even without a virtual destructor in Base? :: Because the control block remembers the deleter for Derived from the moment it was created. unique_ptr<Base> does not, so it needs a virtual destructor.
@trap Using `std::function` as a unique_ptr deleter, which costs 32 bytes per pointer.
@key
- FILE, socket, C APIs
- unique_ptr: part of the type, empty struct is free
- shared_ptr: in the control block

### [sm-design] [senior] A project uses shared_ptr everywhere. What problems do you see?
@short
It is hard to tell who really owns an object and when it dies, cycles appear easily, destructors run on surprising threads or at surprising times, and copies cost atomic operations. I start by finding the real owner of each object, use unique_ptr there and references where it is used. I keep shared_ptr only at asynchronous boundaries.
@detail
An easy first fix: `shared_ptr<T>` parameters passed by value to functions that only read. Changing them to `const T&` removes many atomic operations at once.
@follow What if a destructor runs on the wrong thread? :: It can stall a real-time or UI thread. You can hand destruction to another thread through a queue or a custom deleter.
@trap Saying shared_ptr is "C++'s garbage collector", so it is fine.
@key
- unclear ownership
- cycles, surprising destruction
- unique_ptr plus references
- keep it at asynchronous boundaries

## 5. Before you walk into the interview

**Five things to remember**

1. `unique_ptr` by default; it costs nothing extra.
2. `shared_ptr` = two pointers, a control block on the heap, an atomic counter.
3. The counter is thread-safe, the object is not.
4. For a reference cycle, turn one direction into a `weak_ptr`.
5. A function that only uses the object takes `T&`, not a smart pointer.

**Useful phrases**

| Term | How to use it |
|---|---|
| ownership | unique_ptr expresses exclusive ownership. |
| reference count | The reference count is updated atomically. |
| control block | The control block lives on the heap. |
| cycle | A weak_ptr breaks the reference cycle. |
| deleter | I use a custom deleter to close the file. |

**Further reading:** [std::unique_ptr](https://en.cppreference.com/w/cpp/memory/unique_ptr) · [std::shared_ptr](https://en.cppreference.com/w/cpp/memory/shared_ptr) · [Core Guidelines: Smart pointers](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-resource)
