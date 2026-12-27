"""Kiểm tra nội dung và chạy mọi code mẫu qua Compiler Explorer.
  python tools/check.py                 tất cả
  python tools/check.py memory-layout   chỉ vài chủ đề
  python tools/check.py --offline       chỉ kiểm tra cấu trúc, không gọi mạng"""
import json, re, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.stdout.reconfigure(encoding="utf-8")
read = lambda p: (ROOT / p).read_text(encoding="utf-8")
API = "https://godbolt.org/api/compiler/g142/compile"
BASE = "-std=c++20 -Wall -Wextra -g -fdiagnostics-color=never"
ASAN = " -O1 -fno-omit-frame-pointer -fsanitize=address,undefined"
ASAN_OPT = 'extern "C" const char* __asan_default_options() { return "exitcode=77:detect_leaks=1:detect_stack_use_after_return=1:color=never"; }\n' \
    'extern "C" const char* __ubsan_default_options() { return "halt_on_error=1:exitcode=78:color=never"; }\n'
JOBS = 4  # dịch vụ miễn phí dùng chung: đừng tăng, và đừng chạy nhiều tiến trình cùng lúc
resume_at = 0.0  # máy chấm báo quá nhiều yêu cầu (429) hoặc trục trặc (5xx) thì mọi luồng cùng chờ tới lúc này
problems = []
bad = lambda *a: problems.append(" ".join(map(str, a)))

def lines(s): return [x.rstrip() for x in s.strip().split("\n")]   # giống cách web so sánh

def run(src, flags):
    global resume_at
    body = {"source": src, "lang": "c++", "allowStoreCodeDebug": False, "options": {"userArguments": flags, "executeParameters": {"args": [], "stdin": ""},
            "compilerOptions": {"executorRequest": True}, "filters": {"execute": True}}}
    for turn in range(4):
        time.sleep(max(0, resume_at - time.time()))
        try:
            r = urllib.request.Request(API, json.dumps(body).encode(), {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "cpp-prep-check"})
            d = json.load(urllib.request.urlopen(r, timeout=40)); break
        except urllib.error.HTTPError as e:
            if e.code != 429 and e.code < 500 or turn == 3: raise   # 5xx: máy chấm trục trặc tạm thời
            wait = e.headers.get("Retry-After", ""); resume_at = time.time() + (int(wait) if wait.isdigit() else 15)
        except OSError:
            if turn == 3: raise
            time.sleep(2 * (turn + 1))
    j = lambda o, k: re.sub(r"\x1b\[[\d;]*[mK]", "", "\n".join(x["text"] for x in (o or {}).get(k) or []))
    b = d.get("buildResult") or {}
    return {"built": bool(d.get("didExecute")), "code": d.get("code"), "out": j(d, "stdout"), "err": j(d, "stderr"), "log": j(b, "stderr")}

def fences(md):
    return [(m[1].split(), m[2]) for m in re.finditer(r"^```(.*)\n([\s\S]*?)^```", md, re.M)]

def questions(md):
    return [(m[1], m[2], m[3]) for m in re.finditer(r"^### \[([\w-]+)\] \[(\w+)\] .+\n([\s\S]*?)(?=^### |^## |\Z)", md, re.M)]

def exercises(src):
    out = []
    for b in re.split(r"^=== ", src, flags=re.M)[1:]:
        head, *blocks = re.split(r"^--- ", b, flags=re.M)
        e = {"id": head.split("\n")[0].strip()}
        e.update(re.findall(r"^([\w.]+): *(.*)$", head, re.M))
        for x in blocks:
            k, v = x.split("\n", 1); e[k.strip()] = v.rstrip()
        out.append(e)
    return out

