# map and unordered_map
@hook Both look up a value by its key. `map` keeps the keys in order with a balanced tree, `unordered_map` gives up the order in return for speed from a hash table.

## Overview

You have an address book: from a **name** you want the **phone number**. In a `vector` you would have to check one person after another, a million people means a million comparisons. There are two much faster ways:

- **A printed address book in alphabetical order.** Open it in the middle, compare, throw the wrong half away, repeat. A million people take about 20 comparisons. That is the idea of `std::map`.
- **A cabinet with many drawers.** Compute the drawer number from the name and open that drawer directly. That is `std::unordered_map`. Even faster, but the drawers follow no alphabet at all.

```map
std::map :: Keys always in order, thanks to a balanced tree.
std::unordered_map :: The key tells where the value is. Fast, no order.
Hash functions and collisions :: What if two keys land in the same drawer?
Load factor and rehashing :: When the cabinet gets crowded, switch to a bigger one.
Your own key types :: Using your struct as a key.
Sets and sorted vectors :: Two options that are often forgotten.
```

## 1. std::map

### What it is

`std::map<K, V>` holds pairs of keys and values that are **always sorted by key**. Finding, inserting and erasing are all O(log n). Every key appears only once.

### How to use it

```cpp run
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"pear", 3}, {"apple", 5}, {"melon", 1}};
    stock["kiwi"] = 8;                      // adds
    stock["apple"] = 6;                     // overwrites
    stock.erase("pear");

    for (const auto& [name, qty] : stock)   // always in key order
        std::cout << name << "=" << qty << " ";
    std::cout << "\n";

    auto it = stock.lower_bound("b");  // the first key that is not less than "b"
    std::cout << it->first << " " << stock.begin()->first << "\n";
}
```
```output
apple=6 kiwi=8 melon=1 
kiwi apple
```

The last two operations, searching for a range (`lower_bound`) and getting the smallest key (`begin()`), are things a hash table cannot do.

### Under the hood

All libraries use a **red-black tree**, a kind of binary search tree that balances itself:

```diagram rb-tree
1. All keys on the left are smaller than the node, all keys on the right are larger. The two colours are marks that help the tree keep its branches about equally long.
2. Finding `5`: greater than 4, so go right; less than 6, so go left. Every comparison drops about half of the tree.
3. Reading from left to right gives increasing order. That is why walking a `map` is always sorted.
4. Why not a plain tree? Insert increasing keys and it becomes one long chain, and a search becomes O(n).
```

Every element is **a separate node on the heap** with three pointers (parent, left, right), a colour and the pair of data. With a million elements a search passes about 20 nodes, and each of them may be a wait for RAM.

### When to use it

- You need ordered iteration, range searches, or the smallest or largest key.
- You need predictable time: `map` has no O(n) worst case.

### Common mistakes

**`operator[]` silently inserts.** Asking about a missing key creates it:

```cpp run
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"apple", 5}};
    if (stock["mango"] == 0)                // just added "mango" with the value 0
        std::cout << "no mango\n";
    std::cout << stock.size() << "\n";
}
```
```output
no mango
2
```

| How you look up | When the key is missing |
|---|---|
| `m[k]` | inserts a new element with a default value |
| `m.at(k)` | throws `std::out_of_range` |
| `m.find(k)` | returns `m.end()` |
| `m.contains(k)` (C++20) | returns `false` |

Because `[]` may insert, it cannot be called on a `const` `map`.

**Searching twice.** `if (m.contains(k)) use(m[k]);` walks down from the root two times. Once is enough: `if (auto it = m.find(k); it != m.end()) use(it->second);`.

**Wanting to change a key.** Keys are `const`, because changing one would break the order of the tree. Since C++17 you can take the node out with `extract`, change the key and `insert` it again.

## 2. std::unordered_map

### What it is

`std::unordered_map<K, V>` is a **hash table**. A number is computed from the key, the number gives the position of a drawer, and that drawer is opened directly. Finding, inserting and erasing are **O(1) on average** and O(n) in the worst case. There is no order.

### How to use it

