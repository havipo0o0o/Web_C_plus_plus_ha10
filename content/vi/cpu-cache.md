# Cache, pipeline, branch prediction
@hook Hai đoạn code cùng Big-O có thể chênh nhau 10 lần, chỉ vì thứ tự đọc bộ nhớ. Đây là phần cho thấy bạn hiểu máy tính, không chỉ hiểu ngôn ngữ.

## Tổng quan

Hai hàm cùng cộng mọi số trong một ma trận lớn. Cùng số phép cộng, cùng O(n²), cùng kết quả. Vậy mà một hàm chậm hơn hàm kia nhiều lần. Khác nhau duy nhất là **thứ tự đọc bộ nhớ**.

Lý do: CPU tính rất nhanh, còn lấy dữ liệu từ RAM thì rất chậm. Trong lúc chờ một lần đọc RAM, CPU đủ sức làm vài trăm phép tính.

Hãy hình dung bạn đang nấu ăn. Đồ trên mặt bếp với tay là có. Đồ trong tủ lạnh phải bước vài bước. Còn siêu thị thì phải đi cả buổi. Không ai chạy ra siêu thị mua **một** quả trứng rồi lại chạy ra mua quả thứ hai: bạn mua cả vỉ. CPU làm y như vậy với RAM.

```map
Cache và cache line :: Kho nhỏ, nhanh trong CPU, nạp mỗi lần 64 byte.
Tính cục bộ :: Đọc liền nhau thì nhanh, nhảy lung tung thì chậm.
AoS và SoA :: Xếp dữ liệu theo cách vòng lặp dùng nó.
Pipeline và đoán nhánh :: CPU đoán kết quả của if và chạy trước.
False sharing :: Hai thread giành nhau một cache line.
Đo hiệu năng :: Tìm đúng chỗ chậm trước khi sửa.
```

## 1. Cache và cache line

### Là gì

**Cache** là bộ nhớ nhỏ nhưng rất nhanh nằm ngay trong CPU. Nó giữ **bản sao** của những dữ liệu vừa dùng, để lần sau khỏi ra RAM.

- **Cache hit**: dữ liệu cần tìm đã có trong cache.
- **Cache miss**: không có, phải tìm ở tầng xa hơn.
- **Cache line**: đơn vị nhỏ nhất được nạp, thường là **64 byte**. Đọc một byte cũng kéo về cả 64 byte chứa nó. Đây chính là "vỉ trứng".

```diagram cache-levels
1. CPU cần `a[0]`. Lần đầu, cả ba tầng cache đều không có, phải ra tận RAM.
2. RAM trả về **cả cache line** chứa 16 số `int` liền nhau, chứ không chỉ một số.
3. 15 lần đọc tiếp theo có ngay trong L1, gần như miễn phí.
4. Nếu mỗi lần chỉ dùng một số rồi nhảy sang line khác, thì nạp 64 byte mà chỉ dùng 4. Phần còn lại bị phí.
```

### Cách dùng

Bạn không ra lệnh cho cache. Phần cứng tự lo hết. Việc của bạn là biết dữ liệu nào nằm **chung một line** với nhau. Lấy địa chỉ chia cho 64 là ra số thứ tự của line:

```cpp run
#include <cstdint>
#include <iostream>

int main() {
    alignas(64) int a[40] = {};       // bắt đầu đúng đầu một line
    auto lineOf = [&](int i) {
        auto here = reinterpret_cast<std::uintptr_t>(&a[i]);
        auto first = reinterpret_cast<std::uintptr_t>(&a[0]);
        return here / 64 - first / 64;
    };
    for (int i : {0, 1, 15, 16, 31, 32})
        std::cout << "a[" << i << "] line " << lineOf(i) << "\n";
}
```
```output
a[0] line 0
a[1] line 0
a[15] line 0
a[16] line 1
a[31] line 1
a[32] line 2
```

Một `int` có 4 byte, nên một line chứa đúng 16 số. Đọc `a[0]` là 15 số sau nó vào cache theo. `a[16]` đã sang line khác.

### Bên dưới

Cache có nhiều tầng. Tầng càng gần nhân CPU thì càng nhỏ và càng nhanh:

| | L1 | L2 | L3 | RAM |
|---|---|---|---|---|
| Cỡ thường gặp | 32–48 KB | 0,5–2 MB | 8–100 MB | nhiều GB |
| Độ trễ (chu kỳ CPU) | 4–5 | 12–16 | 40–70 | 200 trở lên |
| Của ai | riêng mỗi nhân | riêng mỗi nhân | các nhân dùng chung | dùng chung |

**Vì sao không làm L1 thật to?** Kho càng to thì tìm đồ càng lâu. Kho lớn còn tốn diện tích và điện. Nhiều tầng là cách cân bằng: cái hay dùng nhất nằm ở kho nhanh nhất.

**Khi cache đầy**, line lâu chưa dùng bị đẩy ra để lấy chỗ. **Khi ghi**, CPU nạp line vào cache rồi sửa bản sao ở đó, còn RAM thường được cập nhật sau, lúc line bị đẩy ra.

Có ba lý do dẫn tới cache miss, và interviewer thỉnh thoảng hỏi tên của chúng:

- **Compulsory**: lần đầu tiên chạm vào dữ liệu, chưa ai nạp.
- **Capacity**: dữ liệu đang dùng lớn hơn cache, nên cái này đẩy cái kia ra.
- **Conflict**: mỗi line chỉ được đặt ở vài chỗ nhất định, nên hai line có thể giành nhau dù cache còn trống.

### Khi nào dùng

Mọi chương trình đều đang dùng cache, không cần bật gì. Bạn cần *nghĩ* tới nó khi vòng lặp chạy rất nhiều lần trên khối dữ liệu lớn, cỡ từ hàng trăm KB trở lên. Với vài chục phần tử thì mọi thứ vừa trong L1 và cách nào cũng nhanh.

### Lỗi hay gặp

**Nghĩ rằng đọc ít thì tốn ít.** Đọc 1 byte ở 1000 chỗ xa nhau tốn 1000 lần nạp. Đọc 16 000 số `int` liền nhau cũng chỉ 1000 line, mà CPU còn nạp trước giúp bạn.

**Quên rằng code cũng nằm trong cache.** L1 chia làm hai nửa: một cho dữ liệu, một cho lệnh. Một hàm bị nhân bản quá nhiều (do template hoặc ép inline) có thể làm tràn nửa chứa lệnh và chậm đi.

## 2. Tính cục bộ

### Là gì

Cache chỉ có ích vì chương trình thường có hai thói quen, gọi chung là **locality** (tính cục bộ):

- **Theo thời gian**: vừa dùng thì sắp dùng lại. Ví dụ biến đếm của vòng lặp.
- **Theo không gian**: dùng một chỗ thì sắp dùng chỗ bên cạnh. Ví dụ duyệt mảng.

Code đi đúng hai thói quen này được gọi là *thân thiện với cache*.

### Cách dùng

C++ lưu mảng hai chiều **theo hàng**: hết hàng 0 mới tới hàng 1. Nên duyệt theo hàng là đi liền một mạch, còn duyệt theo cột là mỗi bước nhảy qua cả một hàng.

```cpp run varies
#include <chrono>
#include <iostream>
#include <vector>

int main() {
    const int n = 2048;
    std::vector<int> a(n * n, 1);
    auto measure = [&](bool byRow) {
        auto start = std::chrono::steady_clock::now();
        long long sum = 0;
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j)
                sum += byRow ? a[i * n + j] : a[j * n + i];  // cùng số phép cộng
        auto us = std::chrono::duration_cast<std::chrono::microseconds>(
            std::chrono::steady_clock::now() - start);
        std::cout << (byRow ? "row    " : "column ") << sum << "  " << us.count() << " us\n";
    };
    measure(true);
    measure(false);
}
```

Hãy bấm Chạy. Hai dòng ra **cùng một tổng**, nhưng số micro giây chênh nhau nhiều. Con số đổi theo từng lần chạy và từng máy.

Giải thích bằng số line: đi theo hàng, cứ 16 lần đọc mới phải nạp một line. Đi theo cột, mỗi lần đọc cách lần trước `2048 * 4 = 8192` byte, tức là lần nào cũng sang line khác. Khi quay lại cột kế tiếp thì line cũ đã bị đẩy khỏi L1 từ lâu.

### Bên dưới

**Prefetch.** CPU có một bộ phận chuyên quan sát địa chỉ bạn đọc. Thấy bạn đi đều từng bước, nó **nạp trước** các line phía sau, trước cả khi bạn cần. Vì vậy duyệt mảng liên tục gần như không phải chờ RAM.

**Vì sao `list` không được hưởng.** Muốn biết node tiếp theo ở đâu thì phải đọc xong node này, vì địa chỉ nằm **bên trong** nó. CPU không có gì để đoán, chỉ biết chờ từng node một. Kiểu truy cập này gọi là *pointer chasing*, đuổi theo con trỏ.

```cpp run varies
#include <chrono>
#include <iostream>
#include <list>
#include <random>
#include <vector>

template <class C>
void measure(const char* name, const C& c) {
    auto start = std::chrono::steady_clock::now();
    long long sum = 0;
    for (int x : c) sum += x;
    auto us = std::chrono::duration_cast<std::chrono::microseconds>(
        std::chrono::steady_clock::now() - start);
    std::cout << name << " " << sum << "  " << us.count() << " us\n";
}

int main() {
    std::mt19937 rng(1);
    std::list<int> l;
    for (int i = 0; i < 200000; ++i) l.push_back(rng() % 1000);
    l.sort();  // chỉ nối lại con trỏ, node vẫn nằm chỗ cũ
    std::vector<int> v(l.begin(), l.end());    // cùng nội dung, cùng thứ tự
    measure("vector", v);
    measure("list  ", l);
}
```

Cùng một dãy số. Sau `sort()`, node đứng cạnh nhau trong danh sách lại nằm rải rác trong RAM, giống một danh sách đã được thêm và xóa nhiều lần trong chương trình thật.

### Khi nào dùng

- Mặc định chọn `std::vector`. Phần tử liền nhau nên cả cache line lẫn prefetch đều có lợi.
- Vòng lặp trong cùng nên đi theo hướng dữ liệu nằm liền. Nhân ma trận là ví dụ kinh điển, chỉ cần đổi chỗ hai vòng `for`:

```cpp
// chậm: b[k][j] với k chạy trong cùng là đi theo cột
for (int i = 0; i < n; ++i)
    for (int j = 0; j < n; ++j)
        for (int k = 0; k < n; ++k) c[i][j] += a[i][k] * b[k][j];

// nhanh: với j trong cùng, cả c lẫn b đều đi theo hàng
for (int i = 0; i < n; ++i)
    for (int k = 0; k < n; ++k)
        for (int j = 0; j < n; ++j) c[i][j] += a[i][k] * b[k][j];
```

Ma trận quá lớn thì chia thành từng khối vừa với cache rồi nhân từng khối (*cache blocking*).

### Lỗi hay gặp

**Chỉ nhìn Big-O.** Xóa ở giữa `std::list` là O(1), nhưng phải **tìm** tới chỗ đó trước, và mỗi bước tìm có thể là một lần chờ RAM. `vector` phải dời phần tử, nhưng dời một khối liền nhau thì rất nhanh. Với vài nghìn phần tử nhỏ, `vector` thường vẫn thắng.

**`vector<vector<int>>` cho ma trận.** Mỗi hàng là một lần cấp phát riêng, nên các hàng nằm rải rác. Dùng một `vector<int>` phẳng và tính chỉ số `i * cols + j` như ví dụ trên.

## 3. AoS và SoA

### Là gì

Cùng một đống dữ liệu, có hai cách xếp:

- **AoS** (array of structs): mảng các struct. Mỗi phần tử đi liền với mọi trường của nó. Đây là cách viết tự nhiên.
- **SoA** (struct of arrays): mỗi trường là một mảng riêng. Mọi `x` nằm cạnh nhau, mọi `y` nằm cạnh nhau.

Ví dụ đời thường: AoS là một tập hồ sơ, mỗi người một tờ có đủ tên, tuổi, địa chỉ. SoA là ba danh sách riêng: danh sách tên, danh sách tuổi, danh sách địa chỉ. Cần tuổi trung bình của cả công ty thì cách thứ hai đọc nhanh hơn hẳn.

```diagram aos-soa
1. AoS: mỗi object dài 64 byte, chiếm trọn một cache line.
2. Vòng lặp chỉ cần `x`, nhưng muốn có 3 số `x` thì phải nạp cả 3 line. Phần màu xám nạp về rồi bỏ.
3. SoA: một line chứa 16 số `x` liền nhau. Không có byte nào bị phí.
```

### Cách dùng

```cpp run
#include <iostream>
#include <vector>

struct Particle {                      // AoS
    float x, y, z;
    char name[52];
};

struct Particles {                     // SoA
    std::vector<float> x, y, z;
};

int main() {
    const std::size_t n = 1000, line = 64;
    std::cout << sizeof(Particle) << " bytes each\n";
    std::cout << "AoS: " << n * sizeof(Particle) / line << " lines\n";
    std::cout << "SoA: " << (n * sizeof(float) + line - 1) / line << " lines\n";
}
```
```output
64 bytes each
AoS: 1000 lines
SoA: 63 lines
```

Hai dòng cuối là số line phải nạp để đọc `x` của 1000 hạt. Ít hơn gần 16 lần, chỉ nhờ đổi cách xếp.

### Bên dưới

**SIMD.** CPU có những lệnh làm một phép tính cho 4, 8 hoặc 16 số cùng lúc, với điều kiện các số đó nằm **liền nhau**. Với SoA, compiler tự dùng được các lệnh này cho vòng lặp đơn giản. Với AoS thì giữa hai số `x` có 60 byte xen vào, nên rất khó.

**Cách ở giữa: tách nóng và lạnh.** Không phải lúc nào cũng cần đổi hết sang SoA. Thường chỉ cần đưa những trường **ít dùng** ra chỗ khác:

```cpp
struct PlayerHot {            // vòng lặp mỗi khung hình chỉ chạm cái này
    float x, y, vx, vy;
    int cold;                 // chỉ số vào mảng PlayerCold
};                            // 20 byte: ba người chơi một line

struct PlayerCold {           // chỉ dùng khi mở hồ sơ
    std::string name, bio, avatarUrl;
};
```

### Khi nào dùng

| | AoS | SoA |
|---|---|---|
| Dùng một trường của rất nhiều phần tử | phí cache | rất tốt |
| Dùng mọi trường của một phần tử | rất tốt | nạp nhiều line |
| SIMD | khó | dễ |
| Viết và bảo trì | tự nhiên | dài hơn |

Khi thiết kế dữ liệu cho hàng triệu object, hãy đi theo thứ tự này:

1. Vòng lặp nóng cần **trường nào**? Chỉ để các trường đó cạnh nhau.
2. Dùng **chỉ số** thay cho con trỏ. Chỉ số 4 byte, con trỏ 8 byte, và chỉ số vẫn đúng khi `vector` dời chỗ.
3. **Gom theo loại rồi xử lý cả lô**, thay vì gọi hàm ảo trên từng con trỏ. Mảng `unique_ptr<Shape>` bắt CPU chờ cả object lẫn địa chỉ hàm.
4. Đo lại để chắc là nhanh hơn.

### Lỗi hay gặp

**Đổi mọi thứ sang SoA.** Code khó đọc hơn nhiều, và nếu bạn luôn dùng mọi trường của một object thì còn chậm đi. Chỉ làm ở phần đã đo là nóng.

**Quên giữ các mảng khớp nhau.** Xóa phần tử thứ 5 ở mảng `x` mà quên ở mảng `y` là mọi hạt phía sau bị lệch. Hãy giấu các mảng trong một class và chỉ cho thêm, xóa qua hàm của nó.

