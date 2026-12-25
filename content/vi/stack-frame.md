# Stack frame và lời gọi hàm
@hook Mỗi lần gọi hàm, CPU dành một vùng nhỏ trên stack cho lời gọi đó, rồi bỏ đi khi hàm trả về. Hiểu cơ chế này là hiểu vì sao biến cục bộ nhanh, và vì sao trả về địa chỉ của nó là lỗi.

## 1. Định nghĩa và cách hoạt động

- **Stack**: vùng nhớ hoạt động theo kiểu vào sau ra trước. Mỗi thread có stack riêng.
- **Stack frame**: phần stack của **một lời gọi hàm**, chứa địa chỉ trả về, biến cục bộ, thanh ghi cần giữ lại và tham số không vừa thanh ghi.
- **Stack pointer** (`rsp` trên x86-64): thanh ghi trỏ tới đỉnh stack.

Trên x86, ARM và hầu hết máy phổ biến, stack lớn dần về phía **địa chỉ thấp**.

```diagram stack-frame
1. `main` đang chạy. `rsp` trỏ tới đỉnh frame của nó.
2. Lệnh `call` đẩy **địa chỉ trả về** lên stack rồi nhảy tới `square`.
3. `square` hạ `rsp` để có chỗ cho biến cục bộ. Cấp phát chỉ là một phép trừ.
4. Kết quả `int` được đặt vào thanh ghi `eax`.
5. `ret` lấy lại địa chỉ trả về và `rsp` trở về chỗ cũ. Không có gì bị xóa, vùng đó chỉ là hết thuộc về bạn.
```

### Bên dưới: tham số đi đường nào

Trên Linux x86-64 (System V ABI):

- 6 tham số nguyên hoặc con trỏ đầu tiên: `rdi, rsi, rdx, rcx, r8, r9`.
- 8 tham số số thực đầu tiên: `xmm0`–`xmm7`.
- Phần còn lại nằm trên stack. Kết quả trả về ở `rax` hoặc `xmm0`.
- Struct lớn hơn 16 byte thì truyền qua stack; trả về thì người gọi đưa sẵn địa chỉ chỗ chứa.

Windows x64 dùng quy ước khác: 4 tham số đầu ở `rcx, rdx, r8, r9`.

```cpp run asm
#include <iostream>

int square(int x) {
    int tmp = x * x;
    return tmp;
}

int main() {
    int r = square(2);
    std::cout << r << "\n";
}
```
```output
4
```

Bấm **Xem assembly** với bản đã tối ưu, bạn sẽ thấy `square` không đụng tới stack: `tmp` nằm hẳn trong thanh ghi. Frame là thứ compiler tạo **khi cần**.

### Bên dưới: trả object lớn về mà không copy

```cpp run
#include <iostream>

struct Big {
    int data[100];
    Big() { std::cout << "construct\n"; }
    Big(const Big&) { std::cout << "copy\n"; }
};

Big make() { return Big(); }      // C++17: bắt buộc không copy

int main() { Big b = make(); (void)b; }
```
```output
construct
```

Người gọi đưa địa chỉ của `b` cho `make`, và `make` tạo object thẳng ở đó. Đây là **RVO** (return value optimization). Với biến có tên (`Big x; return x;`), compiler được phép làm tương tự, gọi là NRVO, nhưng không bắt buộc.

## 2. Cách dùng và lưu ý

Mặc định hãy để biến trên stack. Chỉ dùng heap khi object phải sống lâu hơn hàm, kích thước chưa biết trước, hoặc quá lớn.

### Lỗi 1: trả về địa chỉ biến cục bộ

```cpp bad run asan expect=null
#include <iostream>

int* broken() {
    int x = 42;
    return &x;          // x chết khi hàm trả về
}

int main() { std::cout << *broken() << "\n"; }
```

GCC thấy lỗi ngay lúc biên dịch nên trả về con trỏ null, vì vậy ở đây chương trình báo đọc con trỏ null. Compiler khác có thể trả về địa chỉ cũ và vẫn in 42 vì byte cũ chưa bị ghi đè. Cả hai đều là UB. Hãy trả về theo giá trị.

### Lỗi 2: tràn stack

```cpp bad run asan expect=stack-overflow
int deep(int n) {
    volatile char buf[1024];
    buf[0] = static_cast<char>(n);
    return deep(n + 1) + buf[0];     // không có trường hợp dừng
}

int main() { return deep(0); }
```

