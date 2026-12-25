# Classes and the four OOP pillars
@hook The four pillars of OOP are a familiar opening question. Anybody can recite definitions; you score when you can say what an object really contains, where `this` comes from and when **not** to inherit.

## Overview

Try writing banking software with loose variables and functions: there is a variable `balance`, dozens of functions, and every function can modify `balance`. One day the balance is negative. Who did it? You would have to read every function to find out.

**Object-oriented programming** (OOP) solves this by grouping data with the functions that are allowed to touch it into one unit called a **class**. There is only one door through which the balance can change. From that idea grow the four pillars that every interview asks about:

```map
Classes and objects :: The blueprint, and the thing built from it.
Constructors and destructors :: What runs when an object is born and when it dies.
The this pointer :: How a member function knows which object it works for.
Encapsulation :: Keep data inside, let it change only through the front door.
Inheritance :: Build a new class on top of an existing one.
Polymorphism :: One call, many ways of doing it.
Abstraction :: Show what can be done, hide how.
```

The first three parts are the foundation. The other four are the pillars, and each builds on the previous one in this order.

## 1. Classes and objects

### What it is

- A **class** is a blueprint: it says which data an object will have and what it can do. The class itself takes no memory at run time.
- An **object** is what you build from the blueprint, and it occupies real memory. One class can produce any number of objects, each with its own data.

The data in a class are its **data members**, the functions are its **member functions** (methods).

### How to use it

```cpp run
#include <iostream>
#include <string>

class Dog {
public:                                     // everybody may use this part
    explicit Dog(std::string n) : name(std::move(n)) {}
    void bark() const { std::cout << name << ": woof\n"; }
private:                                    // only Dog's own functions may
    std::string name;
};

int main() {
    Dog a("Rex"), b("Milo");                // two objects, each with its own name
    a.bark();
    b.bark();
}
```
```output
Rex: woof
Milo: woof
```

### Under the hood

An object contains only its **data members**, in declaration order, plus padding. Functions are not inside the object. So a `Dog` is exactly as large as one `std::string`, whether it has one function or a hundred.

In C++ `struct` and `class` are the same thing with different defaults: `struct` is `public`, `class` is `private`.

### Common mistakes

**`Dog d();` does not create an object.** The compiler reads it as "declare a **function** named `d` that takes nothing and returns a `Dog`". Write `Dog d;` or `Dog d{};`.

**Forgetting the `;` after the closing `}` of a class.** The error usually points to the next line and looks unrelated.

## 2. Constructors and destructors

### What it is

- A **constructor** runs when an object is created. Its job: bring the object into a usable state.
- A **destructor** (`~Dog`) runs when the object dies. Its job: give back what the object holds, such as memory, a file or a lock.

### How to use it

Initialize members in the **initializer list**, the part after the colon:

```cpp run
#include <iostream>
#include <string>

class User {
    std::string name;
    int level = 1;                              // a default right here
public:
    User(std::string n, int l) : name(std::move(n)), level(l) {}
    explicit User(std::string n) : User(std::move(n), 1) {}     // delegates to the other constructor
    void show() const { std::cout << name << " " << level << "\n"; }
};

int main() {
    User("Ann", 5).show();
    User("Bob").show();
}
```
```output
Ann 5
Bob 1
```

**Why not assign inside the constructor body?** Because by the time you reach the `{`, every member **has already been created**. Assigning there does the work twice: create it empty, then overwrite it. Worse, some things cannot be assigned at all: `const` members, references, and types without a default constructor.

**What is `explicit` for?** A constructor with one parameter is an implicit conversion. Without `explicit`, the function `void greet(User u)` also accepts `greet(std::string("Ann"))`, perhaps without you meaning it. Write `explicit` by default. Leave it out only when the conversion is obvious, such as `const char*` to `std::string`.

### Under the hood

