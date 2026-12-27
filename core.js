// Phần dùng chung cho mọi trang: tìm phần tử, tải nội dung, địa chỉ trang
import { parseLesson, parseExercises } from "./util.js";
import { lang, LEVEL } from "./i18n.js";

export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cache = {};
export const get = (url, as = "text") => cache[url] ??= fetch(url).then(r => { if (!r.ok) throw new Error(url + " " + r.status); return r[as](); }).catch(e => { delete cache[url]; throw e; });
export const index = () => get("content/topics.json", "json");                    // nhóm và bài
export const brief = () => get("content/index.json", "json");                     // id câu hỏi và bài code của từng bài
export const finder = (l = lang()) => get(`content/search.${l}.json`, "json");    // tên mục, câu hỏi và bài code để tìm
export const all = async () => (await index()).groups.flatMap(g => g.topics.filter(x => x.ready).map(x => ({ ...x, color: g.color, group: g })));
export const lesson = (id, l = lang()) => get(`content/${l}/${id}.md`).then(parseLesson);
export const exercises = id => get(`exercises/${id}.txt`).then(s => parseExercises(s, id));
export const url = (...p) => "#/" + [lang(), ...p].join("/");
export const lvl = l => `<span class="lvl ${l}">${LEVEL[l]}</span>`;
export const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
export const typing = e => e.matches?.("input,textarea,select,[contenteditable]");
