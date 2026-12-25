# RAII and exceptions
@hook RAII is the most important idea in C++: tie a resource to the lifetime of an object. Because of it, code that throws leaks nothing, without needing a `finally`.

## 1. Definition and how it works

- **RAII** (resource acquisition is initialization): the constructor acquires a resource and the destructor releases it. The resource can be memory, a file, a lock or a connection.
- **Exception**: a way to report errors separately from the normal path. `throw` searches back up through the callers for a matching `catch`.
- **Stack unwinding**: on the way up, every fully constructed local variable is destroyed, in reverse order.

```diagram stack-unwinding
1. `main` calls `load`, and `load` calls `parse`.
2. `parse` hits an error and does a `throw`.
3. `parse` has no `catch`: the destructor of `v` runs and the frame is dropped.
4. `load` has no `catch` either: the destructor of `f` runs and the file is closed.
5. `main` catches it. Nothing leaked, although nobody wrote cleanup code in between.
```

```cpp run
#include <iostream>
#include <stdexcept>

struct Guard {
    const char* name;
    Guard(const char* n) : name(n) { std::cout << "open " << n << "\n"; }
    ~Guard() { std::cout << "close " << name << "\n"; }
};

void parse() {
    Guard v("buffer");
    throw std::runtime_error("bad input");
}
void load() {
    Guard f("file");
    parse();
    std::cout << "never printed\n";
}

int main() {
    try { load(); }
    catch (const std::exception& e) { std::cout << "caught: " << e.what() << "\n"; }
}
```
```output
open file
open buffer
close buffer
close file
caught: bad input
```

### Under the hood: what does an exception cost?

GCC and Clang use the "zero cost unless you throw" model:

- The compiler generates **tables** that say what must be destroyed at each point and where the `catch` is. The normal path has no extra checks.
- On `throw`, the exception object is allocated separately, and the runtime walks the tables twice (find the `catch`, then clean up). It takes on the order of **microseconds**, thousands of times more than a `return`.

So exceptions suit rare errors, not normal control flow.

### The four guarantees

| Level | When an exception happens |
|---|---|
| no-throw (`noexcept`) | it never does |
| strong | as if you had never called it; the old state is intact |
| basic | no leaks, the object is still valid, but its value may have changed |
| none | it may leak or be corrupted |

`std::vector::push_back` gives the strong guarantee; most other library functions give the basic one.

## 2. Usage and pitfalls

- Throw by value, catch by **`const&`**.
- Only `catch` where you can really handle it. Otherwise let it travel up.
- Mark move functions, `swap` and destructors `noexcept`.
- One object per resource: do not let one class hold two raw pointers.

### Mistake 1: throwing from a destructor

Destructors are `noexcept` by default, so letting an exception escape calls `std::terminate`. If closing can fail (for example, flushing a file), give users a separate `close()` that reports errors, and keep the destructor as a safety net.

### Mistake 2: leaking when a constructor fails halfway

```cpp bad run asan expect=LeakSanitizer
#include <iostream>
#include <stdexcept>

struct Pair {
    int* a;
    int* b;
    Pair(bool fail) : a(new int[1000]), b(nullptr) {
        if (fail) throw std::runtime_error("no b");      // ~Pair() does not run, a leaks
        b = new int[1000];
    }
    ~Pair() { delete[] a; delete[] b; }
};

int main() {
    for (int i = 0; i < 5; ++i) {
        try { Pair p(true); } catch (const std::exception& e) { std::cout << e.what() << "\n"; }
    }
}
```

An object that was not fully constructed does not get its destructor run. But **members** that were constructed are destroyed, so changing `a` to a `std::vector<int>` fixes it.

### Mistake 3: catching by value

`catch (std::exception e)` slices off the derived part, and `what()` returns a generic message.

### Mistake 4: `throw e;` instead of `throw;`

To rethrow, write `throw;`, which keeps the original type. `throw e;` makes a copy using the type declared in the `catch`.

