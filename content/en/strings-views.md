# string, string_view and span
@hook A `std::string` owns its characters. A `string_view` and a `span` only look at somebody else's data, which makes them very cheap and very easy to leave pointing at something that has been destroyed.

## Overview

In C, a string is just a pointer to the first character. The programmer has to remember three things: how long it is, who allocated the memory and who releases it. Forget one and you get an overflow, a leak or a crash. `std::string` takes care of all three.

But many functions only need to **look** at a string: count letters, find a word. Creating a whole new `string` just to look at it is a waste. So C++17 added `string_view`, and C++20 added `span` for arrays.

For every string, ask one question: **who owns these characters?**

- A `string` is the **house owner**: it has its own house, can rebuild it, and clears it out when it leaves.
- A `string_view` only holds a **slip of paper with the address**: very light, but useless once the house is torn down.

```map
std::string :: A string that owns its memory.
Small string optimization :: Short strings live inside the object and need no heap.
std::string_view :: Looks, but does not own.
std::span :: The same idea for any array.
Joining strings and converting to numbers :: Places that are slow or wrong when you do not expect it.
```

## 1. std::string

### What it is

A class that holds a contiguous sequence of characters, allocates and releases its own memory, knows its length, and always keeps an extra `\0` at the end so that it can be passed to C functions.

| | `const char*` | `std::string` |
|---|---|---|
| What it is | an address | an object that owns memory |
| Getting the length | count up to `\0`, O(n) | `size()`, O(1) |
| `==` compares | addresses | contents |
| Changing, appending | no | yes |

### How to use it

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string s = "hello";
    s += " world";                                  // append at the end
    s[0] = 'H';
    std::cout << s << " " << s.size() << "\n";

    std::cout << s.find("wor") << " " << s.substr(6, 3) << "\n";
    if (s.find("xyz") == std::string::npos) std::cout << "not found\n";
    std::cout << (s == "Hello world") << "\n";      // compares the contents
}
```
```output
Hello world 11
6 wor
not found
1
```

### Under the hood

Inside it is like a `vector<char>`: a pointer, a length and a `capacity`. When it runs out of room it asks for a block that is larger by a factor and copies everything over. So all the rules about invalid pointers for `vector` hold for `string` too.

### When to use it

When you need to **keep** a string: a class member, an element of a container, the return value of a function.

### Common mistakes

**`if (s.find("x"))`.** `find` returns a **position**. Found at the start means 0, which is `false`. Not found means `npos`, a huge number, which is `true`. Exactly the wrong way round. Always compare with `std::string::npos`, or use `starts_with` (C++20) or `contains` (C++23).

**Keeping the result of `c_str()` across a change.** `const char* p = s.c_str(); s += "...";` can make `s` move to another block, and `p` becomes a dangling pointer.

**Thinking that `size()` counts letters.** A `std::string` only knows bytes. In UTF-8 an accented letter takes 2 or 3 bytes:

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string s = "Việt";
    std::cout << s.size() << "\n";     // V, i and t take 1 byte each, ệ takes 3
}
```
```output
6
```

So `s[2]` is not the letter `ệ` but one third of it, and `substr` can cut a letter in half. Comparing, joining and searching for a substring still work. To count or cut by letters, use a Unicode library such as ICU.

## 2. Small string optimization

### What it is

Most strings in a program are very short: names, codes, keywords. One heap allocation for each would be a waste. The **small string optimization** (SSO) is how libraries keep a short string **inside the `string` object itself**, without touching the heap.

```diagram string-sso
1. A short string lives **inside the object** and needs no heap.
2. A string over the limit must allocate on the heap. The object then holds just a pointer, a length and a capacity.
3. A `string_view` points straight at those characters. Copying it copies just 16 bytes.
```

### How to use it

There is nothing to write. But you can check where the characters are:

```cpp run varies
#include <iostream>
#include <string>

// are the characters inside the object itself?
bool inside(const std::string& s) {
    auto* obj = reinterpret_cast<const char*>(&s);
    return s.data() >= obj && s.data() < obj + sizeof s;
}

int main() {
    std::string a = "short";
    std::string b = "a string that is too long to fit inside";
    std::cout << sizeof a << " " << sizeof b << "\n";
    std::cout << inside(a) << " " << inside(b) << "\n";
    std::cout << std::string().capacity() << "\n";
}
```
```output
32 32
1 0
15
```

