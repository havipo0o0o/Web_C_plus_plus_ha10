# atomic và memory order
@hook Đây là phần khó nhất của đa luồng, và là nơi phân biệt Middle với Senior. Bạn không cần thuộc mọi quy tắc, nhưng phải giải thích được vì sao cần acquire/release và vì sao `volatile` không thay được.

## Tổng quan

Bạn bỏ gói hàng vào tủ khóa, rồi nhắn tin cho bạn mình: "hàng tới rồi". Nếu tin nhắn tới **trước** khi gói hàng thật sự nằm trong tủ, bạn mình mở ra và thấy tủ trống.

Nghe vô lý, vì bạn bỏ hàng trước rồi mới nhắn. Nhưng giữa hai [thread](#/vi/l/process-thread-ipc), chuyện đó xảy ra thật. Compiler và CPU được phép **đổi thứ tự** các lần ghi, miễn là bản thân thread đó không nhận ra. Thread khác thì nhận ra.

Vậy có hai chuyện khác nhau phải lo, và đừng trộn chúng vào nhau:

- **Nguyên vẹn**: một thao tác có bị người khác chen vào giữa không? Đây là việc của `std::atomic`.
- **Thứ tự**: người khác thấy các thao tác của tôi theo thứ tự nào? Đây là việc của *memory order*.

```map
std::atomic :: Một biến mà thao tác nào cũng trọn vẹn.
Compare-and-swap :: Chỉ sửa nếu chưa ai sửa trước.
Vì sao lệnh bị đổi thứ tự :: Compiler và CPU đều làm việc này.
acquire và release :: Nhận tin nhắn thì chắc chắn thấy gói hàng.
relaxed :: Chỉ cần đếm đúng, không cần thứ tự.
seq_cst :: Mọi thread đồng ý về một thứ tự chung.
```

## 1. std::atomic

### Là gì

**`std::atomic<T>`** bọc một biến lại, sao cho mọi thao tác trên nó đều **trọn vẹn**. Từ góc nhìn của thread khác, thao tác đó hoặc chưa xảy ra, hoặc đã xong. Không ai thấy được trạng thái dở dang. Nhiều thread cùng đụng vào nó **không** phải là [data race](#/vi/l/race-mutex).

Chữ *atomic* nghĩa là "nguyên tử", theo nghĩa cũ của từ này: không chia nhỏ được nữa.

### Cách dùng

```cpp run
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<int> counter{0};

void add() {
    for (int i = 0; i < 100000; ++i) ++counter;    // một thao tác trọn vẹn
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

Không có khóa nào, mà không mất lần cộng nào. Các thao tác hay dùng:

| Viết | Nghĩa | Trả về |
|---|---|---|
| `x.load()` hoặc `int v = x;` | đọc | giá trị |
| `x.store(5)` hoặc `x = 5;` | ghi | |
| `x.fetch_add(3)` | cộng | giá trị **cũ** |
| `++x`, `x += 3` | cộng | giá trị **mới** |
| `x.exchange(5)` | ghi giá trị mới | giá trị **cũ** |

Để ý cột cuối: `fetch_add` và `exchange` trả về giá trị **trước khi** sửa. Nhiều thuật toán dựa vào điều này.

### Bên dưới

Trên x86, `++counter` thành `lock add`. Tiền tố `lock` bắt nhân giữ chặt [cache line](#/vi/l/cpu-cache) chứa biến trong suốt ba bước đọc, cộng, ghi. Chỉ giữ **một** cache line đó, không khóa cả bộ nhớ.

- **Đọc** atomic rẻ gần như đọc biến thường.
- **Sửa** atomic tốn khoảng 20 chu kỳ khi không ai giành, và đắt hơn nhiều khi các nhân phải giật line của nhau.

Struct lớn thì phần cứng không làm trọn vẹn được bằng một lệnh. Thư viện sẽ âm thầm dùng khóa bên trong. Có thể kiểm tra lúc biên dịch:

```cpp run
#include <atomic>
#include <iostream>

struct Small { int a, b; };            // 8 byte
struct Big { int a[10]; };             // 40 byte

int main() {
    std::cout << std::atomic<int>::is_always_lock_free << " "
              << std::atomic<Small>::is_always_lock_free << " "
              << std::atomic<Big>::is_always_lock_free << "\n";
}
```
```output
1 1 0
```

### Khi nào dùng

Khi chỉ có **một biến đơn** được dùng chung: bộ đếm, cờ dừng, con trỏ tới dữ liệu mới nhất. Từ hai biến trở lên phải đổi cùng nhau thì dùng [mutex](#/vi/l/race-mutex).

### Lỗi hay gặp

**Dùng `volatile` thay cho atomic.** `volatile` chỉ bảo compiler: "đừng bỏ bớt lần đọc ghi nào". Nó không làm thao tác trọn vẹn, không tạo thứ tự giữa các thread, và vẫn là data race. Nó dành cho thanh ghi phần cứng. (Trong Java và C#, `volatile` có nghĩa khác, và đó là nguồn gây nhầm.)

**Tách một thao tác thành hai.** `x = x + 1` là đọc, **rồi** ghi: hai thao tác, và thread khác chen vào giữa được. `x += 1` thì là một. Tương tự, `if (x > 0) --x;` là hai thao tác, nên `x` có thể xuống âm.

**Nghĩ nhiều biến atomic cộng lại thì cũng atomic.** `total` và `count` đều là atomic, nhưng người đọc vẫn có thể thấy `total` mới đi với `count` cũ.

## 2. Compare-and-swap

### Là gì

Phần cứng có sẵn phép cộng trọn vẹn. Vậy còn phép **nhân**, hay "lấy số lớn hơn"? Không có lệnh riêng cho chúng. Thay vào đó có một lệnh vạn năng: **compare-and-swap** (so sánh rồi đổi), viết tắt **CAS**.

Nó nói: *"Nếu `x` vẫn còn là giá trị tôi đã đọc, thì đổi thành giá trị mới. Nếu không, đừng đổi gì cả, và cho tôi biết giá trị hiện tại."*

Giống như sửa một trang wiki. Bạn mở bản số 5, sửa, bấm Lưu. Trang web báo: "trong lúc bạn sửa đã có người lưu bản số 7". Bạn lấy bản mới, sửa lại trên đó, rồi lưu lần nữa.

```diagram cas-loop
1. Thread A đọc `x` được 5, và muốn nhân đôi thành 10.
2. Trong lúc A đang tính, thread B đổi `x` thành 7.
3. A gọi CAS: "nếu `x` còn là 5 thì đổi thành 10". Không còn là 5 nữa, nên thất bại. `cur` tự nhận giá trị mới là 7.
4. A tính lại từ 7, và gọi CAS lần nữa. Lần này không ai chen vào, thành công: 14.
```

### Cách dùng

```cpp run
#include <atomic>
#include <iostream>
#include <thread>

std::atomic<long> x{1};

void multiply(int k) {
    long cur = x.load();
    while (!x.compare_exchange_weak(cur, cur * k)) {
        // thất bại: cur đã tự nhận giá trị mới, vòng sau tính lại từ nó
    }
}

int main() {
    std::thread a([] { for (int i = 0; i < 3; ++i) multiply(2); });
    std::thread b([] { for (int i = 0; i < 2; ++i) multiply(3); });
    a.join();
    b.join();
    std::cout << x << "\n";
}
```
```output
72
```

Nhân 2 ba lần và nhân 3 hai lần, theo thứ tự xen kẽ nào cũng ra 8 × 9 = 72. Khuôn của **mọi** vòng lặp CAS đều như vậy:

1. đọc giá trị hiện tại vào `cur`;
2. tính giá trị mới từ `cur`;
3. thử đổi; thất bại thì quay lại bước 2 với `cur` đã được cập nhật.

### Bên dưới

**`weak` và `strong`.** Trên một số CPU, CAS được làm bằng cặp lệnh "đọc và canh chừng" rồi "ghi nếu chưa ai đụng vào". Cặp này có thể thất bại **dù giá trị vẫn bằng nhau**, chỉ vì cache line bị ai đó chạm tới.

| | `compare_exchange_weak` | `compare_exchange_strong` |
|---|---|---|
| Thất bại dù giá trị bằng nhau | có thể (ARM đời cũ) | không |
| Dùng khi | trong vòng lặp, đằng nào cũng thử lại | chỉ thử đúng một lần |

**Vấn đề ABA.** CAS chỉ so **giá trị**, không biết chuyện gì đã xảy ra ở giữa. Hãy hình dung một stack không khóa, đỉnh là node A, dưới là node B:

1. Thread 1 đọc đỉnh là A, node kế tiếp là B. Rồi nó bị dừng.
2. Thread 2 lấy A ra, lấy B ra và xóa B, rồi đặt A trở lại.
3. Thread 1 chạy tiếp và hỏi: "đỉnh còn là A không?". Còn. CAS thành công, đỉnh thành B. Nhưng B đã bị xóa.

Giá trị đi từ A sang chỗ khác rồi **về lại A**, nên gọi là ABA. Cách chữa: gắn thêm số phiên bản tăng dần, hoặc trì hoãn việc xóa (*hazard pointer*, *RCU*).

### Khi nào dùng

Khi phải tính giá trị mới từ giá trị cũ của **một** biến, và không có sẵn hàm `fetch_…` phù hợp. Mọi cấu trúc dữ liệu không khóa đều xây trên lệnh này.

### Lỗi hay gặp

**Quên rằng `expected` bị ghi đè.** Khi thất bại, tham số đầu tiên bị đổi thành giá trị hiện tại. Trong vòng lặp thì rất tiện. Nhưng nếu gọi CAS lần nữa mà vẫn tưởng biến đó giữ giá trị ban đầu thì sai.

**"CAS không khóa nên luôn nhanh hơn mutex."** Khi nhiều thread cùng giành, phần lớn lần CAS thất bại rồi làm lại, đốt CPU vô ích. Mutex thì cho chúng ngủ.

## 3. Vì sao lệnh bị đổi thứ tự

### Là gì

Bạn viết hai dòng, dòng một rồi dòng hai. Nhưng thread khác có thể thấy kết quả của dòng hai **trước**. Có hai thủ phạm:

- **Compiler** sắp lại lệnh để chạy nhanh hơn.
- **CPU** ghi qua một hàng chờ riêng gọi là *store buffer*, và chạy trước những lệnh không phụ thuộc nhau.

Luật mà cả hai phải theo là: **trong một thread**, kết quả phải như thể chạy đúng thứ tự. Không ai hứa gì về việc thread **khác** nhìn thấy thế nào.

### Cách dùng

Không cần tin lời, hãy nhìn assembly thật. Hàm này ghi dữ liệu, rồi mới bật cờ:

```cpp asm
int data;
bool ready;

void publish(const int* source) {
    data = *source;                    // 1: ghi dữ liệu
    ready = true;                      // 2: bật cờ
}
```
```asm
publish(int const*):
    mov eax, DWORD PTR [rdi]
    mov BYTE PTR ready[rip], 1         ; bật cờ TRƯỚC
    mov DWORD PTR data[rip], eax       ; rồi mới ghi dữ liệu
    ret
```

GCC 14 với `-O2` thật sự đổi chỗ hai lần ghi. Nó thấy hai biến không liên quan tới nhau, nên thứ tự nào cũng được. Thread khác thấy cờ bật lên và đọc `data`, có thể nhận được rác.

Một ví dụ còn mạnh tay hơn. Hàm chờ một cờ dừng:

```cpp asm
#include <atomic>

bool stop = false;
std::atomic<bool> safeStop{false};

void waitPlain() { while (!stop) {} }
void waitAtomic() { while (!safeStop) {} }
```
```asm
waitPlain():
    ret                                ; cả vòng lặp biến mất
waitAtomic():
.L4:
    movzx eax, BYTE PTR safeStop[rip]  ; đọc lại mỗi vòng
    test al, al
    je .L4
    ret
```

Với biến thường, compiler lý luận: không có thread nào khác được phép đụng vào `stop`, trong vòng lặp cũng không ai sửa nó, nên việc chờ là vô nghĩa. Với biến atomic, nó phải đọc lại thật mỗi vòng.

### Bên dưới

**Store buffer.** Khi nhân CPU ghi, giá trị vào một hàng chờ riêng trước, rồi mới ra cache để các nhân khác thấy. Nhân đó không đứng đợi mà chạy tiếp. Vì vậy nó có thể **đọc** một biến khác trong khi lần ghi trước đó còn chưa ai nhìn thấy. Hình ở phần 6 cho thấy hậu quả.

Mỗi loại CPU nghiêm khắc một mức khác nhau:

| CPU đổi thứ tự được không | x86 (laptop, máy chủ) | ARM (điện thoại, máy Mac mới) |
|---|---|---|
| ghi rồi ghi | không | có |
| đọc rồi đọc | không | có |
| đọc rồi ghi | không | có |
| ghi rồi **đọc** biến khác | **có** | có |

Đây là lý do code thiếu đồng bộ chạy đúng trên laptop mà sai trên điện thoại.

**happens-before** là từ chuẩn C++ dùng cho điều ta muốn: "việc A chắc chắn xong và **nhìn thấy được** trước việc B". Khóa mutex, `join`, tạo thread, và cặp acquire/release ở phần sau đều tạo ra quan hệ này.

### Khi nào dùng

Nếu mọi dữ liệu dùng chung đều được mutex bảo vệ thì bạn **không cần** nghĩ tới chuyện này. Khóa và mở khóa đã lo hết. Chỉ khi tự làm việc với atomic mới phải lo.

### Lỗi hay gặp

**"Vấn đề là cache của nhân kia còn giá trị cũ."** Cache giữa các nhân luôn được phần cứng giữ nhất quán. Vấn đề là **thứ tự**, và store buffer nằm trước cache.

**"Tôi thử trên máy tôi thấy đúng."** Máy bạn là x86, vốn nghiêm khắc. Và compiler có thể đổi ý ở phiên bản sau.

## 4. acquire và release

### Là gì

Một cặp luật, dùng cho đúng tình huống gói hàng và tin nhắn:

- **release** khi **ghi** cờ: mọi thứ tôi đã ghi **phía trên** phải xong trước. Tức là chỉ gửi tin nhắn khi hàng đã nằm trong tủ.
- **acquire** khi **đọc** cờ: mọi thứ tôi đọc **phía dưới** phải làm sau. Tức là đọc tin nhắn rồi mới mở tủ, không mở trước.

```diagram publish-order
1. Kiểu dùng phổ biến nhất: ghi dữ liệu, rồi bật cờ báo đã xong.
2. Với `relaxed` (không ràng buộc thứ tự), thread B có thể thấy cờ trước khi thấy dữ liệu.
3. **release** khi ghi cờ: mọi lần ghi phía trên phải xong trước.
4. **acquire** khi đọc cờ: nếu thấy `true` thì thấy hết những gì A đã ghi trước đó.
```

### Cách dùng

```cpp run
#include <atomic>
#include <iostream>
#include <string>
#include <thread>

std::string parcel;  // biến thường, không phải atomic
std::atomic<bool> arrived{false};

int main() {
    std::thread friendThread([] {
        while (!arrived.load(std::memory_order_acquire)) std::this_thread::yield();
        std::cout << "opened: " << parcel << "\n";       // chắc chắn có hàng
    });
    parcel = "a book";                                   // bỏ hàng vào tủ
    arrived.store(true, std::memory_order_release);      // rồi mới nhắn tin
    friendThread.join();
}
```
```output
opened: a book
```

Điều đáng chú ý: `parcel` là biến **thường**. Chỉ một biến cờ là atomic, nhưng nó kéo theo sự an toàn cho mọi thứ được ghi trước nó.

### Bên dưới

- Cặp này chỉ có tác dụng khi lần đọc acquire **thấy được giá trị** mà lần ghi release đã ghi, trên **cùng một** biến atomic.
- [Mutex](#/vi/l/race-mutex) hoạt động y như vậy: khóa là acquire, mở khóa là release. Đó là lý do dữ liệu trong critical section không cần là atomic.
- Trên x86, cả hai chỉ là lệnh `mov` thường, gần như miễn phí. Chúng chủ yếu cấm **compiler** đổi chỗ. Trên ARM có lệnh riêng là `ldar` và `stlr`.

**Ứng dụng kinh điển: hàng đợi vòng một producer, một consumer.** Không khóa, không CAS, chỉ cần mỗi chỉ số do **đúng một** bên ghi:

| Bước | Producer | Consumer |
|---|---|---|
| 1 | đọc `head` bằng **acquire**: còn chỗ không | đọc `tail` bằng **acquire**: có hàng không |
| 2 | ghi phần tử vào ô | lấy phần tử ra khỏi ô |
| 3 | tăng `tail` bằng **release**: "ô này có hàng" | tăng `head` bằng **release**: "ô này trống rồi" |

Vẫn là gói hàng và tin nhắn, theo cả hai chiều. Bạn sẽ tự viết nó trong phần luyện code. Nhớ đặt `head` và `tail` ở hai cache line khác nhau bằng `alignas(64)`, để tránh [false sharing](#/vi/l/cpu-cache).

### Khi nào dùng

Khi một thread **chuẩn bị xong** thứ gì đó rồi **công bố** cho thread khác: bật cờ, đăng một con trỏ tới object vừa tạo, đẩy phần tử vào hàng đợi.

### Lỗi hay gặp

**Dùng `relaxed` cho cờ báo dữ liệu sẵn sàng.** Cờ vẫn trọn vẹn, nhưng không có thứ tự, nên đọc dữ liệu đi kèm là data race.

**"release đẩy cache xuống RAM."** Không có chuyện đó. Nó chỉ quy định thứ tự.

**release ở biến này, acquire ở biến khác.** Hai lệnh phải gặp nhau trên cùng một biến thì mới tạo thành cặp.

## 5. relaxed

### Là gì

**`memory_order_relaxed`** chỉ giữ tính **trọn vẹn**, và không hứa gì về thứ tự với các biến khác. Bộ đếm vẫn đếm đúng, không mất lần nào. Nhưng thấy bộ đếm bằng 5 không cho bạn biết gì về những dữ liệu khác.

### Cách dùng

Đếm số yêu cầu đã xử lý. Không ai dựa vào bộ đếm này để quyết định được đọc thứ gì khác:

```cpp run
#include <atomic>
#include <iostream>
#include <thread>
#include <vector>

std::atomic<long> handled{0};

int main() {
    {
        std::vector<std::jthread> workers;
        for (int t = 0; t < 4; ++t)
            workers.emplace_back([] {
                for (int i = 0; i < 50000; ++i)
                    handled.fetch_add(1, std::memory_order_relaxed);
            });
    }                                  // join xong mới đọc
    std::cout << handled << "\n";
}
```
```output
200000
```

### Bên dưới

**Ví dụ hay được hỏi: bộ đếm của [`shared_ptr`](#/vi/l/smart-pointers).** Tăng và giảm dùng hai mức khác nhau:

```cpp
void addRef() {
    count.fetch_add(1, std::memory_order_relaxed);
}
void dropRef() {
    if (count.fetch_sub(1, std::memory_order_acq_rel) == 1) delete object;
}
```

- **Tăng: `relaxed` là đủ.** Muốn copy một `shared_ptr` thì bạn phải đang có một cái, nên object chắc chắn còn sống. Không có gì cần chờ.
- **Giảm: cần `acq_rel`** (vừa acquire vừa release). Ai giảm về 0 sẽ xóa object. Trước đó, mọi thread khác phải **xong việc** với object (phần release), và người xóa phải **thấy** hết những việc đó (phần acquire). Thiếu nó, destructor có thể chạy khi lần ghi cuối của thread khác còn chưa nhìn thấy được.

### Khi nào dùng

Bộ đếm thống kê, thanh tiến độ, số thứ tự duy nhất. Dấu hiệu nhận biết: **không có dữ liệu nào khác** đi kèm với biến này.

### Lỗi hay gặp

**Đổi mọi thứ thành `relaxed` cho nhanh.** Trên x86, `fetch_add` relaxed và mặc định sinh ra **cùng một** lệnh `lock add`, nên bạn chẳng được gì mà thêm rủi ro.

**Tin vào `use_count()` khi có nhiều thread.** Con số có thể đã đổi ngay sau khi bạn đọc. Chỉ dùng để debug.

## 6. seq_cst

### Là gì

**`memory_order_seq_cst`** (*sequentially consistent*, nhất quán tuần tự) là mức **mặc định**, khi bạn không ghi gì. Nó gồm acquire, release, và thêm một điều: có **một thứ tự chung** cho mọi thao tác seq_cst, và mọi thread đều đồng ý về thứ tự đó.

Điều thêm đó cần khi nào? Khi hai thread đều **ghi biến của mình rồi đọc biến của bên kia**:

```diagram store-buffer
1. Ban đầu `x` và `y` đều bằng 0. Nhân 1 ghi `x = 1` rồi đọc `y`. Nhân 2 ghi `y = 1` rồi đọc `x`.
2. Hai lần ghi còn nằm trong store buffer riêng của mỗi nhân. RAM vẫn là 0 và 0.
3. Cả hai đọc từ RAM và **cùng thấy 0**. Ai cũng tưởng mình tới trước.
4. Với seq_cst, buffer phải ra hết rồi mới được đọc tiếp. Ít nhất một bên phải thấy 1, ở đây là cả hai.
```

### Cách dùng

Chạy đúng thí nghiệm trong hình 20 000 lượt, và đếm số lượt mà **cả hai** cùng thấy 0:

```cpp run varies
#include <atomic>
#include <barrier>
#include <iostream>
#include <thread>

template <std::memory_order Write, std::memory_order Read>
int bothSawZero(int rounds) {
    std::atomic<int> x{0}, y{0};
    std::barrier sync(2);  // cho hai thread xuất phát cùng lúc
    int r1 = 0, r2 = 0, count = 0;
    std::jthread other([&] {
        for (int i = 0; i < rounds; ++i) {
            sync.arrive_and_wait();
            x.store(1, Write);
            r1 = y.load(Read);
            sync.arrive_and_wait();
            if (r1 == 0 && r2 == 0) ++count;
            x = 0;
            y = 0;
        }
    });
    for (int i = 0; i < rounds; ++i) {
        sync.arrive_and_wait();
        y.store(1, Write);
        r2 = x.load(Read);
        sync.arrive_and_wait();
    }
    other.join();
    return count;
}

int main() {
    std::cout << "release/acquire: "
              << bothSawZero<std::memory_order_release, std::memory_order_acquire>(20000) << "\n";
    std::cout << "seq_cst:         "
              << bothSawZero<std::memory_order_seq_cst, std::memory_order_seq_cst>(20000) << "\n";
}
```

Bấm Chạy. Dòng đầu thường ra vài chục tới vài trăm lượt. Dòng sau **luôn** là 0. Đây là một trong số ít lần bạn thấy được tận mắt CPU đổi thứ tự.

### Bên dưới

Cái giá trên x86 nằm ở lần **ghi**. So sánh hai mức:

```cpp asm
#include <atomic>

void put(std::atomic<int>& x) { x.store(1, std::memory_order_release); }
void putStrict(std::atomic<int>& x) { x.store(1); }
int get(std::atomic<int>& x) { return x.load(); }
```
```asm
put(std::atomic<int>&):
    mov DWORD PTR [rdi], 1             ; một lệnh ghi thường
    ret
putStrict(std::atomic<int>&):
    mov eax, 1
    xchg eax, DWORD PTR [rdi]          ; chờ store buffer ra hết, vài chục chu kỳ
    ret
get(std::atomic<int>&):
    mov eax, DWORD PTR [rdi]           ; đọc thì không đắt hơn
    ret
```

### Khi nào dùng

Mặc định cứ để seq_cst: viết `x = 1`, `x.load()`, không ghi gì thêm. Chỉ nới lỏng khi **đã đo** thấy đây là chỗ nóng, và bạn **giải thích được** vì sao mức yếu hơn vẫn đúng.

### Lỗi hay gặp

**Chỉ nói "seq_cst mạnh hơn".** Interviewer chờ một ví dụ: hai thread ghi rồi đọc chéo, thuật toán Dekker, store buffer.

**Trộn mức yếu vào rồi vẫn trông chờ thứ tự chung.** Thứ tự chung chỉ áp dụng cho các thao tác seq_cst. Một lần ghi `release` xen vào là không còn bảo đảm nữa.

## 7. Kết hợp và so sánh

| Mức | Bảo đảm | Dùng cho |
|---|---|---|
| `relaxed` | chỉ trọn vẹn | bộ đếm thống kê |
| `acquire` (đọc), `release` (ghi) | thấy tin nhắn thì thấy hàng | cờ báo, hàng đợi, khóa |
| `acq_rel` | cả hai, cho thao tác vừa đọc vừa sửa | giảm bộ đếm tham chiếu |
| `seq_cst` (mặc định) | thêm một thứ tự chung cho mọi thread | khi chưa chắc |

| | `volatile` | `atomic` | `mutex` |
|---|---|---|---|
| Thao tác trọn vẹn | không | có | cả đoạn code |
| Thứ tự giữa các thread | không | có, tùy mức | có |
| Bảo vệ nhiều biến cùng lúc | không | không | có |
| Dùng cho | thanh ghi phần cứng | cờ, bộ đếm | trường hợp chung |

**Lock-free nghĩa là gì?** Không phải chỉ là "không dùng mutex", mà là một lời hứa về **tiến triển**:

| | Có khóa | Lock-free | Wait-free |
|---|---|---|---|
| Một thread bị dừng giữa chừng | có thể chặn mọi thread khác | luôn có **ít nhất một** thread tiến triển | **mọi** thread đều xong sau số bước hữu hạn |
| Độ khó | vừa | rất khó | khó nhất |

Lock-free không đồng nghĩa với nhanh hơn. Nó đáng giá khi không được phép có thread nào bị kẹt, ví dụ xử lý âm thanh thời gian thực.

**Dùng mọi thứ trong một ví dụ.** Một máy chủ có cấu hình được đọc hàng nghìn lần mỗi giây, nhưng rất ít khi thay đổi. Người đọc không phải chờ trong lúc người ghi chuẩn bị bản mới:

```cpp run
#include <atomic>
#include <iostream>
#include <memory>
#include <string>
#include <thread>
#include <vector>

struct Config {
    int version;
    std::string name;  // luôn phải khớp với version
};

std::atomic<std::shared_ptr<const Config>> current;  // công bố cả object một lần
std::atomic<bool> stop{false};
std::atomic<long> reads{0}, broken{0};                   // chỉ để thống kê

void reader() {
    while (!stop.load(std::memory_order_relaxed)) {
        std::shared_ptr<const Config> c = current.load();
        if (c->name != "v" + std::to_string(c->version)) ++broken;
        reads.fetch_add(1, std::memory_order_relaxed);
    }
}

int main() {
    current = std::make_shared<const Config>(Config{0, "v0"});
    {
        std::vector<std::jthread> threads;
        for (int i = 0; i < 3; ++i) threads.emplace_back(reader);
        while (reads.load(std::memory_order_relaxed) == 0) std::this_thread::yield();
        for (int v = 1; v <= 1000; ++v)  // tạo bản MỚI rồi đổi con trỏ
            current = std::make_shared<const Config>(Config{v, "v" + std::to_string(v)});
        stop = true;
    }
    std::cout << "broken configs seen: " << broken << ", now at " << current.load()->name << "\n";
}
```
```output
broken configs seen: 0, now at v1000
```

1. `Config` có hai trường phải khớp nhau, nên **không** thể là hai biến atomic. Ta gói chúng vào một object không bao giờ bị sửa, và chỉ đổi **một con trỏ**.
2. Lần đổi con trỏ là **release**, lần đọc là **acquire** (mặc định seq_cst đã bao gồm cả hai). Vì vậy người đọc luôn thấy object đã được tạo đầy đủ.
3. `shared_ptr` giữ bản cũ sống cho tới khi người đọc cuối cùng dùng xong.
4. `stop` và `reads` không kéo theo dữ liệu nào, nên `relaxed` là đủ.

**Quy tắc chọn, theo thứ tự:** bắt đầu bằng **mutex** → chỉ một biến đơn thì **atomic mặc định** → đo thấy nóng và lý giải được thì **acquire/release** hoặc **relaxed** → cần cấu trúc dữ liệu lock-free thì dùng **thư viện đã được kiểm chứng**, đừng tự viết cho sản phẩm thật.

## 8. Câu hỏi phỏng vấn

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

## 9. Trước khi vào phòng phỏng vấn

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
