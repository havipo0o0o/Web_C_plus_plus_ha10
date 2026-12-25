# static, extern and linkage
@hook The keyword `static` means three different things depending on where you put it. Being able to say "which meaning, and where" sets you apart from people who only remember "static means shared".

## Overview

`static` confuses people because it seems to have three unrelated meanings. The way out is to set `static` aside and ask two questions about **any variable**:

1. **How long does it live?** From when its storage exists until the storage is taken back. This is called *storage duration*.
2. **Who can see its name?** Only this block, the whole file, or the whole program. This is called *linkage*.

The two questions are **independent**. A variable can live for a very long time while almost nobody can see its name. Once you have the two questions, `static`, `extern` and `inline` are just switches that change the answers.

```map
Storage duration :: From when until when a variable lives.
Linkage :: Which files can see this name.
static inside a function :: A local name that lives until the program ends.
static outside functions and the anonymous namespace :: Hides a name inside one file.
extern and inline :: Several files share one variable.
static inside a class :: Belongs to the class, not to any object.
```

## 1. Storage duration

### What it is

The **lifetime** of the storage that holds a variable. C++ has four kinds:

| Kind | Lives from | Until | Example |
|---|---|---|---|
| automatic | entering the block `{` | leaving the block `}` | local variables, parameters |
| static | the start of the program | the end of the program | global variables, `static` variables |
| dynamic | `new` | `delete` | objects on the heap |
| thread | the start of the thread | the end of the thread | `thread_local` variables |

```diagram lifetime-bars
1. The program runs from left to right. A **global variable** exists from before `main` starts until after `main` ends.
2. A **local variable** lives only inside its block. Calling the function again creates a new one.
3. A **static variable in a function** is initialized on the first call, then lives until the program ends.
4. An **object on the heap** lives from `new` to `delete`, regardless of any block.
```

### How to use it

```cpp run
#include <iostream>

struct Tracer {
    const char* name;
    explicit Tracer(const char* n) : name(n) { std::cout << "+" << name << " "; }
    ~Tracer() { std::cout << "-" << name << " "; }
};

Tracer global("global");                // static: created before main

void f() {
    Tracer local("local");              // automatic: a new object per call
    static Tracer kept("kept");         // static: created on the first call only
}

int main() {
    std::cout << "main ";
    f();
    f();
    std::cout << "end ";
}
```
```output
+global main +local +kept -local +local -local end -kept -global
```

Read the output from left to right:

- `+global` appears **before** the word `main`.
- `local` is created and destroyed twice, once per call to `f`.
- `kept` is created once, and is destroyed only after `main` ends.
- Static objects are destroyed in the **reverse** order of creation: `kept` first, then `global`.

### Under the hood

