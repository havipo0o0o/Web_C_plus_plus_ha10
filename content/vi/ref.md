# Tra cứu nhanh
@hook Các bảng tóm tắt gom từ mọi bài học. Dùng để xem lại trước giờ phỏng vấn, không thay cho việc đọc bài.

## Chọn container nào
Mặc định hãy dùng `std::vector`. Chỉ đổi khi có lý do cụ thể.

| Bạn cần | Dùng | Lý do |
|---|---|---|
| Dãy phần tử, thêm ở cuối, duyệt nhiều | `vector` | Phần tử nằm liền nhau nên cache dùng rất tốt |
| Số phần tử cố định, biết lúc biên dịch | `array` | Không cấp phát heap |
| Thêm và bớt ở cả hai đầu | `deque` | O(1) ở hai đầu |
| Tìm theo khóa, không cần thứ tự | `unordered_map`, `unordered_set` | Trung bình O(1) |
| Tìm theo khóa, cần thứ tự hoặc tìm theo khoảng | `map`, `set` | O(log n), luôn có thứ tự, có `lower_bound` |
| Ít phần tử, ít khi thay đổi, tra cứu nhiều | `vector` đã sort, hoặc `flat_map` (C++23) | Tìm nhị phân trên vùng nhớ liền nhau |
| Lấy phần tử lớn nhất nhiều lần | `priority_queue` | `top` O(1), `push` và `pop` O(log n) |
| Giữ iterator không hỏng, hoặc chuyển node giữa hai dãy | `list` | `splice` không copy phần tử |
| Chỉ xem dữ liệu của người khác | `string_view`, `span` | Không sở hữu, chỉ gồm con trỏ và độ dài |

## Độ phức tạp của container
| Container | Truy cập `[i]` | Tìm | Thêm, xóa ở đầu | Thêm, xóa ở giữa | Thêm, xóa ở cuối |
|---|---|---|---|---|---|
| `vector` | O(1) | O(n) | O(n) | O(n) | O(1) khấu hao |
| `deque` | O(1) | O(n) | O(1) | O(n) | O(1) |
| `list` | không có | O(n) | O(1) | O(1) khi đã có iterator | O(1) |
| `forward_list` | không có | O(n) | O(1) | O(1) sau iterator đang có | không có |
| `map`, `set` | không có | O(log n) | thêm O(log n) | xóa theo khóa O(log n) | xóa theo iterator O(1) khấu hao |
| `unordered_map`, `unordered_set` | không có | O(1), xấu nhất O(n) | thêm O(1), xấu nhất O(n) | xóa O(1), xấu nhất O(n) | không có thứ tự |

`map[key]` và `unordered_map[key]` là tìm theo khóa, và **tự thêm phần tử** nếu khóa chưa có.

## Khi nào iterator hỏng
| Container | Sau khi thêm | Sau khi xóa |
|---|---|---|
| `vector` | Có cấp phát lại: hỏng hết. Không cấp phát lại: hỏng từ chỗ thêm trở về sau, gồm cả `end()` | Hỏng từ chỗ xóa trở về sau |
| `string` | Mọi hàm sửa chuỗi đều có thể làm hỏng | Như bên trái |
| `deque` | Thêm ở hai đầu: iterator hỏng hết, tham chiếu vẫn dùng được. Thêm ở giữa: hỏng hết | Xóa ở hai đầu: chỉ hỏng phần tử bị xóa (và `end()` nếu xóa ở cuối). Xóa ở giữa: hỏng hết |
| `list`, `map`, `set` | Không hỏng | Chỉ hỏng phần tử bị xóa |
| `unordered_*` | Có rehash: iterator hỏng hết, con trỏ và tham chiếu tới phần tử vẫn dùng được | Chỉ hỏng phần tử bị xóa |

Mẫu xóa trong vòng lặp, đúng với mọi container có `erase`:

```cpp
for (auto it = c.begin(); it != c.end(); ) {
    if (should_remove(*it)) it = c.erase(it);
    else ++it;
}
```

