# Operator overloading and friend
@hook Writing `operator<<`, `operator==` and `operator++` for your own class is a very common live-coding task. Explaining why one is a member and another a free function puts you at junior level or above.

## Overview

With `int` you write `a + b`, `a == b`, `std::cout << a`. With your own class that does not work by default: the compiler has no idea what adding two fractions means.

**Operator overloading** is how you teach it: you write a function with a special name, such as `operator+`, and from then on `a + b` calls that function.

Most of your operators will be functions **outside** the class that still need to read its `private` data. That is what the word `friend` is for, which is why the two topics always come together.

```map
Operators are functions :: a + b is just another way to write a function call.
friend :: Let one outside function or class see the private part.
Arithmetic and comparison :: Write += and derive +, write == and <=> and let the compiler do the rest.
Printing and reading :: operator<< and operator>>: why they are free functions and must return the stream.
Increment, index, call, arrow :: Prefix and postfix ++, [], () and -> for iterators, containers and smart pointers.
Conversions and literals :: explicit, operator bool, and writing 5_km.
```

## 1. Operators are functions

### What it is

When at least one operand is a class (or an enum), the compiler turns the expression into a function call. The function can live in two places:

| You write | As a member | As a free function |
|---|---|---|
| `a + b` | `a.operator+(b)` | `operator+(a, b)` |
| `-a` | `a.operator-()` | `operator-(a)` |
| `a == b` | `a.operator==(b)` | `operator==(a, b)` |
| `a[i]` | `a.operator[](i)` | not allowed |

You **cannot** change precedence (`*` always binds tighter than `+`), the number of operands, or the meaning for built-in types (`1 + 2` is always 3). Nor can you invent new operators such as `**`.

```diagram operator-chain
1. `std::cout << a << b` is read from left to right.
2. First the compiler calls `operator<<(std::cout, a)`.
3. That function prints `a` and **returns `std::cout` itself**.
4. The result becomes the left side of the next print. Had it returned `void`, the chain would break right here.
```

### How to use it

```cpp run
#include <iostream>

struct Vec {
    double x = 0, y = 0;
    Vec operator-() const { return {-x, -y}; }  // one operand: a member
};

// two equal operands: a free function
Vec operator+(Vec a, Vec b) { return {a.x + b.x, a.y + b.y}; }
Vec operator*(double k, Vec v) { return {k * v.x, k * v.y}; }

int main() {
    Vec a{1, 2}, b{3, 4};
    Vec c = a + 2 * b;  // operator+(a, operator*(2, b))
    Vec d = operator+(a, -b);  // calling it by name works too
    std::cout << c.x << " " << c.y << "\n" << d.x << " " << d.y << "\n";
}
```
```output
7 10
-2 -2
```

### Under the hood

Nothing special happens at run time: it is an ordinary function call. A small one like the `operator+` above is inlined, so adding two `Vec`s is just two floating-point additions.

### When to use it

When the operator does **what the reader expects**: complex numbers, fractions, matrices, time, money, smart pointers, iterators. If you have to explain what `+` means, use a name instead: `merge(a, b)` beats `a + b` for combining two configurations.

### Common mistakes

**Overloading `&&`, `||` or the comma.** The built-in `&&` stops as soon as the left side is false (short-circuit). Yours is a function, so **both sides are always evaluated**. With your type, `p && p->ok()` crashes when `p` is empty.

**Letting `a + b` modify `a`.** Readers trust that addition leaves its operands alone. Changing in place is the job of `+=`.

## 2. friend

### What it is

`friend` is the **class** saying: "this function is not a member of mine, but I let it touch my `private` part". The class **hands out** that right; nobody outside can claim it.

Three facts that interviewers ask about:

- **not mutual**: A befriending B does not make A a friend of B;
- **not transitive**: a friend of a friend is not a friend;
- **not inherited**: a friend of the base is not a friend of the derived class.

### How to use it

