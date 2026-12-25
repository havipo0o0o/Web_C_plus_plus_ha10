// Ghép SAU code của người học. Mỗi test chạy trong một process con riêng:
// một test crash, leak hay lặp vô hạn không ảnh hưởng test khác.
#undef main
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <iostream>
#include <sstream>
#include <string>
#include <type_traits>
#include <vector>
#include <sys/wait.h>
#include <unistd.h>
#ifndef JUDGE_KEY
#define JUDGE_KEY "local"
#endif
extern "C" const char* __asan_default_options() { return "exitcode=77:detect_leaks=1:detect_stack_use_after_return=1:color=never"; }
extern "C" const char* __ubsan_default_options() { return "halt_on_error=1:exitcode=78:color=never"; }
namespace judge {
struct Test { const char* name; bool hidden; void (*fn)(); };
inline ::std::vector<Test>& tests() { static ::std::vector<Test> t; return t; }
struct Reg { Reg(const char* n, bool h, void (*f)()) { tests().push_back({n, h, f}); } };
inline int failed = 0;
template <class T> concept Streams = requires(::std::ostream& o, const T& v) { o << v; };
template <class T> concept Ranges = requires(const T& v) { v.begin(); v.end(); };
template <class T> ::std::string show(const T& v) {
  ::std::ostringstream o;
  if constexpr (::std::is_same_v<T, bool>) o << (v ? "true" : "false");
  else if constexpr (::std::is_same_v<T, char>) o << '\'' << v << '\'';
  else if constexpr (::std::is_same_v<T, ::std::nullptr_t>) o << "nullptr";
  else if constexpr (::std::is_convertible_v<const T&, ::std::string>) o << '"' << ::std::string(v) << '"';
  else if constexpr (Ranges<T>) { o << '{'; bool first = true; for (const auto& x : v) { if (!first) o << ", "; first = false; o << show(x); } o << '}'; }
  else if constexpr (Streams<T>) o << v;
  else o << "<object>";
  return o.str();
}
inline ::std::string clean(::std::string s) {
  ::std::string r;
  for (char c : s) { if (c == '\n') r += "\\n"; else if (c == '\t') r += "\\t"; else r += c; }
  if (r.size() > 400) r = r.substr(0, 400) + "...";
  return r;
}
inline void report(const char* expr, const ::std::string& got, const ::std::string& want) {
  ++failed;
  ::std::cout.flush(); ::std::fflush(stdout);
  ::std::printf("\n@@%s\x1f" "fail\x1f%s\x1f%s\x1f%s\n", JUDGE_KEY, clean(expr).c_str(), clean(got).c_str(), clean(want).c_str());
  ::std::fflush(stdout);
}
template <class A, class B> bool same(const A& a, const B& b) {
  if constexpr (::std::is_integral_v<A> && ::std::is_integral_v<B> && !::std::is_same_v<A, bool> && !::std::is_same_v<B, bool>) return static_cast<__int128>(a) == static_cast<__int128>(b);
  else return a == b;
}
template <class F> ::std::string output(F f) {
  ::std::ostringstream o; auto* old = ::std::cout.rdbuf(o.rdbuf());
  f(); ::std::cout.rdbuf(old); return o.str();
}
}
#define JUDGE_CAT2(a, b) a##b
#define JUDGE_CAT(a, b) JUDGE_CAT2(a, b)
#define JUDGE_TEST(name, hidden, id) \
  static void JUDGE_CAT(judge_fn_, id)(); \
  static ::judge::Reg JUDGE_CAT(judge_reg_, id)(name, hidden, JUDGE_CAT(judge_fn_, id)); \
  static void JUDGE_CAT(judge_fn_, id)()
#define TEST(name) JUDGE_TEST(name, false, __COUNTER__)
#define HIDDEN(name) JUDGE_TEST(name, true, __COUNTER__)
#define CHECK_EQ(expr, want) do { auto&& g_ = (expr); auto&& w_ = (want); if (!::judge::same(g_, w_)) ::judge::report(#expr, ::judge::show(g_), ::judge::show(w_)); } while (0)
#define CHECK(expr) do { if (!(expr)) ::judge::report(#expr, "false", "true"); } while (0)
#define CHECK_OUTPUT(code, want) do { ::std::string g_ = ::judge::output([&] { code; }); ::std::string w_ = (want); if (g_ != w_) ::judge::report(#code, ::judge::show(g_), ::judge::show(w_)); } while (0)
int main() {
  int i = 0;
  for (auto& t : ::judge::tests()) {
    for (FILE* f : {stdout, stderr}) { ::std::fprintf(f, "\n@@%s\x1f" "begin\x1f%d\x1f%d\x1f%s\n", JUDGE_KEY, i, t.hidden, t.name); ::std::fflush(f); }
    pid_t pid = fork();
    if (pid == 0) { alarm(3); t.fn(); ::std::cout.flush(); ::std::exit(::judge::failed ? 1 : 0); }
    int st = 0; waitpid(pid, &st, 0);
    ::std::printf("\n@@%s\x1f" "end\x1f%d\x1f%d\x1f%d\n", JUDGE_KEY, i, WIFEXITED(st) ? WEXITSTATUS(st) : -1, WIFSIGNALED(st) ? WTERMSIG(st) : 0);
    ::std::fflush(stdout);
    ++i;
  }
  ::std::printf("\n@@%s\x1f" "done\x1f%d\n", JUDGE_KEY, i);
  return 0;
}
