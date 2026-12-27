# Macros, inline, const, constexpr
@hook These four are often asked about together because they all touch constants and small functions. In fact each does a completely different job.

## Overview

These four get mixed up because they all appear around constants and small functions. Tie each of them to a picture:

- **A macro** is *find and replace* in a text editor: it swaps text and does not need to understand it.
- **const** is a seal on a jar: "do not open and change".
- **constexpr** is the answer printed at the back of the book: nobody has to work it out again.
- **inline** is a notice you are allowed to photocopy: several identical copies are fine.

A `.cpp` file goes through four moments: text replacement, compiling, linking and running. Each keyword in this lesson belongs to one of them. Remember this picture and you can answer most of the questions.

```diagram when-known
1. **Text replacement:** the preprocessor handles `#define`. It sees only text and knows nothing about types.
2. **Compiling:** the compiler works out `constexpr` values and writes them straight into the machine code.
3. **Linking:** the files are joined. `inline` allows several identical copies, and the linker keeps one.
4. **Running:** `const` is usually just a promise "not to change". Its value may be known only now.
```

```map
Macro :: Replaces text before compiling.
const :: Promises not to change a value through this name.
constexpr :: A value that can be worked out at compile time.
inline :: Allows a definition in a header.
```

## 1. Macro

### What it is

`#define` tells the preprocessor to **replace text**. It runs before the compiler, so it knows nothing about types or scopes.

### How to use it

```cpp run
#include <iostream>

#define LIMIT 10                    // every LIMIT becomes 10
#define SQUARE(x) ((x) * (x))       // with a parameter: use all the parentheses

int main() {
    std::cout << SQUARE(LIMIT + 1) << "\n";    // ((10 + 1) * (10 + 1))
}
```
```output
121
```

`SQUARE(LIMIT + 1)` is replaced twice before the compiler sees it: `SQUARE` becomes `((LIMIT + 1) * (LIMIT + 1))`, then `LIMIT` becomes `10`. The compiler only sees `((10 + 1) * (10 + 1))`. It never learns that a name `LIMIT` existed, which also makes error messages harder to read.

### Under the hood

```diagram macro-expand
1. `i` is 5. The macro `MAX` is called with the argument `i++`.
2. The preprocessor copies the text `i++` everywhere the parameter appears.
3. `i++` runs twice: the comparison uses 5, the result is 6, and `i` ends up as 7.
4. A real function evaluates its argument exactly once and copies the value into the parameter.
```

### When to use it

In modern C++ only three jobs remain that nothing else can do:

- Include guards.
- Switching code by platform: `#ifdef _WIN32`.
- Getting a variable's name or a line number: `#x`, `__FILE__`, `__LINE__`, as `assert` does.

The third one is easiest to see in a small logging macro. The `#` turns the parameter into a string:

```cpp run
#include <iostream>

// #x: the very text you wrote
#define SHOW(x) std::cout << #x << " = " << (x) << "\n"

int main() {
    int apples = 3;
    SHOW(apples);
    SHOW(apples * 2);
}
```
```output
apples = 3
apples * 2 = 6
```

No function can do that, because a function only receives the **value** `6` and does not know that you wrote `apples * 2`.

### Common mistakes

**Missing parentheses.** With `#define SQUARE(x) x * x`, the call `SQUARE(1 + 2)` becomes `1 + 2 * 1 + 2`, which is 5 and not 9. Put parentheses around **every parameter** and around **the whole expression**.

**A macro with several statements inside an `if`.** Only the first statement belongs to the `if`:

```cpp bad run
#include <iostream>

#define FAIL() std::cout << "error\n"; ++errors

int main() {
    int errors = 0;
    bool broken = false;
    if (broken)
        FAIL();                         // ++errors ends up outside the if
    std::cout << errors << "\n";
}
```
```output
1
```

Nothing is broken, and still an error is counted. The old trick is to wrap it in `do { ... } while (0)`. A function is better.

**Arguments evaluated twice.** This is the picture above:

```cpp run
#include <algorithm>
#include <iostream>

#define MAX(a, b) ((a) > (b) ? (a) : (b))

int main() {
    int i = 5, j = 5;
    int m = MAX(i++, 3);            // i++ runs twice
    int n = std::max(j++, 3);       // j++ runs once
    std::cout << m << " " << i << "\n" << n << " " << j << "\n";
}
```
```output
6 7
5 6
```

`std::max` is a real function, so it evaluates its argument once: the result is 5 and `j` becomes 6. With the macro, `i` is incremented twice and becomes 7.

**No scope.** Macros do not care about namespaces or classes. The `#define max` in `<windows.h>` breaks `std::max`. Define `NOMINMAX` before including it.

