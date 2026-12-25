# Strategy, State, Visitor, Template Method
@hook All four patterns deal with one thing: which part of the code changes, and in which direction. This is also where modern C++ differs most from the old books: lambdas, templates and std::variant replace most of the class trees.

## Overview

Every program has parts that **stay the same** and parts that **keep changing**. The four patterns in this lesson are four ways to separate the changing part. The first question is always: **what is changing?**

- **Getting to work**: by motorbike, by bus or on foot. The destination stays, you **choose how to get there**. That is *Strategy*.
- **A fan with three positions**: the same button, but when it is off it goes to speed 1, and at the top speed it turns off. The same action, and the result **depends on the current state**. That is *State*.
- **The person who reads the electricity meters**: the houses stay the same. Today somebody collects money, tomorrow somebody checks the meters. **A new job visits old things**. That is *Visitor*.
- **A printed form**: the sections and their order are fixed, and you only **fill in the blanks**. That is *Template Method*.

```map
Strategy :: Swap the way a job is done.
State :: Behaviour depends on the current state.
Visitor and std::variant :: Add new operations to a fixed set of types.
Template Method :: A fixed frame with blanks for subclasses.
```

## 1. Strategy

### What it is

**Strategy** moves **the way a job is done** outside, so it can be replaced without editing the code that uses it.

Older books draw a base class `ShippingFee` with three subclasses. In modern C++, if the strategy is just **one function**, you simply pass a lambda.

### How to use it

```cpp run
#include <functional>
#include <iostream>
#include <utility>

class Checkout {
public:
    using ShippingFee = std::function<int(int)>;  // the strategy: weight -> fee
    explicit Checkout(ShippingFee fee) : fee_(std::move(fee)) {}
    int total(int price, int weight) const { return price + fee_(weight); }
private:
    ShippingFee fee_;
};

int main() {
    Checkout standard([](int kg) { return 5 * kg; });

    int freeUpTo = 3;  // a strategy can carry its own data
    Checkout member([freeUpTo](int kg) { return kg <= freeUpTo ? 0 : 5 * (kg - freeUpTo); });

    std::cout << standard.total(100, 4) << " " << member.total(100, 4) << "\n";
}
```
```output
120 105
```

- A standard customer: 4 kg × 5 = 20, total 120.
- A member: the first 3 kg are free, only 1 kg × 5 = 5 is paid, total 105.

`Checkout` has no idea that "members" exist. For a new way of charging, you write one more lambda where the object is created.

**You have been using Strategy for a long time.** The comparison function you give to `std::sort` is a strategy: the algorithm stays, the way of comparing changes.

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> v{"banana", "fig", "apple"};
    std::sort(v.begin(), v.end());                // default: alphabetical
    std::cout << v[0] << "\n";
    std::sort(v.begin(), v.end(), [](const auto& a, const auto& b) { return a.size() < b.size(); });
    std::cout << v[0] << "\n";                    // now the shortest word
}
```
```output
apple
fig
```

### Under the hood

The two samples choose their strategy at **two different times**:

| | `std::function` (Checkout) | Template parameter (`std::sort`) |
|---|---|---|
| Chosen at | run time | compile time |
| Can change after creation | yes | no |
| The call | indirect, usually not inlined | can be inlined |
| Size | 32 bytes on 64-bit GCC, maybe heap too | usually nothing |

This is why `std::sort` is usually faster than C's `qsort`: `qsort` takes a **function pointer**, so every comparison is a jump somewhere else. With `std::sort` the compiler sees the body of the comparison and puts it right into the loop.

### When to use it

- There are three or more ways, or the choice comes from outside (configuration, the user).
- You want to test the core with a simple fake strategy.
- Only two ways that will never grow: an `if` is easier to read.

### Common mistakes

**Calling a strategy that was never set.** An empty `std::function` can still be called as far as syntax goes, and it throws at run time:

```cpp bad run expect=bad_function_call
#include <functional>
#include <iostream>

