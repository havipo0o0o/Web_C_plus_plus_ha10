# SOLID
@hook Ai cũng đọc được năm cái tên. Interviewer chỉ tin khi bạn chỉ ra được đoạn code vi phạm, nói hậu quả là gì, rồi sửa nó. Bài này đi qua từng nguyên tắc theo đúng thứ tự đó, và nói cả lúc không nên áp dụng.

## 1. Định nghĩa và cách hoạt động

**SOLID** là năm nguyên tắc có chung một mục đích: khi yêu cầu thay đổi, số chỗ phải sửa là ít nhất.

| Chữ | Nguyên tắc | Nói đơn giản | Dấu hiệu vi phạm |
|---|---|---|---|
| **S** | Single responsibility | mỗi class chỉ có một lý do để sửa | tên class có "Manager", "And", hoặc sửa giao diện lại đụng tính tiền |
| **O** | Open/closed | thêm tính năng bằng code mới, ít sửa code cũ | `switch` theo kiểu lặp lại ở nhiều nơi |
| **L** | Liskov substitution | class con thay được class cha mà không phá lời hứa | class con ném "không hỗ trợ", nơi dùng phải `dynamic_cast` |
| **I** | Interface segregation | nhiều giao diện nhỏ hơn một giao diện to | class phải viết hàm rỗng cho đủ |
| **D** | Dependency inversion | phụ thuộc vào giao diện, không vào class cụ thể | không test được nếu thiếu DB hay mạng thật |

```diagram dependency-inversion
1. `OrderService` tự tạo `MySqlStore`: muốn đổi hay test đều phải sửa nó.
2. Tách một giao diện `Store`. Mũi tên phụ thuộc đảo chiều về phía giao diện.
3. **Dependency injection**: nơi khởi động chương trình chọn class thật rồi truyền vào.
4. Khi test, truyền bản giả vào. `OrderService` không biết và không cần sửa.
```

### S: một lý do để sửa

"Một trách nhiệm" không có nghĩa là một hàm. Hãy hỏi: **ai sẽ yêu cầu sửa class này?** Nếu kế toán muốn đổi cách tính thuế và nhóm giao diện muốn đổi cách in đều phải sửa cùng một class `Invoice`, thì nó có hai lý do để đổi. Tách phần tính và phần in.

### O: thêm kiểu mới mà không sửa nơi dùng

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Discount {                                 // điểm mở rộng
    virtual ~Discount() = default;
    virtual double apply(double price) const = 0;
};
struct Percent : Discount {
    double p;
    explicit Percent(double x) : p(x) {}
    double apply(double price) const override { return price * (1 - p / 100); }
};
struct Fixed : Discount {                         // thêm sau, không sửa total()
    double amount;
    explicit Fixed(double x) : amount(x) {}
    double apply(double price) const override { return price > amount ? price - amount : 0; }
};

double total(double price, const std::vector<std::unique_ptr<Discount>>& rules) {
    for (const auto& r : rules) price = r->apply(price);
    return price;
}

int main() {
    std::vector<std::unique_ptr<Discount>> rules;
    rules.push_back(std::make_unique<Percent>(10));
    rules.push_back(std::make_unique<Fixed>(15));
    std::cout << total(200, rules) << "\n";       // 200 -> 180 -> 165
}
```
```output
165
```

Không class nào "đóng" với mọi thay đổi. Bạn chọn **một hướng** hay thay đổi nhất rồi mở theo hướng đó.

### L: hợp đồng, không phải hình học

Class cha hứa ba thứ: điều kiện đầu vào, kết quả đầu ra, và điều luôn đúng về object. Class con **không được đòi nhiều hơn, không được đảm bảo ít hơn**.

```cpp run
#include <iostream>

struct Rectangle {
    virtual ~Rectangle() = default;
    virtual void setWidth(int w) { w_ = w; }
    virtual void setHeight(int h) { h_ = h; }
    int area() const { return w_ * h_; }
protected:
    int w_ = 0, h_ = 0;
};
struct Square : Rectangle {                       // giữ hai cạnh bằng nhau
    void setWidth(int w) override { w_ = h_ = w; }
    void setHeight(int h) override { w_ = h_ = h; }
};