## 2. const

### What it is

A promise: **the value is not changed through this name**. The compiler reports an error if you try.

Two things `const` does **not** say:

- It does not say when the value becomes known. That may be only at run time.
- It does not say that the object never changes. Somebody else may still change it through another name.

### How to use it

```cpp run
#include <iostream>
#include <string>

void print(const std::string& s) {      // no copy, no changes
    std::cout << s << "\n";
}

int main() {
    std::string name = "An";
    const std::size_t n = name.size();  // known only at run time, still const
    // n = 5;  // compile error
    print(name + " " + std::to_string(n));
}
```
```output
An 2
```

- `n` is the length of the string, known only at run time, and it can still be `const`.
- `const std::string&` accepts even the temporary string `name + " " + ...`. A plain `std::string&` parameter does not.

**`const` member functions.** The word `const` **after** the parentheses promises that "calling this does not change the object". A `const` object can only call such functions:

```cpp run
#include <iostream>

class Box {
public:
    int size() const { return size_; }        // promises not to change the object
    void grow() { ++size_; }                  // no promise
private:
    int size_ = 1;
};

void show(const Box& b) {
    std::cout << b.size() << "\n";
    // b.grow();  // compile error: b is const
}

int main() {
    Box b;
    b.grow();
    show(b);
}
```
```output
2
```

If you forget the `const` on `size()`, `show` does not compile, even though `size()` changes nothing. The compiler trusts the signature and does not read the body to guess.

### Under the hood

- A local `const` variable usually lives on the **stack** or in a register like any other. The compiler enforces the rule; the CPU knows nothing about it.
- A global `const` whose value is known in advance usually lives in **read-only** memory. Writing there is a segfault.

### When to use it

- Read-only parameters: `const T&`.
- Member functions that do not change the object: `int size() const`.
- Variables that never change after the first assignment. Readers have less to keep track of.

### Common mistakes

**Casting const away and writing.** Using `const_cast` on an object that was declared `const` and changing it is UB. The compiler believed the value would never change, so it may have put the old number everywhere already.

