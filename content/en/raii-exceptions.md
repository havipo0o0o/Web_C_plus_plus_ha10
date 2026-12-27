# RAII and exceptions
@hook RAII is the most important idea in C++: tie a resource to the lifetime of an object. Thanks to it, code with exceptions leaks nothing and needs no `finally`.

## Overview

Every program borrows things: memory, files, locks, network connections. What is borrowed must be returned. The natural way to write it is "borrow at the top of the function, return at the bottom". But real functions have early `return`s, errors in the middle, and one day somebody adds another way out and forgets the returning line.

C++ gives the job of returning to the **destructor**, because destructors always run by themselves. That is RAII. Then there is error reporting: an **exception** flies straight from the place that found the error to the place that handles it, across many functions in between. The two fit together beautifully: whatever function an exception passes through, everything borrowed there is returned automatically.

```map
RAII :: Acquire in the constructor, release in the destructor.
Exceptions :: Report with throw, handle with catch.
Stack unwinding :: Every function on the way up gets cleaned up.
Exception safety :: What does the data look like after a failure halfway?
noexcept :: A promise not to throw, and who needs that promise.
```

## 1. RAII

### What it is

**RAII** stands for *resource acquisition is initialization*. The name is clumsy, the idea is short: **every resource is held by an object**. The constructor acquires it, the destructor releases it. As long as the object lives you have the resource, and when it dies the resource goes back.

The key is one rule of the language: the destructor of a local variable **always** runs when control leaves the enclosing `{ }`, no matter how: reaching the end, an early `return`, a `break` or an exception.

### How to use it

```cpp run
#include <iostream>

class File {                          // a small model: prints instead of opening
    const char* name;
public:
    explicit File(const char* n) : name(n) { std::cout << "open " << name << "\n"; }
    ~File() { std::cout << "close " << name << "\n"; }
    File(const File&) = delete;       // a file may only be closed once
    File& operator=(const File&) = delete;
};

void work(bool early) {
    File f("data.txt");
    if (early) {
        std::cout << "return early\n";
        return;                       // no need to remember to close
    }
    std::cout << "do the work\n";
}                                     // nor here

int main() {
    work(true);
    work(false);
}
```
```output
open data.txt
return early
close data.txt
open data.txt
do the work
close data.txt
```

The function `work` has two ways out and neither contains a line that closes the file, yet the file is always closed. The cleanup code is written **once** in the class instead of at every exit of every function.

You already use RAII every day:

| Resource | Class that holds it |
|---|---|
| heap memory | `std::vector`, `std::string`, `std::unique_ptr` |
| files | `std::ofstream`, `std::ifstream` |
| locks | `std::lock_guard`, `std::unique_lock` |
| threads | `std::jthread` |

### When to use it

For everything that must be given back. Wrap resources of C libraries (such as `FILE*` or a socket) in a small class, or use `unique_ptr` with a custom deleter.

Languages with a garbage collector need this idea too. A GC only takes care of **memory** and nobody knows when it runs, while files and locks must be released at once. That is why Java has `try-with-resources`, a hand-written form of RAII.

### Common mistakes

**Forgetting to name the object.** `std::lock_guard<std::mutex>{m};` creates a temporary that dies at the end of the line: the lock is released as soon as it was taken. It needs a name: `std::lock_guard<std::mutex> lock(m);`.

