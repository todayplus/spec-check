/* 명세서 점검기 화면. 넣은 파일과 점검 결과는 이 화면이 열려 있는 동안만 메모리에 두고, 저장하는 것은 점검 기준뿐이다. */
(function () {
"use strict";
const $ = (s, r) => (r || document).querySelector(s), H = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const app = $("#app"), dlg = $("#dlg"), LV = SC.LV, KEY = "spec-check-v1";
let S = {}; try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* 저장소를 못 쓰는 창 */ }
let F = [], cur = 0, tab = "doc", show = { fix: true, check: true, info: false }, on = null, nth = 0, paste = false, seq = 0;
const narrow = () => matchMedia("(max-width:860px)").matches;
const say = (m, ms) => { const t = $("#toast"); t.textContent = m; try { t.hidePopover(); } catch { /* 닫혀 있음 */ } t.showPopover(); clearTimeout(say.t); say.t = setTimeout(() => { try { t.hidePopover(); } catch { /* 이미 닫힘 */ } }, ms || 2600); };
const kb = f => f.rule + "|" + f.msg.replace(/\d+곳/g, "");

/* ---------- 파일 ---------- */
async function load(x) {
  x.busy = "읽는 중"; draw();
  try {
    if (x.handle) x.file = await x.handle.getFile(); const r = x.text != null ? RD.plain(x.text) : await RD.file(x.file, m => { x.busy = m; const e = document.querySelector("[data-busy='" + x.id + "']"); if (e) e.textContent = m; });
    x.stamp = x.file ? x.file.lastModified : 0; x.src = r; x.err = ""; examine(x);
  } catch (e) { x.err = /could not be read|NotReadable|NotFound/i.test(e.name + e.message) ? "파일이 바뀌었거나 옮겨져 읽지 못했습니다. 다시 넣어 주세요" : e.message || "읽지 못했습니다"; x.res = null; }
  x.busy = ""; if (F[cur] === x) { on = null; } draw();
}
function examine(x) {
  const was = x.res && new Set(x.res.finds.filter(f => f.level !== "info").map(kb)); x.res = SC.check(x.src.paras, Object.assign({}, S, { doc: x.src.doc }));
  x.skip = new Set(x.res.finds.filter(f => x.gone.has(kb(f))).map(f => f.id));
  if (was && x.again) { const now = new Set(x.res.finds.map(kb)); x.done = [...was].filter(k => !now.has(k)).length; x.fresh = x.res.finds.filter(f => f.level !== "info" && !was.has(kb(f))).length; } x.again = false;
}
function add(list) {
  const first = F.length; for (const { file, handle, text, name } of list) { const n = name || file.name, old = F.findIndex(x => x.name === n && text == null); const x = { id: ++seq, name: n, file, handle, text, gone: new Set(), res: null }; if (old >= 0) { Object.assign(x, { gone: F[old].gone, res: F[old].res, src: F[old].src, skip: F[old].skip || new Set(), again: !!F[old].res }); F[old] = x; cur = old; } else { F.push(x); cur = Math.min(first, F.length - 1); } load(x); }
  paste = false; tab = narrow() ? "lst" : "doc"; draw();
}
async function openPick() { if (window.showOpenFilePicker && !inFrame()) { try { const hs = await showOpenFilePicker({ multiple: true, types: [{ description: "명세서", accept: { "application/octet-stream": [".docx", ".hwp", ".hwpx", ".pdf", ".txt"] } }] }); add(await Promise.all(hs.map(async handle => ({ handle, file: await handle.getFile() })))); return; } catch (e) { if (e.name === "AbortError") return; } } $("#pick").click(); }
const inFrame = () => { try { return window.top !== window; } catch { return true; } };
$("#pick").onchange = e => { const l = [...e.target.files]; e.target.value = ""; if (l.length) add(l.map(file => ({ file }))); };
/* 한글이나 워드에서 고쳐 저장하고 돌아오면 저절로 다시 점검 */
addEventListener("focus", async () => { for (const x of F) if (x.handle && !x.busy) { try { const f = await x.handle.getFile(); if (f.lastModified !== x.stamp) { x.again = true; await load(x); if (x.res) say("고친 파일을 다시 점검했습니다"); } } catch { /* 옮겼거나 지운 파일은 그대로 둔다 */ } } });

/* ---------- 그리기 ---------- */
function draw() {
  const nav = $("#files"); nav.hidden = !F.length; nav.innerHTML = F.map((x, i) => { const n = x.res ? x.res.finds.filter(f => f.level === "fix" && !x.skip.has(f.id)).length : null; return '<div class="fi" aria-current="' + (i === cur && !paste) + '"><button data-a="file" data-i="' + i + '" title="' + H(x.name) + '">' + H(x.name) + "</button>" + (x.busy ? '<span class="n z" data-busy="' + x.id + '">' + H(x.busy) + "</span>" : x.err ? '<span class="n">못 읽음</span>' : '<span class="n' + (n ? "" : " z") + '" title="고칠 것">' + n + "</span>") + '<button class="x" data-a="close" data-i="' + i + '" aria-label="' + H(x.name) + ' 닫기">×</button></div>'; }).join("");
  if (!F.length || paste) return empty(); const x = F[cur];
  if (!x.res) { app.innerHTML = '<div class="empty"><div class="drop"><h2>' + (x.err ? "읽지 못했습니다" : "읽고 있습니다") + "</h2><p>" + H(x.err || x.name) + "</p>" + (x.err ? '<div class="row"><button class="b p" data-a="open">다른 파일 넣기</button></div>' : "") + "</div></div>"; return; }
  app.innerHTML = '<div class="work' + (tab === "lst" ? " lst" : "") + '"><section class="side" aria-label="지적 목록"><div class="sum"></div><div class="list"></div></section><section class="sheet' + (tab === "lst" ? " lst" : "") + '"><div class="tabs" role="tablist">' + [["lst", "지적"], ["doc", "원문"], ["claims", "청구항"], ["signs", "부호"]].map(([k, n]) => '<button role="tab" class="' + (k === "lst" ? "only" : "") + '" data-a="tab" data-k="' + k + '" aria-selected="' + (tab === k) + '">' + n + (k === "claims" ? " " + x.res.stat.claims : k === "signs" ? " " + x.res.stat.signs : "") + "</button>").join("") + '</div><div class="pane"></div></section></div>';
  drawList(x); drawPane(x);
}
function empty() {
  app.innerHTML = paste ? '<div class="empty pal"><h2>명세서 글을 붙여 넣으세요</h2><textarea id="pt" aria-label="명세서 글" placeholder="【발명의 설명】부터 붙여 넣으면 전부 점검하고, 청구항만 붙여 넣으면 청구항만 점검합니다."></textarea><div class="acts"><button class="b p" data-a="paste-ok">점검하기</button><button class="b" data-a="paste-no">취소</button></div></div>'
    : '<div class="empty"><div class="drop"><h2>점검할 명세서를 넣으세요</h2><p>파일을 이 화면에 끌어다 놓거나 골라 넣습니다. 워드(docx), 한글(hwp·hwpx), PDF, txt를 읽습니다. 여러 건을 한꺼번에 넣을 수 있습니다.</p><div class="row"><button class="b p" data-a="open">파일 고르기</button><button class="b" data-a="paste">글 붙여넣기</button><button class="b" data-a="demo">예시로 보기</button></div></div><p class="safe"><span><b>파일은 이 컴퓨터 안에서만 읽습니다.</b> 이 페이지는 밖으로 나가는 연결이 막혀 있어 명세서 내용이 전송되지 않습니다. 창을 닫으면 넣은 내용도 사라집니다.</span></p></div>';
  if (paste) $("#pt").focus();
}
const live = x => x.res.finds.filter(f => !x.skip.has(f.id));
function drawList(x) {
  const a = live(x), n = l => a.filter(f => f.level === l).length, list = a.filter(f => show[f.level]), docx = !!x.src.keep; let g = "";
  $(".sum").innerHTML = '<div class="lv">' + ["fix", "check", "info"].map(l => '<button class="' + l + '" data-a="lv" data-k="' + l + '" aria-pressed="' + show[l] + '"><b>' + n(l) + "</b><span>" + LV[l] + "</span></button>").join("") + "</div>"
    + (x.done != null ? '<p class="msg good">지난 점검에서 ' + x.done + "건이 해결됐습니다" + (x.fresh ? ". 새로 나온 지적은 " + x.fresh + "건입니다" : "") + "</p>" : "") + (x.res.partial ? '<p class="msg">명세서의 일부로 보고 식별항목 누락은 점검하지 않았습니다.</p>' : "") + (x.src.note ? '<p class="msg">' + H(x.src.note) + "</p>" : "") + (x.skip.size ? '<p class="msg">넘긴 지적 ' + x.skip.size + '건 <button class="t" data-a="unskip">되살리기</button></p>' : "")
    + '<div class="acts"><button class="b s" data-a="copy">목록 복사</button><button class="b s" data-a="txt">목록 저장</button>' + (docx ? '<button class="b s" data-a="mark" title="지적한 곳에 메모와 형광을 단 워드 파일">메모 단 워드 저장</button>' : "") + "</div>";
  $(".list").innerHTML = list.map(f => { const h = f.level + f.group; let o = ""; if (h !== g) { g = h; o = "<h3>" + LV[f.level] + " · " + SC.GROUPS[f.group] + "</h3>"; } return o + card(x, f); }).join("") || '<p class="none">' + (a.length ? "고른 등급의 지적이 없습니다." : "지적할 것을 찾지 못했습니다. 내용의 옳고 그름은 사람이 읽어 확인해야 합니다.") + "</p>";
}
function card(x, f) {
  const o = on === f.id, n = f.at.length, p = f.at[o ? Math.min(nth, n - 1) : 0]; let q = "";
  if (o && p) { const t = x.res.lines[p.i].t, whole = p.e - p.s > 90 || p.e <= p.s, s = Math.max(0, p.s - 22), e = whole ? Math.min(t.length, p.s + 110) : Math.min(t.length, p.e + 30); if (t.trim()) q = '<p class="q">' + (s ? "…" : "") + H(t.slice(s, p.s)) + (whole ? H(t.slice(p.s, e)) : "<mark>" + H(t.slice(p.s, p.e)) + "</mark>" + H(t.slice(p.e, e))) + (e < t.length ? "…" : "") + "</p>"; }
  return '<div class="f ' + f.level + (o ? " on" : "") + '" data-f="' + f.id + '"><div class="h"><span class="k">' + H(SC.RULES[f.rule][1]) + '</span></div><button class="m" data-a="go" aria-expanded="' + o + '">' + H(f.msg) + '</button><div class="d">' + q + (f.sug ? '<div class="g"><span><b>' + (SC.tip(f.sug) ? "방법" : "고칠 문안") + "</b> " + H(f.sug) + "</span>" + (SC.tip(f.sug) ? "" : '<button class="b s" data-a="sug">복사</button>') + "</div>" : "") + '<div class="r">' + (n > 1 ? "<em>" + (Math.min(nth, n - 1) + 1) + " / " + n + '곳</em><button class="b s" data-a="prev" aria-label="앞 위치">이전</button><button class="b s" data-a="next" aria-label="다음 위치">다음</button>' : "<em></em>") + (narrow() && n ? '<button class="b s" data-a="see">원문 보기</button>' : "") + '<button class="b s" data-a="skip">넘기기</button></div></div></div>';
}
function drawPane(x) {
  const P = $(".pane"), R = x.res; if (!P || tab === "lst") return;
  if (tab === "claims") {
    if (!R.claims.length) { P.innerHTML = '<p class="none">청구항이 없습니다.</p>'; return; }
    const kids = {}, C = new Map(R.claims.map(c => [c.n, c])), top = []; for (const c of R.claims) { const u = c.cites.find(n => C.has(n) && n < c.n); if (u && c.dep) (kids[u] = kids[u] || []).push(c); else top.push(c); }
    const lim = S.claimLen || SC.DEFAULTS.claimLen, bad = c => live(x).filter(f => f.group === "claim" && f.level === "fix" && f.at.some(a => { const o = R.claims.filter(z => z.i <= a.i).pop(); return R.lines[a.i].sec === "청구" && o === c; })).length;
    const item = c => '<li><button class="c1" data-a="line" data-i="' + c.i + '"><span class="top"><b>청구항 ' + c.n + "</b><small>" + (c.cites.length ? "제 " + c.cites.join(", ") + " 항 인용" : "독립항, " + H(c.kind)) + '</small><small class="' + (c.n === 1 && c.len > lim ? "bad" : "") + '">' + c.len + "자</small>" + (bad(c) ? '<small class="bad">고칠 것 ' + bad(c) + "건</small>" : "") + "</span><span>" + H(c.tail.length > 90 ? "…" + c.tail.slice(-88) : c.tail) + "</span>" + (c.elems.length ? '<span class="el">' + H(c.elems.join(" / ")) + "</span>" : "") + "</button>" + (kids[c.n] ? "<ul>" + kids[c.n].map(item).join("") + "</ul>" : "") + "</li>";
    P.innerHTML = '<div class="pad"><p>독립항 ' + R.stat.indep + "개, 모두 " + R.stat.claims + "개입니다. 종속항은 인용한 항 아래에 놓았습니다.</p><div class=\"tree\"><ul style=\"margin:0;padding:0;border:0\">" + top.map(item).join("") + "</ul></div></div>"; return;
  }
  if (tab === "signs") {
    if (!R.signs.length) { P.innerHTML = '<p class="none">부호가 없습니다.</p>'; return; }
    P.innerHTML = '<div class="pad"><p>상세설명에서 쓴 부호를 부호의 설명과 맞춰 본 표입니다. 부호를 누르면 처음 쓴 곳으로 갑니다.</p><div class="tw"><table><thead><tr><th>부호</th><th>부호의 설명</th><th class="r">쓴 곳</th><th>다르게 부른 이름</th></tr></thead><tbody>' + R.signs.map((s, i) => '<tr class="' + (!s.def ? "bad" : !s.n || s.calls.length ? "warn" : "") + '"><td><button class="t" data-a="sign" data-i="' + i + '">' + H(s.c) + "</button></td><td>" + (s.def ? H(s.name) : '<span style="color:var(--red)">표에 없음</span>') + '</td><td class="r">' + s.n + "</td><td>" + s.calls.map(c => H(c[0]) + " " + c[1] + "곳").join(", ") + "</td></tr>").join("") + "</tbody></table></div></div>"; return;
  }
  /* 원문: 지적한 자리에 밑줄, 긴 범위는 왼쪽 줄 */
  const M = new Map(), bars = new Map(); for (const f of live(x)) { if (f.level === "info" && f.id !== on) continue; f.at.forEach((a, k) => { if (a.e - a.s > 90 || a.e <= a.s) { if (f.level !== "info") { const o = bars.get(a.i); if (o !== "fix") bars.set(a.i, f.level); } } else { if (!M.has(a.i)) M.set(a.i, []); M.get(a.i).push({ s: a.s, e: a.e, f, k }); } }); }
  const blanks = !((S.off || []).includes("blank")) && x.src.doc.kind !== "pdf"; let h = "";
  R.lines.forEach((l, i) => { const q = x.src.paras[l.p]; if (!l.t.trim()) { if (q.img) h += '<p class="im" id="L' + i + '">그림</p>'; else if (blanks) h += '<p class="bl" id="L' + i + '">빈 문단</p>'; return; } let t = ""; const m = M.get(i); if (!m) t = H(l.t); else { const c = [...new Set([0, l.t.length, ...m.flatMap(r => [r.s, r.e])])].sort((a, b) => a - b); for (let j = 0; j < c.length - 1; j++) { const w = m.filter(r => r.s <= c[j] && r.e >= c[j + 1]).sort((a, b) => (a.f.level === "fix" ? 0 : 1) - (b.f.level === "fix" ? 0 : 1)); const s = H(l.t.slice(c[j], c[j + 1])); t += w.length ? '<i class="' + w[0].f.level + '" data-f="' + w[0].f.id + '" data-k="' + w[0].k + '" title="' + H(w.map(r => r.f.msg).join("\n")) + '">' + s + "</i>" : s; } } h += '<p id="L' + i + '" class="' + (l.h ? "hd" : "") + (l.h === "claim" ? " cl" : "") + (l.sec ? "" : " no") + (bars.has(i) ? " bar-" + bars.get(i) : "") + '">' + t + (q.img ? ' <small>[그림]</small>' : "") + "</p>"; });
  P.innerHTML = '<div class="doc">' + h + "</div>"; focusAt(x, false);
}
/** 고른 지적의 자리를 원문에서 보여 준다 */
function focusAt(x, jump) {
  document.querySelectorAll(".doc .now").forEach(e => e.classList.remove("now")); const f = x.res.finds.find(f => f.id === on); if (!f || !f.at.length) return; const k = Math.min(nth, f.at.length - 1), a = f.at[k], p = $("#L" + a.i); if (!p) return;
  const m = [...p.querySelectorAll("i")].filter(e => +e.dataset.f === f.id && +e.dataset.k === k); if (m.length) m.forEach(e => e.classList.add("now")); else p.classList.add("now"); if (jump !== false) into(m[0] || p);
}
function into(e) { const P = $(".pane"); if (narrow()) { scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight * .35 }); return; } P.scrollTop += e.getBoundingClientRect().top - P.getBoundingClientRect().top - P.clientHeight * .35; }
function pickF(id, k, jump) {
  const x = F[cur], same = on === id; on = id; nth = k || 0; const f = x.res.finds.find(f => f.id === id); if (!f) return; if (!show[f.level]) { show[f.level] = true; drawList(x); } const L = $(".list"), top = L.scrollTop; document.querySelectorAll(".f").forEach(e => { const i = +e.dataset.f; if (i === id || e.classList.contains("on")) e.outerHTML = card(x, x.res.finds.find(z => z.id === i)); }); L.scrollTop = top;
  if (tab !== "doc" && !narrow()) { tab = "doc"; tabs(); } if (tab === "doc") { if (f.level === "info" || !same) { const P = $(".pane"), y = P.scrollTop; if (f.level === "info") { drawPane(x); P.style.scrollBehavior = "auto"; P.scrollTop = y; P.style.scrollBehavior = ""; } } focusAt(x, jump); }
}
function tabs() { document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.k === tab)); document.querySelectorAll(".work,.sheet").forEach(e => e.classList.toggle("lst", tab === "lst")); drawPane(F[cur]); }

