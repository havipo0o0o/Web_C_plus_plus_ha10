# optional, variant, expected and tuple
@hook A function returns -1 for "not found", until one day -1 is a valid value. These types let the **return type tell the truth**, so the compiler can remind the caller.

## Overview

Many bugs come from squeezing two meanings into one value: `-1` is a number and also "nothing", `nullptr` is a pointer and also "failure". The standard library has a few small types that each say exactly one thing:

| Type | It says | Since |
|---|---|---|
| `std::optional<T>` | there is a `T`, **or nothing** | 17 |
| `std::expected<T, E>` | there is a `T`, **or an error** `E` | 23 |
| `std::variant<A, B>` | there is **exactly one** of these types | 17 |
| `std::tuple<A, B>` | there are **all** of these | 11 |
| `std::any` | there is something, of any type | 17 |

```map
std::optional :: A value that may be missing.
std::variant :: Exactly one of a few given types.
std::expected :: A value, or the reason there is none.
pair, tuple and structured bindings :: Bundle a few values, then unpack them by name.
std::any :: Holds any type, and is therefore rarely needed.
```

## 1. std::optional

### What it is

`std::optional<T>` is a box: it either holds a `T` or is empty. It fits every question for which "nothing" is a **normal** answer: finding a person by name, reading a setting that may not be written down.

### How to use it

```cpp run good
#include <iostream>
#include <map>
#include <optional>
#include <string>

std::optional<int> ageOf(const std::map<std::string, int>& m, const std::string& name) {
    auto it = m.find(name);
    if (it == m.end()) return std::nullopt;              // empty
    return it->second;  // wrapped into an optional by itself
}

int main() {
    std::map<std::string, int> m{{"An", 20}, {"Baby", 0}};
    // use *a only once you know there is a value
    if (auto a = ageOf(m, "An")) std::cout << *a << "\n";
    std::cout << ageOf(m, "Chi").value_or(-1) << "\n";  // a fallback value
    // present, even though the value is 0
    std::cout << ageOf(m, "Baby").has_value() << "\n";
}
```
```output
20
-1
1
```

| Access | When empty |
|---|---|
| `*o`, `o->x` | **UB**, nothing is checked |
| `o.value()` | throws `std::bad_optional_access` |
| `o.value_or(d)` | returns `d` |

### Under the hood

The value sits **right inside** the optional, next to a `bool`. Nothing is allocated on the heap. Because of alignment `optional<int>` takes 8 bytes and `optional<double>` takes 16.

```diagram optional-variant
1. An empty `optional<int>`: the space for the `int` is there, but no object lives in it. The flag is 0.
2. Assign `o = 5`: the `int` is created in place and the flag becomes 1. The heap is not involved.
3. `variant<int, string>` works the same way, but the space is as wide as the **largest** type, and the flag becomes the **index** of the current type.
4. Assign a string: destroy the old `int`, create the `string` in the same place, and the index becomes 1.
```

### When to use it

Use it when the caller only needs to know **whether** there is a value. If they need to know **why not**, use `std::expected` or an exception.

### Common mistakes

**`if (o)` asks "is there a value", not "is the value true".** With `std::optional<bool> debug = false;`, `if (debug)` is **true**. Write `if (debug.value_or(false))`.

**`value_or` always evaluates its argument.** `o.value_or(loadFromDisk())` reads the disk even when `o` already has a value.

**`std::optional<Big>` as a parameter.** A caller who has a `Big` must copy it into the optional. For an optional parameter use `const Big*`.

## 2. std::variant

### What it is

`std::variant<int, std::string>` holds an `int` **or** a `std::string` and always knows which. It is a safe `union`: it runs the right constructor and destructor by itself and does not let you read the wrong type.

### How to use it

The best way to read it is `std::visit`, because the compiler makes you handle **every** type. The `Overloaded` trick below merges several lambdas into one object and is worth memorising:

```cpp run
#include <iostream>
#include <string>
#include <variant>
#include <vector>

// inherits from all lambdas under one name
template <class... F> struct Overloaded : F... { using F::operator()...; };

// monostate: "nothing yet"
using Json = std::variant<std::monostate, bool, double, std::string>;

std::string show(const Json& j) {
    return std::visit(Overloaded{
        [](std::monostate)       { return std::string("null"); },
        [](bool b)               { return std::string(b ? "true" : "false"); },
        [](double d)             { return std::to_string(static_cast<int>(d)); },
        [](const std::string& s) { return "\"" + s + "\""; },
    }, j);
}

int main() {
    for (const Json& j : std::vector<Json>{{}, true, 42.0, std::string("hi")}) std::cout << show(j) << " ";
    std::cout << "\n";
}
```
```output
null true 42 "hi" 
```

