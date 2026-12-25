# Cache, pipeline, branch prediction
@hook Hai đoạn code cùng Big-O có thể chênh nhau 10 lần, chỉ vì thứ tự đọc bộ nhớ. Đây là phần cho thấy bạn hiểu máy tính, không chỉ hiểu ngôn ngữ.

## 1. Định nghĩa và cách hoạt động

- **Cache**: bộ nhớ nhỏ và nhanh nằm trong CPU, giữ bản copy của dữ liệu vừa dùng.
- **Cache line**: đơn vị nạp, thường **64 byte**. Đọc 1 byte cũng kéo về cả 64 byte.
- **Locality**: chương trình hay dùng lại dữ liệu vừa dùng (thời gian) và dữ liệu nằm gần (không gian). Cache sống nhờ điều này.

```diagram cache-levels
1. CPU cần `a[0]`. Lần đầu, cả ba tầng đều không có, phải ra tận RAM.
2. RAM trả về cả cache line, chứa 16 số `int` liền nhau.
3. 15 lần đọc tiếp theo có ngay trong L1. CPU còn tự nạp trước các line sau (**prefetch**).
4. Duyệt theo cột: mỗi lần đọc nhảy sang một line khác, phần còn lại bị phí.
```

### Bên dưới: pipeline và đoán nhánh

CPU không làm xong lệnh này mới tới lệnh kia. Nó chia lệnh thành nhiều bước chạy gối nhau (**pipeline**), chạy vài lệnh mỗi chu kỳ và có thể **đổi thứ tự** những lệnh không phụ thuộc nhau.

Gặp `if`, CPU chưa biết đi nhánh nào nên **đoán** và chạy trước. Đoán đúng thì gần như miễn phí. Đoán sai thì bỏ hết việc đã làm, mất khoảng 15–20 chu kỳ. Dữ liệu ngẫu nhiên khó đoán, dữ liệu đã sắp xếp dễ đoán.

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
                sum += byRow ? a[i * n + j] : a[j * n + i];    // cùng số phép cộng
        auto us = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now() - start);
        std::cout << (byRow ? "row    " : "column ") << sum << "  " << us.count() << " us\n";
    };
    measure(true);
    measure(false);
}
```

Bấm Chạy để thấy: cùng tổng, cùng O(n²), nhưng duyệt theo cột chậm hơn nhiều lần. Con số đổi theo từng lần chạy.

### Sắp dữ liệu: AoS và SoA

- **AoS** (array of structs): mỗi phần tử là một struct đầy đủ.
- **SoA** (struct of arrays): mỗi trường là một mảng riêng.

```cpp run
#include <iostream>
#include <vector>

struct Particle {                  // AoS
    float x, y, z;
    char name[52];
};

struct Particles {                 // SoA
    std::vector<float> x, y, z;
};

int main() {
    const int line = 64;
    std::cout << sizeof(Particle) << "\n";
    std::cout << line / sizeof(Particle) << " x per line (AoS)\n";
    std::cout << line / sizeof(float) << " x per line (SoA)\n";
}
```
```output
64
1 x per line (AoS)
16 x per line (SoA)
```

Nếu vòng lặp chỉ cần `x`, SoA nạp ít hơn 16 lần, và compiler dễ dùng lệnh SIMD.

## 2. Cách dùng và lưu ý

- Mặc định chọn `std::vector`: dữ liệu liền nhau, prefetch hoạt động tốt.
- Duyệt mảng hai chiều theo hàng, vì C++ lưu theo hàng.
- Tách trường hay dùng (nóng) khỏi trường ít dùng (lạnh).
- Đo trước, sửa sau: `perf stat -e cache-misses,branch-misses ./app`.

### Lỗi 1: chỉ nhìn Big-O

Xóa ở giữa `std::list` là O(1), nhưng **tìm** tới chỗ đó phải nhảy qua từng node, mỗi node có thể là một cache miss. Với vài nghìn phần tử nhỏ, `vector` thường vẫn thắng.

### Lỗi 2: đo ở bản không tối ưu

Đo ở `-O0` là đo chất lượng code của bản debug. Luôn đo với `-O2`, chạy nhiều lần, và dùng kết quả để compiler không xóa mất vòng lặp.

### Lỗi 3: false sharing

Hai thread ghi hai biến **khác nhau** nhưng nằm trong **cùng một** cache line. Line bị giành qua lại giữa hai nhân, chạy còn chậm hơn một thread. Tách ra bằng `alignas(64)`.

### Lỗi 4: tối ưu nhánh khi chưa cần

Viết code khó đọc để tránh `if`, trong khi CPU đã đoán đúng 99%. Chỉ làm khi `branch-misses` cho thấy có vấn đề.

## 3. So sánh

| | L1 | L2 | L3 | RAM |
|---|---|---|---|---|
| Cỡ thường gặp | 32–48 KB | 0,5–2 MB | 8–100 MB | GB |
| Độ trễ | 4–5 chu kỳ | 12–16 | 40–70 | 200 trở lên |
| Của ai | mỗi nhân | mỗi nhân | dùng chung | dùng chung |

| | AoS | SoA |
|---|---|---|
| Dùng một trường của nhiều phần tử | phí cache | rất tốt |
| Dùng mọi trường của một phần tử | rất tốt | nhiều lần nạp |
| Viết code | tự nhiên | dài hơn |
| SIMD | khó | dễ |

| | Cache miss | TLB miss | Page fault |
|---|---|---|---|
| Thiếu cái gì | dữ liệu | bản dịch địa chỉ | trang trong RAM |
| Ai xử lý | phần cứng | thường là phần cứng | hệ điều hành |
| Giá | tới ~100 ns | vài chục chu kỳ | ~1 µs tới vài ms |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
