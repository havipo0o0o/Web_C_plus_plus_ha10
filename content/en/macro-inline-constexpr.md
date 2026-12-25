# Macros, inline, const, constexpr
@hook These four are often asked together because they look alike: they all name a constant or a small function. But they act at three different moments: before compiling, while compiling and while linking.

## 1. Definition and how it works

- **Macro** (`#define`): text replacement before compiling. No type, no scope.
- **`const`**: a promise not to modify through this name. The value may only be known at run time.
- **`constexpr`** on a variable: the value must be computable at compile time. On a function: it **can** run at compile time.
- **`inline`**: the same definition may appear in several `.cpp` files.

```diagram macro-expand
1. `i` is 5. The macro `MAX` is called with the argument `i++`.
2. The preprocessor pastes the text `i++` everywhere the parameter appears.
3. `i++` runs twice: the comparison uses 5, the result is 6, and `i` becomes 7.
4. A real function evaluates the argument exactly once and copies the value into the parameter.
```

```cpp run
#include <algorithm>
#include <iostream>

#define MAX(a, b) ((a) > (b) ? (a) : (b))

int main() {
    int i = 5;
    int m = MAX(i++, 3);            // i++ is evaluated twice
    std::cout << m << " " << i << "\n";

    int j = 5;
    int n = std::max(j++, 3);       // evaluated once
    std::cout << n << " " << j << "\n";
}
```
```output
6 7
5 6
```

### Under the hood: where does a constexpr live?

The compiler computes the result and writes it straight into the instruction, for example `mov eax, 120`. A `constexpr` variable usually needs no memory. Only if you take its address does it get a real place, usually in read-only memory.

A `constexpr` function is only **required** to run at compile time when its result is used where a constant is needed: an array size, a `static_assert`, a `constexpr` variable or a template argument.

```cpp run asm
#include <array>
#include <iostream>

constexpr int factorial(int n) {
    int r = 1;
    for (int i = 2; i <= n; ++i) r *= i;
    return r;
}

static_assert(factorial(5) == 120);          // checked while compiling

int main() {
    constexpr int size = factorial(3);       // must be computed at compile time
    std::array<int, size> a{};
    int n = static_cast<int>(a.size()) - 2;
    std::cout << a.size() << " " << factorial(n) << "\n";   // a run-time value works too
}
```
```output
6 24
```

### What does `inline` really do?

It used to be a hint: "copy the body into the call site". Today the compiler decides that by itself, with or without the keyword. What remains is about linking: several identical copies may exist and the linker keeps one. Functions written inside a class body and `constexpr` functions are implicitly `inline`. Since C++17 variables can be `inline` too.

## 2. Usage and pitfalls

- Constants: `constexpr`. In a header: `inline constexpr int kMax = 100;`.
- Small functions: an ordinary function or template; add `inline` if it lives in a header.
- Macros are left for include guards, platform switches (`#ifdef _WIN32`), and when you need `#`, `##`, `__FILE__` or `__LINE__`.
- `consteval` (C++20): the function runs **only** at compile time. `constinit`: a global must be initialized at compile time but can still be modified later.

### Mistake 1: missing parentheses in a macro

With `#define SQUARE(x) x * x`, `SQUARE(1 + 2)` becomes `1 + 2 * 1 + 2`, which is 5 and not 9. Wrap each parameter and the whole expression: `((x) * (x))`.

### Mistake 2: a multi-statement macro inside `if`

With `#define LOG(x) a(x); b(x)` after an `if` without braces, only `a` belongs to the `if`. That is what the `do { ... } while (0)` trick is for.

### Mistake 3: macros have no scope

The `max(a, b)` macro from `<windows.h>` breaks `std::max`. Define `NOMINMAX` before including it, or write `(std::max)(a, b)`.

### Mistake 4: thinking a constexpr function always runs at compile time

Nothing forces it in `int x = factorial(5);`, although an optimizing compiler usually computes it anyway. To be sure, assign to a `constexpr` variable or use `consteval`.

