// Biên dịch và chạy C++ qua API công khai của Compiler Explorer (godbolt.org)
const API = "https://godbolt.org/api/compiler/g142/compile";
const BASE = "-std=c++20 -Wall -Wextra -g -fdiagnostics-color=never";
const ASAN = " -O1 -fno-omit-frame-pointer -fsanitize=address,undefined";
let harness = null;
const strip = s => s.replace(/\x1b\[[\d;]*[mK]/g, "");
const text = a => strip((a || []).map(x => x.text).join("\n"));

export async function call(source, { flags = BASE + " -O1", stdin = "", execute = true } = {}) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 45000);
  try {
    const r = await fetch(API, { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ source, lang: "c++", allowStoreCodeDebug: false, options: { userArguments: flags, executeParameters: { args: [], stdin },
        compilerOptions: { executorRequest: execute }, filters: execute ? { execute: true } : { intel: true, demangle: true, labels: true, directives: true, commentOnly: true, libraryCode: true } } }) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}
// Lỗi và cảnh báo nằm trong code của người học (nhờ #line đặt tên file là solution.cpp)
export function diagnostics(log) {
  const errors = [], warnings = [];
  let inMain = false; // khi chấm, main của người học bị đổi tên nên GCC cảnh báo thừa là thiếu return
  for (const l of log.split("\n")) {
    if (/: In .*function|: At global scope/.test(l)) inMain = l.includes("user_main_");
    const m = l.match(/^(solution\.cpp|tests):(\d+):(?:(\d+):)? (?:fatal )?(error|warning): (.*)$/);
    if (m && inMain && /no return statement/.test(m[5])) continue;
    if (m) (m[4] === "error" ? errors : warnings).push({ file: m[1], line: +m[2], msg: m[5].replace(/ \[-W[^\]]*\]$/, "") });
    else if (/undefined reference|multiple definition/.test(l)) errors.push({ line: 0, msg: l.replace(/^.*?((undefined reference|multiple definition).*)$/, "$1") });
  }
  return { errors, warnings };
}
const failedBuild = d => (d.buildResult && d.buildResult.code !== 0) || (d.code === -1 && !d.didExecute);

// Lấy loại lỗi và dòng trong code của người học từ báo cáo của sanitizer
function sanitizer(err) {
  const at = (err.match(/solution\.cpp:(\d+)/) || [])[1];
  let m;
  if (/LeakSanitizer/.test(err)) return { kind: "leak", at };
  if (m = err.match(/ERROR: AddressSanitizer: ([\w-]+)/)) return { kind: "memory", detail: m[1], at };
  if (m = err.match(/runtime error: (.*)/)) return { kind: /null pointer|misaligned|insufficient space|out of bounds/.test(m[1]) ? "memory" : "ub", detail: m[1], at };
  return null;
}
const SIG = { 6: "SIGABRT", 8: "SIGFPE", 11: "SIGSEGV", 14: "SIGALRM" };
const how = (exit, sig, err) => sig === 14 ? { kind: "timeout" } : sanitizer(err) || (sig ? { kind: "crash", detail: SIG[sig] || "signal " + sig, note: (err.match(/terminate called.*(?:\n.*what\(\).*)?/) || [""])[0] } : exit ? { kind: "exit", detail: exit } : null);

export async function run(code, { stdin = "", asan = false, std = "c++20", opt = "-O1" } = {}) {
  const src = `#line 1 "solution.cpp"\n${code}\n#line 1 "limit"\n${asan ? 'extern "C" const char* __asan_default_options() { return "exitcode=77:detect_leaks=1:detect_stack_use_after_return=1:color=never"; }\nextern "C" const char* __ubsan_default_options() { return "halt_on_error=1:exitcode=78:color=never"; }\n' : ""}extern "C" unsigned alarm(unsigned) noexcept(true);\nnamespace { struct JudgeLimit { JudgeLimit() { alarm(3); } } judge_limit; }\n`;
  const d = await call(src, { flags: BASE.replace("c++20", std) + (asan ? ASAN : " " + opt), stdin }), log = text(d.buildResult?.stderr);
  if (failedBuild(d)) return { ok: false, build: true, ...diagnostics(log), log };
  const err = text(d.stderr), code_ = d.code;
  // Shell báo process chết vì tín hiệu bằng mã 128 + số tín hiệu
  return { ok: code_ === 0, out: text(d.stdout), err, end: d.timedOut ? { kind: "timeout" } : how(code_, code_ > 128 ? code_ - 128 : 0, err), warnings: diagnostics(log).warnings };
}

export async function submit(ex, code) {
  harness ??= await (await fetch("judge/harness.hpp")).text();
  const key = "k" + Math.random().toString(36).slice(2, 10);
  const src = `#define JUDGE_KEY "${key}"\n#define main user_main_\n#line 1 "solution.cpp"\n${code}\n#line 1 "harness"\n${harness}\n#line 1 "tests"\n${ex.tests}\n`;
  const d = await call(src, { flags: BASE + (ex.flags === "noasan" ? " -O1" : ASAN) }), log = text(d.buildResult?.stderr);
  if (failedBuild(d)) return { build: true, ...diagnostics(log), log };
  return { tests: parse(text(d.stdout), text(d.stderr), key), warnings: diagnostics(log).warnings };
}
export function parse(out, err, key) {
  const tests = [], errs = {};
  let cur = -1;
  for (const l of err.split("\n")) {
    if (l.startsWith("@@" + key)) cur = +l.split("\x1f")[2]; else if (cur >= 0) (errs[cur] ??= []).push(l);
  }
  for (const l of out.split("\n")) {
    if (!l.startsWith("@@" + key)) continue;
    const [, type, ...a] = l.split("\x1f");
    if (type === "begin") tests.push({ hidden: a[1] === "1", name: a[2], fails: [], end: { kind: "crash" } });
    else if (type === "fail") tests.at(-1).fails.push({ expr: a[0], got: a[1], want: a[2] });
    else if (type === "end") {
      const t = tests.at(-1), exit = +a[1], sig = +a[2];
      t.end = exit === 1 && t.fails.length ? null : how(exit, sig, (errs[a[0]] || []).join("\n"));
      t.ok = !t.end && !t.fails.length;
    }
  }
  return tests;
}
export const asm = async (code, std = "c++20") => {
  const d = await call(code, { flags: `-std=${std} -O2`, execute: false });
  return (d.asm || []).map(x => x.text).join("\n");
};
// Link mở thẳng code trên godbolt.org, dùng khi API lỗi
export const link = code => "https://godbolt.org/clientstate/" + encodeURIComponent(btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ sessions: [{ id: 1, language: "c++", source: code, compilers: [], executors: [{ compiler: { id: "g142", options: BASE } }] }] })))));
