# Ôn phỏng vấn C++ / C++ Interview Prep

Trang ôn phỏng vấn C++ song ngữ Việt - Anh. Mỗi chủ đề đi từ định nghĩa tới cách CPU và bộ nhớ xử lý, rồi so sánh, câu hỏi phỏng vấn và bài code chấm bằng test.

*A bilingual (Vietnamese and English) C++ interview prep site: how things work down to the CPU and memory, interview questions with detailed answers, and coding exercises graded by tests.*

**Mở trang / Open the site: https://havipo0o0o.github.io/Web_C_plus_plus_ha10/**

Có 38 chủ đề, hơn 300 câu hỏi từ Fresher tới Senior, hơn 120 bài code, và phỏng vấn thử bằng cách gõ hoặc nói. *38 topics, 300+ questions from fresher to senior, 120+ coding exercises, and mock interviews by typing or speaking.*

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

## Dữ liệu và dịch vụ bên ngoài

- Tiến độ học và code đang viết chỉ lưu trong trình duyệt của bạn.
- Khi bấm Chạy, Nộp bài hoặc Xem assembly, code được gửi tới [Compiler Explorer](https://godbolt.org) để biên dịch.
- Phỏng vấn thử dùng [DeepSeek](https://platform.deepseek.com) khi bạn chọn AI chấm. Mỗi người tự nhập API key của mình; key chỉ nằm trong trình duyệt và chỉ được gửi tới api.deepseek.com, cùng câu trả lời hoặc code bạn nhờ chấm. Không có key vẫn phỏng vấn được bằng cách tự chấm.
- Trả lời bằng giọng nói dùng tính năng có sẵn của trình duyệt. Một số trình duyệt gửi âm thanh tới máy chủ của hãng để nhận dạng.
- Font chữ được tải từ Google Fonts.
