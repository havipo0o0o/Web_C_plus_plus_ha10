# Smart pointer
@hook Smart pointer là con trỏ biết tự `delete`. Có ba loại, khác nhau ở một câu hỏi: ai sở hữu object?

## Tổng quan

Với con trỏ thô, bạn phải nhớ gọi `delete` đúng một lần. Quên thì rò rỉ, gọi hai lần thì crash. Smart pointer gọi `delete` giúp bạn trong destructor của nó, nên dù hàm `return` sớm hay có exception thì object vẫn được hủy.

```map
unique_ptr :: Một chủ duy nhất. Dùng mặc định.
shared_ptr :: Nhiều chủ cùng giữ. Chủ cuối cùng hủy object.
weak_ptr :: Không phải chủ. Chỉ đứng nhìn xem object còn sống không.
```

Cả ba nằm trong `<memory>`. Hãy học lần lượt: hiểu `unique_ptr` rồi thì `shared_ptr` chỉ thêm một bộ đếm, còn `weak_ptr` sinh ra để sửa một lỗi của `shared_ptr`.

## 1. unique_ptr

### Là gì

Con trỏ có **đúng một chủ**. Khi chủ hết đời, object bị hủy theo. Vì chỉ được có một chủ nên không copy được, chỉ **chuyển quyền** cho người khác bằng `std::move`.

```diagram unique-move
1. `a` sở hữu object trên heap.
2. `b = std::move(a)`: quyền sở hữu sang `b`. `a` thành rỗng, object không bị copy.
3. `b` hết phạm vi: destructor của `b` gọi `delete`.
```

### Cách dùng

```cpp run
#include <iostream>
#include <memory>

struct Dog {
    ~Dog() { std::cout << "bye\n"; }
    void bark() { std::cout << "woof\n"; }
};

int main() {
    auto a = std::make_unique<Dog>();    // tạo object
    a->bark();                           // dùng như con trỏ thường

    auto b = std::move(a);               // chuyển quyền sang b
    std::cout << (a == nullptr) << "\n"; // a giờ rỗng
}                                        // b hết đời, Dog bị hủy
```
```output
woof
1
bye
```

Các thao tác hay dùng:

| Viết | Ý nghĩa |
|---|---|
| `*p`, `p->x` | dùng object |
| `p.get()` | lấy con trỏ thô, vẫn giữ quyền sở hữu |
| `p.reset()` | hủy object ngay |
| `p.release()` | thôi sở hữu, trả con trỏ thô, **bạn** phải tự `delete` |

### Bên dưới

`unique_ptr` chỉ chứa đúng một con trỏ, nên `sizeof` là 8 byte như con trỏ thô. `p->x` biên dịch ra cùng lệnh máy. Vì vậy nó gần như miễn phí.

### Khi nào dùng

- **Mặc định**, mỗi khi cần object trên heap.
- Hàm tạo object: trả về `unique_ptr<T>`.
- Hàm nhận luôn quyền sở hữu: nhận `unique_ptr<T>` theo giá trị. Hàm chỉ dùng nhờ thì nhận `T&`.

### Lỗi hay gặp

**Bọc một con trỏ thô hai lần.** Hai `unique_ptr` cùng tưởng mình là chủ, nên `delete` hai lần:

```cpp bad
int* raw = new int(1);
std::unique_ptr<int> a(raw);
std::unique_ptr<int> b(raw);      // double free khi cả hai hết đời
```

Dùng `make_unique` thì không có con trỏ thô nào để bọc nhầm.

**Dùng tiếp sau khi move.** `a` đã là `nullptr`, nên `a->bark()` là lỗi.

## 2. shared_ptr

### Là gì

Con trỏ có **nhiều chủ**. Mỗi lần copy là thêm một chủ. Có một bộ đếm số chủ; khi về 0 thì object bị hủy.

### Cách dùng

```cpp run
#include <iostream>
#include <memory>

struct Dog { ~Dog() { std::cout << "bye\n"; } };

int main() {
    auto a = std::make_shared<Dog>();
    std::cout << a.use_count() << "\n";      // 1 chủ
    {
        auto b = a;                          // copy: thêm một chủ
        std::cout << a.use_count() << "\n";  // 2
    }                                        // b đi, object vẫn sống
    std::cout << a.use_count() << "\n";      // 1
}                                            // chủ cuối cùng đi
```
```output
1
2
1
bye
```

### Bên dưới

```diagram shared-ptr
1. `shared_ptr` gồm hai con trỏ: tới object và tới **control block** chứa các bộ đếm.
2. Copy: thêm một chủ, `strong` tăng một, bằng thao tác atomic.
3. `b` thôi giữ, `strong` về 1. `weak_ptr` chỉ tăng `weak`, không giữ object sống.
4. Chủ cuối cùng đi: `strong` về 0, object bị hủy **ngay**. Control block còn lại tới khi `weak` cũng về 0.
```

- Kích thước 16 byte, gấp đôi `unique_ptr`.
- Mỗi lần copy phải tăng bộ đếm bằng lệnh atomic, chậm hơn copy một con trỏ.
- `make_shared<T>()` gộp object và control block vào **một** lần cấp phát. `shared_ptr<T>(new T)` cần hai lần.

### Khi nào dùng

