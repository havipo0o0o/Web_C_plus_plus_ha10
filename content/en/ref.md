# Quick reference
@hook Summary tables collected from every lesson. Use them to refresh your memory before an interview, not instead of the lessons.

## Which container to choose
Start with `std::vector`. Change only when you have a concrete reason.

| You need | Use | Why |
|---|---|---|
| A sequence, growing at the end, mostly iterated | `vector` | Elements are contiguous, so the cache works well |
| A fixed size known at compile time | `array` | No heap allocation |
| Adding and removing at both ends | `deque` | O(1) at both ends |
| Lookup by key, order does not matter | `unordered_map`, `unordered_set` | O(1) on average |
| Lookup by key, in order or by range | `map`, `set` | O(log n), always sorted, has `lower_bound` |
| Few elements, rarely changed, often looked up | a sorted `vector`, or `flat_map` (C++23) | Binary search over contiguous memory |
| Repeatedly taking the largest element | `priority_queue` | `top` is O(1), `push` and `pop` are O(log n) |
| Iterators that never break, or moving nodes between lists | `list` | `splice` copies nothing |
| Only looking at someone else's data | `string_view`, `span` | Non-owning: a pointer and a length |

## Container complexity
| Container | Access `[i]` | Find | Insert, erase at the front | Insert, erase in the middle | Insert, erase at the back |
|---|---|---|---|---|---|
| `vector` | O(1) | O(n) | O(n) | O(n) | O(1) amortised |
| `deque` | O(1) | O(n) | O(1) | O(n) | O(1) |
| `list` | none | O(n) | O(1) | O(1) once you have the iterator | O(1) |
| `forward_list` | none | O(n) | O(1) | O(1) after an iterator you have | none |
| `map`, `set` | none | O(log n) | insert O(log n) | erase by key O(log n) | erase by iterator O(1) amortised |
| `unordered_map`, `unordered_set` | none | O(1), worst case O(n) | insert O(1), worst case O(n) | erase O(1), worst case O(n) | no order |

`map[key]` and `unordered_map[key]` look a key up, and **insert an element** if the key is missing.

## When iterators break
| Container | After inserting | After erasing |
|---|---|---|
| `vector` | If it reallocates: all of them. If not: from the insertion point on, including `end()` | From the erased position on |
| `string` | Any function that modifies the string may break them | Same as on the left |
| `deque` | At either end: all iterators break, references stay valid. In the middle: everything breaks | At either end: only the erased element (plus `end()` when erasing at the back). In the middle: everything |
| `list`, `map`, `set` | None | Only the erased element |
| `unordered_*` | On rehash all iterators break, while pointers and references to elements stay valid | Only the erased element |

The pattern for erasing inside a loop, correct for every container that has `erase`:

```cpp
for (auto it = c.begin(); it != c.end(); ) {
    if (should_remove(*it)) it = c.erase(it);
    else ++it;
}
```

## Everyday algorithms
| Task | Function | Complexity | Remember |
|---|---|---|---|
| Sort | `sort` | O(n log n) | Does not keep the order of equal elements |
| Sort, keeping that order | `stable_sort` | O(n log n) | Needs extra memory, slower without it |
| The k smallest, in order | `partial_sort` | O(n log k) | The rest is in no particular order |
| The element that ranks k-th | `nth_element` | O(n) on average | Nothing on the left is larger, nothing on the right is smaller |
| Find in a sorted range | `lower_bound`, `upper_bound` | O(log n) | `lower_bound`: first element `>= x`. `upper_bound`: first element `> x` |
| Find in any range | `find`, `find_if`, `count_if` | O(n) | For `map` and `set` call `m.find(x)` instead |
| Erase by condition | `std::erase_if(c, f)` (C++20) | O(n) | Before C++20: `c.erase(remove_if(...), c.end())` |
| Remove duplicates | `sort`, then `unique`, then `erase` | O(n log n) | `unique` only drops duplicates that are next to each other |
| Sum | `accumulate(b, e, 0LL)` | O(n) | The type of the initial value decides the type of the sum |
| Minimum, maximum | `min_element`, `max_element` | O(n) | They return an iterator, `end` for an empty range |

A comparison function for `sort` must return `false` for equal elements. Writing `<=` is UB.