## 4. Pipeline và đoán nhánh

### Là gì

**Pipeline** (dây chuyền): CPU chia mỗi lệnh thành nhiều bước và cho các lệnh **chạy gối nhau**. Giống như giặt đồ: mẻ một vừa chuyển sang máy sấy là bạn cho ngay mẻ hai vào máy giặt, không đợi mẻ một gấp xong.

Cách này có một chỗ khó: gặp `if`, phải chờ tính xong điều kiện mới biết đi nhánh nào. Đứng chờ thì dây chuyền trống. Nên CPU **đoán** một nhánh và làm trước. Việc đó gọi là **branch prediction** (đoán nhánh).

```diagram branch-pipeline
1. Lệnh `if` phải đi qua đủ ba bước. Tới hết chu kỳ 3 mới biết kết quả.
2. CPU không chờ. Nó đoán là đi nhánh `a` và nạp luôn `a1`, `a2`.
3. **Đoán đúng**: hai lệnh đó đã đi được nửa đường, không mất chu kỳ nào.
4. **Đoán sai**: bỏ `a1`, `a2`, nạp lại từ nhánh `b`. Các ô nét đứt là công sức bỏ phí.
```

Hình vẽ có ba bước cho dễ nhìn. CPU thật có khoảng 15–20 bước và chạy vài lệnh mỗi chu kỳ, nên một lần đoán sai mất cỡ **15–20 chu kỳ**, đủ cho vài chục lệnh.

### Cách dùng

CPU đoán dựa vào **lịch sử**. Ta tự viết một "máy đoán" đơn giản nhất: đoán lần này giống lần trước. Rồi xem nó đoán sai bao nhiêu lần trên cùng một dữ liệu, trước và sau khi sắp xếp:

```cpp run
#include <algorithm>
#include <iostream>
#include <random>
#include <vector>

int wrongGuesses(const std::vector<int>& v) {
    bool guess = false;
    int wrong = 0;
    for (int x : v) {
        bool actual = x >= 128;        // điều kiện của if
        if (actual != guess) ++wrong;
        guess = actual;                // lần sau đoán giống lần này
    }
    return wrong;
}

int main() {
    std::mt19937 rng(1);
    std::vector<int> v(10000);
    for (int& x : v) x = rng() % 256;
    std::cout << "random: " << wrongGuesses(v) << " wrong\n";
    std::sort(v.begin(), v.end());
    std::cout << "sorted: " << wrongGuesses(v) << " wrong\n";
}
```
```output
random: 4945 wrong
sorted: 1 wrong
```

Với dữ liệu ngẫu nhiên, đoán chẳng khác gì tung đồng xu: sai khoảng một nửa. Sau khi sắp xếp, điều kiện sai một mạch rồi đúng một mạch, nên chỉ sai đúng một lần ở chỗ chuyển. Đây là câu trả lời cho câu hỏi nổi tiếng "vì sao xử lý mảng đã sắp xếp lại nhanh hơn".

### Bên dưới

Máy đoán thật giỏi hơn nhiều: nó nhớ lịch sử của hàng nghìn nhánh và nhận ra cả mẫu lặp, ví dụ "đúng, đúng, sai". Trong code thông thường nó đoán đúng trên 95%.

