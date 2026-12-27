# Initialization, auto and type deduction
@hook `vector<int> a(5, 1)` and `vector<int> a{5, 1}` give two completely different results. Interviewers like this topic because everyone writes it daily and few can explain it.

## Overview

Creating a variable means answering two questions: **what is its first value**, and **what is its type**. C++ has many ways to write the first, and `auto` lets you skip the second.

The topic is small but causes real bugs: an uninitialized variable that works on your machine and fails at the customer's, an `auto` that silently makes a copy, an extra pair of parentheses that turns a variable into a function.

```map
The forms of initialization :: How int x; differs from int x{};.
Braces :: No loss of data, and the initializer_list rule.
Aggregates :: Structs of plain data, and C++20 initialization by name.
auto :: The compiler fills in the type, but drops const and &.
decltype :: Asks for the exact type of an expression, keeping & and const.
```

## 1. The forms of initialization

### What it is

| You write | Name | `int` | A class with constructors |
|---|---|---|---|
| `T x;` | default | **garbage** (local variable) | calls the constructor without arguments |
| `T x{};` | value | `0` | calls the constructor without arguments |
| `T x(a);` | direct | `a` | calls the best matching constructor |
| `T x = a;` | copy | `a` | uses only constructors that are **not** `explicit` |
| `T x{a};` | list | `a`, and no loss of data allowed | prefers a constructor taking an `initializer_list` |

`T x = a;` has an `=`, but it is **not an assignment**. The object does not exist yet, so there is nothing to assign to: this still calls a constructor.

### How to use it

```cpp run good
#include <iostream>
#include <string>

struct Point { int x{}; int y{}; };  // defaults written right at the declaration

int counter;  // a global: always set to 0 before main starts

int main() {
    int a{};                              // 0
    Point p;  // x and y are both 0 thanks to the {} above
    std::string s;                        // an empty string, not garbage
    int* q{};                             // nullptr
    std::cout << a << p.x << p.y << counter << s.size() << (q == nullptr) << "\n";
}
```
```output
000001
```

### Under the hood

`int x;` inside a function only **reserves** 4 bytes on the stack and writes nothing. You would read whatever an earlier function left there. Globals and `static` variables are different: they live in bss, which the operating system hands over filled with zeros.

Reading garbage is **UB**, so the compiler may do strange things, not just "give some number". (C++26 softens this: it is still an error, but no longer UB.)

### Common mistakes

**A constructor that forgets a member.** Once a class has its own constructor, `T x{}` no longer zeroes everything. Write the default next to the member, as in `Point` above, and every constructor is right.

**Trusting "I ran it and saw 0".** A fresh stack is often all zeros, so the bug shows only on the second call or in the optimized build. `-Wall -Wuninitialized` and MemorySanitizer catch it early.

## 2. Braces

### What it is

Initialization with `{}` came with C++11 and works everywhere. It has two special properties:

- **No narrowing**: `int x{3.7};` and `char c{300};` do not compile. With `=` or `( )` the number is silently cut.
- **`std::initializer_list` first**: if the class has a constructor taking a list, `{}` always picks it, as long as the elements can be converted.

### How to use it

```cpp run
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<int> a(5, 1);             // 5 elements, each equal to 1
    std::vector<int> b{5, 1};             // 2 elements: 5 and 1
    std::string s(3, 'a');                // "aaa"
    std::string t{3, 'a'};                // the character with code 3, then 'a'
    std::cout << a.size() << b.size() << s.size() << t.size() << "\n";

    double price = 9.99;
    int cut = price;                      // loses the fraction, without an error
    // int no{price};                     // does not compile
    int yes{static_cast<int>(price)};     // says it is on purpose
    std::cout << cut << yes << "\n";
}
```
```output
5232
99
```

**A variable that is really a function** (the most vexing parse). Whatever **can** be read as a function declaration, C++ reads as one:

```cpp bad
struct Timer { Timer() {} void stop() {} };

int main() {
    Timer t();        // a function named t, without parameters, returning Timer
    t.stop();         // error: t is not an object
}
```

Write `Timer t;` or `Timer t{};` and the problem is gone.

### Under the hood

A `std::initializer_list` is a temporary **read-only** array made by the compiler, and the class copies from it. That is why `std::vector<std::unique_ptr<int>> v{std::move(p)};` does not compile: nothing can be moved out of a read-only array.

### When to use it

A safe habit:

- `=` for simple values: `int n = 5;`, `auto it = m.find(k);`.
- `{}` for objects, for lists of elements, and when you want the compiler to stop data loss.
- `( )` for `vector` and `string` when you mean a **size**.

### Common mistakes

**Inside a template, `T x{a, b}` and `T x(a, b)` differ depending on `T`.** `std::make_unique` and `emplace_back` use `( )`, so `make_unique<vector<int>>(5, 1)` makes 5 elements.

