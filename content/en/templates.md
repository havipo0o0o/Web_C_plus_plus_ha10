# Templates
@hook A template is a recipe that lets the compiler write code for you. "Why do templates go in headers?" is almost guaranteed to come up, and the right answer shows that you understand compilation.

## 1. Definition and how it works

- **Template**: a pattern for generating functions or classes by type. On its own it has **no** machine code.
- **Instantiation**: the compiler plugs in concrete arguments and generates real code.
- **Specialization**: a version written for one type or a group of types.
- **Concept** (C++20): a named condition on a template parameter.

```diagram template-instances
1. The template is defined: the compiler has only checked its syntax.
2. A call with `int`: the compiler deduces `T = int` and generates `max<int>`.
3. A call with `double`: a completely separate function is generated.
4. The two arguments suggest two different types: deduction conflicts and it does not compile. Write `max<double>(1, 2.5)`.
```

```cpp run
#include <iostream>

template <class T>
T largest(T a, T b) { return b > a ? b : a; }

template <class T, int N>
struct Stack {                                 // a parameter can be a number
    T data[N];
    int size = 0;
    static inline int pushes = 0;              // one variable per instance
    void push(const T& v) { data[size++] = v; ++pushes; }
};

int main() {
    std::cout << largest(3, 7) << " " << largest<double>(1, 2.5) << "\n";
    Stack<int, 4> a;
    Stack<int, 8> b;                           // a different type from a
    a.push(1); a.push(2); b.push(3);
    std::cout << Stack<int, 4>::pushes << Stack<int, 8>::pushes << " " << sizeof(a) << " " << sizeof(b) << "\n";
}
```
```output
7 2.5
21 20 36
```

### Under the hood: why is the code in the header?

The compiler processes each `.cpp` file separately. To generate `max<int>` in `main.cpp` it must **see the body** of the template right there. If the body is in `max.cpp`, then `main.cpp` leaves behind a name with no address, while `max.cpp` does not know that anyone needs `max<int>` and does not generate it. The result is a link error: `undefined reference`.

When several files generate `max<int>`, the linker keeps one copy. The alternative: declare `extern template` and generate the types you need in one `.cpp` file.

### Under the hood: choosing by type at compile time

```cpp run
#include <concepts>
#include <iostream>
#include <string>
#include <type_traits>

template <class T>
concept Number = std::integral<T> || std::floating_point<T>;

template <Number T>
std::string kind(const T&) { return "number"; }
template <class T>
std::string kind(const T&) { return "other"; }

template <class T>
std::string describe(const T& x) {
    if constexpr (std::is_pointer_v<T>) return "pointer to " + std::to_string(*x);   // the other branch is discarded
    else return kind(x);
}

int main() {
    int n = 5;
    std::cout << describe(n) << ", " << describe(&n) << ", " << describe(std::string("s")) << "\n";
}
```
```output
number, pointer to 5, other
```

`if constexpr` drops the unused branch completely, so `*x` causes no error when `T` is `int`.

## 2. Usage and pitfalls

- Start with code for one concrete type and generalize when a second type appears.
- Constrain parameters with concepts: errors are shorter and point to the call.
- For functions, prefer overloads to specializations.
- Move code that does not depend on `T` into an ordinary function.

### Mistake 1: missing `typename` or `template`

`typename T::value_type x;` needs `typename`, because the compiler does not know yet whether `T::value_type` is a type or a value. C++20 drops the requirement in many places, such as return types, but not inside function bodies.

### Mistake 2: function specializations do not take part in overloading

```cpp run bad
#include <iostream>

template <class T> void f(T)  { std::cout << "T\n"; }
template <>        void f(int*) { std::cout << "special\n"; }     // specializes the T version
template <class T> void f(T*) { std::cout << "T*\n"; }

int main() {
    int x = 0;
    f(&x);
}
```
```output
T*
```

The compiler first chooses among the **primary templates**, finds `f(T*)` a better match, and only then looks for a specialization of the one it chose. An ordinary function `void f(int*)` does what you meant.

### Mistake 3: code bloat

`Matrix<double, 3, 4>` and `Matrix<double, 3, 5>` are two separate sets of code. Hundreds of combinations make the binary larger and cost instruction cache and compile time.

### Mistake 4: deduction drops `const` and references

`template <class T> void f(T x)`: called with a `const int&`, `T` is `int`. To keep them, write `const T&` or `T&&`.

## 3. Comparison

| | Template | Virtual functions | Macro |
|---|---|---|---|
| Decided at | compile time | run time | before compilation |
| Type checking | yes | yes | no |
| Inlining | easy | hard | always pastes text |
| Code size | one copy per type | one copy | one copy per use |
| Debugging | fine | fine | very hard |

| Way to constrain | Since | Pros and cons |
|---|---|---|
| SFINAE, `std::enable_if` | C++11 | works everywhere, hard to read, long errors |
| `if constexpr` | C++17 | short, for differences inside a function body |
| Concepts, `requires` | C++20 | the clearest, takes part in overload choice |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