LABEL = {"vi": ["Là gì", "Cách dùng", "Bên dưới", "Khi nào dùng", "Lỗi hay gặp"], "en": ["What it is", "How to use it", "Under the hood", "When to use it", "Common mistakes"]}
TAIL = {"vi": ["Kết hợp và so sánh", "Câu hỏi phỏng vấn", "Trước khi vào phòng phỏng vấn"], "en": ["Putting it together", "Interview questions", "Before you walk into the interview"]}
def layout(w, l, s):
    """Khuôn mới: Tổng quan, mỗi khái niệm một phần với các mục theo đúng thứ tự LABEL, rồi ba phần cuối. Bài khuôn cũ có đúng 5 phần."""
    P = [(m[1].strip(), m[2]) for m in re.finditer(r"^## (.+)\n([\s\S]*?)(?=^## |\Z)", s, re.M)]; heads = [h for h, _ in P]
    if heads[0] not in ("Tổng quan", "Overview"):
        if [h[:2] for h in heads] != ["1.", "2.", "3.", "4.", "5."]: bad(w, "thiếu phần:", heads)
        return
    if [h.split(". ")[0] for h in heads[1:]] != [str(i) for i in range(1, len(heads))]: bad(w, "đánh số phần sai:", heads)
    if [h.split(". ", 1)[-1] for h in heads[-3:]] != TAIL[l]: bad(w, "ba phần cuối sai:", heads[-3:])
    m = re.search(r"^```map\n([\s\S]*?)^```", P[0][1], re.M); names = [x.split(" :: ")[0] for x in m[1].splitlines()] if m else []
    if names != [h.split(". ", 1)[-1] for h in heads[1:-3]]: bad(w, "khối map không khớp các khái niệm:", names)
    for h, body in P[1:-3]:
        sub = re.findall(r"^### (.+)$", re.sub(r"^```[\s\S]*?^```", "", body, flags=re.M), re.M); at = [LABEL[l].index(x) if x in LABEL[l] else -1 for x in sub]
        if at != sorted(set(at)) or -1 in at or at[:1] != [0] or len(at) < 3: bad(w, h, "các mục sai tên hoặc thứ tự:", sub)
        if "```cpp" not in body and "```diagram" not in body: bad(w, h, "chưa có code hay hình")

def structure(tid, ids, ex_ids):
    sets = {}
    for l in ("vi", "en"):
        s = read(f"content/{l}/{tid}.md"); w = f"{l}/{tid}"
        layout(w, l, s)
        if not re.search(r"^@hook .+", s, re.M): bad(w, "thiếu @hook")
        qs = questions(s); sets[l] = [(q, lv) for q, lv, _ in qs]
        if len(qs) < 8: bad(w, "chỉ có", len(qs), "câu hỏi")
        if {lv for _, lv, _ in qs} != {"fresher", "junior", "middle", "senior"}: bad(w, "không đủ 4 mức độ")
        for q, _, body in qs:
            for k in ("short", "detail", "follow", "trap", "key"):
                if not re.search(rf"^@{k}\b", body, re.M): bad(w, q, "thiếu @" + k)
            for f in re.findall(r"^@follow (.*)$", body, re.M):
                if f.count(" :: ") != 1: bad(w, q, "@follow cần đúng một dấu ' :: ' giữa câu hỏi và câu trả lời")
        runs = 0
        for info, _ in fences(s):
            if info and info[0] == "diagram" and not (ROOT / f"diagrams/{info[1]}.svg").exists(): bad(w, "thiếu hình", info[1])
            runs += "run" in info
        if runs < 2: bad(w, "cần ít nhất 2 đoạn code chạy được")
        if not any(i and i[0] == "diagram" for i, _ in fences(s)): bad(w, "chưa có hình")
        for a in re.findall(r"\(#/(?:vi|en)/l/([\w-]+)\)", s):
            if a not in ids: bad(w, "link tới chủ đề không có:", a)
    if sets["vi"] != sets["en"]: bad(tid, "hai ngôn ngữ lệch câu hỏi:", set(sets["vi"]) ^ set(sets["en"]))
    for q, _ in sets["vi"]:
        if "? " + q in ex_ids: bad(tid, "trùng id câu hỏi (tiến độ lưu theo id này):", q)
        ex_ids.add("? " + q)
    codes = [[(i, sum(x.strip()[:2] != "//" for x in c.split("\n"))) for i, c in fences(read(f"content/{l}/{tid}.md")) if i and i[0] in ("cpp", "diagram")] for l in ("vi", "en")]
    if codes[0] != codes[1]: bad(tid, "code hoặc hình ở hai ngôn ngữ không khớp")
    off = [re.findall(r"^\s*// *(.*;) *(?://|$)", "\n".join(c for i, c in fences(read(f"content/{l}/{tid}.md")) if i and i[0] == "cpp"), re.M) for l in ("vi", "en")]
    if off[0] != off[1]: bad(tid, "dòng code nằm trong chú thích bị lệch:", set(off[0]) ^ set(off[1]))
    E = exercises(read(f"exercises/{tid}.txt"))
    if len(E) < 3: bad(tid, "chỉ có", len(E), "bài code")
    for e in E:
        if e["id"] in ex_ids: bad(tid, "trùng id bài", e["id"])
        ex_ids.add(e["id"])
        need = ["title.vi", "title.en", "desc.vi", "desc.en", "hints.vi", "hints.en", "explain.vi", "explain.en"] + (["code", "expected"] if e["level"] == "1" else ["starter", "solution", "wrong", "tests"])
        for k in need:
            if not e.get(k): bad(tid, e["id"], "thiếu", k)

