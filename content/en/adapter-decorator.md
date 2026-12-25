# Adapter, Decorator, Proxy, Facade, Composite
@hook In code these five look almost the same: one class wraps another. They differ in purpose. "How does Decorator differ from Proxy?" is asked precisely to see whether you understand the purpose or only remember the diagram.

## 1. Definition and how it works

| Pattern | Why it wraps | Interface after wrapping |
|---|---|---|
| **Adapter** | to use something whose interface does not fit | **changed** to the one you need |
| **Decorator** | to add behaviour, in as many layers as you like | the same |
| **Proxy** | to control access: lazy creation, counting, permissions | the same |
| **Facade** | to hide a system of many classes behind a few simple functions | new and smaller |
| **Composite** | to treat one object and a group of objects alike | the same, with a list inside |

```diagram decorator-stack
1. A `FileWriter` writes straight to disk. The caller only knows the `Writer` interface.
2. Wrap it in `Buffered`: still a `Writer`, holding a `unique_ptr<Writer>` inside.
3. Wrap that in `Encrypted`. Each layer is a separate object on the heap.
4. A call travels from the outside in. Changing the order changes the behaviour.
```

### Decorator: three layers instead of eight classes

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Writer {
    virtual ~Writer() = default;
    virtual void write(const std::string& s) = 0;
};
struct Screen : Writer {
    void write(const std::string& s) override { std::cout << s << "\n"; }
};
class Upper : public Writer {
public:
    explicit Upper(std::unique_ptr<Writer> w) : inner_(std::move(w)) {}
    void write(const std::string& s) override {
        std::string t = s;
        for (char& c : t) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32);
        inner_->write(t);
    }
private:
    std::unique_ptr<Writer> inner_;               // owns the inner layer
};
class Tagged : public Writer {
public:
    Tagged(std::unique_ptr<Writer> w, std::string tag) : inner_(std::move(w)), tag_(std::move(tag)) {}
    void write(const std::string& s) override { inner_->write(tag_ + s); }
private:
    std::unique_ptr<Writer> inner_;
    std::string tag_;
};

int main() {
    auto a = std::make_unique<Tagged>(std::make_unique<Upper>(std::make_unique<Screen>()), "log: ");
    a->write("hi");                               // tag first, then upper-case
    auto b = std::make_unique<Upper>(std::make_unique<Tagged>(std::make_unique<Screen>(), "log: "));
    b->write("hi");                               // upper-case first, then tag
}
```
```output
LOG: HI
log: HI
```

With n optional features, inheritance needs up to 2ⁿ classes, while Decorator needs n.

### Adapter: wrapping a C library

```cpp run
#include <cstdio>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>

class TempFile {                                  // turns a C API into a C++ one
public:
    TempFile() : f_(std::tmpfile()) { if (!f_) throw std::runtime_error("tmpfile"); }
    void write(const std::string& s) { std::fputs(s.c_str(), f_.get()); }
    std::string readAll() {
        std::rewind(f_.get());
        std::string out;
        for (int c; (c = std::fgetc(f_.get())) != EOF;) out += static_cast<char>(c);
        return out;
    }
private:
    struct Close { void operator()(std::FILE* f) const { std::fclose(f); } };
    std::unique_ptr<std::FILE, Close> f_;         // closes itself; error codes become exceptions
};

