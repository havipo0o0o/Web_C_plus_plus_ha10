# Process, thread và IPC
@hook "Process khác thread thế nào" gần như buổi phỏng vấn nào cũng hỏi. Câu trả lời tốt không dừng ở "thread nhẹ hơn", mà nói được cái gì chung, cái gì riêng, và hậu quả của điều đó.

## Tổng quan

Bạn vừa nghe nhạc, vừa tải file, vừa gõ văn bản. Máy làm nhiều việc cùng lúc. Có hai cách để một chương trình chia việc ra: tạo thêm **process**, hoặc tạo thêm **thread**.

Hãy hình dung một công ty. **Process** là một công ty có văn phòng riêng, khóa cửa riêng. **Thread** là nhân viên trong văn phòng đó. Mọi nhân viên dùng chung tủ hồ sơ và bảng trắng, nhưng mỗi người có bàn làm việc riêng.

Nhân viên cùng phòng trao đổi rất nhanh: viết lên bảng là ai cũng thấy. Bù lại, hai người cùng sửa một chỗ trên bảng thì loạn, và một người làm cháy văn phòng thì cả công ty nghỉ việc. Hai công ty khác nhau thì an toàn với nhau, nhưng muốn nói chuyện phải gửi thư. "Gửi thư" chính là **IPC**.

```map
Process :: Một chương trình đang chạy, có bộ nhớ riêng.
Thread :: Một luồng chạy bên trong process, dùng chung bộ nhớ.
std::thread và std::jthread :: Tạo thread, chờ nó xong, lấy kết quả.
Context switch :: CPU đổi từ thread này sang thread khác.
Thread pool :: Vài thread cố định thay nhau làm nhiều việc.
IPC :: Các process nói chuyện với nhau.
```

## 1. Process

### Là gì

Chương trình nằm trên đĩa chỉ là một file. Khi bạn chạy nó, hệ điều hành tạo ra một **process**: bản đang chạy của chương trình đó. Mở cùng một chương trình ba lần thì có ba process.

Mỗi process có:

- [không gian địa chỉ](#/vi/l/virtual-memory) **riêng**, nên không đọc được bộ nhớ của process khác;
- danh sách file đang mở, thư mục hiện tại, quyền của người dùng;
- một số hiệu gọi là **PID**;
- ít nhất một thread để chạy code.

Trên Linux và macOS, process mới sinh ra từ process cũ bằng `fork()`. Process cũ gọi là **cha**, process mới gọi là **con**.

```diagram fork-wait
1. `fork()` tạo ra process con. Từ đây cha và con chạy cùng lúc.
2. Con chạy xong mà cha chưa hỏi kết quả. Con trở thành **zombie**: đã chết, nhưng còn giữ một dòng trong bảng process để chờ cha tới lấy mã thoát.
3. Cha gọi `wait()`, nhận mã thoát. Dòng đó được xóa, zombie biến mất.
4. Trường hợp ngược lại: cha chết trước. Con thành **orphan** (mồ côi), vẫn chạy bình thường và được process số 1 (*init*) nhận nuôi.
```

### Cách dùng

Cha tạo con, con làm việc rồi báo lại bằng **mã thoát**, cha chờ và đọc mã đó:

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    std::cout << "one process" << std::endl;
    pid_t pid = fork();                     // từ đây có hai process
    if (pid == 0) {                         // con nhận 0
        std::cout << "child:  fork gave me 0" << std::endl;
        _exit(7);                           // kết thúc với mã thoát 7
    }
    int status = 0;                         // cha nhận PID của con
    waitpid(pid, &status, 0);               // chờ con và lấy mã thoát
    std::cout << "parent: my child exited with " << WEXITSTATUS(status) << std::endl;
}
```
```output
one process
child:  fork gave me 0
parent: my child exited with 7
```

Điểm khó quen nhất: `fork()` được gọi **một** lần nhưng trả về **hai** lần, mỗi process một lần. Dòng `if` là chỗ hai bên tách ra hai hướng.

Muốn con chạy một **chương trình khác**, gọi tiếp `exec`. Đây chính là cách shell chạy mọi lệnh bạn gõ:

```cpp
if (fork() == 0) {
    // thay toàn bộ code của con bằng chương trình ls
    execlp("ls", "ls", "-l", nullptr);
    _exit(127);                          // chỉ tới đây nếu exec thất bại
}
```

`exec` thành công thì không bao giờ quay lại, vì code cũ đã bị thay hết.

### Bên dưới

Hệ điều hành giữ cho mỗi process một hồ sơ gồm PID, bảng trang, danh sách file đang mở, trạng thái. `fork` copy hồ sơ này, còn RAM thì dùng [copy-on-write](#/vi/l/virtual-memory) nên không phải copy ngay.

Windows không có `fork`. Hàm `CreateProcess` tạo thẳng một process chạy chương trình mới.

### Khi nào dùng

Chọn process khi cần **cô lập**: một phần có thể crash hoặc bị tấn công mà phần còn lại phải sống. Trình duyệt chạy mỗi trang web trong một process vì lý do này. Process cũng hợp khi hai phần viết bằng hai ngôn ngữ, hoặc cần cập nhật và khởi động lại riêng.

### Lỗi hay gặp

**Quên `wait`.** Mỗi con chạy xong để lại một zombie. Zombie không tốn CPU hay RAM đáng kể, nhưng chiếm một PID, và nhiều quá thì không tạo được process mới. Hãy gọi `waitpid`, hoặc đặt `signal(SIGCHLD, SIG_IGN)` để báo rằng bạn không cần mã thoát.

**Cố `kill` một zombie.** Nó đã chết rồi. Phải sửa process **cha**: cho cha gọi `wait`, hoặc kết thúc cha để init dọn. Trong container, chương trình của bạn thường là PID 1, tức đóng luôn vai init mà không biết dọn. Vì vậy người ta thêm một init nhỏ như `tini`.

**Chữ bị in hai lần.** Hãy đoán đoạn này in gì:

```cpp bad run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    std::cout << "hello ";          // còn nằm trong buffer, chưa in ra
    if (fork() == 0) return 0;      // con copy cả buffer, thoát thì in ra
    wait(nullptr);
}                                   // cha thoát, in buffer của mình
```
```output
hello hello
```

`fork` copy toàn bộ bộ nhớ, kể cả phần chữ đang chờ in. Cách sửa: gọi `std::cout << std::flush` trước `fork`, và cho con thoát bằng `_exit` (không dọn dẹp, không in buffer) thay vì `return` hay `exit`.

## 2. Thread

### Là gì

**Thread** (luồng) là một dòng chạy lệnh bên trong process. Process nào cũng có sẵn một thread, là thread chạy `main`. Tạo thêm thread là có thêm một dòng chạy nữa trong **cùng** bộ nhớ đó.

```diagram process-threads
1. Process có code, data, heap và ít nhất một thread.
2. Thêm thread: chỉ thêm một stack và một bộ thanh ghi, còn lại **dùng chung**.
3. Process khác có không gian địa chỉ riêng. Nó crash cũng không kéo theo process A.
4. Hai process muốn chia sẻ dữ liệu phải nhờ hệ điều hành, ví dụ shared memory.
```

Bảng này nên thuộc, vì đây là phần trả lời chính của câu "process khác thread thế nào":

| | Dùng chung giữa các thread | Riêng của mỗi thread |
|---|---|---|
| Bộ nhớ | code, biến toàn cục, heap | stack, biến `thread_local` |
| Trạng thái | file đang mở, thư mục hiện tại | thanh ghi, `errno`, mức ưu tiên |

### Cách dùng

So sánh trực tiếp: một thread và một process con cùng sửa một biến toàn cục.

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <thread>
#include <unistd.h>

int value = 1;

int main() {
    std::thread t([] { value += 10; });     // cùng bộ nhớ với main
    t.join();
    std::cout << "after the thread:  " << value << std::endl;

    pid_t pid = fork();
    if (pid == 0) {
        value += 100;                       // sửa bản riêng của con
        _exit(0);
    }
    waitpid(pid, nullptr, 0);
    std::cout << "after the process: " << value << std::endl;
}
```
```output
after the thread:  11
after the process: 11
```

