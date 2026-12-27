# Virtual memory, page table, TLB
@hook Địa chỉ bạn in ra bằng `&x` không phải địa chỉ trong RAM. Hiểu điều này là hiểu được segfault từ đâu ra, vì sao malloc 1 GB trên máy còn 500 MB vẫn thành công, và vì sao fork nhanh.

## Tổng quan

Mở hai chương trình cùng lúc. Cả hai đều ghi vào địa chỉ `0x5000`. Vậy mà không ai làm hỏng dữ liệu của ai. Làm sao được, khi máy chỉ có một thanh RAM?

Hãy nghĩ tới hai khách sạn. Cả hai đều có "phòng 101", nhưng đó là hai căn phòng khác nhau. Con số 101 chỉ có nghĩa **bên trong** từng khách sạn. Muốn biết phòng đó nằm ở đâu ngoài đời, phải hỏi lễ tân của đúng khách sạn đó.

Mỗi chương trình là một khách sạn. Địa chỉ nó dùng là số phòng, còn **CPU và hệ điều hành** đóng vai lễ tân, tra ra chỗ thật trong RAM ở mỗi lần đọc ghi.

```map
Địa chỉ ảo :: Mỗi process có bộ số phòng riêng.
Page table và TLB :: Cuốn sổ tra số phòng, và tờ ghi nhớ cho nhanh.
Page fault :: Tra sổ không thấy thì gọi hệ điều hành.
Cấp phát lười :: Xin bộ nhớ chỉ là đặt chỗ, dùng tới mới có RAM.
Copy-on-write :: Dùng chung cho tới khi có người ghi.
mmap :: Đọc ghi file như đọc ghi mảng.
```

## 1. Địa chỉ ảo

### Là gì

**Virtual memory** (bộ nhớ ảo) là cơ chế cho mỗi **process** (tiến trình, tức một chương trình đang chạy) một dãy địa chỉ của riêng nó. Địa chỉ đó gọi là **địa chỉ ảo**. Mọi địa chỉ bạn thấy trong C++, từ `&x` cho tới giá trị `new` trả về, đều là địa chỉ ảo.

Phần cứng tên là **MMU** (memory management unit), nằm trong CPU, đổi địa chỉ ảo thành **địa chỉ vật lý**, tức vị trí thật trong RAM. Việc này xảy ra ở **mỗi** lần đọc ghi, và chương trình không hề hay biết.

### Cách dùng

Đây là cách thấy tận mắt. `fork()` tách chương trình thành hai process giống hệt nhau, gọi là cha và con. Cả hai giữ **cùng một** con trỏ `p`:

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    int x = 1;
    int* p = &x;                        // lấy địa chỉ trước khi tách
    pid_t pid = fork();                 // từ đây hai process cùng chạy tiếp
    if (pid == 0) {                     // con nhận 0
        *p = 2;
        std::cout << "child  sees " << *p << std::endl;
        _exit(0);
    }
    waitpid(pid, nullptr, 0);           // cha chờ con xong
    std::cout << "parent sees " << *p << std::endl;
}
```
```output
child  sees 2
parent sees 1
```

Cùng con trỏ `p`, cùng một con số địa chỉ, nhưng con thấy 2 còn cha vẫn thấy 1. Vì cùng một địa chỉ ảo đang chỉ tới **hai chỗ khác nhau** trong RAM.

### Bên dưới

Thêm một bước dịch cho mỗi lần đọc ghi nghe có vẻ phí. Đổi lại ta được bốn thứ:

- **Cô lập**: một process không có cách nào viết ra địa chỉ trỏ vào bộ nhớ của process khác.
- **Quyền**: từng vùng có quyền riêng (đọc, ghi, chạy). Nhờ vậy vùng chứa code không bị ghi đè.
- **Dùng chung**: một trăm chương trình cùng dùng thư viện C, nhưng RAM chỉ cần một bản.
- **Lớn hơn RAM**: khi thiếu RAM, hệ điều hành cất phần ít dùng ra đĩa. Việc này gọi là **swap**.

Trên x86-64, địa chỉ ảo dài 48 bit, tức 256 TB. Nửa trên dành cho kernel, nửa dưới, 128 TB, là của process. Không máy nào có chừng đó RAM, và cũng không cần: đó chỉ là số phòng, chưa phải phòng thật.

### Khi nào dùng

Trên máy tính và điện thoại, nó luôn hoạt động và chương trình thường không tắt được. Vi điều khiển nhỏ thì không có MMU, nên ở đó địa chỉ bạn dùng là địa chỉ RAM thật.

Bạn cần hiểu nó khi gặp segfault, khi đọc số RAM trong Task Manager hay `top`, và khi tối ưu chương trình dùng nhiều GB dữ liệu.

### Lỗi hay gặp

**Nói virtual memory chính là swap.** Swap chỉ là một việc mà virtual memory **cho phép làm**. Tắt hẳn swap thì mọi chương trình vẫn chạy bằng địa chỉ ảo.

**Gửi con trỏ cho process khác.** Con số đó vô nghĩa ở bên kia, giống như bảo người ở khách sạn khác "tới phòng 101 gặp tôi". Khi dùng chung một vùng nhớ, hãy gửi **khoảng cách tính từ đầu vùng**.

## 2. Page table và TLB

### Là gì

Không thể ghi sổ cho từng byte một, sổ sẽ to hơn cả RAM. Nên bộ nhớ được chia thành từng khối:

- **Page** (trang): một khối địa chỉ ảo, thường **4 KB**.
- **Frame** (khung): một khối RAM cùng cỡ.
- **Page table** (bảng trang): cuốn sổ ghi *trang ảo nào nằm ở khung nào*. Mỗi process một cuốn, do hệ điều hành ghi và nằm trong RAM.
- **TLB** (translation lookaside buffer): cache nhỏ trong CPU, nhớ sẵn vài bản dịch vừa dùng, để khỏi phải mở sổ mỗi lần.

```diagram address-translation
1. Địa chỉ ảo tách làm hai: **số trang** và **vị trí** trong trang. Chỉ số trang phải dịch, vị trí giữ nguyên.
2. **TLB hit**: bản dịch có sẵn trong CPU. Đây là trường hợp thường gặp nhất.
3. **TLB miss**: phần cứng đọc page table trong RAM, rồi lưu kết quả vào TLB cho lần sau.
4. **Page fault**: trong bảng cũng không có. CPU gọi hệ điều hành vào xử lý.
```

### Cách dùng

Một trang có 4096 byte. Chia địa chỉ cho 4096: thương là số trang, số dư là vị trí trong trang:

```cpp run
#include <cstdint>
#include <iostream>
#include <unistd.h>