int main() {
    TempFile f;
    f.write("abc");
    f.write("123");
    std::cout << f.readAll() << "\n";
}
```
```output
abc123
```

A good adapter does more than rename functions. It also converts **error reporting** and **ownership** to the style of your code.

### Under the hood: what each layer costs

- A separate heap object, usually 16 to 48 bytes, plus the allocator's own bookkeeping.
- One virtual call and one pointer to follow. Three layers mean three of each, and each may be a cache miss.
- For I/O this does not matter. For a function called millions of times per second, consider wrapping with templates: `Upper<Tagged<Screen>>` has no virtual calls, but it is fixed at compile time.

### Proxies in the standard library

`shared_ptr` is a *smart reference*: it counts users as it is copied. `std::vector<bool>::reference` is a proxy for a single bit, so `auto x = v[0];` does not give you a `bool`. `std::osyncstream` wraps a stream so that output from several threads does not interleave.

## 2. Usage and pitfalls

- A wrapper holds the inner object with a `unique_ptr` if it owns it, or a reference if it only borrows it.
- Put adapters at the **edge** of the system: the external library appears in one file, and replacing it changes only that file.
- A facade does not forbid using what is inside. It offers a short path for common tasks.

### Mistake 1: a decorator that does not forward

The interface gains a `flush()` with an empty default body and the wrappers do not override it. Calling `flush()` on the outside never reaches the inside: data is lost silently. Make interface functions pure virtual so the compiler catches this.

### Mistake 2: a lazy proxy that is not thread-safe

```cpp bad
const Image& get() const {
    if (!img_) img_ = std::make_unique<Image>(path_);   // two threads enter: a data race
    return *img_;
}
```

A `const` function makes users believe it is safe to call from several threads. Use `std::call_once` or a mutex.

### Mistake 3: comparing or casting through a wrapper

`dynamic_cast<FileWriter*>(w)` returns `nullptr` once `w` is wrapped. Code that needs the concrete class should not sit behind a decorator.

### Mistake 4: a Composite tree that is too deep

Destroying nested `unique_ptr`s is recursive. A tree hundreds of thousands of levels deep overflows the stack when destroyed. If children point back to their parent, that pointer must be raw or a `weak_ptr`.

## 3. Comparison

| | Adapter | Decorator | Proxy | Facade |
|---|---|---|---|---|
| Interface | changed | kept | kept | new and simpler |
| Objects inside | one | one | one | many |
| Stacked in layers | rarely | often | rarely | no |
| Who picks the inner object | the caller | the caller | usually the proxy | the facade |
| The question it answers | can I use it? | what else should it do? | may I enter, and when? | how do I make it easy? |

| | Run-time decorator | Template wrapper |
|---|---|---|
| Changing the combination | at run time | at compile time |
| Cost | heap and a virtual call per layer | usually none |
| Type | a single `Writer` | one type per combination |

## 4. Interview questions

### [ad-adapter] [fresher] What is Adapter? Give a practical example.
@short
An adapter wraps a class whose interface does not fit, so it can be used where I need it. For example my code expects a Logger interface, while an external library has a C function that takes a numeric level. I write a class that implements Logger and calls the library inside. If we change the library, only this class changes.
@detail
In the STL, `std::stack` and `std::queue` are *container adapters*: they wrap a `deque` and expose only `push`, `pop` and `top`.
@follow How do object adapters and class adapters differ? :: An object adapter holds the old object as a member. A class adapter inherits from it privately. The first is more flexible and more common.
@trap Mixing it up with Facade: Adapter changes an existing interface, Facade creates a simple one for many classes.
@key
- the interface does not fit
- wraps and forwards
- isolates external libraries
- std::stack

### [ad-facade] [fresher] When do you use Facade?
@short
When a common task needs several classes called in the right order, such as opening a video file, choosing a codec and attaching the audio. I put that in one class with a few simple functions. Callers depend only on that class, so the inside can change without affecting them.
@detail
A facade also cuts build time: users include one small header. Combined with Pimpl, that header reveals nothing about the inside.
@follow What is the risk of a facade? :: It slowly grows into a class that does everything. Once it has dozens of functions, split it by task.
@trap Treating the facade as the home of all business logic.
@key
- groups several steps
- a simple interface
- fewer dependencies
- watch it grow

### [ad-decorator] [junior] How does Decorator differ from inheritance?
@short
Inheritance adds behaviour at compile time and for the whole class. A decorator wraps individual objects at run time, in any number of layers and any order. With three optional features, inheritance needs up to eight classes and Decorator needs three. In C++ each layer holds a unique_ptr to the inner one and implements the same interface.
@detail
Order matters: compressing before encrypting gives a small file, while encrypted data barely compresses at all.
@follow What are the drawbacks of Decorator? :: Many small heap objects, one more virtual call per layer, and debugging through several layers. You also cannot cast back to the original class.
@trap Forgetting that the wrapper must implement the same interface as what it wraps.
@key
- wraps at run time
- same interface
- n classes instead of 2ⁿ
- the order of layers

### [ad-vs-proxy] [junior] Decorator and Proxy have similar code. What is the difference?
@short
The purpose. A decorator adds behaviour the caller wants, and usually the caller does the wrapping, possibly in several layers. A proxy controls access to the real object: lazy creation, caching, permission checks, or a call over the network. The caller often does not know it holds a proxy, and the proxy usually manages the lifetime of the real object.
@detail
Four common kinds: *virtual* (lazy creation), *protection* (permission checks), *remote* (over the network, like a gRPC stub), and *smart reference* (`shared_ptr`).
@follow Which one is a layer that caches results? :: Usually called a proxy, because it decides whether the real object is called at all. The border is not strict, so stating the purpose matters more than the name.
@trap Answering "they are the same" and stopping there.
@key
- different purpose
- adds behaviour, controls access
- who creates the inner object
- kinds of proxy

### [ad-lazy-proxy] [middle] Write a proxy that creates a heavy object on demand. What needs care?
@short
The proxy keeps the construction parameters and an empty unique_ptr. The first call builds the object and later calls reuse it. Three things need care: with several threads use call_once or a mutex; in a const function the member must be mutable; and if construction fails, the error appears at the first call instead of at startup.
@detail
With `std::call_once` and a `std::once_flag`: if the function throws, the flag stays unset and the next call tries again.

A `once_flag` can be neither copied nor moved, and so neither can a class that contains one.
@follow When should you not create lazily? :: When you want errors at startup, or when the first call sits in a latency-sensitive place such as a real-time loop.
@trap Marking the member mutable and assuming it is now thread-safe.
@key
- created on the first call
- call_once
- mutable in a const function
- errors appear late

### [ad-composite] [middle] How does a Composite manage memory in C++?
@short
A parent holds a vector of unique_ptr to its children, so destroying the root destroys the whole tree. The pointer from child to parent is a raw observing pointer, because the parent always outlives the child. Only if a node can belong to several parents do I use shared_ptr, and then I must avoid cycles.
@detail
Should `add()` be in the common interface? In the base class, leaves have to throw, which breaks Liskov. In `Group` only it is safer, but callers must know they hold a `Group`.
@follow What goes wrong when destroying a very deep tree? :: Destructors recurse and each level uses a stack frame, so the stack can overflow. The fix is to move the children into a vector and destroy them in a loop.
@trap Using shared_ptr in both directions.
@key
- a vector of unique_ptr
- raw pointer to the parent
- recursive destruction
- where add belongs

### [ad-static-decorator] [senior] Wrapping with templates instead of virtual functions: what do you gain and lose?
@short
With templates the compiler sees every layer, so it can inline, with no heap allocation and no virtual calls. I lose the ability to change the combination at run time, each combination is a different type and cannot share a vector, and the code lives in headers with longer builds. I use templates in the hot part and a virtual interface at the outer boundary.
@detail
There are two forms: a member `Inner inner_;`, or a *mixin* that inherits from its parameter: `template <class Base> struct Upper : Base`. The mixin benefits from the *empty base optimization* when the wrapper has no data.

If you need run-time choice and speed: build the combination with templates, then put the whole thing behind **one** outer virtual interface.
@follow How do you know whether it is worth it? :: Profile. If the time goes to I/O, virtual calls do not matter. If it goes to a loop with millions of iterations and a body of a few instructions, it usually is.
@trap "Templates are always faster, so always use templates."
@key
- inlining, no heap
- fixed at compile time
- one type per combination
- virtual outside, templates inside

### [ad-third-party] [senior] How do you design a wrapper around an external C library?
@short
I start from what my code needs, not from what the library offers. The wrapper's header does not include the library's header; I hide that with Pimpl. Handles are held in a unique_ptr with a custom deleter. Error codes become exceptions or expected, and C callbacks must stop exceptions, because an exception passing through C code is undefined behaviour.
@detail
C callbacks usually take a `void* user`: pass a pointer to your object, and let a `static` function cast it back and call the member function. Unregister the callback **before** the object dies.

Document whether the library can be used from several threads. If not, the wrapper has to lock or forbid it.
@follow How do you test this wrapper? :: Test it against the real library in a few integration tests. The rest of the system is tested with a fake that implements the same interface.
@trap Letting the library's types leak out through the wrapper.
@key
- interface shaped by your needs
- hide the header with Pimpl
- unique_ptr with a deleter
- no exceptions through C code

## 5. Before you walk into the interview

**Five things to remember**

1. Adapter **changes** the interface; Decorator and Proxy **keep** it; Facade makes it **smaller**.
2. Decorator adds behaviour, Proxy controls access.
3. A wrapper owns the inside with a `unique_ptr`. The order of layers decides the behaviour.
4. A lazy proxy: `call_once`, and errors that appear late.
5. Composite: `vector<unique_ptr>` downwards, a raw pointer upwards.

**Useful phrases**

| Term | How to use it |
|---|---|
| to wrap | I wrap the C library behind our own interface. |
| to forward | Each decorator forwards the call to the inner object. |
| on demand | The proxy loads the image on demand. |
| subsystem | The facade hides a complex subsystem. |
| to stack | Decorators can be stacked in any order. |

**Further reading:** [cppreference: std::unique_ptr](https://en.cppreference.com/w/cpp/memory/unique_ptr) · [cppreference: std::call_once](https://en.cppreference.com/w/cpp/thread/call_once)
