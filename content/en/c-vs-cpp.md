# C versus C++
@hook Embedded projects, drivers and system libraries always mix C with C++. Interviewers ask about this to see whether you can read old C code and connect the two sides without breaking anything.

## Overview

C++ grew out of C and still compiles most C code. But "most" is not "all", and sometimes the same line even has a **different meaning** in the two languages.

The biggest difference is in the way of thinking:

- **C**: data is data and functions are functions. You remember to call the setup function, and you remember to clean up.
- **C++**: data comes with behaviour. Constructors and destructors run by themselves, so cleaning up does not depend on anyone's memory.

```map
Same line, two results :: What C accepts and C++ rejects, and the other way round.
Cleaning up on errors :: C uses goto cleanup, C++ uses RAII.
Object orientation in C :: structs, function pointers and a hand-written table of functions.
Connecting C and C++ :: extern "C", shared headers, and callbacks with a void*.
Wrapping a C library :: A small class owns the handle, so everything else is clean C++.
```

In this lesson, blocks marked `// C` are plain C and were compiled with GCC in C mode. Blocks with a **Run** button are C++.

## 1. Same line, two results

### What it is

These are the ones you meet most often when turning a `.c` file into a `.cpp` file:

| | C | C++ |
|---|---|---|
| `int* p = malloc(4);` | fine, `void*` converts | error, needs a cast |
| `sizeof('a')` | 4, because `'a'` is an `int` | 1, because `'a'` is a `char` |
| `void f();` | takes **any number of arguments** (up to C17) | takes no arguments |
| `const int N = 10;` at file scope | visible to other files | private to this file |
| `enum Color c = 1;` | fine | error |
| `struct P {...}; P a;` | error, write `struct P a;` | fine |
| reading another member of a `union` | allowed | UB |

### How to use it

```cpp run
#include <cstdio>
#include <cstdlib>

struct Point { int x, y; };
enum Color { RED, GREEN };

int main() {
    // C++ wants it spelled out
    int* p = static_cast<int*>(std::malloc(4 * sizeof(int)));
    Point a{1, 2};  // no need for the word struct
    Color c = static_cast<Color>(1);
    std::printf("%zu %zu %d %d\n", sizeof('a'), sizeof(1 < 2), a.y, c == GREEN);
    std::free(p);
}
```
```output
1 1 2 1
```

Run those two `sizeof` expressions with a C compiler and both print 4: in C the result of `1 < 2` is an `int` as well.

A few things exist **only in C** (GCC accepts them in C++ as extensions, but do not rely on that):

```cpp
// C
// promises that the two areas do not overlap
void add(int n, int* restrict out, const int* restrict in);

int n = 3;
int scratch[n];                          // VLA: a stack array sized at run time

// flexible array member: the tail is as long as you allocate
struct Packet { size_t len; char data[]; };
struct Packet* p = malloc(sizeof *p + 100);
```

### Under the hood

Why is C++ stricter about `void*`? In C, going through `void*` is daily work because there are no templates. C++ has `new` and templates to avoid it, so every conversion from `void*` back to a real type is suspicious, and the language makes you write it down.

