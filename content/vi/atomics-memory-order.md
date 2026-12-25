# atomic và memory order
@hook Đây là phần khó nhất của đa luồng, và là nơi phân biệt Middle với Senior. Bạn không cần thuộc mọi quy tắc, nhưng phải giải thích được vì sao cần acquire/release và vì sao `volatile` không thay được.

## 1. Định nghĩa và cách hoạt động

- **`std::atomic<T>`**: đọc, ghi và sửa nguyên vẹn. Không ai thấy trạng thái dở dang, và không phải data race.
- **Memory order**: quy định các lệnh đọc ghi **khác** quanh thao tác atomic được đổi thứ tự tới đâu.
- **happens-before**: quan hệ đảm bảo việc này xong và nhìn thấy được trước việc kia.

Vì sao có chuyện đổi thứ tự? Compiler sắp lại lệnh để tối ưu, và CPU ghi qua **store buffer** nên nhân khác thấy muộn hơn. Trong một thread bạn không nhận ra. Giữa hai thread thì có.

```diagram publish-order
1. Kiểu dùng phổ biến nhất: ghi dữ liệu, rồi bật cờ báo đã xong.
2. Với `relaxed`, thread B có thể thấy cờ trước khi thấy dữ liệu.
3. **release** khi ghi cờ: mọi lần ghi phía trên phải xong trước.
4. **acquire** khi đọc cờ: nếu thấy `true` thì thấy hết những gì A ghi trước đó.
```

```cpp run
#include <atomic>
#include <iostream>
#include <thread>

int data = 0;                       // biến thường
std::atomic<bool> ready{false};

int main() {
    std::thread b([] {
        while (!ready.load(std::memory_order_acquire)) std::this_thread::yield();
        std::cout << data << "\n";                       // chắc chắn 42
    });
    data = 42;
    ready.store(true, std::memory_order_release);
    b.join();
}
```
```output
42
```

### Các mức

| Mức | Đảm bảo | Dùng cho |
|---|---|---|
| `relaxed` | chỉ nguyên vẹn, không có thứ tự | bộ đếm thống kê |
| `acquire` (đọc) / `release` (ghi) | như hình trên | cờ báo, khóa, hàng đợi |
| `acq_rel` | cả hai, cho thao tác đọc và sửa | giảm bộ đếm tham chiếu |
| `seq_cst` (mặc định) | thêm một thứ tự chung cho mọi thread | khi chưa chắc |

### Bên dưới: CPU làm gì?

- Cộng atomic trên x86 là `lock xadd`. Nhân giành quyền độc quyền trên cache line (giao thức **MESI**), làm xong mới nhả. Không khóa cả bus.
- x86 vốn đã giữ thứ tự khá chặt, nên load acquire và store release chỉ là `mov` thường. Còn store `seq_cst` cần `xchg`, đắt hơn.
- ARM yếu hơn: cần lệnh riêng (`ldar`, `stlr`). Code thiếu acquire/release có thể chạy đúng trên laptop và sai trên điện thoại.

### Compare-and-swap (CAS)

`compare_exchange_weak(expected, desired)`: nếu giá trị đang bằng `expected` thì đổi thành `desired`. Không bằng thì ghi giá trị hiện tại vào `expected` và trả về `false`. Mọi thuật toán lock-free xây trên lệnh này.

```cpp run asm
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<int> best{0};

void raiseTo(int v) {
    int cur = best.load(std::memory_order_relaxed);
    while (cur < v && !best.compare_exchange_weak(cur, v, std::memory_order_relaxed)) {
        // thất bại: cur đã được cập nhật, thử lại
    }
}

int main() {
    std::thread a([] { for (int i = 0; i <= 5000; ++i) raiseTo(i); });
    std::thread b([] { for (int i = 0; i <= 7000; ++i) raiseTo(i); });
    a.join();
    b.join();
    std::cout << best << "\n";
}
```
```output
7000
```

## 2. Cách dùng và lưu ý