## Thuật toán hay dùng
| Việc | Hàm | Độ phức tạp | Nhớ thêm |
|---|---|---|---|
| Sắp xếp | `sort` | O(n log n) | Không giữ thứ tự các phần tử bằng nhau |
| Sắp xếp giữ thứ tự | `stable_sort` | O(n log n) | Cần thêm bộ nhớ, thiếu thì chậm hơn |
| Lấy k phần tử nhỏ nhất, có thứ tự | `partial_sort` | O(n log k) | Phần còn lại không theo thứ tự nào |
| Tìm phần tử đứng thứ k | `nth_element` | O(n) trung bình | Bên trái không lớn hơn, bên phải không nhỏ hơn |
| Tìm trong dãy đã sort | `lower_bound`, `upper_bound` | O(log n) | `lower_bound`: phần tử đầu tiên `>= x`. `upper_bound`: phần tử đầu tiên `> x` |
| Tìm trong dãy bất kỳ | `find`, `find_if`, `count_if` | O(n) | Với `map` và `set` hãy gọi `m.find(x)` |
| Xóa theo điều kiện | `std::erase_if(c, f)` (C++20) | O(n) | Trước C++20: `c.erase(remove_if(...), c.end())` |
| Bỏ phần tử trùng | `sort` rồi `unique` rồi `erase` | O(n log n) | `unique` chỉ bỏ các phần tử trùng đứng cạnh nhau |
| Cộng dồn | `accumulate(b, e, 0LL)` | O(n) | Kiểu của giá trị đầu quyết định kiểu của tổng |
| Nhỏ nhất, lớn nhất | `min_element`, `max_element` | O(n) | Trả về iterator, dãy rỗng thì trả `end` |

Hàm so sánh cho `sort` phải trả `false` khi hai phần tử bằng nhau. Viết `<=` là UB.

## Truyền tham số và trả kết quả
| Hàm cần gì | Viết | Vì sao |
|---|---|---|
| Đọc giá trị nhỏ: số, con trỏ, `string_view`, `span` | `f(T x)` | Copy rẻ, đi trong thanh ghi |
| Đọc object lớn | `f(const T& x)` | Không copy |
| Sửa object của người gọi | `f(T& x)` | Người gọi thấy thay đổi |
| Object có thể không có | `f(T* x)` | Nhận được `nullptr` |
| Giữ lại một bản cho mình | `f(T x)` rồi `m = std::move(x)` | Người gọi tự chọn copy hay move |
| Nhận quyền sở hữu | `f(std::unique_ptr<T> p)` | Nhìn chữ ký là biết |
| Cùng sở hữu | `f(std::shared_ptr<T> p)` | Bộ đếm tăng một |
| Chuyển tiếp nguyên trạng | `template <class T> f(T&& x)` rồi `std::forward<T>(x)` | Giữ nguyên lvalue hay rvalue |
| Trả kết quả | `return x;` | Compiler tự bỏ copy hoặc move. Đừng viết `return std::move(x)` |

## Hàm đặc biệt compiler tự sinh
| Bạn tự khai báo | Copy | Move | Destructor |
|---|---|---|---|
| Không khai báo gì | có | có | có |
| Destructor | có, nhưng chuẩn khuyên đừng dựa vào | **không có**, thành copy | của bạn |
| Một trong hai hàm copy | hàm copy còn lại vẫn có | **không có**, thành copy | có |
| Một trong hai hàm move | **bị xóa** | hàm move còn lại không có | có |
| Một constructor bất kỳ | có | có | có, nhưng mất constructor mặc định |

- **Rule of zero:** để thành viên (`vector`, `string`, `unique_ptr`) tự lo, bạn không viết hàm nào.
- **Rule of five:** đã phải viết một hàm thì xem lại cả năm.
- Hàm move nên có `noexcept`, nếu không `vector` sẽ copy khi cấp phát lại.

## Smart pointer
| | `unique_ptr` | `shared_ptr` | `weak_ptr` |
|---|---|---|---|
| Sở hữu | Một chủ | Nhiều chủ, có bộ đếm | Không sở hữu |
| Kích thước thường gặp (64 bit) | 8 byte | 16 byte | 16 byte |
| Copy | Không, chỉ move | Được, tăng bộ đếm atomic | Được |
| Cách tạo | `make_unique<T>(...)` | `make_shared<T>(...)`, cấp phát một lần | Từ một `shared_ptr` |
| Lấy object | `*p`, `p->` | `*p`, `p->` | `lock()` rồi kiểm tra |
| Nhiều thread | Không tự an toàn | Bộ đếm an toàn. Object và chính biến `shared_ptr` thì không | Như `shared_ptr` |
| Dùng khi | Mặc định | Thật sự có nhiều chủ | Cache, observer, phá vòng tham chiếu |