int main() {
    std::function<int(int)> fee;                  // nothing assigned yet
    std::cout << fee(4) << "\n";                  // throws std::bad_function_call
}
```

Check it in the constructor, or provide a default strategy. Do not let the error explode at the first checkout.

**A strategy that refers to a dead variable.** Writing `[&freeUpTo]` in the first sample breaks if the `Checkout` outlives the function that created it. Capture a copy ([the lambda lesson](#/en/l/lambda-function)).

**A whole class tree for a single line of code.** `IFeeStrategy`, `StandardFeeStrategy`, `MemberFeeStrategy`, one file each, one one-line function per file. Use classes only when a strategy has **several functions** that belong together.

## 2. State

### What it is

**State** is when the same call gives different results **depending on the state the object is in**, and the object **moves by itself** from one state to another when an event arrives. This model is also called a **state machine**.

```diagram state-machine
1. A network connection starts in `Idle`.
2. A `connect` arrives: it moves to `Connecting`. This state has data of its own: the number of tries.
3. `fail`: try again, still `Connecting`, but the number grows. Out of tries, it goes back to `Idle`.
4. `ok`: it moves to `Online`. Only here a `session` exists.
```

**Before writing code, draw a table.** Rows are states, columns are events. The table forces you to answer even the cells you would normally forget:

| | `connect` | `ok` | `fail` | `close` |
|---|---|---|---|---|
| **Idle** | → Connecting(1) | ignore | ignore | ignore |
| **Connecting** | ignore | → Online | retry, or → Idle | → Idle |
| **Online** | ignore | ignore | → Idle | → Idle |

### How to use it

**Way 1: `enum class` and `switch`.** Enough when there are few states and none of them has data of its own:

```cpp run
#include <iostream>

enum class Fan { Off, Low, High };

Fan press(Fan f) {  // same button, the result depends on the state
    switch (f) {
        case Fan::Off:  return Fan::Low;
        case Fan::Low:  return Fan::High;
        case Fan::High: return Fan::Off;
    }
    return Fan::Off;
}

int main() {
    Fan f = Fan::Off;
    for (int i = 0; i < 4; ++i) {
        f = press(f);
        std::cout << static_cast<int>(f) << " ";
    }
    std::cout << "\n";
}
```
```output
1 2 0 1
```

There is no `default` branch on purpose: if you add a new state and forget to handle it, `-Wall` warns you.

**Way 2: each state is a struct, collected in a `std::variant`.** Use it when states carry different data. A `std::variant<A, B, C>` is a box that holds **exactly one** of the three types at a time.

```cpp run
#include <iostream>
#include <string>
#include <variant>

struct Idle {};
struct Connecting { int tries; };                 // only Connecting has tries
struct Online { std::string session; };           // only Online has a session
using State = std::variant<Idle, Connecting, Online>;

struct Connect {};
struct Fail {};
struct Ok { std::string session; };
using Event = std::variant<Connect, Fail, Ok>;

// merges several lambdas into one
template <class... F> struct overload : F... { using F::operator()...; };

State next(const State& s, const Event& e) {      // (state, event) -> new state
    return std::visit(overload{
        [](const Idle&, const Connect&) -> State { return Connecting{1}; },
        [](const Connecting& c, const Fail&) -> State {
            if (c.tries >= 2) return Idle{};
            return Connecting{c.tries + 1};
        },
        [](const Connecting&, const Ok& ok) -> State { return Online{ok.session}; },
        [](const Online&, const Fail&) -> State { return Idle{}; },
        // the "ignore" cells
        [](const auto& same, const auto&) -> State { return same; },
    }, s, e);
}

std::string name(const State& s) {
    return std::visit(overload{
        [](const Idle&) { return std::string("idle"); },
        [](const Connecting& c) { return "connecting #" + std::to_string(c.tries); },
        [](const Online& o) { return "online " + o.session; },
    }, s);
}