Khi thật sự **không biết ai sống lâu nhất**, ví dụ một tấm ảnh nhiều cửa sổ cùng hiển thị. Nếu chỉ ra được một chủ rõ ràng thì dùng `unique_ptr`.

### Lỗi hay gặp

**Hai control block cho một object.** `shared_ptr<T> a(p); shared_ptr<T> b(p);` tạo hai bộ đếm riêng, nên double free. Muốn thêm chủ thì copy từ `a`. Trong hàm thành viên cần `shared_ptr` tới chính mình thì kế thừa `std::enable_shared_from_this`.

**Tưởng là an toàn đa luồng.** Chỉ **bộ đếm** an toàn. Dữ liệu bên trong object thì không, vẫn cần mutex. Hai thread cùng ghi vào một biến `shared_ptr` cũng là data race.

**Vòng tham chiếu.** Hai object giữ nhau thì bộ đếm không bao giờ về 0. Đây là lý do có `weak_ptr`.

## 3. weak_ptr

### Là gì

Con trỏ **quan sát** object của `shared_ptr` mà không làm chủ: không tăng số chủ, không giữ object sống. Muốn dùng object thì phải hỏi "còn sống không?" bằng `lock()`.

### Cách dùng

```cpp run
#include <iostream>
#include <memory>

int main() {
    std::weak_ptr<int> w;
    {
        auto s = std::make_shared<int>(42);
        w = s;                                   // không tăng số chủ
        if (auto p = w.lock())                   // còn sống: nhận được shared_ptr
            std::cout << *p << "\n";
    }                                            // s đi, object bị hủy
    std::cout << (w.lock() == nullptr) << "\n";  // đã chết: nhận nullptr
}
```
```output
42
1
```

### Bên dưới

`weak_ptr` trỏ tới cùng control block và tăng bộ đếm `weak`. Object chết khi `strong` về 0, nhưng control block được giữ lại, nhờ đó `lock()` vẫn đọc được "đã chết" một cách an toàn.

### Khi nào dùng

**Cắt vòng tham chiếu.** Cha giữ con bằng `shared_ptr`, con trỏ ngược về cha bằng `weak_ptr`.

```diagram weak-cycle
1. A giữ B, B giữ A, đều bằng `shared_ptr`. Từ ngoài còn `main` giữ A.
2. `main` thôi giữ. Mỗi object vẫn còn một chủ là object kia, nên không ai bị hủy: **rò rỉ**.
3. Đổi chiều B → A thành `weak_ptr`. Bây giờ A chỉ có một chủ là `main`.
4. `main` thôi giữ: A bị hủy, kéo theo B. Hết rò rỉ.
```

Hai chỗ khác hay gặp: cache (giữ object nếu còn ai dùng) và danh sách người nghe sự kiện.

### Lỗi hay gặp

**Vòng tham chiếu quên đổi sang weak_ptr.** Chạy thử để thấy công cụ báo rò rỉ:

```cpp bad run asan expect=LeakSanitizer
#include <memory>

struct Node {
    std::shared_ptr<Node> next;
    std::shared_ptr<Node> prev;         // phải là weak_ptr
};

int main() {
    auto a = std::make_shared<Node>();
    auto b = std::make_shared<Node>();
    a->next = b;
    b->prev = a;
}                                       // mỗi bên giữ bên kia sống
```

**Gọi `expired()` rồi mới `lock()`.** Giữa hai lệnh, thread khác có thể hủy object. Chỉ dùng một bước: `if (auto p = w.lock())`.

## 4. Kết hợp và so sánh

Giờ bạn đã biết từng loại, đặt cạnh nhau:

| | `unique_ptr` | `shared_ptr` | `weak_ptr` |
|---|---|---|---|
| Số chủ | một | nhiều | không phải chủ |
| Kích thước | 8 byte | 16 byte | 16 byte |
| Copy | không được | tăng bộ đếm | tăng `weak` |
| Giữ object sống | có | có | không |
| Lấy object | `*p` | `*p` | `lock()` trước |

**Chọn thế nào?** Đi từ trên xuống, dừng ở cái đầu tiên đủ dùng:

1. Không cần heap: để object trên stack.
2. Một chủ rõ ràng: `unique_ptr`.
3. Nhiều chủ thật sự: `shared_ptr`.
4. Chỉ cần nhìn, hoặc cắt vòng: `weak_ptr`.

**Dùng cả ba cùng lúc.** Phòng là chủ duy nhất của cái bàn, hai người cùng giữ một căn phòng, và cái bàn chỉ nhìn ngược về phòng:

```cpp run
#include <iostream>
#include <memory>
#include <string>

struct Room;
struct Desk { std::weak_ptr<Room> room; };              // nhìn ngược, không giữ
struct Room {
    std::string name;
    std::unique_ptr<Desk> desk;                         // một chủ
    ~Room() { std::cout << name << " closed\n"; }
};

int main() {
    auto ann = std::make_shared<Room>();                // nhiều chủ
    ann->name = "R1";
    ann->desk = std::make_unique<Desk>();
    ann->desk->room = ann;
    auto bob = ann;
    ann.reset();                                        // còn bob nên phòng vẫn mở
    std::cout << bob->desk->room.lock()->name << " open\n";
}
```
```output
R1 open
R1 closed
```

## 5. Câu hỏi phỏng vấn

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

## 6. Trước khi vào phòng phỏng vấn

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
