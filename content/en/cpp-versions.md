# From C++11 to C++26: what changed
@hook "Which C++ do you use, and what do you like in it?" is a question you will almost certainly get. A good answer names the **problem** each feature solves; it does not recite a list.

## Overview

Since 2011 a new C++ comes out every **three years**: 11, 14, 17, 20, 23, 26. New versions almost never break old code, so you can move up step by step.

You do not have to know everything. For an interview, learn in this order:

1. **C++11**: a must. Interviewers consider it plain C++.
2. **C++17**: what most projects use today.
3. **C++20**: name the four big features and what they are for.
4. **C++23 and C++26**: knowing a few names is a bonus.

```map
How versions work :: -std, compiler defaults, and how to ask whether a feature is there.
C++11, the foundation :: What interviewers take for granted.
C++14 and C++17 :: Tidier, with fewer ways to go wrong.
C++20, the second big step :: Concepts, ranges, and many small things for daily use.
Coroutines :: Functions that can stop in the middle and continue later.
Modules :: The replacement for #include.
C++23 and C++26 :: A few names worth knowing.
```

## 1. How versions work

### What it is

The C++ standard is a **document**. Each compiler implements it at its own pace. So there are three separate questions:

- Which year did the standard add it?
- Does your compiler support it yet?
- Have you **switched on** that standard, with `-std=c++20`?

```diagram cpp-timeline
1. **C++11** changed how C++ is written: move, smart pointers, lambdas, `auto`, threads.
2. **C++14 and C++17** made it tidier: `make_unique`, structured bindings, `optional`, `string_view`, `if constexpr`.
3. **C++20** is the second big step: concepts, ranges, coroutines, modules.
4. **C++23** fills in the library, **C++26** adds reflection and contracts.
```

### How to use it

```cpp run
#include <iostream>
#include <version>  // macros that tell what the library offers

int main() {
    std::cout << __cplusplus << "\n";    // 201703 is C++17, 202002 is C++20
#ifdef __cpp_lib_expected
    std::cout << "std::expected\n";
#else
    // it came with C++23, and this runs as C++20
    std::cout << "no std::expected\n";
#endif
}
```
```output
202002
no std::expected
```

Use macros like `__cpp_lib_expected` rather than comparing compiler versions. They answer exactly the question you have.

### Under the hood

There are two kinds of features:

- **Language** features (lambdas, concepts): only the compiler has to be new enough.
- **Library** features (`std::format`): the standard library must be new enough too, **also on the machine that runs the program**. Build on a new machine, run on an old one, and you get `GLIBCXX_3.4.30 not found`.

Without `-std`: GCC 11 to 15 use C++17, and GCC 16 uses C++20. Always write it in your build file.

### Common mistakes

**Saying "I know C++20" and then naming only `auto`.** Pick two features you have really used and tell a story about each.

**Wrong years.** `make_unique` is C++14, not 11. `optional` is 17. `span` and `format` are 20. `expected` and `print` are 23.

## 2. C++11, the foundation

### What it is

