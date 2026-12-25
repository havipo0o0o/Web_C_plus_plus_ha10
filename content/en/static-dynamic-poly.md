# Static and dynamic polymorphism
@hook Overloads, templates, virtual functions and `std::variant` are all "one call, many behaviors". What differs is who chooses and when. Interviewers ask this to see whether you pick a tool for a reason or out of habit.

## 1. Definition and how it works

- **Static polymorphism**: the compiler chooses the function at compile time. This covers overloads, templates and CRTP.
- **Dynamic polymorphism**: the choice is made at run time from the object's real type, through virtual functions.
- **Static type**: the type written in the code. **Dynamic type**: the real type of the object at run time.
- **Overload**: same name, different parameters, same scope. **Override**: a derived class rewrites a **virtual** function of its base with the same signature.

```diagram dispatch-ways
1. Overload or template: the compiler knows the type, generates a direct call and usually inlines it.
2. Virtual function: load the `vptr` from the object, load the function address from the vtable, then make an indirect call.
3. `std::variant`: the object remembers the index of the type it holds, and `std::visit` jumps by that index.
```

```cpp run
#include <iostream>

struct Base {
    virtual void f(int) { std::cout << "Base::f(int) "; }
    void g() { std::cout << "Base::g "; }
    virtual ~Base() = default;
};
struct Derived : Base {
    void f(int) override { std::cout << "Derived::f(int) "; }
    void g() { std::cout << "Derived::g "; }        // not virtual: only hides the name
};

int main() {
    Derived d;
    Base& b = d;        // static type Base, dynamic type Derived
    b.f(1);             // by dynamic type
    b.g();              // by static type
    d.g();
    std::cout << "\n";
}
```
```output
Derived::f(int) Base::g Derived::g 
```

### Under the hood: how the compiler picks an overload

1. Collect every visible function with that name.
2. Drop those that cannot be called with these arguments.
3. Rank the conversions: **exact match** > **promotion** (`char` → `int`) > **standard conversion** (`int` → `double`) > **user-defined conversion**.
4. If no function is best, report `ambiguous`. On a tie, an ordinary function beats a template.

The return type plays **no** part in the choice.

### CRTP: polymorphism without a vtable

```cpp run
#include <iostream>

template <class D>
struct Shape {
    double doubled() const { return 2 * static_cast<const D&>(*this).area(); }   // calls the derived class directly
};
struct Square : Shape<Square> {
    double a;
    explicit Square(double a) : a(a) {}
    double area() const { return a * a; }
};

int main() {
    Square s(3);
    std::cout << s.doubled() << " " << sizeof(Square) << "\n";      // no vptr
}
```
```output
18 8
```

The base knows the derived type through its template parameter. The price: `Shape<Square>` and `Shape<Circle>` are unrelated types, so you cannot keep them in one `vector`.

## 2. Usage and pitfalls

- An open set of types, plugins, or a mixed container: virtual functions.
- A fixed set of types known in advance: `std::variant`.
- Types known at compile time, in a hot loop: templates.

### Mistake 1: you think it overrides, but it does not

```cpp run bad
#include <iostream>

struct Base {
    virtual void draw() const { std::cout << "Base\n"; }
    virtual ~Base() = default;
};
struct Circle : Base {
    void draw() { std::cout << "Circle\n"; }      // missing const: a different function
};

int main() {
    Circle c;
    const Base& b = c;
    b.draw();
}
```
```output
Base
```

Always write `override`. If the signature does not match, the compiler reports it at once.

### Mistake 2: hiding names

When a derived class declares `f(double)`, **every** `f` in the base is hidden, even with different parameters. To keep using them: `using Base::f;`.

### Mistake 3: default arguments on virtual functions

```cpp run bad
#include <iostream>

struct Base { virtual void f(int n = 1) { std::cout << "B" << n; } virtual ~Base() = default; };
struct Derived : Base { void f(int n = 2) override { std::cout << "D" << n; } };

int main() {
    Derived d;
    Base& b = d;
    b.f();              // Derived's body, Base's default
    std::cout << "\n";
}
```
```output
D1
```

The compiler fills in the default from the static type. Do not give virtual functions default arguments.

### Mistake 4: CRTP or templates for everything

Each type produces another copy of the code, build times grow, and error messages get long. It pays off only when you have measured that virtual calls are the hot spot.

## 3. Comparison

| | Virtual functions | `std::variant` | Templates, CRTP |
|---|---|---|---|
| Chosen at | run time | run time | compile time |
| Adding a type | easy, old code unchanged | change the list of types | easy |
| Adding an operation | change every class | easy, write another visitor | easy |
| Mixed types in one vector | through pointers | directly, no heap | no |
| Inlining | hard | usually works | yes |
| Forgetting a type | pure virtual gives an error | compile error | compile error |

| | Overload | Override | Hiding |
|---|---|---|---|
| Scope | the same one | base and derived | base and derived |
| Signature | different | the same | any |
| Needs `virtual` | no | yes | no |
| Chosen by | static types of the arguments | dynamic type of the object | static type of the object |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
