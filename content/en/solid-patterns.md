# SOLID
@hook Everybody can recite the five names. Interviewers only believe you when you can point at code that breaks a rule, say what goes wrong, and fix it. This lesson takes each principle in exactly that order, and also says when not to apply it.

## Overview

Code usually works fine the first time. The trouble comes later: the boss wants a new payment method, the customer wants a new invoice layout. You edit one place, and three others break.

Think of the wiring in a house. If the fan is **welded** into the wall, replacing it means breaking the wall. If there is a **socket**, you unplug it and plug in a new one. SOLID is five pieces of advice about where to put the sockets in your code, so that when requirements change, **as few places as possible have to be edited**.

```map
S: one reason to change :: Each class serves one group of people.
O: add without editing :: New features live in new code.
L: subclasses keep the promise :: Swap the base for a subclass and nobody is surprised.
I: small interfaces :: Nobody has to accept what they do not use.
D: depend on interfaces :: The important part is not tied to details.
```

In this lesson an **interface** is a class with only pure virtual functions: it says "what can be done" and not "how". If virtual functions are new to you, read [Virtual and vtable](#/en/l/virtual-vtable) first.

## 1. S: one reason to change

### What it is

Full name: **Single Responsibility Principle**. A class should have only **one reason to be edited**.

"One responsibility" does not mean one function per class. The right question is: **who will ask for changes to this class?**

The `Invoice` class below has three groups of people who all want to edit it:

```cpp bad
class Invoice {
public:
    void add(std::string name, int price, int count);
    int total() const;            // tax rules: decided by accounting
    void print() const;           // layout: decided by the UI team
    void saveToMySql() const;     // storage: decided by the infra team
};
```

The damage is easy to see: the UI team changes the layout and accidentally breaks the tax rules. Or you only want to test the sum, and you need the MySQL library just to compile.

### How to use it

Split by **who asks for the change**: data in one place, the calculation in another, the layout in a third.

```cpp good run
#include <iostream>
#include <string>
#include <vector>

struct Line { std::string name; int price, count; };
struct Invoice { std::vector<Line> lines; };      // only holds data

int total(const Invoice& inv, int taxPercent) {   // only computes
    int sum = 0;
    for (const Line& l : inv.lines) sum += l.price * l.count;
    return sum + sum * taxPercent / 100;
}

void print(std::ostream& out, const Invoice& inv, int money) {  // only shows
    for (const Line& l : inv.lines) out << l.name << " x" << l.count << "\n";
    out << "total " << money << "\n";
}

int main() {
    Invoice inv{{{"pen", 10, 3}, {"book", 70, 1}}};
    print(std::cout, inv, total(inv, 10));
}
```
```output
pen x3
book x1
total 110
```

Two things got better:

- `total` can be tested in one line: pass an invoice, compare the number. No screen, no database.
- `print` takes a `std::ostream&`, so it can write to the screen, a file or a string without any edit.

Notice that no class was added here, just two plain functions. In C++, separating responsibilities does not have to mean creating classes.

### When to use it

Signs that it is time to split:

| Sign | Example |
|---|---|
| the class name contains "And", "Manager", "Utils" | `UserAndOrderManager` |
| functions fall into groups, each using only some of the members | the top half uses `socket_`, the bottom half uses `font_` |
| testing something small needs a lot of setup | adding up a total needs a database |
| two people doing unrelated work keep editing one file | merge conflicts every week |

### Common mistakes

**Judging by line count.** A 1000-line parser with a single reason to change is fine. Length is only a hint to take a closer look.

**Splitting too finely.** If following one flow means opening ten files of five lines each, it is harder to read than before. Things that **always change together** belong together.

**Splitting the code but not the data.** Three classes all hold a pointer to one giant struct and edit it freely. It looks separated, but it is still one lump.

## 2. O: add without editing

### What it is

Full name: **Open/Closed Principle**. Code should be **open** to new features and **closed** to edits of the part that already works.

It sounds like a contradiction, but a wall socket does exactly that: you can plug in a new device without rebuilding the socket.

The clearest sign of a violation is the same `switch` on a kind appearing in **several places**:

```cpp bad
void send(Kind k, const std::string& msg) {
    switch (k) { case Kind::Email: /*...*/ break; case Kind::Sms: /*...*/ break; }
}
int cost(Kind k) {
    switch (k) { case Kind::Email: return 0; case Kind::Sms: return 300; }
    return 0;
}
// adding Kind::Chat: find and edit every switch, miss one and you have a bug
```

### How to use it

Collect whatever **differs between the kinds** into one interface. Each kind is a class.

```cpp good run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Channel {                                  // the extension point
    virtual ~Channel() = default;
    virtual void send(const std::string& msg) const = 0;
    virtual int cost() const = 0;
};
struct Email : Channel {
    void send(const std::string& m) const override { std::cout << "email: " << m << "\n"; }
    int cost() const override { return 0; }
};
struct Sms : Channel {
    void send(const std::string& m) const override { std::cout << "sms: " << m << "\n"; }
    int cost() const override { return 300; }
};

// This function does not know which kinds exist
int announce(const std::vector<std::unique_ptr<Channel>>& all, const std::string& msg) {
    int money = 0;
    for (const auto& c : all) { c->send(msg); money += c->cost(); }
    return money;
}

struct Chat : Channel {  // added later, announce() untouched
    void send(const std::string& m) const override { std::cout << "chat: " << m << "\n"; }
    int cost() const override { return 10; }
};

int main() {
    std::vector<std::unique_ptr<Channel>> all;
    all.push_back(std::make_unique<Email>());
    all.push_back(std::make_unique<Sms>());
    all.push_back(std::make_unique<Chat>());
    int money = announce(all, "sale today");
    std::cout << "cost " << money << "\n";
}
```
```output
email: sale today
sms: sale today
chat: sale today
cost 310
```

`Chat` was born after `announce`, and yet `announce` can use it. If `Chat` forgets to write `cost()`, the compiler complains right at `make_unique<Chat>()`, because a class with a pure virtual function left cannot be created. Unlike with `switch`, you no longer have to remember whether you edited every place.

The only place that must know the name `Chat` is the one that **creates** it. Gathering creation in one spot is the topic of [Singleton and Factory](#/en/l/singleton-factory).

### Under the hood

Virtual functions are open in **one direction** only. Look at this table: rows are kinds, columns are operations.

| | `send` | `cost` | add an operation `retry`? |
|---|---|---|---|
| Email | yes | yes | must be edited |
| Sms | yes | yes | must be edited |
| Chat (new) | one new class | that same class | |

- With virtual functions, adding a **row** is easy (one new class), while adding a **column** means editing every class.
- With `switch` or `std::variant` it is the reverse: adding a **column** is easy (one new function), while adding a **row** means editing every function.

No design is closed to every change. You are **choosing the one direction** that changes most often, and opening the code in that direction.

### When to use it

- New **kinds** arrive often: virtual functions.
- Fixed kinds, new **operations** arrive often: an `enum class` with `switch`, or [`std::variant`](#/en/l/strategy-state-visitor). The compiler can point out a case you forgot.
- Only one `switch`, in one place, rarely changed: **leave it alone**. It is the shortest and easiest to read.

### Common mistakes

**Reading it as "never touch old code".** Fixing bugs and simplifying old code is still your job. The principle is only about how to **add new variants**.

**Preparing extension points for everything.** You guess there will be many databases, and the real request turns out to be many currencies. Guessing the wrong direction costs effort and makes the code harder to read. Wait until you edit in the same direction for the second or third time, then split.

**Having an interface but still asking for the type.** If `announce` contains `if (dynamic_cast<Sms*>(...))`, it has to know every kind again. That difference should become a function in the interface.

## 3. L: subclasses keep the promise

### What it is

Full name: **Liskov Substitution Principle**, after the computer scientist Barbara Liskov. Wherever the base class works, you must be able to **put a subclass in its place** and the program stays correct.

A base class is like a **contract**. You hire a painter under the contract "finished within the day". The company may send somebody else, as long as that person also finishes within the day. A replacement who says "I only paint when it is sunny" breaks the contract.

A contract has three parts. A subclass **must not demand more** and **must not guarantee less**:

| Part | The base promises | A subclass breaks it when |
|---|---|---|
| Input | any amount up to the balance is accepted | it only accepts multiples of 100 |
| Result | after a withdrawal the balance goes down | it throws "not supported", or does nothing |
| Always true | the balance is never negative | it allows negative values |

### How to use it

A fixed-term deposit "is an" account too, so inheritance feels natural:

```cpp bad run
#include <iostream>
#include <stdexcept>

class Account {
public:
    explicit Account(int money) : money_(money) {}
    virtual ~Account() = default;
    // Promise: if amount <= balance(), it always works
    virtual void withdraw(int amount) { money_ -= amount; }
    int balance() const { return money_; }
private:
    int money_;
};
class FixedDeposit : public Account {             // locked savings
public:
    using Account::Account;
    void withdraw(int) override { throw std::logic_error("locked until June"); }
};

void payBill(Account& a, int bill) {              // trusts Account's promise
    if (a.balance() >= bill) a.withdraw(bill);
}

int main() {
    Account normal(500);
    payBill(normal, 200);
    std::cout << normal.balance() << "\n";
    FixedDeposit locked(500);
    try { payBill(locked, 200); }
    catch (const std::exception& e) { std::cout << "error: " << e.what() << "\n"; }
}
```
```output
300
error: locked until June
```

`payBill` does nothing wrong. It checks the balance exactly as promised and still gets an exception. The fault is in `FixedDeposit`: it claims to be an `Account` but cannot do what `Account` promises.

The fix: promise only what **every** subclass can do. The ability to withdraw becomes its own interface.

```cpp good run
#include <iostream>

struct Account {                                  // every account has a balance
    virtual ~Account() = default;
    virtual int balance() const = 0;
};
struct Withdrawable : Account {                   // only for those that allow it
    virtual void withdraw(int amount) = 0;
};
class Checking : public Withdrawable {
public:
    explicit Checking(int m) : money_(m) {}
    int balance() const override { return money_; }
    void withdraw(int amount) override { money_ -= amount; }
private:
    int money_;
};
class FixedDeposit : public Account {
public:
    explicit FixedDeposit(int m) : money_(m) {}
    int balance() const override { return money_; }
private:
    int money_;
};

void payBill(Withdrawable& a, int bill) {
    if (a.balance() >= bill) a.withdraw(bill);
}

int main() {
    Checking c(500);
    FixedDeposit f(500);
    payBill(c, 200);
    // payBill(f, 200);  // does not compile: exactly what we want
    std::cout << c.balance() + f.balance() << "\n";
}
```
```output
800
```

The runtime error turned into a **compile-time error**. That is the reward when an interface tells the truth.

### Under the hood

The compiler only checks the **signature**: name, parameters, return type. It cannot read the promise "always works". That is why Liskov violations compile cleanly, without a single warning, and only show up at run time.

A few parts of the contract can be checked by the compiler, so write them down in code:

- `noexcept` on the base function: the override must be `noexcept` too, or it is an error.
- `const`: if the base function is `const`, the override must be `const` as well.
- Return type: a subclass may return something **more specific** (`Circle*` instead of `Shape*`), never something wider.

For the rest, write **one shared set of tests** for the interface and run it against every subclass. A class that fails them cannot stand in for the base.

### Common mistakes

**Inheriting because it "is a" in real life.** A square is a rectangle in mathematics. In code, if `Rectangle` lets you change each side separately, `Square` cannot keep that promise. This classic example is in the coding practice at the end of the page.

**A subclass that throws "not supported" or has an empty body.** An empty body is even worse: the caller believes the work is done. It is a sign that the interface promises too much, so split it.

**Callers that must ask "which kind are you?".** `if (dynamic_cast<Penguin*>(bird))` pops up everywhere because penguins cannot fly. Make flying a separate interface that only flying birds implement.

## 4. I: small interfaces

### What it is

Full name: **Interface Segregation Principle**. Several small interfaces are better than one big one. **Nobody should depend on functions they do not use.**

Think of a TV remote with 60 buttons, when your grandparents only need power, channel and volume. Give them a three-button remote and there is nothing to press by mistake.

```cpp bad
struct Machine {
    virtual ~Machine() = default;
    virtual void print(const Doc&) = 0;
    virtual Doc scan() = 0;
    virtual void fax(const Doc&) = 0;
};
class CheapPrinter : public Machine {
    void print(const Doc& d) override { /*...*/ }
    // forced to write it
    Doc scan() override { throw std::logic_error("no scanner"); }
    void fax(const Doc&) override {}  // silent, even worse
};
```

An interface that is too big leads straight to the Liskov violation of the previous section: the subclass cannot do everything, so it has to lie.

### How to use it

Split by **groups of work that a user needs**. A C++ class can inherit from several interfaces, so you lose nothing by splitting.

```cpp good run
#include <iostream>
#include <string>

struct Printer { virtual ~Printer() = default; virtual void print(const std::string&) = 0; };
struct Scanner { virtual ~Scanner() = default; virtual std::string scan() = 0; };

class CheapPrinter : public Printer {
public:
    void print(const std::string& s) override { std::cout << "[" << s << "]\n"; }
};
class OfficeMachine : public Printer, public Scanner {
public:
    void print(const std::string& s) override { std::cout << "<" << s << ">\n"; }
    std::string scan() override { return "contract"; }
};

void printReport(Printer& p) { p.print("report"); }  // only needs printing
void copyPage(Scanner& s, Printer& p) { p.print(s.scan()); } // needs both

int main() {
    CheapPrinter cheap;
    OfficeMachine office;
    printReport(cheap);
    printReport(office);
    copyPage(office, cheap);                      // scan here, print there
}
```
```output
[report]
<report>
[contract]
```

The last line is a benefit nobody planned: since `copyPage` takes two separate interfaces, you can pair one machine's scanner with another machine's printer. With one big `Machine` interface that idea would not even come up.

### Under the hood

**A benefit specific to C++: less recompiling.** Every file that includes `machine.h` is recompiled when that header changes. Add `staple()` to a big interface and the whole project rebuilds, even the parts that only print. With small interfaces only the users of that part rebuild.

**The price:** every interface adds one vtable pointer to the object. On a 64-bit machine:

```cpp run
#include <iostream>
struct A { virtual ~A() = default; virtual void a() = 0; };
struct B { virtual ~B() = default; virtual void b() = 0; };
struct C { virtual ~C() = default; virtual void c() = 0; };
struct All : A, B, C { void a() override {} void b() override {} void c() override {} };

int main() { std::cout << sizeof(All) / sizeof(void*) << " vtable pointers\n"; }
```
```output
3 vtable pointers
```

That is 24 bytes per object. For a printer it does not matter. For ten million pixels it does.

### When to use it

- The user needs only **one** function: skip the interface and take a [`std::function`](#/en/l/lambda-function) or a template parameter.
- Several functions are **always used together**, such as `open`, `read`, `close`: keep them in one interface.
- Some users only read and others read and write: split into `Reader` and `Writer`. The signature alone then tells you whether a function can modify the data.

### Common mistakes

**Letting the provider define the interface.** The MySQL class has 100 features, so the interface gets 100 functions. Do the opposite: look at what the **user** needs. If it needs to store an order, the interface only has `save`.

**One interface per function, everywhere.** A function then takes five interface parameters to do one job. If those five always travel together, they are one thing.

**Forgetting the virtual destructor in each interface.** Any of them could be the type of the pointer you `delete` through, so each one needs `virtual ~X() = default;`.

## 5. D: depend on interfaces

### What it is

Full name: **Dependency Inversion Principle**. The important part of a program (the business rules) should not depend directly on details (MySQL, the network, the clock). **Both depend on an interface instead.**

```diagram dependency-inversion
1. `OrderService` creates its own `MySqlStore`: changing or testing it means editing it.
2. Extract an interface `Store`. The dependency arrow now points at the interface.
3. **Dependency injection**: the place where the program starts picks the real class and passes it in.
4. In tests, pass a fake. `OrderService` does not know and does not change.
```

The word "inversion" is in picture 2. Before, the arrow went from the important part down to the detail. Afterwards it is `MySqlStore` that has to follow the interface set by `OrderService`.

Three terms that are often mixed up:

| | Dependency **inversion** | Dependency **injection** | Service **locator** |
|---|---|---|---|
| What it is | a principle | a technique: hand dependencies in from outside | ask one global place for them |
| In short | depend on an interface | receive it through the constructor | fetch it inside the function body |
| Does the signature show what the class needs | | yes | no, it is hidden |
| Testing | | easy | global state must be set up |

### How to use it

```cpp good run
#include <iostream>
#include <string>
#include <vector>

struct Store {  // defined by the side that USES it
    virtual ~Store() = default;
    virtual bool save(const std::string& order) = 0;
};

class OrderService {
public:
    explicit OrderService(Store& s) : store_(s) {}      // handed in from outside
    std::string place(const std::string& item) {
        if (item.empty()) return "nothing to buy";
        return store_.save(item) ? "ok" : "please try again";
    }
private:
    Store& store_;
};

struct FakeStore : Store {                        // a fake for tests
    bool online = true;
    std::vector<std::string> saved;
    bool save(const std::string& o) override {
        if (online) saved.push_back(o);
        return online;
    }
};

int main() {
    FakeStore store;                              // created first, destroyed last
    OrderService service(store);
    std::cout << service.place("book") << ", saved " << store.saved.size() << "\n";
    store.online = false;                         // pretend the network is down
    std::cout << service.place("pen") << ", saved " << store.saved.size() << "\n";
    std::cout << service.place("") << "\n";
}
```
```output
ok, saved 1
please try again, saved 1
nothing to buy
```

The second line is the hardest thing to do with a real database: how do you make it **lose the connection at the right moment**? With a fake you change one variable. The test runs in a few milliseconds and needs nothing installed.

**Databases are not the only dependency.** The system clock, random numbers, files, the network and environment variables are dependencies as well, because they make the result different every time. When you need just one behaviour, `std::function` is enough:

```cpp run
#include <functional>
#include <iostream>
#include <utility>

class Game {
public:
    explicit Game(std::function<int()> roll) : roll_(std::move(roll)) {}
    const char* play() { return roll_() + roll_() >= 10 ? "win" : "lose"; }
private:
    std::function<int()> roll_;                   // the dice: real or fake
};

int main() {
    Game lucky([] { return 6; });
    Game unlucky([] { return 1; });
    std::cout << lucky.play() << " " << unlucky.play() << "\n";
}
```
```output
win lose
```

In production you pass a lambda that uses `std::mt19937`. In a test you decide what the dice show.

### Under the hood

Choose how to pass a dependency by **when** the real type is known:

| Passed as | Good when | The price |
|---|---|---|
| a virtual interface | chosen at run time, fakes needed in tests | each call goes through the vtable and is usually not inlined |
| a template parameter | known at compile time, hot loops | code lives in headers, slower builds |
| `std::function` | only one behaviour is needed | may allocate on the heap when the capture is large |

Choose how to hold it by **who owns it**: a reference if somebody else owns it and it lives longer, a `unique_ptr` if this class owns it, a `shared_ptr` only when it is really shared ([the smart pointer lesson](#/en/l/smart-pointers)).

The build benefit: the file with `OrderService` only includes `store.h`. Edit the inside of `MySqlStore` and that file is not recompiled, nor does it need the MySQL headers.

### Common mistakes

**Creating the dependency inside the function body.**

```cpp bad
void OrderService::place(const Order& o) {
    MySqlStore store("prod-db:3306");             // cannot be replaced in a test
    store.save(o);
}
```

The signature says nothing about needing a database. People find out when a test hangs because it cannot connect.

**The dependency dies before its user.** If a class holds a `Store&`, the `Store` must live longer. Otherwise:

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <memory>

struct Store { int count = 0; virtual ~Store() = default; virtual void save() { ++count; } };
struct Service { Store& store; void place() { store.save(); } };

int main() {
    auto store = std::make_unique<Store>();
    Service service{*store};
    store.reset();                                // the Store dies first
    service.place();                              // calls into freed memory
}
```

In `main`, declare the dependency **first** and its user **after**. Local variables are destroyed in reverse order, so the user always dies first.

**An interface for exactly one class.** `IUserService` has a single `UserService`, no test replaces it, and nobody plans to. That is one more file to read and nothing gained.

## 6. Putting it together

### The five side by side

| Letter | The question to ask | Sign of a violation | The usual fix |
|---|---|---|---|
| **S** | who will ask for changes to this class? | several groups of people, one file | split by who asks |
| **O** | how many places change for a new kind? | the same `switch` in many places | virtual functions, or `variant` |
| **L** | does swapping in a subclass surprise anyone? | "not supported", `dynamic_cast` | promise less, split the ability |
| **I** | does anyone receive functions they do not use? | empty functions just to compile | cut it up by user |
| **D** | can I test it without the real thing? | `new` or a connection inside the body | take an interface in the constructor |

### All five in one program

A temperature monitor: read a sensor, raise an alert when it is too hot.

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

struct Sensor { virtual ~Sensor() = default; virtual int read() = 0; };  // I
// I
struct Alert { virtual ~Alert() = default; virtual void raise(int temp) = 0; };

class Monitor {                                   // S: only decides when to alert
public:
    Monitor(Sensor& s, std::vector<std::unique_ptr<Alert>> a, int limit)  // D
        : sensor_(s), alerts_(std::move(a)), limit_(limit) {}
    void tick() {
        int t = sensor_.read();
        if (t <= limit_) return;
        for (auto& a : alerts_) a->raise(t);      // L: same call for every kind
    }
private:
    Sensor& sensor_;
    std::vector<std::unique_ptr<Alert>> alerts_;
    int limit_;
};

struct FakeSensor : Sensor {                      // replays fixed numbers
    std::vector<int> values;
    std::size_t next = 0;
    explicit FakeSensor(std::vector<int> v) : values(std::move(v)) {}
    int read() override { return values[next++]; }
};
struct Siren : Alert { void raise(int) override { std::cout << "siren!\n"; } };
struct Log : Alert {  // O: a new kind, Monitor untouched
    void raise(int t) override { std::cout << "log: " << t << " degrees\n"; }
};

int main() {
    FakeSensor sensor({25, 90, 30});
    std::vector<std::unique_ptr<Alert>> alerts;
    alerts.push_back(std::make_unique<Siren>());
    alerts.push_back(std::make_unique<Log>());
    Monitor m(sensor, std::move(alerts), 80);
    for (int i = 0; i < 3; ++i) m.tick();
}
```
```output
siren!
log: 90 degrees
```

There are three readings, and only the 90 passes the limit of 80, so there is one round of alerts. You just checked the "too hot" case without heating up any sensor.

### Inheritance or composition

"Prefer *composition* over *inheritance*" often comes along with SOLID:

| | Inheritance | Composition |
|---|---|---|
| Relation | "is a" | "has a" |
| Coupling | tight, the subclass even sees `protected` details | loose, only public functions are visible |
| Can change while running | no | yes |
| Use it when | you need polymorphism **and** can keep the base's promise | in every other case |

Inheriting to add features quickly explodes the number of classes. A button may have a border, a shadow, a scroll bar. Three independent switches make 2 × 2 × 2 = **8 classes** with inheritance. Composition needs only 3 separate parts. The [Decorator](#/en/l/adapter-decorator) pattern does exactly this.

### When SOLID makes code worse

Senior interviewers love this question, because it shows whether you have done real work:

- An interface with a single class, a factory that creates a single type.
- Understanding one button click takes ten open files.
- Virtual calls in a loop that runs millions of times: no inlining, data scattered over the heap ([the CPU cache lesson](#/en/l/cpu-cache)). The cure is a **coarse** virtual boundary: one call for the whole array instead of one per element.

A safe way to work: write it straight and simple first. Split when you edit for the second or third time in the **same direction**, or when you need a test and cannot write one.

### You inherit a 5000-line class without tests

1. **Do not rewrite it from scratch.** Those 5000 lines contain bug fixes nobody remembers.
2. Write tests that record the **current** behaviour at the outermost level, including the parts that look odd.
3. Find members and functions that always appear together, and move each group into its own class (**S**).
4. Move hard dependencies such as the database and the time out to the constructor (**D**).
5. Take small steps, run the tests, merge. Start with the part that is edited most. Leave the stable part alone.

## 7. Interview questions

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

## 8. Before you walk into the interview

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