```cpp run
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <unordered_map>

int main() {
    std::istringstream text("to be or not to be");
    std::unordered_map<std::string, int> count;
    for (std::string w; text >> w;) ++count[w];      // starts at 0 if missing
    std::cout << count["to"] << " " << count.size() << "\n";

    // copy to a map when the output must be ordered
    std::map<std::string, int> sorted(count.begin(), count.end());
    for (const auto& [w, n] : sorted) std::cout << w << "=" << n << " ";
    std::cout << "\n";
}
```
```output
2 4
be=2 not=1 or=1 to=2 
```

Here the fact that `[]` inserts is exactly what we want: a word seen for the first time is created with the value 0, and `++` makes it 1.

### Under the hood

```diagram hash-table
1. The table is an array of **buckets** (the drawers). Each bucket leads to the nodes that share its position.
2. Inserting the key `"cu"`: the hash function gives a number, and the remainder by the bucket count gives the position.
3. Bucket 3 already holds `"bo"`. This is a **collision**, and the new node is added to the chain.
4. When there is more than one element per bucket on average, the table allocates more buckets and redistributes every node. That is a **rehash**.
```

The next two parts look closely at steps 3 and 4.

### When to use it

When you only look up by key, have many elements and do not care about order. That covers most lookups.

### Common mistakes

**Relying on the iteration order.** It can change after every insertion and differs between libraries. A test that compares printed output will pass on some days and fail on others.

**Sharing it between threads.** Many threads **reading** together is safe. As soon as one thread writes, you need a lock. Careful: `m[key]` looks like a read but may insert an element, which is a **write**. Use `find` or `at` when you only read.

## 3. Hash functions and collisions

### What it is

A **hash function** turns a key into an integer. It has to do two things: always give the same number for the same key, and spread different keys evenly.

A **collision** is when two different keys land in the same bucket. It cannot be avoided completely, because there is a limited number of buckets and an endless number of keys. `unordered_map` lets a bucket hold several elements, linked in a chain.

### How to use it

How much does a good or bad hash function matter? Insert 1000 keys into two tables, one of them with a hash function that always returns 1:

```cpp run
#include <cstddef>
#include <iostream>
#include <unordered_map>

struct BadHash {
    // the same number for every key
    std::size_t operator()(int) const { return 1; }
};

template <class M>
std::size_t longest(const M& m) {  // how many elements the fullest bucket has
    std::size_t best = 0;
    for (std::size_t b = 0; b < m.bucket_count(); ++b)
        if (m.bucket_size(b) > best) best = m.bucket_size(b);
    return best;
}

int main() {
    std::unordered_map<int, int> good;
    std::unordered_map<int, int, BadHash> bad;
    for (int i = 0; i < 1000; ++i) good[i] = bad[i] = i;
    std::cout << longest(good) << " " << longest(bad) << "\n";
}
```
```output
1 1000
```

The second table still works correctly, but all 1000 elements share one bucket. Every search has to walk the whole chain: this is exactly the O(n) worst case.

### Under the hood

A search has three steps: compute the hash of the key, open the bucket, then compare the key with `==` against each element in the bucket. The last step is required, because equal hashes do not guarantee equal keys.

Computing the hash takes time too: for a string, every character has to be read. So with a few dozen elements a `map` or a `vector` can be faster.

### Common mistakes

**Combining two fields with a bare `^`.** `hash(x) ^ hash(y)` gives `(1, 2)` and `(2, 1)` the same number, and every point with `x` equal to `y` gives 0.

**Accepting keys from strangers.** An attacker can send masses of keys with deliberately equal hashes and slow a server down to O(n) per lookup (*hash flooding*). Protect yourself with a hash function that has a random component, such as SipHash, or use `std::map`.

## 4. Load factor and rehashing

### What it is

The **load factor** is the number of elements divided by the number of buckets, in other words the average number of elements per bucket. When it exceeds the limit (1.0 by default), the table asks for a larger array of buckets and redistributes every element. That is called **rehashing**.

### How to use it