def jobs(tid):
    out, seen = [], set()
    for l in ("vi", "en"):
        F = fences(read(f"content/{l}/{tid}.md"))
        for n, (info, code) in enumerate(F):
            if info and info[0] == "cpp" and "run" not in info and any(x == "asan" or x.startswith("expect=") for x in info): bad(tid, l, "đoạn code có kết quả mong đợi nhưng thiếu cờ run, đoạn", n)
            if not info or info[0] != "cpp" or "run" not in info or code in seen: continue
            seen.add(code)
            want = F[n + 1][1] if n + 1 < len(F) and F[n + 1][0] == ["output"] else None
            exp = next((x[7:] for x in info if x.startswith("expect=")), None)
            if want is None and exp is None and "varies" not in info: bad(tid, l, "đoạn code thiếu kết quả mong đợi, đoạn", n)
            out.append(("sample", f"{l}/{tid} code {n}", code, "asan" in info, want, exp))
    h = read("judge/harness.hpp")
    wrap = lambda c, t: f'#define JUDGE_KEY "K"\n#define main user_main_\n#line 1 "solution.cpp"\n{c}\n#line 1 "harness"\n{h}\n#line 1 "tests"\n{t}\n'
    for e in exercises(read(f"exercises/{tid}.txt")):
        if e["level"] == "1": out.append(("sample", f"{tid} {e['id']}", e["code"], False, e["expected"], None)); continue
        fl = BASE + (" -O1" if e.get("flags") == "noasan" else ASAN)
        for k in ("solution", "wrong", "starter"):
            out.append(("judge", f"{tid} {e['id']} {k}", wrap(e[k], e["tests"]), fl, k, None))
        out.append(("sample", f"{tid} {e['id']} main", e["solution"], True, None, None))
    return out

def one(j):
    kind, name, code, a, b, exp = j
    if kind == "sample":
        r = run(code + "\n" + (ASAN_OPT if a else ""), BASE + (ASAN if a else " -O1"))
        if not r["built"]: return f"{name}: không biên dịch được\n{r['log'][:600]}"
        if exp: return None if exp in r["err"] and r["code"] != 0 else f"{name}: không thấy lỗi {exp}. mã {r['code']}, stderr: {r['err'][:300]}"
        if r["code"] != 0: return f"{name}: mã thoát {r['code']}\n{r['err'][:400]}"
        if b is not None and lines(r["out"]) != lines(b): return f"{name}: kết quả khác\n cần {b.strip()!r}\n có  {r['out'].strip()!r}"
        return None
    r = run(code, a)
    ends = re.findall(r"^@@K\x1fend\x1f\d+\x1f(-?\d+)\x1f(\d+)$", r["out"], re.M)
    total = len(re.findall(r"^(?:TEST|HIDDEN)\(", code.split('#line 1 "tests"')[1], re.M))
    ok = r["built"] and len(ends) == total and all(e == ("0", "0") for e in ends)
    if b == "solution" and not ok: return f"{name}: lời giải KHÔNG qua test {ends}/{total}\n{r['log'][:500]}\n{r['err'][:500]}\n{[l for l in r['out'].splitlines() if 'fail' in l][:4]}"
    if b == "wrong" and not r["built"]: return f"{name}: bản sai phải biên dịch được\n{r['log'][:500]}"
    if b != "solution" and ok: return f"{name}: vẫn qua hết test, test quá yếu"
    if r["built"] and b == "wrong" and "warning: unused" in r["log"]: pass
    return None