```diagram ctor-order
1. Creating a derived object: the **base class** part is built first.
2. Then the **members**, in the order they are **declared**, not the order written in the initializer list.
3. The **constructor body** runs last. By then everything is ready.
4. Destruction goes **exactly backwards**: the destructor body, the members, then the base class.
```

```cpp run
#include <iostream>

struct Log {
    const char* n;
    Log(const char* n) : n(n) { std::cout << "+" << n << " "; }
    ~Log() { std::cout << "-" << n << " "; }
};

struct Base { Log b{"base"}; };

struct Car : Base {
    Log engine, wheels;                                         // this order decides
    Car() : wheels("wheels"), engine("engine") { std::cout << "car "; }     // writing it the other way changes nothing
};

int main() { Car c; }
```
```output
+base +engine +wheels car -wheels -engine -base
```

The order is reversed because something created later may depend on something created earlier.

### Common mistakes

**Initializing a member from one that has no value yet:**

```cpp run bad
#include <iostream>

struct Buffer {
    int bytes;                     // declared first, so initialized first
    int count;
    Buffer(int n) : count(n), bytes(count * 4) {}      // count is still garbage when bytes is computed
};

int main() {
    Buffer b(10);
    std::cout << b.count << "\n";                      // count is right, b.bytes cannot be trusted
}
```
```output
10
```

Compute from the parameter to be safe: `bytes(n * 4)`. The compiler warns about this with `-Wall`.

