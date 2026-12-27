# Compiling and linking
@hook Four steps turn a `.cpp` file into a running program. Know which step an error comes from and you fix it in a minute instead of an afternoon.

## Overview

A CPU does not understand C++. It only understands machine instructions, which are numbers. So the file you write travels along an assembly line, and each station brings it a little closer to the machine.

`g++ main.cpp calc.cpp -o app` looks like one action, but four steps happen inside:

```diagram build-pipeline
1. Each `.cpp` file is a separate unit that knows nothing about the others.
2. **Preprocessing**: paste in the `#include`s, replace macros, drop unused `#if` branches.
3. **Compiling and assembling**: produces object files. `main.o` says "I need `add`" (U), `calc.o` says "I have `add`" (T).
4. **Linking**: join them and write the address of `add` into the call.
```

The most important point of the whole lesson: the compiler translates **one file at a time**, and while it works on one file it never opens another. The things that puzzle newcomers, such as why headers exist, what "undefined reference" means and where "multiple definition" comes from, all start here.

```map
Preprocessing :: Pastes headers, replaces macros. It only handles text.
Compiling :: Turns each file into machine code, one file at a time.
Linking and symbols :: Connects a call to the place that has the function body.
The ODR :: The rule that each function and variable has one definition.
Name mangling :: Why a function name turns into _Z3addii.
Static and shared libraries :: Use code that is already compiled: copy it in, or load it at run time.
```

The first three parts are the three stations, in order. The last three are the rules and tools around linking.

## 1. Preprocessing

### What it is

The first station, run by the **preprocessor**. It reads the lines that start with `#` and edits the **text** of the file before the compiler sees it. It does not understand C++. To the preprocessor a file is just characters.

It does three main things:

- `#include "calc.h"`: open `calc.h` and paste its **entire contents** at that line.
- `#define N 10`: from here on, replace the word `N` with `10`.
- `#if`, `#ifdef`: keep or drop a piece of text.

The result is one long text file called a **translation unit**. That is what the compiler really reads.

### How to use it

```cpp run
#include <iostream>             // pastes the whole I/O header here

#define GREETING "hi"           // GREETING becomes "hi"
#ifdef _WIN32
#define SYSTEM "Windows"        // kept only on Windows
#else
#define SYSTEM "not Windows"
#endif

int main() {
    std::cout << GREETING << ", " << SYSTEM << "\n";
}
```
```output
hi, not Windows
```

By the time the compiler reads it, the line in `main` is already `std::cout << "hi" << ", " << "not Windows" << "\n";`. The names `GREETING` and `SYSTEM` no longer exist.

`#include` has two spellings that differ in where they look:

| | `#include "x.h"` | `#include <x>` |
|---|---|---|
| Searches | the current file's folder first, then the system | system folders and the `-I` folders |
| Used for | your project's headers | libraries |

**Stop double inclusion.** Say `a.h` and `b.h` both include `point.h`, and `main.cpp` includes both `a.h` and `b.h`. Now `struct Point` appears twice in one translation unit and the compiler reports `redefinition of 'struct Point'`. So every header needs an **include guard**:

```cpp
#ifndef POINT_H                 // first time: POINT_H does not exist, so go on
#define POINT_H                 // mark it as included
struct Point { int x, y; };
#endif                          // next time: jump here, nothing is pasted
```

Writing `#pragma once` on the first line of the header has the same effect. It is shorter and cannot clash with another name. It is not in the standard, but every common compiler supports it.

### Under the hood

`g++ -E main.cpp` stops right after this step and prints the result. When you cannot tell what a macro turns into, this shows you directly.

You will see a 10 line file with `#include <iostream>` grow to tens of thousands of lines. With 500 `.cpp` files, the compiler rereads those lines 500 times. This is the biggest reason C++ builds are slow.

### Common mistakes

**`fatal error: calc.h: No such file or directory`.** The preprocessor cannot find the file. Fix the path, or add a folder with `-I`.

**Two headers that include each other.** `a.h` includes `b.h`, and `b.h` includes `a.h`. The include guard prevents an endless loop, but one of the two is read while the other is still empty, so you get "not declared". The fix: on one side, drop the `#include` and write a forward declaration `class A;` (explained in the next part).

**Naming a file like a system header.** Do not call your own header `math.h`, `string.h` or `time.h`. With `-I.` on the command line, the standard headers may pick up your file instead, and you get hundreds of errors in files you have never opened.

## 2. Compiling

### What it is