CPU còn **đổi thứ tự** những lệnh không phụ thuộc nhau. Trong lúc lệnh này chờ RAM, lệnh khác vẫn chạy. Với một thread thì bạn không nhận ra, vì kết quả luôn như thể chạy tuần tự. Với nhiều thread thì có thể nhận ra, và đó là lý do có [memory order](#/vi/l/atomics-memory-order).

Compiler cũng giúp: với phép chọn đơn giản, nó thay `if` bằng lệnh `cmov` (chép có điều kiện), không cần đoán gì cả.

### Khi nào dùng

Chỉ quan tâm khi đã đo thấy `branch-misses` cao. Khi đó có mấy cách, xếp từ dễ tới khó:

- Đưa điều kiện không đổi **ra ngoài** vòng lặp.
- Gom các phần tử cùng loại lại (`std::partition`), rồi xử lý từng nhóm không cần `if`.
- Thay `if` bằng phép tính: `count += (x >= 128);` thay cho `if (x >= 128) ++count;`.
- Báo cho compiler nhánh nào hiếm khi xảy ra bằng `[[unlikely]]` (C++20), để nó đặt code của nhánh đó ra xa.

### Lỗi hay gặp

**Viết code khó đọc để tránh `if`.** CPU đã đoán đúng gần hết thì bỏ `if` chẳng được gì. Đo trước đã.

**Sắp xếp mảng chỉ để dễ đoán.** Sắp xếp tốn O(n log n), và chính nó cũng đầy nhánh khó đoán. Chỉ có lợi khi dữ liệu được duyệt lại nhiều lần.

**Tin rằng `[[likely]]` điều khiển máy đoán.** Nó chủ yếu giúp compiler sắp xếp code. Máy đoán vẫn tự học từ những gì thực sự xảy ra.

## 5. False sharing

### Là gì

Hai thread ghi vào hai biến **khác nhau**, chẳng liên quan gì tới nhau. Nhưng hai biến đó lại nằm chung **một cache line**. Mỗi lần một nhân ghi, bản sao của nhân kia bị hủy, và line phải chạy qua chạy lại.

Giống hai người cùng sửa hai ô khác nhau trên **một tờ giấy duy nhất**. Không ai đụng ô của ai, nhưng mỗi lần viết phải giật tờ giấy từ tay người kia.

```diagram false-sharing
1. `a` và `b` nằm cạnh nhau nên chung một line. Mỗi nhân giữ một bản sao.
2. Nhân 1 ghi `a`. Trước khi ghi, nó phải hủy bản sao của nhân 2.
3. Nhân 2 ghi `b`. Bản của nó vừa bị hủy nên phải lấy line về, rồi hủy bản của nhân 1. Cứ thế lặp lại.
4. Cho mỗi biến một line riêng thì hai nhân không còn đụng nhau.
```

### Cách dùng

Muốn tách hai biến ra hai line, dùng `alignas(64)`:

```cpp run
#include <cstddef>
#include <iostream>
#include <thread>

struct Together {
    long a = 0, b = 0;
};
struct Apart {
    alignas(64) long a = 0;            // mỗi biến bắt đầu ở đầu một line
    alignas(64) long b = 0;
};

template <class T>
void countBoth(T& c) {
    std::jthread t1([&] { for (int i = 0; i < 100000; ++i) ++c.a; });
    std::jthread t2([&] { for (int i = 0; i < 100000; ++i) ++c.b; });
}                                      // jthread tự chờ thread xong ở đây

int main() {
    Together t;
    Apart p;
    countBoth(t);
    countBoth(p);
    std::cout << t.a << " " << t.b << " | " << p.a << " " << p.b << "\n";
    std::cout << "Together: size " << sizeof(t) << ", b at " << offsetof(Together, b) << "\n";
    std::cout << "Apart:    size " << sizeof(p) << ", b at " << offsetof(Apart, b) << "\n";
}
```
```output
100000 100000 | 100000 100000
Together: size 16, b at 8
Apart:    size 128, b at 64
```

Dòng đầu cho thấy điều quan trọng nhất: **cả hai cách đều ra kết quả đúng**. False sharing không phải lỗi sai kết quả, nó chỉ làm chậm. Vì thế không công cụ tìm lỗi nào báo cho bạn.

Trong thực tế, cách đơn giản hơn là cho mỗi thread đếm vào **biến cục bộ**, rồi cộng lại một lần ở cuối:

```cpp
std::vector<long> total(threads);
auto work = [&](int id) {
    long local = 0;                    // nằm trên stack của riêng thread này
    for (int i = 0; i < 1000000; ++i) ++local;
    total[id] = local;                 // chỉ ghi vào chỗ gần nhau một lần
};
```

### Bên dưới

Các nhân phải thống nhất với nhau xem ai đang giữ bản mới nhất. Bộ luật đó gọi là **MESI**, theo tên bốn trạng thái của một line trong cache:

| Trạng thái | Nghĩa | Ghi được ngay không |
|---|---|---|
| **M**odified | chỉ mình tôi có, và đã sửa | có |
| **E**xclusive | chỉ mình tôi có, giống RAM | có |
| **S**hared | nhiều nhân cùng giữ | không, phải hủy các bản khác trước |
| **I**nvalid | bản này không dùng được nữa | không, phải nạp lại |

Hai thread chỉ **đọc** chung một line thì cả hai cùng ở trạng thái Shared và không ai phải chờ. Rắc rối chỉ bắt đầu khi có người **ghi**.

### Khi nào dùng

Khi nhiều thread **ghi liên tục** vào những chỗ gần nhau: bộ đếm của từng thread, chỉ số đọc và chỉ số ghi của một hàng đợi vòng, trạng thái của từng worker trong thread pool.

Con số 64 đúng với hầu hết máy x86. Chip của Apple dùng line 128 byte. C++17 có hằng số `std::hardware_destructive_interference_size` để khỏi viết cứng.

### Lỗi hay gặp

**Mảng bộ đếm cho từng thread.** `std::vector<long> count(8)` nghe rất hợp lý, nhưng 8 số `long` nằm gọn trong đúng một line. Đây là chỗ false sharing hay ẩn nhất.

**Nhầm với data race.** [Data race](#/vi/l/race-mutex) là hai thread đụng **cùng một** biến, kết quả sai. False sharing là hai biến khác nhau, kết quả đúng nhưng chậm.

**Đặt `alignas(64)` khắp nơi.** Object phình ra thì cache chứa được ít hơn, và phần chạy một thread chậm đi. Chỉ dùng cho dữ liệu nhiều thread cùng ghi.

## 6. Đo hiệu năng

### Là gì

**Đo hiệu năng** là tìm xem thời gian thực sự mất ở đâu, thay vì đoán. Công cụ làm việc này gọi là **profiler**. Trên Linux hay dùng `perf`, trên Windows có profiler của Visual Studio.

Quy tắc số một: **đo trước, sửa sau**. Lập trình viên lâu năm cũng thường đoán sai chỗ chậm.

### Cách dùng

```text
perf record -g ./app      // chạy và ghi lại
perf report               // xem hàm nào tốn thời gian nhất

perf stat -e cycles,instructions,cache-misses,branch-misses ./app
```

`perf report` cho biết **hàm nào** nóng. `perf stat` cho biết **vì sao** nó nóng. Con số đáng xem đầu tiên là **IPC** (số lệnh chạy xong mỗi chu kỳ, bằng `instructions / cycles`):

| Bạn thấy | Nghĩa là | Thử sửa |
|---|---|---|
| IPC thấp (dưới 1), cache-misses cao | CPU ngồi chờ RAM | đổi cách xếp hoặc cách duyệt dữ liệu |
| branch-misses cao (trên vài %) | đoán nhánh sai nhiều | gom nhóm, bỏ nhánh trong vòng lặp |
| IPC cao mà vẫn chậm | CPU chạy hết sức nhưng quá nhiều việc | đổi thuật toán |
| CPU rảnh mà vẫn chậm | đang chờ khóa, đĩa hoặc mạng | xem thread đang chờ gì |

### Bên dưới

**Vì sao đo ở `-O0` là vô nghĩa.** Ở bản debug, mỗi biến được ghi ra stack rồi đọc lại sau từng bước, và không hàm nào được inline. Bạn đang đo chất lượng của bản debug, không phải của thuật toán.

**Compiler có thể xóa mất thứ bạn đang đo.** Nếu kết quả không được dùng, compiler thấy cả vòng lặp là thừa:

```cpp asm
int measured(int n) {
    long sum = 0;
    for (int i = 0; i < n; ++i) sum += i;    // không ai dùng sum
    return 0;
}
```
```asm
measured(int):
    xor eax, eax        ; trả về 0
    ret                 ; vòng lặp đã biến mất
```

Đo hàm này sẽ thấy "0 nano giây" dù `n` lớn cỡ nào. Cách tránh là **dùng** kết quả, ví dụ in nó ra, như hai chương trình đo ở trên. Thư viện như Google Benchmark có sẵn hàm `DoNotOptimize` cho việc này.

### Khi nào dùng

Làm theo thứ tự: có vấn đề thật không (chậm hơn yêu cầu)? → `perf record` tìm hàm nóng → `perf stat` tìm lý do → sửa **một** thứ → đo lại. Sửa ba thứ cùng lúc thì không biết cái nào có tác dụng, thậm chí một cái làm chậm mà bị hai cái kia che mất.

### Lỗi hay gặp

**Đo ở bản debug.** Luôn đo với `-O2` hoặc bản release, đúng như bản sẽ giao.

**Đo một lần rồi kết luận.** Máy còn chạy việc khác. Hãy chạy nhiều lần, lấy trung vị (số đứng giữa), và để ý độ dao động.

**Tin tuyệt đối vào microbenchmark** (đo riêng một hàm nhỏ). Khi đo riêng, dữ liệu nằm sẵn trong cache và máy đoán đã học thuộc các nhánh. Trong chương trình thật, code khác chiếm mất cache, nên kết quả có thể ngược lại.

## 7. Kết hợp và so sánh

**Ba kiểu "không thấy" hay bị nhầm.** Mỗi kiểu thiếu một thứ khác nhau:

| | Cache miss | TLB miss | Page fault |
|---|---|---|---|
| Thiếu cái gì | dữ liệu | bản dịch địa chỉ | trang trong RAM |
| Ai xử lý | phần cứng | thường là phần cứng | hệ điều hành |
| Mất bao lâu | tới khoảng 100 ns | vài chục chu kỳ | từ 1 µs tới vài ms |

Hai cột sau được giải thích trong bài [virtual memory](#/vi/l/virtual-memory).

**Dùng mọi thứ trong một ví dụ.** Trò chơi có một triệu quái vật, mỗi khung hình phải dời những con còn sống. Bản đầu tiên ai cũng viết là `Enemy` bên dưới. Bản thứ hai áp dụng cả bài này:

```cpp run
#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Enemy {                         // cách viết đầu tiên
    std::string name, dialog;
    float x, vx;
    bool alive;
};

class Enemies {                        // xếp theo cách dùng
    std::vector<float> x, vx;          // vòng lặp nóng chỉ chạm hai mảng này
    std::vector<std::string> name, dialog;
    std::size_t alive = 0;             // [0, alive) còn sống

    void swapAll(std::size_t i, std::size_t j) {        // phải đổi ở cả bốn mảng
        std::swap(x[i], x[j]);
        std::swap(vx[i], vx[j]);
        std::swap(name[i], name[j]);
        std::swap(dialog[i], dialog[j]);
    }

public:
    void add(std::string n, float pos, float speed) {
        x.push_back(pos);
        vx.push_back(speed);
        name.push_back(std::move(n));
        dialog.emplace_back();
        swapAll(alive++, x.size() - 1);  // đưa vào sát nhóm còn sống
    }
    // đổi chỗ với con sống cuối cùng
    void kill(std::size_t i) { swapAll(i, --alive); }
    void step(float dt) {              // không if, không trường thừa
        for (std::size_t i = 0; i < alive; ++i) x[i] += vx[i] * dt;
    }
    void print() const {
        for (std::size_t i = 0; i < alive; ++i) std::cout << name[i] << "=" << x[i] << " ";
        std::cout << "\n";
    }
};

int main() {
    std::cout << sizeof(Enemy) << " bytes per enemy, the loop needs " << 2 * sizeof(float) << "\n";
    Enemies e;
    e.add("orc", 0, 1);
    e.add("elf", 10, 2);
    e.add("rat", 20, 3);
    e.kill(0);
    e.step(1);
    e.print();
}
```
```output
80 bytes per enemy, the loop needs 8
rat=23 elf=12
```

Bốn điều đã đổi, mỗi điều là một phần của bài:

1. Mỗi quái vật chỉ còn 8 byte đi qua cache thay vì 80, tức ít hơn 10 lần (**AoS và SoA**).
2. Hai mảng được duyệt liền một mạch, nên CPU nạp trước được (**tính cục bộ**).
3. Con đã chết bị đẩy ra sau, nên vòng lặp không cần `if (alive)` (**đoán nhánh**).
4. Muốn chia cho nhiều thread thì mỗi thread nhận một **đoạn dài liền nhau**, chỉ có thể đụng nhau ở line ngay ranh giới (**false sharing**).

Cái giá nằm ở hàm `swapAll`: phải đổi chỗ trong cả bốn mảng, quên một mảng là sai. Vì vậy chỉ làm thế với phần đã **đo** là nóng.

## 8. Câu hỏi phỏng vấn

### [cc-why] [fresher] Vì sao CPU cần cache?
@short
Vì RAM chậm hơn CPU khoảng một đến hai trăm lần. Cache là bộ nhớ nhỏ nhưng nhanh nằm trong CPU, giữ dữ liệu vừa dùng và dữ liệu nằm gần nó. Chương trình thường dùng lại các dữ liệu đó, nên phần lớn lần đọc không phải ra tới RAM.
@detail
Có nhiều tầng vì không thể vừa rất to vừa rất nhanh: L1 nhỏ và nhanh nhất, L3 lớn và chậm hơn.
@follow Vì sao không làm L1 thật to? :: Cache càng to thì tìm và truyền tín hiệu càng lâu, lại tốn diện tích và điện. Nhiều tầng là cách cân bằng.
@trap Nói cache là một phần của RAM.
@key
- RAM chậm hơn nhiều
- giữ dữ liệu vừa dùng, ở gần
- L1, L2, L3

### [cc-line] [fresher] Cache line là gì?
@short
Là đơn vị dữ liệu nhỏ nhất được chuyển giữa RAM và cache, thường là 64 byte. Khi đọc một số int, CPU nạp cả 64 byte chứa nó, nên 15 số int liền kề gần như miễn phí. Vì vậy duyệt mảng liên tục rất nhanh.
@detail
Một số CPU dùng 128 byte, như dòng Apple M. C++17 có `std::hardware_destructive_interference_size`.
@follow Object 8 byte nằm vắt qua hai line thì sao? :: Phải đọc cả hai line. Căn lề đúng cho các kiểu cơ bản giúp tránh điều đó.
@trap Nói CPU nạp đúng số byte cần.
@key
- 64 byte
- nạp cả line
- dữ liệu liền nhau có lợi

### [cc-row-col] [junior] Duyệt mảng hai chiều theo hàng hay theo cột nhanh hơn? Vì sao?
@short
Theo hàng, vì C++ lưu các phần tử của một hàng liền nhau. Đọc theo hàng thì mỗi cache line dùng được 16 số int và CPU đoán trước được để nạp sẵn. Đọc theo cột thì mỗi lần nhảy sang một line khác, với ma trận lớn gần như lần nào cũng miss. Cùng O(n²) nhưng có thể chênh 5 đến 10 lần.
@detail
Ma trận nhỏ nằm trọn trong L1 thì không thấy khác biệt.

Fortran và MATLAB lưu theo cột, nên ngược lại.
@follow Nhân ma trận tối ưu thế nào? :: Đổi thứ tự vòng lặp thành i, k, j để vòng trong cùng đi theo hàng. Ma trận lớn thì chia khối vừa cache.
@trap Nói "như nhau vì cùng O(n²)".
@key
- C++ lưu theo hàng
- 16 int mỗi line
- prefetch
- cùng Big-O, khác thời gian

### [cc-vector-list] [junior] Vì sao vector thường nhanh hơn list dù list chèn O(1)?
@short
Vì các phần tử của vector nằm liền nhau nên tận dụng cache line và prefetch. Node của list nằm rải rác trên heap, mỗi bước đi có thể là một cache miss, và CPU phải đọc xong con trỏ này mới biết địa chỉ tiếp theo. Mỗi node còn tốn thêm hai con trỏ và một lần cấp phát.
@detail
Chèn O(1) chỉ đúng khi đã có iterator tại chỗ chèn. Tìm tới đó vẫn là O(n) với hằng số rất lớn.
@follow Vậy khi nào list thắng? :: Khi phần tử lớn hoặc không move được, cần iterator không mất hiệu lực, hoặc cần splice giữa hai danh sách. LRU cache là ví dụ.
@trap Chỉ nói Big-O.
@key
- liền nhau, prefetch
- list: cache miss mỗi bước
- tìm chỗ chèn vẫn O(n)

### [cc-branch] [middle] Branch prediction là gì? Vì sao xử lý mảng đã sắp xếp có thể nhanh hơn?
@short
CPU chạy lệnh theo pipeline nên phải đoán kết quả của if trước khi biết chắc. Đoán đúng thì không mất gì, đoán sai thì bỏ việc đã làm, mất khoảng 15 đến 20 chu kỳ. Với mảng đã sắp xếp, điều kiện sai một mạch rồi đúng một mạch nên rất dễ đoán. Mảng ngẫu nhiên thì sai khoảng một nửa.
@detail
Compiler có thể thay nhánh bằng lệnh `cmov` hoặc SIMD, khi đó sắp xếp không còn tạo khác biệt. Vì vậy phải xem assembly hoặc đo.
@follow Giảm đoán sai thế nào? :: Tách các trường hợp ra trước vòng lặp, dùng phép tính thay cho if, hoặc bảng tra. C++20 có [[likely]] và [[unlikely]], chủ yếu giúp sắp xếp code.
@trap Nói "vì mảng đã sắp xếp dễ nạp vào cache hơn".
@key
- pipeline phải đoán
- sai mất 15–20 chu kỳ
- sắp xếp dễ đoán
- cmov xóa khác biệt

### [cc-false-sharing] [middle] False sharing là gì? Phát hiện và sửa thế nào?
@short
Là khi hai thread ghi hai biến khác nhau nhưng nằm chung một cache line. Muốn ghi thì một nhân phải giành quyền trên cả line, nên line bị chuyển qua lại liên tục, dù không có dữ liệu nào thật sự dùng chung. Kết quả vẫn đúng, chỉ chậm. Em sửa bằng alignas(64), hoặc cho mỗi thread một biến cục bộ rồi cộng lại ở cuối.
@detail
Phát hiện bằng `perf c2c`. Dấu hiệu: thêm thread mà chạy chậm đi, dù không có khóa.

Hay gặp nhất: mảng `int count[NUM_THREADS]`.
@follow Hai thread chỉ đọc chung một line có bị không? :: Không. Mỗi nhân giữ một bản ở trạng thái dùng chung. Chỉ khi có người ghi mới phải hủy bản của người khác.
@trap Nói false sharing là data race hoặc làm sai kết quả.
@key
- khác biến, cùng line
- giành quyền ghi
- chậm, không sai
- alignas(64), biến cục bộ

### [cc-profile] [senior] Một vòng lặp chạy chậm bất thường. Bạn tìm nguyên nhân thế nào?
@short
Em đo trước bằng bản tối ưu: perf record để biết hàm nào nóng, rồi perf stat xem số lệnh mỗi chu kỳ, cache miss và branch miss. Số lệnh mỗi chu kỳ thấp cùng cache miss cao thì xem lại cách sắp dữ liệu, branch miss cao thì xem điều kiện. Cả hai đều ổn thì vấn đề ở thuật toán. Sửa một thứ mỗi lần rồi đo lại.
@detail
Microbenchmark dùng Google Benchmark, có `DoNotOptimize` để compiler không xóa phép tính. Cố định tần số CPU và gắn vào một nhân để số ổn định.
@follow Vì sao microbenchmark có thể lừa bạn? :: Vì dữ liệu nằm sẵn trong cache và nhánh đã học thuộc. Trong chương trình thật, code khác chiếm cache nên kết quả khác hẳn.
@trap Đoán nguyên nhân và sửa trước khi đo.
@key
- perf record, perf stat
- IPC, cache miss, branch miss
- sửa một thứ, đo lại
- cẩn thận microbenchmark

### [cc-layout] [senior] Bạn thiết kế dữ liệu thế nào cho một hệ thống xử lý hàng triệu object mỗi khung hình?
@short
Em bắt đầu từ cách truy cập: vòng lặp nóng cần trường nào. Tách các trường đó thành mảng riêng theo kiểu SoA, để phần ít dùng ở chỗ khác. Dùng chỉ số thay con trỏ để dữ liệu liền nhau và nhỏ hơn. Gom object cùng kiểu xử lý theo lô, thay vì gọi hàm ảo trên từng con trỏ. Rồi đo để xác nhận.
@detail
Đây là tư tưởng *data-oriented design*, và là cách các engine game làm ECS.

Lai giữa hai kiểu là AoSoA: khối 8 hoặc 16 phần tử, vừa hợp SIMD vừa gần nhau.
@follow Cái giá là gì? :: Code khó đọc và khó đổi hơn, thêm hay xóa phần tử phải đồng bộ nhiều mảng. Chỉ đáng làm ở phần đã đo là nóng.
@trap Áp SoA cho toàn bộ chương trình.
@key
- theo cách truy cập
- tách nóng, lạnh
- chỉ số thay con trỏ
- xử lý theo lô
- đo

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Cache line thường 64 byte; đọc 1 byte cũng nạp cả line.
2. L1 khoảng 1 ns, RAM khoảng 80–100 ns.
3. Duyệt theo hàng; mặc định dùng `vector`.
4. Đoán nhánh sai mất 15–20 chu kỳ.
5. False sharing: khác biến, cùng line, chậm nhưng không sai.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| cache | cát(s) (như "cash") | The data is already in the cache. |
| locality | lô-CA-li-ti | Vectors have good spatial locality. |
| branch misprediction | brentch mis-prơ-ĐÍC-shừn | A branch misprediction flushes the pipeline. |
| contiguous | cừn-TÍ-ghiu-ợt | The elements are contiguous in memory. |
| to profile | tơ PRÂU-fai-ồ | I would profile it before changing anything. |

**Đọc thêm:** [What Every Programmer Should Know About Memory](https://people.freebsd.org/~lstewart/articles/cpumemory.pdf) · [Agner Fog: optimization manuals](https://www.agner.org/optimize/) · [Core Guidelines: Performance](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-performance)
