# map and unordered_map
@hook Both look up a value by key. A `map` keeps its keys in order with a balanced tree; an `unordered_map` gives up order in exchange for speed, using a hash table.

## 1. Definition and how it works

- **`std::map<K, V>`**: key-value pairs sorted by key. Find, insert and erase are all O(log n). In practice it is a **red-black tree**.
- **`std::unordered_map<K, V>`**: a hash table. Find, insert and erase are O(1) on average and O(n) in the worst case. There is no order.
- `set` and `unordered_set` work the same way, without a value attached.

### Under the hood: map

Every element is a heap node holding pointers to its parent, left child and right child, a colour, and the data pair. A red-black tree balances itself, so its height is at most about 2·log₂(n). With 1 million elements a lookup visits about 20 nodes, and each one may be a cache miss.

### Under the hood: unordered_map

```diagram hash-table
1. The table is an array of **buckets**. Each bucket leads to the nodes that share its position.
2. Inserting the key `"cu"`: the hash function gives a number, and the remainder by the bucket count gives the position.
3. Bucket 3 already holds `"bo"`. This is a **collision**, and the new node is added to the chain.
4. When there is more than one element per bucket on average, the table allocates more buckets and redistributes every node. That is a **rehash**.
```

**Load factor** = number of elements / number of buckets. By default the table rehashes when it exceeds 1.0. A rehash costs O(n) but is rare, so insertion is still amortized O(1) on average.

The C++ standard requires each element to live in its own node, so references survive a rehash. That makes `unordered_map` cache-unfriendly too; it just takes fewer steps than `map`.

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <unordered_map>

int main() {
    std::map<std::string, int> m{{"mit", 3}, {"cam", 5}, {"oi", 1}};
    for (const auto& [name, qty] : m) std::cout << name << "=" << qty << " ";
    std::cout << "\n";

    std::unordered_map<std::string, int> u(m.begin(), m.end());
    std::cout << u.at("cam") << " " << u.count("xoai") << "\n";
}
```
```output
cam=5 mit=3 oi=1 
5 0
```

## 2. Usage and pitfalls

- You need **ordered** iteration, range searches (`lower_bound`) or the smallest key: `map`.
- You only need fast lookup by key: `unordered_map`.
- Few elements, or built once and then only read: a sorted `vector` with binary search is often faster than both.
- You know the count in advance: call `reserve(n)` on the `unordered_map` to avoid rehashing.

### Mistake 1: `operator[]` silently inserts

```cpp run
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"cam", 5}};
    if (stock["xoai"] == 0) std::cout << "none\n";   // this inserted "xoai"
    std::cout << stock.size() << "\n";
}
```
```output
none
2
```

If you only want to check, use `find`, `contains` (C++20) or `at`. Because `[]` may insert, it cannot be called on a `const` map.

### Mistake 2: looking up twice

`if (m.contains(k)) use(m[k]);` searches twice. Once is enough:

```cpp good run
#include <iostream>
#include <map>

int main() {
    std::map<int, int> m{{1, 10}};
    if (auto it = m.find(1); it != m.end())
        std::cout << it->second << "\n";
}
```
```output
10
```

### Mistake 3: a custom key with no hash or a wrong comparison

A `map` needs `<`. An `unordered_map` needs `==` **and** a hash function. One rule is mandatory: **equal keys must have equal hashes**. Break it and you will not find an element you just inserted.

```cpp run
#include <iostream>
#include <unordered_map>

struct Point {
    int x, y;
    bool operator==(const Point&) const = default;
};
struct PointHash {
    std::size_t operator()(const Point& p) const {
        std::size_t h = std::hash<int>{}(p.x);
        return h ^ (std::hash<int>{}(p.y) + 0x9e3779b9 + (h << 6) + (h >> 2));
    }
};

int main() {
    std::unordered_map<Point, const char*, PointHash> name;
    name[{0, 0}] = "origin";
    std::cout << name.at({0, 0}) << "\n";
}
```
```output
origin
```

Do not write a bare `hash(x) ^ hash(y)`: `(1, 2)` and `(2, 1)` would collide, and every point with x equal to y would give 0.

## 3. Comparison

| | map | unordered_map | sorted vector |
|---|---|---|---|
| Structure | red-black tree | hash table with chaining | contiguous array |
| Find | O(log n) | O(1) average, O(n) worst | O(log n), cache-friendly |
| Insert, erase | O(log n) | O(1) average | O(n) |
| Ordered iteration | yes | no | yes |
| Key requirements | `<` | `==` and a hash | `<` |
| Iterators after insert | still valid | invalid if it rehashes, references fine | invalid |

| How you insert | If the key exists |
|---|---|
| `m[k] = v` | overwrites (V must be default-constructible) |
| `insert({k, v})` | keeps the old value |
| `insert_or_assign(k, v)` | overwrites, V need not be default-constructible |
| `try_emplace(k, args...)` | keeps the old value and does not build an unused V |

## 4. Interview questions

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

## 5. Before you walk into the interview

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