| Feature | The pain before | Lesson |
|---|---|---|
| `unique_ptr`, `shared_ptr` | manual `delete`, forget one and it leaks | [Smart pointers](#/en/l/smart-pointers) |
| move semantics | returning a big `vector` copied everything | [Move](#/en/l/move-semantics) |
| lambda | writing a class just to feed `std::sort` | [Lambdas](#/en/l/lambda-function) |
| `auto`, range-for | iterator types as long as the line | [auto](#/en/l/init-auto) |
| `nullptr` | `NULL` is the number 0 and picked the `int` overload | [Pointers](#/en/l/pointers-references) |
| `thread`, `mutex`, `atomic` | a different library on every OS | [Races and mutexes](#/en/l/race-mutex) |
| `override`, `final` | one typo made a brand new function | [Virtual functions](#/en/l/virtual-vtable) |
| `enum class`, `constexpr`, `static_assert` | macros and bare integers | [Macros and const](#/en/l/macro-inline-constexpr) |

### How to use it

The same job before and after C++11:

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct ByLength {  // C++98: a whole class for one comparison
    bool operator()(const std::string& a, const std::string& b) const { return a.size() < b.size(); }
};

int main() {
    std::vector<std::string> v;                            // C++98
    v.push_back("ccc"); v.push_back("a"); v.push_back("bb");
    std::sort(v.begin(), v.end(), ByLength());
    for (std::vector<std::string>::const_iterator it = v.begin(); it != v.end(); ++it) std::cout << *it << " ";

    std::vector<std::string> w{"ccc", "a", "bb"};          // C++11
    std::sort(w.begin(), w.end(), [](const std::string& a, const std::string& b) { return a.size() < b.size(); });
    for (const auto& s : w) std::cout << s << " ";
    std::cout << "\n";
}
```
```output
a bb ccc a bb ccc 
```

### Under the hood

**range-for** is only a shorthand. The compiler turns `for (auto x : v)` into:

```cpp
auto&& r = v;                            // holds whatever is after the colon
auto it = r.begin(), end = r.end();      // end is asked only once
for (; it != end; ++it) {
    auto x = *it;
    // the loop body
}
```

Two things follow. Any class with `begin()` and `end()` works. And adding or removing elements of `v` inside the loop is dangerous, because `it` and `end` were taken beforehand.

### Common mistakes

**Looping over a part of a temporary:**

```cpp bad
for (int x : loadReport().items())  // items() returns a reference into the Report
    use(x);
```

Up to C++20 only the final result is kept alive. The temporary `Report` is destroyed **before** the loop runs, so `x` reads freed memory. C++23 fixes this by keeping all temporaries alive until the loop ends. With older standards, store the `Report` in a variable first.

## 3. C++14 and C++17

### What it is

**C++14** is small: `std::make_unique`, lambdas with `auto` parameters, functions returning `auto`, digit separators (`1'000'000`).

**C++17** is what most projects use:

| Feature | What for |
|---|---|
| structured binding | `auto [name, age] = person;` |
| `if` with an initializer | a variable that lives only inside the `if` |
| `std::optional`, `std::variant` | "maybe no value", "one of several types" |
| `std::string_view` | read text without copying |
| `if constexpr` | drop a branch at compile time |
| `inline` variables | define a global right in a header |
| `std::filesystem` | paths, walking directories |
| `[[nodiscard]]` | warns when a result is ignored |

### How to use it

```cpp run
#include <iostream>
#include <map>
#include <optional>
#include <string>
#include <type_traits>

std::optional<int> findAge(const std::map<std::string, int>& m, const std::string& name) {
    // it lives only in this if
    if (auto it = m.find(name); it != m.end()) return it->second;
    return std::nullopt;
}

template <class T>
std::string show(const T& x) {
    if constexpr (std::is_same_v<T, std::string>) return "'" + x + "'";
    else return std::to_string(x);  // for strings, this branch is not compiled
}

int main() {
    std::map<std::string, int> ages{{"An", 20}, {"Binh", 25}};
    for (const auto& [name, age] : ages) std::cout << show(name) << show(age) << " ";
    std::cout << findAge(ages, "Chi").value_or(-1) << "\n";
}
```
```output
'An'20 'Binh'25 -1
```

### Under the hood

C++17 also changed something invisible: `return Widget();` is now **guaranteed** not to copy or move. The object is built directly in the caller's place. Before that, it was only an optimization the compiler was allowed to do.

### Common mistakes

**A normal `if` instead of `if constexpr`.** With a normal `if` both branches must compile for every `T`, so `std::to_string(x)` with a string is an error.

## 4. C++20, the second big step

### What it is

The **big four**, worth knowing by heart:

| | What it solves |
|---|---|
| **Concepts** | states what a template needs, and gives short compile errors |
| **Ranges** | chains filtering and transforming without temporary containers |
| **Coroutines** | functions that can pause, so asynchronous code reads like ordinary code |
| **Modules** | replaces `#include`, builds faster, macros do not leak |

**Small things you use daily:** `std::span`, `std::format`, `operator<=>`, `std::jthread`, designated initializers, `contains()` on `map` and `set`, `starts_with()` on strings, `std::erase_if`.

### How to use it

```cpp run
#include <concepts>
#include <iostream>
#include <ranges>
#include <vector>

template <std::integral T>  // accepts integers only
T gcd(T a, T b) { return b == 0 ? a : gcd(b, a % b); }

struct Version {
    int major, minor;
    // gives you < <= > >= == !=
    auto operator<=>(const Version&) const = default;
};

int main() {
    std::cout << gcd(12, 18) << " " << (Version{1, 9} < Version{2, 0}) << "\n";

    std::vector<int> v{1, 2, 3, 4, 5, 6};
    auto result = v | std::views::filter([](int x) { return x % 2 == 0; })
                    | std::views::transform([](int x) { return x * x; });
    // computed only now, one element at a time
    for (int x : result) std::cout << x << " ";
    std::cout << "\n";
}
```
```output
6 1
4 16 36 
```

`gcd(1.5, 2.0)` reports "`std::integral` was not satisfied" right at the call, instead of a page of errors from inside the template.

### When to use it

To convince a team to move to C++20, start with **concepts** and **span**: they pay off at once and do not change how the code is organised. Modules and coroutines need more preparation.

### Common mistakes

**Returning a view over a local variable.** Views do not own data. If a function returns `v | std::views::filter(...)` for a local `v`, the view dangles.

## 5. Coroutines

### What it is

A normal function runs from start to end and loses its locals. A **coroutine** can **stop in the middle, hand control back to the caller, and later continue from that very spot** with its variables intact.

A function whose body contains `co_yield`, `co_await` or `co_return` is a coroutine:

- `co_yield x`: hands out a value and pauses.
- `co_await job`: pauses until the job is done, such as data arriving from the network.
- `co_return x`: finishes.

```diagram coro-frame
1. Calling `evens()` runs nothing yet. A **coroutine frame** is created on the heap to hold the locals and the place where it stopped.
2. `resume()`: runs up to `co_yield 0`, stores the 0 in the frame and pauses.
3. The caller reads the value and does other work. The stack of `evens` is gone, but `i` is still in the frame.
4. `resume()` again: continues right after the `co_yield`, `i` becomes 2, and it pauses a second time.
```

### How to use it

C++20 provides only the **mechanism**; you write the wrapper class yourself. C++23 has `std::generator` ready. This is a minimal version that works in C++20:

```cpp run
#include <coroutine>
#include <exception>
#include <iostream>
#include <utility>

class Numbers {
public:
    struct promise_type {  // the compiler looks for exactly this name
        int current = 0;
        Numbers get_return_object() { return Numbers{Handle::from_promise(*this)}; }
        // pause right after the call
        std::suspend_always initial_suspend() { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        // co_yield v calls this
        std::suspend_always yield_value(int v) { current = v; return {}; }
        void return_void() {}
        void unhandled_exception() { std::terminate(); }
    };
    using Handle = std::coroutine_handle<promise_type>;

    explicit Numbers(Handle h) : h_(h) {}
    Numbers(Numbers&& o) noexcept : h_(std::exchange(o.h_, nullptr)) {}
    ~Numbers() { if (h_) h_.destroy(); }  // frees the frame
    bool next() { h_.resume(); return !h_.done(); }
    int value() const { return h_.promise().current; }
private:
    Handle h_;
};

Numbers evens() {
    // an endless loop that runs one step at a time
    for (int i = 0;; i += 2) co_yield i;
}

int main() {
    Numbers g = evens();
    for (int k = 0; k < 4 && g.next(); ++k) std::cout << g.value() << " ";
    std::cout << "\n";
}
```
```output
0 2 4 6 
```

Nobody asks you to write a `promise_type` from memory. You should be able to say: the frame lives on the heap and holds the locals and the stopping point; `resume()` is an ordinary function call.

### Under the hood

A coroutine **is not a thread**. It runs on whichever thread calls `resume()` and pauses only where you wrote `co_await` or `co_yield`. So one thread can hold hundreds of thousands of waiting coroutines, each costing a small frame (typically tens to hundreds of bytes), while every thread needs its own stack of about a megabyte and the operating system to switch between them.

### When to use it

Servers with a huge number of connections that mostly wait for the network; reading large files piece by piece; producing a sequence on demand. For heavy computation a coroutine does not help: it is still one thread.

### Common mistakes

**Reference parameters.** The frame stores only the **reference**, not the object. Call `task(std::string("temp"))` with a `const std::string&` parameter and the string is gone by the time it resumes. Take parameters **by value**.

## 6. Modules

### What it is

`#include` is **text copying**: every `.cpp` file receives tens of thousands of lines from `<vector>` and `<string>` and reads them all again. A macro in one header can even break another.

A **module** is compiled **once** into a binary file that other files load quickly. Only what is marked `export` can be seen from outside.

### How to use it

```cpp
// file math.cppm
export module math;
int helper(int x) { return x * 2; }  // not exported: invisible outside
export int twice(int x) { return helper(x); }

// file main.cpp
import math;  // no text is copied and no macro leaks
int main() { return twice(21) - 42; }
```

### When to use it

Good to know for the interview, no rush to use: the build system must compile modules in dependency order. CMake supports them since 3.28, while GCC still calls them experimental and needs `-fmodules`. Mixing both styles during a transition is normal.

## 7. C++23 and C++26

### What it is

**C++23** mostly completes the library: `std::expected` (a value or an error), `std::print`, `std::generator`, `views::zip`, `views::enumerate`, `std::flat_map`, `m[row, col]`, and an explicit `this` parameter.

**C++26** has three big items:

- **Reflection**: a program can ask about itself at compile time, for example get the name of an enum value, or generate JSON code.
- **Contracts**: a function's conditions become part of its declaration, `pre(x > 0)`.
- **`std::execution`**: a common framework for asynchronous and parallel work.

The committee finished the technical content of C++26 in 2026; formal approval and complete compiler support take longer.

### How to use it

C++23, works with `-std=c++23`:

```cpp
#include <expected>
#include <print>
#include <ranges>
#include <string>
#include <vector>

std::expected<int, std::string> toInt(const std::string& s) {
    if (s.empty()) return std::unexpected("empty");
    return std::stoi(s);
}

int main() {
    // 42 empty
    std::println("{} {}", toInt("42").value_or(-1), toInt("").error());
    std::vector<std::string> names{"An", "Binh"};
    std::vector<int> ages{20, 25};
    // An:20 Binh:25
    for (auto [n, a] : std::views::zip(names, ages)) std::print("{}:{} ", n, a);
}
```

C++26, works with GCC 16 and `-std=c++26 -freflection -fcontracts`: get the name of an enum value without writing a `switch`.

```cpp
#include <iostream>
#include <meta>
#include <string_view>

enum class Color { Red, Green };

template <class E>
constexpr std::string_view nameOf(E v) {
    template for (constexpr auto e : std::define_static_array(std::meta::enumerators_of(^^E)))
        if (v == [:e:]) return std::meta::identifier_of(e);
    return "?";
}
// a contract: even numbers only
int half(int x) pre(x % 2 == 0) { return x / 2; }

// Green 4
int main() { std::cout << nameOf(Color::Green) << " " << half(8) << "\n"; }
```

### When to use it

When asked "what are you looking forward to in the new C++?", pick **one** thing and give a reason from your own work, such as: "reflection, because my team writes enum-to-string functions by hand".

## 8. Putting it together

**Which version do I need for this?**

| Job | Before | Now | Since |
|---|---|---|---|
| Return "not found" | `-1`, `nullptr`, out parameters | `std::optional` | 17 |
| Return a value or an error | error codes, exceptions | `std::expected` | 23 |
| Take an array and its size | `int* p, int n` | `std::span<int>` | 20 |
| Formatted output | `printf`, `<<` | `std::format`, `std::print` | 20, 23 |
| Constrain a template | `enable_if` | `concept`, `requires` | 20 |
| Compare objects | write 6 operators | `<=> = default` | 20 |
| A thread that joins itself and can be stopped | `std::thread` with an `atomic` flag | `std::jthread` | 20 |

**Moving an old project to a newer standard:**

1. Upgrade the **compiler** first and keep `-std`. Fix the new warnings.
2. Change `-std`, run all tests, measure performance again.
3. Adopt new features gradually, in new code. `clang-tidy` has `modernize-*` rules that do some of it for you.

What tends to break old code: `auto_ptr` and `random_shuffle` were removed in C++17; `concept` and `requires` became keywords in C++20; `u8"..."` strings changed type in C++20.

## 9. Interview questions

### [vs-which] [fresher] Which C++ version do you use? Name a few features you use often.
@short
I mainly use C++17 and I am learning C++20. Every day I use smart pointers so I never call delete, auto and range-for to keep code short, lambdas with STL algorithms, structured bindings to loop over maps, and optional for functions that may find nothing. In C++20 I like span and concepts.
@detail
Replace this with what **you have really used**. The interviewer will ask about exactly the things you name.
@follow Tell me about a time a new feature saved you from a bug. :: For example: I changed a function returning -1 to optional, the compiler pointed at every caller, and I found two places that had forgotten the check.
@trap Saying "I know everything", or naming features you cannot explain.
@key
- name the version you use
- a few features, each with a reason
- be honest

### [vs-cpp11] [fresher] What do you think is the biggest change in C++11?
@short
For me it is move semantics together with smart pointers. Before that, returning a big vector could mean copying it, and whoever held a pointer had to remember delete. Move made unique_ptr possible, so we can write C++ almost without new and delete. There are also lambdas, auto and a standard thread library.
@detail
The old `auto_ptr` tried to be `unique_ptr` before move existed: `a = b` silently stole the pointer from `b`. That is why it was removed in C++17.
@follow Did C++11 say anything about memory and threads? :: Yes, the memory model. Before C++11 the standard did not mention threads at all, so threaded code relied on each compiler.
@trap Naming only auto and range-for.
@key
- move semantics
- smart pointers
- lambda, auto, thread
- memory model

### [vs-rangefor] [junior] How does for (auto x : v) work underneath? What must your class provide?
@short
The compiler turns it into a loop with iterators: it takes begin and end once, runs until they are equal, and in each round sets x from what the iterator points to. My class needs begin and end, as members or as free functions in the same namespace. What they return must support not-equal, increment and dereference.
@detail
C arrays work too, because the compiler knows their size. An `int*` does not, because nobody knows where it ends; wrap it in a `std::span`.
@follow What if you erase elements of v inside the loop? :: The iterator and end were taken beforehand and may be invalid, which is UB. Use std::erase_if, or a normal iterator loop that takes the value returned by erase.
@trap Saying it uses indexes from 0 to size.
@key
- becomes an iterator loop
- needs begin() and end()
- !=, ++, *

### [vs-17] [junior] Which C++17 feature do you find most useful, and why?
@short
I pick std::optional. Before, a search function returned -1 or nullptr and callers easily forgot to check. With optional, the return type itself says there may be no value. I also use structured bindings to name both parts of a map element, and string_view to accept text without copying.
@detail
`string_view` does not own its data, so it must not outlive the original string. Mentioning this weakness shows that you have really used it.
@follow How does optional differ from a pointer that may be null? :: optional holds the value inside itself, without a heap allocation and without the question of who frees it.
@trap Listing many features without a reason.
@key
- pick one and name the problem it solves
- optional, structured binding, string_view
- mention a weakness too

### [vs-20] [middle] What are the big four features of C++20, and what problem does each solve?
@short
Concepts state what a template needs from a type, so errors are short and in the right place. Ranges chain filtering and transforming lazily, without temporary containers. Coroutines are functions that can pause, so asynchronous code reads like sequential code. Modules replace include, compile faster and do not leak macros.
@detail
The first two are ready to use today. Coroutines need a library (`std::generator` in C++23, or cppcoro, Asio). Modules still depend a lot on the build system.
@follow What does lazy mean for ranges? :: Creating the view computes nothing. An element is filtered and transformed only when the loop reaches it. If you take only the first few results of a very long sequence, nearly all of the rest is never touched.
@trap Saying a coroutine is a light thread that runs in parallel.
@key
- concepts: clear requirements, short errors
- ranges: chained and lazy
- coroutines: can pause
- modules: replace include

### [vs-coroutine] [middle] What is a coroutine? How does it differ from a thread?
@short
A coroutine is a function that can stop in the middle and continue later, with its locals kept in a frame on the heap. It does not run in parallel by itself: it runs on whichever thread calls resume and pauses only at co_await or co_yield. A thread can be interrupted by the operating system anywhere and has its own stack. Because coroutines are so light, one thread can serve a great many of them waiting for the network.
@detail
C++ coroutines are **stackless**: they can pause only in their own body, not inside an ordinary function they call.
@follow Do coroutines need mutexes? :: Not when they all run on one thread, since they give way only at co_await. If they are resumed on several threads, you need synchronisation as usual.
@trap Saying coroutines speed up computation by using more CPU cores.
@key
- pause and continue
- a frame on the heap
- not parallel
- good for lots of waiting

### [vs-module] [middle] Which problems of #include do modules solve?
@short
Include pastes the whole header into every file, so the same header is parsed hundreds of times and builds are slow. Macros in headers leak and can break other code, and even the order of includes can matter. A module is compiled once into a binary file, exposes only what is marked export, and lets no macros through.
@detail
C++23 also has `import std;` to bring in the whole standard library at once. Without modules, the ways to cut build time are forward declarations, pimpl and precompiled headers.
@follow Why do few projects use them yet? :: Modules must be compiled in dependency order, so the build system, the IDE tools and third-party libraries all need support. That part is still maturing.
@trap Saying modules replace namespaces.
@key
- include copies text
- compiled once
- only exports are visible
- no macro leaks

### [vs-dangling] [senior] Is for (auto& s : getConfig().names()) safe?
@short
It depends on what names returns and which standard is in use. If names returns a reference into the config, then up to C++20 this is a bug: the config is a temporary that is destroyed before the loop runs, so s reads freed memory. C++23 extends the life of all temporaries in the for initializer. I would store the config in a variable first, which is right in every standard.
@detail
The class author can stop it at the root: declare `const auto& names() const &;` and a second `auto names() &&` returning by value. On a temporary, the second one is chosen.
@follow Which tool finds this bug? :: AddressSanitizer catches it at run time as a heap-use-after-free. GCC has -Wdangling-reference and Clang has -Wdangling, but they do not catch every case.
@trap Saying "it is safe because a reference extends the temporary's life". Only the directly bound object is extended.
@key
- the temporary dies before the loop
- fixed in C++23
- store it in a variable

### [vs-upgrade] [senior] You are asked to move a large project from C++14 to C++20. What is the plan and what are the risks?
@short
I split it into steps so I know where a failure comes from. First upgrade the compiler but keep the old standard and fix new warnings. Then go to C++17, then C++20, each time running all tests and sanitizers and measuring performance. The risks are removed features such as auto_ptr, new keywords, third-party libraries without support, and target machines whose standard library is too old. New features come in gradually with new code, not through a mass rewrite.
@detail
A new compiler also reveals existing UB: old code "worked" because the old compiler did not optimize that far. So run UBSan **before** the upgrade.
@follow What if customers run an old Linux? :: Build on that old Linux with a new compiler, link libstdc++ statically, or ship the library along. Then test on a clean machine.
@trap Changing -std, seeing it compile and calling it done.
@key
- compiler first, standard second
- step by step, with tests and sanitizers
- third-party libraries, target machines
- no mass rewrite

### [vs-abi] [senior] Can a library built with -std=c++11 be linked with a program built with -std=c++20?
@short
With the same compiler it usually works, because GCC and Clang try to keep the ABI stable across standards. But there is a condition: types crossing the border must have the same layout. The real risks are a struct whose header has version-dependent ifdefs, different build flags, a different compiler, or a different standard library. When I do not control the other side, I keep the interface to C types only.
@detail
A real case: since GCC 5 `std::string` has a new layout. If both sides differ in the macro `_GLIBCXX_USE_CXX11_ABI`, linking fails, with `[abi:cxx11]` in the names.
@follow Why does it break when only one side uses -D_GLIBCXX_DEBUG? :: The flag changes the layout of vector and iterators to add checks. Both sides then read the same object differently, which violates the ODR.
@trap Answering "yes" or "no" without conditions.
@key
- usually fine with the same compiler
- the same data layout
- different flags or standard libraries are the risk
- a C interface

## 10. Before you walk into the interview

**Five things to remember**

1. The two big steps are C++11 and C++20.
2. The four names of C++20: concepts, ranges, coroutines, modules.
3. range-for is an iterator loop in short form.
4. A coroutine is not a thread; its frame lives on the heap.
5. Whatever feature you name, name the problem it solves.

**Useful phrases**

| Term | How to use it |
|---|---|
| feature-test macro | We check a feature-test macro before using std::expected. |
| backward compatibility | C++ cares a lot about backward compatibility. |
| coroutine | A coroutine can suspend and resume. |
| lazy evaluation | Views use lazy evaluation. |
| constraint | A concept puts a constraint on the template parameter. |
| deprecated | auto_ptr was deprecated in C++11 and removed in C++17. |

**Further reading:** [Compiler support tables](https://en.cppreference.com/w/cpp/compiler_support) · [Feature-test macros](https://en.cppreference.com/w/cpp/feature_test) · [Coroutines](https://en.cppreference.com/w/cpp/language/coroutines) · [C++ status in GCC](https://gcc.gnu.org/projects/cxx-status.html) · [Standards meeting trip reports](https://herbsutter.com/)
