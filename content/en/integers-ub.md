# Number types and undefined behavior
@hook Why is `-1 < 1u` false, and why may the compiler delete your overflow check? No other topic produces more "guess the output" questions.

## Overview

Integers in mathematics are endless. Integers in a computer are not: every variable has a fixed number of bits, for example `int` usually has 32. Three questions follow:

- How do you store a negative number in bits?
- What happens when a result is too big to fit?
- When you add or compare two variables of different types, which type does the work?

C++ often answers differently from what newcomers expect. Guess these three lines before reading on:

```cpp
std::cout << (-1 < 1u);                 // not 1
std::cout << (0.1 + 0.2 == 0.3);        // not 1
int x = 2147483647; ++x;                // must never happen
```

After this lesson you can explain all three.

```map
Sizes of the number types :: How many bits each type has, what the standard promises and what it does not.
Signed numbers and two's complement :: How the machine stores negative numbers.
Unsigned numbers :: No negative values, and running out of room wraps around.
Implicit conversions :: The compiler changes types before computing. The source of most bugs.
Undefined behavior :: Break the rule and the standard promises nothing.
Floating point :: Why 0.1 + 0.2 is not 0.3.
```

## 1. Sizes of the number types

### What it is

The number of bits decides which values a type can hold. N bits give 2^N different values. For example 8 bits give 256: from 0 to 255 when unsigned, from -128 to 127 when signed.

The surprise: the C++ standard does **not** say that `int` has 32 bits. It only sets a minimum, and the platform decides the real number:

| Type | The standard guarantees | 64 bit Linux, macOS | 64 bit Windows |
|---|---|---|---|
| `char` | at least 8 bits | 8 | 8 |
| `short` | at least 16 bits | 16 | 16 |
| `int` | at least 16 bits | 32 | 32 |
| `long` | at least 32 bits | **64** | **32** |
| `long long` | at least 64 bits | 64 | 64 |

The `long` row causes the most trouble: the same code holds huge numbers on Linux and overflows at 2 billion on Windows.

### How to use it

```cpp run
#include <cstdint>
#include <iostream>
#include <limits>

int main() {
    std::cout << sizeof(char) << " " << sizeof(int) << " " << sizeof(long long) << "\n";   // in bytes
    std::cout << std::numeric_limits<int>::min() << " " << std::numeric_limits<int>::max() << "\n";

    std::int64_t big = 3'000'000'000;       // exactly 64 bits everywhere, ' is only for readability
    std::cout << big << "\n";
}
```
```output
1 4 8
-2147483648 2147483647
3000000000
```

- `sizeof` returns a number of **bytes**. `sizeof(char)` is always 1.
- `std::numeric_limits<T>` tells you the smallest and largest value of type `T`.
- `std::int32_t`, `std::uint64_t` and friends in `<cstdint>` have **exactly** the number of bits in their name.

### When to use it

- Counting and everyday arithmetic: `int`.
- Values that may exceed 2 billion (money, time in milliseconds, the product of two `int`s): `std::int64_t`.
- Writing to files, sending over a network, hardware registers: always a type with the bit count in its name, because both sides must agree.

### Common mistakes

**Using `long` for large numbers.** On Windows it has only 32 bits. Use `long long` or `std::int64_t`.

**Assuming `char` is always signed.** It usually is on x86, and is not on ARM Linux. For raw bytes use `unsigned char`, `std::uint8_t` or `std::byte`.

**Printing a `std::uint8_t`.** It is really an `unsigned char`, so `cout` prints a **character** instead of a number. Write `static_cast<int>(x)`.

## 2. Signed numbers and two's complement

### What it is

Bits are only 0 and 1, there is no minus sign. Computers use a scheme called **two's complement** for negative numbers. Since C++20 the standard requires it for every signed integer type.

To get `-5`: write 5, **flip every bit**, then **add 1**.

```diagram twos-complement
1. The number 5 in 8 bits.
2. Two's complement negation: flip every bit and add 1.
3. The same bits read as signed give -5, and read as unsigned give 251.
4. In hardware, the largest number plus 1 gives the smallest one. But in C++ `int` overflow is UB, so you must not rely on it.
```

A quick way to read it: the leftmost bit carries a **negative** value. With 8 bits it is worth -128 instead of +128. So `11111011` is -128 + 64 + 32 + 16 + 8 + 2 + 1 = -5.