**Calling a virtual function in a constructor.** The derived part does not exist yet, so the base version runs. See [Virtual functions and vtables](#/en/l/virtual-vtable).

## 3. The this pointer

### What it is

The code of a member function exists **once**, shared by all objects. So when you call `a.add(5)`, how does the function know to change `a` and not `b`? The address of `a` is passed in invisibly. Inside the function that address is called `this`.

```diagram object-this
1. Each object contains only its own data members.
2. The code of member functions sits in the text segment, **one shared copy**. Adding functions never makes an object bigger.
3. `a.add(5)` is really `add(&a, 5)`. The address of `a` is passed invisibly; that is `this`.
4. A call on `b` runs the same code with a different `this`.
```

### How to use it

```cpp run
#include <iostream>

class Account {
    int balance = 0;
public:
    Account& add(int n) {
        this->balance += n;                     // balance += n means the same
        return *this;                           // returns this very object, so calls can be chained
    }
    int  get() const { return balance; }        // const: this points to a read only object
    static int fee() { return 2; }              // static: there is no this
};

int main() {
    Account a, b;
    a.add(5).add(10);
    std::cout << a.get() << " " << b.get() << " " << sizeof(Account) << " " << Account::fee() << "\n";
}
```
```output
15 0 4 2
```

### Under the hood

`this` goes in as the first argument, in register `rdi` on Linux x86-64. Calling an ordinary member function costs no more than calling a free function that takes a pointer.

In a `const` function, `this` has type `const Account*`. That is why the compiler rejects any line that modifies the data, and why a `const` object can only call `const` functions.

### Common mistakes

**A parameter with the same name as a member.** `void set(int balance) { balance = balance; }` assigns the parameter to itself. Write `this->balance = balance;`, or choose another name.

**Keeping `this` longer than the object.** A `[this]` lambda that is put into a queue and runs after the object is destroyed uses a dangling pointer.

## 4. Encapsulation

### What it is

**Encapsulation**: keep data `private` and let it change only through public functions. The goal is not secrecy but **keeping the data valid at all times**.

A condition that must always hold for a class is its **invariant**, for example "the balance is never negative". The constructor establishes it and every public function preserves it.

### How to use it

```cpp run
#include <iostream>

class Account {
    int balance = 0;                                // invariant: always >= 0
public:
    void deposit(int n)  { if (n > 0) balance += n; }
    bool withdraw(int n) {
        if (n <= 0 || n > balance) return false;    // the only way out, so one check is enough
        balance -= n;
        return true;
    }
    int get() const { return balance; }
};

int main() {
    Account a;
    a.deposit(100);
    std::cout << a.withdraw(30) << a.withdraw(500) << " " << a.get() << "\n";
    // does not compile
}
```
```output
10 70
```

There are three levels of access:

| | The class's own functions | Derived classes | Outside |
|---|---|---|---|
| `public` | yes | yes | yes |
| `protected` | yes | yes | no |
| `private` | yes | no | no |

### Under the hood

Access is checked **at compile time** and costs nothing at run time. In memory a `private` member sits right next to the `public` ones with no protection. Encapsulation guards against mistakes, not against attackers.

### When to use it

When members have **constraints** between them. If every value is valid, as in `struct Point { int x, y; };`, leave them `public`.

### Common mistakes

**Writing a getter and a setter for every member.** That is just `public` with more typing. Offer meaningful **actions**: `withdraw(50)` instead of `setBalance(getBalance() - 50)`.

**Returning a reference to internal data.** `std::vector<int>& items()` opens the back door wide, and anybody can modify it without any check. Return a `const` reference.

## 5. Inheritance

### What it is

**Inheritance**: a new class takes over the data and functions of an existing one, then adds or changes things. The old class is the base class, the new one the derived class. `public` inheritance says "the derived class **is a** kind of base class".

### How to use it

```cpp run
#include <iostream>
#include <string>

class Animal {
    std::string name;
public:
    explicit Animal(std::string n) : name(std::move(n)) {}
    const std::string& who() const { return name; }
};

class Bird : public Animal {                        // a Bird is an Animal
    int wings = 2;
public:
    explicit Bird(std::string n) : Animal(std::move(n)) {}      // the base part must be built
    int count() const { return wings; }
};

void greet(const Animal& a) { std::cout << "hi " << a.who() << "\n"; }

int main() {
    Bird b("Kiwi");
    greet(b);                                       // a Bird works where an Animal is expected
    std::cout << b.count() << "\n";
}
```
```output
hi Kiwi
2
```

### Under the hood

A derived object **contains a complete base object** at its beginning, followed by its own members. Because the base part comes first, a `Bird*` can be used as an `Animal*` without changing the address.

### When to use it

When there is a true "is a" relationship and you need to handle many kinds through one base type. If you only want to **reuse code**, **contain** it as a member (composition):

| | Inheritance | Composition |
|---|---|---|
| Relationship | "is a": a bird is an animal | "has a": a car has an engine |
| Coupling | tight, changes in the base affect the derived class | loose |
| Can change at run time | no | yes, swap the member |
| Use it when | you need polymorphism | you want to reuse functionality |

### Common mistakes

**Inheriting because things "look similar".** If `Stack` inherits from `vector` to reuse `push_back`, it also exposes `insert` in the middle, which breaks the meaning of a stack. Contain a `vector` instead.

**Deep inheritance trees.** Change something at the top and you cannot tell what breaks below. Two levels are enough for most cases: an interface and the classes that implement it.

## 6. Polymorphism

### What it is

**Polymorphism**: the same call, but what happens depends on the **real type** of the object. The calling code does not need to know how many kinds there are, and adding a new kind does not change it.

### How to use it

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Shape {
    virtual double area() const = 0;                // derived classes must answer
    virtual ~Shape() = default;
};
struct Square : Shape {
    double side;
    explicit Square(double s) : side(s) {}
    double area() const override { return side * side; }
};
struct Circle : Shape {
    double r;
    explicit Circle(double x) : r(x) {}
    double area() const override { return 3 * r * r; }      // pi = 3 keeps the numbers simple
};

double total(const std::vector<std::unique_ptr<Shape>>& v) {
    double s = 0;
    for (const auto& p : v) s += p->area();         // no if that asks "which shape"
    return s;
}

int main() {
    std::vector<std::unique_ptr<Shape>> v;
    v.push_back(std::make_unique<Square>(2));
    v.push_back(std::make_unique<Circle>(1));
    std::cout << total(v) << "\n";
}
```
```output
7
```

Add a `Triangle` tomorrow and the function `total` does not change by a single character.

### Under the hood

The keyword `virtual` gives every object an extra hidden pointer to the function table of its class. The call `p->area()` looks into that table at run time. Details in [Virtual functions and vtables](#/en/l/virtual-vtable).

That is **dynamic** polymorphism. Overloading and templates are polymorphism as well, but the function is chosen at compile time, which is called **static** polymorphism. See [Static and dynamic polymorphism](#/en/l/static-dynamic-poly).

### Common mistakes

**Copying a derived object into a base variable.** `Shape s = circle;` cuts off the derived part (object slicing). Polymorphism only works through pointers and references.

**A base class without a `virtual` destructor.** Deleting a derived object through a base pointer is then UB.

## 7. Abstraction

### What it is

**Abstraction**: users of a class only see **what it can do** and need not know **how**. To drive a car you need the wheel and the pedals, not whether the engine burns gasoline or runs on electricity.

### How to use it

The clearest tool in C++ is an **interface**: a class that has only pure virtual functions.

```cpp run
#include <iostream>
#include <map>
#include <string>

struct Storage {                                        // says only what can be done
    virtual void save(const std::string& k, int v) = 0;
    virtual int  load(const std::string& k) const = 0;
    virtual ~Storage() = default;
};

class MemoryStorage : public Storage {                  // one way of doing it
    std::map<std::string, int> data;
public:
    void save(const std::string& k, int v) override { data[k] = v; }
    int  load(const std::string& k) const override { auto it = data.find(k); return it == data.end() ? 0 : it->second; }
};

void play(Storage& s) { s.save("score", s.load("score") + 10); }    // does not know where the data lives

int main() {
    MemoryStorage m;
    play(m);
    play(m);
    std::cout << m.load("score") << "\n";
}
```
```output
20
```

To store data in a file, write a `FileStorage` as well. The function `play` stays the same.

### When to use it

At the borders between parts of a program: where the implementation may change later, or where tests need to plug in a fake. A class with a single implementation that nobody needs to replace does not need an interface.

### Common mistakes

**Mixing up encapsulation and abstraction.** Encapsulation answers "**who may change** this data?". Abstraction answers "what do users **need to know**?". A class can be perfectly encapsulated and still reveal how it works, for example through a function called `getMysqlConnection()`.

## 8. Putting it together

**The four pillars in one table:**

| Pillar | Answers the question | Tool in C++ | Benefit |
|---|---|---|---|
| Encapsulation | who may change the data? | `private`, public functions | the data is always valid |
| Abstraction | what do users need to know? | interfaces, pure virtual functions | change the implementation without touching users |
| Inheritance | how is the new kind like the old one? | `class B : public A` | a common base type |
| Polymorphism | one type to call, many behaviors? | `virtual`, `override` | add new kinds without changing old code |

**All four at once in a payroll system:**

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

class Employee {                                                    // abstraction: everybody can answer pay()
    std::string name;                                               // encapsulation
public:
    explicit Employee(std::string n) : name(std::move(n)) {}
    virtual ~Employee() = default;
    const std::string& who() const { return name; }
    virtual int pay() const = 0;
};

class Monthly : public Employee {                                   // inheritance
    int salary;
public:
    Monthly(std::string n, int s) : Employee(std::move(n)), salary(s) {}
    int pay() const override { return salary; }
};

class Hourly : public Employee {
    int hours, rate;
public:
    Hourly(std::string n, int h, int r) : Employee(std::move(n)), hours(h), rate(r) {}
    int pay() const override { return hours * rate; }
};

int main() {
    std::vector<std::unique_ptr<Employee>> team;
    team.push_back(std::make_unique<Monthly>("Ann", 1000));
    team.push_back(std::make_unique<Hourly>("Bob", 40, 20));
    for (const auto& e : team) std::cout << e->who() << " " << e->pay() << "\n";    // polymorphism
}
```
```output
Ann 1000
Bob 800
```

**When do you not need OOP?** When there is no state to protect. A function that computes tax from income is a free function, it does not need a `TaxCalculator` class. For plain data use a `struct`.

**Want to hide even the `private` members from the header?** There is a technique called Pimpl: the header only contains a pointer to the implementation, which lives in the `.cpp`. When the inside changes, the users need not be recompiled. See [Pimpl, type erasure, CRTP, policies](#/en/l/cpp-idioms).

**Order of preference when designing:** a free function if it is enough, then a `struct`, then a class with an invariant, then composition, and inheritance last.

## 9. Interview questions

### [co-four] [fresher] Explain the four pillars of OOP.
@short
Encapsulation hides the data and only lets public functions change it, so it stays valid. Abstraction shows users only what they need. Inheritance lets a derived class reuse and extend a base class. Polymorphism means one call runs the version for the real type. For example, calling draw on a Shape pointer draws a circle or a square depending on the object.
@detail
Use **one running example**, such as `Shape`: `area_` is private (encapsulation), `draw()` is the interface (abstraction), `Circle : Shape` (inheritance), `shape->draw()` (polymorphism).
@follow Which one matters most? :: I would say encapsulation, because it lets you change the inside without breaking other code. Inheritance should be used sparingly.
@trap Reciting four definitions without an example.
@key
- encapsulation, abstraction
- inheritance, polymorphism
- one example for all four

### [co-this] [fresher] What is the this pointer?
@short
It is a pointer to the object the member function was called on. The compiler passes it as a hidden parameter, so one copy of the code works for every object. I use it when a parameter has the same name as a member, when returning the object itself for chained calls, and when checking for self-assignment.
@detail
A `static` function has no `this`, so it can only use static members. In a `const` function, `this` is a pointer to const.
@follow Is delete this valid? :: Yes, if the object was created with new and nobody touches it afterwards. Some reference-counting libraries do it, but normally avoid it.
@trap Saying "this is stored in the object".
@key
- hidden parameter, the object's address
- static functions do not have it
- not stored in the object

### [co-init-list] [junior] Why use an initializer list instead of assigning in the constructor body?
@short
Because members are always initialized before the constructor body starts. Assigning in the body means creating a default value and then replacing it, so the work is done twice. Also, const members, references and types without a default constructor must be initialized in the list.
@detail
The order follows the declarations, not the list. For a member with a fixed default, initializing at the declaration is the shortest: `int count_ = 0;`.
@follow Is it faster for an int? :: No difference, since an int has no constructor. But it is still a good habit, so no variable is left uninitialized.
@trap Saying the initializer list runs in the order you wrote it.
@key
- avoids create-then-assign
- required for const and references
- declaration order

### [co-order] [junior] In what order do constructors and destructors run with inheritance?
@short
Construction goes from the inside out: the base class first, then the members in declaration order, then the body of the derived constructor. Destruction is exactly the reverse. That way, when the derived constructor runs, the base part is ready to use.
@detail
With several base classes, the order is that of the inheritance list. `virtual` base classes are constructed first, by the most derived class.
@follow What if a constructor throws halfway? :: The parts already constructed are destroyed in reverse, but the object's own destructor does not run.
@trap Saying the derived class is constructed first.
@key
- base, members, constructor body
- destruction in reverse
- members in declaration order

### [co-composition] [middle] When do you use inheritance, and when composition?
@short
Public inheritance when the derived class really is a kind of the base and can replace it everywhere. If I only want to reuse code, I hold the object as a member. Composition has looser coupling, can change at run time and is easier to test. In practice I mostly inherit from interfaces that have only pure virtual functions.
@detail
A classic bad example: `class Stack : public std::vector<int>`. Users can call `insert` in the middle, which breaks what a stack means; besides, vector has no virtual destructor.

Another one: a square that inherits from a rectangle with its own `setWidth`, which violates the Liskov substitution principle.
@follow When would you use private inheritance? :: When you need to override a virtual function or want the empty base optimization without exposing an "is a" relationship. It is rarely needed.
@trap Using inheritance only to avoid rewriting code.
@key
- "is a" versus "has a"
- substitutable (Liskov)
- composition is less coupled

### [co-explicit] [middle] What does explicit do, and when should you leave it out?
@short
It stops a constructor from being used for silent conversions. Say a function takes a Timeout that can be built from an int: without explicit, calling it with the number 5 compiles, and nobody knows whether that means seconds or milliseconds. I mark every single-argument constructor explicit unless the two types really mean the same thing, like string from const char*.
@detail
Since C++11 it also applies to constructors with several parameters (blocking `f({1, 2})`) and to conversion operators, such as `explicit operator bool()`.
@follow Does explicit operator bool still work in an if? :: Yes. if, while, !, && and || are special contexts that allow it. Adding it to a number does not compile.
@trap Saying explicit "means the constructor must be called".
@key
- blocks implicit conversion
- single-argument constructors
- explicit operator bool

### [co-invariant] [senior] What is a class invariant, and how does it shape a design?
@short
It is a condition that always holds between public calls, for example that size is never larger than capacity. The constructor establishes it, every function must keep it, and nothing outside may break it. A class with no invariant is just data, so a struct is enough. I design so that invalid states cannot be represented.
@detail
Consequences:

- A constructor must produce an object that is ready to use. No "call `init()` later".
- If the constructor cannot establish it, throw, or use a factory function returning `std::optional`.
- Returning a non-const reference to a member opens the door for outsiders to break the invariant.
@follow Why avoid a separate init function? :: Because the object then exists for a while in an invalid state, and every other function has to check for that.
@trap A vague answer such as "data must be private".
@key
- a condition that always holds
- the constructor sets it, functions keep it
- no two-step init
- no invariant means use a struct

### [co-pimpl] [senior] What is the pimpl idiom, and what does it cost?
@short
All data members are hidden in a class defined in the cpp file, and the header holds only a unique_ptr to it. The benefits: changing the inside does not recompile users, and a library keeps a stable ABI. The cost is one heap allocation, an extra pointer hop, and less inlining.
@detail
A detail people trip over: the destructor must be defined in the cpp file, because in the header `Impl` is incomplete and `unique_ptr` does not know how to destroy it. The move functions are the same.
@follow What other ways keep an ABI stable? :: Expose a pure virtual interface with a factory function, or a C-style API with an opaque pointer.
@trap Using pimpl for every class, even small ones in hot loops.
@key
- data hidden in the cpp file
- fewer rebuilds, stable ABI
- costs an allocation and a pointer hop
- destructor in the cpp file

## 10. Before you walk into the interview

**Five things to remember**

1. An object holds only data; function code is shared; `this` is a hidden parameter.
2. Members are initialized in declaration order.
3. Construction: base → members → body. Destruction: the reverse.
4. Prefer composition; inherit only for a real "is a".
5. Encapsulation protects invariants; it is not writing getters and setters.

**Useful phrases**

| Term | How to use it |
|---|---|
| encapsulation | Encapsulation protects the class invariants. |
| inheritance | I prefer composition over inheritance. |
| polymorphism | Polymorphism lets one call behave differently. |
| constructor | The constructor establishes the invariant. |
| invariant | Every public function must preserve the invariant. |

**Further reading:** [Constructors](https://en.cppreference.com/w/cpp/language/constructor) · [Core Guidelines: C.2](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rc-struct) · [ISO C++ FAQ: Inheritance](https://isocpp.org/wiki/faq/basics-of-inheritance)
