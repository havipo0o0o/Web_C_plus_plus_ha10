# SOLID và design pattern
@hook Interviewer không cần bạn thuộc 23 pattern. Họ muốn nghe bạn gặp vấn đề gì, vì sao chọn cách đó, và cái giá phải trả. Bài này tập trung vào những pattern hay dùng trong C++ và các bẫy về vòng đời object.

## 1. Định nghĩa và cách hoạt động

**SOLID** là năm nguyên tắc để code dễ thay đổi:

| Chữ | Nguyên tắc | Nói đơn giản |
|---|---|---|
| **S** | Single responsibility | mỗi class chỉ có một lý do để sửa |
| **O** | Open/closed | thêm tính năng bằng code mới, ít sửa code cũ |
| **L** | Liskov substitution | class con dùng được ở mọi nơi cần class cha, không phá lời hứa của cha |
| **I** | Interface segregation | nhiều giao diện nhỏ hơn một giao diện to |
| **D** | Dependency inversion | phụ thuộc vào giao diện, không vào class cụ thể |

**Design pattern** là tên gọi chung cho lời giải của những vấn đề hay lặp lại.

```diagram dependency-inversion
1. `OrderService` tự tạo `MySqlStore`: muốn đổi hay test đều phải sửa nó.
2. Tách một giao diện `Store`. Mũi tên phụ thuộc đảo chiều về phía giao diện.
3. **Dependency injection**: nơi khởi động chương trình chọn class thật rồi truyền vào.
4. Khi test, truyền bản giả vào. `OrderService` không biết và không cần sửa.
```

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <vector>

struct Store {                                   // giao diện
    virtual ~Store() = default;
    virtual void save(const std::string& order) = 0;
};

class OrderService {
public:
    explicit OrderService(Store& store) : store_(store) {}   // truyền vào, không tự tạo
    void place(const std::string& item) { store_.save("order:" + item); }
private:
    Store& store_;
};

struct FakeStore : Store {                       // dùng khi test
    std::vector<std::string> saved;
    void save(const std::string& order) override { saved.push_back(order); }
};

int main() {
    FakeStore fake;
    OrderService service(fake);
    service.place("book");
    std::cout << fake.saved.size() << " " << fake.saved[0] << "\n";
}
```
```output
1 order:book
```

### Singleton kiểu Meyers

```cpp run
#include <iostream>

class Config {
public:
    static Config& instance() {
        static Config c;               // tạo ở lần gọi đầu, an toàn đa luồng từ C++11
        return c;
    }
    Config(const Config&) = delete;
    Config& operator=(const Config&) = delete;
    int volume = 5;
private:
    Config() { std::cout << "created\n"; }
};

