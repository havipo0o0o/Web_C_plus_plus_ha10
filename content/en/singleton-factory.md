# Singleton, Factory, Builder, Prototype
@hook These four patterns are all about **creating objects**. Each solves a different problem that comes up when you do.

## Overview

Normally you create an object by calling its constructor: `Circle c(5);`. That is fine in most cases. You need a pattern only when you run into one of these four problems:

```map
Singleton :: The whole program may have only one object.
Factory :: You learn which kind to create only at run time.
Builder :: Too many parameters that are easy to mix up.
Prototype :: You must copy an object without knowing its real type.
```

Four pictures to remember them by:

- **Singleton**: the company stamp. There is only one, and everybody has to use that one.
- **Factory**: a drinks counter. You say the name, and the people behind the counter prepare it. You do not need the recipe.
- **Builder**: the order form for a birthday cake. You fill in named fields, and at the end somebody checks the form before baking.
- **Prototype**: a key-cutting machine. It does not need to know what lock it is for: hand over a sample and get an identical key.

Take them one at a time. For each pattern, remember the **problem** first and the code second.

## 1. Singleton

### What it is

**The problem:** some things should exist only once, such as a logger, and many places need them.

**The solution:** the class keeps its only object itself and hands it out through a `static` function. The constructor is `private`, so nobody can create another.

### How to use it

```cpp run
#include <iostream>

class Logger {
public:
    static Logger& instance() {
        static Logger one;                     // created on the first call
        return one;
    }
    void write(const char* s) { std::cout << ++count_ << ": " << s << "\n"; }

    Logger(const Logger&) = delete;            // no second copy
    Logger& operator=(const Logger&) = delete;
private:
    Logger() = default;
    int count_ = 0;
};

int main() {
    Logger::instance().write("start");
    Logger::instance().write("done");          // still the same object
}
```
```output
1: start
2: done
```

Every part has a reason:

- `static Logger one;` sits **inside the function**, so it is created at the first call, and only once.
- It returns a **reference**, not a pointer: callers do not have to think about `nullptr` or `delete`.
- The constructor is `private` and copying is `= delete`: neither `Logger x;` nor `auto x = Logger::instance();` compiles. Without the `= delete` line, the second one would silently create a second logger.
- The numbers go on, `1` and then `2`: both calls use the same object.

This is the **Meyers** style, the standard way since C++11.

### Under the hood

```diagram singleton-first
1. Before the first call there is only a **flag** equal to 0. The object does not exist yet.
2. The first call: the flag is 0, so the constructor runs. Another thread arriving now has to wait.
3. Later calls: the flag is 1, so it returns at once. The only cost is reading the flag.
```

The compiler generates this flag. That is why a local `static` variable is safe when several threads make the first call together.

