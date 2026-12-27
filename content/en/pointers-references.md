# Pointers, references and const
@hook A pointer is a variable that holds an address. A reference is another name for an existing object. Explaining the difference clearly, and reading types with `const` correctly, is a basic test that almost every interview contains.

## Overview

Memory is like a row of numbered houses: every byte has an address. Declaring `int x = 7;` picks a house, puts the name `x` on the door and the number 7 inside.

Often you need to talk about that house from somewhere else without copying what is inside: to let a function modify it, to connect the nodes of a list, to avoid copying a large object. C++ offers two ways:

- A **pointer**: write the address on a piece of paper. The paper is a separate thing. You can write another address on it, or leave it blank.
- A **reference**: give the same house a second name. There is no paper.

```map
Pointers :: A variable whose value is an address.
nullptr :: A pointer that points nowhere.
References :: Another name for an existing object.
const with pointers :: Is the target locked, or the address?
Pointer arithmetic :: Adding 1 moves one element, not one byte.
Double pointers and void* :: A pointer to a pointer, and a pointer without a type.
Passing arguments :: When to use a value, a reference or a pointer.
```

## 1. Pointers

### What it is

An ordinary variable, except that **its value is an address**. On a 64 bit machine every pointer is 8 bytes, whether it points to a `char` or to a 1 MB object.

Two symbols to keep apart:

- `&x` reads "the address of `x`".
- `*p` reads "the thing at the address `p` holds".

```diagram pointer-deref
1. `int x = 7;` The variable `x` lives at address 1000 (a made up number, easy to read).
2. `int* p = &x;` The variable `p` is another piece of memory, at address 2000. It contains the number 1000.
3. `*p = 8;` The CPU reads `p`, finds 1000, goes to address 1000 and writes 8 there. So `x` changes.
4. `p = &y;` This time `p` itself changes: it holds another address. `x` is not affected.
```

### How to use it

```cpp run
#include <iostream>

struct Point { int x, y; };

int main() {
    int a = 7, b = 9;
    int* p = &a;                    // p holds the address of a
    *p = 8;                         // write through the pointer: a changes
    std::cout << a << " " << *p << "\n";

    p = &b;                         // p now points to b, a is untouched
    std::cout << a << " " << *p << "\n";

    Point t{1, 2};
    Point* q = &t;
    q->x = 5;                       // short for (*q).x
    std::cout << t.x << " " << sizeof(p) << " " << sizeof(q) << "\n";
}
```
```output
8 8
8 9
5 8 8
```

### Under the hood

`*p = 8` takes two steps: read the value of `p` to learn the address, then write to that address. If the target is far away in memory, the second step may have to wait for RAM, a hundred times slower than the cache. That is why structures full of pointers, such as linked lists, tend to be slow.

### When to use it

- The object **may be absent**, or may change while running.
- You work with C arrays and C libraries.
- Data structures that link to themselves: trees, lists.

To **own** an object on the heap, use a smart pointer. In modern C++ a raw pointer should only mean "I am looking at it, I am not responsible for deleting it".

### Common mistakes

**Uninitialized pointers.** `int* p;` contains a garbage address. Using `*p` reads or writes a random place. Always write `int* p = nullptr;` or assign right away.

**`int* a, b;`** The `*` belongs to `a` only, and `b` is an `int`. Declare one variable per line.

