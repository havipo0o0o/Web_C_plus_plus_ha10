# Static and dynamic polymorphism
@hook C++ has six ways to get "one call, many behaviours". They differ in who picks the function and when. Choosing a tool for a reason, not out of habit, is what interviewers want to see.

## Overview

**Polymorphism** means one name with many behaviours. You write `area(x)`: for a circle it computes one thing, for a square another. The question is always the same: which function does this call reach, and **who decides**?

Think of lunch:

- **Static polymorphism**: you ordered the day before. The food is ready when you arrive, but you cannot change your mind. The compiler picks the function at **compile time**.
- **Dynamic polymorphism**: you order at the restaurant. Flexible, but you wait a little. The program picks the function at **run time**.

Two terms used all through this lesson: the **static type** is the type written in the code, the **dynamic type** is the real type of the object at run time. With `Base& b = derived;` the static type of `b` is `Base` and the dynamic type is `Derived`.

```map
Overloading :: Many functions with one name, chosen by the arguments.
Overriding and name hiding :: A derived class replaces a virtual function, or hides a base function by accident.
Templates :: The compiler writes a separate version for every type.
CRTP :: The base class knows who the derived class is, so no vtable is needed.
std::variant :: A box that holds exactly one of a few given types.
Type erasure :: Hide the real type, keep only the operations you need.
```

