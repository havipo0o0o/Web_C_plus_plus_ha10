# C++ idioms: Pimpl, type erasure, CRTP, policies
@hook These techniques are not in the book of 23 patterns, because they grew out of C++ itself: headers, templates, and destructors that run at the right moment. From middle level on, C++ interviews ask about them more often than about Visitor or Builder.

## Overview

An *idiom* is a habitual way of saying something in a language. A learner may understand every word in "piece of cake" and still miss the meaning. C++ code is the same: you can know all the syntax and still freeze in front of `class Version : Comparable<Version>`.

This lesson covers the five most common "phrases". Each one answers a very concrete annoyance:

- "I keep forgetting to clean up when I `return` early." → *Scope guard*
- "I changed one private variable and the whole project rebuilds for 20 minutes." → *Pimpl*
- "I want `Circle` and `Label` in one vector, but they are not related." → *Type erasure*
- "I have to copy the same code into 10 classes." → *CRTP*
- "I want to swap the locking or the allocation without paying for it at run time." → *Policy*

```map
Scope guard :: Cleanup that is certain to run, however you leave.
Pimpl :: Hide the inner parts from the header file.
Type erasure :: Polymorphism for unrelated types.
CRTP :: The base class knows the subclass, at compile time.
Policy :: Plug behaviour into a class through a template parameter.
```

## 1. Scope guard

### What it is

A **scope guard** is a small object whose **destructor does the cleanup**. The object dies when the block `{ }` ends, so the cleanup is certain to run, whether you `return` early, `break`, or an exception is thrown.