## 3. Comparison

| | `#define` | `const` | `constexpr` |
|---|---|---|---|
| Handled by | the preprocessor | the compiler | the compiler |
| Has a type and scope | no | yes | yes |
| Value known at compile time | it is only text | depends on the initializer | always |
| Usable as an array size | yes | yes if an integer initialized with a constant | yes |
| Debugging | the name is gone | name visible | name visible |

| | Function-like macro | `inline` function / template |
|---|---|---|
| Type checking | no | yes |
| Arguments | may be evaluated several times | evaluated once |
| Stepping in a debugger | no | yes |
| Access to `__LINE__`, variable names | yes | no (C++20 has `std::source_location`) |

| | `constexpr` | `consteval` | `constinit` |
|---|---|---|---|
| Applies to | variables, functions | functions | static and global variables |
| At compile time | functions: possible | required | initialization: required |
| Can change later | no | | yes |

## 4. Interview questions

### [mc-define-const] [fresher] How is #define different from const, and which should you use?
@short
#define is text replacement before compiling: no type, no scope, and the name is gone in the debugger. const is a real variable with a type and scope, checked by the compiler. I use constexpr for constants known at compile time, const for values known only at run time, and #define only for conditional compilation.
@detail
Errors involving a macro are usually reported where it is used, with the replaced text, so they are hard to read.
@follow Does a const always use memory? :: No. If the value is known and nobody takes its address, the compiler puts the value straight into the instruction.
@trap Saying "#define is faster because it uses no memory".
@key
- text replacement, no type, no scope
- const is checked
- constexpr for constants

### [mc-square] [fresher] What is wrong with #define SQUARE(x) x*x?
@short
There are no parentheses, so the order of operations is wrong: SQUARE(1+2) becomes 1+2*1+2, which is 5. Wrapping each parameter and the whole expression fixes that, but SQUARE(i++) still evaluates i++ twice and is UB. The right answer is a constexpr function or a template.
@detail
With only the parameters wrapped, `100 / SQUARE(5)` becomes `100 / (5) * (5)` = 100, so the outer parentheses are needed too.
@follow Why is SQUARE(i++) UB? :: Because i is modified twice within one multiplication, with no defined order between the two.
@trap Mentioning only the parentheses and forgetting the double evaluation.
@key
- missing parentheses, 5 instead of 9
- inner and outer parentheses
- i++ twice
- use a function

### [mc-inline] [junior] Does inline make code faster?
@short
Not necessarily. Today the compiler decides by itself whether to copy the body into the call site, with or without the keyword. The main meaning of inline is that a function may be defined in several cpp files without a linker error, so you need it for functions written in a header.
@detail
Copying the body removes the call cost and enables other optimizations. But too much of it makes the code grow and wastes instruction cache.

To force it: GCC's `__attribute__((always_inline))`, only after measuring.
@follow Which functions cannot be inlined? :: Functions whose body the compiler cannot see, virtual calls through a pointer when the real type is unknown, and deep recursion.
@trap "inline always removes the function call."
@key
- the compiler decides
- allows definitions in several .cpp files
- needed in headers

### [mc-constexpr] [junior] What is the difference between const and constexpr?
@short
const means it cannot change after initialization; the value may only be known at run time. constexpr requires a value that can be computed at compile time, so it works for array sizes, static_assert and template arguments. For a function, constexpr means it can run at compile time if the arguments are constants; otherwise it runs like a normal function.
@detail
`const int n = readInput();` is fine, while `constexpr int n = readInput();` does not compile.

A constexpr variable is also const. `constexpr const char* s` has two parts: the pointer is constant and the characters are constant.
@follow What is the benefit of computing at compile time? :: No run-time cost, and errors are caught early: UB in a constant expression does not compile.
@trap Saying a constexpr function always runs at compile time.
@key
- const: cannot change
- constexpr: known at compile time
- constexpr function: possible
- array sizes, templates

