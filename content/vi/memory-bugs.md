# Lỗi bộ nhớ và cách dò
@hook "Chạy đúng" không có nghĩa là không có lỗi bộ nhớ. Interviewer hay hỏi bạn từng gặp lỗi bộ nhớ nào và tìm ra nó bằng cách gì, nên bài này tập trung vào cả hai.

## 1. Định nghĩa và cách hoạt động

- **Memory leak**: cấp phát mà không bao giờ trả, và không còn con trỏ nào tới vùng đó.
- **Dangling pointer**: con trỏ tới object đã hết đời. Dùng nó là **use-after-free** (heap) hoặc **use-after-return** (stack).
- **Double free**: trả cùng một vùng hai lần.
- **Buffer overflow**: đọc hoặc ghi ra ngoài phạm vi của mảng.
- **Đọc giá trị chưa khởi tạo**: biến chưa được gán đã đem dùng.

```diagram memory-bugs
1. `p` nằm trên stack, trỏ tới một `int` trên heap.
2. `q` là bản sao của con trỏ. Vẫn chỉ có một object.
3. `delete p` rồi gán null chỉ cứu được `p`. `q` vẫn giữ địa chỉ cũ và **bị treo**. `delete q` lúc này là double free.
4. Trường hợp khác: mất con trỏ cuối cùng khi chưa `delete`. Vùng nhớ bị **leak**.
5. Ghi vào `a[4]` của mảng 4 phần tử: hỏng dữ liệu bên cạnh, hoặc hỏng thông tin của allocator.
```

### Bên dưới: vì sao lỗi hay "chạy đúng"

- Vùng vừa `free` thường vẫn thuộc về tiến trình, byte cũ còn nguyên, nên đọc vẫn ra số cũ. Tới khi vùng đó được cấp cho người khác thì mới sai.
- Ghi lệch vài byte có khi rơi vào phần làm tròn của khối, không ai thấy.
- **Segfault** chỉ xảy ra khi chạm vào trang mà tiến trình không có quyền. Phần lớn lỗi bộ nhớ không chạm tới đó.

### Bên dưới: AddressSanitizer làm gì

Bật `-fsanitize=address`, compiler chèn một phép kiểm tra trước **mỗi** lần đọc hoặc ghi:

- Mỗi 8 byte bộ nhớ có 1 byte *shadow* ghi trạng thái "được dùng" hay "cấm".
- Quanh mỗi khối và mỗi mảng cục bộ có vùng cấm (redzone), nên tràn là bị bắt ngay.
- Vùng vừa `free` bị giữ trong hàng chờ một thời gian thay vì cấp lại, nên bắt được use-after-free.

Chi phí: chậm khoảng 2 lần, tốn RAM khoảng 2–3 lần. Đủ nhẹ để chạy mọi test.

```cpp bad run asan expect=heap-use-after-free
#include <iostream>
#include <string>

int main() {
    std::string* p = new std::string("a string long enough for the heap");
    std::string* q = p;
    delete p;
    p = nullptr;                    // q vẫn treo
    std::cout << q->size() << "\n";
}
```

## 2. Cách dùng và lưu ý

Cách tốt nhất là làm cho lỗi **không viết ra được**:

- Không `new`/`delete` trần: dùng `vector`, `string`, `unique_ptr`.
- Không truyền con trỏ kèm độ dài rời rạc: dùng `span`.
- Khởi tạo mọi biến ngay lúc khai báo.
- Chạy test với sanitizer trong CI.

### Đọc báo cáo của AddressSanitizer

Bốn chỗ cần nhìn, theo thứ tự:

1. **Loại lỗi** ở dòng đầu: `heap-buffer-overflow`, `heap-use-after-free`, `stack-use-after-return`...
2. `READ of size 4` hay `WRITE of size 4`, và stack trace ngay dưới: nơi truy cập sai.
3. `freed by thread T0 here`: nơi đã trả bộ nhớ.
4. `previously allocated by thread T0 here`: nơi đã cấp phát.

### Lỗi 1: leak trên đường thoát sớm

```cpp bad run asan expect=LeakSanitizer
#include <cstdio>

bool process(int n) {
    char* line = new char[100];
    std::snprintf(line, 100, "job %d", n);
    if (n < 0) return false;        // quên delete[]
    std::puts(line);
    delete[] line;
    return true;
}

int main() {
    for (int n = -3; n <= 3; ++n) process(n);
}
```

