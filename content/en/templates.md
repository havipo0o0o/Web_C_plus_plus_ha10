# Templates
@hook A template is a recipe from which the compiler writes code for you. "Why do templates live in headers?" is almost certain to come up, and the right answer shows that you understand compilation.

## Overview

You write a function `largest` for `int`. Then you need one for `double`, for `std::string`, for dates. Copy it four times and you have four identical functions that differ only in the name of a type, and every fix has to be made in four places.

A **template** is a mould: you write it once and leave a blank for the type, called `T`. When somebody uses it with `int`, the compiler fills in `int` and writes the real function. It is like a cake tin: you cannot eat the tin, only the cake that comes out of it. The template itself contains **no machine instructions** until it is used.

```map
Function templates :: One function written once for many types.
Class templates :: A class with a blank for a type, like std::vector.
Instantiation and headers :: When the real code is created, and why it must be in a header.
Specialization :: A separate version for a few special types.
if constexpr :: Choosing a branch at compile time.
Concepts and SFINAE :: Saying clearly which types are allowed.
Variadic templates :: Accepting any number of arguments.
```

The first three parts are the foundation and come up at every level. The other four are extra tools for when types have to be treated differently.

## 1. Function templates

### What it is

A function with one or more **blanks for types**. The line `template <class T>` says that `T` is the name of the blank. `typename T` works too, here the two words mean the same.

```diagram template-instances
1. The template is defined: the compiler has only checked its syntax.
2. A call with `int`: the compiler deduces `T = int` and generates `max<int>`.
3. A call with `double`: a completely separate function is generated.
4. The two arguments suggest two different types: deduction conflicts and it does not compile. Write `max<double>(1, 2.5)`.
```

### How to use it

```cpp run
#include <iostream>
#include <string>

template <class T>
T largest(T a, T b) { return b > a ? b : a; }

int main() {
    std::cout << largest(3, 7) << "\n";                           // T = int
    std::cout << largest(2.5, 1.5) << "\n";                       // T = double
    std::cout << largest<std::string>("pear", "apple") << "\n";   // T written out
    std::cout << largest<double>(1, 2.5) << "\n";                 // 1 becomes 1.0
}
```
```output
7
2.5
pear
2.5
```

### Under the hood

The first two lines do not mention `T`. The compiler looks at the arguments and works it out, which is called **template argument deduction**.

When the parameter is taken by value (`T a`), the compiler drops `const` and `&`: pass a `const int&` and `T` is still `int`. To keep them, write `const T&` or `T&&`.

### Common mistakes

**Two arguments of different types.** `largest(1, 2.5)`: the first argument says `T` is `int`, the second says `double`. The compiler does not choose for you, it reports an error. Write `largest<double>`.

**Passing string literals.** `largest("pear", "apple")` deduces `T = const char*`, so `>` compares **addresses**, not letters. It compiles and gives a meaningless result. Write `largest<std::string>`.

## 2. Class templates

### What it is

A class with a blank. `std::vector<T>` is a class template, and only `std::vector<int>` is a real class. `vector<int>` and `vector<double>` are **two different classes** that are not related.

The blank can be a type or a **number**, like the `4` in `std::array<int, 4>`.

### How to use it

```cpp run
#include <iostream>

template <class T, int N>
class Stack {
    T data[N];
    int count = 0;
public:
    static inline int pushes = 0;         // every Stack<...> has its own variable
    bool push(const T& v) {
        if (count == N) return false;     // full
        data[count++] = v;
        ++pushes;
        return true;
    }
    int size() const { return count; }
};

int main() {
    Stack<int, 2> a;
    Stack<double, 8> b;
    a.push(1);
    a.push(2);
    std::cout << a.push(3) << "\n";
    b.push(1.5);
    std::cout << a.size() << " " << b.size() << "\n";
    std::cout << Stack<int, 2>::pushes << " " << Stack<double, 8>::pushes << "\n";
    std::cout << sizeof(a) << " " << sizeof(b) << "\n";
}
```
```output
0
2 1
2 1
12 72
```

Read the last two lines: the `static` variable counts separately for each class, and the sizes differ too. That proves that `Stack<int, 2>` and `Stack<double, 8>` are two classes.

### Under the hood

Member functions are only generated **when somebody calls them**. That is why a type without `<` can still live in a `std::list`, as long as you never call `sort()`.

### Common mistakes

**A missing `typename`.** Inside a template the compiler does not know yet whether `T::value_type` is a type or a variable, so you have to say so:

