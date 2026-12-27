# Stack frame và lời gọi hàm
@hook Mỗi lần gọi hàm, CPU dành một vùng nhỏ trên stack cho lời gọi đó, rồi bỏ đi khi hàm trả về. Hiểu cơ chế này là hiểu vì sao biến cục bộ nhanh, và vì sao trả về địa chỉ của nó là lỗi.

## Tổng quan

Khi `main` gọi `area`, và `area` lại gọi `square`, máy phải nhớ được nhiều thứ cùng lúc: mỗi hàm có biến riêng của mình, và khi `square` xong thì phải quay về **đúng chỗ** trong `area`.

Cách giải quyết rất gọn: mỗi lời gọi hàm được phát một mảnh bộ nhớ riêng, xếp chồng lên nhau. Hàm nào gọi sau cùng thì xong trước tiên, nên mảnh trên cùng luôn là mảnh bỏ đi đầu tiên. Đó chính là **stack** (chồng).

```diagram frames-lifo
1. Chương trình bắt đầu. Trên stack chỉ có frame của `main`.
2. `main` gọi `area`. Một frame mới đặt sát bên dưới, `main` tạm dừng nhưng biến của nó vẫn còn nguyên.
3. `area` gọi `square`. Lúc này có ba frame, chỉ hàm ở đỉnh đang chạy.
4. `square` trả về. Frame của nó bị bỏ, `area` chạy tiếp từ đúng chỗ đã dừng.
```

Hình vẽ frame mới nằm **bên dưới** vì trên x86, ARM và hầu hết máy phổ biến, stack lớn dần về phía địa chỉ thấp.

```map
Stack frame :: Mảnh bộ nhớ của một lời gọi hàm chứa những gì.
Lời gọi hàm :: Từng bước CPU làm khi gọi và khi quay về.
Truyền tham số :: Đối số đi bằng thanh ghi hay bằng stack.
Trả về giá trị và RVO :: Trả object lớn mà không copy.
Tràn stack :: Khi chồng quá cao.
```

## 1. Stack frame

### Là gì

**Stack frame** là phần stack thuộc về **một lời gọi hàm**. Bên trong có:

- **Địa chỉ trả về**: hàm xong thì nhảy về lệnh nào.
- **Biến cục bộ** mà compiler không giữ được trong thanh ghi.
- **Thanh ghi cần giữ hộ**: hàm được gọi muốn dùng thanh ghi của người gọi thì phải cất giá trị cũ rồi trả lại.
- **Tham số** không vừa thanh ghi.

**Thanh ghi** (register) là vài chục ô nhớ nằm ngay trong CPU, nhanh nhất có thể. Trên x86-64, thanh ghi `rsp` (stack pointer) luôn trỏ tới đỉnh stack.

Lưu ý chữ "lời gọi": hàm đệ quy gọi chính nó 5 lần thì có 5 frame, mỗi frame một bộ biến riêng.

### Cách dùng

```cpp run
#include <iostream>

void countdown(int n) {             // mỗi lời gọi có một biến n riêng
    if (n == 0) return;
    countdown(n - 1);
    // n của lời gọi này vẫn nguyên sau khi lời gọi trong xong
    std::cout << n << " ";
}

int main() {
    countdown(3);
    std::cout << "\n";
}
```
```output
1 2 3
```

Vì sao in ra `1 2 3` chứ không phải `3 2 1`? Lời gọi `n = 3` dừng lại chờ `n = 2`, lời gọi đó lại chờ `n = 1`. Lời gọi trong cùng xong trước nên in trước. Ba biến `n` cùng tồn tại một lúc, trong ba frame khác nhau.

### Bên dưới

Frame không nhất thiết phải có. Compiler chỉ tạo **khi cần**: hàm nhỏ, biến ít thì mọi thứ nằm gọn trong thanh ghi, không đụng tới stack. Hàm được inline thì không có lời gọi nào, nên cũng không có frame.

### Lỗi hay gặp

**Giữ con trỏ hoặc tham chiếu tới biến cục bộ sau khi hàm kết thúc.** Frame đã trả lại, hàm được gọi tiếp theo sẽ ghi đè lên. Trả về `int&` tới biến cục bộ, hay lambda `[&]` chạy sau khi hàm xong, đều là lỗi này:

```cpp bad run asan expect=null
#include <iostream>

int* broken() {
    int x = 42;
    return &x;          // x chết khi hàm trả về
}

int main() { std::cout << *broken() << "\n"; }
```

Ở đây GCC nhìn ra lỗi nên cho hàm trả về con trỏ null, và chương trình báo đọc con trỏ null. Compiler khác có thể trả địa chỉ cũ và vẫn in 42, vì chưa ai ghi đè. Cả hai đều là UB. Cách sửa: trả về giá trị.

## 2. Lời gọi hàm

### Là gì

Gọi một hàm là nhảy sang chỗ khác trong code, làm việc, rồi quay về đúng chỗ cũ với một kết quả. Hai lệnh máy làm phần chính: `call` để đi và `ret` để về.

### Bên dưới

```diagram stack-frame
1. `main` đang chạy. `rsp` trỏ tới đỉnh frame của nó.
2. Lệnh `call` đẩy **địa chỉ trả về** lên stack rồi nhảy tới `square`.
3. `square` hạ `rsp` để có chỗ cho biến cục bộ. Cấp phát chỉ là một phép trừ.
4. Kết quả `int` được đặt vào thanh ghi `eax`.
5. `ret` lấy lại địa chỉ trả về và `rsp` trở về chỗ cũ. Không có gì bị xóa, vùng đó chỉ là hết thuộc về bạn.
```

Điểm hay bị quên là ở bước 5: dữ liệu cũ **vẫn nằm đó** cho tới khi ai khác ghi đè. Vì vậy lỗi dùng địa chỉ biến cục bộ có lúc trông như chạy đúng.

Một lời gọi tốn chừng vài nano giây: vài lệnh `mov`, `call`, `ret`. Cái mất lớn hơn là compiler không tối ưu được xuyên qua lời gọi. Vì vậy hàm nhỏ thường được **inline**: chép thân hàm vào chỗ gọi.

```cpp run asm
#include <iostream>

int square(int x) {
    int tmp = x * x;        // tmp thường nằm trong thanh ghi, không đụng stack
    return tmp;             // kết quả đi bằng eax
}

int main() {
    int r = square(2);
    std::cout << r << "\n";
}
```
```output
4
```

Bấm **Xem assembly**: `square` chỉ có một lệnh nhân và `ret`. Trong `main`, có thể bạn không thấy lệnh `call square` nào, vì compiler tính luôn ra 4.

**Backtrace lấy từ đâu?** Debugger in được "main gọi area, area gọi square" vì nó đi ngược chồng frame: đọc địa chỉ trả về của frame trên cùng, tìm ra hàm chứa địa chỉ đó, rồi lặp lại với frame bên dưới. Bản release hay thiếu vài hàm vì chúng đã bị inline, hoặc vì file không có thông tin debug (`-g`).

### Khi nào dùng

Cứ tách hàm cho dễ đọc, đừng sợ tốn lời gọi. Chỉ quan tâm khi công cụ đo cho thấy một hàm rất nhỏ bị gọi hàng trăm triệu lần mà không được inline, ví dụ gọi qua con trỏ hàm hoặc hàm ảo.

### Lỗi hay gặp

**Dựa vào thứ tự tính các đối số.** Với `f(a(), b())`, chuẩn không nói `a` hay `b` chạy trước. `f(i++, i++)` cho kết quả tùy compiler. Tách ra từng dòng nếu thứ tự quan trọng.

## 3. Truyền tham số

### Là gì

Người gọi và hàm được gọi phải thống nhất: đối số đặt ở đâu, kết quả lấy ở đâu, ai phải giữ thanh ghi nào. Bộ quy ước này gọi là **calling convention**. Hai file dịch riêng, thậm chí bằng hai compiler khác nhau, vẫn gọi được nhau là nhờ nó.

### Cách dùng

Phần bạn điều khiển là **kiểu tham số**:

| Kiểu truyền | Hàm nhận được | Nên dùng khi |
|---|---|---|
| `T` | một bản copy | kiểu nhỏ (`int`, con trỏ), hoặc cần bản riêng |
| `const T&` | địa chỉ của object gốc, chỉ đọc | object lớn, chỉ đọc |
| `T&` | địa chỉ của object gốc, sửa được | hàm cần sửa đối số |
| `T*` | địa chỉ, có thể null | đối số có thể không có |