The first two parts are the two words people mix up most. Parts 3 and 4 choose at compile time. Parts 5 and 6 choose at run time without a class hierarchy. The mechanism of virtual functions has its own lesson: [Virtual functions and vtables](#/en/l/virtual-vtable).

## 1. Overloading

### What it is

**Overloading**: several functions with the **same name but different parameters** in the same scope. The compiler looks at the number and types of the arguments at the call and chooses right there, at **compile time**. It costs nothing at run time.

"Different parameters" means a different number, different types, or for member functions a different `const` at the end. **The return type does not count**: declaring both `int f()` and `double f()` is an error, because nobody can tell from the call `f();` which one you want.

### How to use it

```cpp run
#include <iostream>
#include <string>

void show(int n)                { std::cout << "int " << n << "\n"; }
void show(double d)             { std::cout << "double " << d << "\n"; }
void show(const std::string& s) { std::cout << "string " << s << "\n"; }

int main() {
    show(3);          // exact match for int
    show(2.5);        // exact match for double
    show("hi");       // const char* converts to std::string
    show('a');        // there is no char version: int is chosen, prints 97
}
```
```output
int 3
double 2.5
string hi
int 97
```

The last line deserves attention: there is no `show(char)`, and yet the compiler does not complain. It picks `show(int)` and not `show(double)`. Why?

### Under the hood

The compiler goes through three steps, called **overload resolution**:

```diagram overload-pick
1. Collect every function named `f` that is visible from the call.
2. Drop the ones that cannot be called with this argument. A `char` does not turn into a `const char*`.
3. Rank the rest by how much conversion they need. `char` to `int` is lighter than `char` to `double`, so `f(int)` wins.
```

The ranking, from best to worst:

1. **Exact match**: `int` to `int`. Array to pointer and adding `const` also belong here.
2. **Promotion**: `char`, `short`, `bool` to `int`; `float` to `double`.
3. **Standard conversion**: `int` to `double`, `Derived*` to `Base*`, pointer to `bool`.
4. **User-defined conversion**: through a constructor or a conversion operator, like `const char*` to `std::string`.

When two functions rank equally the compiler does not guess, it reports `ambiguous`. The one tie-breaker: if an ordinary function and a template rank equally, the ordinary function wins.

### Common mistakes

**A string that ends up in the `bool` version.** The ranking above explains a very common bug:

```cpp bad run
#include <iostream>
#include <string>

void note(bool b)               { std::cout << "bool " << b << "\n"; }
void note(const std::string& s) { std::cout << "string " << s << "\n"; }

int main() {
    note("disk full");      // pointer to bool: rank 3, beats std::string at rank 4
}
```
```output
bool 1
```

`"disk full"` is an array of `char`, it becomes a pointer, and a non-null pointer becomes `true`. The fix: add a version `note(const char*)` so that there is an exact match.

**An ambiguous call.** With `f(int)` and `f(double)`, the call `f(5L)` is a problem: `long` to `int` and `long` to `double` are both rank 3, so the compiler reports `ambiguous`. Convert explicitly at the call, or add a version for `long`.

## 2. Overriding and name hiding

### What it is

These two happen between a **base class and a derived class**, and are quite different from overloading:

- **Overriding**: the derived class rewrites a **virtual** function of the base class with the **same signature**. The function is chosen at **run time** by the dynamic type.
- **Name hiding**: the derived class declares a function with the **same name** that overrides nothing. When you call through the derived class, **every** function of that name in the base class disappears from view, even those with other parameters.

Why does hiding happen? The compiler looks a name up scope by scope, from the inside out, and **stops at the first scope that has the name**. Once it has seen `f` in the derived class, it does not look into the base class. So functions of the base and the derived class do not form one overload group by themselves.

### How to use it

```cpp run
#include <iostream>

struct Base {
    virtual void draw() const { std::cout << "Base::draw\n"; }
    void f(int)               { std::cout << "Base::f(int)\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void draw() const override { std::cout << "Derived::draw\n"; }        // overrides
    void f(double)             { std::cout << "Derived::f(double)\n"; }   // hides f(int)
};

int main() {
    Derived d;
    Base& b = d;        // static type Base, dynamic type Derived
    b.draw();           // virtual: by the dynamic type
    b.f(1);             // ordinary: by the static type
    d.f(1);             // f(int) is hidden, 1 becomes 1.0
}
```
```output
Derived::draw
Base::f(int)
Derived::f(double)
```

Look at the last line: `f(int)` would match much better, but the compiler never sees it. To bring the base functions back, write `using`:

```cpp
struct Derived : Base {
    using Base::f;          // bring every f of the base into this scope
    void f(double);
};
```

Now `d.f(1)` calls `Base::f(int)`, because both functions are in one scope and overload resolution works as usual.

### When to use it

- `override`: every time you override, no exceptions. When somebody changes the signature in the base class, all derived classes that no longer match become compile errors, instead of silently turning into different functions.
- `final`: when nobody should override any further. It also lets the compiler call directly.
- Name hiding: do not use it on purpose. Pick another name.

### Common mistakes

**One missing `const` makes it a different function.** Without `override` the compiler says nothing. The full example is in [Virtual functions and vtables](#/en/l/virtual-vtable).

**Default arguments on virtual functions.** The result is a mix of two classes:

```cpp bad run
#include <iostream>

struct Base {
    virtual void f(int n = 1) { std::cout << "Base " << n << "\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void f(int n = 2) override { std::cout << "Derived " << n << "\n"; }
};

int main() {
    Derived d;
    Base& b = d;
    b.f();              // Derived's body, Base's default value
}
```
```output
Derived 1
```

The compiler fills the default value in at the call, at compile time, when it only knows the static type. The body is chosen at run time. If you need a default value, use the **NVI** pattern (non-virtual interface): a public non-virtual function that calls a `private` virtual one.

```cpp
class Base {
public:
    void f(int n = 1) { doF(n); }      // only one place has the default value
    virtual ~Base() = default;
private:
    virtual void doF(int n) = 0;       // derived classes write only this part
};
```

This pattern is also a handy single place for logging or common checks.

## 3. Templates

### What it is

A **template** is a mould from which the compiler **writes the function or class itself** for every type you use. Call it with `Duck` and there is a version for `Duck`, call it with `Robot` and there is a version for `Robot`. Creating such a version is called **instantiation**, and it happens entirely at compile time.

The types need not be related to each other. They only need the operations that the template uses.

### How to use it

```cpp run
#include <iostream>

struct Duck  { const char* speak() const { return "quack"; } };
struct Robot { const char* speak() const { return "beep"; } };      // no common base class

template <class T>
void twice(const T& t) { std::cout << t.speak() << " " << t.speak() << "\n"; }

int main() {
    twice(Duck{});       // the compiler generates twice<Duck>
    twice(Robot{});      // and twice<Robot>
}
```
```output
quack quack
beep beep
```

### Under the hood

Each version is a separate function in which `t.speak()` is a direct call, so the compiler usually **inlines** it.

That is why `std::sort` is often faster than C's `qsort`. `qsort` receives a comparison **function pointer**, so every comparison is an indirect call. `std::sort` gets its own version with the comparison right inside the loop.

The price: every type adds another copy of the code, the executable grows, compiling takes longer, and the code has to live in a header. Details in [Templates](#/en/l/templates).

### When to use it

When the type is known at compile time: containers, algorithms, general helper functions. It does not work when the type is only known at run time, for example when a kind is read from a configuration file.

### Common mistakes

**Wanting a mixed list.** A `std::vector<T>` holds one type. `Duck` and `Robot` have nothing in common, so they cannot live together. You then need virtual functions, `std::variant` or type erasure.

**Saying "static polymorphism is always better because it is faster".** It only matters when the call sits in a hot loop. Most programs show no difference, while the longer compile time is real.

## 4. CRTP

### What it is

**CRTP** (Curiously Recurring Template Pattern): a derived class inherits from a template and **passes itself as the argument**, as in `struct Square : Shape<Square>`.

It looks odd, but the idea is simple. Normally a base class does not know who its derived class is, so it has to ask the vtable at run time. Here the derived class introduces itself at compile time: "your derived class is `Square`". Knowing that, the base class can call directly without a table.

### How to use it

```cpp run
#include <iostream>

template <class D>
struct Shape {
    double doubled() const {
        const D& self = static_cast<const D&>(*this);      // I know that I really am a D
        return 2 * self.area();                            // a direct call
    }
};
struct Square : Shape<Square> {
    double a;
    explicit Square(double x) : a(x) {}
    double area() const { return a * a; }
};
struct Circle : Shape<Circle> {
    double r;
    explicit Circle(double x) : r(x) {}
    double area() const { return 3 * r * r; }
};

int main() {
    std::cout << Square(3).doubled() << " " << Circle(1).doubled() << "\n";
    std::cout << sizeof(Square) << "\n";                   // just one double, no vptr
}
```
```output
18 6
8
```

Follow `Square(3).doubled()`: the function `doubled` lives in `Shape<Square>`, where `D` is `Square`. The `static_cast` turns `*this` back into a `const Square&`, so `self.area()` is exactly `Square::area`. Everything is known at compile time.

### When to use it

To add a common feature to many classes without paying for a vptr: counting objects, generating comparison operators. The standard library uses it too: `std::enable_shared_from_this<T>`.

C++23 has **deducing this** (write `void f(this auto& self)`), which does most of this without a template base class.

### Common mistakes

**The wrong argument**, as in `struct Circle : Shape<Square>`. It still compiles, but the `static_cast` converts to the wrong type and that is UB. To block it, make the constructor of `Shape` `private` and write `friend D;`, so that only the right `D` can create the base part.

**Thinking there is a common base class.** `Shape<Square>` and `Shape<Circle>` are two unrelated classes, so no `std::vector` can hold pointers to both.

## 5. std::variant

### What it is

`std::variant<A, B, C>` (C++17) is a box that holds **exactly one** value of one of the listed types. Think of it as a `union` that knows what it contains: next to the data there is an **index** that says "currently type number so and so".

`std::visit` reads that index and calls the right function for the type inside. This is **run-time** polymorphism, but without inheritance, without pointers and without the heap.

### How to use it

```cpp run
#include <iostream>
#include <variant>
#include <vector>

struct Circle { double r; };
struct Square { double a; };
using Shape = std::variant<Circle, Square>;

struct Area {                                          // one function per type
    double operator()(const Circle& c) const { return 3 * c.r * c.r; }
    double operator()(const Square& s) const { return s.a * s.a; }
};

int main() {
    std::vector<Shape> v{Circle{1}, Square{3}};        // the values live inside the vector
    for (const Shape& s : v)
        std::cout << "index " << s.index() << ", area " << std::visit(Area{}, s) << "\n";
}
```
```output
index 0, area 3
index 1, area 9
```

`Area` is a group of overloads. If you forget the function for `Square`, the program **does not compile**. That is a big advantage: when an `if` chain misses a branch, nobody tells you.

### Under the hood

The size of a `variant` is the largest type plus the index plus padding. The `Shape` above takes 16 bytes: 8 for the `double`, the rest for the index and padding. The elements sit next to each other in the vector, so the CPU reads them quickly, unlike a `vector` of pointers where every object lives somewhere else on the heap.

### When to use it

When the **set of types is fixed** and **operations are added often**: kinds of events, nodes of a syntax tree, a result that is "a value or an error". A new operation is just another class like `Area`, without touching `Circle` or `Square`.

Virtual functions are the opposite: adding a type is easy, but adding an operation means changing every class. "Easy to extend one way, hard the other way" is known as the **expression problem**.

### Common mistakes

**One type much larger than the others.** Every element takes as much room as the largest type. In a `variant<int, Matrix>` with a 10 KB `Matrix`, a plain `int` takes 10 KB too. The fix: put a `std::unique_ptr<Matrix>` in the variant.

**Asking for the wrong type.** `std::get<Square>(s)` while a `Circle` is inside throws `std::bad_variant_access`. If you are not sure, use `std::get_if<Square>(&s)`: it returns a pointer, and null means it is not that type.

## 6. Type erasure

### What it is

**Type erasure**: hide the concrete type behind an ordinary class and expose **only the operations you need**. The best known example is `std::function<int(int)>`. It can hold a plain function, a lambda or an object with `operator()`, and the user only needs to know: "I can call it with an `int` and get an `int` back".

The difference from inheritance: the types you put in **need no common base class and need not know each other**. Even `int` or a class from someone else's library will do.

### How to use it

```cpp run
#include <functional>
#include <iostream>
#include <vector>

int addOne(int x) { return x + 1; }
struct Times { int k; int operator()(int x) const { return x * k; } };

int main() {
    std::vector<std::function<int(int)>> steps;
    steps.push_back(addOne);                          // a plain function
    steps.push_back(Times{10});                       // a callable object
    steps.push_back([](int x) { return x - 3; });     // lambda

    int v = 1;
    for (auto& f : steps) v = f(v);                   // (1 + 1) * 10 - 3
    std::cout << v << "\n";
}
```
```output
17
```

Three unrelated things live in one vector.

### Under the hood

Inside there is still a virtual function, it is just hidden. A small version shows it:

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

class Printable {                                             // an ordinary class, nobody has to derive from it
    struct Concept { virtual ~Concept() = default; virtual void print() const = 0; };

    template <class T> struct Model : Concept {               // one version per type T
        T value;
        explicit Model(T v) : value(std::move(v)) {}
        void print() const override { std::cout << value << "\n"; }
    };
    std::unique_ptr<Concept> p;
public:
    template <class T> Printable(T v) : p(std::make_unique<Model<T>>(std::move(v))) {}
    void print() const { p->print(); }
};

int main() {
    std::vector<Printable> v;
    v.push_back(42);                                          // int derives from nothing
    v.push_back(std::string("hello"));
    for (const auto& x : v) x.print();
}
```
```output
42
hello
```

Read it from the outside in: users only see `Printable`. When you pass `42`, the constructor creates a `Model<int>`; when you pass a string, it creates a `Model<std::string>`. Both derive from `Concept`. The type `T` only appears in the constructor and is then "erased": what remains is a pointer to `Concept`.

The cost is one virtual call, plus one heap allocation if the object does not fit into a small internal buffer (`std::function` has one).

### When to use it

Callbacks, lists of jobs to run, or an API that accepts "anything that can do X" without forcing users to derive from your class.

### Common mistakes

**Confusing it with templates.** Templates **keep** the type: every type is a different version. Type erasure **hides** the type: everything becomes **one single type**, so it can share one vector. It uses a template inside, but its purpose is the opposite.

## 7. Putting it together

**Three roads to a function:**

```diagram dispatch-ways
1. Overload or template: the compiler knows the type, generates a direct call and usually inlines it.
2. Virtual function: load the `vptr` from the object, load the function address from the vtable, then make an indirect call.
3. `std::variant`: the object remembers the index of the type it holds, and `std::visit` jumps by that index.
```

**Three words that get mixed up:**

| | Overloading | Overriding | Name hiding |
|---|---|---|---|
| Where | one scope | base and derived class | base and derived class |
| Parameters | different | the same | any |
| Needs `virtual` | no | yes | no |
| Chosen by | static types of the arguments | dynamic type of the object | static type of the object |

A way to remember: over**ride** goes over the old one, over**load** loads more onto the pile.

**Which one should you choose?**

| | Virtual functions | `std::variant` | Templates, CRTP | Type erasure |
|---|---|---|---|---|
| Chosen at | run time | run time | compile time | run time |
| Adding a type | easy | the list must change | easy | easy |
| Adding an operation | every class must change | easy | easy | the wrapper must change |
| Sharing one vector | through pointers | directly | no | directly |
| Heap allocation | usually needed | no | no | possible |
| Inlining | hard | usually possible | easy | hard |

Asking in this order gives the answer:

1. Is the type known at compile time? Use overloads or templates.
2. Only known at run time, but the set of types is fixed? Use `std::variant`.
3. May others add new types, as with plugins? Use virtual functions.
4. As in 3, but you do not want to force them to inherit? Use type erasure.

**An example with three of them, each where it belongs:**

```cpp run
#include <iostream>
#include <string>
#include <variant>
#include <vector>

struct Click { int x, y; };                                   // a fixed set of events: variant
struct Key   { char c; };
using Event = std::variant<Click, Key>;

std::string text(const Click& c) { return "click " + std::to_string(c.x) + "," + std::to_string(c.y); }   // overload
std::string text(const Key& k)   { return std::string("key ") + k.c; }

struct Sink {                                                 // anyone may add an output: virtual functions
    virtual ~Sink() = default;
    virtual void write(const std::string& s) = 0;
};
struct Console : Sink {
    void write(const std::string& s) override { std::cout << s << "\n"; }
};

void report(Sink& out, const std::vector<Event>& all) {
    for (const Event& e : all)
        out.write(std::visit([](const auto& x) { return text(x); }, e));
}

int main() {
    Console c;
    report(c, {Click{3, 4}, Key{'q'}});
}
```
```output
click 3,4
key q
```

Read the line `out.write(std::visit(...))` and ask at every point "who chooses, and when":

- `text(x)`: the compiler, by the type of `x`. The lambda takes `const auto&`, so it is a template with one version for `Click` and one for `Key`.
- `std::visit`: which of those two versions runs is decided at run time by the index in `e`.
- `out.write`: decided at run time by the vtable of the object that `out` refers to.

## 8. Interview questions

### [sp-overload-override] [fresher] What is the difference between overloading and overriding?
@short
Overloading means several functions with the same name but different parameters in one scope, chosen by the compiler. Overriding means a derived class rewrites a virtual function of its base with the same signature, and the choice is made at run time from the object's real type. I always write the override keyword so the compiler checks it for me.
@detail
The signature includes the trailing `const` and `&`/`&&`. A small mismatch creates a new function.
@follow Can two functions differ only in return type? :: No, because the compiler could not tell from the call which one to pick.
@trap Mixing up the two definitions under pressure. A hint: over**ride** replaces what was there before.
@key
- overload: different parameters, compile time
- override: virtual, same signature, run time
- the override keyword

### [sp-static-dynamic] [fresher] What is the difference between static and dynamic polymorphism?
@short
Static polymorphism is resolved by the compiler, through overloads and templates, so it costs nothing at run time and can be inlined. Dynamic polymorphism is resolved at run time through virtual functions. It costs a vtable lookup but is flexible: one list can hold many types, and you can add a type without recompiling old code.
@detail
Give examples: `std::sort` takes its comparison as a template so it can be inlined; a plugin interface uses virtual functions because the types are not known in advance.
@follow Why is C's qsort slower than std::sort? :: qsort calls the comparison through a pointer, which is hard to inline, while std::sort gets its own version for each type and comparison.
@trap Saying static polymorphism is "always better because it is faster".
@key
- compile time versus run time
- overloads, templates versus virtual functions
- speed traded for flexibility

### [sp-hiding] [junior] What is name hiding?
@short
When a derived class declares a function with the same name, every base function with that name is hidden when you call through the derived class, even with different parameters. The compiler looks up names scope by scope and stops at the first scope that has the name. The fix is to write using Base::f in the derived class.
@detail
Example: the base has `f(int)` and the derived class has `f(double)`. `d.f(1)` calls `f(double)` and converts `1` to `1.0`, even though `f(int)` matches better.
@follow What if you call through a base reference? :: Lookup happens in the base's scope, so f(int) is found as usual.
@trap Saying the base and derived functions form one overload set.
@key
- hides every function with that name
- lookup stops at the first scope
- using Base::f

### [sp-override-kw] [junior] What are the override and final keywords for?
@short
override tells the compiler that the function must override a virtual one, and it reports an error if nothing matches. final stops further overriding, or stops inheritance from the whole class. Besides expressing the design, final also lets the compiler know exactly which function will run, so it can call it directly.
@detail
Once you write `override` you do not need to repeat `virtual`. Turn on `-Wsuggest-override` to be reminded.
@follow How does override help when the base signature changes? :: Every derived class that no longer matches fails to compile, instead of silently becoming a new function.
@trap Saying a function without override does not override.
@key
- override checks the signature
- final forbids overriding or inheriting
- final allows direct calls

### [sp-default-arg] [middle] If a virtual function has default arguments, which default is used when you call through a base pointer?
@short
The default comes from the static type, the base, while the body comes from the dynamic type, the derived class. You get a mix of the two, which easily leads to bugs. So I do not give virtual functions default arguments. If I need one, I write an ordinary base function with the default that calls the virtual function inside.
@detail
The reason: default arguments are filled in at the call site at compile time, when the dynamic type is not known.

The pattern "a public non-virtual function calls a private virtual one" is called NVI (non-virtual interface), and it is also handy for shared logging or checks.
@follow What else follows the static type? :: Access control, overload resolution and non-virtual functions.
@trap Answering that the derived class's default is used.
@key
- default by static type
- body by dynamic type
- NVI

### [sp-crtp] [middle] What is CRTP, and when do you use it?
@short
A class inherits from a template that takes the class itself as its parameter. The base casts this to the derived class and calls its functions, so you get polymorphism without a vtable. It is used to add shared features to many classes, such as counting objects or generating comparison operators. The downside is that there is no common base for a mixed container.
@detail
An example in the standard library: `std::enable_shared_from_this<T>`.

C++23 has "deducing this" (`void f(this auto& self)`), which covers most of these uses without a templated base.
@follow What is a common mistake with CRTP? :: Passing the wrong parameter, such as struct B : Shape<A>, which makes the static_cast UB. Prevent it by making Shape's constructor private and D a friend.
@trap Only knowing what the letters stand for.
@key
- the derived class is the base's template parameter
- static_cast to the derived class
- no vtable, no common base

### [sp-variant] [senior] When do you choose std::variant over virtual functions?
@short
When the set of types is fixed and known, while operations are added often, for example event kinds or syntax tree nodes. A variant holds the value in place, so there is no heap allocation, the data is contiguous, and forgetting a type does not compile. If others must be able to add types, like plugins, you need virtual functions.
@detail
This is the *expression problem*: virtual functions make types easy to add and operations hard; a variant is the opposite.

The downsides of a variant: every element is as big as the largest type, and changing the list of types recompiles every user.
@follow What if one type is much larger than the others? :: Store a unique_ptr to that type in the variant, so the other elements do not have to grow with it.
@trap Saying a variant is always faster. You have to measure, especially when the types differ a lot in size.
@key
- closed set versus open set of types
- no heap, contiguous
- expression problem
- as big as the largest type

### [sp-erasure] [senior] What is type erasure, and what do you gain over inheritance?
@short
It hides a concrete type behind an ordinary class and keeps only the operations you need. std::function and std::any are examples. The gain is that types do not need a common base, so even an int or a class from another library works, and users deal with values rather than pointers. Inside, it still uses virtual functions or a table of function pointers.
@detail
The typical structure: a class `Drawable` holds a `unique_ptr<Concept>`; `Model<T> : Concept` is a template that wraps any `T` and forwards the calls.
@follow What does it cost compared with a plain virtual call? :: About one indirect call, plus one allocation if the object does not fit in the small internal buffer.
@trap Confusing it with templates: a template keeps the type at compile time, type erasure hides it at run time.
@key
- hides the type, keeps the operations
- std::function, std::any
- no common base needed
- still an indirect call inside

## 9. Before you walk into the interview

**Five things to remember**

1. Overloads are chosen at compile time; overrides at run time.
2. Always write `override`.
3. Non-virtual functions, default arguments and access control all follow the static type.
4. Open set of types: virtual functions. Closed set: `variant`.
5. CRTP: polymorphism without a vtable, but no common base.

**Useful phrases**

| Term | How to use it |
|---|---|
| overload resolution | Overload resolution happens at compile time. |
| override | The derived class overrides the virtual function. |
| dynamic dispatch | Dynamic dispatch goes through the vtable. |
| type erasure | std::function uses type erasure. |
| closed set | A variant fits a closed set of types. |

**Further reading:** [Overload resolution](https://en.cppreference.com/w/cpp/language/overload_resolution) · [CRTP](https://en.cppreference.com/w/cpp/language/crtp) · [std::visit](https://en.cppreference.com/w/cpp/utility/variant/visit)
