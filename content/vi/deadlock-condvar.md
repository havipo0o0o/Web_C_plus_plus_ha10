# Deadlock và condition_variable
@hook Hai chủ đề luôn đi cùng nhau: làm sao để các thread **chờ nhau đúng cách**, và điều gì xảy ra khi chúng chờ nhau mãi mãi. Bài "viết hàng đợi producer-consumer" là đề code đa luồng hay gặp nhất.

## Tổng quan

Nhiều [thread](#/vi/l/process-thread-ipc) làm chung một việc thì sớm muộn cũng phải **chờ nhau**. Bài này nói về hai mặt của việc chờ.

**Chờ sai cách.** Hai đứa trẻ cùng muốn vẽ. Một đứa giữ bút, đứa kia giữ giấy. Đứa nào cũng nói: "đưa tôi cái kia trước đã". Không ai chịu nhường, và cả hai ngồi đó mãi. Đó là **deadlock**.

**Chờ đúng cách.** Bạn gọi cà phê và nhận một thẻ rung. Bạn ngồi xuống nghỉ, không phải ra quầy hỏi "xong chưa?" mỗi phút. Khi xong, thẻ rung và bạn ra lấy. Đó là **condition_variable**.

```map
Deadlock :: Các thread chờ nhau thành vòng tròn.
Cách phòng deadlock :: Khóa theo thứ tự, hoặc khóa tất cả cùng lúc.
condition_variable :: Ngủ cho tới khi được báo.
Tỉnh nhầm và mất tín hiệu :: Vì sao wait luôn phải kèm điều kiện.
Hàng đợi producer và consumer :: Bên làm ra việc và bên làm việc.
```

## 1. Deadlock

### Là gì

**Deadlock** (bế tắc) là khi hai hay nhiều thread chờ nhau **theo vòng tròn**, nên không ai chạy tiếp được nữa. Chương trình không crash, không báo lỗi. Nó chỉ đứng yên.

```diagram deadlock-cycle
1. Thread A khóa [mutex](#/vi/l/race-mutex) 1.
2. Cùng lúc, thread B khóa mutex 2.
3. A cần thêm mutex 2, B cần thêm mutex 1. Cả hai ngủ chờ, và không ai còn thức để mở khóa.
4. Nếu ai cũng khóa 1 trước rồi mới tới 2, thì B phải chờ ngay từ đầu, khi **chưa giữ gì cả**. A làm xong thì tới lượt B.
```

### Cách dùng

Một chương trình bị deadlock thì treo, nên không chạy cho bạn xem được. Mẫu dưới dùng loại khóa **biết bỏ cuộc**: `try_lock_for` chờ tối đa 50 ms rồi báo là không được. Với `std::mutex` thường, nó sẽ đứng ở dòng đó vĩnh viễn.

```cpp run
#include <atomic>
#include <chrono>
#include <functional>
#include <iostream>
#include <latch>
#include <mutex>
#include <thread>

std::timed_mutex pen, paper;
std::latch holding(2), tried(2);              // chốt: chờ tới khi đủ 2 thread tới
std::atomic<int> stuck = 0;

void draw(std::timed_mutex& first, std::timed_mutex& second) {
    std::lock_guard lock(first);              // giữ một món
    holding.arrive_and_wait();  // chờ tới khi bên kia cũng đã giữ một món
    if (second.try_lock_for(std::chrono::milliseconds(50))) second.unlock();
    else ++stuck;                             // khóa thường thì kẹt ở đây mãi
    tried.arrive_and_wait();
}

int main() {
    std::thread a(draw, std::ref(pen), std::ref(paper));
    std::thread b(draw, std::ref(paper), std::ref(pen));   // thứ tự ngược lại
    a.join();
    b.join();
    std::cout << stuck << " of 2 threads could not continue\n";
}
```
```output
2 of 2 threads could not continue
```

Mỗi thread giữ đúng món mà bên kia đang cần. Hai dòng tạo thread ở `main` cho thấy gốc của vấn đề: hai bên khóa theo **thứ tự ngược nhau**.

Trong chương trình thật không có `latch` ép hai bên vào thế khó như vậy. Phải đúng lúc mới xảy ra, nên code có thể chạy tốt hàng tháng rồi treo vào một ngày đông khách.

### Bên dưới

Deadlock chỉ xảy ra khi có đủ **bốn điều kiện** cùng lúc, gọi là *điều kiện Coffman*. Đối chiếu với hai đứa trẻ:

| Điều kiện | Nghĩa | Trong ví dụ |
|---|---|---|
| Loại trừ lẫn nhau | mỗi thứ chỉ một người giữ được | chỉ có một cây bút |
| Giữ và chờ | đang giữ cái này mà xin thêm cái khác | cầm bút, đòi giấy |
| Không giật lại được | không ai lấy được đồ từ tay người đang giữ | không được giành |
| Chờ vòng tròn | A chờ B, B chờ A | đứa này đợi đứa kia |

Vì phải đủ **cả bốn**, chỉ cần phá **một** điều kiện là không còn deadlock.

### Lỗi hay gặp

**Chỉ trả lời "chương trình bị treo".** Phải nói được là chờ nhau theo vòng tròn, và cho ví dụ hai khóa.

**Lẫn với vòng lặp vô hạn.** Vòng lặp vô hạn thì CPU chạy 100%. Deadlock thì mọi thread đều ngủ, CPU gần như 0%. Đây là manh mối đầu tiên khi máy chủ bị treo.

**Nghĩ rằng phải có hai mutex.** Một cũng đủ. Khóa cùng một `std::mutex` hai lần trong một thread. Hoặc destructor giữ khóa rồi gọi `join`, trong khi thread kia cần chính khóa đó để kết thúc. Hay một việc trong [thread pool](#/vi/l/process-thread-ipc) ngồi chờ việc khác nằm sau nó trong hàng.

## 2. Cách phòng deadlock

### Là gì

Phòng deadlock là thiết kế sao cho ít nhất một trong bốn điều kiện **không bao giờ** xảy ra:

| Điều kiện | Cách phá | Dùng nhiều không |
|---|---|---|
| Loại trừ lẫn nhau | không dùng chung dữ liệu, hoặc dùng atomic | khi có thể |
| **Giữ và chờ** | khóa tất cả cùng một lúc bằng `std::scoped_lock` | **rất nhiều** |
| Không giật lại được | `try_lock`: không được thì nhả hết và làm lại | ít |
| **Chờ vòng tròn** | mọi nơi đều khóa theo **cùng một thứ tự** | **rất nhiều** |

### Cách dùng

**Cách 1: khóa tất cả cùng lúc.** Hai thread đổi đồ giữa hai cái kệ, theo hai chiều ngược nhau, mỗi bên một nghìn lần:

```cpp run
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

struct Shelf {
    std::mutex m;
    std::vector<int> items;
};

void swapItems(Shelf& a, Shelf& b) {
    std::scoped_lock lock(a.m, b.m);          // khóa cả hai, thứ tự nào cũng được
    std::swap(a.items, b.items);
}

int main() {
    Shelf left, right;
    left.items = {1, 2, 3};
    std::thread t1([&] { for (int i = 0; i < 1000; ++i) swapItems(left, right); });
    std::thread t2([&] { for (int i = 0; i < 1000; ++i) swapItems(right, left); });
    t1.join();
    t2.join();
    std::cout << left.items.size() + right.items.size() << " items, no deadlock\n";
}
```
```output
3 items, no deadlock
```

**Cách 2: quy định thứ tự.** Khi các khóa nằm rải ở nhiều hàm gọi lồng nhau, không thể khóa cùng lúc. Hãy đặt luật "khóa của `Bank` trước, khóa của `Account` sau" và ghi nó vào tài liệu. Với hai object cùng loại không có thứ tự tự nhiên, dùng **địa chỉ**:

```cpp
void lockInOrder(Shelf& a, Shelf& b) {
    Shelf* first = &a;
    Shelf* second = &b;
    if (std::less<Shelf*>{}(second, first)) std::swap(first, second);
    std::lock_guard l1(first->m);             // địa chỉ nhỏ hơn luôn khóa trước
    std::lock_guard l2(second->m);
    // làm việc với cả hai
}
```

### Bên dưới

`scoped_lock` tránh deadlock thế nào khi hai thread truyền vào theo thứ tự ngược nhau? Nó khóa một cái, rồi chỉ **thử** (`try_lock`) cái còn lại. Thử không được thì **nhả cái đang giữ** ra và làm lại từ đầu. Vì vậy nó không bao giờ vừa giữ vừa ngủ chờ.

Tự viết theo kiểu này thì phải cẩn thận với **livelock**. Hai người gặp nhau trong hành lang hẹp, cùng né sang trái, rồi cùng né sang phải, cứ thế mãi. Ai cũng bận rộn mà không ai đi qua được. Cách chữa là chờ một khoảng **ngẫu nhiên** trước khi thử lại.

### Khi nào dùng

- Cần nhiều khóa **ngay tại một chỗ**: `std::scoped_lock(a, b)`. Đơn giản nhất.
- Khóa nằm ở **nhiều tầng hàm**: thứ tự cố định. Dự án lớn còn gán cấp số cho từng mutex, và bản debug kiểm tra rằng chỉ được khóa từ cấp cao xuống cấp thấp.
- Tốt nhất vẫn là **giảm số chỗ phải giữ hai khóa**, và giữ khóa thật ngắn.

### Lỗi hay gặp

**Gọi callback khi đang giữ khóa.** Callback là code của người khác. Nó có thể gọi ngược vào object của bạn và khóa đúng mutex đó, hoặc khóa một mutex khác theo thứ tự ngược. Cách sửa: **copy danh sách ra, mở khóa, rồi mới gọi**.

```cpp
void notifyAll() {
    std::vector<std::function<void()>> copy;
    {
        std::lock_guard lock(m);
        copy = callbacks;                     // chỉ copy dưới khóa
    }
    for (auto& f : copy) f();                 // gọi khi không giữ gì
}
```

Hệ quả cần nói thêm: một callback có thể vẫn được gọi ngay **sau khi** vừa hủy đăng ký. Hãy ghi rõ trong tài liệu, hoặc giữ người nghe bằng [`weak_ptr`](#/vi/l/observer-command). Đừng vá bằng `recursive_mutex`: hết treo, nhưng callback sẽ sửa được danh sách trong lúc bạn đang duyệt nó.

**Khóa theo thứ tự tham số.** Hàm `f(a, b)` khóa `a` rồi `b` trông rất có thứ tự. Nhưng người khác gọi `f(b, a)` cùng lúc là thành thứ tự ngược.

**Quên trường hợp hai object là một.** `std::scoped_lock(a.m, a.m)` với cùng một mutex là undefined behavior. Hàm nhận hai object thì phải nghĩ tới lúc người ta truyền cùng một cái.

## 3. condition_variable

### Là gì

**`std::condition_variable`** cho một thread **ngủ** tới khi một điều kiện nào đó trở thành đúng, và cho thread khác **đánh thức** nó. Nó luôn đi cùng hai thứ nữa, thiếu một là sai:

- một **biến** ghi lại điều kiện (ví dụ `ready`, hoặc hàng đợi có rỗng không);
- một **mutex** bảo vệ biến đó.

Bản thân `condition_variable` không nhớ gì cả. Nó chỉ là cái chuông.

```diagram condvar-wait
1. Consumer khóa mutex rồi mới kiểm tra hàng đợi. Rỗng, chưa có việc.
2. `wait` **mở khóa và ngủ trong một bước**. Không ai chen được vào giữa.
3. Producer khóa được mutex, thêm việc vào hàng đợi, rồi gọi `notify`.
4. Consumer tỉnh dậy, **khóa lại**, **kiểm tra lại** điều kiện, rồi mới lấy việc ra.
```

### Cách dùng

```cpp run
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <string>
#include <thread>

std::mutex m;
std::condition_variable cv;
std::string drink;
bool ready = false;                           // biến điều kiện, m bảo vệ

void customer() {
    std::unique_lock lock(m);
    cv.wait(lock, [] { return ready; });      // ngủ tới khi ready là true
    std::cout << "enjoying " << drink << "\n";
}

int main() {
    std::jthread t(customer);
    {
        std::lock_guard lock(m);
        drink = "coffee";
        ready = true;                         // đổi điều kiện khi đang giữ khóa
    }
    cv.notify_one();                          // rung chuông
}
```
```output
enjoying coffee
```

`cv.wait(lock, điều_kiện)` làm ba việc:

1. Kiểm tra điều kiện. Đúng thì đi tiếp ngay, không ngủ chút nào.
2. Sai thì mở khóa và ngủ, trong một bước không thể bị chen ngang.
3. Khi được đánh thức: khóa lại, rồi quay về bước 1.

Nhờ bước 1, thread nào chạy trước cũng không sao. Nếu `main` pha xong cà phê trước khi khách kịp ngồi, khách thấy `ready` đã là `true` và uống luôn.

### Bên dưới

**Vì sao phải là `unique_lock`?** Vì `wait` cần mở khóa rồi khóa lại giữa chừng. `lock_guard` không làm được việc đó, nên truyền vào sẽ không biên dịch.

**Thread đang ngủ có tốn CPU không?** Không. Hệ điều hành gạch tên nó khỏi danh sách được chạy, và chỉ đưa vào lại khi có `notify`. Đây là khác biệt lớn so với vòng lặp vừa hỏi vừa `sleep`.

**`notify` trong hay ngoài khóa?** Đều đúng. Gọi ngoài khóa thường tốt hơn một chút, vì thread vừa tỉnh không phải đứng chờ bạn mở khóa. Có một ngoại lệ: nếu bên kia tỉnh dậy rồi có thể **xóa luôn** object chứa `cv`, hãy gọi `notify` khi còn giữ khóa.

| | `notify_one` | `notify_all` |
|---|---|---|
| Đánh thức | một thread | mọi thread đang chờ |
| Dùng khi | mỗi tín hiệu là một việc, ai làm cũng được | trạng thái chung thay đổi, như lúc dừng chương trình |
| Rủi ro | gọi trúng người đang chờ chuyện khác | nhiều thread dậy rồi ngủ lại |

### Khi nào dùng

| Bạn cần chờ | Dùng |
|---|---|
| một điều kiện bất kỳ trên dữ liệu có khóa | `condition_variable` |
| một kết quả, đúng một lần | `std::future` |
| đủ N thread tới một chỗ | `std::latch`, `std::barrier` (C++20) |
| còn chỗ trống, hoặc một tín hiệu đếm được | [semaphore](#/vi/l/race-mutex) |

### Lỗi hay gặp

**Vừa hỏi vừa ngủ.** `while (!ready) sleep(10ms);` trông đơn giản nhưng có ba vấn đề: tốn CPU khi không có gì, phản ứng chậm tới 10 ms, và đọc `ready` không khóa là [data race](#/vi/l/race-mutex).

**Dùng `notify_one` khi các thread chờ những điều kiện khác nhau.** Tín hiệu có thể đánh thức đúng người không cần nó. Người đó kiểm tra, thấy chưa tới lượt mình, ngủ lại. Còn người thật sự cần thì không bao giờ được gọi.

## 4. Tỉnh nhầm và mất tín hiệu

### Là gì

Đây là hai cái bẫy khiến `wait` **luôn** phải kèm điều kiện:

- **Tỉnh nhầm** (*spurious wakeup*): `wait` trả về dù **không ai** gọi `notify`. Chuẩn C++ cho phép điều này. Kể cả khi được gọi thật, một thread khác có thể đã nhanh tay lấy mất phần tử trước khi bạn khóa lại được.
- **Mất tín hiệu** (*lost wakeup*): `notify` được gọi lúc **chưa ai chờ**. Tín hiệu không được cất lại ở đâu cả, nó biến mất. Thread vào chờ sau đó có thể ngủ mãi.

```diagram lost-wakeup
1. Consumer kiểm tra cờ và thấy: chưa xong. Nó sắp đi ngủ.
2. **Đúng khoảnh khắc đó**, producer đổi cờ (mà không khóa) rồi gọi `notify`. Chưa ai ngủ nên không ai nhận được.
3. Consumer đi ngủ. Tín hiệu đã qua, và sẽ không có tín hiệu nào nữa.
4. Nếu phải **giữ khóa** mới đổi được cờ, producer không chen vào giữa được. Từ lúc kiểm tra tới lúc ngủ là một khối liền.
```

### Cách dùng

Thử gọi chuông trước khi có ai ngồi đợi. Một lần chờ không kèm điều kiện, một lần có:

```cpp run
#include <chrono>
#include <condition_variable>
#include <iostream>
#include <mutex>

int main() {
    std::mutex m;
    std::condition_variable cv;
    bool ready = false;

    {
        std::lock_guard lock(m);
        ready = true;
    }
    cv.notify_one();  // chưa ai chờ: chuông reo vào khoảng không

    auto limit = std::chrono::milliseconds(50);
    std::unique_lock lock(m);
    bool heard = cv.wait_for(lock, limit) == std::cv_status::no_timeout;
    bool seen = cv.wait_for(lock, limit, [&] { return ready; });

    std::cout << std::boolalpha;
    std::cout << "waiting for the bell:      " << heard << "\n";
    std::cout << "looking at the condition:  " << seen << "\n";
}
```
```output
waiting for the bell:      false
looking at the condition:  true
```

`wait_for` là `wait` có giới hạn thời gian. Lần đầu chỉ nghe chuông: hết 50 ms vẫn không có gì. Nếu dùng `wait` thường thì đã ngủ mãi mãi. Lần sau **nhìn vào biến điều kiện**: thấy ngay là xong rồi.

### Bên dưới

`cv.wait(lock, pred)` thực ra chỉ là cách viết gọn của vòng lặp này:

```cpp
while (!pred()) cv.wait(lock);
```

Một chữ `while` giải quyết cả hai cái bẫy. Tỉnh nhầm thì kiểm tra thấy sai, ngủ lại. Tín hiệu tới sớm thì kiểm tra thấy đúng, không ngủ nữa.

Nhưng `while` chỉ có tác dụng nếu biến điều kiện được **đổi trong khóa**. Lý do nằm ở hình trên: consumer giữ khóa suốt từ lúc kiểm tra tới lúc ngủ. Ai muốn đổi cờ phải lấy được khóa đó, nên chỉ có thể đổi **trước** khi kiểm tra, hoặc **sau** khi consumer đã ngủ. Không còn khoảng hở nào.

### Lỗi hay gặp

**Viết `if` thay cho `while`.** Tỉnh nhầm một lần là chạy tiếp với hàng đợi rỗng, và `pop` trên hàng đợi rỗng là undefined behavior.

**"Cờ là atomic rồi, không cần khóa."** Atomic chỉ bảo đảm đọc ghi cờ không bị xé đôi. Nó không đóng được khoảng hở giữa lúc kiểm tra và lúc ngủ. Vẫn phải đổi cờ trong khóa.

**"Hiếm lắm, bỏ qua được."** Lỗi hiếm trong chương trình chạy một tỷ lần thì ngày nào cũng xảy ra. Và nó sẽ là lỗi khó tìm nhất.

## 5. Hàng đợi producer và consumer

### Là gì

**Producer** là bên tạo ra việc, **consumer** là bên làm việc. Ở giữa là một hàng đợi. Nhờ nó, hai bên không phải chạy cùng tốc độ và không cần biết nhau.

Ví dụ có khắp nơi: thread mạng nhận yêu cầu và thread xử lý, thread đọc video và thread vẽ hình, chương trình và thread ghi log.

### Cách dùng

Một producer, hai consumer. Phần khó không phải là lấy việc, mà là biết **khi nào thì dừng**:

```cpp run
#include <atomic>
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <queue>
#include <thread>

std::mutex m;
std::condition_variable cv;
std::queue<int> jobs;                         // m bảo vệ jobs và done
bool done = false;
std::atomic<int> sum = 0;

void consumer() {
    while (true) {
        int job;
        {
            std::unique_lock lock(m);
            cv.wait(lock, [] { return !jobs.empty() || done; });
            if (jobs.empty()) return;         // tỉnh vì done, và không còn việc
            job = jobs.front();
            jobs.pop();
        }                                     // mở khóa rồi mới làm việc
        sum += job;
    }
}

int main() {
    std::thread a(consumer), b(consumer);
    for (int i = 1; i <= 100; ++i) {
        { std::lock_guard lock(m); jobs.push(i); }
        cv.notify_one();                      // một việc mới: gọi một người
    }
    { std::lock_guard lock(m); done = true; }
    cv.notify_all();                          // hết giờ: gọi tất cả
    a.join();
    b.join();
    std::cout << sum << "\n";
}
```
```output
5050
```

Để ý điều kiện chờ có **hai** vế: có việc, **hoặc** đã xong. Thiếu vế sau thì consumer ngủ mãi khi hết việc, và `join` không bao giờ trả về. Thứ tự kiểm tra cũng quan trọng: hỏi `jobs.empty()` trước, nên các việc còn lại vẫn được làm hết.

C++20 cho cách viết ngắn hơn. `std::jthread` có sẵn lời xin dừng, và `condition_variable_any` biết lắng nghe nó, nên không cần cờ `done`:

```cpp run
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <queue>
#include <thread>

int main() {
    std::mutex m;
    std::condition_variable_any cv;
    std::queue<int> jobs;
    int sum = 0;
    {
        std::jthread worker([&](std::stop_token stop) {
            std::unique_lock lock(m);
            // false: được xin dừng và hết việc
            while (cv.wait(lock, stop, [&] { return !jobs.empty(); })) {
                sum += jobs.front();
                jobs.pop();
            }
        });
        for (int i = 1; i <= 10; ++i) {
            { std::lock_guard lock(m); jobs.push(i); }
            cv.notify_one();
        }
    }                                         // jthread: xin dừng, chờ làm nốt
    std::cout << sum << "\n";
}
```
```output
55
```

### Bên dưới

**Hàng đợi cần có giới hạn.** Producer nhanh hơn consumer thì hàng đợi dài mãi cho tới khi hết RAM. Khi đầy, producer phải **chờ**. Đó gọi là *backpressure*: áp lực dội ngược về bên tạo ra việc.

Lúc này có hai loại người chờ, chờ hai chuyện **khác nhau**:

| Ai chờ | Chờ điều gì | Ai báo |
|---|---|---|
| consumer | hàng đợi **có phần tử** | producer, sau khi thêm |
| producer | hàng đợi **còn chỗ** | consumer, sau khi lấy |

Vì vậy cần **hai** `condition_variable`. Nếu chỉ dùng một với `notify_one`: consumer vừa lấy ra một phần tử, báo "còn chỗ rồi", nhưng chuông lại đánh thức một **consumer khác**. Nó thấy hàng rỗng, ngủ lại. Producer thì không được gọi. Cả chương trình đứng yên.

Bạn sẽ tự viết hàng đợi có giới hạn và hàm `close()` trong phần luyện code. Đây là đề đa luồng hay gặp nhất, nên tập cho tới khi viết được không cần nhìn.

### Khi nào dùng

Khi hai bên chạy lệch tốc độ, hoặc khi việc chậm (ghi đĩa, gọi mạng) không được làm chậm việc chính. Khi chỉ có **một** producer và **một** consumer mà cần cực nhanh, có thể thay bằng [hàng đợi vòng không khóa](#/vi/l/atomics-memory-order).

### Lỗi hay gặp

**Quên cách dừng.** Consumer ngủ chờ việc không bao giờ tới, và chương trình không thoát được. Interviewer gần như luôn hỏi điểm này.

**Làm việc khi còn giữ khóa.** Có mười consumer mà mỗi lúc chỉ một làm được. Lấy phần tử ra, mở khóa, rồi mới xử lý.

**Dừng bằng `notify_one`.** Hai consumer đang ngủ, chỉ một người được gọi dậy để về. Người kia ngủ mãi.

## 6. Kết hợp và so sánh

**Ba kiểu "không tiến triển":**

| | Deadlock | Livelock | Starvation |
|---|---|---|---|
| Thread đang làm gì | ngủ, chờ nhau | chạy liên tục nhưng không xong việc | chờ mãi vì người khác luôn được trước |
| CPU | gần 0% | cao | tùy |
| Cách chữa | thứ tự khóa, `scoped_lock` | chờ ngẫu nhiên rồi thử lại | khóa công bằng, xếp hàng |

**Bốn cách chờ:**

| | condition_variable | Semaphore | `future` | Lặp hỏi và `sleep` |
|---|---|---|---|---|
| Chờ cái gì | điều kiện bất kỳ | bộ đếm lớn hơn 0 | một kết quả, một lần | bất kỳ |
| Tín hiệu tới sớm thì | mất, nên phải có biến điều kiện | được đếm lại | được giữ | không có tín hiệu |
| Tốn CPU khi chờ | không | không | không | có, và phản hồi chậm |

**Dùng mọi thứ trong một ví dụ: bộ ghi log chạy nền.** Nhiều thread gọi `log`, một thread riêng lo ghi, và khi hủy thì không mất dòng nào:

```cpp run
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

class Logger {
    std::mutex m;
    std::condition_variable_any cv;
    std::vector<std::string> pending;         // m bảo vệ
    std::vector<std::string> file;            // giả làm file, chỉ worker đụng tới
    std::jthread worker;  // khai báo CUỐI: mọi thứ khác đã sẵn sàng

    void run(std::stop_token stop) {
        std::unique_lock lock(m);
        while (cv.wait(lock, stop, [&] { return !pending.empty(); })) {
            std::vector<std::string> batch;
            batch.swap(pending);              // lấy cả lô
            lock.unlock();                    // ghi file rất chậm: làm ngoài khóa
            for (auto& line : batch) file.push_back(std::move(line));
            lock.lock();
        }
    }

public:
    Logger() : worker([this](std::stop_token s) { run(s); }) {}
    ~Logger() {
        worker.request_stop();
        worker.join();                        // không giữ khóa khi join
        std::cout << file.size() << " lines written\n";
    }
    void log(std::string line) {
        {
            std::lock_guard lock(m);
            pending.push_back(std::move(line));
        }
        cv.notify_one();
    }
};

int main() {
    Logger logger;
    std::vector<std::jthread> threads;
    for (int t = 0; t < 3; ++t)
        threads.emplace_back([&] { for (int i = 0; i < 100; ++i) logger.log("hello"); });
}
```
```output
300 lines written
```

Mỗi quyết định ở đây tránh một lỗi trong bài:

1. `worker` khai báo cuối cùng, nên khi thread bắt đầu chạy thì `m`, `cv`, `pending` đã tồn tại.
2. `wait` kèm điều kiện và lời xin dừng, nên không mất tín hiệu và luôn thoát được.
3. Lấy cả lô rồi mở khóa mới ghi, nên các thread gọi `log` không phải chờ đĩa.
4. Destructor `join` mà không giữ khóa, nên không tự gây deadlock.

**Hệ thống đang chạy bị treo, nghi deadlock. Làm gì?**

1. Xem CPU. Gần 0% thì nghĩ tới deadlock hoặc chờ I/O. 100% thì nghĩ tới livelock hoặc vòng lặp.
2. Gắn gdb vào process: `gdb -p PID`, rồi `thread apply all bt` để in stack của **mọi** thread. Các thread cùng đứng ở hàm khóa mutex là nghi phạm.
3. Tìm xem ai giữ khóa nào. Với glibc, mutex có trường `__owner` ghi số hiệu thread đang giữ. Vẽ mũi tên "ai chờ ai", thấy vòng tròn là đã tìm ra.
4. Lưu lại bằng chứng bằng `gcore PID` **trước khi** khởi động lại dịch vụ. Khởi động lại ngay là mất hết dấu vết.
5. Chạy test với ThreadSanitizer. Nó báo *lock-order-inversion* (hai khóa bị khóa theo hai thứ tự) **ngay cả khi** lần chạy đó chưa bị treo.

## 7. Câu hỏi phỏng vấn

### [dc-what] [fresher] Deadlock là gì? Cho ví dụ.
@short
Là khi hai hay nhiều thread chờ nhau theo vòng tròn nên không ai chạy tiếp được. Ví dụ thread A giữ khóa 1 và chờ khóa 2, thread B giữ khóa 2 và chờ khóa 1. Chương trình đứng yên, CPU gần như bằng 0. Cách tránh đơn giản nhất là mọi nơi đều khóa theo cùng một thứ tự.
@detail
Một thread cũng tự deadlock được: khóa `std::mutex` hai lần (theo chuẩn là UB).
@follow Khác gì vòng lặp vô hạn? :: Vòng lặp vô hạn thì CPU chạy 100%. Deadlock thì các thread đều ngủ.
@trap Chỉ nói "chương trình bị treo".
@key
- chờ vòng tròn
- ví dụ hai khóa
- cùng thứ tự khóa

### [dc-cv] [fresher] condition_variable dùng để làm gì?
@short
Để một thread ngủ chờ tới khi điều kiện nào đó đúng, và thread khác đánh thức nó. Ví dụ consumer chờ hàng đợi có phần tử. So với việc vừa lặp vừa sleep, nó không tốn CPU và phản hồi ngay. Nó luôn đi cùng một mutex và một biến điều kiện.
@detail
Dùng `unique_lock` chứ không phải `lock_guard`, vì `wait` cần mở rồi khóa lại.
@follow Vì sao cần mutex? :: Để việc kiểm tra điều kiện và việc đi ngủ không bị thread khác chen vào giữa. Nếu bị chen, tín hiệu sẽ mất.
@trap Nói condition_variable tự lưu điều kiện.
@key
- ngủ chờ, được đánh thức
- mutex, biến điều kiện
- không tốn CPU

### [dc-conditions] [junior] Bốn điều kiện của deadlock là gì? Phòng tránh thế nào?
@short
Loại trừ lẫn nhau, giữ và chờ, không giật lại được, và chờ vòng tròn. Phải có đủ cả bốn, nên phá một là được. Thực tế em phá chờ vòng tròn bằng thứ tự khóa cố định, hoặc phá giữ và chờ bằng scoped_lock khóa tất cả cùng lúc. Ngoài ra giữ khóa ngắn và không gọi code lạ khi đang giữ.
@detail
Không có thứ tự tự nhiên thì so địa chỉ mutex bằng `std::less`.
@follow try_lock giúp thế nào? :: Không lấy được thì nhả hết và thử lại, nên không vừa giữ vừa chờ. Phải chờ một khoảng ngẫu nhiên, nếu không dễ thành livelock.
@trap Liệt kê bốn điều kiện mà không nói cách phá.
@key
- bốn điều kiện
- phá một
- thứ tự khóa
- scoped_lock

### [dc-spurious] [junior] Spurious wakeup là gì? Xử lý thế nào?
@short
Là khi wait tỉnh dậy dù không ai notify, chuẩn cho phép điều này. Vì vậy phải kiểm tra lại điều kiện sau khi tỉnh, bằng vòng while hoặc dùng wait có truyền điều kiện. Kể cả không có spurious wakeup thì vẫn cần, vì thread khác có thể đã lấy mất phần tử trước.
@detail
`cv.wait(lock, pred)` đúng bằng `while (!pred()) cv.wait(lock);`.
@follow Dùng if thay while thì sao? :: Có thể chạy tiếp khi hàng đợi rỗng, và pop trên hàng đợi rỗng là UB.
@trap Nói "hiếm khi xảy ra nên bỏ qua".
@key
- tỉnh không do notify
- while, điều kiện
- bị thread khác lấy trước

### [dc-lost] [middle] Lost wakeup là gì? Vì sao phải đổi điều kiện khi đang giữ khóa?
@short
Là khi notify xảy ra lúc chưa ai chờ nên tín hiệu mất, và thread vào chờ sau đó ngủ mãi. Nếu đổi cờ mà không khóa, có khoảng hở: consumer vừa kiểm tra thấy sai, chưa kịp ngủ, thì producer đổi cờ và notify. Giữ khóa khi đổi cờ sẽ đóng khoảng hở đó, vì consumer giữ khóa từ lúc kiểm tra tới lúc ngủ.
@detail
Còn `notify` thì gọi trong hay ngoài khóa đều đúng. Gọi ngoài khóa tránh việc thread vừa tỉnh đã phải chờ khóa.
@follow Khi nào nên notify khi đang giữ khóa? :: Khi condition_variable có thể bị hủy ngay sau khi điều kiện đúng, ví dụ thread kia tỉnh dậy rồi xóa object chứa nó.
@trap Nghĩ cờ atomic là đủ.
@key
- tín hiệu không được lưu
- khoảng hở kiểm tra và ngủ
- đổi cờ trong khóa

### [dc-queue] [middle] Bạn thiết kế hàng đợi producer-consumer thế nào?
@short
Một queue, một mutex, và hai condition variable: một báo có phần tử, một báo còn chỗ. push chờ khi đầy, pop chờ khi rỗng, và luôn chờ kèm điều kiện. Thêm hàm close: đánh dấu đóng rồi notify_all, pop trả về optional rỗng khi đã đóng và hết phần tử. Giới hạn kích thước để producer nhanh không làm hết RAM.
@detail
Move phần tử ra ngoài và mở khóa trước khi `notify`.

Để tối ưu: lấy nhiều phần tử mỗi lần khóa, hoặc dùng hàng đợi lock-free khi chỉ có một producer và một consumer.
@follow Vì sao dùng hai condition variable? :: Nếu dùng một và notify_one, tín hiệu "còn chỗ" có thể đánh thức một consumer khác thay vì producer, và chương trình kẹt.
@trap Quên cách dừng, nên consumer ngủ mãi khi chương trình kết thúc.
@key
- mutex, hai cv
- chờ kèm điều kiện
- giới hạn kích thước
- close, notify_all

### [dc-debug] [senior] Hệ thống đang chạy bị treo, nghi deadlock. Bạn làm gì?
@short
Em gắn gdb vào process và chạy thread apply all bt để xem mọi thread đang đứng ở đâu. Các thread cùng dừng ở lock thì xem mỗi thread giữ và chờ mutex nào; với glibc, mutex có trường owner ghi số hiệu thread. Lưu core dump bằng gcore rồi mới khởi động lại dịch vụ. Sau đó chạy test với ThreadSanitizer vì nó báo được thứ tự khóa ngược nhau.
@detail
TSan báo *lock-order-inversion* ngay cả khi lần chạy đó chưa bị treo.

CPU gần 0% thì nghĩ tới deadlock hoặc chờ I/O. CPU 100% thì nghĩ tới livelock hoặc vòng lặp.
@follow Phòng ngừa lâu dài thế nào? :: Gán cấp cho từng mutex và bản debug kiểm tra chỉ được khóa từ cấp cao xuống thấp, có watchdog, và giảm số chỗ phải giữ hai khóa.
@trap Khởi động lại ngay và mất hết dấu vết.
@key
- gdb, thread apply all bt
- mutex owner
- gcore trước khi khởi động lại
- TSan lock-order-inversion

### [dc-callback] [senior] Vì sao không nên gọi callback khi đang giữ khóa? Sửa thế nào?
@short
Vì mình không biết callback làm gì: nó có thể gọi ngược lại object của mình và khóa đúng mutex đó, khóa mutex khác theo thứ tự ngược, hoặc chạy rất lâu. Em copy danh sách callback khi đang khóa, mở khóa rồi mới gọi. Hệ quả là callback có thể được gọi ngay sau khi vừa hủy đăng ký, nên phải ghi rõ hoặc giữ bằng weak_ptr.
@detail
Tránh vá bằng `recursive_mutex`: hết treo, nhưng callback có thể sửa danh sách trong lúc đang duyệt.
@follow Nguyên tắc chung là gì? :: Khi giữ khóa chỉ chạy code mình kiểm soát hoàn toàn. Điều này gồm cả destructor và hàm copy của kiểu do người dùng cung cấp.
@trap Trả lời "dùng recursive_mutex".
@key
- gọi ngược, thứ tự khóa
- copy ra, mở khóa, gọi
- vòng đời, weak_ptr
- không dùng recursive_mutex

## 8. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Deadlock cần đủ bốn điều kiện; phá chờ vòng tròn bằng thứ tự khóa.
2. Nhiều mutex: `std::scoped_lock(a, b)`.
3. `wait` luôn kèm điều kiện.
4. Đổi điều kiện khi giữ khóa, rồi mới notify.
5. Hàng đợi phải có giới hạn và cách đóng.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| deadlock | ĐÉT-lo(k) | Both threads wait forever: that is a deadlock. |
| lock ordering | lo(k) O-đờ-rinh | A fixed lock order prevents the cycle. |
| spurious wakeup | XPIU-ri-ợt(s) UÊY-cấp | The predicate handles spurious wakeups. |
| to notify | tơ NÂU-tờ-phai | The producer notifies one consumer. |
| bounded queue | BAUN-địt kiu | I would use a bounded queue. |

**Đọc thêm:** [std::condition_variable](https://en.cppreference.com/w/cpp/thread/condition_variable) · [OSTEP: Condition variables](https://pages.cs.wisc.edu/~remzi/OSTEP/threads-cv.pdf) · [OSTEP: Concurrency bugs](https://pages.cs.wisc.edu/~remzi/OSTEP/threads-bugs.pdf)
