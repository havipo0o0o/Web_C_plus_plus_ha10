# Lambdas, function pointers and std::function
@hook A lambda is not magic: the compiler turns it into a small class with an `operator()`. Once you see that, you can say where captures live, what they cost and when they dangle.

## Overview

You often want to hand **an action** to another function: "sort by age", "when the download is finished, do this", "count the orders above 100". The author of `std::sort` cannot know how you want to compare, so the function takes the action as a parameter.

Anything that you can call by writing `()` behind it is known as a **callable**. C++ has several ways to create one. This lesson follows the order in which they appeared, because each one fills a gap left by the one before.

```map
Function pointers :: The address of a function. Simple, but carries no data.
Functors :: Objects that can be called like functions, so they can carry data.
Lambdas :: A short way to create a functor right where you need it.
Captures :: How a lambda takes outside variables along.
std::function :: One box that can hold any of the above.
Pointers to members and std::invoke :: Calling a member function that is chosen at run time.
```

## 1. Function pointers

### What it is

After compilation a function is a sequence of instructions in the code region, so it has an address. A **function pointer** is a variable that holds this address. Calling through the pointer means jumping to the address it currently holds.

### How to use it

```cpp run
#include <iostream>

int add(int a, int b) { return a + b; }
int mul(int a, int b) { return a * b; }

using Op = int (*)(int, int);  // a function taking two ints and returning int

int apply(Op f, int a, int b) { return f(a, b); }

int main() {
    Op p = add;                      // the function name turns into its address
    std::cout << p(3, 4) << "\n";
    p = mul;
    std::cout << p(3, 4) << "\n";
    std::cout << apply(add, 10, 5) << " " << sizeof(p) << "\n";
}
```
```output
7
12
15 8
```

Without `using` you would have to write `int (*p)(int, int)`. The parentheses around `*p` are required: `int *p(int, int)` declares a **function** that returns an `int*`.

### Under the hood

A call through a pointer is an **indirect call**: the CPU has to read the address from the variable before it can jump. At compile time the compiler usually does not know which function that will be, so it cannot insert the body directly (inline it).

### When to use it

- Working with C APIs: `qsort`, `pthread_create`, driver callbacks.
- Command tables: an array of function pointers indexed by a code.

### Common mistakes

**Wanting the function to remember a number.** "Count the numbers greater than `n`", where the user types `n`. A function pointer is only an address, there is no room for `n`. C APIs work around this with an extra parameter `void* user_data` through which you send your own data. C++ has a neater way, which comes next.

**Calling through a null pointer.** That is UB and usually crashes. Check a callback that somebody else passed in before you call it.

## 2. Functors

### What it is

A **functor** (function object) is an object of a class that has an `operator()`. You write `f(5)` and C++ reads it as `f.operator()(5)`.

Because it is an object it has members, and the members are the place for the data that a function pointer cannot carry.

### How to use it

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

struct GreaterThan {
    int limit;                                       // the data it carries
    bool operator()(int x) const { return x > limit; }
};

int main() {
    GreaterThan big{10};
    std::cout << big(12) << " " << big(7) << "\n";   // called like a function

    std::vector<int> v{4, 12, 7, 30, 9};
    std::cout << std::count_if(v.begin(), v.end(), GreaterThan{10}) << "\n";
    std::cout << std::count_if(v.begin(), v.end(), GreaterThan{5}) << "\n";
}
```
```output
1 0
2
4
```

One class, and two objects with two values of `limit` give two different filters.

### Under the hood

Every functor has **its own type**. When you pass it to a template such as `std::count_if`, the compiler sees from the type exactly which `operator()` will run, so it can inline it. That is why a functor is usually **faster** than a function pointer, even though it looks more complicated.

### When to use it

When the action deserves a clear name, is reused in many places, or needs further functions. The standard library has many ready-made functors: `std::less`, `std::greater`, `std::hash`.

### Common mistakes

**Forgetting `const` on `operator()`.** Many algorithms and containers keep the functor as `const`, and then the call does not compile.

**Writing a whole class for a comparison that is used once.** The reader has to jump somewhere else to see what `GreaterThan` does. Lambdas were invented to solve this.

## 3. Lambdas

### What it is

A **lambda** is a short way to create a functor right where you need it. Look at `[limit](int x) { return x > limit; }`:

- `[limit]` is the **capture**: which outside variables it takes along.
- `(int x)` are the parameters, as in an ordinary function.
- `{ ... }` is the body. The return type is deduced.

The compiler reads this, writes an unnamed class with an `operator()` and creates one object of that class. This object is called a **closure**.

### How to use it

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct Person { std::string name; int age; };

int main() {
    std::vector<Person> v{{"An", 31}, {"Binh", 25}, {"Chi", 40}};

    std::sort(v.begin(), v.end(),
              [](const Person& a, const Person& b) { return a.age < b.age; });
    for (const auto& p : v) std::cout << p.name << " ";
    std::cout << "\n";

    int limit = 30;
    std::cout << std::count_if(v.begin(), v.end(),
                               [limit](const Person& p) { return p.age > limit; }) << "\n";
}
```
```output
Binh An Chi 
2
```