def secrets():
    # tools/deny.local.txt (không đưa lên git): mỗi dòng một mẫu regex cần tránh, ví dụ tên công ty
    local = ROOT / "tools/deny.local.txt"
    deny = [r"\bsk-[A-Za-z0-9]{16,}", r"(?<=[\w.+-])@[\w-]+\.(?:com|vn|net)\b"] + (local.read_text(encoding="utf-8").split() if local.exists() else [])
    for p in ROOT.rglob("*"):
        if p.is_file() and ".git" not in p.parts and p.suffix not in (".woff2", ".png") and p.name not in ("check.py", "deny.local.txt", "vault.json", "progress.json"):
            s = p.read_text(encoding="utf-8", errors="ignore")
            for rx in deny:
                m = re.search(rx, s)
                if m: bad(p.relative_to(ROOT), "có chuỗi không nên công khai:", m[0])

def write_index(ready):
    """content/index.json: danh sách câu hỏi và bài code, để trang chủ không phải tải mọi bài."""
    idx = {}
    for t in ready:
        E = exercises(read(f"exercises/{t}.txt"))
        idx[t] = {"q": [[q, lv] for q, lv, _ in questions(read(f"content/vi/{t}.md"))],
                  "e": [{"id": e["id"], "topic": t, "level": int(e["level"]), "title.vi": e["title.vi"], "title.en": e["title.en"]} for e in E]}
    s = "{\n" + ",\n".join(f"{json.dumps(k)}:{json.dumps(v, ensure_ascii=False, separators=(',', ':'))}" for k, v in idx.items()) + "\n}\n"
    (ROOT / "content/index.json").write_text(s, encoding="utf-8", newline="\n")

def write_search(ready):
    """content/search.vi.json và search.en.json: tên bài, tên mục, câu hỏi và bài code để ô tìm kiếm và ngân hàng câu hỏi dùng."""
    for l in ("vi", "en"):
        rows = []
        for t in ready + ["ref"]:
            s = read(f"content/{l}/{t}.md"); body = re.sub(r"^```[\s\S]*?^```", "", s, flags=re.M); E = exercises(read(f"exercises/{t}.txt")) if t != "ref" else []
            rows.append({"id": t, "title": re.search(r"^# (.+)$", s, re.M)[1], "s": [[f"s{k}", h.strip()] for k, h in enumerate(re.findall(r"^## (.+)$", body, re.M))],
                "q": [[m[1], m[2], m[3].strip()] for m in re.finditer(r"^### \[([\w-]+)\] \[(\w+)\] (.+)$", body, re.M)], "e": [[e["id"], int(e["level"]), e[f"title.{l}"]] for e in E]})
        (ROOT / f"content/search.{l}.json").write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n", encoding="utf-8", newline="\n")

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; t0 = time.time()
    topics = [t for g in json.loads(read("content/topics.json"))["groups"] for t in g["topics"]]
    ready = [t["id"] for t in topics if t.get("ready")]; ids, ex_ids = {t["id"] for t in topics}, set()
    for t in ready: structure(t, ids, ex_ids)
    secrets(); write_index(ready); write_search(ready)
    J = [] if "--offline" in sys.argv else [j for t in ready if not args or t in args for j in jobs(t)]
    # bản vi và en của một đoạn code chỉ khác chú thích: chạy một lần, kết quả tính cho cả hai
    once = {}
    for j in J: once.setdefault(tuple(re.sub(r"\s*//.*|\n(?=\s*\n)", "", x).strip() if i == 2 and j[0] == "sample" else x for i, x in enumerate(j) if i != 1), j)
    with ThreadPoolExecutor(JOBS) as p:
        for r in p.map(one, once.values()):
            if r: bad(r)
    for x in problems: print("LỖI", x)
    print(f"{len(ready)} chủ đề, {len(J)} đoạn code ({len(once)} lần chạy), {len(problems)} lỗi, {time.time() - t0:.0f} giây")
    sys.exit(bool(problems))

if __name__ == "__main__": main()