/* ---------- 점검 기준 ---------- */
function settings() {
  const D = SC.DEFAULTS, v = k => H(S[k] == null ? D[k] : S[k]), off = new Set(S.off || []);
  dlg.innerHTML = '<form method="dialog"><div class="dh"><h2 id="dt">점검 기준</h2><button class="b s" value="x">닫기</button></div><div class="db"><div class="two"><label class="w">청구항 수 한도<input type="number" name="maxClaims" min="0" max="200" value="' + v("maxClaims") + '"><small>0이면 보지 않습니다</small></label><label class="w">청구항 1 글자수 기준<input type="number" name="claimLen" min="0" max="9999" value="' + v("claimLen") + '"><small>공백 포함. 0이면 보지 않습니다</small></label></div>'
    + '<label class="w">쓰지 않기로 한 말<textarea name="banned" placeholder="예: 업샘플링, 상향 샘플링">' + v("banned") + "</textarea><small>쉼표로 구분합니다. 용어를 바꾼 뒤 옛말이 남았는지 볼 때 씁니다</small></label>"
    + '<label class="w">다르게 적기 쉬운 말<textarea name="pairs">' + v("pairs") + "</textarea><small>같은 뜻끼리 빗금으로 묶고 쉼표로 구분합니다</small></label>"
    + '<label class="w">청구항 전체에서 피할 표현<textarea name="vague">' + v("vague") + '</textarea></label><label class="w">독립항에서 피할 표현<textarea name="indep">' + v("indep") + "</textarea></label>"
    + '<div class="rl">' + Object.entries(SC.GROUPS).map(([g, n]) => "<h3>" + n + "</h3>" + Object.entries(SC.RULES).filter(r => r[1][0] === g).map(([k, r]) => '<label><input type="checkbox" name="r" value="' + k + '"' + (off.has(k) ? "" : " checked") + "><span>" + H(r[1]) + "<small>" + H(r[2]) + "</small></span></label>").join("")).join("") + '</div></div><div class="df"><button type="button" class="b" data-a="reset" style="margin-right:auto">처음 기준으로</button><button class="b p" value="ok">적용</button></div></form>';
  dlg.returnValue = ""; dlg.showModal();
}
dlg.addEventListener("close", () => { if (dlg.returnValue !== "ok") return; const f = $("form", dlg), D = SC.DEFAULTS, n = {}; for (const k of ["maxClaims", "claimLen"]) { const v = Math.max(0, Math.round(+f[k].value || 0)); if (v !== D[k]) n[k] = v; } for (const k of ["banned", "pairs", "vague", "indep"]) if (f[k].value.trim() !== D[k]) n[k] = f[k].value.trim(); const o = [...f.querySelectorAll("[name=r]")].filter(e => !e.checked).map(e => e.value); if (o.length) n.off = o; keep(n); say("바뀐 기준으로 다시 점검했습니다"); });
function keep(n) { S = n; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 저장소를 못 쓰면 이번만 적용 */ } F.forEach(x => x.src && !x.err && examine(x)); on = null; draw(); }

