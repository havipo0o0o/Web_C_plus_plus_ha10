# Smart pointer
@hook Smart pointer trả lời câu hỏi "ai chịu trách nhiệm hủy object này?" bằng kiểu dữ liệu. Phần hay bị hỏi sâu là control block của `shared_ptr` và chuyện đa luồng.

## 1. Định nghĩa và cách hoạt động

- `std::unique_ptr<T>`: **một** chủ. Không copy, chỉ move.
- `std::shared_ptr<T>`: **nhiều** chủ, đếm số chủ. Chủ cuối cùng hủy object.
- `std::weak_ptr<T>`: quan sát object của `shared_ptr` mà không giữ nó sống. Muốn dùng phải `lock()`.

```diagram shared-ptr
1. `shared_ptr` gồm hai con trỏ: tới object và tới **control block** chứa các bộ đếm.
2. Copy: thêm một chủ, `strong` tăng một, bằng thao tác atomic.
3. `b` thôi giữ, `strong` về 1. `weak_ptr` chỉ tăng `weak`, không giữ object sống.
4. Chủ cuối cùng đi: `strong` về 0, object bị hủy **ngay**. Control block còn lại tới khi `weak` cũng về 0, nhờ vậy `lock()` biết object đã chết.
```

```cpp run
#include <iostream>
#include <memory>

struct T {
    ~T() { std::cout << "~T "; }
};

int main() {
    std::cout << sizeof(std::unique_ptr<T>) << " " << sizeof(std::shared_ptr<T>) << "\n";

    auto a = std::make_shared<T>();
    std::weak_ptr<T> w = a;
    auto b = a;
    std::cout << a.use_count() << " ";
    b.reset();
    std::cout << a.use_count() << " ";
    a.reset();                                         // chủ cuối cùng
    std::cout << (w.lock() == nullptr) << "\n";
}
```
```output
8 16
2 1 ~T 1
```

### Bên dưới: `unique_ptr` không tốn gì

Với deleter mặc định, `unique_ptr` chỉ là một con trỏ. Dùng `*p` hay `p->x` biên dịch ra cùng lệnh với con trỏ thô.

### Bên dưới: `make_shared` khác `shared_ptr(new T)`

| | `shared_ptr<T>(new T)` | `make_shared<T>()` |
|---|---|---|
| Số lần cấp phát | 2: object, control block | 1: gộp chung |
| Cache | hai nơi | liền nhau |
| Trả bộ nhớ của object | khi `strong` về 0 | khi **cả** `weak` cũng về 0 |
| Deleter riêng | được | không |

## 2. Cách dùng và lưu ý

- Mặc định `unique_ptr`. Chỉ dùng `shared_ptr` khi thật sự không biết ai sống lâu nhất.
- Hàm chỉ **dùng** object thì nhận `T&` hoặc `T*`, không nhận smart pointer.
- Hàm **lấy quyền sở hữu** thì nhận `unique_ptr<T>` theo giá trị.
- Factory trả `unique_ptr`: người nhận có thể đổi sang `shared_ptr` nếu cần.

### Lỗi 1: vòng tham chiếu

```cpp bad run asan expect=LeakSanitizer
#include <iostream>
#include <memory>

struct Node {
    std::shared_ptr<Node> next;
    std::shared_ptr<Node> prev;         // phải là weak_ptr
    ~Node() { std::cout << "never printed\n"; }
};

int main() {
    auto a = std::make_shared<Node>();
    auto b = std::make_shared<Node>();
    a->next = b;
    b->prev = a;
}                                       // mỗi bên giữ bên kia sống
```

Quy tắc: cha giữ con bằng `shared_ptr`/`unique_ptr`, con trỏ ngược về cha bằng `weak_ptr` hoặc con trỏ thô.

### Lỗi 2: hai control block cho một object

`shared_ptr<T> a(p); shared_ptr<T> b(p);` tạo hai bộ đếm độc lập, nên double free. Chỉ bọc con trỏ thô **một lần**, ngay khi `new`. Trong hàm thành viên cần `shared_ptr` tới chính mình thì kế thừa `std::enable_shared_from_this` và gọi `shared_from_this()`.

### Lỗi 3: tưởng `shared_ptr` làm object an toàn đa luồng

- Bộ đếm là atomic: hai thread copy hai `shared_ptr` **khác nhau** cùng trỏ một object thì an toàn.
- Hai thread cùng ghi vào **một** biến `shared_ptr` là data race. Dùng `std::atomic<std::shared_ptr<T>>` (C++20) hoặc mutex.
- Dữ liệu bên trong object: hoàn toàn không được bảo vệ.

### Lỗi 4: kiểm tra `expired()` rồi mới `lock()`

Giữa hai lệnh, object có thể chết ở thread khác. Chỉ gọi `if (auto p = w.lock())`.

## 3. So sánh

