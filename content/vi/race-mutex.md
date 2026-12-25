# Race condition, mutex, semaphore
@hook Hai thread cùng chạy `counter++` một triệu lần, kết quả không phải hai triệu. Giải thích được vì sao ở mức lệnh CPU là qua được nửa phần đa luồng của buổi phỏng vấn.

## Tổng quan

Trên bảng có ghi số 5. Hai người cùng được giao việc "cộng thêm 1". Người thứ nhất nhìn thấy 5, nhẩm ra 6. Đúng lúc đó người thứ hai cũng nhìn thấy 5, cũng nhẩm ra 6. Cả hai cùng viết 6 lên bảng. Hai lần cộng, nhưng số chỉ tăng một.

Đó là toàn bộ vấn đề của đa luồng gói trong một ví dụ. Các [thread](#/vi/l/process-thread-ipc) dùng chung bộ nhớ, và một việc trông như một bước thật ra gồm nhiều bước nhỏ. Người khác có thể chen vào giữa.

Cách chữa cũng giống ngoài đời: để một cây bút duy nhất cạnh bảng. Ai cầm bút mới được làm, xong thì trả bút. Cây bút đó gọi là **mutex**.

```map
Data race :: Hai thread đụng một ô nhớ mà không có đồng bộ.
Mutex :: Chỉ một thread được vào tại một thời điểm.
lock_guard, scoped_lock, unique_lock :: Khóa mà không bao giờ quên mở.
Race condition :: Từng bước đều an toàn, ghép lại vẫn sai.
Semaphore :: Cho tối đa N thread vào, hoặc để báo hiệu.
Spinlock và chi phí của khóa :: Khóa đắt ở chỗ nào, và khi nào quay vòng chờ.
```

## 1. Data race

### Là gì

**Data race** xảy ra khi có đủ ba điều:

1. hai thread truy cập **cùng một ô nhớ**;
2. ít nhất một bên **ghi**;
3. giữa chúng **không có đồng bộ** (không khóa, không atomic).

Trong C++, data race là **undefined behavior**. Không chỉ là "có thể ra số sai": về nguyên tắc chương trình được phép làm bất cứ gì.

```diagram race-counter
1. `counter` đang bằng 5, và cả hai thread sắp chạy `counter++`.
2. `counter++` gồm ba bước: đọc, cộng, ghi. Thread A mới xong bước đọc thì bị dừng.
3. Thread B làm trọn ba bước: đọc 5, ghi 6.
4. A chạy tiếp với giá trị cũ trong tay, ghi đè 6. Một lần cộng bị mất.
```

### Cách dùng

Tự tay làm mất phép cộng. Đoạn này tách `counter++` ra thành hai bước đọc và ghi để lỗi dễ lộ:

```cpp run varies
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<int> counter{0};

void add() {
    for (int i = 0; i < 10000; ++i) {
        int old = counter.load();        // bước 1: đọc
        std::this_thread::yield();  // nhường CPU, giả lập việc bị ngắt giữa chừng
        counter.store(old + 1);          // bước 2: ghi
    }
}

int main() {
    std::thread a(add), b(add);
    a.join();
    b.join();
    std::cout << counter << " / 20000\n";
}
```

Bấm Chạy vài lần: kết quả luôn thiếu, và mỗi lần một khác. (Mẫu này dùng `atomic` cho từng bước để tránh undefined behavior. Phép cộng vẫn mất, vì **cả cụm** đọc rồi ghi không được bảo vệ.)

Có ba cách tránh data race, xếp theo thứ tự nên thử:

1. **Không dùng chung.** Mỗi thread có dữ liệu riêng, cuối cùng mới gộp lại.
2. **Dùng chung nhưng không ai sửa.** Nhiều thread cùng đọc một dữ liệu không đổi thì luôn an toàn.
3. **Dùng chung và có sửa**: dùng [`std::atomic`](#/vi/l/atomics-memory-order) cho một biến đơn, mutex cho nhiều hơn.

### Bên dưới

Hỏi khó hơn một chút: trên x86, compiler dịch `++plain` thành đúng **một** lệnh. Vậy sao vẫn sai?

```cpp asm
#include <atomic>

int plain;
std::atomic<int> safe;

void addPlain() { ++plain; }
void addSafe() { ++safe; }
```
```asm
addPlain():
    add DWORD PTR plain[rip], 1        ; một lệnh, nhưng CPU vẫn làm: đọc, cộng, ghi
    ret
addSafe():
    lock add DWORD PTR safe[rip], 1    ; lock: giữ cache line cho tới khi xong cả ba
    ret
```

Một lệnh không có nghĩa là một bước. Bên trong, nhân CPU vẫn đọc giá trị lên, cộng, rồi ghi xuống. Hai nhân có thể làm việc đó xen kẽ nhau. Tiền tố `lock` bắt nhân giữ chặt [cache line](#/vi/l/cpu-cache) trong suốt cả ba bước.

**Vì sao chuẩn C++ coi đây là undefined behavior?** Vì compiler tối ưu với giả định rằng không ai khác đụng vào biến thường. Nó có thể đọc biến **một lần** rồi giữ mãi trong thanh ghi, và thread của bạn không bao giờ thấy giá trị mới.

### Lỗi hay gặp

**Dùng `volatile` để chữa.** `volatile` chỉ cấm compiler bỏ bớt lần đọc ghi. Nó không biến ba bước thành một, và không đồng bộ gì giữa các thread.

**"Chỉ đọc thì không cần khóa."** Sai, nếu lúc đó có thread khác **ghi**. Đọc giữa chừng có thể thấy dữ liệu dở dang: một nửa cũ, một nửa mới.

**"Máy một nhân thì không sao."** Thread vẫn có thể bị ngắt ngay giữa ba bước, như hình trên.

**"Tôi chạy thử thấy đúng."** Data race phụ thuộc thời điểm. Nó có thể chạy đúng một triệu lần trên máy bạn rồi sai trên máy khách hàng.

## 2. Mutex

### Là gì

**Mutex** (viết tắt của *mutual exclusion*, loại trừ lẫn nhau) là một cái khóa. Tại một thời điểm chỉ một thread giữ được nó. Đoạn code nằm giữa lúc khóa và lúc mở gọi là **critical section** (vùng tới hạn).

```diagram mutex-turns
1. Thread A khóa được mutex và vào làm. Một mình nó ở trong.
2. Thread B cũng muốn vào. Khóa đang bận nên B phải **ngủ chờ**, không tốn CPU.
3. A mở khóa. B được đánh thức, khóa lại, và thấy đúng số 6 mà A vừa ghi.
4. Hai lần cộng, không mất lần nào.
```

### Cách dùng

```cpp run
#include <iostream>
#include <mutex>
#include <thread>

int counter = 0;
std::mutex m;                                   // bảo vệ counter

void add() {
    for (int i = 0; i < 100000; ++i) {
        std::lock_guard<std::mutex> lock(m);    // khóa ở đây
        ++counter;
    }                                           // hết khối: tự mở
}

int main() {
    std::thread a(add), b(add);
    a.join();
    b.join();
    std::cout << counter << "\n";
}
```
```output
200000
```

Lần nào chạy cũng ra đúng 200000.

Trong chương trình thật, hãy đặt mutex **cùng class** với dữ liệu nó bảo vệ. Ví dụ dưới có hai biến phải thay đổi **cùng nhau**, nên không thể chỉ dùng atomic:

```cpp run
#include <iostream>
#include <mutex>
#include <thread>

class Stats {
    mutable std::mutex m;              // mutable: hàm const cũng cần khóa
    long sum = 0;                      // m bảo vệ cả sum lẫn count
    int count = 0;

public:
    void add(int x) {
        std::lock_guard lock(m);
        sum += x;
        ++count;  // không ai thấy được lúc sum đã đổi mà count chưa
    }
    double average() const {
        std::lock_guard lock(m);
        return count ? double(sum) / count : 0;
    }
};

int main() {
    Stats s;
    std::thread a([&] { for (int i = 1; i <= 50; ++i) s.add(i); });
    std::thread b([&] { for (int i = 51; i <= 100; ++i) s.add(i); });
    a.join();
    b.join();
    std::cout << s.average() << "\n";
}
```
```output
50.5
```

### Bên dưới

Nhiều người nói "mutex chậm vì phải vào kernel". Không đúng trong phần lớn trường hợp. Trên Linux, mutex là một số nguyên cộng với một cơ chế của kernel tên là **futex**:

1. **Khóa đang trống**: một lệnh atomic đổi số đó từ 0 thành 1. Khoảng 20 ns, **không** vào kernel.
2. **Khóa đang bận**: gọi vào kernel để ngủ. Khi có người mở khóa, kernel đánh thức. Tốn cỡ vài µs, cộng thêm [context switch](#/vi/l/process-thread-ipc).

Vậy thứ đắt là **tranh chấp** (nhiều thread giành một khóa), không phải bản thân mutex.

Mở khóa còn làm một việc quan trọng khác: mọi thứ thread này đã ghi, thread khóa **kế tiếp** đều nhìn thấy. Vì vậy các biến nằm trong critical section không cần là atomic.

### Khi nào dùng

Dùng mutex làm lựa chọn mặc định, khi có hơn một biến phải thay đổi cùng nhau hoặc khi dữ liệu là một container. Nếu chỉ là **một** bộ đếm thì `std::atomic<int>` đơn giản và nhanh hơn.

Giữ khóa càng ngắn càng tốt: không đọc file, không gọi mạng, không gọi hàm lạ của người khác trong lúc đang giữ.

### Lỗi hay gặp

**Nghĩ rằng mutex khóa dữ liệu.** Nó chỉ khóa **đoạn code** có gọi nó. Thread nào quên khóa thì vẫn đụng vào dữ liệu được, không ai ngăn.

**Trả về tham chiếu tới dữ liệu được bảo vệ.** Khóa đã mở ngay khi hàm kết thúc, còn người gọi mới bắt đầu đọc:

```cpp bad
const std::vector<int>& get() const {
    std::lock_guard lock(m);
    return data;                       // khóa mở ở đây, tham chiếu vẫn ra ngoài
}
```

Cách sửa: trả về bản **copy**, tức đổi kiểu trả về thành `std::vector<int>`.

**Khóa hai lần trong cùng một thread.** Hàm A khóa `m` rồi gọi hàm B cũng khóa `m`: đó là undefined behavior, thường là kẹt cứng. `std::recursive_mutex` cho phép, nhưng cần tới nó thường là dấu hiệu nên tách một hàm nội bộ không khóa.

## 3. lock_guard, scoped_lock, unique_lock

### Là gì

Ba class này áp dụng [RAII](#/vi/l/raii-exceptions) cho khóa: constructor khóa, destructor mở. Dù hàm `return` sớm hay ném exception, khóa **luôn** được mở. Vì thế gần như không bao giờ nên tự gọi `m.lock()` và `m.unlock()`.

### Cách dùng

Thử ném exception trong lúc đang giữ khóa. Nếu khóa không được mở, lời gọi thứ hai sẽ kẹt mãi:

```cpp run
#include <iostream>
#include <mutex>
#include <stdexcept>

std::mutex m;

void work(bool fail) {
    std::lock_guard lock(m);
    if (fail) throw std::runtime_error("failed");
    std::cout << "worked\n";
}

int main() {
    try {
        work(true);
    } catch (const std::exception& e) {
        std::cout << "caught: " << e.what() << "\n";
    }
    work(false);                       // khóa được, vì lần trước đã mở
}
```
```output
caught: failed
worked
```

Mẹo quan trọng nhất để giữ khóa ngắn: **lấy dữ liệu ra dưới khóa, xử lý ngoài khóa**.

```cpp
std::vector<Job> batch;
{
    std::lock_guard lock(m);
    batch.swap(inbox);                 // chỉ đổi ba con trỏ, cực nhanh
}                                      // mở khóa ở đây
for (Job& j : batch) process(j);       // phần chậm: không ai phải chờ
```

### Bên dưới

`lock_guard` chỉ giữ một tham chiếu tới mutex, nên không tốn gì so với tự gọi `lock` và `unlock`. `unique_lock` giữ thêm một biến `bool` để biết mình có đang giữ khóa không. Nhờ đó nó mở sớm, khóa lại, hoặc giao quyền cho object khác được.

### Khi nào dùng

| | `lock_guard` | `scoped_lock` | `unique_lock` |
|---|---|---|---|
| Khóa được mấy mutex | 1 | nhiều cùng lúc, tránh [deadlock](#/vi/l/deadlock-condvar) | 1 |
| Mở sớm, khóa lại | không | không | được |
| Chuyển quyền sở hữu (move) | không | không | được |
| Dùng với `condition_variable` | không | không | được |
| Dùng khi | trường hợp thường | cần từ hai khóa trở lên | cần chờ, hoặc cần mở sớm |

### Lỗi hay gặp

**Quên đặt tên biến.** Dòng này biên dịch được, nhưng khóa rồi mở ngay **trong cùng một dòng**:

```cpp bad
std::lock_guard<std::mutex>{m};        // object tạm, chết ở dấu chấm phẩy
++counter;                             // không được bảo vệ
```

Hãy viết `std::lock_guard lock(m);`.

**Tự gọi `lock()` rồi `return` sớm.** Một nhánh quên `unlock()` là mọi thread khác kẹt vĩnh viễn, và lỗi chỉ lộ ra khi đi vào đúng nhánh đó.

## 4. Race condition

### Là gì

**Race condition** là lỗi **logic**: kết quả sai vì các bước chạy theo thứ tự không ngờ tới. Nó xảy ra được cả khi **không có** data race.

Ví dụ ngoài đời: trang web báo "còn 1 vé". Hai người cùng nhìn thấy, cùng bấm mua. Từng thao tác đều đúng, nhưng giữa lúc **xem** và lúc **mua**, tình hình đã thay đổi. Kiểu lỗi này gọi là **check-then-act** (kiểm tra rồi mới làm).

| | Data race | Race condition |
|---|---|---|
| Là gì | hai thread đụng một ô nhớ, không đồng bộ | kết quả phụ thuộc thứ tự chạy |
| Thuộc về | luật của ngôn ngữ: UB | logic của chương trình |
| Công cụ tìm | ThreadSanitizer | suy luận, viết test |
| Cách sửa | atomic hoặc khóa | khóa **cả cụm** thao tác |

### Cách dùng

Câu hỏi hay gặp: "Hàng đợi có mọi hàm đều khóa mutex. Đã thread-safe chưa?". Từng hàm thì rồi, dùng **ghép** lại thì chưa:

```cpp bad
if (!q.empty())            // khóa, xem, mở khóa
    x = q.pop();           // giữa hai dòng, thread khác có thể đã lấy mất
```

Cách sửa là gộp hai việc vào **một** hàm, khóa **một** lần:

```cpp run
#include <atomic>
#include <iostream>
#include <mutex>
#include <optional>
#include <queue>
#include <thread>

template <class T>
class SafeQueue {
    std::queue<T> q;
    std::mutex m;

public:
    void push(T x) {
        std::lock_guard lock(m);
        q.push(std::move(x));
    }
    std::optional<T> tryPop() {             // xem và lấy trong cùng một lần khóa
        std::lock_guard lock(m);
        if (q.empty()) return std::nullopt;
        T x = std::move(q.front());
        q.pop();
        return x;
    }
};

int main() {
    SafeQueue<int> q;
    for (int i = 0; i < 1000; ++i) q.push(1);

    std::atomic<int> taken = 0;
    auto worker = [&] { while (auto x = q.tryPop()) taken += *x; };
    {
        std::jthread a(worker), b(worker), c(worker);
    }                                       // chờ cả ba
    std::cout << taken << "\n";
}
```
```output
1000
```

`std::optional` trả lời cả hai câu hỏi cùng lúc: có phần tử không, và nếu có thì là gì. Ba thread giành nhau mà không phần tử nào bị mất hay lấy trùng.

### Bên dưới

**Thiết kế để người dùng không thể quên khóa.** Giấu dữ liệu và mutex trong một class, và chỉ có một lối vào: đưa cho nó một hàm, nó khóa rồi mới chạy hàm đó.

```cpp run
#include <iostream>
#include <map>
#include <mutex>
#include <string>

template <class T>
class Synchronized {
    T value;
    std::mutex m;

public:
    template <class F>
    auto with(F f) {
        std::lock_guard lock(m);
        return f(value);                    // cả hàm f chạy dưới khóa
    }
};

int main() {
    Synchronized<std::map<std::string, int>> stock;
    stock.with([](auto& s) { s["ticket"] = 1; });

    auto buy = [](auto& s) {                // kiểm tra và bán là một khối
        if (s["ticket"] == 0) return false;
        --s["ticket"];
        return true;
    };
    std::cout << stock.with(buy) << stock.with(buy) << "\n";
}
```
```output
10
```

Người thứ nhất mua được (1), người thứ hai thì không (0). Không có cách nào chạm vào `map` mà không đi qua khóa.

**Vì sao `std::queue::pop()` không trả về giá trị?** Nếu nó lấy phần tử ra rồi mới copy cho bạn, mà copy ném exception, thì phần tử đã mất. Nên thư viện chuẩn tách thành `front()` và `pop()`. Dùng nhiều thread thì phải tự gộp lại như `tryPop` ở trên.

### Lỗi hay gặp

**"Tôi đã dùng atomic rồi, sao vẫn sai?"** Hai thao tác atomic đứng cạnh nhau **không** thành một thao tác atomic. `if (balance >= 80) balance -= 80;` với `balance` là atomic vẫn làm tài khoản bị âm. Bạn sẽ tự sửa đúng lỗi này trong phần luyện code cuối trang.

**Kiểm tra file tồn tại rồi mới mở.** Giữa hai lệnh, file có thể bị xóa. Lỗi này có tên riêng là TOCTOU (*time of check to time of use*). Cứ mở thẳng rồi xem có lỗi không.

## 5. Semaphore

### Là gì

**Semaphore** là một **bộ đếm** cho biết còn bao nhiêu chỗ. Có hai thao tác:

- **`acquire()`**: xin một chỗ. Còn thì giảm bộ đếm, hết thì ngủ chờ.
- **`release()`**: trả một chỗ. Tăng bộ đếm và đánh thức một người đang chờ.

Giống bảng điện tử ở bãi đỗ xe: "còn 3 chỗ". Hết chỗ thì xe tới sau phải đợi có xe ra.

```diagram semaphore
1. Có ba kết nối tới cơ sở dữ liệu, nên bộ đếm bắt đầu bằng 3.
2. T1 và T2 gọi `acquire`, mỗi lần bộ đếm giảm 1.
3. T3 lấy chỗ cuối cùng. Bộ đếm bằng 0, nên T4 phải ngủ chờ.
4. T2 dùng xong và gọi `release`. T4 được đánh thức và vào thay.
```

### Cách dùng

**Giới hạn số thread cùng lúc.** Mười thread, nhưng tối đa ba thread được vào:

```cpp run
#include <algorithm>
#include <chrono>
#include <iostream>
#include <mutex>
#include <semaphore>
#include <thread>
#include <vector>

std::counting_semaphore<3> slots(3);
std::mutex m;
int inside = 0, most = 0;

void useConnection() {
    slots.acquire();                                             // xin chỗ
    { std::lock_guard lock(m); most = std::max(most, ++inside); }
    std::this_thread::sleep_for(std::chrono::milliseconds(2));   // làm việc
    { std::lock_guard lock(m); --inside; }
    slots.release();                                             // trả chỗ
}

int main() {
    std::vector<std::jthread> threads;
    for (int i = 0; i < 10; ++i) threads.emplace_back(useConnection);
    threads.clear();                                             // chờ tất cả
    std::cout << std::boolalpha << "never more than 3 inside: " << (most <= 3) << "\n";
}
```
```output
never more than 3 inside: true
```

**Báo hiệu giữa hai thread.** Bắt đầu với 0 chỗ, nên bên chờ ngủ cho tới khi bên kia `release`:

```cpp run
#include <iostream>
#include <semaphore>
#include <thread>

std::binary_semaphore ready(0);        // chưa có tín hiệu
int data = 0;

int main() {
    std::jthread consumer([] {
        ready.acquire();               // chờ tín hiệu
        std::cout << "got " << data << "\n";
    });
    data = 42;
    ready.release();                   // "dữ liệu xong rồi"
}
```
```output
got 42
```

### Bên dưới

Khác biệt cốt lõi với mutex: semaphore **không có chủ**. Thread này `acquire`, thread khác `release` là chuyện bình thường, như ví dụ báo hiệu ở trên. Mutex thì ai khóa người đó phải mở.

Vì không biết ai đang giữ, semaphore không chữa được **priority inversion** (đảo ngược ưu tiên). Chuyện xảy ra thế này: thread ưu tiên **cao** chờ một khóa do thread ưu tiên **thấp** giữ. Thread thấp lại không được chạy, vì thread ưu tiên **vừa** đang chiếm CPU. Kết quả là thread quan trọng nhất phải chờ thread chẳng liên quan. Lỗi này từng làm tàu Mars Pathfinder tự khởi động lại trên sao Hỏa. Mutex có thể bật *priority inheritance*: tạm nâng mức ưu tiên của thread đang giữ khóa.

### Khi nào dùng

| | Mutex | Semaphore |
|---|---|---|
| Số thread được vào | 1 | tới N |
| Có chủ | có, ai khóa người đó mở | không |
| Dùng để | **bảo vệ dữ liệu** | **giới hạn** tài nguyên, **báo hiệu** |

### Lỗi hay gặp

**Trả lời "semaphore là mutex cho nhiều thread" rồi dừng.** Phải nói thêm chuyện có chủ hay không, và việc báo hiệu.

**Quên `release` khi có exception.** `std::counting_semaphore` không có sẵn class kiểu `lock_guard`. Hãy tự viết một class nhỏ gọi `release` trong destructor.

**Dùng semaphore với N lớn hơn 1 để bảo vệ dữ liệu.** Có N thread cùng ở trong, nên dữ liệu chung vẫn cần mutex. Để ý ví dụ đầu: `inside` và `most` có mutex riêng.

## 6. Spinlock và chi phí của khóa

### Là gì

Khi khóa đang bận, mutex cho thread **ngủ**. **Spinlock** thì khác: nó **quay vòng**, hỏi đi hỏi lại "trống chưa? trống chưa?" cho tới khi được. Không mất công ngủ và đánh thức, nhưng trong lúc chờ thì đốt CPU.

Giống chờ thang máy: đứng ngay cửa bấm liên tục, hay về chỗ ngồi đợi người gọi. Nếu chắc chắn thang tới trong hai giây thì đứng chờ là hợp lý.

### Cách dùng

Trước hết hãy đo xem một mutex thật sự tốn bao nhiêu:

```cpp run varies
#include <chrono>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

double nsPerLock(int threads) {
    const int total = 400000;
    std::mutex m;
    long counter = 0;
    auto start = std::chrono::steady_clock::now();
    {
        std::vector<std::jthread> ts;
        for (int t = 0; t < threads; ++t)
            ts.emplace_back([&] {
                for (int i = 0; i < total / threads; ++i) {
                    std::lock_guard lock(m);
                    ++counter;
                }
            });
    }
    std::chrono::duration<double, std::nano> ns = std::chrono::steady_clock::now() - start;
    return ns.count() / total;
}

int main() {
    std::cout << "1 thread:  " << nsPerLock(1) << " ns per lock\n";
    std::cout << "4 threads: " << nsPerLock(4) << " ns per lock\n";
}
```

Bấm Chạy. Với một thread, khóa và mở chỉ mất vài tới vài chục nano giây. Với bốn thread giành nhau, **cùng một lượng việc** lại tốn hơn hẳn. Thêm thread mà chậm đi, vì chúng chỉ xếp hàng chờ nhau.

Còn spinlock thì bạn sẽ tự viết trong phần luyện code. Ý tưởng: một `std::atomic<bool>`, và lặp lại lệnh "đặt thành `true` rồi cho tôi biết giá trị cũ". Giá trị cũ là `false` nghĩa là khóa vừa trống và bây giờ là của bạn.

### Bên dưới

**Vì sao spinlock tốt phải "đọc trước, đổi sau"?** Lệnh đổi giá trị (`exchange`) luôn đòi **quyền ghi** trên cache line, kể cả khi thất bại. Tám thread cùng quay vòng bằng `exchange` là tám nhân giật nhau một line. Nên người ta chỉ **đọc** cho tới khi thấy trống, vì nhiều nhân có thể cùng giữ bản để đọc, rồi mới thử `exchange` một lần.

**`std::shared_mutex`** (khóa đọc ghi) cho nhiều người **đọc** cùng lúc, còn người ghi thì vào một mình. Nghe rất hấp dẫn, nhưng mỗi người đọc vẫn phải **ghi** vào bộ đếm "có bao nhiêu người đang đọc". Cache line của bộ đếm đó lại bị giành nhau. Với critical section ngắn, mutex thường vẫn nhanh hơn.

### Khi nào dùng

- **Spinlock**: chỉ khi giữ khóa cực ngắn **và** chắc chắn người giữ khóa không bị dừng giữa chừng. Điều đó đúng trong kernel, hiếm khi đúng trong chương trình thường. Mutex hiện đại cũng tự quay vòng một chút trước khi ngủ, nên mặc định cứ dùng mutex.
- **`shared_mutex`**: khi đọc nhiều hơn ghi hẳn **và** mỗi lần đọc đủ lâu.

Khi đo thấy tranh chấp nhiều, hãy thử theo thứ tự: giữ khóa **ngắn hơn** → **chia nhỏ** dữ liệu, mỗi phần một khóa (*sharding*) → mỗi thread giữ **kết quả riêng** rồi gộp ở cuối.

### Lỗi hay gặp

**"Spinlock nhanh hơn vì không vào kernel."** Mutex không tranh chấp cũng không vào kernel.

**Dùng spinlock trong chương trình thường.** Nếu thread đang giữ khóa bị hệ điều hành dừng, mọi thread khác quay vòng vô ích hết cả lượt CPU của chúng.

**Đổi sang `shared_mutex` mà không đo.** Rất nhiều khi chậm đi.

## 7. Kết hợp và so sánh

| | Mutex | Spinlock | Semaphore | Atomic |
|---|---|---|---|---|
| Khi bận | ngủ | quay vòng, tốn CPU | ngủ | không có khóa |
| Số thread được vào | 1 | 1 | tới N | không giới hạn |
| Có chủ | có | tùy cách viết | không | không |
| Dùng khi | mặc định | giữ cực ngắn, trong kernel | giới hạn tài nguyên, báo hiệu | một biến đơn |

**Dùng mọi thứ trong một ví dụ.** Một bộ nhớ đệm: nhiều thread xin dữ liệu, mỗi món chỉ được tải **một** lần, và tối đa hai lần tải cùng lúc.

```cpp run
#include <atomic>
#include <chrono>
#include <future>
#include <iostream>
#include <map>
#include <mutex>
#include <semaphore>
#include <thread>
#include <vector>

class Cache {
    std::map<int, std::shared_future<int>> items;      // m bảo vệ map này
    std::mutex m;
    std::counting_semaphore<2> slots{2};  // tối đa hai lần tải cùng lúc
    std::atomic<int> loads{0};  // một biến đơn: atomic là đủ

    int load(int id) {
        slots.acquire();
        ++loads;
        std::this_thread::sleep_for(std::chrono::milliseconds(5));
        slots.release();
        return id * 100;
    }

public:
    int get(int id) {
        std::promise<int> mine;
        std::shared_future<int> result;
        bool first = false;
        {
            std::lock_guard lock(m);  // tìm và ghi tên trong MỘT lần khóa
            auto it = items.find(id);
            if (it == items.end()) {
                first = true;
                it = items.emplace(id, mine.get_future().share()).first;
            }
            result = it->second;
        }                                              // mở khóa rồi mới tải
        if (first) mine.set_value(load(id));
        return result.get();                           // người tới sau chờ ở đây
    }
    int loadCount() const { return loads; }
};

int main() {
    Cache cache;
    std::atomic<int> sum = 0;
    {
        std::vector<std::jthread> threads;
        for (int i = 0; i < 12; ++i)
            threads.emplace_back([&, i] { sum += cache.get(i % 3); });
    }
    std::cout << "sum " << sum << ", loads " << cache.loadCount() << "\n";
}
```
```output
sum 1200, loads 3
```

Mười hai thread hỏi ba món. Mỗi món chỉ tải một lần, dù nhiều thread hỏi cùng lúc. Bốn quyết định trong code:

1. **Mutex** bảo vệ `map`, vì đó là một container, không phải một biến đơn.
2. "Chưa có thì ghi tên mình vào" là **check-then-act**, nên nằm gọn trong một lần khóa.
3. Việc chậm (tải) nằm **ngoài** khóa. Người hỏi món khác không phải chờ.
4. **Semaphore** giới hạn số lần tải, **atomic** đếm số lần tải.

**Khi nghi ngờ có race, tìm thế nào?** Trả lời theo các bước:

1. Chạy test với **ThreadSanitizer**: `g++ -fsanitize=thread -g app.cpp`. Nó chỉ đúng hai dòng code đụng nhau (mẫu báo cáo ở cuối).
2. TSan chỉ thấy những đường code **đã chạy**, và làm chương trình chậm 5 tới 15 lần. Nên cần tăng khả năng gặp lỗi: chạy nhiều lần, nhiều thread hơn số nhân, chèn độ trễ ngẫu nhiên.
3. Liệt kê mọi dữ liệu dùng chung, và ghi rõ **khóa nào bảo vệ nó**. Chỗ nào không trả lời được là nghi phạm. Clang có thể kiểm tra giúp lúc biên dịch, với chú thích `GUARDED_BY` và cờ `-Wthread-safety`.
4. **Không** sửa bằng cách thêm `sleep`. Lỗi chỉ hiếm hơn chứ không hết. Đó cũng là lý do thêm một dòng log có khi làm lỗi "biến mất": ghi log có khóa bên trong và làm lệch thời gian.

Báo cáo của ThreadSanitizer trông thế này. Đọc hai dòng có dấu `#0`: đó là hai chỗ đụng nhau.

```text
WARNING: ThreadSanitizer: data race
  Write of size 4 at 0x55d0 by thread T2:
    #0 add() app.cpp:8
  Previous write of size 4 at 0x55d0 by thread T1:
    #0 add() app.cpp:8
```

## 8. Câu hỏi phỏng vấn

### [rm-counter] [fresher] Hai thread cùng chạy counter++ thì có vấn đề gì?
@short
counter++ không phải một thao tác nguyên vẹn mà gồm đọc, cộng, ghi. Hai thread có thể cùng đọc một giá trị rồi cùng ghi kết quả giống nhau, nên mất một lần cộng. Trong C++ đây là data race, là undefined behavior. Em sửa bằng std::atomic hoặc mutex.
@detail
Trên x86, `add [mem], 1` là một lệnh nhưng vẫn không atomic giữa các nhân nếu thiếu tiền tố `lock`.
@follow Dùng volatile có được không? :: Không. volatile chỉ cấm compiler bỏ bớt lần đọc ghi, không làm cho thao tác nguyên vẹn và không đồng bộ giữa các thread.
@trap Nói "trên máy một nhân thì không sao": thread vẫn có thể bị ngắt giữa chừng.
@key
- đọc, cộng, ghi
- mất lần cộng
- data race là UB
- atomic, mutex

### [rm-mutex] [fresher] Mutex là gì? Vì sao nên dùng lock_guard?
@short
Mutex là khóa cho phép chỉ một thread vào đoạn code được bảo vệ. lock_guard khóa trong constructor và mở trong destructor, nên dù hàm return sớm hay ném exception thì khóa vẫn được mở. Tự gọi lock và unlock rất dễ quên một nhánh, và thread khác sẽ kẹt mãi.
@detail
C++17 khuyên dùng `std::scoped_lock`, làm được như `lock_guard` và khóa được nhiều mutex cùng lúc.
@follow Khi nào cần unique_lock? :: Khi cần mở khóa sớm, khóa muộn, chuyển quyền sở hữu, hoặc dùng với condition_variable.
@trap Nói mutex khóa dữ liệu: nó chỉ khóa code, ai quên khóa thì vẫn vào được.
@key
- một thread tại một thời điểm
- RAII
- return sớm, exception

### [rm-data-race] [junior] Data race khác race condition thế nào?
@short
Data race là khái niệm của ngôn ngữ: hai thread truy cập cùng ô nhớ, ít nhất một bên ghi, không đồng bộ, và là UB. Race condition là lỗi logic: kết quả sai vì thứ tự chạy. Có thể có race condition mà không có data race, ví dụ kiểm tra số dư rồi mới trừ tiền, mỗi bước đều có khóa nhưng không khóa chung cả hai.
@detail
Ví dụ quen thuộc ngoài thread: kiểm tra file tồn tại rồi mới mở (TOCTOU).
@follow ThreadSanitizer bắt được loại nào? :: Chỉ data race, và chỉ ở những đường code đã chạy. Race condition ở mức logic phải tìm bằng cách suy luận và viết test.
@trap Dùng hai từ như nhau.
@key
- data race: UB
- race condition: thứ tự, logic
- check-then-act
- TSan bắt data race

### [rm-semaphore] [junior] Mutex khác semaphore thế nào?
@short
Mutex cho một thread vào và có chủ: ai khóa thì người đó mở. Semaphore là bộ đếm, cho tới N thread vào, và thread này giảm, thread khác tăng được. Em dùng mutex để bảo vệ dữ liệu, semaphore để giới hạn tài nguyên, ví dụ tối đa 10 kết nối, hoặc để báo hiệu giữa các thread. C++20 có counting_semaphore.
@detail
Binary semaphore trông giống mutex nhưng không có chủ, nên không hỗ trợ priority inheritance.
@follow Priority inversion là gì? :: Thread ưu tiên cao chờ khóa do thread ưu tiên thấp giữ, mà thread đó lại bị thread ưu tiên vừa chiếm CPU. Priority inheritance nâng tạm mức ưu tiên của thread đang giữ khóa.
@trap Nói semaphore là mutex cho nhiều thread rồi dừng ở đó.
@key
- có chủ, không có chủ
- 1, tới N
- bảo vệ, giới hạn, báo hiệu

### [rm-spinlock] [middle] Khi nào dùng spinlock thay cho mutex?
@short
Khi thời gian giữ khóa ngắn hơn nhiều so với chi phí ngủ và đánh thức, và chắc chắn thread giữ khóa không bị ngắt, ví dụ trong kernel. Ở chương trình thường thì ít khi nên dùng: nếu thread giữ khóa bị hệ điều hành dừng, các thread khác quay vòng phí cả lượt CPU. Mutex hiện đại cũng quay một chút trước khi ngủ, nên em mặc định dùng mutex.
@detail
Cài đúng: đọc thường cho tới khi thấy trống rồi mới `exchange` (test-and-test-and-set), và thêm lệnh `pause` trong vòng lặp.
@follow Vì sao phải đọc thường trước khi exchange? :: exchange luôn đòi quyền ghi cache line, nên nhiều thread quay vòng sẽ giành line liên tục. Đọc thì các nhân cùng giữ được bản dùng chung.
@trap "Spinlock nhanh hơn vì không vào kernel": mutex không tranh chấp cũng không vào kernel.
@key
- giữ cực ngắn
- không ngủ, tốn CPU
- bị ngắt thì phí
- mutex cũng spin một chút

### [rm-cost] [middle] Khóa mutex tốn bao nhiêu? Futex là gì?
@short
Không tranh chấp thì chỉ là một lệnh atomic, khoảng 20 nano giây, không vào kernel. Khi tranh chấp, thread phải ngủ và được đánh thức, tốn cỡ vài micro giây, cộng cache nguội. Futex là cơ chế của Linux cho phép làm phần nhanh ở user space và chỉ gọi kernel khi cần chờ. Vì vậy thứ đắt là tranh chấp, không phải bản thân mutex.
@detail
Giảm tranh chấp: giữ khóa ngắn hơn, chia dữ liệu thành nhiều phần có khóa riêng (sharding), hoặc mỗi thread giữ kết quả riêng rồi gộp.
@follow shared_mutex có luôn nhanh hơn khi đọc nhiều không? :: Không. Mỗi người đọc vẫn phải ghi vào bộ đếm chung, nên cache line vẫn bị giành. Critical section ngắn thì mutex thường nhanh hơn.
@trap Nói "mutex chậm vì luôn vào kernel".
@key
- không tranh chấp: ~20 ns
- tranh chấp: ngủ, vài µs
- futex
- giảm tranh chấp

### [rm-interface] [senior] Một hàng đợi có từng hàm đều khóa mutex. Như vậy đã thread-safe chưa?
@short
Từng lời gọi thì an toàn, nhưng dùng kết hợp thì chưa. empty rồi front rồi pop là ba lần khóa, giữa chừng thread khác có thể chen vào. Giao diện phải gộp thành một thao tác, như tryPop trả về optional, hoặc waitAndPop. Cũng không được trả về tham chiếu ra ngoài, vì khi đó khóa không còn bảo vệ nữa.
@detail
Vì sao `std::queue::pop` không trả về giá trị: nếu copy ném exception thì phần tử đã mất. `optional` cộng với move giải quyết được phần lớn trường hợp.
@follow Làm sao để người dùng không quên khóa? :: Giấu dữ liệu và mutex trong một class kiểu Synchronized, chỉ cho truy cập qua một hàm nhận lambda và chạy lambda khi đã khóa.
@trap Trả lời "rồi, vì hàm nào cũng khóa".
@key
- từng hàm an toàn, kết hợp thì không
- check-then-act
- tryPop trả optional
- không trả tham chiếu

### [rm-debug] [senior] Hệ thống thỉnh thoảng cho kết quả sai, nghi do race. Bạn tìm thế nào?
@short
Em chạy test với ThreadSanitizer trước, vì nó chỉ đúng hai dòng code xung đột. Tăng khả năng gặp lỗi bằng cách chạy nhiều lần, nhiều thread hơn số nhân, chèn độ trễ ngẫu nhiên. Song song, em liệt kê dữ liệu dùng chung và khóa nào bảo vệ từng thứ; chỗ nào không trả lời được là nghi phạm. Không sửa bằng cách thêm sleep.
@detail
TSan làm chậm 5–15 lần và chỉ thấy đường code đã chạy. Clang có chú thích `GUARDED_BY` với `-Wthread-safety` để kiểm tra lúc biên dịch.
@follow Vì sao thêm log vào thì lỗi biến mất? :: Vì ghi log có khóa bên trong và làm thay đổi thời gian, nên các thread vô tình chạy lệch nhau. Lỗi vẫn còn đó.
@trap Thêm khóa khắp nơi cho tới khi hết lỗi.
@key
- ThreadSanitizer
- chạy lặp, chèn trễ
- mỗi dữ liệu một khóa rõ ràng
- không dùng sleep

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. `counter++` là đọc, cộng, ghi; không nguyên vẹn.
2. Data race là UB; race condition là lỗi thứ tự.
3. Khóa qua RAII, đặt tên cho biến khóa.
4. Mutex không tranh chấp rất rẻ; tranh chấp mới đắt.
5. Khóa cả cụm "kiểm tra rồi làm", không khóa từng bước.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| data race | ĐÊY-tờ rêy(s) | A data race is undefined behavior. |
| mutex | MIU-tếch(s) | The mutex protects the counter. |
| critical section | CRÍ-ti-cồ XÉC-shừn | Keep the critical section short. |
| contention | cừn-TEN-shừn | The real cost is contention. |
| atomic | ờ-TÓ-mịch | The increment is not atomic. |

**Đọc thêm:** [std::mutex](https://en.cppreference.com/w/cpp/thread/mutex) · [OSTEP: Locks](https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks.pdf) · [ThreadSanitizer](https://clang.llvm.org/docs/ThreadSanitizer.html)
