# C++ idioms: Pimpl, type erasure, CRTP, policies
@hook These techniques are not in the book of 23 patterns because they grow out of C++ itself: headers, templates, and destructors that run at the right moment. C++ interviews from middle level up ask about them more than about Visitor or Builder.

## 1. Definition and how it works

| Idiom | Problem | How |
|---|---|---|
| **Pimpl** | changing private parts recompiles the whole project | hide the data behind a `unique_ptr<Impl>` |
| **Type erasure** | polymorphism without forcing types to share a base | a virtual interface hidden inside an ordinary class |
| **CRTP** | reuse code from a base without virtual calls | `class X : public Base<X>` |
| **Policy** | combine behaviours at compile time | each behaviour is a template parameter |
| **Scope guard** | cleanup must run on return and on exceptions | an object whose destructor does it |

```diagram pimpl-layout
1. An ordinary class: the header lists every member, so users must include the inner libraries too.
2. Pimpl: the header keeps only an 8-byte pointer. `Impl` is defined in the .cpp file.
3. Add a member to `Impl`: the size of `Widget` does not change, and users **need not recompile**.
4. The price: one more heap allocation on creation, and one pointer to follow on each call.
```

### Pimpl

```cpp run
// ===== widget.h =====
#include <memory>
class Widget {
public:
    Widget();
    ~Widget();                                  // declared here, defined in the .cpp
    Widget(Widget&&) noexcept;
    Widget& operator=(Widget&&) noexcept;
    int hits();
private:
    struct Impl;                                // an incomplete type
    std::unique_ptr<Impl> p_;
};

// ===== widget.cpp =====
#include <iostream>
#include <string>
struct Widget::Impl { std::string name = "w"; int hits = 0; };
Widget::Widget() : p_(std::make_unique<Impl>()) {}
Widget::~Widget() = default;                    // Impl is complete by now
Widget::Widget(Widget&&) noexcept = default;
Widget& Widget::operator=(Widget&&) noexcept = default;
int Widget::hits() { return ++p_->hits; }

int main() {
    Widget w;
    w.hits();
    std::cout << w.hits() << " " << (sizeof(Widget) == sizeof(void*)) << "\n";
}
```
```output
2 1
```

**Why declare the destructor?** Otherwise the compiler generates it in the header, where the class is used. There `Impl` is still incomplete, `unique_ptr` does not know how to `delete` it, and you get `invalid application of 'sizeof' to incomplete type`.

### Type erasure: polymorphism without inheritance

`std::function` holds anything callable even though lambdas have no common base class. The trick has three layers: a virtual interface **hidden inside**, a template that implements it for each type, and an ordinary class on the outside.

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

class Drawable {
    struct Concept {                                          // the hidden interface
        virtual ~Concept() = default;
        virtual void draw() const = 0;
        virtual std::unique_ptr<Concept> clone() const = 0;
    };
    template <class T> struct Model : Concept {               // generated for each type
        T value;
        explicit Model(T v) : value(std::move(v)) {}
        void draw() const override { value.draw(); }
        std::unique_ptr<Concept> clone() const override { return std::make_unique<Model>(value); }
    };
    std::unique_ptr<Concept> self_;
public:
    template <class T> Drawable(T v) : self_(std::make_unique<Model<T>>(std::move(v))) {}
    Drawable(const Drawable& o) : self_(o.self_->clone()) {}
    Drawable(Drawable&&) noexcept = default;
    void draw() const { self_->draw(); }
};

struct Circle { void draw() const { std::cout << "circle "; } };      // inherits from nothing
struct Label { std::string s; void draw() const { std::cout << s << " "; } };

int main() {
    std::vector<Drawable> v;
    v.push_back(Circle{});
    v.push_back(Label{"hello"});
    std::vector<Drawable> copy = v;                           // copied like a value
    for (const auto& d : copy) d.draw();
    std::cout << "\n";
}
```
```output
circle hello 
```

The big benefits: it works with types you **cannot modify**, and the objects behave like values that copy and assign normally.

### CRTP: a base class that knows its derived class

```cpp run
#include <iostream>

