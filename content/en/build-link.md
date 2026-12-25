# Compiling and linking
@hook There are four steps from a `.cpp` file to a running program. Knowing which step an error belongs to turns an afternoon of confusion into a one-minute fix, and "what does undefined reference mean?" is a very common question.

## 1. Definition and how it works

- **Translation unit**: one `.cpp` file after all its `#include`s have been pasted in. The compiler handles each one **independently**.
- **Object file** (`.o`, `.obj`): machine code plus a symbol table; it cannot run yet.
- **Symbol**: the name of a function or variable as the linker sees it.
- **Linker**: joins object files and libraries and fills in the address of every symbol.

```diagram build-pipeline
1. Each `.cpp` file is a separate unit that knows nothing about the others.
2. **Preprocessing**: paste in the `#include`s, replace macros, drop unused `#if` branches.
3. **Compiling and assembling**: produces object files. `main.o` says "I need `add`" (U), `math.o` says "I have `add`" (T).
4. **Linking**: join them and write the address of `add` into the call.
```

### Under the hood: name mangling

C++ allows several functions with the same name, but the linker only knows names. So the compiler encodes the parameter types into the symbol. With GCC and Clang:

| Declaration | Symbol |
|---|---|
| `int add(int, int)` | `_Z3addii` |
| `double add(double, double)` | `_Z3adddd` |
| `extern "C" int add(int, int)` | `add` |

`extern "C"` turns the encoding off so that C or other languages can call the function. In exchange, it cannot be overloaded. Use `c++filt` to read symbols and `nm` to list them.

```cpp run asm
#include <iostream>

int add(int a, int b) { return a + b; }
double add(double a, double b) { return a + b; }
extern "C" int c_add(int a, int b) { return a + b; }

int main() {
    std::cout << add(1, 2) << " " << add(1.5, 2.0) << " " << c_add(3, 4) << "\n";
}
```
```output
3 3.5 7
```

### The ODR: one definition rule

- Within one translation unit, each thing is defined at most once.
- In the whole program, each non-`inline` function and variable has **exactly one** definition.
- Classes, templates and `inline` functions may be repeated across units but must be **identical**. If they differ it is UB, and usually nobody tells you.

```cpp run
#include <iostream>

int counter();                      // declaration: a promise that it exists somewhere
int counter();                      // declaring again is fine

inline int version() { return 3; }  // inline: may be defined in several .cpp files

int counter() {                     // definition: only once
    static int n = 0;
    return ++n;
}

int main() {
    counter();
    std::cout << counter() << " " << version() << "\n";
}
```
```output
2 3
```

### Static and shared libraries

- **Static** (`.a`, `.lib`): a bundle of object files. The linker copies the parts you use into the executable.
- **Shared** (`.so`, `.dll`): a separate file loaded at run time and shared between processes. The first call goes through the PLT/GOT tables to find the address.

## 2. Usage and pitfalls

- Headers hold only declarations, classes, templates and `inline` functions. Ordinary function definitions go in a `.cpp`.
- Every header has `#pragma once` or an include guard.
- Include only what you need; use a forward declaration (`class Foo;`) when a pointer or reference is enough.

### Reading errors: which step is it?

| Message | Step | Usual cause |
|---|---|---|
| `foo.h: No such file` | preprocessing | missing `-I` path |
| `'x' was not declared` | compiling | missing include, wrong name |
| `undefined reference to 'f()'` | linking | missing `.cpp` or library, no function body, mismatched signature |
| `multiple definition of 'f()'` | linking | defined in a header without `inline` |
| `cannot open shared object file` | run time | the `.so` was not found |

### Mistake 1: thinking an include guard prevents duplicate definitions

An include guard only stops a header from being pasted twice into **the same** `.cpp`. Two different `.cpp` files still get one copy each, and the linker reports `multiple definition`. Use `inline`, or move the body into a `.cpp`.

### Mistake 2: static libraries in the wrong order

`g++ -lmath main.o` may report missing symbols: the linker reads from left to right, sees `-lmath` when nobody needs anything yet, and skips it. Write `g++ main.o -lmath`.

### Mistake 3: two classes with the same name in two `.cpp` files