The compiler takes **one** translation unit, checks syntax and types, and generates machine code. The result is an **object file** (`main.o`, or `main.obj` on Windows). It already holds machine code, but it cannot run yet because functions from other files are missing.

While compiling `main.cpp`, the compiler does not open `calc.cpp`. So how does it know that `add(1, 2)` is correct? Through a **declaration**:

- A **declaration** is a promise: "there is a function called `add` that takes two `int`s and returns an `int`". That is enough to check a call.
- A **definition** is the real thing: a function body, or storage for a variable.

This is why headers exist. A header is a shared place for promises, so any file that needs them can paste them in.

### How to use it

```cpp run
#include <iostream>

int add(int a, int b);                  // declaration: a promise that it exists

int main() {
    std::cout << add(2, 3) << "\n";     // the promise is all the compiler needs
}

int add(int a, int b) {                 // definition: the promise is kept
    return a + b;
}
```
```output
5
```

Here the body is right below, but it could live in another file. The compiler finishes `main` without caring.

| | Declaration | Definition |
|---|---|---|
| Function | `int f(int);` | `int f(int x) { return x; }` |
| Global variable | `extern int n;` | `int n = 5;` |
| Class | `class A;` | `class A { ... };` |
| How many times | as often as you like | once (see the ODR part) |

**Forward declaring a class.** `class Foo;` only says "Foo is a class". That is enough to use `Foo*` and `Foo&`, because all pointers have the same size and the compiler does not need to know what is inside `Foo`. Creating an object, calling a member function or writing `sizeof(Foo)` needs the full definition. When a header only needs a pointer, forward declare instead of including, and builds get faster.

### Under the hood

An object file holds three things:

1. **Machine code** for the functions in the file.
2. A **symbol table**: the names this file has, and the names it still needs.
3. **Blanks to fill in** (relocations): at the call to `add`, the compiler does not know the address of `add`, so it leaves a blank with a note "put the address of `add` here".

This step is really two smaller ones: the compiler turns C++ into assembly (stop there with `g++ -S`), then the assembler turns assembly into machine code (`g++ -c`).

### Common mistakes

**`'add' was not declared in this scope`.** The compiler has not seen any promise about `add`. A missing `#include`, a typo, or the declaration is **below** the place that uses it (the compiler reads top to bottom).

