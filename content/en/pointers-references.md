# Pointers, references and const
@hook A pointer is a variable that holds an address. A reference is another name for an existing object. Explaining that difference clearly, and reading `const` types correctly, is a basic test in almost every interview.

## 1. Definition and how it works

- **Pointer** (`T*`): a real object with its own address, whose value is another object's address or `nullptr`. On a 64-bit machine it takes 8 bytes whatever it points to.
- **Reference** (`T&`): another name for an object. It must be bound when declared and cannot be rebound.
- `&x` takes the address of `x`. `*p` accesses the object that `p` points to.

```diagram pointer-reference
1. `x` and `y` live at two different addresses.
2. `p` is a third variable that holds the address of `x`.
3. `p = &y` changes what `p` contains. `x` is not affected.
4. `r` is another name for `x`. So `r = y` **copies 9 into `x`**; it does not make `r` refer to `y`.
```

```cpp run
#include <iostream>

int main() {
    int x = 7, y = 9;
    int* p = &x;
    int& r = x;

    p = &y;                 // p now points to y
    r = y;                  // copies the value into x

    std::cout << x << " " << *p << " " << (&r == &x) << "\n";
}
```
```output
9 9 1
```

### Under the hood: what does a reference compile to?

The standard does not say whether a reference takes up memory. In practice:

- A local reference usually disappears: the compiler uses the original object directly.
- A `T&` parameter or a `T&` member is implemented like a pointer and takes 8 bytes.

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

Look at the assembly: both functions produce **the same instruction**, `add DWORD PTR [rdi], 1`.

### Reading `const` types: right to left

| Declaration | Read as | Change `*p`? | Change `p`? |
|---|---|---|---|
| `const int* p` | pointer to const int | no | yes |
| `int const* p` | same as above | no | yes |
| `int* const p` | const pointer to int | yes | no |
| `const int* const p` | const pointer to const int | no | no |

The outermost `const` (on `p` itself) is called *top-level const*; the `const` on what it points to is *low-level const*.

### Pointer arithmetic

`p + 1` moves by `sizeof(T)` bytes, not by one byte. It is only valid inside a single array, including the position just past the last element (you may hold it, but not read it).

## 2. Usage and pitfalls

- Read-only parameter: `const T&` for large objects, by value for small types.
- Parameter you modify: `T&`.
- Argument that **may be absent**: `T*`, and check for `nullptr`.
- Owning an object: a smart pointer, not a raw one.

### Mistake 1: a dangling reference

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    int& first = v[0];
    v.resize(1000);                 // reallocates, first now dangles
    std::cout << first << "\n";
}
```

"Never null" does not mean "always valid". When the object dies, the reference is broken too.

### Mistake 2: dereferencing null

`*p` when `p` is `nullptr` is UB, even though it usually shows up as a segmentation fault. The compiler may even remove an `if (p)` check that comes **after** a use of `*p`.

### Mistake 3: `NULL` and `0` with overloads

```cpp run good
#include <iostream>

void f(int)   { std::cout << "int\n"; }
void f(char*) { std::cout << "pointer\n"; }

int main() {
    f(0);            // picks int
    f(nullptr);      // what you meant
}
```
```output
int
pointer
```

`nullptr` has its own type, `std::nullptr_t`. It converts only to pointers, never to integers.

### Mistake 4: `int* a, b;`

The `*` belongs only to `a`. `b` is an `int`. Declare one variable per line.

## 3. Comparison

| | Pointer | Reference |
|---|---|---|
| Can be empty | yes (`nullptr`) | no |
| Can switch to another object | yes | no |
| Must be initialized | not required, but do it | required |
| Has its own address | yes | you cannot get one |
| Arithmetic, arrays | yes | no |
| Can be stored in containers | yes | no (use `std::reference_wrapper`) |
| Extends a temporary's lifetime | no | a local `const T&` does |

**Rule for choosing:** use a reference by default, and a pointer when you need "nothing" or need to change the target.

## 4. Interview questions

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

## 5. Before you walk into the interview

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