It is simply [RAII](#/en/l/raii-exceptions) for **an action** instead of a resource.

### How to use it

A function sets a "busy" flag, does its work, and clears the flag:

```cpp bad run
#include <iostream>

bool busy = false;

bool save(bool diskFull) {
    busy = true;
    if (diskFull) return false;                   // early exit, the flag stays on
    // ... write the file
    busy = false;
    return true;
}

int main() {
    save(true);
    std::cout << "busy = " << busy << "\n";
}
```
```output
busy = 1
```

From now on the program thinks it is busy forever. You could add `busy = false;` before the `return`, but next year somebody adds one more `return` and the bug is back. Let a destructor take care of it:

```cpp good run
#include <iostream>

bool busy = false;

class SetBusy {
public:
    SetBusy() : old_(busy) { busy = true; }
    ~SetBusy() { busy = old_; }  // always runs when the block ends
    SetBusy(const SetBusy&) = delete;             // a copy would restore twice
    SetBusy& operator=(const SetBusy&) = delete;
private:
    bool old_;
};

bool save(bool diskFull) {
    SetBusy guard;
    if (diskFull) return false;
    return true;
}

int main() {
    save(true);
    std::cout << "busy = " << busy << "\n";
}
```
```output
busy = 0
```

A more general version takes **any lambda** and runs it in its destructor. You will write it yourself in the coding practice at the end of the page.

### When to use it

Before writing your own, check whether the standard already has it:

| To clean up | Use |
|---|---|
| unlocking a mutex | `std::lock_guard`, `std::scoped_lock` |
| freeing memory | `std::unique_ptr`, `std::vector` |
| closing a `FILE*` or a C library handle | `std::unique_ptr` with its own deleter |
| waiting for a thread to end | `std::jthread` (C++20) |

Write your own when the cleanup **does not belong to a resource**: restoring a value, deleting a temporary file, reversing a step that was already done.

### Common mistakes

**Forgetting to name the guard.** This is the most famous mistake:

```cpp bad run
#include <iostream>

struct Guard { ~Guard() { std::cout << "clean up\n"; } };

int main() {
    Guard{};  // a temporary: dies at the end of this line
    std::cout << "working\n";
}
```
```output
clean up
working
```

The cleanup ran **before** the work. With a mutex, `std::lock_guard<std::mutex>{m};` locks and unlocks right away, and the code after it runs without any lock. You must write `Guard g;`. Put `[[nodiscard]]` on the constructor and the compiler helps with a warning.

**Throwing during cleanup.** Destructors are `noexcept` by default. An exception that escapes one ends the program:

```cpp bad run expect=terminate
#include <stdexcept>

// implicitly noexcept
struct Guard { ~Guard() { throw std::runtime_error("clean up failed"); } };

int main() {
    try { Guard g; } catch (...) {}               // cannot catch it
}
```

Catch errors inside the destructor and log them.

**Declaring things in the wrong order.** A guard that is declared **first** runs **last**. If its cleanup lambda uses `file`, and `file` is declared after the guard, then `file` is already dead when the guard runs.

## 2. Pimpl

### What it is

**Pimpl** (*pointer to implementation*) leaves only **one pointer** in the header and moves all private data into the `.cpp` file.

Why is it needed? In C++ a header must list even the **private** members, because the compiler has to know how big the object is. The consequence: add one private variable and every file that includes the header is recompiled, even though none of them uses that variable.

```diagram pimpl-layout
1. An ordinary class: the header lists every member, so users must include the inner libraries too.
2. Pimpl: the header keeps only an 8-byte pointer. `Impl` is defined in the .cpp file.
3. Add a member to `Impl`: the size of `Widget` does not change, and users **need not recompile**.
4. The price: one more heap allocation on creation, and one pointer to follow on each call.
```

### How to use it

The three parts below normally live in three files. Here they are put together so that the sample runs:

```cpp run
// ===== widget.h =====
#include <memory>
class Widget {
public:
    Widget();
    ~Widget();  // declared here, defined in the .cpp
    Widget(Widget&&) noexcept;
    Widget& operator=(Widget&&) noexcept;
    int click();
private:
    struct Impl;  // says it exists, not what is in it
    std::unique_ptr<Impl> p_;
};

// ===== widget.cpp =====
#include <string>
struct Widget::Impl {                           // change this as you like
    std::string name = "button";
    int clicks = 0;
};
Widget::Widget() : p_(std::make_unique<Impl>()) {}
Widget::~Widget() = default;                    // Impl is complete by now
Widget::Widget(Widget&&) noexcept = default;
Widget& Widget::operator=(Widget&&) noexcept = default;
int Widget::click() { return ++p_->clicks; }

// ===== main.cpp =====
#include <iostream>
int main() {
    Widget w;
    w.click();
    std::cout << w.click() << " clicks\n";
    std::cout << (sizeof(Widget) == sizeof(void*)) << "\n";   // just one pointer
}
```
```output
2 clicks
1
```

`main.cpp` does not know that `Widget` contains a `std::string`. Replace it with a whole database connection and `main.cpp` still does not have to be recompiled.

### Under the hood

**Why must the destructor be declared, even if its body is only `= default`?** This is the number one interview question about Pimpl.

1. If you do not write a destructor, the compiler generates one **where it is used**, which is in `main.cpp`.
2. That destructor destroys the `unique_ptr<Impl>`, so it has to `delete` an `Impl`.
3. But in `main.cpp` only the name `Impl` has been declared. To `delete` it, the compiler must know what is inside.
4. The result: `error: invalid application of 'sizeof' to incomplete type 'Widget::Impl'`.

Writing `Widget::~Widget() = default;` in the `.cpp`, **after** the definition of `Impl`, moves the code generation to a place where `Impl` is complete. The move constructor and move assignment need the same treatment, because they may have to destroy an `Impl` too.

**Pimpl and the ABI.** When you ship a library as a `.so` or `.dll`, your customer's program has the size of your class **compiled in**. Add one variable and everything is shifted. With Pimpl the size is always one pointer, so you can replace the library file and customers do not need to recompile.

### When to use it

| | Pimpl | Pure virtual interface | C++20 module |
|---|---|---|---|
| Hides the inner parts | yes | yes | yes |
| Creating an object | an ordinary constructor | through a factory function | an ordinary constructor |
| Add data without breaking the ABI | yes | yes | not by itself |
| Cost | heap and one pointer | heap and virtual calls | none |

- Use it for: libraries shipped to other people; classes included in hundreds of places; classes that drag in very heavy headers.
- Avoid it for: small classes created by the million, such as pixels or coordinates. One heap allocation per object is far too expensive.

### Common mistakes

**Switching to `shared_ptr` to make copying easy.** With `unique_ptr` the class can only be moved. With `shared_ptr` it can be copied, but the two objects **share** one `Impl`:

```cpp bad run
#include <iostream>
#include <memory>
#include <string>

class Profile {
    struct Impl { std::string name; };
    std::shared_ptr<Impl> p_ = std::make_shared<Impl>();
public:
    void rename(std::string n) { p_->name = std::move(n); }
    const std::string& name() const { return p_->name; }
};

int main() {
    Profile a;
    a.rename("Ann");
    Profile b = a;                                // looks like a copy
    b.rename("Bob");
    std::cout << a.name() << "\n";                // a changed too
}
```
```output
Bob
```

Keep the `unique_ptr` and write a copy constructor that creates a new `Impl`: `p_(std::make_unique<Impl>(*o.p_))`.

**Using an object after it was moved from.** After `Widget b = std::move(a);`, `a.p_` is `nullptr`. Calling `a.click()` crashes. With most other classes a moved-from object is still usable, so users are easily surprised. Document it, or add `assert(p_)`.

**Losing `const`.** In a `const` function `p_` is a constant pointer, but **what it points to** is not. You can modify `p_->clicks` in a `const` function and the compiler says nothing. You have to be disciplined yourself.

## 3. Type erasure

### What it is

**Type erasure** hides the real type behind one ordinary class, so that several **unrelated** types can be used in the same place.

You have already used it: a `std::function<void()>` can hold a function pointer, a lambda, or an object with `operator()`. These three have no common base class. `std::any` and the deleter of `shared_ptr` work the same way.

```diagram type-erasure
1. `Circle` and `Label` inherit nothing in common, so they cannot go into one `vector`.
2. `Drawable` receives a `Circle`. The compiler generates a class `Model<Circle>` around it.
3. It receives a `Label` and `Model<Label>` is generated. Both implement a hidden interface called `Concept`.
4. From outside there is just one type, `Drawable`, which fits into a vector easily.
```

### How to use it

There are three layers: the **shell** (`Drawable`), the **hidden interface** (`Concept`), and a **connector** generated for each type (`Model<T>`).

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

class Drawable {  // the shell: an ordinary class
    struct Concept {  // the hidden interface
        virtual ~Concept() = default;
        virtual void draw() const = 0;
        virtual std::unique_ptr<Concept> clone() const = 0;
    };
    template <class T> struct Model : Concept {  // generated for each type T
        T value;
        explicit Model(T v) : value(std::move(v)) {}
        void draw() const override { value.draw(); }
        std::unique_ptr<Concept> clone() const override { return std::make_unique<Model>(value); }
    };
    std::unique_ptr<Concept> self_;
public:
    template <class T> Drawable(T v) : self_(std::make_unique<Model<T>>(std::move(v))) {}
    Drawable(const Drawable& o) : self_(o.self_->clone()) {}
    Drawable(Drawable&&) noexcept = default;
    void draw() const { self_->draw(); }
};

// inherits nothing
struct Circle { void draw() const { std::cout << "circle\n"; } };
struct Label { std::string s; void draw() const { std::cout << s << "\n"; } };

int main() {
    std::vector<Drawable> page;
    page.push_back(Circle{});
    page.push_back(Label{"hello"});
    std::vector<Drawable> copy = page;  // copies like a value
    for (const auto& d : copy) d.draw();
}
```
```output
circle
hello
```

Follow the line `page.push_back(Circle{})`:

1. `push_back` needs a `Drawable` and you hand it a `Circle`. The template constructor accepts it with `T = Circle`.
2. The constructor creates a `Model<Circle>` on the heap and stores the `Circle` inside.
3. From here on the pointer has only the type `Concept*`. The word "Circle" has been **erased** from the outer type and survives only in the vtable.
4. `d.draw()` makes a virtual call through `Concept`, reaches `Model<Circle>::draw`, and then `Circle::draw`.

`Circle` only has to **have a `draw()` function**. It does not need to know that `Drawable` exists. That is why this works even with types you cannot edit.

### Under the hood

- There are still virtual functions and heap memory, only **hidden inside**. This is not a way to be faster than virtual functions.
- `std::function` and `std::any` optimise further: small things are stored right inside the object, without a heap allocation (*small buffer optimization*). In GCC, `std::function` has room for 16 bytes.
- `clone()` is needed because a `Concept*` does not reveal which type to copy. Only `Model<T>` knows.

### When to use it

| | Virtual functions | Type erasure | `variant` |
|---|---|---|---|
| Types must inherit | yes | **no** | no |
| Set of types | open | open | closed, known in advance |
| In a `vector` | through `unique_ptr` | directly, as a value | directly, as a value |
| Copying | you write `clone` yourself | works normally | works normally |
| Work for you | little | a lot | little |

Only **one** function needed? Use `std::function` and do not write your own. Several functions, and you do not want to force users to inherit: write the type erasure yourself.

### Common mistakes

**A template constructor that swallows the copy constructor.**

```cpp bad
template <class T> Drawable(T&& v);  // accepts anything, even a Drawable
Drawable(const Drawable&);

Drawable a = Circle{};
Drawable b = a;  // a is not const: the template fits better
```

When you copy a **non-const** object, `T&&` is a more exact match than `const Drawable&`. So it wraps a `Drawable` inside a `Drawable` instead of copying, and may recurse forever. Take the value as `T v` like the sample above, or block it with `requires (!std::same_as<std::remove_cvref_t<T>, Drawable>)`.

**Taking out the wrong type.** With `std::any`, `std::any_cast<int>(a)` throws `std::bad_any_cast` if there is a `long` inside. No implicit conversion happens at all. If you constantly have to ask "what is in there?", use a `variant`.

**Using it without a need.** If you write all the types yourself and they can all inherit, a base class with virtual functions is shorter and everyone can read it.

## 4. CRTP

### What it is

**CRTP** (*curiously recurring template pattern*) means a subclass inherits from a template and passes **itself** as the argument:

```cpp
struct Version : Comparable<Version> { /*...*/ };
```

This way the base class knows the type of the subclass **at compile time**, and can call its functions without virtual functions. The main purpose: write a piece of code once in the base, and **every subclass has it**.

### How to use it

You only write `<`. The base class adds `>`, `<=` and `>=`:

```cpp run
#include <iostream>

template <class Derived> struct Comparable {
    friend bool operator>(const Derived& a, const Derived& b) { return b < a; }
    friend bool operator<=(const Derived& a, const Derived& b) { return !(b < a); }
    friend bool operator>=(const Derived& a, const Derived& b) { return !(a < b); }
};

struct Version : Comparable<Version> {
    int n;
    explicit Version(int x) : n(x) {}
    friend bool operator<(const Version& a, const Version& b) { return a.n < b.n; }
};
struct Price : Comparable<Price> {                // reused as it is
    double v;
    explicit Price(double x) : v(x) {}
    friend bool operator<(const Price& a, const Price& b) { return a.v < b.v; }
};

int main() {
    std::cout << (Version(2) > Version(1)) << (Price(5) >= Price(9)) << "\n";
    // the base costs no bytes
    std::cout << (sizeof(Version) == sizeof(int)) << "\n";
}
```
```output
10
1
```

The base class can also call **into** the subclass with a `static_cast`:

```cpp run
#include <iostream>
#include <string>

template <class Derived> struct Greeter {
    void greet() const {
        // safe: *this really is a Derived
        const auto& me = static_cast<const Derived&>(*this);
        std::cout << "Hello, " << me.name() << "\n";
    }
};
struct Cat : Greeter<Cat> { std::string name() const { return "cat"; } };
struct Robot : Greeter<Robot> { std::string name() const { return "robot"; } };

int main() {
    Cat().greet();
    Robot().greet();
}
```
```output
Hello, cat
Hello, robot
```

It looks like polymorphism, but `name()` is not virtual. The compiler knows exactly which function to call and usually inlines it.

### Under the hood

**How can `Version` be passed to `Comparable<Version>` before it is finished?** Because the compiler works in two stages:

1. At `: Comparable<Version>` it only needs the **outline** of the base class. No member of type `Derived` appears in that outline, so it does not need to know what `Version` contains.
2. The **body** of `greet` is generated only when somebody calls it. By then `Cat` is complete.

That is why a member `Derived member_;` in a CRTP base class does not compile.

`Greeter<Cat>` and `Greeter<Robot>` are **two different base classes**. No pointer can point to both, so they cannot share a `vector`.

**C++23 has a shorter way** called *deducing this*: a function of the base class recognises the real type of the object by itself, without a template parameter on the class.

```cpp
struct Greeter {
    void greet(this const auto& self) { std::cout << "Hello, " << self.name() << "\n"; }
};
struct Cat : Greeter { std::string name() const { return "cat"; } };
```

For comparisons alone, since C++20 one line is enough: `auto operator<=>(const Version&) const = default;`.

### When to use it

- Many classes need **the same code**, and that code has to call functions of the subclass.
- The standard has `std::enable_shared_from_this<T>`: a class that inherits from it can get a `shared_ptr` to itself.
- You do not need the types in one list. If you do, use virtual functions ([static and dynamic polymorphism compared](#/en/l/static-dynamic-poly)).

### Common mistakes

**Passing the wrong class.**

```cpp bad
struct Cat : Greeter<Cat> { /*...*/ };
struct Dog : Greeter<Cat> { /*...*/ };  // copy and paste, forgot to edit
```

The `static_cast` turns a `Dog` into a `Cat`: undefined behaviour, and it still compiles. To block it, make the constructor of `Greeter` `private` and write `friend Derived;`. Then `Dog` is no friend of `Greeter<Cat>` and cannot be created.

**Forgetting a function the base needs, and getting a long error.** If `Cat` has no `name()`, the error is reported **inside** `Greeter` and not in `Cat`. With C++20, add a `static_assert` or a concept to `greet` for a readable message.

**Using the same name twice and calling in a circle.** The base has a `draw()` that calls `me.draw()`, and the subclass forgets to write `draw()`. It then calls itself and recurses until the stack overflows. Use two different names, such as `draw()` and `drawImpl()`.

## 5. Policy

### What it is

A **policy** is a small class that decides **one** aspect of behaviour and is given to a larger class through a **template parameter**. It is [Strategy](#/en/l/strategy-state-visitor), chosen at compile time.

You use policies every day, perhaps without noticing:

- `std::vector<T, Allocator>`: the allocation policy.
- `std::unique_ptr<T, Deleter>`: the deletion policy.
- `std::map<K, V, Compare>`: the comparison policy.

### How to use it

A counter where the user chooses whether it locks:

```cpp run
#include <iostream>
#include <mutex>

struct NoLock {  // the empty policy: does nothing
    void lock() {}
    void unlock() {}
};

template <class Lock = NoLock>
class Counter {
public:
    void add() {
        // with NoLock this line vanishes when optimised
        std::lock_guard guard(lock_);
        ++n_;
    }
    int value() const { return n_; }
private:
    int n_ = 0;
    [[no_unique_address]] Lock lock_;             // an empty class takes no space
};

int main() {
    Counter<> fast;                               // a single thread
    Counter<std::mutex> safe;                     // several threads
    fast.add();
    safe.add();
    std::cout << fast.value() + safe.value() << "\n";
    std::cout << (sizeof(fast) == sizeof(int)) << (sizeof(safe) > sizeof(int)) << "\n";
}
```
```output
2
11
```

The single-threaded version pays **nothing** for the ability to lock: not one byte and not one instruction. That is the spirit of C++: you do not pay for what you do not use.

### Under the hood

**Why does an empty class take no space here?** Normally every object needs at least 1 byte, so that two different objects have two different addresses. A 1-byte `NoLock` member plus padding would double the size of `Counter`. There are two ways around it:

- `[[no_unique_address]]` (C++20): allows an empty member to overlap with something else.
- Inheriting from the empty policy: an empty base class takes no space (*empty base optimization*). Older libraries do it this way.

This is also why a `unique_ptr` whose deleter is a lambda without captures is still just 8 bytes, while a **function pointer** as deleter makes it 16: a function pointer is real data and must be stored.

### When to use it

| | Policy | Strategy with `std::function` |
|---|---|---|
| Chosen at | compile time | run time |
| Cost | usually none | an indirect call |
| Can change after creation | no | yes |
| Type | `Counter<A>` differs from `Counter<B>` | always one type |
| Compile errors | long, hard to read | short |

Policies fit **shared libraries of code**, where each user needs a different optimisation. Ordinary application code rarely has to write its own.

### Common mistakes

**A function that accepts exactly one combination.** `void print(Counter<>& c)` does not accept a `Counter<std::mutex>`, because that is an entirely different type. Make the function a template, or keep the policy out of shared interfaces.

**Too many policies.** `Cache<K, V, Lock, Evict, Alloc, Log>`: with six parameters nobody remembers the order, and each combination generates its own copy of the code, so the executable grows (*code bloat*). Stay below three, and give default values.

**`shared_ptr` differs from `unique_ptr` here.** The type of a `shared_ptr` does not mention the deleter: it hides it by **type erasure** in the control block. That costs some memory and an indirect call, but two `shared_ptr<File>` with different deleters can be assigned to each other. Interviewers love to compare these two choices.

## 6. Putting it together

### The five side by side

| Idiom | The annoyance it solves | The price |
|---|---|---|
| **Scope guard** | forgetting to clean up on early exits | almost none |
| **Pimpl** | a private change rebuilds the whole project | heap, one pointer to follow |
| **Type erasure** | unrelated types in the same place | heap, a hidden virtual call |
| **CRTP** | copying the same code into many classes | one copy of the code per subclass, hard to read |
| **Policy** | customising at no run-time cost | code in headers, many different types |

### Virtual at the coarse level, templates at the fine level

This is the model answer for every "design a system that is extensible and fast" question. Image filters as an example:

```cpp run
#include <functional>
#include <iostream>
#include <vector>

// type erasure: one call for the WHOLE image
using Filter = std::function<void(std::vector<int>&)>;

// template: f is inlined into the loop
template <class F> Filter eachPixel(F f) {
    return [f](std::vector<int>& image) {
        for (int& p : image) p = f(p);
    };
}

int main() {
    std::vector<Filter> chain;  // can change at run time
    chain.push_back(eachPixel([](int p) { return p + 10; }));
    chain.push_back(eachPixel([](int p) { return 255 - p; }));

    std::vector<int> image{0, 100, 200};
    for (const Filter& f : chain) f(image);
    for (int p : image) std::cout << p << " ";
    std::cout << "\n";
}
```
```output
245 145 45
```

- The list `chain` can be assembled while the program runs, thanks to `std::function`.
- The indirect call happens **once per filter**. For an image with 10 million pixels, two filters are still only two indirect calls.
- In the loop over the pixels `f` is a concrete type, so it is inlined and can be vectorised.

### Shipping a library without breaking customers' programs

A customer's program has three facts about your class compiled in: its **size**, the **position of every member**, and the **order of the vtable slots**.

| Change in the new version | Does it break them? |
|---|---|
| add a **non-virtual** function | no |
| edit a function body in the `.cpp` | no |
| add data to `Impl` | no |
| add a member to a public class | **breaks**: the size changes |
| add or reorder virtual functions | **breaks**: the vtable slots shift |
| change a parameter type of a function | **breaks**: the *mangled* name differs, the function is not found |
| edit the body of an `inline` function in the header | dangerous: customers keep running the old one |

### Choosing quickly

1. Something must happen when a block ends? **Scope guard**, and check the standard first.
2. A heavy header, or an ABI to keep? **Pimpl**.
3. Several unrelated types in one list? **`std::function`** for one function, **type erasure** for more.
4. The same code for many classes, known at compile time? **CRTP**, or *deducing this* from C++23.
5. A library for many users, each with other needs? **Policy**.

## 7. Interview questions

### [ci-raii-guard] [fresher] What is a scope guard, and when do you write your own?
@short
An object whose destructor does the cleanup, so the cleanup surely runs when the block ends, even with an early return or an exception. The standard library has lock_guard for mutexes and unique_ptr for memory. I write my own to restore a value or undo a step when no ready-made class exists.
@detail
A version with `dismiss()`: call it when everything succeeded so nothing is undone, like the `rollback` of a transaction.
@follow Why must the guard object have a name? :: `ScopeGuard{f};` is a temporary destroyed at the end of the statement, so the cleanup runs too early. Add `[[nodiscard]]` so the compiler warns.
@trap Writing the cleanup before every return statement.
@key
- the destructor cleans up
- early returns and exceptions
- dismiss
- it needs a name

### [ci-pimpl-what] [fresher] What is Pimpl, and what do you gain?
@short
It hides all private data in a struct Impl defined in the cpp file, while the header keeps only a pointer. The first gain is that changing the inside does not recompile the users. The second is that the header does not drag in headers of other libraries. The price is one heap allocation and one pointer to follow.
@detail
For a library shipped as a .so or .dll there is one more gain: a stable **ABI**, so data can be added without rebuilding old programs.
@follow Should private functions go into Impl too? :: Yes. Declaring private functions in the header also forces users to recompile when a signature changes.
@trap Saying Pimpl makes the program faster.
@key
- data hidden in the cpp
- fewer recompiles
- stable ABI
- price: heap, a pointer

### [ci-pimpl-dtor] [junior] Why must a Pimpl class with unique_ptr define its destructor in the cpp file?
@short
Because unique_ptr needs the complete type to delete it. Without a declared destructor, the compiler generates one where the header is used, and there Impl is only declared, so you get an incomplete type error. I declare the destructor in the header and write = default in the cpp, after Impl is defined. The move constructor and move assignment are handled the same way.
@detail
Declaring the destructor removes the implicit moves, so both must be declared again.

`shared_ptr<Impl>` does not have this problem because its deleter is stored at creation, but copies then share the data.
@follow Why does the move constructor need the complete type too? :: Because if a constructor throws half-way, the members already built must be destroyed, so the compiler still generates code that destroys the unique_ptr.
@trap Fixing it by switching to a raw pointer.
@key
- incomplete type
- = default in the cpp
- declare the moves again
- how shared_ptr differs

### [ci-crtp] [junior] What is CRTP, and what is it for?
@short
A derived class inherits from a template that takes the derived class itself as its parameter. The base then knows the real type and calls its functions through static_cast, without virtual functions. I use it to share code between classes, such as generating comparison operators, counting the objects of each class, or implementing clone once.
@detail
Unlike virtual functions, `Base<A>` and `Base<B>` are unrelated types, so they cannot share a vector.

Each derived class gets its own copy of the base, so `static` variables in it are separate too. Counting objects per class relies on this.
@follow What replaces CRTP in C++23? :: *Deducing this*: `template <class Self> void f(this Self&& self)`. The base receives the real type of the object without a template parameter on the class.
@trap Saying CRTP fully replaces virtual functions.
@key
- pass yourself to the base
- static_cast, no virtual calls
- shares code
- cannot share a vector

### [ci-type-erasure] [middle] What is type erasure, and how does std::function work?
@short
It hides the real type behind a common interface without making that type inherit from anything. Inside there is an abstract class and a template that implements it for each type; outside is an ordinary class that behaves like a value. std::function does exactly this for function calls. Small lambdas are stored inside it, while large ones are allocated on the heap.
@detail
Many libraries store function pointers instead of virtual functions, saving one trip through the vtable. libstdc++ keeps one pointer for calling and one for copying or destroying.

The same idea appears in `std::any`, the deleter of `shared_ptr`, and `std::move_only_function`.
@follow Why does std::function require a copyable type? :: Because it is copyable itself, so it must be able to copy what is inside. A lambda that captures a `unique_ptr` does not fit; C++23 has `std::move_only_function`.
@trap Confusing it with casting a `void*`.
@key
- no inheritance needed
- hidden interface and a template
- behaves like a value
- small buffer, heap

### [ci-policy] [middle] What is policy-based design, and how does it compare with Strategy?
@short
Behaviour is chosen through template parameters, each a small class, for example how to lock or how to allocate. It is like Strategy but decided at compile time, so it can be inlined and costs no memory when the policy is empty. In return it cannot change at run time, and each combination is a different type, which generates more code.
@detail
```cpp
struct NoLock { void lock() {} void unlock() {} };
template <class T, class Mutex = NoLock> class Queue;   // Queue<int> or Queue<int, std::mutex>
```

Constrain policies with a `concept`, or the compile errors become very long.
@follow Why does shared_ptr not have its Deleter in the type like unique_ptr? :: `shared_ptr` hides the deleter in its control block with type erasure. The type is simpler and pointers are assignable to each other, at the cost of memory and an indirect call.
@trap Turning every choice into a template.
@key
- template parameters
- compile time
- empty policies are free
- one type per combination

### [ci-abi] [senior] You ship a C++ library as a .so. How do you add features without breaking old programs?
@short
Old programs have the object size, the position of every member and the order of the vtable slots compiled in. So I must not add members to a public class, add or reorder virtual functions, or change signatures. I use Pimpl so data lives behind a pointer, add new functions as non-virtual ones, and raise the version when I have to break something.
@detail
Inline functions in headers are part of the ABI as well: the old version already sits inside the user's program.

STL types in a public interface are risky too: `std::string` has two ABIs in libstdc++ (`_GLIBCXX_USE_CXX11_ABI`). The safest boundary is a C-style API with handles.

Tools: `abidiff` compares two .so files, and *symbol versioning* lets you keep old and new functions side by side.
@follow Is it safe to add a virtual function at the end of a class? :: Only if nobody inherits from it. If users have derived classes with virtual functions of their own, the vtable slots shift.
@trap Thinking only about whether the code still compiles, which is the API.
@key
- size, offsets, vtable
- Pimpl
- no new virtual functions
- inline code is part of the ABI

### [ci-choose] [senior] Design a plugin system for image processing. Which technique goes where?
@short
At the plugin boundary I use a pure virtual interface with C-style create and destroy functions, because plugins are separate files that may be built with another compiler version. Inside the program I wrap them with type erasure so they behave like values. In the per-pixel loop I use templates or policies so everything is inlined. The general rule is virtual at the coarse level, templates at the fine level.
@detail
Each virtual call should take **a whole image or a large tile**, not a single pixel.

An object must be destroyed in the module that created it, so a plugin exports both `create` and `destroy`, and the program holds it in a `unique_ptr` whose deleter calls `destroy`. Never unload the library while its objects are alive.
@follow How do you check that a plugin is compatible? :: The plugin exports a function that returns the interface version. The program checks it before calling anything else.
@trap Using one technique at every level.
@key
- virtual interface at the boundary
- templates in the hot loop
- create and destroy in one module
- interface version

## 8. Before you walk into the interview

**Five things to remember**

1. Pimpl: fewer recompiles and a stable ABI. Destructor `= default` in the .cpp.
2. Type erasure: a virtual interface hidden inside, a value outside. `std::function` is the example.
3. CRTP: shared code without virtual calls, but no shared vector.
4. Policy: Strategy at compile time.
5. Virtual at coarse boundaries, templates in hot loops.

**Useful phrases**

| Term | How to use it |
|---|---|
| Pimpl | We use Pimpl to keep the ABI stable. |
| type erasure | std::function is a classic example of type erasure. |
| incomplete type | unique_ptr can't delete an incomplete type. |
| compile-time | CRTP gives you compile-time polymorphism. |
| boundary | Virtual calls are fine at a coarse boundary. |

**Further reading:** [cppreference: PImpl](https://en.cppreference.com/w/cpp/language/pimpl) · [cppreference: CRTP](https://en.cppreference.com/w/cpp/language/crtp) · [Core Guidelines: I.27 Pimpl](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Ri-pimpl)