The way of comparing stands right next to the call of `sort`, so you understand it in one reading.

### Under the hood

Write the class that the compiler generates by hand and compare:

```cpp run
#include <iostream>

int main() {
    int x = 5, y = 7;

    auto f = [x, &y](int n) { return x + y + n; };

    struct Same {                    // the compiler generates roughly this
        int x;
        int& y;
        int operator()(int n) const { return x + y + n; }
    };
    Same g{x, y};
    std::cout << f(10) << " " << g(10) << "\n";

    auto empty = [](int n) { return n; };
    std::cout << sizeof(empty) << " " << sizeof(f) << " " << sizeof(g) << "\n";
}
```
```output
22 22
1 16 16
```

Three things follow that are often asked:

- A lambda is an **ordinary object**: it has a size, can be copied and can be stored in a variable. A variable captured by reference costs 8 bytes, just like a pointer.
- Every lambda has **its own unnamed type**, even if two lambdas are written identically. That is why you declare it with `auto`.
- A lambda that **captures nothing** can be converted to a plain function pointer, so you can hand it to a C API.

### When to use it

For short actions, used once, right on the spot. If it grows beyond ten lines or needs to be reused, write a named function.

If a parameter is declared `auto`, `operator()` becomes a function template, so one lambda works for many types. That is a **generic lambda**:

```cpp
auto less = [](const auto& a, const auto& b) { return a < b; };
// forwards the category
auto call = [](auto&& x) { use(std::forward<decltype(x)>(x)); };
// C++20: T has a name
auto same = []<class T>(T&& x) { use(std::forward<T>(x)); };
```

### Common mistakes

**Thinking that two identical lambdas have the same type.** `auto f = [] {}; f = [] {};` does not compile.

**Calling itself.** Inside its body a lambda has no name to call. Before C++23 you had to pass it to itself as a parameter `auto&& self`. C++23 lets you write `[](this auto self, int n)`.

## 4. Captures

### What it is

The part `[ ]` decides what the lambda **takes along**. Because a lambda is an object, every captured variable becomes **a member** of it:

- `[x]` by **value**: copies `x` at the moment the lambda is **created**.
- `[&x]` by **reference**: uses the outside variable `x` itself.

### How to use it

```cpp run
#include <iostream>

int main() {
    int a = 1, b = 1;
    auto f = [a, &b] { std::cout << a << " " << b << "\n"; };

    a = 100;                        // the lambda keeps its old copy
    b = 100;                        // the lambda sees the change
    f();

    auto counter = [n = 0]() mutable { return ++n; };   // creates a new member
    counter();
    counter();
    std::cout << counter() << "\n";
}
```
```output
1 100
3
```

`operator()` is `const` by default, so the inner copy cannot be changed. With `mutable` it can, and the next call still remembers. `mutable` never changes the original variable outside.

| You write | Meaning |
|---|---|
| `[]` | takes nothing along |
| `[x]`, `[&x]` | a copy of `x`, a reference to `x` |
| `[=]`, `[&]` | takes every variable that is used, by value or by reference |
| `[p = std::move(p)]` | creates a new member and moves into it (C++14) |
| `[this]` | takes the **pointer** `this` along |
| `[*this]` | copies the whole object (C++17) |

### When to use it