int main() {
    std::cout << "page size " << sysconf(_SC_PAGESIZE) << "\n";
    alignas(4096) static char block[3 * 4096];         // đúng ba trang
    auto pageOf = [](const char* p) { return reinterpret_cast<std::uintptr_t>(p) / 4096; };
    for (int i : {0, 4095, 4096, 10000})
        std::cout << "byte " << i << ": page +" << pageOf(block + i) - pageOf(block)
                  << ", offset " << i % 4096 << "\n";
}
```
```output
page size 4096
byte 0: page +0, offset 0
byte 4095: page +0, offset 4095
byte 4096: page +1, offset 0
byte 10000: page +2, offset 1808
```

Byte 4095 và byte 4096 đứng cạnh nhau trong mảng, nhưng thuộc **hai trang khác nhau**. Trong RAM, hai trang đó có thể nằm cách nhau rất xa.

Vì 4096 là 2¹², phần cứng không cần chia. Nó chỉ cắt 12 bit cuối ra làm vị trí, phần còn lại là số trang.

### Bên dưới

**Vì sao bảng phải có nhiều tầng?** Đây là câu hỏi hay gặp ở mức senior, và interviewer chờ bạn tính ra con số. Địa chỉ 48 bit, bỏ 12 bit vị trí, còn 36 bit số trang. Một bảng phẳng cần 2³⁶ mục, mỗi mục 8 byte, tức **512 GB cho mỗi process**. Không thể được.

```diagram page-tree
1. Một bảng phẳng phải có chỗ cho mọi trang, kể cả những trang không bao giờ dùng.
2. Thay vào đó là một **cái cây bốn tầng**. Mỗi tầng dùng 9 bit để chọn một trong 512 mục, mục đó chỉ tới bảng của tầng sau. Nhánh nào không dùng thì không cần tạo.
```

Bốn tầng, mỗi tầng 9 bit, cộng 12 bit vị trí: 4 × 9 + 12 = 48. Mỗi bảng có 512 mục × 8 byte = 4 KB, vừa đúng một trang. Con số khớp đẹp như vậy là có chủ ý.

Cái giá: mỗi lần TLB miss phải đọc RAM tới **bốn lần** chỉ để dịch địa chỉ. Vì vậy TLB rất quan trọng.

**TLB phủ được bao nhiêu?** Tầng đầu của TLB có khoảng 64 tới 100 mục. Với trang 4 KB, nó phủ chừng 256 tới 400 KB. Chương trình đọc rải rác trên nhiều GB sẽ miss liên tục.

**Khi đổi sang process khác**, bản dịch cũ không còn đúng. CPU đời cũ phải xóa sạch TLB. CPU mới gắn nhãn process vào từng mục (PCID trên x86, ASID trên ARM) nên giữ lại được. Hai thread trong cùng một process dùng chung page table, nên đổi qua lại không ảnh hưởng gì.

### Khi nào dùng

Khi `perf stat -e dTLB-load-misses` cho thấy TLB miss nhiều, hãy nghĩ tới **huge page**: trang 2 MB thay vì 4 KB. Mỗi mục TLB phủ rộng gấp 512 lần. Cơ sở dữ liệu lớn, máy ảo và tính toán khoa học hay dùng.

```cpp
madvise(p, bytes, MADV_HUGEPAGE);    // xin kernel dùng trang 2 MB cho vùng này
```

Máy ảo có lợi nhất. Ở đó phải dịch hai lần (từ máy ảo ra máy thật), và một TLB miss có thể tốn tới 24 lần đọc bộ nhớ.

### Lỗi hay gặp

**Nhầm TLB miss với page fault.** TLB miss: trang vẫn ở trong RAM, chỉ là CPU chưa nhớ bản dịch. Phần cứng tự tra, mất vài chục chu kỳ. Page fault: chính cuốn sổ cũng không có bản dịch, phải nhờ hệ điều hành, đắt hơn từ hàng chục tới hàng trăm nghìn lần.

**Nói TLB miss phải đọc đĩa.** Không. Page table nằm trong RAM, và một phần của nó còn nằm sẵn trong cache.

## 3. Page fault

### Là gì

**Page fault** xảy ra khi CPU truy cập một trang mà page table **chưa có bản dịch hợp lệ**, hoặc có nhưng sai quyền. CPU dừng lệnh đó lại và gọi hệ điều hành.

Cái tên nghe như lỗi, nhưng phần lớn page fault là chuyện **bình thường**. Hệ điều hành xem địa chỉ đó thuộc trường hợp nào:

| Loại | Nguyên nhân | Hệ điều hành làm gì | Mất bao lâu |
|---|---|---|---|
| **Minor** | trang hợp lệ, chỉ là chưa gắn khung RAM | gắn khung rồi cho chạy tiếp | khoảng 0,1–1 µs |
| **Major** | dữ liệu đang nằm trên đĩa | đọc từ đĩa vào rồi cho chạy tiếp | vài chục µs tới vài ms |
| **Không hợp lệ** | địa chỉ không được cấp, hoặc sai quyền | gửi tín hiệu `SIGSEGV` | chương trình chết |

Dòng cuối chính là **segmentation fault**. Vậy mọi segfault đều bắt đầu từ một page fault, nhưng rất ít page fault trở thành segfault.

### Cách dùng

Xem một segfault do **sai quyền**. Trang chứa chuỗi hằng có tồn tại, đọc thì được, nhưng không cho ghi:

```cpp bad run asan expect=SEGV
#include <iostream>