int main() {
    State s = Idle{};
    for (const Event& e : {Event{Connect{}}, Event{Fail{}}, Event{Ok{"A7"}}, Event{Connect{}}}) {
        s = next(s, e);
        std::cout << name(s) << "\n";
    }
}
```
```output
connecting #1
connecting #2
online A7
online A7
```

Each lambda in `next` is **one cell of the table** (the sample leaves out the `close` column to stay short). The last line: it is already `Online` and a `connect` arrives, so it falls into the "ignore" branch, just as the table says.

**The biggest benefit: a wrong state cannot even be written down.** Compare it with the usual version:

```cpp bad
struct Connection {
    bool connecting, online;                      // what if both are true?
    int tries;  // what does it mean when online?
    std::string session;  // a session before being online?
};
```

With `variant`, reading the `session` requires being in `Online`. The compiler enforces the rule for you.

### Under the hood

- `next` is a function **without side effects**: two values in, one value out. A test only compares, no network needed.
- The real sending and receiving lives **outside**, and only translates what happened into events.
- Several threads produce events? Put them all into one [queue](#/en/l/observer-command) and let one thread handle them. The state machine needs no lock at all.

### When to use it

| | `enum` and `switch` | `variant` | One virtual class per state |
|---|---|---|---|
| Data belonging to a state | shared, easy to mix up | separate | separate |
| Seeing the whole flow | easiest | easy | scattered over many files |
| Heap allocation | no | no | usually, at every transition |
| Good for | few, simple states | states with data | states with a lot of behaviour each |

### Common mistakes

**Answering "State is the same as Strategy".** The class diagrams look alike, but **who decides to change** differs. Strategy: the caller chooses from outside, and strategies do not know each other. State: the object changes by itself when an event arrives, and a state knows which states it can move to.

**A state object that destroys itself.** When each state is a virtual class held by `unique_ptr`:

```cpp bad
void Playing::pause(Player& p) {
    // destroys the very object running this function
    p.setState(std::make_unique<Paused>());
    ++pauseCount_;                                // use-after-free
}
```

`setState` assigns a new `unique_ptr`, so the old `Playing` object is deleted while its own function is still running. A safe design: the function **returns** the new state, and `Player` assigns it after the function has ended.

**Forgetting the "impossible" cells.** What if `ok` arrives while `Idle`? It may be a late packet from the previous attempt. Ignoring it or reporting it are both fine, but it must be **your decision**, not an accident.

## 3. Visitor and std::variant

### What it is

You have a **stable** set of types (text and photos on a page), while the **jobs to do** keep growing: count bytes today, export HTML tomorrow, check spelling the day after.

If each job is a virtual function, every new job means editing **every class**. **Visitor** puts each job in its own place, and the job "visits" the objects one by one.

### How to use it

**The modern way: `std::variant` and `std::visit`.**

```cpp run
#include <iostream>
#include <string>
#include <variant>
#include <vector>

struct Text { std::string words; };               // plain structs, no base class
struct Photo { int width, height; };
using Element = std::variant<Text, Photo>;

template <class... F> struct overload : F... { using F::operator()...; };

// Each operation is its own function; Text and Photo stay untouched
int bytes(const Element& e) {
    return std::visit(overload{
        [](const Text& t) { return static_cast<int>(t.words.size()); },
        [](const Photo& p) { return p.width * p.height * 3; },
    }, e);
}
std::string html(const Element& e) {
    return std::visit(overload{
        [](const Text& t) { return "<p>" + t.words + "</p>"; },
        [](const Photo& p) { return "<img width=" + std::to_string(p.width) + ">"; },
    }, e);
}

int main() {
    std::vector<Element> page{Text{"hello"}, Photo{10, 2}};
    for (const Element& e : page) std::cout << bytes(e) << " " << html(e) << "\n";
}
```
```output
5 <p>hello</p>
60 <img width=10>
```

**What is `overload`?** `std::visit` needs **one** object that can be called with every type. `overload` is a struct that inherits from all the lambdas you give it, so it has every version of `operator()`, and the compiler picks the one that fits. These two lines are used everywhere and are worth memorising.

**The classic way: two virtual calls.** You meet it in older code, or when the class tree already exists and cannot become a `variant`:

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Text;
struct Photo;
struct Visitor {                                  // one function per type
    virtual ~Visitor() = default;
    virtual void visit(const Text&) = 0;
    virtual void visit(const Photo&) = 0;
};
struct Element {
    virtual ~Element() = default;
    virtual void accept(Visitor& v) const = 0;
};
struct Text : Element { void accept(Visitor& v) const override { v.visit(*this); } };
struct Photo : Element { void accept(Visitor& v) const override { v.visit(*this); } };

struct Counter : Visitor {                        // one operation = one visitor
    int texts = 0, photos = 0;
    void visit(const Text&) override { ++texts; }
    void visit(const Photo&) override { ++photos; }
};

int main() {
    std::vector<std::unique_ptr<Element>> page;
    page.push_back(std::make_unique<Text>());
    page.push_back(std::make_unique<Photo>());
    page.push_back(std::make_unique<Text>());
    Counter c;
    for (const auto& e : page) e->accept(c);
    std::cout << c.texts << " texts, " << c.photos << " photo\n";
}
```
```output
2 texts, 1 photo
```