template <class Derived> struct Comparable {
    friend bool operator>(const Derived& a, const Derived& b) { return b < a; }
    friend bool operator<=(const Derived& a, const Derived& b) { return !(b < a); }
};
struct Version : Comparable<Version> {              // write <, get > and <= for free
    int n;
    explicit Version(int x) : n(x) {}
    friend bool operator<(const Version& a, const Version& b) { return a.n < b.n; }
};

int main() {
    Version a(1), b(2);
    std::cout << (b > a) << (a <= b) << " " << (sizeof(Version) == sizeof(int)) << "\n";
}
```
```output
11 1
```

No vtable, no virtual calls, and the empty base takes no space. `std::enable_shared_from_this<T>` is CRTP in the standard library. C++23's *deducing this* replaces many uses. For comparisons alone, C++20 has `operator<=>`.

### Policy-based design

`std::vector<T, Allocator>` and `std::unique_ptr<T, Deleter>` let you replace how memory is allocated and how things are deleted. An empty policy does not make the object bigger, thanks to the *empty base optimization* or `[[no_unique_address]]`.

## 2. Usage and pitfalls

- Pimpl suits **libraries** shipped as binaries and headers included in very many places. Do not use it for small classes created by the million.
- Type erasure suits polymorphism at a **boundary** where you do not want to force users to inherit.
- Scope guard: the standard library covers most cases with `lock_guard` and `unique_ptr` with a deleter. Write your own when the cleanup is not tied to a resource.

### Mistake 1: Pimpl without a deep copy

`unique_ptr` makes the class move-only. If you switch to `shared_ptr<Impl>` to make it copyable, both objects **share** the data: change one and the other changes too. Write a copy constructor that creates a new `Impl`.

### Mistake 2: using a moved-from Pimpl object

After a move, `p_` is `nullptr`. Any member function crashes. Document it, or check with an `assert`.

### Mistake 3: CRTP with the wrong class

```cpp bad
struct A : Base<A> {};
struct B : Base<A> {};      // a copy-paste slip: the static_cast has the wrong type, UB
```

Make the constructor of `Base` `private` and add `friend Derived;`: the slip no longer compiles.

### Mistake 4: a template constructor that swallows copies

With type erasure, `template <class T> Drawable(T&& v)` is a better match than the copy constructor when copying a **non-const** object: it wraps a `Drawable` in a `Drawable`, recursing forever. Take `T v` by value as above, or constrain it with `requires`.

### Mistake 5: a scope guard that throws

Destructors are `noexcept` by default. If the cleanup throws, the program calls `std::terminate`. Catch errors inside.

## 3. Comparison

| | Virtual functions | Type erasure | CRTP | `variant` |
|---|---|---|---|---|
| Types must inherit | yes | no | yes, from a template | no |
| Chosen at | run time | run time | compile time | run time, closed set |
| Share one vector | through pointers | yes, as values | no | yes |
| Cost of a call | virtual | virtual or function pointer | none | table lookup |
| In the standard library | `std::pmr::memory_resource` | `std::function`, `std::any` | `enable_shared_from_this` | `std::variant` |

| | Pimpl | Pure virtual interface | C++20 modules |
|---|---|---|---|
| Hides the inside | yes | yes | yes |
| Creating an object | ordinary constructor | through a factory | ordinary constructor |
| ABI stays when data is added | yes | yes | not by itself |
| Cost | heap and one pointer | heap and virtual calls | none |

## 4. Interview questions

### [ci-raii-guard] [fresher] What is a scope guard, and when do you write your own?
@short
An object whose destructor does the cleanup, so the cleanup surely runs when the block ends, even with an early return or an exception. The standard library has lock_guard for mutexes and unique_ptr for memory. I write my own to restore a value or undo a step when no ready-made class exists.
@detail
A version with `dismiss()`: call it when everything succeeded so nothing is undone, like the `rollback` of a transaction.
@follow Why must the guard object have a name? :: `ScopeGuard{f};` is a temporary destroyed at the end of the statement, so the cleanup runs too early. Add `[[nodiscard]]` so the compiler warns.
@trap Writing the cleanup before every return statement.
@key
- the destructor cleans up
- early returns and exceptions
- dismiss
- it needs a name

### [ci-pimpl-what] [fresher] What is Pimpl, and what do you gain?
@short
It hides all private data in a struct Impl defined in the cpp file, while the header keeps only a pointer. The first gain is that changing the inside does not recompile the users. The second is that the header does not drag in headers of other libraries. The price is one heap allocation and one pointer to follow.
@detail
For a library shipped as a .so or .dll there is one more gain: a stable **ABI**, so data can be added without rebuilding old programs.
@follow Should private functions go into Impl too? :: Yes. Declaring private functions in the header also forces users to recompile when a signature changes.
@trap Saying Pimpl makes the program faster.
@key
- data hidden in the cpp
- fewer recompiles
- stable ABI
- price: heap, a pointer

### [ci-pimpl-dtor] [junior] Why must a Pimpl class with unique_ptr define its destructor in the cpp file?
@short
Because unique_ptr needs the complete type to delete it. Without a declared destructor, the compiler generates one where the header is used, and there Impl is only declared, so you get an incomplete type error. I declare the destructor in the header and write = default in the cpp, after Impl is defined. The move constructor and move assignment are handled the same way.
@detail
Declaring the destructor removes the implicit moves, so both must be declared again.

`shared_ptr<Impl>` does not have this problem because its deleter is stored at creation, but copies then share the data.
@follow Why does the move constructor need the complete type too? :: Because if a constructor throws half-way, the members already built must be destroyed, so the compiler still generates code that destroys the unique_ptr.
@trap Fixing it by switching to a raw pointer.
@key
- incomplete type
- = default in the cpp
- declare the moves again
- how shared_ptr differs

### [ci-crtp] [junior] What is CRTP, and what is it for?
@short
A derived class inherits from a template that takes the derived class itself as its parameter. The base then knows the real type and calls its functions through static_cast, without virtual functions. I use it to share code between classes, such as generating comparison operators, counting the objects of each class, or implementing clone once.
@detail
Unlike virtual functions, `Base<A>` and `Base<B>` are unrelated types, so they cannot share a vector.

Each derived class gets its own copy of the base, so `static` variables in it are separate too. Counting objects per class relies on this.
@follow What replaces CRTP in C++23? :: *Deducing this*: `template <class Self> void f(this Self&& self)`. The base receives the real type of the object without a template parameter on the class.
@trap Saying CRTP fully replaces virtual functions.
@key
- pass yourself to the base
- static_cast, no virtual calls
- shares code
- cannot share a vector

### [ci-type-erasure] [middle] What is type erasure, and how does std::function work?
@short
It hides the real type behind a common interface without making that type inherit from anything. Inside there is an abstract class and a template that implements it for each type; outside is an ordinary class that behaves like a value. std::function does exactly this for function calls. Small lambdas are stored inside it, while large ones are allocated on the heap.
@detail
Many libraries store function pointers instead of virtual functions, saving one trip through the vtable. libstdc++ keeps one pointer for calling and one for copying or destroying.

The same idea appears in `std::any`, the deleter of `shared_ptr`, and `std::move_only_function`.
@follow Why does std::function require a copyable type? :: Because it is copyable itself, so it must be able to copy what is inside. A lambda that captures a `unique_ptr` does not fit; C++23 has `std::move_only_function`.
@trap Confusing it with casting a `void*`.
@key
- no inheritance needed
- hidden interface and a template
- behaves like a value
- small buffer, heap

### [ci-policy] [middle] What is policy-based design, and how does it compare with Strategy?
@short
Behaviour is chosen through template parameters, each a small class, for example how to lock or how to allocate. It is like Strategy but decided at compile time, so it can be inlined and costs no memory when the policy is empty. In return it cannot change at run time, and each combination is a different type, which generates more code.
@detail
```cpp
struct NoLock { void lock() {} void unlock() {} };
template <class T, class Mutex = NoLock> class Queue;   // Queue<int> or Queue<int, std::mutex>
```

Constrain policies with a `concept`, or the compile errors become very long.
@follow Why does shared_ptr not have its Deleter in the type like unique_ptr? :: `shared_ptr` hides the deleter in its control block with type erasure. The type is simpler and pointers are assignable to each other, at the cost of memory and an indirect call.
@trap Turning every choice into a template.
@key
- template parameters
- compile time
- empty policies are free
- one type per combination

### [ci-abi] [senior] You ship a C++ library as a .so. How do you add features without breaking old programs?
@short
Old programs have the object size, the position of every member and the order of the vtable slots compiled in. So I must not add members to a public class, add or reorder virtual functions, or change signatures. I use Pimpl so data lives behind a pointer, add new functions as non-virtual ones, and raise the version when I have to break something.
@detail
Inline functions in headers are part of the ABI as well: the old version already sits inside the user's program.

STL types in a public interface are risky too: `std::string` has two ABIs in libstdc++ (`_GLIBCXX_USE_CXX11_ABI`). The safest boundary is a C-style API with handles.

Tools: `abidiff` compares two .so files, and *symbol versioning* lets you keep old and new functions side by side.
@follow Is it safe to add a virtual function at the end of a class? :: Only if nobody inherits from it. If users have derived classes with virtual functions of their own, the vtable slots shift.
@trap Thinking only about whether the code still compiles, which is the API.
@key
- size, offsets, vtable
- Pimpl
- no new virtual functions
- inline code is part of the ABI

### [ci-choose] [senior] Design a plugin system for image processing. Which technique goes where?
@short
At the plugin boundary I use a pure virtual interface with C-style create and destroy functions, because plugins are separate files that may be built with another compiler version. Inside the program I wrap them with type erasure so they behave like values. In the per-pixel loop I use templates or policies so everything is inlined. The general rule is virtual at the coarse level, templates at the fine level.
@detail
Each virtual call should take **a whole image or a large tile**, not a single pixel.

An object must be destroyed in the module that created it, so a plugin exports both `create` and `destroy`, and the program holds it in a `unique_ptr` whose deleter calls `destroy`. Never unload the library while its objects are alive.
@follow How do you check that a plugin is compatible? :: The plugin exports a function that returns the interface version. The program checks it before calling anything else.
@trap Using one technique at every level.
@key
- virtual interface at the boundary
- templates in the hot loop
- create and destroy in one module
- interface version

## 5. Before you walk into the interview

**Five things to remember**

1. Pimpl: fewer recompiles and a stable ABI. Destructor `= default` in the .cpp.
2. Type erasure: a virtual interface hidden inside, a value outside. `std::function` is the example.
3. CRTP: shared code without virtual calls, but no shared vector.
4. Policy: Strategy at compile time.
5. Virtual at coarse boundaries, templates in hot loops.

**Useful phrases**

| Term | How to use it |
|---|---|
| Pimpl | We use Pimpl to keep the ABI stable. |
| type erasure | std::function is a classic example of type erasure. |
| incomplete type | unique_ptr can't delete an incomplete type. |
| compile-time | CRTP gives you compile-time polymorphism. |
| boundary | Virtual calls are fine at a coarse boundary. |

**Further reading:** [cppreference: PImpl](https://en.cppreference.com/w/cpp/language/pimpl) · [cppreference: CRTP](https://en.cppreference.com/w/cpp/language/crtp) · [Core Guidelines: I.27 Pimpl](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Ri-pimpl)
