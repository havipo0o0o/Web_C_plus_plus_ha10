# Virtual functions, vtables and object slicing
@hook A `virtual` function lets you call through a base pointer and run the derived class's code. The compiler does this with one table of function addresses per class and one hidden pointer in every object.

## Overview

You have a `Shape* s` and call `s->draw()`. At compile time the compiler only knows that `s` points to some kind of `Shape`. It could be a `Circle`, a `Square`, or a class that somebody writes next year. So which `draw` should it jump to?

The compiler cannot answer, so it leaves the question for **run time**: every object carries a business card that says "this is what I am, and here are my functions". The keyword `virtual` switches this mechanism on.

```map
Virtual functions :: Chosen by the real object, not by the pointer type.
The vtable and the vptr :: How the machine finds the right function at run time.
override and final :: Let the compiler check for you.
Virtual destructors :: Why a polymorphic base class must have one.
Pure virtual functions and abstract classes :: Declared without an implementation.
Object slicing :: A careless copy that loses the derived part.
```

The first three parts are the mechanism. The last three are the most common mistakes, and also the most common interview questions.

## 1. Virtual functions

### What it is

A **virtual function** is a member function chosen by the **real type of the object at run time**, not by the type of the pointer at compile time. The two ways of choosing have names:

- **Static binding**: ordinary functions. The compiler looks at the pointer type and decides at compile time.
- **Dynamic binding**: virtual functions called through a pointer or reference. Decided at run time.

### How to use it

```cpp run
#include <iostream>

struct Shape {
    void kind() const { std::cout << "Shape\n"; }  // ordinary function
    // virtual function
    virtual void draw() const { std::cout << "Shape::draw\n"; }
    virtual ~Shape() = default;
};
struct Circle : Shape {
    void kind() const { std::cout << "Circle\n"; }
    void draw() const override { std::cout << "Circle::draw\n"; }
};

int main() {
    Circle c;
    Shape* s = &c;      // pointer type: Shape. Real object type: Circle
    s->kind();          // chosen by the pointer
    s->draw();          // chosen by the object
}
```
```output
Shape
Circle::draw
```

One pointer `s`, two different results. The compiler decides the first line, the object decides the second.

### When to use it

When you must handle many kinds through one common type and the concrete kind is only known at run time: plugins, drivers, fake objects for tests.

You do not need it when the type is known at compile time (use a template), or when the set of types is small and fixed (use `std::variant`).

### Common mistakes

**Calling a virtual function in a constructor or destructor.** Many people guess this one wrong:

```cpp run
#include <iostream>

struct Base {
    Base() { init(); }  // calls Base::init, not Derived::init
    virtual void init() { std::cout << "Base::init\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void init() override { std::cout << "Derived::init\n"; }
};

int main() { Derived d; }
```
```output
Base::init
```

When the `Base` constructor runs, the `Derived` part **has not been built**. If `Derived::init` ran now, it would use members that are still garbage. So C++ treats the object as a `Base` for the time being. The fix: call `init()` after the object is complete, usually inside a factory function.

**Which functions cannot be `virtual`?** Constructors (there is no object yet, so nothing to look up), `static` functions (no `this`), member function templates (nobody knows how many versions to put in the table), and free functions.

## 2. The vtable and the vptr

### What it is

The C++ standard only defines the *result*, not the method. In practice GCC, Clang and MSVC all do the same:

- **vtable** (virtual table): every **class** with virtual functions has one table with the addresses of its virtual functions. It is built at compile time and lives in read-only memory.
- **vptr** (pointer to the table): every **object** has one hidden pointer, usually at the very beginning, that points to the table of its class. The constructor sets it.

### How to use it

There is nothing to write, but you can see it in the sizes:

