# Move semantics
@hook Moving means taking the contents of an object that is about to be thrown away instead of copying it from scratch. The favourite interview point: `std::move` does not actually move anything.

## Overview

You are moving house. Option one: buy exact copies of all your furniture for the new place, then throw the old furniture away. Option two: carry it over. Before C++11, C++ only knew option one. Returning a `vector` with a million elements from a function could mean copying a million elements and destroying the originals right after.

**Move semantics** is option two. But you may only carry the furniture away if **nobody lives in the old house any more**. So the central question of this lesson is: how does the compiler know that an object is about to be thrown away?

```map
lvalues and rvalues :: What is still in use, what is on its way out.
Rvalue references :: The type T&& only accepts things that are on their way out.
The move constructor :: Where the moving really happens.
std::move :: The statement "I no longer need this".
RVO and NRVO :: Returning objects without a copy or a move.
Perfect forwarding :: Passing arguments on without changing their category.
```

The first four parts form one thread: the categories, a type to receive them, the function that does the work, and how to ask for it. The last two are important places where it is used.

## 1. lvalues and rvalues

### What it is

Every expression belongs to a category:

- **lvalue**: has an identity, you can take its address, and later lines may use it again. Examples: `x`, `v[0]`, `*p`.
- **rvalue**: a temporary value, or something on its way out. Examples: `42`, `a + b`, `makeName()`.

A quick test: put `&` in front. `&x` compiles, so `x` is an lvalue. `&makeName()` does not compile, so it is an rvalue.

The standard is more precise and has three categories:

```diagram value-categories
1. `x` has an address and is used again later: an **lvalue**. Nobody may take its contents.
2. `make()` returns a temporary without a name that is about to vanish: a **prvalue**.
3. `std::move(x)` is still the object `x` and still has an address, but you have just said that you no longer need it: an **xvalue**.
4. The contents of the last two may be taken. Together they are called **rvalues**.
```

### How to use it

```cpp run
#include <iostream>
#include <string>

std::string make() { return "temp"; }
void who(std::string&)  { std::cout << "lvalue\n"; }
void who(std::string&&) { std::cout << "rvalue\n"; }

int main() {
    std::string x = "hi";
    who(x);               // has a name
    who(make());          // a temporary
    who(x + "!");         // the result of + is a temporary too
}
```
```output
lvalue
rvalue
rvalue
```

### Common mistakes

**"Left of the equals sign is an lvalue, right of it is an rvalue."** That is where the names come from, but it is not the definition. In `a = b;`, `b` stands on the right and is still an lvalue.

**Guessing wrong about literals.** `42` is a prvalue. But the string `"abc"` is an **lvalue**, because it is an array at a fixed address inside the program.

## 2. Rvalue references

### What it is

`T&&` is a reference that **only binds to rvalues**. A function with a `T&&` parameter says: "only give me something you are about to throw away, because I am going to take its contents".

| Parameter | Accepts lvalues | Accepts rvalues |
|---|---|---|
| `T&` | yes | no |
| `const T&` | yes | yes, but read only |
| `T&&` | no | yes |

### How to use it

When both versions below exist, the compiler chooses: things still in use go to the first, things on their way out go to the second. Every class of the standard library works this way.

```cpp
void add(const std::string& s);     // accepts anything, read only: must copy
void add(std::string&& s);  // only accepts what is dying: may take its contents
```

### Common mistakes

**Not expecting that a variable of type `T&&` is an lvalue.** This is the most confusing point of the whole lesson. The type of a **variable** and the category of an **expression** are two different things. In the function below `r` has a name and can be used again on the next line, so the expression `r` is an lvalue:

```cpp run
#include <iostream>
#include <utility>

struct T {
    T() = default;
    T(const T&)     { std::cout << "copy\n"; }
    T(T&&) noexcept { std::cout << "move\n"; }
};

void keep(T&& r) {
    T a = r;                 // r has a name, it is an lvalue: copy
    T b = std::move(r);      // say that it is no longer needed: move
}

int main() { keep(T{}); }
```
```output
copy
move
```

This rule protects you. If the first line took the contents of `r` automatically, the second line would only find an empty object.

## 3. The move constructor

### What it is

The **move constructor** `T(T&& other)` and **move assignment** `T& operator=(T&& other)` are where the moving really happens. There are always two steps inside:

1. Take the resources of the source.
2. Leave the source empty, so that its destructor does not release what has just been taken.

