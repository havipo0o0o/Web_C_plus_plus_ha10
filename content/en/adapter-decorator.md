# Adapter, Decorator, Proxy, Facade, Composite
@hook In code these five patterns look almost the same: one class wraps another. The difference is the purpose. When an interviewer asks "how is Decorator different from Proxy?", they want to know whether you understand the purpose or only remember the diagram.

## Overview

A *design pattern* is a named solution to a problem that keeps coming back. The name saves time: instead of half a page of description you say "use an Adapter here" and your colleagues understand.

All five patterns in this lesson do one thing: they put a class **in front of** another class. Think of familiar things:

- **A travel plug adapter**: the plug does not fit the socket, add the adapter and it does. That is *Adapter*.
- **Putting on more clothes**: a sweater, then a raincoat over it. You are still you, now also warm and dry. That is *Decorator*.
- **The guard at the gate**: to see the director you go through the guard. That is *Proxy*.
- **The hotel front desk**: you call a single number, and they arrange the taxi, the restaurant and the laundry. That is *Facade*.
- **A gift box containing gift boxes**: you can ask any box "how much is inside worth?". That is *Composite*.

```map
Adapter :: Turn an interface that does not fit into the one you need.
Decorator :: Add features by wrapping in layers.
Proxy :: Stand in front to control access.
Facade :: One simple door to a complicated system.
Composite :: Use one item and a group of items the same way.
```

## 1. Adapter

### What it is

An **Adapter** wraps a class whose interface **does not fit**, so that it can be used where a different interface is expected.

For example, your code asks for the temperature in Celsius through `celsius()`. The sensor library you bought only has `readFahrenheit()`. You cannot edit the library, and you do not want to edit dozens of places in your own code either.

### How to use it

```cpp run
#include <iostream>

struct Thermometer {                              // the interface our code uses
    virtual ~Thermometer() = default;
    virtual double celsius() = 0;
};
class OldSensor {                                 // third-party, cannot be edited
public:
    int readFahrenheit() { return 212; }
};

class OldSensorAdapter : public Thermometer {
public:
    explicit OldSensorAdapter(OldSensor& s) : sensor_(s) {}
    double celsius() override { return (sensor_.readFahrenheit() - 32) * 5 / 9.0; }
private:
    OldSensor& sensor_;                           // holds the old object inside
};

void show(Thermometer& t) { std::cout << t.celsius() << " C\n"; }

int main() {
    OldSensor sensor;
    OldSensorAdapter adapter(sensor);
    show(adapter);                                // show() knows nothing about F
}
```
```output
100 C
```

Everything known about the old library sits in **one class**. For another sensor you write another adapter, and `show` and the rest stay the same.

**An adapter for a C library.** This is the kind you meet most often at work. A C library returns pointers that you must close yourself, and reports errors as numbers. A good adapter changes both:

```cpp run
#include <cstdio>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>

class TempFile {
public:
    TempFile() : f_(std::tmpfile()) {
        // error code to exception
        if (!f_) throw std::runtime_error("cannot create a temp file");
    }
    void write(const std::string& s) { std::fputs(s.c_str(), f_.get()); }
    std::string readAll() {
        std::rewind(f_.get());
        std::string out;
        for (int c; (c = std::fgetc(f_.get())) != EOF;) out += static_cast<char>(c);
        return out;
    }
private:
    struct Close { void operator()(std::FILE* f) const { std::fclose(f); } };
    std::unique_ptr<std::FILE, Close> f_;  // closes itself, never forgotten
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

- The C-style `fopen` and `fclose` are replaced by a constructor and a destructor ([RAII](#/en/l/raii-exceptions)).
- A `unique_ptr` with its own *deleter* (`Close`) holds the `FILE*`. Users never see a `FILE*`.

### Under the hood

There are two ways to write an adapter:

| | Object adapter | Class adapter |
|---|---|---|
| How it connects | **holds** the old object as a member | **inherits** privately from the old class |
| Can swap the inner object | yes | no |
| Can use `protected` functions of the old class | no | yes |
| How common | very | rare |

The cost is close to zero: one more function call. If the adapter has no virtual functions, the compiler usually inlines it away.

The standard library comes with a few adapters: `std::stack`, `std::queue` and `std::priority_queue` wrap a container and leave only a few functions visible ([the stack and queue lesson](#/en/l/linked-stack-queue)). `std::reverse_iterator` wraps an iterator so that `++` moves backwards.

### When to use it

- At the **border** of your system: the outside library appears in exactly one file. Change the library and you edit exactly that file.
- To connect old code to a new interface without rewriting the old code.
- When designing one, start from **what your code needs**, not from the list of functions in the library. Otherwise the adapter is only a copy of the names.

### Common mistakes

**Letting the library leak out.** The adapter's header includes the library's header, or a public function returns one of the library's types. Now every user of the adapter still depends on the library. Hide it with [Pimpl](#/en/l/cpp-idioms).

**Throwing an exception through C code.** You give a C++ callback to a C library. The callback throws, and the exception has to pass through C functions that know nothing about exceptions. The result is undefined behaviour, usually a terminated program. The callback must catch everything inside and turn it into an error code:

```cpp good
extern "C" int on_data(const char* data, void* user) noexcept {
    try {
        static_cast<Handler*>(user)->handle(data);
        return 0;
    } catch (...) {
        return -1;  // C only understands error codes
    }
}
```

**Translating the name but not the meaning.** The old function returns `-1` on error, and the adapter passes `-1` on as if it were a real temperature. Units, error values and ownership all have to be translated.

## 2. Decorator

### What it is

A **Decorator** wraps an object to **add behaviour** while keeping **the same interface**. Because the interface does not change, you can stack several layers, and the user never notices.

```diagram decorator-stack
1. A `FileWriter` writes straight to disk. The caller only knows the `Writer` interface.
2. Wrap it in `Buffered`: still a `Writer`, holding a `unique_ptr<Writer>` inside.
3. Wrap that in `Encrypted`. Each layer is a separate object on the heap.
4. A call travels from the outside in. Changing the order changes the behaviour.
```

**Why not inheritance?** Three features that can be switched on and off freely (buffering, encryption, compression) would need a class for **each combination**: 2 × 2 × 2 = 8 classes. Decorator needs only 3, and the user puts the combination together.

### How to use it

The recipe for every layer: it **is a** `Writer`, and it **holds a** `Writer`.

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Writer {
    virtual ~Writer() = default;
    virtual void write(const std::string& s) = 0;
};
struct Screen : Writer {                          // the real core
    void write(const std::string& s) override { std::cout << s << "\n"; }
};

class Upper : public Writer {                     // is a Writer...
public:
    explicit Upper(std::unique_ptr<Writer> w) : inner_(std::move(w)) {}
    void write(const std::string& s) override {
        std::string t = s;
        for (char& c : t) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32);
        inner_->write(t);                         // do the extra, then pass it in
    }
private:
    std::unique_ptr<Writer> inner_;               // ...and holds a Writer
};
class Tagged : public Writer {
public:
    Tagged(std::unique_ptr<Writer> w, std::string tag)
        : inner_(std::move(w)), tag_(std::move(tag)) {}
    void write(const std::string& s) override { inner_->write(tag_ + s); }
private:
    std::unique_ptr<Writer> inner_;
    std::string tag_;
};

int main() {
    auto plain = std::make_unique<Screen>();
    auto upper = std::make_unique<Upper>(std::move(plain));
    Tagged a(std::move(upper), "log: ");          // Tagged outside, Upper inside
    a.write("hi");

    auto tagged = std::make_unique<Tagged>(std::make_unique<Screen>(), "log: ");
    Upper b(std::move(tagged));                   // Upper outside, Tagged inside
    b.write("hi");
}
```
```output
LOG: HI
log: HI
```

Follow the data from the outside in:

| | The outer layer works first | The inner layer works next | On screen |
|---|---|---|---|
| `a` | adds the tag: `log: hi` | makes everything upper case | `LOG: HI` |
| `b` | upper case: `HI` | adds the tag | `log: HI` |

The same three classes, only wrapped in another order, give another result. In real systems this matters a lot: you must **compress first and encrypt afterwards**, because encrypted data looks random and can hardly be compressed any more.

### Under the hood

Each layer costs:

- one object on the heap, usually 16 to 48 bytes;
- one virtual call and one pointer to follow for each use.

For writing files or sending over the network that cost does not matter. For a loop that runs millions of times you can wrap with **templates** instead: the combination is fixed at compile time, so the compiler sees through all the layers.

```cpp run
#include <iostream>
#include <string>

struct Screen { void write(const std::string& s) { std::cout << s << "\n"; } };

template <class Inner> struct Upper {
    Inner inner;  // stored right inside, no pointer
    void write(std::string s) {
        for (char& c : s) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32);
        inner.write(s);
    }
};
template <class Inner> struct Tagged {
    Inner inner;
    void write(const std::string& s) { inner.write("log: " + s); }
};

int main() {
    Tagged<Upper<Screen>> w;  // the combination is part of the type
    w.write("hi");
    std::cout << sizeof(w) << " byte\n";
}
```
```output
LOG: HI
1 byte
```

No heap, no virtual functions. The object is empty, so only 1 byte is left, the smallest size C++ allows.

| | Decorator with virtual functions | Decorator with templates |
|---|---|---|
| Changing the combination | while running, for example from a config file | needs a recompile |
| Type | every combination is a `Writer` | each combination is its own type, no shared `vector` |
| Cost per layer | heap and a virtual call | usually none |

### When to use it

- **Optional** features that switch on and off independently and combine freely: logging, timing, retrying on failure, compression.
- The original class cannot be edited, or you do not want it to grow.
- If a feature is always on for every object, write it into the class and do not wrap.

### Common mistakes

**Forgetting to forward one function.** This is the mistake that takes longest to find, because nothing warns you:

```cpp bad run
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Writer {
    virtual ~Writer() = default;
    virtual void write(const std::string& s) = 0;
    virtual void flush() {}                       // empty default body: the trap
};
struct Screen : Writer {
    void write(const std::string& s) override { std::cout << s << "\n"; }
};
struct Buffered : Writer {
    std::unique_ptr<Writer> inner;
    std::string buffer;
    explicit Buffered(std::unique_ptr<Writer> w) : inner(std::move(w)) {}
    void write(const std::string& s) override { buffer += s; }
    void flush() override { inner->write(buffer); buffer.clear(); }
};
struct Tagged : Writer {                          // forgot to override flush()
    std::unique_ptr<Writer> inner;
    explicit Tagged(std::unique_ptr<Writer> w) : inner(std::move(w)) {}
    void write(const std::string& s) override { inner->write("log: " + s); }
};

int main() {
    Tagged w(std::make_unique<Buffered>(std::make_unique<Screen>()));
    w.write("hi");
    w.flush();                                    // calls Writer's empty version
    std::cout << "done\n";
}
```
```output
done
```

The line `log: hi` is **gone**. `w.flush()` ran the empty body in the base class, so the `Buffered` inside never learned that it had to write. If `flush` were **pure virtual** (`= 0`), the compiler would have caught it on the line that creates `Tagged`.

**Asking for the real type through a wrapper.** `dynamic_cast<Screen*>(w)` returns `nullptr` once it is wrapped, because the outermost object is a `Tagged`. Code that needs to know the real class should not stand behind a Decorator.

**Holding the inner layer by reference to a temporary.** The wrapper keeps a `Writer&`, while the inner object was a local variable that has already gone out of scope. If the wrapper owns the inner part, use a `unique_ptr`.

## 3. Proxy

### What it is

A **Proxy** has **the same interface** as the real object and stands in front of it. It decides **whether to call the real object at all, and when**.

Common kinds:

| Kind | Why it stands in the way | Example |
|---|---|---|
| lazy creation | nothing is created until somebody uses it | a large picture is read only when you scroll to it |
| cache | already asked, so answer directly | a lookup over the network |
| access check | block those without permission | deleting an account |
| remote stand-in | called like a normal function, really sent over the network | a gRPC stub |

### How to use it

A proxy that remembers the answers of a slow service:

```cpp run
#include <iostream>
#include <string>
#include <unordered_map>

struct Weather {
    virtual ~Weather() = default;
    virtual int temperature(const std::string& city) = 0;
};
// the real one: every question goes over the network
struct WebWeather : Weather {
    int calls = 0;
    int temperature(const std::string& city) override {
        ++calls;
        return 20 + static_cast<int>(city.size());
    }
};
class CachedWeather : public Weather {            // same interface
public:
    explicit CachedWeather(Weather& real) : real_(real) {}
    int temperature(const std::string& city) override {
        if (auto it = seen_.find(city); it != seen_.end()) return it->second;
        return seen_[city] = real_.temperature(city);
    }
private:
    Weather& real_;
    std::unordered_map<std::string, int> seen_;
};

int main() {
    WebWeather web;
    CachedWeather w(web);
    std::cout << w.temperature("Hanoi") << " ";
    std::cout << w.temperature("Hanoi") << " ";
    std::cout << w.temperature("Hue") << "\n";
    std::cout << web.calls << " network calls\n";
}
```
```output
25 25 23
2 network calls
```

Three questions, two trips to the network. The second time you ask for `Hanoi`, the proxy answers by itself and the real object never hears about it.

### Under the hood

**There is a proxy in the standard library, and it surprises many people.** `std::vector<bool>` packs each value into 1 bit. No reference can point to a single bit, so `v[0]` returns a **proxy object** that stands for that bit:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<bool> v{true};
    auto x = v[0];  // x is NOT a bool, it is a proxy
    bool y = v[0];  // converted to bool: a real copy
    v[0] = false;
    std::cout << x << " " << y << "\n";
}
```
```output
0 1
```

`x` changes along with `v[0]`, because it is only a "representative" of the bit inside `v`. With `std::vector<int>`, `auto x = v[0]` is always a copy. This is why many teams avoid `vector<bool>` ([the container lesson](#/en/l/sequence-containers)).

Other proxies in the standard: `shared_ptr` stands in front of a pointer to count its users, and `std::osyncstream` (C++20) stands in front of `cout` so that text printed by several threads does not get mixed.

### When to use it

- The real object is **expensive** to create or to call, and users should not have to think about it.
- You need to block or record every access in one place.
- **Do not create lazily** when you want errors at startup (a wrong path, a missing file), or when the first call happens where timing is critical.

### Common mistakes

**Lazy creation that forgets about threads.**

```cpp bad
const Image& get() const {
    // two threads can both get here
    if (!img_) img_ = std::make_unique<Image>(path_);
    return *img_;
}
```

Two threads both see an empty `img_`, both create and both write: a [data race](#/en/l/race-mutex). It is easy to miss because the function is `const`, and people assume that calling `const` functions from several threads is safe. The cure is `std::call_once` or a mutex. You will fix a proxy like this yourself in the coding practice at the end of the page.

**A cache that never expires.** Yesterday's temperature is still given today. Every cache must answer two questions: when is old data thrown away, and how much is kept at most.

**Users do not know the call is slow.** A remote proxy looks like a normal function, so it gets called 1000 times in a loop, one network trip each. Give the interface a function that takes the whole list.

## 4. Facade

### What it is

A **Facade** is a class with a few **simple** functions that hide many classes which must be called in the right order.

Unlike the other four, a Facade does not wrap one object. It stands in front of **a whole group**, and its interface is **new** and much smaller.

### How to use it

A purchase involves three departments: stock, payment, shipping. The caller only wants to say "buy this".

```cpp run
#include <iostream>
#include <string>