Each kind has its own memory area: automatic on the stack or in registers, static in `.data` or `.bss`, dynamic on the heap. `.data` and `.bss` are reserved when the program is loaded, so a static variable needs no allocation work. See [Program memory layout](#/en/l/memory-layout).

A static variable of a number type without an initial value is **0**. A local one contains **garbage**.

### Common mistakes

**Keeping the address of an automatic variable after its block ends.** The storage has been taken back and the pointer dangles. This is the classic "returning the address of a local variable".

**Using a static object while the program is exiting.** `global` and `kept` are destroyed after `main`. If the destructor of one uses another that is already gone, that is UB.

## 2. Linkage

### What it is

**How far a name reaches** when files are linked together. There are three levels:

- **No linkage**: the name works only in its block. Local variables and parameters are like this.
- **Internal linkage**: the whole `.cpp` file can use it, other files cannot see it.
- **External linkage**: the whole program can use it. Two files that say the same name mean the same thing.

### How to use it

```cpp run
#include <iostream>

int total = 5;                  // external: other files can use it
static int secret = 7;          // internal: only this file sees it
const int LIMIT = 10;           // a const outside a function is internal by default

int main() {
    int local = 1;              // no linkage: gone after this block
    std::cout << total + secret + LIMIT + local << "\n";
}
```
```output
23
```

`total`, `secret` and `LIMIT` all **live** equally long: the whole program. They only differ in **who sees the name**. This is what it means that the two questions are independent.

### Under the hood

A name with external linkage goes into the object file's symbol table in a form that other files may connect to. A name with internal linkage is only a local note, and the linker never compares it with other files, so two files can both have a `secret` without a clash. A local variable has no symbol at all. See [Compiling and linking](#/en/l/build-link).

### Common mistakes

**Confusing linkage with access control.** `private` is a rule inside a class, checked by the compiler. Linkage is about the linker and separate files. The two are unrelated.

**Two files that both have a global variable `total`.** Both are external, so the linker reports `multiple definition`. If each file needs its own variable, give it internal linkage. If they should share one, use `extern`.

## 3. static inside a function

### What it is

A `static` variable declared inside a function has a **local name** but **lives until the program ends**. The next call finds the value left by the previous one.

### How to use it

```cpp run asm
#include <iostream>

int load() {
    std::cout << "load\n";
    return 100;
}

int nextId() {
    static int id = load();     // this line runs on the first call only
    return ++id;                // this line runs every time
}

int main() {
    std::cout << "main\n";
    nextId();
    std::cout << nextId() << "\n";
}
```
```output
main
load
102
```

Note the order: `main` is printed before `load`. So the variable is **not** initialized when the program starts, but at the moment the function first reaches that line.

### Under the hood

The variable lives in `.data` or `.bss`, not on the stack. Next to it the compiler places a **guard flag**. Each time the function reaches the declaration:

1. It reads the flag. If the variable is already initialized, it moves on, at the cost of about one comparison.
2. If not, it takes a **lock**, initializes, sets the flag and unlocks.

Thanks to the lock, since C++11 the initialization is **safe when several threads** call the function: one does the work and the others wait. If the initial value is a constant, as in `static int n = 0;`, no flag is needed and the value is already in `.data` or `.bss`.

### When to use it

- A result computed once and used forever, such as a lookup table.
- An object the program needs only one of, created on demand. This is the shortest way to write a [Singleton](#/en/l/singleton-factory).

### Common mistakes

**Believing that using the variable is thread safe too.** Only the **initialization** is protected. The line `++id` above is a data race when two threads call it. You need `std::atomic<int>` or a mutex.

**Returning a pointer to a static buffer.** The next call overwrites the previous result. Some old C functions such as `ctime` and `strtok` have exactly this problem:

```cpp bad
char* a = std::ctime(&t1);
char* b = std::ctime(&t2);      // a and b point to the same buffer, so a changes too
```

**Functions that are hard to test.** When a function remembers state, its result depends on earlier calls. If you can, turn the state into a parameter or a class member.

## 4. static outside functions and the anonymous namespace

### What it is

Putting `static` in front of a variable or function **outside every function** changes the answer to the second question: the name gets **internal linkage** and only this file sees it. It does not change the lifetime, because such a variable already lives for the whole program.

An **anonymous namespace** (a namespace without a name) does the same job and is what modern C++ recommends.

### How to use it

```cpp run
#include <iostream>

namespace {                             // everything inside is visible in this file only
    int hits = 0;
    struct Entry { int id; };           // static cannot do this for a class
    void touch(Entry& e) { e.id += 10; ++hits; }
}

int main() {
    Entry e{1};
    touch(e);                           // use it normally, no prefix
    std::cout << e.id << " " << hits << "\n";
}
```
```output
11 1
```

### Under the hood

The compiler gives the unnamed namespace an internal name that is unique to each file, and opens it automatically in that file. Other files cannot guess the name, so they can neither call into it nor clash with it.

There is a speed benefit too: knowing that nobody outside can call the function, the compiler may inline it at the call site and drop the original.

### When to use it

For every helper function, helper class and constant used in a single `.cpp` file. Treat it as the default: hide whatever you can.

### Common mistakes

**`static int counter;` in a header.** Every `.cpp` that includes the header gets **its own variable**. One file increments it, another never sees the change, and no error is reported. To share one variable, read the next part.

**An anonymous namespace in a header.** The same mistake: one copy per file, a larger program, and an easy way to violate the ODR.

## 5. extern and inline

### What it is

Two ways to let **several files share one variable**:

- `extern int n;` is a **declaration**: "there is a variable `n` in another file". It creates no storage. Exactly one file must contain the definition `int n = 5;`.
- `inline int n = 5;` (C++17) is a **definition** that may live in a header. Many files have it and the linker keeps one.

```diagram linkage-files
1. An ordinary global variable has **external linkage**.
2. `extern` says "it exists in another file". `b.cpp` creates no new storage.
3. A `static` global: each file has its own variable, even with the same name.
4. An `inline` variable (C++17) in a header: every file shares one variable.
```

### How to use it

```cpp
// The older way: declaration and definition apart
// config.h
extern int verbosity;               // only a promise
// config.cpp
int verbosity = 1;                  // the real storage lives here

// Since C++17: everything in the header
// config.h
inline int verbosity = 1;
inline constexpr int MAX_USERS = 100;   // shared constants are written this way too
```

`extern` also appears in `extern "C"`, but that is a different matter: it turns off name mangling.

### Under the hood

With `extern`, the compiler writes "need `verbosity`" into the object file and the linker connects it to the file with the definition. With `inline`, each object file has a copy marked weak and the linker keeps exactly one. The end result is the same: one piece of storage.

### When to use it

- Shared constants: `inline constexpr` in a header.
- Shared variables that can change: avoid them. When anybody can modify it, you cannot tell who did, testing is hard, and several threads touching it is a data race. Pass it as a parameter or wrap it in a class.

### Common mistakes

**Writing `extern int n = 5;` in a header.** With an initial value it becomes a definition, and `multiple definition` is back.

**Relying on the initialization order between files.** Within **one** file, globals are initialized top to bottom. Between **files**, no order is promised. If `b.cpp` uses the `logger` of `a.cpp` while initializing, one day `logger` will not exist yet. The bug is famous enough to have a name: the *static initialization order fiasco*. The cure is to turn the global into a static variable in a function (part 3), because it is created exactly when somebody asks for it:

```cpp
Logger& logger() {
    static Logger instance;         // created on the first call, never too late
    return instance;
}
```

## 6. static inside a class

### What it is

A `static` member belongs to the **class**, not to any object. With a thousand objects there is still only one variable. A `static` member function can be called without an object, so it has **no `this`**.

### How to use it

```cpp run
#include <iostream>

class Session {
public:
    Session() { ++alive; }
    Session(const Session&) { ++alive; }        // a copy counts too
    ~Session() { --alive; }
    static int count() { return alive; }        // call Session::count(), there is no this
private:
    inline static int alive = 0;                // C++17: defined right here
};

int main() {
    Session a;
    {
        Session b = a;
        std::cout << Session::count() << " ";   // a and b
    }
    std::cout << Session::count() << " " << sizeof(Session) << "\n";
}
```
```output
2 1 1
```

`sizeof(Session)` is 1, the size of an empty class. The variable `alive` is not inside the object.

Before C++17 you had to write it in two places: `static int alive;` in the class (declaration) and `int Session::alive = 0;` in exactly one `.cpp` file (definition).

### Under the hood

A static data member is really a global variable whose name lives inside the class: the same `.data` or `.bss`, the same lifetime. A static member function is an ordinary function that happens to have access to the `private` part.

| | Static member function | Free function | Member function |
|---|---|---|---|
| Has `this` | no | no | yes |
| Can access `private` | yes | no | yes |
| Can be `virtual` or `const` | no | no | yes |

### When to use it

- Constants that belong to the class: `static constexpr int MAX = 10;`.
- Functions with a clear name that create objects: `Color::fromHex("#fff")`.
- Callbacks handed to a C library, because they have the type of an ordinary function.

### Common mistakes

**`undefined reference to 'Session::alive'`.** It is declared in the class but the definition in the `.cpp` is missing. Adding `inline` fixes it.

**Using an ordinary member in a static function.** Without `this` there is no way to tell which object's `x` you mean, so it does not compile. Pass the object as a parameter.

## 7. Putting it together

The three meanings of `static` are now just a small table:

| `static` placed | What it changes | Result |
|---|---|---|
| inside a function | the **lifetime** | lives for the whole program, the name stays local |
| outside functions | the **linkage** | only this file sees it, the lifetime is unchanged |
| inside a class | the **owner** | belongs to the class, no `this` |

**The two questions in one table:**

| Variable | Lives | Who sees the name | Default value (number types) |
|---|---|---|---|
| local | until the block ends | the block | garbage |
| `static` in a function | the whole program | the function | 0 |
| global | the whole program | every file | 0 |
| `static` global, anonymous namespace | the whole program | one file | 0 |

**One copy per file or one for the whole program?**

| | `static`, anonymous namespace | `extern` | `inline` |
|---|---|---|---|
| Linkage | internal | external | external |
| Number of copies | one per file | one, in the defining file | one |
| In a header | not a good idea | fine, it is only a declaration | fine |

**All together in one file.** A small logger that uses almost everything from this lesson:

```cpp run
#include <iostream>
#include <string>

inline constexpr int LEVEL = 1;                     // a constant shared between files

namespace {                                         // private to this file
    std::string prefix(int n) { return "[" + std::to_string(n) + "] "; }
}

class Logger {
public:
    static Logger& get() {                          // static member: no object needed
        static Logger instance;                     // static local: created once, on demand
        return instance;
    }
    void log(int level, const std::string& s) {
        if (level >= LEVEL) std::cout << prefix(++lines) << s << "\n";
    }
private:
    Logger() = default;
    int lines = 0;                                  // ordinary member: one per object
};

int main() {
    Logger::get().log(1, "start");
    Logger::get().log(0, "detail");                 // too low, skipped
    Logger::get().log(2, "stop");
}
```
```output
[1] start
[2] stop
```

**How to choose?**

1. If a local variable is enough, use a local variable.
2. Only one file needs it: anonymous namespace.
3. A constant for many files: `inline constexpr` in a header.
4. A single object for the whole program: a static variable in a function.
5. A global variable that can change: the last resort, after you have tried passing a parameter.

## 8. Interview questions

### [sl-meanings] [fresher] What does the keyword static mean?
@short
It has three meanings depending on the place. Inside a function, the variable lives for the whole program, keeps its value between calls and is initialized once. Outside functions, the variable or function is visible only in that cpp file. Inside a class, the member belongs to the class, is shared by all objects and can be used without an object.
@detail
The first two also exist in C. The third is C++ only.
@follow Where in memory does a local static live? :: In data if its initial value is non-zero, in bss if it is zero. Not on the stack.
@trap Giving only one meaning.
@key
- in a function: long life
- outside: internal linkage
- in a class: belongs to the class

### [sl-extern] [fresher] What is extern for?
@short
extern declares a variable that is defined in another file, without creating new storage. I put extern int x in the header and int x = 5 in exactly one cpp file. If no file defines it, the linker reports an undefined reference. Functions are extern by default.
@detail
`extern int x = 5;` is already a definition, because it has an initializer. In a header it causes a multiple definition error.
@follow Is there a shorter way in C++17? :: Yes, inline int x = 5 in the header: declaration and definition in one place, and the linker keeps one copy.
@trap Confusing extern with extern "C".
@key
- a declaration, no storage
- defined in exactly one .cpp
- inline variables since C++17

### [sl-static-member] [junior] What is special about a static member function?
@short
It has no this pointer, so you can call it through the class name without an object, and it can directly access only static members. It cannot be virtual or const. A pointer to it is an ordinary function pointer, so it is often used as a callback for C libraries or as a factory function.
@detail
It can still access the private parts of the class through an object passed to it.
@follow Where do you initialize a static data member? :: Before C++17, once outside the class in a cpp file. Since C++17, write inline static right in the class. The same goes for constexpr constants.
@trap Saying a static member makes objects larger.
@key
- no this
- not virtual or const
- ordinary function pointer
- factory, callback

### [sl-local-thread] [junior] Is a local static safe when several threads call the function?
@short
Initialization is safe since C++11: one thread initializes while the others wait. But reading and modifying it afterwards has no protection, so you still need a mutex or an atomic. This is what the Meyers singleton is built on.
@detail
The cost is reading a guard flag on every call. If the initial value is a constant, there is no guard.
@follow What if the initialization throws? :: The variable counts as not initialized, and the next call tries again.
@trap Saying "static is thread-safe" without separating initialization from use.
@key
- safe initialization since C++11
- modification is not
- the guard
- Meyers singleton

### [sl-duration-linkage] [middle] How does storage duration differ from linkage?
@short
Storage duration says how long a variable lives: automatic, static, thread or dynamic. Linkage says where the name is visible: none, internal or external. They are independent: a local static lives for the whole program but has no linkage, while a static global also lives for the whole program but has internal linkage.
@detail
A namespace-scope `const` has internal linkage by default, which is why constants in a header do not cause link errors. In C it is the opposite: external.
@follow What is thread_local? :: Each thread has its own copy that lives until the thread ends. It is often used for random generators or scratch buffers to avoid locking.
@trap Treating "static" and "global" as the same thing.
@key
- how long it lives
- where it is visible
- independent
- local static as an example

### [sl-fiasco] [middle] What is the static initialization order fiasco, and how do you avoid it?
@short
The initialization order of globals in different cpp files is not specified. If one global uses another during initialization, it may read an object that has not been created yet. I avoid it by wrapping the variable in a function that returns a local static, so it is created on first use. For constant values I use constinit or constexpr.
@detail
The nasty symptom: changing the order of files in the link command makes the bug appear or disappear. ASan has the option `check_initialization_order=1`.
@follow What about destruction? :: The same problem: destructors run in reverse order of creation, so another object may already be gone. One way out is to never destroy it: allocate with new and keep a static pointer.
@trap Answering "name the files in the right order".
@key
- unspecified between .cpp files
- a function returning a local static
- constinit
- destruction too

### [sl-global] [senior] Why limit global variables, and what do you use instead?
@short
Because they are hidden dependencies: the function signature does not show what is read or changed. Tests must reset state between cases, parallel code needs locks, and initialization order is fragile. I pass dependencies through constructors or parameters. Global constants are fine.
@detail
Acceptable cases: a logger or statistics counters, things that are unique by nature and do not affect the logic.

For legacy code, move step by step: gather the globals into a context struct, then pass that struct down.
@follow Is a singleton any different from a global? :: It solves initialization order and prevents a second instance, but it is still global state, so the testing and hidden-dependency problems remain.
@trap Saying "a singleton fixes it".
@key
- hidden dependency
- hard to test, races
- pass through the constructor
- constants are fine

### [sl-plugin] [senior] Is an inline or static variable in a header always a single copy when shared libraries are involved?
@short
Not always. Within one executable the linker merges them. With shared libraries it depends on the platform: on Linux the symbols are usually merged at load time, unless they have hidden visibility or the library was loaded with dlopen and RTLD_LOCAL. On Windows each DLL has its own copy unless you export it. To be sure, define it in one cpp file of one library.
@detail
Real consequences: two "singletons", two counters, or `dynamic_cast` and `catch` failing because `type_info` is duplicated.
@follow How do you check? :: Print the variable's address from each module, or use nm to see whether the symbol has type u or V and whether it is hidden.
@trap Claiming inline guarantees one copy in every case.
@key
- one copy within an executable
- each DLL has its own
- visibility, RTLD_LOCAL
- define it in one .cpp

## 9. Before you walk into the interview

**Five things to remember**

1. `static` has three meanings: in a function, outside functions, in a class.
2. Storage duration = how long it lives; linkage = where it is visible.
3. Initializing a local static is thread-safe; modifying it is not.
4. Initialization order between `.cpp` files is unspecified; use a function returning a local static.
5. To share from a header, use `inline`, not `static`.

**Useful phrases**

| Term | How to use it |
|---|---|
| storage duration | A local static has static storage duration. |
| internal linkage | At file scope, static gives internal linkage. |
| initialization order | The initialization order across files is unspecified. |
| to outlive | The object outlives the function call. |
| hidden dependency | A global is a hidden dependency. |

**Further reading:** [Storage duration and linkage](https://en.cppreference.com/w/cpp/language/storage_duration) · [Static members](https://en.cppreference.com/w/cpp/language/static) · [ISO C++ FAQ: initialization order](https://isocpp.org/wiki/faq/ctors#static-init-order)