## Các loại cast
| Cast | Dùng để | Kiểm tra lúc chạy | Lưu ý |
|---|---|---|---|
| `static_cast` | Số sang số, lên lớp cha, xuống lớp con khi đã chắc, `void*` về lại kiểu cũ | Không | Xuống sai kiểu là UB |
| `dynamic_cast` | Xuống lớp con khi chưa chắc | Có | Con trỏ sai thì ra `nullptr`, tham chiếu sai thì ném `std::bad_cast`. Lớp cha cần hàm ảo |
| `const_cast` | Bỏ hoặc thêm `const` | Không | Ghi vào object vốn khai báo `const` là UB |
| `reinterpret_cast` | Coi địa chỉ như kiểu khác | Không | Đọc qua kiểu không liên quan là UB, trừ `char`, `unsigned char`, `std::byte` |
| `std::bit_cast` (C++20) | Đọc các bit thành kiểu khác | Lúc biên dịch: cùng kích thước | Cách đúng để xem bit của `float` |
| `(T)x` | Thử lần lượt các cast trên | Không | Tránh dùng: khó tìm, dễ bỏ mất `const` |

## Kích thước kiểu dữ liệu
| Kiểu | Chuẩn bảo đảm | Linux 64 bit | Windows 64 bit |
|---|---|---|---|
| `char` | đúng 1 byte, ít nhất 8 bit | 1 | 1 |
| `short` | ít nhất 16 bit | 2 | 2 |
| `int` | ít nhất 16 bit | 4 | 4 |
| `long` | ít nhất 32 bit | **8** | **4** |
| `long long` | ít nhất 64 bit | 8 | 8 |
| `float`, `double` | không nói rõ | 4 và 8 | 4 và 8 |
| con trỏ, `size_t` | `size_t` ít nhất 16 bit | 8 | 8 |
| `wchar_t` | không nói rõ | 4 | 2 |

Cần đúng số bit thì dùng `int32_t`, `uint64_t` trong `<cstdint>`. `char` có dấu hay không là tùy nền tảng.

## UB hay gặp
- Đọc biến cục bộ chưa khởi tạo.
- Truy cập ngoài mảng, kể cả chỉ đọc một phần tử sau cuối.
- Dùng object đã hủy, giải phóng hai lần, trộn `new[]` với `delete` hay `free`.
- Đi theo con trỏ `nullptr`.
- Tràn số nguyên có dấu. Dịch bit với số lượng âm hoặc không nhỏ hơn số bit của kiểu. Chia số nguyên cho 0.
- Hai thread cùng dùng một biến thường mà có ít nhất một bên ghi, không đồng bộ.
- Đọc object qua con trỏ kiểu không liên quan (strict aliasing).
- Sửa object khai báo `const`.
- Xóa object lớp con qua con trỏ lớp cha không có destructor ảo.
- Hàm có kiểu trả về nhưng chạy tới cuối mà không `return`.
- Dùng iterator đã hỏng. So sánh bằng `<=` trong `sort`.
- Sửa một biến hai lần trong một biểu thức không có thứ tự, như `i++ + i++`.
- `printf` sai kiểu, như `%d` với `size_t`.

## Đồng bộ thread
| Bạn cần | Dùng |
|---|---|
| Bảo vệ dữ liệu dùng chung | `std::mutex` với `std::lock_guard` |
| Khóa hai mutex mà không deadlock | `std::scoped_lock lock(a, b);` |
| Đọc nhiều, ghi ít | `std::shared_mutex`: `shared_lock` để đọc, `unique_lock` để ghi |
| Chờ tới khi có điều kiện | `std::condition_variable` với `cv.wait(lock, điều_kiện)` |
| Một bộ đếm hoặc một cờ | `std::atomic` |
| Giới hạn số thread cùng vào | `std::counting_semaphore` (C++20) |
| Chờ đủ N việc xong | `std::latch` (C++20) |
| Các thread gặp nhau sau mỗi vòng | `std::barrier` (C++20) |
| Lấy kết quả hoặc exception từ thread khác | `std::future`, qua `std::async`, `std::packaged_task`, `std::promise` |
| Khởi tạo đúng một lần | Biến `static` cục bộ, hoặc `std::call_once` |
| Mỗi thread một bản riêng | `thread_local` |
| Thread tự join khi ra khỏi scope | `std::jthread` (C++20) |

