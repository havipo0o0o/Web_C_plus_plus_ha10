# Process, thread và IPC
@hook "Process khác thread thế nào" gần như buổi phỏng vấn nào cũng hỏi. Câu trả lời tốt không dừng ở "thread nhẹ hơn", mà nói được cái gì chung, cái gì riêng, và hậu quả của điều đó.

## 1. Định nghĩa và cách hoạt động

- **Process**: chương trình đang chạy, có không gian địa chỉ riêng, file đang mở riêng.
- **Thread**: một luồng chạy lệnh bên trong process. Các thread cùng process **dùng chung bộ nhớ**.
- **IPC**: các cách để những process khác nhau trao đổi dữ liệu.

```diagram process-threads
1. Process có code, data, heap và ít nhất một thread.
2. Thêm thread: chỉ thêm một stack và một bộ thanh ghi, còn lại dùng chung.
3. Process khác có không gian địa chỉ riêng. Nó crash cũng không kéo theo process A.
4. Muốn chia sẻ dữ liệu phải nhờ hệ điều hành, ví dụ shared memory.
```

| | Chung giữa các thread | Riêng của mỗi thread |
|---|---|---|
| Bộ nhớ | code, data, heap | stack, `thread_local` |
| Trạng thái | file đang mở, thư mục hiện tại | thanh ghi, `errno`, mức ưu tiên |

### Bên dưới: context switch

Hệ điều hành ngắt thread đang chạy, lưu thanh ghi của nó, chọn thread khác và nạp thanh ghi của thread đó. Trực tiếp mất khoảng 1–5 µs. Phần đắt hơn thường là **gián tiếp**: cache và TLB chứa dữ liệu của người khác. Đổi giữa hai process còn phải đổi page table.

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <thread>
#include <unistd.h>

int value = 1;

int main() {
    std::thread t([] { value += 10; });      // cùng bộ nhớ
    t.join();
    std::cout << value << std::endl;

    pid_t pid = fork();
    if (pid == 0) { value += 100; _exit(0); }    // bộ nhớ riêng
    waitpid(pid, nullptr, 0);
    std::cout << value << std::endl;
}
```
```output
11
11
```

### `std::thread` trong C++

```cpp run
#include <functional>
#include <iostream>
#include <thread>
#include <vector>

void work(int id, long long& out) {
    for (int i = 1; i <= 1000; ++i) out += i * id;
}

int main() {
    std::vector<long long> result(3);
    std::vector<std::thread> threads;
    for (int i = 0; i < 3; ++i)
        threads.emplace_back(work, i + 1, std::ref(result[i]));   // tham chiếu phải bọc std::ref
    for (auto& t : threads) t.join();                              // bắt buộc join hoặc detach
    std::cout << result[0] << " " << result[1] << " " << result[2] << "\n";
}
```
```output
500500 1001000 1501500
```

## 2. Cách dùng và lưu ý

- Cần tính toán song song trên dữ liệu chung: thread, tốt nhất qua **thread pool**.
- Cần cô lập lỗi hoặc bảo mật: process. Trình duyệt dùng một process cho mỗi trang vì vậy.
- C++20 có `std::jthread`: tự `join` khi hủy, và dừng được qua `stop_token`.
- Số thread cho việc tính toán: khoảng `std::thread::hardware_concurrency()`.

### Lỗi 1: quên `join`

`std::thread` bị hủy khi còn joinable thì gọi `std::terminate`. Exception ném ra giữa lúc tạo và lúc `join` cũng gây vậy. Dùng `std::jthread`.

### Lỗi 2: `detach` rồi dùng biến cục bộ

Thread chạy tiếp sau khi hàm kết thúc, còn biến mà nó tham chiếu đã mất. Tránh `detach`; truyền bản copy hoặc `shared_ptr`.

### Lỗi 3: bắt biến vòng lặp bằng tham chiếu

`for (int i…) threads.emplace_back([&] { use(i); });`: các thread đọc `i` trong lúc nó đang thay đổi. Viết `[&, i]`.

### Lỗi 4: nghĩ càng nhiều thread càng nhanh

Quá số nhân thì chỉ thêm context switch. Phần chạy tuần tự giới hạn tốc độ (**định luật Amdahl**): 10% tuần tự thì nhanh tối đa 10 lần, dù có bao nhiêu nhân.

## 3. So sánh

| | Process | Thread |
|---|---|---|
| Bộ nhớ | riêng | chung |
| Tạo mới | ~100 µs trở lên | ~10–20 µs |
| Trao đổi dữ liệu | qua IPC | đọc ghi trực tiếp, cần đồng bộ |
| Một bên crash | bên kia vẫn chạy | cả process chết |
| Dễ sai ở | giao thức, tuần tự hóa | data race, deadlock |

| IPC | Tốc độ | Dùng khi |
|---|---|---|
| Pipe | vừa | cha và con, dữ liệu một chiều |
| Socket | vừa | hai máy khác nhau, hoặc cần linh hoạt |
| Shared memory | nhanh nhất | dữ liệu lớn; phải tự đồng bộ |
| Message queue | vừa | gửi theo từng gói |
| Signal | | báo sự kiện, không mang dữ liệu |

| | Concurrency | Parallelism |
|---|---|---|
| Ý nghĩa | nhiều việc cùng tiến triển | nhiều việc chạy đúng cùng lúc |
| Cần nhiều nhân | không | có |

## 4. Câu hỏi phỏng vấn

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
Process con chỉ có một thread, là thread gọi fork. Nếu thread khác đang giữ một khóa, ví dụ khóa của malloc, thì trong con khóa đó bị giữ mãi mà không ai mở, nên con có thể kẹt ngay khi gọi malloc. An toàn nhất là con gọi exec ngay, chỉ dùng các hàm async-signal-safe trước đó, hoặc dùng posix_spawn.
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

## 5. Trước khi vào phòng phỏng vấn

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
