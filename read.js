/* 명세서 파일 읽기와 검수본 만들기 (브라우저 전용). 파일은 이 화면 안에서만 다루고 밖으로 보내지 않음.
 *
 *   RD.file(File, 알림)      → { paras, doc, note, keep }   paras는 rules.js의 문단, keep은 검수본을 만들 때 씀
 *   RD.mark(keep, 결과, 뺄 것) → Blob   지적한 곳에 메모와 형광을 단 워드 파일
 */
(function () {
"use strict";
const LIB = new URL("lib/", document.baseURI).href, MAX = 80 * 1024 * 1024, js = {};
const script = f => js[f] || (js[f] = new Promise((ok, no) => { const s = document.createElement("script"); s.src = LIB + f; s.onload = ok; s.onerror = () => { delete js[f]; no(new Error("읽기 도구를 불러오지 못했습니다. 인터넷에 연결한 뒤 한 번 더 열어 주세요")); }; document.head.append(s); }));
const bad = m => { throw new Error(m); };
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main", W14 = "http://purl.oclc.org/ooxml/wordprocessingml/main";
const xml = s => { const d = new DOMParser().parseFromString(s, "application/xml"); if (d.getElementsByTagName("parsererror").length) bad("문서 내용이 손상되어 읽지 못했습니다"); return d; };
const kid = (e, n) => { if (e) for (const c of e.childNodes) if (c.localName === n) return c; return null; };
const at = (e, n) => e ? e.getAttributeNS(W, n) || e.getAttribute("w:" + n) || e.getAttributeNS(W14, n) || e.getAttribute(n) || "" : "";
const on = e => !!e && !/^(0|false|off|none)$/.test(at(e, "val"));

/* ---------- 워드 ---------- */
const GA = "가나다라마바사아자차카타파하";
const roman = n => { let s = ""; for (const [v, c] of [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]]) while (n >= v) { s += c; n -= v; } return s; };
const letter = n => String.fromCharCode(97 + (n - 1) % 26).repeat(Math.ceil(n / 26));
const NF = { lowerLetter: letter, upperLetter: n => letter(n).toUpperCase(), lowerRoman: roman, upperRoman: n => roman(n).toUpperCase(), ganada: n => GA[(n - 1) % 14], decimalEnclosedCircle: n => n <= 20 ? String.fromCharCode(0x245f + n) : "" + n, decimalZero: n => String(n).padStart(2, "0"), bullet: () => "" };
function numbering(d) {
  const abs = {}, num = {}, cnt = {}; if (!d) return () => "";
  for (const a of d.getElementsByTagNameNS("*", "abstractNum")) { const l = abs[at(a, "abstractNumId")] = {}; for (const v of a.childNodes) if (v.localName === "lvl") l[at(v, "ilvl")] = { s: +(at(kid(v, "start"), "val") || 1), f: at(kid(v, "numFmt"), "val") || "decimal", t: at(kid(v, "lvlText"), "val") }; }
  for (const n of d.getElementsByTagNameNS("*", "num")) num[at(n, "numId")] = at(kid(n, "abstractNumId"), "val");
  return (id, lv) => { const a = num[id], l = a != null && abs[a] && abs[a][lv]; if (!l || l.f === "none") return ""; const c = cnt[a] || (cnt[a] = {}); c[lv] = c[lv] == null ? l.s : c[lv] + 1; for (const k in c) if (+k > +lv) delete c[k]; if (l.f === "bullet") return ""; return l.t.replace(/%(\d)/g, (m, k) => { const x = abs[a][k - 1]; return x ? (NF[x.f] || String)(c[k - 1] == null ? x.s : c[k - 1]) : ""; }); };
}
async function docx(z) {
  const get = async n => z.file(n) ? xml(await z.file(n).async("string")) : null, main = "word/document.xml", D = await get(main), S = await get("word/styles.xml"), T = await get("word/theme/theme1.xml"), N = await get("word/numbering.xml"), C = await get("word/comments.xml");
  let theme = ""; if (T) for (const m of T.getElementsByTagNameNS("*", "minorFont")) for (const f of m.childNodes) if (f.localName === "font" && f.getAttribute("script") === "Hang") theme = f.getAttribute("typeface");
  /* 서식: 문서 기본값 → 스타일 → 문단 → 글자 */
  const pick = (pp, rp, o) => { const j = kid(pp, "jc"), s = kid(pp, "spacing"), z = kid(rp, "sz"), f = kid(rp, "rFonts"), n = kid(pp, "numPr"); if (j) o.jc = at(j, "val"); if (s && at(s, "line")) o.line = at(s, "lineRule") && at(s, "lineRule") !== "auto" ? 0 : +at(s, "line") / 240; if (z) o.sz = +at(z, "val"); if (f) { const v = at(f, "eastAsia") || (at(f, "eastAsiaTheme") ? theme : ""); if (v) o.font = v; } if (n) { const i = kid(n, "numId"), l = kid(n, "ilvl"); if (i) o.num = at(i, "val"); if (l) o.lv = at(l, "val"); } const h = kid(rp, "vanish"); if (h) o.van = on(h); return o; };
  const base = {}, st = {}; let normal = ""; if (S) { const d = S.getElementsByTagNameNS("*", "docDefaults")[0]; if (d) pick(kid(kid(d, "pPrDefault"), "pPr"), kid(kid(d, "rPrDefault"), "rPr"), base); for (const s of S.getElementsByTagNameNS("*", "style")) { const id = at(s, "styleId"); st[id] = { up: at(kid(s, "basedOn"), "val"), s }; if (at(s, "type") === "paragraph" && on(s.getAttributeNode && { getAttributeNS: () => at(s, "default"), getAttribute: () => at(s, "default") }) && at(s, "default")) normal = id; } }
  const memo = {}, style = (id, g) => { if (!id || !st[id] || g > 12) return Object.assign({}, base); if (memo[id]) return Object.assign({}, memo[id]); const o = style(st[id].up, (g || 0) + 1); pick(kid(st[id].s, "pPr"), kid(st[id].s, "rPr"), o); memo[id] = o; return Object.assign({}, o); };
  const next = numbering(N), paras = [], map = []; let ins = 0, del = 0, auto = 0;
  const skip = new Set(["del", "moveFrom", "Fallback", "pPr", "rPr", "delText", "instrText", "txbxContent"]);
  const body = D.getElementsByTagNameNS("*", "body")[0] || bad("워드 문서의 본문을 찾지 못했습니다");
  const walk = (e, tbl) => { for (const c of e.childNodes) { if (c.nodeType !== 1) continue; const n = c.localName; if (n === "p" && /wordprocessingml/.test(c.namespaceURI)) para(c, tbl); else if (n !== "sectPr" && !skip.has(n)) walk(c, tbl || n === "tbl"); } };
  function para(p, tbl) {
    const pp = kid(p, "pPr"), o = style(at(kid(pp, "pStyle"), "val") || normal); pick(pp, null, o); let t = "", img = false, math = false, hl = 0, van = 0, rev = false, note = false, len = 0; const seg = [], szs = {}, fonts = {};
    const go = (e, r) => { for (const c of e.childNodes) { if (c.nodeType !== 1) continue; const n = c.localName;
      if (n === "del" || n === "moveFrom") { del++; rev = true; continue; } if (n === "ins" || n === "moveTo") { ins++; rev = true; go(c, r); continue; }
      if (n === "commentRangeStart" || n === "commentReference") { note = true; continue; } if (n === "drawing" || n === "pict" || n === "object") { img = true; continue; } if (n === "oMath" || n === "oMathPara") math = true; if (skip.has(n)) continue;
      if (n === "r") { const rp = kid(c, "rPr"), q = pick(null, rp, Object.assign({}, o)), h = kid(rp, "highlight"), a = t.length; go(c, c); const k = t.length - a; if (k) { szs[q.sz || 20] = (szs[q.sz || 20] || 0) + k; if (q.font) fonts[q.font] = (fonts[q.font] || 0) + k; if (h && at(h, "val") !== "none") hl += k; if (q.van) van += k; len += k; } continue; }
      if (n === "t") { seg.push({ e: c, s: t.length, n: c.textContent.length, r }); t += c.textContent; } else if (n === "br" || n === "cr") { if (at(c, "type") !== "page") t += "\n"; } else if (n === "tab" && c.parentNode.localName === "r") t += "\t"; else if (n === "noBreakHyphen") t += "-"; else if (n === "sym") t += "\u25a1"; else go(c, r); } };
    go(p, null); const top = m => { const k = Object.keys(m).sort((a, b) => m[b] - m[a])[0]; return k; };
    let lead = ""; if (o.num && o.num !== "0" && t.trim()) { lead = next(o.num, o.lv || "0"); if (lead) { lead += " "; auto++; } }
    paras.push({ t: lead + t, img, math, tbl: !!tbl, jc: o.jc === "start" ? "left" : o.jc || "left", line: o.line == null ? 1 : o.line, sz: +top(szs) || 0, font: top(fonts) || "", hl: hl > 0, van: van > 0 && van === len || van > 2, rev, note, auto: lead.trim() }); map.push({ p, seg, lead: lead.length });
  }
  walk(body); const sp = [...body.getElementsByTagNameNS("*", "sectPr")].pop(), sz = kid(sp, "pgSz"), mg = kid(sp, "pgMar"), v = (e, n) => e && at(e, n) !== "" ? +at(e, n) : null;
  return { paras, doc: { kind: "docx", ins, del, auto, notes: C ? C.getElementsByTagNameNS("*", "comment").length : 0, page: sz ? { w: v(sz, "w"), h: v(sz, "h"), top: v(mg, "top"), bottom: v(mg, "bottom"), left: v(mg, "left"), right: v(mg, "right") } : null }, keep: { z, D, map } };
}

/* ---------- 한글: hwpx ---------- */
async function hwpx(z) {
  const paras = [], names = Object.keys(z.files).filter(n => /^Contents\/section\d+\.xml$/i.test(n)).sort((a, b) => a.match(/\d+/) - b.match(/\d+/));
  for (const n of names) { const d = xml(await z.file(n).async("string")); const para = p => { let t = "", img = false, math = false; const inner = []; const go = e => { for (const c of e.childNodes) { if (c.nodeType !== 1) continue; const k = c.localName; if (k === "p") { inner.push(c); continue; } if (k === "secPr" || k === "colPr" || k === "header" || k === "footer" || k === "linesegarray") continue; if (k === "t") { for (const x of c.childNodes) t += x.nodeType === 3 ? x.data : x.localName === "lineBreak" ? "\n" : x.localName === "tab" ? "\t" : /Space$/.test(x.localName || "") ? " " : ""; continue; } if (k === "pic" || k === "ole" || k === "container") img = true; if (k === "equation") math = true; if (k === "tbl") img = true; if (k === "script" && math) { t += " " + c.textContent + " "; continue; } go(c); } }; go(p); paras.push({ t, img, math }); inner.forEach(para); }; for (const c of d.documentElement.childNodes) if (c.localName === "p") para(c); }
  return { paras, doc: { kind: "hwpx" } };
}

/* ---------- 한글 5.0 (.hwp) ---------- */
const u16 = (b, i) => b[i] | b[i + 1] << 8, u32 = (b, i) => (u16(b, i) | u16(b, i + 2) << 16) >>> 0;
async function inflate(b) {
  const ds = new DecompressionStream("deflate-raw"), w = ds.writable.getWriter(); w.write(b).catch(() => {}); w.close().catch(() => {});
  const r = ds.readable.getReader(), a = []; let n = 0; try { for (;;) { const { done, value } = await r.read(); if (done) break; a.push(value); n += value.length; if (n > 120e6) break; } } catch { /* 끝에 붙은 남는 바이트는 무시 */ }
  const o = new Uint8Array(n); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o;
}
async function hwp(buf) {
  await script("cfb.min.js"); let c; try { c = CFB.read(new Uint8Array(buf), { type: "array" }); } catch { bad("문서를 열지 못했습니다"); }
  const f = n => { const e = CFB.find(c, n); return e && e.content ? Uint8Array.from(e.content) : null; }, h = f("FileHeader");
  if (!h || !String.fromCharCode(...h.slice(0, 17)).startsWith("HWP Document File")) bad(f("WordDocument") ? "옛 워드 형식(.doc)입니다. docx로 저장해 다시 넣어 주세요" : "읽을 수 있는 문서가 아닙니다");
  const flag = u32(h, 36); if (flag & 2) bad("비밀번호가 걸린 한글 문서입니다"); if (flag & 4) bad("배포용 문서라 읽을 수 없습니다. 일반 문서로 저장해 다시 넣어 주세요");
  const paras = [];
  for (let s = 0; s < 200; s++) {
    let b = f("/BodyText/Section" + s) || f("Root Entry/BodyText/Section" + s); if (!b) break; if (flag & 1) b = await inflate(b); let cur = null, hf = 99;
    for (let i = 0; i + 4 <= b.length;) {
      const head = u32(b, i), tag = head & 1023, lv = head >>> 10 & 1023; let size = head >>> 20; i += 4; if (size === 4095) { size = u32(b, i); i += 4; }
      if (lv <= hf) hf = 99; if (tag === 71) { const id = String.fromCharCode(b[i + 3], b[i + 2], b[i + 1], b[i]); if (/^(head|foot|fn  |en  )$/.test(id) && lv < hf) hf = lv; if (id === "eqed" && cur) cur.math = true; }     // 머리말·꼬리말·각주 안의 문단은 본문으로 보지 않음
      if (tag === 66 && hf === 99) paras.push(cur = { t: "", img: false, math: false });
      if (tag === 88 && cur && hf === 99) { const n = u16(b, i + 4); let t = ""; for (let j = 0; j < n && i + 6 + 2 * j + 1 < b.length; j++) t += String.fromCharCode(u16(b, i + 6 + 2 * j)); cur.t += " " + t + " "; }                                    // 수식 스크립트
      if (tag === 67 && cur && hf === 99) { let t = ""; for (let j = i; j + 1 < i + size;) { const ch = u16(b, j); if (ch > 31) { t += String.fromCharCode(ch); j += 2; } else if (ch === 0 || ch === 10 || ch === 13 || ch >= 24) { t += ch === 10 ? "\n" : ch === 24 ? "-" : ch >= 30 ? " " : ""; j += 2; } else { if (ch === 9) t += "\t"; else if (ch === 11) cur.img = true; else if (ch === 2 || ch === 16) cur.ctl = true; j += 16; } } cur.t += t; }
      i += size;
    }
  }
  return { paras: paras.filter(p => p.t.trim() || !p.ctl), doc: { kind: "hwp" } };
}

/* ---------- PDF: 줄을 문단으로 다시 잇기 ---------- */
async function pdf(buf, say) {
  const L = await import(LIB + "pdf.min.mjs"); L.GlobalWorkerOptions.workerSrc = LIB + "pdf.worker.min.mjs";
  let d; try { d = await L.getDocument({ data: buf, cMapUrl: LIB + "cmaps/", cMapPacked: true, isEvalSupported: false }).promise; } catch (e) { bad(/password/i.test(e.name + e.message) ? "비밀번호가 걸린 PDF입니다" : "PDF를 열지 못했습니다"); }
  const lines = []; let blankPages = 0; const N = Math.min(d.numPages, 300);
  for (let i = 1; i <= N; i++) {
    say("PDF " + i + "/" + N + "쪽"); const p = await d.getPage(i), its = (await p.getTextContent()).items.filter(x => x.str), rows = [], H = p.view[3];
    for (const it of its) { const y = it.transform[5], x = it.transform[4], h = Math.abs(it.transform[3]) || 10; let r = rows.find(z => Math.abs(z.y - y) < h * .5); if (!r) rows.push(r = { y, h, c: [] }); r.c.push({ x, w: it.width, s: it.str }); }
    rows.sort((a, b) => b.y - a.y); let n = 0;
    for (const r of rows) { r.c.sort((a, b) => a.x - b.x); while (r.c.length && !r.c[0].s.trim()) r.c.shift(); if (!r.c.length) continue; let s = "", end = null; for (const c of r.c) { const g = end == null ? 0 : c.x - end; s += (g > r.h * .2 && !/\s$/.test(s) && !/^[\s,.;:)\]}]/.test(c.s) ? " " : "") + c.s; end = c.x + c.w; } s = s.replace(/[\ue000-\uf8ff]+/g, "").trim(); if (!s) continue; if (/^\s*[-–]?\s*\d+(\s*[-\/]\s*\d+)?\s*[-–]?\s*$/.test(s) && (r.y < H * .1 || r.y > H * .93)) continue; n += s.length; const c0 = r.c.find(c => c.s.replace(/[\ue000-\uf8ff\s]/g, "")); lines.push({ s, sp: /\s$/.test(r.c[r.c.length - 1].s), x: c0 ? c0.x : r.c[0].x, e: end, h: r.h, pg: i, y: r.y }); }
    if (n < 5) blankPages++; p.cleanup();
  }
  await d.destroy(); if (!lines.length) bad("글자가 들어 있지 않은 PDF입니다. 스캔본은 읽을 수 없으니 워드나 한글 파일을 넣어 주세요");
  const txt = lines.filter(l => l.s.trim().length > 15), mode = a => { const m = {}; a.forEach(v => { const k = Math.round(v / 3) * 3; m[k] = (m[k] || 0) + 1; }); return +Object.keys(m).sort((x, y) => m[y] - m[x])[0]; }, left = mode(txt.map(l => l.x)), right = Math.max(...txt.map(l => l.e).sort((a, b) => a - b).slice(0, Math.ceil(txt.length * .95))), out = []; let cur = null, pre = null;
  const head = s => /^\s*[【\[]\s*[^】\]]{1,40}[】\]]\s*$/.test(s) || /^\s*【/.test(s);
  /* 줄 끝에서 끊긴 낱말: 문서 안의 다른 곳에 붙여 쓴 꼴이 있으면 붙이고, 앞뒤가 따로 쓰였으면 띄운다 */
  const tok = s => s.replace(/[()"'“”‘’,.;:{}\[\]]/g, " ").split(/\s+/).filter(Boolean), seen = {}; lines.forEach(l => tok(l.s).slice(1, -1).forEach(w => { seen[w] = (seen[w] || 0) + 1; }));
  const glue = (a, b, sp) => { if (/^[,.;:)\]}]/.test(b)) return ""; if (sp || /[,.;:)]$/.test(a) || /[A-Za-z]$/.test(a) && /^[A-Za-z(]/.test(b)) return " "; const x = a.split(/\s+/).pop().replace(/^["'(]+/, ""), y = b.split(/\s+/)[0].replace(/[,.;:)"']+$/, ""); if (seen[x + y] || /^(은|는|이|가|을|를|의|에|와|과|로|으로|에서|에게|까지|부터|들|들을|들의|하는|하여|하고|되는|된|할|한다|된다)$/.test(y) && !/(은|는|을|를|의|에|와|과)$/.test(x)) return ""; const j = /(은|는|을|를|의|에|와|과|한|된|하는|되는|하여|에서|으로|로|및|이|가)$/; return seen[x] && (seen[y] || y.length > 1) || j.test(x) && x.length > 2 && y.length > 1 && seen[y] ? " " : ""; };
  let ttl = false; const dent = txt.filter(l => l.x > left + l.h * .6).length > txt.length * .08;
  for (const l of lines) { if (cur && ttl && !head(l.s)) { cur.t += (/[{]/.test(cur.t) || /[A-Za-z]$/.test(cur.t) ? " " : glue(pre.s, l.s, pre.sp)) + l.s; pre = l; continue; } const was = pre && /^\s*【\s*(발명|고안)의\s*명칭\s*】\s*$/.test(pre.s); ttl = was && !head(l.s); const short = pre && pre.e < right - pre.h * 2.2, start = !cur || head(l.s) || head(pre.s) || l.x > left + l.h * .6 && l.x > pre.x - 1 && !(short === false && Math.abs(l.x - pre.x) < 2) || short || !dent && /다\.$/.test(pre.s.trimEnd()); if (start) out.push(cur = { t: l.s.trim(), pg: l.pg }); else cur.t += glue(pre.s, l.s, pre.sp) + l.s; pre = l; }
  out.forEach(p => { p.t = p.t.replace(/([가-힣)])\s+([,.])(?=\s|$)/g, "$1$2"); });
  return { paras: out, doc: { kind: "pdf" }, note: "PDF는 줄이 끊겨 있어 빈 문단·띄어쓰기·서식은 점검하지 않습니다. 워드나 한글 파일이 더 정확합니다." + (d.numPages > N ? " 앞 " + N + "쪽만 읽었습니다." : "") };
}

function text(buf) {
  const b = new Uint8Array(buf); let s; if (b[0] === 0xff && b[1] === 0xfe) s = new TextDecoder("utf-16le").decode(b); else try { s = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { s = new TextDecoder("euc-kr").decode(b); }
  if (/\u0000/.test(s.slice(0, 2000))) bad("읽을 수 있는 형식이 아닙니다. 워드(docx), 한글(hwp·hwpx), PDF, txt를 넣어 주세요"); return plain(s);
}
const plain = s => ({ paras: s.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n").map(t => ({ t })), doc: { kind: "txt" } });

async function file(f, say) {
  say = say || (() => {}); if (f.size > MAX) bad("80MB보다 큰 파일은 읽을 수 없습니다"); if (!f.size) bad("빈 파일입니다"); say("읽는 중");
  const buf = await f.arrayBuffer(), b = new Uint8Array(buf.slice(0, 1024)); let r;
  if (new TextDecoder("latin1").decode(b).includes("%PDF-")) r = await pdf(buf, say);
  else if (b[0] === 0x50 && b[1] === 0x4b) { await script("jszip.min.js"); let z; try { z = await JSZip.loadAsync(buf); } catch { bad("문서를 열지 못했습니다. 손상된 파일일 수 있습니다"); } r = z.file("word/document.xml") ? await docx(z) : z.file(/^Contents\/section0\.xml$/i).length ? await hwpx(z) : bad("읽을 수 있는 문서가 아닙니다"); }
  else if (b[0] === 0xd0 && b[1] === 0xcf) r = await hwp(buf); else if (/\.(hlt|hlz)$/i.test(f.name)) bad("전자출원 서식작성기 파일은 읽을 수 없습니다. 워드나 한글, PDF로 저장해 넣어 주세요"); else r = text(buf);
  if (r.paras.reduce((n, p) => n + p.t.trim().length, 0) < 15) bad("글자를 찾지 못했습니다");
  return Object.assign({ note: "", keep: null }, r);
}

/* ---------- 검수본: 지적한 곳에 메모와 형광 ---------- */
const CT = "http://schemas.openxmlformats.org/package/2006/content-types", RL = "http://schemas.openxmlformats.org/package/2006/relationships";
async function mark(keep, res, skip) {
  const z0 = keep.z, D = xml(new XMLSerializer().serializeToString(keep.D)), ns = keep.map.length && keep.map[0].p.namespaceURI || W, el = (n, a) => { const e = D.createElementNS(ns, "w:" + n); for (const k in a || {}) e.setAttributeNS(ns, "w:" + k, a[k]); return e; };
  /* 복사한 문서에서 같은 순서의 문단·글자를 찾는다 */
  const src = [...keep.D.getElementsByTagNameNS("*", "p")], dst = [...D.getElementsByTagNameNS("*", "p")], pos = new Map(src.map((p, i) => [p, dst[i]])), tn = p => [...p.getElementsByTagNameNS("*", "t")];
  let ids = 0; const C0 = z0.file("word/comments.xml") ? xml(await z0.file("word/comments.xml").async("string")) : null; if (C0) for (const c of C0.getElementsByTagNameNS("*", "comment")) ids = Math.max(ids, +at(c, "id") + 1);
  const red = new Set(), work = new Map(), notes = [], date = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  for (const f of res.finds) { if (skip && skip.has(f.id) || f.level === "info") continue; const n = f.at.length; f.at.slice(0, f.rule === "blank" ? 1 : 12).forEach((a, k) => { const l = res.lines[a.i], m = keep.map[l.p]; if (!m) return; if (!work.has(l.p)) work.set(l.p, []); work.get(l.p).push({ s: l.off + a.s - m.lead, e: l.off + a.e - m.lead, f, k, n }); }); }
  for (const [pi, list] of work) {
    const m = keep.map[pi], P = pos.get(m.p); if (!P) continue; const all = tn(m.p), now = tn(P), seg = m.seg.map(s => ({ e: now[all.indexOf(s.e)], s: s.s, n: s.n })).filter(s => s.e && s.e.parentNode.localName === "r" && /wordprocessingml/.test(s.e.namespaceURI));
    const pp = kid(P, "pPr"), first = pp ? pp.nextSibling : P.firstChild;
    /* 글자를 지적 경계에서 자른다 */
    const cuts = [...new Set(list.flatMap(x => [x.s, x.e]))].sort((a, b) => a - b), parts = [];
    for (const g of seg) { let r = g.e.parentNode, t = g.e, s = g.s; const only = [...r.childNodes].filter(c => c.nodeType === 1 && c.localName !== "rPr").length === 1, str = t.textContent; if (!only) { parts.push({ r, s, e: s + g.n }); continue; }
      const c = cuts.filter(x => x > s && x < s + g.n), b = [s, ...c, s + g.n]; for (let i = 0; i < b.length - 1; i++) { const q = i < b.length - 2 ? r.cloneNode(true) : r, tt = [...q.childNodes].find(x => x.localName === "t"); tt.textContent = str.slice(b[i] - s, b[i + 1] - s); tt.setAttribute("xml:space", "preserve"); if (q !== r) r.parentNode.insertBefore(q, r); parts.push({ r: q, s: b[i], e: b[i + 1] }); } }
    for (const x of list) {
      const id = ids++, hit = parts.filter(p => p.s < x.e && p.e > x.s), a = el("commentRangeStart", { id }), b = el("commentRangeEnd", { id }), rf = el("r"); rf.append(el("commentReference", { id })); const inline = r => { let q = r; while (q.parentNode !== P && q.parentNode && q.parentNode.localName !== "p") q = q.parentNode; return q; };
      if (hit.length) { const h0 = inline(hit[0].r), h1 = inline(hit[hit.length - 1].r); h0.parentNode.insertBefore(a, h0); h1.parentNode.insertBefore(b, h1.nextSibling); b.parentNode.insertBefore(rf, b.nextSibling); if (x.e - x.s < 90) for (const p of hit) { if (x.f.level === "fix") red.add(p.r); else if (red.has(p.r)) continue; let rp = kid(p.r, "rPr"); if (!rp) { rp = el("rPr"); p.r.insertBefore(rp, p.r.firstChild); } const old = kid(rp, "highlight"); if (old) old.remove(); const h = el("highlight", { val: x.f.level === "fix" ? "yellow" : "cyan" }), after = [...rp.childNodes].find(c => ["u", "effect", "bdr", "shd", "fitText", "vertAlign", "rtl", "cs", "em", "lang", "eastAsianLayout", "specVanish", "oMath", "rPrChange"].includes(c.localName)); rp.insertBefore(h, after || null); } }
      else { P.insertBefore(a, first); P.insertBefore(b, first); P.insertBefore(rf, first); }
      notes.push({ id, t: ["[" + (x.f.level === "fix" ? "고칠 것" : "확인") + "] " + x.f.msg + (x.n > 1 ? " (" + (x.k + 1) + "/" + x.n + ")" : ""), x.f.sug ? (SC.tip(x.f.sug) ? "방법: " : "고칠 문안: ") + x.f.sug : ""].filter(Boolean) });
    }
  }
  const E = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ""), body = notes.map(n => '<w:comment w:id="' + n.id + '" w:author="명세서 점검기" w:date="' + date + '" w:initials="점검">' + n.t.map(t => '<w:p><w:r><w:t xml:space="preserve">' + E(t) + "</w:t></w:r></w:p>").join("") + "</w:comment>").join("");
  const z = await JSZip.loadAsync(await z0.generateAsync({ type: "arraybuffer" })), decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', ser = d => decl + new XMLSerializer().serializeToString(d).replace(/^<\?xml[^>]*\?>\s*/, "");
  z.file("word/document.xml", ser(D));
  if (C0) z.file("word/comments.xml", ser(C0).replace(/<\/w:comments>\s*$|<w:comments([^>]*)\/>\s*$/, (m, a) => (a != null ? "<w:comments" + a + ">" : "") + body + "</w:comments>"));
  else {
    z.file("word/comments.xml", decl + '<w:comments xmlns:w="' + ns + '">' + body + "</w:comments>");
    const ct = xml(await z.file("[Content_Types].xml").async("string")), o = ct.createElementNS(CT, "Override"); o.setAttribute("PartName", "/word/comments.xml"); o.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"); ct.documentElement.append(o); z.file("[Content_Types].xml", ser(ct));
    const rp = "word/_rels/document.xml.rels", rl = xml(z.file(rp) ? await z.file(rp).async("string") : decl + '<Relationships xmlns="' + RL + '"/>'), r = rl.createElementNS(RL, "Relationship"); r.setAttribute("Id", "rIdSpecCheck"); r.setAttribute("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments"); r.setAttribute("Target", "comments.xml"); rl.documentElement.append(r); z.file(rp, ser(rl));
  }
  return z.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
window.RD = { file, plain, mark };
})();