- Bắt đầu bằng mutex. Dùng atomic cho một biến đơn: bộ đếm, cờ.
- Giữ mặc định `seq_cst`. Chỉ nới lỏng khi đã đo thấy cần và giải thích được vì sao đúng.
- CAS trong vòng lặp dùng `weak`; chỉ thử một lần thì dùng `strong`.
- Hai biến atomic mà thread khác nhau ghi liên tục: tách bằng `alignas(64)` để tránh false sharing.

### Lỗi 1: dùng `volatile` để đồng bộ thread

`volatile` chỉ bắt compiler giữ đủ mọi lần đọc ghi. Nó không nguyên vẹn, không có thứ tự giữa các thread, và vẫn là data race. Nó dành cho thanh ghi phần cứng.

### Lỗi 2: tách một thao tác thành hai

`if (x > 0) --x;` với `x` atomic là hai thao tác, thread khác chen vào giữa được. `x = x + 1` cũng vậy, còn `x += 1` và `++x` thì nguyên vẹn. Cần kiểm tra rồi sửa thì dùng CAS.

### Lỗi 3: `relaxed` cho cờ báo dữ liệu sẵn sàng

Dữ liệu đi kèm là biến thường thì đây là data race. Phải là release và acquire.

### Lỗi 4: ABA

CAS chỉ so giá trị. Con trỏ đổi từ A sang B rồi về A (node cũ bị xóa, địa chỉ được dùng lại) thì CAS vẫn thành công dù dữ liệu đã khác. Chữa bằng số phiên bản đi kèm, hazard pointer hoặc RCU.

## 3. So sánh

| | `volatile` | `atomic` | `mutex` |
|---|---|---|---|
| Nguyên vẹn | không | có | cả đoạn code |
| Thứ tự giữa các thread | không | có, tùy memory order | có |
| Bảo vệ nhiều biến cùng lúc | không | không | có |
| Dùng cho | thanh ghi phần cứng | cờ, bộ đếm | trường hợp chung |

| | Lock-based | Lock-free | Wait-free |
|---|---|---|---|
| Một thread bị dừng | có thể chặn mọi thread | luôn có thread nào đó tiến triển | mọi thread đều xong sau số bước hữu hạn |
| Độ khó | vừa | rất khó | khó nhất |

| | `compare_exchange_weak` | `compare_exchange_strong` |
|---|---|---|
| Thất bại dù giá trị bằng nhau | có thể (trên ARM) | không |
| Dùng khi | trong vòng lặp | thử một lần |

## 4. Câu hỏi phỏng vấn

### [am-what] [fresher] std::atomic dùng để làm gì?
@short
Để nhiều thread cùng đọc và sửa một biến mà không cần mutex. Mỗi thao tác là nguyên vẹn nên không mất lần cập nhật nào và không bị data race. Em hay dùng cho bộ đếm và cờ dừng. Nó chỉ bảo vệ một biến, còn nhiều biến phải đổi cùng nhau thì dùng mutex.
@detail
`std::atomic<T>` cho struct lớn vẫn được, nhưng bên trong có thể dùng khóa. Kiểm tra bằng `is_lock_free()`.
@follow atomic có nhanh như int thường không? :: Đọc thì gần như nhau trên x86. Sửa thì đắt hơn, khoảng 20 chu kỳ, và đắt hơn nhiều khi nhiều nhân cùng giành.
@trap Nói atomic thay được mutex trong mọi trường hợp.
@key
- nguyên vẹn, không cần khóa
- bộ đếm, cờ
- chỉ một biến

### [am-volatile] [fresher] volatile có làm biến an toàn giữa các thread không?
@short
Không. volatile chỉ yêu cầu compiler thực hiện đủ mọi lần đọc ghi, không bỏ bớt hay giữ trong thanh ghi. Nó không làm thao tác nguyên vẹn và không tạo thứ tự giữa các thread. Nó dành cho thanh ghi phần cứng hoặc biến dùng với signal handler. Giữa các thread thì dùng std::atomic.
@detail
Trong Java và C#, `volatile` có nghĩa khác, gần với acquire/release. Đây là nguồn gây nhầm.
@follow Vì sao có code cũ dùng volatile mà vẫn chạy? :: Vì trên x86 đọc ghi biến căn lề đã nguyên vẹn, và CPU giữ thứ tự khá chặt. Sang ARM hoặc đổi compiler thì có thể hỏng.
@trap Trả lời có.
@key
- không nguyên vẹn
- không có thứ tự
- cho phần cứng
- dùng atomic