## Passing arguments and returning
| The function needs to | Write | Why |
|---|---|---|
| Read a small value: a number, a pointer, `string_view`, `span` | `f(T x)` | Cheap copy, travels in a register |
| Read a large object | `f(const T& x)` | No copy |
| Modify the caller's object | `f(T& x)` | The caller sees the change |
| Accept that there may be no object | `f(T* x)` | It can receive `nullptr` |
| Keep a copy for itself | `f(T x)`, then `m = std::move(x)` | The caller chooses copy or move |
| Take ownership | `f(std::unique_ptr<T> p)` | The signature says so |
| Share ownership | `f(std::shared_ptr<T> p)` | The count goes up by one |
| Pass the argument on unchanged | `template <class T> f(T&& x)`, then `std::forward<T>(x)` | Keeps lvalues lvalues and rvalues rvalues |
| Return a result | `return x;` | The compiler removes the copy or moves. Do not write `return std::move(x)` |

## Special members the compiler writes
| You declare | Copy | Move | Destructor |
|---|---|---|---|
| Nothing | yes | yes | yes |
| A destructor | yes, but the standard advises against relying on it | **none**, it becomes a copy | yours |
| One of the two copy functions | the other copy function still exists | **none**, it becomes a copy | yes |
| One of the two move functions | **deleted** | the other move function does not exist | yes |
| Any constructor | yes | yes | yes, but the default constructor is gone |

- **Rule of zero:** let members (`vector`, `string`, `unique_ptr`) do the work and write none of them.
- **Rule of five:** once you must write one, review all five.
- Move functions should be `noexcept`, otherwise `vector` copies when it reallocates.

## Smart pointers
| | `unique_ptr` | `shared_ptr` | `weak_ptr` |
|---|---|---|---|
| Ownership | One owner | Many owners, counted | None |
| Usual size (64-bit) | 8 bytes | 16 bytes | 16 bytes |
| Copy | No, move only | Yes, raises an atomic count | Yes |
| How to create | `make_unique<T>(...)` | `make_shared<T>(...)`, a single allocation | From a `shared_ptr` |
| Reaching the object | `*p`, `p->` | `*p`, `p->` | `lock()`, then check |
| Several threads | Not safe by itself | The count is safe. The object, and the `shared_ptr` variable itself, are not | Same as `shared_ptr` |
| Use it for | The default | Ownership that is really shared | Caches, observers, breaking cycles |

## The casts
| Cast | Used for | Checked at run time | Watch out |
|---|---|---|---|
| `static_cast` | Number to number, up to a base, down to a derived class when you are sure, `void*` back to its type | No | A wrong downcast is UB |
| `dynamic_cast` | Down to a derived class when you are not sure | Yes | A wrong pointer gives `nullptr`, a wrong reference throws `std::bad_cast`. The base needs a virtual function |
| `const_cast` | Removing or adding `const` | No | Writing to an object that was declared `const` is UB |
| `reinterpret_cast` | Treating an address as another type | No | Reading through an unrelated type is UB, except `char`, `unsigned char`, `std::byte` |
| `std::bit_cast` (C++20) | Reading the same bits as another type | At compile time: same size | The right way to see the bits of a `float` |
| `(T)x` | Tries the casts above in turn | No | Avoid it: hard to search for, silently drops `const` |

## Sizes of the basic types
| Type | The standard guarantees | Linux 64-bit | Windows 64-bit |
|---|---|---|---|
| `char` | exactly 1 byte, at least 8 bits | 1 | 1 |
| `short` | at least 16 bits | 2 | 2 |
| `int` | at least 16 bits | 4 | 4 |
| `long` | at least 32 bits | **8** | **4** |
| `long long` | at least 64 bits | 8 | 8 |
| `float`, `double` | not specified | 4 and 8 | 4 and 8 |
| pointers, `size_t` | `size_t` at least 16 bits | 8 | 8 |
| `wchar_t` | not specified | 4 | 2 |

When the exact number of bits matters, use `int32_t` or `uint64_t` from `<cstdint>`. Whether `char` is signed depends on the platform.

