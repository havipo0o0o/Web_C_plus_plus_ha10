# Casts and RTTI
@hook C++ has four casts because converting types has four different purposes. Picking the right one shows that you know what you are telling the compiler, and that you can tell when a cast is a sign of a design problem.

## 1. Definition and how it works

| Cast | Used for | Checked |
|---|---|---|
| `static_cast` | converting between related types: numbers, base and derived, `void*` | at compile time |
| `dynamic_cast` | going down or sideways in a hierarchy with virtual functions | **at run time** |
| `const_cast` | adding or removing `const` | no |
| `reinterpret_cast` | reading the bits as another type | no |

- **RTTI** (run-time type information): data the compiler generates for each class with virtual functions, so the real type is known at run time. `dynamic_cast` and `typeid` use it.

```diagram cast-check
1. An `Animal*` pointer currently points to a `Dog`.
2. `static_cast` believes you. If the type is right, all is well.
3. If the type is wrong, **nobody tells you**, and using the pointer is UB.
4. `dynamic_cast` follows the `vptr` to the type information, sees that it is not a `Cat` and returns `nullptr`.
```

```cpp run
#include <iostream>
#include <typeinfo>

struct Animal { virtual ~Animal() = default; };
struct Dog : Animal { int tail = 1; };
struct Cat : Animal {};

int main() {
    Dog d;
    Animal* a = &d;                                       // upcast: automatic
    std::cout << static_cast<Dog*>(a)->tail << " ";       // I guarantee it
    std::cout << (dynamic_cast<Cat*>(a) == nullptr) << " ";
    std::cout << (typeid(*a) == typeid(Dog)) << " ";
    try {
        (void)dynamic_cast<Cat&>(*a);                     // a reference cannot be null, so it throws
    } catch (const std::bad_cast&) {
        std::cout << "bad_cast\n";
    }
}
```
```output
1 1 1 bad_cast
```

### Under the hood: what each cast compiles to

- `static_cast` between numbers: one conversion instruction, such as `cvttsd2si` for `double` → `int`.
- `static_cast` between base and derived pointers: usually no instruction; with multiple inheritance it adds or subtracts a fixed offset.
- `const_cast` and `reinterpret_cast` on pointers: no instructions.
- `dynamic_cast`: a library call that follows the vtable to the `type_info` and walks the inheritance tree. Much slower than a virtual call.

### Strict aliasing

The compiler may assume that two pointers of different types do **not** point to the same place. Reading a `float` through an `int*` is UB, even though both are 4 bytes.

The exceptions: `char*`, `unsigned char*` and `std::byte*` may read the bytes of any object.

```cpp run good
#include <bit>
#include <cstdint>
#include <cstring>
#include <iostream>

int main() {
    float f = 1.0f;
    // std::uint32_t bad = *reinterpret_cast<std::uint32_t*>(&f);   // UB
    std::uint32_t a;
    std::memcpy(&a, &f, sizeof a);                    // valid in every version
    std::uint32_t b = std::bit_cast<std::uint32_t>(f);   // works in constexpr
    std::cout << std::hex << a << " " << (a == b) << "\n";
}
```
```output
3f800000 1
```

## 2. Usage and pitfalls

- Use `static_cast` by default. Needing many casts is a sign to look at the design again.
- Use `dynamic_cast` when you really do not know the type, and always handle failure.
- Keep `reinterpret_cast` for the boundary with hardware, the operating system and raw bytes.
- Avoid C-style casts `(T)x`: they try several casts in turn, including `reinterpret_cast` and dropping `const`, without a word.

### Mistake 1: removing `const` and writing to a const object

`const int n = 5; const_cast<int&>(n) = 6;` is UB. The compiler may already have replaced `n` with 5 everywhere, or put it in read-only memory. `const_cast` is only valid when the original object is **not** const, for example when calling a C API that forgot to write `const`.

### Mistake 2: a `static_cast` down to the wrong type

```cpp bad run asan expect=runtime
#include <iostream>

struct Base { virtual ~Base() = default; };
struct A : Base { int x = 1; };
struct B : Base { int y[100] = {}; };

int main() {
    Base* p = new A;
    std::cout << static_cast<B*>(p)->y[50] << "\n";      // not a B
    delete p;
}
```

UBSan with `-fsanitize=vptr` catches this case.

### Mistake 3: `dynamic_cast` when the base has no virtual function

