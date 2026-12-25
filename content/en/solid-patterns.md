# SOLID and design patterns
@hook Interviewers do not need you to recite 23 patterns. They want to hear what problem you had, why you chose that solution and what it cost. This lesson focuses on the patterns used most in C++ and their object lifetime traps.

## 1. Definition and how it works

**SOLID** is five principles that keep code easy to change:

| Letter | Principle | In plain words |
|---|---|---|
| **S** | Single responsibility | each class has one reason to change |
| **O** | Open/closed | add features with new code, touching little old code |
| **L** | Liskov substitution | a derived class works wherever the base is expected, without breaking its promises |
| **I** | Interface segregation | several small interfaces beat one big one |
| **D** | Dependency inversion | depend on interfaces, not on concrete classes |

A **design pattern** is a shared name for the solution to a recurring problem.

```diagram dependency-inversion
1. `OrderService` creates its own `MySqlStore`: changing or testing it means editing it.
2. Extract an interface `Store`. The dependency arrow now points at the interface.
3. **Dependency injection**: the place where the program starts picks the real class and passes it in.
4. In tests, pass a fake. `OrderService` does not know and does not change.
```

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Store {                                   // the interface
    virtual ~Store() = default;
    virtual void save(const std::string& order) = 0;
};

class OrderService {
public:
    explicit OrderService(Store& store) : store_(store) {}   // injected, not created here
    void place(const std::string& item) { store_.save("order:" + item); }
private:
    Store& store_;
};

struct FakeStore : Store {                       // used in tests
    std::vector<std::string> saved;
    void save(const std::string& order) override { saved.push_back(order); }
};

