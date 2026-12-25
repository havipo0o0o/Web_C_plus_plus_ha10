# Copying and the rule of 3/5/0
@hook A class that holds a raw pointer without proper copy functions will double free sooner or later. This is the most common hand-written exercise: "write a String class".

## Overview

Copying an `int` is easy to picture: now there is one more equal number. But what about copying an object that holds a **pointer**? Do you copy the pointer, or the thing it points to? The two answers lead to very different results, and the compiler does not ask. It chooses to copy the pointer.

For `std::string` and `std::vector` the library authors took care of this. When **you** write a class that manages memory, it is your job. Five functions are involved, and three "rules" help you remember when to write which.

```map
Shallow and deep copies :: Copy the address, or copy the contents.
The copy constructor :: Creates a new object from an existing one.
Copy assignment :: Overwrites an object that already exists, and copy-and-swap.
The rule of 3 :: Write one of three functions and you must write them all.
The rule of 5 :: Add two move functions to avoid needless copies.
The rule of 0 :: The best way: write none of them.
```

Follow this order: you will write a class `Str` by hand, see it break, fix it step by step, and finally see why it is better to avoid all of this.

## 1. Shallow and deep copies

### What it is

- A **shallow copy** copies every member as it is. For a pointer member, that is the **address**. Result: two objects point to the same memory.
- A **deep copy** allocates new memory and copies the **contents**. The two objects are fully independent.

The copy that the compiler generates is always shallow.

```diagram copy-depth
1. `a` holds a pointer to a block on the heap.
2. The generated copy: `b.p` copies the address. Both objects think they own the block.
3. `a` is destroyed and releases the block. `b` holds a dead address, and releases it again when it is destroyed.
4. A deep copy: each object has its own block and is destroyed independently.
```

### How to use it

```cpp run
#include <iostream>
#include <vector>

struct Shallow { int* p; };                 // copying copies the address
struct Deep    { std::vector<int> v; };     // vector makes deep copies itself

int main() {
    int x = 1;
    Shallow a{&x}, b = a;
    *b.p = 99;                              // changed through b, a sees it too
    std::cout << *a.p << "\n";

    Deep c{{1, 2}}, d = c;
    d.v[0] = 99;                            // only d changes
    std::cout << c.v[0] << "\n";
}
```
```output
99
1
```

### When to use it

A shallow copy is not always wrong. If an object only **looks at** somebody else's data, like `std::string_view`, copying the address is exactly right. It is wrong when the object **owns** the memory, that is, when its destructor contains a `delete`.

### Common mistakes

**A class whose destructor deletes, but without copy functions:**

```cpp bad run asan expect=AddressSanitizer
#include <iostream>

struct Buffer {
    int* data = new int[10]();
    ~Buffer() { delete[] data; }
};                                  // no copy functions

int main() {
    Buffer a;
    Buffer b = a;                   // the same pointer
    std::cout << b.data[0] << "\n";
}                                   // delete[] runs twice
```

No line contains a visible mistake. The bug is in the function that **was never written**.

## 2. The copy constructor

### What it is

It runs when a **new object is created** from an existing one of the same type. Its signature: `T(const T& other)`.

It runs in these places, some of them easy to miss:

- `Str b(a);` and `Str b = a;` (we are creating `b`, so it is a constructor despite the `=`).
- Passing an object by value to a function.
- Putting an object into a container: `v.push_back(a)`.

### How to use it

```cpp run
#include <cstring>
#include <iostream>

class Str {
    char* p;
public:
    Str(const char* s) : p(new char[std::strlen(s) + 1]) { std::strcpy(p, s); }
    Str(const Str& o) : p(new char[std::strlen(o.p) + 1]) {     // new memory, with room for the \0
        std::strcpy(p, o.p);                                    // copy the contents
        std::cout << "copy\n";
    }
    Str& operator=(const Str&) = delete;                        // not written yet, so forbid it
    ~Str() { delete[] p; }
    const char* c_str() const { return p; }
};

void show(Str s) { std::cout << s.c_str() << "\n"; }            // takes a value: a copy happens

int main() {
    Str a("hi");
    Str b = a;                      // copy number 1
    show(b);                        // copy number 2
}
```
```output
copy
copy
hi
```

Step by step inside the copy constructor: measure the source string, request new memory for **this object**, copy the contents. Now the two objects have separate memory and each destructor returns its own.

