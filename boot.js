// Chạy trước khi vẽ trang để không bị nháy sai màu hay sai cỡ chữ
(() => {
  const r = document.documentElement, get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const theme = get("cpp-theme"), size = get("cpp-size");
  if (theme) r.dataset.theme = theme;
  if (size) r.style.fontSize = size + "px";
  r.lang = /^#\/en/.test(location.hash) || (!location.hash && get("cpp-lang") === "en") ? "en" : "vi";
})();
