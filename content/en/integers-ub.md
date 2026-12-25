# Integer types and undefined behavior
@hook Why is `-1 < 1u` false, and why may the compiler delete your overflow check? This is a short topic, but it is the most common source of "what does this print?" questions.

## 1. Definition and how it works

- **Signed** integers are stored in **two's complement**, which C++20 requires.
- **Unsigned** integers work modulo 2^N; overflow wraps around and is always defined.
- **Undefined behavior (UB)**: the standard says nothing at all about what happens. The compiler may assume it **never occurs**.

```diagram twos-complement
1. The number 5 in 8 bits.
2. Two's complement negation: flip every bit and add 1.
3. The same bits read as signed give -5, and read as unsigned give 251.
4. In hardware, the largest number plus 1 gives the smallest one. But in C++ `int` overflow is UB, so you must not rely on it.
```

### Sizes

| Type | Guaranteed by the standard | 64-bit Linux/macOS | 64-bit Windows |
|---|---|---|---|
| `short` | at least 16 bits | 16 | 16 |
| `int` | at least 16 bits | 32 | 32 |
| `long` | at least 32 bits | **64** | **32** |
| `long long` | at least 64 bits | 64 | 64 |

When you need an exact width, use `std::int32_t` or `std::uint64_t`. Whether `char` is signed depends on the platform (yes on x86, no on ARM Linux).

### Implicit conversions

1. **Integer promotion**: types smaller than `int` become `int` before any arithmetic.
2. **Mixing signed and unsigned of the same size**: the signed one is converted to unsigned.

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    std::uint8_t a = 200, b = 100;
    std::cout << a + b << "\n";                            // computed as int: 300
    std::uint8_t c = static_cast<std::uint8_t>(a + b);     // cut to 8 bits: 300 - 256
    std::cout << static_cast<int>(c) << "\n";

    int x = -1;
    unsigned y = 1;
    std::cout << std::boolalpha << (static_cast<unsigned>(x) < y) << "\n";   // what x < y does silently
    std::cout << static_cast<unsigned>(x) << "\n";
    std::cout << -7 / 2 << " " << -7 % 2 << "\n";          // division truncates toward 0
}
```
```output
300
44
false
4294967295
-3 -1
```

### Under the hood: the compiler optimizes with UB

Because `int` overflow must not happen, the compiler treats `x + 1 > x` as always true and drops the comparison. Press "Show assembly": the signed function just returns 1, while the unsigned one really has to compare.

```cpp run asm
#include <iostream>

bool growsSigned(int x) { return x + 1 > x; }             // GCC: always returns true
bool growsUnsigned(unsigned x) { return x + 1 > x; }      // has to be computed

int main() {
    std::cout << growsSigned(5) << " " << growsUnsigned(4294967295u) << "\n";
}
```
```output
1 0
```

## 2. Usage and pitfalls

- Use `int` by default; above 2 billion use `long long` or `std::int64_t`.
- Unsigned is for bit manipulation, hashes and protocol data. Do not use it just to say "never negative".
- Turn on `-Wall -Wextra -Wconversion`. C++20's `std::cmp_less(-1, 1u)` gives the right answer.
- Prefer `enum class` to `enum`: no implicit conversion to `int`, and the names do not leak out.

### Mistake 1: signed overflow

```cpp bad run asan expect=overflow
#include <iostream>
#include <limits>

int main() {
    int big = std::numeric_limits<int>::max();
    int sum = big + 1;                    // UB, UBSan reports it
    std::cout << sum << "\n";
}
```

Check **before** adding: `if (a > INT_MAX - b)` for `b > 0`. Checking after the overflow is too late, and the compiler may delete the check.

### Mistake 2: counting down with unsigned

`for (size_t i = v.size() - 1; i >= 0; --i)` never stops, because an unsigned value is always >= 0. With an empty vector `size() - 1` is a huge number. Write `for (size_t i = v.size(); i-- > 0;)`.

### Mistake 3: multiply first, convert later

In `long long area = w * h;` with `int` operands, the multiplication happens in `int` and overflows before the assignment. Write `1LL * w * h`.

### Mistake 4: comparing floating-point numbers with `==`

`0.1 + 0.2 == 0.3` is false because these numbers have no exact binary representation. Compare with a tolerance, and use integers (cents) for money.

## 3. Comparison

| | signed | unsigned |
|---|---|---|
| Overflow | UB | wraps modulo 2^N |
| 32-bit range | -2³¹ … 2³¹-1 | 0 … 2³²-1 |
| Right shift of a negative | keeps the sign (C++20) | shifts in zeros |
| Use for | counting, arithmetic | bits, hashes, protocols |

| | Undefined | Unspecified | Implementation-defined |
|---|---|---|---|
| Meaning | no guarantees at all | one of several valid results | the compiler chooses and documents it |
| Example | `int` overflow, reading an uninitialized variable | evaluation order of function arguments | `sizeof(long)`, signedness of `char` |

| | `enum` | `enum class` |
|---|---|---|
| Converts to `int` implicitly | yes | no |
| Names live in | the surrounding scope | the enum: `Color::Red` |
| Default underlying type | chosen by the compiler | `int` |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