With GCC's library the object has 32 bytes and strings of up to **15 characters** fit inside. With Clang's library it is 24 bytes and 22 characters. The C++ standard does not prescribe these numbers.

### Under the hood

In the past some libraries used another method, **copy-on-write**: several `string`s shared one block of memory, and a private copy was made only when somebody changed it. Nobody does this any more, for two reasons. C++11 introduced requirements that this method cannot meet: `s[i]` must not invalidate pointers taken earlier. And with several threads the shared counter has to be atomic, which often costs more than copying a short string.

### Common mistakes

**Thinking that moving a `string` always just swaps a pointer.** For a short string the characters are inside the object, so a move still has to copy them. A `c_str()` pointer taken from the old object does not point to the new contents either.

**Relying on the number 15.** Another compiler, another number. To avoid allocations, use `reserve` or your own buffer.

## 3. std::string_view

### What it is

A `std::string_view` (C++17) consists of just **a pointer and a length**: 16 bytes. It looks at a string that already exists somewhere, is read only, and **owns nothing**.

```diagram view-window
1. `s` owns these 11 characters.
2. `v` only notes: start at the letter `w`, length 5. Not a single character is copied.
3. When `s` is destroyed, the characters are given back. `v` does not know that and still points to the old place: it **dangles**.
```

### How to use it

```cpp run
#include <iostream>
#include <string>
#include <string_view>

int countA(std::string_view s) {  // accepts std::string and C strings, no copy
    int n = 0;
    for (char c : s) n += (c == 'a');
    return n;
}

int main() {
    std::string s = "banana";
    std::cout << countA(s) << " " << countA("kayak") << "\n";

    std::string_view line = "name=An";
    auto eq = line.find('=');
    std::string_view key = line.substr(0, eq);          // creates no new string
    std::string_view value = line.substr(eq + 1);
    std::cout << key << " -> " << value << "\n";
}
```
```output
3 2
name -> An
```

### Under the hood

`substr` of a `string` has to create a new string and copy characters. `substr` of a `string_view` only changes two numbers, so it is O(1) no matter how long the piece is.

On Linux x86-64 a `string_view` passed by value fits into two registers. So simply write `void f(std::string_view s)`, no `const&` needed.

### When to use it

| Your function | Parameter |
|---|---|
| only reads the string while it runs | `std::string_view` |
| needs to keep a copy | `std::string`, then `std::move` into the member |
| has to pass it on to a C function | `const std::string&` |

### Common mistakes

**A view of a temporary string.** The most common bug:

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

The same applies to a `string_view` as a class member: the original string must outlive the object. If you are not sure, store a `std::string`.

**Passing `v.data()` to a C function.** A C function reads until it meets a `\0`, and a view does not promise a `\0` at its end. For the view "hello" cut out of `"hello world"`, `printf("%s")` prints the rest as well. That is why `string_view` deliberately has **no** `c_str()`. If you need a `\0`, create `std::string(v)`.

**Looking up a view in an `unordered_map<string, V>`.** `find` requires the exact key type, so a `string` has to be created for every lookup. To avoid that, use *heterogeneous lookup*: for `map`, declare the comparator `std::less<>`; for `unordered_map` (C++20), provide a hash function and a comparison that contain the line `using is_transparent = void;`.

## 4. std::span

### What it is

`std::span<T>` (C++20) is the same idea for **any array**: a pointer and a number of elements, looking at a contiguous sequence without owning it. Unlike `string_view` it **can change the elements**, unless you write `span<const T>`.

It replaces the C style pair of parameters `(int* a, size_t n)`, where it is very easy to pass the wrong length.

### How to use it

```cpp run
#include <array>
#include <iostream>
#include <span>
#include <vector>

int sum(std::span<const int> a) {              // read only
    int s = 0;
    for (int x : a) s += x;
    return s;
}
void doubleAll(std::span<int> a) { for (int& x : a) x *= 2; }      // can modify

int main() {
    int raw[] = {1, 2, 3};
    std::vector<int> v{4, 5, 6, 7};
    std::array<int, 2> a{10, 20};
    std::cout << sum(raw) << " " << sum(v) << " " << sum(a) << "\n";

    doubleAll(std::span(v).first(2));          // only the first two elements
    std::cout << v[0] << " " << v[1] << " " << v[2] << "\n";
}
```
```output
6 22 30
8 10 6
```

One function `sum` accepts a C array, a `vector` and a `std::array` without being a template.

### When to use it

For parameters of functions that work on a contiguous sequence of numbers: buffers, images, signals.

