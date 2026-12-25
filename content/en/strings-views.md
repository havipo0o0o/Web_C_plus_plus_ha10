# string, string_view and span
@hook A `std::string` owns its characters. A `string_view` or a `span` only looks at someone else's data, which makes it very cheap, and very easy to point at something already destroyed.

## 1. Definition and how it works

- **`std::string`**: a resizable sequence of characters that manages its own memory and always has a `\0` at the end.
- **`std::string_view`** (C++17): a pointer and a length that look at an existing string, read-only.
- **`std::span<T>`** (C++20): the same idea for any array; it can modify elements when `T` is not `const`.

### Under the hood: SSO

```diagram string-sso
1. A short string lives **inside the object** and needs no heap. This is the *small string optimization* (SSO).
2. A string over the limit must allocate on the heap. The object then holds just a pointer, a length and a capacity.
3. A `string_view` points straight at those characters. Copying it copies just 16 bytes.
```

In GCC's library, `sizeof(std::string)` is 32 and strings of up to **15 characters** live inside the object. In Clang's library it is 24 bytes and 22 characters. The C++ standard does not fix these numbers.

```cpp run varies
#include <iostream>
#include <string>
#include <string_view>

int main() {
    std::string a = "short";
    std::string b(26, 'x');
    std::cout << sizeof a << " " << a.capacity() << "\n";
    std::cout << sizeof b << " " << b.capacity() << "\n";
    std::cout << sizeof(std::string_view) << "\n";
}
```
```output
32 15
32 26
16
```

### Under the hood: why string_view is cheap

`substr` on a `std::string` creates a new string: it copies the characters and may allocate. `substr` on a `string_view` only changes the pointer and the length, so it is O(1).

On x86-64 Linux, a `string_view` passed by value fits in two registers. So write `void f(std::string_view s)`; no `const&` needed.

## 2. Usage and pitfalls

| Your function | Parameter to use |
|---|---|
| only reads the string while it runs | `std::string_view` |
| needs to keep a copy | `std::string` by value, then `std::move` into the member |
| calls a C API that needs `\0` | `const std::string&` |
| reads any sequence of numbers | `std::span<const int>` |

```cpp good run
#include <iostream>
#include <span>
#include <vector>

int sum(std::span<const int> a) {
    int s = 0;
    for (int x : a) s += x;
    return s;
}

int main() {
    int raw[] = {1, 2, 3};
    std::vector<int> v{4, 5, 6, 7};
    std::cout << sum(raw) << " " << sum(v) << " " << sum(std::span(v).first(2)) << "\n";
}
```
```output
6 22 9
```

### Mistake 1: a string_view into a temporary string

```cpp bad run asan expect=AddressSanitizer
#include <iostream>
#include <string>
#include <string_view>

std::string makeName() { return "a name long enough to live on the heap"; }

int main() {
    std::string_view v = makeName();   // the temporary dies at the ;
    std::cout << v << "\n";
}
```

The same goes for a `string_view` data member: the original string must outlive the object. If you need to keep the text, store a `std::string`.

### Mistake 2: assuming a view's `data()` ends with `\0`

`std::string_view("hello world").substr(0, 5).data()` still points at `hello world`. Passing it to `printf("%s")` or `atoi` reads past the view. If you need the `\0`, create a `std::string(v)`; to parse a number, use `std::from_chars`.

### Mistake 3: pointers and views break when the string changes

Anything that makes the `string` reallocate, such as `append` or `+=`, invalidates any `c_str()`, iterator or `string_view` you took earlier. The rules are the same as for `vector`.

### Mistake 4: concatenating in a loop

`s = s + x;` creates a new string on every pass, O(n²) in total. `s += x;` appends in place, amortized O(1) per character. If you know the length, call `reserve` first.

## 3. Comparison

| | `const char*` | `std::string` | `std::string_view` |
|---|---|---|---|
| Owns memory | no | yes | no |
| Knows its length | no, must count in O(n) | yes, O(1) | yes, O(1) |
| Ends with `\0` | by convention | always | not guaranteed |
| Copying | cheap | may allocate | cheap |
| Risk | dangling, overflow | lowest | dangling |

**How to choose:** store with `string`, take read-only parameters as `string_view`, and do not return a `string_view` unless you are sure the original data is still alive.

## 4. Interview questions

### [sv-string-cstr] [fresher] What is the difference between std::string and const char*?
@short
std::string is a class that owns its memory: it allocates, frees, and knows its length. const char* is just a pointer to characters that end with a null terminator, so you have to count to get the length. Comparing strings with == compares the contents; comparing two const char pointers compares addresses.
@detail
From `string` to C: `s.c_str()`. That pointer is valid only while `s` is alive and unmodified.

