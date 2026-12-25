# Copying and the rule of 3/5/0
@hook A class that holds a raw pointer without its own copy functions will double free sooner or later. This is the most common whiteboard task of all: "write a String class".

## 1. Definition and how it works

The compiler can generate 5 special functions:

| Function | When it runs |
|---|---|
| destructor `~T()` | the object's life ends |
| copy constructor `T(const T&)` | a new object is created from an existing one |
| copy assignment `operator=(const T&)` | assigning to an object that **already exists** |
| move constructor `T(T&&)` | a new object is created from one about to go away |
| move assignment `operator=(T&&)` | assigning from an object about to go away |

- **Shallow copy**: copies member by member. For a pointer, that copies only the address. This is what the generated version does.
- **Deep copy**: allocates new memory and copies the contents.

```diagram copy-depth
1. `a` holds a pointer to a block on the heap.
2. The generated copy: `b.p` copies the address. Both objects think they own the block.
3. `a` is destroyed and releases the block. `b` holds a dead address, and releases it again when it is destroyed.
4. A deep copy: each object has its own block and is destroyed independently.
```

### The three rules

- **Rule of 3**: if you need to write a destructor, copy constructor or copy assignment, you usually need **all three**.
- **Rule of 5**: add the two move functions.
- **Rule of 0**: best of all, write none. Let the members manage themselves (`std::string`, `std::vector`, `std::unique_ptr`).

```cpp run
#include <cstring>
#include <iostream>
#include <utility>

class Str {
    char* p_;
public:
    Str(const char* s) : p_(new char[std::strlen(s) + 1]) { std::strcpy(p_, s); }
    ~Str() { delete[] p_; }

    Str(const Str& o) : Str(o.p_) { std::cout << "copy "; }
    Str(Str&& o) noexcept : p_(std::exchange(o.p_, nullptr)) { std::cout << "move "; }
    Str& operator=(Str o) noexcept {            // by value
        std::swap(p_, o.p_);                    // swap, o cleans up the old part
        return *this;
    }
    const char* c_str() const { return p_; }
};

int main() {
    Str a("one"), b("two");
    b = a;                          // copies into the parameter, then swaps
    b = std::move(a);               // moves into the parameter, then swaps
    std::cout << b.c_str() << "\n";
}
```
```output
copy move one
```

This is **copy-and-swap**: one assignment operator handles both copy and move, self-assignment still works, and if allocation fails the old object is untouched.

### Under the hood: when the compiler does not generate moves

| You declare | Copy | Move |
|---|---|---|
| nothing | yes | yes |
| a destructor | yes (deprecated) | **no** |
| any copy function | you wrote one, the other is still generated | **no** |
| any move function | **deleted** | you wrote it |

"No" means `std::move(x)` still compiles but quietly becomes a **copy**.

## 2. Usage and pitfalls

In order of preference:

1. The rule of 0.
2. Things that should not be copied (locks, sockets, files): `T(const T&) = delete;`.
3. Only then, write all 5 yourself.

### Mistake 1: forgetting the copy functions

```cpp bad run asan expect=AddressSanitizer
#include <iostream>

struct Buffer {
    int* data = new int[10]();
    ~Buffer() { delete[] data; }
};                                  // no copy functions

int main() {
    Buffer a;
    Buffer b = a;                   // the same pointer
    std::cout << b.data[0] << "\n";
}
```

### Mistake 2: self-assignment

```cpp
Str& operator=(const Str& o) {
    delete[] p_;                                // if &o == this, the source is gone
    p_ = new char[std::strlen(o.p_) + 1];       // reads freed memory
    ...
```

Self-assignment really happens: `v[i] = v[j]` with `i == j`. Check `if (this != &o)`, or use copy-and-swap. The check alone is not enough: if `new` throws after the `delete[]`, the object is already broken.

### Mistake 3: an empty destructor that kills the move