**Mixing up the const of a pointer.** Read from right to left: with `const int* p` you cannot change the **number**; with `int* const p` you cannot change the **pointer**. More in the lesson on [pointers and references](#/en/l/pointers-references).

**`const` members in a class.** `const int id_;` makes the class impossible to assign, and that member can no longer be [moved](#/en/l/move-semantics). Usually it is enough to keep it `private` and write no function that changes it.

## 3. constexpr

### What it is

- For a **variable**: the value **must** be computable at compile time.
- For a **function**: it **can** run at compile time, if its arguments are constants.

`const` means "does not change". `constexpr` means "known in advance". What is known in advance cannot change, so a `constexpr` variable is also `const`. The reverse is not true.

### How to use it

```cpp run asm
#include <iostream>

constexpr int factorial(int n) {
    int r = 1;
    for (int i = 2; i <= n; ++i) r *= i;
    return r;
}

int main() {
    constexpr int a = factorial(5);     // certainly computed at compile time
    static_assert(a == 120);            // checked at compile time too
    int table[factorial(3)] = {};       // usable as an array size

    int n = 4;
    // like any function
    std::cout << a << " " << sizeof(table) / sizeof(int) << " " << factorial(n) << "\n";
}
```
```output
120 6 24
```

The same function `factorial`, called three times:

| Call | Runs at | Why |
|---|---|---|
| `constexpr int a = factorial(5)` | compile time | a `constexpr` variable **requires** it |
| `int table[factorial(3)]` | compile time | an array size must be a constant |
| `factorial(n)` | run time | `n` is an ordinary variable |

### Under the hood

The compiler runs the function itself and writes the result into the machine code, for example `mov esi, 120`. No loop is left at run time. A `constexpr` variable usually needs no memory either. Press **View assembly** above to see the number 120.

**A benefit people rarely mention: it catches UB.** When computing at compile time, the compiler is **not allowed** to let undefined behaviour pass. Overflow, reading outside an array and division by zero all become compile errors:

```cpp bad
constexpr int big = factorial(20);   // compile error: int overflow
int n = 20;
int alsoBig = factorial(n);  // compiles, but it is UB: usually a wrong number
```

**`if constexpr`** picks a branch at compile time and discards the other one completely. It lets one template treat each type differently:

```cpp run
#include <iostream>
#include <string>
#include <type_traits>

template <class T> std::string text(const T& v) {
    if constexpr (std::is_arithmetic_v<T>) return std::to_string(v);   // numbers
    else return v;                                                     // strings
}

int main() { std::cout << text(42) << " " << text(std::string("hi")) << "\n"; }
```
```output
42 hi
```

An ordinary `if` would not compile here: with `T = std::string`, the line `std::to_string(v)` is still checked even though it never runs.

### When to use it

- **Constants** in code: use `constexpr` by default instead of `#define`.
- Array sizes, template arguments, `case` labels.
- Precomputed lookup tables.

### Common mistakes

**Assuming constexpr functions always run at compile time.** `int x = factorial(5);` does not require it. To be sure, assign the result to a `constexpr` variable or use `consteval` (C++20).

**Assigning a value known only at run time.** `constexpr int n = v.size();` does not compile for an ordinary vector `v`. Plain `const` is what you need there.

## 4. inline

### What it is

It allows **the same definition to appear in several `.cpp` files**. The linker keeps one copy. That is what lets you write a function in a header.

Normally C++ has a rule: each function may be defined only **once** in the whole program (the *One Definition Rule*, ODR). A header is included in many files, so a definition in it is naturally multiplied. `inline` asks for permission: "these copies are identical, just keep one".

The name is misleading: today it has almost nothing to do with "copying the body into the call site".

### How to use it

```cpp
// ===== calc.h =====
#pragma once
// without inline: a "multiple definition" error
inline int twice(int x) { return 2 * x; }
inline constexpr int kMax = 100;              // a shared constant, since C++17
```

Take the word `inline` away and each file still compiles. The error appears only when [linking](#/en/l/build-link), when the two files meet:

```text
multiple definition of `twice(int)'; a.o: first defined here
```

`#pragma once` does not help. It only prevents including twice **within the same** `.cpp` file, and here there are two different files.

### Under the hood

```diagram inline-merge
1. `a.cpp` and `b.cpp` both include `calc.h`, so each has its own copy of `twice`.
2. Without `inline`: the linker sees two definitions with the same name and reports an error.
3. With `inline`: the compiled copies are marked "duplicates allowed". The linker keeps one and drops the rest.
```

Copying a body into the call site is something the compiler **decides on its own** when optimising, with or without the keyword `inline`.

**How does it differ from `static`?** Both make the link error go away, in two different ways:

| | `inline` | `static` in a header |
|---|---|---|
| Copies in the program | **one** | a separate one per `.cpp` file |
| A `static` variable inside the function | shared | a different variable in each file, a source of odd bugs |
| Address of the function | the same in every file | different |

In headers choose `inline`. `static` (or an unnamed namespace) is for things used in a single `.cpp` file.

### When to use it

- Ordinary functions or constants placed in a header.
- **Not needed** for functions written inside a class body, `constexpr` functions or templates. They may already be duplicated.

### Common mistakes

**Using inline for speed.** The compiler may ignore it. For speed, turn on `-O2` and measure.

**Two different inline versions.** If two files define `inline int f()` with different bodies, the linker keeps either one without a word. That is an ODR violation. It often happens when two `.cpp` files each write their own `struct Node` with the same name. Wrap them in an unnamed namespace.

**Forgetting `inline` on a full template specialisation.** `template <> int f<int>()` is an ordinary function and no longer a template, so it needs `inline` in a header.

## 5. Putting it together

| | Macro | `const` | `constexpr` | `inline` |
|---|---|---|---|---|
| When it acts | before compiling | checked by the compiler | at compile time | at link time |
| The question it answers | replace which text? | may it change? | is it known in advance? | may it be duplicated? |
| Has a type and a scope | no | yes | yes | yes |

**Start from what you need:**

| You need | Use |
|---|---|
| A constant in one file | `constexpr int kMax = 100;` |
| A constant in a header | `inline constexpr int kMax = 100;` |
| A variable that never changes, known only at run time | `const` |
| A small function in a header | `inline`, or `constexpr` if it can be precomputed |
| Switching code by platform | a macro |

**Two newer words from C++20**, for when you are comfortable with `constexpr`:

| | Applies to | Meaning |
|---|---|---|
| `consteval` | functions | may **only** run at compile time |
| `constinit` | global and `static` variables | initialised at compile time, but can change later |

**Used together.** One line of `inline constexpr` answers two questions at once: it is known in advance, and it may be duplicated across files.

```cpp run
#include <iostream>

inline constexpr int kSide = 4;                             // fine in a header
constexpr int area(int s) { return s * s; }  // constexpr implies inline here

int main() {
    // const: never changed again
    const int extra = static_cast<int>(sizeof(int)) - 3;
    static_assert(area(kSide) == 16);
    std::cout << area(kSide) + extra << "\n";
}
```
```output
17
```

## 6. Interview questions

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

## 7. Before you walk into the interview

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
