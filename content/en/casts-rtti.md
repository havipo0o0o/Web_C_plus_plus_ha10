# Casts and RTTI
@hook C++ has four casts because "change the type" has four different meanings. Picking the right one shows that you know what you are telling the compiler, and when a cast is a sign of a wrong design.

## Overview

Memory only contains bits. The **type** tells the compiler what those bits mean: the same 4 bytes can be an integer, a real number or four characters. A **cast** is the request "treat this as another type".

But "treat as another type" can be four very different things:

- change the **value**: the number 3.7 becomes 3;
- move in the **class hierarchy**: "this animal is really a dog";
- take off the **read-only** label (`const`);
- keep the **bits** and read them with another meaning.

C uses one notation, `(T)x`, for all four. C++ split it into four keywords, so that readers understand your intention and the compiler can object when you do something other than what you said.

```map
static_cast :: Convert between related types. Your default choice.
dynamic_cast and RTTI :: Ask for the real type of an object at run time.
const_cast :: Add or remove const.
reinterpret_cast :: Read an address or bits as another type.
Strict aliasing and bit_cast :: Why you must not read a float through an int pointer.
C-style casts :: Why to avoid them.
```

Many conversions need no cast: `int` to `double` and `Dog*` to `Animal*` happen by themselves. Those are **implicit conversions**. Casts are for the conversions that the compiler does not dare to do on its own.

## 1. static_cast

### What it is

`static_cast<T>(x)` converts `x` to type `T` when the two types are **sensibly related**. All checks happen at compile time: for unrelated types the compiler refuses. Three common uses:

- number to number: `double` to `int`, `enum class` to `int`;
- moving in a class hierarchy: up to the base class (automatic anyway), or down to a derived class when **you guarantee** the type;
- `void*` back to its original type.

### How to use it

```cpp run
#include <iostream>

enum class Color { red = 1, green = 2 };
struct Animal { };
struct Dog : Animal { int tail = 1; };

int main() {
    int sum = 7, n = 2;
    std::cout << sum / n << " " << static_cast<double>(sum) / n << "\n";          // integer division, real division
    std::cout << static_cast<int>(3.9) << " " << static_cast<int>(-3.9) << "\n";  // cuts the fraction off, does not round
    std::cout << static_cast<int>(Color::green) << "\n";

    Dog d;
    Animal* a = &d;                        // up to the base class: automatic
    Dog* back = static_cast<Dog*>(a);      // down to the derived class: my promise
    std::cout << back->tail << "\n";
}
```
```output
3 3.5
3 -3
2
1
```

### Under the hood

- **Between numbers**: the CPU really executes an instruction, such as `cvttsd2si` for `double` to `int`. The bit pattern changes completely, because 3.0 and 3 are stored in totally different ways.
- **Between base and derived pointers**: usually no instruction at all, because the base part sits at the start of the object.
- **With multiple inheritance**: the part of the second base class lies in the middle of the object, so the compiler has to add an offset. The pointer **changes its value**:

```cpp run
#include <iostream>

struct A { int a = 1; };
struct B { int b = 2; };
struct D : A, B { int d = 3; };

int main() {
    D obj;
    B* pb = &obj;                                                     // convert to the second base class
    char* start = reinterpret_cast<char*>(&obj);
    std::cout << reinterpret_cast<char*>(pb) - start << "\n";         // pb is 4 bytes further
    std::cout << (static_cast<D*>(pb) == &obj) << "\n";               // static_cast subtracts it again
}
```
```output
4
1
```

### When to use it

By default, whenever you need a conversion. It also tells the reader: "losing the fraction here is intended".

### Common mistakes

**Casting down to the wrong class.** `static_cast` believes you. If your promise is false, nobody tells you at compile time, and using the pointer is UB:

```cpp bad run asan expect=runtime
#include <iostream>

struct Base { virtual ~Base() = default; };
struct A : Base { int x = 1; };
struct B : Base { int y[100] = {}; };

int main() {
    Base* p = new A;
    std::cout << static_cast<B*>(p)->y[50] << "\n";      // the real object is an A, not a B
    delete p;
}
```

UBSan catches this when the class has virtual functions. If you are not sure of the type, use `dynamic_cast` from the next part.

**A number that does not fit.** `static_cast<int>(1e20)` is UB because an `int` cannot hold it. Check the range before converting.

## 2. dynamic_cast and RTTI

### What it is

`dynamic_cast<Dog*>(p)` is a **question at run time**: "is the object that `p` points to really a `Dog`?". If so, you get a usable pointer. If not:

- with a **pointer** you get `nullptr`;
- with a **reference** it throws `std::bad_cast`, because there is no "null reference".