### Under the hood

The parameter must be a **reference**. With `Str(Str o)`, passing `o` would require copying it, which calls the copy constructor again, forever. The compiler does not allow that signature.

`const` lets you copy constant objects and temporaries as well.

### Common mistakes

**Forgetting a member.** Once you write it yourself you must handle **every** member and the base class too (`: Base(o)`). Adding a member later and forgetting the copy function gives a bug that is very hard to see.

**Thinking `Str b = a;` is an assignment.** It is not. A type name in front means an object is being created, so the copy constructor runs.

## 3. Copy assignment

### What it is

It runs when you assign to an object that **already exists**: `b = a;`. Its signature: `T& operator=(const T& other)`. It is harder than the copy constructor because `b` already holds something that must be cleaned up.

### How to use it

The version people write by reflex has two bugs:

```cpp bad
Str& operator=(const Str& o) {
    delete[] p;                                 // self assignment a = a: just deleted the source
    p = new char[std::strlen(o.p) + 1];         // if new throws, the object is already broken
    std::strcpy(p, o.p);
    return *this;
}
```

Self assignment does happen, usually hidden behind indexes: `v[i] = v[j]` when `i == j`. Adding `if (this != &o)` fixes the first bug but not the second.

**Copy-and-swap** fixes both with one simple idea: make the copy **first**, and swap only when it is complete.

```diagram copy-swap
1. `b = a`. The parameter `o` is taken by value, so it is already a complete copy of `a`. If copying fails, `b` has not been touched.
2. Swap the pointers of `b` and `o`. Nothing is allocated and nothing can fail.
3. The function ends, `o` dies and cleans up the **old** memory of `b`.
```

```cpp run
#include <cstring>
#include <iostream>
#include <utility>

class Str {
    char* p;
public:
    Str(const char* s) : p(new char[std::strlen(s) + 1]) { std::strcpy(p, s); }
    Str(const Str& o) : Str(o.p) {}
    Str& operator=(Str o) noexcept {            // by value: the copy already exists
        std::swap(p, o.p);                      // swap the insides
        return *this;
    }                                           // o dies and cleans up the old memory
    ~Str() { delete[] p; }
    const char* c_str() const { return p; }
};

int main() {
    Str a("one"), b("two");
    b = a;
    Str& same = a;
    a = same;                                   // self assignment still works
    std::cout << a.c_str() << " " << b.c_str() << "\n";
}
```
```output
one one
```

### Under the hood

Returning `*this` makes `a = b = c` work, just as with `int`.