```diagram move-vector
1. `a` holds three pointers; its data is on the heap.
2. Copy: allocate a new block and copy every element. That costs O(n).
3. Move: `b` takes `a`'s pointers and `a` becomes empty. A few assignments, O(1), even with a million elements.
```

### How to use it

```cpp run
#include <cstddef>
#include <iostream>
#include <utility>

class Buffer {
    std::size_t n;
    int* data;
public:
    explicit Buffer(std::size_t size) : n(size), data(new int[size]{}) {}
    ~Buffer() { delete[] data; }

    // copy: allocate and copy everything
    Buffer(const Buffer& o) : n(o.n), data(new int[o.n]) {
        for (std::size_t i = 0; i < n; ++i) data[i] = o.data[i];
        std::cout << "copied " << n << " ints\n";
    }
    Buffer(Buffer&& o) noexcept  // move: just take the pointer
        : n(std::exchange(o.n, 0)), data(std::exchange(o.data, nullptr)) {
        std::cout << "moved\n";
    }
    Buffer& operator=(Buffer o) noexcept {  // serves both copying and moving
        std::swap(n, o.n);
        std::swap(data, o.data);
        return *this;
    }
    std::size_t size() const { return n; }
};

int main() {
    Buffer a(1000);
    Buffer b = a;                  // a is still needed: copy
    Buffer c = std::move(a);       // a is no longer needed: move
    std::cout << a.size() << " " << b.size() << " " << c.size() << "\n";
}
```
```output
copied 1000 ints
moved
0 1000 1000
```

`std::exchange(o.data, nullptr)` does both steps in one line: it returns the old value and sets `o.data` to `nullptr`.

### When to use it

Usually you **do not have to write it**. For a class made only of `std::vector`, `std::string` and `std::unique_ptr`, the compiler generates correct move functions. Write them yourself only when a class holds a raw resource.