`return` sớm hoặc exception đều bỏ qua `delete`. `std::string` hoặc `std::vector<char>` giải quyết mọi đường thoát.

### Lỗi 2: "gán null sau delete là xong"

Chỉ bảo vệ đúng biến đó. Các bản sao của con trỏ vẫn treo, và nó còn che mất lỗi double free.

### Lỗi 3: đọc biến chưa khởi tạo

ASan **không** bắt lỗi này. Dùng MemorySanitizer (chỉ Clang) hoặc Valgrind, và bật `-Wall` với `-O2` vì cảnh báo cần bước phân tích của tối ưu.

### Lỗi 4: leak mà vẫn còn con trỏ

Map dùng làm cache chỉ thêm không xóa, hoặc hàng đợi không ai lấy ra. Công cụ dò leak không báo, vì mọi thứ vẫn còn được trỏ tới. Phải theo dõi RAM theo thời gian và dùng heap profiler.

## 3. So sánh

| Công cụ | Bắt được | Không bắt được | Chậm khoảng |
|---|---|---|---|
| AddressSanitizer | tràn mảng, use-after-free, double free, leak | biến chưa khởi tạo, race | 2 lần |
| UBSan | tràn số có dấu, dịch bit sai, lệch căn lề, null | lỗi heap | nhỏ |
| ThreadSanitizer | data race | lỗi bộ nhớ | 5–15 lần |
| MemorySanitizer (Clang) | đọc giá trị chưa khởi tạo | tràn mảng | 3 lần |
| Valgrind Memcheck | hầu hết lỗi heap, chưa khởi tạo, không cần biên dịch lại | tràn mảng trên stack | 10–50 lần |

ASan và TSan không bật cùng lúc được, nên CI cần hai bản build. ASan với UBSan thì chung được.

| Triệu chứng | Nghĩ tới trước |
|---|---|
| Crash trong `free` hoặc `malloc` | đã ghi tràn ở đâu đó trước đấy |
| Đúng ở debug, sai ở release | biến chưa khởi tạo, UB |
| Giá trị tự đổi | tràn mảng bên cạnh, hoặc race |
| RAM tăng đều | leak, hoặc cache không giới hạn |

## 4. Câu hỏi phỏng vấn

### [mb-kinds] [fresher] Kể các lỗi bộ nhớ thường gặp trong C++.
@short
Có năm loại hay gặp: leak là cấp phát mà không trả; dangling pointer là dùng vùng đã trả; double free là trả hai lần; tràn mảng là đọc ghi ra ngoài phạm vi; và đọc biến chưa khởi tạo. Em tránh bằng vector, string và smart pointer, và dò bằng AddressSanitizer.
@detail
Nên kèm mỗi loại một ví dụ một câu. Leak: `return` sớm trước `delete`. Dangling: giữ con trỏ tới phần tử vector rồi `push_back`.
@follow Loại nào nguy hiểm nhất? :: Ghi ra ngoài phạm vi và use-after-free, vì có thể bị khai thác để chạy code của kẻ tấn công. Leak thường chỉ làm chậm hoặc hết RAM.
@trap Chỉ kể được mỗi leak.
@key
- leak, dangling, double free
- tràn mảng, chưa khởi tạo
- phòng bằng container và smart pointer

### [mb-leak-dangling] [fresher] Memory leak và dangling pointer khác nhau thế nào?
@short
Chúng ngược nhau. Leak là vùng nhớ còn nhưng không còn con trỏ nào tới, nên không trả được. Dangling là con trỏ còn nhưng vùng nhớ đã được trả. Leak làm tốn RAM dần, còn dùng dangling pointer là hành vi không xác định, có thể crash hoặc hỏng dữ liệu.
@detail
Leak không phải UB. Chương trình vẫn đúng, chỉ tốn tài nguyên.
@follow Khi chương trình kết thúc thì leak có sao không? :: Hệ điều hành lấy lại toàn bộ RAM. Nhưng destructor không chạy, nên file chưa ghi hết hoặc kết nối có thể không đóng đúng.
@trap Nói leak cũng làm crash ngay.
@key
- có vùng nhớ, mất con trỏ
- có con trỏ, mất vùng nhớ
- leak không phải UB