## Memory order
| Order | Bảo đảm | Dùng khi |
|---|---|---|
| `relaxed` | Chỉ riêng biến đó là atomic, không sắp thứ tự gì với biến khác | Đếm thống kê |
| `release` (khi ghi) | Các lệnh đọc ghi phía trước không bị dời xuống sau nó | Ghi dữ liệu xong rồi bật cờ |
| `acquire` (khi đọc) | Các lệnh đọc ghi phía sau không bị đưa lên trước nó | Thấy cờ rồi mới đọc dữ liệu |
| `acq_rel` | Cả hai, cho thao tác đọc rồi ghi | Giảm bộ đếm tham chiếu |
| `seq_cst` (mặc định) | Thêm một thứ tự chung mà mọi thread cùng thấy | Khi chưa chắc, cứ dùng cái này |

## C++ qua từng phiên bản
| Phiên bản | Điều đáng nhớ nhất |
|---|---|
| C++11 | `auto`, lambda, move, `unique_ptr` và `shared_ptr`, `nullptr`, `constexpr`, vòng `for` theo phần tử, `enum class`, `override`, `= default` và `= delete`, `thread`, `mutex`, `atomic`, `unordered_map`, variadic template |
| C++14 | `make_unique`, lambda nhận `auto`, capture có khởi tạo `[p = std::move(x)]`, `constexpr` có vòng lặp, `1'000'000` |
| C++17 | Structured binding `auto [a, b]`, `if constexpr`, `if (init; điều_kiện)`, `optional`, `variant`, `any`, `string_view`, `filesystem`, bắt buộc bỏ copy khi trả prvalue, biến `inline`, fold expression, tự suy ra tham số template của class, `scoped_lock`, `[[nodiscard]]` |
| C++20 | Concepts, ranges, coroutine, module, `<=>`, `span`, `format`, `jthread`, `latch`, `barrier`, semaphore, `consteval`, `constinit`, `bit_cast`, khởi tạo theo tên `{.x = 1}`, `erase_if`, `map.contains` |
| C++23 | `expected`, `print`, `mdspan`, `flat_map`, `generator`, tham số `this` viết rõ (deducing this), `ranges::to`, `stacktrace`, `move_only_function`, `if consteval` |

## Cờ biên dịch
| Cờ của GCC và Clang | Tác dụng |
|---|---|
| `-std=c++20` | Chọn chuẩn |
| `-Wall -Wextra -Wpedantic` | Bật cảnh báo. Luôn dùng |
| `-Werror` | Coi cảnh báo là lỗi, hay dùng trên CI |
| `-O0`, `-O2`, `-O3`, `-Os` | Không tối ưu, tối ưu, tối ưu mạnh hơn, ưu tiên file nhỏ |
| `-g` | Kèm thông tin debug, không làm code chậm đi |
| `-DNDEBUG` | Tắt `assert` |
| `-fsanitize=address` | Bắt tràn mảng, dùng sau khi free, leak. Chậm khoảng 2 lần |
| `-fsanitize=undefined` | Bắt nhiều loại UB: tràn số, null, dịch bit sai |
| `-fsanitize=thread` | Bắt data race. Không bật chung với `address` |
| `-fno-omit-frame-pointer` | Stack trace đầy đủ khi đo hiệu năng |
| `-flto` | Tối ưu xuyên các file |
| `-march=native` | Dùng mọi lệnh của CPU này. File chạy có thể không chạy trên máy khác |
| `-fPIC` | Code đặt ở địa chỉ nào cũng chạy, cần cho shared library |

## Lệnh gỡ lỗi trên Linux
| Lệnh | Dùng để |
|---|---|
| `gdb ./app`, `gdb -p PID`, `gdb ./app core` | Chạy, bám vào process đang chạy, mở core dump |
| `break file.cpp:42`, `break f if n == 0` | Đặt điểm dừng, có điều kiện |
| `run`, `next`, `step`, `finish`, `continue` | Chạy, sang dòng, vào hàm, ra khỏi hàm, chạy tiếp |
| `bt`, `frame 2`, `info locals` | Xem call stack, chọn frame, xem biến cục bộ |
| `print *p`, `print a[0]@10`, `x/16xb p` | In object, in 10 phần tử, xem 16 byte dạng hex |
| `watch x` | Dừng khi `x` bị đổi |
| `thread apply all bt` | Stack của mọi thread, dùng khi nghi deadlock |
| `valgrind --leak-check=full ./app` | Tìm leak và đọc sai mà không cần biên dịch lại |
| `perf stat ./app`, `perf record -g ./app` rồi `perf report` | Đếm cache miss và nhánh đoán sai, tìm hàm tốn thời gian |
| `strace -f ./app` | Xem mọi system call |
| `nm -C lib.a`, `ldd ./app`, `objdump -dC app` | Xem symbol, thư viện cần, assembly |