int main() {
    const char* text = "hello";                // nằm ở trang chỉ đọc
    std::cout << text << std::endl;            // đọc: được
    const_cast<char*>(text)[0] = 'H';          // ghi: không có quyền
    std::cout << text << std::endl;
}
```

Chương trình in `hello` rồi chết ở dòng ghi. Báo cáo có chữ `SEGV` và `WRITE memory access`: nó nói đúng rằng đây là một lần **ghi** bị từ chối.

Muốn đếm page fault của một chương trình trên Linux:

```text
/usr/bin/time -v ./app      // xem Minor và Major page faults
```

### Bên dưới

Khi page fault xảy ra, máy làm lần lượt:

1. CPU dừng ở lệnh đang chạy dở và chuyển sang chế độ kernel.
2. Hệ điều hành xem danh sách các vùng process đã xin. Địa chỉ có nằm trong đó không? Có đúng quyền không?
3. Nếu hợp lệ: tìm một khung trống, đọc đĩa nếu cần, ghi vào page table.
4. **Chạy lại đúng lệnh đó** từ đầu. Lần này có bản dịch nên thành công.

Chương trình không hề biết mình vừa bị dừng.

**Vì sao con trỏ null làm chương trình chết ngay?** Vì hệ điều hành cố tình không bao giờ cấp trang số 0. Đọc `*p` với `p` bằng null là chạm vào trang đó. **Vì sao đệ quy vô hạn cũng ra segfault?** Vì dưới đáy stack có một trang trống dùng để canh (*guard page*). Stack tràn thì đụng vào nó.

**Vì sao mở chương trình lần đầu chậm hơn lần sau?** Lần đầu, code và thư viện phải đọc từ đĩa: major fault. Lần sau chúng vẫn còn trong **page cache** (phần RAM hệ điều hành dùng để giữ lại nội dung file), nên chỉ là minor fault.

### Lỗi hay gặp

**Coi page fault là segfault.** Một chương trình nhỏ lúc khởi động đã có hàng trăm page fault mà không sao cả.

**Tin rằng truy cập sai luôn gây segfault.** Quyền được tính theo **cả trang 4 KB**. Đọc quá cuối mảng vài byte thì thường vẫn nằm trong một trang hợp lệ, nên CPU không thấy gì sai. Chương trình chạy tiếp với dữ liệu hỏng, và chết ở một chỗ khác hẳn. Dùng con trỏ đã `free` cũng vậy: allocator thường giữ lại trang đó nên quyền vẫn còn. Đây là lý do cần [AddressSanitizer](#/vi/l/memory-bugs).

## 4. Cấp phát lười

### Là gì

Khi bạn xin bộ nhớ, hệ điều hành **chỉ ghi vào sổ** rằng dải địa chỉ đó là của bạn. Chưa có khung RAM nào được gắn. RAM chỉ được gắn khi bạn **chạm lần đầu** vào từng trang.

Giống như đặt bàn cho 100 khách. Nhà hàng ghi tên vào sổ, nhưng chỉ dọn ghế khi khách thực sự tới.

```diagram lazy-pages
1. Xin 4 trang: có 4 số trang, nhưng RAM vẫn trống nguyên.
2. Chạm vào trang 0 lần đầu: page fault, hệ điều hành gắn một khung.
3. Chạm vào trang 2: thêm một page fault, thêm một khung.
4. Trang 1 và 3 không ai đụng tới nên không tốn RAM.
```

### Cách dùng

Ta đếm page fault trước và sau khi chạm vào bộ nhớ. `mmap` là hàm xin bộ nhớ thẳng từ hệ điều hành, và `malloc` cỡ lớn cũng gọi nó:

```cpp run
#include <iostream>
#include <sys/mman.h>
#include <sys/resource.h>

