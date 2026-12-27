# Bits, masks and endianness
@hook Counting 1 bits, switching a flag on and off, testing for a power of two, sending a number over the network correctly: this set of short questions comes up in almost every systems C or C++ interview.

## Overview

Every integer in the machine is a row of bits. Most of the time you need not think about it. Three jobs force you to see each bit:

- **Packing small facts into one number**: the read, write and execute permissions of a file; the flags of a network packet.
- **Talking to hardware**: each bit of a register turns one function on or off.
- **Exchanging data with another machine**: two machines may lay out the bytes of the same number in two different orders.

```map
The six bit operators :: &, |, ^, ~, <<, >> and the traps that come with them.
Bit masks :: Set, clear, toggle and test exactly one bit.
Tricks interviewers love :: Clearing the lowest 1 bit, powers of two, counting bits, XOR.
Endianness :: In what order the four bytes of a number sit in memory.
Hardware registers :: volatile, and what goes wrong when two places change one register.
```

Throughout this lesson, bits are numbered from the **right**, starting at **0**. Bit 0 is worth 1 and bit 3 is worth 8.

## 1. The six bit operators

### What it is

| Operator | Meaning | Example with `a = 1100`, `b = 1010` |
|---|---|---|
| `a & b` | 1 when **both** are 1 | `1000` |
| `a \| b` | 1 when **at least one** is 1 | `1110` |
| `a ^ b` | 1 when they **differ** | `0110` |
| `~a` | flips every bit | `...0011` |
| `a << 1` | shifts left, the same as times 2 | `11000` |
| `a >> 1` | shifts right, the same as divide by 2 | `0110` |

### How to use it

```cpp run
#include <bitset>
#include <iostream>

int main() {
    // 0b starts a binary number; a ' may be added for readability
    unsigned a = 0b1100, b = 0b1010;
    std::cout << std::bitset<4>(a & b) << " " << std::bitset<4>(a | b) << " "
              << std::bitset<4>(a ^ b) << " " << std::bitset<8>(~a) << "\n";
    std::cout << (a << 1) << " " << (a >> 1) << "\n";
}
```
```output
1000 1110 0110 11110011
24 6
```

### Under the hood

Each of these operators is **one CPU instruction** taking about one cycle. The compiler also turns `x % 8` into `x & 7` and `x * 2` into a shift by itself, for unsigned numbers. So write `x % 8` when you mean "remainder": it reads better and is no slower.

### Common mistakes

**Missing parentheses.** `&`, `|` and `^` bind **weaker** than `==`. `if (x & 1 == 0)` means `x & (1 == 0)`, which is always 0. Always write `if ((x & 1) == 0)`.

**Mixing up `&` and `&&`.** `&&` asks "are both non-zero" and stops early when the left side is false. `2 & 1` is 0, while `2 && 1` is `true`.

**`~` on small types.** A `uint8_t` becomes an `int` first, so `~x` has 32 bits:

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    std::uint8_t x = 0x0F;
    int flipped = ~x;  // 0xFFFFFFF0, not 0xF0
    std::cout << (flipped == 0xF0) << " " << (static_cast<std::uint8_t>(~x) == 0xF0) << "\n";
}
```
```output
0 1
```

**Shifting too far.** `1u << 32` on a 32-bit `unsigned` is UB. On x86 the CPU looks only at the low 5 bits of the count, so you may get `1`; when the compiler computes it in advance you may get `0`. For a 64-bit number write `1ULL << n`.

**Using signed numbers for bit work.** Shifting a negative number right fills in 1 bits from the left. Use `unsigned`, `uint8_t`, `uint32_t` or `uint64_t`.

## 2. Bit masks

### What it is

A **mask** is a number with 1 bits exactly where you care. `1u << n` is the mask for bit `n` alone.

```diagram bit-mask
1. **Set** bit 3: `x | (1u << 3)`. "Or" with 1 always gives 1, with 0 it keeps the bit.
2. **Clear** bit 5: `x & ~(1u << 5)`. The mask is flipped, so only bit 5 is 0.
3. **Toggle** bit 1: `x ^ (1u << 1)`. "Differs from 1" flips the bit, "differs from 0" keeps it.
4. **Test** bit 6: `(x >> 6) & 1u`. Move the bit to position 0, then mask off the rest.
```

### How to use it

You should be able to write these four lines without thinking:

```cpp
x |=  (1u << n);          // set
x &= ~(1u << n);          // clear
x ^=  (1u << n);          // toggle
bool on = (x >> n) & 1u;  // test
```

**A field of several bits** takes one more step: clear the old value before putting in the new one.

```cpp run
#include <cstdint>
#include <iostream>

