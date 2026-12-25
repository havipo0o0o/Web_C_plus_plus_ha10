# SOLID
@hook Everybody can recite the five names. Interviewers believe you only when you can point at code that breaks a principle, say what it costs, and fix it. This lesson goes through each one in that order, and also says when not to bother.

## 1. Definition and how it works

**SOLID** is five principles with one goal: when a requirement changes, as few places as possible need editing.

| Letter | Principle | In plain words | Sign that it is broken |
|---|---|---|---|
| **S** | Single responsibility | each class has one reason to change | "Manager" or "And" in the name, or a UI change that touches billing |
| **O** | Open/closed | add features with new code, touching little old code | the same `switch` on a type in many places |
| **L** | Liskov substitution | a derived class replaces its base without breaking promises | a derived class throws "not supported", callers need `dynamic_cast` |
| **I** | Interface segregation | several small interfaces beat one big one | a class has to write empty functions |
| **D** | Dependency inversion | depend on interfaces, not on concrete classes | no test runs without a real database or network |

```diagram dependency-inversion
1. `OrderService` creates its own `MySqlStore`: changing or testing it means editing it.
2. Extract an interface `Store`. The dependency arrow now points at the interface.
3. **Dependency injection**: the place where the program starts picks the real class and passes it in.
4. In tests, pass a fake. `OrderService` does not know and does not change.
```

### S: one reason to change

"One responsibility" does not mean one function. Ask: **who will request changes to this class?** If accounting wants a new tax rule, the UI team wants a new print layout, and both edit the same `Invoice` class, it has two reasons to change. Split the calculation from the printing.

### O: a new type without touching the caller

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Discount {                                 // the extension point
    virtual ~Discount() = default;
    virtual double apply(double price) const = 0;
};
struct Percent : Discount {
    double p;
    explicit Percent(double x) : p(x) {}
    double apply(double price) const override { return price * (1 - p / 100); }
};
struct Fixed : Discount {                         // added later, total() is untouched
    double amount;
    explicit Fixed(double x) : amount(x) {}
    double apply(double price) const override { return price > amount ? price - amount : 0; }
};

double total(double price, const std::vector<std::unique_ptr<Discount>>& rules) {
    for (const auto& r : rules) price = r->apply(price);
    return price;
}

int main() {
    std::vector<std::unique_ptr<Discount>> rules;
    rules.push_back(std::make_unique<Percent>(10));
    rules.push_back(std::make_unique<Fixed>(15));
    std::cout << total(200, rules) << "\n";       // 200 -> 180 -> 165
}
```
```output
165
```

No class is closed against every change. You pick the **one direction** that changes most and open that.

### L: a contract, not geometry

A base class promises three things: what it needs as input, what it delivers, and what is always true about the object. A derived class **must not demand more, nor guarantee less**.

```cpp run
#include <iostream>

struct Rectangle {
    virtual ~Rectangle() = default;
    virtual void setWidth(int w) { w_ = w; }
    virtual void setHeight(int h) { h_ = h; }
    int area() const { return w_ * h_; }
protected:
    int w_ = 0, h_ = 0;
};
struct Square : Rectangle {                       // keeps both sides equal
    void setWidth(int w) override { w_ = h_ = w; }
    void setHeight(int h) override { w_ = h_ = h; }
};

int stretch(Rectangle& r) {                       // relies on independent sides
    r.setWidth(5);
    r.setHeight(4);
    return r.area();
}