**Dangling pointers**: the object is dead but the pointer still holds the old address. You cannot tell by looking at the pointer. See [Memory bugs and how to find them](#/en/l/memory-bugs).

## 2. nullptr

### What it is

A special value that says "this pointer **points nowhere**". It lets you tell "nothing there" from "something there".

### How to use it

```cpp run
#include <iostream>

const char* findName(int id) {
    if (id == 1) return "Ann";
    return nullptr;                             // not found
}

int main() {
    for (int id : {1, 2}) {
        const char* name = findName(id);
        if (name) std::cout << name << "\n";    // in an if, non-null means true
        else std::cout << "nobody\n";
    }
}
```
```output
Ann
nobody
```

### Under the hood

Internally null is usually address 0. The operating system deliberately leaves the memory around address 0 unmapped, so reading there makes the CPU raise an error and you get a segmentation fault. But the standard calls it UB and does not promise a crash: the compiler may assume you never do it.

Why not write `NULL` or `0` as in C? Because they are integers, and that picks the wrong function:

```cpp run good
#include <iostream>

void f(int)   { std::cout << "int\n"; }
void f(char*) { std::cout << "pointer\n"; }

int main() {
    f(0);            // picks the int version
    f(nullptr);      // what you meant
}
```
```output
int
pointer
```

`nullptr` has its own type, `std::nullptr_t`, which converts only to pointers and not to numbers.

### Common mistakes

**Checking after use.** The compiler reasons: "`*p` was read, so `p` cannot be null", and removes the check:

```cpp bad
int n = *p;                 // used first
if (p == nullptr) return;   // the compiler may drop this line
```

**Thinking that non-null means safe.** A dangling pointer is also non-null. `if (p)` only answers "is it null?", not "is the object still alive?".

## 3. References

### What it is

`int& r = x;` declares `r` as **another name for `x`**. From then on, writing `r` or writing `x` means the same. So:

- It must be bound to an object **when it is declared**.
- It can **never be rebound** to another object.
- There is no "empty" reference.

```diagram pointer-reference
1. `x` and `y` live at two different addresses.
2. `p` is a third variable that holds the address of `x`.
3. `p = &y` changes what `p` contains. `x` is not affected.
4. `r` is another name for `x`. So `r = y` **copies 9 into `x`**; it does not make `r` refer to `y`.
```

### How to use it

```cpp run
#include <iostream>
#include <vector>

int main() {
    int x = 7, y = 9;
    int& r = x;
    r = y;                                      // copies 9 into x
    std::cout << x << " " << (&r == &x) << "\n";

    std::vector<int> v{1, 2, 3};
    for (int& e : v) e *= 10;                   // with &: changes the elements
    for (int e : v) e = 0;                      // without &: changes a copy only
    std::cout << v[0] << " " << v[2] << "\n";
}
```
```output
9 1
10 30
```

`&r == &x` is true, because taking the address of `r` is taking the address of `x`.

### Under the hood

The standard does not say whether a reference takes up memory. In practice:

- A local reference usually disappears: the compiler uses the original object directly.
- A `T&` parameter and a member of type `T&` are implemented **like a pointer** and take 8 bytes.

```cpp run asm
#include <iostream>

void incPtr(int* p) { ++*p; }
void incRef(int& r) { ++r; }

struct HasRef { int& r; };

int main() {
    int a = 1;
    incPtr(&a);
    incRef(a);
    std::cout << a << " " << sizeof(HasRef) << "\n";
}
```
```output
3 8
```

Press "View assembly": both functions produce **the same instruction**, `add DWORD PTR [rdi], 1`. The difference between pointers and references is in the rules of the language, not in the machine code.

### Common mistakes

**Dangling references.** Never null does not mean always valid. When the object dies, the reference breaks with it:

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int& first = v[0];
    v.resize(1000);                 // the vector moved, first dangles
    std::cout << first << "\n";
}
```

**Keeping a reference to a temporary through a function.** With `const std::string& s = pick(a, std::string("x"));`, if `pick` returns a reference to its parameter, the temporary is already dead at the end of the line.

## 4. const with pointers

### What it is

Two things can be locked: the **object pointed to** and the **pointer itself**. The position of `const` says which one. To read it, start at the variable name and go **from right to left**.

```diagram pointer-const
1. `const int* p`: the lock is on the number. You cannot change it through `p`, but `p` may point elsewhere.
2. `int* const p`: the lock is on `p`. You can change the number, but `p` can never get another target.
3. `const int* const p`: both are locked.
```

### How to use it

| Declaration | Read right to left | Modify `*p`? | Change `p`? |
|---|---|---|---|
| `const int* p` | p is a pointer to a constant int | no | yes |
| `int const* p` | same as above | no | yes |
| `int* const p` | p is a constant pointer to an int | yes | no |
| `const int* const p` | p is a constant pointer to a constant int | no | no |

```cpp run
#include <iostream>