### Common mistakes

**Mixing up the two places for `const`.** `span<const int>` means the **elements** must not be changed. `const span<int>` means the span must not be pointed **somewhere else**, while the elements can still be changed. Exactly like `const int*` and `int* const`.

**Keeping a `span` across a `push_back`.** When the `vector` moves house, the `span` dangles like any other pointer.

## 5. Joining strings and converting to numbers

### What it is

Two everyday jobs with strings, and two places where trouble is common: joining many strings easily gets **slow**, and turning a string into a number easily misses **errors**.

### How to use it

`a = a + x` and `a += x` look the same. Count the characters that have to be copied to see the difference:

```cpp run
#include <cstddef>
#include <iostream>
#include <string>

int main() {
    const int n = 1000;
    std::size_t copied = 0;

    std::string a;
    for (int i = 0; i < n; ++i) {
        a = a + "x";  // builds a new string, copies from the start again
        copied += a.size();
    }
    std::cout << "a = a + x: " << copied << "\n";

    std::string b;
    b.reserve(n);                    // the length is known
    for (int i = 0; i < n; ++i) b += "x";
    std::cout << "b += x: " << b.size() << "\n";
}
```
```output
a = a + x: 500500
b += x: 1000
```

The first way is O(n²), 500 times more work for only 1000 characters. `+=` is amortized O(1), because a `string` grows by a factor just like a `vector`.

For turning a string into a number there are two functions to know. `std::stoi` is convenient but throws exceptions and ignores extra text at the end. `std::from_chars` (C++17) is faster, does not throw, accepts a piece of a `string_view`, and tells you how far it got:

```cpp run
#include <charconv>
#include <iostream>
#include <string_view>
#include <system_error>

int main() {
    for (std::string_view s : {"42", "42abc", "abc"}) {
        int n = 0;
        auto [end, err] = std::from_chars(s.data(), s.data() + s.size(), n);
        if (err != std::errc{}) std::cout << "not a number\n";
        else std::cout << n << ", used " << end - s.data() << " of " << s.size() << "\n";
    }
}
```
```output
42, used 2 of 2
42, used 2 of 5
not a number
```

### When to use it

- Joining many pieces: `+=` into one string, with `reserve` first if you can estimate the length.
- With formatting: C++20's `std::format("{}: {:.2f}", name, x)`, short and type-checked at compile time.

### Common mistakes

**Forgetting to check for left-over text.** The middle line above: `"42abc"` still converts to 42. With user input, check that the whole string was used.

## 6. Putting it together

| | `const char*` | `std::string` | `std::string_view` |
|---|---|---|---|
| Owns the memory | no | yes | no |
| Knows its length | no | yes | yes |
| Ends with `\0` | by convention | always | not guaranteed |
| Copying | cheap | may allocate | cheap |
| Main risk | overflow, dangling | the smallest | dangling |

**The rule for choosing:** `string` for keeping, `string_view` for read-only parameters, `span` for sequences of numbers. Do not return a `string_view` from a function unless you are certain that the original data is still alive.

If several places need to hold one large read-only string, use a `std::shared_ptr<const std::string>`.

**An example with all three, each doing its own job.** Reading a configuration of the form `key=value;...`:

```cpp run
#include <iostream>
#include <map>
#include <span>
#include <string>
#include <string_view>

using Config = std::map<std::string, std::string>;    // kept for long: string

Config parse(std::string_view text) {                 // only read: string_view
    Config out;
    while (!text.empty()) {
        auto end = text.find(';');
        auto item = text.substr(0, end);  // look at a piece, nothing copied yet
        if (auto eq = item.find('='); eq != item.npos)
            // the copy happens here
            out[std::string(item.substr(0, eq))] = item.substr(eq + 1);
        text.remove_prefix(end == text.npos ? text.size() : end + 1);
    }
    return out;
}

// any array: span
void print(std::span<const char* const> keys, const Config& c) {
    for (const char* k : keys) std::cout << k << ": " << c.at(k) << "\n";
}

int main() {
    const char* keys[] = {"host", "port"};
    print(keys, parse("port=8080;host=local;debug"));
}
```
```output
host: local
port: 8080
```

The function `parse` cuts the text into pieces without copying anything. Only the two pairs that really must be kept are copied into `string`s, because they have to outlive `text`. The piece `debug` has no `=`, so it is skipped without a single allocation.

## 7. Interview questions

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

## 8. Before you walk into the interview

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