struct Stock {
    int books = 1;
    bool take() { return books > 0 ? (--books, true) : false; }
    void putBack() { ++books; }
};
struct Payment { bool charge(int wallet, int price) { return wallet >= price; } };
struct Shipping { void send() { std::cout << "book is on the way\n"; } };

class Shop {                                      // facade
public:
    std::string buyBook(int wallet) {
        if (!stock_.take()) return "sold out";
        if (!payment_.charge(wallet, 70)) {
            stock_.putBack();                     // undo the previous step
            return "not enough money";
        }
        shipping_.send();
        return "ok";
    }
private:
    Stock stock_;
    Payment payment_;
    Shipping shipping_;
};

int main() {
    Shop shop;
    for (int wallet : {20, 100, 100}) {
        std::string result = shop.buyBook(wallet);
        std::cout << result << "\n";
    }
}
```
```output
not enough money
book is on the way
ok
sold out
```

The correct order (reserve, charge, ship) and what to do when something fails halfway (put the book back) are written **once**, in one place. Without `Shop`, every part of the program that sells something has to remember the `putBack` step, and one of them will certainly forget.

### When to use it

- A frequent task needs several classes called in the right order.
- You want most of the program to depend on a single door, so the inside can be rearranged later without breaking anyone.
- A Facade **does not forbid** using the inner parts directly. It offers a short road for the usual case, and the long road stays open for special needs.

### Common mistakes

**It grows into a class that does everything.** It starts with 3 functions and has 60 a year later. By then it breaks the S in [SOLID](#/en/l/solid-patterns). Split it by task: buying, returning, reporting.

**Mixing it up with Adapter.** An Adapter makes something **fit** an existing interface that somebody is waiting for. A Facade invents a new interface that is **easier to use**.

**Hiding the errors too.** If `buyBook` returned a `bool`, the caller could not tell "sold out" from "not enough money". Simplify the call, but do not lose information people need.

## 5. Composite

### What it is

**Composite** lets you use **one item** and **a group of items** through the same interface. A group can contain other groups, which makes a tree.

```diagram composite-tree
1. Ask the outermost box for its price. Whoever asks does not know what is inside.
2. The box asks each item in turn. The book is a single item and answers at once: 10.
3. The second item is another box. It does exactly the same with its own items: 2 + 5 = 7.
4. The outer box adds up: 10 + 7 = 17.
```

You meet it in folder trees, menus with submenus, nested user interface elements, and the syntax tree inside a compiler.

### How to use it

```cpp run
#include <iostream>
#include <memory>
#include <utility>
#include <vector>

struct Item {                                     // the shared interface
    virtual ~Item() = default;
    virtual int price() const = 0;
};
class Product : public Item {                     // leaf: a single thing
public:
    explicit Product(int p) : price_(p) {}
    int price() const override { return price_; }
private:
    int price_;
};
class Box : public Item {                         // branch: a group
public:
    void add(std::unique_ptr<Item> i) { items_.push_back(std::move(i)); }
    int price() const override {
        int sum = 0;
        // product or box, same call
        for (const auto& i : items_) sum += i->price();
        return sum;
    }
private:
    std::vector<std::unique_ptr<Item>> items_;
};