A downcast does not compile, because there is no type information to look up. A base used polymorphically needs at least a virtual destructor.

### Mistake 4: a chain of `if (dynamic_cast<A*>...) else if (dynamic_cast<B*>...)`

Every new type means editing every such chain. Turn it into a virtual function, or a `std::variant` with `std::visit`.

## 3. Comparison

| | `static_cast` down | `dynamic_cast` down |
|---|---|---|
| Checks | no | yes |
| Wrong type | UB | `nullptr` or `std::bad_cast` |
| Cost | almost 0 | tens to hundreds of cycles |
| Needs virtual functions | no | yes |
| From a `virtual` base class | not allowed | works |

| You want | Use |
|---|---|
| `double` → `int` on purpose | `static_cast<int>(x)` |
| the bits of a `float` | `std::bit_cast` or `memcpy` |
| `enum class` → number | `std::to_underlying` (C++23) or `static_cast` |
| a `void*` back to its type | `static_cast<T*>` |
| address → integer | `reinterpret_cast<std::uintptr_t>` |
| `shared_ptr<Base>` → `shared_ptr<Derived>` | `std::dynamic_pointer_cast` |

## 4. Interview questions

### [ct-four] [fresher] Name the four C++ casts and when to use them.
@short
static_cast converts between related types, such as numbers, or base and derived when I am sure. dynamic_cast goes down an inheritance tree and checks at run time. const_cast adds or removes const. reinterpret_cast reads the bits as another type and belongs in low-level code. I use static_cast by default and avoid C-style casts.
@detail
The long, ugly names are deliberate: they are easy to search for and remind the reader to pay attention.
@follow Which cast can change the bits of a value? :: static_cast between integers and floating point. reinterpret_cast keeps the bits as they are.
@trap Saying reinterpret_cast is "the strongest, for when the others do not work".
@key
- static_cast: related types
- dynamic_cast: checked at run time
- const_cast, reinterpret_cast
- avoid C-style casts

### [ct-c-style] [fresher] Why avoid C-style casts?
@short
Because they try several casts in turn and take the first one that works, even dropping const or reinterpreting bits, without telling you. If a type changes later, a safe cast can silently become a reinterpret_cast. C++ casts state the intent and give an error when it is not valid.
@detail
Example: `(Derived*)basePtr` is a `static_cast` when the compiler has seen the definition of `Derived`. With only a forward declaration it becomes a `reinterpret_cast`, which is wrong with multiple inheritance.
@follow Is int(x) safer than (int)x? :: No, they mean the same. int{x} is safer because it rejects conversions that lose data.
@trap Only saying "because it is old".
@key
- tries several casts silently
- may drop const
- hard to search for

### [ct-dynamic] [junior] How does dynamic_cast work, and what happens when it fails?
@short
It uses the type information attached to the vtable to check the real type at run time. With pointers, failure returns null; with references it throws bad_cast, because a reference cannot be null. The class needs at least one virtual function. It is much slower than static_cast, so I keep it out of hot loops.
@detail
Besides going down, it can go sideways between two base classes of the same object. `dynamic_cast<void*>(p)` returns the start address of the complete object.
@follow What if you turn off RTTI with -fno-rtti? :: Downward dynamic_cast and typeid on polymorphic types stop working. Some projects do it to shrink the binary, and store their own type tag in the object.
@trap Forgetting the null check after dynamic_cast.
@key
- looks up the type at run time
- null or bad_cast
- needs a virtual function
- slow

### [ct-static-down] [junior] When do you use static_cast instead of dynamic_cast for a downcast?
@short
When the program's logic already guarantees the type, for example right after checking a type tag, or in CRTP. Then static_cast costs nothing. If it could be wrong, a wrong type is undefined behavior that nobody reports, so dynamic_cast is the right tool. I often add an assert with dynamic_cast in debug builds.
@detail
The pattern: `assert(dynamic_cast<Dog*>(a)); auto* d = static_cast<Dog*>(a);`
@follow Is there a way to avoid the downcast? :: Add a virtual function for the work you need, or keep a pointer of the right type from the moment the object is created.
@trap Saying static_cast gives a compile error for the wrong type.
@key
- the type is guaranteed
- wrong means UB
- assert in debug builds