```cpp run
#include <iostream>
#include <string>

class Account {
    std::string owner;
    int balance;
    friend class Auditor;  // the whole Auditor class may read
public:
    Account(std::string o, int b) : owner(std::move(o)), balance(b) {}

    // defined inside the class, yet still a free function without this
    friend bool operator==(const Account& a, const Account& b) {
        return a.owner == b.owner && a.balance == b.balance;
    }
};

class Auditor {
public:
    static int total(const Account& a, const Account& b) { return a.balance + b.balance; }
};

int main() {
    Account a("An", 10), b("Binh", 20);
    std::cout << (a == a) << (a == b) << " " << Auditor::total(a, b) << "\n";
    // std::cout << a.balance;  // error: main is not a friend
}
```
```output
10 30
```

An `operator==` written inside the class like this is called a **hidden friend**. The compiler finds it only when one operand is an `Account`, so it never interferes with other comparisons, and error messages list fewer candidates.

### Under the hood

`friend` exists only at compile time. It adds no data, does not change the object size and costs nothing at run time.

### When to use it

- Binary operators that need private data: `operator==`, `operator<<`.
- Two classes designed as a pair in the same file, like `List` and `List::Iterator`.

### Common mistakes

**Using `friend` so tests can poke at the internals.** Tests should go through the `public` part. If they need the internals a lot, the class is doing too much.

**Claiming `friend` breaks encapsulation.** Not really: it is written inside the class, so the class still decides. Adding `getBalance()` for the whole world opens up more.

## 3. Arithmetic and comparison

### What it is

One habit keeps the code short and always consistent:

- write `operator+=` as a **member** that changes the object and returns `*this`;
- write `operator+` as a **free function** that takes the left side **by value** and reuses `+=`.

For comparisons, since C++20 two functions are enough: `operator==` and `operator<=>`. The `<=>` operator (nicknamed the **spaceship**) answers three questions at once: less, equal or greater. The compiler derives `!=`, `<`, `<=`, `>` and `>=` from them.

### How to use it

```cpp run
#include <compare>
#include <iostream>
#include <set>

class Money {
    long long cents = 0;
public:
    explicit Money(long long c) : cents(c) {}
    // in place
    Money& operator+=(const Money& o) { cents += o.cents; return *this; }
    // a is a copy
    friend Money operator+(Money a, const Money& b) { return a += b; }
    auto operator<=>(const Money&) const = default;  // memberwise
    long long value() const { return cents; }
};

int main() {
    Money a(150), b(250);
    Money c = a + b + Money(1);
    std::cout << c.value() << "\n";
    std::cout << (a < b) << (a == b) << (a != b) << (a >= b) << "\n";
    std::set<Money> s{b, a, a};  // set needs <, and we have it
    std::cout << s.size() << " " << s.begin()->value() << "\n";
}
```
```output
401
1010
2 150
```

`= default` compares the members in declaration order and stops at the first difference. It also generates `operator==`.

Before C++20 the shortest way was to borrow `std::tie`:

```cpp run
#include <iostream>
#include <string>
#include <tuple>

struct Person {
    std::string last, first;
    int age;
    friend bool operator<(const Person& a, const Person& b) {
        return std::tie(a.last, a.first, a.age) < std::tie(b.last, b.first, b.age);
    }
};

int main() {
    Person a{"Le", "An", 30}, b{"Le", "Binh", 20};
    // same last name: compare the first name
    std::cout << (a < b) << (b < a) << "\n";
}
```
```output
10
```

### Under the hood

`<=>` returns a small object of about one byte. Its type tells you the kind of comparison: `std::strong_ordering` for integers and strings, and `std::partial_ordering` for floating point, because `NaN` is neither less than, equal to nor greater than anything.

### Common mistakes

**Making `operator+` a member.** Then `money + 5` may work through an implicit conversion while `5 + money` does not, because the number `5` has no member functions. A free function treats both sides alike.

**Forgetting `const`.** A member `bool operator==(const T& o)` without the final `const` cannot compare constant objects, and many STL algorithms will not compile.