Stack thường chỉ vài MB: mặc định 8 MB cho thread chính trên Linux, 1 MB trên Windows. Hai nguyên nhân chính là đệ quy quá sâu và mảng cục bộ quá lớn như `double m[2000][2000]` (32 MB).

### Lỗi 3: tin vào thứ tự tính tham số

`f(i++, i++)` không có thứ tự xác định. Từ C++17, hai lần tăng không chen vào nhau nhưng thứ tự vẫn tùy compiler. Tách ra từng dòng.

### Lỗi 4: giữ tham chiếu tới biến cục bộ

Trả về `const T&` tới biến cục bộ, hay lambda `[&]` chạy sau khi hàm kết thúc, đều là cùng một lỗi với lỗi 1.

## 3. So sánh

| | Stack | Heap |
|---|---|---|
| Cấp phát | trừ một thanh ghi | tìm khối trống, có thể phải khóa |
| Giải phóng | tự động, khi ra khỏi phạm vi | `delete` hoặc smart pointer |
| Kích thước | biết lúc biên dịch, vài MB | lúc chạy, tới mức RAM cho phép |
| Cache | hầu như luôn nóng | tùy nơi cấp phát |
| Dùng chung giữa thread | mỗi thread một stack | dùng chung |
| Lỗi điển hình | tràn stack, dangling | leak, double free, phân mảnh |

| Kiểu truyền | Trong frame của hàm được gọi | Nên dùng khi |
|---|---|---|
| theo giá trị | một bản copy | kiểu nhỏ, hoặc cần bản riêng |
| `const T&` | thường là một địa chỉ | object lớn, chỉ đọc |
| `T&` | thường là một địa chỉ | cần sửa đối số |
| `T*` | một địa chỉ, có thể null | đối số có thể không có |

## 4. Câu hỏi phỏng vấn

### [sf-stack-heap] [fresher] Stack và heap khác nhau thế nào?
@short
Stack tự động cấp phát khi vào hàm và thu hồi khi ra, rất nhanh nhưng nhỏ, thường vài MB. Heap do mình xin và trả, lớn và linh hoạt hơn, nhưng cấp phát chậm hơn và có thể leak. Biến cục bộ nằm trên stack, còn object tạo bằng new nằm trên heap.
@detail
Vì sao stack nhanh: cấp phát chỉ là trừ `rsp`, và vùng đỉnh stack gần như luôn nằm trong cache.

Vì sao heap chậm: allocator phải tìm khối phù hợp, có khi phải khóa hoặc xin thêm bộ nhớ từ hệ điều hành.
@follow `std::vector<int> v` khai báo trong hàm nằm ở đâu? :: Object `v` (ba con trỏ) nằm trên stack, còn các phần tử nằm trên heap.
@trap Nói "stack nhanh hơn vì là loại RAM khác". Cả hai đều là RAM thường.
@key
- stack tự động, heap thủ công
- stack nhỏ và nhanh, heap lớn và chậm hơn
- lỗi điển hình của mỗi loại

### [sf-call] [fresher] Điều gì xảy ra khi gọi một hàm?
@short
Tham số được đặt vào thanh ghi hoặc stack, địa chỉ trả về được đẩy lên stack, rồi CPU nhảy tới hàm. Hàm dành chỗ cho biến cục bộ bằng cách hạ stack pointer. Khi xong, kết quả nằm trong thanh ghi, stack pointer trở về chỗ cũ, và CPU nhảy về địa chỉ trả về.
@detail
Hàm còn phải giữ nguyên một số thanh ghi (callee-saved, như `rbx`, `rbp`, `r12`–`r15` trên Linux). Muốn dùng thì phải cất chúng lên stack trước.

Nếu hàm được inline thì không có bước nào ở trên.
@follow Địa chỉ trả về bị ghi đè thì sao? :: CPU nhảy tới nơi khác khi `ret`. Đây là cách tấn công tràn bộ đệm kinh điển. Compiler chống bằng stack canary, hệ điều hành chống bằng cách cấm chạy code trên stack.
@trap Chỉ nói "nhảy tới hàm" mà quên địa chỉ trả về.
@key
- tham số qua thanh ghi hoặc stack
- địa chỉ trả về trên stack
- dành chỗ cho biến cục bộ
- kết quả trong thanh ghi