Note that only the **creation** is safe. If two threads call `write`, then `++count_` is still a [data race](#/en/l/race-mutex). To be used from several threads, `Logger` needs a mutex inside.

### When to use it

Rarely: a logger, or something tied to a single piece of hardware. If the reason is "handy because I can call it anywhere", **do not use it**: it is a global variable in disguise and hard to replace in tests. Create one object in `main` and pass it down:

```cpp good run
#include <iostream>
#include <string>
#include <vector>

struct Logger {  // an ordinary class, not a singleton
    std::vector<std::string> lines;
    void write(const std::string& s) { lines.push_back(s); }
};
class Order {
public:
    // the constructor shows that it needs a Logger
    explicit Order(Logger& log) : log_(log) {}
    void pay() { log_.write("paid"); }
private:
    Logger& log_;
};

int main() {
    Logger log;  // still only one, because main creates only one
    Order(log).pay();
    // easy to check in a test
    std::cout << log.lines.size() << " " << log.lines[0] << "\n";
}
```
```output
1 paid
```

With a singleton, `Order` calls `Logger::instance()` somewhere inside a function body. From outside you cannot see it, one test leaves data behind for the next, and you cannot swap in a fake logger. This is the D in [SOLID](#/en/l/solid-patterns).

### Common mistakes

**Writing double-checked locking yourself:**

```cpp bad
static Logger* p = nullptr;
Logger* get() {
    if (!p) {                          // an unsynchronised read: data race
        std::lock_guard g(m);
        if (!p) p = new Logger();
    }
    return p;
}
```

It is wrong because `p` is not `atomic`. Another thread may see a non-null `p` **before** the constructor has finished writing its data, and use a half-built object ([the atomics lesson](#/en/l/atomics-memory-order)). A local `static` is enough.

**Using another singleton in a destructor.** `static` objects are destroyed in the reverse of the order in which they were completed, so the one you need may already be dead. To avoid it, call `Logger::instance()` in the constructor of the class that needs it. The logger is then completed first and destroyed last.

## 2. Factory

### What it is

**The problem:** you learn which kind you need only at run time, for example by reading `"circle"` from a file. If every place writes `if (kind == "circle") …`, adding a kind means editing all of them.

**The solution:** put the creation into **one function**. The caller passes a name and receives a pointer to the base class.

### How to use it

```cpp run
#include <iostream>
#include <memory>
#include <string>

struct Shape {
    virtual ~Shape() = default;  // required: deleted through the base
    virtual double area() const = 0;
};
struct Circle : Shape { double area() const override { return 3.14; } };
struct Square : Shape { double area() const override { return 1; } };

// this is the factory
std::unique_ptr<Shape> makeShape(const std::string& kind) {
    if (kind == "circle") return std::make_unique<Circle>();
    if (kind == "square") return std::make_unique<Square>();
    return nullptr;                                    // unknown kind
}

int main() {
    auto s = makeShape("circle");                      // never mentions Circle
    if (s) std::cout << s->area() << "\n";
}
```
```output
3.14
```

- `main` only knows `Shape`. The classes `Circle` and `Square` may live in another file, and `main` does not have to include it.
- A name that is not in the list gives `nullptr`, so check `if (s)`. If a wrong name is a serious error (a broken configuration), throwing an exception that contains the name makes it easier to find.
- To add a `Triangle`, only `makeShape` has to change.

### Under the hood

The function returns a `unique_ptr` because the object is on the **heap**: `Circle` and `Square` differ in size, and the caller does not know which it will be, so it cannot sit on the stack. The `unique_ptr` makes it clear that whoever receives it owns it.

### When to use it

- The kind of object depends on configuration, a file or the user.
- You want to hide the concrete classes from their users.

When there are many kinds, or new ones arrive often, replace the chain of `if` with a `map` from names to creator functions, called a **registry**:

```diagram factory-registry
1. The caller supplies only a name, for example read from a config file.
2. The factory looks the name up in a `map` of creator functions.
3. The creator builds the right class and returns a `unique_ptr<Shape>`: the caller owns the object.
4. A new kind is one more registration line. The factory and the caller do not change.
```

A registry is the O in [SOLID](#/en/l/solid-patterns): new kinds arrive as new code. You will write one yourself in the coding practice at the end of the page.

### Common mistakes

**Returning a raw pointer.** The caller cannot tell whether to `delete` it. Some forget, others `delete` it twice.

**A base class without a virtual destructor.** Deleting a `Circle` through a `Shape*` is UB. Usually the part that belongs to `Circle` is never cleaned up, for example a `std::vector` inside it leaks ([the vtable lesson](#/en/l/virtual-vtable)).

**Using a factory when you already know the kind.** Writing `makeShape("circle")` where `Circle c;` would do trades a compile error for a run-time error: if you mistype `"cirle"`, the compiler cannot tell.

**Self-registration with global variables in a static library.** If nobody refers to that file, the linker drops it and the kind disappears. Register explicitly in a function.

## 3. Builder

### What it is

**The problem:** `Request("api.dev", 443, true, false, 30)`. You cannot tell what `true` means, and swapping two arguments is easy.

**The solution:** a helper object receives each parameter **by name**, then `build()` checks them and creates the real object.

### How to use it

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>

struct Request {
    std::string host;
    int timeout;
};

class RequestBuilder {
public:
    // returns *this for chaining
    RequestBuilder& host(std::string h) { host_ = std::move(h); return *this; }
    RequestBuilder& timeout(int s) { timeout_ = s; return *this; }
    Request build() const {
        // checked in one place
        if (host_.empty()) throw std::invalid_argument("host is required");
        return {host_, timeout_};
    }
private:
    std::string host_;
    int timeout_ = 30;  // the default
};

int main() {
    Request r = RequestBuilder().host("api.dev").timeout(5).build();
    std::cout << r.host << " " << r.timeout << "\n";
    try {
        RequestBuilder().timeout(5).build();  // no host
    } catch (const std::invalid_argument& e) {
        std::cout << e.what() << "\n";
    }
}
```
```output
api.dev 5
host is required
```

Compared with `Request("api.dev", 443, true, false, 30)`, the line `RequestBuilder().host("api.dev").timeout(5).build()` reads like a sentence. And if `host` is missing you find out **right where the object is created**, not minutes later when sending fails somewhere else.

`timeout_` has the default value 30, so whoever does not care does not have to mention it.

### Under the hood

Each function returns `*this` by **reference**, so the whole chain works on one builder without a single copy. The temporary builder lives until the end of the statement, long enough for `build()` to run.

### When to use it

- Many optional parameters **and** they must be checked against each other.
- If you only want names and no checks, C++20 has something shorter called *designated initializers*:

```cpp run
#include <iostream>
#include <string>

struct Request {
    std::string host = "localhost";
    int port = 443;
    int timeout = 30;
};

int main() {
    Request r{.host = "api.dev", .timeout = 5};   // port keeps its default
    std::cout << r.host << " " << r.port << " " << r.timeout << "\n";
}
```
```output
api.dev 443 5
```

The names must appear in **the order of declaration** in the struct. In modern C++ this is all you need in most cases, without any Builder class.

### Common mistakes

**Returning a copy instead of a reference.** All it takes is one missing `&`:

```cpp bad run
#include <iostream>

class Builder {
public:
    // missing &: returns a copy
    Builder timeout(int s) { timeout_ = s; return *this; }
    int build() const { return timeout_; }
private:
    int timeout_ = 30;
};

int main() {
    Builder b;
    b.timeout(5).timeout(10);          // the 10 goes into a copy and is lost
    std::cout << b.build() << "\n";
}
```
```output
5
```

When everything is written in one line up to `build()`, the bug stays hidden. It only shows when somebody splits the chain into several lines.

**Letting a wrong configuration through.** A Builder whose `build()` checks nothing is just a longer way to write the same thing. Check the **relations** between parameters as well, for example that encryption is only on when there is a certificate.

**Keeping a `string_view` to a temporary string.** The string dies before `build()` runs. Take a `std::string` by value.

## 4. Prototype

### What it is

**The problem:** you have a `Shape* s` and need a copy. But is it a `Circle` or a `Square`? Constructors cannot be virtual, so you cannot copy it correctly from outside.

**The solution:** ask the object to copy itself, through a virtual function `clone()`.

### How to use it

```cpp run
#include <iostream>
#include <memory>

struct Shape {
    virtual ~Shape() = default;
    virtual std::unique_ptr<Shape> clone() const = 0;
    virtual void print() const = 0;
};
struct Circle : Shape {
    int r;
    explicit Circle(int x) : r(x) {}
    std::unique_ptr<Shape> clone() const override {
        return std::make_unique<Circle>(*this);  // here we know we are a Circle
    }
    void print() const override { std::cout << "circle " << r << "\n"; }
};

int main() {
    std::unique_ptr<Shape> a = std::make_unique<Circle>(5);
    auto b = a->clone();  // no need to know the real type
    a.reset();
    b->print();  // the copy lives on its own
}
```
```output
circle 5
```

Inside `Circle::clone`, `*this` is certainly a `Circle`, so `make_unique<Circle>(*this)` calls the right copy constructor. Each subclass knows how to copy itself, and the virtual call finds that subclass.

### Under the hood

```diagram clone-slice
1. `s` has the type `Shape*` but points to a complete `Circle`.
2. Copying as the base type (possible when `Shape` is not abstract) copies only the `Shape` part, and `r` is **cut off** (slicing).
3. `s->clone()` is a virtual call: it reaches `Circle::clone` and copies the whole object.
```

Copy it the wrong way to see the part that is cut off:

```cpp bad run
#include <iostream>
#include <memory>

struct Animal {
    virtual ~Animal() = default;
    virtual const char* name() const { return "some animal"; }
};
struct Cat : Animal { const char* name() const override { return "cat"; } };

int main() {
    std::unique_ptr<Animal> a = std::make_unique<Cat>();
    auto b = std::make_unique<Animal>(*a);       // copies only the Animal part
    std::cout << a->name() << " -> " << b->name() << "\n";
}
```
```output
cat -> some animal
```

The copy is no longer a cat. To rule this mistake out, give the base class at least one pure virtual function, because then nobody can create an `Animal` any more.

### When to use it

- Copying a vector of pointers to a base class, such as a drawing with many shapes.
- You have a sample object and want to duplicate it and then adjust the copy.

### Common mistakes

**A new derived class without its own `clone()`.** If it inherits from a class that already has one, the old version runs and you get back the **parent type**. The compiler does not warn you. One short test per subclass catches it: call `clone()` and compare the `typeid` of the two objects.

**A shallow `clone()`.** The default copy constructor copies raw pointers as they are, so both objects share the same memory. With `std::vector` and `std::string` as members this does not happen ([Rule of Five](#/en/l/copy-rule-of-five)).

## 5. Putting it together

| Pattern | Problem | How to spot it | In C++ you write |
|---|---|---|---|
| Singleton | only one object allowed | a logger, a single piece of hardware | a `static` in a function |
| Factory | the kind is not known yet | chains of `if (kind == …)` in many places | a function returning `unique_ptr<Base>` |
| Builder | many parameters | calls with `true, false, 30` | functions returning `*this`, then `build()` |
| Prototype | copying when only the base is known | copying a `vector<unique_ptr<Base>>` | a virtual `clone()` |

**Four forms of factory**, from simple to complex. Start with the first:

| Form | What it is | When |
|---|---|---|
| Free function | `makeShape(kind)` | by default |
| Registry | a `map` from names to creators | plugins, frequent new kinds |
| Factory method | a virtual function that lets derived classes choose the type | frameworks others extend |
| Abstract factory | an interface that creates a whole **set** of objects | objects that must belong to one family |

**Factory or Builder?** The two are often asked about together:

- A Factory answers "**which kind**?": it produces different classes, usually in one call.
- A Builder answers "**configured how**?": it produces one class, in several steps.

**Used together.** A registry can hold ready-made **sample objects** instead of creator functions: the Factory finds one by name and the Prototype duplicates it.

```cpp run
#include <iostream>
#include <map>
#include <memory>
#include <string>

struct Enemy {
    std::string name;
    int hp;
    std::unique_ptr<Enemy> clone() const { return std::make_unique<Enemy>(*this); }
};

class Spawner {                                                 // Factory
public:
    void add(const std::string& key, Enemy sample) { samples_[key] = std::move(sample); }
    std::unique_ptr<Enemy> make(const std::string& key) const {
        auto it = samples_.find(key);
        return it == samples_.end() ? nullptr : it->second.clone();   // Prototype
    }
private:
    std::map<std::string, Enemy> samples_;
};

int main() {
    Spawner s;
    s.add("orc", {"Orc", 50});
    auto a = s.make("orc"), b = s.make("orc");
    a->hp -= 20;  // b is not affected
    std::cout << a->hp << " " << b->hp << " " << (s.make("elf") == nullptr) << "\n";
}
```
```output
30 50 1
```

## 6. Interview questions

### [sp-singleton] [fresher] Write a thread-safe singleton in C++.
@short
I use the Meyers style: a static function that returns a reference to a local static variable. Since C++11 its initialization is safe when several threads call it. The constructor is private, and copying and assignment are deleted. Only the creation is safe; the data inside still needs its own synchronization.
@detail
There is no need for hand-written double-checked locking. The old version without atomics is wrong because instructions can be reordered.
@follow What are the drawbacks of a singleton? :: It is global state: hidden dependencies, hard to test, and it may be used after destruction while the program exits.
@trap Writing if (!p) p = new … without synchronization.
@key
- a local static
- C++11 makes initialization safe
- private, deleted copies
- the data still needs a lock

### [sf-builder] [fresher] What problem does Builder solve?
@short
When an object has many parameters, especially optional ones of the same type, it is easy to pass them in the wrong order. A builder sets each value by name, uses defaults for the rest, and checks everything once in build. So a half-built object never exists.
@detail
The setters return `Builder&` so calls can be chained. `build()` usually moves the data out, so the builder is not reused afterwards.
@follow Is there something shorter in C++20? :: Designated initializers for a struct: `{.host = "x", .timeout = 5}`. Much shorter, but it does not check constraints between parameters.
@trap Using a builder for a class with two parameters.
@key
- many optional parameters
- set by name
- validated in build
- designated initializers

### [sp-factory] [junior] What is the factory pattern, and what should it return in C++?
@short
It is a function or class dedicated to creating objects, so callers know only the interface and not the concrete class. I return a unique_ptr to the base class, because it says clearly that the caller owns the object, and it can become a shared_ptr if needed. The base class must have a virtual destructor.
@detail
An extended version: a map from a name to a creator function, so new modules register themselves without changing the factory.
@follow When do you not need a factory? :: When there is only one class and no plan to replace it. Then a direct make_unique is easier to read.
@trap Returning a raw pointer without saying who deletes it.
@key
- separates creation
- unique_ptr to the base
- virtual destructor

### [sf-clone] [junior] You only have a pointer to the base class. How do you copy the object correctly?
@short
I add a virtual clone function to the base, and each derived class returns a copy of itself with make_unique and its copy constructor. A constructor cannot be virtual, because creating an object requires knowing its exact type. Copying or assigning through the base would slice off the derived part.
@detail
`unique_ptr` does not support covariant return types, so `clone()` in the derived class is still declared as returning `unique_ptr<Base>`.

A common trap: a grandchild class forgets to override `clone()`, and you get a copy of its parent instead.
@follow How do you avoid writing clone in every class? :: Use CRTP: an intermediate `Cloneable<Derived>` implements clone once with `static_cast<const Derived&>(*this)`.
@trap Copying through a base reference: `Base b = *p;`.
@key
- a virtual clone
- constructors cannot be virtual
- slicing
- returns unique_ptr to the base

### [sf-static-guard] [middle] Why is a local static thread-safe, and does it cost anything?
@short
C++11 requires it: if several threads arrive, one initializes while the others wait. Compilers implement it with a flag: the first time it locks through a guard function, and later calls only read the flag and move on, so it is almost free. If the constructor throws, the flag stays unset and the next call tries again.
@detail
On Linux these are `__cxa_guard_acquire` and `__cxa_guard_release` from the Itanium C++ ABI. The flag is read with acquire ordering, which on x86 is a plain `mov`.

If the initial value is a constant, no flag is needed at all.
@follow What if the initialization recursively calls the same function? :: That is undefined behaviour. With GCC the program typically hangs or throws `recursive_init_error`.
@trap "Every call to instance() has to lock a mutex."
@key
- guaranteed by C++11
- a guard flag
- later calls only read it
- retried after an exception

### [sf-registry] [middle] Design a factory where new types need no change to old code.
@short
I use a registry: a map from a name to a creator, a std::function that returns a unique_ptr to the base. Each module calls a register function with its name. The factory only looks things up, so new types never touch it. I decide explicitly that duplicates are rejected, and whether an unknown name returns null or reports an error.
@detail
Use `find` rather than `operator[]`, because `[]` inserts an empty element and calling an empty `std::function` throws `bad_function_call`.

If registration happens from several threads at run time you need a lock. If everything registers at startup, the map is read-only afterwards and needs none.
@follow What are the risks of self-registration through a global in each file? :: The initialization order across files is unspecified, so the map must be a local static. And the linker may drop a file in a static library because nothing refers to it.
@trap Keeping a long if-else chain and calling it open/closed.
@key
- map from name to creator
- registered from outside
- duplicates and unknown names
- find, not []

### [sf-destroy-order] [senior] What can go wrong with singletons when the program exits?
@short
Static objects are destroyed in the reverse order of completed construction. If one singleton uses another in its destructor and that one is already gone, it uses a dead object. I fix it by calling the other's instance in the constructor of the one that uses it, so it is completed first. Or I never destroy it on purpose, if it has nothing important to clean up.
@detail
"Never destroy" looks like this: `static Logger& l = *new Logger;`. The memory is still reachable, so LeakSanitizer stays quiet. The price is that the destructor never runs, so buffered data may not be written.

A background thread still alive when `main` ends hits exactly the same bug: it uses the singleton during or after its destruction.
@follow How do you avoid it entirely? :: Do not use singletons: create the objects in main in a clear order, pass them down, and join every thread before main ends.
@trap "The program is exiting anyway, so it does not matter."
@key
- destroyed in reverse order
- use after destruction
- create the dependency first
- background threads

### [sf-replace-singleton] [senior] A project has singletons everywhere. How do you remove them gradually so you can test?
@short
Not all at once. For each class I need to test, I add a constructor parameter that takes an interface and defaults to the singleton, so existing callers do not change. Tests pass a fake. Then I remove the defaults step by step and move creation up to main. In the end instance is called in one place only.
@detail
```cpp
explicit Report(Clock& c = SystemClock::instance()) : clock_(c) {}
```

This intermediate step is safe because production behaviour does not change. In code review, reject any new call to `instance()`.
@follow Is a setInstanceForTest function acceptable? :: As a stopgap, yes, but it is still global state: parallel tests collide, and forgetting to restore the old one breaks the next test.
@trap Rewriting everything in one merge.
@key
- one class at a time
- a constructor with a default
- move creation up to main
- no new calls

## 7. Before you walk into the interview

**Five things to remember**

1. Singleton: a local `static` with copying deleted. Only the initialization is safe.
2. A factory returns `unique_ptr<Base>`, and `Base` needs a virtual destructor.
3. A registry is a `map` from name to creator. Look up with `find`.
4. Builder for many optional parameters. Validate in `build()`.
5. `clone()` exists because constructors cannot be virtual.

**Useful phrases**

| Term | How to use it |
|---|---|
| to instantiate | The caller doesn't know which class is instantiated. |
| ownership | Returning unique_ptr makes ownership explicit. |
| registry | New types add themselves to a registry. |
| lazy initialization | A local static gives you lazy initialization. |
| mandatory | build() checks that the mandatory fields are set. |

**Further reading:** [Core Guidelines I.3: avoid singletons](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Ri-singleton) · [cppreference: static local variables](https://en.cppreference.com/w/cpp/language/storage_duration)