int main() {
    Config::instance().volume = 7;
    std::cout << Config::instance().volume << "\n";
}
```
```output
created
7
```

### Bên dưới: cái giá của sự linh hoạt

Giao diện bằng hàm ảo thêm một con trỏ vtable cho mỗi object và một lần gọi gián tiếp, khó inline. Thường không đáng kể. Trong vòng lặp nóng, hãy cân nhắc chọn kiểu lúc biên dịch bằng template, hoặc `std::variant`.

## 2. Cách dùng và lưu ý

- **Factory**: nơi gọi không cần biết class cụ thể. Trả về `std::unique_ptr<Base>`.
- **Strategy**: đổi thuật toán khi đang chạy. Trong C++ hiện đại, thường chỉ cần `std::function`.
- **Observer**: báo cho nhiều bên khi có sự kiện.
- **RAII, pimpl, CRTP**: pattern riêng của C++, hay được hỏi hơn cả sách GoF.
- Chỉ thêm pattern khi có vấn đề thật. Một `if` rõ ràng tốt hơn một factory có đúng một class.

### Lỗi 1: observer trỏ tới object đã hủy

Danh sách giữ con trỏ thô, người nghe bị hủy mà quên gỡ: lần báo sau là use-after-free. Cho người nghe giữ một object kết nối kiểu RAII tự gỡ khi hủy, hoặc giữ `weak_ptr` và `lock()` trước khi gọi.

### Lỗi 2: sửa danh sách trong lúc đang báo

Người nghe tự gỡ mình ngay trong callback làm iterator mất hiệu lực. Duyệt trên bản copy.

### Lỗi 3: vi phạm Liskov

Ví dụ kinh điển: `Square` kế thừa `Rectangle`, và `setWidth` âm thầm đổi cả chiều cao. Code đang đúng với `Rectangle` sẽ sai. "Là một" trong toán không có nghĩa là kế thừa được trong code.

### Lỗi 4: singleton ở khắp nơi

Phụ thuộc bị giấu, test ảnh hưởng lẫn nhau, và thứ tự hủy dễ sai. Tạo một object trong `main` rồi truyền xuống.

## 3. So sánh

| | Vấn đề giải quyết | Cách làm trong C++ hiện đại |
|---|---|---|
| Factory | tạo object mà không biết class cụ thể | hàm trả `unique_ptr`, map tên → hàm tạo |
| Strategy | đổi cách làm khi đang chạy | `std::function`, hoặc template |
| Observer | báo cho nhiều bên | signal/slot, kết nối RAII |
| Decorator | thêm hành vi mà không sửa class | bọc quanh cùng một giao diện |
| Adapter | dùng thư viện có giao diện khác | class bọc |
| Visitor | thêm phép toán cho một nhóm kiểu cố định | `std::variant` với `std::visit` |
| Pimpl | giảm phụ thuộc biên dịch, giữ ABI | `unique_ptr<Impl>` |

| | Kế thừa | Ghép object (composition) |
|---|---|---|
| Quan hệ | là một | có một |
| Độ dính | chặt, lúc biên dịch | lỏng, đổi được khi chạy |
| Dùng khi | cần đa hình thật sự | mọi trường hợp còn lại |

| | Dependency injection | Singleton |
|---|---|---|
| Phụ thuộc | thấy ở constructor | bị giấu trong thân hàm |
| Test | truyền bản giả | khó thay |
| Giá | phải truyền qua nhiều lớp | |

## 4. Câu hỏi phỏng vấn

### [sp-solid] [fresher] SOLID là gì?
@short
Là năm nguyên tắc thiết kế: mỗi class một trách nhiệm; mở để mở rộng, đóng với sửa đổi; class con thay được class cha; giao diện nhỏ gọn; và phụ thuộc vào giao diện thay vì class cụ thể. Mục đích chung là khi yêu cầu đổi thì phải sửa ít chỗ. Em hay dùng nhất là nguyên tắc đầu và nguyên tắc cuối.
@detail
Hãy chuẩn bị một ví dụ của chính bạn cho ít nhất hai nguyên tắc. Interviewer gần như luôn hỏi tiếp "ví dụ?".
@follow Dependency inversion khác dependency injection thế nào? :: Inversion là nguyên tắc: phụ thuộc vào giao diện. Injection là kỹ thuật: truyền phụ thuộc từ ngoài vào, thường qua constructor.
@trap Đọc thuộc năm cái tên mà không có ví dụ.
@key
- năm nguyên tắc
- mục đích: dễ thay đổi
- ví dụ của mình

### [sp-singleton] [fresher] Viết Singleton an toàn đa luồng trong C++.
@short
Em dùng kiểu Meyers: hàm static trả về tham chiếu tới một biến static cục bộ. Từ C++11, việc khởi tạo biến này an toàn khi nhiều thread cùng gọi. Constructor để private, copy và gán thì xóa. Nó chỉ an toàn lúc tạo; dữ liệu bên trong vẫn phải tự đồng bộ.
@detail
Không cần double-checked locking tự viết. Bản cũ không dùng atomic là sai vì lệnh có thể bị đổi thứ tự.
@follow Nhược điểm của singleton? :: Là trạng thái toàn cục: phụ thuộc bị giấu, khó test, và có thể bị dùng sau khi đã hủy lúc chương trình thoát.
@trap Viết if (!p) p = new … không có đồng bộ.
@key
- static cục bộ
- C++11 an toàn khi khởi tạo
- private, delete copy
- dữ liệu vẫn cần khóa

### [sp-factory] [junior] Factory pattern là gì? Trong C++ nên trả về kiểu gì?
@short
Là hàm hoặc class chuyên tạo object, để nơi gọi chỉ biết giao diện mà không biết class cụ thể. Em trả về unique_ptr của class cha, vì nó nói rõ người gọi sở hữu object, và chuyển sang shared_ptr được nếu cần. Class cha phải có destructor ảo.
@detail
Bản mở rộng: map từ tên sang hàm tạo, để module mới tự đăng ký mà không sửa factory.
@follow Khi nào không cần factory? :: Khi chỉ có một class và không định thay. Lúc đó make_unique trực tiếp dễ đọc hơn.
@trap Trả về con trỏ thô mà không nói ai phải xóa.
@key
- tách việc tạo
- unique_ptr của lớp cha
- destructor ảo

### [sp-composition] [junior] Vì sao nói "ưu tiên composition hơn inheritance"?
@short
Vì kế thừa tạo ràng buộc chặt nhất: class con phụ thuộc cả vào chi tiết của class cha, và quan hệ đó cố định lúc biên dịch. Ghép object thì chỉ dùng qua giao diện công khai, và đổi được khi đang chạy. Em dùng kế thừa khi thật sự cần đa hình và class con giữ đúng lời hứa của class cha, không dùng chỉ để lấy lại code.
@detail
Ví dụ: kế thừa `std::vector` để thêm một hàm là không nên, vì nó không có destructor ảo và mọi hàm của nó đều lộ ra.
@follow Cho ví dụ kế thừa làm bùng nổ số class. :: Nút có viền, có thanh cuộn, có bóng: kết hợp bằng kế thừa cần tám class. Dùng Decorator hoặc ghép thì chỉ cần ba phần.
@trap Nói "không bao giờ dùng kế thừa".
@key
- ràng buộc chặt
- đổi lúc chạy
- kế thừa để có đa hình, không phải lấy lại code

### [sp-observer] [middle] Cài Observer trong C++ cần chú ý gì?
@short
Vấn đề chính là vòng đời: người nghe có thể bị hủy trước, và con trỏ thô trong danh sách thành dangling. Em trả về một object kết nối kiểu RAII, tự gỡ khi bị hủy, hoặc giữ weak_ptr và lock trước khi gọi. Ngoài ra callback có thể tự gỡ mình, nên phải duyệt trên bản copy, và nếu nhiều thread thì không giữ khóa khi gọi callback.
@detail
Subject cũng có thể bị hủy trước người nghe, nên object kết nối phải giữ `weak_ptr` tới danh sách, không phải con trỏ thô.
@follow Vì sao không giữ shared_ptr tới người nghe? :: Vì khi đó danh sách giữ người nghe sống mãi, và nếu người nghe cũng giữ subject thì thành vòng tham chiếu, gây leak.
@trap Chỉ vẽ sơ đồ class mà không nhắc tới vòng đời.
@key
- vòng đời, dangling
- kết nối RAII, weak_ptr
- duyệt bản copy
- không giữ khóa khi gọi

### [sp-liskov] [middle] Cho ví dụ vi phạm Liskov và cách sửa.
@short
Square kế thừa Rectangle: setWidth của Square đổi luôn chiều cao, nên hàm đặt rộng 5, cao 4 rồi chờ diện tích 20 sẽ sai. Class con đã phá lời hứa của class cha. Em sửa bằng cách không cho hai class kế thừa nhau, mà cùng cài giao diện Shape có hàm area, hoặc bỏ các hàm sửa để object không đổi được.
@detail
Dấu hiệu khác: class con ném "không hỗ trợ", làm hàm rỗng, hoặc nơi dùng phải `dynamic_cast` để xử lý riêng.

Quy tắc: class con không được đòi hỏi nhiều hơn và không được đảm bảo ít hơn class cha.
@follow Chim cánh cụt và hàm fly thì sao? :: Tách khả năng bay thành giao diện riêng, chỉ những loài bay được mới cài. Đây cũng là interface segregation.
@trap Nói "hình vuông là hình chữ nhật nên kế thừa đúng".
@key
- phá lời hứa của cha
- Square, Rectangle
- tách giao diện
- không đòi thêm, không hứa ít

### [sp-virtual-template] [senior] Khi nào chọn giao diện ảo, template, hay std::variant để có đa hình?
@short
Giao diện ảo khi tập kiểu mở, cần thêm kiểu mới hoặc nạp plugin khi đang chạy. Template khi kiểu biết lúc biên dịch và cần tốc độ, đổi lại code nằm trong header và biên dịch lâu. variant khi tập kiểu đóng và nhỏ: không cấp phát heap, và compiler báo nếu quên xử lý một kiểu. std::function khi chỉ cần đúng một hành vi.
@detail
Đây là *expression problem*: hàm ảo dễ thêm **kiểu**, khó thêm **phép toán**. `variant` với `visit` thì ngược lại.
@follow Đổi từ hàm ảo sang variant có luôn nhanh hơn không? :: Không. Lợi chính là dữ liệu nằm liền nhau trong vector. Nếu các kiểu chênh cỡ nhiều thì variant phí bộ nhớ vì phải bằng kiểu lớn nhất. Phải đo.
@trap Mặc định một cách cho mọi bài toán.
@key
- tập kiểu mở, đóng
- lúc chạy, lúc biên dịch
- heap, inline
- expression problem

### [sp-legacy] [senior] Bạn nhận một class 5000 dòng không có test. Bạn làm gì?
@short
Em không viết lại ngay. Trước hết viết test ghi lại hành vi hiện tại ở mức ngoài cùng. Sau đó tìm chỗ tách: những nhóm biến và hàm hay đi cùng nhau thành class riêng, phụ thuộc cứng như DB và thời gian thành giao diện truyền vào. Mỗi bước nhỏ, luôn chạy test, gộp thường xuyên. Ưu tiên phần hay phải sửa, phần ổn định thì để yên.
@detail
Kỹ thuật hữu ích: *extract class*, giữ class cũ làm vỏ gọi sang class mới để nơi dùng chưa phải sửa ngay.

Nhìn lịch sử git để biết phần nào hay đổi và hay lỗi.
@follow Thuyết phục quản lý thế nào? :: Gắn với chi phí cụ thể: số lỗi và thời gian sửa ở phần đó, và làm xen kẽ với tính năng thay vì xin dừng vài tháng.
@trap "Viết lại từ đầu cho sạch."
@key
- test hành vi hiện tại trước
- bước nhỏ
- tách phụ thuộc
- ưu tiên chỗ hay đổi

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. SOLID là để giảm số chỗ phải sửa; luôn kèm ví dụ.
2. Phụ thuộc vào giao diện và truyền từ ngoài vào.
3. Singleton: static cục bộ; chỉ khởi tạo là an toàn.
4. Observer: chú ý vòng đời và duyệt trên bản copy.
5. Nói được khi nào **không** cần pattern.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| responsibility | ri-xpon-xơ-BÍ-li-ti | This class has a single responsibility. |
| dependency injection | đi-PEN-đừn-xi in-DÉC-shừn | I use dependency injection to make it testable. |
| to decouple | đi-CÁP-pồ | The interface decouples the two modules. |
| trade-off | TRÊY-đof | The trade-off is one more level of indirection. |
| over-engineering | âu-vờ en-dờ-NIA-rinh | A factory here would be over-engineering. |

**Đọc thêm:** [Core Guidelines: Classes](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-class) · [Core Guidelines: Interfaces](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-interfaces) · [Refactoring Guru: Design patterns](https://refactoring.guru/design-patterns)
