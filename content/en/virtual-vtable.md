# Virtual functions, vtables and slicing
@hook A `virtual` function lets you call through a base pointer and still run the derived class's code. The compiler does it with one table of function addresses per class and one hidden pointer in each object.

## 1. Definition and how it works

A **virtual function** is a member function chosen by the **actual type of the object at run time**, not by the type of the pointer at compile time. It is the basis of dynamic polymorphism.

- **Static binding:** ordinary functions. The compiler knows exactly which function to call and emits a direct call.
- **Dynamic binding:** virtual functions called through a pointer or reference. The address is looked up at run time.

```cpp run
#include <iostream>

struct Shape {
    void kind() const { std::cout << "Shape\n"; }          // ordinary function
    virtual void draw() const { std::cout << "Shape::draw\n"; }
    virtual ~Shape() = default;
};
struct Circle : Shape {
    void kind() const { std::cout << "Circle\n"; }
    void draw() const override { std::cout << "Circle::draw\n"; }
};

int main() {
    Circle c;
    Shape* s = &c;
    s->kind();   // chosen by the pointer type: Shape
    s->draw();   // chosen by the actual object: Circle
}
```
```output
Shape
Circle::draw
```

### Under the hood: vptr and vtable

The C++ standard defines the *result*, not the mechanism. In practice GCC, Clang and MSVC all use:

- **vtable:** one table per **class** that has virtual functions, holding the addresses of that class's virtual functions. It is built at compile time and sits in read-only memory.
- **vptr:** one hidden pointer in each **object**, usually at the start, pointing to the vtable of its class. The constructor sets it.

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

### What does it cost?

**Memory:** 8 extra bytes per object on a 64-bit machine, plus possible padding.

```cpp run
#include <iostream>

struct Plain   { int x; void f() {} };
struct Virtual { int x; virtual void f() {} };

int main() {
    std::cout << sizeof(Plain) << "\n";     // just the int
    std::cout << sizeof(Virtual) << "\n";   // vptr 8 + int 4 + padding 4
}
```
```output
4
16
```

**Time:** two memory reads and one indirect jump. Usually:

- the vptr and vtable are already in cache and the CPU predicts the target, so a call costs only a few extra cycles;
- a cache miss or a wrong prediction costs tens to hundreds of cycles more;
- the biggest loss is that the compiler **can rarely inline**, so it misses the optimizations that follow. This matters for small functions in hot loops.

When the compiler knows the actual type for sure, it calls the function directly without the table (**devirtualization**). The `final` keyword helps it know.

## 2. Usage and pitfalls

**Use it when** you handle several types through one interface and the concrete type is only known at run time: plugins, drivers, fakes for tests.

**You do not need it when** the type is known at compile time (use a template), or the set of types is small and fixed (consider `std::variant`).

**Four good habits**

- A polymorphic base needs a `virtual` destructor, or a `protected` non-virtual one if you do not allow deletion through the base.
- Always write `override` in the derived class.
- Pass polymorphic objects by pointer or reference, never by value.
- Do not call virtual functions from constructors and destructors.

### Mistake 1: no virtual destructor

```cpp bad run asan expect=AddressSanitizer
#include <string>

struct Base { };                       // no virtual ~Base()
struct Derived : Base {
    std::string name = std::string(100, 'x');
};

int main() {
    Base* b = new Derived;
    delete b;     // UB: Derived's destructor is not called
}
```

The compiler picks the destructor from the pointer type, `Base`, so `name` is never cleaned up. By the standard this is **undefined behavior**, not just a leak. Fix it by adding `virtual ~Base() = default;`.

### Mistake 2: you meant to override but declared a new function

```cpp bad run
#include <iostream>

struct Base {
    virtual void log(int) const { std::cout << "Base\n"; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void log(int) { std::cout << "Derived\n"; }   // const is missing: another function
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

The signatures differ in `const`, so `Derived::log` overrides nothing. With `void log(int) override` the compiler would have reported the error. That is why you should always write `override`.

### Mistake 3: object slicing

```diagram slicing
1. A `Circle` consists of the `Shape` part and its own `r`.
2. Copy it into a `Shape` variable: only the `Shape` part is copied, and the vptr is set to the table of `Shape`.
3. A reference or pointer makes no copy, so the object stays whole.
```

```cpp run
#include <iostream>

struct Shape {
    virtual const char* name() const { return "Shape"; }
    virtual ~Shape() = default;
};
struct Circle : Shape {
    const char* name() const override { return "Circle"; }
};

void byValue(Shape s)      { std::cout << s.name() << "\n"; }
void byRef(const Shape& s) { std::cout << s.name() << "\n"; }

int main() {
    Circle c;
    byValue(c);   // sliced
    byRef(c);     // intact
}
```
```output
Shape
Circle
```

`std::vector<Shape>` slices as well. Use `std::vector<std::unique_ptr<Shape>>`.

### Mistake 4: calling a virtual function in a constructor

```cpp run
#include <iostream>

struct Base {
    Base() { init(); }                       // calls Base::init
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

While the `Base` constructor runs, the `Derived` part does not exist yet. The vptr points to the vtable of `Base` at that moment, and switches to `Derived` only when the `Derived` constructor takes its turn.

## 3. Comparison

| | Ordinary function | Virtual function | Pure virtual (`= 0`) |
|---|---|---|---|
| Chosen at | Compile time | Run time | Run time |
| Base has a body | Yes | Yes | Not required, but allowed |
| Derived must override | No | No | Yes, to be instantiable |
| Base can be instantiated | Yes | Yes | No, it is abstract |

| | Overload | Override | Name hiding |
|---|---|---|---|
| Where | Same scope | Derived class, for a virtual base function | Derived class, same name |
| Signature | Different parameters | Must match | Anything |
| Decided at | Compile time | Run time | Compile time |

| | Virtual | Template or CRTP | `std::variant` + `visit` |
|---|---|---|---|
| Type known at | Run time | Compile time | Run time, from a fixed set |
| Adding a type | Easy, old code unchanged | Easy, users are recompiled | The type list must change |
| Inlining | Hard | Easy | Usually possible |
| Heap allocation | Often needed | No | No |

**How to choose:** use virtual when new types must be added without touching old code; use templates when the type is known at compile time and speed matters; use a variant for a small, fixed set of types.

## 4. Interview questions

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

## 5. Before you walk into the interview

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