int main() {
    int x = 1, y = 2;

    const int* a = &x;      // promises not to modify the number
    a = &y;                 // changing the target is fine
    // *a = 5;  // compile error

    int* const b = &x;      // promises not to change the target
    *b = 10;                // modifying the number is fine
    // b = &y;  // compile error

    std::cout << *a << " " << x << "\n";
}
```
```output
2 10
```

**`const` after a member function** is the same idea: `int size() const;` promises that the function does not modify the object. Inside it, `this` has type `const T*`. Only `const` functions can be called on a `const` object. Members declared `mutable` are exempt, which is meant for things that do not affect the value seen from outside: a cache, a mutex.

### When to use it

Mark everything `const` that does not need to change. Readers see at once which functions only read, and the compiler catches mistakes for you.

### Common mistakes

**Thinking that `const int* p` makes the target constant.** It only forbids changing it **through `p`**. Somebody else with an `int*` to the same place can still modify it, so reading `*p` twice may give two different values.

**`const` only reaches one level.** Inside a `const` object, a member `int* data` becomes `int* const`: you cannot change `data`, but you can still change `data[0]`.

## 5. Pointer arithmetic

### What it is

You can add integers to pointers. `p + 1` is **the next element**, so it moves by `sizeof(T)` bytes and not by 1 byte. This is what lets a pointer walk along an array.

```diagram pointer-step
1. `int a[4]`, each element is 4 bytes. `p = a` points to the first one, at address 1000.
2. `p + 1` is address 1004, exactly the second element. The compiler multiplies by `sizeof(int)` for you.
3. `a + 4` is the position **just past** the last element. You may keep this address for comparison, but not read it.
```

### How to use it

```cpp run
#include <iostream>

int main() {
    int a[4] = {10, 20, 30, 40};
    int* p = a;  // an array turns into a pointer to its first element
    // p[2] means *(p + 2)
    std::cout << *p << " " << *(p + 2) << " " << p[2] << "\n";

    int sum = 0;
    // a + 4 is only the end marker
    for (const int* it = a; it != a + 4; ++it) sum += *it;
    std::cout << sum << "\n";

    // the difference is a number of elements
    std::cout << (&a[3] - &a[1]) << "\n";
}
```
```output
10 30 30
100
2
```

The `for` loop with a pointer is the model for iterators in the standard library: `begin` is `a`, `end` is `a + 4`.

### Common mistakes

**Walking out of the array.** You may only compute positions inside one array, plus exactly one position past the end. Reading `*(a + 4)`, or even just computing `a + 5`, is UB.

**Subtracting or comparing with `<` two pointers into different arrays.** The result has no meaning.

**Arithmetic on `void*`.** The element size is unknown, so the standard does not allow it.

## 6. Double pointers and void*

### What it is

These two kinds of pointers are common in C code, so interviewers like to ask about them:

- A **double pointer** `int**`: a piece of paper with the address of **another piece of paper**. It points to a pointer variable, not to an integer.
- **`void*`**: an address **without a type**. It says "there is something here" but not what, so you cannot read it until you cast it to the right type.

### How to use it

**Double pointers** let a function change the caller's own pointer. A pointer is passed by value like any other variable, so assigning to the copy has no effect outside:

```cpp run
#include <iostream>

void wrong(int* p, int* target) { p = target; }     // changes only the copy
void byPointer(int** p, int* target) { *p = target; }   // the C way
void byReference(int*& p, int* target) { p = target; }  // the C++ way

int main() {
    int a = 1, b = 2;
    int* p = &a;
    wrong(p, &b);
    std::cout << *p << " ";
    byPointer(&p, &b);
    std::cout << *p << " ";
    byReference(p, &a);
    std::cout << *p << "\n";
}
```
```output
1 2 1
```

The parameter `char** argv` of `main` is a double pointer too: it points to the first element of an array of C strings.

**`void*`** lets you write one function for every type. `malloc` returns a `void*` because it does not know what you are going to put there. Any pointer to an object turns into a `void*` by itself, but the way back needs a cast:

```cpp run
#include <iostream>