## Common undefined behaviour
- Reading an uninitialised local variable.
- Going outside an array, even just reading one element past the end.
- Using a destroyed object, freeing twice, mixing `new[]` with `delete` or `free`.
- Following a `nullptr`.
- Signed integer overflow. Shifting by a negative amount or by at least the width of the type. Integer division by 0.
- Two threads using one ordinary variable, at least one of them writing, with no synchronisation.
- Reading an object through a pointer of an unrelated type (strict aliasing).
- Modifying an object declared `const`.
- Deleting a derived object through a base pointer when the base has no virtual destructor.
- Reaching the end of a function that must return a value.
- Using a broken iterator. Comparing with `<=` in `sort`.
- Modifying a variable twice in one unsequenced expression, such as `i++ + i++`.
- Wrong `printf` types, such as `%d` for a `size_t`.

## Synchronising threads
| You need to | Use |
|---|---|
| Protect shared data | `std::mutex` with `std::lock_guard` |
| Lock two mutexes without a deadlock | `std::scoped_lock lock(a, b);` |
| Read often, write rarely | `std::shared_mutex`: `shared_lock` to read, `unique_lock` to write |
| Wait until a condition holds | `std::condition_variable` with `cv.wait(lock, condition)` |
| Keep one counter or one flag | `std::atomic` |
| Limit how many threads get in | `std::counting_semaphore` (C++20) |
| Wait until N jobs are done | `std::latch` (C++20) |
| Make threads meet after every round | `std::barrier` (C++20) |
| Get a result or an exception from another thread | `std::future`, through `std::async`, `std::packaged_task`, `std::promise` |
| Initialise exactly once | A local `static` variable, or `std::call_once` |
| Give each thread its own copy | `thread_local` |
| Join automatically at the end of the scope | `std::jthread` (C++20) |

## Memory order
| Order | Guarantees | Use it for |
|---|---|---|
| `relaxed` | Only that variable is atomic, nothing is ordered relative to other variables | Statistics counters |
| `release` (on a store) | Reads and writes before it are not moved after it | Writing data, then raising a flag |
| `acquire` (on a load) | Reads and writes after it are not moved before it | Seeing the flag, then reading the data |
| `acq_rel` | Both, for read-modify-write operations | Dropping a reference count |
| `seq_cst` (the default) | Adds one global order that every thread agrees on | Whenever you are not sure |

## C++ version by version
| Version | Most worth remembering |
|---|---|
| C++11 | `auto`, lambdas, move, `unique_ptr` and `shared_ptr`, `nullptr`, `constexpr`, range-based `for`, `enum class`, `override`, `= default` and `= delete`, `thread`, `mutex`, `atomic`, `unordered_map`, variadic templates |
| C++14 | `make_unique`, lambdas taking `auto`, init captures `[p = std::move(x)]`, loops in `constexpr`, `1'000'000` |
| C++17 | Structured bindings `auto [a, b]`, `if constexpr`, `if (init; condition)`, `optional`, `variant`, `any`, `string_view`, `filesystem`, guaranteed copy elision for prvalues, `inline` variables, fold expressions, class template argument deduction, `scoped_lock`, `[[nodiscard]]` |
| C++20 | Concepts, ranges, coroutines, modules, `<=>`, `span`, `format`, `jthread`, `latch`, `barrier`, semaphores, `consteval`, `constinit`, `bit_cast`, designated initialisers `{.x = 1}`, `erase_if`, `map.contains` |
| C++23 | `expected`, `print`, `mdspan`, `flat_map`, `generator`, an explicit `this` parameter (deducing this), `ranges::to`, `stacktrace`, `move_only_function`, `if consteval` |

## Compiler flags
| GCC and Clang flag | Effect |
|---|---|
| `-std=c++20` | Chooses the standard |
| `-Wall -Wextra -Wpedantic` | Turns warnings on. Always use them |
| `-Werror` | Treats warnings as errors, common on CI |
| `-O0`, `-O2`, `-O3`, `-Os` | No optimisation, optimised, more aggressive, smaller files first |
| `-g` | Adds debug information, does not slow the code down |
| `-DNDEBUG` | Disables `assert` |
| `-fsanitize=address` | Catches out-of-bounds access, use after free, leaks. About 2 times slower |
| `-fsanitize=undefined` | Catches many kinds of UB: overflow, null, bad shifts |
| `-fsanitize=thread` | Catches data races. Cannot be combined with `address` |
| `-fno-omit-frame-pointer` | Complete stack traces while profiling |
| `-flto` | Optimises across files |
| `-march=native` | Uses every instruction of this CPU. The program may not run on another machine |
| `-fPIC` | Code that runs at any address, needed for shared libraries |