**An inconsistent `operator<`.** If both `a < b` and `b < a` can be true, `std::sort` and `std::map` are UB: see [iterators and algorithms](#/en/l/iterators-algorithms).

## 4. Printing and reading

### What it is

In `std::cout << acc` the left side is a `std::ostream`, not your class. A member function would have to be added to `std::ostream`, and you cannot edit the standard library. That leaves one option: a **free function**, usually a `friend`.

### How to use it

```cpp run
#include <iostream>
#include <sstream>

class Point {
    int x = 0, y = 0;
public:
    Point() = default;
    Point(int a, int b) : x(a), y(b) {}

    friend std::ostream& operator<<(std::ostream& os, const Point& p) {
        // print to os, not to std::cout
        return os << "(" << p.x << ", " << p.y << ")";
    }
    friend std::istream& operator>>(std::istream& is, Point& p) {
        int a, b;
        if (is >> a >> b) p = Point(a, b);  // change p only if both reads worked
        return is;
    }
};

int main() {
    Point p(1, 2);
    std::cout << p << " " << Point(3, 4) << "\n";

    std::istringstream in("7 8 x");
    // stops at the end or at bad input
    while (in >> p) std::cout << "read " << p << "\n";
}
```
```output
(1, 2) (3, 4)
read (7, 8)
```

### Under the hood

Four details in the signature, each there for a reason:

1. `std::ostream&` rather than `std::ofstream`: so it works with the screen, files and `std::ostringstream`.
2. A reference: streams **cannot be copied**.
3. `const Point&`: printing must not change the object, and temporaries must be printable.
4. Returning the stream: so another `<<` can follow, and so that `while (in >> p)` can ask "is it still good".

### Common mistakes

**Printing to `std::cout` inside the function.** Then `file << p` prints to the screen instead.

**Adding a `"\n"` at the end.** The caller decides where the line ends, not your class.

**Derived classes not printing their own part.** `operator<<` is not virtual. Let it call a virtual `print(os)` and derived classes can change it.

## 5. Increment, index, call, arrow

### What it is

This group makes your object **look like a pointer, an array or a function**:

| Written as | Used by | Must be a member? |
|---|---|---|
| `++x`, `x++` | iterators, counters | usually |
| `a[i]` | `vector`, `map` | yes |
| `f(x)` | functor, lambda | yes |
| `p->m`, `*p` | smart pointer, iterator | `->` must |

`++x` and `x++` need two different functions with the same name, `operator++`. C++ tells them apart with a trick: the postfix version takes an extra `int` parameter that is **never used**.

### How to use it

```cpp run
#include <iostream>

class Counter {
    int n = 0;
public:
    Counter& operator++() { ++n; return *this; }  // ++c: increment, return itself
    // c++: return the old copy
    Counter operator++(int) { Counter old = *this; ++*this; return old; }
    int get() const { return n; }
};

int main() {
    Counter c;
    std::cout << (++c).get() << (c++).get() << c.get() << "\n";
    ++++c;  // a reference, so it chains
    std::cout << c.get() << "\n";
}
```
```output
112
4
```

The postfix version has to copy the old value. For an `int` that is nothing, for a heavy iterator it is real work. That is why `++it` is the better habit.

`[]` needs **two versions**, one for ordinary objects and one for `const` objects:

```cpp run
#include <cstddef>
#include <iostream>
#include <vector>

class Grid {
    std::size_t w;
    std::vector<int> data;
public:
    Grid(std::size_t h, std::size_t w_) : w(w_), data(h * w_) {}
    // read and write
    int& operator()(std::size_t r, std::size_t c) { return data[r * w + c]; }
    // read only
    int  operator()(std::size_t r, std::size_t c) const { return data[r * w + c]; }
    // g[r][c]: hand out one row
    int*       operator[](std::size_t r) { return &data[r * w]; }
    const int* operator[](std::size_t r) const { return &data[r * w]; }
};

int sum(const Grid& g) { return g(0, 0) + g[1][2]; }  // uses the const versions

int main() {
    Grid g(2, 3);
    g(0, 0) = 5;
    g[1][2] = 7;
    std::cout << sum(g) << "\n";
}
```
```output
12
```

Before C++23 `[]` takes only **one** index, so matrices often use `g(r, c)`. Since C++23 you can write `g[r, c]`.

### Under the hood

`p->m` is the odd one: the compiler calls `p.operator->()`, gets a pointer back, and applies `->` to the result again by itself. That is why `unique_ptr` only has to return the raw pointer inside.

### Common mistakes

**Returning a reference to a local from `c++`.** `Counter& operator++(int)` that returns `old` hands out a dangling reference. The postfix version always returns **by value**.

**Writing only the non-`const` `[]`.** A function that takes a `const Grid&` cannot read anything.

## 6. Conversions and literals

### What it is

A class can teach the compiler conversions in both directions:

- **from another type to the class**: a constructor with one parameter;
- **from the class to another type**: a function `operator T()`, written without a return type.

The word `explicit` in front of either one forbids the **implicit** conversion.

### How to use it

```cpp run
#include <iostream>

class File {
    int fd;
public:
    explicit File(int f) : fd(f) {}
    explicit operator bool() const { return fd >= 0; }         // is it usable
};

// the base unit is metres
constexpr double operator""_km(long double v) { return static_cast<double>(v) * 1000; }
constexpr double operator""_m(long double v) { return static_cast<double>(v); }

int main() {
    File ok(3), broken(-1);
    if (ok) std::cout << "ok\n";  // explicit is still allowed inside if
    if (!broken) std::cout << "broken\n";
    // int n = ok + 1;  // an error, which is what we want

    std::cout << 1.5_km + 20.0_m << "\n";
}
```
```output
ok
broken
1520
```

### Under the hood

`explicit operator bool` has an exception built into the standard: in `if`, `while`, `!`, `&&`, `||` and `?:` the compiler still calls it for you. This is called a **contextual** conversion.

### Common mistakes

**`operator bool` without `explicit`.** Then `file + 1`, `file1 == file2` and `std::cout << file` all compile, because `bool` converts silently to `int`. Two different files compare "equal" merely because both are open.

**A one-parameter constructor without `explicit`.** With `void send(Buffer b);`, the call `send(42)` quietly creates a 42-byte buffer.

## 7. Putting it together

**Where it belongs:**

| Operator | Put it as | Why |
|---|---|---|
| `=`, `[]`, `()`, `->`, `operator T` | a member | the language requires it |
| `+=`, `-=`, `++`, `--` | a member | they change the object |
| `+`, `-`, `*`, `==`, `<=>` | free function or hidden friend | both sides are equal partners |
| `<<`, `>>` for streams | a free function | the left side is the stream |

Since C++20 a defaulted `==` or `<=>` as a member is fine as well, because the compiler also tries the two sides swapped.

**Cannot be overloaded:** `::`, `.`, `.*`, `?:`, `sizeof`, `typeid`, `alignof`, `noexcept` and the four cast keywords.

**All of it together: a fraction class.** Interviewers often ask you to write this on the spot.

```cpp run good
#include <iostream>
#include <numeric>
#include <stdexcept>

class Fraction {
    int n, d;  // always reduced, d always positive
public:
    // deliberately not explicit: an integer is a fraction
    Fraction(int num = 0, int den = 1) : n(num), d(den) {
        if (d == 0) throw std::invalid_argument("zero denominator");
        if (d < 0) { n = -n; d = -d; }
        int g = std::gcd(n, d);
        n /= g; d /= g;
    }
    Fraction& operator+=(const Fraction& o) { return *this = Fraction(n * o.d + o.n * d, d * o.d); }
    Fraction& operator*=(const Fraction& o) { return *this = Fraction(n * o.n, d * o.d); }
    friend Fraction operator+(Fraction a, const Fraction& b) { return a += b; }
    friend Fraction operator*(Fraction a, const Fraction& b) { return a *= b; }

    // reduced, so memberwise is right
    friend bool operator==(const Fraction&, const Fraction&) = default;
    friend auto operator<=>(const Fraction& a, const Fraction& b) { return a.n * b.d <=> b.n * a.d; }

    friend std::ostream& operator<<(std::ostream& os, const Fraction& f) {
        os << f.n;
        return f.d == 1 ? os : os << "/" << f.d;
    }
};

int main() {
    Fraction half(1, 2), third(1, 3);
    std::cout << half + third << " " << half * third << " " << 2 * half << "\n";
    std::cout << (Fraction(2, 4) == half) << (third < half) << (half >= 1) << "\n";
}
```
```output
5/6 1/6 1
110
```

Three things worth saying aloud while you write it:

1. The class **invariant**: always reduced, denominator positive. The constructor enforces it, so every other function can rely on it.
2. `<=>` has to be written by hand: a memberwise comparison would say `1/2 < 1/3`, because 1 equals 1 and 2 is less than 3.
3. The multiplication can overflow `int` for large values. Say so, and suggest `long long` for the comparison.

## 8. Interview questions

### [of-what] [fresher] What is operator overloading, and when should you use it?
@short
It means writing a function with a special name, like operator+, so that the operator works with my class. a + b is really just a function call. I use it only when the meaning is obvious to the reader, as with fractions, time or money. If it needs explaining, I use an ordinary named function.
@detail
You cannot change precedence, the number of operands, or the meaning for built-in types. At least one operand must be a class or an enum.
@follow Does it slow the program down? :: No. It is an ordinary function call, and small ones are inlined.
@trap Giving an example where `+` adds an element to a list, a meaning no reader would guess.
@key
- a function named operator
- precedence stays the same
- only when the meaning is obvious

### [of-friend] [fresher] What is friend? Does it break encapsulation?
@short
friend lets an outside function or class access the private part. It must be declared inside the class, so the class still controls who gets in. I use it mostly for operator== and operator<<. Used sparingly and close by, it does not break encapsulation, and it is better than opening a getter to everyone.
@detail
Friendship is not mutual, not transitive and not inherited.
@follow Does a friend function have a this pointer? :: No. It is a free function, even when it is defined inside the class body.
@trap Saying a friend is a member function.
@key
- access to the private part
- granted by the class itself
- not mutual, transitive or inherited

### [of-prepost] [junior] Write ++c and c++ for your own class. How do the two functions differ?
@short
The prefix version is operator++ without parameters: it increments and returns a reference to itself. The postfix version is operator++ with a dummy int parameter to tell them apart: it copies the old value, increments, and returns the old copy by value. The copy makes postfix slower for heavy objects, so my habit is ++it.
@detail
Build postfix on top of prefix so the logic exists once: `T old = *this; ++*this; return old;`.
@follow Why does postfix not return a reference? :: Because the old value is a local variable, and a reference to it would dangle.
@trap Forgetting the int parameter, so both functions have the same signature and nothing compiles.
@key
- prefix returns a reference
- postfix has a dummy int and returns the old value
- postfix costs a copy

### [of-member-free] [junior] When do you make an operator a member, and when a free function?
@short
Operators that change the object, such as += and ++, are members. Assignment, subscript, call and arrow must be members. Operators that treat both sides equally, such as + and ==, are free functions, so implicit conversions apply to both sides. Stream operators must be free functions because the left side is not my class.
@detail
For example, with a member `operator+`, `f + 1` compiles but `1 + f` does not.
@follow What if the free function needs private data? :: Declare it a friend, or write + in terms of the public +=.
@trap Saying "it does not matter".
@key
- changes the object: a member
- equal sides: a free function
- streams: a free function

### [of-stream] [junior] Why does operator<< return std::ostream&?
@short
So that prints can be chained: cout << a << b takes the result of cout << a and prints b to it. It is a reference because streams cannot be copied, and we want to keep writing to the same stream. For >>, returning the stream also allows while (in >> x), which tells you when the input ends.
@detail
The parameter is `std::ostream&` rather than a concrete type so that it works with files, the screen and `std::ostringstream` in tests.
@follow How can a derived class print itself differently? :: Let operator<< call a virtual print(os) const, which the derived class overrides.
@trap Printing to std::cout inside the function.
@key
- chaining
- streams cannot be copied
- while (in >> x)

### [of-spaceship] [middle] What problem does operator<=> solve?
@short
Before C++20, supporting all six comparisons meant writing six functions that could drift apart. Now I write one operator<=> that returns less, equal or greater, and the compiler derives the others. With = default it compares members in declaration order and also generates operator==. If I write <=> by hand, I must write == as well.
@detail
Why does a hand-written `<=>` not give you `==`? Because equality often has a faster path: two `vector`s of different size differ at once, without comparing a single element.

Return types: `strong_ordering`, `weak_ordering` (equivalent but not identical, as in case-insensitive strings), `partial_ordering` (some pairs cannot be compared, as with NaN).
@follow What does the defaulted <=> return for a class with a double member? :: partial_ordering. Every comparison with NaN is then false.
@trap Thinking a hand-written <=> is enough, then being surprised that a == b does not compile.
@key
- one function instead of six
- = default is memberwise
- hand-written <=> needs ==
- strong, weak, partial

### [of-bool] [middle] Why should operator bool be explicit?
@short
Because bool converts to int on its own. Without explicit, nonsense like file + 1 or comparing two files compiles and silently gives wrong results. With explicit, the compiler calls it only where a condition is needed, such as if, while and !, so if (file) still works.
@detail
`unique_ptr`, `shared_ptr`, `optional`, `function` and the streams all do this.
@follow Does bool ok = file; compile, then? :: No, that is an implicit conversion. Write bool ok{file} or static_cast<bool>(file).
@trap Saying explicit makes if (file) impossible.
@key
- bool converts silently to int
- if, while and ! still work
- same as unique_ptr and optional

### [of-cannot] [middle] Which operators cannot be overloaded, and which can but should not be?
@short
Not allowed: scope resolution, dot, dot-star, the ternary operator, sizeof and typeid. Allowed but unwise: logical and, logical or, and the comma, because your version is a function that always evaluates both sides and loses short-circuiting. Avoid address-of too, since other code trusts it to return the real address.
@detail
Because some classes overload `&`, the standard library needs `std::addressof` to get the real address.
@follow Why is the dot not allowed? :: Because there would be no reliable way left to reach the members of the object itself. Smart pointers use the arrow for the object inside and the dot for themselves.
@trap Saying "every operator can be overloaded".
@key
- :: . .* ?: sizeof typeid
- && || , lose short-circuiting
- & and std::addressof

### [of-hidden] [senior] What is a hidden friend, and why do many codebases require operators to be written that way?
@short
It is a friend function defined inside the class body. It can only be found through its arguments, that is, when at least one operand belongs to the class. So it does not take part in every == in the program: the compiler considers fewer candidates, compiles faster, prints shorter errors, and implicit conversions cannot drag it into unrelated places.
@detail
Lookup through the arguments is called **ADL** (argument-dependent lookup). It is also why `std::cout << x` finds the `operator<<` in `namespace std` without a `using`.
@follow When can you not use one? :: When it must be callable by its qualified name, or when the body should live in a .cpp file. Then declare the function in the namespace and befriend it in the class.
@trap Confusing it with a private member function.
@key
- a friend defined inside the class
- found only through ADL
- fewer candidates, faster builds

### [of-temporaries] [senior] a + b + c + d with large matrices is slow. Why, and how do you fix it?
@short
Every plus creates a temporary matrix: an allocation and a full pass over the data. Three pluses mean three allocations and three passes. The simple fix is to take the left operand by value and use +=, so temporaries are moved and reused. Or write result += b, result += c explicitly. Math libraries like Eigen use expression templates: the plus only records the computation, and the assignment does everything in a single pass.
@detail
With `Matrix operator+(Matrix a, const Matrix& b) { a += b; return a; }`, the chain `a + b + c + d` allocates **once**: `a` is copied, and the later steps receive the temporary by move.

Note `return a;` rather than `return a += b;`: `a += b` is an lvalue reference, so the result would be **copied** instead of moved.
@follow What are the downsides of expression templates? :: Slow builds, unreadable errors, and auto x = a + b keeps references to a and b instead of a matrix, so it can dangle.
@trap Saying "the compiler removes all the temporaries".
@key
- one temporary per plus
- take by value, +=, return a
- expression template

## 9. Before you walk into the interview

**Five things to remember**

1. `a + b` is a function call. Overload only when the meaning is obvious.
2. `+=` is a member returning `*this`; `+` is a free function built on `+=`.
3. `operator<<` is a free function that takes and returns `std::ostream&`.
4. `++x` returns a reference; `x++` has a dummy `int` and returns the old copy.
5. C++20: a defaulted `operator<=>` gives you all six comparisons.

**Useful phrases**

| Term | How to use it |
|---|---|
| operator overloading | I overload operators only when the meaning is obvious. |
| friend function | A friend function can access private members but has no this pointer. |
| short-circuit evaluation | An overloaded && loses short-circuit evaluation. |
| prefix and postfix | The postfix version returns a copy of the old value. |
| three-way comparison | The three-way comparison operator generates the other relational operators. |

**Further reading:** [Operator overloading](https://en.cppreference.com/w/cpp/language/operators) · [Default comparisons](https://en.cppreference.com/w/cpp/language/default_comparisons) · [friend](https://en.cppreference.com/w/cpp/language/friend)