### How to use it

```cpp run
#include <bitset>
#include <iostream>

int main() {
    signed char x = -5;
    std::cout << std::bitset<8>(static_cast<unsigned char>(x)) << "\n";     // the bits of -5

    std::cout << -7 / 2 << " " << -7 % 2 << "\n";     // division truncates toward 0, the remainder follows the dividend
    std::cout << (-8 >> 1) << "\n";                   // a right shift keeps the sign: halves it
}
```
```output
11111011
-3 -1
-4
```

`-7 / 2` gives `-3`, not `-4`: C++ drops the fraction, which rounds **toward 0**. The remainder follows so that `(-7 / 2) * 2 + (-7 % 2)` is still `-7`.

### Under the hood

Why two's complement and not simply one bit for the sign? For two reasons:

1. **One adder handles every case.** `5 + (-5)` is `00000101 + 11111011 = 1 00000000`. The ninth bit is dropped because there is no room, and 0 remains. The CPU need not know whether numbers are signed, it is the same `add` instruction.
2. **There is only one zero.** A sign bit would give both +0 and -0.

As a consequence the range is **lopsided by one**: 8 bits go from -128 to +127. The smallest number has no positive counterpart.

### Common mistakes

**Testing for odd with `x % 2 == 1`.** For `x = -3` the remainder is `-1`, so the test fails. Write `x % 2 != 0`.

**`std::abs` of the smallest number.** `std::abs(INT_MIN)` should be 2147483648, but `int` stops at 2147483647. The result is an overflow, which is UB.

## 3. Unsigned numbers

### What it is

An `unsigned` type only has values from 0 up. The same 32 bits now cover 0 to 4294967295. When it runs out of room it **wraps around** like a clock: past the largest value you are back at 0, and below 0 you land on the largest value. The standard defines this, so it is not an error. In mathematical terms, arithmetic is done modulo 2^N.

### How to use it

```cpp run
#include <iostream>

int main() {
    unsigned a = 0;
    std::cout << a - 1 << "\n";                 // below 0: wraps to the largest value

    unsigned flags = 0b0101;                    // switches packed into bits
    flags |= 0b0010;                            // turn bit 1 on
    flags &= ~0b0001u;                          // turn bit 0 off
    std::cout << flags << " " << ((flags >> 2) & 1u) << "\n";   // read bit 2
}
```
```output
4294967295
6 1
```

`flags` starts as `0101`. Turning on bit 1 gives `0111`, turning off bit 0 gives `0110`, which is 6.

### When to use it

When you care about the **bits** and not the number: flags, hash codes, encryption, protocol data. Do not use `unsigned` just to say "this is never negative": it does not stop anybody from passing a negative number, it only turns that number into a huge one.

### Common mistakes

**A backwards loop that never ends.** `i >= 0` is always true for an unsigned number:

```cpp bad
for (std::size_t i = v.size() - 1; i >= 0; --i)     // endless, then out of bounds
    std::cout << v[i];

for (std::size_t i = v.size(); i-- > 0;)            // correct: compare first, then decrement
    std::cout << v[i];
```

**`v.size() - 1` for an empty vector.** `size()` returns an unsigned value, so `0 - 1` becomes 18446744073709551615. Then `if (i < v.size() - 1)` is always true. Write `if (i + 1 < v.size())`.

## 4. Implicit conversions

### What it is

A CPU can only add or compare two numbers of the **same type**. When you write `a + b` with two different types, the compiler converts them to a common type first, without asking. Learn two rules by heart:

1. **Integer promotion**: types smaller than `int`, such as `char`, `short` and `uint8_t`, become `int` before any arithmetic.
2. **Mixing signed and unsigned** of the same size: the **signed one is converted to unsigned**.

The second rule explains `-1 < 1u`:

```diagram sign-convert
1. You compare an `int` with an `unsigned`. Two different types, so they cannot be compared yet.
2. The compiler converts `x` to `unsigned`. The bits **stay the same**, only the reading changes: -1 becomes 4294967295.
3. The comparison that really runs is 4294967295 < 1, so the result is `false`.
```

### How to use it