This assignment gives the **strong guarantee** when exceptions occur: either the assignment completes, or the object stays as if nothing had happened. See [RAII and exceptions](#/en/l/raii-exceptions).

### Common mistakes

**Mixing up the two functions:**

| | Copy constructor | Copy assignment |
|---|---|---|
| Target object | does not exist yet | exists and holds something old |
| `T b = a;` | yes | no |
| `b = a;` | no | yes |
| Self assignment | cannot happen | must work |

## 4. The rule of 3

### What it is

If you have to write **one** of these three functions yourself, you almost certainly need **all three**: destructor, copy constructor, copy assignment.

The reason: needing your own destructor means that the class owns something the compiler does not know how to clean up. If it does not know how to clean it up, it does not know how to copy it either.

### How to use it

This is the checklist when you see a `delete` in a destructor:

```cpp
class Str {
public:
    ~Str();                         // 1. give the resource back
    Str(const Str&);                // 2. deep copy
    Str& operator=(const Str&);     // 3. clean up, then deep copy
};
```

Some things **should not be copyable**: a lock, a network connection, an open file. Say so with `= delete`, and the compiler blocks it at compile time:

```cpp run
#include <iostream>
#include <type_traits>

class Connection {
    int id;
public:
    explicit Connection(int i) : id(i) {}
    Connection(const Connection&) = delete;             // copying is forbidden
    Connection& operator=(const Connection&) = delete;
    int get() const { return id; }
};

int main() {
    Connection c(7);
    // error: use of deleted function
    std::cout << c.get() << " " << std::is_copy_constructible_v<Connection> << "\n";
}
```
```output
7 0
```

### Common mistakes

**Writing only two of the three.** The assignment is the one most often forgotten. The code compiles and runs until the day somebody writes `a = b;`.

## 5. The rule of 5

### What it is

Since C++11 there are two more functions, for **moving**. If you write the other three, write all five, otherwise your object is copied in places where handing it over would do.

What is a move? When the source is about to be thrown away, instead of copying the contents you **take** its pointer and leave it empty. See [Move semantics](#/en/l/move-semantics).

| Function | When it runs |
|---|---|
| destructor `~T()` | the object dies |
| copy constructor `T(const T&)` | a new object from an existing one |
| copy assignment `operator=(const T&)` | assigning to an existing object |
| move constructor `T(T&&)` | a new object from one that is going away |
| move assignment `operator=(T&&)` | assigning from one that is going away |

### How to use it

```cpp run
#include <cstring>
#include <iostream>
#include <utility>

class Str {
    char* p;
public:
    Str(const char* s) : p(new char[std::strlen(s) + 1]) { std::strcpy(p, s); }
    ~Str() { delete[] p; }                                                      // deleting nullptr is harmless

    Str(const Str& o) : Str(o.p) { std::cout << "copy "; }
    Str(Str&& o) noexcept : p(std::exchange(o.p, nullptr)) { std::cout << "move "; }    // take the pointer, leave the source empty
    Str& operator=(Str o) noexcept {                                            // one function covers copy and move assignment
        std::swap(p, o.p);
        return *this;
    }
    const char* c_str() const { return p; }
};

int main() {
    Str a("one"), b("two");
    b = a;                          // copied into the parameter, then swapped
    b = std::move(a);               // moved into the parameter, then swapped
    std::cout << b.c_str() << "\n";
}
```
```output
copy move one
```

`std::exchange(o.p, nullptr)` returns the old value of `o.p` and sets it to `nullptr` in one step. Leaving the source empty is **required**, otherwise both destructors return the same memory.

### Under the hood

When you write one function yourself, the compiler stops generating some of the others:

| You write | Copy functions | Move functions |
|---|---|---|
| nothing | yes | yes |
| a destructor | yes (but deprecated) | **no** |
| any copy function | the other copy function is still generated | **no** |
| any move function | **deleted** | your own |

"No" in the move column is easy to misread: `std::move(x)` still compiles, but it silently becomes a **copy**.

### Common mistakes

**An empty destructor that makes the program slower.** `~Widget() {}` looks harmless but removes the two generated move functions. From then on, whenever a `vector<Widget>` grows, all elements are copied instead of moved. If you need a destructor (for example a `virtual` one), declare the other four with `= default` as well.

**Forgetting `noexcept` on the move constructor.** `std::vector` will not dare to use it when it moves to larger storage, and copies instead.

## 6. The rule of 0

### What it is

The best way: **write none of the five functions**. Let every member take care of itself. When the members know how to copy, move and clean up, so does the class that contains them.

### How to use it

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Student {                            // no destructor, no copy, no move
    std::string name;
    std::vector<int> scores;
};

int main() {
    Student a{"Ann", {8, 9}};
    Student b = a;                          // a deep copy, automatically
    b.scores.push_back(10);
    Student c = std::move(b);               // a move, automatically
    std::cout << a.scores.size() << " " << c.scores.size() << " " << c.name << "\n";
}
```
```output
2 3 Ann
```

### When to use it

By default, for every class. Pick the members according to what you want:

| When copied you want | Use a member of type |
|---|---|
| a separate copy per object | `std::vector`, `std::string`, plain values |
| no copies, only moves | `std::unique_ptr` |
| one shared copy | `std::shared_ptr` |

Only a class whose **single job is to manage one resource** needs the five functions. Do not let a business class compute salaries and call `delete` at the same time.

### Common mistakes

**Replacing `T*` with `shared_ptr<T>` just to stop the double free.** The crash is gone, but now both copies share their data: change one and the other changes too. Make sure that is what you want.

## 7. Putting it together

| | Shallow copy | Deep copy | Sharing (`shared_ptr`) |
|---|---|---|---|
| Cost | cheap | allocate and copy | increment a counter |
| Changing one side | the other changes too | independent | the other changes too |
| Safe to destroy | no | yes | yes |

**Order of choices when you write a class:**

1. **Rule of 0**: members that manage themselves.
2. If it should not be copied, `= delete` both copy functions.
3. If you must manage a resource yourself: write all five functions, use copy-and-swap, and `noexcept` for moves.

**What about copying polymorphic objects?** You have a `Shape*` that points to a `Circle` and want a copy. `Shape s = *p;` copies only the `Shape` part (slicing). A copy constructor cannot be `virtual`, so you need your own virtual function, usually called `clone`:

```cpp run
#include <iostream>
#include <memory>

struct Shape {
    virtual ~Shape() = default;
    virtual std::unique_ptr<Shape> clone() const = 0;                   // every class knows how to copy itself
    virtual const char* name() const = 0;
};
struct Circle : Shape {
    int r = 5;
    std::unique_ptr<Shape> clone() const override { return std::make_unique<Circle>(*this); }
    const char* name() const override { return "Circle"; }
};

int main() {
    std::unique_ptr<Shape> a = std::make_unique<Circle>();
    auto b = a->clone();                                                // copies the whole object
    std::cout << b->name() << " " << (a != b) << "\n";
}
```
```output
Circle 1
```

**What is copy-on-write?** A lazy trick: a copy shares the data at first, and gets its own version only when somebody **writes**. `std::string` used to work this way, but C++11 dropped it because with several threads, asking "is anybody sharing this?" on every access costs more than it saves. Operating systems still use the idea for `fork`, see [Virtual memory](#/en/l/virtual-memory).

**In an interview, when asked to "write a String class":** say first that you will write five functions and why, use copy-and-swap, remember the `+ 1` for the `\0`, leave the source empty after a move, and finish with "in a real project I would use `std::string` and the rule of 0".

## 8. Interview questions

### [cr-shallow-deep] [fresher] What is the difference between a shallow copy and a deep copy?
@short
A shallow copy copies member by member, so with a pointer both objects refer to the same memory. A deep copy allocates new memory and copies the contents, so the objects are independent. The compiler's default copy is shallow, so a class that holds a raw pointer and deletes it ends up with a double free.
@detail
For members such as `std::string` or `std::vector`, the default version calls their copy functions, so the result is still a deep copy.
@follow Is a shallow copy ever right? :: Yes, when the pointer only observes and does not own. string_view is an example.
@trap Saying the default copy "copies byte by byte". It copies each member using that member's own copy function.
@key
- copies the address or the contents
- the default copies member by member
- leads to a double free

### [cr-ctor-assign] [fresher] What is the difference between the copy constructor and copy assignment?
@short
The copy constructor creates a new object from an existing one. Copy assignment assigns to an object that already exists, so it has to clean up the old resources and work for self-assignment. T b = a calls the copy constructor despite the equals sign, while b = a on its own line calls the assignment.
@detail
Passing and returning by value also use constructors, not assignment.
@follow Why must the copy constructor's parameter be a reference? :: Because passing by value would need to copy the argument, which calls the copy constructor again, forever. The compiler does not allow it.
@trap Saying `T b = a;` is an assignment.
@key
- create new versus assign to existing
- assignment cleans up, self-assignment
- T b = a is a constructor

### [cr-rule3] [junior] What are the rule of 3, the rule of 5 and the rule of 0?
@short
Rule of 3: if you must write a destructor, copy constructor or copy assignment, you almost certainly need all three, because the class manages a resource. The rule of 5 adds the two move functions. The rule of 0 is the best one: use members that manage themselves, like string, vector and unique_ptr, and write none.
@detail
A class should do one job: either manage a resource (write all 5) or do business logic (write 0).
@follow What about a class with virtual functions? :: The base needs a virtual destructor, and declaring it removes the generated moves. So default all five, or delete the copies to prevent slicing.
@trap Naming the five functions without saying why they belong together.
@key
- managing a resource needs them all
- plus the two moves
- the rule of 0 is the default

### [cr-delete] [junior] How do you make a class non-copyable, and when do you need to?
@short
Declare the copy constructor and copy assignment as deleted. You need it when copying makes no sense: a mutex, a network connection, an open file, or a class that stands for something unique. If you still want to transfer ownership, allow moves. A class with a unique_ptr member is non-copyable automatically.
@detail
Before C++11 people declared the two functions `private` without defining them, and the error appeared only at link time. `= delete` gives a clear compile-time error.
@follow If you delete the copies, are moves still generated? :: No. Declaring a copy function, even as deleted, removes the generated moves. Write T(T&&) = default if you want them.
@trap Saying a `private` copy constructor is the modern way.
@key
- = delete
- mutex, file, socket
- allow moves if needed

### [cr-self-assign] [middle] What matters when you write a safe copy assignment?
@short
Three things: it works for self-assignment, it does not lose the old data if allocation fails, and it returns a reference to the object. The shortest way is copy-and-swap: take the parameter by value, swap contents with it, and let its destructor clean up. Otherwise, I allocate the new memory first and only then delete the old.
@detail
The downside of copy-and-swap: it always reallocates, even when the old memory is big enough. The real `std::vector` reuses its memory to be faster and accepts a weaker guarantee.
@follow What must the swap be like? :: It must not throw and should only exchange pointers. Calling std::swap on the whole object inside operator= recurses forever.
@trap Adding `if (this != &o)` and considering it done.
@key
- self-assignment
- exception safety
- copy-and-swap
- returns *this

### [cr-lost-move] [middle] How can adding a destructor make a program slower?
@short
Because declaring a destructor stops the compiler from generating the two move functions. std::move still compiles but falls back to copying. When a vector grows, every element is copied instead of moved. The fix is to remove the unnecessary destructor, or explicitly default all five functions.
@detail
Check it with `static_assert(std::is_nothrow_move_constructible_v<T>);`. Note that `is_move_constructible` is true even when the class can only be copied, so it is the `nothrow` part that catches most cases.
@follow Why do move functions need noexcept? :: So that vector dares to move when it reallocates. If a move could throw halfway, vector copies instead to keep the old data intact.
@trap Saying an empty destructor is harmless.
@key
- a destructor blocks generated moves
- silently falls back to copy
- default all five
- noexcept

### [cr-cow] [senior] What is copy-on-write, and why did std::string drop it?
@short
Copies share the data and only really copy when one side wants to modify it. Copying is cheap, but the counter must be atomic, which costs with many threads, and just calling the non-const operator[] forces a separation. C++11 set rules on references and iterators that this approach cannot satisfy, so libraries moved to small string optimization.
@detail
The idea still works well elsewhere: Linux `fork` uses copy-on-write per memory page. In your own code you can do it with `shared_ptr<const Data>`.
@follow What is the biggest benefit of shared immutable data? :: Many threads can read it at once without locks, and a copy is just one counter increment.
@trap Saying today's std::string still uses copy-on-write.
@key
- shared until modified
- the atomic counter is costly
- not allowed for string since C++11
- fork, shared_ptr<const T>

### [cr-poly-copy] [senior] How do you copy a polymorphic object through a base pointer?
@short
A constructor cannot be virtual, so I add a virtual clone function that returns a unique_ptr to the base, and each derived class copies itself. I also make the base's copy protected or deleted, so nobody slices off the derived part by accident. If the set of types is fixed, a variant is simpler because it is copyable already.
@detail
`std::unique_ptr<Shape> clone() const override { return std::make_unique<Circle>(*this); }`

The downside: every derived class has to remember to write it. CRTP lets you write it once.
@follow Why not leave the base's copy public? :: Because Shape s = *ptr compiles and slices off the derived part, a bug that is very hard to see.
@trap Trying `dynamic_cast` for each type and then copying.
@key
- virtual clone
- protected or deleted copy prevents slicing
- variant when the types are fixed

## 9. Before you walk into the interview

**Five things to remember**

1. The default copy goes member by member; for a pointer it copies only the address.
2. `T b = a;` is a constructor, `b = a;` is an assignment.
3. Rule of 0 first, rule of 5 when you manage a resource yourself.
4. Declaring a destructor removes the generated moves.
5. Practice writing a `String` class by hand until you can finish in 15 minutes.

**Useful phrases**

| Term | How to use it |
|---|---|
| shallow copy | A shallow copy leads to a double free here. |
| deep copy | A deep copy allocates its own memory. |
| copy assignment | Copy assignment must handle self-assignment. |
| rule of zero | I follow the rule of zero whenever I can. |
| resource | This class owns a resource, so it needs all five. |

**Further reading:** [Rule of three/five/zero](https://en.cppreference.com/w/cpp/language/rule_of_three) · [Core Guidelines: C.20](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rc-zero) · [Copy assignment](https://en.cppreference.com/w/cpp/language/copy_assignment)