long faults() {                            // số minor fault từ đầu tới giờ
    rusage u{};
    getrusage(RUSAGE_SELF, &u);
    return u.ru_minflt;
}

int main() {
    const std::size_t page = 4096, pages = 1000;
    long start = faults();
    void* m = mmap(nullptr, page * pages, PROT_READ | PROT_WRITE,
                   MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (m == MAP_FAILED) return 1;
    madvise(m, page * pages, MADV_NOHUGEPAGE);   // giữ trang 4 KB cho dễ đếm
    char* p = static_cast<char*>(m);
    long afterAsking = faults();

    // chạm mỗi trang một byte
    for (std::size_t i = 0; i < pages; ++i) p[i * page] = 1;
    long afterTouching = faults();

    std::cout << std::boolalpha;
    std::cout << "asking for 1000 pages: under 10 faults? " << (afterAsking - start < 10) << "\n";
    std::cout << "touching 1000 pages: at least 1000 faults? "
              << (afterTouching - afterAsking >= 1000) << "\n";
    munmap(m, page * pages);
}
```
```output
asking for 1000 pages: under 10 faults? true
touching 1000 pages: at least 1000 faults? true
```

Xin 4 MB gần như không tốn gì. Chỉ khi chạm vào, mỗi trang mới tốn đúng một page fault và một khung RAM.

### Bên dưới

**Overcommit** (hứa quá). Vì nhiều chương trình xin nhiều mà dùng ít, Linux cho phép hứa **nhiều hơn** số RAM thật. Nếu sau đó ai cũng đòi dùng thật, máy hết RAM giữa chừng. Lúc đó **OOM killer** (out of memory killer) của kernel chọn một process và kết thúc nó.

**Trang mới luôn toàn số 0.** Hệ điều hành xóa sạch trước khi đưa, để bạn không đọc được dữ liệu cũ của process khác. Nhờ vậy `calloc` cỡ lớn gần như miễn phí: trang vốn đã là 0. Còn `std::vector<char>(1 << 30)` tự ghi số 0 vào từng phần tử, nên nó chạm mọi trang và tốn thật 1 GB.

**Đọc đúng các con số bộ nhớ:**

| Chỉ số (Linux) | Nghĩa | Nên nhìn khi |
|---|---|---|
| VIRT, VSZ | tổng địa chỉ đã xin | gần như không bao giờ đáng lo |
| RES, RSS | RAM đang chiếm, **tính cả** thư viện dùng chung | muốn biết đại khái |
| PSS | như RES, nhưng phần dùng chung được chia đều | cộng nhiều process lại với nhau |

### Khi nào dùng

Bạn được hưởng sẵn mà không phải làm gì. Có hai lúc cần nghĩ tới:

- **Xin dư một dải địa chỉ lớn rồi dùng dần** là cách làm hợp lệ và rẻ. Nhiều allocator và garbage collector làm vậy.
- **Ứng dụng thời gian thực** (âm thanh, điều khiển máy) không chịu được page fault giữa chừng. Hãy chạm trước mọi trang lúc khởi động, dùng cờ `MAP_POPULATE`, hoặc khóa trang vào RAM bằng `mlock`.

### Lỗi hay gặp

**Nghĩ `malloc` thành công là đủ RAM.** Kiểm tra `nullptr` hay bắt `bad_alloc` đều không cứu được: lúc xin thì thành công, lúc **dùng** mới thiếu, và OOM killer không báo trước. Dấu hiệu là process biến mất không lời giải thích. Xem bằng lệnh `dmesg`.

**Hoảng vì VIRT rất lớn.** VIRT 20 GB mà RES 50 MB thì chương trình chỉ dùng 50 MB.

**Lo vì `free` xong mà RES không giảm.** Allocator thường giữ trang lại để lần sau cấp cho nhanh. Đó chưa phải leak. Xem [heap](#/vi/l/heap-new-malloc).

## 5. Copy-on-write

### Là gì

**Copy-on-write** (viết tắt COW, "ghi mới copy"): hai bên **dùng chung** một bản cho tới khi có người muốn sửa. Lúc đó mới copy, và chỉ copy đúng phần bị sửa.

Giống hai người dùng chung một tập tài liệu. Ai cũng đọc được bản đó. Khi một người muốn gạch xóa lên trang 5 thì mới đem riêng trang 5 đi photo.

```diagram cow
1. Process cha đang dùng ba khung RAM.
2. `fork()` tạo process con. Con chỉ nhận một **bản sao của page table**, trỏ vào đúng ba khung đó. Tất cả bị đánh dấu chỉ đọc.
3. Con ghi vào trang 1. Trang đang là chỉ đọc nên có page fault. Hệ điều hành biết đây là COW, và copy riêng khung B.
4. Con dùng bản copy. Hai trang kia vẫn dùng chung.
```

### Cách dùng

Đếm page fault trong process con để thấy: **đọc** thì không copy gì, **ghi** bao nhiêu trang thì copy bấy nhiêu:

```cpp run
#include <iostream>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/wait.h>
#include <unistd.h>

long faults() {
    rusage u{};
    getrusage(RUSAGE_SELF, &u);
    return u.ru_minflt;
}

int main() {
    const std::size_t page = 4096, pages = 1000;
    void* m = mmap(nullptr, page * pages, PROT_READ | PROT_WRITE,
                   MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (m == MAP_FAILED) return 1;
    madvise(m, page * pages, MADV_NOHUGEPAGE);
    char* p = static_cast<char*>(m);
    // cha dùng thật 1000 khung
    for (std::size_t i = 0; i < pages; ++i) p[i * page] = 1;

    pid_t pid = fork();
    if (pid == 0) {
        long t0 = faults(), sum = 0;
        for (std::size_t i = 0; i < pages; ++i) sum += p[i * page];   // chỉ đọc
        long t1 = faults();
        for (std::size_t i = 0; i < 100; ++i) p[i * page] = 2;  // ghi 100 trang
        long t2 = faults();
        std::cout << std::boolalpha << "read " << sum << " pages, under 10 faults? " << (t1 - t0 < 10)
                  << "\nwrote 100 pages, 100 to 200 faults? " << (t2 - t1 >= 100 && t2 - t1 < 200) << std::endl;
        _exit(0);
    }
    waitpid(pid, nullptr, 0);
    std::cout << "parent still has " << int(p[0]) << std::endl;
}
```
```output
read 1000 pages, under 10 faults? true
wrote 100 pages, 100 to 200 faults? true
parent still has 1
```

Nếu `fork` copy hết RAM thì mỗi trang đều đã có bản riêng, và ghi sẽ không gây fault nào nữa. Việc ghi 100 trang gây hơn 100 page fault chứng tỏ chúng được copy **đúng lúc ghi**.

### Bên dưới

Vì `fork` chỉ copy page table, một process nhiều GB vẫn tách ra rất nhanh. Phần lớn trường hợp, con gọi `exec` ngay sau đó để chạy chương trình khác và bỏ hết bộ nhớ cũ, nên copy trước là phí công.

Vẫn có giá: page table của process hàng chục GB cũng mất vài ms tới vài chục ms để copy. Và mỗi trang bị ghi sau đó tốn một page fault cộng một lần chép 4 KB.

### Khi nào dùng

- `fork` rồi `exec`: cách shell chạy mọi lệnh của bạn.
- **Chụp nhanh dữ liệu**: Redis gọi `fork`, để con ghi toàn bộ dữ liệu ra đĩa trong khi cha vẫn phục vụ. Con thấy dữ liệu đứng yên ở đúng thời điểm `fork`. Nếu lúc đó cha bị ghi nhiều thì RAM có thể tăng gần gấp đôi.

### Lỗi hay gặp

**Nói `fork` copy toàn bộ RAM.** Chỉ copy page table.

**Tưởng cha và con dùng chung biến.** Chỉ dùng chung khi **đọc**. Ghi xong là mỗi bên một bản, như ví dụ ở phần 1. Muốn dùng chung thật sự phải xin vùng nhớ chung, xem [IPC](#/vi/l/process-thread-ipc).

**Tin rằng `std::string` ngày nay dùng copy-on-write.** Ý tưởng giống nhau, và thư viện GCC đời cũ từng làm vậy. Từ C++11, các yêu cầu về tham chiếu và đa luồng khiến cách đó gần như bị cấm.

## 6. mmap

### Là gì

**`mmap`** gắn một file (hoặc một vùng nhớ trống) vào dãy địa chỉ của process. Sau đó, đọc ghi file cũng giống như đọc ghi một mảng, không cần gọi `read` hay `write`.

Trang nào được chạm tới thì hệ điều hành mới đọc trang đó của file vào. Vẫn là page fault, vẫn là lười.

### Cách dùng

```cpp run
#include <cstdio>
#include <iostream>
#include <string_view>
#include <sys/mman.h>

int main() {
    std::FILE* f = std::tmpfile();             // file tạm, tự xóa khi đóng
    if (!f) return 1;
    std::fputs("hello from a file", f);
    std::fflush(f);                            // đẩy 17 byte sang hệ điều hành

    void* m = mmap(nullptr, 17, PROT_READ | PROT_WRITE, MAP_SHARED, fileno(f), 0);
    if (m == MAP_FAILED) return 1;
    char* p = static_cast<char*>(m);
    std::cout << std::string_view(p, 17) << "\n";    // đọc file như đọc mảng
    p[0] = 'H';  // ghi vào mảng là ghi vào file
    munmap(m, 17);

    std::rewind(f);
    char buf[17];
    std::size_t n = std::fread(buf, 1, sizeof buf, f);
    std::cout << std::string_view(buf, n) << "\n";   // đọc lại theo cách thường
    std::fclose(f);
}
```
```output
hello from a file
Hello from a file
```

`MAP_SHARED` nghĩa là thay đổi đi vào file và process khác cũng thấy. Nếu dùng `MAP_PRIVATE`, thay đổi chỉ mình bạn thấy, và đó lại là copy-on-write.

### Bên dưới

Với `read()`, dữ liệu đi hai chặng: từ đĩa vào **page cache** của kernel, rồi **copy** sang buffer của bạn. Với `mmap`, page table của bạn trỏ **thẳng** vào page cache. Bớt được một lần copy, và nhiều process mở cùng một file thì dùng chung một bản trong RAM.

Chính hệ điều hành cũng nạp chương trình và thư viện bằng cách này. Vì vậy một chương trình 200 MB mở lên được ngay: phần nào chạy tới thì mới được đọc vào.

### Khi nào dùng

| | `read()` | `mmap` |
|---|---|---|
| Copy dữ liệu | kernel → buffer của bạn | không |
| Khi đọc đĩa bị lỗi | trả về mã lỗi | tín hiệu `SIGBUS` |
| Đọc tuần tự một lần | tốt | ngang hoặc kém hơn |
| Truy cập ngẫu nhiên trong file lớn | nhiều lời gọi hệ thống | tốt |
| Nhiều process cùng đọc một file | mỗi bên một bản copy | dùng chung |

Có thể báo cho kernel biết bạn sẽ đọc kiểu gì bằng `madvise`: `MADV_SEQUENTIAL` để nó nạp trước nhiều hơn, `MADV_RANDOM` để nó thôi nạp trước, `MADV_WILLNEED` để nạp ngay.

### Lỗi hay gặp

**Nói `mmap` luôn nhanh hơn.** Mỗi trang chạm lần đầu là một page fault. Đọc hết file một lượt từ đầu tới cuối thì `read` với buffer lớn thường không thua.

**File bị cắt ngắn khi đang dùng.** Process khác thu nhỏ file, bạn đọc vào phần đã mất và nhận `SIGBUS`. Không có mã lỗi nào để kiểm tra, chương trình chết.

**Tưởng ghi xong là đã xuống đĩa.** Dữ liệu còn nằm trong page cache. Gọi `msync` thì mới chắc. Vì khó kiểm soát lúc nào ghi và ghi theo thứ tự nào, nhiều cơ sở dữ liệu tự quản lý buffer thay vì dùng `mmap`.

## 7. Kết hợp và so sánh

**Bốn mức giá của một lần đọc bộ nhớ.** Từ rẻ tới đắt:

| | TLB hit | TLB miss | Minor fault | Major fault |
|---|---|---|---|---|
| Ai xử lý | phần cứng | phần cứng (x86, ARM) | hệ điều hành | hệ điều hành và đĩa |
| Trang ở trong RAM? | có | có | có thể có, nhưng chưa ghi vào bảng | chưa |
| Giá dịch địa chỉ | 0–1 chu kỳ | 20–100 chu kỳ | khoảng 1 µs | tới vài ms |

**Theo dõi một dòng code từ đầu tới cuối.** Bạn viết `char* p = (char*)malloc(1 << 30); p[0] = 1;`. Chuyện gì xảy ra?

1. `malloc` thấy cỡ quá lớn nên gọi `mmap`. Hệ điều hành ghi sổ 1 GB địa chỉ. Chưa tốn RAM.
2. `p[0] = 1`: CPU tách địa chỉ thành số trang và vị trí, rồi hỏi TLB. Không có.
3. Phần cứng đi qua bốn tầng page table. Cũng không có: **page fault**.
4. Hệ điều hành thấy địa chỉ hợp lệ, lấy một khung trống, xóa về 0, ghi vào bảng.
5. Lệnh ghi chạy lại. Lần này có bản dịch, số 1 được ghi, và TLB nhớ lại trang này.
6. `p[1]`, `p[2]`... tới `p[4095]` đều trúng TLB và gần như miễn phí. Một GB đã xin nhưng mới tốn 4 KB.

Kể trôi chảy được sáu bước này là bạn đã trả lời được phần lớn câu hỏi của chủ đề.

**Paging và segmentation.** Trước khi có trang, bộ nhớ được chia thành các đoạn (*segment*) dài ngắn khác nhau. Cái tên "segmentation fault" còn lại từ thời đó:

| | Paging | Segmentation |
|---|---|---|
| Kích thước khối | cố định, 4 KB | thay đổi theo từng đoạn |
| Bộ nhớ bị phí ở đâu | phần thừa của trang cuối (phân mảnh trong) | khe hở giữa các đoạn (phân mảnh ngoài) |
| Ngày nay | dùng ở mọi nơi | gần như bỏ trên x86-64 |

**Từ triệu chứng tìm ra nguyên nhân:**

| Bạn thấy | Nghĩ tới |
|---|---|
| segfault ở địa chỉ gần 0 | con trỏ null, hoặc truy cập thành viên qua con trỏ null |
| segfault sau khi gọi hàm rất sâu | tràn stack, chạm trang canh |
| process biến mất, `dmesg` có chữ "Out of memory" | OOM killer |
| lần chạy đầu chậm, lần sau nhanh | major fault, sau đó file đã nằm trong page cache |
| máy chậm hẳn, đĩa chạy liên tục | thiếu RAM, đang swap |
| nhiều `dTLB-load-misses` | dữ liệu quá rải rác, cân nhắc huge page |

## 8. Câu hỏi phỏng vấn

### [vm-what] [fresher] Virtual memory là gì? Vì sao cần nó?
@short
Là cơ chế cho mỗi tiến trình một không gian địa chỉ riêng, phần cứng dịch sang địa chỉ RAM thật. Nhờ đó các tiến trình không đọc được bộ nhớ của nhau, mỗi chương trình không cần quan tâm RAM còn chỗ nào trống, thư viện dùng chung được, và có thể dùng nhiều hơn RAM nhờ swap.
@detail
Hai tiến trình cùng in ra một địa chỉ giống nhau vẫn là hai ô nhớ khác nhau.
@follow Swap là gì? :: Khi thiếu RAM, hệ điều hành ghi trang ít dùng ra đĩa để lấy chỗ. Cần lại thì đọc vào, gây major page fault. Swap nhiều làm máy rất chậm.
@trap Nói virtual memory chính là swap.
@key
- không gian địa chỉ riêng
- cô lập, bảo vệ
- dịch bằng phần cứng
- lớn hơn RAM

### [vm-segfault] [fresher] Segmentation fault xảy ra khi nào?
@short
Khi chương trình truy cập một địa chỉ không được cấp, hoặc sai quyền, ví dụ ghi vào vùng chỉ đọc. MMU báo lỗi, hệ điều hành thấy không hợp lệ nên gửi SIGSEGV. Nguyên nhân hay gặp là con trỏ null, con trỏ đã giải phóng, tràn stack, ghi vào chuỗi hằng.
@detail
Trang số 0 cố tình không được cấp, nên dùng con trỏ null thường lỗi ngay.
@follow Vì sao dùng con trỏ đã free không phải lúc nào cũng segfault? :: Vì allocator thường giữ lại trang đó, quyền vẫn còn. Lỗi vẫn có, chỉ là không ai báo.
@trap Nói mọi truy cập ngoài mảng đều segfault.
@key
- địa chỉ không hợp lệ, sai quyền
- MMU, SIGSEGV
- null, dangling, tràn stack

### [vm-pagefault] [junior] Page fault là gì? Có phải luôn là lỗi không?
@short
Là khi CPU truy cập một trang chưa có bản dịch hợp lệ, nên chuyển cho hệ điều hành xử lý. Thường không phải lỗi. Minor fault chỉ cần gắn một khung RAM, xảy ra khi chạm bộ nhớ mới xin lần đầu. Major fault phải đọc từ đĩa. Chỉ khi địa chỉ không hợp lệ mới thành segmentation fault.
@detail
Xem số lượng: `/usr/bin/time -v ./app` in cả hai loại.
@follow Vì sao lần chạy đầu của chương trình chậm hơn lần sau? :: Vì code và thư viện phải đọc từ đĩa, là major fault. Lần sau chúng còn trong page cache nên chỉ là minor fault.
@trap Coi page fault là segfault.
@key
- không phải lúc nào cũng là lỗi
- minor, major
- không hợp lệ thì SIGSEGV

### [vm-malloc] [junior] malloc 1 GB có tốn ngay 1 GB RAM không?
@short
Không. Hệ điều hành chỉ ghi nhận dải địa chỉ. Từng trang 4 KB được gắn RAM khi chạm vào lần đầu, qua page fault. Vì vậy cấp phát thành công chưa chắc đủ RAM: Linux cho hứa quá, và nếu thiếu lúc dùng thì OOM killer có thể kết thúc tiến trình.
@detail
`calloc` cỡ lớn cũng gần như miễn phí, vì trang mới từ hệ điều hành luôn là 0. Còn `std::vector<char>(1 << 30)` thì ghi 0 vào mọi trang nên tốn thật.
@follow Làm sao buộc có RAM ngay? :: Ghi vào từng trang, dùng MAP_POPULATE, hoặc mlock. Hệ thống thời gian thực làm việc này lúc khởi động.
@trap Nói kiểm tra null sau malloc là chắc chắn đủ bộ nhớ.
@key
- chỉ dải địa chỉ
- gắn RAM khi chạm
- overcommit, OOM killer

### [vm-tlb] [middle] TLB là gì? TLB miss khác page fault thế nào?
@short
TLB là cache trong CPU giữ các bản dịch từ trang ảo sang khung vật lý. Không có nó thì mỗi lần đọc phải tra bảng nhiều tầng trong RAM. TLB miss là bản dịch không có trong cache này, phần cứng tự tra page table, mất vài chục chu kỳ. Page fault là chính page table cũng không có bản dịch hợp lệ, phải nhờ hệ điều hành.
@detail
TLB L1 thường có khoảng 64–100 mục, tức phủ vài trăm KB với trang 4 KB. Truy cập rải rác trên nhiều GB sẽ miss liên tục.

Huge page 2 MB: mỗi mục phủ rộng hơn 512 lần.
@follow Đổi tiến trình có phải xóa TLB không? :: Trước đây phải xóa. CPU mới gắn nhãn tiến trình cho từng mục (PCID, ASID) nên giữ lại được. Đổi giữa các thread cùng tiến trình thì không cần.
@trap Nói TLB miss phải đọc từ đĩa.
@key
- cache của bản dịch
- phần cứng tra bảng
- page fault do OS
- huge page

### [vm-cow] [middle] Copy-on-write hoạt động thế nào? Vì sao fork nhanh?
@short
Khi fork, hệ điều hành chỉ copy page table, còn các khung RAM dùng chung và đánh dấu chỉ đọc. Bên nào ghi trước sẽ gây page fault, và lúc đó mới copy riêng trang ấy. Vì vậy fork của tiến trình nhiều GB vẫn nhanh, nhất là khi gọi exec ngay sau đó và bỏ hết bộ nhớ cũ.
@detail
Vẫn có giá: page table của tiến trình rất lớn mất vài ms để copy. Redis chụp dữ liệu bằng fork, và nếu ghi nhiều trong lúc đó thì RAM có thể tăng gần gấp đôi.
@follow Có liên quan gì với std::string copy-on-write? :: Cùng ý tưởng nhưng ở mức thư viện. C++11 thực tế cấm cách đó cho std::string vì yêu cầu về tham chiếu và đa luồng.
@trap Nói fork copy toàn bộ RAM.
@key
- dùng chung, chỉ đọc
- ghi thì copy một trang
- chỉ copy page table
- fork + exec

### [vm-multilevel] [senior] Vì sao page table có nhiều tầng?
@short
Vì bảng một tầng quá lớn: không gian 48 bit với trang 4 KB cần 2 mũ 36 mục, mỗi mục 8 byte là 512 GB cho mỗi tiến trình. Bảng nhiều tầng là một cái cây, nhánh nào không dùng thì không tạo, nên chỉ tốn theo số bộ nhớ thật sự dùng. Đổi lại, mỗi TLB miss phải đọc tới 4 lần.
@detail
x86-64: 4 tầng, mỗi tầng 9 bit, cộng 12 bit vị trí trong trang là 48 bit. Bản mới có 5 tầng cho 57 bit.

Mỗi bảng 512 mục × 8 byte = 4 KB, vừa đúng một trang.
@follow Máy ảo thì sao? :: Phải dịch hai lần, từ máy ảo sang máy thật, nên một TLB miss có thể cần tới 24 lần đọc. Vì vậy huge page rất có lợi cho máy ảo.
@trap Chỉ nói "để tiết kiệm" mà không tính ra con số.
@key
- một tầng: 512 GB
- cây, bỏ nhánh trống
- 4 tầng × 9 bit + 12
- TLB miss tốn hơn

### [vm-mmap] [senior] Khi nào dùng mmap thay cho read? Rủi ro là gì?
@short
Dùng khi file lớn và truy cập ngẫu nhiên, hoặc nhiều tiến trình cùng đọc một file, vì không phải copy và chia sẻ được page cache. Rủi ro: lỗi đọc đĩa thành tín hiệu SIGBUS thay vì mã lỗi, page fault làm thread dừng ở chỗ khó đoán, và file bị cắt ngắn khi đang dùng sẽ làm chương trình crash. Đọc tuần tự một lần thì read với buffer lớn thường tốt hơn.
@detail
Với ghi, `msync` mới đảm bảo xuống đĩa, và khó kiểm soát thứ tự ghi. Vì vậy nhiều cơ sở dữ liệu tự quản lý buffer thay vì dùng `mmap`.
@follow Gợi ý cho kernel biết cách truy cập thế nào? :: Dùng madvise với MADV_SEQUENTIAL, MADV_RANDOM hoặc MADV_WILLNEED để nó nạp trước hoặc thôi nạp trước.
@trap Nói mmap luôn nhanh hơn.
@key
- không copy, dùng chung
- ngẫu nhiên, nhiều tiến trình
- SIGBUS
- page fault khó đoán

## 9. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Địa chỉ trong chương trình là địa chỉ ảo, dịch theo trang 4 KB.
2. TLB = cache của bản dịch; miss thì phần cứng tra bảng.
3. Page fault do hệ điều hành xử lý, và thường không phải lỗi.
4. Cấp phát chỉ xin địa chỉ; RAM gắn khi chạm.
5. fork dùng copy-on-write.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| address space | ờ-ĐRÉ(s) xpêy(s) | Each process has its own address space. |
| page fault | pêyt fo(l)t | The first touch causes a page fault. |
| to translate | tran(s)-LÊY(t) | The MMU translates virtual addresses. |
| copy-on-write | CÓ-pi on rai(t) | fork uses copy-on-write. |
| resident memory | RÉ-zi-đần(t) | Resident memory is what is actually in RAM. |

**Đọc thêm:** [OSTEP: Paging](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-paging.pdf) · [OSTEP: TLBs](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-tlbs.pdf) · [mmap(2)](https://man7.org/linux/man-pages/man2/mmap.2.html)
