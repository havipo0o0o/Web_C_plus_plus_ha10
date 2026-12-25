# Classes and the four pillars of OOP
@hook The four pillars of OOP are a familiar opening question. Anyone can recite the definitions; you stand out when you can say what an object really contains, where `this` comes from, and when **not** to use inheritance.

## 1. Definition and how it works

- **Class**: a blueprint made of data and the functions that work on it.
- **Object**: one concrete instance that takes up real memory.

The four pillars, one sentence each:

- **Encapsulation**: keep data and functions together, and allow changes only through public functions so the data stays valid.
- **Abstraction**: users see *what* it can do without needing to know *how*.
- **Inheritance**: a derived class takes on the interface and implementation of its base class.
- **Polymorphism**: the same call behaves differently depending on the object's real type.

### Under the hood: what an object contains, and what `this` is

```diagram object-this
1. Each object contains only its own data members.
2. The code of member functions sits in the text segment, **one shared copy**. Adding functions never makes an object bigger.
3. `a.add(5)` is really `add(&a, 5)`. The address of `a` is passed invisibly; that is `this`.
4. A call on `b` runs the same code with a different `this`.
```

```cpp run
#include <iostream>

class Account {
    int balance_ = 0;
public:
    void add(int n) { balance_ += n; }          // this->balance_ += n
    int  balance() const { return balance_; }   // this points to const
    static int fee() { return 2; }              // no this
};

int main() {
    Account a, b;
    a.add(5);
    std::cout << a.balance() << b.balance() << " " << sizeof(Account) << " " << Account::fee() << "\n";
}
```
```output
50 4 2
```

### Under the hood: construction and destruction order

```cpp run
#include <iostream>

struct Log {
    const char* n;
    Log(const char* n) : n(n) { std::cout << "+" << n << " "; }
    ~Log() { std::cout << "-" << n << " "; }
};

struct Base { Log b{"base"}; };

struct Car : Base {
    Log engine, wheels;                       // this order decides
    Car() : wheels("wheels"), engine("engine") { std::cout << "car "; }
};

int main() { Car c; }
```
```output
+base +engine +wheels car -wheels -engine -base
```

Construction: base class → members **in declaration order** → constructor body. Destruction is exactly the reverse. Writing the initializer list in another order only earns a warning (`-Wreorder`); it does not change the order.

## 2. Usage and pitfalls

- Make data members `private`. For plain data with no rules to protect, just use a `struct`.
- Initialize in the initializer list or right at the declaration, not by assigning in the constructor body.
- Mark single-argument constructors `explicit`.
- Prefer **containing** an object (composition) over inheriting from it.

### Mistake 1: initializing a member from one that has no value yet

```cpp run bad
#include <iostream>

struct Buffer {
    int bytes;                     // declared first, so initialized first
    int count;
    Buffer(int n) : count(n), bytes(count * 4) {}      // count is still garbage
};

int main() {
    Buffer b(10);
    std::cout << b.count << "\n";                      // do not trust b.bytes
}
```
```output
10
```

The fix: compute it from the parameter, `bytes(n * 4)`.

### Mistake 2: `Widget w();`

This declares a **function** called `w`; it does not create an object. Write `Widget w;` or `Widget w{};`.

### Mistake 3: missing `explicit`

`class String { String(int capacity); };` allows `String s = 10;` and passing the number `10` to a function that takes a `String`. `explicit` blocks that silent conversion.

### Mistake 4: a getter and a setter for every member

That is not encapsulation, just a longer way to write `public`. Offer meaningful actions: `withdraw(50)`, which checks the balance, instead of `setBalance(getBalance() - 50)`.

## 3. Comparison

| | Inheritance | Composition |
|---|---|---|
| Relationship | "is a" | "has a" |
| Coupling | tight: base changes affect derived classes | loose |
| Change at run time | no | yes, replace the member |
| Use it when | you need polymorphism through a shared interface | you want to reuse functionality |

| | Encapsulation | Abstraction |
|---|---|---|
| Question | who may change the data? | what does the user need to know? |
| Tools | `private`, public functions | interfaces, abstract classes |
| Benefit | the data is always valid | change the implementation without affecting users |

| Inheritance | The base's `public` becomes | Meaning |
|---|---|---|
| `public` | `public` | is a |
| `protected` | `protected` | rarely used |
| `private` | `private` | is implemented with |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
