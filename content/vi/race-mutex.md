# Race condition, mutex, semaphore
@hook Hai thread cùng chạy `counter++` một triệu lần, kết quả không phải hai triệu. Giải thích được vì sao ở mức lệnh CPU là qua được nửa phần đa luồng của buổi phỏng vấn.

## 1. Định nghĩa và cách hoạt động

- **Data race**: hai thread cùng truy cập một ô nhớ, ít nhất một bên ghi, không có đồng bộ. Trong C++ đây là **undefined behavior**.
- **Race condition**: kết quả phụ thuộc thứ tự chạy. Có thể xảy ra cả khi không có data race.
- **Critical section**: đoạn code chỉ một thread được chạy tại một thời điểm.
- **Mutex**: khóa bảo vệ critical section.

```diagram race-counter
1. `counter` đang bằng 5.
2. `counter++` gồm ba bước: đọc, cộng, ghi. Thread A mới xong bước đọc.
3. Thread B làm trọn ba bước: đọc 5, ghi 6.
4. A tiếp tục với giá trị cũ, ghi đè 6. Một lần cộng bị mất.
```

```cpp run varies
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<int> counter{0};

void add() {
    for (int i = 0; i < 10000; ++i) {
        int old = counter.load();        // đọc và ghi tách rời, giống counter++ thường
        std::this_thread::yield();       // giả lập bị ngắt giữa chừng để lỗi dễ lộ
        counter.store(old + 1);
    }
}

int main() {
    std::thread a(add), b(add);
    a.join();
    b.join();
    std::cout << counter << " / 20000\n";
}
```

Bấm Chạy: kết quả ít hơn 20000 và đổi theo từng lần. Mẫu này dùng `atomic` cho từng bước để không phải là UB, nhưng vẫn mất kết quả. Đó là race condition mà không có data race.

### Bên dưới: mutex hoạt động thế nào?

Mutex trên Linux là một số nguyên cộng với **futex**.

1. Khóa đang trống: một lệnh atomic đổi 0 thành 1, khoảng 20 ns, **không** vào kernel.
2. Khóa đang bận: gọi vào kernel để ngủ. Thread bị đánh thức khi khóa được mở, tốn cỡ vài micro giây.

Mở khóa còn đảm bảo: mọi thứ thread này đã ghi, thread khóa kế tiếp đều nhìn thấy.

```cpp run
#include <iostream>
#include <mutex>
#include <thread>

int counter = 0;
std::mutex m;

void add() {
    for (int i = 0; i < 100000; ++i) {
        std::lock_guard<std::mutex> lock(m);    // khóa ở đây, tự mở khi hết khối
        ++counter;
    }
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

## 2. Cách dùng và lưu ý

- Luôn khóa qua RAII: `std::lock_guard`, `std::scoped_lock`, `std::unique_lock`. Đừng tự gọi `lock()` và `unlock()`.
- Đặt mutex cạnh dữ liệu nó bảo vệ, trong cùng class, để `mutable` nếu có hàm `const` cần khóa.
- Giữ khóa càng ngắn càng tốt: không làm I/O, không gọi callback lạ khi đang giữ.
- Chỉ một biến đếm thì `std::atomic` đơn giản và nhanh hơn.
- Tìm data race bằng ThreadSanitizer: `-fsanitize=thread`.

### Lỗi 1: kiểm tra và hành động tách rời

`if (!q.empty()) q.pop();` với hàng đợi mà từng hàm đã khóa: giữa hai lời gọi, thread khác có thể lấy mất phần tử. Cần một hàm `tryPop()` khóa một lần cho cả hai việc.

### Lỗi 2: khóa tạm bị hủy ngay

`std::lock_guard<std::mutex>{m};` không có tên biến: khóa rồi mở ngay trong cùng một dòng. Code phía sau không được bảo vệ.

### Lỗi 3: chỉ khóa khi ghi

"Đọc thì không cần khóa" là sai: đọc trong lúc thread khác ghi là data race, và có thể thấy dữ liệu dở dang.

### Lỗi 4: trả về tham chiếu tới dữ liệu được bảo vệ

`const Data& get() { lock_guard g(m); return data; }`: khóa đã mở khi người gọi bắt đầu đọc. Trả về bản copy.

## 3. So sánh

| | Mutex | Spinlock | Semaphore | Atomic |
|---|---|---|---|---|
| Khi bận | ngủ | quay vòng, tốn CPU | ngủ | không có khóa |
| Số thread được vào | 1 | 1 | tới N | |
| Có chủ sở hữu | có | tùy cách cài | không | |
| Dùng khi | mặc định | giữ cực ngắn, trong kernel | giới hạn tài nguyên, báo hiệu | một biến đơn |

| | `lock_guard` | `scoped_lock` | `unique_lock` |
|---|---|---|---|
| Số mutex | 1 | nhiều, tránh deadlock | 1 |
| Mở khóa sớm | không | không | được |
| Dùng với condition_variable | không | không | được |

| | `mutex` | `recursive_mutex` | `shared_mutex` |
|---|---|---|---|
| Cùng thread khóa lại | UB | được | UB |
| Nhiều người đọc cùng lúc | không | không | được |
| Ghi chú | dùng mặc định | thường là dấu hiệu thiết kế kém | chỉ lợi khi đọc nhiều và giữ khóa đủ lâu |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