If you care about one type only, use `std::get_if`: `if (auto* s = std::get_if<std::string>(&j)) ...`.

### Under the hood

`std::visit` reads the index and jumps to the right function, like a `switch`. The compiler sees every branch and can often inline them, which is harder with virtual functions.

### When to use it

A **small, fixed** set of types: kinds of events, kinds of tokens, the states of a state machine. If others must **add new types** from outside, use [virtual functions](#/en/l/static-dynamic-poly).

### Common mistakes

**`std::get<int>(v)` while it holds a string** throws `std::bad_variant_access`.

**`valueless_by_exception`.** To change type, the variant destroys the old value first. If the constructor of the new one throws, nothing is left inside. Very rare, yet interviewers like to ask.

**The same type twice.** `variant<int, int>` is legal, but `std::get<int>` cannot choose. Use indexes, or better, two named structs.

## 3. std::expected

### What it is

`std::expected<T, E>` (C++23) holds the result `T` on success or the error `E` on failure. Unlike an exception, the error is visible **in the return type** and travels along the normal return path.

### How to use it

This needs `-std=c++23`; it was run with GCC 14:

```cpp good
#include <expected>
#include <print>
#include <string>

enum class Err { Empty, NotNumber };

std::expected<int, Err> toInt(const std::string& s) {
    if (s.empty()) return std::unexpected(Err::Empty);  // says why
    int v = 0;
    for (char c : s) {
        if (c < '0' || c > '9') return std::unexpected(Err::NotNumber);
        v = v * 10 + (c - '0');
    }
    return v;
}
std::expected<int, Err> half(int x) { return x / 2; }

int main() {
    auto r = toInt("84")
                 .and_then(half)  // runs only if the previous step succeeded
                 // changes the value inside
                 .transform([](int x) { return x + 1; });
    // 43 true
    std::println("{} {}", r.value(), toInt("8x").error() == Err::NotNumber);
}
```

The `and_then` chain stops at the **first** error and carries it to the end, so you need no `if` after every step. In C++23 `std::optional` also has `and_then`, `transform` and `or_else`.

### Under the hood

Inside there is a `union` of `T` and `E` plus a flag. Reporting an error is just returning an object, a matter of nanoseconds, while throwing an exception takes on the order of microseconds to find the handler and unwind the stack.

### When to use it

When failure is **common** and the direct caller can deal with it: parsing user input, reading packets. On C++17 or C++20, the library `tl::expected` works almost identically.

### Common mistakes

**Forgetting to check.** `*r` while it holds an error is UB, as with optional. Mark the function `[[nodiscard]]` so nobody ignores the result.

## 4. pair, tuple and structured bindings

### What it is

`std::pair<A, B>` bundles two values, `std::tuple<A, B, C>` any number. **Structured bindings** (C++17) unpack them into separate names, and also work with plain structs and arrays.

### How to use it

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <tuple>
#include <utility>

struct MinMax { int min, max; };  // names beat pair<int, int>
MinMax range(int a, int b) { return a < b ? MinMax{a, b} : MinMax{b, a}; }

int main() {
    auto [lo, hi] = range(9, 4);  // works with a plain struct
    std::cout << lo << hi << "\n";

    std::map<std::string, int> m;
    if (auto [it, added] = m.insert({"An", 1}); added) std::cout << it->first << " added\n";

    std::pair<int, int> p{1, 2};
    auto [a, b] = p;      a = 100;  // a belongs to a copy
    auto& [c, d] = p;     c = 7;  // c is p.first itself
    std::cout << p.first << " " << (std::tie(a, b) == std::make_tuple(100, 2)) << d << "\n";
}
```
```output
49
An added
7 12
```

### Under the hood

`auto [a, b] = p;` creates **one hidden object**, a copy of `p`; `a` and `b` name its two members. The `&` decides whether the hidden object is a copy or a reference; it does not apply to each name.

### When to use it

Use `pair` and `tuple` in templates or in a very small scope. A function that others call should return a **struct with named fields**: `result.max` is far clearer than `result.second`.

### Common mistakes

**`std::get<1>(t)` all over the code.** Reorder one element and everything is wrong, and the compiler may not notice if the types are the same.

## 5. std::any

### What it is

`std::any` holds one value of any type. To get it out you must name the exact type: `std::any_cast<int>(a)`. The wrong type throws `std::bad_any_cast`.

### How to use it

```cpp run
#include <any>
#include <iostream>
#include <string>

int main() {
    std::any a = 5;
    a = std::string("hello");  // any type may follow
    if (auto* s = std::any_cast<std::string>(&a)) std::cout << *s << "\n";
    // asking with a pointer never throws
    std::cout << (std::any_cast<int>(&a) == nullptr) << "\n";
}
```
```output
hello
1
```

### When to use it

Two reasonable places: a framework that carries user data it does not need to understand, and a plugin system. It is safer than `void*`, because it remembers the type and destroys the value. If you can list the possible types, `variant` is always better.

### Common mistakes

**`std::any a = "hi";`** holds a `const char*`, not a `std::string`. `any_cast<std::string>` throws.

## 6. Putting it together

**Choosing how to report errors.** This is a very common design question:

| | Use it when | Cost on success | Easy to ignore? |
|---|---|---|---|
| exception | errors are rare and handled far away | almost 0 | no: uncaught, the program stops |
| `expected<T, E>` | errors are common, the caller handles them | one `if` | hard, especially with `[[nodiscard]]` |
| `optional<T>` | "nothing" is not an error | one `if` | hard |
| error codes | C interfaces, projects without exceptions | one `if` | **very easy** |
| `assert` | a programmer's mistake, not bad data | 0 in release builds | no |

What matters most is that **the whole project follows one rule**. Mixing three ways in one library is worse than choosing a less than ideal one.

**Choosing a type in three questions:** All the values at once? A `struct` (or `tuple`). Only one of several types? `variant`. Possibly nothing? `optional`, or `expected` if the reason matters.

## 7. Interview questions

### [vo-optional] [fresher] What is std::optional for? How is it better than returning -1 or nullptr?
@short
optional describes a value that may be missing, such as the result of a search. Returning -1 relies on a convention and breaks when -1 is a valid value. Returning a pointer leaves open who must free it. With optional the return type says clearly that it may be empty, and the value is stored inside, so there is no heap allocation.
@detail
Use `if (auto r = find(x))` and then `*r`, or `value_or(fallback)`. `value()` throws when it is empty.
@follow What should you watch out for with optional<bool>? :: if (o) asks whether there is a value, not whether it is true. Write o.value_or(false) or o == true.
@trap Using *o without checking. That is UB; it does not throw.
@key
- a value or nothing
- visible in the return type
- no heap allocation

### [vo-pair] [fresher] When do you use pair or tuple, and when a struct?
@short
I use a struct when the values have their own meaning, because result.max reads better than result.second. pair and tuple suit template code, or very small places such as inserting into a map and comparing several fields with std::tie. For functions others call, I return a struct.
@detail
Since C++17 structured bindings work with structs too, so "tuples are easier to unpack" is no longer an argument.
@follow How can a function return two values? :: A struct, a pair or tuple, or reference parameters. I choose a struct; reference parameters are hard to read at the call and need variables declared beforehand.
@trap Returning a five-element tuple and using get<3>.
@key
- a struct has field names
- tuples for templates and std::tie

### [vo-binding] [junior] In auto [a, b] = p;, are a and b copies or references?
@short
The compiler creates a hidden object copied from p, and a and b name the two parts of that hidden object. So changing a does not change p. To change p write auto&, and to read without copying write const auto&.
@detail
It works with `pair`, `tuple`, arrays, and structs whose members are all `public`. The number of names must match exactly.
@follow What is wrong with for (auto [k, v] : m)? :: It copies the key and the value in every round, which is costly for strings. Use const auto& [k, v].
@trap Saying a and b are two independently declared variables.
@key
- one hidden object
- auto means a copy
- auto& to modify

### [vo-union] [junior] How does std::variant differ from a union?
@short
Both use one place for several types. But a union does not remember which one it holds, reading the wrong one is UB, and for types like string you must call the constructor and destructor yourself. variant stores an index as well, so asking for the wrong type throws, and it destroys the right type by itself. The price is a few bytes for the index.
@detail
`variant<int, double>` takes 16 bytes: 8 for the `double`, 1 for the index and 7 of padding.
@follow How do you represent an empty variant? :: Add std::monostate as the first type. A default-constructed variant then holds it.
@trap Saying variant allocates on the heap.
@key
- remembers the current type
- runs constructors and destructors
- throws on the wrong type

### [vo-visit] [middle] What are the ways to read a variant, and which do you choose?
@short
There is std::get by type or index, which throws when wrong. There is std::get_if, which returns a pointer, null when wrong. And std::visit calls the right function for the current type. I prefer visit with several lambdas merged into one, because when a new type is added to the variant, the compiler reports every place that does not handle it.
@detail
`template <class... F> struct Overloaded : F... { using F::operator()...; };` Before C++20 it also needs a deduction guide.
@follow What if one lambda in the visit takes const auto&? :: It catches all remaining types, so a new type no longer causes an error. Convenient, but it gives up the main benefit of visit.
@trap Writing a long chain of if (holds_alternative...). A new type is easily missed.
@key
- get, get_if, visit
- visit forces you to handle every type
- the Overloaded trick

### [vo-expected] [middle] Compare std::expected with exceptions.
@short
Exceptions keep error handling away from the main flow and cost almost nothing when all goes well, but throwing is slow and a declaration does not show what may be thrown. expected puts the error in the return type, so it is visible, has a steady cost, and works in projects without exceptions. In return callers must deal with it at each step, though and_then helps to chain. I use expected for common failures like bad input, and exceptions for rare ones that the direct caller cannot handle.
@detail
A constructor has no return value, so it cannot use `expected` directly. The usual way is a `private` constructor and a `static expected<T, E> create(...)`.
@follow What if the project is on C++17? :: Use the library tl::expected. The syntax is almost identical and switching to std later is easy.
@trap Saying exceptions are always slow and should never be used.
@key
- the error is in the return type
- steady cost
- common versus rare errors

### [vo-any] [middle] How do std::any, std::variant and void* differ?
@short
void* is only an address: it knows neither the type nor how to destroy it, and a wrong cast is UB. any holds the value itself, remembers the type and destroys it, and throws on the wrong type, but may allocate on the heap. variant allows only a few known types, never allocates, and lets the compiler check that all are handled. I always try variant first.
@detail
`any` keeps small values inside itself (typically up to 8 bytes) and moves bigger ones to the heap. The technique behind it is [type erasure](#/en/l/cpp-idioms).
@follow Where have you really used any? :: If you have not, say so, and name a sensible place: user data carried through an event library.
@trap Using any just to avoid listing the types.
@key
- void* does not know the type
- any remembers the type, may use the heap
- variant: a fixed set of types

### [vo-inside] [senior] What do you have to handle when implementing std::optional yourself? What is sizeof(optional<int>)?
@short
You need memory that is big enough and aligned for a T but holds no object yet, usually a union, plus a bool. Setting a value builds the object in place with placement new, and clearing it calls the destructor. Copy, move and assignment must consider all four combinations of empty and full. sizeof(optional<int>) is 8: 4 bytes for the int, 1 for the bool and 3 of padding.
@detail
You cannot write `T value; bool has;`, because then a `T` always exists, even when empty, and `T` would need a default constructor. The standard version also stays trivial: an `optional<int>` can be copied with `memcpy`.
@follow What if T's constructor throws during assignment? :: Set the flag only after construction. If it throws halfway, the optional stays empty and valid, and never destroys an object that did not exist.
@trap Using new T on the heap and calling that an optional.
@key
- raw, aligned storage
- placement new, explicit destructor
- a bool flag, padding
- set the flag after construction

### [vo-errors] [senior] You design a shared library. How do you report errors?
@short
I classify first. Programmer mistakes, such as breaking a precondition, use assert. Normal data errors return expected with an error enum and some details. Rare failures such as running out of memory stay exceptions. I write this rule down and apply it across the library. If it must be usable from C or from projects without exceptions, the outer interface returns only error codes.
@detail
An error must carry enough context to be fixed: which file, which line, what was expected. A bare `enum` is usually not enough, so use `struct Error { Code code; std::string where; };`.
@follow What if users keep forgetting to check the error? :: Add [[nodiscard]] so the compiler warns, and choose a type whose value cannot be reached without a check, such as expected.
@trap Catching every exception, logging it and carrying on.
@key
- classify the errors
- one rule for the whole library
- carry context
- [[nodiscard]]

## 8. Before you walk into the interview

**Five things to remember**

1. `optional`: something or nothing. `expected`: something or a reason. `variant`: one of several types.
2. `*o` when empty is UB, `value()` throws, `value_or` substitutes.
3. None of those three allocates on the heap by itself.
4. `std::visit` lets the compiler tell you when a type is missing.
5. Returning several values: a struct with named fields.

**Useful phrases**

| Term | How to use it |
|---|---|
| vocabulary type | std::optional is a vocabulary type for a value that may be missing. |
| alternative | The variant currently holds its second alternative. |
| structured binding | I use structured bindings to unpack the pair. |
| fallback value | value_or returns the fallback value when it is empty. |
| error handling | We agreed on one error handling strategy. |

**Further reading:** [std::optional](https://en.cppreference.com/w/cpp/utility/optional) · [std::variant](https://en.cppreference.com/w/cpp/utility/variant) · [std::expected](https://en.cppreference.com/w/cpp/utility/expected) · [Structured bindings](https://en.cppreference.com/w/cpp/language/structured_binding)