int stretch(Rectangle& r) {                       // tin rằng hai cạnh độc lập
    r.setWidth(5);
    r.setHeight(4);
    return r.area();
}

int main() {
    Rectangle r;
    Square s;
    std::cout << stretch(r) << " " << stretch(s) << "\n";
}
```
```output
20 16
```

Mọi thứ biên dịch được, không cảnh báo nào. Compiler kiểm tra **chữ ký**, không kiểm tra **lời hứa**.

### I và D: giao diện thuộc về bên dùng

Giao diện nên do **bên cần dùng** định nghĩa, và chỉ gồm những hàm bên đó cần. `OrderService` cần đúng một hàm `save`, vậy `Store` chỉ có `save`, dù MySQL có cả trăm chức năng khác. Làm vậy thì bản giả khi test chỉ dài vài dòng.

### Bên dưới: cái giá

- Mỗi giao diện ảo: thêm một con trỏ vtable (8 byte trên máy 64 bit) cho mỗi object, và lời gọi gián tiếp thường không inline được.
- Mỗi lớp tách ra: thêm một file để người đọc phải mở.
- Dependency inversion giúp **biên dịch nhanh hơn**: nơi dùng chỉ `#include` giao diện, nên sửa `MySqlStore` không phải biên dịch lại nó.

Khi kiểu đã biết lúc biên dịch, có thể đảo phụ thuộc bằng template (`template <class Store>`) mà không tốn lời gọi ảo.

## 2. Cách dùng và lưu ý

- Bắt đầu bằng code đơn giản. Khi phải sửa **lần thứ hai hoặc thứ ba** theo cùng một hướng, hãy tách.
- Truyền phụ thuộc qua **constructor**: nhìn chữ ký là biết class cần gì, và object tạo xong là dùng được.
- Chọn cách giữ: tham chiếu nếu nơi khác sở hữu và sống lâu hơn, `unique_ptr` nếu class này sở hữu, `shared_ptr` chỉ khi thật sự dùng chung.

### Lỗi 1: tự tạo phụ thuộc trong thân hàm

```cpp bad
void OrderService::place(const Order& o) {
    MySqlStore store("prod-db:3306");             // không thay được khi test
    if (std::time(nullptr) % 86400 < 3600) return;   // phụ thuộc giờ thật
    store.save(o);
}
```

Đồng hồ, số ngẫu nhiên, file, mạng đều là phụ thuộc. Hãy truyền chúng vào như truyền DB.

### Lỗi 2: tham chiếu tới phụ thuộc đã hủy

Class giữ `Store&` nhưng `Store` bị hủy trước: use-after-free. Trong `main`, khai báo phụ thuộc **trước**, bên dùng **sau**, vì biến cục bộ hủy theo thứ tự ngược lại.

### Lỗi 3: giao diện cho đúng một class

`IUserService` chỉ có một `UserService`, không test nào thay nó, và không ai định thay. Đó là thêm file mà không mua được gì.

### Lỗi 4: hiểu O là "cấm sửa code cũ"

Sửa lỗi và đơn giản hóa code cũ vẫn là việc phải làm. Nguyên tắc này nói về cách **thêm biến thể mới**.

## 3. So sánh

| | Dependency inversion | Dependency injection | Service locator |
|---|---|---|---|
| Là gì | nguyên tắc | kỹ thuật truyền từ ngoài vào | hỏi một nơi toàn cục để lấy |
| Phụ thuộc | hướng về giao diện | thấy ở constructor | bị giấu trong thân hàm |
| Test | dễ | dễ | phải dựng lại trạng thái toàn cục |

| | Kế thừa | Ghép object (composition) |
|---|---|---|
| Quan hệ | là một | có một |
| Độ dính | chặt, cố định lúc biên dịch | lỏng, đổi được khi chạy |
| Dùng khi | cần đa hình và giữ được lời hứa của cha | mọi trường hợp còn lại |

| Truyền phụ thuộc bằng | Hợp khi | Cái giá |
|---|---|---|
| giao diện ảo | chọn lúc chạy, cần bản giả khi test | lời gọi ảo |
| template | biết lúc biên dịch, vòng lặp nóng | code nằm ở header, biên dịch lâu |
| `std::function` | chỉ cần một hành vi | có thể cấp phát heap |

