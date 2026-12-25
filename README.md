# Ôn phỏng vấn C++ / C++ Interview Prep

Trang ôn phỏng vấn C++ song ngữ Việt - Anh. Mỗi chủ đề đi từ định nghĩa tới cách CPU và bộ nhớ xử lý, rồi so sánh, câu hỏi phỏng vấn và bài code chấm bằng test.

*A bilingual (Vietnamese and English) C++ interview prep site: how things work down to the CPU and memory, interview questions with detailed answers, and coding exercises graded by tests.*

**Mở trang / Open the site: https://havipo0o0o.github.io/Web_C_plus_plus_ha10/**

Có 43 chủ đề, hơn 350 câu hỏi từ Fresher tới Senior, hơn 140 bài code, và phỏng vấn thử bằng cách gõ hoặc nói. *43 topics, 350+ questions from fresher to senior, 140+ coding exercises, and mock interviews by typing or speaking.*

## Chạy trên máy

Web tĩnh, không cần build. Cần Python 3 để mở server:

```
python -m http.server 8000
```

Rồi mở http://localhost:8000. Mở thẳng `index.html` bằng cách bấm đúp sẽ không chạy, vì trình duyệt chặn việc tải file bài học.

## Thêm một chủ đề

1. Viết `content/vi/<id>.md` và `content/en/<id>.md` theo khuôn của `memory-layout.md`. Hai bản phải có cùng id câu hỏi và cùng các đoạn code.
2. Viết ít nhất 3 bài code trong `exercises/<id>.txt`.
3. Vẽ hình trong `diagrams/`, rồi chèn vào bài bằng khối ` ```diagram ten-hinh `.
4. Thêm `"ready": true` cho chủ đề đó trong `content/topics.json`.
5. Chạy kiểm tra:

```
python tools/check.py <id>
```

Lệnh này kiểm tra cấu trúc bài, chạy thật mọi code mẫu và lời giải, rồi cập nhật `content/index.json` (danh sách câu hỏi và bài code cho trang chủ và phần phỏng vấn).

## AI, mã code và đồng bộ

Web chỉ có frontend tĩnh, không có máy chủ riêng. Có ba cách dùng:

| Cách dùng | AI | Tiến độ |
|---|---|---|
| Không nhập gì | Không có, tự chấm | Lưu trong trình duyệt, tải ra và mở lại bằng file JSON |
| Nhập DeepSeek API key | Có | Như trên |
| Nhập mã code của chủ trang | Có, không cần nhập key | Đồng bộ giữa các máy |

### Tạo mã code (chỉ chủ trang, làm một lần)

1. Tạo một repo **private** mới, ví dụ `cpp-progress`. Đây là nơi lưu `progress.json`. Đừng dùng repo của web.
2. Tạo [fine-grained token](https://github.com/settings/personal-access-tokens/new): *Repository access* chọn *Only select repositories* rồi chọn đúng repo trên, *Permissions* thêm *Contents: Read and write*. Không cấp quyền nào khác.
3. Mở trang **Tiến độ** của web, mục **Dành cho chủ trang: tạo mã code**. Nhập DeepSeek key, tên repo và token, rồi bấm **Tạo mã code**.
4. Cất mã code vào trình quản lý mật khẩu. Tải `vault.json` về rồi đưa lên thư mục gốc của repo web.
5. Trên mỗi máy khác, nhập mã code một lần ở trang Tiến độ.

`vault.json` chứa key và token đã mã hóa (AES-256-GCM, khóa suy ra bằng PBKDF2). File này công khai, nên mã code do máy sinh ngẫu nhiên 125 bit; không đổi thành mã ngắn tự đặt, vì ai cũng tải được file về để dò. Trên máy đã mở khóa, key vẫn nằm trong trình duyệt của máy đó.

Nếu lộ mã code: xóa key ở DeepSeek, xóa token ở GitHub, rồi làm lại từ bước 2. Chỉ xóa `vault.json` là chưa đủ, vì bản cũ còn trong lịch sử git. Token hết hạn cũng làm lại từ bước 2.

*The site is a static frontend with no server. The owner's DeepSeek key and a GitHub token are encrypted into `vault.json`, which only a random 125-bit access code can open. Progress syncs to `progress.json` in a separate private repository. Visitors can use their own DeepSeek key, or no AI at all. If you fork this, run the setup on the Progress page and change the upload link in `config.js`.*

### Lưu tiến độ bằng mật khẩu (không cần token)

Ở trang Tiến độ, nhập một mật khẩu từ 8 ký tự, bấm **Tải progress.json** rồi đưa file lên thư mục gốc của repo web. Máy khác nhập đúng mật khẩu là đọc được và tự gộp. Có tiến độ mới thì tải file và đưa lên lại.

File được mã hóa nhưng nằm công khai, nên mật khẩu ngắn có thể bị dò ra. Vì vậy file chỉ chứa tiến độ học, không có key hay token, và đừng dùng mật khẩu bạn đang dùng ở nơi khác.

*A password of 8+ characters locks `progress.json`, which you download and upload to the site repository by hand. The file is public and a short password can be guessed, so it holds only study progress, never keys. Do not reuse a password from elsewhere.*

## Dữ liệu và dịch vụ bên ngoài

- Tiến độ học và code đang viết lưu trong trình duyệt của bạn. Nếu mở khóa bằng mã code có đồng bộ, chúng được lưu thêm vào repo GitHub private của chủ mã.
- Khi bấm Chạy, Nộp bài hoặc Xem assembly, code được gửi tới [Compiler Explorer](https://godbolt.org) để biên dịch.
- Mọi tính năng AI (hỏi AI, chấm câu trả lời, chấm phân tích, xem code, nhận xét tiến độ) dùng [DeepSeek](https://platform.deepseek.com), model `deepseek-flash`. Key chỉ được gửi tới api.deepseek.com, cùng câu hỏi, câu trả lời, code, phần bài liên quan, và nhật ký học khi bạn nhờ nhận xét tiến độ. AI có thể trả lời sai, nên hãy đối chiếu với bài học.
- Trả lời bằng giọng nói dùng tính năng có sẵn của trình duyệt. Một số trình duyệt gửi âm thanh tới máy chủ của hãng để nhận dạng.
- Font chữ được tải từ Google Fonts.