Either `~Widget() {}` or `virtual ~Widget() = default;` in the class makes the generated moves disappear, so a growing `vector` has to copy. If you need a destructor, declare the other four `= default` as well.

### Mistake 4: forgetting the base class or a member

If you write a copy constructor, you are responsible for **every** member and for calling `Base(o)`. A member added later is easy to miss.

## 3. Comparison

| | Copy constructor | Copy assignment |
|---|---|---|
| Target object | does not exist yet | exists, with old resources to clean up |
| `T b = a;` | yes | no |
| `b = a;` | no | yes |
| Self-assignment | cannot happen | must work |

| | Shallow copy | Deep copy | Sharing (`shared_ptr`) |
|---|---|---|---|
| Cost | cheap | allocate + copy | increment a counter |
| Changing one side | the other changes too | independent | the other changes too |
| Safe to destroy | no | yes | yes |

## 4. Interview questions

### [cr-shallow-deep] [fresher] What is the difference between a shallow copy and a deep copy?
@short
A shallow copy copies member by member, so with a pointer both objects refer to the same memory. A deep copy allocates new memory and copies the contents, so the objects are independent. The compiler's default copy is shallow, so a class that holds a raw pointer and deletes it ends up with a double free.
@detail
For members such as `std::string` or `std::vector`, the default version calls their copy functions, so the result is still a deep copy.
@follow Is a shallow copy ever right? :: Yes, when the pointer only observes and does not own. string_view is an example.
@trap Saying the default copy "copies byte by byte". It copies each member using that member's own copy function.
@key
- copies the address or the contents
- the default copies member by member
- leads to a double free

### [cr-ctor-assign] [fresher] What is the difference between the copy constructor and copy assignment?
@short
The copy constructor creates a new object from an existing one. Copy assignment assigns to an object that already exists, so it has to clean up the old resources and work for self-assignment. T b = a calls the copy constructor despite the equals sign, while b = a on its own line calls the assignment.
@detail
Passing and returning by value also use constructors, not assignment.
@follow Why must the copy constructor's parameter be a reference? :: Because passing by value would need to copy the argument, which calls the copy constructor again, forever. The compiler does not allow it.
@trap Saying `T b = a;` is an assignment.
@key
- create new versus assign to existing
- assignment cleans up, self-assignment
- T b = a is a constructor

### [cr-rule3] [junior] What are the rule of 3, the rule of 5 and the rule of 0?
@short
Rule of 3: if you must write a destructor, copy constructor or copy assignment, you almost certainly need all three, because the class manages a resource. The rule of 5 adds the two move functions. The rule of 0 is the best one: use members that manage themselves, like string, vector and unique_ptr, and write none.
@detail
A class should do one job: either manage a resource (write all 5) or do business logic (write 0).
@follow What about a class with virtual functions? :: The base needs a virtual destructor, and declaring it removes the generated moves. So default all five, or delete the copies to prevent slicing.
@trap Naming the five functions without saying why they belong together.
@key
- managing a resource needs them all
- plus the two moves
- the rule of 0 is the default

### [cr-delete] [junior] How do you make a class non-copyable, and when do you need to?
@short
Declare the copy constructor and copy assignment as deleted. You need it when copying makes no sense: a mutex, a network connection, an open file, or a class that stands for something unique. If you still want to transfer ownership, allow moves. A class with a unique_ptr member is non-copyable automatically.
@detail
Before C++11 people declared the two functions `private` without defining them, and the error appeared only at link time. `= delete` gives a clear compile-time error.
@follow If you delete the copies, are moves still generated? :: No. Declaring a copy function, even as deleted, removes the generated moves. Write T(T&&) = default if you want them.
@trap Saying a `private` copy constructor is the modern way.
@key
- = delete
- mutex, file, socket
- allow moves if needed