```cpp run
#include <iostream>
#include <string>

// sửa bản copy, ngoài kia không đổi
void byValue(std::string s)      { s += "!"; }
void byRef(std::string& s)       { s += "!"; }      // sửa thẳng object gốc
// chỉ đọc, không copy
std::size_t read(const std::string& s) { return s.size(); }

int main() {
    std::string s = "hi";
    byValue(s);
    std::cout << s << " ";
    byRef(s);
    std::cout << s << " " << read(s) << "\n";
}
```
```output
hi hi! 3
```

### Bên dưới

Trên Linux và macOS x86-64 (quy ước System V):

- Sáu đối số nguyên hoặc con trỏ đầu tiên đi trong `rdi, rsi, rdx, rcx, r8, r9`.
- Tám đối số số thực đầu tiên đi trong `xmm0` tới `xmm7`.
- Phần còn lại đặt trên stack. Kết quả về bằng `rax` hoặc `xmm0`.

Windows x64 dùng quy ước khác: bốn đối số đầu ở `rcx, rdx, r8, r9`. Quy ước là một phần của ABI, nên thư viện build cho hệ này không gọi được từ hệ kia.

Struct lớn hơn 16 byte truyền theo giá trị thì phải chép cả struct lên stack. Đó là lý do object lớn nên truyền bằng `const T&`: chỉ có một địa chỉ 8 byte đi trong thanh ghi.

### Lỗi hay gặp

**Truyền object lớn theo giá trị mà không để ý.** `void f(std::vector<int> v)` copy cả mảng, kể cả một lần cấp phát heap. Thêm `const` và `&` là xong.

**Truyền `const int&` cho kiểu nhỏ.** Không sai, nhưng hàm phải đi qua địa chỉ để đọc, có khi chậm hơn truyền thẳng giá trị.

## 4. Trả về giá trị và RVO

### Là gì

Kết quả nhỏ thì trả về trong thanh ghi. Object lớn thì sao, có phải copy ra ngoài không? Không. Compiler dùng **RVO** (return value optimization): tạo object **thẳng tại chỗ của người gọi**, nên không có gì để copy.

### Cách dùng

Cứ trả về theo giá trị, đừng dùng con trỏ hay tham số đầu ra để "tránh copy":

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

Chỉ có một dòng `construct`, không có `copy`.

### Bên dưới

```diagram rvo-slot
1. `main` có sẵn chỗ cho `b` trong frame của mình.
2. Khi gọi `make`, `main` đưa kèm **địa chỉ của `b`** như một tham số ẩn.
3. `make` chạy constructor ngay trên địa chỉ đó. `b` được tạo xong mà không có object trung gian nào.
```

Có hai trường hợp, và interviewer hay hỏi chỗ khác nhau:

| | Ví dụ | Không copy có được đảm bảo? |
|---|---|---|
| RVO | `return Big();` | có, từ C++17 |
| NRVO (biến có tên) | `Big x; ... return x;` | không, nhưng compiler thường làm |

Khi NRVO không làm được, ví dụ hai nhánh trả về hai biến khác nhau, compiler dùng move, nếu không có move thì mới copy.

### Lỗi hay gặp