// Puts v into a field of w bits (1 to 31) starting at bit pos
constexpr std::uint32_t setField(std::uint32_t reg, int pos, int w, std::uint32_t v) {
    // w = 3 makes (1u << 3) - 1 equal to 111
    std::uint32_t mask = ((1u << w) - 1) << pos;
    // & mask: a v that is too big cannot spill over
    return (reg & ~mask) | ((v << pos) & mask);
}
constexpr std::uint32_t getField(std::uint32_t reg, int pos, int w) {
    return (reg >> pos) & ((1u << w) - 1);
}

int main() {
    std::uint32_t r = setField(0xFFFF, 4, 3, 5);
    std::cout << std::hex << r << " " << getField(r, 4, 3) << "\n";
}
```
```output
ffdf 5
```

**Named flags** go well with an `enum class` plus your own `|` and `&`. The reader sees names, and the compiler stops you from mixing two kinds of flags:

```cpp run
#include <cstdint>
#include <iostream>

enum class Perm : std::uint8_t { None = 0, Read = 1 << 0, Write = 1 << 1, Exec = 1 << 2 };

constexpr Perm operator|(Perm a, Perm b) { return Perm(std::uint8_t(a) | std::uint8_t(b)); }
constexpr Perm operator&(Perm a, Perm b) { return Perm(std::uint8_t(a) & std::uint8_t(b)); }
// keep only the three bits in use
constexpr Perm operator~(Perm a) { return Perm(~std::uint8_t(a) & 0b111); }
constexpr bool has(Perm all, Perm p) { return (all & p) == p; }

int main() {
    Perm p = Perm::Read | Perm::Write;
    p = p & ~Perm::Write;  // remove write
    std::cout << has(p, Perm::Read) << has(p, Perm::Write) << has(p, Perm::Exec) << "\n";
}
```
```output
100
```

### Under the hood

With constants known in advance `setField` becomes just **two instructions**: one `and` and one `or`. There is no loop and no `if`, so the CPU has no branch to mispredict.

### When to use it

When many yes/no values travel together, when a protocol or a device defines each bit, or when you compare many flags at once. An ordinary class with two or three `bool` members should keep them: they are much easier to read.

### Common mistakes

**`x &= (1u << n)` when you want to clear.** Without the `~` you clear all the other bits instead.

**Writing `1 << 31` or `1 << 40`.** The literal `1` is an `int`. Use `1u` for 32 bits and `1ULL` for 64.

## 3. Tricks interviewers love

### What it is

Nearly every trick rests on one observation: **subtracting 1 turns the lowest 1 bit into 0 and all the 0 bits after it into 1**.

```text
x         = 1011 0100
x - 1     = 1011 0011
x & (x-1) = 1011 0000     exactly one 1 bit is gone, the lowest
x & -x    = 0000 0100     keeps only the lowest 1 bit
```

| Need | By hand | C++20, in `<bit>` |
|---|---|---|
| Is it a power of two? | `x != 0 && (x & (x - 1)) == 0` | `std::has_single_bit(x)` |
| Count the 1 bits | loop `x &= x - 1` | `std::popcount(x)` |
| Position of the lowest 1 bit | shift right until you meet a 1 | `std::countr_zero(x)` |
| How many bits x needs | shift right until 0 | `std::bit_width(x)` |
| Round up to a multiple of 8 | `(x + 7) & ~7u` | |

### How to use it

```cpp run
#include <bit>
#include <iostream>
#include <vector>

int countBits(unsigned x) {
    int n = 0;
    while (x) { x &= x - 1; ++n; }        // every round removes exactly one 1 bit
    return n;
}
bool isPow2(unsigned x) { return x != 0 && (x & (x - 1)) == 0; }