### [cr-self-assign] [middle] What matters when you write a safe copy assignment?
@short
Three things: it works for self-assignment, it does not lose the old data if allocation fails, and it returns a reference to the object. The shortest way is copy-and-swap: take the parameter by value, swap contents with it, and let its destructor clean up. Otherwise, I allocate the new memory first and only then delete the old.
@detail
The downside of copy-and-swap: it always reallocates, even when the old memory is big enough. The real `std::vector` reuses its memory to be faster and accepts a weaker guarantee.
@follow What must the swap be like? :: It must not throw and should only exchange pointers. Calling std::swap on the whole object inside operator= recurses forever.
@trap Adding `if (this != &o)` and considering it done.
@key
- self-assignment
- exception safety
- copy-and-swap
- returns *this

### [cr-lost-move] [middle] How can adding a destructor make a program slower?
@short
Because declaring a destructor stops the compiler from generating the two move functions. std::move still compiles but falls back to copying. When a vector grows, every element is copied instead of moved. The fix is to remove the unnecessary destructor, or explicitly default all five functions.
@detail
Check it with `static_assert(std::is_nothrow_move_constructible_v<T>);`. Note that `is_move_constructible` is true even when the class can only be copied, so it is the `nothrow` part that catches most cases.
@follow Why do move functions need noexcept? :: So that vector dares to move when it reallocates. If a move could throw halfway, vector copies instead to keep the old data intact.
@trap Saying an empty destructor is harmless.
@key
- a destructor blocks generated moves
- silently falls back to copy
- default all five
- noexcept

### [cr-cow] [senior] What is copy-on-write, and why did std::string drop it?
@short
Copies share the data and only really copy when one side wants to modify it. Copying is cheap, but the counter must be atomic, which costs with many threads, and just calling the non-const operator[] forces a separation. C++11 set rules on references and iterators that this approach cannot satisfy, so libraries moved to small string optimization.
@detail
The idea still works well elsewhere: Linux `fork` uses copy-on-write per memory page. In your own code you can do it with `shared_ptr<const Data>`.
@follow What is the biggest benefit of shared immutable data? :: Many threads can read it at once without locks, and a copy is just one counter increment.
@trap Saying today's std::string still uses copy-on-write.
@key
- shared until modified
- the atomic counter is costly
- not allowed for string since C++11
- fork, shared_ptr<const T>

### [cr-poly-copy] [senior] How do you copy a polymorphic object through a base pointer?
@short
A constructor cannot be virtual, so I add a virtual clone function that returns a unique_ptr to the base, and each derived class copies itself. I also make the base's copy protected or deleted, so nobody slices off the derived part by accident. If the set of types is fixed, a variant is simpler because it is copyable already.
@detail
`std::unique_ptr<Shape> clone() const override { return std::make_unique<Circle>(*this); }`

The downside: every derived class has to remember to write it. CRTP lets you write it once.
@follow Why not leave the base's copy public? :: Because Shape s = *ptr compiles and slices off the derived part, a bug that is very hard to see.
@trap Trying `dynamic_cast` for each type and then copying.
@key
- virtual clone
- protected or deleted copy prevents slicing
- variant when the types are fixed

## 5. Before you walk into the interview

**Five things to remember**

1. The default copy goes member by member; for a pointer it copies only the address.
2. `T b = a;` is a constructor, `b = a;` is an assignment.
3. Rule of 0 first, rule of 5 when you manage a resource yourself.
4. Declaring a destructor removes the generated moves.
5. Practice writing a `String` class by hand until you can finish in 15 minutes.

**Useful phrases**

| Term | How to use it |
|---|---|
| shallow copy | A shallow copy leads to a double free here. |
| deep copy | A deep copy allocates its own memory. |
| copy assignment | Copy assignment must handle self-assignment. |
| rule of zero | I follow the rule of zero whenever I can. |
| resource | This class owns a resource, so it needs all five. |

**Further reading:** [Rule of three/five/zero](https://en.cppreference.com/w/cpp/language/rule_of_three) · [Core Guidelines: C.20](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#Rc-zero) · [Copy assignment](https://en.cppreference.com/w/cpp/language/copy_assignment)