### [am-two-ops] [junior] x là atomic<int>. if (x > 0) --x; có an toàn không?
@short
Không hoàn toàn. Từng thao tác thì nguyên vẹn, không có data race, nhưng giữa kiểm tra và trừ thì thread khác có thể đã trừ, nên x có thể xuống âm. Em dùng vòng lặp compare_exchange: đọc giá trị, nếu lớn hơn 0 thì thử đổi sang giá trị trừ một, thất bại thì thử lại.
@detail
`int cur = x; while (cur > 0 && !x.compare_exchange_weak(cur, cur - 1)) {}`

Khi thất bại, `cur` tự nhận giá trị mới nên không cần đọc lại.
@follow Có cách nào khác? :: Dùng counting_semaphore với try_acquire, vì đây chính là bài toán giới hạn số chỗ. Hoặc mutex nếu còn phải cập nhật thứ khác.
@trap Nói an toàn vì x là atomic.
@key
- hai thao tác
- có thể âm
- vòng lặp CAS

### [am-cas] [junior] Compare-and-swap là gì? weak khác strong thế nào?
@short
Là thao tác nguyên vẹn: nếu biến còn bằng giá trị mình mong đợi thì đổi sang giá trị mới, nếu không thì báo thất bại và trả về giá trị hiện tại. Dùng trong vòng lặp để cập nhật mà không cần khóa. Bản weak có thể thất bại dù giá trị vẫn bằng, nên dùng trong vòng lặp. Bản strong thì không, dùng khi chỉ thử một lần.
@detail
Lý do của weak: ARM đời cũ dùng cặp lệnh load-linked/store-conditional, chỉ cần cache line bị đụng tới là thất bại.
@follow CAS có luôn nhanh hơn mutex không? :: Không. Nhiều thread cùng giành thì phần lớn CAS thất bại và làm lại, tốn CPU, trong khi mutex cho thread ngủ.
@trap Quên rằng expected bị ghi đè khi thất bại.
@key
- so sánh rồi đổi, nguyên vẹn
- vòng lặp thử lại
- weak có thể thất bại giả

### [am-acq-rel] [middle] Giải thích acquire và release bằng một ví dụ.
@short
Thread A ghi dữ liệu rồi ghi cờ ready với release. Thread B đọc cờ với acquire. Nếu B thấy cờ là true thì B chắc chắn thấy mọi thứ A đã ghi trước lệnh release. Release ngăn các lần ghi phía trên trôi xuống dưới, acquire ngăn các lần đọc phía dưới trôi lên trên. Mutex cũng vậy: lock là acquire, unlock là release.
@detail
Cặp này chỉ có tác dụng khi acquire **đọc được giá trị** do release ghi, trên cùng một biến atomic.
@follow Nếu cả hai dùng relaxed thì sao? :: Cờ vẫn nguyên vẹn nhưng không có quan hệ thứ tự, nên đọc dữ liệu là data race. Trên x86 có thể vẫn chạy đúng, trên ARM thì có thể thấy dữ liệu cũ.
@trap Nói release "đẩy cache xuống RAM". Cache giữa các nhân vốn đã nhất quán.
@key
- ghi dữ liệu, release cờ
- acquire cờ, đọc dữ liệu
- thấy hết những gì trước release
- mutex giống vậy

### [am-refcount] [middle] Bộ đếm của shared_ptr dùng memory order nào?
@short
Tăng thì relaxed là đủ, vì ai tăng được thì đã đang giữ một shared_ptr, object chắc chắn còn sống. Giảm thì cần acquire-release: phần release đảm bảo mọi thao tác của thread này lên object đã xong, phần acquire đảm bảo thread cuối cùng thấy hết những thao tác đó trước khi gọi destructor.
@detail
Nếu giảm bằng `relaxed`, thread hủy object có thể chạy destructor trong khi lần ghi cuối của thread khác chưa nhìn thấy được.