```cpp run
#include <cstdint>
#include <iostream>
#include <utility>

int main() {
    std::uint8_t a = 200, b = 100;
    std::cout << a + b << "\n";                         // promoted to int, then added
    std::uint8_t c = static_cast<std::uint8_t>(a + b);  // stored back into 8 bits
    std::cout << static_cast<int>(c) << "\n";
    std::cout << ~a << "\n";                            // promoted first, then flipped

    int x = -1;
    unsigned y = 1;
    std::cout << (static_cast<unsigned>(x) < y) << "\n";    // exactly what x < y does silently
    std::cout << std::cmp_less(x, y) << "\n";               // compares the mathematical values
}
```
```output
300
44
-201
0
1
```

Line by line:

- `a + b` gives 300 although both have only 8 bits, because the addition is done in `int`.
- Storing it back into a `uint8_t` keeps only the last 8 bits: 300 - 256 = 44.
- `~a`: `a` becomes the `int` `000...011001000`, and flipping all 32 bits gives a negative number, -201. For an 8 bit result you must cast back: `static_cast<std::uint8_t>(~a)` is 55.

### Under the hood

Converting `int` to `unsigned` of the same size costs the CPU nothing: the bits do not change. The difference is which **comparison instruction** the compiler picks. On x86 a signed comparison uses `jl`, an unsigned one uses `jb`.

Converting to a smaller type cuts off the high bits. Converting to a larger type inserts bits: copies of the sign bit for signed numbers, zeros for unsigned ones.

### Common mistakes

**Multiplying first and converting later.** The type of the variable that receives the result has no influence on how the right side is computed:

```cpp bad
int w = 100000, h = 100000;
long long bad = w * h;              // multiplied as int, overflows before the assignment
long long good = 1LL * w * h;       // 1LL lifts the whole computation to 64 bits
```

**Comparing an `int` with `v.size()`.** `size()` is unsigned, so `int i = -1; i < v.size()` is false. Turn on `-Wall` to get a warning, and use `std::ssize(v)` (C++20) when you need a signed size.

**Losing data silently.** `int n = 3.9;` gives 3. With braces, `int n{3.9};` is a compile error, because braces forbid conversions that lose information.

## 5. Undefined behavior

### What it is

**Undefined behavior** (UB) is something about which the C++ standard says: "you must not do this, and if you do, I **promise nothing**". Not "you get a wrong number". Not "it will crash". Anything at all, including working on your machine and failing at the customer's.

The most common cases:

| Behavior | Example |
|---|---|
| **Signed** overflow | `INT_MAX + 1` |
| Reading outside an array | `a[10]` when the array has 10 elements |
| Using a null or deleted pointer | `*p` |
| Reading an uninitialized variable | `int x; std::cout << x;` |
| Shifting too far | `1 << 32` with a 32 bit `int` |
| Dividing by 0 | `x / 0` |

Two terms that are easy to confuse with it:

| | Undefined | Unspecified | Implementation-defined |
|---|---|---|---|
| Meaning | nothing is guaranteed | one of several valid results, it does not say which | the compiler chooses and documents it |
| Example | `int` overflow | the order in which function arguments are evaluated | `sizeof(long)`, the sign of `char` |

### How to use it

Check **before** the operation, because after an overflow it is too late:

```cpp run
#include <iostream>
#include <limits>
#include <optional>

std::optional<int> add(int a, int b) {
    constexpr int MAX = std::numeric_limits<int>::max(), MIN = std::numeric_limits<int>::min();
    if (b > 0 && a > MAX - b) return std::nullopt;      // would go over the top
    if (b < 0 && a < MIN - b) return std::nullopt;      // would go below the bottom
    return a + b;                                       // safe for sure
}

int main() {
    std::cout << add(2, 3).value() << " " << add(2147483647, 1).has_value() << "\n";
}
```
```output
5 0
```

`MAX - b` never overflows when `b > 0`, so the check itself is safe. That is the trick: rearrange the inequality so that both sides stay in range.

### Under the hood

Why does the standard not simply say "overflow wraps"? Because compilers want to **assume that UB never happens**, and they use the assumption to make code faster:

```cpp run asm
#include <iostream>

bool growsSigned(int x) { return x + 1 > x; }             // int never overflows, so always true
bool growsUnsigned(unsigned x) { return x + 1 > x; }      // may wrap, must really compute

int main() {
    std::cout << growsSigned(5) << " " << growsUnsigned(4294967295u) << "\n";
}
```
```output
1 0
```