### [mb-null-after] [junior] Gán con trỏ bằng nullptr sau khi delete có đủ an toàn không?
@short
Không đủ. Nó giúp xóa lần hai không sao và đọc nhầm thì crash rõ ràng, nhưng chỉ áp dụng cho đúng biến đó. Mọi bản sao khác của con trỏ vẫn trỏ vào vùng đã trả. Cách đúng là làm rõ ai sở hữu, bằng unique_ptr, và dùng weak_ptr cho nơi chỉ quan sát.
@detail
Trong destructor, gán null còn vô ích vì object sắp biến mất.
@follow Có trường hợp nào nên làm vậy? :: Khi con trỏ là thành viên còn sống tiếp và null mang nghĩa "chưa có". Nhưng unique_ptr::reset làm cả hai việc.
@trap Trả lời "đủ, vì delete nullptr là an toàn".
@key
- chỉ cứu một biến
- bản sao vẫn treo
- làm rõ quyền sở hữu

### [mb-asan] [junior] Bạn dùng công cụ gì để tìm lỗi bộ nhớ?
@short
Đầu tiên là AddressSanitizer: thêm một cờ biên dịch, chậm khoảng hai lần, báo đúng dòng truy cập sai, dòng đã trả và dòng đã cấp phát. Em bật chung với UBSan khi chạy test. Nếu không biên dịch lại được thì dùng Valgrind. Nghi có race thì dùng ThreadSanitizer.
@detail
Lệnh hay dùng: `-fsanitize=address,undefined -g -O1 -fno-omit-frame-pointer`.

Sanitizer chỉ thấy đường code **đã chạy**, nên cần test hoặc fuzzing để chạy tới chỗ lỗi.
@follow Vì sao không bật ASan trên bản cho khách hàng? :: Chậm hơn, tốn RAM hơn và không thiết kế để tăng bảo mật. Có GWP-ASan, chỉ kiểm tra ngẫu nhiên một phần rất nhỏ các lần cấp phát, dành cho bản chạy thật.
@trap Nói "em đọc lại code là thấy".
@key
- ASan với UBSan
- Valgrind khi không biên dịch lại
- TSan cho race
- chỉ thấy code đã chạy

### [mb-segv] [middle] Chương trình bị segfault. Bạn làm từng bước thế nào?
@short
Em lấy core dump hoặc chạy lại trong gdb để xem backtrace và địa chỉ gây lỗi. Địa chỉ gần 0 là con trỏ null, địa chỉ lạ là dangling hoặc bị ghi đè. Rồi em chạy lại với AddressSanitizer, vì nơi crash thường không phải nơi sai. Sửa xong thì viết test tái hiện để khỏi lặp lại.
@detail
Vài mẫu địa chỉ hữu ích:

- `0x0`–`0xfff`: truy cập thành viên qua con trỏ null.
- Địa chỉ giống chữ ASCII, như `0x6f6c6c65...`: chuỗi đã ghi đè lên con trỏ.
- Ngay dưới vùng stack: tràn stack.
@follow Lỗi chỉ xảy ra một lần mỗi tuần trên máy khách thì sao? :: Bật core dump, giữ symbol đúng phiên bản, thêm log quanh vùng nghi ngờ, rồi chạy tải nặng với ASan hoặc TSan trong môi trường thử.
@trap Sửa bằng cách thêm `if (p != nullptr)` ở nơi crash.
@key
- core dump, gdb, backtrace
- đọc địa chỉ lỗi
- chạy lại với ASan
- viết test tái hiện

### [mb-debug-release] [middle] Bản debug chạy đúng, bản release chạy sai. Vì sao?
@short
Gần như luôn do hành vi không xác định, mà tối ưu làm lộ ra. Hay gặp nhất là biến chưa khởi tạo, tràn mảng, tràn số có dấu và race. Ngoài ra assert bị tắt ở release, nên code có tác dụng phụ trong assert không chạy. Em chạy sanitizer trên bản có tối ưu rồi mới nghĩ tới lỗi compiler.
@detail
Bản debug thường không tối ưu, biến nằm trên stack với khoảng cách rộng hơn, và một số môi trường còn điền sẵn giá trị vào bộ nhớ mới. Vì vậy lỗi bị che.

