# struct, union and alignment
@hook Why does a struct with two `char`s and a `double` take 24 bytes? The question tests whether you know how a CPU reads memory, and the answer decides how much data fits in the cache.

## Overview

When you group variables into a `struct`, you expect its size to be their sum. Two `char`s (1 byte each) and a `double` (8 bytes) make 10 bytes. The compiler says 24:

```cpp run
#include <iostream>

struct Bad { char a; double b; char c; };       // 1 + 8 + 1 = 10?

int main() { std::cout << sizeof(Bad) << "\n"; }
```
```output
24
```

Where did the other 14 bytes go? The compiler inserted them for **alignment**, because a CPU likes to read data at "round" addresses. This lesson starts with the CPU's reasons, continues with the rules for computing sizes, and ends with the tools that control them.

```map
struct :: Groups variables into a new type.
Alignment :: Every type demands a certain kind of address.
Padding :: Filler bytes that provide the alignment, and how to compute sizeof.
alignas and pack :: Demand more alignment, or remove the padding.
Bit-fields :: Pack a few bits into one number.
union :: Several members share the same place.
```

## 1. struct

### What it is

A `struct` groups related variables into **one new type**. The members lie in memory **in the order you declare them**, at increasing addresses.

### How to use it

```cpp run
#include <iostream>
#include <string>

struct Player {
    std::string name;
    int score = 0;                              // default value
    void add(int n) { score += n; }             // has functions, like a class
    bool operator==(const Player&) const = default;     // compares member by member
};

struct Empty {};

int main() {
    Player p{"Ann", 5};                         // initialized in declaration order
    p.add(3);
    Player q = p;                               // copies everything
    std::cout << q.score << " " << (p == q) << " " << sizeof(Empty) << "\n";
}
```
```output
8 1 1
```

**How does `struct` differ from `class`?** In C++ only the defaults differ: `struct` is `public`, `class` is `private` (for members and for inheritance). Everything else is identical. The usual habit: `struct` for simple bundles of data, `class` when there are rules to protect.

### Under the hood

Member names exist only at compile time. `p.score` becomes "the address of `p` plus 32 bytes". That fixed distance is called the **offset**, and `offsetof(Player, score)` shows it.

An empty class has a `sizeof` of 1, not 0, so that two different objects always have different addresses. When it is used as a base class, that empty part is usually dropped and costs nothing.

### Common mistakes

**Uninitialized members.** With `struct P { int x; }; P p;`, `p.x` is garbage. Give members a default value in the struct, or write `P p{};`.

## 2. Alignment

### What it is

The **alignment** of a type is the number that must **divide** the address of every object of that type. `alignof(int)` is usually 4: an `int` may only live at address 0, 4, 8, 12... `alignof(double)` is usually 8. For `char` it is 1, so anywhere is fine.

```diagram align-access
1. A CPU does not read odd bytes one by one. Picture memory as 8 byte drawers, and the CPU always takes a whole drawer.
2. A `double` at address 8 fits exactly in one drawer: one read.
3. A `double` at address 5 straddles two drawers. It takes two reads and some gluing, and some CPUs simply refuse.
```

### How to use it

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    std::cout << alignof(char) << " " << alignof(short) << " " << alignof(int) << " " << alignof(double) << "\n";

    double d = 0;
    auto address = reinterpret_cast<std::uintptr_t>(&d);    // look at the address as a number
    std::cout << address % alignof(double) << "\n";         // always divisible
}
```
```output
1 2 4 8
0
```

### Under the hood

The 8 byte drawer is a simplified picture. On today's CPUs the real unit is the 64 byte cache line:

- An aligned value never straddles two cache lines, so one read is enough.
- On x86-64 a misaligned read still works and is hardly slower, unless it crosses a cache line or page boundary.
- Some other CPUs, and some vector instructions, raise an error on a misaligned read.
- Atomic operations are only guaranteed on aligned addresses.

Ordinary variables, `new` and `malloc` all give you addresses that are aligned for the usual types. You only meet a misaligned address when you cast pointers yourself.

### Common mistakes

**Casting any address to a pointer to a larger type.** Reading 4 bytes from the middle of a network packet:

```cpp bad
int n = *reinterpret_cast<const int*>(buffer + 5);     // misaligned address: UB on every CPU

