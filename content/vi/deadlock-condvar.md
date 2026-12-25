# Deadlock và condition_variable
@hook Hai chủ đề luôn đi cùng nhau: làm sao để các thread **chờ nhau đúng cách**, và điều gì xảy ra khi chúng chờ nhau mãi mãi. Bài "viết hàng đợi producer-consumer" là đề code đa luồng hay gặp nhất.

## 1. Định nghĩa và cách hoạt động

**Deadlock**: các thread chờ nhau theo vòng tròn nên không ai chạy tiếp được. Cần đủ **bốn điều kiện Coffman**:

1. Loại trừ lẫn nhau: tài nguyên chỉ một thread giữ.
2. Giữ và chờ: đang giữ cái này, xin thêm cái khác.
3. Không giật lại được.
4. Chờ vòng tròn.

Phá **một** điều kiện là hết deadlock. Dễ phá nhất là điều kiện 4: mọi nơi khóa theo cùng một thứ tự.

```diagram deadlock-cycle
1. Thread A khóa mutex 1.
2. Cùng lúc, thread B khóa mutex 2.
3. A cần thêm mutex 2, B cần thêm mutex 1. Cả hai chờ mãi.
4. Nếu ai cũng khóa 1 trước rồi mới tới 2, B sẽ chờ ngay từ đầu mà chưa giữ gì.
```

```cpp run
#include <iostream>
#include <mutex>
#include <thread>

struct Account { std::mutex m; int balance = 100; };

void transfer(Account& from, Account& to, int amount) {
    std::scoped_lock lock(from.m, to.m);     // khóa cả hai, không bao giờ deadlock
    from.balance -= amount;
    to.balance += amount;
}

int main() {
    Account a, b;
    std::thread t1([&] { for (int i = 0; i < 1000; ++i) transfer(a, b, 1); });
    std::thread t2([&] { for (int i = 0; i < 1000; ++i) transfer(b, a, 1); });
    t1.join();
    t2.join();
    std::cout << a.balance << " " << b.balance << "\n";
}
```
```output
100 100
```

`scoped_lock` khóa một cái rồi **thử** cái còn lại. Không được thì nhả ra và làm lại, nên không bao giờ vừa giữ vừa chờ.

### Condition variable: chờ một điều kiện

Thay vì hỏi liên tục "có việc chưa?", thread ngủ cho tới khi được báo.

`cv.wait(lock, điều_kiện)` làm ba việc:

1. Kiểm tra điều kiện. Đúng thì đi tiếp ngay, không ngủ.
2. Sai thì **mở khóa và ngủ** trong một bước không thể chen vào giữa.
3. Khi được đánh thức: khóa lại, kiểm tra lại từ đầu.

```cpp run
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <queue>
#include <thread>

std::mutex m;
std::condition_variable cv;
std::queue<int> jobs;
bool done = false;

void consumer() {
    int sum = 0;
    while (true) {
        std::unique_lock<std::mutex> lock(m);
        cv.wait(lock, [] { return !jobs.empty() || done; });   // luôn kèm điều kiện
        if (jobs.empty()) break;                               // hết việc và đã xong
        sum += jobs.front();
        jobs.pop();
    }
    std::cout << sum << "\n";
}

int main() {
    std::thread t(consumer);
    for (int i = 1; i <= 10; ++i) {
        { std::lock_guard<std::mutex> lock(m); jobs.push(i); }
        cv.notify_one();
    }
    { std::lock_guard<std::mutex> lock(m); done = true; }
    cv.notify_all();
    t.join();
}
```
```output
55
```

### Bên dưới: vì sao phải kiểm tra lại điều kiện?

- **Spurious wakeup**: chuẩn cho phép `wait` tỉnh dậy dù không ai báo.
- **Bị cướp mất**: được báo, nhưng thread khác lấy phần tử trước khi bạn khóa lại được.

## 2. Cách dùng và lưu ý

- Cần nhiều khóa: `std::scoped_lock(a, b)`. Khóa lồng qua nhiều hàm: quy định thứ tự và ghi lại.
- Sửa điều kiện **khi đang giữ khóa**, rồi mới `notify`.
- `notify_one` khi một thread xử lý được; `notify_all` khi trạng thái chung thay đổi, như lúc dừng.
- Luôn có đường thoát: cờ `done` hoặc `std::stop_token` với `condition_variable_any`.

### Lỗi 1: `wait` không kèm điều kiện

`cv.wait(lock);` một mình sẽ sai theo hai cách: tỉnh dậy khi chưa có gì, hoặc ngủ mãi vì tín hiệu tới **trước** khi nó bắt đầu chờ (lost wakeup). Tín hiệu không được lưu lại.

### Lỗi 2: đổi cờ mà không khóa

Dù cờ là `atomic`, vẫn phải đổi nó trong khóa. Nếu không, thông báo có thể rơi đúng giữa lúc thread kia vừa kiểm tra xong và chưa kịp ngủ.

### Lỗi 3: gọi callback khi đang giữ khóa

Callback có thể gọi ngược vào object của bạn và khóa lại chính mutex đó. Copy danh sách ra, mở khóa, rồi mới gọi.

### Lỗi 4: join khi đang giữ khóa

Destructor giữ khóa rồi `join`, trong khi thread kia cần khóa đó để kết thúc: deadlock dù chỉ có một mutex.

## 3. So sánh

| | Deadlock | Livelock | Starvation |
|---|---|---|---|
| Thread đang làm gì | ngủ, chờ nhau | chạy liên tục nhưng không tiến triển | chờ mãi vì người khác luôn được ưu tiên |
| CPU | gần 0% | cao | tùy |
| Cách chữa | thứ tự khóa, `scoped_lock` | chờ ngẫu nhiên rồi thử lại | khóa công bằng, hàng đợi |

| | condition_variable | Semaphore | `future` | Vòng lặp hỏi + sleep |
|---|---|---|---|---|
| Chờ cái gì | điều kiện bất kỳ | bộ đếm > 0 | một kết quả, một lần | bất kỳ |
| Tín hiệu tới sớm | mất, phải có biến điều kiện | được đếm lại | được giữ | không có |
| Tốn CPU khi chờ | không | không | không | có, và phản hồi chậm |

| | `notify_one` | `notify_all` |
|---|---|---|
| Đánh thức | một thread | mọi thread |
| Dùng khi | mỗi tín hiệu là một việc như nhau | dừng, hoặc các thread chờ điều kiện khác nhau |
| Rủi ro | đánh thức nhầm thread | nhiều thread dậy rồi ngủ lại |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