void addOne(void* data) {
    int* n = static_cast<int*>(data);   // you have to know that this is an int
    ++*n;
}

int main() {
    int x = 41;
    addOne(&x);
    std::cout << x << "\n";
}
```
```output
42
```

### When to use it

In C++ you almost never need to write them yourself: replace `int**` with `int*&` or a return value, and `void*` with a template, `std::variant` or `std::any`. You still meet both at the border with C libraries, for example as the `void* user` parameter of callbacks.

### Common mistakes

**Casting a `void*` to the wrong type.** The compiler cannot help, because the type information is gone. Reading a `double` through an `int*` is UB.

**Thinking that `int**` is a two-dimensional array.** `int m[3][4]` is 12 numbers in a row. An `int**` points to a **pointer**. Passing `m` to a function that takes `int**` is a compile error; force it with a cast and the program reads integers as if they were addresses and crashes.

## 7. Passing arguments

### What it is

This is where pointers and references are used most. By default C++ **copies** an argument into the parameter. To let the function work on the original, pass a reference or a pointer.

### How to use it

```cpp run
#include <iostream>
#include <string>

void swapInts(int& a, int& b) { int t = a; a = b; b = t; }  // needs to modify: T&
// large, read only: const T&
std::size_t length(const std::string& s) { return s.size(); }
void setTitle(std::string& out, const char* title) {  // may be absent: a pointer
    out = title ? title : "untitled";
}

int main() {
    int x = 1, y = 2;
    swapInts(x, y);
    std::string t;
    setTitle(t, nullptr);
    std::cout << x << " " << y << " " << length("hello") << " " << t << "\n";
}
```
```output
2 1 5 untitled
```

### When to use it

| You need to | Write |
|---|---|
| Read a small type (`int`, `double`, pointers) | `T` |
| Read a large object | `const T&` |
| Modify the caller's argument | `T&` |
| Allow a missing argument | `T*`, and check for null |
| Keep your own copy | `T`, then `std::move` it into a member |
| Take ownership | `std::unique_ptr<T>` |
| Read text, read part of an array | `std::string_view`, `std::span<const T>` |

### Common mistakes

**Passing a pointer by value and assigning to it.** A pointer is copied like any other variable:

```cpp bad
void reset(int* p) { p = nullptr; }  // changes the copy, nothing happens outside
void reset(int*& p) { p = nullptr; }    // correct: a reference to the pointer
```

**Two parameters that refer to the same object** (aliasing). With `void f(int& a, const int& b)` called as `f(x, x)`, changing `a` changes `b` too. The compiler must allow for that as well, so it rereads `b` from memory after every write to `a`, which makes the code slower. Copying `b` into a local variable solves both problems.

## 8. Putting it together

**Pointers and references side by side:**

| | Pointer | Reference |
|---|---|---|
| Can be empty | yes (`nullptr`) | no |
| Can switch to another object | yes | no |
| Must be initialized | not required, but you should | required |
| Has its own address | yes | you cannot get it |
| Arithmetic, walking an array | yes | no |
| Can be stored in a container | yes | no, use `std::reference_wrapper` |
| Extends the life of a temporary | no | a local `const T&` does |

**How to choose?** Use references by default. Use a pointer to say "may be absent", to change the target, or to work with C arrays. For ownership, use smart pointers.

**An example that uses the whole lesson: searching an array.** The function returns a pointer because it may find nothing, takes `const` because it only reads, and walks with pointer arithmetic:

```cpp run
#include <iostream>

const int* find(const int* first, const int* last, const int& value) {
    for (; first != last; ++first)              // pointer arithmetic
        if (*first == value) return first;
    return nullptr;                             // absent
}