/* ---------- 내보내기 ---------- */
async function copy(t, m) { try { await navigator.clipboard.writeText(t); } catch { const e = document.createElement("textarea"); e.value = t; e.style.cssText = "position:fixed;opacity:0"; document.body.append(e); e.select(); document.execCommand("copy"); e.remove(); } say(m); }
function save(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); if (inFrame()) say("미리보기 화면에서는 저장이 막힐 수 있습니다", 4000); }
const stem = x => x.name.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]/g, " ");
const DEMO = () => ["【발명의 설명】", "【발명의 명칭】", "화분 급수 제어 장치{APPARATUS FOR CONTROLLING WATERING OF PLANT POT}", "【기술분야】", "본 발명은 화분 급수 장치에 관한 것이다.", "【발명의 배경이 되는 기술】", "종래의 급수 기구는 정해진 시각에만 물을 공급하므로, 흙의 상태에 맞추어 물을 공급하기 어려운 문제가 있습니다.", "【발명의 내용】", "【해결하고자 하는 과제】", "본 발명의 목적은, 흙의 수분 상태에 따라 물의 공급량을 조절하는 화분 급수 제어 장치를 제공하는 것이다.", "【과제의 해결 수단】", "이러한 목적을 달성하기 위하여 본 발명의 일실시예는, 화분에 담긴 흙의 수분값을 측정하는 수분센서부; 상기 수분값에 따라 급수량을 산출하는 급수량산출부; 및 상기 급수량에 따라 상기 화분에 물을 공급하는 급수밸브부;를 포함하는, 화분 급수 제어 장치를 제공한다.", "【발명의 효과】", "본 발명의 일실시예에 의하면, 흙의 수분 상태에 맞는 양의 물을 공급할 수 있는 효과가 있다.", "【도면의 간단한 설명】", "도 1은 본 발명의 일실시예에 따른 화분 급수 제어 장치를 나타낸 블록도이다.", "【발명을 실시하기 위한 구체적인 내용】", "이하, 본 발명의 일부 실시예들을 예시적인 도면을 통해 상세하게 설명한다. 동일한 구성요소들에 대해서는 가능한 한 동일한 부호를 가지도록 하고 있음에 유의해야 한다.", "도 1을 참조하면, 화분 급수 제어 장치(100)는 수분센서부(110), 급수량산출부(120) 및 급수밸브부(130)를 포함할 수 있다.", "수분센서부(110)은 화분에 담긴 흙의 수분값(i1)을 측정할 수 있다.", "급수량계산부(120)는 상기 수분값(i1)에 따라 급수량(i3)을 산출할 수 있다.", "", "급수밸브부(130)는 도 3에 도시된 바와 같이 급수량(i3)에 따라 화분에 물을 공급할 수 있다.", "저장부(150)는 급수량(i3)을 저장할 수 있다.", "이상의 설명은 본 발명의 기술 사상을 예시적으로 설명한 것에 불과하며, 다양한 수정 및 변형이 가능할 것이다.", "【부호의 설명】", "100 : 화분 급수 제어 장치", "110 : 수분센서부", "120 : 급수량산출부", "130 : 급수밸브부", "140 : 온도센서부", "i1 : 수분값", "i3 : 급수량", "【청구범위】", "【청구항 1】", "화분에 담긴 흙의 수분값을 측정하는 수분센서부;", "상기 수분값에 따라 급수량을 산출하는 급수량산출부; 및", "상기 급수량에 따라 상기 화분에 물을 공급하는 급수밸브부;", "를 포함하는, 화분 급수 제어 장치.", "【청구항 2】", "제 1 항에 있어서,", "상기 화분의 온도를 측정하는 온도센서부;", "를 더 포함하는, 화분 급수 제어 장치.", "【청구항 3】", "제 1 항에 있어서,", "상기 급수량산출부는,", "상기 온도센서부에서 측정한 온도에 따라 필요에 따라 상기 급수량을 보정하는, 화분 급수 제어 방법.", "【요약서】", "【요약】", "본 발명은 화분 급수 제어 장치에 관한 것이다.", "【대표도】", "도 1", "【도면】", "【도 1】"].join("\n");