To be able to answer, the compiler attaches a piece of type information to every class with virtual functions, called **RTTI** (run-time type information). `typeid(x)` reads it too.

```diagram cast-check
1. An `Animal*` pointer currently points to a `Dog`.
2. `static_cast` believes you. If the type is right, all is well.
3. If the type is wrong, **nobody tells you**, and using the pointer is UB.
4. `dynamic_cast` follows the `vptr` to the type information, sees that it is not a `Cat` and returns `nullptr`.
```

### How to use it

```cpp run
#include <iostream>
#include <typeinfo>

struct Animal { virtual ~Animal() = default; };            // at least one virtual function is required
struct Dog : Animal { void bark() const { std::cout << "woof\n"; } };
struct Cat : Animal { };

void greet(Animal* a) {
    if (auto* d = dynamic_cast<Dog*>(a)) d->bark();        // ask and use in one line
    else std::cout << "not a dog\n";
}

int main() {
    Dog d;
    Cat c;
    greet(&d);
    greet(&c);

    Animal& r = d;
    std::cout << (typeid(r) == typeid(Dog)) << "\n";       // the real type of the object
    try {
        (void)dynamic_cast<Cat&>(r);
    } catch (const std::bad_cast&) {
        std::cout << "bad_cast\n";
    }
}
```
```output
woof
not a dog
1
bad_cast
```

`if (auto* d = dynamic_cast<Dog*>(a))` is the neatest form: the variable `d` can only be used in the branch where it is not null.

### Under the hood

It calls a library function: read the vptr, get to the type information of the real class, then walk the hierarchy looking for the requested type. That makes it much slower than a virtual call, around tens to hundreds of cycles, and the deeper the hierarchy the longer it takes.

It can also go **sideways**, from one base class to another base class of the same object. And `dynamic_cast<void*>(p)` returns the address of the start of the whole object.

Some projects switch RTTI off with `-fno-rtti` to get a smaller executable. Then downward `dynamic_cast` and `typeid` on polymorphic types are not available. Those projects usually store their own type code in the object.

### When to use it

- You really do not know the type. Always handle the failure branch.
- To ask whether an object has an extra, optional ability, as in `dynamic_cast<Saveable*>(plugin)`.

If the logic of the program already guarantees the type, use `static_cast` for speed and check in debug builds: `assert(dynamic_cast<Dog*>(a));`.

### Common mistakes

**Forgetting to check for null.** `dynamic_cast<Dog*>(a)->bark()` uses a null pointer when the object is not a `Dog`.

**A base class without virtual functions.** A downward `dynamic_cast` does not compile: without a vptr there is nothing to look up.

**`if` chains that ask for the type all over the place:**

```cpp bad
void feed(Animal* a) {
    if (auto* d = dynamic_cast<Dog*>(a)) d->eatBone();
    else if (auto* c = dynamic_cast<Cat*>(a)) c->eatFish();
    // adding Rabbit: remember to change this and every similar place
}
```