## 3. Aggregates

### What it is

An **aggregate** is an array, or a class without its own constructors, without `private` data and without virtual functions. It is initialized directly from a list of values, in declaration order.

C++20 lets you name each field: **designated initializers**.

### How to use it

```cpp run good
#include <iostream>
#include <string>

struct ServerConfig {
    std::string host = "localhost";
    int  port = 8080;
    int  threads = 4;
    bool tls = false;
};

void start(const ServerConfig& c) {
    std::cout << c.host << ":" << c.port << " " << c.threads << " " << c.tls << "\n";
}

int main() {
    start({});                                 // all defaults
    start({.port = 443, .tls = true});         // mention only what differs
}
```
```output
localhost:8080 4 0
localhost:443 4 1
```

Compared with `start("localhost", 443, 4, true)`, the reader knows at once what `443` and `true` mean.

### When to use it

Use it for functions with many options, instead of a long list of `bool` parameters. When the object has a **rule that must always hold** (say, a port from 1 to 65535), write a class whose constructor checks it.

### Common mistakes

**The wrong order.** C++ wants the fields in declaration order: `{.tls = true, .port = 443}` does not compile. C accepts any order.

**Adding a constructor to the struct.** It stops being an aggregate, and every initialization by name breaks.

## 4. auto

### What it is

`auto` tells the compiler to take the type from the value on the right. The type is still **fixed at compile time**, unlike in Python or JavaScript.

The most important rule: a plain `auto` always makes a **new object**, so it drops the `&` and the outermost `const`.

```diagram auto-deduce
1. `r` is a `const` reference to `x`: no memory of its own, read-only.
2. `auto a = r;` gives `int a`. It is a copy: changing `a` does not touch `x`.
3. `auto& b = r;` gives `const int& b`. It is still `x`, and the `const` is kept.
```

### How to use it

| You write | Meaning | Use it when |
|---|---|---|
| `auto x = f();` | your own copy, which you may change | small values, or you need your own |
| `const auto& x = f();` | read-only, no copy | looping over big elements |
| `auto& x = v[0];` | another name for the element, writable | you change it in place |
| `auto&& x` | accepts anything | generic template code |

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> v{"a", "b"};
    for (auto s : v) s += "!";  // changes a copy: v stays the same
    std::cout << v[0];
    for (auto& s : v) s += "!";                      // changes the real element
    std::cout << v[0] << "\n";

    std::map<std::string, int> age{{"An", 20}, {"Binh", 25}};
    // structured binding: a name for each part
    for (const auto& [name, years] : age)
        std::cout << name << years << " ";
    std::cout << "\n";
}
```
```output
aa!
An20 Binh25 
```

### Under the hood

`auto` is deduced exactly as a template deduces `T` from an argument. There is no run-time cost: `auto n = 5;` and `int n = 5;` give the same machine code.

### When to use it

Good when the type is long (iterators, lambdas), when the right side already shows it (`auto p = std::make_unique<Car>();`), and in loops. Not good when the reader must guess: `auto result = process(data);` tells nothing.

### Common mistakes

**`auto` with a proxy object.** `std::vector<bool>` returns an object that pretends to be a `bool` and still points into the vector:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<bool> on{true, false};
    auto first = on[0];                    // not a bool: it is still tied to on
    bool copy = on[0];                     // this is a real copy
    on[0] = false;
    std::cout << first << copy << "\n";
}
```
```output
01
```

**`auto s = "hi";`** gives a `const char*`, not a `std::string`. And `auto x = {1};` gives a `std::initializer_list<int>`.

**`auto n = v.size() - 1;`** on an empty vector: `n` is unsigned, so it becomes a huge number.

## 5. decltype

### What it is

`decltype(e)` gives the type of `e` **without evaluating** it. Unlike `auto`, it keeps `const` and `&`.

- `decltype(x)`, where `x` is a variable name: exactly the declared type.
- `decltype((x))`, with extra parentheses: `x` becomes an expression, and the result is `T&`.

### How to use it

`decltype(auto)` is for functions that **pass on** another function's result without losing the `&`:

```cpp run
#include <iostream>
#include <type_traits>
#include <vector>

std::vector<int> data{1, 2, 3};
int& at(int i) { return data[i]; }

auto           viaAuto(int i) { return at(i); }      // returns int: a copy
decltype(auto) viaDecl(int i) { return at(i); }  // returns int&, exactly like at

int main() {
    viaDecl(0) = 9;                                  // changes the real element
    // viaAuto(0) = 9;  // does not compile: just a temporary value
    int x = 0;
    std::cout << data[0] << " "
              << std::is_same_v<decltype(x), int> << std::is_same_v<decltype((x)), int&>
              << std::is_same_v<decltype(viaAuto(0)), int> << "\n";
}
```
```output
9 111
```