## Độ trễ nên nhớ
Số ước lượng cho máy hiện nay. Cần nhớ khoảng cách giữa các dòng, không cần nhớ đúng từng số.

| Thao tác | Khoảng |
|---|---|
| Đọc L1 cache | 1 ns |
| Đọc L2 cache | 4 ns |
| Đoán nhánh sai | 5 ns |
| Đọc L3 cache | 10 đến 20 ns |
| Khóa rồi mở mutex không ai tranh | 20 ns |
| Đọc RAM | 100 ns |
| System call đơn giản | vài trăm ns |
| Context switch | vài µs |
| Đọc ngẫu nhiên SSD | 100 µs |
| Đi về một vòng trong cùng trung tâm dữ liệu | 0,5 ms |
| Đọc ngẫu nhiên ổ đĩa quay | 10 ms |

## Đoán độ phức tạp từ cỡ input
Mỗi giây chạy được khoảng 100 triệu phép tính đơn giản. Nhìn `n` trong đề là đoán được cần thuật toán cỡ nào.

| n tối đa | Độ phức tạp đủ nhanh | Gợi ý |
|---|---|---|
| 10 | O(n!) | Thử mọi hoán vị |
| 20 | O(2^n) | Thử mọi tập con, quay lui |
| 500 | O(n³) | Quy hoạch động ba chỉ số |
| 5 000 | O(n²) | Hai vòng lặp, quy hoạch động hai chỉ số |
| 1 000 000 | O(n log n) | Sort, heap, tìm nhị phân |
| 100 000 000 | O(n) | Hai con trỏ, bảng băm, cộng dồn |
| Lớn hơn | O(log n), O(1) | Tìm nhị phân trên đáp án, công thức |

## Bảy bước làm bài code trước mặt người phỏng vấn
1. **Nhắc lại đề** bằng lời của bạn. Hỏi: input có rỗng, có âm, có trùng không? Lớn cỡ nào? Được sửa input không?
2. **Tự nêu một ví dụ nhỏ** và tính tay kết quả.
3. **Nói cách đơn giản nhất** cùng độ phức tạp của nó, dù chậm.
4. **Cải tiến:** chỗ nào đang tính lặp lại? Sort trước, bảng băm hay hai con trỏ có giúp không? Nói xong ý tưởng rồi mới viết.
5. **Viết code** với tên biến rõ nghĩa, vừa viết vừa nói bạn đang làm gì.
6. **Chạy tay** với ví dụ ở bước 2, rồi với input rỗng, một phần tử, giá trị lớn nhất.
7. **Kết luận:** thời gian, bộ nhớ, và nếu dữ liệu lớn gấp nghìn lần thì đổi gì.

## Câu tiếng Anh dùng khi phỏng vấn
| Tình huống | Câu nói |
|---|---|
| Chưa nghe rõ | *Sorry, could you repeat the question?* |
| Kiểm tra mình hiểu đúng đề | *Let me make sure I understand. You want the first index of the target, right?* |
| Hỏi thêm giả thiết | *Can I assume the input fits in memory?* |
| Cần vài giây để nghĩ | *Let me think about that for a moment.* |
| Nêu cách đơn giản trước | *The simplest approach is two nested loops, which is O(n squared). We can do better with a hash map.* |
| Nói đánh đổi | *It depends on the use case. If reads dominate, I would pick a sorted vector.* |
| Không chắc | *I am not sure about the exact rule, but my understanding is that it is undefined behaviour.* |
| Chưa từng dùng | *I have not used it in production, but I know what problem it solves.* |
| Tự sửa lời | *Actually, let me correct that.* |
| Chốt câu trả lời | *To sum up, unique_ptr by default, shared_ptr only when ownership is really shared.* |
| Hỏi lại ở cuối buổi | *What does a typical day look like for this team?* |
