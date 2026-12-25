# Arrays, C strings and memcpy
@hook C-style arrays and strings cause most buffer overflows. Once `sizeof`, array decay and the `\0` character are solid, you can answer a whole series of classic questions.

## 1. Definition and how it works

- **Array** `T a[N]`: `N` elements next to each other. `N` must be known at compile time and is part of the type.
- **C string**: a `char` array that ends with the character `\0`. Its length is not stored anywhere.
- **Array decay**: in most expressions an array converts to a pointer to its first element and loses its length.

```diagram array-decay
1. `sizeof` counts the `\0`, `strlen` does not.
2. With `const char* p = s;`, or when passing `s` to a function, only the address of the first element is left.
```

```cpp run
#include <cstring>
#include <iostream>

void f(int a[10]) { std::cout << sizeof(a) << "\n"; }      // really int* a

template <std::size_t N>
void g(int (&a)[N]) { std::cout << sizeof(a) << " " << N << "\n"; }

int main() {
    int a[10] = {};
    std::cout << sizeof(a) << "\n";
    f(a);
    g(a);
    char s[] = "hello";
    std::cout << sizeof(s) << " " << std::strlen(s) << "\n";
}
```
```output
40
8
40 10
6 5
```

An array does **not** decay when used with `sizeof`, used with `&`, bound to a reference to an array, or when a string literal initializes a `char` array.

### Under the hood: what `a[i]` means

`a[i]` means exactly `*(a + i)`, a read at address `a + i * sizeof(T)`. On x86-64 that is usually one instruction, such as `mov eax, [rdi + rsi*4]`. **There is no bounds check.**

### Under the hood: two-dimensional arrays

`int m[2][3]` is 6 numbers in a row, stored row by row. It decays to `int (*)[3]`, not `int**`. An `int**` is an array of pointers, with each row somewhere else.

## 2. Usage and pitfalls

In new C++ code use `std::array`, `std::vector`, `std::string` and `std::span`. Keep C-style arrays for talking to C libraries.

### Mistake 1: no room for `\0`

```cpp bad run asan expect=AddressSanitizer
#include <cstring>
#include <iostream>

int main() {
    const char* src = "hello";
    char* copy = new char[std::strlen(src)];       // missing +1
    std::strcpy(copy, src);
    std::cout << copy << "\n";
    delete[] copy;
}
```

### Mistake 2: believing that `strncpy` is always safe

```cpp run
#include <cstdio>
#include <cstring>
#include <iostream>

int main() {
    char a[4];
    std::memcpy(a, "abcd", 4);                       // what strncpy(a, "abcdef", 4) leaves
    std::cout << (a[3] == '\0') << "\n";             // 0: no terminator

    char b[4];
    int need = std::snprintf(b, sizeof b, "%s", "abcdef");
    std::cout << b << " " << need << "\n";           // always terminated, tells you it was cut
}
```
```output
0
abc 6
```

`strncpy` does not add a `\0` when the source is `n` characters or longer. `snprintf` always does (if the size is greater than 0) and returns the length it needed.

### Mistake 3: `memcpy` on overlapping regions

```cpp run good
#include <cstring>
#include <iostream>

int main() {
    char s[] = "abcdef";
    std::memmove(s + 2, s, 4);      // overlapping: memmove is required
    std::cout << s << "\n";
}
```
```output
ababcd
```

`memcpy` assumes the two regions do not overlap. If they do, it is UB, even though it sometimes works.

### Mistake 4: comparing C strings with `==`

`p == "abc"` compares addresses, not contents. Use `strcmp(p, "abc") == 0`, or switch to `std::string_view`.

### Mistake 5: modifying a string literal

`"abc"` lives in read-only memory. `char* p = "abc";` has been invalid since C++11. To modify it, make a copy: `char s[] = "abc";`.

## 3. Comparison

| | `T a[N]` | `std::array<T, N>` | `std::vector<T>` |
|---|---|---|---|
| Where elements live | in place | in place | on the heap |
| Size | known at compile time | known at compile time | can change at run time |
| Turns into a pointer | automatically | no | no |
| Assign, return from a function | no | yes | yes |
| Bounds checking | no | `at()` | `at()` |

| | `memcpy` | `memmove` | `strcpy` | `std::copy` |
|---|---|---|---|---|
| Stops | after n bytes | after n bytes | at `\0` | at the end of the range |
| Overlapping regions | UB | fine | UB | only if the destination comes first |
| Works on | trivially copyable types | trivially copyable types | C strings | any type |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
