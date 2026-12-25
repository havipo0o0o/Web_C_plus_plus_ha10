# Move semantics
@hook Moving means taking over the insides of an object that is about to go away instead of copying them. A favorite question: `std::move` does not actually move anything.

## 1. Definition and how it works

- **lvalue**: an expression with an identity that you can use again: `x`, `v[0]`, `*p`.
- **prvalue**: a temporary value with no name: `42`, `make()`, `T()`.
- **xvalue**: has an identity but is about to go away: `std::move(x)`.
- **rvalue** = prvalue + xvalue. A `T&&` reference binds only to rvalues.
- **Move**: transfers resources from a source object to a destination and leaves the source **valid but with an unspecified value**.

```diagram move-vector
1. `a` holds three pointers; its data is on the heap.
2. Copy: allocate a new block and copy every element. That costs O(n).
3. Move: `b` takes `a`'s pointers and `a` becomes empty. A few assignments, O(1), even with a million elements.
```

```cpp run
#include <iostream>
#include <string>
#include <utility>
#include <vector>

int main() {
    std::vector<std::string> v;
    std::string s = "a string that lives on the heap";
    const char* before = s.data();

    v.push_back(std::move(s));                            // takes over s's memory
    std::cout << (v[0].data() == before) << " ";          // same address: nothing was copied

    s = "new value";                                      // fine to reuse after assigning
    std::cout << s << "\n";
}
```
```output
1 new value
```

### Under the hood: `std::move` is only a cast

`std::move(x)` is `static_cast<T&&>(x)`. It generates no instructions. The real transfer happens in the **move constructor** or **move assignment** that it helps select.

```cpp run
#include <iostream>
#include <utility>

struct T {
    T() = default;
    T(const T&) { std::cout << "copy "; }
    T(T&&) noexcept { std::cout << "move "; }
};

int main() {
    T a;
    const T c;
    T&& r = std::move(a);         // nothing happens yet
    T b = r;                      // r has a name, so it is an lvalue: copy
    T d = std::move(r);
    T e = std::move(c);           // const: cannot be gutted, becomes a copy
    std::cout << "\n";
}
```
```output
copy move copy 
```

### Forwarding references

`T&&` where `T` is **deduced** is not an rvalue reference but a *forwarding reference*: it accepts both lvalues and rvalues.

- Pass an lvalue `X`: `T` is deduced as `X&`, and `X& &&` collapses to `X&`.
- Pass an rvalue `X`: `T` is `X` and the parameter is `X&&`.
- `std::forward<T>(x)` gives back the original kind. It is used to pass arguments on, as in `emplace_back` and `make_unique`.

## 2. Usage and pitfalls

- Move when you **no longer need** the object. Afterwards, only assign to it or destroy it.
- A function that keeps its argument: take it by value and move it into the member.
- Move functions must be `noexcept`.
- Use `std::forward` only with forwarding references.

### Mistake 1: `return std::move(local);`

This disables NRVO: instead of paying nothing you pay for a move. Write `return local;` and the compiler avoids the copy or moves by itself. GCC warns with `-Wpessimizing-move`.

### Mistake 2: using an object after moving from it

```cpp run bad
#include <iostream>
#include <memory>
#include <utility>

int main() {
    auto p = std::make_unique<int>(5);
    auto q = std::move(p);
    std::cout << (p == nullptr) << " " << *q << "\n";   // *p here would be a bug
}
```
```output
1 5
```

The standard guarantees that a `unique_ptr` becomes null. For a `string` or a `vector` it only guarantees a valid state: do not read their value. `clang-tidy` has a check called `bugprone-use-after-move`.

### Mistake 3: moving a `const` object

`const std::string s; f(std::move(s));` silently becomes a copy. So do not declare a local `const` if you are about to return or move it.

### Mistake 4: assuming a move is always fast