One `e->accept(c)` consists of **two** virtual calls:

1. `accept` is virtual: it is chosen by **the type of the element**. If it is a `Text`, we enter `Text::accept`.
2. In there, `*this` has type `Text`, so `v.visit(*this)` picks the version that takes a `Text`. `visit` is virtual too: it is chosen by **the type of the visitor**.

Since the final function depends on two types, this is called *double dispatch*. The two `accept` bodies look identical but **cannot be moved up into the base class**: there, `*this` has type `Element`, and no `visit` accepts that.

### Under the hood

```diagram variant-visit
1. A `variant` holds one of two types. The data sits **right inside it**, next to an index.
2. `visit` reads the index. Here it is 1, so it currently holds a `Square`.
3. The index selects an entry in a function table generated by the compiler (or a `switch`), and the version for `Square` is called.
4. Add `Triangle` and forget to handle it: **it does not compile**. Virtual functions give no such warning.
```

Because it must fit the largest type, a `variant` can waste space:

```cpp run
#include <iostream>
#include <variant>

struct Small { char c; };
struct Big { char data[100]; };

int main() {
    std::variant<Small, Big> v = Small{'x'};      // holding a Small
    std::cout << sizeof(v) << " bytes\n";         // 100 for Big + 1 for the index
}
```
```output
101 bytes
```

Other ways to get the value out: `std::get<Text>(e)` throws `std::bad_variant_access` for the wrong type, and `std::get_if<Text>(&e)` returns a pointer, or `nullptr` for the wrong type.

### When to use it

| | Virtual functions | `variant` and `visit` | Classic Visitor |
|---|---|---|---|
| Add a new **type** | easy: one class | edit every `visit`, the compiler reminds you | edit every visitor, the compiler reminds you |
| Add a new **job** | edit every class | easy: one function | easy: one visitor |
| Can outsiders add types (plugins) | yes | no | no |
| Data | usually on the heap | right inside the object | usually on the heap |

The short rule: if **types** grow, use virtual functions. If **jobs** grow, use `variant`.

### Common mistakes

**An `auto` branch that swallows new types.** Write `[](const auto&) {}` "to keep it short", and when a `Video` type is added the code still compiles and silently ignores it. You just threw away the biggest benefit of `variant`. Use such a branch only when "all remaining types are treated alike" is intended, like the "ignore" cells of the state machine.

**Branches that return different types.** `std::visit` requires every branch to return **the same type**. If one returns `const char*` and another a `std::string`, it does not compile. Write `-> std::string` explicitly.

**Forgetting the "lost value" case.** If the constructor throws while a new type is being assigned, the `variant` may end up holding nothing (`valueless_by_exception`), and `visit` throws `bad_variant_access`. It is rare, but senior interviewers like to ask about it.

## 4. Template Method

### What it is

**Template Method** is when the base class writes down **the order of the steps** and leaves a few of them for subclasses to fill in. The word "template" here means "a form to fill in" and has nothing to do with `template <class T>`.

### How to use it

The standard way to write it in C++ is called **NVI** (*non-virtual interface*): public functions are **not virtual**, and virtual functions are **private**.

