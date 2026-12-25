# Observer and Command
@hook Observer answers "who needs to know when this happens?", Command answers "how do I keep an action to run later, or to reverse it?". In C++ both go wrong in the same place: a callback runs after the object it needs has died.

## Overview

Two familiar stories:

**Subscribing to a channel.** You press "subscribe" on a video channel. When a new video appears, the channel tells everyone who subscribed. The owner does not need to know who you are, and you do not have to check every hour. That is **Observer**.

**The order slip.** You order food and the waiter writes it on a slip. The slip is clipped above the stove, waits in line, is done later or gets cancelled. Your order went from a spoken sentence to **a thing you can hold**. That is **Command**.

Both rely on a *callback*: you give somebody a function that they will call later. Since it is called **later**, the most important question of this lesson is: will the things the function needs **still be alive** by then?

```map
Observer :: When something happens, tell everyone who registered.
When the listener dies first :: The most common bug, and how to unregister automatically.
Command :: Turn an action into an object: keep it, run it later, undo it.
Event queue :: Do not call right away, line up and handle one by one.
```

## 1. Observer

### What it is

**Observer** has two roles:

- **Subject**: the place where something happens. It keeps a list of who must be told.
- **Observer** (the listener): registers in that list and is called when something happens.

The key point is that the subject **does not know** who is listening. Adding a new listener does not require editing the subject.

You have met it many times: buttons in a user interface, signals and slots in Qt, a sensor that reports a new value to both the screen and the logger.

### How to use it

```cpp run
#include <functional>
#include <iostream>
#include <utility>
#include <vector>

class Thermometer {                               // the subject
public:
    void onChange(std::function<void(int)> f) { listeners_.push_back(std::move(f)); }
    void set(int t) {
        if (t == temp_) return;                   // no change, no notification
        temp_ = t;
        for (auto& f : listeners_) f(temp_);      // call each one in turn
    }
private:
    int temp_ = 0;
    std::vector<std::function<void(int)>> listeners_;
};

int main() {
    Thermometer t;
    t.onChange([](int v) { std::cout << "screen: " << v << "\n"; });
    t.onChange([](int v) { if (v > 80) std::cout << "alarm!\n"; });
    t.set(25);
    t.set(25);                                    // same value: silence
    t.set(90);
}
```
```output
screen: 25
screen: 90
alarm!
```

`Thermometer` never mentions a screen or an alarm. Those two register themselves in `main`. To add a logger you add one more `onChange` line.

**What should the notification carry?** There are two styles:

| | Push | Pull |
|---|---|---|
| How it notifies | sends the data along: `f(90)` | only says "something changed", the listener asks back |
| Good when | the data is small | the data is large, or each listener needs a different part |

### Under the hood

In the sample above, "tell everyone" is just **a `for` loop calling functions**. There is no new thread and no magic. A few things follow from that:

- `set` returns only when **all** listeners have finished. If one sleeps for 2 seconds, the subject is stuck for 2 seconds.
- If a listener throws, the exception flies back into `set`, and the listeners after it are **not notified**.
- Listeners run on **the subject's thread**.

Three ways to write the callback part:

| | Function pointer | Class with virtual functions | `std::function` |
|---|---|---|---|
| Carries data | no | yes | yes, through captures |
| Several related events (`onOpen`, `onData`, `onClose`) | scattered | **neatest** | one variable per event |
| A single event | works | needs a whole class | **neatest** |
| May allocate on the heap | no | depends on how it is created | yes, for large captures |

### When to use it

- One thing happens, **many** places care, and that list keeps changing.
- You want the core to be independent of the user interface or the log.
- If there is exactly one listener and it never changes, just call the function. The code is easier to follow, because one click takes you there.

### Common mistakes

**Notifications that go round in circles.** A changes and tells B, B changes and tells A, forever. The line `if (t == temp_) return;` in the sample is there to cut this loop: notify only when the value is **really different**.

**Changing the list while walking over it.** A listener, while being called, registers another listener:

```cpp bad run asan expect=AddressSanitizer
#include <functional>
#include <iostream>
#include <vector>

int main() {
    std::vector<std::function<void()>> listeners;
    listeners.push_back([&] {
        listeners.push_back([] { std::cout << "new\n"; });   // the vector moves
    });
    listeners.push_back([] { std::cout << "second\n"; });
    for (auto& f : listeners) f();  // the second one is read from the old memory
}
```

`push_back` moves the vector to new memory, while the `for` loop still points into the old memory. Unregistering inside a callback is just as bad, and it even destroys the very lambda that **is running**. The cure: walk over **a copy** of the list.

**Holding a mutex while calling callbacks.** The listener calls `onChange` or the unregister function again, which needs that same mutex: it locks itself out, a [deadlock](#/en/l/deadlock-condvar). Lock, copy the list, **unlock**, and only then call.

## 2. When the listener dies first

### What it is

Subjects usually live long (the main window, a sensor), while listeners come and go (a dialog). If a dialog closes without unregistering, a **dead address** stays in the list.

```diagram observer-lifetime
1. The `Subject` holds pointers to two listeners and calls them in turn.
2. `B` is destroyed without unregistering. The list still holds its old address.
3. The next notification enters freed memory: a use-after-free.
4. The fix: `connect` returns a `Connection` object. When `B` dies, its `Connection` dies too and unregisters.
```

In code the bug looks harmless:

```cpp bad run asan expect=AddressSanitizer
#include <functional>
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Button {
    std::vector<std::function<void()>> slots;
    void click() { for (auto& f : slots) f(); }
};
struct Dialog {
    std::string title = "a dialog with a long title";
    explicit Dialog(Button& b) {
        // keeps the Dialog's address
        b.slots.push_back([this] { std::cout << title << "\n"; });
    }
};

int main() {
    Button b;
    auto d = std::make_unique<Dialog>(b);
    b.click();                                    // fine
    d.reset();                                    // close the dialog
    b.click();  // the Button still calls the dead Dialog
}
```

`[this]` captures nothing but a pointer. It does not keep the `Dialog` alive.

### How to use it

The most reliable way in C++ is to let **a destructor do the unregistering**, in the spirit of [RAII](#/en/l/raii-exceptions). The register function returns a `Connection` object. While that object lives you are registered, and when it dies it unregisters.

```cpp good run
#include <functional>
#include <iostream>
#include <map>
#include <memory>
#include <utility>

class Button {
    using Slots = std::map<int, std::function<void()>>;
public:
    class Connection {
    public:
        Connection(std::weak_ptr<Slots> s, int id) : slots_(std::move(s)), id_(id) {}
        // after a move the source weak_ptr is empty
        Connection(Connection&&) = default;
        ~Connection() { if (auto s = slots_.lock()) s->erase(id_); }
    private:
        std::weak_ptr<Slots> slots_;  // fine even if the Button dies first
        int id_;
    };
    [[nodiscard]] Connection onClick(std::function<void()> f) {
        slots_->emplace(next_, std::move(f));
        return Connection(slots_, next_++);
    }
    void click() {
        auto copy = *slots_;                      // walk over a copy
        for (auto& [id, f] : copy) if (slots_->count(id)) f();
    }
private:
    std::shared_ptr<Slots> slots_ = std::make_shared<Slots>();
    int next_ = 0;
};

int main() {
    Button b;
    auto save = b.onClick([] { std::cout << "save "; });
    {
        auto beep = b.onClick([] { std::cout << "beep "; });
        b.click();
        std::cout << "\n";
    }  // beep leaves the block: it unregisters
    b.click();
    std::cout << "\n";
}
```
```output
save beep 
save 
```

Every detail has a reason:

- **`std::map<int, ...>`**: each registration has its own number, so exactly the right one is removed and the others are not affected.
- **`weak_ptr` inside `Connection`**: if the `Button` dies first, `lock()` returns an empty pointer and the destructor does nothing.
- **`[[nodiscard]]`**: if you call `b.onClick(...)` and drop the result, the `Connection` dies at the end of that very line and the callback never runs. This attribute makes the compiler warn you.
- **the copy and `count(id)`**: a callback may remove itself or another listener while the notification is going on.

### Under the hood

**Where should the `Connection` sit in a class?** Members are destroyed in the **reverse** order of declaration ([the class lesson](#/en/l/classes-oop)). So declare it **last**, and it is destroyed **first**:

```cpp good
class Dialog {
    std::string title_;                           // used by the callback
    // last: unregister first, then title_ is destroyed
    Button::Connection click_;
};
```

**With several threads it gets harder.** The sending thread has copied the list and is about to call. At that very moment another thread unregisters and destroys the object. The callback still runs, on a dead object. Two approaches are safe:

1. The unregister function **waits** until a running callback has finished before it returns.
2. The callback holds a `weak_ptr` to the object and calls `lock()` before using it. If the lock succeeds, the object certainly lives until the callback is done.

### When to use it

| | Raw pointer | `weak_ptr` | RAII `Connection` |
|---|---|---|---|
| The listener dies first | a bug, undefined behaviour | can be skipped | unregisters itself |
| Requires | remembering to unregister | the listener must live in a `shared_ptr` | keeping the `Connection` object |
| Works with lambdas | yes, but dangerous | a bit wordy | easy |
| Cleaning the list | by hand | only noticed at the next notification | right at destruction |

Use `Connection` by default. Add `weak_ptr` when several threads are involved.

### Common mistakes

**Holding listeners by `shared_ptr` "to be safe".** Then the list keeps the dialog **alive forever**: closed, yet still in memory and still receiving events. If the dialog also holds the button, you have a cycle and a real leak.

**Unregistering in the base class destructor.** By the time the base destructor runs, the derived part has already been destroyed. Another thread calling in at that moment meets a half-destroyed object. Unregister in the most derived class, or before destruction begins.

**A lambda that captures a local variable by reference.** `[&count] { ++count; }`, then the function ends and `count` is gone. If the callback outlives the function, capture **a copy**, or a `shared_ptr`.

## 3. Command

### What it is

**Command** turns **an action** into **an object**. An ordinary function call happens and disappears. An object can be stored, put in a queue, logged, sent to another thread, and **undone**.

### How to use it

**Without undo**, a `std::function<void()>` already is a Command:

```cpp run
#include <functional>
#include <iostream>
#include <queue>

int main() {
    std::queue<std::function<void()>> jobs;       // order slips above the stove
    jobs.push([] { std::cout << "noodles\n"; });
    jobs.push([] { std::cout << "tea\n"; });
    std::cout << jobs.size() << " orders waiting\n";
    while (!jobs.empty()) {
        jobs.front()();  // take the first job and call it
        jobs.pop();
    }
}
```
```output
2 orders waiting
noodles
tea
```

Two lambdas are stored first and only run in the `while` loop. The job queue of a [thread pool](#/en/l/process-thread-ipc) is exactly this plus a mutex.

**With undo**, each command must know how to reverse itself, so use a class:

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

struct Command {
    virtual ~Command() = default;
    virtual void execute() = 0;
    virtual void undo() = 0;
};
class Append : public Command {
public:
    Append(std::string& doc, std::string text) : doc_(doc), text_(std::move(text)) {}
    void execute() override { doc_ += text_; }
    // removes exactly what was added
    void undo() override { doc_.erase(doc_.size() - text_.size()); }
private:
    std::string& doc_;                            // which document to work on
    std::string text_;                            // the data to do it and undo it
};

int main() {
    std::string doc;
    std::vector<std::unique_ptr<Command>> done;   // commands already run
    auto run = [&](std::unique_ptr<Command> c) { c->execute(); done.push_back(std::move(c)); };

    run(std::make_unique<Append>(doc, "Hello"));
    run(std::make_unique<Append>(doc, " world"));
    std::cout << doc << "\n";
    done.back()->undo();                          // Ctrl+Z
    done.pop_back();
    std::cout << doc << "\n";
}
```
```output
Hello world
Hello
```

`done` is a [stack](#/en/l/linked-stack-queue): the command that ran last is undone first. `main` does not know what `Append` does, it only knows `execute` and `undo`.

### Under the hood

To add **redo** you need two stacks:

```diagram undo-stacks
1. Run two commands: both sit on the undo stack, the newest on top.
2. Undo: take the top command, call `undo()`, and move it to the redo stack.
3. Redo: take it from the redo stack, call `execute()` again, and move it back to the undo stack.
4. After undoing `+ Bob`, the user types `+ Ann`. The redo stack must be **emptied**.
```

**Why must redo be emptied in step 4?** The command `+ Bob` was recorded when the document was `Hi`. Now the document is `Hi Ann`. Repeating a command on a state it has never seen may give a wrong result, for example with "delete the 5th character". You will write the full undo and redo yourself in the coding practice at the end of the page.

**Two ways to store what undo needs:**

| | Store the reverse step | Store the whole old state (*memento*) |
|---|---|---|
| Example | "remove the last 6 characters" | a snapshot of the entire document |
| Memory | little | a lot |
| Difficulty | each command needs its own reverse | easy, cannot go wrong |
| Good for | large documents, simple commands | small data, changes that are hard to reverse |

### When to use it

| | Command as a class | `std::function` |
|---|---|---|
| Undo | yes | no |
| Name, logging, saving to a file | easy | hard, a lambda has no name |
| Code to write | a lot | one line |

- Job queues, callbacks, timers: `std::function`.
- Text editors, drawing programs, games that can go back: classes.
- C++23 adds `std::move_only_function`, which accepts a lambda that holds a `unique_ptr`. `std::function` refuses it, because it requires copyable content.

### Common mistakes

**Undoing to a guessed value.** The command does not store the old state, so undo goes back to some "default":

```cpp bad run
#include <iostream>
#include <string>

struct SetColor {
    std::string& color;
    std::string next;
    void execute() { color = next; }
    void undo() { color = "white"; }              // was it really white before?
};

int main() {
    std::string color = "red";
    SetColor c{color, "blue"};
    c.execute();
    c.undo();
    std::cout << color << "\n";                   // should be red
}
```
```output
white
```

The fix: add `std::string old;` and write `old = color;` in `execute` **before** the change. Save it in `execute` and not in the constructor, because the colour may have changed between creating the command and running it.

**A command that refers to something that dies first.** `Append` holds a `std::string& doc_`. If the document is closed while the undo stack remains, the next undo is a use-after-free. Put the undo stack **inside** the document, and they live and die together.

**History without a limit.** If every "paste image" command keeps a 10 MB picture, 100 commands are 1 GB. Limit the number of steps or the total size, and drop the oldest ones.

## 4. Event queue

### What it is

With an **event queue** the subject does not call its listeners directly. It **puts an event into a queue** and moves on. A loop takes the events out one by one and handles them. That loop is called an **event loop**.

It is like sending a text message instead of phoning. On the phone the other person must answer now and you have to wait. With a message you send it and do something else, and they read it later.

### How to use it

A benefit few people expect is **keeping the right order**. In the sample below, the first listener changes the value to 2 as soon as it sees a 1. The second listener is the screen, which only prints.

```cpp run
#include <functional>
#include <iostream>
#include <queue>
#include <utility>
#include <vector>

struct Direct {                                   // call right away
    std::vector<std::function<void(int)>> subs;
    void send(int v) { for (auto& f : subs) f(v); }
};
struct Queued {                                   // line up, handle later
    std::vector<std::function<void(int)>> subs;
    std::queue<int> events;
    void send(int v) { events.push(v); }
    void run() {
        while (!events.empty()) {
            int v = events.front();
            events.pop();
            for (auto& f : subs) f(v);
        }
    }
};

template <class Bus> void wire(Bus& bus) {
    // turns 1 into 2
    bus.subs.push_back([&bus](int v) { if (v == 1) bus.send(2); });
    bus.subs.push_back([](int v) { std::cout << v << " "; });  // the screen
}

int main() {
    Direct d;
    wire(d);
    d.send(1);
    std::cout << "<- direct\n";

    Queued q;
    wire(q);
    q.send(1);
    q.run();
    std::cout << "<- queued\n";
}
```
```output
2 1 <- direct
1 2 <- queued
```

With `Direct`, step by step:

1. `send(1)` calls the first listener. It calls `send(2)`, **nested inside**.
2. `send(2)` notifies both listeners, so the screen prints `2`.
3. Back in the old loop, only now does the screen receive `1`.

The screen ends up showing `1` while the real value is `2`. With `Queued`, event `2` has to wait until `1` is completely done, so the order is always right.

### Under the hood

| | Direct call | Through a queue |
|---|---|---|
| The sender waits | yes, until everyone is done | no |
| Runs on the thread of | the sender | the loop |
| A listener's error | flies back to the sender | the sender never knows |
| Data | references are fine | must be **copied** into the event |
| Debugging | the call stack tells the story | the call stack only shows the loop |

If several threads put events into one queue, you need a mutex and a `condition_variable`. That is exactly the [producer and consumer queue](#/en/l/deadlock-condvar).

**Pub-sub** goes one step further: a **middleman** stands in between, senders and receivers do not know each other and may be on different machines. MQTT, ZeroMQ and Kafka are examples.

### When to use it

- A slow listener is slowing down the sender.
- The two sides live on different threads. Graphical interfaces usually demand it: only the main thread may draw, so other threads must send events to it.
- Nested notifications produce the wrong order, as in the sample above.

### Common mistakes

**Putting a reference into an event.**

```cpp bad
void onMessage(EventLoop& loop) {
    std::string text = readMessage();
    loop.post([&text] { show(text); });  // by the time it runs, text is gone
}
```

Write `[text = std::move(text)]`, so that the event carries its own data.

**A queue without a limit.** If the sender is faster than the handler, the queue grows until memory runs out. Set a limit and decide in advance: when it is full, does the sender **wait**, is the **oldest** event dropped, or the **new** one? A screen can drop old values. Money transfers must not drop anything.

**Assuming the state is still what it was.** The event "user 5 logged in" is handled 2 seconds later, and by then user 5 may have left. Check again when handling it, or put enough data into the event from the start.

## 5. Putting it together

### Three ideas in one program

A button creates **commands**, the commands sit in a **queue**, and when the document changes it tells the screen through an **Observer**:

```cpp run
#include <functional>
#include <iostream>
#include <queue>
#include <string>
#include <utility>

class Document {                                  // subject
public:
    void onChange(std::function<void(const std::string&)> f) { changed_ = std::move(f); }
    void append(const std::string& s) {
        text_ += s;
        if (changed_) changed_(text_);
    }
private:
    std::string text_;
    std::function<void(const std::string&)> changed_;
};
class EventLoop {
public:
    // command
    void post(std::function<void()> job) { jobs_.push(std::move(job)); }
    void run() {
        while (!jobs_.empty()) {
            // take it out first, the job may post more
            auto job = std::move(jobs_.front());
            jobs_.pop();
            job();
        }
    }
private:
    std::queue<std::function<void()>> jobs_;
};

int main() {
    Document doc;  // outlives the commands that use it
    EventLoop loop;
    doc.onChange([](const std::string& t) { std::cout << "screen: " << t << "\n"; });
    loop.post([&doc] { doc.append("Hi"); });
    loop.post([&doc] { doc.append(" Bob"); });
    std::cout << "two clicks, nothing has run yet\n";
    loop.run();
}
```
```output
two clicks, nothing has run yet
screen: Hi
screen: Hi Bob
```

This is a miniature of every program with a user interface: events go into the queue, the loop takes them out and runs them, the data changes and the screen is redrawn.

Taking the job out with `std::move(jobs_.front())` and `pop` **before** calling it is deliberate. While it runs, a `job` may `post` more work, so it should not be running and sitting in the queue at the same time.

### Telling them apart

| | Observer | Command | Event queue |
|---|---|---|---|
| Question | **who** needs to know? | **what** is to be done? | **when** is it done? |
| The object stands for | a listener | an action | an order |
| Number of receivers | many | one | depends |
| Main risk | the listener dies first | not enough data to undo | stale data, a full queue |

### Four questions for anything that takes a callback

When you write a function that accepts a callback, document these. They also make a very good outline when an interviewer asks you to design one:

1. On **which thread** does the callback run?
2. In what **order** are listeners called, or is nothing promised?
3. **While** a callback is running, may it register or unregister?
4. After unregistering, is it certain that the callback **will not run any more**?

## 6. Interview questions

### [oc-observer-what] [fresher] What is the Observer pattern, and where have you seen it?
@short
An object keeps a list of interested parties and calls them when something changes, without knowing who they are. So a new listener needs no change in the sender. Examples are signals and slots in Qt, button clicks, or a sensor with a new value telling both the display and the logger.
@detail
There are two styles: *push* sends the data along; *pull* only says that something changed and listeners read it themselves.
@follow How does Observer differ from pub-sub? :: In Observer the subject holds its listeners directly. Pub-sub has a broker in between, the two sides do not know each other, and it is usually asynchronous.
@trap Giving only the definition without an example.
@key
- a list of listeners
- does not know who they are
- push and pull
- a real example

### [oc-command-what] [fresher] What is the Command pattern for?
@short
It turns a task into an object, so it can be stored, queued, logged, run on another thread, or undone. For example every action in an editor is a command with execute and undo, and the program keeps a stack of the commands that ran. If undo is not needed, in C++ I just use a std::function.
@detail
A button, a keyboard shortcut and a menu item can share one command, so the logic is written once.
@follow What does it have to do with thread pools? :: The queue of a thread pool holds commands: each element is a task, and a worker takes it and runs it without knowing what it is.
@trap Saying a command is just a function pointer and forgetting the data that comes with it.
@key
- a task as an object
- execute, undo
- queues, logging
- std::function

### [oc-undo] [junior] How do you design undo and redo?
@short
With two stacks. Running a command pushes it on the undo stack and clears the redo stack. Undo takes the top command, calls undo, and moves it to the redo stack. Redo does the opposite. Each command stores enough data to reverse itself, and I limit the number of steps so memory does not grow forever.
@detail
When an operation cannot be reversed by calculation, such as blurring an image, store a snapshot of the old state. That is the **Memento** pattern. The two combine well: a snapshot every N steps, and only commands in between.
@follow Why must a new action clear the redo stack? :: Because those commands were recorded against a different state of the document. Applying them to the new state may be wrong.
@trap Forgetting to clear the redo stack.
@key
- two stacks
- store enough to reverse
- a new action clears redo
- limit the steps

### [oc-push-pull] [junior] Callbacks: function pointer, virtual interface or std::function?
@short
A function pointer is the lightest but carries no data, so it only suits C-style APIs. A virtual interface suits a group of related events such as onOpen, onData and onClose. A std::function suits a single event, because it accepts lambdas with captures. The price is that it may allocate on the heap when the capture is large.
@detail
How much capture `std::function` stores without the heap depends on the library: in libstdc++ it is 16 bytes, and the type must be trivially copyable.

C++26 adds `std::function_ref`: it borrows and does not own, so it only suits parameters used during the call.
@follow How do you pass a member function as a callback? :: Wrap it in a lambda: `[this] { onClick(); }`, and make sure this is still alive when the callback runs.
@trap Ignoring the lifetime of what is captured.
@key
- function pointers carry no data
- an interface for a group of events
- std::function for one event
- may allocate on the heap

### [sp-observer] [middle] What needs care when implementing Observer in C++?
@short
The main problem is lifetime: a listener may be destroyed first, leaving a dangling raw pointer in the list. I return an RAII connection object that unregisters when destroyed, or hold a weak_ptr and lock it before calling. A callback may also unregister itself, so I iterate over a copy, and with several threads I never hold the lock while calling back.
@detail
The subject may also be destroyed before the listener, so the connection object must hold a `weak_ptr` to the list, not a raw pointer.
@follow Why not hold a shared_ptr to the listener? :: Because the list would keep it alive forever, and if the listener also holds the subject you get a reference cycle and a leak.
@trap Drawing only the class diagram without mentioning lifetime.
@key
- lifetime, dangling pointers
- RAII connection, weak_ptr
- iterate over a copy
- no lock while calling

### [oc-reentrancy] [middle] A callback disconnects itself while it is being called. What happens?
@short
If you iterate over the real list there are two bugs. The iterator is invalidated, and the function object that is running gets destroyed half-way, so everything it captured dangles. I iterate over a copy, so the function stays alive until it finishes, and before each call I check that the listener is still in the real list.
@detail
Copying the whole list of `std::function` on every notification can be expensive because captures are copied. You can keep the list in a `shared_ptr<const vector>` and replace the whole list on every change (*copy-on-write*). A notification then copies only one `shared_ptr`.
@follow What if a callback triggers a new event during the notification? :: Nested notifications make listeners see events in the wrong order. Put the new event in a queue and process it after the current one is done.
@trap Mentioning only the iterator and forgetting that the lambda itself is destroyed.
@key
- the iterator is invalidated
- the running lambda is destroyed
- iterate over a copy
- copy-on-write

### [oc-threads] [senior] In a multithreaded program, how do you guarantee that a callback no longer runs after disconnect?
@short
There is a gap: the notifying thread has copied the list and is about to call, and at that moment another thread disconnects and destroys the object. Copying and releasing the lock avoids deadlock but not this gap. I choose one of two: disconnect waits until a running callback finishes, or the callback holds a weak_ptr to the object and locks it before use.
@detail
The waiting approach must handle a disconnect called **from that very callback**, or it waits for itself forever: compare `std::this_thread::get_id()`.

The `weak_ptr` approach is simpler: once `lock()` succeeds, the object stays alive until the callback ends. Boost.Signals2 calls this *tracking*.

A third way: send every callback to a **single thread**, and connect and disconnect there too. Qt does this with `QueuedConnection`.
@follow Why is disconnecting in the base class destructor too late? :: Because the derived part is already destroyed by then. A callback on another thread could call into a half-destroyed object.
@trap "There is a mutex, so it is safe."
@key
- the gap after copying
- wait, or weak_ptr
- waiting for yourself
- one thread for callbacks

### [oc-event-queue] [senior] When do you move from direct calls to an event queue, and what does it cost?
@short
When slow listeners slow the sender down, when the two sides live on different threads, or when nested notifications break the order. The cost is that the flow is harder to follow, data must be copied into the event because the state will have changed, and I must decide what happens when the queue is full: wait, drop the oldest or drop the newest. Errors also no longer reach the sender.
@detail
Choose the full-queue policy by the kind of data: for mouse positions keep only the latest (*coalescing*); for trading orders you must wait and lose nothing.

At shutdown, state clearly whether the remaining work is processed or discarded.
@follow How do you debug such a system? :: Give every event an id and a creation time, log when it is sent and when it is handled, and watch the queue length. A steadily growing queue means the consumer cannot keep up.
@trap Using an unbounded queue.
@key
- decouples the two speeds
- copy data into the event
- a policy for a full queue
- harder to follow

## 7. Before you walk into the interview

**Five things to remember**

1. In C++, Observer is a question about **lifetime**: RAII connections or `weak_ptr`.
2. Iterate over a copy. Never hold a lock while calling back.
3. A Command is a task turned into an object. Without undo, use `std::function`.
4. Undo and redo are two stacks. A new action clears redo.
5. Event queues: copy the data, set a limit, and say what happens when it is full.

**Useful phrases**

| Term | How to use it |
|---|---|
| to subscribe | Listeners subscribe and get a connection object back. |
| to notify | The subject notifies its observers in order. |
| re-entrancy | Re-entrancy is a problem if a callback disconnects itself. |
| to queue up | Commands are queued up and executed later. |
| to revert | Each command knows how to revert itself. |

**Further reading:** [cppreference: std::function](https://en.cppreference.com/w/cpp/utility/functional/function) · [cppreference: std::weak_ptr](https://en.cppreference.com/w/cpp/memory/weak_ptr) · [Game Programming Patterns: Command](https://gameprogrammingpatterns.com/command.html)