int main() {
    int a[] = {4, 8, 15, 16};
    // answers both: is it there, and where
    if (const int* p = find(a, a + 4, 15))
        std::cout << "index " << p - a << "\n";
    std::cout << (find(a, a + 4, 23) == nullptr) << "\n";
}
```
```output
index 2
1
```

**In a code review, what do you ask about a raw pointer?** Who owns the object? Does the object outlive the pointer? Is null valid, and who checks? If it points into an array, where is the size? Code is good when the types answer all four: `unique_ptr` answers the first, `T&` the third, `std::span` the fourth.

## 9. Interview questions

### [pr-diff] [fresher] What is the difference between a pointer and a reference?
@short
A pointer is a variable that holds an address. It can be null, and it can be changed to point to another object. A reference is another name for an object. It must be bound when declared, cannot be null and cannot be rebound. I use references by default for parameters, and pointers when the argument may be absent.
@detail
Under the hood a reference parameter is usually passed like a pointer, so the speed is the same. The difference is in meaning and safety.
@follow Does a reference use memory? :: The standard does not say. A local reference is usually optimized away, but as a class member it takes as much space as a pointer.
@trap Saying "references are always safe". They still dangle when the original object is gone.
@key
- nullable versus never null
- can or cannot change target
- must be initialized
- reference by default, pointer when optional

### [pr-const] [fresher] Explain const int* p versus int* const p.
@short
Read it right to left. const int star p is a pointer to a const int: you can change p, but not the value through p. int star const p is a const pointer to an int: you can change the value but not p. To forbid both, write const int star const p.
@detail
`const int*` only promises not to modify **through this pointer**. The object itself can still change some other way.
@follow Can you call a function taking const int* with an int*? :: Yes. Adding const is safe and automatic. The other direction is not allowed.
@trap Saying "const int* means the value never changes".
@key
- read right to left
- const on the target versus on the pointer
- only forbids changes through that pointer

### [pr-kinds] [fresher] What is the difference between a null, a dangling, a wild and a void pointer?
@short
A null pointer deliberately points nowhere, and you can test for it by comparing with nullptr. A dangling pointer points to an object that has been destroyed. A wild pointer was never initialized and holds a garbage address. No if statement can detect the last two. A void pointer is different: it is valid, it just carries no type, so it must be cast to the right type before reading.
@detail
How to prevent them: initialize every pointer where you declare it and there are no wild pointers; use smart pointers and references with a clear scope and dangling pointers become rare.

Setting `p = nullptr` after `delete p` only saves the variable `p` itself. Copies of it still dangle.
@follow Which is more dangerous, reading through a null pointer or through a dangling one? :: Both are UB. In practice null usually crashes right there, so it is easy to find. A dangling pointer often still reads the old value, and the program runs on with wrong data, which is much harder to find.
@trap Saying that if (p) detects a dangling pointer.
@key
- null: points nowhere on purpose, testable
- dangling: the object is dead
- wild: never initialized
- void*: valid, but without a type

### [pr-nullptr] [junior] Why should you use nullptr instead of NULL?
@short
Because NULL is really the number 0 or a similar constant, so with two overloads, one taking int and one taking a pointer, the call may pick the int version. nullptr has its own type that converts only to pointers. It picks the right overload and is clearer to read.
@detail
Templates make it more obvious: `0` is deduced as `int` and can no longer convert to a pointer, while `nullptr` is deduced as `std::nullptr_t` and still works.
@follow Is delete nullptr a problem? :: No, the standard says it does nothing.
@trap Saying "it is just a nicer way to write the same thing".
@key
- NULL is an integer
- picks the right overload
- std::nullptr_t

### [pr-param] [junior] When do you pass by value, by const reference, by reference or by pointer?
@short
Small types such as int or double go by value. Large read-only objects go by const reference to avoid a copy. If the function modifies the argument, a reference. If the argument may be absent, a pointer. If the function keeps its own copy, I take it by value and move it into place.
@detail
A common threshold is about twice the size of a pointer (16 bytes): up to there, pass by value. Values in registers need no memory reads, and the compiler optimizes better because it need not worry about aliasing.

Pass `std::string_view` and `std::span` by value.
@follow What about returning several results? :: Return a struct or std::optional instead of using output parameters, because the call site is easier to read.
@trap Using `const int&` for every parameter because "references are faster".
@key
- small types by value
- large and read-only by const&
- & to modify, * when optional
- by value then move when you keep it

### [pr-dangling] [middle] What is a dangling reference? Give an example other than returning a local variable.
@short
It is a reference to an object whose lifetime is over. Common cases: keeping a reference to a vector element and then calling push_back, which reallocates; a string_view into a temporary string; or a lambda that captures by reference but runs after its function has ended. Reading through it is undefined behavior.
@detail
To avoid it: keep an index instead of a reference, keep a copy, or use `shared_ptr`/`weak_ptr` when the lifetime is unclear.

AddressSanitizer catches most of these at run time.
@follow Does a const T& bound to a temporary dangle? :: As a local variable, no: the temporary lives as long as the reference. But as a class member, or when returned from a function, its life is not extended.
@trap Saying "a reference is never null, so it cannot be wrong".
@key
- the original object is gone
- vector reallocation
- lambda, string_view
- ASan, keep an index or a copy

### [pr-const-method] [middle] What does const after a member function mean, and when do you use mutable?
@short
It means the function promises not to change the object's visible state, and only such functions can be called on a const object. Under the hood, this becomes a pointer to const. mutable lets you modify a member inside a const function. I use it for things outside the logical state, such as a cache or a mutex.
@detail
`const` only covers the outer layer: if a member is `int* p`, a const function can still change `*p`. To protect the inside as well, write two versions of the function, or hold the value in a container.
@follow Why does vector have two versions of operator[]? :: The const one returns const T& and the other returns T&, so it works for both const and non-const vectors.
@trap Using const_cast to modify things in a const function. If the object is really const, that is UB.
@key
- promises not to change the object
- this points to const
- mutable for a cache or mutex
- const does not reach what a pointer points to

### [pr-alias] [senior] How does aliasing affect optimization?
@short
When two pointers may refer to the same place, the compiler has to reload from memory after every write, so it cannot keep values in registers and vectorizing is hard. In a hot loop I copy the value into a local variable first, or use the __restrict extension when I am sure there is no overlap.
@detail
Example: `for (i) sum_out += a[i];` with `int& sum_out`. The compiler does not know whether `sum_out` is inside `a`, so it has to write to memory on every iteration. Use a local `int s` and assign once.

The strict aliasing rule lets the compiler assume that pointers to different types do not overlap, except `char`, `unsigned char` and `std::byte`.
@follow Does C++ have the restrict keyword? :: No, that is C99. GCC, Clang and MSVC offer `__restrict` as an extension.
@trap Saying "references do not have aliasing problems".
@key
- two pointers to the same place
- reloads from memory, hard to vectorize
- local variable, __restrict
- strict aliasing

### [pr-ownership] [senior] What do you check when you see a raw pointer in a code review?
@short
I ask three things: who owns the object, can it be null, and does the object outlive the pointer. A raw pointer should only mean "looking, not owning". If it owns, change it to unique_ptr. If it is never null, change it to a reference. If it is a sequence, use a span.
@detail
The goal is to let the type say what a comment would:

- `unique_ptr<T>`: transfers ownership.
- `T&`: borrowed, always there.
- `T*`: borrowed, may be absent.
- `span<T>`: a borrowed sequence that knows its length.
@follow What about a C API that returns a pointer you must free? :: Wrap it in a unique_ptr with a custom deleter right where you receive it, so the rest of the code does not have to remember.
@trap Asking for every raw pointer to become a shared_ptr.
@key
- who owns it, can it be null, how long does it live
- a raw pointer does not own
- unique_ptr, reference, span

## 10. Before you walk into the interview

**Five things to remember**

1. A pointer is an object that holds an address; a reference is another name.
2. Assigning to a reference assigns to the original object.
3. Read `const` from right to left.
4. A reference is never null but it can still dangle.
5. In modern code a raw pointer means "does not own".

**Useful phrases**

| Term | How to use it |
|---|---|
| pointer | A pointer stores an address and can be null. |
| reference | A reference is an alias for an existing object. |
| dereference | Dereferencing a null pointer is undefined behavior. |
| dangling | The reference dangles after the vector reallocates. |
| ownership | A raw pointer should not express ownership. |

**Further reading:** [Reference declaration](https://en.cppreference.com/w/cpp/language/reference) · [Pointer declaration](https://en.cppreference.com/w/cpp/language/pointer) · [Core Guidelines: parameter passing](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rf-conventional)