For types that hold nothing on the heap, a move is a copy: `int`, `std::array<int, 1000>`, a struct of numbers. A short `std::string` (SSO) also has to copy its characters.

## 3. Comparison

| | Copy | Move |
|---|---|---|
| The source afterwards | unchanged | valid, unspecified value |
| Cost for a `vector` | O(n) + an allocation | O(1) |
| Cost for a `std::array` | O(n) | O(n) if its elements have nothing to take |
| May throw | yes (out of memory) | should be `noexcept` |

| | `std::move(x)` | `std::forward<T>(x)` |
|---|---|---|
| Result | always an rvalue | an rvalue or lvalue, depending on `T` |
| Use with | a variable you no longer need | a `T&&` parameter in a template |

| Parameter | Accepts lvalues | Accepts rvalues |
|---|---|---|
| `T&` | yes | no |
| `const T&` | yes | yes (read-only) |
| `T&&` (concrete type) | no | yes |
| `T&&` (deduced in a template) | yes | yes |

## 4. Interview questions

### [mv-what] [fresher] What are move semantics, and what problem do they solve?
@short
They let you transfer resources from an object that is about to go away to a new one, instead of copying. Moving a vector, for example, only transfers a few pointers, so it is O(1) instead of O(n). That makes returning large objects or putting them in containers cheap, and it allows move-only types such as unique_ptr.
@detail
Before C++11, avoiding a copy meant output parameters, `swap` or pointers.
@follow Which types gain nothing from moving? :: Types that hold no outside resource, such as int or a struct of numbers. Moving them is copying them.
@trap Saying "a move relocates the memory". The heap data stays where it is; only the owner changes.
@key
- transfers resources instead of copying
- O(1) instead of O(n)
- move-only types

### [mv-stdmove] [fresher] What does std::move do?
@short
By itself it moves nothing. It only casts to an rvalue reference, so that the compiler picks the move constructor or move assignment. The transfer happens in those functions. If the class has no move functions, or the object is const, the result is a copy.
@detail
Its implementation is one line: `static_cast<std::remove_reference_t<T>&&>(t)`.
@follow What happens if you write std::move(x); on its own line? :: Nothing. x stays unchanged.
@trap Answering "it moves the object".
@key
- only a cast
- helps select the move function
- const or no move function means a copy

### [mv-lr] [junior] Explain lvalues and rvalues.
@short
An lvalue is an expression with an identity: you can take its address and use it again, like a variable name. An rvalue is temporary or about to go away, like the value a function returns. A common confusion: a variable of rvalue reference type is itself an lvalue, because it has a name, so you need std::move again to pass it on.
@detail
The reason for that rule: a named variable may be used on the next line, so the compiler must not gut it on its own.
@follow Is the literal "abc" an lvalue or an rvalue? :: An lvalue, because it is an array with a fixed address. Other literals such as 42 are prvalues.
@trap Saying "an lvalue is on the left of the equals sign and an rvalue on the right".
@key
- has an identity or is temporary
- a named T&& variable is an lvalue
- can you take its address

### [mv-after] [junior] Can you use an object after it has been moved from?
@short
It is still valid but its value is unspecified. I can assign a new value to it or let it be destroyed, and I can call functions with no preconditions, such as clear or empty. I should not read its old contents. unique_ptr and shared_ptr are special: they are guaranteed to be null.
@detail
When you write a move constructor, leave the source in a state its destructor can handle, usually by setting the pointer to null.
@follow What does a moved-from string usually look like in practice? :: Usually empty, but do not rely on it.
@trap Saying the object is destroyed by the move. Its destructor still runs as usual.
@key
- valid, value unspecified
- assign again or destroy
- unique_ptr becomes null