A file-scope `const` is private to its file (internal linkage) so that constants can live in headers without duplicate definitions: see [static, extern and linkage](#/en/l/static-linkage).

### Common mistakes

**Saying "C++ is a superset of C".** It is not, as the table shows. "Almost compatible" is accurate.

**Using a VLA in C++.** `int a[n];` with a variable `n` is not standard C++. A large value also overflows the stack without a warning. Use `std::vector`.

## 2. Cleaning up on errors

### What it is

A function opens a file, asks for memory, then does the work. Every step can fail, and each failure has to give back exactly what was taken before it.

- C has no destructors, so the standard way is a **`goto` to a cleanup block at the end of the function**. The Linux kernel is full of it.
- C++ leaves it to destructors (**RAII**), whether the function leaves by `return` or by an exception.

### How to use it

```cpp
// C
int load(const char* path) {
    int rc = -1;
    char* buf = NULL;
    FILE* f = fopen(path, "r");
    if (!f) return -1;

    buf = malloc(64);
    if (!buf) goto close_file;  // no buf yet, so only close the file
    if (!fgets(buf, 64, f)) goto free_buf;
    rc = 0;                                     // reaching here means success

free_buf:                                       // clean up in reverse order
    free(buf);
close_file:
    fclose(f);
    return rc;
}
```

The same job in C++, without a single label:

```cpp run good
#include <cstdio>
#include <iostream>
#include <memory>
#include <vector>

struct Close { void operator()(std::FILE* f) const { std::fclose(f); } };
using FilePtr = std::unique_ptr<std::FILE, Close>;

bool load(const char* path) {
    FilePtr f(std::fopen(path, "r"));
    if (!f) return false;
    std::vector<char> buf(64);  // given back when the function ends
    return std::fgets(buf.data(), 64, f.get()) != nullptr;
}                                               // buf, then f, on every path

int main() {
    std::cout << load("/no/such/file") << "\n";
}
```
```output
0
```

### When to use it

When you read C and see `goto out;`, it is usually **careful** code, not bad code. Worry only when a `goto` jumps upwards or into the middle of a block.

### Common mistakes

**Adding an early `return` to such a C function.** It skips the cleanup block and leaks. This is the most common bug when editing old C code.

**Bringing `goto` into C++.** The C++ compiler refuses to jump over the declaration of an object with a constructor.

## 3. Object orientation in C

### What it is

C has no classes, but the ideas can be written by hand, and many large projects do so (Linux drivers, GTK, SQLite):

| C++ | C |
|---|---|
| member function | a function whose first parameter points to the struct |
| `private` | declare only `struct Db;` in the header, keep the definition in the `.c` file |
| inheritance | put the base struct as the **first member** |
| virtual functions | a table of function pointers |

```diagram c-object
1. In C: the struct holds a pointer `ops` to a table of function pointers, which you assign yourself.
2. The call `s->ops->area(s)`: read `ops`, read the `area` slot, jump to the function. You pass `s` yourself.
3. In C++ the compiler does the very same thing. `ops` is called the `vptr`, the table is the `vtable`, and `this` is passed for you.
```

### How to use it

```cpp
// C
typedef struct Shape Shape;
typedef struct {                                 // a hand-written virtual table
    double      (*area)(const Shape*);
    const char* (*name)(void);
} ShapeOps;

struct Shape { const ShapeOps* ops; };           // plays the role of the vptr
typedef struct { Shape base; double w, h; } Rect;  // the base is the first member

static double rect_area(const Shape* s) {
    const Rect* r = (const Rect*)s;              // valid because base comes first
    return r->w * r->h;
}
static const char* rect_name(void) { return "rect"; }
static const ShapeOps rect_ops = { rect_area, rect_name };

void rect_init(Rect* r, double w, double h) { r->base.ops = &rect_ops; r->w = w; r->h = h; }

// Shape* s = &r.base;  s->ops->area(s);
```

### Under the hood

Everything the C++ compiler would do for you is manual here: setting `ops`, passing `s`, casting back to `Rect`. Forget `rect_init` and you call through a garbage pointer. In return everything is visible, and you can swap the `ops` table at run time.

### When to use it

Being able to describe this is a great answer to "what is a vtable": it shows you understand the mechanism, not just the keyword.

### Common mistakes

**Putting the base in the middle.** With `typedef struct { double w; Shape base; } Rect;`, casting a `Shape*` to a `Rect*` gives the wrong address. Linux uses the `container_of` macro to subtract the offset correctly.

## 4. Connecting C and C++

### What it is

The C++ compiler renames functions: `int add(int, int)` becomes `_Z3addii`, so that overloads can be told apart (**name mangling**). A C compiler keeps the plain `add`. The two sides cannot find each other and the linker says `undefined reference`.

`extern "C"` tells the C++ compiler: "give this function a C-style name". It does **not** turn the body into C: you can still use classes and templates inside.

### How to use it

A header usable from both languages always looks like this:

```cpp
#ifndef SENSOR_H
#define SENSOR_H

#ifdef __cplusplus          // only a C++ compiler defines this macro
extern "C" {
#endif

typedef struct Sensor Sensor;  // an opaque type: used only through a pointer
Sensor* sensor_open(int id);
int     sensor_read(Sensor* s, int* out);        // 0 means success
void    sensor_close(Sensor* s);

#ifdef __cplusplus
}
#endif
#endif
```

**Callbacks** in C libraries always come in two parts: a function pointer and a `void*` to carry your own data. A lambda **without captures** converts to a function pointer, and the data travels through the `void*`:

```cpp run
#include <iostream>

extern "C" {
typedef void (*on_item)(int value, void* user);
// stands in for a C library function
void for_each_item(const int* a, int n, on_item cb, void* user) {
    for (int i = 0; i < n; ++i) cb(a[i], user);
}
}

struct Stats { int sum = 0, count = 0; };

int main() {
    int a[] = {4, 5, 6};
    Stats s;
    for_each_item(a, 3, [](int v, void* user) {
        auto* st = static_cast<Stats*>(user);  // back to the type we passed in
        st->sum += v;
        ++st->count;
    }, &s);
    std::cout << s.sum << " " << s.count << "\n";
}
```
```output
15 3
```

To call a member function, pass `this` as the `void*` and call `static_cast<MyClass*>(user)->onItem(v)` inside the lambda.

### Under the hood

Two things must not cross the border:

- **Overloading**: there is only one C-style name, so two `extern "C"` functions cannot share it.
- **Exceptions**: C code does not know how to unwind. An exception flying through a C function usually ends in `std::terminate`, or skips all of its cleanup.

### Common mistakes

**Throwing from a callback that C code calls.** Wrap the whole body in `try { ... } catch (...) { }`, store the error in your object, and rethrow after the C function has returned.

**Passing `std::string` or `std::vector` through an `extern "C"` function.** The other side has no idea what they are. Use a pointer plus a size, or a struct of basic types.

## 5. Wrapping a C library

### What it is

C libraries tend to have three kinds of functions: `open`, use, `close`. The user has to remember `close`. In a C++ project, the first thing to do is to wrap them in **one class** and use only that class everywhere else.

That class does three things: it owns the handle, closes it in the destructor, and turns error codes into exceptions or `std::optional`.

### How to use it

```cpp run good
#include <iostream>
#include <memory>
#include <optional>
#include <stdexcept>
#include <utility>

// Stands in for a C library
struct Sensor { int id; };
Sensor* sensor_open(int id) { return id < 0 ? nullptr : new Sensor{id}; }
int sensor_read(Sensor* s, int* out) { if (s->id == 0) return -1; *out = s->id * 10; return 0; }
void sensor_close(Sensor* s) { std::cout << "close " << s->id << "\n"; delete s; }

class SensorHandle {
    struct Closer { void operator()(Sensor* s) const { sensor_close(s); } };
    std::unique_ptr<Sensor, Closer> h;  // closes itself, no copies, movable
public:
    explicit SensorHandle(int id) : h(sensor_open(id)) {
        if (!h) throw std::runtime_error("cannot open sensor");
    }
    std::optional<int> read() {  // no value means the read failed
        int v;
        if (sensor_read(h.get(), &v) != 0) return std::nullopt;
        return v;
    }
};

int main() {
    SensorHandle a(4), b(0);
    std::cout << a.read().value_or(-1) << " " << b.read().value_or(-1) << "\n";
    try { SensorHandle bad(-1); } catch (const std::exception& e) { std::cout << e.what() << "\n"; }
    SensorHandle c = std::move(a);  // ownership moves, still closed only once
}
```
```output
40 -1
cannot open sensor
close 4
close 0
```

Notice there is no hand-written destructor or move: `unique_ptr` with a **custom deleter** does it all. That is the rule of zero.

### When to use it

For every handle: `FILE*`, sockets, POSIX mutexes, pointers from SQLite or OpenSSL. When the handle is an integer (like a file descriptor), `unique_ptr` does not fit and you write a small class with move and a destructor.

### Common mistakes

**Exposing the handle with `get()` so that someone calls `sensor_close` on it.** It gets closed twice. Lend it only when you must, and say that it is a loan.

## 6. Putting it together

**Side by side:**

| Job | C | C++ |
|---|---|---|
| Get memory | `malloc`, `free` | `std::vector`, `std::make_unique` |
| Strings | `char*`, `strcpy`, `strlen` | `std::string`, `std::string_view` |
| Clean up | `goto cleanup` | destructor (RAII) |
| Report errors | return codes, `errno` | exception, `std::optional`, `std::expected` |
| Code for many types | `void*`, macro | template |
| Swap behaviour at run time | function pointers | virtual functions, `std::function` |
| Avoid name clashes | a prefix like `sensor_` | `namespace` |

**When is C still the right choice?** Bootloaders and tiny chips without a good C++ compiler; libraries that Python, Rust or Go must call (they all understand a C interface); projects already written in C. Otherwise C++ gives the same speed with fewer cleanup bugs.

**The common doubt: "C++ is slower than C".** The same algorithm compiles to nearly the same machine code. Sometimes C++ is even faster, because the compiler can inline the comparison into `std::sort`, while `qsort` must call through a function pointer:

```cpp run
#include <algorithm>
#include <cstdlib>
#include <iostream>
#include <vector>

int calls = 0;
// C style: takes void*, called through a pointer
int compare(const void* a, const void* b) {
    ++calls;
    int x = *static_cast<const int*>(a), y = *static_cast<const int*>(b);
    return (x > y) - (x < y);  // not x - y, which can overflow
}

int main() {
    std::vector<int> a{5, 2, 9, 1}, b = a;
    std::qsort(a.data(), a.size(), sizeof(int), compare);
    std::sort(b.begin(), b.end());                 // the comparison is inlined
    std::cout << (a == b) << " " << (calls > 0) << " " << b.front() << b.back() << "\n";
}
```
```output
1 1 19
```

## 7. Interview questions

### [cc-diff] [fresher] How do C and C++ differ?
@short
C is procedural: data and functions are separate and you clean up yourself. C++ adds classes, templates, exceptions and a large standard library. To me the most important difference is RAII: destructors run by themselves, so cleanup is rarely forgotten. C++ also checks types more strictly, for example it does not convert void* to other pointers silently. They are nearly compatible, but C++ is not a superset of C.
@detail
Examples where the same line differs: `sizeof('a')` is 4 in C and 1 in C++; `void f();` in C (up to C17) means "nothing said about the parameters".
@follow Is C++ slower than C? :: No, for the same code. What can cost extra are virtual functions, RTTI, thrown exceptions and hidden allocations, and you pay for them only if you use them.
@trap Answering only "C++ is object oriented and C is not".
@key
- class, template, exception, STL
- RAII instead of manual cleanup
- stricter type checks
- not a superset

### [cc-struct] [fresher] How does a struct in C differ from one in C++?
@short
In C a struct holds only data, and you write struct Point a or use a typedef. In C++ a struct is simply a class whose default access is public: it can have member functions, constructors and inheritance. A struct made only of basic data has the same memory layout on both sides, so it can be passed back and forth.
@detail
The condition for sharing with C is **standard layout**: no virtual functions, all data members with the same access, no data spread over several levels of inheritance. Check it with `static_assert(std::is_standard_layout_v<T>)`.
@follow How big is an empty struct? :: In C++ it is 1 byte, so that two objects have different addresses. Standard C does not allow empty structs; GCC does, with size 0.
@trap Saying a C++ struct cannot have constructors or inheritance.
@key
- C: data only
- C++: a class with public by default
- standard layout can be shared

### [cc-malloc-cast] [junior] Why does int* p = malloc(4) compile in C but not in C++?
@short
malloc returns void*. C converts void* to any data pointer silently; C++ does not, because the conversion may be wrong, so it must be written as a static_cast. In C++ I would not use malloc for objects with constructors anyway, since malloc only gets memory and creates no object. I use vector or make_unique.
@detail
Conversely, in C you should **not** cast the result of `malloc`: with older standards the cast hid the warning about a missing `#include <stdlib.h>`.
@follow Can memory from malloc be released with delete? :: No, that is UB. malloc pairs with free, new with delete, new[] with delete[].
@trap Just saying "because C++ is stricter" without mentioning void*.
@key
- malloc returns void*
- C++ requires an explicit cast
- malloc calls no constructor

### [cc-extern] [junior] What is extern "C" for?
@short
The C++ compiler changes function names to support overloading, while C keeps them as written. extern "C" tells the C++ compiler to use the C-style name so the two sides can be linked. I use it to call C libraries, or to export C++ functions to C, Python or other programs. In a shared header it goes inside ifdef __cplusplus, because a C compiler does not understand the syntax.
@detail
`nm file.o` shows the real names: C++ functions look like `_Z3addii`, and `c++filt` translates them back.
@follow Can you use std::vector inside an extern "C" function? :: Inside the body, yes, because extern "C" only affects the name. Parameters and return types must be things C understands.
@trap Saying the code inside is compiled as C.
@key
- name mangling
- lets C and C++ link
- ifdef __cplusplus
- no overloading

### [cc-oop] [middle] How do you get polymorphism in C?
@short
I use a struct of function pointers, which is a vtable. Each kind of object has its own table, and every object holds a pointer to the table of its kind. A call reads the table and calls through the pointer, passing the object as the first argument. The base struct is the first member so that pointers can be cast back and forth. This is exactly how file_operations works in the Linux kernel.
@detail
To hide data, the header contains only `struct Db;` and functions taking a `struct Db*`. Users do not know what is inside, so they cannot touch it, and changing it does not force them to recompile.
@follow How does it compare with a C++ vtable? :: More freedom, since the table can be swapped at run time. But it is all manual: forget to set the table and you call a garbage pointer, and no destructor runs by itself.
@trap Saying "polymorphism is impossible in C".
@key
- a struct of function pointers
- each object points to its table
- the base struct is the first member
- Linux file_operations

### [cc-callback] [middle] A C library takes a function pointer as a callback. How do you make it call your member function?
@short
A member function needs a this pointer, so it cannot become a plain function pointer. I write a captureless lambda or a static function and pass this through the void* parameter the C library provides. Inside, I static_cast the void* back to the class and call the member function. I also wrap it in try and catch, because exceptions must not fly through C code.
@detail
If the library has **no** `void*` parameter, the object has to live in a `static` or `thread_local` variable. That serves only one object at a time, a limit worth stating.
@follow Why does a capturing lambda not work? :: Because it carries data, and a function pointer is just a code address with no room for it.
@trap Casting a pointer to member function to a plain function pointer.
@key
- captureless lambda or static function
- this travels through void*
- no exceptions through C code

### [cc-exception] [senior] Your C++ code is called from C. How do you handle exceptions?
@short
No exception may leave the boundary. Every extern "C" function wraps its whole body in try, catches specific types first and then everything, and turns them into error codes. I mark it noexcept so that anything I missed stops the program at once instead of continuing in a broken state. Detailed messages go into a thread_local variable with an accessor function, like dlerror.
@detail
Write one helper to avoid repeating the `try/catch`: `template <class F> int guard(F f) noexcept { try { f(); return 0; } catch (const std::bad_alloc&) { return ERR_MEMORY; } catch (...) { return ERR_UNKNOWN; } }`.
@follow Who frees memory handed to the C side? :: My library must provide a function for it, such as lib_free. The two sides may use different heaps, so they must not call free on it.
@trap Saying "just compile the C code with -fexceptions". That lets unwinding pass through, but the C code still skips its own cleanup.
@key
- try and catch in every boundary function
- convert to error codes, noexcept
- messages through thread_local
- whoever allocates also frees

### [cc-embedded] [senior] A new firmware project: C or C++? And if C++, what do you restrict?
@short
I choose C++ if the chip has a good compiler and the team knows the language, because RAII, strong types, constexpr and templates catch errors at compile time at no run-time cost. I turn off exceptions and RTTI, allocate nothing dynamically after start-up, use std::array and static storage, and avoid iostream because it pulls in a lot of code. The parts close to the hardware and the RTOS keep a C interface.
@detail
Common flags: `-fno-exceptions -fno-rtti -fno-threadsafe-statics -Os`. Track what takes space with the `.map` file or `nm --size-sort`.
@follow Why no dynamic allocation? :: malloc has no predictable timing, the heap fragments over days of uptime, and when memory runs out there is nobody to tell.
@trap Saying "embedded means C because C++ is heavy".
@key
- RAII, constexpr, strong types
- exceptions and RTTI off
- no allocation after start-up
- a C interface at the edges

## 8. Before you walk into the interview

**Five things to remember**

1. C++ is nearly compatible with C, not a superset.
2. `void*` converts silently in C; C++ needs a `static_cast`.
3. `extern "C"` changes only the function's linker name.
4. C callbacks: a captureless lambda plus a `void*` carrying `this`.
5. Never let an exception fly through C code.

**Useful phrases**

| Term | How to use it |
|---|---|
| name mangling | extern "C" turns off name mangling for that function. |
| opaque pointer | The header only exposes an opaque pointer. |
| callback | The C API takes a callback and a void pointer for user data. |
| backward compatible | C++ is mostly backward compatible with C. |
| wrapper | I wrote a thin RAII wrapper around the C library. |

**Further reading:** [Language linkage](https://en.cppreference.com/w/cpp/language/language_linkage) · [Mixing C and C++ (ISO C++ FAQ)](https://isocpp.org/wiki/faq/mixing-c-and-cpp) · [struct in C and flexible array members](https://en.cppreference.com/w/c/language/struct)