```cpp run varies
#include <cstddef>
#include <iostream>
#include <unordered_map>

int main() {
    std::unordered_map<int, int> m;
    std::size_t last = 0;
    for (int i = 0; i < 1000; ++i) {
        m[i] = i;
        if (m.bucket_count() != last) std::cout << (last = m.bucket_count()) << " ";
    }
    std::cout << "\n";

    std::unordered_map<int, int> r;
    r.reserve(1000);                        // ask for enough buckets right away
    std::size_t before = r.bucket_count();
    for (int i = 0; i < 1000; ++i) r[i] = i;
    std::cout << (before == r.bucket_count()) << "\n";     // not a single rehash
}
```
```output
13 29 59 127 257 541 1109 
1
```

The first line shows every change of cabinet. Each one is about twice as large, so it is like a `vector`: a single rehash costs O(n) but is rare, and on average an insertion is still O(1).

### Under the hood

During a rehash the **nodes do not move**, they are only linked into new buckets. From this follows:

- **Pointers and references** to elements stay valid.
- **Iterators** go bad.

The price of that promise: every element has to be a separate node on the heap, so `unordered_map` is not cache friendly either. It just takes fewer steps than `map`.

### When to use it

If you know the number of elements, call `reserve(n)`. Lowering `max_load_factor` means fewer collisions but more memory. Only do it when you have measured a benefit.

### Common mistakes

**Keeping an iterator and then inserting.** The insertion may trigger a rehash and the iterator goes bad. Keeping a pointer to the value is fine.

## 5. Your own key types

### What it is

To use your struct as a key you have to answer the container's questions:

- `map` asks: "which one is smaller?". It needs `<`.
- `unordered_map` asks: "are these two equal?" and "what is the hash?". It needs `==` and a hash function.

One rule is mandatory: **two equal keys must have equal hashes**.

### How to use it

```cpp run
#include <compare>
#include <cstddef>
#include <functional>
#include <iostream>
#include <map>
#include <string>
#include <unordered_map>

struct Point {
    int x, y;
    // C++20: provides both < and ==
    auto operator<=>(const Point&) const = default;
};
struct PointHash {
    std::size_t operator()(const Point& p) const {
        std::size_t h = std::hash<int>{}(p.x);
        return h * 31 + std::hash<int>{}(p.y);  // (1, 2) differs from (2, 1)
    }
};

int main() {
    std::map<Point, std::string> a;                       // needs <
    std::unordered_map<Point, std::string, PointHash> b;  // needs == and a hash
    a[{1, 0}] = b[{1, 0}] = "east";
    a[{0, 1}] = b[{0, 1}] = "north";
    std::cout << a.begin()->second << " " << b.at({1, 0}) << "\n";
}
```
```output
north east
```

Before C++20 you had to write `operator<` or `operator==` yourself. For several fields the short way is `std::tie(x, y) < std::tie(o.x, o.y)`.

### Common mistakes

**The hash and `==` look at different things.** For example, `==` treats `"An"` and `"an"` as the same, but the hash function distinguishes upper and lower case. Two "equal" keys land in different buckets, and you cannot find what you have just inserted.

**A comparison for `map` that uses `<=`.** For a `map`, "neither is smaller" means equal. With `<=` a key is smaller than itself, the tree gets confused, and that is UB. Always use `<`.

## 6. Sets and sorted vectors

### What it is

- **`std::set`** and **`std::unordered_set`**: like the two maps above, but with keys only. Use them to ask "have I seen this before?".
- **`std::multimap`**, **`std::multiset`**: allow several elements with the same key.
- **A sorted `std::vector`** with binary search: not a lookup container by name, but it often beats both kinds of `map`.

### How to use it

```cpp run
#include <algorithm>
#include <iostream>
#include <unordered_set>
#include <vector>

int main() {
    std::unordered_set<int> seen;
    for (int x : {4, 7, 4, 9, 7})
        if (!seen.insert(x).second)  // insert tells whether it was already there
            std::cout << "again " << x << "\n";

    std::vector<int> v{30, 10, 20};
    std::sort(v.begin(), v.end());
    std::cout << std::binary_search(v.begin(), v.end(), 20) << "\n";
}
```
```output
again 4
again 7
1
```

### Under the hood