### [mv-return] [middle] Why should you not write return std::move(x)?
@short
Because it blocks NRVO. With return x, the compiler can build the object directly in the caller's space, with no copy and no move. Even when it cannot, the standard treats x as an rvalue, so it still moves. Adding std::move means the expression is no longer just a variable name, so that option is lost.
@detail
Exceptions that need `std::move`: returning a **member** of a local object (`return std::move(pair.first);`), or returning a reference parameter that you really want to gut.
@follow What about returning a parameter taken by value? :: There is no NRVO for parameters, but return x still moves automatically, so you do not need std::move.
@trap Saying you should add std::move "to be safe".
@key
- blocks NRVO
- return x moves by itself
- exception: returning a member

### [mv-noexcept] [middle] Why should a move constructor be noexcept?
@short
Because vector uses moves during reallocation only if they cannot throw. push_back promises that on failure the old data is intact. If a move threw halfway, half of the elements would already be gutted and it could not be undone. So when a move may throw, vector copies instead, which is much slower.
@detail
The library uses `std::move_if_noexcept`. If the type cannot be copied it moves anyway, and the strong guarantee is lost.

Check it with `static_assert(std::is_nothrow_move_constructible_v<T>);`
@follow Is a generated move noexcept? :: Yes, if the moves of all members and base classes are noexcept.
@trap Saying noexcept is only documentation.
@key
- vector chooses move or copy
- push_back's strong guarantee
- move_if_noexcept

### [mv-forward] [senior] What is perfect forwarding, and how does it work?
@short
It passes arguments on to another function while keeping whether they are lvalues or rvalues, and const. The parameter is T&& with a deduced T, called a forwarding reference. For an lvalue, T is deduced as a reference type, and reference collapsing turns the parameter into an lvalue reference. Inside, std::forward<T> restores the original kind. emplace_back and make_unique use this.
@detail
Reference collapsing: only `&& &&` gives `&&`; every other combination gives `&`.

A trap: a constructor taking a forwarding reference can hijack copy construction from a non-const object. Prevent it with `requires (!std::same_as<std::remove_cvref_t<U>, Self>)`.
@follow Is const T&& a forwarding reference? :: No. Only the exact form T&& with T deduced by that function. In a class template, T&& of the class parameter is not one either.
@trap Using std::move instead of std::forward, which guts the caller's variables too.
@key
- keeps lvalue or rvalue
- deduced T, reference collapsing
- std::forward<T>
- emplace_back, make_unique

### [mv-sink] [senior] How should a setter that takes a string be written for efficiency?
@short
The short way is to take it by value and move it into the member: an lvalue costs one copy and one move, an rvalue two moves. The fastest is two overloads, const T& and T&&. For a setter called many times, const T& can be better, because copy assignment reuses the string's existing memory without allocating.
@detail
In a constructor, taking by value and moving is almost always good, because there is no old memory to reuse.

For types that are expensive to move (such as a large `std::array`), taking by value copies twice.
@follow What about std::string_view as the parameter? :: It works, but it always has to copy into the member, even when the caller has a temporary string ready to be moved.
@trap Claiming that one way is always best.
@key
- by value then move
- two overloads
- setter: copy assignment reuses memory
- depends on the cost of a move

## 5. Before you walk into the interview

**Five things to remember**

1. `std::move` only casts; the move function does the work.
2. A named variable is always an lvalue, even of type `T&&`.
3. Do not write `return std::move(x);`.
4. Move functions must be `noexcept`, or `vector` will copy.
5. `T&&` with a deduced `T` is a forwarding reference and goes with `std::forward`.

**Useful phrases**

| Term | How to use it |
|---|---|
| move constructor | The move constructor steals the resources. |
| rvalue reference | An rvalue reference binds to temporaries. |
| moved-from | A moved-from object is valid but unspecified. |
| perfect forwarding | emplace_back uses perfect forwarding. |
| copy elision | Copy elision avoids both the copy and the move. |

**Further reading:** [Value categories](https://en.cppreference.com/w/cpp/language/value_category) · [std::move](https://en.cppreference.com/w/cpp/utility/move) · [std::forward](https://en.cppreference.com/w/cpp/utility/forward)