### Mistake 5: swallowing errors

`catch (...) {}` hides programming errors too. At least log it, and use it only at boundaries such as `main`, a thread, or a callback for C code.

## 3. Comparison

| | Exceptions | Error codes, `std::error_code` | `std::optional` / `std::expected` |
|---|---|---|---|
| Forgetting to check | impossible, the program stops | easy to forget | harder to forget |
| Normal path | free | one comparison | one comparison |
| When an error occurs | slow, around microseconds | fast | fast |
| In a constructor | yes | no | needs a factory function |
| Suits | rare errors handled far away | C APIs, operating systems, real time | common errors handled on the spot |

`std::expected` is available since C++23.

| | RAII | `try/finally` (Java, C#) | Cleaning up by hand |
|---|---|---|---|
| Cleanup code is written | once, in the class | at every use | on every exit path |
| Can be forgotten | no | yes | very easily |

## 4. Interview questions

### [re-raii] [fresher] What is RAII? Give an example.
@short
It ties a resource to an object's lifetime: the constructor acquires it and the destructor releases it. Because the destructor always runs when leaving the scope, even on an early return or an exception, you can never forget to release it. Examples are unique_ptr for memory, lock_guard for a mutex and ofstream for a file.
@detail
RAII is not only about memory. Give an example of your own: closing a socket, returning a connection to a pool, or restoring the format flags of `std::cout`.
@follow Java has a garbage collector, so does it need RAII? :: A GC only handles memory, and you do not know when it runs. Files and locks still need try-with-resources, which is a hand-written form of RAII.
@trap Spelling out the abbreviation without mentioning the destructor.
@key
- constructor acquires, destructor releases
- runs even with exceptions
- unique_ptr, lock_guard, fstream

### [re-unwind] [fresher] What happens when you throw an exception?
@short
The program leaves the current path and searches back up through the callers until it finds a matching catch. On the way, the local variables of each function are destroyed, which is called stack unwinding. If there is no matching catch, the program calls std::terminate and stops.
@detail
When there is no `catch` at all, the implementation may **skip** destroying locals before terminating. To be sure cleanup happens, catch in `main`.
@follow What about memory allocated with new in that function? :: The raw pointer is destroyed but the memory is not, so it leaks. That is why it has to be wrapped in a smart pointer.
@trap Saying everything is cleaned up, even raw pointers.
@key
- searches upwards for a catch
- destroys locals
- no catch means terminate

### [re-catch] [junior] Why should you catch exceptions by const reference?
@short
Because catching by value copies the exception and slices off the derived part, so you lose information and what returns a generic message. A reference keeps the real type, and const because we do not modify it. With several catch blocks, put derived classes before the base, because the first one that matches is chosen.
@detail
Catching by pointer is even worse: it is unclear who must `delete` it.
@follow How do you log and then rethrow? :: Write throw; with nothing after it, which keeps the original object.
@trap Putting `catch (const std::exception&)` first, so the later ones never run.
@key
- avoids slicing
- derived before base
- throw; to rethrow

### [re-dtor] [junior] Should a destructor throw?
@short
No. Since C++11 destructors are noexcept by default, so an exception that escapes calls terminate. Even if you allow it, a destructor may be running because of another exception; then there are two at once and the program also stops. An operation that can fail should be a separate function that users call.
@detail
The usual pattern: `close()` can report errors; the destructor calls `close()` inside `try/catch` and only logs.
@follow How does std::ofstream handle an error on closing? :: Its destructor closes the file and silently ignores errors. To know, call close() and check the state.
@trap Saying "yes, as long as someone catches it outside".
@key
- destructors are noexcept
- two exceptions at once means terminate
- a separate close function

### [re-ctor] [middle] If a constructor throws, what gets cleaned up?
@short
Base classes and members that were already constructed are destroyed in reverse order, and the object's memory is released. But the object's own destructor does not run, because the object never existed. So a raw pointer held by the constructor leaks. The fix is to put each resource in its own RAII member.
@detail
Delegating constructors are different: once the target constructor finishes, the object counts as constructed, so if the outer body throws, the destructor **does** run.
@follow Why throw from a constructor instead of setting an error flag? :: Because a constructor cannot return a value. With a flag, every later function must check whether the object is valid.
@trap Saying the destructor cleans it all up.
@key
- constructed members are destroyed
- the object's destructor does not run
- one RAII object per resource

### [re-safety] [middle] What are the exception safety levels, and how do you reach the strong one?
@short
There are three. Basic means no leaks and the object is still valid. Strong means that on failure it is as if you never called it. The highest never throws. For the strong level, I do everything that can throw on a temporary first, then swap it in with a swap that does not throw. Copy-and-swap is an example.
@detail
The strong level has a price: an extra copy. So not every function should offer it; basic is the minimum.

`vector::push_back` is strong: it allocates the new block and transfers first, and only then drops the old one. That is why it only moves when the move is `noexcept`.
@follow If two operations are each strong, is calling them in a row strong? :: No. If the second fails, the first is already done, so you must undo it or work on a temporary.
@trap Naming the levels without saying how to reach them.
@key
- basic, strong, no-throw
- work on a temporary, then swap
- strong costs an extra copy

### [re-noexcept] [senior] What does noexcept do, and when should you not use it?
@short
It promises that no exception leaves the function; if one does, the program terminates at once. The main benefit is that libraries choose differently: vector only moves when the move is noexcept. I use it for moves, swap and functions that clearly cannot fail. I avoid it when the function may need to report errors later, because removing it changes the interface.
@detail
It also makes the code slightly smaller, because the compiler does not have to generate cleanup paths in the caller.

There is a conditional form: `noexcept(std::is_nothrow_move_constructible_v<T>)`.
@follow Can a noexcept function call one that may throw? :: Yes, the compiler does not forbid it. But if it really throws, the program stops.
@trap Saying the compiler checks it and reports an error.
@key
- a promise; breaking it terminates
- vector picks move or copy
- part of the interface

### [re-choose] [senior] Should a project use exceptions or error codes?
@short
I look at the kind of error. Rare ones handled far from where they happen, like a lost connection or running out of memory, suit exceptions. Common ones handled on the spot, like bad user input, suit optional or expected. Real-time systems, or projects that turn exceptions off, use error codes. Most important is that the whole project is consistent.
@detail
A boundary to remember: exceptions must not pass through C code, operating system callbacks, or out of a `std::thread` function.

`[[nodiscard]]` helps you not forget to check an error code.
@follow Why do many embedded projects disable exceptions? :: The size of the tables, the hard-to-predict time when one is thrown, and the memory allocated for the exception object.
@trap Answering "exceptions are slow, so never" or the opposite, without separating kinds of error.
@key
- rare versus common errors
- expected, optional
- real time
- be consistent, never through C code

## 5. Before you walk into the interview

**Five things to remember**

1. The constructor acquires, the destructor releases: it runs even with exceptions.
2. Throw by value, catch by `const&`, rethrow with `throw;`.
3. If a constructor throws, that object's destructor does not run.
4. Destructors must not throw.
5. The normal path is almost free; throwing takes around microseconds.

**Useful phrases**

| Term | How to use it |
|---|---|
| RAII | RAII ties a resource to an object's lifetime. |
| stack unwinding | Stack unwinding destroys the local objects. |
| exception safety | push_back gives the strong exception safety guarantee. |
| rethrow | Use a bare throw to rethrow the same exception. |
| scope | The file closes when it goes out of scope. |

**Further reading:** [RAII](https://en.cppreference.com/w/cpp/language/raii) · [Exceptions](https://en.cppreference.com/w/cpp/language/exceptions) · [Core Guidelines: Error handling](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-errors)