Thu hẹp bằng cách đổi mức tối ưu cho từng file, hoặc dùng `git bisect`.
@follow Tắt tối ưu để hết lỗi có được không? :: Không. Lỗi vẫn còn, chỉ là tạm thời không thấy.
@trap Đổ cho compiler có bug.
@key
- UB bị tối ưu làm lộ
- chưa khởi tạo, tràn, race
- assert có tác dụng phụ
- sanitizer trên bản có tối ưu

### [mb-growth] [senior] RAM của dịch vụ tăng đều nhưng LeakSanitizer không báo gì. Điều tra thế nào?
@short
Em nghĩ tới bộ nhớ vẫn còn được trỏ tới: cache không giới hạn, hàng đợi ứ, vòng tham chiếu shared_ptr, hoặc phân mảnh. Trước hết xem số liệu: RAM có tăng theo số request không, kích thước các container là bao nhiêu. Rồi dùng heap profiler, chụp hai thời điểm và so phần chênh lệch theo stack trace.
@detail
Công cụ: heaptrack, jemalloc với `prof`, tcmalloc, hoặc Massif của Valgrind.

Nếu heap profiler nói lượng đang dùng không đổi mà RSS vẫn tăng thì nghiêng về phân mảnh, hoặc bộ nhớ cấp ngoài allocator như `mmap`.

Biện pháp lâu dài: mọi cache phải có giới hạn, và có số đo kích thước trên bảng theo dõi.
@follow LeakSanitizer có bắt vòng shared_ptr không? :: Có, nếu không còn con trỏ nào từ ngoài vào vòng. Nhưng nó chỉ báo khi chương trình thoát, nên với dịch vụ chạy mãi phải gọi kiểm tra chủ động.
@trap Khởi động lại mỗi đêm rồi coi như xong.
@key
- bộ nhớ vẫn được trỏ tới
- so hai ảnh chụp heap
- phân mảnh nếu heap không tăng
- cache có giới hạn, có số đo

### [mb-prevent] [senior] Làm sao để cả nhóm ít tạo ra lỗi bộ nhớ hơn?
@short
Em ưu tiên thứ tự tự động hơn nhắc nhở. Một là quy ước: không new/delete trần, quyền sở hữu thể hiện bằng kiểu. Hai là CI: cảnh báo coi như lỗi, test chạy với ASan, UBSan, TSan và clang-tidy. Ba là fuzz các hàm đọc dữ liệu ngoài. Mỗi lỗi tìm được phải kèm một test.
@detail
Bật dần cho dự án cũ: chỉ áp dụng quy tắc nghiêm cho file mới và file vừa sửa, để không bị ngập cảnh báo.

Bản phát hành: `-D_GLIBCXX_ASSERTIONS`, `-fstack-protector-strong`, `-D_FORTIFY_SOURCE=3`.
@follow Có nên chuyển sang ngôn ngữ an toàn bộ nhớ không? :: Đáng cân nhắc cho phần mới, tách biệt và đọc dữ liệu không tin cậy. Với code C++ đang chạy tốt, viết lại toàn bộ thường rủi ro hơn lợi ích.
@trap Chỉ trả lời "review kỹ hơn".
@key
- kiểu dữ liệu nói rõ quyền sở hữu
- CI với sanitizer, clang-tidy
- fuzzing
- mỗi lỗi một test

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Leak: còn vùng nhớ, mất con trỏ. Dangling: còn con trỏ, mất vùng nhớ.
2. Gán null chỉ cứu một biến.
3. Nơi crash thường không phải nơi sai.
4. ASan chậm khoảng 2 lần, và chỉ thấy đường code đã chạy.
5. Chuẩn bị sẵn **một câu chuyện thật** của bạn: triệu chứng, cách tìm, nguyên nhân, cách phòng lặp lại.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| memory leak | ME-mơ-ri liik | The early return caused a memory leak. |
| use-after-free | iuz ÁP-tờ frii | AddressSanitizer reported a use-after-free. |
| double free | ĐĂ-bồ frii | Two owners led to a double free. |
| core dump | co đăm(p) | I loaded the core dump in gdb. |
| reproduce | ri-prờ-ĐIUS | First I wrote a test to reproduce the bug. |

**Đọc thêm:** [AddressSanitizer](https://github.com/google/sanitizers/wiki/AddressSanitizer) · [Valgrind Memcheck](https://valgrind.org/docs/manual/mc-manual.html) · [Sanitizers trong GCC](https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html)