int m;
std::memcpy(&m, buffer + 5, sizeof m);                 // correct, and still one instruction
```

Even when the CPU allows misaligned reads, C++ treats this as UB, because the compiler may assume that an `int*` is always aligned.

## 3. Padding

### What it is

**Padding** is the filler the compiler inserts in the middle or at the end of a struct so that every member is aligned. You cannot use those bytes, and their values are arbitrary.

### How to use it

Compute `sizeof` by hand in three steps:

1. Put each member at the next position **divisible by its alignment**. The bytes you skip are padding.
2. The alignment of the struct is the **largest** alignment among its members.
3. Round the size up to a multiple of that number.

```diagram struct-padding
1. Each row is 8 bytes. `b` must start at an offset divisible by 8, so 7 bytes of padding come before it. The end gets 7 more so that the next element of an array is aligned too.
2. Order the members from largest to smallest: the same data now takes 16 bytes.
```

Work out these three structs yourself, then run the code to compare:

```cpp run
#include <cstddef>
#include <iostream>

struct Bad  { char a; double b; char c; };          // a at 0, b at 8, c at 16, rounded up to 24
struct Good { double b; char a; char c; };          // b at 0, a at 8, c at 9, rounded up to 16
struct Mix  { char a; short b; int c; char d; };    // a at 0, b at 2, c at 4, d at 8, rounded up to 12

int main() {
    std::cout << sizeof(Bad) << " " << offsetof(Bad, b) << " " << offsetof(Bad, c) << "\n";
    std::cout << sizeof(Good) << " " << alignof(Good) << "\n";
    std::cout << sizeof(Mix) << " " << offsetof(Mix, b) << " " << offsetof(Mix, c) << "\n";
}
```
```output
24 8 16
16 8
12 2 4
```

### Under the hood

Why is there padding at the **end** too? Because of arrays. In `Bad arr[2]` the second element comes right after the first. If `sizeof` were 17, `arr[1].b` would be at offset 25, misaligned. Rounding up to 24 keeps every element aligned.

The compiler **may not reorder** the members to save space, because the standard requires addresses to follow the declaration order. That is your job.

### When to use it

Care about padding when you have millions of objects. Ordering members **from largest to smallest** is the easiest fix. For 10 million objects, going from 24 to 16 bytes saves 80 MB, and since more objects fit in each cache line, walking through them is faster too.

### Common mistakes

**Comparing two structs with `memcmp`.** Padding bytes are arbitrary, so equal objects may compare as different:

```cpp run bad
#include <cstring>
#include <iostream>

struct P { char a; int b; };                          // 3 padding bytes after a

int main() {
    alignas(P) unsigned char m1[sizeof(P)], m2[sizeof(P)];
    std::memset(m1, 0x00, sizeof m1);
    std::memset(m2, 0xFF, sizeof m2);                 // make the padding differ on purpose
    char a = 1; int b = 2;
    std::memcpy(m1, &a, 1); std::memcpy(m1 + offsetof(P, b), &b, 4);
    std::memcpy(m2, &a, 1); std::memcpy(m2 + offsetof(P, b), &b, 4);
    std::cout << (std::memcmp(m1, m2, sizeof(P)) == 0) << "\n";   // 0 although a and b are equal
}
```
```output
0
```

Write `bool operator==(const P&) const = default;` and the compiler compares member by member.

**Writing a struct straight to a file or a network.** The receiver may have different alignment, byte order or type sizes. On top of that, padding bytes may carry old sensitive data. Write field by field.

## 4. alignas and pack

### What it is

Two tools that pull in opposite directions:

- `alignas(N)`: demand **stricter** alignment than the default.
- `#pragma pack(1)`: **remove the padding** so members sit side by side. This is a compiler extension, not standard C++.

### How to use it

```cpp run
#include <iostream>

struct alignas(64) Counter { long value = 0; };     // each counter gets a whole cache line

#pragma pack(push, 1)
struct Header { char type; int length; };           // matches an existing format: 5 bytes
#pragma pack(pop)

int main() {
    std::cout << sizeof(Counter) << " " << sizeof(Counter[2]) << "\n";
    std::cout << sizeof(Header) << " " << alignof(Header) << "\n";
}
```
```output
64 128
5 1
```

### When to use it