Why is a sorted `vector` fast? The number of steps is still log n as in a tree, but the data is contiguous: the last steps happen inside a single cache line. It is much more compact too. One node of a `map<int, int>` in GCC takes 40 bytes for 8 bytes of data, not counting the allocator's share. In a `vector` it is just 8 bytes.

### When to use it

For data that is loaded once and then mostly read (a configuration table, a dictionary), or when there are only a few dozen elements.

### Common mistakes

**Inserting one element at a time into a sorted `vector`.** Every insertion shifts what follows, O(n²) in total. Add everything first and `sort` once.

## 7. Putting it together

| | `map` | `unordered_map` | sorted `vector` |
|---|---|---|---|
| Structure | red-black tree | hash table with chains | contiguous array |
| Find | O(log n) | O(1) on average, O(n) worst case | O(log n), very cache friendly |
| Insert, erase | O(log n) | O(1) on average | O(n) |
| Ordered iteration | yes | no | yes |
| The key needs | `<` | `==` and a hash | `<` |
| After an insertion | everything stays valid | iterators go bad on a rehash | goes bad |

**How do you choose?** Order or range searches: `map`. Lookups by key only: `unordered_map`. Load once, then read: a sorted `vector`.

**Four ways to insert:**

| You write | When the key exists |
|---|---|
| `m[k] = v` | overwrites. The value needs a default constructor |
| `m.insert({k, v})` | keeps the old value |
| `m.insert_or_assign(k, v)` | overwrites |
| `m.try_emplace(k, ...)` | keeps the old value and does not build an unnecessary one |

`try_emplace` fits when the value is expensive or can only be moved, like a `unique_ptr`.

**An example that uses both kinds.** A list of users needs two lookups: by id it must be fast, by name it must be ordered.

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <unordered_map>

struct User { std::string name; int age; };

class Directory {
    std::unordered_map<int, User> byId;      // by id: order does not matter
    std::map<std::string, int> byName;       // by name: order matters
public:
    bool add(int id, const std::string& name, int age) {
        auto [it, added] = byId.try_emplace(id, User{name, age});
        if (added) byName[name] = id;
        return added;                        // an existing id is not overwritten
    }
    // find instead of [], so the function can be const
    const User* find(int id) const {
        auto it = byId.find(id);
        return it == byId.end() ? nullptr : &it->second;
    }
    void printFrom(const std::string& start) const {
        for (auto it = byName.lower_bound(start); it != byName.end(); ++it)
            std::cout << it->first << " ";
        std::cout << "\n";
    }
};