## 4. Câu hỏi phỏng vấn

### [sp-solid] [fresher] SOLID là gì?
@short
Là năm nguyên tắc thiết kế: mỗi class một trách nhiệm; mở để mở rộng, đóng với sửa đổi; class con thay được class cha; giao diện nhỏ gọn; và phụ thuộc vào giao diện thay vì class cụ thể. Mục đích chung là khi yêu cầu đổi thì phải sửa ít chỗ. Em hay dùng nhất là nguyên tắc đầu và nguyên tắc cuối.
@detail
Hãy chuẩn bị một ví dụ của chính bạn cho ít nhất hai nguyên tắc. Interviewer gần như luôn hỏi tiếp "ví dụ?".

Cách kể gọn: *trước đây class X làm cả A và B; mỗi lần đổi A thì hỏng B; em tách ra; từ đó sửa A không phải test lại B*.
@follow Dependency inversion khác dependency injection thế nào? :: Inversion là nguyên tắc: phụ thuộc vào giao diện. Injection là kỹ thuật: truyền phụ thuộc từ ngoài vào, thường qua constructor.
@trap Đọc thuộc năm cái tên mà không có ví dụ.
@key
- năm nguyên tắc
- mục đích: dễ thay đổi
- ví dụ của mình

### [so-srp] [fresher] Làm sao biết một class đang có quá nhiều trách nhiệm?
@short
Em hỏi: những ai sẽ yêu cầu sửa class này. Nếu có hai nhóm người với hai lý do khác nhau, ví dụ cách tính tiền và cách in hóa đơn, thì nên tách. Dấu hiệu khác là các hàm chia thành nhóm, mỗi nhóm chỉ dùng một phần biến, hoặc test một việc nhỏ mà phải dựng cả DB.
@detail
Tách quá nhỏ cũng có hại: một thay đổi phải mở mười file. Mục tiêu là những thứ **thay đổi cùng nhau thì ở cùng nhau**, tức là cohesion cao.
@follow Class 1000 dòng có chắc là vi phạm không? :: Không chắc. Một parser dài nhưng chỉ có một lý do để đổi vẫn ổn. Độ dài chỉ là gợi ý để xem lại.
@trap "Mỗi class chỉ nên có một hàm."
@key
- một lý do để sửa
- ai yêu cầu sửa
- cohesion
- không tách quá nhỏ

### [so-dip] [junior] Vì sao inject phụ thuộc giúp code dễ test?
@short
Vì class không tự tạo DB, mạng hay đồng hồ nữa, mà nhận qua constructor dưới dạng giao diện. Khi test, em truyền một bản giả lưu trong bộ nhớ, nên test chạy nhanh, không cần server, và ép được các tình huống khó như mất kết nối. Khi chạy thật, main truyền bản thật vào.
@detail
Nơi duy nhất biết class cụ thể nên là gần `main`, hay gọi là *composition root*.

Trong C++ phải nói rõ ai sở hữu: nhận `Store&` thì `Store` phải sống lâu hơn; nhận `unique_ptr<Store>` thì class này sở hữu.
@follow Không muốn lời gọi ảo thì làm sao? :: Dùng template: `OrderService<Store>`. Kiểu chọn lúc biên dịch, inline được, đổi lại code phải nằm trong header và mỗi kiểu sinh ra một bản.
@trap Quên nói vòng đời của phụ thuộc được truyền vào.
@key
- truyền qua constructor
- bản giả khi test
- main chọn class thật
- ai sở hữu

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

### [so-ocp] [middle] Thấy một switch theo loại object ở nhiều nơi, bạn làm gì?
@short
Nếu hay thêm loại mới, em chuyển phần khác nhau thành hàm ảo trong từng class, để thêm loại chỉ là thêm một class. Nếu các loại cố định mà hay thêm phép tính mới, em giữ kiểu đóng bằng enum class hoặc variant, vì compiler báo chỗ quên xử lý. Còn nếu switch chỉ có một chỗ và ít đổi thì em để yên.
@detail
Điểm mấu chốt là hướng thay đổi: thêm **kiểu** thì dùng hàm ảo, thêm **phép toán** thì dùng `variant` và `visit`.