```cpp run
#include <iostream>

struct Plain   { int x; void f() {} };
struct Virtual { int x; virtual void f() {} };
struct Two     { int x; virtual void f() {} virtual void g() {} };

int main() {
    std::cout << sizeof(Plain) << " ";      // just the int
    std::cout << sizeof(Virtual) << " ";    // vptr 8 + int 4 + padding 4
    // another virtual: the table grows, the object does not
    std::cout << sizeof(Two) << "\n";
}
```
```output
4 16 16
```

### Under the hood

```diagram vtable-call
1. Two `Circle` objects share one vtable. Each object pays only for one extra pointer, the `vptr`.
2. Calling `s->area()`, step 1: read the `vptr` from the start of the object.
3. Step 2: read slot 0 of the vtable to get the function address.
4. Step 3: jump to that address. If the object were a `Square`, its `vptr` would differ, so the same call instructions would reach another function.
```

You can see exactly these three steps in the assembly:

```cpp asm
struct Shape {
    virtual double area() const = 0;
    virtual ~Shape() = default;
};
double call(const Shape* s) {
    return s->area() + 1;
}
```

**What does it cost?**

- **Memory**: 8 bytes per object, possibly plus padding.
- **Time**: two memory reads and one indirect jump. When everything is in the cache and the CPU predicts the target correctly, that adds only a few cycles. A wrong prediction or a cache miss costs tens to hundreds of cycles.
- **Lost optimizations**: the compiler can hardly **inline** a virtual function. For very small functions in a hot loop this is the biggest price.

When the compiler is certain of the real type, it calls directly without the table (**devirtualization**), for example when you call on the object itself and not through a pointer.

### Common mistakes

**`memset(this, 0, sizeof *this)` to clear an object.** It wipes the vptr too, and the next virtual call crashes. The same goes for `memcpy` between objects with virtual functions.

**Adding a virtual function in the middle of a class in a `.so` library.** The order of the slots changes. An old program that was not recompiled still calls "slot 2" and lands in a different function. Adding the new virtual function at the **end** does less harm, but it is only safe when nobody derives from the class.

**Multiple inheritance.** A class with two base classes that have virtual functions has two vptrs. Converting a pointer to the second base **changes the address**, and the compiler adds the offset for you. So do not cast through `void*` or `reinterpret_cast`.

## 3. override and final

### What it is

- `override` after a function in a derived class means: "I **intend** to override a virtual function of the base class". If nothing matches, the compiler reports an error.
- `final` means "stop here": nobody may override this function any more, or nobody may derive from this class.

### How to use it

This is the bug that `override` was made to stop:

```cpp bad run
#include <iostream>

struct Base {
    virtual void log(int) const { std::cout << "Base\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    // const is missing: this is a different function
    void log(int) { std::cout << "Derived\n"; }
};

int main() {
    Derived d;
    const Base& b = d;
    b.log(1);
}
```
```output
Base
```

At a glance `Derived::log` seems to override. But the signatures differ in `const`, so it is a new, unrelated function. The program compiles and runs, it just runs the wrong function. Add the word `override` and the compiler points at the mistake:

```cpp
struct Derived : Base {
    // one wrong word and it does not compile
    void log(int) const override { std::cout << "Derived\n"; }
};
```

**The return type may differ a little.** If the base function returns a `Shape*`, the override may return a `Circle*`, because a `Circle*` works wherever a `Shape*` is needed. This is called a *covariant return type*, and `clone()` is where you meet it most. It only applies to raw pointers and references. `unique_ptr<Circle>` and `unique_ptr<Shape>` are not related by inheritance, so with smart pointers the override still has to say `unique_ptr<Shape>`.

### Under the hood

`override` is only a compile time check and does not change the machine code. `final` can: knowing there are no further derived classes, the compiler may call directly instead of using the table.

### When to use it

`override`: **always**, on every overriding function. Turn on `-Wsuggest-override` so that you miss none. `final`: when a class is not designed to be a base class.

### Common mistakes