### [ct-aliasing] [middle] What is strict aliasing? Give an example of breaking it.
@short
It is the rule that an object may only be accessed through its own type, or through char, unsigned char or std::byte. Reading a float through an int pointer breaks it. The rule lets the compiler keep values in registers, so code that breaks it may work at O0 and fail at O2. The right way is memcpy or bit_cast.
@detail
An example where the compiler uses it: a function takes `int* i, float* f` and does `*i = 1; *f = 2; return *i;`. The compiler returns 1 directly without reading again.

Some large projects, such as the Linux kernel, turn the rule off with `-fno-strict-aliasing`.
@follow Does a 4-byte memcpy cost a function call? :: No. The compiler sees the small fixed size and replaces it with one mov instruction.
@trap Saying "they have the same size, so the cast is fine".
@key
- access only through the right type
- exceptions: char, std::byte
- memcpy, bit_cast
- breaks when optimization is on

### [ct-const] [middle] When is const_cast valid, and when is it UB?
@short
Removing const is not wrong by itself. What is wrong is writing to an object that was declared const; that is undefined behavior. It is valid when the original object is not const and I just hold it through a const reference, for example when calling an old C library that takes char* but certainly does not modify it.
@detail
An old pattern to avoid duplicating the `const` and non-`const` versions of a function: the non-const one calls the const one and removes const from the result. C++23's "deducing this" does it more neatly.
@follow How do you update a cache inside a const function? :: Make that member mutable; do not use const_cast.
@trap Saying const_cast lets you modify any const variable.
@key
- removing const is fine, writing to a const object is UB
- old C APIs
- mutable instead

### [ct-design] [senior] You see many dynamic_casts in a code base. What does that tell you?
@short
Usually the base class is missing a virtual function, so the callers have to ask for the type. Every new type then needs changes in many places, which breaks the open-closed principle. I move that work into a virtual function. If the set of types is fixed and there are many operations, I use a variant or a visitor. Some uses are fine, such as asking whether a plugin supports an optional interface.
@detail
Visitor (double dispatch): the object calls `v.visit(*this)`, so the types of both the object and the visitor decide which function runs. The price: adding a type means changing every visitor.
@follow How do you fix it step by step in a large project? :: Add a virtual function whose default keeps the old behavior, move each branch into its derived class with tests, then delete the if chain.
@trap Replacing them all with static_cast for speed.
@key
- a missing virtual function
- the open-closed principle
- variant or visitor
- fine for asking about optional interfaces

### [ct-multi] [senior] With multiple inheritance, can casting a pointer change its address?
@short
Yes. The part for the second base class sits in the middle of the object, so converting a derived pointer to that base adds an offset. static_cast and dynamic_cast know this, but reinterpret_cast does not and gives a wrong pointer. Going through void* is dangerous too: you must cast back to exactly the original type.
@detail
`struct D : A, B {}`. `static_cast<B*>(&d)` differs from `&d` if `A` is not empty. A null pointer stays null and is not adjusted.

Comparing `&d == b` is still true, because the compiler converts before comparing.
@follow What matters when passing this through a void* to a C callback? :: If you passed a Derived*, you must take it out with static_cast<Derived*>, not cast straight to Base*.
@trap Saying "casting a pointer never changes its value".
@key
- the second base is at an offset
- static_cast adjusts, reinterpret_cast does not
- void* must go back to the original type

## 5. Before you walk into the interview

**Five things to remember**

1. `static_cast` by default; `dynamic_cast` when the type is uncertain.
2. When `dynamic_cast` fails, a pointer is null and a reference throws.
3. To read bits as another type: `std::bit_cast` or `memcpy`.
4. Writing to an object declared const is UB.
5. Many `dynamic_cast`s usually mean a missing virtual function.

**Useful phrases**

| Term | How to use it |
|---|---|
| downcast | A downcast needs a run-time check. |
| run-time type information | dynamic_cast relies on run-time type information. |
| strict aliasing | Reading a float through an int pointer breaks strict aliasing. |
| implicit conversion | explicit prevents implicit conversions. |
| narrowing | Brace initialization rejects narrowing conversions. |

**Further reading:** [dynamic_cast](https://en.cppreference.com/w/cpp/language/dynamic_cast) · [reinterpret_cast and aliasing](https://en.cppreference.com/w/cpp/language/reinterpret_cast) · [std::bit_cast](https://en.cppreference.com/w/cpp/numeric/bit_cast)