- `alignas(64)`: two threads write two different variables. When both sit in one cache line they slow each other down (*false sharing*), and putting them on separate lines fixes it. See [Caches and pipelines](#/en/l/cpu-cache).
- `alignas` is also used for buffers for vector instructions, and for raw memory before placement new.
- `pack`: only when you must match an existing binary format.

### Common mistakes

**Taking a pointer or reference to a member of a packed struct.** `int& len = h.length;` refers to a misaligned address. Reading `h.length` directly is fine, because the compiler knows it is misaligned and generates suitable code.

**`alignas(64)` on every struct.** An 8 byte object grows to 64 bytes and the cache holds eight times fewer. Use it only for data that several threads write.

## 5. Bit-fields

### What it is

A member declared to be only a few **bits** long. Several of them are packed into one number.

### How to use it

```cpp run
#include <iostream>

struct Date {
    unsigned day   : 5;         // 0 to 31
    unsigned month : 4;         // 0 to 15
    unsigned year  : 12;        // 0 to 4095
};

int main() {
    Date d{14, 7, 2025};
    std::cout << d.day << " " << d.month << " " << d.year << " " << sizeof(d) << "\n";
}
```
```output
14 7 2025 4
```

The three numbers need only 21 bits and fit in 4 bytes instead of 12.

### Under the hood

A CPU cannot read single bits. To read `month`, the compiler generates code that loads the whole number, shifts right by 5 and keeps 4 bits. Writing means load, modify, store. So bit-fields save memory but cost extra instructions.

### When to use it

Millions of objects with a few small flags, or several small values packed in one number.

### Common mistakes

**Using bit-fields to match a hardware register or a packet.** The order of the bits is up to the compiler, the standard promises nothing. Shifts and masks are reliable.

**Two threads writing two adjacent bit-fields.** They are in the same memory location, so this is a data race even though they look like two variables.

**Taking the address.** `&d.day` does not compile, because addresses only go down to bytes.

## 6. union

### What it is

It looks like a struct, but its members **share the same memory**. Only **one** member is alive at a time. Its size is that of the largest member, rounded up for alignment.

```diagram union-share
1. `struct`: every member has its own place. All of them are alive.
2. `union`: all members start at the same address. Writing `d` overwrites `i`.
3. `std::variant` is a union plus a cell that remembers **which type it holds**, so you cannot read the wrong one.
```

### How to use it

```cpp run
#include <cstdint>
#include <iostream>
#include <string>
#include <variant>

union U { std::int32_t i; double d; char c[5]; };

int main() {
    std::cout << sizeof(U) << "\n";                 // as large as the double

    std::variant<int, double, std::string> v = 2.5;             // holds a double
    std::cout << v.index() << " " << std::get<double>(v) << "\n";
    v = std::string("hi");                                      // switches to a string, cleans up the old value
    if (auto* s = std::get_if<std::string>(&v)) std::cout << *s << "\n";
}
```
```output
8
1 2.5
hi
```

A `union` does not remember which member you wrote, so you must keep a separate variable for that. `std::variant` remembers for you, and reading the wrong type throws instead of being UB.

### When to use it

In new code, almost always use `std::variant`. You still find `union` in C libraries, embedded systems and inside libraries: `std::string` uses one to keep short strings inside the object.

### Common mistakes

**Writing one member and reading another.** Allowed in C, UB in C++. To look at the bits of a number as another type, use `std::bit_cast` (C++20) or `memcpy`:

```cpp run good
#include <bit>
#include <cstdint>
#include <iostream>

int main() {
    std::cout << std::hex << std::bit_cast<std::uint32_t>(1.0f) << "\n";    // the bits of 1.0
}
```
```output
3f800000
```

**Putting a `std::string` in a union.** The compiler does not know which member is alive, so it does not call the constructor and destructor. You would have to do it by hand. Use `std::variant`.

## 7. Putting it together

| | `struct` | `union` | `std::variant` |
|---|---|---|---|
| Members alive at once | all | one | one |
| Size | sum plus padding | largest member, rounded | largest plus an index, rounded |
| Knows which type it holds | not needed | you must remember | built in |
| Can hold a `std::string` | yes | you call the constructor and destructor | yes |

**Reading binary data from a network correctly.** This task combines everything: alignment, padding and byte order. Do not cast the buffer pointer to a struct pointer. Extract field by field:

```cpp run
#include <cstdint>
#include <iostream>
#include <span>

struct Packet { std::uint8_t type; std::uint16_t port; std::uint32_t length; };

std::uint32_t read(std::span<const std::uint8_t> b, std::size_t at, int bytes) {
    std::uint32_t v = 0;
    for (int i = 0; i < bytes; ++i) v = v << 8 | b[at + i];     // the most significant byte comes first
    return v;
}

int main() {
    const std::uint8_t raw[] = {7, 0x1F, 0x90, 0, 0, 1, 0};     // 7 bytes in a row, no padding
    Packet p;
    p.type = raw[0];
    p.port = static_cast<std::uint16_t>(read(raw, 1, 2));       // offset 1 is misaligned, reading byte by byte is fine
    p.length = read(raw, 3, 4);
    std::cout << int(p.type) << " " << p.port << " " << p.length << " " << sizeof(Packet) << "\n";
}
```
```output
7 8080 256 8
```

The packet is 7 bytes long while `Packet` is 8, because one padding byte follows `type`. With a direct cast, both `port` and `length` would be wrong.

**How do you design data for millions of objects?**

1. Order members from largest to smallest to reduce padding.
2. Use types that are just large enough: `std::uint8_t`, `float`, 32 bit indexes instead of 64 bit pointers.
3. Separate what is used often from what is used rarely, so the cache holds only what you need.
4. If each pass reads a single field, store every field in its own array.

**In short:** `sizeof` is the sum plus padding, the declaration order decides the padding, and `memcmp` or `memcpy` of a whole struct to the outside world is a trap.

## 8. Interview questions

### [sa-struct-class] [fresher] What is the difference between struct and class in C++?
@short
Only the default access: a struct is public and a class is private, and default inheritance follows the same rule. Everything else is identical; a struct can have constructors, virtual functions and inheritance. By convention I use a struct for plain data and a class when there is a condition to protect.
@detail
C is different: there a struct has no member functions and no access control.
@follow Do they have different memory layouts? :: No. Only the members decide the layout, not the struct or class keyword.
@trap Saying "structs live on the stack and classes on the heap". That is C#.
@key
- public versus private by default
- default inheritance
- otherwise the same

### [sa-sizeof] [fresher] Why is sizeof a struct larger than the sum of its members?
@short
Because the compiler inserts padding so that each member sits at an address divisible by its alignment, which lets the CPU read it quickly and correctly. For example, char, double, char takes 24 bytes, not 10. Ordering the members from largest to smallest reduces the padding; here it becomes 16.
@detail
Step by step: `a` is at 0; `b` needs a multiple of 8, so it is at 8; `c` is at 16; the total is 17, rounded up to a multiple of 8, which is 24.
@follow Why is there padding at the end too? :: So that in an array the second element also starts at an aligned address.
@trap Saying "sizeof is the sum of the members".
@key
- padding for alignment
- rounding at the end
- order from largest to smallest

### [sa-union] [junior] What is a union, and when do you use one?
@short
It is a type whose members share the same memory, so its size is that of the largest member and only one member is valid at a time. It saves memory when you need just one of several types. Since C++17 I use std::variant instead, because it remembers which type it holds and destroys it correctly.
@detail
If a union has a member such as `std::string`, you must construct it with placement new and call its destructor yourself.

`std::string` itself often uses a union inside to store short strings in place.
@follow Can you use a union to look at the bits of a float? :: In C++ that is UB, although GCC allows it. Use std::bit_cast or memcpy; the compiler generates the same instruction.
@trap Saying you may read any member because they share the memory.
@key
- shared memory
- one member alive at a time
- std::variant is safer

### [sa-empty] [junior] What is the sizeof of an empty class, and why?
@short
At least 1, and in practice exactly 1, because two different objects must have different addresses. As a base class, though, the empty part can take 0 bytes, which is called the empty base optimization. That is why a unique_ptr with the default deleter is only as big as a pointer.
@detail
An otherwise empty class with a virtual function also has a vtable pointer, so it is 8 bytes on a 64-bit machine.

C++20 adds `[[no_unique_address]]` so that empty members need no space either.
@follow Do member functions make an object bigger? :: No. Their code is in the text segment and is shared. Only the first virtual function adds one pointer.
@trap Answering 0.
@key
- it is 1 because addresses must differ
- empty base optimization
- 8 with a virtual function

### [sa-memcmp] [middle] What is wrong with comparing two structs using memcmp?
@short
Padding bytes can hold anything, so two structs with equal members can still differ in bytes. Floating point is wrong too: 0.0 equals minus 0.0 but the bits differ, and NaN is the opposite case. Pointers are only compared by address. I use the defaulted comparison operator from C++20, or compare member by member.
@detail
For the same reason, hashing a whole struct byte by byte is wrong: two equal keys can give two different hashes.

`std::has_unique_object_representations_v<T>` tells you that a type has no padding.
@follow What is the risk of writing a padded struct to a file? :: You may leak old data that was sitting in the padding, and the file becomes unreadable when the layout changes.
@trap Saying "initializing with {} guarantees the padding is zero".
@key
- padding holds arbitrary bytes
- 0.0 and NaN
- defaulted operator==
- hashing breaks too

### [sa-alignas] [middle] What is alignas for? Give an example.
@short
It asks for a stricter alignment than the default. Two common cases: aligning to 32 bytes for data used by vector instructions, and aligning to 64 bytes so that two variables written by two threads are not on the same cache line, which avoids false sharing. The price is extra memory for padding.
@detail
Since C++17 `new` respects over-aligned types as well. Before that you needed `aligned_alloc` or `posix_memalign`.

`alignas` can only increase the alignment, never reduce it.
@follow What alignment does malloc guarantee? :: Enough for every basic type, which is 16 bytes on x86-64 Linux. Use aligned_alloc for more.
@trap Confusing `alignas` with `#pragma pack`. One increases alignment, the other removes padding.
@key
- increases alignment
- vector instructions, false sharing
- costs extra memory

### [sa-wire] [senior] You receive binary data from the network. Should you cast the buffer pointer to a struct pointer?
@short
No. There are four problems: the buffer may not be aligned, padding differs between compilers, the byte order may be different, and the cast breaks strict aliasing. I read each field with memcpy, convert the byte order, and check the length before reading.
@detail
A safe pattern for integers that does not depend on the machine's byte order:

`v = b[0] | b[1] << 8 | b[2] << 16 | uint32_t(b[3]) << 24;`

Compilers recognize it and turn it into a single load. Larger projects should use a format with generated code, such as Protocol Buffers or FlatBuffers.
@follow Is a memcpy per field slow? :: No. For a small fixed size the compiler replaces it with one mov instruction.
@trap Suggesting that `#pragma pack(1)` plus a pointer cast is enough.
@key
- alignment, padding, byte order, aliasing
- memcpy each field
- check the length first
- a format with a schema

### [sa-aos-soa] [senior] How do you design the layout for millions of objects?
@short
I start from how the data is accessed. If the hot loop reads only one or two fields, I split each field into its own array, so every cache line loaded is full of useful data. If all fields are always used together, I keep the struct, order the members from largest to smallest, and move rarely used parts elsewhere.
@detail
Example: a 64-byte object where you need only 4 bytes of position. An array of structs loads 16 times more than needed. Separate arrays also help the compiler vectorize.

Smaller types help too: a `uint32_t` index instead of an 8-byte pointer, or `enum class : uint8_t` instead of `int`.
@follow What are the downsides of separate arrays? :: The code is harder to read, the arrays must be kept in sync, and it is slower when you need random access to every field of one object.
@trap Optimizing the layout without measuring or without knowing the access pattern.
@key
- follow the access pattern
- array of structs versus struct of arrays
- cache lines full of useful data
- measure first

## 9. Before you walk into the interview

**Five things to remember**

1. A member goes at an offset divisible by its alignment; the end of the struct is rounded too.
2. `char, double, char` is 24 bytes; reordered it is 16.
3. `struct` and `class` differ only in default access and inheritance.
4. Do not `memcmp` structs, and do not cast a buffer to a struct.
5. To view bits as another type use `std::bit_cast`, not a union.

**Useful phrases**

| Term | How to use it |
|---|---|
| alignment | An 8-byte alignment means the address is a multiple of eight. |
| padding | The compiler inserts padding between the members. |
| layout | Reordering the members gives a smaller layout. |
| cache line | Two threads writing the same cache line slow each other down. |
| endianness | Convert the endianness when reading from the network. |

**Further reading:** [Objects and alignment](https://en.cppreference.com/w/cpp/language/object) · [std::bit_cast](https://en.cppreference.com/w/cpp/numeric/bit_cast) · [std::variant](https://en.cppreference.com/w/cpp/utility/variant)