int main() {
    Rectangle r;
    Square s;
    std::cout << stretch(r) << " " << stretch(s) << "\n";
}
```
```output
20 16
```

It all compiles without a warning. The compiler checks **signatures**, not **promises**.

### I and D: the interface belongs to the user

An interface should be defined by **the side that needs it**, with only the functions that side needs. `OrderService` needs exactly one function, `save`, so `Store` has only `save`, even though MySQL can do a hundred other things. The fake used in tests is then a few lines long.

### Under the hood: the price

- Each virtual interface adds a vtable pointer (8 bytes on a 64-bit machine) to every object, and an indirect call that usually cannot be inlined.
- Each extra layer is one more file for the reader to open.
- Dependency inversion makes **builds faster**: the user includes only the interface, so changing `MySqlStore` does not recompile it.

When the type is known at compile time, you can invert the dependency with a template (`template <class Store>`) and pay no virtual call.

## 2. Usage and pitfalls

- Start with simple code. When you edit it for the **second or third time** in the same direction, split it.
- Pass dependencies through the **constructor**: the signature shows what the class needs, and a constructed object is ready to use.
- Choose how to hold them: a reference if someone else owns it and it lives longer, a `unique_ptr` if this class owns it, a `shared_ptr` only for real sharing.

### Mistake 1: creating dependencies inside a function

```cpp bad
void OrderService::place(const Order& o) {
    MySqlStore store("prod-db:3306");             // cannot be replaced in tests
    if (std::time(nullptr) % 86400 < 3600) return;   // depends on the real clock
    store.save(o);
}
```

The clock, random numbers, files and the network are all dependencies. Pass them in just like the database.

### Mistake 2: a reference to a dead dependency

The class holds a `Store&` but the `Store` is destroyed first: use-after-free. In `main`, declare the dependency **first** and its user **after**, because local variables are destroyed in reverse order.

### Mistake 3: an interface for a single class

`IUserService` has only `UserService`, no test replaces it and nobody plans to. That is an extra file that buys nothing.

### Mistake 4: reading O as "never touch old code"

Fixing bugs and simplifying old code is still part of the job. The principle is about how you **add new variants**.

## 3. Comparison

| | Dependency inversion | Dependency injection | Service locator |
|---|---|---|---|
| What it is | a principle | the technique of passing things in | asking a global place for them |
| Dependencies | point at an interface | visible in the constructor | hidden in function bodies |
| Testing | easy | easy | global state must be rebuilt |

| | Inheritance | Composition |
|---|---|---|
| Relationship | is a | has a |
| Coupling | tight, fixed at compile time | loose, can change at run time |
| Use when | you need polymorphism and can keep the base's promises | everything else |

| Injecting through | Fits when | Price |
|---|---|---|
| a virtual interface | chosen at run time, fakes in tests | a virtual call |
| a template | known at compile time, hot loops | code in headers, longer builds |
| `std::function` | only one behaviour is needed | may allocate on the heap |

## 4. Interview questions

### [sp-solid] [fresher] What is SOLID?
@short
Five design principles: one responsibility per class; open for extension, closed for modification; derived classes can replace the base; small interfaces; and depending on interfaces rather than concrete classes. The common goal is that a changed requirement touches few places. The ones I use most are the first and the last.
@detail
Prepare an example of your own for at least two of them. Interviewers almost always follow up with "for example?".

A compact way to tell it: *class X used to do both A and B; every change to A broke B; I split them; since then changing A never needs B to be retested*.
@follow How does dependency inversion differ from dependency injection? :: Inversion is the principle: depend on an interface. Injection is the technique: pass the dependency in from outside, usually through the constructor.
@trap Reciting the five names without an example.
@key
- five principles
- goal: easy to change
- your own example

### [so-srp] [fresher] How do you know a class has too many responsibilities?
@short
I ask who will request changes to it. If two groups of people have two different reasons, such as how a bill is calculated and how it is printed, I split it. Other signs are functions that fall into groups using different members, or needing a whole database to test one small thing.
@detail
Splitting too far hurts as well: one change opens ten files. The goal is that things that **change together stay together**, which is high cohesion.
@follow Is a 1000-line class always a violation? :: Not necessarily. A long parser with a single reason to change is fine. Length is only a hint to take a look.
@trap "Each class should have only one function."
@key
- one reason to change
- who asks for the change
- cohesion
- do not split too far

### [so-dip] [junior] Why does injecting dependencies make code easier to test?
@short
Because the class no longer creates its database, network or clock, but receives them through the constructor as interfaces. In a test I pass an in-memory fake, so the test is fast, needs no server, and can force awkward situations such as a lost connection. In production, main passes in the real one.
@detail
The only place that knows concrete classes should be close to `main`, often called the *composition root*.

In C++ you must also say who owns it: with a `Store&`, the `Store` must live longer; with a `unique_ptr<Store>`, this class owns it.
@follow What if you do not want virtual calls? :: Use a template: `OrderService<Store>`. The type is chosen at compile time and can be inlined, but the code has to live in a header and each type generates its own copy.
@trap Forgetting to mention the lifetime of the injected object.
@key
- through the constructor
- a fake in tests
- main picks the real class
- who owns it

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

### [so-ocp] [middle] You see a switch on an object's type in many places. What do you do?
@short
If new types are added often, I move the varying part into a virtual function of each class, so a new type is just a new class. If the types are fixed but new operations keep coming, I keep a closed set with an enum class or a variant, because the compiler points out what I forgot. If the switch exists once and rarely changes, I leave it alone.
@detail
What matters is the direction of change: virtual functions for new **types**, `variant` with `visit` for new **operations**.

With a `switch` on an `enum class`, drop the `default` branch so `-Wswitch` warns when a new value is not handled.
@follow Why not prepare extension points for everything? :: Because a wrong guess costs effort, makes the code harder to read, and still has to be changed when the real requirement arrives. Wait for a real change, then split.
@trap Every switch is bad.
@key
- which direction changes
- virtual functions for new types
- variant for new operations
- do not guess ahead

### [so-isp] [middle] What does interface segregation give you in C++, concretely?
@short
Three things. An implementing class need not write empty functions for things it cannot do. Fakes in tests get shorter. And users depend on less, so fewer files recompile when an interface gains a function. A C++ class can inherit from several pure interfaces, so splitting loses nothing.
@detail
Say `Printer` has `print`, `scan` and `fax`. A cheap printer has to throw in `scan`, which also breaks Liskov. Split it into `Printer` and `Scanner`; an all-in-one device implements both.

Each extra interface usually costs one more vtable pointer in the object.
@follow What about one function per interface? :: If the user needs a single function, `std::function` is simpler. Functions that are always used together belong in the same interface.
@trap Only saying "smaller is cleaner".
@key
- no empty functions
- short fakes
- fewer recompiles
- several interfaces per class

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

### [so-overdo] [senior] When does applying SOLID make code worse?
@short
When abstraction comes before the need: an interface with one class, a factory that creates one type, or pieces so small that following one flow means opening ten files. In a hot loop, virtual calls also block inlining and scatter the data. I keep the code direct first, and split only for a real change or to make a test possible.
@detail
A question to decide: *which change that has already happened does this layer absorb, or which test is impossible without it?* If there is no answer, you do not need it yet.
@follow How do you split without losing speed? :: Put the virtual boundary at a coarse level, such as one call per array instead of per element, or use a template in the hot part.
@trap Treating SOLID as a law for every line.
@key
- interfaces with one class
- too many layers
- virtual calls in hot loops
- split on a real need

## 5. Before you walk into the interview

**Five things to remember**

1. The common goal of SOLID: a changed requirement edits few places.
2. S: ask "who will request changes to this class?".
3. L: demand no more and promise no less than the base. The compiler does not check it for you.
4. D: the user defines the interface, it comes in through the constructor, and ownership is clear.
5. Be able to say when a split is **not** needed.

**Useful phrases**

| Term | How to use it |
|---|---|
| responsibility | This class has more than one reason to change. |
| dependency injection | I inject the clock so I can test it. |
| to decouple | The interface decouples the two modules. |
| to violate | Square violates the Liskov principle here. |
| over-engineering | One interface per class would be over-engineering. |

**Further reading:** [Core Guidelines: Classes](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-class) · [Core Guidelines: Interfaces](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-interfaces)
