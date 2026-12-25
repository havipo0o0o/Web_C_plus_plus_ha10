# Singleton, Factory, Builder, Prototype
@hook These four patterns answer one question: who creates an object, when, and who keeps it. In C++ the answer always involves ownership, so an interviewer asking about factories is really asking about unique_ptr and virtual destructors.

## 1. Definition and how it works

| Pattern | Problem | In C++ |
|---|---|---|
| **Singleton** | only one object may exist, used in many places | a `static` local variable in a function |
| **Factory** | the caller should not know the concrete class | a function returning `std::unique_ptr<Base>` |
| **Builder** | many optional parameters that are easy to mix up | a helper object, chained calls, `build()` at the end |
| **Prototype** | copying an object when you only have a pointer to its base | a virtual `clone()` |

```diagram factory-registry
1. The caller supplies only a name, for example read from a config file.
2. The factory looks the name up in a `map` of creator functions.
3. The creator builds the right class and returns a `unique_ptr<Shape>`: the caller owns the object.
4. A new kind is one more registration line. The factory and the caller do not change.
```

### The Meyers singleton

```cpp run
#include <iostream>

class Config {
public:
    static Config& instance() {
        static Config c;               // created on first use, thread-safe since C++11
        return c;
    }
    Config(const Config&) = delete;
    Config& operator=(const Config&) = delete;
    int volume = 5;
private:
    Config() { std::cout << "created\n"; }
};

int main() {
    std::cout << "start\n";
    Config::instance().volume = 7;
    std::cout << Config::instance().volume << "\n";
}
```
```output
start
created
7
```

**Under the hood:** the compiler adds a flag next to `c`. Every call reads the flag. If the object is not initialized yet, `__cxa_guard_acquire` lets exactly one thread run the constructor while others wait. Later calls cost one flag read and a well-predicted branch, so they are nearly free. The destructor is registered to run when the program exits.

### Factory: separating "create" from "use"

```cpp run
#include <iostream>
#include <memory>
#include <string>

struct Logger {
    virtual ~Logger() { std::cout << "closed\n"; }     // without virtual, deleting through the base is UB
    virtual void write(const std::string& s) = 0;
};
struct ConsoleLogger : Logger {
    void write(const std::string& s) override { std::cout << "[console] " << s << "\n"; }
};
struct NullLogger : Logger {
    void write(const std::string&) override {}
};

std::unique_ptr<Logger> makeLogger(const std::string& kind) {
    if (kind == "console") return std::make_unique<ConsoleLogger>();
    return std::make_unique<NullLogger>();             // never returns null
}

int main() {
    auto log = makeLogger("console");
    log->write("hello");
}
```
```output
[console] hello
closed
```

`NullLogger` is a **Null Object**: a version that does nothing, so callers do not need `if (log)` everywhere.

### Builder: names instead of positions

`Request("api.dev", 443, true, false, 30)`: nobody remembers what `true` means. A builder names each parameter and validates once at the end.

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>

class Request {
public:
    class Builder;
    std::string text() const { return (tls_ ? "https://" : "http://") + host_ + " " + std::to_string(timeout_) + "s"; }
private:
    Request() = default;                               // only Builder can create one
    std::string host_;
    int timeout_ = 30;
    bool tls_ = true;
};

class Request::Builder {
public:
    Builder& host(std::string h) { r_.host_ = std::move(h); return *this; }
    Builder& timeout(int s) { r_.timeout_ = s; return *this; }
    Builder& tls(bool on) { r_.tls_ = on; return *this; }
    Request build() {                                  // everything is checked once, here
        if (r_.host_.empty()) throw std::invalid_argument("host is required");
        return std::move(r_);
    }
private:
    Request r_;
};

int main() {
    std::cout << Request::Builder().host("api.dev").timeout(5).build().text() << "\n";
    try {
        Request::Builder().tls(false).build();
    } catch (const std::invalid_argument& e) {
        std::cout << e.what() << "\n";
    }
}
```
```output
https://api.dev 5s
host is required
```

Since C++20, **designated initializers** can replace a builder when all you need is names: `connect({.host = "api.dev", .timeout = 5})`. A builder is still worth it when parameters must be checked against each other or the object is assembled in several steps.

### Prototype: a constructor cannot be virtual

Given a `const Shape& s`, you do not know the real class to copy. A virtual `clone()` lets the object copy itself:

```cpp
std::unique_ptr<Shape> clone() const override { return std::make_unique<Circle>(*this); }
```

## 2. Usage and pitfalls

- The default for a factory: return `std::unique_ptr<Base>`. A caller that needs sharing converts it to a `shared_ptr`.
- For an unknown name, return `nullptr` if that is normal, or throw if it is a configuration error. Pick one and document it.
- If the program needs "one object", create **one** in `main` and pass it down. Keep singletons for truly global things such as a logger.

### Mistake 1: hand-written double-checked locking

```cpp bad
static Config* p = nullptr;
Config* get() {
    if (!p) {                          // unsynchronised read: a data race
        std::lock_guard g(m);
        if (!p) p = new Config();      // another thread may see p before the object is built
    }
    return p;
}
```

`p` is not `atomic`, so this is undefined behaviour. A local `static` is enough.

### Mistake 2: singletons using each other at exit

`static` objects are destroyed in the reverse order of **completed construction**. If the destructor of `Cache` logs something and `Logger` was created after `Cache`, `Logger` dies first: use after destruction. The fix is to call `Logger::instance()` in the constructor of `Cache`, so `Logger` is completed first.

### Mistake 3: self-registration dropped by the linker

"Each .cpp file registers itself through a global variable" can silently stop working in a **static library**: if nothing refers to that file, the linker never pulls it in. Register explicitly in a function, or use `--whole-archive`.

### Mistake 4: a builder that keeps a temporary string

A builder function that takes a `std::string_view` or `const char*` and stores it: the temporary dies before `build()`. Take a `std::string` by value and `std::move` it.

## 3. Comparison

| | Local static (Meyers) | Global variable | Passed from main |
|---|---|---|---|
| Created | on first use | before `main`, order across files unspecified | when you decide |
| Thread-safe creation | yes | usually no issue, since it is before `main` | up to you |
| Testing | hard to replace | hard to replace | easy |

| | Factory function | Factory method | Abstract factory | Registry |
|---|---|---|---|---|
| What it is | a free function | a virtual function where derived classes pick the type | an interface that creates a **family** of objects | a `map` from name to creator |
| Use when | by default | a framework users extend | objects must belong together | plugins, names from configuration |

| | Constructor with many parameters | Struct with designated init | Builder |
|---|---|---|---|
| Readable at the call | poor | good | good |
| Validation | yes | none by itself | yes, in `build()` |
| Code to write | little | least | most |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
