# Arrays, C strings, memcpy
@hook C arrays and C strings cause most buffer overflows. Once you master `sizeof`, arrays turning into pointers, and the `\0` character, you can answer a whole series of classic questions.

## Overview

An array is the simplest data structure: many elements of the same type, packed next to each other. That simplicity has a price. A C array **does not carry its own length**: hand it to another function and that function sees only an address, does not know how many elements there are, and nobody checks when you go too far.

A C string is also just an array of `char` with one convention: stop at the character `\0`. Lose that character and the program keeps reading into the neighboring memory.

Almost every bug here comes down to one question: **who knows how long this array is?** Keep it in mind while reading each part.

```map
Arrays :: Elements packed next to each other, accessed by index.
Array decay :: An array turns into a pointer and forgets its length.
Two-dimensional arrays :: Still one long row in memory.
C strings :: A character array that ends with \0.
memcpy and memmove :: Copying raw bytes, and what happens when the areas overlap.
```

In new code you should use `std::array`, `std::vector`, `std::string` and `std::span`. Interviews still ask about C arrays because they reveal whether you understand memory.

## 1. Arrays

### What it is

`T a[N]` is `N` objects of type `T` lying **next to each other** in memory with no gaps. `N` must be known at compile time and is **part of the type**: `int[3]` and `int[4]` are different types.

### How to use it

```cpp run
#include <array>
#include <iostream>

int main() {
    int a[5] = {1, 2, 3};               // the rest is filled with 0
    std::cout << a[2] << " " << a[4] << "\n";

    std::size_t n = sizeof(a) / sizeof(a[0]);       // 20 bytes divided by 4 bytes
    std::cout << n << " " << std::size(a) << "\n";  // the modern way

    std::array<int, 3> b{7, 8, 9};      // same layout, but a proper object
    auto c = b;                         // can be copied, a C array cannot
    std::cout << c.size() << " " << c[0] << "\n";
}
```
```output
3 0
5 5
3 7
```

- `int a[5];` in a function without `{}` contains garbage.
- `sizeof(a)` is the number of **bytes** in the whole array, not the number of elements.

### Under the hood

`a[i]` literally means `*(a + i)`: take the starting address, add `i * sizeof(T)`, then read. On x86-64 that is usually **one** instruction, such as `mov eax, [rdi + rsi*4]`. So every element is equally fast to reach, O(1).

**There is no bounds check.** `a[100]` on an array of 5 still computes an address and reads there. What you get is a matter of luck.

### When to use it

When the size is fixed, known in advance and small. In that case use `std::array<T, N>`: it still lives in place and costs nothing extra, yet it can be copied, knows its `size()`, and has `at()` with a bounds check.

### Common mistakes

**Going one element too far.** `for (int i = 0; i <= n; ++i)`: an array of `n` elements has indexes 0 to `n - 1`. With `for (int x : a)` there is no index to get wrong.

**`int a[n];` where `n` is a variable.** Some compilers accept it, but it is not standard C++, and a large `n` overflows the stack. Use `std::vector<int> a(n);`.

## 2. Array decay

### What it is

In most expressions an array **turns into a pointer to its first element**. After that the length is gone. This is called *decay*.

An array is **not** a pointer. An array is the whole row of cells, a pointer is one 8 byte cell that contains an address. An array just turns into a pointer very easily.

```diagram array-decay
1. `sizeof` counts the `\0`, `strlen` does not.
2. With `const char* p = s;`, or when passing `s` to a function, only the address of the first element is left.
```

### How to use it

```cpp run
#include <cstring>
#include <iostream>
#include <span>

void f(int a[10]) { std::cout << sizeof(a) << "\n"; }      // really int* a, the 10 is ignored

template <std::size_t N>
void g(int (&a)[N]) { std::cout << sizeof(a) << " " << N << "\n"; }     // a reference to the array keeps the length

void h(std::span<const int> s) { std::cout << s.size() << "\n"; }       // a pointer together with a length

int main() {
    int a[10] = {};
    std::cout << sizeof(a) << "\n";
    f(a);
    g(a);
    h(a);
}
```
```output
40
8
40 10
10
```

One array `a`, four results:

- In `main`: 40 bytes, exactly 10 `int`s.
- In `f`: 8 bytes, the size of **a pointer**. Writing `int a[10]` as a parameter is only decoration, the compiler reads it as `int* a`.
- In `g`: 40, because a reference to an array does not decay.
- In `h`: `std::span` packs the address and the length together, so nobody has to guess.