### [sf-overflow] [junior] Khi nào xảy ra stack overflow? Xử lý thế nào?
@short
Khi dùng quá phần stack được cấp, thường do đệ quy không dừng, đệ quy quá sâu, hoặc mảng cục bộ quá lớn. Chương trình chạm vào vùng bảo vệ dưới stack và bị segfault. Em sửa bằng cách kiểm tra trường hợp dừng, đổi đệ quy thành vòng lặp, hoặc chuyển mảng lớn sang vector.
@detail
Tăng giới hạn stack bằng `ulimit -s` hoặc tùy chọn linker chỉ là giải pháp tạm. Dữ liệu lớn hơn thì lỗi quay lại.

Trong debugger, dấu hiệu rõ nhất là backtrace lặp lại cùng một hàm hàng nghìn lần.
@follow Bắt được stack overflow bằng try/catch không? :: Không. Nó không phải exception của C++, mà là tín hiệu từ hệ điều hành, và lúc đó không còn stack để xử lý bình thường.
@trap Nói "stack overflow là khi hết RAM".
@key
- đệ quy sâu hoặc mảng cục bộ lớn
- stack chỉ vài MB
- đổi sang vòng lặp hoặc heap

### [sf-return-local] [junior] Vì sao không được trả về con trỏ hoặc tham chiếu tới biến cục bộ?
@short
Vì biến đó hết đời khi hàm trả về, frame của nó sẽ được lời gọi sau dùng lại. Đọc qua con trỏ đó là UB: có lúc vẫn ra giá trị cũ nên rất khó phát hiện. Cách đúng là trả về theo giá trị, vì compiler đã bỏ được phần lớn các lần copy.
@detail
Ngoại lệ hợp lệ: biến `static` cục bộ sống suốt chương trình nên trả về tham chiếu tới nó thì được.

`-Wall` cảnh báo trường hợp trực tiếp (`-Wreturn-local-addr`), nhưng dễ bỏ sót khi địa chỉ đi qua một hàm khác.
@follow Trả về std::vector theo giá trị có chậm không? :: Không. RVO tạo thẳng object ở chỗ người gọi. Kể cả khi không áp dụng được, vector được move, chỉ là đổi vài con trỏ.
@trap Nói "chạy thử vẫn đúng nên không sao".
@key
- biến cục bộ hết đời khi trả về
- frame được dùng lại
- là UB dù có lúc trông đúng
- trả về theo giá trị

### [sf-rvo] [middle] RVO là gì? Khi nào được đảm bảo?
@short
Là khi hàm tạo thẳng kết quả vào vùng nhớ của người gọi, nên không copy cũng không move. Từ C++17, trả về một object tạm như `return Big();` thì chuẩn đảm bảo điều này. Trả về biến có tên thì gọi là NRVO, compiler được phép nhưng không bắt buộc, và nếu không làm thì sẽ move.
@detail
Cản NRVO: `return std::move(x);`, hoặc các nhánh trả về các biến khác nhau.

Bên dưới: người gọi truyền một con trỏ ẩn tới chỗ chứa kết quả; hàm dựng object ngay tại đó.
@follow Class không copy cũng không move được thì có trả về được không? :: Từ C++17 thì được nếu `return` một object tạm, vì không có copy hay move nào diễn ra. Với biến có tên thì không biên dịch được.
@trap Viết `return std::move(local);` để "tối ưu".
@key
- tạo thẳng ở chỗ người gọi
- C++17 đảm bảo với object tạm
- NRVO không bắt buộc, dự phòng là move

### [sf-convention] [middle] Calling convention là gì? Vì sao quan trọng?
@short
Là quy ước giữa người gọi và hàm được gọi: tham số nằm ở thanh ghi nào, ai dọn stack, thanh ghi nào phải giữ nguyên, kết quả trả về ở đâu. Hai bên phải theo cùng quy ước thì mới ghép được code từ các compiler hoặc ngôn ngữ khác nhau. Nó là một phần của ABI.
@detail
Linux x86-64 truyền 6 tham số nguyên đầu bằng thanh ghi, Windows x64 truyền 4 và luôn dành 32 byte trống trên stack cho hàm được gọi.

