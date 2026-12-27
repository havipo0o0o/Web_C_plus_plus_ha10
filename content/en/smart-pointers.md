# Smart pointers
@hook A smart pointer is a pointer that calls `delete` by itself. There are three kinds, and they differ in one question: who owns the object?

## Overview

An object created with `new` lives on the [heap](#/en/l/heap-new-malloc) and does not go away by itself. With a raw pointer you must remember to call `delete` **exactly once**. Forget it and you leak; do it twice and you crash.

That sounds easy until a function has several exits:

```cpp bad run asan expect=LeakSanitizer
#include <string>

int parse(const std::string& s) {
    int* buffer = new int[100];
    if (s.empty()) return -1;            // early exit: nobody deletes buffer
    buffer[0] = static_cast<int>(s.size());
    int r = buffer[0];
    delete[] buffer;
    return r;
}

int main() { return parse("") == -1 ? 0 : 1; }
```

The author did write `delete[]`, and it leaks anyway. One more `return`, or a function in between that throws, and it is missed again.

A smart pointer solves this with a single idea: **wrap the pointer in an object, and let that object's destructor call `delete`**. Whichever way you leave the block, the destructor runs. That is [RAII](#/en/l/raii-exceptions).

There are three kinds, like three ways to relate to a house:

- **A house with one owner.** To give it to somebody else you transfer the title, and you are no longer the owner.
- **A house rented by several people.** When the last one moves out, the house is handed back.
- **Somebody who has the address.** They know the way but cannot keep the house. Before going in they must ring the bell to see whether anyone is still there.

```map
unique_ptr :: Exactly one owner. Your default choice.
shared_ptr :: Several owners. The last one destroys the object.
weak_ptr :: Not an owner. It only checks whether the object is still alive.
```

All three live in `<memory>`. Take them in order: once you know `unique_ptr`, `shared_ptr` only adds a counter, and `weak_ptr` exists to fix one problem of `shared_ptr`.

## 1. unique_ptr

### What it is

A pointer with **exactly one owner**. When the owner dies, so does the object.

Since there can be only one owner, it **cannot be copied**: after a copy there would be two owners, and both would call `delete`. It can only **hand over** ownership, with [`std::move`](#/en/l/move-semantics).

```diagram unique-move
1. `a` owns the object on the heap.
2. `b = std::move(a)`: ownership goes to `b`. `a` becomes empty, and the object is not copied.
3. `b` goes out of scope: its destructor calls `delete`.
```

### How to use it

```cpp run
#include <iostream>
#include <memory>

struct Dog {
    ~Dog() { std::cout << "bye\n"; }
    void bark() { std::cout << "woof\n"; }
};

int main() {
    auto a = std::make_unique<Dog>();    // create the object
    a->bark();                           // use it like a pointer

    auto b = std::move(a);               // hand ownership to b
    std::cout << (a == nullptr) << "\n"; // a is now empty
}                                        // b dies and so does the Dog
```
```output
woof
1
bye
```

Follow the output:

1. `woof`: `a->bark()` works just like an ordinary pointer.
2. `1`: after `std::move`, `a == nullptr` is true. Ownership has moved to `b`.
3. `bye`: at the final `}` of `main`, `b` dies and calls `delete`. There is only **one** `bye`, because there is only one owner. You did not write `delete` anywhere.

**Passing the object between functions.** This is what you will do most at work. The parameter tells you what a function intends to do with the object:

```cpp run
#include <iostream>
#include <memory>
#include <utility>

struct Dog { int age = 3; ~Dog() { std::cout << "bye\n"; } };

// create it and hand it to the caller
std::unique_ptr<Dog> adopt() { return std::make_unique<Dog>(); }
// only borrows it
void look(const Dog& d) { std::cout << "age " << d.age << "\n"; }
void giveAway(std::unique_ptr<Dog> d) {  // takes ownership
    std::cout << "taken, age " << d->age << "\n";
}                                                                  // d dies here

int main() {
    auto dog = adopt();
    look(*dog);                          // still mine
    giveAway(std::move(dog));  // std::move is required: clearly given away
    std::cout << "end\n";
}
```
```output
age 3
taken, age 3
bye
end
```

`bye` is printed **before** `end`: the dog dies in `giveAway`, not at the end of `main`. If you write `giveAway(dog)` without `std::move`, the compiler reports an error. You cannot give it away by accident.

The operations you will need:

| Write | Meaning |
|---|---|
| `*p`, `p->x` | use the object |
| `p.get()` | get the raw pointer and keep ownership |
| `p.reset()` | destroy the object now |
| `p.release()` | give up ownership and return the raw pointer; **you** must `delete` it |

### Under the hood

A `unique_ptr` holds just one pointer, so its `sizeof` is 8 bytes, like a raw pointer. `p->x` compiles to the same machine instructions. It is practically free.

**It can clean up more than memory.** The second template parameter is the *deleter*: what to do at the end. A C file, for example, needs `fclose` and not `delete`:

```cpp run
#include <cstdio>
#include <iostream>
#include <memory>

struct CloseFile {
    void operator()(std::FILE* f) const { std::fclose(f); std::cout << "closed\n"; }
};

int main() {
    std::unique_ptr<std::FILE, CloseFile> f(std::tmpfile());
    if (!f) return 1;
    std::fputs("hi", f.get());  // give the raw pointer to a C function
    // empty deleter: no extra bytes
    std::cout << (sizeof(f) == sizeof(void*)) << "\n";
}
```
```output
1
closed
```

For **arrays**, write `std::make_unique<int[]>(n)`, which will call `delete[]`. In most cases a `std::vector` is more convenient.

### When to use it

- **By default**, whenever you need an object on the heap.
- Functions that create an object return a `unique_ptr<T>`.
- Functions that take ownership receive a `unique_ptr<T>` by value. Functions that only use the object take a `T&`.

### Common mistakes

**Wrapping one raw pointer twice.** Both `unique_ptr`s think they are the owner, so `delete` runs twice:

```cpp bad
int* raw = new int(1);
std::unique_ptr<int> a(raw);
std::unique_ptr<int> b(raw);      // a double free when both die
```

With `make_unique` there is no raw pointer to wrap by mistake.

**Using it after a move.** `a` is already `nullptr`, so `a->bark()` is an error and usually crashes at once.

**Mixing up `release()` and `reset()`.** The name sounds like "free it", but `release()` only **gives up ownership** and returns the pointer. Writing `p.release();` and dropping the result is a leak. To destroy the object use `reset()`.

**Calling `delete` on a pointer from `get()`.** `get()` only lends it to you. The `unique_ptr` is still the owner and will `delete` it again.

## 2. shared_ptr

### What it is

A pointer with **several owners**. Each copy adds an owner, and each `shared_ptr` that dies removes one. A **counter** keeps track. When it reaches 0 the object is destroyed.

It is like a meeting room with automatic lights: the count goes up when somebody enters and down when somebody leaves, and the last one out turns off the light. Nobody has to ask "am I the last one?".

### How to use it

```cpp run
#include <iostream>
#include <memory>

struct Dog { ~Dog() { std::cout << "bye\n"; } };

int main() {
    auto a = std::make_shared<Dog>();
    std::cout << a.use_count() << "\n";      // 1 owner
    {
        auto b = a;                          // a copy adds an owner
        std::cout << a.use_count() << "\n";  // 2
    }                                        // b leaves, the object lives on
    std::cout << a.use_count() << "\n";      // 1
}                                            // the last owner leaves
```
```output
1
2
1
bye
```

### Under the hood

Where does the counter live? It cannot sit inside each `shared_ptr`, because all copies must see **the same number**. It lives in a small shared block on the heap called the **control block**.

```diagram shared-ptr
1. A `shared_ptr` is two pointers: one to the object and one to the **control block** that holds the counters.
2. A copy adds an owner: `strong` goes up by one, atomically.
3. `b` lets go and `strong` is back to 1. A `weak_ptr` only increments `weak`; it does not keep the object alive.
4. The last owner leaves: `strong` reaches 0 and the object is destroyed **immediately**. The control block stays until `weak` is 0 too.
```

- It takes 16 bytes, twice as much as a `unique_ptr`.
- Every copy increments the counter with an atomic instruction, which is slower than copying a pointer.
- `make_shared<T>()` puts the object and the control block into **one** allocation. `shared_ptr<T>(new T)` needs two.
- In return, with `make_shared` the object's memory is given back only when `weak` reaches 0 as well, since both share one block. The destructor still runs exactly when `strong` reaches 0.

**How should a `shared_ptr` be passed to a function?** Passing it by value increments and decrements the atomic counter, which is wasted work if the function only reads the object. A function that only borrows takes a `const T&`, as with `unique_ptr`. Take a `shared_ptr<T>` by value only when the function **wants to keep** a share of the ownership.

**The two pointers do not have to be about the same thing.** One constructor lets you point at **a part** of an object and still keep the whole object alive:

```cpp run
#include <iostream>
#include <memory>

struct Car { int wheels = 4; int doors = 5; };

int main() {
    auto car = std::make_shared<Car>();
    // points at doors, but is an owner of the whole Car
    std::shared_ptr<int> doors(car, &car->doors);
    car.reset();                             // the Car lives on, thanks to doors
    std::cout << *doors << " " << doors.use_count() << "\n";
}
```
```output
5 1
```

This is called the *aliasing constructor*. Use it to hand out one member of a large object without the receiver having to worry about the object being destroyed.

### When to use it

When you really **cannot tell who lives longest**, for example a picture shown by several windows. If you can name one clear owner, use a `unique_ptr`.

### Common mistakes

**Two control blocks for one object.** Create a `shared_ptr` twice from the same raw pointer and you get two counters that know nothing about each other:

```cpp bad run asan expect=AddressSanitizer
#include <memory>

int main() {
    int* raw = new int(7);
    std::shared_ptr<int> a(raw);
    std::shared_ptr<int> b(raw);      // a second counter, also starting at 1
}                                     // both reach 0: delete runs twice
```

To add an owner, **copy `a`**: `auto b = a;`.

This mistake likes to hide in member functions: `return std::shared_ptr<Widget>(this);` creates a second counter too. The right way is to inherit from `std::enable_shared_from_this` and call `shared_from_this()`:

```cpp good run
#include <iostream>
#include <memory>

struct Widget : std::enable_shared_from_this<Widget> {
    // reuses the existing counter
    std::shared_ptr<Widget> self() { return shared_from_this(); }
};

int main() {
    auto a = std::make_shared<Widget>();
    auto b = a->self();
    std::cout << a.use_count() << "\n";
}
```
```output
2
```

**Assuming it is thread-safe.** You have to separate three questions:

| Several threads… | Safe? |
|---|---|
| copy and destroy **their own** `shared_ptr`s to the same object | yes, the counter is atomic |
| write to the **object** inside | no, it needs a [mutex](#/en/l/race-mutex) |
| assign to **the same** `shared_ptr` variable | no, use a mutex or `std::atomic<std::shared_ptr<T>>` (C++20) |

**Using `shared_ptr` for everything.** When everybody is an owner, nobody knows when the object dies. The destructor runs in a surprising place, sometimes on another thread. Start with `unique_ptr`; changing to `shared_ptr` later is easy, the other direction is not.

**Reference cycles.** If two objects hold each other, the counters never reach 0. That is why `weak_ptr` exists.

## 3. weak_ptr

### What it is

A pointer that **observes** a `shared_ptr`'s object without owning it: it adds no owner and does not keep the object alive. To use the object you must first ask "are you still alive?" with `lock()`.

### How to use it

```cpp run
#include <iostream>
#include <memory>

int main() {
    std::weak_ptr<int> w;
    {
        auto s = std::make_shared<int>(42);
        w = s;                                   // does not add an owner
        if (auto p = w.lock())                   // alive: you get a shared_ptr
            std::cout << *p << "\n";
    }  // s leaves, the object is destroyed
    std::cout << (w.lock() == nullptr) << "\n";  // dead: you get nullptr
}
```
```output
42
1
```

### Under the hood

A `weak_ptr` points to the same control block and increments the `weak` counter. The object dies when `strong` reaches 0, but the control block is kept, so `lock()` can still safely read that the object is dead. With a raw pointer there is no way to ask that question.

`lock()` does two things in **one atomic step**: if `strong` is not 0 it increments it and returns a `shared_ptr`, and if it is 0 it returns an empty one. Because you are now an owner, the object certainly lives until you are done with `p`.

### When to use it

**To break a reference cycle.** The parent holds the child with a `shared_ptr`, and the child points back with a `weak_ptr`.

```diagram weak-cycle
1. A holds B and B holds A, both with `shared_ptr`. From outside, `main` holds A.
2. `main` lets go. Each object still has one owner, the other object, so neither is destroyed: a **leak**.
3. Change B → A to a `weak_ptr`. Now A has a single owner, `main`.
4. `main` lets go: A is destroyed and takes B with it. No more leak.
```

**A cache.** If somebody is using a picture, hand out that same picture. If nobody is, let it die. The cache only **watches**, it does not hold:

```cpp run
#include <iostream>
#include <map>
#include <memory>
#include <string>

struct Image { std::string name; };

class ImageCache {
public:
    std::shared_ptr<Image> get(const std::string& name) {
        if (auto p = seen_[name].lock()) return p;  // somebody still uses it
        std::cout << "load " << name << "\n";
        auto p = std::make_shared<Image>(Image{name});
        seen_[name] = p;  // only watching, not holding
        return p;
    }
private:
    std::map<std::string, std::weak_ptr<Image>> seen_;
};

int main() {
    ImageCache cache;
    auto a = cache.get("cat");
    auto b = cache.get("cat");                              // reused
    std::cout << (a == b) << "\n";
    a.reset();
    b.reset();  // nobody uses it: the image dies
    auto c = cache.get("cat");  // must be loaded again
}
```
```output
load cat
1
load cat
```

If `seen_` stored `shared_ptr`s, the cache would be an owner too, and no picture would be freed until the program ends.

**A list of event listeners.** Keep a `weak_ptr` to each listener and skip the dead ones. See the [Observer](#/en/l/observer-command) lesson.

### Common mistakes

**A cycle without a weak_ptr.** Run it to see the tool report the leak:

```cpp bad run asan expect=LeakSanitizer
#include <memory>

struct Node {
    std::shared_ptr<Node> next;
    std::shared_ptr<Node> prev;         // should be a weak_ptr
};

int main() {
    auto a = std::make_shared<Node>();
    auto b = std::make_shared<Node>();
    a->next = b;
    b->prev = a;
}                                       // each keeps the other alive
```

When it finishes, the tool reports two leaked objects even though the code contains no `new` at all. This is the hardest kind of leak to see, because every single line looks right.

**Calling `expired()` and then `lock()`.** Between the two calls another thread may destroy the object. Do it in one step: `if (auto p = w.lock())`.

**Not checking the result of `lock()`.** `w.lock()->bark()` on a dead object is a call through `nullptr`.

## 4. Putting it together

Now that you know each one, put them side by side:

| | `unique_ptr` | `shared_ptr` | `weak_ptr` |
|---|---|---|---|
| Owners | one | several | not an owner |
| Size | 8 bytes | 16 bytes | 16 bytes |
| Copy | not allowed | increments the counter | increments `weak` |
| Keeps the object alive | yes | yes | no |
| Reaching the object | `*p` | `*p` | `lock()` first |

**How to choose?** Go from the top and stop at the first one that is enough:

1. No heap needed: keep the object on the stack.
2. One clear owner: `unique_ptr`.
3. Truly several owners: `shared_ptr`.
4. Only looking, or breaking a cycle: `weak_ptr`.

**The signature tells the intention.** This table is worth remembering for code reviews, and interviewers like it too:

| Parameter | What the function tells its caller |
|---|---|
| `const T&` | I only read it and do not keep it |
| `T&` | I will change it and do not keep it |
| `T*` | the same, and it may be `nullptr` |
| `unique_ptr<T>` by value | hand it over to me completely |
| `shared_ptr<T>` by value | I will keep it together with you |
| `const unique_ptr<T>&` | almost never needed: take a `const T&` |

Raw pointers are **not evil**. They are just not allowed to **own**. For looking at something they are fine.

**All three at once.** The room is the only owner of its desk, two people hold the same room, and the desk only looks back at the room:

```cpp run
#include <iostream>
#include <memory>
#include <string>

struct Room;
struct Desk { std::weak_ptr<Room> room; };  // looks back, does not own
struct Room {
    std::string name;
    std::unique_ptr<Desk> desk;                         // a single owner
    ~Room() { std::cout << name << " closed\n"; }
};

int main() {
    auto ann = std::make_shared<Room>();                // several owners
    ann->name = "R1";
    ann->desk = std::make_unique<Desk>();
    ann->desk->room = ann;
    auto bob = ann;
    ann.reset();                                        // bob still holds it
    std::cout << bob->desk->room.lock()->name << " open\n";
}
```
```output
R1 open
R1 closed
```

## 5. Interview questions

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

## 6. Before you walk into the interview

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
