# struct, union and alignment
@hook Why does a struct with two `char`s and one `double` take 24 bytes? The question checks whether you know how a CPU reads memory, and the answer decides how much data fits in the cache.

## 1. Definition and how it works

- **Alignment** of a type `T`: the address of every `T` object must be divisible by `alignof(T)`. Usually `alignof(int)` is 4 and `alignof(double)` is 8.
- **Padding**: extra bytes the compiler inserts inside or at the end of a struct so that every member is aligned.
- **union**: its members share the same memory, and only one member is alive at a time.

Three rules for working out `sizeof`:

1. Each member goes at an offset divisible by its own alignment.
2. A struct's alignment is the largest alignment among its members.
3. `sizeof` is rounded up to a multiple of the struct's alignment, so that arrays of it stay aligned.

```diagram struct-padding
1. Each row is 8 bytes. `b` must start at an offset divisible by 8, so 7 bytes of padding come before it. The end gets 7 more so that the next element of an array is aligned too.
2. Order the members from largest to smallest: the same data now takes 16 bytes.
```

```cpp run
#include <cstddef>
#include <iostream>

struct Bad  { char a; double b; char c; };
struct Good { double b; char a; char c; };
struct Mix  { char a; short b; int c; char d; };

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

### Under the hood: why does the CPU want alignment?

- An aligned value never straddles two cache lines, so a single read is enough.
- On x86-64 a misaligned read usually works and is barely slower, unless it crosses a cache line or a page.
- On some other CPUs, or with vector instructions that require alignment, a misaligned read faults immediately.
- Atomic operations are only guaranteed when the address is aligned.

In C++, accessing an object through a misaligned pointer is **UB** on every CPU, because the compiler may assume it is aligned.

### Under the hood: union and `std::variant`

```cpp run
#include <cstdint>
#include <iostream>
#include <variant>

union U { std::int32_t i; double d; char c[5]; };

int main() {
    std::cout << sizeof(U) << "\n";                 // as big as the largest member, rounded

    std::variant<int, double> v = 2.5;              // a union that remembers its type
    std::cout << v.index() << " " << std::get<double>(v) << " " << sizeof(v) << "\n";
}
```
```output
8
1 2.5 16
```

A `variant` needs extra space to record which type it holds. In return, reading the wrong type throws an exception instead of being UB.

## 2. Usage and pitfalls

- With millions of objects, order the members from largest to smallest.
- When two threads write two different variables, separate them into two cache lines with `alignas(64)`.
- When you need a fixed layout for a file or the network, write each field, not the whole struct.

### Mistake 1: comparing structs with `memcmp`

```cpp run bad
#include <cstring>
#include <iostream>

struct P { char a; int b; };

int main() {
    alignas(P) unsigned char m1[sizeof(P)], m2[sizeof(P)];
    std::memset(m1, 0x00, sizeof m1);
    std::memset(m2, 0xFF, sizeof m2);                 // different padding bytes
    char a = 1; int b = 2;
    std::memcpy(m1, &a, 1); std::memcpy(m1 + offsetof(P, b), &b, 4);
    std::memcpy(m2, &a, 1); std::memcpy(m2 + offsetof(P, b), &b, 4);
    std::cout << (std::memcmp(m1, m2, sizeof(P)) == 0) << "\n";   // 0 although a and b are equal
}
```
```output
0
```

Padding bytes can hold any value. Compare member by member, or let the compiler do it: `bool operator==(const P&) const = default;` (C++20).

### Mistake 2: reading a different union member

Writing `u.d` and then reading `u.i` is UB in C++ (it is allowed in C). To view the bits as another type, use `std::bit_cast` (C++20) or `memcpy`.

```cpp run good
#include <bit>
#include <cstdint>
#include <iostream>

int main() {
    std::cout << std::hex << std::bit_cast<std::uint32_t>(1.0f) << "\n";
}
```
```output
3f800000
```

### Mistake 3: overusing `#pragma pack`

Removing the padding leaves members misaligned. Taking the address of such a member, or a reference to it, and using it is UB, and slow on some CPUs. Use it only when you must match an existing format.

### Mistake 4: relying on bit-field order

`unsigned flag : 1;` saves space, but the order of the bits is up to the compiler, and you cannot take its address. For hardware registers, shifts and masks are more reliable.

## 3. Comparison

| | `struct` | `union` | `std::variant` |
|---|---|---|---|
| Members alive at once | all | one | one |
| Size | the sum plus padding | the largest member, rounded | the largest + an index, rounded |
| Knows which type it holds | not needed | you keep track | built in |
| Can hold a `std::string` | yes | you call constructor and destructor | yes |

| | `struct` | `class` |
|---|---|---|
| Default access | public | private |
| Default inheritance | public | private |
| Everything else | identical | identical |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