Two files each have a different `struct Node`, both with inline functions: that breaks the ODR and the linker picks one at random. Put them in an **anonymous namespace**.

### Mistake 4: two headers that include each other

If `a.h` includes `b.h` and the other way round, one of them will be missing a declaration. Use a forward declaration on one side and include the header in the `.cpp`.

## 3. Comparison

| | Static library | Shared library |
|---|---|---|
| Executable size | large | small |
| Updating | link again | replace the `.so` if the ABI is unchanged |
| RAM when many processes use it | one copy each | code is shared |
| Deployment | one file, simple | must ship the right version |
| Function calls | direct | one extra indirect step |

| | Declaration | Definition |
|---|---|---|
| Function | `int f(int);` | `int f(int x) { return x; }` |
| Global variable | `extern int n;` | `int n = 5;` |
| Class | `class A;` | `class A { ... };` |
| How many | any number | as the ODR allows |

| | `#include "x.h"` | `#include <x>` |
|---|---|---|
| Looks in | the current directory first, then the system | system directories and `-I` |
| Use for | your project's headers | libraries |

## 4. Interview questions

### [bl-steps] [fresher] What are the steps from a .cpp file to an executable?
@short
There are four. The preprocessor pastes in includes and replaces macros. The compiler checks syntax and types, optimizes and produces assembly. The assembler turns that into an object file. Finally the linker joins the object files with libraries and fills in the symbol addresses to produce the executable.
@detail
The matching GCC flags: `-E` stops after preprocessing, `-S` gives assembly, `-c` gives an object file.
@follow Why does changing one .cpp file recompile only that file? :: Because each file is an independent unit. The other object files are still good, so you only link again. If you change a header, every file that includes it must be recompiled.
@trap Reducing it to "compile, then run".
@key
- preprocessing
- compiling, assembling
- linking
- each .cpp is independent

### [bl-undefined] [fresher] What does "undefined reference" mean, and how do you fix it?
@short
It is a linker error: something uses a function or variable that was declared, but no object file or library contains its definition. I check whether the body was written, whether that cpp file or library is in the link command, whether the signature matches, and whether it is a C function missing extern "C".
@detail
Two confusing cases:

- A template defined in a `.cpp` file.
- `undefined reference to 'vtable for X'`: a virtual function still has no body.
@follow How is it different from "was not declared"? :: That is a compile error: the compiler has never seen the name, usually because an include is missing.
@trap Answering "add an #include".
@key
- a linker error
- declared but not defined
- missing file, library, wrong signature

### [bl-guard] [junior] What is an include guard for, and how does #pragma once differ?
@short
It makes a header take effect only once even if it is pasted several times into one cpp file, which avoids redefining classes. #pragma once does the same, is shorter and has no macro names to clash, but it is not in the standard, although every common compiler supports it. Neither prevents a multiple definition error at link time.
@detail
Double inclusion is usually indirect: `a.h` and `b.h` both include `c.h`.
@follow When does #pragma once have trouble? :: When the same file exists as two copies at two paths, or through symbolic links, the compiler may treat them as different files.
@trap Saying an include guard prevents multiple definitions.
@key
- once per .cpp
- does not help at link time
- pragma once is not standard

### [bl-static-dynamic] [junior] What is the difference between static and shared libraries?
@short
A static library is copied into the executable at link time, so deployment is simple, but the file is larger and an update means rebuilding. A shared library is a separate file loaded at run time, shared between processes, and can be replaced without rebuilding as long as the ABI does not change. In exchange you have to manage versions and paths.
@detail
On Linux, `ldd app` lists the shared libraries a program needs. They are searched in `RPATH`, `LD_LIBRARY_PATH`, then the system directories.
@follow What is dlopen for? :: Loading a library while the program is running, usually for plugins. The plugin's factory function must be extern "C" so it can be found by name.
@trap Saying shared libraries always save RAM, even when only one program uses them.
@key
- copied at link time, loaded at run time
- size, updates
- ABI, paths