```cpp run
#include <iostream>
#include <string>

class Report {
public:
    virtual ~Report() = default;
    void print() {  // the frame: not virtual, nobody can change the order
        std::cout << "== " << title() << " ==\n";
        body();
        footer();
    }
private:
    virtual std::string title() const = 0;        // must be filled in
    virtual void body() = 0;
    virtual void footer() {}  // optional, does nothing by default
};

class Sales : public Report {
    // can be overridden although private
    std::string title() const override { return "Sales"; }
    void body() override { std::cout << "42 books\n"; }
};
class Stock : public Report {
    std::string title() const override { return "Stock"; }
    void body() override { std::cout << "7 left\n"; }
    void footer() override { std::cout << "order more!\n"; }
};

int main() {
    Sales().print();
    Stock().print();
}
```
```output
== Sales ==
42 books
== Stock ==
7 left
order more!
```

**It is `private` and can still be overridden?** Yes. `private` only forbids **calling** it from outside. A subclass may still replace the body. The result: subclasses fill in the blanks, but nobody can call `body()` on its own. Only `print()` calls it, in the right order.

### Under the hood

What you gain from a non-virtual public function: the base class has a place to work **before and after** every subclass. Checking conditions, locking a mutex, timing, logging: write it once in `print()` and everybody has it. If `print()` were virtual, a subclass could override it, forget to call `Report::print()`, and lose all of that.

### When to use it

| | Template Method | Strategy |
|---|---|---|
| Connected by | inheritance | composition |
| Can change at run time | no | yes |
| What varies | a few steps of a process | one whole job |
| Drawback | tied closely to the base class | one more object |

- A fixed process whose steps share data in the base class: Template Method.
- Only one step varies: a Strategy with a lambda is usually shorter.

### Common mistakes

**Calling the frame from the base class constructor.** It feels natural to think "create it and it runs":

```cpp bad run
#include <iostream>

struct Task {
    Task() { setup(); }  // a virtual call in a constructor
    virtual ~Task() = default;
    virtual void setup() { std::cout << "Task::setup\n"; }
};
struct Upload : Task {
    void setup() override { std::cout << "Upload::setup\n"; }
};

int main() { Upload u; }
```
```output
Task::setup
```