## Debugging commands on Linux
| Command | Used to |
|---|---|
| `gdb ./app`, `gdb -p PID`, `gdb ./app core` | Start a program, attach to a running process, open a core dump |
| `break file.cpp:42`, `break f if n == 0` | Set a breakpoint, or a conditional one |
| `run`, `next`, `step`, `finish`, `continue` | Run, next line, into the function, out of it, carry on |
| `bt`, `frame 2`, `info locals` | Show the call stack, pick a frame, show local variables |
| `print *p`, `print a[0]@10`, `x/16xb p` | Print an object, print 10 elements, show 16 bytes in hex |
| `watch x` | Stop when `x` changes |
| `thread apply all bt` | The stack of every thread, when you suspect a deadlock |
| `valgrind --leak-check=full ./app` | Find leaks and bad reads without recompiling |
| `perf stat ./app`, `perf record -g ./app` then `perf report` | Count cache misses and wrong branch guesses, find the expensive functions |
| `strace -f ./app` | Show every system call |
| `nm -C lib.a`, `ldd ./app`, `objdump -dC app` | Show symbols, required libraries, assembly |

## Latencies worth knowing
Rough numbers for current machines. Remember the gaps between the rows, not the exact values.

| Operation | About |
|---|---|
| Read from the L1 cache | 1 ns |
| Read from the L2 cache | 4 ns |
| Wrong branch guess | 5 ns |
| Read from the L3 cache | 10 to 20 ns |
| Lock and unlock a mutex nobody else wants | 20 ns |
| Read from RAM | 100 ns |
| A simple system call | a few hundred ns |
| Context switch | a few µs |
| Random read from an SSD | 100 µs |
| Round trip inside one data centre | 0.5 ms |
| Random read from a spinning disk | 10 ms |

## Guess the complexity from the input size
A program does roughly 100 million simple steps per second. The `n` in the problem tells you what kind of algorithm is needed.

| Largest n | Fast enough | Hint |
|---|---|---|
| 10 | O(n!) | Try every permutation |
| 20 | O(2^n) | Try every subset, backtracking |
| 500 | O(n³) | Dynamic programming over three indices |
| 5,000 | O(n²) | Two nested loops, dynamic programming over two indices |
| 1,000,000 | O(n log n) | Sorting, heaps, binary search |
| 100,000,000 | O(n) | Two pointers, hash tables, prefix sums |
| Larger | O(log n), O(1) | Binary search on the answer, a formula |

## Seven steps for coding in front of an interviewer
1. **Restate the problem** in your own words. Ask: can the input be empty, negative, or contain duplicates? How large is it? May I modify it?
2. **Make up a small example** and work out the result by hand.
3. **Say the simplest approach** and its complexity, even if it is slow.
4. **Improve it:** what is being computed again and again? Would sorting, a hash table or two pointers help? Explain the idea before you write.
5. **Write the code** with clear names, and say what you are doing as you go.
6. **Trace it by hand** with the example from step 2, then with an empty input, one element, and the largest values.
7. **Wrap up:** time, memory, and what you would change if the data were a thousand times larger.

## English phrases for the interview
| Situation | What to say |
|---|---|
| You did not hear it | *Sorry, could you repeat the question?* |
| Checking that you understood | *Let me make sure I understand. You want the first index of the target, right?* |
| Asking about assumptions | *Can I assume the input fits in memory?* |
| Buying a few seconds | *Let me think about that for a moment.* |
| Starting simple | *The simplest approach is two nested loops, which is O(n squared). We can do better with a hash map.* |
| Talking about trade-offs | *It depends on the use case. If reads dominate, I would pick a sorted vector.* |
| You are not certain | *I am not sure about the exact rule, but my understanding is that it is undefined behaviour.* |
| You never used it | *I have not used it in production, but I know what problem it solves.* |
| Correcting yourself | *Actually, let me correct that.* |
| Closing an answer | *To sum up, unique_ptr by default, shared_ptr only when ownership is really shared.* |
| Your question at the end | *What does a typical day look like for this team?* |