**Default arguments on virtual functions.** The body is chosen by the object, but the default value comes from the **pointer type**, because the compiler fills it in at compile time. If the base says `f(int x = 1)` and the derived class says `f(int x = 2)`, a call through a base pointer runs the derived function with `x = 1`. Do not change default values when overriding.

## 4. Virtual destructors

### What it is

Deleting a derived object through a base pointer must run the derived destructor. A destructor is a function too, so it also needs `virtual` to be chosen by the real object.

### How to use it

Without it:

```cpp bad run asan expect=AddressSanitizer
#include <string>

struct Base { };                       // no virtual ~Base()
struct Derived : Base {
    std::string name = std::string(100, 'x');
};

int main() {
    Base* b = new Derived;
    delete b;                          // UB: Derived's destructor never runs
}
```

The compiler looks at the type `Base*` and only calls `~Base()`. Nobody cleans up the string `name`. According to the standard this is **undefined behavior**, not merely a leak.

One line fixes it:

```cpp run good
#include <iostream>
#include <memory>

struct Base { virtual ~Base() = default; };         // this one line is enough
struct Derived : Base {
    ~Derived() override { std::cout << "~Derived\n"; }
};

int main() {
    std::unique_ptr<Base> b = std::make_unique<Derived>();
}
```
```output
~Derived
```

### When to use it

- A class with at least one virtual function: a `public virtual` destructor.
- A base class that must not be deleted through a base pointer: a `protected` destructor that need not be virtual.
- A class not meant to be a base: you do not need it. `virtual` would only make objects larger. So do not derive from `std::vector` or `std::string`, they have no virtual destructor.

### Common mistakes

**Thinking it is fine when the derived class has nothing to clean up.** It is still UB. `shared_ptr<Base>(new Derived)` happens to work because `shared_ptr` remembers how to delete from the moment it was created, but `unique_ptr<Base>` does not.

## 5. Pure virtual functions and abstract classes

### What it is

Writing `= 0` after a virtual function means: "this class **has no answer**, derived classes must give one". That is a **pure virtual function**. A class with at least one of them is an **abstract class**, and you **cannot create objects** of it.

That makes sense: what is the area of "some shape"? Only a concrete circle or square can compute it.

### How to use it

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Shape {                                      // an abstract class
    virtual double area() const = 0;                // there is no common answer
    virtual ~Shape() = default;
    // ordinary functions are still allowed
    void describe() const { std::cout << "area " << area() << "\n"; }
};
struct Square : Shape {
    double a;
    explicit Square(double x) : a(x) {}
    double area() const override { return a * a; }
};
struct Rect : Shape {
    double w, h;
    Rect(double x, double y) : w(x), h(y) {}
    double area() const override { return w * h; }
};

int main() {
    // Shape s;  // compile error
    std::vector<std::unique_ptr<Shape>> v;
    v.push_back(std::make_unique<Square>(3));
    v.push_back(std::make_unique<Rect>(2, 5));
    for (const auto& s : v) s->describe();
}
```
```output
area 9
area 10
```

A class that consists only of pure virtual functions and a virtual destructor is usually called an **interface**. C++ has no keyword for it.

### Under the hood

In the vtable, the slot of a pure virtual function points to a special library function that stops the program with `pure virtual method called`. You only meet it when a virtual function is called while the base class's constructor or destructor is running.

### When to use it

When you want to define "what must be possible" and force derived classes to provide all of it. This is how parts of a program are connected without depending on each other. See [SOLID](#/en/l/solid-patterns).

### Common mistakes

**A derived class that forgets one function.** It becomes abstract as well, and the error only appears where you create an object: `cannot declare variable to be of abstract type`. The compiler lists the missing functions right below.

**A pure virtual destructor without a body.** `virtual ~Shape() = 0;` still needs a definition `Shape::~Shape() {}`, because derived destructors always call it.

## 6. Object slicing

### What it is

**Object slicing**: copying a derived object into a variable of the base type. That variable only has room for the base part, so the derived part is **cut off**.

```diagram slicing
1. A `Circle` consists of the `Shape` part and its own `r`.
2. Copy it into a `Shape` variable: only the `Shape` part is copied, and the vptr is set to the table of `Shape`.
3. A reference or pointer makes no copy, so the object stays whole.
```

### How to use it

```cpp run
#include <iostream>