Với `switch` trên `enum class`, bỏ nhánh `default` để `-Wswitch` cảnh báo khi thêm giá trị mới mà quên xử lý.
@follow Vì sao không làm sẵn điểm mở rộng cho mọi thứ? :: Vì đoán sai hướng thì vừa tốn công vừa khó đọc hơn, và khi yêu cầu thật đến vẫn phải sửa. Chờ thấy thay đổi thật rồi mới tách.
@trap Mọi switch đều xấu.
@key
- hướng thay đổi nào
- hàm ảo khi thêm kiểu
- variant khi thêm phép toán
- không đoán trước

### [so-isp] [middle] Interface segregation giúp gì cụ thể trong C++?
@short
Ba điều. Class cài đặt không phải viết hàm rỗng cho những thứ nó không làm. Bản giả khi test ngắn lại. Và nơi dùng ít phụ thuộc hơn nên ít phải biên dịch lại khi giao diện thêm hàm. Một class C++ kế thừa được nhiều giao diện thuần ảo, nên tách ra không mất khả năng gì.
@detail
Ví dụ `Printer` có `print`, `scan`, `fax`. Máy in rẻ tiền phải ném lỗi ở `scan`, vậy là vi phạm luôn Liskov. Tách thành `Printer` và `Scanner`, máy đa năng cài cả hai.

Mỗi giao diện kế thừa thêm thường tốn thêm một con trỏ vtable trong object.
@follow Tách tới mức mỗi giao diện một hàm thì sao? :: Nếu bên dùng chỉ cần một hàm thì `std::function` gọn hơn. Còn những hàm luôn được dùng cùng nhau thì nên ở cùng một giao diện.
@trap Chỉ nói "chia nhỏ cho dễ nhìn".
@key
- không viết hàm rỗng
- bản giả ngắn
- ít biên dịch lại
- kế thừa nhiều giao diện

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

### [so-overdo] [senior] Khi nào áp dụng SOLID lại làm code tệ đi?
@short
Khi trừu tượng hóa trước khi có nhu cầu: giao diện chỉ có một class, factory tạo đúng một kiểu, hay chia nhỏ tới mức muốn hiểu một luồng phải mở mười file. Trong vòng lặp nóng, lời gọi ảo còn cản inline và làm dữ liệu rải rác. Em giữ code thẳng trước, và chỉ tách khi có thay đổi thật hoặc cần để test.
@detail
Câu hỏi để quyết định: *lớp này giúp tôi tránh được thay đổi nào đã từng xảy ra, hoặc test nào không viết được nếu thiếu nó?* Không trả lời được thì chưa cần.
@follow Làm sao tách mà không mất tốc độ? :: Đặt ranh giới ảo ở mức thô, ví dụ một lời gọi cho cả mảng thay vì cho từng phần tử, hoặc dùng template ở phần nóng.
@trap Coi SOLID là luật phải tuân theo ở mọi nơi.
@key
- giao diện một class
- quá nhiều lớp
- lời gọi ảo ở vòng lặp nóng
- tách khi có nhu cầu thật

## 5. Trước khi vào phòng phỏng vấn

**Năm ý phải nhớ**

1. Mục đích chung của SOLID: yêu cầu đổi thì sửa ít chỗ.
2. S: hỏi "ai sẽ yêu cầu sửa class này?".
3. L: không đòi nhiều hơn, không hứa ít hơn class cha. Compiler không kiểm tra giúp.
4. D: giao diện do bên dùng định nghĩa, truyền qua constructor, nói rõ ai sở hữu.
5. Nói được khi nào **không** cần tách.

**Nói bằng tiếng Anh**

| Thuật ngữ | Đọc gần giống | Câu mẫu |
|---|---|---|
| responsibility | ri-xpon-xơ-BÍ-li-ti | This class has more than one reason to change. |
| dependency injection | đi-PEN-đừn-xi in-DÉC-shừn | I inject the clock so I can test it. |
| to decouple | đi-CÁP-pồ | The interface decouples the two modules. |
| to violate | VAI-ơ-lết | Square violates the Liskov principle here. |
| over-engineering | âu-vờ en-dờ-NIA-rinh | One interface per class would be over-engineering. |

**Đọc thêm:** [Core Guidelines: Classes](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-class) · [Core Guidelines: Interfaces](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#S-interfaces)