Press "View assembly": `growsSigned` is reduced to returning 1, with no addition or comparison left. The compiler reasons: "overflow is UB, UB does not happen, so `x + 1 > x` is always true".

The same reasoning is why this check is **deleted entirely**:

```cpp bad
int sum = a + b;
if (a > 0 && b > 0 && sum < 0)      // "overflow gives a negative": the compiler assumes it cannot happen
    handleOverflow();
```

### Common mistakes

**Signed overflow.** The UBSan tool (`-fsanitize=undefined`) catches it at run time:

```cpp bad run asan expect=overflow
#include <iostream>
#include <limits>

int main() {
    int big = std::numeric_limits<int>::max();
    int sum = big + 1;                    // UB, UBSan reports it
    std::cout << sum << "\n";
}
```

**"I tried it and it works".** A debug build is not optimized, so it often works, and the bug only shows in the release build. Do not draw conclusions from one run. Turn on `-Wall -Wextra` and run your tests with ASan and UBSan.

## 6. Floating point

### What it is

`float` (32 bits) and `double` (64 bits) store numbers in scientific notation, like `6.02 × 10^23` but in base 2. Each number has three parts: a **sign**, an **exponent** and a **mantissa** (the digits). The mantissa has a fixed number of bits, so floating point numbers are only **approximations**: `float` keeps about 7 digits, `double` about 15 to 16.

### How to use it

```cpp run
#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>

bool nearlyEqual(double a, double b) {
    return std::abs(a - b) <= 1e-9 * std::max({1.0, std::abs(a), std::abs(b)});   // tolerance scaled to the numbers
}

int main() {
    std::cout << (0.1 + 0.2 == 0.3) << "\n";
    std::cout << std::setprecision(17) << 0.1 + 0.2 << "\n";        // show all the digits
    std::cout << nearlyEqual(0.1 + 0.2, 0.3) << "\n";
}
```
```output
0
0.30000000000000004
1
```

### Under the hood

In decimal, 1/3 is 0.333... and never ends. In binary the same happens to 1/10: `0.0001100110011...` repeats forever. The machine must cut it at the 53rd bit, so the stored `0.1` is slightly larger than the real 0.1. Add two numbers that are already off, and the error shows up in the 17th digit.

Numbers that are sums of powers of two, such as 0.5 or 0.75, are stored exactly.

### Common mistakes

**Comparing with `==`.** Use a tolerance as in `nearlyEqual`. Scale it to the size of the numbers, because 1e-9 is far too small when you compare numbers in the billions.

**Using `double` for money.** Adding 0.1 a thousand times drifts. Store an integer count of the smallest unit, such as cents.

**Storing large integers in a `float`.** It has only 24 mantissa bits, so 16777217 is stored as 16777216.

**Comparing with NaN.** `0.0 / 0.0` gives NaN, "not a number". NaN equals nothing, not even itself. Test it with `std::isnan(x)`.

## 7. Putting it together

Back to the three lines from the beginning:

- `-1 < 1u` is false, because -1 is **implicitly converted** to **unsigned** and becomes 4294967295.
- `0.1 + 0.2 == 0.3` is false, because **floating point** is only approximate.
- `++x` when `x` is `INT_MAX` is **UB**, because **signed** numbers must not overflow.

**Signed or unsigned:**

| | Signed | Unsigned |
|---|---|---|
| Out of room | UB | wraps, well defined |
| 32 bit range | -2³¹ to 2³¹-1 | 0 to 2³²-1 |
| Right shift of a negative | keeps the sign (C++20) | inserts zeros |
| Compiler optimization | more, thanks to the no overflow assumption | less |
| Use it for | counting, arithmetic, differences | bits, hashes, protocols |

**One example that needs all of it: the average of two numbers.** It looks trivial, but `(a + b) / 2` overflows when both are large:

```cpp run
#include <iostream>
#include <numeric>

int main() {
    int a = 2'000'000'000, b = 2'100'000'000;
    // (a + b) / 2 overflows because a + b exceeds 2147483647
    std::cout << a + (b - a) / 2 << "\n";           // b - a is small, no overflow
    std::cout << std::midpoint(a, b) << "\n";       // ready made in C++20, also right for mixed signs
}
```
```output
2050000000
2050000000
```