// every number appears twice, except one
int onlyOne(const std::vector<int>& a) {
    int r = 0;
    for (int x : a) r ^= x;  // x ^ x = 0, and the order does not matter
    return r;
}

int main() {
    std::cout << countBits(0b10110100) << " " << std::popcount(0b10110100u) << "\n";
    std::cout << isPow2(64) << isPow2(65) << isPow2(0) << "\n";
    std::cout << onlyOne({4, 7, 4, 9, 7}) << " " << ((13 + 7) & ~7) << "\n";
}
```
```output
4 4
100
9 16
```

### Under the hood

`std::popcount` is **one instruction**, `popcnt`, if you allow a modern CPU (`-march=x86-64-v2` or newer). Without the flag GCC calls a helper function, because the program must also run on very old CPUs.

The `x &= x - 1` loop runs once per **1 bit**, while shifting one position at a time always takes up to 32 rounds. Interviewers like to ask about this.

### Common mistakes

**Forgetting 0.** `(0 & (0 - 1)) == 0` is true, so without `x != 0` zero counts as a power of two.

**Swapping with XOR.** `a ^= b; b ^= a; a ^= b;` is only a puzzle. It breaks when `a` and `b` are the same variable, and it is no faster than `std::swap`.

## 4. Endianness

### What it is

A 32-bit number takes 4 bytes, so 4 neighbouring addresses. Which byte goes to the lowest address? There are two ways, and both are fine:

- **Little-endian**: the **lowest** byte comes first. x86 and nearly all ARM machines today do this.
- **Big-endian**: the **highest** byte comes first, the way we write numbers. Network protocols (IP, TCP) use it, so it is also called **network byte order**.

```diagram endian-bytes
1. The number `0x12345678` has four bytes. `12` is the highest, `78` the lowest.
2. A little-endian machine: the low byte `78` is at the lowest address.
3. On the network: the high byte `12` goes first (big-endian).
4. Copy those 4 bytes straight into an `int` on a little-endian machine and you read a different number. They must be swapped.
```

### How to use it

The safest way is to **build the number with shifts**. It is right on every machine, because it talks about values and not about memory:

```cpp run good
#include <bit>
#include <cstdint>
#include <iostream>

std::uint32_t readBE32(const unsigned char* p) {
    return std::uint32_t(p[0]) << 24 | std::uint32_t(p[1]) << 16
         | std::uint32_t(p[2]) << 8  | std::uint32_t(p[3]);
}
void writeBE32(unsigned char* p, std::uint32_t v) {
    // each assignment keeps only the low 8 bits
    p[0] = v >> 24; p[1] = v >> 16; p[2] = v >> 8; p[3] = v;
}

int main() {
    unsigned char buf[4];
    writeBE32(buf, 0x12345678);
    std::cout << std::hex << int(buf[0]) << " " << readBE32(buf) << "\n";
    // C++20: ask about this machine
    std::cout << (std::endian::native == std::endian::little) << "\n";
}
```
```output
12 12345678
1
```

Linux offers `htonl` and `ntohl` (host to network long), and `htons` and `ntohs` for 16-bit numbers. C++23 adds `std::byteswap`.

### Under the hood

`readBE32` looks slow, but the compiler understands what you mean. GCC with `-O2` on x86 emits just two instructions:

```asm
readBE32(unsigned char const*):
        mov     eax, DWORD PTR [rdi]     ; load all 4 bytes at once
        bswap   eax                      ; reverse the byte order
        ret
```

Endianness is only about the order of **bytes in memory**. Once the number is in a register the idea disappears, and `x >> 8` gives the same result on every machine.

### Common mistakes

**`*(uint32_t*)buf` to read a packet.** Wrong three times: wrong byte order, `buf` may not be at an address divisible by 4 (some CPUs stop the program), and it breaks strict aliasing, which is UB.

**Sending a whole struct with `send(&header, sizeof header)`.** The other side may differ in byte order, padding and the size of `long`. Write field by field.

**Building numbers from `char`.** `char` is usually signed: the byte `0x80` becomes -128 and drags a row of 1 bits along. Use `unsigned char` or `uint8_t`.

## 5. Hardware registers

### What it is

On a microcontroller you control the hardware through **special addresses**. Writing to `0x40020014` does not store data in RAM; it switches the pins of the chip.

The compiler does not know this. If you read an address twice it drops one of the reads. The keyword **`volatile`** says: "every read and write in the code must really happen, in that order".

### How to use it

```cpp
#define GPIOA_ODR (*reinterpret_cast<volatile std::uint32_t*>(0x40020014))