### [mc-header-constant] [middle] What is the right way to put a constant in a header?
@short
Since C++17 I write inline constexpr inside a namespace, so the whole program shares one variable. A plain const or constexpr at namespace scope has internal linkage: it links fine, but each cpp file gets its own copy with a different address. Before C++17 you declared extern const in the header and defined it in one cpp file.
@detail
For integers the extra copies do not matter because the value is used directly. For large tables or strings the copies waste space.

There is also a subtle ODR violation: an inline function in a header that uses the address of a constant that has one copy per file.
@follow What about a constexpr static member? :: Since C++17 it is implicitly inline, so it no longer needs a definition outside the class.
@trap Writing a non-const int kMax = 100 in a header: a multiple definition error.
@key
- inline constexpr
- const has internal linkage
- one copy per file
- extern before C++17

### [mc-macro-needed] [middle] When do you still need a macro?
@short
When the language cannot do it: include guards, conditional compilation by platform or build flag, turning a name into a string with #, gluing names, and asserts that print the expression. For line numbers C++20 has std::source_location. When I write a macro I use an upper-case name with a project prefix and wrap it in do while(0).
@detail
`do { ... } while (0)` turns several statements into one that needs a `;` after it, so it is safe inside `if … else`.
@follow Why is assert a macro? :: So it can print the expression itself and the line number, and so that with NDEBUG defined the expression disappears completely and costs nothing.
@trap Putting real work inside an assert: the release build loses it.
@key
- include guards, #ifdef
- # and ##
- assert
- do while(0)

### [mc-consteval] [senior] How do constexpr, consteval and constinit differ, and when do you use each?
@short
A constexpr function can run at compile time. A consteval function must, so calling it with a run-time value is a compile error. constinit is for variables with static lifetime: they must be initialized at compile time, which avoids initialization order bugs between files, but the variable can still be modified afterwards.
@detail
A consteval example: `std::format` checks its format string at compile time through a consteval constructor.

`if constexpr` is different: it picks a branch by a constant condition, and in a template no code is generated for the other branch.
@follow What is std::is_constant_evaluated for? :: So a constexpr function can choose between algorithms: a simple one at compile time, and one with SIMD or intrinsics at run time. C++23 has the tidier if consteval.
@trap Saying constinit makes the variable constant.
@key
- can, must, initialization
- constinit can still be modified
- avoids initialization order bugs

### [mc-compile-cost] [senior] When is it worth computing at compile time, and what does it cost?
@short
For fixed lookup tables or configuration used on a hot path or at startup, and when you want to catch mistakes early with static_assert. The cost is compile time, a larger executable if the table is big, unreadable errors and harder debugging. I check that this part really shows up in a profile before moving it.
@detail
A large lookup table is not always faster: if it is not in L1, one cache miss costs more than a few arithmetic operations.

Compilers limit the number of evaluation steps (`-fconstexpr-ops-limit`).
@follow Can a constexpr function allocate memory? :: Since C++20 yes, but everything must be freed before the evaluation ends. So a vector inside a constexpr function works, while a constexpr variable of type vector with elements does not.
@trap "Just make everything constexpr so it is fast."
@key
- lookup tables, configuration, static_assert
- compile time, size
- cache misses
- measure first

## 5. Before you walk into the interview

**Five things to remember**

1. Macros replace text before compiling: no type, no scope.
2. Macro arguments can be evaluated several times.
3. Today `inline` is about linking, not speed.
4. `const` = cannot change; `constexpr` = known at compile time.
5. Constants in a header: `inline constexpr`.

**Useful phrases**

| Term | How to use it |
|---|---|
| preprocessor | The preprocessor does plain text replacement. |
| compile time | The value is known at compile time. |
| to evaluate twice | The argument is evaluated twice. |
| type-safe | constexpr is type-safe, macros are not. |
| side effect | Never pass an expression with side effects to a macro. |

**Further reading:** [constexpr](https://en.cppreference.com/w/cpp/language/constexpr) · [inline](https://en.cppreference.com/w/cpp/language/inline) · [Core Guidelines ES.30–33: macros](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Res-macros)