Cách viết khác: `fetch_sub(1, release)`, và chỉ người cuối cùng mới gọi `atomic_thread_fence(acquire)`.
@follow Vì sao use_count không đáng tin khi nhiều thread? :: Vì giá trị có thể đã đổi ngay sau khi đọc. Chỉ dùng để debug.
@trap Nói cả hai đều relaxed vì "chỉ là bộ đếm".
@key
- tăng relaxed
- giảm acq_rel
- destructor thấy mọi lần ghi

### [am-seqcst] [senior] Khi nào acquire/release không đủ mà cần seq_cst?
@short
Khi hai thread cùng ghi biến của mình rồi đọc biến của bên kia, như thuật toán Dekker. Với acquire-release, lần đọc có thể vượt lên trước lần ghi vì lần ghi còn nằm trong store buffer, nên cả hai cùng thấy 0. seq_cst cho một thứ tự chung mà mọi thread đồng ý, nên ít nhất một bên phải thấy 1. Trên x86 đây cũng là kiểu đổi thứ tự duy nhất với bộ nhớ thường.
@detail
Ví dụ (ban đầu x = y = 0):

A: `x = 1; r1 = y;`, B: `y = 1; r2 = x;`. Chỉ `seq_cst` cấm được `r1 == 0 && r2 == 0`.
@follow Giá của seq_cst là gì? :: Trên x86, store thành xchg hoặc thêm mfence, tốn vài chục chu kỳ; load không đổi. Vì vậy cứ để mặc định, trừ khi biến này nằm trong đường nóng.
@trap Nói seq_cst chỉ là "mạnh hơn" mà không nêu được ví dụ.
@key
- ghi rồi đọc chéo
- store buffer
- thứ tự chung
- Dekker

### [am-spsc] [senior] Thiết kế hàng đợi lock-free cho một producer và một consumer.
@short
Dùng mảng vòng với hai chỉ số atomic: head chỉ consumer ghi, tail chỉ producer ghi. Producer ghi phần tử rồi store tail với release. Consumer load tail với acquire, thấy có thì đọc phần tử, rồi store head với release để báo chỗ đã trống. Mỗi chỉ số chỉ một bên ghi nên không cần CAS. Đặt hai chỉ số ở hai cache line khác nhau.
@detail
Để phân biệt đầy với rỗng: chừa một ô trống, hoặc cho chỉ số tăng mãi rồi lấy phần dư.

Tối ưu thêm: mỗi bên giữ bản copy của chỉ số bên kia, chỉ đọc lại khi thấy đầy hoặc rỗng.
@follow Nhiều producer thì sao? :: Phải giành chỗ bằng CAS hoặc fetch_add và mỗi ô cần số thứ tự riêng, khó hơn nhiều. Em dùng thư viện đã kiểm chứng, hoặc mutex nếu đo thấy đủ nhanh.
@trap Dùng relaxed cho cả hai chỉ số.
@key
- mảng vòng, hai chỉ số
- mỗi chỉ số một bên ghi
- release khi đăng, acquire khi đọc
- alignas(64)

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. atomic = nguyên vẹn; memory order = thứ tự của những thứ xung quanh.
2. release khi đăng dữ liệu, acquire khi nhận.
3. `volatile` không dùng để đồng bộ thread.
4. Hai thao tác atomic liền nhau không thành một thao tác atomic.
5. Chưa chắc thì dùng mutex hoặc giữ mặc định `seq_cst`.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| memory ordering | ME-mơ-ri O-đờ-rinh | I would keep the default memory ordering. |
| acquire / release | ờ-QUAI-ờ / ri-LÍ(s) | The acquire load pairs with the release store. |
| happens-before | HE-pần(z) bi-FO | This creates a happens-before relationship. |
| compare-and-swap | cừm-PE en xoáp | We retry the compare-and-swap in a loop. |
| lock-free | lo(k) phri | Lock-free does not always mean faster. |

**Đọc thêm:** [std::memory_order](https://en.cppreference.com/w/cpp/atomic/memory_order) · [Preshing: Acquire and release semantics](https://preshing.com/20120913/acquire-and-release-semantics/) · [Preshing: Memory reordering](https://preshing.com/20120515/memory-reordering-caught-in-the-act/)