This is a sign that the base class **lacks a virtual function**. Add `virtual void eat() = 0;` to `Animal`, let every class handle its own part, and the caller is left with `a->eat();`. If the set of types is fixed and there are many operations, use `std::variant` or a Visitor: see [Strategy, State and Visitor](#/en/l/strategy-state-visitor).

## 3. const_cast

### What it is

`const_cast` does only one thing: add or **remove `const`** from the type of a pointer or reference. It changes no bits. None of the other three cast keywords can remove `const`.

The most important thing to remember: taking the read-only label off the **pointer** does not make the **object** writable. It is like peeling the "No entry" sign off a door. Whether the door is locked is another matter.

### How to use it

The most common valid use is calling an old C function that forgot `const`, when you know for sure that it changes nothing:

```cpp run
#include <cstddef>
#include <iostream>
#include <string>

std::size_t old_length(char* s) {                         // should have been const char*
    std::size_t n = 0;
    while (s[n] != '\0') ++n;
    return n;
}

std::size_t length(const std::string& s) {
    return old_length(const_cast<char*>(s.c_str()));      // that function only reads, so it is fine
}

int main() { std::cout << length("hello") << "\n"; }
```
```output
5
```

### When to use it

Rarely. Removing `const` is not wrong in itself. Writing through that pointer is also valid, **if the original object is not const** and you merely hold it through a const reference.

To update a cached value inside a `const` function, declare that member `mutable` instead of using `const_cast`.

### Common mistakes

**Writing to an object that really is const.** This is UB:

```cpp bad run asan expect=AddressSanitizer
#include <iostream>

const int limit = 5;                        // lives in read-only memory

int main() {
    int* p = const_cast<int*>(&limit);
    *p = 6;                                 // crashes here
    std::cout << limit << "\n";
}
```

A global `const` variable lives on a read-only memory page, so the write crashes the program. If `limit` were a local variable it would not crash, but it would usually still print 5: the compiler trusts that it is always 5 and has put the number 5 straight into every use.

## 4. reinterpret_cast

### What it is

`reinterpret_cast` tells the compiler: "keep the bits and from now on **treat them as another type**". It converts one pointer type to another, or between pointers and integers. It checks nothing and usually generates no machine instruction either.

### How to use it

The most common valid use is looking at the individual bytes of an object:

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    std::uint32_t n = 0x11223344;
    auto* bytes = reinterpret_cast<unsigned char*>(&n);     // unsigned char may look at the bytes of any object
    for (int i = 0; i < 4; ++i) std::cout << std::hex << int(bytes[i]) << " ";
    std::cout << "\n";

    auto addr = reinterpret_cast<std::uintptr_t>(&n);       // the address as a number
    std::cout << addr % 4 << "\n";                          // divisible by 4: n is properly aligned
}
```
```output
44 33 22 11 
0
```

The low byte `44` comes first: x86 and most ARM machines store numbers in **little endian** order.

### When to use it

Only at the lowest level: hardware registers at fixed addresses, operating system functions that take a `sockaddr*`, looking at raw bytes. Be suspicious when you see it in ordinary business code.

### Common mistakes

**Using it because "the other casts do not compile".** The compiler refuses in order to tell you that the two types are unrelated. It is usually right.

**Using it with multiple inheritance.** It does not add the offset as `static_cast` does, so the pointer refers to the wrong place:

```cpp bad
B* p = reinterpret_cast<B*>(&obj);     // still the address of the A part
B* q = static_cast<B*>(&obj);          // correct: 4 bytes were added
```

**Going through `void*` and taking out another type.** If a `Derived*` went in, it must come out as `static_cast<Derived*>`, not directly as a `Base*`. This trap is common when passing `this` to the callback of a C library.

## 5. Strict aliasing and bit_cast

### What it is

**Strict aliasing** is the rule that an object may only be accessed through **its own type**. Reading a `float` through an `int*` is UB, even though both have 4 bytes.

The exception: `char*`, `unsigned char*` and `std::byte*` may look at the bytes of any object. That is why the example in part 4 is valid.

When you really need the bits of a `float`, use **`std::bit_cast`** (C++20), or `memcpy` in any version. Both **copy** the bits into a new object of the right type instead of peeking into the old one.

### How to use it

```cpp run good
#include <bit>
#include <cstdint>
#include <cstring>
#include <iostream>

int main() {
    float f = 1.0f;
    // std::uint32_t bad = *reinterpret_cast<std::uint32_t*>(&f);      // UB

    std::uint32_t a;
    std::memcpy(&a, &f, sizeof a);                       // valid in every version
    std::uint32_t b = std::bit_cast<std::uint32_t>(f);   // C++20, also works in constexpr
    std::cout << std::hex << a << " " << (a == b) << "\n";
}
```
```output
3f800000 1
```

### Under the hood

Why does such an annoying rule exist? Because it helps optimization. The compiler may trust that two pointers of different types **do not point to the same place**, so it dares to keep values in registers:

```cpp asm
int f(int* i, float* x) {
    *i = 1;
    *x = 2.0f;
    return *i;          // returns 1 directly, without reading memory again
}
```

Press **View assembly** and look for the line `mov eax, 1`. If you deliberately make `i` and `x` point to the same place, the `-O2` build returns 1 and the `-O0` build returns another number. Many bugs that "only appear with optimization on" come from here.

A 4 byte `memcpy` does not cost a function call either. The compiler sees the small fixed size and replaces it with one `mov` instruction.

### When to use it

- Looking at the bits of a real number, writing hash functions: `std::bit_cast`.
- Reading numbers from a network packet or a file: `memcpy` from the byte array into a variable.

### Common mistakes

**"Same size, so the cast is fine."** The size does not matter. The rule is about types.

**Casting a byte array straight to a struct.** `auto* h = reinterpret_cast<Header*>(buffer);` is very common in network code. It breaks aliasing, and the address may not be aligned the way `Header` needs. Write `Header h; std::memcpy(&h, buffer, sizeof h);`.

Some large projects such as the Linux kernel choose to switch the rule off with the flag `-fno-strict-aliasing`.

## 6. C-style casts

### What it is

The notation `(T)x`, or `T(x)`. The compiler tries in turn: `const_cast`, then `static_cast`, then `reinterpret_cast`, possibly also dropping `const`. **It takes the first one that compiles**, and does not tell you which one it took.

### How to use it

```cpp bad run
#include <iostream>