**Putting a template body in a `.cpp` file.** A template is not a function but a mold that produces functions. The compiler must see the mold where it is used in order to produce one, so template bodies belong in headers. See [Templates](#/en/l/templates).

## 3. Linking and symbols

### What it is

The **linker** gathers object files into one program. Its main job is to connect **what is needed** to **what exists**. A **symbol** is the name of a function or variable as the linker sees it.

```diagram symbol-resolve
1. Each object file has two lists: what it **has** (T) and what it **needs** (U).
2. `main.o` needs `add` and `calc.o` has it. A match: the linker writes the address into the call.
3. Nobody has `sub`: `undefined reference to 'sub'`.
4. If two files both have `add`, the linker cannot choose: `multiple definition of 'add'`.
```

### How to use it

Split the two steps to see them clearly:

```text
g++ -c main.cpp              // compile, gives main.o
g++ -c calc.cpp              // compile, gives calc.o
g++ main.o calc.o -o app     // link
```

Splitting pays off: after a change in `calc.cpp` you only recompile that file and link again, without touching `main.cpp`. Tools such as CMake, Make and Ninja do exactly this: they check which files changed and recompile only those.

### Under the hood

`nm` prints the symbol table of an object file:

```text
$ nm main.o
                 U _Z3addii        // U: undefined, still missing
0000000000000000 T main            // T: defined here, in .text
```

When you hit a link error, `nm` tells you at once which file has a symbol and which one lacks it. Why `add` shows up as `_Z3addii` is covered in the Name mangling part.

### Common mistakes

**`undefined reference to 'add(int, int)'`.** A promise nobody kept. Look for the cause in this order:

1. `calc.cpp` is missing from the build command or from CMake.
2. The function is declared but its body was never written.
3. The signatures differ: the header says `add(int, int)` and the `.cpp` says `add(int, long)`. With member functions people often forget `Foo::` before the name.
4. A library is missing, for example no `-lcalc`.

**`multiple definition of 'add(int, int)'`.** There are two definitions. Usually a function body sits in a header without `inline`. The ODR part explains this in detail.

**Placing a static library before the file that needs it.** `g++ -lcalc main.o` may report missing symbols. The linker reads left to right: it meets `-lcalc` while nobody needs anything and skips it, and when it reaches `main.o` it is too late. Write `g++ main.o -lcalc`.

## 4. The ODR

### What it is

The **One Definition Rule**: every function and every variable has **exactly one** definition in the whole program. You may declare it as often as you like.

The reason is simple: with two different bodies for `add`, which one should the linker connect to?

But there are exceptions, because classes, templates and small functions usually live in headers, and headers are pasted into many `.cpp` files:

| What is defined | Within one `.cpp` file | In the whole program |
|---|---|---|
| Ordinary functions, global variables | once | once |
| Classes, `enum`s | once | many times, all **identical** |
| Templates, `inline` functions and variables | once | many times, all **identical** |

### How to use it

```cpp run
#include <iostream>

int counter();                          // declare
int counter();                          // declare again, no problem

// inline: fine even when the header is pasted into many files
inline int version() { return 3; }

int counter() {                         // define: only once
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

The rule that follows: **a header contains only** declarations, classes, templates and `inline` functions. Member functions whose bodies are written inside the class are `inline` automatically.

### Under the hood

For an `inline` function the compiler marks the symbol as **weak** (the letter `W` in `nm`). When the linker meets several weak copies with the same name, it keeps one and drops the rest. It does **not compare** them. So if the copies differ, nobody tells you.

### Common mistakes

**Believing an include guard prevents `multiple definition`.** An include guard only stops double pasting within **the same** `.cpp` file. Two different `.cpp` files that include the header each still get a copy, and the linker sees two. Add `inline`, or move the body to a `.cpp`.

**Two classes with the same name in two `.cpp` files.** This is the hardest bug in this lesson to find:

```cpp
// list.cpp
struct Node { int value; Node() : value(0) {} };

// tree.cpp
struct Node { int value; Node* left; Node() : value(0), left(nullptr) {} };
```

A constructor written inside the class is `inline`, so both files produce the symbol `Node::Node()`. The linker keeps one, say the one from `tree.cpp`. When `list.cpp` creates its 4 byte `Node`, it calls the constructor meant for a 16 byte `Node`, which overwrites the memory next to it. No compile error, no link error. To avoid this, put anything used in a single `.cpp` into an **anonymous namespace**, see [static, extern and linkage](#/en/l/static-linkage).

## 5. Name mangling

### What it is

C++ allows several functions called `add` as long as their parameters differ. But the linker compares only **names**, it knows nothing about types. Two symbols both called `add` would be chaos.

The solution: the compiler **encodes the parameter types into the name**. That is name mangling. With GCC and Clang:

| Declaration | Symbol | How to read it |
|---|---|---|
| `int add(int, int)` | `_Z3addii` | `_Z`, a name of `3` letters, `add`, two `i` for two `int`s |
| `double add(double, double)` | `_Z3adddd` | the last two `d`s are two `double`s |
| `extern "C" int add(int, int)` | `add` | not encoded |

### How to use it

`extern "C"` tells the compiler not to encode this name. You need it when C, Python, Rust or another program must find the function by its plain name.

```cpp run asm
#include <iostream>

int add(int a, int b) { return a + b; }                     // _Z3addii
double add(double a, double b) { return a + b; }            // _Z3adddd
extern "C" int c_add(int a, int b) { return a + b; }        // c_add

int main() {
    std::cout << add(1, 2) << " " << add(1.5, 2.0) << " " << c_add(3, 4) << "\n";
}
```
```output
3 3.5 7
```

Press "View assembly" to see the three names in real output. To turn a symbol back into something readable, use `c++filt _Z3addii`.

### Under the hood

The return type of an ordinary function is **not** part of the name. That is why two functions that differ only in return type cannot coexist: they would have the same symbol.

Each vendor encodes names its own way. GCC and Clang agree, MSVC is completely different. This is one reason a C++ library built with MSVC does not link with code built by GCC.

### Common mistakes

**Calling a C library without `extern "C"`.** The library has the symbol `foo`, but C++ looks for `_Z3fooi`, so you get `undefined reference to 'foo(int)'` even though the right library is linked. C headers usually take care of this themselves:

```cpp
#ifdef __cplusplus              // defined only by C++ compilers
extern "C" {
#endif
int foo(int);
#ifdef __cplusplus
}
#endif
```

**Overloading an `extern "C"` function.** Not possible, because both functions would have the same plain name.

## 6. Static and shared libraries

### What it is

A library is a package of object files that somebody already compiled. There are two ways to bring it into your program:

- **Static** (`.a`, `.lib` on Windows): the linker **copies** the parts you use into the executable.
- **Shared** (`.so`, `.dll` on Windows): the executable only records "I need `libcalc.so`". When it **runs**, the operating system finds that file and loads it.

```diagram static-shared-lib
1. **Static**: each program carries its own copy, both in the file and in RAM.
2. **Shared**: the executable is small. Two programs share one copy of the code in RAM.
3. When the library gets a fix, the shared version only needs a new `.so` file. The static version means relinking every program.
```

### How to use it

```text
ar rcs libcalc.a calc.o                     // make a static library
g++ -shared -fPIC calc.cpp -o libcalc.so    // make a shared library
g++ main.o -L. -lcalc -o app                // use it: -L says where, -lcalc means libcalc
```

`-lcalc` adds the prefix `lib` and the suffix `.so` or `.a` for you. If both exist, GCC prefers the shared one.

### Under the hood

At compile time nobody knows at which address `libcalc.so` will be loaded. So a call to `add` goes through a table of addresses (called the PLT and GOT). The system finds the real address and writes it into the table once, when the library is loaded or on the first call. After that each call is just a table read and a jump, which costs very little.

The **ABI** (application binary interface) is the machine level agreement between a program and a library: how many bytes a struct has, where each member sits, the order of virtual functions, the names of symbols. If you replace the `.so` and the ABI changed, the old program misbehaves without any compile error. For example the new library adds a member to a public struct: the old program still allocates 8 bytes, while the new library writes 12 bytes into it.

### When to use it

- **Static**: you want to ship a single executable and not worry about what the user's machine lacks.
- **Shared**: many programs use it, you want to patch the library without rebuilding, or you load plugins at run time.

### Common mistakes

**`error while loading shared libraries: libcalc.so: cannot open shared object file`.** It builds, then fails when run. The linker found the library thanks to `-L`, but at run time the system does not look there. Run `ldd app` to see what is missing. Fixes: install the library in a system folder, record the path in the executable with `-Wl,-rpath,...`, or set `LD_LIBRARY_PATH` while experimenting.

## 7. Putting it together

**Follow one function down the whole line.** A small project with three files:

```cpp
// calc.h
#pragma once
int add(int a, int b);                          // declaration only
// a small function in a header needs inline
inline int twice(int x) { return 2 * x; }

// calc.cpp
#include "calc.h"
int add(int a, int b) { return a + b; }         // the only definition

// main.cpp
#include "calc.h"
int main() { return add(1, twice(2)); }
```

1. **Preprocessing**: `calc.h` is pasted into both `.cpp` files. Each now has the promise about `add` and a copy of `twice`.
2. **Compiling** `main.cpp`: it sees the promise, so calling `add` is fine, and it notes "need `_Z3addii`". `twice` has a body, so the file has it, marked weak.
3. **Compiling** `calc.cpp`: it notes "have `_Z3addii`", and may also hold a weak copy of `twice`.
4. **Linking**: connect `_Z3addii` to `calc.o`, keep one copy of `twice`. Done.

**From the message to the step:**

| Message | Step | What to do |
|---|---|---|
| `foo.h: No such file` | preprocessing | fix the path, add `-I` |
| `'x' was not declared` | compiling | add the `#include`, fix the name |
| `undefined reference to 'f()'` | linking | add the `.cpp` or library, write the body, fix the signature |
| `multiple definition of 'f()'` | linking | add `inline`, or move the body to a `.cpp` |
| `cannot open shared object file` | run time | tell the system where the `.so` is |

**What goes where?**

| In a header | In a `.cpp` |
|---|---|
| function declarations, `extern` variables | function bodies, variable definitions |
| classes, `enum`s | helper functions and classes, in an anonymous namespace |
| templates, `inline` and `constexpr` functions | the `#include`s only the bodies need |

**Static or shared:**

| | Static | Shared |
|---|---|---|
| Size of the executable | large | small |
| Updating the library | relink | replace the `.so`, if the ABI is unchanged |
| RAM with many processes | one copy each | the code is shared |
| Deployment | one file, simple | must ship the right version |
| Calling a function | direct | one extra indirection |

**What if the project takes forever to build?** You now know where the time goes, so each remedy has a reason: fewer `#include`s in headers and more forward declarations (less text to reread), precompiled headers or C++20 modules (read it once), `ccache` (do not recompile what did not change), parallel builds, and fewer templates instantiated again in many files.

## 8. Interview questions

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

## 9. Before you walk into the interview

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