This very bug lived in the binary search of several famous libraries for many years.

**`enum class`: a number type with names and no implicit conversion.** When a variable only takes a few values, do not use `int`:

| | `enum` | `enum class` |
|---|---|---|
| Converts to `int` by itself | yes | no |
| Where the names live | they leak into the surrounding scope | inside the enum: `Color::Red` |
| Default underlying type | chosen by the compiler | `int` |

`enum class` blocks exactly the kind of bug from part 4: the compiler refuses to compare `Color::Red` with a number.

**In short, when you write code:** `int` by default, `std::int64_t` when it may get large, types with a bit count for data that leaves the program, `unsigned` only for bits. Turn on `-Wall -Wextra -Wconversion` and run your tests with UBSan.

## 8. Interview questions

### [iu-overflow] [fresher] What happens on overflow with int and with unsigned int?
@short
Unsigned wraps around modulo 2 to the N, which is always defined: the largest value plus 1 is 0. For int, overflow is undefined behavior. Hardware usually gives a negative number, but the compiler may assume it never happens and optimize in surprising ways, so you must check before adding.
@detail
Small types such as `short` are promoted to `int` for the arithmetic, so the operation does not overflow; only the assignment back truncates, and that is defined.
@follow How do you check whether a + b overflows? :: If b > 0, check a > INT_MAX - b; if b < 0, check a < INT_MIN - b. Or compute in long long, or use GCC's __builtin_add_overflow.
@trap Stating "int overflow becomes negative" as a fact.
@key
- unsigned wraps
- signed is UB
- check before adding

### [iu-minus-one] [fresher] What is the result of -1 < 1u, and why?
@short
False. When an int is compared with an unsigned int, the int is implicitly converted to unsigned, so -1 becomes 4294967295, which is larger than 1. The compiler warns with -Wsign-compare. I avoid mixing the two, or use std::cmp_less from C++20.
@detail
A real bug you will meet: `if (v.size() - 5 > 0)` is true even when the vector has fewer than 5 elements, because `size()` is unsigned.
@follow What about -1LL < 1u? :: True. A 64-bit long long can hold every 32-bit unsigned value, so the right side is converted to long long.
@trap Answering true without noticing the u.
@key
- false
- int converts to unsigned
- 4294967295
- -Wsign-compare

### [iu-sizes] [junior] What are sizeof(int) and sizeof(long)? When do you use int32_t?
@short
The standard only sets minimums: int is at least 16 bits and long at least 32. In practice int is 4 bytes, while long is 8 bytes on 64-bit Linux but 4 on Windows. I use int32_t or uint64_t when the size must be exact: files, network protocols, hardware registers. Otherwise I use int.
@detail
The only certainties: `sizeof(char) == 1`, and `short` ≤ `int` ≤ `long` ≤ `long long`.
@follow What is size_t? :: An unsigned type large enough for the size of any object; it is the type of sizeof and size(). Usually 64 bits on a 64-bit machine.
@trap Saying long is always 8 bytes.
@key
- only minimums
- long differs between Linux and Windows
- int32_t for fixed layouts

### [iu-ub] [junior] What is undefined behavior? Give some examples.
@short
It is a situation where the C++ standard does not say what happens: the program may work, give wrong results or crash, and it may change with the optimization level. Examples are signed integer overflow, reading outside an array, using a freed pointer, reading an uninitialized variable, dividing by zero and data races. I find it with compiler warnings, ASan and UBSan.
@detail
UB can affect code **before** it too: the compiler reasons backwards from "this point is never reached with bad values".
@follow Why does C++ not simply forbid UB? :: Because checking at run time costs time, and assuming no UB lets the compiler optimize better. It is a trade for speed.
@trap Saying "it works on my machine, so it is fine".
@key
- not specified by the standard
- concrete examples
- changes with the optimization level
- ASan, UBSan

### [iu-optimizer] [middle] How does the compiler use UB to optimize? Give a dangerous example.
@short
The compiler assumes UB never happens and reasons from there. For example, x + 1 > x with int is considered always true, so an overflow check written that way is deleted. Or if you read *p and only then test p == nullptr, the test is removed, because having read it means p is not null.
@detail
The real benefit: `for (int i = 0; i <= n; ++i)` is known to terminate, and an `int` index can be widened to 64 bits instead of emulating wrap-around.