```cpp
template <class C>
void f(const C& c) {
    typename C::value_type first = *c.begin();   // without typename: an error
}
```

C++20 lets you drop `typename` where only a type can stand: the return type of a function, the type of a member, after `using X =`. To declare **a variable inside a function body** you still have to write it. For the same reason you sometimes have to write `obj.template get<int>()`: otherwise the compiler takes `<` for a comparison.

## 3. Instantiation and headers

### What it is

**Instantiation** is the moment when the compiler replaces `T` with a real type and generates code. It happens at the **place of use**, and right then the compiler must **see the whole body** of the template.

That is why template definitions live in **headers**.

### How to use it

Try to treat it like an ordinary function, with a declaration in the `.h` and the body in the `.cpp`:

```cpp bad
// max.h
template <class T> T largest(T a, T b);        // declaration only

// max.cpp
template <class T> T largest(T a, T b) { return b > a ? b : a; }

// main.cpp
#include "max.h"
int main() { return largest(1, 2); }           // link error: undefined reference
```

The fix is to move the body into `max.h`. That is all.

### Under the hood

Go through it file by file and remember that the compiler handles **every `.cpp` file separately**:

1. `main.cpp`: it sees the declaration but not the body, so it cannot generate `largest<int>`. It leaves the name and trusts that another file has it.
2. `max.cpp`: it sees the body, but nobody in this file uses it with `int`. No order, no production.
3. The linker: it looks for `largest<int>` and finds it nowhere.

And what if many files generate `largest<int>`? Templates are exempt from the "one definition" rule, like `inline` functions: the linker keeps one copy.

### When to use it

There is one way to keep the body in the `.cpp`: when you know the few types that are needed, place the order in `max.cpp` with the line `template int largest<int>(int, int);`. That is an **explicit instantiation**. Together with `extern template` in the header it makes large projects compile faster.

### Common mistakes

**Code bloat.** `Matrix<double, 3, 4>` and `Matrix<double, 3, 5>` are two separate sets of code. With a few hundred combinations the executable grows and compiling takes long. What to do, in this order:

1. Measure first: Clang's `-ftime-trace` shows which templates take the time.
2. Move everything that does not depend on `T` into ordinary functions.
3. Use `extern template` for the common types and reduce the `#include`s in headers.

## 4. Specialization

### What it is

The general mould suits most types, except a few that need their own treatment. A **specialization** is that separate version:

- **Full**: every blank is fixed, for example "exactly `bool`".
- **Partial**: some of it is fixed, for example "every pointer `T*`". Only class templates have this.

### How to use it

```cpp run
#include <iostream>

template <class T> struct Kind       { static constexpr const char* name = "value"; };
template <class T> struct Kind<T*>   { static constexpr const char* name = "pointer"; };
template <>        struct Kind<bool> { static constexpr const char* name = "yes or no"; };

int main() {
    std::cout << Kind<int>::name << "\n";       // the general version
    std::cout << Kind<int*>::name << "\n";      // partial: every pointer
    std::cout << Kind<bool>::name << "\n";      // full: only bool
}
```
```output
value
pointer
yes or no
```

The compiler always picks the **most specific** version that matches the type.

### When to use it

The most common case: writing `std::hash<MyKey>` so that your type can be a key of an `unordered_map`. For **functions**, prefer overloads to specializations, for the reason below.

### Common mistakes

**A function specialization takes no part in choosing an overload.** The result goes against intuition:

```cpp bad run
#include <iostream>

template <class T> void f(T)    { std::cout << "T\n"; }
template <>        void f(int*) { std::cout << "special\n"; }   // belongs to f(T)
template <class T> void f(T*)   { std::cout << "T*\n"; }

int main() {
    int x = 0;
    f(&x);
}
```
```output
T*
```

The compiler first chooses between the **primary templates**: `f(T)` and `f(T*)`. The second fits better, so it wins. The "special" version belongs to the first template, which has already lost, so nobody looks at it. An ordinary function `void f(int*)` does what you meant.

**`std::vector<bool>`.** This specialization is famous for causing trouble. It packs every element into one bit, so you cannot take the address of an element, and `auto x = v[0];` gives you a stand-in object, not a `bool`.

## 5. if constexpr

### What it is

An `if` whose condition is evaluated at **compile time** (C++17). In a template, the branch that is not chosen is **dropped entirely**, no code is generated for it, and it may contain code that is invalid for the current type.

### How to use it