From `const char*` to `string`: the conversion is implicit, but passing `nullptr` is UB.
@follow Where does the literal "abc" live? :: In read-only memory, usually `.rodata`, for the whole life of the program. Its type is `const char[4]`. Writing to it is UB.
@trap Comparing two `const char*` with `==` and thinking it compares contents.
@key
- string owns and frees its memory
- string knows its length, const char* must count
- == on const char* compares addresses
- c_str() gives a C string

### [sv-param] [fresher] How should you pass a string to a function?
@short
If the function only reads it, I use std::string_view by value, because it accepts both a string and a C string without copying. Before C++17 I would use const std::string&. If the function needs to keep the string, I take a std::string by value and move it into the member.
@detail
With `const std::string&`, calling `f("a very long literal ...")` has to create a temporary `string`, which may allocate. `string_view` does not.
@follow When should you not use string_view? :: When the function must call a C API that needs the `\0`, or when it stores the text for later. In both cases you have to create a string anyway.
@trap Passing `std::string` by value to a function that only reads it.
@key
- string_view for read-only parameters
- no copy, accepts both string and C string
- take by value and move when keeping it

### [sv-sso] [junior] What is the small string optimization?
@short
It stores short strings directly inside the std::string object instead of allocating on the heap. That makes short strings fast to create and destroy, and friendly to the cache. In GCC the limit is 15 characters. It is a library choice, not something the standard requires.
@detail
The object has a shared area: it holds the characters when the string is short, and the capacity when it is long.

One consequence: moving a short string is **not** cheaper than copying it, because the bytes inside the object still have to be copied. Moving a long string only transfers a pointer.
@follow After moving a short string, is the old c_str() pointer still good? :: Do not use it. The characters lived in the old object, and the new object has its own at a different address. This is also why swapping two strings invalidates pointers and iterators.
@trap Saying "std::string is always on the heap" or "always on the stack".
@key
- short strings live in the object, no allocation
- faster and cache-friendly
- the limit depends on the library (GCC 15)
- moving a short string still copies bytes

### [sv-dangling] [junior] What is dangerous about string_view?
@short
A string_view does not own its data, so it does not keep the original string alive. If that string is destroyed or reallocates, the view dangles, and reading it is undefined behavior. The most common mistake is initializing a view from a function that returns a temporary string.
@detail
Safe: as a function parameter, because the argument lives until the function returns.

Suspicious: returning a view, storing one in a member, or passing one to another thread.

A view of a string literal is always safe, because the literal lives for the whole program.
@follow Can the compiler catch it? :: Partly. Clang warns about some cases of binding to a temporary. AddressSanitizer catches it at run time if the memory has been freed. Do not rely on them completely.
@trap Saying "string_view is a faster string, so replace them all".
@key
- does not own its data
- dangles if the string is destroyed or changed
- never bind it to a temporary string
- safe as a parameter

### [sv-null] [middle] Why must you not pass string_view::data() to a C function?
@short
A C function reads until it finds a null terminator, but a string_view only has a pointer and a length, with no guarantee of a terminator at its end. If the view is the first 5 characters of a longer string, the C function reads the rest too, or even past the array. I would create a std::string and use its c_str().
@detail
With `printf` you can pass the length using `%.*s`: `printf("%.*s", int(v.size()), v.data());`.

To parse a number, use `std::from_chars(v.data(), v.data() + v.size(), out)`: it needs no `\0`, does not allocate and does not depend on the locale.
@follow Why does string_view have no c_str()? :: So that nobody is misled. Having `c_str()` would promise a `\0`, and a view cannot make that promise.
@trap Saying "data() and c_str() are the same". That is true only of `std::string` since C++11.
@key
- a view does not guarantee a \0
- the C function reads past the view
- make a std::string and use c_str(), or from_chars

### [sv-span] [middle] What is std::span and when do you use it?
@short
std::span is a pointer and a length over a contiguous sequence, such as a C array, a std::array or a vector. It replaces the pointer-and-size pair of parameters, so it is harder to pass the wrong length. A span of const T is read-only. Like string_view, it does not own the data.
@detail
It comes in two forms: with a run-time length (`span<int>`) and with a fixed length (`span<int, 3>`); the latter only stores the pointer.

`first(n)`, `last(n)` and `subspan(pos, n)` take slices without copying.

