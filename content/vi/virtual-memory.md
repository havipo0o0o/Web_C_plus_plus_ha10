# Virtual memory, page table, TLB
@hook Địa chỉ bạn in ra bằng `&x` không phải địa chỉ trong RAM. Hiểu điều này là hiểu được segfault từ đâu ra, vì sao malloc 1 GB trên máy còn 500 MB vẫn thành công, và vì sao fork nhanh.

## 1. Định nghĩa và cách hoạt động

**Virtual memory**: mỗi tiến trình thấy một không gian địa chỉ riêng. Phần cứng (**MMU**) dịch địa chỉ ảo sang địa chỉ vật lý ở mỗi lần truy cập.

- **Page**: khối địa chỉ ảo, thường 4 KB. **Frame**: khối RAM cùng cỡ.
- **Page table**: bảng dịch của từng tiến trình, do hệ điều hành quản lý.
- **TLB**: cache nhỏ trong CPU, giữ các bản dịch vừa dùng.

```diagram address-translation
1. Địa chỉ ảo tách làm hai: số trang và vị trí trong trang.
2. **TLB hit**: bản dịch có sẵn trong CPU. Đây là trường hợp thường gặp nhất.
3. **TLB miss**: phần cứng đọc page table trong RAM, rồi lưu kết quả vào TLB.
4. **Page fault**: bảng chưa có bản dịch. Hệ điều hành vào xử lý rồi cho chạy lại lệnh đó.
```

### Ba loại page fault

| Loại | Nguyên nhân | Giá |
|---|---|---|
| Minor | trang hợp lệ, chưa gắn RAM (lần chạm đầu, copy-on-write) | khoảng 0,1–1 µs |
| Major | dữ liệu nằm trên đĩa (swap, file mmap) | vài chục µs tới vài ms |
| Không hợp lệ | địa chỉ không được cấp, hoặc sai quyền | `SIGSEGV`: segmentation fault |

### Bên dưới: cấp phát lười

`mmap` hay `malloc` cỡ lớn chỉ **ghi sổ** dải địa chỉ. RAM được gắn ở lần **chạm** đầu tiên vào từng trang.

```cpp run
#include <iostream>
#include <sys/mman.h>
#include <sys/resource.h>

long faults() {
    rusage u{};
    getrusage(RUSAGE_SELF, &u);
    return u.ru_minflt;
}

int main() {
    const std::size_t page = 4096, pages = 1000;
    char* p = static_cast<char*>(mmap(nullptr, page * pages, PROT_READ | PROT_WRITE,
                                      MAP_PRIVATE | MAP_ANONYMOUS, -1, 0));
    if (p == MAP_FAILED) return 1;
    madvise(p, page * pages, MADV_NOHUGEPAGE);

    long before = faults();
    long mapped = faults() - before;                          // chưa chạm: chưa tốn RAM
    for (std::size_t i = 0; i < pages; ++i) p[i * page] = 1;  // mỗi trang một page fault
    long touched = faults() - before;

    std::cout << std::boolalpha << (mapped < 10) << " " << (touched >= 1000) << "\n";
    munmap(p, page * pages);
}
```
```output
true true
```

### Copy-on-write

`fork` không copy RAM. Hai tiến trình dùng chung các khung, đánh dấu chỉ đọc. Ai ghi trước thì gây page fault, và hệ điều hành copy **riêng trang đó**.

```cpp run
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

int main() {
    int x = 1;
    int* p = &x;
    pid_t pid = fork();
    if (pid == 0) {
        *p = 2;                                       // ghi: OS copy riêng trang này
        std::cout << "child " << x << std::endl;
        _exit(0);
    }
    waitpid(pid, nullptr, 0);
    std::cout << "parent " << x << std::endl;         // cùng địa chỉ ảo, khác khung RAM
}
```
```output
child 2
parent 1
```

## 2. Cách dùng và lưu ý

Virtual memory cho ta bốn thứ: **cô lập** giữa các tiến trình, **quyền** cho từng trang (đọc, ghi, chạy), **dùng chung** thư viện, và dùng không gian lớn hơn RAM.

- Đọc file lớn, truy cập ngẫu nhiên: cân nhắc `mmap`.
- Dữ liệu hàng GB, truy cập rải rác: huge page 2 MB giúp giảm TLB miss.
- Ứng dụng thời gian thực: `mlock` và chạm trước mọi trang để tránh page fault giữa chừng.

### Lỗi 1: nghĩ malloc thành công là đủ RAM

Linux cho phép hứa quá số RAM thật (**overcommit**). Lúc chạm vào mới thiếu, và **OOM killer** kết thúc một tiến trình. Khi đó không có `bad_alloc` nào để bắt.

### Lỗi 2: tin rằng truy cập sai luôn gây segfault

Quyền tính theo trang. Vượt mảng vài byte thường vẫn ở trong trang hợp lệ, nên chương trình chạy tiếp với dữ liệu hỏng. Đó là lý do cần ASan.

### Lỗi 3: nhầm TLB miss với page fault

TLB miss do phần cứng xử lý, mất vài chục chu kỳ, và trang vẫn ở trong RAM. Page fault phải vào hệ điều hành.

### Lỗi 4: đọc sai chỉ số bộ nhớ

VIRT (VSZ) là tổng địa chỉ đã xin, thường rất lớn và không đáng lo. RES (RSS) là RAM đang dùng, có tính cả thư viện dùng chung. PSS chia đều phần dùng chung nên sát thực tế nhất.

## 3. So sánh

| | TLB hit | TLB miss | Minor fault | Major fault |
|---|---|---|---|---|
| Ai xử lý | phần cứng | phần cứng (x86, ARM) | hệ điều hành | hệ điều hành và đĩa |
| Trang trong RAM | có | có | chưa gắn vào bảng | chưa |
| Giá | ~0–1 chu kỳ | 20–100 chu kỳ | ~1 µs | tới vài ms |

| | `read()` | `mmap` |
|---|---|---|
| Copy dữ liệu | kernel → buffer của bạn | không |
| Báo lỗi đọc | trả về mã lỗi | `SIGBUS` |
| Đọc tuần tự một lần | tốt | ngang hoặc kém hơn |
| Truy cập ngẫu nhiên, nhiều tiến trình | kém hơn | tốt |

| | Paging | Segmentation |
|---|---|---|
| Kích thước khối | cố định | thay đổi |
| Phân mảnh | trong: phần thừa của trang cuối | ngoài |
| Ngày nay | dùng phổ biến | gần như bỏ trên x86-64 |

## 4. Câu hỏi phỏng vấn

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

## 5. Trước khi vào phòng phỏng vấn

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