Defensive flags: `-fwrapv` (signed overflow wraps) and `-fno-delete-null-pointer-checks` (used by the Linux kernel).
@follow Why do such bugs appear only in release builds? :: At -O0 the compiler translates almost line by line, so the hardware gives the expected result. The reasoning based on UB only kicks in at -O2.
@trap Blaming the compiler.
@key
- assumed not to happen
- deletes overflow and null checks
- shows up only at -O2
- UBSan, -fwrapv

### [iu-promotion] [middle] With uint8_t a = 200, b = 100, what is a + b? And ~a?
@short
a + b is 300, because both are promoted to int before the addition. Only assigning back to a uint8_t cuts it to 44. In the same way ~a is a negative int, -201, not 55. To get 55 you must cast back to uint8_t.
@detail
A trap with shifts: with `uint8_t x = 0x80;`, `x << 24` shifts an `int` into the sign bit. Since C++20 the result is defined; before that it was a problem. Convert to `uint32_t` before shifting.
@follow With uint16_t x = 65535, what is wrong with x * x? :: Both become int and the product is 4294836225, above INT_MAX, so it is signed overflow and UB even though the original type is unsigned.
@trap Answering 44 for a + b.
@key
- promoted to int
- 300, truncated on assignment
- ~a is a negative int
- cast before shifting

### [iu-unsigned-debate] [senior] Should you use unsigned for sizes and indices?
@short
The STL uses size_t, so you cannot avoid it entirely, but I do not use unsigned just to express "never negative". It does not prevent negative values, it turns them into huge ones; subtracting two sizes easily wraps; and mixing with signed breaks comparisons. For arithmetic I use signed types such as std::ssize or ptrdiff_t.
@detail
Core Guidelines ES.100–107 recommend signed for arithmetic and unsigned for bit manipulation.

The counter-argument: a single check `i < n` rejects negatives too, and wrap-around is defined rather than UB.
@follow How does signed help the optimizer? :: Because overflow is UB, the compiler knows the index grows steadily, which makes vectorizing loops easier than with a 32-bit unsigned index on a 64-bit machine.
@trap Claiming "always unsigned, it holds twice as much".
@key
- does not prevent negatives
- subtraction wraps
- std::ssize, ptrdiff_t
- unsigned for bits

### [iu-float] [senior] Why is 0.1 + 0.2 not equal to 0.3, and how do you compare floating-point numbers?
@short
A double is binary with 53 bits of precision, and 0.1 repeats forever in base two, so it must be rounded. The rounding errors make the sum differ in the last bit. I compare with a relative tolerance combined with an absolute one, chosen for the problem. For money I use integers in the smallest unit.
@detail
`std::numeric_limits<double>::epsilon()` is the spacing at 1.0, so using it directly as a threshold for numbers in the millions is wrong.

Adding a tiny number to a huge one loses the tiny one. Add from small to large, or use Kahan summation.
@follow What is special about NaN? :: NaN is not equal to itself and every ordering comparison with it is false. So sorting an array containing NaN with less-than breaks the comparator requirements and is UB.
@trap Answering "compare with epsilon" without mentioning the magnitude of the numbers.
@key
- no exact representation
- 53 bits
- relative tolerance
- integers for money

## 9. Before you walk into the interview

**Five things to remember**

1. Signed overflow is UB; unsigned wraps around.
2. `-1 < 1u` is false because `-1` is converted to unsigned.
3. Types smaller than `int` are promoted to `int` for arithmetic.
4. The compiler assumes UB never happens and may delete your check.
5. Check for overflow **before** computing.

**Useful phrases**

| Term | How to use it |
|---|---|
| signed overflow | Signed overflow is undefined behavior. |
| to wrap around | Unsigned arithmetic wraps around. |
| two's complement | Negative numbers use two's complement. |
| integer promotion | Small types are promoted to int. |
| implicit conversion | There is an implicit conversion to unsigned. |

**Further reading:** [Undefined behavior](https://en.cppreference.com/w/cpp/language/ub) · [Implicit conversions](https://en.cppreference.com/w/cpp/language/implicit_conversion) · [Core Guidelines: Arithmetic](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#SS-numbers)