**Forgetting to forbid copying.** If a class that holds a resource can be copied, two objects release the same thing. Mark both copy functions `= delete`, or write all five functions: see [Copying and the Rule of Five](#/en/l/copy-rule-of-five).

## 2. Exceptions

### What it is

An **exception** is a way to report errors **separately from the return value**. A function that meets something it cannot handle `throw`s an object that describes the error. The program leaves the normal path and goes back up through the callers to the first `catch` that accepts this kind of error.

Why is that needed? The place that **detects** an error is usually not the place that **knows what to do**. The function that reads a number knows the text is wrong, but only `main` knows whether to ask the user again or to quit. The functions in between need no code to pass the news along.

### How to use it

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>

int parseAge(const std::string& s) {
    int n = std::stoi(s);                 // throws by itself if s is not a number
    if (n < 0) throw std::out_of_range("negative age");
    return n;
}

int main() {
    for (const char* s : {"30", "-5", "abc"}) {
        try {
            int n = parseAge(s);
            std::cout << "age " << n << "\n";
        } catch (const std::out_of_range& e) {      // specific types come first
            std::cout << "out of range: " << e.what() << "\n";
        } catch (const std::exception&) {           // the general type comes last
            std::cout << "not a number\n";
        }
    }
}
```
```output
age 30
out of range: negative age
not a number
```

Go through the loop one round at a time:

- `"30"`: no error, the `catch` blocks are skipped.
- `"-5"`: `throw` stops the function at once, the line that prints `age` does not run, and control jumps to the first `catch` of a matching type.
- `"abc"`: `std::stoi` throws `std::invalid_argument`. That is not an `out_of_range`, but it derives from `std::exception`, so the second `catch` takes it.

The rule for writing: **throw by value, catch by `const&`**.

### Under the hood

GCC and Clang use the "no throw, no cost" model:

- The compiler writes a **table** into the executable: what has to be destroyed at each point of the code and where the `catch` blocks are. The normal path contains no extra checks.
- On `throw`: the error object is allocated separately and the library goes through the table twice, once to find the `catch` and once to clean up. That takes on the order of **microseconds**, thousands of times longer than a `return`.

### When to use it

For errors that are **rare** and handled **far away** from where they happen: a lost connection, a missing configuration file, running out of memory. Do not use exceptions to leave a loop or to report ordinary outcomes such as "not found".

### Common mistakes

**Catching by value.** The error object is copied into a variable of the base type and its derived part is sliced off:

```cpp bad run
#include <iostream>
#include <stdexcept>

int main() {
    try { throw std::runtime_error("disk full"); }
    catch (std::exception e) { std::cout << e.what() << "\n"; }        // sliced

    try { throw std::runtime_error("disk full"); }
    catch (const std::exception& e) { std::cout << e.what() << "\n"; } // intact
}
```
```output
std::exception
disk full
```

**Putting the base class before the derived class.** `catch` blocks are tried from top to bottom and the first match wins. With `const std::exception&` at the top, the blocks below never run.

**Writing `throw e;` to pass the error on.** That creates a new object of the type named in the `catch`, so the real type is lost. A bare `throw;` keeps the original object.

**Swallowing errors.** `catch (...) {}` hides programming mistakes too. Use it only at borders such as `main`, the start of a thread, or a function called by C code, and at least write a log entry.

## 3. Stack unwinding

### What it is

On the way from `throw` up to `catch`, every abandoned function is **cleaned up**: all local variables that were fully created are destroyed, in the reverse order of creation. This is called **stack unwinding**.

This is where RAII and exceptions meet.

```diagram stack-unwinding
1. `main` calls `load`, and `load` calls `parse`.
2. `parse` hits an error and does a `throw`.
3. `parse` has no `catch`: the destructor of `v` runs and the frame is dropped.
4. `load` has no `catch` either: the destructor of `f` runs and the file is closed.
5. `main` catches it. Nothing leaked, although nobody wrote cleanup code in between.
```

### How to use it

```cpp run
#include <iostream>
#include <stdexcept>

struct Guard {
    const char* name;
    explicit Guard(const char* n) : name(n) { std::cout << "open " << n << "\n"; }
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

Note the order: both `close` lines are printed **before** the `caught` line. The body of the `catch` runs only after the cleanup is finished.

### Under the hood

**What is cleaned up when a constructor throws halfway?** Base classes and **members that were fully created** are destroyed in reverse order, and the memory of the object is returned. But the destructor of **the object itself does not run**, because the object was never completed.

**What if no `catch` accepts the error?** The program calls `std::terminate` and stops. In that case there is no guarantee that destructors run.

### Common mistakes

**A constructor that holds raw pointers.** This bug follows from the rule above:

```cpp bad run asan expect=LeakSanitizer
#include <iostream>
#include <stdexcept>

struct Pair {
    int* a;
    int* b;
    explicit Pair(bool fail) : a(new int[1000]), b(nullptr) {
        // ~Pair() does not run: a leaks
        if (fail) throw std::runtime_error("no b");
        b = new int[1000];
    }
    ~Pair() { delete[] a; delete[] b; }
};

int main() {
    for (int i = 0; i < 5; ++i) {
        try { Pair p(true); }
        catch (const std::exception& e) { std::cout << e.what() << "\n"; }
    }
}
```

The fix: turn `a` and `b` into `std::vector<int>`. Then `a` is a **member that was fully created**, so it is destroyed automatically. The general rule: a class should hold at most one raw resource.

**Throwing from a destructor.** Destructors are `noexcept` by default, so letting an exception out stops the program immediately. Even if you allowed it, a destructor that is running because of another error would mean two errors at once, and the program stops as well.

If closing can fail, for example when the last data must be written to disk, offer a separate `close()` function so that users can check for errors. The destructor is only the safety net. That is exactly what `std::ofstream` does: its destructor silently ignores errors.

## 4. Exception safety

### What it is

Not leaking is only half the story. The other half is the question: "if this function fails halfway, what state is the **data** in?". There are three levels of guarantee, plus the case with none at all:

| Level | When an exception happens |
|---|---|
| no-throw | it never does |
| strong | as if the function had never been called, the old data is intact |
| basic | no leaks, the object is still usable, but values may have changed halfway |
| none | leaks or corruption are possible |

The strong level is like a bank transfer: either both sides are done, or nothing happened.

### How to use it

The recipe for the strong level: **do everything that can fail on a temporary copy, then swap it in with an operation that cannot fail**.

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

using Items = std::vector<std::string>;

void addBasic(Items& cart, const Items& more) {
    for (const auto& s : more) {
        if (s.empty()) throw std::invalid_argument("empty name");
        cart.push_back(s);  // if a later one fails, the earlier ones are in
    }
}
void addStrong(Items& cart, const Items& more) {
    Items tmp = cart;                   // 1. work on a temporary copy
    addBasic(tmp, more);                // an error here leaves cart untouched
    cart.swap(tmp);                     // 2. swap it in, which cannot fail
}

int main() {
    Items a, b;
    try { addBasic(a, {"pen", ""}); }  catch (const std::exception&) {}
    try { addStrong(b, {"pen", ""}); } catch (const std::exception&) {}
    std::cout << a.size() << " " << b.size() << "\n";
}
```
```output
1 0
```

`a` is left with one pen: a half-finished order. `b` is still empty, just as before the call.

### When to use it

The basic level is the minimum for every function, and RAII gives it to you almost for free. The strong level is for places where half-finished data does harm, because it costs an extra copy. `std::vector::push_back` offers the strong level.

### Common mistakes

**Combining two strong operations and assuming the pair is strong.** If step two fails, step one has already happened. Do both on the temporary copy, or undo step one yourself.

**Changing the data first and doing the risky part afterwards.** `size = n; data = new int[n];`: if `new` throws, `size` is already wrong while `data` is still the old block. Swap the order.

## 5. noexcept

### What it is

`noexcept` after a function name is a **promise**: "no exception will leave this function". If one does, the program calls `std::terminate` right away and no longer looks for a `catch`.

The compiler does not check the promise. A `noexcept` function that calls something that may throw compiles without complaint.

### How to use it

The biggest benefit is not in your function but in **the code that uses it**. The standard library asks "does this move promise not to throw?" and chooses a different method:

```cpp run
#include <iostream>
#include <vector>

struct NoPromise {
    NoPromise() = default;
    NoPromise(const NoPromise&) { std::cout << "copy "; }
    NoPromise(NoPromise&&)      { std::cout << "move "; }
};
struct Promise {
    Promise() = default;
    Promise(const Promise&)     { std::cout << "copy "; }
    Promise(Promise&&) noexcept { std::cout << "move "; }      // promises
};

template <class T>
void grow() {
    std::vector<T> v(2);
    v.reserve(v.capacity() + 1);        // forces the vector into a new block
    std::cout << "\n";
}

int main() {
    grow<NoPromise>();
    grow<Promise>();
}
```
```output
copy copy 
move move 
```

One missing word, `noexcept`, and the vector **copies** every element.

### Under the hood

Why does the vector choose to copy? Because it promised the strong level: if `push_back` fails, the old data must be intact. If an error happened in the middle of moving, half of the old elements would already have lost their contents, with no way back. With copying the old block is untouched. So the vector only dares to move when moving promises not to fail.

### When to use it

- Move constructors, move assignment, `swap`. Destructors have it by default.
- Small functions that clearly cannot fail, such as one that returns a number.

Do not use it when the function may need to report errors later. Removing `noexcept` is an interface change, because users may already rely on it.

### Common mistakes

**Sprinkling `noexcept` everywhere for speed.** One out-of-memory error inside and the program dies before anyone can `catch` it.

**Forgetting `noexcept` on a hand-written move function.** The program is still correct, only slower, and nobody notices. Move functions generated by the compiler are `noexcept` by themselves if all members' moves are.

## 6. Putting it together

**How should errors be reported?**

| | Exceptions | Error codes | `std::optional`, `std::expected` |
|---|---|---|---|
| Forgetting to check | impossible, the program stops | very easy | harder |
| Without an error | free | one comparison | one comparison |
| With an error | slow, around a microsecond | fast | fast |
| In a constructor | works | does not | needs a factory function |
| Suits | rare errors handled far away | C APIs, real-time code | common errors handled at once |

`std::expected` arrived in C++23. What matters most is that a project picks **one** way and sticks to it. Many embedded projects switch exceptions off, because the tables make the executable larger and the time a throw takes is hard to predict.

**How should cleanup be done?**

| | RAII | `try/finally` (Java, C#) | By hand |
|---|---|---|---|
| Cleanup code is written | once in the class | at every use | at every exit |
| Can it be forgotten | no | yes | very easily |

**An example that uses all five ideas.** A transaction that undoes itself unless it is confirmed:

```cpp run
#include <iostream>
#include <stdexcept>

class Transaction {                          // RAII
    bool done = false;
public:
    Transaction()  { std::cout << "begin\n"; }
    ~Transaction() { if (!done) std::cout << "rollback\n"; }
    void commit() noexcept { done = true; }  // the last step cannot fail
    Transaction(const Transaction&) = delete;
    Transaction& operator=(const Transaction&) = delete;
};

void transfer(int balance, int amount) {
    Transaction t;
    if (amount > balance) throw std::runtime_error("not enough money");
    std::cout << "move " << amount << "\n";
    t.commit();  // getting here means everything worked
}

int main() {
    for (int amount : {30, 500}) {
        try { transfer(100, amount); }
        catch (const std::exception& e) { std::cout << "error: " << e.what() << "\n"; }
    }
}
```
```output
begin
move 30
begin
rollback
error: not enough money
```

The second round: `throw` abandons `transfer` (exception), the destructor of `t` runs (stack unwinding), sees that there was no `commit` and rolls back (RAII), and the balance looks as if nothing had happened (strong level). The function `transfer` contains no line for the error case.

## 7. Interview questions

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

## 8. Before you walk into the interview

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
