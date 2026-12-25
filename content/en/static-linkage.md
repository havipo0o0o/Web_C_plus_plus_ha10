# static, extern and linkage
@hook The keyword `static` has three different meanings depending on where you put it. Being able to say which meaning applies where already sets you apart from "static means shared".

## 1. Definition and how it works

Every variable has two **independent** properties:

- **Storage duration**: how long it lives. Automatic (until the block ends), static (the whole program), dynamic (until `delete`), thread (until the thread ends).
- **Linkage**: where the name is visible. None (inside a block), internal (one `.cpp`), external (the whole program).

| Where `static` appears | Meaning |
|---|---|
| Inside a function | lives for the whole program, initialized the first time execution reaches it |
| Outside functions | internal linkage: only this file sees it |
| On a class member | belongs to the class, not to any object |

```diagram linkage-files
1. An ordinary global variable has **external linkage**.
2. `extern` says "it exists in another file". `b.cpp` creates no new storage.
3. A `static` global: each file has its own variable, even with the same name.
4. An `inline` variable (C++17) in a header: every file shares one variable.
```

### Under the hood: local static variables

The variable lives in `.data` or `.bss`, not on the stack. If its initial value must be computed at run time, the compiler adds a flag (a guard). Each call reads the flag; the first one locks, initializes and sets it. Since C++11 this is **safe when several threads** arrive together.

```cpp run asm
#include <iostream>

int load() {
    std::cout << "load\n";
    return 100;
}

int nextId() {
    static int id = load();     // runs only on the first call
    return ++id;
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

### Static members

```cpp run
#include <iostream>

class Session {
public:
    Session() { ++alive; }
    Session(const Session&) { ++alive; }      // copies count too
    ~Session() { --alive; }
    static int count() { return alive; }      // there is no this
private:
    inline static int alive = 0;              // C++17: defined right here
};

int main() {
    Session a;
    {
        Session b = a;
        std::cout << Session::count() << " ";
    }
    std::cout << Session::count() << " " << sizeof(Session) << "\n";
}
```
```output
2 1 1
```

`sizeof` is 1: the variable `alive` is not inside the object.

## 2. Usage and pitfalls

- Functions and variables used in only one `.cpp` go in an **anonymous namespace**. It also works for classes, which `static` does not.
- Avoid mutable globals: hard to test, hard to know who changes them, and prone to races.
- To share a global across files: `inline` in a header (C++17), or `extern` in the header plus a definition in one `.cpp`.

### Mistake 1: initialization order between files

Globals within **one** file are initialized in the order written. Between **different** files the order is not specified. If `b.cpp` uses `logger` from `a.cpp` during its own initialization, `logger` may not exist yet. This is known as the *static initialization order fiasco*. The fix is to return a local static:

`Logger& logger() { static Logger instance; return instance; }`

### Mistake 2: `static` in a header

`static int counter;` in a header creates one copy for **each** `.cpp`. One file increments it and another never sees that. Use `inline int counter;`.

### Mistake 3: functions that keep state in a static

Functions that return a pointer to a static buffer, such as `strtok` and `ctime`: the next call overwrites the previous result, and calls from several threads are a data race. **Initialization** is safe; **modifying** it later is not.

### Mistake 4: using static objects while the program exits

Static objects are destroyed after `main` ends, in reverse order of creation. If one destructor uses another object that is already destroyed, that is UB.

## 3. Comparison

| | Local variable | Local static | Global variable |
|---|---|---|---|
| Lives in | the stack or a register | `.data` / `.bss` | `.data` / `.bss` |
| Lifetime | until the block ends | until the program ends | the whole program |
| Initialized | every time | the first time execution reaches it | before `main` |
| Default value (numbers) | garbage | 0 | 0 |
| Name visible in | the block | the block | depends on linkage |

| | `static` global | Anonymous namespace | `extern` | `inline` variable |
|---|---|---|---|---|
| Linkage | internal | internal | external | external |
| Works for classes | no | yes | no | no |
| Copies in the program | one per file | one per file | one, in the defining file | one |

| | Static member function | Free function | Member function |
|---|---|---|---|
| Has `this` | no | no | yes |
| Access to private | yes | no | yes |
| `virtual`, `const` | no | no | allowed |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
