// Chạy thử code tự do: viết gì cũng được, đổi chuẩn C++, bật dò lỗi bộ nhớ, xem assembly
import { esc, load, save } from "../util.js";
import { t, lang, pick } from "../i18n.js";
import { $, $$ } from "../core.js";
import { icon } from "../icons.js";
import { sub } from "../ui.js";
import { editor } from "../editor.js";
import { busy, runHtml, copy } from "../blocks.js";
import * as J from "../judge/judge.js";

// Mẫu để thử nhanh: [tên vi, tên en, code]
const T = [
  ["Khung trống", "Empty program", `#include <iostream>

int main() {
    std::cout << "hello\\n";
}`],
  ["Theo dõi copy và move", "Watch copies and moves", `#include <iostream>
#include <utility>
#include <vector>

struct Spy {
    Spy() { std::cout << "ctor\\n"; }
    Spy(const Spy&) { std::cout << "copy\\n"; }
    Spy(Spy&&) noexcept { std::cout << "move\\n"; }
    Spy& operator=(const Spy&) { std::cout << "copy=\\n"; return *this; }
    Spy& operator=(Spy&&) noexcept { std::cout << "move=\\n"; return *this; }
    ~Spy() { std::cout << "dtor\\n"; }
};

int main() {
    std::vector<Spy> v;
    v.reserve(2);
    Spy a;
    v.push_back(a);
    v.push_back(std::move(a));
    std::cout << "end of main\\n";
}`],
  ["Địa chỉ từng vùng nhớ", "Addresses of each memory region", `#include <cstdio>

int global_init = 1;
int global_zero;
const char* text = "literal";
void function() {}

int main() {
    int local = 0;
    int* heap = new int(5);
    std::printf("code    %p\\n", reinterpret_cast<void*>(&function));
    std::printf("literal %p\\n", static_cast<const void*>(text));
    std::printf("data    %p\\n", static_cast<void*>(&global_init));
    std::printf("bss     %p\\n", static_cast<void*>(&global_zero));
    std::printf("heap    %p\\n", static_cast<void*>(heap));
    std::printf("stack   %p\\n", static_cast<void*>(&local));
    delete heap;
}`],
  ["Kích thước và căn lề", "Sizes and alignment", `#include <cstddef>
#include <iostream>

struct Loose { char a; double b; char c; };
struct Tight { double b; char a; char c; };

int main() {
    std::cout << sizeof(Loose) << ' ' << sizeof(Tight) << '\\n';
    std::cout << offsetof(Loose, a) << ' ' << offsetof(Loose, b) << ' ' << offsetof(Loose, c) << '\\n';
}`],
  ["Hai thread và mutex", "Two threads and a mutex", `#include <iostream>
#include <mutex>
#include <thread>

int main() {
    int counter = 0;
    std::mutex m;
    auto work = [&] {
        for (int i = 0; i < 100000; ++i) {
            std::lock_guard<std::mutex> lock(m);
            ++counter;
        }
    };
    std::thread a(work), b(work);
    a.join();
    b.join();
    std::cout << counter << '\\n';
}`],
  ["Đọc input", "Read input", `#include <iostream>
#include <string>

int main() {
    int n;
    std::string name;
    std::cin >> n >> name;
    std::cout << name << " x " << n << '\\n';
}`, "3 apple"],
  ["Đo thời gian", "Measure time", `#include <chrono>
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> v(1'000'000, 1);
    auto t0 = std::chrono::steady_clock::now();
    long long sum = std::accumulate(v.begin(), v.end(), 0LL);
    auto t1 = std::chrono::steady_clock::now();
    std::cout << sum << '\\n';
    std::cout << std::chrono::duration_cast<std::chrono::microseconds>(t1 - t0).count() << " us\\n";
}`],
];
const KEY = "cpp-play", S = { src: T[0][2], stdin: "", std: "c++20", mode: "san", ...load(KEY, {}) };
let ed = null, before = null;
const opt = (v, s, cur) => `<option value="${v}" ${v === cur ? "selected" : ""}>${esc(s)}</option>`;
const flags = () => ({ std: S.std, opt: S.mode === "o2" ? "-O2" : "-O1", asan: S.mode === "san" });

export const page = async () => `${sub("code", "play")}<h1>${t("playH")}</h1><p class="lead">${t("playSub")}</p>
  <div class="filters three"><label class="pick"><span>${t("plTpl")}</span><select id="tpl"><option value="">${t("plPick")}</option>${T.map((x, i) => opt(String(i), pick(x), "")).join("")}</select></label>
  <label class="pick"><span>${t("plStd")}</span><select data-p="std">${["c++11", "c++14", "c++17", "c++20", "c++23"].map(s => opt(s, s.replace("c", "C"), S.std)).join("")}</select></label>
  <label class="pick"><span>${t("plMode")}</span><select data-p="mode">${opt("san", t("plSan"), S.mode)}${opt("o1", t("plO1"), S.mode)}${opt("o2", t("plO2"), S.mode)}</select></label></div>
  <div class="duo"><div><div id="ed"></div><div class="row"><button class="go" data-p="run">${icon("play", 17)}${t("run")}</button><button data-p="asm">${icon("chip", 17)}${t("asm")}</button><button data-p="copy" aria-label="${t("copy")}" title="${t("copy")}">${icon("copy", 17)}</button><a class="btn" data-p="ce" target="_blank" rel="noopener" href="https://godbolt.org">${icon("out", 17)}Compiler Explorer</a><button data-p="undo" hidden>${t("plUndo")}</button></div>
  <label class="fld">${t("stdin1")}<textarea id="stdin" rows="3" spellcheck="false">${esc(S.stdin)}</textarea></label></div>
  <div><div id="res" role="status"><p class="empty">${t("plEmpty")}</p></div><p class="dim small">${t("sent")}</p></div></div>`;
export function mount() {
  const keep = () => save(KEY, S), box = $("#app"), undo = $("[data-p=undo]"), btns = () => $$("[data-p=run],[data-p=asm]");
  const run = () => { const code = ed.value; busy(btns(), $("#res"), t("running"), code, async () => { const r = await J.run(code, { stdin: S.stdin, ...flags() }); if (r.build) ed.mark(r.errors.map(e => e.line)); return runHtml(r); }); };
  ed = editor($("#ed"), { value: S.src, label: t("code"), onInput: v => { S.src = v; keep(); }, onRun: run });
  box.onchange = e => {
    const k = e.target.dataset.p;
    if (k) { S[k] = e.target.value; keep(); }
    else if (e.target.id === "tpl" && e.target.value) { const x = T[e.target.value]; before = ed.value; ed.value = x[2]; if (x[3] && !S.stdin.trim()) { $("#stdin").value = S.stdin = x[3]; keep(); } undo.hidden = T.some(x => x[2] === before); e.target.value = ""; }
  };
  $("#stdin").oninput = e => { S.stdin = e.target.value; keep(); };
  box.onclick = e => {
    const b = e.target.closest("[data-p],[data-act=goto]"); if (!b) return; const k = b.dataset.p;
    if (b.dataset.act) ed.goto(+b.dataset.line);
    else if (k === "run") run();
    else if (k === "asm") { const code = ed.value; busy(btns(), $("#res"), t("running"), code, async () => `<pre class="asm" tabindex="0">${esc(await J.asm(code, S.std))}</pre>`); }
    else if (k === "copy") copy(ed.value, b);
    else if (k === "ce") b.href = J.link(ed.value);
    else if (k === "undo") { ed.value = before; undo.hidden = true; }
  };
}
export const leave = () => { const box = $("#app"); box.onclick = box.onchange = null; ed = null; };
