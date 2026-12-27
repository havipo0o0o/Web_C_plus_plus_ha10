# Multiple inheritance and the diamond
@hook "What is the diamond problem" is close to guaranteed. If you can say why the object holds two copies of the base, how virtual inheritance fixes it and what that costs, you are ahead of most candidates.

## Overview

The lesson on [classes and OOP](#/en/l/classes-oop) covered what inheritance is: a derived class gets everything the base has and adds its own part. This lesson answers the questions that come next, in the order interviewers tend to ask them:

- how do `public`, `protected` and `private` inheritance differ?
- when a class has **two** bases, what does the object look like in memory?
- and what happens when those two share a grandparent?

Picture a photocopier: it is both a printer and a scanner. Printers and scanners are both "devices" with a serial number. So does a photocopier have one serial number or two? By default C++ answers **two**, and that is the root of the diamond problem.

```map
Three kinds of inheritance :: public, protected, private: who gets to see the base part.
Order of construction and destruction :: Bases first, then members, then the constructor body.
Multiple inheritance :: A class with several bases: several parts in the object, and pointers that shift.
The diamond problem :: Two bases share a grandparent: the object holds two copies of it.
Virtual inheritance :: Keep a single copy of the grandparent, built by the final class.
Inherit or contain :: "Is a" means inherit, "has a" means a member.
```

## 1. Three kinds of inheritance

### What it is

In `class D : public B`, the word `public` decides **how outsiders see the `B` part inside `D`**. It does not change whether `D` contains a `B`: that part is always in the object.

| Member of the base | `: public` | `: protected` | `: private` |
|---|---|---|---|
| `public` | `public` | `protected` | `private` |
| `protected` | `protected` | `protected` | `private` |
| `private` | not accessible | not accessible | not accessible |

To remember it: the kind of inheritance is the **highest access** a base member can keep. And what is `private` in the base always stays the base's own.

### How to use it

```cpp run
#include <iostream>

class Account {
public:
    void deposit(int n) { balance += n; }
    int total() const { return balance; }
protected:
    int balance = 0;                       // derived classes may use it
private:
    int pin = 1234;  // not even a derived class may touch it
};

class Savings : public Account {
public:
    void addInterest() { balance += balance / 10; }
    // int peek() { return pin; }          // error: pin is private to Account
};

int main() {
    Savings s;
    s.deposit(100);                        // a public base function stays public
    s.addInterest();
    // s.balance = 0;                      // error: balance is protected

    Account& a = s;                        // a Savings is an Account
    a.deposit(5);
    std::cout << s.total() << "\n";
}
```
```output
115
```

The line `Account& a = s;` is the whole point of `public` inheritance: a `Savings` can go anywhere an `Account` is expected. That is the **is-a** relationship.

With `private` inheritance that conversion is forbidden to outsiders:

```cpp run
#include <iostream>
#include <vector>

class Stack : private std::vector<int> {   // "implemented with", not "is a"
public:
    void push(int x) { push_back(x); }
    int pop() { int x = back(); pop_back(); return x; }
    using std::vector<int>::empty;         // re-open exactly one base function
};

int main() {
    Stack s;
    s.push(1);
    s.push(2);
    std::cout << s.pop() << s.pop() << s.empty() << "\n";
    // s.insert(s.begin(), 9);             // error: insert is hidden
    // error: outsiders may not treat a Stack as a vector
    // std::vector<int>& v = s;
}
```
```output
211
```

### Under the hood

In memory all three kinds are **identical**. The base part sits at the start of the object and the derived members follow. `public` or `private` is only a rule the compiler checks at compile time; it adds no instructions and no bytes.

Because the base part comes first, turning a `Savings*` into an `Account*` needs no arithmetic: it is the same address.

### When to use it

- `public`: when the derived class really **is a** base and can replace it everywhere. That is over 95% of cases.
- `private`: when you only want to **reuse the code** and keep that a secret. A plain member is usually clearer. You need `private` inheritance only to override a virtual function of the base or to reach its `protected` part.
- `protected`: you will almost never see it.

### Common mistakes

**Forgetting `public`.** `class D : B` means `private` inheritance, while `struct D : B` means `public`. The compiler then says "`B` is an inaccessible base of `D`".

**Making data `protected` for convenience.** Every derived class, including ones written by others, can then change `balance` without any check. Keep data `private` and give derived classes a `protected` function.

## 2. Order of construction and destruction

### What it is

Creating a derived object always takes three steps, in this order:

1. constructors of **the bases**, in the order they appear after the colon in the class declaration;
2. constructors of **the members**, in declaration order;
3. the body of its own constructor.

Destruction runs in **exactly the reverse order**. It is like a house: foundation, then walls, then roof; when you take it down, the roof goes first.

### How to use it

```cpp run
#include <iostream>

struct Say {
    const char* n;
    Say(const char* s) : n(s) { std::cout << "+" << n << " "; }
    ~Say() { std::cout << "-" << n << " "; }
};

struct Engine { Say s{"Engine"}; };
struct Radio  { Say s{"Radio"}; };

struct Car : Engine, Radio {
    Say wheels{"wheels"};
    Say doors{"doors"};
    Car() : doors("doors"), wheels("wheels") { std::cout << "| Car | "; }
    ~Car() { std::cout << "| ~Car | "; }
};

int main() {
    Car c;
}
```
```output
+Engine +Radio +wheels +doors | Car | | ~Car | -doors -wheels -Radio -Engine 
```

I wrote `doors` before `wheels` in the initializer list on purpose, yet `wheels` is still built first: **declaration order** decides. GCC warns about it with `-Wreorder`.

When the base needs arguments, the derived class passes them up in the initializer list. If it adds nothing of its own, `using` inherits all the base constructors:

```cpp run
#include <iostream>
#include <string>

struct Animal {
    std::string name;
    explicit Animal(std::string n) : name(std::move(n)) {}
};

struct Dog : Animal {
    int age;
    // passed up to the base
    Dog(std::string n, int a) : Animal(std::move(n)), age(a) {}
};

struct Cat : Animal {
    using Animal::Animal;                  // Cat("Tom") just works
};

int main() {
    Dog d("Rex", 3);
    Cat c("Tom");
    std::cout << d.name << d.age << " " << c.name << "\n";
}
```
```output
Rex3 Tom
```

### Under the hood

The compiler inserts the calls to the base constructors at the start of the derived constructor, and the calls to the base destructors at the end of the derived destructor. You do not write them, but they are there.

If the class has virtual functions, every constructor also sets the `vptr` to its own level. That is why a virtual call inside a base constructor never reaches the derived class: the derived part does not exist yet.

### Common mistakes

**Using a member that is not built yet.** `Car() : Engine(power), power(100) {}` is wrong: `Engine` is built first, so `power` is still garbage at that point.

**Deleting through a base pointer without a virtual destructor.** The derived part is never destroyed, and it is UB: see [virtual functions and vtables](#/en/l/virtual-vtable).

## 3. Multiple inheritance

### What it is

C++ lets a class derive from **several** classes at once: `class Copier : public Printer, public Scanner`. The object contains the full part of each base, one after another.

Java and C# do not allow this with classes, only with **interfaces**: classes that contain nothing but pure virtual functions and hold no data. In C++ that is also the safest way to use multiple inheritance.

### How to use it

```cpp run
#include <iostream>
#include <string>

struct Drawable  { virtual ~Drawable()  = default; virtual void draw() const = 0; };
struct Clickable { virtual ~Clickable() = default; virtual void click() = 0; };

// two abilities, neither base holds data
class Button : public Drawable, public Clickable {
    std::string label;
    int count = 0;
public:
    explicit Button(std::string s) : label(std::move(s)) {}
    void draw() const override { std::cout << "[" << label << " " << count << "]\n"; }
    void click() override { ++count; }
};

void press(Clickable& c) { c.click(); }  // knows only the ability it needs
void show(const Drawable& d) { d.draw(); }

int main() {
    Button b("OK");
    press(b);
    press(b);
    show(b);
}
```
```output
[OK 2]
```

`press` knows nothing about drawing and `show` knows nothing about clicking. Each function depends only on the ability it needs.

### Under the hood

The part of the second base is **not** at the start of the object. So converting to a pointer to the second base makes the compiler add an offset:

```cpp run
#include <iostream>

struct Printer { virtual ~Printer() = default; int pages = 0; };
struct Scanner { virtual ~Scanner() = default; int dpi = 300; };
struct Copier : Printer, Scanner { int copies = 1; };

int main() {
    Copier c;
    auto at = [&](const void* p) { return static_cast<const char*>(p) - reinterpret_cast<const char*>(&c); };
    std::cout << "Printer at " << at(static_cast<Printer*>(&c)) << "\n";
    std::cout << "Scanner at " << at(static_cast<Scanner*>(&c)) << "\n";
    std::cout << sizeof(Printer) << " " << sizeof(Scanner) << " " << sizeof(Copier) << "\n";
}
```
```output
Printer at 0
Scanner at 16
16 16 32
```

- Every base with virtual functions adds one `vptr`. `Copier` has **two** vptrs.
- When a virtual function called through a `Scanner*` lives in `Copier`, `this` must move back by 16 bytes. The compiler generates a tiny piece of code for that, called a **thunk**.
- `copies` slips into the padding at the end of the `Scanner` part, so the whole object still takes 32 bytes.

### When to use it

- When the bases are **interfaces** (only pure virtual functions): go ahead, as many as you need.
- One base with data and code, the rest interfaces: also fine.
- Two bases that both have data and state: stop and think. Usually one of them should be a member instead.

### Common mistakes

**Both bases have a function with the same name.** Calling `c.start()` is *ambiguous*, even when the parameters differ. Say `c.Printer::start()`, or write that function in the derived class.

**Casting to the second base through a `void*`.** The offset is not added, so the pointer refers to the wrong part: see [casts and RTTI](#/en/l/casts-rtti).

## 4. The diamond problem

### What it is

`Printer` and `Scanner` both derive from `Device`. `Copier` derives from both. Drawn on paper it looks like a diamond, hence the name.

Because each base part contains a full grandparent part, a `Copier` object has **two separate copies of `Device`**. Two things follow:

1. **Ambiguity**: for `c.serial` the compiler cannot tell which copy you mean, and reports an error.
2. **Inconsistent data**: change the serial number through `Printer`, read it through `Scanner`, and you still see the old value.

```diagram diamond
1. Plain inheritance: the `Printer` part and the `Scanner` part each carry their own `Device`.
2. Which copy is `c.serial`? The compiler does not guess, it reports *ambiguous*.
3. Virtual inheritance: only **one** `Device` is left, at the end of the object.
4. `Printer` and `Scanner` find it through the `vptr`: each table records how many bytes away `Device` is.
```

### How to use it

```cpp run
#include <iostream>

struct Device  { int serial = 1; };
struct Printer : Device {};
struct Scanner : Device {};
struct Copier  : Printer, Scanner {};

int main() {
    Copier c;
    // c.serial = 7;  // error: request for member 'serial' is ambiguous
    c.Printer::serial = 7;                 // naming the path works
    std::cout << c.Printer::serial << " " << c.Scanner::serial << "\n";
    std::cout << sizeof(Device) << " " << sizeof(Copier) << "\n";
    // Device& d = c;  // error: 'Device' is an ambiguous base of 'Copier'
}
```
```output
7 1
4 8
```

`7 1` is the data problem in person: one machine, two different serial numbers. `sizeof` is 8 because there are two `int`s.

### When to use it

Sometimes two copies are **exactly what you want**. Think of an object that sits in a "waiting" list and a "running" list at the same time, each needing its own `next` pointer. Then two copies of the "list node" part are required.

When both copies describe the same thing, like a serial number, merge them with virtual inheritance, or redesign so that there is no diamond.

### Common mistakes

**Thinking it is only a compile error.** `c.Printer::serial` compiles, which makes many people think the job is done. There are still two copies of the data and they can disagree.

**Blaming multiple inheritance.** When the bases are interfaces without data, this problem never appears.

## 5. Virtual inheritance

### What it is

Add the word `virtual` when deriving from the grandparent: `struct Printer : virtual Device`. It says: "if someone derives from me and from another class that also has a `virtual Device`, **share one** `Device`". The grandparent is then called a **virtual base**.

The word goes on the **two upper edges** of the diamond, that is on `Printer` and `Scanner`, not on `Copier`.

### How to use it

```cpp run
#include <iostream>

struct Device {
    int serial;
    explicit Device(int s) : serial(s) { std::cout << "Device(" << s << ") "; }
};
struct Printer : virtual Device { Printer() : Device(10) { std::cout << "Printer "; } };
struct Scanner : virtual Device { Scanner() : Device(20) { std::cout << "Scanner "; } };
struct Copier  : Printer, Scanner {
    // the final class must build Device itself
    Copier() : Device(99) { std::cout << "Copier\n"; }
};

int main() {
    Copier c;
    c.serial = 7;                                       // no longer ambiguous
    std::cout << c.Printer::serial << c.Scanner::serial << "\n";
    Device& d = c;  // converting to the grandparent works too
    std::cout << d.serial << "\n";
    Printer p;  // on its own, Printer builds its Device
    std::cout << "\n";
}
```
```output
Device(99) Printer Scanner Copier
77
7
Device(10) Printer 
```

Look closely at the first line. `Printer` says `Device(10)` and `Scanner` says `Device(20)`, but both are **ignored**. There is only one `Device`, so only one class may build it: the **most derived class**, here `Copier`. And it is built **first of all**.

### Under the hood

With plain inheritance `Device` sits at a fixed place inside `Printer`, so the compiler knows the address in advance. With virtual inheritance it does not: on its own, a `Printer` has `Device` right behind it; inside a `Copier`, `Device` is all the way at the end.

So each part carries a pointer to a table, and the table records "how many bytes away `Device` is" (the **vbase offset**). Reading `serial` through a `Printer*` becomes three steps: read the vptr, read the offset from the table, and only then read the data.

```cpp asm
struct Device  { int serial; };
struct Plain   : Device { int a; };
struct Virtual : virtual Device { int a; };

int plain(Plain* p) { return p->serial; }       // one load
int virt(Virtual* p) { return p->serial; }      // three loads
```

Press **Show assembly**: `plain` has a single `mov`, `virt` has three. The size grows as well, because of the vptrs:

```cpp run
#include <iostream>

struct Device { int serial = 0; };
struct P1 : Device { int p = 0; };          struct S1 : Device { int s = 0; };
struct C1 : P1, S1 { int c = 0; };
struct P2 : virtual Device { int p = 0; };  struct S2 : virtual Device { int s = 0; };
struct C2 : P2, S2 { int c = 0; };

int main() {
    std::cout << sizeof(P1) << " " << sizeof(C1) << "\n";   // plain
    std::cout << sizeof(P2) << " " << sizeof(C2) << "\n";   // virtual
}
```
```output
8 20
16 40
```

### When to use it

Use it when you really have a diamond **and** the grandparent has data that must be shared. The standard library has a real example: `std::iostream` derives from `std::istream` and `std::ostream`, and both derive virtually from `std::ios`, because a stream has one error state and one buffer.

### Common mistakes

**Putting `virtual` on `Copier`.** `struct Copier : virtual Printer, virtual Scanner` fixes nothing: there are still two `Device`s.

**Forgetting to build the grandparent in the final class.** If `Device` has no default constructor and `Copier` does not call `Device(...)`, you get the compile error "no matching function for call to `Device::Device()`". Every class that derives further from `Copier` has to remember it too.

**`static_cast` from the grandparent down.** It does not compile with a virtual base, because the distance is only known at run time. Use `dynamic_cast`.

## 6. Inherit or contain

### What it is

There are two ways for one class to reuse another:

- **Inheritance** (is-a): `class Car : public Vehicle`. A car **is a** vehicle.
- **Composition** (has-a): `class Car { Engine engine; };`. A car **has an** engine.

The common advice is "prefer composition over inheritance". The reason: inheritance is the **tightest** coupling two classes can have. The derived class sees the `protected` part, depends on how the base calls its virtual functions, and cannot swap its base at run time.

### How to use it

Take one job: writing logs to several places. With inheritance every combination needs its own class: `FileLogger`, `ConsoleLogger`, `FileAndConsoleLogger`... With composition you just put parts together:

```cpp run good
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Sink { virtual ~Sink() = default; virtual void write(const std::string& s) = 0; };
struct Console : Sink { void write(const std::string& s) override { std::cout << "console: " << s << "\n"; } };
struct Memory  : Sink { std::vector<std::string> lines; void write(const std::string& s) override { lines.push_back(s); } };

class Logger {                                          // has sinks, is not one
    std::vector<std::shared_ptr<Sink>> sinks;
public:
    void add(std::shared_ptr<Sink> s) { sinks.push_back(std::move(s)); }
    void log(const std::string& s) { for (auto& k : sinks) k->write(s); }
};

int main() {
    auto mem = std::make_shared<Memory>();
    Logger log;
    log.add(std::make_shared<Console>());
    log.log("start");
    log.add(mem);  // add a target at run time
    log.log("ready");
    std::cout << mem->lines.size() << "\n";
}
```
```output
console: start
console: ready
1
```

There is still inheritance here: `Console` **is a** `Sink`. Inherit to get a **common interface**, compose to **put parts together**. They work side by side.

### When to use it

Ask two questions before you type the colon:

1. "Everywhere the base is used, does it stay correct if I pass the derived class?" If not, do not inherit. This is the Liskov principle: see [SOLID](#/en/l/solid-patterns).
2. "Do I inherit so that **others can call me through the base**, or just to **borrow its code**?" To borrow code, use a member.

To forbid deriving from a class, write `class Config final { ... };`.

### Common mistakes

**Deriving from `std::vector` or `std::string`.** These classes have no virtual destructor. A `delete` through a `std::vector<int>*` is UB, and every vector function becomes public, breaking the rules of your class.

**Deep hierarchies.** With four or five levels, a change at the root breaks derived classes you did not know about. Keep it to one or two levels: interfaces on top, concrete classes below.

## 7. Putting it together

**Plain and virtual inheritance:**

| | Plain | Virtual |
|---|---|---|
| Copies of the grandparent in a diamond | two | one |
| Who builds the grandparent | the direct base | the most derived class |
| Reading the grandparent's data | one load | a table lookup first |
| Size | nothing extra | extra vptrs |
| `static_cast` down from it | allowed | no, use `dynamic_cast` |

**Which one to choose:**

| Situation | Use |
|---|---|
| Several separate abilities | several interfaces without data |
| You only want to reuse code | a member |
| Swap behaviour at run time | a member that points to an interface |
| A diamond with shared data on top | virtual inheritance |
| A diamond with only an interface on top | virtual inheritance is fine too, to keep conversions unambiguous |

**Removing the diamond altogether.** In real projects the best answer is usually not to have one. A photocopier **has** a printing unit and a scanning unit, and only one serial number, its own:

```cpp run good
#include <iostream>
#include <string>

struct IPrint { virtual ~IPrint() = default; virtual void print(const std::string& s) = 0; };
struct IScan  { virtual ~IScan()  = default; virtual std::string scan() = 0; };

struct PrintUnit { void run(const std::string& s) { std::cout << "print " << s << "\n"; } };
struct ScanUnit  { std::string run() { return "page"; } };

// two interfaces, no duplicated data
class Copier : public IPrint, public IScan {
    int serial_ = 42;  // exactly one serial number
    PrintUnit printer_;  // code reuse through members
    ScanUnit scanner_;
public:
    void print(const std::string& s) override { printer_.run(s); }
    std::string scan() override { return scanner_.run(); }
    void copy() { print(scan()); }
    int serial() const { return serial_; }
};

int main() {
    Copier c;
    c.copy();
    IPrint& p = c;  // still usable where only a printer is needed
    p.print("report");
    std::cout << c.serial() << "\n";
}
```
```output
print page
print report
42
```

Multiple inheritance is still there, but only for interfaces. The parts with data became members, so nothing is left to duplicate.

## 8. Interview questions

### [id-kinds] [fresher] How do public, protected and private inheritance differ?
@short
The kind of inheritance decides how outsiders see the base part. Public keeps the access levels and expresses "is a". Private makes everything from the base private, so it is only code reuse inside the class. Protected is in between and very rare. Private members of the base are never accessible to the derived class.
@detail
If you write nothing, `class` inherits `private`ly and `struct` inherits `public`ly.

Only `public` inheritance lets outsiders convert a `Derived*` to a `Base*`. The memory layout is identical for all three.
@follow How does private inheritance differ from a member? :: Private inheritance can override virtual functions and reach protected members of the base. If you need neither, a member is clearer.
@trap Saying the derived class "does not have" the private members of the base. They are in the object; it just may not name them.
@key
- public means "is a"
- private means code reuse
- base private members stay out of reach
- class defaults to private, struct to public

### [id-isa] [fresher] What is the difference between is-a and has-a? Give an example.
@short
Is-a is inheritance: a car is a vehicle, so a car can go wherever a vehicle is expected. Has-a is containment: a car has an engine, so the engine is a member. I prefer has-a, because inheritance ties the two classes together more tightly and cannot change at run time.
@detail
A quick test: replace the base with the derived class everywhere the base is used. If anything breaks, it is not is-a, however natural it sounds.
@follow Why do people say "prefer composition"? :: Because a member can be swapped for another one, is easy to replace with a fake in tests, and the outer class sees only its public part.
@trap Inheriting only to avoid rewriting a few functions.
@key
- is-a: public inheritance
- has-a: a member
- replacing base by derived must stay correct

### [id-diamond] [junior] What is the diamond problem, and how do you solve it?
@short
Classes B and C both derive from A, and D derives from both B and C. A D object has two separate copies of A, so naming a member of A is ambiguous, and the two copies can disagree. The fix is to let B and C derive virtually from A, which leaves a single shared copy. Even better is a redesign: use multiple inheritance only for interfaces, and turn the parts with data into members.
@detail
The word `virtual` goes on B and C, not on D.

A real example in the standard library: `std::iostream` is a diamond whose virtual base is `std::ios`.
@follow Does writing d.B::x solve it? :: It only silences the compile error. There are still two copies, and changing one does not affect the other.
@trap Saying "C++ does not allow it". It does, and the object really holds two copies.
@key
- two copies of the grandparent
- ambiguity and inconsistent data
- virtual on the two middle classes
- redesign with interfaces and members

### [id-ctor-order] [junior] With virtual inheritance, who calls the grandparent's constructor?
@short
The most derived class, that is, the class of the object actually being created. The calls written in the two middle classes are ignored. Virtual bases are always built first, then the ordinary bases, then members, then the constructor body. Destruction runs in reverse.
@detail
If the grandparent has no default constructor, **every** most derived class must call it, even one three levels further down. That is a good reason to keep virtual bases free of data, or to give them a default constructor.
@follow What if you create an object of a middle class? :: Then that class is the most derived one, so its own call is used.
@trap Saying each base calls it, so the grandparent's constructor runs twice.
@key
- the most derived class builds the virtual base
- it is built first
- calls in the middle classes are ignored

### [id-virtual-base] [middle] How is virtual inheritance implemented, and what does it cost?
@short
The position of the grandparent is no longer fixed relative to the middle class, so each part carries a vptr to a table that records the distance to the grandparent. Reading one of its members takes three loads instead of one. The object grows by a few pointers, and static_cast can no longer go down the hierarchy.
@detail
In the Itanium ABI used by GCC and Clang this distance is called the *vbase offset* and lives in the vtable. MSVC uses a separate table called the *vbtable*.

Converting a `Derived*` to a virtual base also needs the lookup, which the compiler can skip when it knows the real type.
@follow Is the slowdown noticeable? :: Rarely, except in a hot loop. The initialization rule hurts more, because every final class must remember to build the grandparent.
@trap Saying virtual inheritance requires virtual functions. The two uses of the keyword are unrelated: without any virtual function the object still gets a vptr, just to look up the offset.
@key
- vbase offset stored in a table
- extra memory reads
- a bigger object
- no static_cast down

### [id-multiple] [middle] When is multiple inheritance reasonable?
@short
When the bases are interfaces, meaning only pure virtual functions and no data. Then the class simply declares several abilities and nothing is duplicated. One base with an implementation plus a few interfaces is also fine. I avoid two bases that both hold data and use members instead.
@detail
Another use is **mixins** and policies: small bases, usually templates, that add one ability, such as `std::enable_shared_from_this`. See [C++ idioms](#/en/l/cpp-idioms).
@follow What if two interfaces have a function with the same signature? :: One override implements both. If they need different behaviour, add an intermediate class for each side that forwards to a differently named function.
@trap Saying "never use multiple inheritance".
@key
- interfaces without data
- at most one base with an implementation
- mixin, policy
- avoid two stateful bases

### [id-vector] [middle] Why should you not derive from std::vector?
@short
Because std::vector has no virtual destructor, so deleting the derived object through a vector pointer is undefined behaviour. It also has no virtual functions to override, so inheriting does not let you change its behaviour. And every vector function becomes public, so anyone can break the rules of my class. I make the vector a member and expose only the functions I need.
@detail
If you only want a few helpers, write **free functions** that take a `const std::vector<T>&`. They work with every existing vector and no type has to change.
@follow What about private inheritance from vector? :: Safer, because outsiders cannot convert it to a vector. But a member does the same and reads better.
@trap Saying "because vector is final". It is not, and the compiler lets you derive from it.
@key
- no virtual destructor
- no virtual functions to override
- exposes every function
- use a member or free functions

### [id-refactor] [senior] You inherit a six-level class hierarchy where every change at the root breaks something. What do you do?
@short
First I write tests that pin down the current behaviour. Then I separate the two jobs the hierarchy mixes up: the interface others call, and the code being reused. The interface becomes a few small abstract classes at the top. The reused code moves into classes of its own that become members. I do it one branch at a time, keeping everything working at each step, and mark leaf classes final so the tree stops growing.
@detail
The problem has a name: the **fragile base class**. Derived classes depend on details of the base, such as which function calls which, so changing its internals breaks them even when the interface stays the same.

Signs that a split is due: overrides with an empty body, type checks inside the base, or a `bool` flag at the root that only one branch uses.
@follow How do you convince the team to spend time on it? :: Tie it to upcoming work: refactor only the branch the next feature needs, and show the bugs or days the hierarchy has already cost.
@trap Proposing a rewrite from scratch.
@key
- tests that pin behaviour first
- separate interface from reuse
- composition, one branch at a time
- fragile base class

### [id-interface-evolve] [senior] You must add a function to an interface that many teams implement. How do you avoid breaking them?
@short
A new pure virtual function stops every implementation from compiling. I have two options. One is to give the function a default implementation, if a sensible default exists. The other is a new interface, such as IPrint2 deriving from IPrint, with callers using dynamic_cast to ask whether it is supported. For a binary library, adding a virtual function also changes the vtable, so the second option is the only safe one.
@detail
The second pattern is what Windows COM and many plugin systems have used for decades: a published interface is **never changed**, only new ones are added.
@follow Is there a downside to a default implementation? :: Yes. A class that forgets to implement it gets no warning, and the default may be wrong for it. Log it, or return a clear "not supported" error.
@trap Just saying "add it and fix all the classes", forgetting that some of them belong to other teams or companies.
@key
- a new pure virtual breaks every implementation
- a default implementation
- a new interface and dynamic_cast
- ABI, vtable

## 9. Before you walk into the interview

**Five things to remember**

1. `public` inheritance means "is a". To reuse code only, use a member.
2. Construction: virtual bases, bases, members, body. Destruction in reverse.
3. The diamond: two copies of the grandparent, both ambiguous and inconsistent.
4. Virtual inheritance goes on the two middle classes; the most derived class builds the grandparent.
5. Multiple inheritance is safest when the bases are interfaces without data.

**Useful phrases**

| Term | How to use it |
|---|---|
| multiple inheritance | Multiple inheritance is fine when the bases are pure interfaces. |
| diamond problem | The diamond problem gives you two copies of the base class. |
| virtual base class | The most derived class constructs the virtual base. |
| composition over inheritance | I prefer composition over inheritance for code reuse. |
| ambiguous | The call is ambiguous because both bases define it. |

**Further reading:** [Derived classes and virtual bases](https://en.cppreference.com/w/cpp/language/derived_class) · [Multiple inheritance in the ISO C++ FAQ](https://isocpp.org/wiki/faq/multiple-inheritance) · [C++ Core Guidelines: class hierarchies](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-hier)