### When to use it

You need it when writing libraries or wrapper functions (timing, logging, retrying). Ordinary application code rarely does.

### Common mistakes

**`return (x);` in a `decltype(auto)` function.** The extra parentheses turn the result into an `int&` to a local variable about to be destroyed: a dangling reference.

## 6. Putting it together

**Read the code, tell the type.** Given `const std::string name = "An";` and `std::vector<int> v;`:

| Code | Type |
|---|---|
| `auto a = name;` | `std::string` (a copy, writable) |
| `auto& b = name;` | `const std::string&` |
| `auto c = &name;` | `const std::string*` (the inner `const` stays) |
| `auto d = v.begin();` | `std::vector<int>::iterator` |
| `auto e = v[0];` | `int` |
| `auto f = 1 / 2.0;` | `double` |
| `decltype(v[0])` | `int&` |

An **inner** `const` (on what the pointer points to) is always kept. Only the **outermost** `const` (on the variable itself) is dropped, because the new copy is yours.

**How an object is initialized:** base classes, then members **in declaration order**, then the constructor body. The default next to a member is used only when the constructor says nothing about it. See [Classes and the four OOP ideas](#/en/l/classes-oop).

## 7. Interview questions

### [in-forms] [fresher] What is the difference between int x; and int x{};?
@short
For a local variable, int x; stores nothing, so x holds garbage and reading it is UB. int x{}; sets x to 0. Globals and statics are always set to 0. For a class like std::string both are the same, because both call the constructor without arguments.
@detail
Structs without constructors follow the same rule: `Point p;` leaves garbage in `x` and `y`, `Point p{};` sets both to 0. Best is to write `int x{};` inside the struct itself.
@follow Why does C++ not simply zero everything? :: To avoid wasted work when the value is about to be overwritten, such as a large buffer waiting for data. The principle is: you do not pay for what you do not use.
@trap Saying int x; is always 0.
@key
- a local holds garbage, reading it is UB
- {} sets it to 0
- globals and statics are always 0

### [in-auto] [fresher] What is auto in C++? Does it slow the program down or make types dynamic?
@short
auto lets the compiler work out the type from the initial value. The type is fixed at compile time and never changes, so it is neither slow nor dynamic. I use it when the type is long, like an iterator, or when the right side already shows it. Note that auto makes a copy and drops the reference; to keep it, write auto& or const auto&.
@detail
A side benefit: `auto` needs an initial value, so it can never leave garbage.
@follow Can you write auto x = 5; and then x = "a";? :: No. x is an int forever, and the second line does not compile.
@trap Saying auto is like var in JavaScript.
@key
- deduced at compile time
- no cost
- drops & and the outer const

### [in-braces] [junior] What are the benefits of braces? When should you avoid them?
@short
Braces forbid narrowing, so int x{3.7} is a compile error instead of losing the fraction. They are never mistaken for a function declaration, and empty braces give zero. I avoid them when I mean the size of a vector or string, because braces prefer the constructor taking an initializer_list.
@detail
Going from an `int` variable to a `char` is narrowing too. For constants the compiler can check the value, so `char c{65};` is fine and `char c{300};` is not.
@follow Is int to double narrowing? :: Yes, for a variable, because the standard treats integer to floating point as possibly lossy. A constant is fine if it can be represented exactly.
@trap Saying both forms are exactly the same.
@key
- no narrowing
- never a function declaration
- prefers initializer_list

### [in-vector] [junior] How do vector<int> a(5, 1) and vector<int> a{5, 1} differ?
@short
Parentheses call the constructor taking a count and a value, so there are 5 elements equal to 1. Braces are a list of elements, so there are 2 elements, 5 and 1. This is because C++ prefers the initializer_list constructor when you use braces.
@detail
If the elements cannot be made from an `int`, braces fall back to the normal constructors: `std::vector<std::string> v{5};` makes 5 empty strings.
@follow Which constructor does vector<int> a{} call? :: The one without arguments. Empty braces do not count as an empty list when the class has a default constructor.
@trap Saying both have 5 elements.
@key
- ( ) means count and value
- { } means a list of elements
- initializer_list

### [in-vexing] [middle] What is wrong with Widget w();?
@short
It does not create an object. C++ reads it as the declaration of a function named w that takes nothing and returns a Widget. The error appears only when I call w.run(). The fix is to drop the parentheses or use braces. This is called the most vexing parse.
@detail
A harder one to spot: `std::vector<int> v(std::istream_iterator<int>(in), std::istream_iterator<int>());` is a function declaration too. Braces around the arguments fix it.
@follow A member function contains std::unique_lock<std::mutex>(m); where m is the class's mutex. What is wrong? :: That line declares a new variable named m, which hides the real mutex and locks nothing. It still compiles, which makes it dangerous. Give it a name: std::unique_lock<std::mutex> lk(m).
@trap Saying it calls the default constructor.
@key
- it is a function declaration
- use Widget w; or w{}
- most vexing parse

### [in-loop] [middle] In a range-based for, when do you use auto, auto&, const auto& and auto&&?
@short
auto copies every element, which suits small types like int. const auto& reads without copying and is my default for strings and classes. auto& is for changing elements in place. auto&& accepts temporaries and proxies too, so I use it in templates.
@detail
With a `std::map`, writing `const std::pair<std::string, int>& p` **copies** on every round, because the real type is `pair<const std::string, int>`. `const auto&` avoids this.
@follow Why does for (auto& x : v) fail for vector<bool>? :: Because its operator* returns a temporary object standing for the bit, which cannot bind to a plain reference. Use auto&& or auto.
@trap Using auto and wondering why the elements did not change.
@key
- auto: a copy
- const auto&: read
- auto&: change
- auto&&: template, proxy

### [in-decltype] [middle] How does decltype differ from auto? When do you use decltype(auto)?
@short
auto drops references and the outer const, while decltype returns the exact type, keeps references and const, and does not evaluate the expression. decltype(auto) means "deduce by the rules of decltype". I use it for wrapper functions that must return exactly what the inner function returns, even a reference.
@detail
`decltype(x)` is the declared type of `x`, while `decltype((x))` is `T&`, because `(x)` is an lvalue expression.
@follow What if a decltype(auto) function ends with return (local);? :: It returns a reference to a local, which dangles. Without the parentheses it returns a value.
@trap Saying decltype is another spelling of auto.
@key
- auto drops &, decltype keeps it
- decltype((x)) is T&
- wrapper functions

### [in-proxy] [senior] In which cases can auto cause a run-time bug?
@short
I think of three cases. First, proxies: vector<bool> or a matrix library returns a stand-in object that still points into the original data, so auto keeps something that may dangle or change. Second, unwanted copies, including changing a copy in a loop. Third, a type that is not what I expected, such as unsigned size_t in a subtraction, or const char* instead of string. The fix is to write the type out in those places.
@detail
Matrix libraries (such as Eigen) use expression templates: `auto c = a + b;` is not a matrix but a "promise to add" that holds references to `a` and `b`. If those were temporaries, `c` dangles.
@follow Should a team ban auto? :: No. Agree on a rule: use it when the type is obvious or very long, and spell types out at boundaries such as public APIs and arithmetic.
@trap Saying auto is always safe because the compiler checks types.
@key
- proxies: vector<bool>, expression templates
- unwanted copies
- unsigned size_t

### [in-config] [senior] A function has 8 parameters, 4 of them bool. How would you improve it?
@short
A call with four true and false in a row is unreadable and easy to get in the wrong order. I would group them into an options struct with defaults and call it with C++20 designated initializers, so callers mention only what differs. A bool that really selects a mode becomes an enum class. If fields depend on each other, I add a validation function or use a builder.
@detail
The long-term gain: a new option does not touch existing callers. But the struct changes size, so if it is part of the interface of a prebuilt library, everyone has to recompile.
@follow What if the project is on C++17? :: Create the struct and assign the fields before the call, or write a builder that returns *this. GCC and Clang accept designated initializers as an extension, but MSVC does not.
@trap Adding a ninth parameter with a default value.
@key
- an options struct with defaults
- designated initializers
- enum class instead of bool
- check the constraints

## 8. Before you walk into the interview

**Five things to remember**

1. `int x;` is garbage, `int x{};` is 0.
2. `vector<int>(5, 1)` has 5 elements, `vector<int>{5, 1}` has 2.
3. `{}` forbids losing data and is never a function declaration.
4. `auto` is a copy: add `&` to keep the reference.
5. `decltype` keeps `const` and `&`.

**Useful phrases**

| Term | How to use it |
|---|---|
| initialization | Uniform initialization with braces prevents narrowing. |
| narrowing conversion | A narrowing conversion inside braces is a compile error. |
| type deduction | auto uses the same type deduction rules as templates. |
| most vexing parse | That line is the most vexing parse: it declares a function. |
| designated initializers | Designated initializers make the call site readable. |
| proxy object | Indexing a vector of bool returns a proxy object. |

**Further reading:** [Initialization](https://en.cppreference.com/w/cpp/language/initialization) · [auto](https://en.cppreference.com/w/cpp/language/auto) · [decltype](https://en.cppreference.com/w/cpp/language/decltype) · [Aggregates](https://en.cppreference.com/w/cpp/language/aggregate_initialization)