While the constructor of `Task` runs, the `Upload` part **does not exist yet**, so C++ calls the version of `Task` ([the vtable lesson](#/en/l/virtual-vtable)). If `setup` were pure virtual it would be undefined behaviour, usually a crash with "pure virtual method called". Create the object first, then call `run()`.

**Too many blanks.** A base class with 15 virtual functions forces you to read all of its code before you know which ones to fill in. Split it into a few small strategies.

**Optional steps that are not documented.** An empty default `footer()` is fine if the documentation says so. A **required** step must be pure virtual, so that the compiler reminds people.

## 5. Putting it together

### The four side by side

| Pattern | What changes | Who decides | In modern C++ |
|---|---|---|---|
| **Strategy** | the way a job is done | the caller | `std::function`, a template parameter |
| **State** | behaviour by state | the object itself, on an event | `std::variant`, or `enum` and `switch` |
| **Visitor** | jobs on a set of types | whoever writes the new job | `std::visit` |
| **Template Method** | a few steps in a frame | the subclass | `private` virtual functions (NVI) |

### State and Strategy in one class

A file download: the **state** is trying, done or given up. The **strategy** is how long to wait before the next try.

```cpp run
#include <functional>
#include <iostream>
#include <string>
#include <utility>
#include <variant>

template <class... F> struct overload : F... { using F::operator()...; };

struct Trying { int errors = 0; };
struct Done {};
struct GaveUp {};

class Download {
public:
    explicit Download(std::function<int(int)> wait) : wait_(std::move(wait)) {}
    void onError() {
        auto* t = std::get_if<Trying>(&state_);
        if (!t) return;  // already finished: nothing to do
        if (++t->errors > 3) { state_ = GaveUp{}; return; }
        std::cout << wait_(t->errors) << "s ";    // ask the strategy
    }
    void onSuccess() { if (std::holds_alternative<Trying>(state_)) state_ = Done{}; }
    std::string status() const {
        return std::visit(overload{
            [](const Trying&) { return "trying"; },
            [](const Done&) { return "done"; },
            [](const GaveUp&) { return "gave up"; },
        }, state_);
    }
private:
    std::variant<Trying, Done, GaveUp> state_;  // the object changes it by itself
    std::function<int(int)> wait_;                // the user picks it
};

int main() {
    Download steady([](int) { return 5; });           // always wait 5 seconds
    Download doubling([](int n) { return 1 << n; });  // double the wait each time
    for (int i = 0; i < 4; ++i) steady.onError();
    std::cout << steady.status() << "\n";
    for (int i = 0; i < 2; ++i) doubling.onError();
    doubling.onSuccess();
    std::cout << doubling.status() << "\n";
}
```
```output
5s 5s 5s gave up
2s 4s done
```

The two members show the difference at a glance: the object changes `state_` by itself, while `wait_` is handed in by the user and stays.

### A loop over a million objects is slow

A common senior question: a `vector<unique_ptr<Shape>>` has a million elements, you call `area()` on each, and it is slow. What do you do?

1. **Measure first.** The culprit is usually not the virtual call itself but objects **scattered over the heap**, with one [cache miss](#/en/l/cpu-cache) after another.
2. **Group by type** if the order does not matter: one `vector<Circle>`, one `vector<Square>`. The data is contiguous, no virtual calls remain, and the compiler can vectorise. This is the most effective fix.
3. **`vector<variant<...>>`** if the order must be kept: the data is still contiguous. But when the types differ a lot in size, it wastes memory.
4. Measure again. Switching to `variant` is not always faster.

### Choosing quickly

1. A single behaviour varies and is chosen from outside? **Strategy** with a lambda.
2. Behaviour depends on what happened before? **State**: draw the table first, then `enum` or `variant`.
3. Fixed types, growing list of jobs? **`variant` and `visit`**.
4. A fixed process with a few different steps and shared data? **Template Method** in NVI style.

## 6. Interview questions

### [ss-strategy] [fresher] What is the Strategy pattern, and how do you write it in C++?
@short
It moves the way a job is done outside, so it can be replaced without changing its user, for example how a shipping fee is calculated. Old books use an interface with several derived classes. In modern C++ I usually pass a lambda through std::function, or a template parameter if it is known at compile time. The comparison function of std::sort is a strategy.
@detail
Use an interface when the strategy has **several related functions**, or when it needs a name for logging and configuration.
@follow How does it differ from an if? :: With an if, every new way edits that function. With Strategy, the new way lives outside. If there are only two ways and they never change, the if is better.
@trap Drawing a whole class hierarchy for a one-line function.
@key
- moves the "how" outside
- std::function or a template
- the comparator of sort
- when an if is enough

### [ss-state] [fresher] How does State differ from Strategy?
@short
The code is similar, but who decides to change is different. With Strategy the caller chooses from outside and the options do not know each other. With State the object moves itself when events arrive, and each state knows where it can go next. An example is a network connection: idle, connecting, connected.
@detail
A sign that you need State: many functions of a class begin with the same chain of `if (state == ...)`.
@follow What is the simplest way to implement State? :: An `enum class` and a `switch`. When states need data of their own, move to `std::variant`.
@trap Saying the two patterns are identical.
@key
- who decides to change
- states know each other
- the connection example
- enum and switch

### [ss-template-method] [junior] What is Template Method, and what is NVI?
@short
The base class keeps a fixed sequence of steps in a non-virtual function and leaves some steps to derived classes. The standard way in C++ is NVI: public functions are not virtual, and virtual functions are private. The base can then always check conditions before and after, while derived classes only replace the inside.
@detail
A derived class can override a `private virtual` function of its base even though it cannot call it directly.

`std::pmr::memory_resource` in the standard library uses NVI: `allocate` is public and non-virtual, `do_allocate` is private and virtual.
@follow How does Template Method differ from Strategy? :: Template Method uses inheritance and is fixed at compile time. Strategy uses composition and can change at run time.
@trap Thinking the name has to do with C++ templates.
@key
- fixed skeleton, replaceable steps
- public non-virtual
- private virtual
- unrelated to C++ templates

### [ss-variant-visit] [junior] How do std::variant and std::visit work?
@short
A variant is like a union that remembers which type it holds, using an index. The data sits inside the object, with no heap allocation, and the right destructor runs. visit takes a function that can handle every type, reads the index and calls the right version. Forgetting a type is a compile error.
@detail
Its size is that of the largest type plus the index and alignment padding.

The `overload{...}` helper combines several lambdas into one object with several `operator()`.
@follow What other ways are there to read the value? :: `std::get<T>` throws `bad_variant_access` for the wrong type; `std::get_if<T>` takes a pointer and returns `nullptr` instead.
@trap Saying that a variant allocates on the heap.
@key
- a union with an index
- no heap
- every type must be handled
- get, get_if

### [ss-visitor] [middle] What problem does Visitor solve, and why is it called double dispatch?
@short
It suits a stable set of types with frequent new operations, such as printing, evaluating and optimising an expression tree. With virtual functions each new operation edits every class. Visitor puts the operation in its own class. It is double dispatch because the function called depends on two run-time types, the node and the visitor, so it takes two virtual calls.
@detail
C++ selects a function at run time by **one** object only, the one before the dot. Parameter types are resolved at compile time. So `accept` must exist in every derived class: only there does `*this` have the exact static type.
@follow Why not write accept once in the base class? :: Because there `*this` has the base type, so overload resolution always picks the base version. CRTP helps avoid the repetition.
@trap Not being able to explain why two calls are needed.
@key
- a stable set of types
- new operations
- two run-time types
- accept in every class

### [ss-fsm] [middle] Design a state machine for a network connection.
@short
First I list states and events in a table, to see which cells are invalid. Each state is a struct with only its own data, for example Connecting has a retry count and Online has a socket. The transition function takes a state and an event and returns the new state without side effects, so it is very easy to test. The actual network calls stay outside.
@detail
Invalid events need an explicit rule: ignore, log or report an error. Do not let a `default` hide them.

A timeout is an **event** too, delivered from outside. Never call `sleep` inside.
@follow What if several threads send events? :: Put them all in one queue handled by a single thread, so the state machine needs no lock.
@trap Using several unrelated bool variables.
@key
- a table of states and events
- data per state
- a pure transition function
- invalid events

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

### [ss-hot-loop] [senior] A loop over a million polymorphic objects is slow. What do you do?
@short
I measure first to see why. Usually it is not the virtual call itself but objects scattered over the heap, which cause cache misses, and the lack of inlining. The best fix is to keep objects of the same type in separate vectors and process one vector at a time: contiguous data, predictable branches, and loops that can be vectorised. If that is impossible, I try a variant in a single vector.
@detail
Steps in order of effort: sort by type so the CPU predicts indirect branches better; use `final` so the compiler can drop virtual calls when it knows the type; one vector per type; then a *struct of arrays*.

See also the lesson [Cache, pipeline](#/en/l/cpu-cache).
@follow What if the original order must be kept? :: Then you cannot group by type. Use a variant or type erasure with a small buffer so the data stays contiguous, and accept branches that are harder to predict.
@trap Turning everything into templates without measuring.
@key
- measure first
- cache misses, no inlining
- one vector per type
- variant, final

## 7. Before you walk into the interview

**Five things to remember**

1. Strategy: the caller chooses. State: the object moves itself.
2. In C++ a strategy is often just a lambda. `std::sort` is the example.
3. New types: virtual functions. New operations: `variant` and `visit`.
4. The classic Visitor needs two virtual calls, because C++ dispatches on one object only.
5. NVI: public non-virtual, private virtual.

**Useful phrases**

| Term | How to use it |
|---|---|
| to swap out | You can swap out the algorithm at run time. |
| transition | Each event triggers a state transition. |
| exhaustive | std::visit gives you an exhaustive check. |
| double dispatch | Visitor simulates double dispatch. |
| open set | Virtual functions suit an open set of types. |

**Further reading:** [cppreference: std::variant](https://en.cppreference.com/w/cpp/utility/variant) · [cppreference: std::visit](https://en.cppreference.com/w/cpp/utility/variant/visit) · [Game Programming Patterns: State](https://gameprogrammingpatterns.com/state.html)
