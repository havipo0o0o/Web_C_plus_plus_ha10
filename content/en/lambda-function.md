# Lambdas, function pointers and std::function
@hook A lambda is no magic: the compiler turns it into a small class with an `operator()`. Once you see that, you can say where captures live, what they cost and when they dangle.

## 1. Definition and how it works

- **Function pointer**: the address of a function in the text segment. It carries no data.
- **Functor**: an object with an `operator()`, so it can be called like a function.
- **Lambda**: a short syntax for creating a functor. The resulting object is called a *closure*.
- **`std::function<R(Args...)>`**: a wrapper that can hold **anything** callable with a matching signature.

```diagram lambda-closure
1. A capture by value becomes a member. A capture by reference is a pointer in practice.
2. `std::function` hides the lambda's type: it keeps pointers to the code that calls it and the code that copies or destroys it, plus a small buffer.
3. If the lambda does not fit in the buffer, `std::function` allocates on the heap.
```

```cpp run
#include <functional>
#include <iostream>

int main() {
    int x = 5, y = 7;

    auto f = [x, &y](int n) { return x + y + n; };

    struct Same {                                    // roughly what the compiler generates
        int x;
        int& y;
        int operator()(int n) const { return x + y + n; }
    };
    Same g{x, y};

    x = 100;                                         // f keeps its old copy
    y = 1;                                           // f sees the change
    std::cout << f(10) << " " << g(10) << "\n";

    auto empty = [](int n) { return n; };
    std::cout << sizeof(empty) << " " << sizeof(f) << " " << sizeof(std::function<int(int)>) << "\n";
}
```
```output
16 16
1 16 32
```

Every lambda has **its own type**, even when two lambdas are written identically. So when you pass one to a template, the compiler knows exactly which function it is and can inline it.

### Kinds of capture

| Syntax | Meaning |
|---|---|
| `[]` | captures nothing |
| `[x]` | copies `x` |
| `[&x]` | refers to `x` |
| `[=]` / `[&]` | captures every variable used, by value / by reference |
| `[p = std::move(p)]` | creates a new member and moves into it (C++14) |
| `[this]` | captures the `this` pointer |
| `[*this]` | copies the whole object (C++17) |

`operator()` is `const` by default. Add `mutable` to modify the copies inside.

## 2. Usage and pitfalls

- A lambda used on the spot (`std::sort`, `find_if`): `[&]` is convenient and safe.
- A lambda that **outlives** the current function (a callback, a thread, stored in a member): capture by value and name each variable.
- For a parameter that takes a function: a template when speed matters; `std::function` when you have to store it or it is part of a virtual interface.

### Mistake 1: capturing a reference to a dead variable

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

The fix: `[n]() mutable { return ++n; }`, or more simply `[n = 0]() mutable { return ++n; }`.

### Mistake 2: `[=]` in a member function does not copy members

`[=] { return value_; }` really captures `this`. If the object is destroyed before the callback runs, that is a use-after-free. Since C++20, capturing `this` implicitly through `[=]` is deprecated. Be explicit: `[v = value_]`, `[*this]`, or `[self = weak_from_this()]`.

### Mistake 3: an empty `std::function`

Calling a `std::function` that holds nothing throws `std::bad_function_call`. Check `if (f)`.

### Mistake 4: `std::function` in a hot loop

Every call is indirect and cannot be inlined. Take the parameter as a template: `template <class F> void each(F&& f)`.

## 3. Comparison

| | Function pointer | Lambda / functor | `std::function` |
|---|---|---|---|
| Carries data | no | yes | yes |
| Size | 8 | depends on the captures, from 1 | 32 (libstdc++) |
| Inlined | rarely | yes | no |
| Heap allocation | no | no | when the object is large |
| Different ones in one `vector` | same signature | no | yes |
| Works with C APIs | yes | only without captures | no |

| | `std::function` | `std::move_only_function` (C++23) | `std::function_ref` (C++26) |
|---|---|---|---|
| Owns | yes | yes | no |
| Holds a move-only lambda | no | yes | yes |
| Use for | storing, copyable | task queues | function parameters |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