GPIOA_ODR |= (1u << 5);                        // turn on the LED at pin 5
GPIOA_ODR &= ~(1u << 5);                       // turn it off

// wait for the hardware; without volatile this hangs forever
while ((UART_SR & (1u << 5)) == 0) { }
```

### Under the hood

`REG |= (1u << 5);` looks like one operation, but the CPU takes **three steps**: read, modify, write.

```text
main:       read REG = 0000 ............................. write REG = 0010 0000
interrupt:                  sets bit 3, REG = 0000 1000
result:     bit 3 is lost
```

When an interrupt lands between those steps, its change is overwritten. This is a race condition, and it happens even with a single CPU.

### When to use it

The fixes, from simple to best: disable interrupts around the change; use separate set and clear registers if the chip has them (writing 1 changes just that bit, with no read first); or use `std::atomic` when it is a variable in RAM.

### Common mistakes

**Using `volatile` to synchronise two threads.** It does not make an addition one step, does not stop the CPU from reordering, and the data race is still UB. Between threads use [std::atomic](#/en/l/atomics-memory-order).

**Describing a register with bit-fields and moving to another compiler.** The order of the bits is up to the compiler. See [structs and alignment](#/en/l/struct-alignment).

## 6. Putting it together

**You have many yes/no flags. Which type?**

| | Good for | Note |
|---|---|---|
| a few `bool` members | ordinary classes | 1 byte each, the easiest to read |
| `enum class` with masks | named flags passed to functions or protocols | you write `\|` and `&` yourself |
| `std::bitset<N>` | N known in advance, with `count()` and `any()` | the size is fixed |
| `std::vector<bool>` | the count is known only at run time | no real `bool&` to an element |
| bit-field | saving memory in internal structs | bit order is not fixed |

**All together: parsing a small packet.** The first byte holds a version (high 4 bits) and flags (low 4 bits); the next two hold a length in big-endian. The code uses masks, shifts and byte order, and checks the size before reading:

```cpp run good
#include <cstdint>
#include <iostream>
#include <optional>
#include <span>

struct Header { int version; bool urgent; std::uint16_t length; };

std::optional<Header> parse(std::span<const std::uint8_t> b) {
    if (b.size() < 3) return std::nullopt;  // always check before reading
    Header h;
    h.version = b[0] >> 4;                                    // the high 4 bits
    h.urgent  = (b[0] & 0x01) != 0;
    h.length  = static_cast<std::uint16_t>(b[1] << 8 | b[2]);
    // the length came from outside: do not trust it
    if (b.size() - 3 < h.length) return std::nullopt;
    return h;
}