| | `unique_ptr` | `shared_ptr` | `weak_ptr` | con trỏ thô |
|---|---|---|---|---|
| Sở hữu | một | chung | không | không nên |
| Kích thước | 8 | 16 | 16 | 8 |
| Copy | không | tăng bộ đếm atomic | tăng `weak` | rẻ |
| Giữ object sống | có | có | không | không |
| Biết object đã chết | | | `lock()` trả null | không |
| Dùng cho mảng | `unique_ptr<T[]>` | từ C++17 | | |

**Quy tắc chọn:** object trên stack → `unique_ptr` → `shared_ptr`. Dừng ở cái đầu tiên đủ dùng.

## 4. Câu hỏi phỏng vấn

### [sm-three] [fresher] Kể ba loại smart pointer và khi nào dùng.
@short
unique_ptr là sở hữu duy nhất, không tốn thêm gì so với con trỏ thô, em dùng làm mặc định. shared_ptr là sở hữu chung có đếm tham chiếu, dùng khi nhiều nơi cùng giữ và không biết ai xong cuối cùng. weak_ptr quan sát object của shared_ptr mà không giữ nó sống, dùng để phá vòng tham chiếu và làm cache.
@detail
Nên kèm một ví dụ mỗi loại: `unique_ptr` cho object tạo từ factory; `shared_ptr` cho cấu hình được nhiều tác vụ bất đồng bộ dùng; `weak_ptr` cho danh sách observer.
@follow auto_ptr thì sao? :: Đã bị loại khỏi C++17. Copy của nó thực chất là move, gây lỗi khi để trong container.
@trap Nói "dùng shared_ptr cho mọi thứ cho an toàn".
@key
- unique_ptr mặc định
- shared_ptr đếm tham chiếu
- weak_ptr phá vòng

### [sm-unique-move] [fresher] Vì sao unique_ptr không copy được? Truyền vào hàm thế nào?
@short
Vì copy sẽ tạo ra hai chủ và object bị xóa hai lần. Muốn chuyển quyền sở hữu thì dùng std::move, sau đó con trỏ cũ thành null. Nếu hàm chỉ dùng object thì truyền tham chiếu, bằng *p, còn nếu hàm nhận quyền sở hữu thì để tham số là unique_ptr theo giá trị.
@detail
Trả `unique_ptr` từ hàm không cần `std::move`: biến cục bộ được move tự động.
@follow const unique_ptr<T>& làm tham số có nên không? :: Không. Nó bắt nơi gọi phải có unique_ptr mà hàm không được lợi gì. Dùng const T& hoặc const T*.
@trap Dùng `p.get()` rồi tạo một unique_ptr khác từ đó.
@key
- một chủ duy nhất
- std::move chuyển quyền
- hàm chỉ dùng thì nhận T&

### [sm-control] [junior] shared_ptr đếm tham chiếu thế nào? Bộ đếm nằm ở đâu?
@short
Bộ đếm nằm trong control block trên heap, dùng chung giữa các bản copy. Nó gồm số chủ, số weak_ptr và deleter. Copy thì tăng số chủ bằng thao tác atomic, hủy thì giảm; về 0 thì hủy object. Vì vậy shared_ptr to gấp đôi con trỏ thô, một con trỏ tới object và một tới control block.
@detail
Move `shared_ptr` không đụng bộ đếm, nên rẻ hơn copy. Truyền xuống hàm chỉ để dùng thì nhận `const T&`, khỏi phải tăng giảm.
@follow Vì sao không để bộ đếm trong object? :: Để dùng được với mọi kiểu có sẵn. Đặt trong object gọi là intrusive pointer, nhanh hơn nhưng phải sửa class.
@trap Nói bộ đếm là biến static trong class.
@key
- control block trên heap
- tăng giảm atomic
- hai con trỏ, 16 byte

### [sm-weak] [junior] weak_ptr giải quyết vấn đề gì?
@short
Hai object giữ shared_ptr tới nhau thì bộ đếm không bao giờ về 0, nên bị rò rỉ. Đổi một chiều thành weak_ptr thì vòng bị phá, vì weak_ptr không giữ object sống. Khi cần dùng thì gọi lock: trả về shared_ptr nếu object còn, hoặc null nếu đã hủy.
@detail
Chỗ dùng khác: cache không muốn giữ dữ liệu sống mãi, và callback cần kiểm tra object còn tồn tại không trước khi gọi.
@follow lock có an toàn khi thread khác đang hủy object không? :: Có. lock tăng bộ đếm bằng thao tác atomic và chỉ khi nó chưa về 0.
@trap Nói dùng được weak_ptr trực tiếp bằng `->`.
@key
- vòng tham chiếu
- không giữ object sống
- lock trả null nếu đã chết

### [sm-make] [middle] Vì sao nên dùng make_shared? Khi nào không nên?
@short
make_shared cấp phát object và control block trong một lần, nên nhanh hơn và cache tốt hơn, lại không viết new. Không nên dùng khi cần deleter riêng, hoặc khi object lớn mà có weak_ptr sống lâu: vì chung một khối nên bộ nhớ của object chỉ được trả khi weak_ptr cuối cùng mất.
@detail
Lý do cũ về an toàn exception, `f(shared_ptr<A>(new A), shared_ptr<B>(new B))`, không còn từ C++17, vì việc tính mỗi tham số không chen vào nhau nữa.
@follow make_unique có lợi gì so với new? :: Không có lợi về cấp phát, chủ yếu là gọn và không để lộ new. Nó dùng được từ C++14.
@trap Nói destructor cũng bị trì hoãn tới khi hết weak_ptr. Destructor chạy ngay, chỉ bộ nhớ là chưa trả.
@key
- một lần cấp phát
- cache tốt hơn
- weak_ptr giữ bộ nhớ, deleter riêng