/* ---------- 누르기 ---------- */
document.addEventListener("click", async e => {
  const mk = e.target.closest(".doc i"); if (mk) { pickF(+mk.dataset.f, +mk.dataset.k, false); const c = $(".f.on"); if (c && !narrow()) { const L = $(".list"); L.scrollTop += c.getBoundingClientRect().top - L.getBoundingClientRect().top - 60; } else if (c) { const f = F[cur].res.finds.find(f => f.id === on); say(f.msg, 4200); } return; }
  const b = e.target.closest("[data-a]"), card = e.target.closest(".f"), x = F[cur]; if (!b) { if (card && !String(getSelection())) { const id = +card.dataset.f; if (on !== id) pickF(id, 0); } return; }
  const a = b.dataset.a, i = +b.dataset.i, f = card && x.res.finds.find(z => z.id === +card.dataset.f);
  if (a === "open") openPick(); else if (a === "set") settings(); else if (a === "reset") { dlg.close("x"); keep({}); say("처음 기준으로 되돌렸습니다"); }
  else if (a === "paste") { paste = true; draw(); } else if (a === "paste-no") { paste = false; draw(); } else if (a === "paste-ok") { const t = $("#pt").value; if (t.trim().length < 15) return say("점검할 글이 없습니다"); add([{ text: t, name: "붙여넣은 글 " + (F.filter(z => z.text != null).length + 1) }]); }
  else if (a === "demo") add([{ text: DEMO(), name: "예시 명세서" }]);
  else if (a === "file") { cur = i; paste = false; on = null; draw(); } else if (a === "close") { F.splice(i, 1); if (cur >= i && cur) cur--; on = null; draw(); }
  else if (a === "tab") { tab = b.dataset.k; tabs(); if (tab === "doc") focusAt(x); else if (narrow()) scrollTo(0, 0); }
  else if (a === "lv") { show[b.dataset.k] = !show[b.dataset.k]; drawList(x); const n = document.querySelector('[data-a="lv"][data-k="' + b.dataset.k + '"]'); if (n) n.focus(); }
  else if (a === "go") { if (on === f.id) { on = null; card.outerHTML = cardOf(x, f); focusAt(x, false); } else pickF(f.id, 0); const n = document.querySelector('.f[data-f="' + f.id + '"] .m'); if (n) n.focus({ preventScroll: true }); }
  else if (a === "prev" || a === "next") { pickF(f.id, (nth + (a === "next" ? 1 : f.at.length - 1)) % f.at.length); const n = document.querySelector('.f.on [data-a="' + a + '"]'); if (n) n.focus({ preventScroll: true }); }
  else if (a === "see") { tab = "doc"; tabs(); focusAt(x); } else if (a === "sug") copy(f.sug, "고칠 문안을 복사했습니다");
  else if (a === "skip") { x.gone.add(kb(f)); x.skip.add(f.id); on = null; const y = $(".list").scrollTop; draw(); $(".list").scrollTop = y; } else if (a === "unskip") { x.gone.clear(); x.skip.clear(); draw(); }
  else if (a === "line") { tab = "doc"; tabs(); const p = $("#L" + i); if (p) { p.classList.add("now"); into(p); } }
  else if (a === "sign") { const s = x.res.signs[i], p = s.at[0] || s.def; tab = "doc"; tabs(); const l = p && $("#L" + p.i); if (l) { l.classList.add("now"); into(l); } }
  else if (a === "copy") copy(SC.report(x.res, x.name, x.skip), "지적 목록을 복사했습니다"); else if (a === "txt") save(new Blob(["\ufeff" + SC.report(x.res, x.name, x.skip).replace(/\n/g, "\r\n")], { type: "text/plain" }), stem(x) + " 점검 결과.txt");
  else if (a === "mark") { b.disabled = true; b.textContent = "만드는 중"; try { save(await RD.mark(x.src.keep, x.res, x.skip), stem(x) + " 검수본.docx"); } catch (err) { say("만들지 못했습니다: " + err.message, 5000); } b.disabled = false; b.textContent = "메모 단 워드 저장"; }
});
const cardOf = card;
/* 위아래 화살표로 다음 지적 */
document.addEventListener("keydown", e => { if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || dlg.open || !F[cur] || !F[cur].res || paste) return; const d = e.key === "j" || e.key === "ㅓ" ? 1 : e.key === "k" || e.key === "ㅏ" ? -1 : 0; if (!d) return; const a = [...document.querySelectorAll(".f")], n = a.findIndex(c => +c.dataset.f === on), t = a[Math.max(0, Math.min(a.length - 1, n + d))]; if (t) { pickF(+t.dataset.f, 0); $(".f.on").scrollIntoView({ block: "nearest" }); } });
/* 끌어다 놓기 */
let deep = 0; const hasF = e => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
addEventListener("dragenter", e => { if (hasF(e)) { deep++; document.body.classList.add("over"); } }); addEventListener("dragleave", e => { if (hasF(e) && --deep <= 0) { deep = 0; document.body.classList.remove("over"); } }); addEventListener("dragover", e => { if (hasF(e)) e.preventDefault(); });
addEventListener("drop", async e => { if (!hasF(e)) return; e.preventDefault(); deep = 0; document.body.classList.remove("over"); const it = [...e.dataTransfer.items].filter(i => i.kind === "file"), l = await Promise.all(it.map(async i => { const file = i.getAsFile(); let handle = null; if (i.getAsFileSystemHandle && !inFrame()) try { handle = await i.getAsFileSystemHandle(); } catch { /* 없으면 파일만 */ } if (handle && handle.kind === "directory") return { dir: true }; return { file, handle }; })); if (l.some(x => x.dir)) say("폴더는 읽지 않습니다. 파일을 골라 넣어 주세요"); const g = l.filter(x => x.file && !x.dir); if (g.length) add(g); });
addEventListener("resize", () => { if (F[cur] && F[cur].res && !narrow() && tab === "lst") { tab = "doc"; draw(); } });
if ("serviceWorker" in navigator && location.protocol === "https:" && !inFrame()) navigator.serviceWorker.register("sw.js").catch(() => {});
draw();
})();