int main() {
    const std::uint8_t ok[] = {0x41, 0x00, 0x02, 'h', 'i'}, lie[] = {0x41, 0xFF, 0xFF, 'h'};
    if (auto h = parse(ok)) std::cout << h->version << " " << h->urgent << " " << h->length << "\n";
    std::cout << parse(lie).has_value() << "\n";
}
```
```output
4 1 2
0
```

## 7. Interview questions

### [be-ops] [fresher] How do you set, clear, toggle and test bit n of a number?
@short
I build a mask with 1u shifted left by n. To set, I or with the mask. To clear, I and with the inverted mask. To toggle, I xor. To test, I shift right by n and and with 1. I use unsigned numbers to stay away from the sign bit.
@detail
`x |= 1u << n; x &= ~(1u << n); x ^= 1u << n; bool on = (x >> n) & 1u;` For 64-bit numbers write `1ULL << n`.
@follow Set bit n to a given value b, without an if? :: x = (x & ~(1u << n)) | (unsigned(b) << n). Clear the place first, then put the new value in.
@trap Writing x &= (1u << n) to clear the bit and forgetting the ~.
@key
- the mask 1u << n
- | sets, & ~ clears, ^ toggles
- use unsigned

### [be-and] [fresher] What is the difference between & and &&?
@short
& works on every bit and gives a number. && is the logical and: it gives true or false, and when the left side is false the right side is not evaluated. For example 2 & 1 is 0, while 2 && 1 is true.
@detail
Stopping early is used all the time: `if (p && p->ok())`. With `&` instead, `p->ok()` runs even when `p` is `nullptr`.
@follow What is wrong with if (x & 1 == 0)? :: == is evaluated first, so it becomes x & 0, which is always 0. Write (x & 1) == 0.
@trap Saying both give the same result for all numbers.
@key
- & works on bits
- && is logical and stops early
- binds weaker than ==

### [be-pow2] [junior] How do you test whether a number is a power of two? Why does it work?
@short
I check that x is not 0 and that x & (x - 1) is 0. A power of two has exactly one 1 bit. Subtracting 1 turns that bit into 0 and all lower bits into 1, so the two numbers share no 1 bit. C++20 has std::has_single_bit for this.
@detail
For example 8 is `1000`, 7 is `0111`, and the result is `0000`. But 12 is `1100`, 11 is `1011`, and the result is `1000`, not 0.
@follow Why do many hash tables use a power-of-two bucket count? :: Because hash % n becomes hash & (n - 1), many times faster than a division. In exchange, the hash function must mix its low bits well.
@trap Forgetting the case where x is 0.
@key
- exactly one 1 bit
- x & (x - 1) clears the lowest 1 bit
- exclude 0

### [be-count] [junior] Count the 1 bits in a 32-bit number. What are the options?
@short
The simple way checks every bit in 32 rounds. A better one repeats x = x & (x - 1), which clears one 1 bit per round, so it loops as many times as there are 1 bits. In real code I use std::popcount from C++20, which becomes a single popcnt instruction when the CPU supports it.
@detail
If you must count for a great many numbers without a `popcnt` instruction, use a 256-entry table and look up each byte.
@follow Count the bits in which two numbers differ? :: popcount(a ^ b). XOR gives 1 exactly where the numbers differ. This is the Hamming distance.
@trap Using a signed number and shifting right: a negative one loops forever because 1 bits keep coming in.
@key
- x & (x - 1)
- std::popcount
- use unsigned

### [be-endian] [junior] What are little-endian and big-endian? How do you find out which one a machine uses?
@short
It is the order of a number's bytes in memory. Little-endian puts the lowest byte at the lowest address; x86 and most ARM machines do that. Big-endian puts the highest byte first; network protocols do that. To find out I look at std::endian::native in C++20, or memcpy the number 1 into a byte array and see whether the first byte is 1.
@detail
Looking through an `unsigned char*` is fine too, since that type may read any object: `unsigned x = 1; bool little = *reinterpret_cast<unsigned char*>(&x) == 1;`
@follow Does endianness affect a char string? :: No, because each character is a single byte. Only numbers longer than one byte are affected. UTF-16 text is affected.
@trap Checking with a union and calling it standard C++. It is fine in C but UB in C++.
@key
- the order of bytes in memory
- x86 is little, the network is big
- std::endian::native

### [be-network] [middle] You send a struct with int fields to another machine over a socket. What do you have to care about?
@short
I do not send the struct's memory directly, because the machines may differ in byte order, padding and type sizes. I write each field into a byte buffer, with fixed-size types like uint32_t in big-endian order. The receiver reads field by field in the same order and checks that enough bytes are there before reading.
@detail
Put a version and a length at the front so that fields can be added later without breaking old versions. Real projects often use Protocol Buffers or FlatBuffers.
@follow What about __attribute__((packed)) to remove the padding? :: It removes the padding, but the byte order is still wrong. And a pointer to a misaligned field can crash on some CPUs.
@trap Mentioning only htonl and forgetting padding and type sizes.
@key
- byte order, padding, type sizes
- field by field, uint32_t
- check the length

### [be-shift] [middle] Which shifts are dangerous in C++?
@short
Shifting by a negative amount, or by the width of the type or more, is UB. For example 1u shifted by 32. Shifting a negative number right keeps the sign since C++20; before that it was up to the compiler. Small types such as uint8_t become int first, so the result can exceed 8 bits. So I always use unsigned types and check the shift count.
@detail
`1 << 31` used to be UB in C++11; since C++20 it is guaranteed to give the smallest negative number. Write `1u << 31` and you need not remember.
@follow Build a mask of the low n bits where n may be 32? :: n >= 32 ? ~0u : (1u << n) - 1. Or compute it in 64 bits and cut it down.
@trap Saying 1 << 32 equals 0.
@key
- shifting too far is UB
- integer promotion
- use unsigned

### [be-volatile] [middle] What is volatile for? Can it be used between threads?
@short
volatile tells the compiler that the value can change from outside, so every read and write in the code must really happen. It is for hardware registers and variables changed in a signal handler. It is not for synchronising threads, because it does not make operations atomic and creates no ordering between threads. Between threads I use std::atomic or a mutex.
@detail
Two threads reading and writing a `volatile int` is still a data race, so UB. Java and C# have a keyword with the same name and a different meaning, which is why people mix them up.
@follow Does const volatile make sense? :: Yes. It is a read-only register: the program must not write it, but the hardware may change it.
@trap Answering "volatile makes a variable thread-safe".
@key
- reads and writes must really happen
- registers, signal handlers
- no replacement for atomic

### [be-rmw] [senior] The main code and an interrupt handler change different bits of one register. Now and then a bit is lost. Why, and how do you fix it?
@short
REG |= bit has three steps: read, modify, write. If the interrupt fires between the read and the write, main overwrites the register with the old value and loses the bit the handler has just set. Even though they touch different bits, it is the same memory location. The best fix is a separate set and clear register if the chip has them, since writing there is one step. Otherwise I disable interrupts around that tiny section and restore the previous state afterwards.
@detail
Many ARM Cortex-M chips have a `BSRR` register for GPIO: write a 1 in the low half to set, in the high half to clear. When you disable interrupts, **restore** the old state rather than just enabling them, because the function may be called with interrupts already off.
@follow What if it is a RAM variable shared by two threads? :: Use std::atomic<uint32_t> with fetch_or and fetch_and. Each call is one indivisible operation.
@trap Saying "just add volatile". It does not merge the three steps into one.
@key
- read, modify, write are three steps
- the same memory location
- set/clear registers, disabling interrupts
- restore the interrupt state

### [be-parse] [senior] You write a parser for a binary protocol coming from the network. How do you make it safe?
@short
I treat every received byte as untrusted. I write a Reader class holding a span and a position; every read checks that enough bytes are left and then builds the number in big-endian order. Any length sent by the other side is compared with the bytes left and with a maximum before I allocate. Finally I run a fuzz test with AddressSanitizer.
@detail
The classic bug is an overflowing check: `if (pos + len > size)` fails when `len` is huge. Write `if (len > size - pos)`, where `pos <= size` always holds.
@follow What if TCP hands you half a packet? :: TCP is a stream of bytes and keeps no packet boundaries. Collect into a buffer, process only when the full length from the header has arrived, and keep the rest for next time.
@trap Allocating right away with the length read from the packet. An attacker sends 4 billion and you run out of memory.
@key
- do not trust the input
- check before every read
- avoid overflow in the check
- fuzzing and ASan

## 8. Before you walk into the interview

**Five things to remember**

1. Set with `|`, clear with `& ~`, toggle with `^`, test with `(x >> n) & 1u`.
2. `x & (x - 1)` clears the lowest 1 bit.
3. `&` binds weaker than `==`: always add parentheses.
4. x86 is little-endian, the network is big-endian; build numbers with shifts.
5. `volatile` is for hardware, `std::atomic` is for threads.

**Useful phrases**

| Term | How to use it |
|---|---|
| bitwise operator | I use the bitwise AND operator to test a flag. |
| mask | I build a mask by shifting one to the left. |
| least significant bit | x and x minus one clears the least significant set bit. |
| little-endian | x86 is little-endian, so the low byte comes first. |
| network byte order | Multi-byte fields are sent in network byte order. |
| read-modify-write | A read-modify-write sequence is not atomic. |

**Further reading:** [The C++20 bit library](https://en.cppreference.com/w/cpp/header/bit) · [std::endian](https://en.cppreference.com/w/cpp/types/endian) · [Bit Twiddling Hacks](https://graphics.stanford.edu/~seander/bithacks.html) · [volatile](https://en.cppreference.com/w/cpp/language/cv)
