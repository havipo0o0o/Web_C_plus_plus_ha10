const T = {
  brand: ["Ôn C++", "C++ Prep"],
  lessons: ["Bài học", "Lessons"], practice: ["Luyện code", "Practice"],
  theme: ["Đổi sáng/tối", "Toggle light/dark"],
  h1: ["Hiểu C++ tới tận bộ nhớ", "Know C++ down to the bytes"],
  sub: ["Mỗi chủ đề đi từ định nghĩa tới cách CPU và bộ nhớ xử lý, rồi câu hỏi phỏng vấn và bài code chấm bằng test.",
        "Each topic goes from the definition to what the CPU and memory do, then interview questions and code exercises graded by tests."],
  begin: ["Bắt đầu", "Start"], cont: ["Học tiếp", "Continue"],
  search: ["Tìm chủ đề, ví dụ: vtable, deadlock", "Find a topic, e.g. vtable, deadlock"],
  none: ["Không có chủ đề nào khớp. Thử từ khóa khác.", "No topic matches. Try another word."],
  soon: ["Đang viết", "In progress"], sure: ["chắc", "solid"], qs: ["câu hỏi", "questions"], exs: ["bài code", "exercises"],
  toc: ["Trong bài này", "On this page"], back: ["Về danh sách", "Back to list"],
  run: ["Chạy", "Run"], edit: ["Sửa code", "Edit code"], asm: ["Xem assembly", "View assembly"], running: ["Đang chạy…", "Running…"], grading: ["Đang chấm…", "Grading…"],
  wrongCode: ["Code sai", "Wrong"], goodCode: ["Code đúng", "Correct"],
  expected: ["Kết quả", "Output"], actual: ["Kết quả chạy thật", "Actual output"], noout: ["Chương trình không in gì.", "The program printed nothing."],
  step: ["Bước", "Step"], prev: ["Trước", "Previous"], next: ["Tiếp", "Next"],
  q30: ["Trả lời trong 30 giây", "30-second answer"], detail: ["Giải thích chi tiết", "In detail"], follow: ["Có thể bị hỏi tiếp", "Likely follow-up"], trap: ["Bẫy mất điểm", "Answer that costs points"],
  markSure: ["Đã chắc", "Solid"], markWeak: ["Cần ôn lại", "Review again"],
  dual: ["Hiện thêm tiếng Anh", "Also show Vietnamese"], openAll: ["Mở tất cả", "Open all"], closeAll: ["Đóng tất cả", "Close all"],
  tryCode: ["Luyện code của bài này", "Code exercises for this topic"], done: ["Đã qua", "Passed"], todo: ["Chưa làm", "Not done"],
  practiceSub: ["Bắt đầu từ bậc 1. Mỗi bậc cần tự viết nhiều hơn bậc trước.", "Start at level 1. Each level asks you to write more yourself."],
  problem: ["Đề", "Problem"], code: ["Code", "Code"], result: ["Kết quả", "Result"],
  submit: ["Nộp bài", "Submit"], tryRun: ["Chạy thử", "Run"], reset: ["Viết lại từ đầu", "Start over"], resetSure: ["Xóa code đang viết?", "Discard your code?"], yes: ["Xóa", "Discard"], no: ["Giữ lại", "Keep"],
  stdin: ["Input khi chạy thử (nếu chương trình đọc từ bàn phím)", "Input for Run (if the program reads from the keyboard)"],
  hint: ["Gợi ý", "Hint"], showHint: ["Xem gợi ý", "Show hint"], solution: ["Xem lời giải", "Show solution"], solutionH: ["Lời giải", "Solution"],
  exam: ["Code tay như thi thật", "Whiteboard mode"], examOff: ["Tắt chế độ thi", "Leave whiteboard mode"],
  examNote: ["Tô màu, chạy thử, gợi ý và lời giải đã tắt. Bạn chỉ được nộp bài.", "Highlighting, Run, hints and the solution are off. You can only submit."],
  yourGuess: ["Chương trình in ra gì? Gõ đúng từng dòng.", "What does the program print? Type it line by line."], check: ["Kiểm tra", "Check"],
  guessOk: ["Đúng rồi.", "Correct."], guessNo: ["Chưa khớp. Dòng khác nhau đầu tiên:", "Not a match. First different line:"], you: ["Bạn", "You"], real: ["Chương trình", "Program"], emptyLine: ["(không có dòng này)", "(no such line)"],
  passed: ["test đã qua", "tests passed"], allPass: ["Qua hết test", "All tests passed"], hiddenT: ["Test ẩn", "Hidden test"],
  got: ["Nhận", "Got"], want: ["Cần", "Want"], calls: ["Biểu thức", "Expression"],
  compileErr: ["Code chưa biên dịch được", "The code does not compile"], line: ["Dòng", "Line"], warn: ["Cảnh báo của compiler", "Compiler warnings"],
  leak: ["Rò rỉ bộ nhớ: có vùng heap cấp phát mà không giải phóng.", "Memory leak: heap memory was allocated and never freed."],
  timeout: ["Chạy quá 3 giây, có thể bị lặp vô hạn hoặc deadlock.", "Took more than 3 seconds: probably an infinite loop or a deadlock."],
  crash: ["Chương trình bị crash", "The program crashed"], memory: ["Truy cập bộ nhớ sai", "Invalid memory access"], ub: ["Hành vi không xác định (UB)", "Undefined behaviour"], stopped: ["Chương trình dừng giữa chừng, mã thoát", "The program stopped early, exit code"],
  netErr: ["Không gọi được máy chấm (Compiler Explorer). Code của bạn vẫn còn đây. Thử lại sau ít phút, hoặc mở code trên godbolt.org.", "Could not reach the compiler service (Compiler Explorer). Your code is still here. Try again in a few minutes, or open it on godbolt.org."],
  openCE: ["Mở trên godbolt.org", "Open on godbolt.org"],
  sent: ["Khi bấm Chạy hoặc Nộp, code được gửi tới godbolt.org để biên dịch.", "Run and Submit send your code to godbolt.org to be compiled."],
  loadErr: ["Không tải được nội dung. Kiểm tra mạng rồi tải lại trang.", "Could not load this content. Check your connection and reload."], notFound: ["Không có trang này.", "This page does not exist."],
  slot: ["chỗ trống", "blanks"], blanks: ["Còn chỗ trống ____ chưa điền.", "There are still ____ blanks to fill in."],
  min: ["phút", "min"],
};
export const LEVEL = { fresher: "Fresher", junior: "Junior", middle: "Middle", senior: "Senior" };
export const KIND = { 1: ["Đoán output", "Predict the output"], 2: ["Điền chỗ trống", "Fill in the blanks"], 3: ["Sửa code lỗi", "Fix the bug"], 4: ["Viết hàm", "Write a function"], 5: ["Tự cài đặt class", "Build a class"] };
// Giải thích lỗi biên dịch hay gặp: [mẫu lỗi của GCC, tiếng Việt, tiếng Anh]
const ERR = [
  [/expected ['‘];['’]/, "Thiếu dấu ; ở cuối câu lệnh, thường là ở dòng ngay phía trên.", "A ; is missing, often at the end of the line above."],
  [/expected ['‘]\}['’]/, "Thiếu dấu } đóng khối.", "A closing } is missing."],
  [/['‘](.+?)['’] was not declared in this scope|['‘](.+?)['’] has not been declared/, "Tên này chưa được khai báo: gõ sai tên, thiếu #include, hoặc thiếu std::.", "This name is unknown: a typo, a missing #include, or a missing std::."],
  [/is not a member of ['‘]std['’]/, "Thiếu #include của thành phần này trong thư viện chuẩn.", "The standard header for this name is not included."],
  [/invalid conversion from ['‘]const/, "Đang bỏ mất const: không thể gán con trỏ tới dữ liệu const cho con trỏ thường.", "This drops const: a pointer to const data cannot become a plain pointer."],
  [/invalid conversion|cannot convert/, "Hai kiểu dữ liệu không khớp và không tự chuyển được.", "The two types do not match and there is no implicit conversion."],
  [/discards qualifiers/, "Gọi hàm thành viên không const trên object const. Thêm const sau tên hàm nếu hàm không sửa object.", "A non-const member function is called on a const object. Mark the function const if it does not modify the object."],
  [/abstract class type/, "Class này còn hàm thuần ảo chưa được override nên không tạo object được.", "This class still has a pure virtual function that is not overridden, so it cannot be instantiated."],
  [/marked ['‘]override['’], but does not override/, "Chữ ký không khớp hàm ảo ở lớp cha: xem lại kiểu tham số và const.", "The signature does not match a virtual function in the base: check parameter types and const."],
  [/use of deleted function/, "Hàm này đã bị xóa (= delete), thường do copy một object không cho copy, như unique_ptr.", "This function is deleted, usually because you copy something that cannot be copied, such as unique_ptr."],
  [/undefined reference/, "Lỗi link: hàm được khai báo nhưng chưa có phần định nghĩa.", "Link error: the function is declared but has no definition."],
  [/no matching function/, "Không có phiên bản hàm nào nhận đúng các tham số này.", "No overload of this function accepts these arguments."],
  [/is private within this context|is protected within this context/, "Thành viên này không truy cập được từ bên ngoài class.", "This member cannot be accessed from outside the class."],
  [/assignment of read-only|increment of read-only/, "Đang sửa một giá trị const.", "This modifies a const value."],
  [/no return statement|control reaches end/, "Có nhánh không return giá trị, đây là UB.", "Some path does not return a value, which is undefined behaviour."],
  [/redefinition of/, "Tên này được định nghĩa hai lần.", "This name is defined twice."],
];
let li = 0;
export const setLang = l => { li = l === "en" ? 1 : 0; document.documentElement.lang = l; };
export const lang = () => li ? "en" : "vi";
export const t = k => T[k] ? T[k][li] : k;
export const pick = a => a[li];
export const explain = msg => { const e = ERR.find(e => e[0].test(msg)); return e ? e[1 + li] : ""; };