struct Shape {
    virtual const char* name() const { return "Shape"; }
    virtual ~Shape() = default;
};
struct Circle : Shape {
    const char* name() const override { return "Circle"; }
};

// the parameter is a brand new Shape
void byValue(Shape s)      { std::cout << s.name() << "\n"; }
// looks at the original
void byRef(const Shape& s) { std::cout << s.name() << "\n"; }

int main() {
    Circle c;
    byValue(c);
    byRef(c);
}
```
```output
Shape
Circle
```

The compiler does not warn, because "copy the base part" is a legal operation.

### Common mistakes

**`std::vector<Shape>`.** Every `Circle` you put in is sliced. Use `std::vector<std::unique_ptr<Shape>>`.

**`catch (std::exception e)`.** Catching by value slices off the real error type too. Always write `catch (const std::exception& e)`.

**How to block it at the root:** make the base class abstract (no variable of that type can exist), or forbid copying with `Shape(const Shape&) = delete;`.

## 7. Putting it together

**Three kinds of member functions:**

| | Ordinary | Virtual | Pure virtual (`= 0`) |
|---|---|---|---|
| Chosen at | compile time | run time | run time |
| The base class has a body | yes | yes | optional |
| Derived classes must override | no | no | yes, to create objects |
| Can create base objects | yes | yes | no |

**An example with all four good habits.** The base has a virtual destructor, derived classes write `override`, objects are passed by reference, and no virtual function is called in a constructor:

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

class Notifier {  // an interface
public:
    virtual ~Notifier() = default;  // 1. virtual destructor
    virtual void send(const std::string& msg) = 0;
};
class Email final : public Notifier {
public:
    // 2. override
    void send(const std::string& msg) override { std::cout << "email: " << msg << "\n"; }
};
class Sms final : public Notifier {
public:
    void send(const std::string& msg) override { std::cout << "sms: " << msg.substr(0, 5) << "\n"; }
};

// 3. a reference, no slicing
void alert(Notifier& n, const std::string& msg) { n.send(msg); }

int main() {
    std::vector<std::unique_ptr<Notifier>> all;
    all.push_back(std::make_unique<Email>());
    all.push_back(std::make_unique<Sms>());
    for (auto& n : all) alert(*n, "disk is full");
}
```
```output
email: disk is full
sms: disk 
```

**Follow the call `n.send(msg)` from start to end:** the compiler sees that `send` is virtual and generates a table lookup → at run time the vptr is read from the start of the object → the slot of `send` is read from the vtable of `Email` → jump to `Email::send`. The second object takes the same path with a different table.

**Should you use virtual functions?**

| | Virtual | Template or CRTP | `std::variant` and `visit` |
|---|---|---|---|
| Type known at | run time | compile time | run time, from a fixed set |
| Adding a type | easy, old code untouched | easy, recompile the users | the list of types must change |
| Inlining | hard | easy | usually possible |
| Heap allocation | usually needed | no | no |