struct Dog { int age = 3; };
struct Car { float speed = 1.5f; };

int main() {
    const Dog d;
    // compile error: exactly what I need to know
    Car* c = (Car*)&d;                     // silent: drops const and switches to an unrelated type
    std::cout << (c != nullptr) << "\n";
}
```
```output
1
```

One pair of parentheses did two dangerous things without any warning. Using `c->speed` afterwards is UB.

### When to use it

In C there is no alternative. In C++, avoid it. For a short number conversion write `double{n}`: the brace form **forbids** conversions that lose data (called *narrowing*). `int(x)`, on the other hand, is exactly the same as `(int)x`.

### Common mistakes

**Safe today, dangerous tomorrow.** `(Derived*)basePtr` is a `static_cast` when the compiler has seen the definition of `Derived`. If somebody removes the include and leaves only `class Derived;`, the same line silently becomes a `reinterpret_cast`, with a wrong address under multiple inheritance.

**Hard to find.** You cannot search a project for `(T)`, but you can search for `static_cast` at once. The long, ugly names are intentional. The flag `-Wold-style-cast` makes GCC report every C-style cast.

## 7. Putting it together

**The four casts side by side:**

| | Used for | Checked | When it is wrong |
|---|---|---|---|
| `static_cast` | related types | at compile time | casting down to the wrong class is UB |
| `dynamic_cast` | down or sideways in a hierarchy | at run time | `nullptr` or `std::bad_cast` |
| `const_cast` | adding, removing `const` | no | writing to a const object is UB |
| `reinterpret_cast` | re-reading bits, addresses | no | almost always UB |

**Casting down: `static_cast` or `dynamic_cast`?**

| | `static_cast` | `dynamic_cast` |
|---|---|---|
| Who guarantees the type | you | the program checks |
| Cost | almost 0 | tens to hundreds of cycles |
| Needs virtual functions | no | yes |
| Virtual inheritance | not possible | possible |

**What you want and what to use:**

| You want | Use |
|---|---|
| `double` to `int` on purpose | `static_cast<int>(x)` |
| `enum class` to a number | `std::to_underlying` (C++23) or `static_cast` |
| `void*` back to its type | `static_cast<T*>` |
| the bits of a `float` | `std::bit_cast` or `memcpy` |
| an address as an integer | `reinterpret_cast<std::uintptr_t>` |
| `shared_ptr<Base>` to `shared_ptr<Derived>` | `std::dynamic_pointer_cast` |

**An example with every cast in its right place.** A C library calls your function back and passes a `void*` and an array of bytes:

```cpp run
#include <cstdint>
#include <cstring>
#include <iostream>

enum class Kind : std::uint8_t { text = 1, number = 2 };

struct Handler    { virtual ~Handler() = default;    virtual void on(int value) = 0; };
struct Resettable { virtual ~Resettable() = default; virtual void reset() = 0; };        // an optional ability

struct Sum : Handler, Resettable {
    int total = 0;
    void on(int value) override { total += value; std::cout << "total " << total << "\n"; }
    void reset() override { total = 0; std::cout << "reset\n"; }
};

void callback(void* user, const unsigned char* buf) {
    auto* h = static_cast<Handler*>(user);                    // 1. back to exactly the type that went in
    auto kind = static_cast<Kind>(buf[0]);                    // 2. a number becomes an enum
    int value;
    std::memcpy(&value, buf + 1, sizeof value);               // 3. bytes become an int without breaking aliasing
    if (kind == Kind::number) h->on(value);
    if (auto* r = dynamic_cast<Resettable*>(h)) r->reset();   // 4. ask for the optional ability, sideways
}

int main() {
    unsigned char packet[5] = {2};
    int v = 40;
    std::memcpy(packet + 1, &v, sizeof v);

    Sum s;
    Handler* h = &s;             // convert to Handler* before it becomes a void*
    callback(h, packet);
}
```
```output
total 40
reset
```

Read the four numbered places again:

1. `main` passed in a `Handler*`, so a `Handler*` has to come out. Passing `&s` directly (a `Sum*`) and taking out a `Handler*` would break the rule, even if it happens to work because `Handler` comes first.
2. `buf[0]` is the number 2. `static_cast` says clearly that we mean to treat it as a `Kind`.
3. The next four bytes are an `int`, but they sit at an odd address. `memcpy` avoids both the aliasing and the alignment problem.
4. `Handler` knows nothing about `Resettable`. `dynamic_cast` asks the real object and finds the second base class.

## 8. Interview questions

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

## 9. Before you walk into the interview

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
