# Ôn phỏng vấn C++ / C++ Interview Prep

Trang ôn phỏng vấn C++ song ngữ Việt - Anh. Mỗi chủ đề đi từ định nghĩa tới cách CPU và bộ nhớ xử lý, rồi so sánh, câu hỏi phỏng vấn và bài code chấm bằng test.

*A bilingual (Vietnamese and English) C++ interview prep site: how things work down to the CPU and memory, interview questions with detailed answers, and coding exercises graded by tests.*

**Mở trang / Open the site: https://havipo0o0o.github.io/Web_C_plus_plus_ha10/**

Có 43 chủ đề, hơn 350 câu hỏi từ Fresher tới Senior, hơn 140 bài code, và phỏng vấn thử bằng cách gõ hoặc nói. *43 topics, 350+ questions from fresher to senior, 140+ coding exercises, and mock interviews by typing or speaking.*

## Có gì trong web

- **Bài học**: bản đồ bài theo nhóm, mục lục bên cạnh, nhớ chỗ đang đọc, ghi chú riêng cho từng bài. Code mẫu chạy và sửa được ngay trong bài.
- **Câu hỏi**: lọc theo cấp độ, chủ đề và trạng thái. Tự trả lời rồi so với đáp án, hoặc nhờ AI chấm.
- **Thẻ nhớ**: mỗi ngày 10 câu mới, câu nào sắp quên thì hỏi lại.
- **Luyện code**: bài tập 5 bậc chấm bằng test, và trang chạy thử code bất kỳ từ C++11 tới C++23.
- **Phỏng vấn thử**: gõ hoặc nói, AI chấm hoặc tự chấm.
- **Tra cứu nhanh**: độ phức tạp, khi nào iterator hỏng, danh sách UB, cờ compiler, lệnh gdb, câu tiếng Anh hay dùng.
- **Tìm kiếm**: Ctrl K hoặc phím `/`, gõ không dấu vẫn ra.
- **Học khi mất mạng**: vào Cài đặt, bấm "Tải về máy". Chạy code và AI vẫn cần mạng.

*Lessons with runnable samples, a filterable question bank, daily flashcards with spaced repetition, graded exercises, a code playground, mock interviews, quick reference sheets, search, and offline reading.*

## Chạy trên máy

Web tĩnh, không cần build. Cần Python 3 để mở server:

```
python -m http.server 8000
```

Rồi mở http://localhost:8000. Mở thẳng `index.html` bằng cách bấm đúp sẽ không chạy, vì trình duyệt chặn việc tải file bài học.

## Thêm một chủ đề

1. Viết `content/vi/<id>.md` và `content/en/<id>.md` theo khuôn của `smart-pointers.md`: tổng quan, rồi mỗi khái niệm một phần (là gì, cách dùng, bên dưới, khi nào dùng, lỗi hay gặp), cuối cùng mới kết hợp và so sánh. Hai bản phải có cùng id câu hỏi và cùng các đoạn code.
2. Viết ít nhất 3 bài code trong `exercises/<id>.txt`.
3. Vẽ hình trong `diagrams/`, rồi chèn vào bài bằng khối ` ```diagram ten-hinh `.
4. Thêm `"ready": true` cho chủ đề đó trong `content/topics.json`.
5. Chạy kiểm tra:

```
python tools/check.py <id>
```

Lệnh này kiểm tra cấu trúc bài, chạy thật mọi code mẫu và lời giải, rồi cập nhật `content/index.json` (danh sách câu hỏi và bài code) và `content/search.vi.json`, `content/search.en.json` (dữ liệu cho ô tìm kiếm).

## Tiến độ học

Trang đầu có phần tổng quan: đã xong bao nhiêu bài, bài nào đang học, câu nào cần ôn. Mọi thứ được lưu ngay trong trình duyệt sau mỗi việc bạn làm, không cần tài khoản. Xóa dữ liệu trang web trong trình duyệt là mất tiến độ.

- **Đang học**: đã mở bài và ở lại một lúc, hoặc đã làm câu hỏi hay bài code của bài đó.
- **Đã xong**: đã bấm "Đánh dấu đã học xong bài này", hoặc đã chắc mọi câu hỏi và qua mọi bài code.

*The home page shows your progress. It is saved in this browser after every action, with no account. Clearing the site data erases it.*

## AI và mã code

AI cần một DeepSeek API key, nhập ngay ở chỗ dùng AI. Không có key thì vẫn học, chạy code và tự chấm được.

Chủ trang có thể tạo một mã code để dùng AI trên máy khác mà không phải nhập key:

1. Mở `#/vi/setup`, nhập DeepSeek key rồi bấm **Tạo mã code**.
2. Cất mã code vào trình quản lý mật khẩu. Tải `vault.json` về rồi đưa lên thư mục gốc của repo web.
3. Trên máy khác, nhập mã code vào ô key.

`vault.json` chứa key đã mã hóa (AES-256-GCM, khóa suy ra bằng PBKDF2). File này công khai, nên mã code do máy sinh ngẫu nhiên 125 bit; không đổi thành mã ngắn tự đặt, vì ai cũng tải được file về để dò. Trên máy đã nhập mã, key vẫn nằm trong trình duyệt của máy đó.

Nếu lộ mã code: xóa key ở DeepSeek rồi tạo mã mới. Chỉ xóa `vault.json` là chưa đủ, vì bản cũ còn trong lịch sử git.

*The AI needs a DeepSeek API key. The owner can encrypt a key into `vault.json` at `#/en/setup`; only a random 125-bit access code opens it. If you fork this, change the upload link in `config.js`.*

## Dữ liệu và dịch vụ bên ngoài

- Tiến độ học và code đang viết chỉ lưu trong trình duyệt của bạn.
- Khi bấm Chạy, Nộp bài hoặc Xem assembly, code được gửi tới [Compiler Explorer](https://godbolt.org) để biên dịch.
- Mọi tính năng AI (hỏi AI, chấm câu trả lời, chấm phân tích, xem code, nhận xét tiến độ) dùng [DeepSeek](https://platform.deepseek.com), model `deepseek-flash`. Key chỉ được gửi tới api.deepseek.com, cùng câu hỏi, câu trả lời, code, phần bài liên quan, và nhật ký học khi bạn nhờ nhận xét tiến độ. AI có thể trả lời sai, nên hãy đối chiếu với bài học.
- Trả lời bằng giọng nói dùng tính năng có sẵn của trình duyệt. Một số trình duyệt gửi âm thanh tới máy chủ của hãng để nhận dạng.
- Font chữ [Be Vietnam Pro](https://github.com/bettergui/BeVietnamPro) và [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) nằm sẵn trong `fonts/`, theo giấy phép SIL OFL 1.1 (`fonts/OFL.txt`).