Use virtual when new kinds must be added without changing old code. Use templates when the type is known at compile time and speed matters. Use variant for a small, fixed set of types. The lesson [Static and dynamic polymorphism](#/en/l/static-dynamic-poly) compares them in more detail.

## 8. Interview questions

### [vt-what] [fresher] What is a virtual function and what is it for?
@short
A virtual function is a member function that a derived class can override. When I call it through a base pointer or reference, the version of the actual object runs. This lets my code depend only on a common interface. For example, I can call shape->draw() without knowing whether it is a circle or a square.
@detail
Cover all three points: overriding in the derived class, calling through a pointer or reference, and the decision being made at run time.

If you call it directly on an object, as in `c.draw()`, the compiler already knows the type and does not need the vtable.
@follow What if you forget the virtual keyword? :: A call through the base pointer runs the base version, because the compiler chooses by the pointer type. A function with the same name in the derived class only hides the base one.
@trap Saying "virtual means the derived class rewrites the function" without mentioning the call through a base pointer or reference.
@key
- a derived class can override it
- called through a base pointer or reference
- chosen by the object's actual type at run time
- gives a benefit or an example

### [vt-pure] [fresher] What are pure virtual functions and abstract classes?
@short
A pure virtual function is declared with = 0. A class with at least one of them is abstract and cannot be instantiated. A derived class has to override all of them before we can create objects of it. We typically use this to define an interface.
@detail
C++ has no `interface` keyword. You write a class with only pure virtual functions and a virtual destructor:

```cpp
struct Logger {
    virtual void write(std::string_view msg) = 0;
    virtual ~Logger() = default;
};
```

You can still declare pointers and references to an abstract class.
@follow Can a pure virtual function have a body? :: Yes. The body is defined outside the class, and derived classes call it as Base::f(). A common case is a pure virtual destructor: it must have a body, because the derived destructor always calls it.
@trap Saying "a pure virtual function never has a body".
@key
- declared with = 0
- an abstract class cannot be instantiated
- a derived class must override all of them to be instantiable
- used as an interface

### [vt-dtor] [junior] When do you need a virtual destructor, and what happens without one?
@short
You need it when a derived object may be deleted through a base pointer. If the base destructor is not virtual, that delete is undefined behavior. In practice the derived destructor usually does not run, so its resources leak. My rule is: if a class has virtual functions, its destructor is virtual too.
@detail
`delete b` does two things: it calls the destructor and releases the memory. Without virtual, the compiler picks both from the static type `Base`.

With virtual, the vtable leads to the derived destructor. It runs first and then calls the base destructor.

According to the C++ Core Guidelines, a base class destructor should be `public virtual` or `protected` non-virtual. The second option forbids deletion through the base altogether.
@follow Then why not make every destructor virtual? :: Because the vptr makes objects bigger, and the class is no longer trivially copyable or layout-compatible with C. A class that is not a polymorphic base does not need it. std::string and std::vector have no virtual destructor.
@follow Does shared_ptr<Base>(new Derived) need a virtual destructor? :: shared_ptr remembers how to delete a Derived from the moment it was created, so it destroys it correctly. unique_ptr<Base> does not, so it still needs one. I would declare it virtual anyway to be safe.
@trap Saying only "it leaks memory". The correct answer is undefined behavior; a leak is just a common symptom.
@key
- deleting a derived object through a base pointer
- without virtual it is undefined behavior
- the derived destructor does not run, may leak
- a class with virtual functions should have a virtual destructor

### [vt-mechanism] [junior] How do the vtable and vptr work?
@short
Every class with virtual functions has a vtable, a table with the addresses of its virtual functions. Every object has a hidden pointer, the vptr, that points to the vtable of its class. For a virtual call, the program reads the vptr, loads the function address from the right slot, and jumps to it.
@detail
Details worth knowing:

- There is **one vtable per class**, not per object.
- Each function's slot is fixed at compile time. A derived class keeps the slots and only replaces the addresses.
- The constructor sets the vptr. When a `Derived` is created, it first points to the table of `Base` and then switches to the table of `Derived`.
- Next to the function addresses there is a pointer to type information, used by `dynamic_cast` and `typeid`.
@follow Which memory region holds the vtable? :: A read-only part of the executable, usually .rodata, or .data.rel.ro when addresses must be adjusted at load time. The vptr is inside the object, so it is wherever the object is, on the stack or the heap.
@trap Saying "each object has its own vtable".
@key
- one vtable per class
- one vptr per object
- the vtable holds virtual function addresses
- the steps: read vptr, read the slot, jump
- the constructor sets the vptr

### [vt-slicing] [junior] What is object slicing and how do you avoid it?
@short
Slicing happens when a derived object is copied into a base variable. Only the base part is copied, the derived data is lost, and virtual calls on the copy run the base version. I avoid it by passing references or pointers, and by storing objects in containers through unique_ptr.
@detail
A base variable only has room for the base part. The base copy constructor runs, and it sets the vptr to the base table.

Three common places: parameters passed by value, `std::vector<Base>`, and `catch (std::exception e)` instead of `catch (const std::exception& e)`.

You can prevent it at the source by making the base abstract, or by using `= delete` on the copy constructor.
@follow Why catch exceptions by const reference? :: To avoid slicing, so what() returns the derived class's message, and to avoid a copy.
@trap Saying "the vptr is copied too, so virtual calls still work". The vptr is not copied.
@key
- copying a derived object into a base variable
- the derived data is lost
- virtual calls run the base version
- use references, pointers or unique_ptr

### [vt-ctor-call] [middle] What happens when a constructor calls a virtual function?
@short
The version of the class being constructed runs; the call does not reach the derived class. While the base constructor is running, the derived part does not exist yet, so the vptr still points to the base vtable. Destructors behave the same way in reverse.
@detail
This is deliberate: a call into the derived class would use members that are not initialized yet.

If the function is pure virtual, it is UB; in practice the program usually stops with `pure virtual method called`.

What to do when initialization depends on the derived class:

- pass the data up to the base constructor, or
- use a factory function that creates the object first and then calls `init()`.
@follow Is Java the same? :: No. In Java, when a base constructor calls an overridden method, the derived version runs even though the derived fields are not initialized yet. C++ chose the safer behavior.
@trap Saying "it is a compile error" or "it runs the derived function".
@key
- the version of the class being constructed runs
- the derived part is not initialized yet
- the vptr points to the base vtable at that point
- offers an alternative such as a factory or init

### [vt-cost] [middle] What do virtual functions cost?
@short
In memory, one pointer per object and one table per class. In time, two memory reads and an indirect jump per call. But the biggest cost is usually that the compiler can rarely inline the call. For most programs this is negligible, and I only optimize it when a profiler shows it matters.
@detail
The real cost depends on context:

- **Repeated calls on the same type:** the CPU predicts the target, so it adds only a few cycles.
- **Mixed types, objects scattered on the heap:** cache misses and wrong predictions cost much more. Most of that comes from the scattered objects, not from `virtual` itself.
- **Tiny functions in hot loops:** losing inlining also loses vectorization.

Ways to reduce it: mark classes `final`, group objects by type and process each group, or use templates or a variant.
@follow What does final do for you? :: It tells the compiler that no further class overrides the function. When I call through that type, the compiler can call it directly and possibly inline it.
@trap Saying "virtual functions are very slow, avoid them". The interviewer will ask for numbers and how you measured them.
@key
- one vptr per object
- two memory reads and an indirect jump
- losing inlining is the important cost
- depends on cache and branch prediction, so measure

### [vt-cannot] [middle] Which functions cannot be virtual, and why?
@short
Constructors cannot, because creating an object requires the exact type and the vptr is not set yet. Static member functions cannot, because there is no object and so no vptr. Member function templates cannot, because the number of versions is not known in advance, so they cannot be laid out in the vtable. Non-member functions cannot either.
@detail
Be careful with these:

- An ordinary member function **of a class template** can be virtual. Only a function that is *itself* a template cannot.
- An `inline` function can still be virtual; it just usually is not inlined when called through the vtable.
- A `private` function can be virtual, and derived classes can still override it. The Non-Virtual Interface idiom relies on this.
@follow How do you get a "virtual constructor"? :: With a virtual clone() that returns unique_ptr<Base>, or a factory that takes a name or type code and creates the matching object.
@trap Saying "private functions cannot be virtual".
@key
- constructors, because there is no type or vptr yet
- static member functions, because there is no object
- member function templates, because the number of versions is unknown
- explains at least one reason

### [vt-multiple] [senior] How does multiple inheritance affect the vptr and the this pointer?
@short
If a class inherits from two bases with virtual functions, the object contains two base parts, each with its own vptr. Converting to the second base changes the address. When a virtual function is called through the second base, a small piece of code called a thunk adjusts this before entering the real function.
@detail
```cpp run
#include <iostream>

struct A { virtual void a() {} virtual ~A() = default; long x = 0; };
struct B { virtual void b() {} virtual ~B() = default; long y = 0; };
struct C : A, B { void b() override {} };

int main() {
    C c;
    auto base = reinterpret_cast<char*>(&c);
    std::cout << reinterpret_cast<char*>(static_cast<A*>(&c)) - base << "\n";
    std::cout << reinterpret_cast<char*>(static_cast<B*>(&c)) - base << "\n";
    std::cout << sizeof(C) << "\n";
}
```
```output
0
16
32
```

The `B` part starts at byte 16, so a `B*` points into the middle of the object. As a result:

- Do not use `reinterpret_cast` between bases, because it does not adjust the address.
- If you go through `void*`, cast back to exactly the original type.
@follow How is the diamond problem solved? :: With virtual inheritance, so the common base exists only once. In exchange, the position of the shared part is looked up at run time, and the most derived class is responsible for initializing it.
@trap Saying "class C has only one vptr".
@key
- each polymorphic base has its own vptr
- converting to the second base changes the address
- this must be adjusted, mentions a thunk
- warns about reinterpret_cast or mentions virtual inheritance

### [vt-abi] [senior] A shared library adds a virtual function in the middle of a class. What happens to programs that are not recompiled?
@short
They may call the wrong function or crash, because the vtable slots were fixed into the call instructions at compile time. Adding a virtual function in the middle shifts the later functions by one slot. This breaks the ABI, and neither the compiler nor the linker reports it.
@detail
The old code contains something like "call the function in slot 2". The new library has a different function in that slot.

Changes that usually break a class's ABI: adding, removing or reordering virtual functions; adding data members; changing base classes. Adding an ordinary non-virtual function is safe.

How to avoid it:

- Expose only stable interfaces, and add a new one (`ILogger2`) instead of changing the old one.
- Use **pimpl** to hide the data.
- Bump the library version (soname) when you must break the ABI.
@follow Is it safe to add the virtual function at the end? :: Not necessarily. If a derived class adds virtual functions of its own, it already uses the next slot, so they still collide. Derived classes in the old program also have vtables without the new slot.
@trap Saying "just link again". All code that uses the class's header must be recompiled.
@key
- vtable slots are fixed at compile time
- inserting in the middle shifts the slots
- breaks the ABI, wrong function called with no warning
- recompile, or use pimpl or a new interface

## 9. Before you walk into the interview

**Five things to remember**

1. One vtable per class, one vptr per object.
2. Deleting a derived object through a base pointer without a virtual destructor is **UB**, not just a leak.
3. Always write `override` so the compiler catches signature mistakes.
4. Passing by value slices; pass a reference or pointer.
5. The biggest cost of virtual functions is usually lost inlining.

**Useful phrases**

| Term | How to use it |
|---|---|
| resolved at run time | A virtual function is resolved at run time. |
| override | The derived class overrides the draw method. |
| runtime polymorphism | This is runtime polymorphism. |
| derived class | The derived class destructor never runs. |
| undefined behavior | Deleting through a base pointer without a virtual destructor is undefined behavior. |

**Further reading:** [virtual, cppreference](https://en.cppreference.com/w/cpp/language/virtual) · [Itanium C++ ABI](https://itanium-cxx-abi.github.io/cxx-abi/abi.html#vtable) · [Core Guidelines C.35](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rc-dtor-virtual)