A span's `operator[]` does not check bounds. `at()` arrives only in C++26.
@follow How does span<const int> differ from const span<int>? :: The first does not let you modify the elements. The second only stops the span from being pointed elsewhere; the elements can still change. It is the same difference as `const int*` versus `int* const`.
@trap Saying "span is a container".
@key
- a pointer and a length over contiguous data
- non-owning
- replaces the pointer-and-size pair
- span<const T> for read-only access

### [sv-concat] [middle] How do you concatenate many strings efficiently?
@short
Append to one string with += or append, and call reserve first if you can estimate the length. Avoid s = s + x in a loop, because each pass builds a new string and copies everything again, which is quadratic in total. Since C++20 there is std::format when you need formatting.
@detail
`a + b + c + d` on one line is not as bad as people think: the intermediate result is an rvalue, so the later additions append directly to it.

`ostringstream` is convenient but usually slower than `append`, because it goes through the stream and locale layers.
@follow Why is `+=` amortized O(1)? :: Because the capacity grows geometrically, as in a vector. The total number of bytes copied by reallocations is proportional to the final length.
@trap Saying "+ and += are the same".
@key
- += or append
- reserve when you know the length
- s = s + x in a loop is O(n²)

### [sv-lookup] [senior] What is the problem with looking up an `unordered_map<string, V>` by string_view?
@short
By default, find takes exactly the key type, so you have to build a std::string from the view, which may allocate on every lookup. The solution is heterogeneous lookup: for map, use the std::less<> comparator; for unordered_map, since C++20, provide a hash and an equality that declare is_transparent.
@detail
```cpp good run
#include <iostream>
#include <string>
#include <string_view>
#include <unordered_map>

struct StringHash {
    using is_transparent = void;
    std::size_t operator()(std::string_view s) const {
        return std::hash<std::string_view>{}(s);
    }
};

int main() {
    std::unordered_map<std::string, int, StringHash, std::equal_to<>> port{{"http", 80}};
    std::string_view line = "http://example";
    auto it = port.find(line.substr(0, 4));   // builds no string
    std::cout << it->second << "\n";
}
```
```output
80
```

The standard guarantees that `hash<string>` and `hash<string_view>` give the same result for the same contents.
@follow Why is it not on by default? :: Because it could change the behavior of existing code, and not every type hashes consistently with the key. The author has to opt in to that promise.
@trap Using `unordered_map<string_view, V>` "for speed" and forgetting who keeps the original strings alive.
@key
- the default find needs a temporary string
- heterogeneous lookup
- is_transparent, std::less<> or a transparent hash

### [sv-cow] [senior] Why does modern std::string no longer use copy-on-write?
@short
With copy-on-write, several strings share one buffer until someone modifies it. Since C++11 the standard indirectly forbids it, because operator[] must not invalidate existing iterators or references. Also, with threads the reference count has to be atomic, so the cost usually outweighs the benefit. The small string optimization and move semantics cover most of the need.
@detail
Under COW, calling `s[0]` on a non-const string has to make a private copy first, because the caller might write. That copy invalidates older pointers.

GCC switched in version 5, which is why it has two ABIs. A link error that mentions `std::__cxx11::basic_string` usually means you mixed libraries built with different ABIs.
@follow What if you need to share one large read-only string widely? :: Use a `std::shared_ptr<const std::string>`. The intent is clear, and you pay for the reference count only where you need it.
@trap Saying "copying a string is cheap because of copy-on-write".
@key
- COW shares a buffer until a write
- C++11 indirectly forbids it through the invalidation rules
- atomic reference counts are costly with threads
- SSO and moves replace it

## 5. Before you walk into the interview

**Five things to remember**

1. A `string` owns; a `string_view` or `span` only borrows.
2. Short strings live inside the object, thanks to SSO.
3. Never initialize a `string_view` from a temporary `string`.
4. A `string_view` is not guaranteed to end with `\0`.
5. In a loop, concatenate with `+=`, not `s = s + x`.

**Useful phrases**

| Term | How to use it |
|---|---|
| non-owning | string_view is a non-owning view. |
| null-terminated | A string_view may not be null-terminated. |
| dangling | The view dangles once the string is destroyed. |
| contiguous | A span refers to contiguous memory. |
| to outlive | The string must outlive the view. |

**Further reading:** [std::string_view](https://en.cppreference.com/w/cpp/string/basic_string_view) · [std::span](https://en.cppreference.com/w/cpp/container/span) · [std::from_chars](https://en.cppreference.com/w/cpp/utility/from_chars)