Careful: if you declare a destructor or a copy function, the compiler **no longer generates** the move functions. The class silently goes back to copying. See [Copying and the Rule of Five](#/en/l/copy-rule-of-five).

### Common mistakes

**Forgetting to empty the source.** Two objects hold the same pointer and both destructors `delete` it: a double free.

**Forgetting `noexcept`.** `std::vector` will copy when it reallocates. The reason is in [RAII and exceptions](#/en/l/raii-exceptions).

**Thinking that a move is always fast.** It is only fast when there is something **outside** the object to take. For an `int`, a `std::array<int, 1000>` or a struct of numbers, moving is copying. The same goes for a short `std::string`, whose characters live inside the object.

## 4. std::move

### What it is

`std::move(x)` **does not move anything**. It is only a cast: `static_cast<T&&>(x)`. It generates no machine instruction. Its meaning is a statement: "I no longer need `x`, whoever wants its contents may have them".

Whether anybody takes them is up to the receiving function. If the receiver has no `T&&` version, the result is still a copy.

### How to use it

```cpp run
#include <iostream>
#include <string>
#include <utility>
#include <vector>

int main() {
    std::string s = "a string that is long enough to live on the heap";
    const char* before = s.data();

    (void)std::move(s);                 // only a cast: nothing happens
    std::cout << s.size() << "\n";

    std::vector<std::string> v;
    v.push_back(std::move(s));  // push_back has an rvalue version: takes it
    // same address: nothing was copied
    std::cout << (v[0].data() == before) << "\n";

    s = "new value";  // after a new assignment it is usable again
    std::cout << s << "\n";
}
```
```output
48
1
new value
```

### When to use it

When a variable has a name and this is its **last use**: putting it into a container, handing over a `unique_ptr`, or storing a parameter in a member:

```cpp
class User {
    std::string name;
public:
    // take by value, then move
    explicit User(std::string n) : name(std::move(n)) {}
};
```

This is concise: passing an lvalue costs one copy and one move, passing an rvalue costs two moves. Two versions with `const std::string&` and `std::string&&` would save one more move, which is rarely worth the effort.

For a **setter that is called again and again**, taking a `const std::string&` can be better: copy assignment can reuse the old memory of `name` without allocating.

### Common mistakes

**Using an object after it was moved from.** The object is still **valid but its value is unspecified**. Only do three things with it: assign a new value, let it be destroyed, or call a function without preconditions such as `clear()`. `unique_ptr` and `shared_ptr` are guaranteed to become null, so:

```cpp bad run asan expect=null
#include <iostream>
#include <memory>
#include <utility>

int main() {
    auto p = std::make_unique<int>(5);
    auto q = std::move(p);
    std::cout << *p << "\n";        // p is null now
}
```

**Moving a `const` object.** `const std::string s;` and then `f(std::move(s))`: you cannot take the contents of something that must not change, so it silently becomes a copy. Do not write `const` on a local variable that you are about to return or move.

## 5. RVO and NRVO

### What it is

Does returning an object from a function cost a copy? Usually it costs **nothing at all**, not even a move:

- **RVO** (return value optimization): the function returns a temporary, as in `return T{};`. The compiler builds it directly in the caller's variable. Since C++17 this is **mandatory**.
- **NRVO** (named RVO): the function returns a named local variable, `T t; return t;`. The compiler is **allowed** to do the same. GCC and Clang almost always do.

When NRVO is not possible, `t` is automatically treated as an rvalue, so it still costs only one move. The mechanism, "pass the caller's address into the function", has a picture in [The stack frame](#/en/l/stack-frame).

### How to use it

```cpp run
#include <iostream>
#include <utility>

struct T {
    T()             { std::cout << "create "; }
    T(const T&)     { std::cout << "copy "; }
    T(T&&) noexcept { std::cout << "move "; }
};

T rvo()  { return T{}; }
T nrvo() { T t; return t; }
T bad()  { T t; return std::move(t); }  // looks helpful, actually gets in the way

int main() {
    T a = rvo();  std::cout << "\n";
    T b = nrvo(); std::cout << "\n";
    T c = bad();  std::cout << "\n";
}
```
```output
create 
create 
create move 
```

### Common mistakes

**`return std::move(t);`** The last line above shows the result: one extra move. NRVO only applies when the **name of a local variable** follows `return`. `std::move(t)` is no longer a plain name, so the compiler may not build the object in place. GCC warns with `-Wpessimizing-move`.

**Returning a parameter.** `T f(T x) { return x; }` gets no NRVO, because the caller created the parameter. But `return x;` still moves by itself, so `std::move` is not needed here either.

## 6. Perfect forwarding

### What it is

Some functions only stand in the middle: they take arguments and pass them on, as `make_unique` passes its arguments to a constructor. The problem is that a parameter has a **name**, so inside the function it is always an lvalue. An rvalue that goes through the middleman turns into a copy.

**Perfect forwarding** passes arguments on so that lvalues stay lvalues and rvalues stay rvalues. It needs two pieces:

- `T&&` where `T` is **deduced** by that very function template. This is not an rvalue reference but a **forwarding reference**: it accepts both categories.
- `std::forward<T>(x)`: turns `x` back into the category it came in with.

### How to use it

```cpp run
#include <iostream>
#include <string>
#include <utility>

void sink(const std::string&) { std::cout << "copy it\n"; }
void sink(std::string&&)      { std::cout << "take it\n"; }

template <class T>
void plain(T&& x)   { sink(x); }  // x has a name: always an lvalue
template <class T>
void perfect(T&& x) { sink(std::forward<T>(x)); }      // keeps the category

int main() {
    std::string s = "hi";
    plain(s);
    plain(std::string("tmp"));
    perfect(s);
    perfect(std::string("tmp"));
}
```
```output
copy it
copy it
copy it
take it
```

Only the last line differs: a temporary string that goes through `perfect` is still recognised as something on its way out.

### Under the hood

The information "lvalue or rvalue" is stored in `T` itself:

- Pass an lvalue `std::string`: `T` is deduced as `std::string&`. The parameter becomes `std::string& &&`, and the **reference collapsing** rule shortens it to `std::string&`.
- Pass an rvalue: `T` is `std::string` and the parameter is `std::string&&`.

The collapsing rule fits in one sentence: `&&` with `&&` gives `&&`, everything else gives `&`. `std::forward<T>(x)` is `static_cast<T&&>(x)`, so it reads exactly that information back.

### When to use it

In wrappers and factory functions: `make_unique`, `emplace_back`. Everyday code rarely needs it.

### Common mistakes

**Seeing `&&` and thinking of a forwarding reference.** It only is one when it has exactly the form `T&&` and `T` is deduced by that function. `const T&&` is not. Nor is `void push(T&& x)` inside `template <class T> class Box`, because `T` was fixed when you wrote `Box<int>`.

**Using `std::move` on a forwarding reference.** The caller passed a variable they still use, and you take its contents. With a deduced `T&&`, always use `std::forward`.

## 7. Putting it together

**Copying and moving:**

| | Copy | Move |
|---|---|---|
| The source afterwards | intact | valid, value unspecified |
| With `std::vector` | O(n) and one allocation | O(1) |
| With `std::array` | O(n) | O(n) |
| May throw | yes (out of memory) | should be `noexcept` |

**`std::move` and `std::forward`:**

| | `std::move(x)` | `std::forward<T>(x)` |
|---|---|---|
| Result | always an rvalue | depends on `T`: lvalue or rvalue |
| Used with | a variable you no longer need | a `T&&` parameter in a template |

**Follow one name through several layers.** This code uses every idea of the lesson. Try to guess each line before you look at the output:

```cpp run
#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Name {                                   // a string that tells its story
    std::string s;
    Name(const char* p) : s(p)                  { std::cout << "create "; }
    Name(const Name& o) : s(o.s)                { std::cout << "copy "; }
    Name(Name&& o) noexcept : s(std::move(o.s)) { std::cout << "move "; }
};
struct User {
    Name name;
    explicit User(Name n) : name(std::move(n)) {}
};

Name load() { Name n("Ann"); return n; }

int main() {
    User a(load());            std::cout << "\n";     // 1
    Name bob("Bob");           std::cout << "\n";     // 2
    User b(bob);               std::cout << "\n";     // 3
    User c(std::move(bob));    std::cout << "\n";     // 4

    std::vector<User> v;
    v.reserve(2);
    v.push_back(a);            std::cout << "\n";     // 5
    v.emplace_back("Cam");     std::cout << "\n";     // 6
}
```
```output
create move 
create 
copy move 
move move 
copy 
create move 
```

1. `load` returns a named variable: NRVO builds it directly in the parameter `n`, so there is only `create`. Then `n` is moved into `name`.
2. `bob` is created as usual.
3. `bob` is an lvalue that is still in use: it is copied into `n`, then moved into `name`.
4. `std::move(bob)`: moved into `n`, then moved into `name`. From here on, do not read `bob`.
5. `a` is an lvalue: the whole `User` is copied.
6. `emplace_back` forwards `"Cam"` to the constructor of a `User` right inside the vector: `n` is created and moved into `name`. There is no temporary `User`.

## 8. Interview questions

### [mv-what] [fresher] What are move semantics, and what problem do they solve?
@short
They let you transfer resources from an object that is about to go away to a new one, instead of copying. Moving a vector, for example, only transfers a few pointers, so it is O(1) instead of O(n). That makes returning large objects or putting them in containers cheap, and it allows move-only types such as unique_ptr.
@detail
Before C++11, avoiding a copy meant output parameters, `swap` or pointers.
@follow Which types gain nothing from moving? :: Types that hold no outside resource, such as int or a struct of numbers. Moving them is copying them.
@trap Saying "a move relocates the memory". The heap data stays where it is; only the owner changes.
@key
- transfers resources instead of copying
- O(1) instead of O(n)
- move-only types

### [mv-stdmove] [fresher] What does std::move do?
@short
By itself it moves nothing. It only casts to an rvalue reference, so that the compiler picks the move constructor or move assignment. The transfer happens in those functions. If the class has no move functions, or the object is const, the result is a copy.
@detail
Its implementation is one line: `static_cast<std::remove_reference_t<T>&&>(t)`.
@follow What happens if you write std::move(x); on its own line? :: Nothing. x stays unchanged.
@trap Answering "it moves the object".
@key
- only a cast
- helps select the move function
- const or no move function means a copy

### [mv-lr] [junior] Explain lvalues and rvalues.
@short
An lvalue is an expression with an identity: you can take its address and use it again, like a variable name. An rvalue is temporary or about to go away, like the value a function returns. A common confusion: a variable of rvalue reference type is itself an lvalue, because it has a name, so you need std::move again to pass it on.
@detail
The reason for that rule: a named variable may be used on the next line, so the compiler must not gut it on its own.
@follow Is the literal "abc" an lvalue or an rvalue? :: An lvalue, because it is an array with a fixed address. Other literals such as 42 are prvalues.
@trap Saying "an lvalue is on the left of the equals sign and an rvalue on the right".
@key
- has an identity or is temporary
- a named T&& variable is an lvalue
- can you take its address

### [mv-after] [junior] Can you use an object after it has been moved from?
@short
It is still valid but its value is unspecified. I can assign a new value to it or let it be destroyed, and I can call functions with no preconditions, such as clear or empty. I should not read its old contents. unique_ptr and shared_ptr are special: they are guaranteed to be null.
@detail
When you write a move constructor, leave the source in a state its destructor can handle, usually by setting the pointer to null.
@follow What does a moved-from string usually look like in practice? :: Usually empty, but do not rely on it.
@trap Saying the object is destroyed by the move. Its destructor still runs as usual.
@key
- valid, value unspecified
- assign again or destroy
- unique_ptr becomes null

### [mv-return] [middle] Why should you not write return std::move(x)?
@short
Because it blocks NRVO. With return x, the compiler can build the object directly in the caller's space, with no copy and no move. Even when it cannot, the standard treats x as an rvalue, so it still moves. Adding std::move means the expression is no longer just a variable name, so that option is lost.
@detail
Exceptions that need `std::move`: returning a **member** of a local object (`return std::move(pair.first);`), or returning something you received through a plain reference `T&` and really want to gut. For a `T&&` parameter, `return x` moves by itself since C++20; before that you had to write `std::move`.
@follow What about returning a parameter taken by value? :: There is no NRVO for parameters, but return x still moves automatically, so you do not need std::move.
@trap Saying you should add std::move "to be safe".
@key
- blocks NRVO
- return x moves by itself
- exception: returning a member

### [mv-noexcept] [middle] Why should a move constructor be noexcept?
@short
Because vector uses moves during reallocation only if they cannot throw. push_back promises that on failure the old data is intact. If a move threw halfway, half of the elements would already be gutted and it could not be undone. So when a move may throw, vector copies instead, which is much slower.
@detail
The library uses `std::move_if_noexcept`. If the type cannot be copied it moves anyway, and the strong guarantee is lost.

Check it with `static_assert(std::is_nothrow_move_constructible_v<T>);`
@follow Is a generated move noexcept? :: Yes, if the moves of all members and base classes are noexcept.
@trap Saying noexcept is only documentation.
@key
- vector chooses move or copy
- push_back's strong guarantee
- move_if_noexcept

### [mv-forward] [senior] What is perfect forwarding, and how does it work?
@short
It passes arguments on to another function while keeping whether they are lvalues or rvalues, and const. The parameter is T&& with a deduced T, called a forwarding reference. For an lvalue, T is deduced as a reference type, and reference collapsing turns the parameter into an lvalue reference. Inside, std::forward<T> restores the original kind. emplace_back and make_unique use this.
@detail
Reference collapsing: only `&& &&` gives `&&`; every other combination gives `&`.

A trap: a constructor taking a forwarding reference can hijack copy construction from a non-const object. Prevent it with `requires (!std::same_as<std::remove_cvref_t<U>, Self>)`.
@follow Is const T&& a forwarding reference? :: No. Only the exact form T&& with T deduced by that function. In a class template, T&& of the class parameter is not one either.
@trap Using std::move instead of std::forward, which guts the caller's variables too.
@key
- keeps lvalue or rvalue
- deduced T, reference collapsing
- std::forward<T>
- emplace_back, make_unique

### [mv-sink] [senior] How should a setter that takes a string be written for efficiency?
@short
The short way is to take it by value and move it into the member: an lvalue costs one copy and one move, an rvalue two moves. The fastest is two overloads, const T& and T&&. For a setter called many times, const T& can be better, because copy assignment reuses the string's existing memory without allocating.
@detail
In a constructor, taking by value and moving is almost always good, because there is no old memory to reuse.

For types that are expensive to move (such as a large `std::array`), taking by value copies twice.
@follow What about std::string_view as the parameter? :: It works, but it always has to copy into the member, even when the caller has a temporary string ready to be moved.
@trap Claiming that one way is always best.
@key
- by value then move
- two overloads
- setter: copy assignment reuses memory
- depends on the cost of a move

## 9. Before you walk into the interview

**Five things to remember**

1. `std::move` only casts; the move function does the work.
2. A named variable is always an lvalue, even of type `T&&`.
3. Do not write `return std::move(x);`.
4. Move functions must be `noexcept`, or `vector` will copy.
5. `T&&` with a deduced `T` is a forwarding reference and goes with `std::forward`.

**Useful phrases**

| Term | How to use it |
|---|---|
| move constructor | The move constructor steals the resources. |
| rvalue reference | An rvalue reference binds to temporaries. |
| moved-from | A moved-from object is valid but unspecified. |
| perfect forwarding | emplace_back uses perfect forwarding. |
| copy elision | Copy elision avoids both the copy and the move. |

**Further reading:** [Value categories](https://en.cppreference.com/w/cpp/language/value_category) · [std::move](https://en.cppreference.com/w/cpp/utility/move) · [std::forward](https://en.cppreference.com/w/cpp/utility/forward)