Hệ quả thực tế: hàm ít tham số thì rẻ hơn; struct nhỏ tới 16 byte trên Linux được truyền trong thanh ghi nên truyền theo giá trị là tốt.
@follow Con trỏ this truyền thế nào? :: Như tham số đầu tiên, trong `rdi` trên Linux và `rcx` trên Windows.
@trap Nói "tham số luôn được đẩy lên stack từ phải sang trái". Đó là quy ước 32 bit cũ.
@key
- quy ước tham số, kết quả, thanh ghi
- phần của ABI
- x86-64 truyền qua thanh ghi trước

### [sf-inline] [senior] Mỗi lời gọi hàm tốn bao nhiêu? Khi nào đáng lo?
@short
Bản thân `call` và `ret` rất rẻ, vài chu kỳ, và CPU đoán đúng địa chỉ trả về gần như luôn. Cái đắt hơn là compiler không nhìn xuyên qua lời gọi, nên mất cơ hội tối ưu như vector hóa. Đáng lo trong vòng lặp nóng gọi hàm nhỏ qua con trỏ hoặc hàm ảo.
@detail
Compiler tự inline hàm nhỏ khi thấy được định nghĩa. Muốn thấy được qua nhiều file thì đặt trong header, hoặc bật link-time optimization (`-flto`).

Inline quá nhiều làm code to lên và có thể tốn instruction cache.
@follow Làm sao biết một hàm đã được inline? :: Xem assembly, hoặc dùng `perf` và xem hàm đó còn xuất hiện không. Compiler cũng có báo cáo tối ưu như `-fopt-info-inline`.
@trap Khuyên thay mọi hàm nhỏ bằng macro.
@key
- call/ret rẻ, vài chu kỳ
- mất tối ưu xuyên hàm mới đắt
- inline tự động, LTO
- đo trước khi kết luận

### [sf-debug] [senior] Backtrace trong debugger lấy từ đâu? Vì sao bản release hay bị thiếu?
@short
Debugger đi ngược từng frame nhờ địa chỉ trả về đã lưu, dùng chuỗi `rbp` hoặc bảng unwind mà compiler sinh ra. Bản release thường bỏ frame pointer, inline hàm và bỏ thông tin debug, nên thiếu hàm hoặc chỉ còn địa chỉ. Stack bị ghi đè thì backtrace cũng vô nghĩa.
@detail
Để đọc được core dump từ khách hàng: build release với `-g`, tách file symbol ra (`objcopy --only-keep-debug`) và giữ lại theo từng phiên bản.

`-fno-omit-frame-pointer` tốn rất ít nhưng giúp profiler lấy stack nhanh và chắc hơn.
@follow Backtrace toàn "??" thì nghĩ tới gì? :: Thiếu symbol, thư viện không khớp phiên bản, hoặc stack đã bị ghi đè. Dòng thứ ba hay gặp khi có tràn mảng cục bộ.
@trap Nói "backtrace là lịch sử các hàm đã gọi". Nó chỉ gồm các hàm **chưa trả về**.
@key
- đi ngược theo địa chỉ trả về
- frame pointer hoặc bảng unwind
- release thiếu do inline và bỏ symbol
- giữ symbol cho từng bản

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Frame chứa địa chỉ trả về và biến cục bộ của một lời gọi.
2. Cấp phát trên stack chỉ là một phép trừ.
3. Trả về địa chỉ biến cục bộ là UB; trả về theo giá trị thì rẻ nhờ RVO.
4. Stack chỉ vài MB, mỗi thread một stack.
5. Trên x86-64, tham số đầu tiên đi qua thanh ghi.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| stack frame | stắc frêym | Each call gets its own stack frame. |
| return address | ri-TƠN ơ-ĐRES | The call instruction pushes the return address. |
| local variable | LÂU-cồ VE-ri-ờ-bồ | Local variables live on the stack. |
| stack overflow | stắc ÂU-vờ-flâu | Deep recursion can cause a stack overflow. |
| calling convention | CO-ling cờn-VEN-shừn | The calling convention decides where arguments go. |

**Đọc thêm:** [Copy elision](https://en.cppreference.com/w/cpp/language/copy_elision) · [Compiler Explorer](https://godbolt.org) · [x86 calling conventions (Wikipedia)](https://en.wikipedia.org/wiki/X86_calling_conventions)