- A lambda used **on the spot** (`std::sort`, `find_if`): `[&]` is convenient and safe.
- A lambda that **outlives** the current function (a callback, a thread, stored in a member): capture by value and name every variable, so that readers see it.

### Common mistakes

**A reference to a variable that has died.** The lambda leaves the function, the variable does not:

```cpp bad run asan expect=AddressSanitizer
#include <functional>
#include <iostream>

std::function<int()> makeCounter() {
    int n = 0;
    return [&n] { return ++n; };        // n dies when the function returns
}

int main() {
    auto c = makeCounter();
    std::cout << c() << "\n";
}
```

Change it to `[n = 0]() mutable { return ++n; }`: now the number lives inside the lambda.

**`[=]` in a member function does not copy the members.** `clicks` really means `this->clicks`, so what gets taken along is the pointer `this`:

```cpp bad run asan expect=AddressSanitizer
#include <functional>
#include <iostream>
#include <memory>

struct Button {
    int clicks = 3;
    std::function<int()> handler() { return [=, this] { return clicks; }; }
};

int main() {
    auto b = std::make_unique<Button>();
    auto h = b->handler();
    b.reset();                          // the Button is destroyed
    std::cout << h() << "\n";           // reads freed memory
}
```

The fix depends on what you want: `[c = clicks]` if you only need the number as it is now, `[*this]` if you need the whole object, or hold a `weak_ptr` if you want to know whether the object is still alive.

**Passing a `unique_ptr` with `[p]`.** It cannot be copied, so this does not compile. Write `[p = std::move(p)]`. From then on the lambda itself can only be moved, not copied.

## 5. std::function

### What it is

`std::function<int(int)>` is a **box with a fixed type** that can hold **anything** you can call with an `int` to get an `int` back: a plain function, a functor, a lambda.

Why is it needed? Every lambda has its own unnamed type, so you cannot declare a `std::vector` of different lambdas, and you cannot write a lambda's type for a class member. `std::function` hides the real type. The technique is called **type erasure**.

```diagram function-erasure
1. `a` holds a plain function: inside is the address of the function.
2. `b` holds a small lambda: the captured data sits right inside the object, no heap needed.
3. `c` holds a lambda that carries a big array: it does not fit and must be allocated on the heap.
4. Calling any of them goes through a function pointer inside. From the outside all three have the same type.
```

### How to use it

```cpp run
#include <functional>
#include <iostream>
#include <string>
#include <utility>
#include <vector>

using Handler = std::function<void(const std::string&)>;

class Button {
    std::vector<Handler> handlers;              // holds a mix of kinds
public:
    void onClick(Handler f) { handlers.push_back(std::move(f)); }
    void click(const std::string& who) { for (auto& f : handlers) f(who); }
};

void logIt(const std::string& who) { std::cout << "log " << who << "\n"; }

int main() {
    Button b;
    int total = 0;
    b.onClick(logIt);                                        // a plain function
    // a lambda with a capture
    b.onClick([&total](const std::string&) { ++total; });
    b.click("An");
    b.click("Binh");
    std::cout << total << "\n";
}
```
```output
log An
log Binh
2
```

### Under the hood

```diagram lambda-closure
1. A capture by value becomes a member. A capture by reference is a pointer in practice.
2. `std::function` hides the lambda's type: it keeps pointers to the code that calls it and the code that copies or destroys it, plus a small buffer.
3. If the lambda does not fit in the buffer, `std::function` allocates on the heap.
```

So it costs three things:

- **Space**: 32 bytes with GCC's library.
- **Call time**: every call is an indirect call that cannot be inlined.
- **A heap allocation**: when the content does not fit the buffer of about 16 bytes.

### When to use it

Ask one question: **does the callback have to be kept?**

- It must be stored, share a list with other kinds, or appear in a virtual function: `std::function`, taken by value and moved into the member.
- It is only called while the function runs: use a template, `template <class F> void each(F f)`. That is the fastest, because it can be inlined.

### Common mistakes

**Calling an empty `std::function`.** It throws `std::bad_function_call`. Check with `if (f)`.

**Storing a lambda that can only be moved.** `std::function` requires its content to be copyable, so a lambda that holds a `unique_ptr` does not fit. C++23 has `std::move_only_function` for this.

