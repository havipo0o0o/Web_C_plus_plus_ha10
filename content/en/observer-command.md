# Observer and Command
@hook Observer answers "who needs to know when this happens?" and Command answers "how do I store a task to run later, or in reverse?". In C++ both go wrong in the same place: a callback runs after the object it needs has died.

## 1. Definition and how it works

- **Observer**: one side (the *subject*) keeps a list of listeners (*observers*) and calls each one when something happens. The subject does not know who they are.
- **Command**: wraps a task in an **object**. It can then be queued, logged, sent to another thread, or undone.

Qt's signals and slots, button callbacks, event loops, thread pools and the Undo button are all these two patterns.

```diagram observer-lifetime
1. The `Subject` holds pointers to two listeners and calls them in turn.
2. `B` is destroyed without unregistering. The list still holds its old address.
3. The next notification enters freed memory: a use-after-free.
4. The fix: `connect` returns a `Connection` object. When `B` dies, its `Connection` dies too and unregisters.
```

### Observer with RAII connections

```cpp run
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
        Connection(Connection&&) = default;           // the source weak_ptr is empty after the move
        ~Connection() { if (auto s = slots_.lock()) s->erase(id_); }
    private:
        std::weak_ptr<Slots> slots_;                  // fine even if the Button dies first
        int id_;
    };
    [[nodiscard]] Connection onClick(std::function<void()> f) {
        slots_->emplace(next_, std::move(f));
        return Connection(slots_, next_++);
    }
    void click() {
        auto copy = *slots_;                          // callbacks may add or remove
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
    }                                                 // beep disconnects itself here
    b.click();
    std::cout << "\n";
}
```
```output
save beep 
save 
```

`[[nodiscard]]` matters a lot: if the returned value is ignored, the connection is destroyed at once and the callback never runs.

### Command with undo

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
    void undo() override { doc_.erase(doc_.size() - text_.size()); }   // keeps enough to reverse it
private:
    std::string& doc_;
    std::string text_;
};

int main() {
    std::string doc;
    std::vector<std::unique_ptr<Command>> done;
    auto run = [&](std::unique_ptr<Command> c) { c->execute(); done.push_back(std::move(c)); };
    run(std::make_unique<Append>(doc, "Hello"));
    run(std::make_unique<Append>(doc, " world"));
    std::cout << doc << "\n";
    done.back()->undo();
    done.pop_back();
    std::cout << doc << "\n";
}
```
```output
Hello world
Hello
```

Without undo, a `std::function<void()>` or `std::move_only_function` (C++23) already is a Command. The task queue of a thread pool is simply `queue<function<void()>>`.

### Under the hood: synchronous or asynchronous

- **Synchronous** (called inside `notify`): a slow listener slows down the subject, and its exceptions travel back into the subject.
- **Asynchronous** (put in a queue): the subject moves on at once, but by the time the callback runs **the state has changed** and the object may be gone. So copy the data into the event instead of passing a reference.

## 2. Usage and pitfalls

- Send the data with the event (*push*) when it is small. Send "something changed" and let listeners ask (*pull*) when it is large or each one needs a different part.
- Document which thread runs the callback, whether the order is guaranteed, and whether a callback may disconnect.
- A task queue should have a **limit**. If producers are faster than consumers, memory grows forever.

### Mistake 1: a lambda captures this and the object dies

```cpp bad
void Panel::init(Button& b) {
    b.onClickForever([this] { refresh(); });   // Panel dies, Button still calls it
}
```

Keep the `Connection` as a member of `Panel`, and declare it **last** so that it is destroyed **first**, before the members the callback uses.

### Mistake 2: holding a lock while calling back

The callback calls `connect` or `disconnect`: it locks against itself and deadlocks. Copy the list under the lock, release it, then call.

### Mistake 3: changing the list while iterating

`push_back` or `erase` on the `vector` being iterated invalidates the iterator. Iterate over a copy, or mark entries and remove them later.

### Mistake 4: undo that does not restore the old state

Undoing a "delete" without having stored the deleted text is impossible. A command must save the **old state** when it executes, not when it is created.

### Mistake 5: event loops that never end

A changes and tells B, B changes A back, and so on forever. Notify only when the value **really differs** from the old one.

## 3. Comparison

| | Raw pointer | `weak_ptr` | RAII connection |
|---|---|---|---|
| Listener dies first | UB | can be skipped | unregisters itself |
| Requires | remembering to unregister | listeners held in a `shared_ptr` | keeping the connection object |
| Works with lambdas | no | awkward | yes |
| Cleans the list | by hand | while notifying | at destruction |

| | Observer | Event queue / pub-sub |
|---|---|---|
| The sender knows the listeners | yes | no, there is a broker |
| Called | immediately | later |
| Across processes | no | yes, e.g. MQTT, ZeroMQ |
| Following the flow | fairly easy | harder |

| | Command class | `std::function` |
|---|---|---|
| Undo | yes | no |
| Name, logging, saving to a file | easy | hard |
| Code to write | more | one lambda |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