int main() {
    FakeStore fake;
    OrderService service(fake);
    service.place("book");
    std::cout << fake.saved.size() << " " << fake.saved[0] << "\n";
}
```
```output
1 order:book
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
    Config::instance().volume = 7;
    std::cout << Config::instance().volume << "\n";
}
```
```output
created
7
```

### Under the hood: what flexibility costs

An interface with virtual functions adds a vtable pointer to each object and one indirect call that is hard to inline. Usually it does not matter. In a hot loop, consider choosing the type at compile time with a template, or `std::variant`.

## 2. Usage and pitfalls

- **Factory**: the caller does not need to know the concrete class. Return `std::unique_ptr<Base>`.
- **Strategy**: switch the algorithm at run time. In modern C++ a `std::function` is often enough.
- **Observer**: tell several parties when something happens.
- **RAII, pimpl, CRTP**: the patterns specific to C++, asked about more often than the GoF book.
- Add a pattern only for a real problem. One clear `if` beats a factory with a single class.

### Mistake 1: an observer pointing to a destroyed object

The list holds raw pointers and a listener is destroyed without unregistering: the next notification is a use-after-free. Give the listener an RAII connection object that unregisters itself, or hold a `weak_ptr` and `lock()` before calling.

### Mistake 2: changing the list while notifying

A listener that unregisters itself inside the callback invalidates the iterator. Iterate over a copy.

### Mistake 3: breaking Liskov

The classic example: `Square` inherits from `Rectangle`, and `setWidth` silently changes the height too. Code that was right for `Rectangle` is now wrong. "Is a" in mathematics does not mean you can inherit in code.

### Mistake 4: singletons everywhere

Dependencies are hidden, tests affect each other, and destruction order goes wrong easily. Create one object in `main` and pass it down.

## 3. Comparison

| | Problem it solves | In modern C++ |
|---|---|---|
| Factory | creating objects without knowing the concrete class | a function returning `unique_ptr`, a map from name to creator |
| Strategy | changing how something is done at run time | `std::function`, or a template |
| Observer | telling several parties | signal/slot, RAII connections |
| Decorator | adding behaviour without changing the class | a wrapper with the same interface |
| Adapter | using a library with a different interface | a wrapper class |
| Visitor | adding operations to a fixed set of types | `std::variant` with `std::visit` |
| Pimpl | fewer compile dependencies, a stable ABI | `unique_ptr<Impl>` |

| | Inheritance | Composition |
|---|---|---|
| Relationship | is a | has a |
| Coupling | tight, at compile time | loose, can change at run time |
| Use when | you really need polymorphism | everything else |

| | Dependency injection | Singleton |
|---|---|---|
| Dependencies | visible in the constructor | hidden in function bodies |
| Testing | pass a fake | hard to replace |
| Cost | passing it through several layers | |

## 4. Interview questions

### [sp-solid] [fresher] What is SOLID?
@short
Five design principles: one responsibility per class; open for extension, closed for modification; derived classes can replace the base; small interfaces; and depending on interfaces rather than concrete classes. The common goal is that a changed requirement touches few places. The ones I use most are the first and the last.
@detail
Prepare an example of your own for at least two of them. Interviewers almost always follow up with "for example?".
@follow How does dependency inversion differ from dependency injection? :: Inversion is the principle: depend on an interface. Injection is the technique: pass the dependency in from outside, usually through the constructor.
@trap Reciting the five names without an example.
@key
- five principles
- goal: easy to change
- your own example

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

### [sp-composition] [junior] Why "prefer composition over inheritance"?
@short
Because inheritance is the tightest coupling: the derived class depends even on details of the base, and the relationship is fixed at compile time. Composition uses only the public interface and can change at run time. I use inheritance when I really need polymorphism and the derived class keeps the promises of the base, not just to reuse code.
@detail
For example, inheriting from `std::vector` to add one function is a bad idea: it has no virtual destructor, and all its functions become part of your interface.
@follow Give an example where inheritance makes classes explode. :: A button with a border, a scrollbar and a shadow: combining them through inheritance needs eight classes. With Decorator or composition you need three parts.
@trap Saying "never use inheritance".
@key
- tight coupling
- can change at run time
- inheritance for polymorphism, not reuse

### [sp-observer] [middle] What needs care when implementing Observer in C++?
@short
The main problem is lifetime: a listener may be destroyed first, leaving a dangling raw pointer in the list. I return an RAII connection object that unregisters when destroyed, or hold a weak_ptr and lock it before calling. A callback may also unregister itself, so I iterate over a copy, and with several threads I never hold the lock while calling back.
@detail
The subject may also be destroyed before the listener, so the connection object must hold a `weak_ptr` to the list, not a raw pointer.
@follow Why not hold a shared_ptr to the listener? :: Because the list would keep it alive forever, and if the listener also holds the subject you get a reference cycle and a leak.
@trap Drawing only the class diagram without mentioning lifetime.
@key
- lifetime, dangling pointers
- RAII connection, weak_ptr
- iterate over a copy
- no lock while calling

### [sp-liskov] [middle] Give an example of breaking Liskov and how to fix it.
@short
Square inherits from Rectangle: setWidth on a Square also changes the height, so a function that sets width 5 and height 4 and expects an area of 20 fails. The derived class broke the promise of the base. I fix it by not letting them inherit from each other and having both implement a Shape interface with area, or by removing the setters so objects never change.
@detail
Other signs: a derived class that throws "not supported", leaves a function empty, or forces callers to `dynamic_cast` for special handling.

The rule: a derived class must not demand more, nor guarantee less, than its base.
@follow What about penguins and the fly function? :: Move flying into its own interface that only birds that fly implement. That is also interface segregation.
@trap Saying "a square is a rectangle, so inheriting is right".
@key
- breaks the base's promise
- Square, Rectangle
- split the interface
- demand no more, guarantee no less

### [sp-virtual-template] [senior] When do you choose virtual interfaces, templates or std::variant for polymorphism?
@short
A virtual interface when the set of types is open: new types or plugins loaded at run time. A template when the type is known at compile time and speed matters, at the cost of code in headers and longer builds. A variant when the set is closed and small: no heap allocation, and the compiler complains if you forget a type. A std::function when you need exactly one behaviour.
@detail
This is the *expression problem*: virtual functions make it easy to add **types** and hard to add **operations**. `variant` with `visit` is the opposite.
@follow Is switching from virtual functions to a variant always faster? :: No. The main gain is contiguous data in a vector. If the types differ a lot in size, the variant wastes memory because it is as large as the biggest one. Measure.
@trap Using one approach for every problem.
@key
- open or closed set of types
- run time or compile time
- heap, inlining
- the expression problem

### [sp-legacy] [senior] You inherit a 5000-line class with no tests. What do you do?
@short
I do not rewrite it right away. First I write tests that record the current behaviour at the outermost level. Then I look for seams: groups of variables and functions that belong together become their own class, and hard dependencies such as the database or the clock become injected interfaces. Small steps, tests always running, merged often. I start with the parts that change most and leave stable ones alone.
@detail
A useful technique is *extract class*, keeping the old class as a shell that calls the new one so users need not change yet.

The git history shows which parts change and break most.
@follow How do you convince your manager? :: Tie it to concrete costs, such as the number of bugs and the time spent there, and do it alongside features instead of asking for a stop of several months.
@trap "Rewrite it from scratch so it is clean."
@key
- test the current behaviour first
- small steps
- separate dependencies
- start where it changes most

## 5. Before you walk into the interview

**Five things to remember**

1. SOLID is about changing fewer places; always bring an example.
2. Depend on interfaces and pass them in from outside.
3. Singleton: a local static; only the initialization is safe.
4. Observer: mind the lifetimes and iterate over a copy.
5. Be able to say when a pattern is **not** needed.

**Useful phrases**

| Term | How to use it |
|---|---|
| responsibility | This class has a single responsibility. |
| dependency injection | I use dependency injection to make it testable. |
| to decouple | The interface decouples the two modules. |
| trade-off | The trade-off is one more level of indirection. |
| over-engineering | A factory here would be over-engineering. |

**Further reading:** [Core Guidelines: Classes](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-class) · [Core Guidelines: Interfaces](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-interfaces) · [Refactoring Guru: Design patterns](https://refactoring.guru/design-patterns)