**Calling a callback while holding a lock.** The callback may call back into a function that needs the same lock, and the program hangs. Copy the list of callbacks, release the lock, then call them.

## 6. Pointers to members and std::invoke

### What it is

A member function needs an object to run on, because it has the hidden parameter [`this`](#/en/l/classes-oop). So its address has a type of its own: read `int (Dog::*)() const` as "a const member function of `Dog` that returns an `int`". This is **not** an ordinary function pointer, and you cannot convert one into the other.

### How to use it

```cpp run
#include <functional>
#include <iostream>

struct Dog {
    int age = 3;
    int years() const { return age * 7; }
};

int main() {
    Dog d;
    Dog* p = &d;
    int (Dog::*f)() const = &Dog::years;     // a member function
    int Dog::*m = &Dog::age;                 // a data member works too

    std::cout << (d.*f)() << " " << (p->*f)() << " " << d.*m << "\n";
    // std::invoke: one syntax for everything you can call
    std::cout << std::invoke(f, d) << " " << std::invoke(m, p) << "\n";
}
```
```output
21 21 3
21 3
```

- `.*` goes with an object, `->*` with a pointer. The parentheses in `(d.*f)()` are required, because `()` binds tighter than `.*`.
- `std::invoke(f, d, ...)` picks the right notation by itself: ordinary function, lambda, member function or data member. The standard library uses it everywhere. That is why `std::thread(&Dog::bark, &d)` works, and why C++20 lets you write `std::ranges::sort(dogs, {}, &Dog::age)` to sort by age.

### Under the hood

A member function may be virtual, so a pointer to it has to remember either case: a real address, or a position in the [vtable](#/en/l/virtual-vtable). Together with the adjustment of `this` for multiple inheritance it takes **16 bytes** on 64-bit GCC, twice as much as an ordinary function pointer. Calling a virtual function through it still reaches the version of the derived class.

### When to use it

When **which member function** to call is decided at run time, for example in a table that maps command names to handlers. To pass a member function as a callback, a lambda is easier to read: `[&d] { return d.years(); }`.

### Common mistakes

**Forgetting the `&` or the class name.** You have to write all of `&Dog::years`. Both `Dog::years` and `d.years` are compile errors.

**Using `std::bind` out of old habit.** `std::bind(&Dog::years, &d)` was born before lambdas. It is hard to read, its error messages are very long, and it silently **copies** the arguments: to pass a reference you must remember to write `std::ref(x)`. Since C++14 a lambda can do everything it does.

## 7. Putting it together

| | Function pointer | Functor, lambda | `std::function` |
|---|---|---|---|
| Carries data | no | yes | yes |
| Size | 8 bytes | depends on the captures, from 1 byte | 32 bytes |
| Inlining | rarely | yes | no |
| Heap allocation | no | no | for large objects |
| Several kinds in one `vector` | if the signatures match | no | yes |
| Can go to a C API | yes | only without captures | no |

**The relatives of `std::function`:**

| | `std::function` | `std::move_only_function` (C++23) | `std::function_ref` (C++26) |
|---|---|---|---|
| Owns its content | yes | yes | no |
| Holds move-only lambdas | no | yes | yes |
| Used for | callbacks that are stored | job queues | function parameters |

**A program with every kind in its right place:**

```cpp run
#include <functional>
#include <iostream>
#include <map>
#include <string>

// a C style API: a function pointer plus a void*
void c_each(int n, void (*f)(int, void*), void* user) {
    for (int i = 1; i <= n; ++i) f(i, user);
}
// only called right away: a template, can be inlined
template <class F>
void each(int n, F f) {
    for (int i = 1; i <= n; ++i) f(i);
}

int main() {
    int sum = 0;
    c_each(4, [](int i, void* u) { *static_cast<int*>(u) += i; }, &sum);
    std::cout << sum << "\n";

    each(4, [&sum](int i) { sum += i; });
    std::cout << sum << "\n";

    // several kinds must be stored: std::function
    std::map<std::string, std::function<int(int, int)>> ops;
    ops["+"] = [](int a, int b) { return a + b; };
    ops["-"] = std::minus<int>{};
    std::cout << ops["+"](7, 2) << " " << ops["-"](7, 2) << "\n";
}
```
```output
10
20
9 5
```

- The call of `c_each`: the lambda captures nothing, so it turns into a function pointer by itself. The variable `sum` has to take the detour through `void*`.
- The call of `each`: the capture does the job of the `void*`, it is shorter and the compiler can check the types.
- The table `ops`: a lambda and a ready-made functor, two different types in one `map`.

## 8. Interview questions

### [lf-what] [fresher] What is a lambda, and what does it become under the hood?
@short
It is a short way to write a function right where you use it. The compiler turns it into an unnamed class with an operator(), and the captured variables become members of that class. So a lambda is an ordinary object: it has a size, it can be copied, and calls to it are usually inlined.
@detail
Two identical lambdas still have two different types. Use `auto` to hold one, because you cannot write its type name.
@follow What is special about a lambda that captures nothing? :: It converts to a plain function pointer, so it can be a callback for a C API.
@trap Saying a lambda "is a function pointer".
@key
- unnamed class with operator()
- captures are members
- can be inlined

### [lf-capture] [fresher] What is the difference between capturing by value and by reference?
@short
By value, the lambda keeps a copy made when it was created, so later changes to the original do not matter. By reference, it uses the original variable and sees every change, but that variable must still be alive when the lambda runs. I capture by reference when the lambda is used right away, and by value when it is stored or runs on another thread.
@detail
The copy is `const` inside the body unless you add `mutable`. Global and `static` variables are not captured; they are always used directly.
@follow Does mutable change the original variable? :: No, it only lets you change the copy inside the lambda. The next call sees the changed value.
@trap Saying a value capture takes the value when the lambda is **called**. It takes it when the lambda is **created**.
@key
- a copy made at creation
- a reference must still be alive
- mutable

### [lf-dangling] [junior] When does a lambda cause a dangling reference?
@short
When it captures by reference but runs after the original variable is gone: returning the lambda from a function, passing it to a thread, or registering it as a callback. Capturing this is the same: if the object dies first, the callback touches freed memory. The fix is to capture by value, or hold a weak_ptr and check it when running.
@detail
A pattern for asynchronous callbacks:

`[weak = weak_from_this()] { if (auto self = weak.lock()) self->onDone(); }`
@follow Why does [=] not help with this? :: Because it copies only the this pointer, not the object. Use [*this] to copy the whole object.
@trap Thinking `[=]` is always safe.
@key
- the lambda outlives the variable
- this is captured implicitly
- weak_ptr and lock

### [lf-fnptr] [junior] How do function pointers, functors and std::function differ?
@short
A function pointer is just an address and carries no data. A functor is an object with an operator(); it carries data and can be inlined because its type is known at compile time. std::function can wrap anything callable with the right signature, but it is larger, calls indirectly, and may allocate on the heap.
@detail
That is why `std::sort` is usually faster with a lambda than with a function pointer: the lambda's type tells the compiler exactly which comparison to use.
@follow How do you write the type of a pointer to a function taking int and returning int? :: int (*p)(int). Shorter: using Fn = int(*)(int);
@trap Saying std::function is the standard choice for every function parameter.
@key
- an address, no data
- functors can be inlined
- std::function: wraps anything, costs more

### [lf-function-cost] [middle] What does std::function cost?
@short
Three things: size, 32 bytes with libstdc++; an indirect call each time, so no inlining; and a heap allocation when the object inside does not fit the small buffer, about 16 bytes. It uses type erasure to hide the real type. I use it to store callbacks, and templates for parameters in hot code.
@detail
In libstdc++ the buffer is used only when the object fits in 16 bytes **and** is trivially copyable. A lambda that captures a `std::string` always goes to the heap. libc++ and MSVC have different conditions.
@follow Why can't std::function hold a lambda that captures a unique_ptr? :: Because std::function must be copyable and that lambda is move-only. C++23 has std::move_only_function for this.
@trap Saying a std::function call is "a hundred times slower". The call itself takes a few nanoseconds; losing inlining is the bigger part.
@key
- size, indirect call, heap
- small buffer
- type erasure
- templates in hot code

### [lf-init-capture] [middle] How do you get a unique_ptr into a lambda?
@short
With a C++14 init capture: write p equals std::move(p) inside the square brackets. That creates a new member in the lambda and moves the pointer into it. The lambda is then move-only. To move the pointer out again you need mutable, because the members are const by default.
@detail
Init captures are also handy for renaming, precomputing (`[n = v.size()]`), or holding a const reference (`[&r = std::as_const(x)]`).
@follow Can you pass that lambda to a thread? :: Yes, std::thread only needs it to be movable. std::function does not accept it.
@trap Using `[&p]` in a lambda that runs on another thread.
@key
- [p = std::move(p)]
- the lambda is move-only
- mutable to move it out

### [lf-member-ptr] [middle] How does a pointer to a member function differ from an ordinary function pointer, and what is std::invoke for?
@short
A member function needs an object to run on, so a pointer to it has a type tied to the class, and you call it with dot-star or arrow-star on an object. It is also larger, because it has to handle virtual functions too. std::invoke gives one syntax for ordinary functions, lambdas, member functions and data members, so generic code does not have to treat each case separately.
@detail
On 64-bit GCC it takes 16 bytes: the function address or a vtable position, plus the adjustment of `this`.

A `static` member function has no `this`, so its address is an ordinary function pointer. That is why callbacks for C libraries are often `static` functions with a `void*` that points to the object.
@follow std::bind or a lambda, which do you choose? :: A lambda. std::bind silently copies its arguments, needs std::ref to pass a reference, and gives unreadable compile errors. Since C++14 a lambda can do everything bind does.
@trap Passing &Dog::years directly to a C function that takes a function pointer.
@key
- needs an object, type tied to the class
- .* and ->*
- handles virtual functions, 16 bytes
- std::invoke: one syntax for all

### [lf-generic] [senior] How do generic lambdas work, and how do you forward their arguments?
@short
When a parameter is written as auto, operator() becomes a function template, so each argument type generates its own version. For perfect forwarding, write auto&& and std::forward with the decltype of the parameter. Since C++20 I can write explicit template parameters on a lambda, which is clearer.
@detail
C++20: `[]<class T>(std::vector<T>& v) { ... }` lets you constrain the type and use `T` inside.

The `overloaded` pattern for `std::visit`:

`template <class... F> struct overloaded : F... { using F::operator()...; };`
@follow How do you write a recursive lambda? :: Before C++23, pass it to itself as an auto&& self parameter. In C++23, write [](this auto self, int n). A std::function also works but costs more.
@trap Saying a generic lambda picks its type at run time.
@key
- operator() is a template
- auto&&, std::forward<decltype(x)>
- template parameters in C++20

### [lf-api] [senior] You are designing a function that takes a callback. Which parameter type do you choose?
@short
I ask whether the callback is kept. If it is only called while the function runs, a template constrained with std::invocable is fastest. If it has to be stored, I take a std::function by value and move it into the member. A virtual function or a library interface cannot be a template, so std::function again. For a C API, a function pointer plus a void pointer for the data.
@detail
The documentation must say which thread the callback runs on, whether it may call back into the same object, and what happens if it throws.
@follow Why not call callbacks while holding a lock? :: The callback may call a function that needs that same lock and deadlock. Copy the list of callbacks, release the lock, then call them.
@trap Always taking `const std::function<...>&` without thinking about the cost.
@key
- is it stored or not
- template with std::invocable
- std::function by value then move
- threads, exceptions, re-entry

## 9. Before you walk into the interview

**Five things to remember**

1. A lambda is an object of an unnamed class; its captures are members.
2. A capture by value takes the value at creation.
3. If the lambda outlives the function: no `[&]`, and be careful with `this`.
4. Templates for speed, `std::function` for storage.
5. To bring in a `unique_ptr`: `[p = std::move(p)]`.

**Useful phrases**

| Term | How to use it |
|---|---|
| capture | The lambda captures the counter by value. |
| closure | The closure object stores the captured variables. |
| callable | std::function can hold any callable with that signature. |
| type erasure | Type erasure costs an indirect call. |
| callback | The callback may outlive the object. |

**Further reading:** [Lambda expressions](https://en.cppreference.com/w/cpp/language/lambda) · [std::function](https://en.cppreference.com/w/cpp/utility/functional/function) · [Core Guidelines: F.52, F.53](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rf-reference-capture)