int main() {
    auto small = std::make_unique<Box>();
    small->add(std::make_unique<Product>(2));     // pen
    small->add(std::make_unique<Product>(5));     // cup

    Box big;
    big.add(std::make_unique<Product>(10));       // book
    big.add(std::move(small));                    // a box in a box
    std::cout << big.price() << "\n";
}
```
```output
17
```

`Box::price` contains no `if` asking "is this a product or a box?". The virtual call picks the right function, and the same few lines work for a tree of any depth.

### Under the hood

**Who owns whom?** A parent holds its children with `unique_ptr`, so destroying the root destroys the whole tree without a hand-written destructor. If a child needs to know its parent, it keeps a **raw pointer** `Box* parent_`: only to look, because the parent certainly lives longer. Using `shared_ptr` in both directions creates a reference cycle and a leak ([the smart pointer lesson](#/en/l/smart-pointers)).

**Destroying a tree is recursive.** Destroying the outer box destroys the inner box, and so on. Each level takes one [stack frame](#/en/l/stack-frame). A folder tree 20 levels deep is fine. A chain nested 200,000 levels deep overflows the stack right inside the destructor. The cure is to move the children out into a `vector` and destroy them in a loop:

```cpp good
Box::~Box() {
    std::vector<std::unique_ptr<Item>> todo = std::move(items_);
    while (!todo.empty()) {
        auto item = std::move(todo.back());
        todo.pop_back();
        if (auto* box = dynamic_cast<Box*>(item.get()))
            for (auto& child : box->items_) todo.push_back(std::move(child));
    }  // item dies here, already emptied
}
```

### When to use it

- The data is naturally a tree, and the same question makes sense at every level: total price, total size, draw, search.
- With only two fixed levels (an order and its lines), a `vector` is enough.

### Common mistakes

**Putting `add` in the shared interface.** Then `Product` has an `add` as well and must throw "not supported". That breaks the L in [SOLID](#/en/l/solid-patterns). Keep `add` in `Box` only.

**Adding a box to itself.** With `shared_ptr` you can create a cycle by accident, and `price()` recurses until the stack overflows. `unique_ptr` prevents most of this, because each item has exactly one owner.

**Recomputing the whole tree on every question.** Calling `price()` on a million nodes for every frame is very slow. Remember the result in each box, and when an item changes, clear the remembered results from there up to the root.

## 6. Putting it together

### The five side by side

| | Adapter | Decorator | Proxy | Facade | Composite |
|---|---|---|---|---|---|
| The question it answers | can I use it? | what else should it do? | may I enter, and when? | how do I make it easy? | one or many? |
| Interface | **changed** | kept | kept | **new**, smaller | kept |
| Inside | one object | one object | one object | many classes | a list |
| Several layers | rare | common | rare | no | forms a tree |
| Example | wrapping a C library | compress, encrypt, log | cache, lazy creation | `Shop::buyBook` | folders |

### Decorator and Proxy

This pair is asked about most, because the code is identical: the same interface, one object held inside. The difference is the **purpose**:

- A Decorator always calls the inner object and **does something extra**. The user wraps on purpose and knows what is being wrapped.
- A Proxy is allowed **not to call** the inner object. The user often does not know it is a proxy.

The border is not strict. If the interviewer brings an example in between, explaining the purpose matters more than finding the right name.

### The order of wrapping decides the result

Combine a decorator (logging) with a proxy (remembering results). When the interface is a single function, `std::function` is enough and no class is needed:

```cpp run
#include <functional>
#include <iostream>
#include <map>
#include <utility>

using Price = std::function<int(int)>;

Price logged(Price f) {
    return [f = std::move(f)](int id) {
        std::cout << "  ask " << id << "\n";
        return f(id);
    };
}
Price cached(Price f) {
    return [f = std::move(f), seen = std::map<int, int>{}](int id) mutable {
        if (auto it = seen.find(id); it != seen.end()) return it->second;
        return seen[id] = f(id);
    };
}

int main() {
    Price real = [](int id) { return id * 10; };
    Price a = logged(cached(real));
    Price b = cached(logged(real));
    std::cout << "log outside:\n";
    a(7); a(7);
    std::cout << "cache outside:\n";
    b(7); b(7);
}
```
```output
log outside:
  ask 7
  ask 7
cache outside:
  ask 7
```

- Log on the **outside**: it records every question. Good for learning what customers are interested in.
- Cache on the **outside**: it logs only when real work is done. Good for learning how hard the system works.

### Choosing quickly

1. The interface does not fit where it is needed? **Adapter**.
2. You want extra behaviour, maybe in several layers? **Decorator**.
3. You want to block, delay or remember? **Proxy**.
4. Too many classes that must be called in order? **Facade**.
5. Data nested into a tree? **Composite**.

## 7. Interview questions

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

## 8. Before you walk into the interview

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
