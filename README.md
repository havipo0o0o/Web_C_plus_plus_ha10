# Ôn phỏng vấn C++ / C++ Interview Prep

Trang ôn phỏng vấn C++ song ngữ Việt - Anh. Mỗi chủ đề đi từ định nghĩa tới cách CPU và bộ nhớ xử lý, rồi so sánh, câu hỏi phỏng vấn và bài code chấm bằng test.

*A bilingual (Vietnamese and English) C++ interview prep site: how things work down to the CPU and memory, interview questions with detailed answers, and coding exercises graded by tests.*

Trang đang được viết dần; chủ đề chưa có hiện "Đang viết". *Work in progress; unfinished topics are marked "In progress".*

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

Lệnh này kiểm tra cấu trúc bài và chạy thật mọi code mẫu, lời giải.

## Dữ liệu và dịch vụ bên ngoài

- Tiến độ học và code đang viết chỉ lưu trong trình duyệt của bạn.
- Khi bấm Chạy, Nộp bài hoặc Xem assembly, code được gửi tới [Compiler Explorer](https://godbolt.org) để biên dịch.
- Font chữ được tải từ Google Fonts.