### [sm-thread] [middle] shared_ptr có an toàn đa luồng không?
@short
Chỉ một phần. Bộ đếm là atomic, nên mỗi thread giữ một bản copy riêng thì tăng giảm an toàn, và object được hủy đúng một lần. Nhưng hai thread cùng ghi vào một biến shared_ptr là data race. Còn dữ liệu bên trong object thì phải tự khóa như bình thường.
@detail
Giảm bộ đếm dùng thứ tự release, và lần về 0 dùng acquire, để mọi thay đổi của các thread khác được thấy trước khi hủy.
@follow Chi phí của atomic ở đây có đáng kể không? :: Vài nano giây khi một thread dùng, nhưng nhiều thread cùng copy một shared_ptr thì tranh nhau một cache line và chậm rõ rệt.
@trap Trả lời gọn "có, vì bộ đếm atomic".
@key
- bộ đếm an toàn
- cùng một biến shared_ptr thì không
- dữ liệu bên trong phải tự khóa

### [sm-deleter] [senior] Custom deleter dùng để làm gì? Ảnh hưởng kích thước thế nào?
@short
Để quản lý tài nguyên không phải trả bằng delete, như FILE, socket, handle của thư viện C. Với unique_ptr, deleter là một phần của kiểu: struct rỗng thì không tốn chỗ, còn con trỏ hàm thì tốn thêm 8 byte. Với shared_ptr, deleter nằm trong control block nên không đổi kiểu cũng không đổi kích thước.
@detail
Mẫu tốt nhất:

`struct FileCloser { void operator()(std::FILE* f) const { std::fclose(f); } };`

`using File = std::unique_ptr<std::FILE, FileCloser>;`

`unique_ptr` không gọi deleter khi con trỏ là null.
@follow Vì sao shared_ptr<Base>(new Derived) hủy đúng dù Base không có destructor ảo? :: Vì control block nhớ deleter của kiểu Derived từ lúc tạo. unique_ptr<Base> thì không, nên cần destructor ảo.
@trap Dùng `std::function` làm deleter của unique_ptr, tốn 32 byte cho mỗi con trỏ.
@key
- FILE, socket, API C
- unique_ptr: thuộc kiểu, struct rỗng không tốn
- shared_ptr: trong control block

### [sm-design] [senior] Trong một dự án dùng shared_ptr khắp nơi, bạn thấy vấn đề gì?
@short
Khó biết ai thật sự sở hữu và khi nào object chết, dễ có vòng tham chiếu, destructor chạy ở thread hoặc thời điểm bất ngờ, và copy tốn thao tác atomic. Em bắt đầu từ việc xác định chủ thật của mỗi object, đổi sang unique_ptr ở chủ và tham chiếu ở nơi dùng. shared_ptr chỉ giữ lại ở ranh giới bất đồng bộ.
@detail
Dấu hiệu dễ sửa trước: tham số `shared_ptr<T>` theo giá trị ở hàm chỉ đọc. Đổi thành `const T&` là giảm ngay hàng loạt thao tác atomic.
@follow Destructor chạy ở thread không mong muốn thì sao? :: Có thể làm nghẽn thread thời gian thực hoặc giao diện. Có thể chuyển việc hủy sang một thread riêng bằng hàng đợi hoặc deleter riêng.
@trap Nói shared_ptr là "garbage collector của C++" nên không sao.
@key
- sở hữu không rõ
- vòng tham chiếu, hủy bất ngờ
- unique_ptr + tham chiếu
- giữ lại ở ranh giới bất đồng bộ

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Mặc định `unique_ptr`, không tốn thêm gì.
2. `shared_ptr` = hai con trỏ, control block trên heap, bộ đếm atomic.
3. Bộ đếm an toàn đa luồng, object thì không.
4. Vòng tham chiếu: đổi một chiều sang `weak_ptr`.
5. Hàm chỉ dùng object thì nhận `T&`, không nhận smart pointer.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| ownership | ÂU-nờ-síp | unique_ptr expresses exclusive ownership. |
| reference count | RE-frần(s) cao(nt) | The reference count is updated atomically. |
| control block | cờn-TRÂUL blốc | The control block lives on the heap. |
| cycle | SAI-cồ | A weak_ptr breaks the reference cycle. |
| deleter | đi-LI-tờ | I use a custom deleter to close the file. |

**Đọc thêm:** [std::unique_ptr](https://en.cppreference.com/w/cpp/memory/unique_ptr) · [std::shared_ptr](https://en.cppreference.com/w/cpp/memory/shared_ptr) · [Core Guidelines: Smart pointers](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-resource)