```cpp run
#include <iostream>
#include <string>
#include <type_traits>

template <class T>
std::string text(const T& x) {
    if constexpr (std::is_pointer_v<T>)
        return "pointer to " + text(*x);  // *x only makes sense for pointers
    else if constexpr (std::is_arithmetic_v<T>)
        return std::to_string(x);
    else
        return std::string(x);
}

int main() {
    int n = 5;
    std::cout << text(n) << "\n" << text(&n) << "\n" << text("hi") << "\n";
}
```
```output
5
pointer to 5
hi
```

### Under the hood

Remove the word `constexpr` and it no longer compiles. With an ordinary `if`, **all three branches** must be valid for every type. When `T` is `int`, `*x` is an error, even if that branch never runs.

### When to use it

When types differ only in one part of the function body. Before C++17 this took several overloads with tricks that were hard to read.

### Common mistakes

**Forgetting `else`.** In `if constexpr (...) return a; return b;` the line `return b;` belongs to no branch, so it is still compiled for every type. Only with an `else` is it dropped.

## 6. Concepts and SFINAE

### What it is

The template `largest` accepts every type, even one without `>`. The error then shows up deep inside the body, long and hard to read. There are two ways to say "this template is only for types that satisfy a condition":

- A **concept** (C++20): a condition with a **name**, written right in the declaration.
- **SFINAE** (*substitution failure is not an error*): an older trick that does the same in a roundabout way.

### How to use it

```cpp run
#include <concepts>
#include <iostream>
#include <string>

template <class T>
concept Number = std::integral<T> || std::floating_point<T>;

template <Number T>
T half(T x) { return x / 2; }                          // numbers only

template <class T>
concept HasSize = requires(const T& t) { t.size(); };  // having size() is enough

void info(const auto&)           { std::cout << "no size\n"; }
void info(const HasSize auto& c) { std::cout << "size " << c.size() << "\n"; }

int main() {
    std::cout << half(9) << " " << half(9.0) << "\n";
    info(42);
    info(std::string("hello"));
    // half(std::string("x"));  // a short error: constraints not satisfied
}
```
```output
4 4.5
no size
size 5
```

For the string `"hello"` both versions of `info` can be called. The compiler picks the one with the **stricter condition**.

### Under the hood

SFINAE expresses the idea of `half` like this:

```cpp
template <class T, class = std::enable_if_t<std::is_arithmetic_v<T>>>
T half(T x) { return x / 2; }
```

Try `T = std::string`: the condition is false, so `enable_if_t` does not exist, which means that substituting the type into the **declaration** failed. The SFINAE rule says: do not report an error, just **cross this version off the list**. Only if no callable version is left does the compiler report an error.

### When to use it

- C++20: concepts, for everything.
- C++17: `if constexpr` when the difference is inside the body, `enable_if` when you must choose between overloads.

### Common mistakes

**Expecting SFINAE to catch errors in the body.** The rule only applies to the **declaration**. An error in the body is still a compile error.

**Writing conditions about type names.** Ask "**what can this type do**" (`HasSize`), not "is it a `vector` or a `string`". A new type with `size()` will then work by itself.

## 7. Variadic templates

### What it is

A template that accepts **any number of arguments**. `class... Ts` is a pack of types, `Ts... xs` is a pack of values. Read `...` as "and so on". The general name is **parameter pack**.

### How to use it

```cpp run
#include <iostream>
#include <string>

template <class... Ts>
auto sum(Ts... xs) { return (xs + ...); }         // x1 + (x2 + x3)

template <class... Ts>
void print(const Ts&... xs) {
    ((std::cout << xs << " "), ...);  // done for one element after another
    std::cout << "(" << sizeof...(xs) << ")\n";
}

int main() {
    std::cout << sum(1, 2, 3.5) << "\n";
    print("age", 30, 'x', std::string("ok"));
}
```
```output
6.5
age 30 x ok (4)
```

The notation `(xs + ...)` is called a **fold expression** (C++17): it puts an operator between all elements of the pack.

### Under the hood

Before C++17 you needed recursion: handle the first element, then call the same function with the rest, until the pack is empty.

The position of `...` determines the order. `(... - xs)` groups from the left: `(a - b) - c`. `(xs - ...)` groups from the right: `a - (b - c)`. For adding integers they are the same, for subtraction they are quite different.

### When to use it