### Under the hood

Decay costs **no** instructions: the address of an array is the address of its first element, only the type changes. An array stays an array in a few cases: `sizeof(a)`, `&a`, binding to a reference to an array, and a string literal that initializes a `char` array.

### Common mistakes

**Computing the number of elements inside a function.** `sizeof(a) / sizeof(a[0])` where `a` is a parameter gives 8 / 4 = 2, no matter how long the array is. Use `std::span`, or pass the length as well.

**Returning a local array.** `return a;` with `int a[3]` returns a pointer to memory that is no longer alive. Return a `std::array` or a `std::vector`.

## 3. Two-dimensional arrays

### What it is

`int m[2][3]` is an array of 2 elements, each of which is an array of 3 numbers. In memory it is still just **6 numbers in a row**, one row of the table after the other.

```diagram array-2d
1. You think of it as a table with 2 rows and 3 columns.
2. In memory it is a line of 6 numbers. Row 1 starts right after row 0.
3. `m[1][2]` is at position `1 * 3 + 2 = 5`. To compute that you must know the **number of columns**.
4. An `int**` is completely different: an array of pointers, with every row in its own place.
```

### How to use it

```cpp run
#include <iostream>
#include <vector>

int sum(const int m[][3], int rows) {               // the number of columns is required
    int s = 0;
    for (int r = 0; r < rows; ++r)
        for (int c = 0; c < 3; ++c) s += m[r][c];   // finish a row before the next one
    return s;
}

int main() {
    int m[2][3] = {{1, 2, 3}, {4, 5, 6}};
    std::cout << sum(m, 2) << " " << sizeof(m) << "\n";

    int rows = 2, cols = 3;                         // size known at run time: compute the index
    std::vector<int> v(rows * cols);
    v[1 * cols + 2] = 6;
    std::cout << v[5] << "\n";
}
```
```output
21 24
6
```

### Under the hood

Decay only removes the **outermost dimension**: `int m[2][3]` becomes `int (*)[3]`, "a pointer to an array of 3 numbers". It does not become `int**`.