**Viết `return std::move(x);`.** Tưởng là nhanh hơn, thật ra chậm hơn: nó làm mất NRVO và ép phải move. Chỉ cần `return x;`. Xem bài [Move semantics](#/vi/l/move-semantics).

**Trả về `const Big`.** Chữ `const` ở kiểu trả về theo giá trị cản việc move, và không bảo vệ được gì.

## 5. Tràn stack

### Là gì

Stack có kích thước cố định, thường 8 MB cho thread chính trên Linux và 1 MB trên Windows. Dùng quá mức đó là **stack overflow** (tràn stack), chương trình bị dừng ngay.

### Bên dưới

Cuối vùng stack có một trang nhớ bị cấm truy cập, gọi là **guard page**. Frame mới lấn vào đó thì CPU báo lỗi, hệ điều hành gửi segmentation fault. Vì vậy trên màn hình bạn thường chỉ thấy chữ "Segmentation fault", không thấy chữ "stack overflow".

### Lỗi hay gặp

Có hai nguyên nhân chính.

**Đệ quy quá sâu hoặc không có điểm dừng:**

```cpp bad run asan expect=stack-overflow
int deep(int n) {
    volatile char buf[1024];
    buf[0] = static_cast<char>(n);
    return deep(n + 1) + buf[0];     // không có trường hợp dừng
}

int main() { return deep(0); }
```

Mỗi frame ở đây tốn hơn 1 KB, nên chừng tám nghìn lời gọi lồng nhau là hết 8 MB. Cách sửa: thêm điểm dừng, đổi sang vòng lặp, hoặc tự giữ một `std::vector` làm chồng thay cho đệ quy.

**Mảng cục bộ quá lớn.** `double m[2000][2000];` cần 32 MB. Chuyển dữ liệu sang heap bằng `std::vector`.

**Tăng giới hạn stack cho qua chuyện.** `ulimit -s` làm lỗi biến mất trên máy bạn, còn máy khác vẫn crash. Sửa nguyên nhân trước.

## 6. Kết hợp và so sánh

**Đi theo một lời gọi từ đầu tới cuối.** Với `int r = square(2);`:

1. `main` đặt 2 vào `edi` (**truyền tham số**).
2. `call` cất địa chỉ trả về rồi nhảy (**lời gọi hàm**).
3. `square` lấy chỗ cho biến cục bộ nếu thanh ghi không đủ (**stack frame**).
4. Kết quả vào `eax`, `ret` quay về (**trả về giá trị**).
5. `main` chép `eax` vào `r`.

Kết quả là object lớn thì bước 1 có thêm địa chỉ của chỗ nhận, và bước 4 không phải chép gì (**RVO**).

**Stack và heap:**

| | Stack | Heap |
|---|---|---|
| Cấp phát | trừ một thanh ghi | tìm khối trống, có thể phải khóa |
| Giải phóng | tự động, khi hàm xong | `delete` hoặc smart pointer |
| Kích thước | biết lúc biên dịch, vài MB | lúc chạy, tới mức RAM cho phép |
| Cache | hầu như luôn nóng | tùy nơi cấp phát |
| Giữa các thread | mỗi thread một stack | dùng chung |
| Lỗi điển hình | tràn stack, địa chỉ treo | rò rỉ, double free, phân mảnh |

**Đệ quy hay vòng lặp?** Cùng tính tổng 1 tới n, bản đệ quy tốn O(n) bộ nhớ stack, bản lặp tốn O(1):

```cpp run
#include <iostream>

// n frame chồng lên nhau
long long sumRec(int n) { return n == 0 ? 0 : n + sumRec(n - 1); }

long long sumLoop(int n) {
    long long s = 0;
    for (int i = 1; i <= n; ++i) s += i;  // một frame duy nhất
    return s;
}

int main() {
    std::cout << sumRec(1000) << " " << sumLoop(1000) << "\n";
}
```
```output
500500 500500
```

Đệ quy hợp với dữ liệu có dạng cây, nơi độ sâu nhỏ. Dữ liệu dạng danh sách dài thì dùng vòng lặp.

**Compiler có tự đổi đệ quy thành vòng lặp không?** Có khi có. Nếu lời gọi đệ quy là **việc cuối cùng** của hàm (*tail call*), frame hiện tại không còn cần nữa, nên với `-O2` compiler thường dùng lại nó và hàm chạy như một vòng lặp. Nhưng chuẩn C++ không hứa điều này, bản `-O0` không làm, và chỉ cần một biến cục bộ có destructor là lời gọi không còn nằm cuối. Vì vậy đừng viết hàm chỉ sống được nhờ tối ưu: hãy tự viết vòng lặp.

**Quy tắc nhớ:** biến nhỏ để trên stack, object lớn truyền bằng `const T&`, trả về luôn theo giá trị, và không bao giờ để địa chỉ của biến cục bộ sống lâu hơn hàm.

## 7. Câu hỏi phỏng vấn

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

## 8. Trước khi vào phòng phỏng vấn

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