### [bl-mangling] [middle] What is name mangling, and what does extern "C" do?
@short
Because C++ has overloads and namespaces, the compiler encodes the full name and the parameter types into the symbol so the linker can tell them apart. The scheme depends on the ABI, so GCC and MSVC differ. extern "C" turns it off and uses the plain C name, so C or other languages can call the function. In exchange, it cannot be overloaded.
@detail
A header for both C and C++:

`#ifdef __cplusplus` `extern "C" {` `#endif` … and close it the same way.

The return type is not part of an ordinary function's symbol, so two files that declare different return types still link, and break at run time.
@follow Can an extern "C" function use classes and templates inside? :: Yes, extern "C" only affects the name and the calling convention. But do not let an exception escape from it.
@trap Saying extern "C" "compiles the code with a C compiler".
@key
- parameters encoded in the name
- tells overloads apart
- extern "C" for C callers
- depends on the ABI

### [bl-odr] [middle] What is the ODR, and what happens when you break it?
@short
It is the one definition rule: each ordinary function and variable has a single definition in the whole program. Classes, templates and inline functions may be repeated across files but must be identical. A duplicate ordinary function gives a linker error, but two different inline versions are UB that nobody reports; the linker just picks one.
@detail
A common real-world source: two parts built with different macros (`NDEBUG`, or a `struct` whose size depends on an `#ifdef`) and then linked together.

Turn on LTO with `-Wodr` and GCC warns about it.
@follow How do you prevent it? :: Put things used in a single cpp file into an anonymous namespace, and build every library with the same flags.
@trap Saying the linker catches every ODR violation.
@key
- one definition for ordinary functions and variables
- inline and classes must be identical
- a violation can be silent
- anonymous namespace

### [bl-abi] [senior] What is an ABI, and which changes break a library's ABI?
@short
The ABI is the contract at machine level: class layout, vtable order, symbol names and how arguments are passed. Breaking it means old programs misbehave with the new library without any code change. Adding a data member, adding or reordering virtual functions, or changing a signature all break it. Adding an ordinary non-virtual function is safe.
@detail
Ways to keep it stable: pimpl, a C interface, reserved space, and versioned `.so` files (soname).

Changing a return type or the body of an inline function is also dangerous, because the old version was already copied into users' programs.
@follow What is a famous ABI incident in GCC? :: GCC 5 changed std::string from copy-on-write to SSO. That is why the macro _GLIBCXX_USE_CXX11_ABI exists, and mixing the two gives undefined references containing "cxx11".
@trap Confusing the ABI with the API.
@key
- machine level, not source
- layout, vtable, symbols
- new members or virtual functions break it
- pimpl, soname

### [bl-speed] [senior] A project takes 30 minutes to build. How do you reduce that?
@short
I measure first, with -ftime-trace and the Ninja log, to see which files and headers cost the most. Then I cut dependencies: forward declarations, fewer includes, and pimpl for headers that change often. Next come ccache, precompiled headers for stable libraries, and parallel builds. If linking is slow, switch to lld or mold.
@detail
The number that matters is the **incremental** build after changing one file, because that is what developers wait for most.

C++20 modules address the root of the include problem, but the build tools are still maturing.
@follow What is a unity build, and what is the downside? :: It merges several cpp files into one so headers are processed only once. Full builds are faster, but changing one file is slower, and name clashes show up.
@trap Answering "buy a faster machine" first.
@key
- measure first
- fewer includes, forward declarations
- ccache, PCH, parallel
- a faster linker

## 5. Before you walk into the interview

**Five things to remember**

1. Preprocess → compile → assemble → link.
2. Each `.cpp` is compiled independently.
3. `undefined reference`: declared but not defined, a linker error.
4. An include guard does not prevent `multiple definition`.
5. `extern "C"` turns off name mangling.

**Useful phrases**

| Term | How to use it |
|---|---|
| translation unit | Each translation unit is compiled separately. |
| linker | The linker resolves the symbols. |
| undefined reference | An undefined reference means the definition is missing. |
| forward declaration | A forward declaration avoids an extra include. |
| shared library | A shared library is loaded at run time. |

**Further reading:** [Phases of translation](https://en.cppreference.com/w/cpp/language/translation_phases) · [Definitions and the ODR](https://en.cppreference.com/w/cpp/language/definition) · [Core Guidelines: Source files](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-source)