Walking along rows is many times faster than walking down columns for large tables, because the CPU loads memory in adjacent chunks of 64 bytes. See [Caches and pipelines](#/en/l/cpu-cache).

### When to use it

A small table with a fixed size: a two-dimensional array or `std::array<std::array<int, 3>, 2>`. A large table, or a size known only at run time: a single `std::vector`, computing `r * cols + c` yourself.

### Common mistakes

**Passing `int m[2][3]` to a function that takes `int**`.** It does not compile. Force it with a cast and the function reads the number `1` and treats it as an address.

**`vector<vector<int>>` for a large table.** It works, but every row is a separate allocation somewhere else. One flat vector is faster.

## 4. C strings

### What it is

An array of `char` in which the special character `\0` (value 0) marks the end. The length **is not stored anywhere**. To find it you count from the start until you reach `\0`.

```diagram cstring-null
1. `char s[] = "hello";` is 6 characters, not 5. The last one is `\0`.
2. `strlen` walks from the start and counts until it meets `\0`: 5. It visits the whole string, so it is O(n).
3. If the `\0` is missing, `strlen` and `cout` do not know where to stop and read into somebody else's memory.
```

### How to use it

```cpp run
#include <cstdio>
#include <cstring>
#include <iostream>
#include <string>

int main() {
    char s[] = "hello";
    std::cout << sizeof(s) << " " << std::strlen(s) << "\n";    // 6 cells, 5 letters

    const char* a = "abc";
    char b[] = "abc";
    std::cout << (std::strcmp(a, b) == 0) << "\n";              // compares contents: 0 means equal

    char small[4];
    int need = std::snprintf(small, sizeof small, "%s", "abcdef");
    std::cout << small << " " << need << "\n";                  // truncated, always terminated, tells how much was needed

    std::string t = "abc";                                      // what you should use
    t += "def";
    std::cout << t << " " << t.size() << " " << (t == "abcdef") << "\n";
}
```
```output
6 5
1
abc 6
abcdef 6 1
```

### Under the hood

A string in double quotes lives in read-only memory. `const char* a = "abc"` points straight at it. `char b[] = "abc"` makes a private copy on the stack, so it can be modified.

`std::string` stores the length in the object, so `size()` is O(1), and it requests enough room when you append. It still keeps a `\0` at the end so that `c_str()` can be handed to a C library.

### When to use it

Only when calling a C library or the operating system. Otherwise use `std::string`, and `std::string_view` for read-only parameters.

### Common mistakes

**Forgetting room for the `\0`.** Requesting `strlen(src)` bytes is one too few:

```cpp bad run asan expect=AddressSanitizer
#include <cstring>
#include <iostream>

int main() {
    const char* src = "hello";
    char* copy = new char[std::strlen(src)];       // missing +1
    std::strcpy(copy, src);                        // writes 6 bytes into room for 5
    std::cout << copy << "\n";
    delete[] copy;
}
```

**Using `strcpy`, `strcat`, `sprintf`.** They do not know how large the destination is and keep writing until the source ends. This is the classic security hole. Use `snprintf`, which takes the size of the destination.

**Trusting `strncpy`.** When the source is as long as `n` or longer, it does **not** add a `\0`:

```cpp run
#include <cstring>
#include <iostream>

int main() {
    char a[4];
    std::memcpy(a, "abcd", 4);                       // same result as strncpy(a, "abcdef", 4)
    std::cout << (a[3] == '\0') << "\n";             // 0: no \0, printing a would run past the end
}
```
```output
0
```

**Comparing with `==`.** `p == "abc"` compares two **addresses**, not the contents.

## 5. memcpy and memmove

### What it is

Two functions that copy `n` **bytes** from a source to a destination without caring what they contain. They differ in one point: `memmove` allows the two areas to **overlap**, `memcpy` does not.

```diagram memmove-overlap
1. Copy the first 4 characters to position 2. Source and destination overlap at `c` and `d`.
2. Copying left to right: `a` and `b` overwrite `c` and `d` **before** they are read. The result is broken.
3. `memmove` notices the overlap and copies right to left. Every character is read before it is overwritten.
```

### How to use it

```cpp run good
#include <cstring>
#include <iostream>

int main() {
    char s[] = "abcdef";
    std::memmove(s + 2, s, 4);          // overlapping: must be memmove
    std::cout << s << "\n";

    int from[3] = {1, 2, 3}, to[3];
    std::memcpy(to, from, sizeof from); // separate arrays: memcpy is enough. The unit is bytes
    std::cout << to[2] << "\n";
}
```
```output
ababcd
3
```

### Under the hood

`memcpy` was promised no overlap, so it may copy in whatever order is fastest, usually in blocks of 16 or 32 bytes. `memmove` first compares the two addresses to choose a direction, which costs only a few more instructions. For small sizes known in advance, the compiler replaces the call with one or two instructions.

### When to use it

Only for **trivially copyable** types: `int`, `double`, structs of plain data. Check with `std::is_trivially_copyable_v<T>`. For everything else use `std::copy`: it calls the right assignment for each element, and turns into a `memmove` by itself for simple types.

### Common mistakes

**`memcpy` on an object that holds a pointer.** Copying the bytes of a `std::string` creates two objects that both believe they own the same memory, which ends in a double free.

**Confusing elements with bytes.** `memcpy(to, from, 3)` copies 3 bytes, not even one `int`.

**`memset(a, 1, sizeof a)` to fill an `int` array with 1.** Every **byte** becomes 1, so each number becomes 16843009. Use `std::fill`.

## 6. Putting it together

**Who knows how long the array is?** Back to the question from the beginning:

| | Where the length is | Lost when |
|---|---|---|
| `int a[N]` | in the type | it decays to a pointer |
| `std::array<int, N>` | in the type | never |
| `std::vector<int>` | in the object | never |
| C string | not stored, count to the `\0` | the `\0` is missing |
| `std::string` | in the object | never |
| `std::span`, `std::string_view` | next to the pointer | never |

**Choosing an array:**

| | `T a[N]` | `std::array<T, N>` | `std::vector<T>` |
|---|---|---|---|
| Elements live | in place | in place | on the heap |
| Size | known at compile time | known at compile time | can change at run time |
| Turns into a pointer by itself | yes | no | no |
| Assign, return from a function | no | yes | yes |
| Bounds check | no | `at()` | `at()` |

**Choosing a copy function:**

| | `memcpy` | `memmove` | `strcpy` | `std::copy` |
|---|---|---|---|---|
| Stops after | the given bytes | the given bytes | the `\0` | the end of the range |
| Overlapping areas | UB | fine | UB | only if the destination starts before the source |
| Works for | trivially copyable types | trivially copyable types | C strings | every type |

**Making old C code safer.** The same job, taking a name and building a greeting:

```cpp
// Before: everybody has to remember the sizes
void greet(char* out, const char* name) {
    char buf[16];
    strcpy(buf, "hello ");          // buf has room for 16
    strcat(buf, name);              // a long name overflows
    strcpy(out, buf);               // how large is out?
}
```

```cpp run
#include <iostream>
#include <string>
#include <string_view>

std::string greet(std::string_view name) {      // the length travels with the type
    std::string out = "hello ";
    out += name;                                // grows when needed
    return out;
}

int main() {
    std::cout << greet("a name that is much longer than sixteen characters") << "\n";
}
```
```output
hello a name that is much longer than sixteen characters
```

In a large project, go step by step: turn on ASan and run every test, replace the functions that take no size (`strcpy`, `sprintf`) first, turn pointer plus length parameters into `std::span`, and only then change the storage to `std::vector` and `std::string`.

## 7. Interview questions

### [ac-sizeof-strlen] [fresher] What is the difference between sizeof and strlen?
@short
sizeof is an operator that gives the number of bytes of a type or variable, normally at compile time. strlen is a function that counts characters until it reaches the terminator, so it takes O(n) time at run time and does not count the terminator. For char s[] = "hello", sizeof is 6 and strlen is 5. On a pointer, sizeof is just 8.
@detail
Calling `strlen` in a loop condition can turn an O(n) algorithm into O(n²). Compute it once before the loop.
@follow What does strlen do on an array without \0? :: It keeps reading past the array until it happens to hit a zero byte. That is UB.
@trap Using `sizeof(p)` for the string length when `p` is a pointer.
@key
- sizeof at compile time, includes \0
- strlen at run time, O(n), excludes \0
- on a pointer sizeof is 8

### [ac-array-pointer] [fresher] Is an array a pointer?
@short
No. An array is a block of adjacent elements, and a pointer is a variable that holds an address. People confuse them because an array converts to a pointer to its first element in most expressions. You see the difference with sizeof, with the address-of operator, and because you cannot assign to an array.
@detail
`&a` has type `int (*)[10]`, while `a` decays to `int*`. Same address, but `&a + 1` skips the whole array.
@follow What if one file declares extern int* a while another defines int a[10]? :: It is wrong: the program treats the first bytes of the array as an address and usually crashes. Declare `extern int a[];`.
@trap Saying "an array name is a const pointer".
@key
- an array is a block of elements
- it decays to a pointer
- sizeof and & show the difference

### [ac-param] [junior] Why does sizeof give 8 for an array inside a function?
@short
Because a parameter written as int a[10] is really int star a. The array turned into a pointer when it was passed, so sizeof gives the pointer size. I pass the length as well, or better, use a span, or take a reference to the array in a template if I need to keep the size.
@detail
GCC and Clang warn about it with `-Wsizeof-array-argument`.

`std::size(a)` is safer than `sizeof(a)/sizeof(a[0])` because it does not compile when `a` is a pointer.
@follow What is inside a std::span? :: A pointer and a length. It does not own the data, so pass it by value.
@trap Writing 10 in `int a[10]` and expecting the compiler to check it.
@key
- an array parameter is a pointer
- pass the length or a span
- std::size

### [ac-memcpy] [junior] What is the difference between memcpy and memmove?
@short
Both copy n bytes. memcpy assumes the source and destination do not overlap; if they do, it is undefined behavior. memmove works even when they overlap, by choosing whether to copy from the front or from the back. When I am not sure, I use memmove, and the extra cost is tiny.
@detail
Copy forward when the destination is at a lower address than the source, and backward when it is higher, so you never overwrite source bytes you have not read.

Both work only on trivially copyable types.
@follow How would you write memmove? :: Cast to unsigned char*. If dst < src copy from the front, otherwise copy from the back.
@trap Using memcpy to copy an array of `std::string`.
@key
- memcpy forbids overlap
- memmove picks a direction
- trivially copyable types only

### [ac-strncpy] [middle] What is dangerous about strcpy, and what do you use instead?
@short
strcpy copies until the terminator without knowing how big the destination is, so it easily overflows the buffer. strncpy has a limit but may leave out the terminator. In C I use snprintf and check the return value to see whether the text was cut. In C++ I use std::string.
@detail
`snprintf` returns the length it **needed**, not counting `\0`. A result of `size` or more means the text was truncated.

`strncpy` also fills the rest with zeros, so copying a short string into a large buffer is slow.
@follow How is a stack buffer overflow exploited? :: By overwriting the return address to redirect the program. Stack canaries, ASLR and a non-executable stack reduce the risk.
@trap Answering "just use strncpy, it is safe".
@key
- strcpy does not know the destination size
- strncpy may omit \0
- snprintf, check the return value
- std::string

### [ac-2d] [middle] How do int m[3][4] and int** differ in memory?
@short
int m[3][4] is 12 numbers in one block, stored row by row, and an address needs just a multiply and an add. int star star points to an array of pointers with each row in its own block, so reading an element takes two memory reads and is more likely to miss the cache. That is why you cannot pass this array to a function taking int star star.
@detail
To pass `m` to a function: `void f(int (*m)[4], int rows)`, because the column count is needed to compute addresses.

For a matrix sized at run time, one `vector` of length `rows*cols` is the most cache-friendly choice.
@follow Why is iterating by row faster than by column? :: Because the elements in a row are adjacent and share cache lines. By column, every step jumps to another cache line.
@trap Saying "a two-dimensional array is a pointer to a pointer".
@key
- one contiguous block, row by row
- int** needs two memory reads
- the column count is needed for the address

### [ac-trivially] [senior] When may you use memcpy on a class?
@short
When it is trivially copyable: no user-written copy or move constructors, assignment operators or destructor, no virtual functions, and the same for all its members. I check it with a static_assert on is_trivially_copyable. For a class that owns a resource, such as string, memcpy leaves two objects holding the same pointer, which ends in a double free.
@detail
`std::vector<int>` already uses `memmove` when its elements are trivially copyable, so `std::copy` is as fast as `memcpy` and safer.

`memcpy` is also a valid way to read a type's bytes, instead of casting pointers and breaking strict aliasing.
@follow Is it fine to send a struct over the network with memcpy? :: Only if both sides have the same layout: padding, type sizes and byte order must all match. Writing each field separately is safer.
@trap Saying "you can memcpy a struct but not a class".
@key
- trivially copyable
- check with static_assert
- owning classes end in a double free
- std::copy is already optimized

### [ac-bounds] [senior] How would you make an old C++ project full of C arrays safer?
@short
I would not rewrite it all at once. First turn on warnings, run the tests with AddressSanitizer, and fuzz the functions that take outside data. Then change interfaces from pointer and length pairs to span and string_view, since callers barely change. Finally, replace owning buffers with vector, array and string.
@detail
Start with the places that read data from the network, files or users.

Turn on the library's checks in test runs: `-D_GLIBCXX_ASSERTIONS`. Many teams keep it on in release builds because it is cheap.
@follow Do hot loops need to keep raw pointers? :: Usually not. A vector's operator[] compiles to the same instructions as a C array. Measure before keeping an exception.
@trap Proposing to rewrite everything in one go.
@key
- warnings, ASan and fuzzing first
- span and string_view in interfaces
- vector, array and string for buffers
- step by step, outside data first

## 8. Before you walk into the interview

**Five things to remember**

1. An array is not a pointer, but it converts to one and loses its length.
2. `sizeof("hello")` is 6, `strlen("hello")` is 5.
3. A parameter `int a[10]` is just `int* a`.
4. Use `memmove` when regions may overlap; both work only on trivially copyable types.
5. `strncpy` may omit the `\0`; use `snprintf` or `std::string`.

**Useful phrases**

| Term | How to use it |
|---|---|
| decay | An array decays to a pointer to its first element. |
| null terminator | You must leave room for the null terminator. |
| buffer overflow | strcpy can cause a buffer overflow. |
| overlap | Use memmove when the regions overlap. |
| contiguous | Array elements are contiguous in memory. |

**Further reading:** [Array declaration](https://en.cppreference.com/w/cpp/language/array) · [std::memmove](https://en.cppreference.com/w/cpp/string/byte/memmove) · [std::span](https://en.cppreference.com/w/cpp/container/span)