Thread cộng 10 và `main` thấy ngay. Process con cộng 100 vào bản của nó rồi chết, `main` không hề biết.

### Bên dưới

Trên Linux, thread và process đều được tạo bằng **cùng một** lời gọi hệ thống là `clone`. Chỉ khác ở chỗ xin dùng chung những gì: dùng chung bộ nhớ thì là thread, không thì là process. Hệ điều hành chia CPU cho từng **thread**, không phải cho từng process.

Mỗi thread được dành khoảng 8 MB địa chỉ cho stack. Nhưng RAM chỉ [được gắn khi chạm tới](#/vi/l/virtual-memory), nên một nghìn thread xin 8 GB địa chỉ mà thực tế chỉ tốn vài MB.

### Khi nào dùng

Khi các phần việc cần **cùng một khối dữ liệu lớn**, hoặc trao đổi rất thường xuyên. Không phải copy, không phải đóng gói, chỉ cần [khóa](#/vi/l/race-mutex) đúng cách.

### Lỗi hay gặp

**Chỉ trả lời "thread là process nhẹ".** Interviewer chờ bạn nói cái gì chung, cái gì riêng, rồi hậu quả: chung bộ nhớ nên nhanh, nhưng phải đồng bộ, và một thread hỏng thì cả process chết.

**Nghĩ lỗi của thread nào chỉ thread đó chịu.** Một thread gây segfault là cả process chết. Exception thoát ra khỏi hàm của thread cũng vậy, và `try` quanh chỗ tạo thread không bắt được:

```cpp bad run expect=terminate
#include <iostream>
#include <stdexcept>
#include <thread>

int main() {
    try {
        std::thread t([] { throw std::runtime_error("oops"); });
        t.join();
    } catch (const std::exception& e) {     // không bao giờ tới đây
        std::cout << "caught " << e.what() << "\n";
    }
}
```

Mỗi thread có stack riêng, nên exception chỉ đi ngược stack của **chính nó**. Tới đỉnh mà không ai bắt thì `std::terminate`. Hãy bắt exception bên trong thread, hoặc dùng `std::async` ở phần sau.

**Đưa địa chỉ biến cục bộ cho thread khác.** Về kỹ thuật thì đọc được, vì chung không gian địa chỉ. Nhưng phải chắc chắn biến đó **còn sống** lúc thread kia dùng tới.

## 3. std::thread và std::jthread

### Là gì

`std::thread` là object đại diện cho một thread. Tạo object là thread **chạy ngay**. Trước khi object bị hủy, bạn phải chọn một trong hai:

- **`join()`**: đứng chờ tới khi thread chạy xong rồi mới đi tiếp.
- **`detach()`**: buông ra, thread tự chạy và không ai chờ được nữa.

`std::jthread` (C++20) là bản tiện hơn: tự `join` khi bị hủy, và có sẵn cách xin thread dừng lại.

### Cách dùng

Ba thread, mỗi thread tính một tổng và ghi vào ô của riêng nó:

```cpp run
#include <functional>
#include <iostream>
#include <thread>
#include <vector>

void work(int id, long long& out) {
    long long sum = 0;
    for (int i = 1; i <= 1000; ++i) sum += i * id;
    out = sum;
}

int main() {
    std::vector<long long> result(3);
    std::vector<std::thread> threads;
    for (int i = 0; i < 3; ++i)
        // hàm rồi tới các tham số
        threads.emplace_back(work, i + 1, std::ref(result[i]));
    for (auto& t : threads) t.join();                              // chờ cả ba
    std::cout << result[0] << " " << result[1] << " " << result[2] << "\n";
}
```
```output
500500 1001000 1501500
```

Hai chi tiết cần để ý:

- **`std::ref`**: tham số luôn được **copy** vào thread mới, để không phụ thuộc biến bên ngoài còn sống hay không. Muốn truyền tham chiếu thật thì phải nói rõ bằng `std::ref`.
- **Đọc `result` sau `join`**: `join` bảo đảm mọi thứ thread đã ghi đều thấy được. Đọc trước đó là [data race](#/vi/l/race-mutex).

Nếu chỉ cần **chạy một hàm rồi lấy kết quả**, `std::async` gọn hơn. Nó trả về `std::future`, một tờ phiếu hẹn: gọi `get()` thì chờ và nhận kết quả. Exception ném trong thread kia cũng được chuyển về đây:

```cpp run
#include <future>
#include <iostream>
#include <stdexcept>

int divide(int a, int b) {
    if (b == 0) throw std::runtime_error("division by zero");
    return a / b;
}

int main() {
    std::future<int> good = std::async(std::launch::async, divide, 10, 2);
    std::future<int> bad = std::async(std::launch::async, divide, 10, 0);
    std::cout << good.get() << "\n";
    try {
        bad.get();  // ném lại exception ở thread này
    } catch (const std::exception& e) {
        std::cout << "caught: " << e.what() << "\n";
    }
}
```
```output
5
caught: division by zero
```

### Bên dưới

**`jthread` dừng thread thế nào?** Không thể giết một thread từ bên ngoài một cách an toàn, vì nó có thể đang giữ khóa. Chỉ có thể **xin** nó dừng, và nó phải tự kiểm tra lời xin đó:

```cpp run
#include <chrono>
#include <iostream>
#include <thread>

int main() {
    using namespace std::chrono_literals;
    int rounds = 0;
    {
        std::jthread worker([&rounds](std::stop_token stop) {
            while (!stop.stop_requested()) {     // tới lúc dừng chưa?
                ++rounds;
                std::this_thread::sleep_for(1ms);
            }
        });
        std::this_thread::sleep_for(20ms);
    }                                            // hết scope: xin dừng, rồi join
    std::cout << std::boolalpha << "worked and stopped: " << (rounds > 0) << "\n";
}
```
```output
worked and stopped: true
```

### Khi nào dùng

| Bạn cần | Dùng |
|---|---|
| chạy một hàm, lấy kết quả hoặc exception | `std::async`, rồi `future.get()` |
| một thread sống lâu, có thể dừng | `std::jthread` và `stop_token` |
| rất nhiều việc nhỏ | thread pool, xem phần 5 |
| chạy rồi bỏ mặc | gần như không nên; nếu có thì `detach` |

### Lỗi hay gặp

**Quên cả `join` lẫn `detach`.** Không phải là leak, mà là chương trình **chết ngay**:

```cpp bad run expect=terminate
#include <thread>

int main() {
    std::thread t([] {});
}                               // t bị hủy khi chưa join: std::terminate
```

Điều này cũng xảy ra khi có exception nằm giữa lúc tạo và lúc `join`. `std::jthread` không bị lỗi này.

**`detach` rồi dùng biến cục bộ.** Hàm kết thúc, biến biến mất, còn thread thì vẫn chạy:

```cpp bad
void start() {
    int count = 0;
    std::thread([&count] { ++count; }).detach();   // count có thể đã chết
}
```

Khi `main` kết thúc, các thread đã `detach` cũng bị cắt ngang giữa chừng. Tránh `detach`, hoặc truyền bản copy hay `shared_ptr`.

**Bắt biến vòng lặp bằng tham chiếu.** Mọi thread cùng đọc một biến `i`, trong lúc vòng lặp đang tăng nó. Thread số 0 có thể thấy `i` bằng 2:

```cpp
for (int i = 0; i < 3; ++i) threads.emplace_back([&] { use(i); });      // sai
// đúng: mỗi thread một bản i
for (int i = 0; i < 3; ++i) threads.emplace_back([&, i] { use(i); });
```

## 4. Context switch

### Là gì

Máy có 8 nhân mà đang chạy 300 thread. Hệ điều hành cho mỗi thread chạy một chút rồi đổi người. Mỗi lần đổi như vậy gọi là **context switch** (chuyển ngữ cảnh).

"Ngữ cảnh" là những gì cần nhớ để chạy tiếp: giá trị các thanh ghi, vị trí đang chạy tới, đỉnh stack. Giống như bạn đang đọc sách thì có điện thoại: kẹp thẻ đánh dấu trang, nghe máy, rồi quay lại đúng trang đó.

```diagram context-switch
1. Thread A đang chạy. Các giá trị nó đang tính nằm trong thanh ghi của CPU.
2. Hết lượt, hoặc A phải chờ. Hệ điều hành **cất** thanh ghi của A vào bộ nhớ.
3. Nó chọn thread B và **nạp** thanh ghi của B vào CPU.
4. B chạy tiếp như chưa từng bị dừng. Nhưng lúc đầu rất chậm, vì cache đang chứa toàn dữ liệu của A.
```

### Cách dùng

Có hai kiểu đổi. **Tự nguyện**: thread phải chờ gì đó (khóa, đĩa, mạng, hoặc `sleep`) nên nhường CPU. **Không tự nguyện**: đã dùng hết lượt nên bị ngắt. Có thể đếm được:

```cpp run
#include <chrono>
#include <iostream>
#include <sys/resource.h>
#include <thread>

int main() {
    auto voluntary = [] {
        rusage u{};
        getrusage(RUSAGE_SELF, &u);
        return u.ru_nvcsw;                      // số lần tự nguyện nhường CPU
    };
    long before = voluntary();
    for (int i = 0; i < 20; ++i)
        std::this_thread::sleep_for(std::chrono::milliseconds(1));
    std::cout << std::boolalpha << "20 sleeps, at least 20 switches: "
              << (voluntary() - before >= 20) << "\n";
}
```
```output
20 sleeps, at least 20 switches: true
```

Với chương trình đang chạy, lệnh `pidstat -w 1` in số lần đổi mỗi giây của từng process.

### Bên dưới

Chi phí gồm hai phần, và câu trả lời tốt phải nói được cả hai:

- **Trực tiếp**: lưu và nạp thanh ghi, chọn thread kế tiếp. Khoảng 1 tới 5 µs.
- **Gián tiếp**: thread mới phải nạp lại dữ liệu của nó vào [cache](#/vi/l/cpu-cache). Phần này thường **lớn hơn** phần trực tiếp.

Đổi giữa hai **process** còn đắt hơn, vì phải đổi cả page table, nên TLB cũng nguội. Đổi giữa hai thread cùng process thì page table giữ nguyên.

### Khi nào dùng

Bạn không gọi context switch, nhưng có thể làm cho nó xảy ra ít đi:

- giữ số thread đang làm việc gần bằng số nhân, dùng thread pool;
- giảm thời gian giữ khóa, để ít thread phải chờ;
- gom việc nhỏ thành lô lớn;
- phục vụ hàng nghìn kết nối bằng I/O bất đồng bộ (`epoll`, Asio) thay vì mỗi kết nối một thread.

### Lỗi hay gặp

**Chỉ nói "lưu thanh ghi".** Quên cache là quên phần đắt nhất.

**Tạo nhiều thread hơn số nhân cho việc tính toán.** Máy 8 nhân, 64 thread tính toán liên tục: tổng việc vẫn vậy, chỉ thêm chi phí đổi qua đổi lại.

## 5. Thread pool

### Là gì

Tạo một thread mất khoảng 10 tới 20 µs. Nếu mỗi việc chỉ mất 5 µs thì tạo thread cho từng việc là lỗ nặng.

**Thread pool** tạo sẵn vài thread và cho chúng làm việc suốt đời chương trình. Việc mới được bỏ vào một **hàng đợi**. Thread nào rảnh thì lấy việc kế tiếp. Giống bếp nhà hàng: vài đầu bếp cố định, phiếu gọi món dán lên thanh, ai xong thì lấy phiếu tiếp.

```diagram thread-pool
1. Có 5 việc đang chờ và 3 thread tạo sẵn, tất cả đang ngủ.
2. Mỗi thread lấy một việc. Hai việc còn lại chờ trong hàng.
3. Thread 2 xong trước, lấy luôn việc 4. Không ai phải tạo thread mới.
4. Hết việc, các thread ngủ tiếp chứ không bị hủy.
```

### Cách dùng

Một pool đầy đủ chỉ khoảng 40 dòng. Hãy đọc theo thứ tự: `submit` bỏ việc vào, `loop` lấy việc ra, destructor dọn dẹp.

```cpp run
#include <condition_variable>
#include <functional>
#include <future>
#include <iostream>
#include <memory>
#include <mutex>
#include <queue>
#include <stdexcept>
#include <thread>
#include <vector>

class ThreadPool {
    std::queue<std::function<void()>> jobs;
    std::mutex m;
    std::condition_variable cv;
    bool stopping = false;
    std::vector<std::thread> workers;

    void loop() {                                    // mỗi thread chạy hàm này
        while (true) {
            std::function<void()> job;
            {
                std::unique_lock lock(m);
                // ngủ tới khi có việc
                cv.wait(lock, [&] { return stopping || !jobs.empty(); });
                if (jobs.empty()) return;            // đang dừng và đã hết việc
                job = std::move(jobs.front());
                jobs.pop();
            }                                        // mở khóa RỒI mới làm việc
            job();
        }
    }

public:
    explicit ThreadPool(int n) {
        for (int i = 0; i < n; ++i) workers.emplace_back([this] { loop(); });
    }
    template <class F>
    auto submit(F f) {
        using R = std::invoke_result_t<F>;
        auto task = std::make_shared<std::packaged_task<R()>>(std::move(f));
        std::future<R> result = task->get_future();
        {
            std::lock_guard lock(m);
            jobs.push([task] { (*task)(); });
        }
        cv.notify_one();                             // đánh thức một thread
        return result;
    }
    ~ThreadPool() {
        {
            std::lock_guard lock(m);
            stopping = true;
        }
        cv.notify_all();
        for (auto& t : workers) t.join();  // làm hết việc còn lại rồi mới xong
    }
};

int main() {
    ThreadPool pool(3);
    std::vector<std::future<int>> results;
    for (int i = 1; i <= 5; ++i) results.push_back(pool.submit([i] { return i * i; }));
    auto broken = pool.submit([]() -> int { throw std::runtime_error("broken job"); });

    for (auto& r : results) std::cout << r.get() << " ";
    try {
        broken.get();
    } catch (const std::exception& e) {
        std::cout << "| " << e.what() << "\n";
    }
}
```
```output
1 4 9 16 25 | broken job
```

- **`std::packaged_task`** bọc hàm lại: chạy xong thì kết quả, hoặc exception, tự đi vào `future`. Nhờ vậy một việc hỏng không giết chết thread của pool.
- **Mở khóa trước khi chạy `job()`**. Nếu giữ khóa thì mỗi lúc chỉ có một thread làm được, và pool thành vô nghĩa.
- **`cv.wait`** cho thread ngủ mà không tốn CPU. Cách hoạt động nằm ở bài [condition_variable](#/vi/l/deadlock-condvar).

### Bên dưới

**Chọn bao nhiêu thread?**

- Việc **tính toán**: khoảng bằng số nhân, `std::thread::hardware_concurrency()`.
- Việc chủ yếu là **chờ** (mạng, đĩa): nhiều hơn số nhân, vì phần lớn thời gian chúng ngủ. Tốt hơn nữa là I/O bất đồng bộ.

**Định luật Amdahl**: phần phải chạy tuần tự giới hạn tốc độ tối đa. Nếu `s` là phần tuần tự và có `n` nhân, chương trình chỉ nhanh lên được `1 / (s + (1 - s) / n)` lần:

| Phần tuần tự | 4 nhân | 16 nhân | vô hạn nhân |
|---|---|---|---|
| 5% | 3,5 lần | 9,1 lần | 20 lần |
| 25% | 2,3 lần | 3,4 lần | 4 lần |
| 50% | 1,6 lần | 1,9 lần | 2 lần |

Chỉ cần một phần tư công việc không chia được, thì dù có một nghìn nhân cũng không nhanh quá 4 lần.

**Khi pool lớn**, hàng đợi chung trở thành chỗ mọi thread giành nhau. Cách giải quyết là **work stealing**: mỗi thread một hàng đợi riêng, ai rảnh thì sang lấy bớt việc của người khác.

### Khi nào dùng

Khi có nhiều việc nhỏ, độc lập, tới liên tục. Trong phỏng vấn thiết kế, hãy chủ động nói ba điểm: **dừng thế nào** (làm hết hay bỏ việc còn lại), **hàng đợi có giới hạn không** (không giới hạn thì khi quá tải sẽ ăn hết RAM), và **lỗi trong việc đi về đâu**.

### Lỗi hay gặp

**Việc trong pool chờ việc khác cũng trong pool.** Nếu mọi thread đều đang chờ, không còn ai chạy việc mà chúng chờ:

```cpp bad
ThreadPool pool(1);
pool.submit([&] {
    auto inner = pool.submit([] { return 1; });
    return inner.get();  // thread duy nhất ngồi chờ việc nằm sau nó trong hàng
});
```

**Nghĩ càng nhiều thread càng nhanh.** Bốn thread chạy chậm hơn một thread là chuyện thường gặp. Hãy kiểm tra lần lượt: việc có quá nhỏ không, các thread có giành nhau một khóa không, có [false sharing](#/vi/l/cpu-cache) không, số thread có vượt số nhân không.

## 6. IPC

### Là gì

**IPC** (inter-process communication) là các cách để process **khác nhau** trao đổi dữ liệu. Vì bộ nhớ tách riêng, mọi cách đều phải nhờ hệ điều hành ở một bước nào đó.

```diagram ipc-copy
1. Pipe và socket: bên gửi copy dữ liệu **vào kernel**, bên nhận copy **ra**. Hai lần copy, bù lại kernel lo chuyện chờ và báo khi bên kia đóng.
2. Shared memory: page table của hai process trỏ vào **cùng một** khung RAM. Không copy lần nào, nhưng phải tự đồng bộ.
```

### Cách dùng

**Pipe** là một đường ống một chiều. Dấu `|` trong lệnh `ls | wc -l` chính là nó. Ở đây cha gửi, con đếm số byte nhận được:

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    int fd[2];                                    // fd[0] để đọc, fd[1] để ghi
    if (pipe(fd) != 0) return 1;
    if (fork() == 0) {
        close(fd[1]);                             // con chỉ đọc
        char c;
        int bytes = 0;
        while (read(fd[0], &c, 1) == 1) ++bytes;  // dừng khi mọi đầu ghi đã đóng
        std::cout << "child got " << bytes << " bytes" << std::endl;
        _exit(0);
    }
    close(fd[0]);                                 // cha chỉ ghi
    ssize_t sent = write(fd[1], "hello", 5);
    close(fd[1]);                                 // báo "hết rồi"
    wait(nullptr);
    std::cout << "parent sent " << sent << " bytes" << std::endl;
}
```
```output
child got 5 bytes
parent sent 5 bytes
```

**Shared memory**: xin một vùng `MAP_SHARED`, rồi hai process cùng cộng vào một bộ đếm:

```cpp run
#include <atomic>
#include <iostream>
#include <new>
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    void* m = mmap(nullptr, 4096, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    if (m == MAP_FAILED) return 1;
    auto* counter = new (m) std::atomic<int>(0);  // đặt object vào vùng chung

    pid_t pid = fork();
    for (int i = 0; i < 1000; ++i) ++*counter;  // cả cha và con đều chạy dòng này
    if (pid == 0) _exit(0);
    waitpid(pid, nullptr, 0);
    std::cout << *counter << "\n";
}
```
```output
2000
```

So với ví dụ ở phần 2: lần này `main` thấy được việc của process con, vì vùng nhớ là `MAP_SHARED`. Và bộ đếm phải là [`std::atomic`](#/vi/l/atomics-memory-order), vì hai process cũng có thể đụng nhau y như hai thread.

### Khi nào dùng

| Cách | Hợp với | Lưu ý |
|---|---|---|
| **Pipe** | cha và con, dữ liệu một chiều | đơn giản nhất |
| **Unix socket** | hai chiều, cùng máy, không cần là cha con | dễ đổi sang mạng về sau |
| **TCP socket** | có thể ở hai máy khác nhau | phải tự chia thành từng tin nhắn |
| **Message queue** | gửi theo từng gói, có thứ tự ưu tiên | kích thước gói bị giới hạn |
| **Shared memory** | dữ liệu lớn: khung hình, âm thanh | nhanh nhất, phải tự đồng bộ |
| **Signal** | báo một sự kiện: dừng lại, nạp lại cấu hình | gần như không mang được dữ liệu |

Cách chọn an toàn: bắt đầu bằng socket. Chỉ chuyển sang shared memory khi đã **đo** thấy việc copy là chỗ chậm.

### Lỗi hay gặp

**Quên đóng đầu ghi của pipe.** Bên đọc chỉ biết là hết khi **mọi** bản của đầu ghi đã đóng, kể cả bản nằm trong chính nó. Bỏ dòng `close(fd[1])` ở process con là chương trình treo mãi.

**Nghĩ shared memory thì không cần khóa.** Nó chính là chỗ cần nhất. Dùng atomic, semaphore, hoặc mutex có thuộc tính `PTHREAD_PROCESS_SHARED`. Nếu một bên chết khi đang giữ khóa, bên kia sẽ kẹt mãi, trừ khi dùng *robust mutex*.

**Đặt con trỏ vào shared memory.** Hai process có thể thấy cùng một vùng ở hai địa chỉ khác nhau. Hãy lưu **khoảng cách** từ đầu vùng. Vì lý do này cũng không đặt `std::string` hay `std::vector` vào đó, bên trong chúng có con trỏ.

## 7. Kết hợp và so sánh

| | Process | Thread |
|---|---|---|
| Bộ nhớ | riêng | chung |
| Tạo mới | khoảng 100 µs trở lên | khoảng 10–20 µs |
| Trao đổi dữ liệu | qua IPC | đọc ghi trực tiếp, cần đồng bộ |
| Một bên crash | bên kia vẫn chạy | cả process chết |
| Dễ sai ở | định dạng tin nhắn, bên kia mất kết nối | data race, deadlock |

**Concurrency và parallelism.** Hai từ này hay bị dùng lẫn. *Concurrency* là nhiều việc **cùng tiến triển**, có thể bằng cách làm xen kẽ. *Parallelism* là nhiều việc chạy **đúng cùng một lúc**, và cần nhiều nhân. Một người vừa nấu cơm vừa xào rau là concurrency. Hai người, mỗi người một món, là parallelism.

**Gọi `fork` trong chương trình nhiều thread.** Đây là câu hỏi khó hay gặp, và là chỗ process với thread đụng nhau:

1. Process con là bản sao bộ nhớ của cha, nhưng chỉ có **một** thread, là thread đã gọi `fork`.
2. Giả sử đúng lúc đó một thread khác đang giữ một khóa. Trong con, khóa vẫn ở trạng thái **bị giữ**, mà người giữ thì không tồn tại.
3. Con chạm vào khóa đó là kẹt mãi. Khóa có thể nằm ở nơi bạn không ngờ, ví dụ bên trong một thư viện ghi log.

Cách an toàn: con gọi `exec` **ngay lập tức**, ở giữa chỉ dùng các hàm *async-signal-safe* (những hàm được phép gọi cả trong signal handler). Hoặc dùng `posix_spawn`, hàm này làm luôn cả hai việc.

**Một ví dụ dùng tất cả: trình duyệt.**

- Mỗi trang web là một **process**. Trang này crash hoặc bị tấn công thì trang khác vẫn an toàn.
- Trong mỗi process, một **thread** lo giao diện, các thread khác tải và giải mã ảnh, nên trang không bị đơ.
- Giải mã 200 ảnh dùng **thread pool** với số thread gần bằng số nhân, tránh **context switch** vô ích.
- Lệnh và sự kiện (bấm chuột, đổi tab) đi qua **socket hoặc pipe**, vì chúng nhỏ. Hình ảnh đã vẽ xong đi qua **shared memory**, vì mỗi khung hình nặng hàng chục MB.

Khi được hỏi "chọn process hay thread", hãy trả lời theo khuôn đó: cần cô lập thì process, cần chia sẻ dữ liệu lớn thì thread, và nhiều hệ thống thật dùng **cả hai**.

## 8. Câu hỏi phỏng vấn

### [pt-diff] [fresher] Process và thread khác nhau thế nào?
@short
Process là chương trình đang chạy, có không gian địa chỉ riêng. Thread là luồng thực thi trong process, các thread dùng chung code, data và heap, nhưng mỗi thread có stack và thanh ghi riêng. Vì vậy thread tạo nhanh và chia sẻ dữ liệu dễ hơn, nhưng phải tự đồng bộ, và một thread crash thì cả process chết.
@detail
Trên Linux cả hai đều tạo bằng `clone`, chỉ khác phần nào được dùng chung.
@follow Thread này có đọc được stack của thread kia không? :: Về kỹ thuật thì được nếu có địa chỉ, vì cùng không gian địa chỉ. Nhưng phải chắc biến đó còn sống và có đồng bộ.
@trap Chỉ nói "thread là process nhẹ".
@key
- bộ nhớ riêng, bộ nhớ chung
- stack, thanh ghi riêng
- đồng bộ
- crash

### [pt-join] [fresher] join và detach khác gì? Quên cả hai thì sao?
@short
join là chờ thread chạy xong rồi mới đi tiếp. detach là cho thread chạy độc lập, không chờ được nữa. Nếu object std::thread bị hủy mà chưa gọi cái nào thì chương trình gọi std::terminate. Em ưu tiên join hoặc std::jthread của C++20, vì detach dễ dùng phải biến đã hết đời.
@detail
Khi `main` kết thúc, các thread đã detach bị dừng đột ngột cùng process.
@follow Lấy kết quả từ thread thế nào? :: Dùng std::async trả về future, hoặc promise. future.get cũng chuyển exception từ thread kia về.
@trap Nói quên join chỉ gây leak.
@key
- chờ, tách ra
- std::terminate
- jthread

### [pt-context] [junior] Context switch là gì? Tốn ở đâu?
@short
Là khi hệ điều hành dừng một thread, lưu thanh ghi và trạng thái của nó, rồi nạp trạng thái của thread khác. Chi phí trực tiếp cỡ vài micro giây. Chi phí gián tiếp thường lớn hơn: thread mới phải nạp lại dữ liệu vào cache. Đổi giữa hai process thêm việc đổi page table nên tốn TLB.
@detail
Tự nguyện: thread chờ khóa hoặc chờ I/O. Không tự nguyện: hết lượt chạy. Xem bằng `pidstat -w`.
@follow Giảm context switch thế nào? :: Giữ số thread gần số nhân, dùng thread pool, giảm tranh chấp khóa, xử lý theo lô, và dùng I/O bất đồng bộ thay cho mỗi kết nối một thread.
@trap Chỉ nói lưu thanh ghi, quên cache.
@key
- lưu, nạp thanh ghi
- cache, TLB lạnh
- process đắt hơn thread

### [pt-zombie] [junior] Zombie và orphan process là gì?
@short
Zombie là process con đã kết thúc nhưng cha chưa gọi wait để lấy mã thoát, nên còn giữ một dòng trong bảng process. Nó không tốn CPU hay RAM đáng kể, nhưng nhiều quá thì hết số hiệu process. Orphan là con còn chạy mà cha đã chết; nó được process init nhận nuôi và dọn dẹp.
@detail
Sửa zombie: gọi `waitpid`, hoặc đặt `SIGCHLD` thành `SIG_IGN`. Không kill được zombie vì nó đã chết; phải xử lý process cha.
@follow Trong container thì sao? :: Chương trình của bạn thường là PID 1, nên nhận mọi orphan mà không biết dọn. Dùng một init nhỏ như tini.
@trap Nhầm hai khái niệm.
@key
- con chết, chưa wait
- giữ mã thoát
- cha chết, init nhận nuôi

### [pt-ipc] [middle] Có những cách IPC nào? Chọn thế nào?
@short
Pipe cho cha con, dữ liệu một chiều. Unix socket cho hai chiều và không cần quan hệ cha con. TCP socket khi có thể ở hai máy. Shared memory nhanh nhất vì không copy, hợp với dữ liệu lớn như khung hình, nhưng phải tự đồng bộ bằng mutex kiểu process-shared hoặc semaphore. Em bắt đầu bằng socket, chỉ chuyển sang shared memory khi đo thấy cần.
@detail
Pipe và socket copy hai lần: vào kernel rồi ra. Bù lại kernel lo việc chờ và báo khi bên kia đóng.
@follow Shared memory có rủi ro gì? :: Một bên crash khi đang giữ khóa thì bên kia kẹt mãi, phải dùng robust mutex. Không được để con trỏ thô trong đó, vì hai bên gắn ở địa chỉ khác nhau; phải lưu offset.
@trap Quên rằng shared memory vẫn cần đồng bộ.
@key
- pipe, socket, shared memory
- nhanh nhất: shared memory
- tự đồng bộ
- offset thay con trỏ

### [pt-amdahl] [middle] Chương trình có 4 thread chạy chậm hơn 1 thread. Vì sao?
@short
Các nguyên nhân hay gặp: việc quá nhỏ so với chi phí tạo thread; các thread tranh nhau một khóa nên thực ra chạy lần lượt; false sharing; nghẽn băng thông RAM; hoặc số thread vượt số nhân. Ngoài ra định luật Amdahl nói phần tuần tự giới hạn mức tăng tốc. Em dùng perf để xem thời gian mất ở khóa hay ở cache miss.
@detail
Công thức: tăng tốc = 1 / (s + (1 - s) / n), với `s` là phần tuần tự. `s` = 25% và 4 nhân thì chỉ nhanh 2,3 lần.
@follow Chọn số thread thế nào? :: Việc tính toán thì gần bằng số nhân. Việc chủ yếu chờ I/O thì nhiều hơn, hoặc tốt hơn là dùng I/O bất đồng bộ. Rồi đo.
@trap Trả lời "do hệ điều hành" chung chung.
@key
- chi phí tạo thread
- tranh khóa, false sharing
- Amdahl
- đo

### [pt-pool] [senior] Thiết kế một thread pool. Cần chú ý gì?
@short
Một số thread cố định lấy việc từ hàng đợi chung, bảo vệ bằng mutex và condition variable. Submit trả về future để lấy kết quả và exception. Điểm cần chú ý: cách dừng, tức là làm hết việc còn lại hay bỏ; hàng đợi có giới hạn để chặn khi quá tải; exception trong việc không được làm chết thread; và một việc chờ việc khác trong cùng pool có thể gây deadlock.
@detail
Khi hàng đợi chung thành điểm nghẽn: mỗi thread một hàng đợi và **work stealing**, lấy việc của thread khác khi rảnh.

Bọc việc bằng `std::packaged_task` để có `future`.
@follow Vì sao việc chờ việc trong pool gây deadlock? :: Nếu mọi thread đều đang chờ kết quả của việc còn nằm trong hàng đợi thì không còn ai để chạy nó.
@trap Quên nói về việc dừng.
@key
- hàng đợi, mutex, cv
- future, exception
- cách dừng
- giới hạn hàng đợi
- deadlock khi chờ nhau

### [pt-fork-thread] [senior] Gọi fork trong chương trình nhiều thread có vấn đề gì?
@short
Process con chỉ có một thread, là thread gọi fork. Nếu lúc đó thread khác đang giữ một khóa, ví dụ khóa của thư viện ghi log, thì trong con khóa đó bị giữ mãi mà không ai mở, nên con kẹt ngay khi ghi dòng log đầu tiên. An toàn nhất là con gọi exec ngay, chỉ dùng các hàm async-signal-safe trước đó, hoặc dùng posix_spawn.
@detail
glibc xử lý riêng khóa của `malloc`, nhưng khóa của thư viện khác và của bạn thì không.

Buffer của `std::cout` cũng bị nhân đôi: không flush trước khi fork thì chữ có thể in hai lần.
@follow Vì sao con nên gọi _exit thay vì exit? :: exit chạy các hàm dọn dẹp và flush buffer đã copy từ cha, nên có thể in trùng hoặc phá tài nguyên chung. _exit kết thúc ngay.
@trap Nói con có đủ mọi thread của cha.
@key
- con chỉ có một thread
- khóa bị giữ mãi
- exec ngay, posix_spawn
- _exit, buffer trùng

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Thread chung code, data, heap; riêng stack và thanh ghi.
2. Quên `join` hoặc `detach` thì `std::terminate`.
3. Context switch đắt chủ yếu vì cache nguội.
4. Shared memory nhanh nhất nhưng phải tự đồng bộ.
5. Thêm thread bị giới hạn bởi phần tuần tự (Amdahl).

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| thread | thrét (lưỡi giữa răng) | Threads share the same address space. |
| context switch | CÓN-tếch(t) x-guýt-ch | Context switches make the cache cold. |
| to spawn | tơ xpon | I spawn one thread per core. |
| isolation | ai-xơ-LÊY-shừn | Processes give you isolation. |
| overhead | Ô-vờ-héd | Creating a thread has some overhead. |

**Đọc thêm:** [OSTEP: Processes](https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-intro.pdf) · [std::thread](https://en.cppreference.com/w/cpp/thread/thread) · [Core Guidelines: Concurrency](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-concurrency)