int main() {
    Directory d;
    d.add(7, "Minh", 30);
    d.add(3, "An", 25);
    d.add(9, "Chi", 41);
    std::cout << d.add(3, "Other", 1) << " " << d.find(3)->name << " "
              << (d.find(5) == nullptr) << "\n";
    d.printFrom("B");                        // the names from B onwards
}
```
```output
0 An 1
Chi Minh 
```

`find` returns a pointer to an element inside `byId`. The pointer stays valid when other people are added, because a rehash does not move the nodes. Change `byId` to a `vector` and that promise is gone.

## 8. Interview questions

### [mh-diff] [fresher] What is the difference between map and unordered_map?
@short
map keeps its keys sorted, using a balanced tree, with O(log n) lookup. unordered_map uses a hash table, has no order, and looks up in constant time on average but linear time in the worst case. If I need order or range queries I choose map; if I only look up by key I choose unordered_map.
@detail
Add the requirements on the key: `map` needs `<`, `unordered_map` needs `==` and a hash function.

Built-in types and `std::string` already have `std::hash`. For your own structs, and even for `std::pair`, you have to provide one.
@follow So should you always use unordered_map for speed? :: No. With few elements, a map or a sorted vector can be faster, because computing the hash takes time too, especially for long strings. A map also has no O(n) worst case and iterates in a stable order.
@trap Saying "unordered_map is always O(1)".
@key
- map is ordered, unordered_map is not
- balanced tree O(log n) versus hash table O(1) average
- unordered_map is O(n) in the worst case
- says when to choose each

### [mh-bracket] [fresher] How do `m[key]`, `m.at(key)` and `m.find(key)` differ?
@short
m[key] inserts a default value if the key is missing. at throws an out_of_range exception. find returns an iterator, which equals end() if the key is not there. When I only want to check, I use find or contains, so I do not grow the map by accident.
@detail
`[]` is handy for counting: `++count[word];` works because a new `int` starts at 0.

`[]` requires V to be default-constructible and the map not to be `const`.
@follow How would you count how often each word appears? :: `std::unordered_map<std::string, int> c; for (std::string w; std::cin >> w;) ++c[w];`. If the output must be sorted, use std::map instead.
@trap Using `if (m[key])` to test whether a key exists.
@key
- [] inserts when the key is missing
- at throws an exception
- find returns end()
- [] does not work on a const map

### [mh-tree] [junior] What is std::map implemented with, and why not a plain binary search tree?
@short
Most libraries use a red-black tree, which is a self-balancing binary search tree. If you insert ascending keys into a plain tree, it turns into one long list and lookups become linear. A red-black tree keeps its height around log n, so it guarantees O(log n).
@detail
The standard only specifies the complexity; it does not require a red-black tree.

Compared with an AVL tree, a red-black tree is less strictly balanced: lookups are slightly slower, but insertions and deletions need fewer rotations.
@follow Why do databases use B-trees instead of red-black trees? :: A B-tree keeps many keys in one node, so it has few levels, and each disk read or cache line brings in many keys. A binary tree has one key per node.
@trap Saying "map uses a hash table, like a Python dictionary".
@key
- red-black tree, a self-balancing search tree
- a plain tree can degenerate into an O(n) list
- height of log n guarantees O(log n)

### [mh-collision] [junior] What is a hash collision and how does unordered_map handle it?
@short
It is when two different keys land in the same bucket. unordered_map chains the elements of a bucket together and compares the keys with == when searching. A good hash keeps the chains short, so lookup is constant time on average. If every key lands in one bucket, it becomes linear.
@detail
There are two common approaches:

- **Chaining**: `std::unordered_map` does this.
- **Open addressing**: on a collision, look for the next free slot. The data is contiguous, so it is better for the cache. `absl::flat_hash_map` does this, at the price of references becoming invalid on a rehash.
@follow Can an attacker exploit collisions? :: Yes. Sending many keys that deliberately share a hash slows each lookup down to O(n). Defend with a randomly keyed hash function such as SipHash, or use std::map.
@trap Saying "on a collision the old value is overwritten".
@key
- two different keys in the same bucket
- chaining and comparison with ==
- O(n) in the worst case

### [mh-rehash] [middle] What are load factor and rehashing, and how do they affect iterators?
@short
The load factor is the number of elements divided by the number of buckets. When it goes over the limit, which is 1 by default, the table allocates more buckets and redistributes everything. That is a rehash, and it costs O(n). It invalidates iterators, but not pointers or references to elements, because the nodes do not move.
@detail
If you know the count in advance, call `reserve(n)`. It works out how many buckets are needed from the load factor. `rehash(n)`, in contrast, takes the bucket count directly.

In a latency-sensitive system, one rehash of a large table can cause a visible pause.
@follow Should you lower max_load_factor? :: It reduces collisions but uses more memory and may be worse for the cache. Change it only if a measurement shows a benefit.
@trap Saying "a rehash invalidates references too". That is true of open addressing, not of `std::unordered_map`.
@key
- load factor = elements / buckets
- above the limit it rehashes in O(n)
- iterators become invalid, references stay valid
- reserve avoids it

### [mh-custom-key] [middle] What do you need to use your own struct as a key?
@short
For map, an operator< or a custom comparator that forms a strict ordering. For unordered_map, an operator== and a hash function. Equal keys must have equal hashes. Since C++20, I default operator<=> or operator== to keep it short.
@detail
Comparing several fields before C++20: `return std::tie(a.x, a.y) < std::tie(b.x, b.y);`.

*Strict weak ordering* means that nothing is less than itself and that the relation is transitive. Writing `<=` instead of `<` breaks it, which is UB.
@follow Can you modify a key after inserting it in a map? :: Not directly, because the key is const. Changing it would break the tree's order. Since C++17 you can take the node out with `extract`, change the key and `insert` it back without allocating.
@trap Saying "you just need to overload ==" for both.
@key
- map needs < or a comparator
- unordered_map needs == and a hash
- equal keys have equal hashes
- strict weak ordering

### [mh-insert] [middle] How do insert, operator[], emplace and try_emplace differ?
@short
insert and try_emplace do not overwrite an existing key, while m[k] = v and insert_or_assign do. m[k] = v has to create a default value first and then assign to it. try_emplace does not build the value if the key exists, so it suits values that are expensive or are unique_ptrs.
@detail
`emplace` may build the node first, then find that the key exists and throw it away, so arguments you moved in can be lost. `try_emplace` guarantees it does not touch its arguments when the key already exists.

`insert` returns a `pair<iterator, bool>`; the `bool` tells you whether something was inserted.
@follow What is the shortest way to "insert if missing and get a reference"? :: `auto& ref = m.try_emplace(k).first->second;`, or simply `m[k]` when a default value is good enough.
@trap Saying "insert overwrites the old value".
@key
- insert and try_emplace do not overwrite
- [] and insert_or_assign overwrite
- [] needs a default-constructible value
- try_emplace does not build an unused value

### [mh-sorted-vector] [senior] When does a sorted vector beat both map and unordered_map?
@short
When the data is built once and then mostly read, or when there are few elements. A vector is contiguous, so it uses the cache well, spends no pointers per node, and is very fast to scan. Binary search is O(log n), but each step is cheap. The price is O(n) insertion and removal in the middle.
@detail
The usual pattern: `push_back` everything, `sort`, remove duplicates with `unique`, then look up with `lower_bound`.

C++23 has `std::flat_map`, which does exactly this; before that there was `boost::flat_map`.

With a few dozen elements, a linear scan of an unsorted vector can be faster still, because its branches are easy to predict and it can be vectorized.
@follow How much does the memory differ? :: With 64-bit GCC, a `map<int, int>` node has 32 bytes of tree data plus 8 bytes of payload, before the allocator's overhead. A vector needs only 8 bytes per pair.
@trap Comparing only Big-O without mentioning the ratio of reads to writes.
@key
- mostly read, rarely changed, or small data
- contiguous, so cache-friendly and compact
- O(n) insertion and removal
- mentions lower_bound or flat_map

### [mh-concurrent] [senior] What if several threads read and write one unordered_map?
@short
Any number of threads can read at the same time. But if one thread writes while another accesses the map, that is a data race, so undefined behavior. Even m[key] used for reading can be a write. I protect it with a mutex, or a shared_mutex when reads dominate, and split it into several maps with separate locks if contention is high.
@detail
**Sharding:** keep N maps, each with its own mutex, and choose one by the key's hash. Two threads wait for each other only when they hit the same shard.

Be careful: returning a reference out of the locked region is a bug, because another thread may erase that element. Return a copy or a `shared_ptr`.

A `shared_mutex` costs more than a plain mutex, so for very short critical sections it may not be faster.
@follow What if two threads write to two different keys that already exist? :: If they only modify the values through `find` or `at`, without inserting or erasing, the two values are separate objects, so there is no race. With `[]` there is no such guarantee.
@trap Saying "different keys are always safe".
@key
- read-only access is safe
- any write needs synchronization
- operator[] may be a write
- shared_mutex or sharding

## 9. Before you walk into the interview

**Five things to remember**

1. `map` is ordered and O(log n); `unordered_map` is O(1) **on average**.
2. `m[k]` may insert an element.
3. Equal keys must have equal hashes.
4. A rehash invalidates iterators, not references.
5. Small or read-only data: consider a sorted `vector`.

**Useful phrases**

| Term | How to use it |
|---|---|
| hash collision | Two keys in the same bucket cause a collision. |
| load factor | It rehashes when the load factor exceeds one. |
| red-black tree | std::map is usually a red-black tree. |
| worst case | The worst case is linear. |
| lookup | Lookups are constant time on average. |

**Further reading:** [std::map](https://en.cppreference.com/w/cpp/container/map) · [std::unordered_map](https://en.cppreference.com/w/cpp/container/unordered_map) · [std::hash](https://en.cppreference.com/w/cpp/utility/hash)