Functions that pass arguments on to another function: `make_unique`, `emplace_back`, `std::thread`. They write `f(std::forward<Args>(args)...)`: forward every argument and keep its category. See [Move semantics](#/en/l/move-semantics).

### Common mistakes

**An empty pack.** `sum()` does not compile, because what is the sum of no elements? Give it a starting value: `(0 + ... + xs)`.

## 8. Putting it together

**Templates compared with two alternatives:**

| | Templates | Virtual functions | Macros |
|---|---|---|---|
| Decided at | compile time | run time | before compiling |
| Type checking | yes | yes | no |
| Inlining | easy | hard | the text is always pasted |
| Amount of code | one version per type | one version | one version per use |

Java's generics differ in that there is only **one** piece of code for all types, and the type is erased at run time. C++ generates separate versions, which is faster and works with `int`, at the price of more code.

**What to use when types need different treatment:**

| Situation | Use |
|---|---|
| only a part of the body differs | `if constexpr` |
| a completely different method, for functions | overloads, with concepts |
| a completely different method, for classes | specialization |
| rejecting unsuitable types | concepts |

**An example that brings it together.** One function prints numbers, strings and even nested containers:

```cpp run
#include <concepts>
#include <iostream>
#include <string>
#include <vector>

template <class T>
concept Range = requires(const T& t) { t.begin(); t.end(); };

template <class T>
void show(const T& x) {
    if constexpr (std::same_as<T, std::string>) std::cout << '"' << x << '"';
    else if constexpr (Range<T>) {
        std::cout << "[ ";
        // the same template, for the element
        for (const auto& e : x) { show(e); std::cout << " "; }
        std::cout << "]";
    }
    else std::cout << x;
}

template <class... Ts>
void showAll(const Ts&... xs) { ((show(xs), std::cout << "\n"), ...); }

int main() {
    std::vector<std::vector<int>> grid{{1, 2}, {3}};
    showAll(42, std::string("hi"), grid);
}
```
```output
42
"hi"
[ [ 1 2 ] [ 3 ] ]
```

`showAll` takes three arguments of different types (variadic). For `grid` the compiler generates `show` for `vector<vector<int>>`, which needs `show` for `vector<int>`, which needs `show` for `int`. `std::string` also has `begin()` and `end()`, so its branch has to come before the `Range` branch.

## 9. Interview questions

### [tp-what] [fresher] What is a template? Give an example.
@short
It is a pattern from which the compiler generates a function or class for each type, so you write the code once, use it with many types, and still get full type checking. For example, vector<int> and vector<string> come from the same template. It all happens at compile time, so it costs nothing at run time.
@detail
Parameters can be types, numbers (`std::array<int, 5>`) or other templates.
@follow How does it differ from Java generics? :: Java has one shared version of the code and erases the types at run time. C++ generates a separate version per type, which is faster and works with int, but the code is larger.
@trap Saying a template picks its type at run time.
@key
- a pattern that generates code by type
- at compile time
- vector<int>, std::array

### [tp-header] [fresher] Why are template definitions usually in headers?
@short
Because the compiler must see the whole body where the template is used in order to generate code for that type. If the body is in another cpp file, each file is compiled separately, nobody generates the version you need, and you get an undefined reference at link time. If you know the types in advance, you can instantiate them explicitly in a cpp file.
@detail
Explicit instantiation: `template class Matrix<double>;` in `matrix.cpp`. Users see only the declaration, and builds are faster.
@follow If several files generate the same template function, is that a duplicate definition error? :: No. Templates are exempt, like inline functions: the linker keeps one copy.
@trap Saying "because the standard requires it".
@key
- the body must be visible where it is used
- files are compiled separately
- explicit instantiation

### [tp-spec] [junior] What is template specialization? How do full and partial differ?
@short
It is a separate version for certain types. A full specialization fixes every parameter, for example exactly for bool. A partial one fixes only some, for example every pointer T*. Class templates support both; function templates support only full. For functions I prefer overloads because they are more predictable.
@detail
A famous example: `std::vector<bool>` stores one bit per element, so `v[0]` does not return a `bool&`. `std::hash<MyType>` is where you often write your own specialization.
@follow Why is vector<bool> criticized? :: It does not behave like other vectors: you cannot take a pointer to an element, and auto x = v[0] gives a proxy object, not a bool.
@trap Saying function templates can be partially specialized.
@key
- full: every parameter
- partial: some of them, classes only
- overload functions instead

### [tp-typename] [junior] What is the difference between class and typename in templates, and when is typename required?
@short
In a parameter list the two words mean the same. typename is required when you name a type that lives inside a template parameter, such as typename T::value_type, because the compiler does not know yet whether it is a type or a variable. Since C++20 you can drop it in many places where it must be a type.
@detail
Without it, `T::x * p;` is read as a multiplication, not as a pointer declaration.
@follow Why do you sometimes have to write obj.template get<int>()? :: For the same reason: the compiler does not know get is a template, so it reads the < as a comparison.
@trap Saying class accepts only classes while typename accepts any type.
@key
- the same in parameter lists
- dependent names need typename
- type or value is unknown

### [tp-sfinae] [middle] What is SFINAE, and how do concepts replace it?
@short
SFINAE means that when substituting a type into a declaration fails, the compiler drops that candidate instead of reporting an error. People use it with enable_if to switch overloads on and off by type. Concepts do the same with a named condition right in the declaration, so they are easier to read, give short errors, and the more constrained version is preferred.
@detail
Only errors in the **declaration** are ignored. An error in the function body is still a compile error.

Four ways to use a concept: `template <std::integral T>`, `requires std::integral<T>`, `void f(std::integral auto x)`, and a trailing `requires`.
@follow What do you use in a C++17 project? :: if constexpr for differences inside the body, and enable_if or void_t for choosing overloads.
@trap Only being able to spell out the abbreviation.
@key
- a failed substitution is ignored
- enable_if
- concepts: clear, short errors, ordered

### [tp-ifconstexpr] [middle] How does if constexpr differ from a normal if?
@short
The condition is evaluated at compile time, and inside a template the branch that is not taken is discarded with no code generated. So that branch may contain code that is invalid for the current type. With a normal if, both branches must compile even when the condition is a constant.
@detail
Outside a template, the discarded branch still has to be syntactically and type correct.

To report an error when no branch matches: `static_assert(!sizeof(T), "unsupported type");`. Since C++23, `static_assert(false)` in a discarded branch works too.
@follow What did it replace? :: Most cases that needed several overloads with tag dispatch or enable_if.
@trap Saying the only difference is speed.
@key
- at compile time
- the other branch is discarded
- that branch may be invalid

### [tp-variadic] [senior] How do variadic templates and fold expressions work?
@short
A variadic template takes any number of arguments, called a parameter pack. Before C++17 you had to recurse: handle the first element, then call again with the rest. A fold expression applies an operator to the whole pack in one expression, such as summing everything. make_unique, emplace_back and tuple rely on this, usually with perfect forwarding.
@detail
`template <class... A> auto sum(A... a) { return (a + ... + 0); }`

Call a function for each element, in order: `(f(a), ...);`
@follow How do (... - a) and (a - ...) differ? :: The first groups from the left, ((a1 - a2) - a3). The second groups from the right, a1 - (a2 - a3).
@trap Confusing it with C's va_list, which has no type checking.
@key
- parameter pack
- recursion before C++17
- fold expression
- combined with std::forward

### [tp-bloat] [senior] A template-heavy project compiles slowly and produces a large binary. What do you do?
@short
I measure first: Clang's -ftime-trace shows which templates take the time, and a tool like bloaty shows which functions are large. Then I move code that does not depend on the type into ordinary functions, use extern template for common types, cut includes in headers, and replace templates with type erasure at boundaries where speed does not matter.
@detail
An example of sharing: `vector<T*>` can reuse the implementation of `vector<void*>`.

Precompiled headers and C++20 modules help too, but they do not fix the cause.
@follow Does the linker merge identical functions? :: It can. lld and gold have identical code folding, --icf, which merges functions with exactly the same machine code.
@trap Suggesting to remove all templates.
@key
- measure with -ftime-trace
- extract code that does not depend on T
- extern template
- type erasure at boundaries

## 10. Before you walk into the interview

**Five things to remember**

1. A template is a pattern; code is generated only when it is used with a concrete type.
2. The body must be visible where it is used, so it goes in a header.
3. For functions, prefer overloads to specializations.
4. In C++20, use concepts instead of `enable_if`.
5. `if constexpr` discards the branch that is not chosen.

**Useful phrases**

| Term | How to use it |
|---|---|
| instantiation | The compiler does the instantiation at the point of use. |
| specialization | I wrote a specialization of std::hash. |
| deduce | The compiler deduces T from the argument. |
| constraint | A concept puts a constraint on the type. |
| code bloat | Too many instantiations cause code bloat. |

**Further reading:** [Templates](https://en.cppreference.com/w/cpp/language/templates) · [Constraints and concepts](https://en.cppreference.com/w/cpp/language/constraints) · [ISO C++ FAQ: Templates](https://isocpp.org/wiki/faq/templates)
