/* 명세서 점검 규칙 — 브라우저와 node에서 같이 씀. 파일을 읽거나 밖으로 보내지 않고 글만 봄.
 *
 *   SC.check(문단들, 설정) → { finds, claims, signs, figs, title, lines, stat }
 *   문단: "글" 또는 { t, jc, sz, font, line, img, math, hl, van, tbl }   (docx.js가 만들어 줌)
 *   지적: { rule, level: fix|check|info, msg, at: [{ i, s, e }], sug }   i는 줄 번호, s·e는 줄 안의 자리
 */
(function (root) {
"use strict";

/* ---------- 규칙 목록 ---------- */
const RULES = {
  /* 형식 */
  miss: ["form", "식별항목 누락", "명세서 서식에 있어야 할 식별항목이 모두 있는지 봅니다."],
  order: ["form", "식별항목 순서", "식별항목이 정해진 순서로 놓였는지 봅니다."],
  head: ["form", "식별항목 표기", "【 】 안의 이름이 서식과 같은지 봅니다."],
  title: ["form", "발명의 명칭", "영문 병기, 기술분야·요약 첫 문장과의 일치, 독립항 종류가 명칭에 담겼는지 봅니다."],
  blank: ["form", "빈 문단", "식별항목과 본문 사이에 빈 문단을 두지 않습니다."],
  code: ["form", "완성형 밖 문자", "전자출원 서식작성기가 처리하지 못할 수 있는 문자(완성형 cp949 밖)를 찾습니다."],
  memo: ["form", "작성 메모·자리표시", "TODO, (확인 필요), ○○○, 수정 표시처럼 지워야 할 것이 남았는지 봅니다."],
  trace: ["form", "변경 추적·메모·형광", "워드의 변경 추적, 메모, 형광 표시, 숨긴 글자가 남았는지 봅니다."],
  layout: ["form", "워드 서식", "A4, 여백 25mm, 11pt, 줄간격 1.6, 양쪽 맞춤인지 봅니다."],
  /* 청구항 */
  cnum: ["claim", "청구항 수와 번호", "번호가 1부터 이어지는지, 한도를 넘지 않는지 봅니다."],
  clen: ["claim", "독립항 글자수", "청구항 1의 공백 포함 글자수를 기준과 견줍니다."],
  cite: ["claim", "종속항 인용", "없는 항·뒤 항 인용, '및'으로 묶은 인용, 다중종속항끼리의 인용을 찾습니다. 특허법 시행령 제5조의 기재방법입니다."],
  tail: ["claim", "종속항 말미 명칭", "종속항의 끝 명칭이 인용한 항과 같은지 봅니다."],
  ante: ["claim", "선행 기재", "'상기 ○○'의 ○○이 앞이나 인용한 항에 먼저 나왔는지 봅니다."],
  sanggi: ["claim", "'상기' 빠짐", "앞에 나온 구성요소를 다시 부르면서 '상기'를 빠뜨린 곳을 찾습니다."],
  shape: ["claim", "청구항 형식", "마침표, 마지막 구성 앞의 '및', 전환부, 단계 기호의 연속을 봅니다."],
  word: ["claim", "청구항에 피할 표현", "뜻이나 범위가 흐려져 기재불비로 지적되기 쉬운 표현을 찾습니다."],
  cat: ["claim", "청구항 종류", "발명의 종류가 두 가지를 넘는지, 장치와 시스템을 함께 두었는지 봅니다."],
  cref: ["claim", "청구항 속 부호·수치", "청구항에 도면부호나 수치가 들어갔는지 봅니다."],
  /* 뒷받침 */
  supp: ["back", "청구항 용어의 뒷받침", "청구항의 구성요소 이름이 상세설명에 그대로 나오는지 봅니다."],
  sol: ["back", "과제의 해결 수단", "청구항 문구가 과제의 해결 수단에 똑같이 실렸는지 봅니다."],
  /* 부호·도면·수식 */
  sign: ["ref", "부호 대조", "상세설명의 부호와 부호의 설명이 서로 맞는지 봅니다."],
  signname: ["ref", "부호 명칭", "같은 부호를 다른 이름으로 부른 곳을 찾습니다."],
  signmiss: ["ref", "부호 빠짐", "상세설명에서 구성요소 이름 뒤에 부호를 빠뜨린 곳을 찾습니다."],
  fig: ["ref", "도면 번호", "도면의 간단한 설명, 본문의 '도 N', 【도 N】이 서로 맞는지 봅니다."],
  eq: ["ref", "수학식", "번호 표기와 연속, 본문 참조, 변수 설명이 있는지 봅니다."],
  /* 문장 */
  dsanggi: ["text", "상세설명의 '상기'", "'상기'는 청구범위와 과제의 해결 수단에서만 씁니다."],
  josa: ["text", "조사", "명칭을 바꾸면서 어긋난 은/는, 이/가, 을/를, 과/와, 으로/로를 찾습니다."],
  tone: ["text", "문장 끝", "'합니다'체가 섞였거나 마침표가 빠진 곳을 찾습니다."],
  one: ["text", "한 문단 한 문장", "한 문단에 문장이 둘 이상 들어간 곳을 찾습니다."],
  mix: ["text", "용어 혼용", "같은 말을 다르게 적은 곳을 찾습니다."],
  typo: ["text", "오타 의심", "구성요소 이름과 한 글자만 다른 말, 겹친 말, 짝이 안 맞는 괄호를 찾습니다."],
  range: ["text", "수치 범위 설명", "'일예로 A 이상 B 이하' 뒤에 범위를 벗어날 때의 문제와 '한정되지 않는다' 문장이 있는지 봅니다."],
  boiler: ["text", "관용 문단", "상세설명 앞뒤의 관용 문단이 있는지 봅니다."],
  banned: ["text", "쓰지 않기로 한 말", "설정에 적어 둔 말을 찾습니다."]
};
const GROUPS = { form: "형식", claim: "청구항", back: "뒷받침", ref: "부호·도면·수식", text: "문장" };
const DEFAULTS = {
  maxClaims: 10, claimLen: 645, off: [],
  vague: "필요에 따라, 선택적으로, 바람직하게는, 바람직하게, 예를 들어, 예컨대, 예를 들면, 및/또는, 주로, 대략, 거의, 대부분, 충분히, 적절히, 적절한, 적합한, 소정의, 등의, 실질적으로",
  indep: "또는, 선택적으로, 크게, 향상, 개선, 하기 위하여, 하기 위해, 않도록, 않고, 아닌, 없이",
  banned: "",
  pairs: "블럭도/블록도, 일실시예/일 실시예, 컨텐츠/콘텐츠, 구성요소/구성 요소, 메세지/메시지, 어플리케이션/애플리케이션, 디스플래이/디스플레이, 켈리브레이션/캘리브레이션, 쓰레시홀드/임계값"
};

/* ---------- 작은 도구 ---------- */
const sq = s => s.replace(/\s+/g, ""), esc = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
const uniq = a => [...new Set(a)], list = s => uniq(String(s || "").split(/[,\n]/).map(x => x.trim()).filter(Boolean));
const HAN = /[가-힣]/, SYL = c => c.charCodeAt(0) - 0xac00;
const jong = c => HAN.test(c) ? SYL(c) % 28 : -1;
const digitJong = { 0: 21, 1: 8, 2: 0, 3: 16, 4: 0, 5: 0, 6: 1, 7: 8, 8: 8, 9: 0 };           // 영일이삼사오육칠팔구
const PAIR = { 은: ["은", "는"], 는: ["은", "는"], 이: ["이", "가"], 가: ["이", "가"], 을: ["을", "를"], 를: ["을", "를"], 과: ["과", "와"], 와: ["과", "와"], 으로: ["으로", "로"], 로: ["으로", "로"], 으로부터: ["으로부터", "로부터"], 로부터: ["으로부터", "로부터"], 으로써: ["으로써", "로써"], 로써: ["으로써", "로써"], 으로서: ["으로서", "로서"], 로서: ["으로서", "로서"] };
const JOSA = "으로부터|로부터|으로써|로써|으로서|로서|으로|로|은|는|이|가|을|를|과|와";
/** 앞 글자에 맞는 조사 */
const fit = (c, j) => { const b = /\d/.test(c) ? digitJong[c] : jong(c), p = PAIR[j]; if (b < 0 || !p) return j; return b === 0 || (b === 8 && /로/.test(p[1])) ? p[1] : p[0]; };
/** 안내 문구의 조사를 앞 글자에 맞춘다: "부호 100를" → "부호 100을" */
const tidy = s => s.replace(/([^\s'"()【】])(['")】]*)(을|를|은|는|이|가|과|와|으로|로)(?=\s)/g, (m, c, q, j) => { if (!q && !/[\dA-Za-z]/.test(c)) return m; if (/[가-힣\d]/.test(c)) return c + q + fit(c, j); const b = /[lmnrLMNR]/.test(c); return /[A-Za-z]/.test(c) ? c + q + PAIR[j][b && !(/로/.test(j) && /[lrLR]/.test(c)) ? 0 : 1] : m; });
const cut = (s, n = 34) => s.length > n ? s.slice(0, n - 1) + "…" : s;
const nums = a => { const r = []; for (const n of a) { const l = r[r.length - 1]; if (l && l[1] === n - 1) l[1] = n; else r.push([n, n]); } return r.map(([a, b]) => a === b ? "" + a : b === a + 1 ? a + ", " + b : a + "~" + b).join(", "); };
let CP = null;
function wide(ch) {
  if (ch.charCodeAt(0) < 128 || /^[가-힣]$/.test(ch)) return false;
  if (!CP) { CP = new Set(); const d = new TextDecoder("euc-kr"); for (let a = 0x81; a < 0xff; a++) { const b = new Uint8Array(600); let n = 0; for (let c = 0x41; c < 0xff; c++) { b[n++] = a; b[n++] = c; b[n++] = 10; } for (const x of d.decode(b.slice(0, n)).split("\n")) if ([...x].length === 1 && x !== "\ufffd") CP.add(x); } }
  return !CP.has(ch);
}

/** 짝이 안 맞는 괄호의 자리(없으면 -1). '1)', 'ⅰ)', '가)' 같은 번호는 괜찮다 */
function odds(t) { const st = []; for (let k = 0; k < t.length; k++) { const c = t[k], o = "([{".indexOf(c), e = ")]}".indexOf(c); if (o >= 0) st.push([o, k]); else if (e >= 0) { if (st.length && st[st.length - 1][0] === e) st.pop(); else if (e === 0 && /(^|[\s,.;:(])([0-9a-zA-Z가-힣]|\d\d|[ⅰ-ⅿ①-⑳]|i{1,3}|iv|vi{0,3})$/.test(t.slice(0, k))) continue; else return k; } } return st.length ? st[0][1] : -1; }

/* ---------- 식별항목 ---------- */
const HEADS = [["발명의설명", "발명의 설명", 1], ["명칭", "발명의 명칭", 1], ["기술분야", "기술분야", 1], ["배경", "발명의 배경이 되는 기술", 1], ["선행", "선행기술문헌", 2], ["특허문헌", "특허문헌", 0], ["비특허문헌", "비특허문헌", 0], ["내용", "발명의 내용", 1], ["과제", "해결하고자 하는 과제", 1], ["수단", "과제의 해결 수단", 1], ["효과", "발명의 효과", 1], ["도설명", "도면의 간단한 설명", 3], ["상세", "발명을 실시하기 위한 구체적인 내용", 1], ["부호", "부호의 설명", 3], ["청구", "청구범위", 1], ["요약서", "요약서", 1], ["요약", "요약", 1], ["대표도", "대표도", 3], ["도면", "도면", 3]];
const ALIAS = { 해결하려는과제: "과제", 특허청구범위: "청구", 특허청구의범위: "청구", 발명의상세한설명: "발명의설명", 배경기술: "배경", 고안의명칭: "명칭", 고안의설명: "발명의설명", 고안의배경이되는기술: "배경", 고안의내용: "내용", 고안의효과: "효과", 고안을실시하기위한구체적인내용: "상세", 실시예: "상세안", 산업상이용가능성: "기타", 수탁번호: "기타", 서열목록텍스트: "기타", 서열목록자유텍스트: "기타", 서열목록: "기타", 발명을실시하기위한형태: "상세", 명세서: "기타", 국가연구개발사업: "기타", 이발명을지원한국가연구개발사업: "기타" };
const HN = Object.fromEntries(HEADS.map(h => [h[0], h[1]])), KEY = Object.assign(Object.fromEntries(HEADS.map(h => [sq(h[1]), h[0]])), ALIAS);
const lev = (a, b) => { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };

/* ---------- 부호 ---------- */
const TOK = "\\d{2,4}[a-zA-Z]?['′]?(?:-\\d{1,2})?|i\\d{1,3}|[sS]\\d{2,4}";
const YEAR = /^(19|20)\d\d$/;

/* ---------- 명사구 자르기 ---------- */
/* '상기' 뒤의 말에서 구성요소 이름 후보를 여럿 만든다. 후보가 모두 앞에 없을 때만 지적한다. */
const ENDS = /(만으로|만을|만이|만의|까지의|부터의|에서는|에서도|으로는|으로의|로는|로의|과의|와의|과는|와는|들에|으로부터|로부터|에서부터|으로써|로써|으로서|로서|에서의|에서|에게|에의|에는|에도|에만|까지|부터|으로|마다|보다|처럼|별로|들의|들을|들은|들이|들|은|는|이|가|을|를|의|에|과|와|로|도|만)$/;
const STOPW = /^(및|또는|시|시에|밖|중|사이|간|간의|내|내의|내에|외|상|상의|상에|하|이상|이하|이후|이전|등|각각|각각의|별|단위로|기준으로|통해|통하여|따라|따른|대한|대해|대하여|기초로|이용하여|이용한|포함하는|가|를|을)$/;
const MODI = /(된|되는|진|지는|하는|한|할|될|있는|없는|갖는|가지는|않은|않는|받은|받는|린|긴|낸|인|던|운|른|친|온|춘|둔|난|킨|신|은|는)$/;
const QUANT = /^(적어도|하나|하나의|하나이상의|이상의|이상|둘|둘의|복수|복수의|복수개의|개의|다수의|각|각각의|각각|한|한쌍의|쌍의|일부|전체|모든|해당|두|세)$/;
function nps(words) {
  /* words: '상기' 다음의 낱말들 → 후보 이름(붙여 쓴 꼴) */
  const out = []; let w = words.slice(); while (w.length > 1 && QUANT.test(w[0].replace(/,$/, ""))) w.shift();
  const from = k => {
    let acc = "", raw = "";
    for (let n = k; n < Math.min(w.length, k + 7); n++) {
      let x = w[n]; const stop = /[,;.:]$/.test(x); x = x.replace(/[,;.:]+$/, "").replace(/['"‘’“”]/g, ""); if (n > k && (STOPW.test(x) || STOPW.test(x.replace(ENDS, "")))) return out.push(raw), void 0;
      const m = x.match(ENDS); let real = false;
      if (m) { const st = x.slice(0, -m[0].length), c = st.slice(-1); if (st.length > 1 && HAN.test(c) || st.length === 1 && n > k) { real = !PAIR[m[0]] || fit(c, m[0]) === m[0]; if (real) out.push(acc + st); } else if (st.length && !HAN.test(c)) { real = true; out.push(acc + st); } }
      acc += x; raw = acc;
      const sure = real && !/^(이|가|로|도|의|만|에|은|과|들|상에)$/.test(m[0]);                     // '높이', '경로'처럼 이름의 일부일 수 있는 끝은 더 이어 본다
      if (stop || sure || n === w.length - 1) { out.push(raw); return; }
    }
  };
  from(0); let k = 0; while (k < Math.min(4, w.length - 1) && MODI.test(w[k].replace(/,$/, ""))) { k++; from(k); }       // '상기 전처리된 이미지정보' → '이미지정보'
  return uniq(out.filter(x => x.length > 1));
}
const bare = s => sq(s.replace(/\([^()]*\)/g, ""));
const noUi = s => s.replace(/의/g, "");

/* ================================================================= */
function check(paras, opt) {
  const O = Object.assign({}, DEFAULTS, opt || {}), off = new Set(O.off || []), KIND = opt && opt.doc && opt.doc.kind || "txt", PDF = KIND === "pdf", finds = [], partial = {};
  const add = (rule, level, msg, at, sug) => { if (!off.has(rule)) finds.push({ rule, level, msg: tidy(msg), at: (Array.isArray(at) ? at : at ? [at] : []).filter(Boolean), sug: sug ? tidy(sug) : "" }); };

  /* 1. 줄로 나누고 어느 항목에 속하는지 표시 */
  const L = []; let nfd = 0;
  paras.forEach((p, k) => {
    const q = typeof p === "string" ? { t: p } : p; let t = q.t || ""; const n = t.normalize("NFC"); if (n !== t) { nfd++; t = n; }
    let o = 0; for (const part of t.split("\n")) { const m = part.match(/^\s*【\d{4,5}】\s*/), z = m ? m[0].length : 0; L.push({ p: k, off: o + z, t: part.slice(z), q, no: m ? m[0] : "", first: o === 0 }); o += part.length + 1; }
  });
  const lineAt = (i, s, e) => ({ i, s: s == null ? 0 : s, e: e == null ? L[i].t.length : e });
  const order = [], claims = [], figs = []; let sec = "", cl = null, fg = null;
  L.forEach((l, i) => {
    const m = l.t.match(/^\s*[【\[<(]?\s*(청구항\s*\d+)\s*[】\]>)]?\s*[.:]?\s*()$/) || l.t.match(/^\s*[【\[]\s*([^】\]\n]{1,40}?)\s*[】\]]\s*(.*)$/), full = /^\s*【/.test(l.t);
    if (m) {
      const n = sq(m[1]); let c;
      if ((c = n.match(/^청구항(\d+)$/))) { sec = "청구"; l.sec = sec; l.h = "claim"; cl = { n: +c[1], i, lines: [], bracket: full }; claims.push(cl); if (m[2]) { l.rest = l.t.length - m[2].length; cl.lines.push(i); } return; }
      if ((c = n.match(/^도(\d+)([a-z]?)$/i)) && full) { l.sec = sec = "도면"; l.h = "fig"; cl = null; fg = { n: +c[1], sfx: c[2], i, img: false }; figs.push(fg); return; }
      if (/^수학식\d+$/.test(n) || /^(표|화학식|반응식)\d+$/.test(n)) { l.sec = sec; l.h = /^수/.test(n) ? "eq" : ""; return; }
      if (full) {
        let k = KEY[n] || (/부호의설명$/.test(n) ? "부호" : null); if (!k) { const near = Object.keys(KEY).map(x => [lev(n, x), x]).sort((a, b) => a[0] - b[0])[0]; if (near && near[0] <= Math.max(1, Math.floor(n.length / 4)) && n.length > 2) { k = KEY[near[1]]; add("head", "fix", "식별항목 이름이 서식과 다릅니다: 【" + m[1] + "】", lineAt(i), "【" + (HN[k] || near[1]) + "】"); } else { add("head", "check", "서식에 없는 식별항목입니다: 【" + m[1] + "】", lineAt(i)); k = "기타"; } }
        else if (HN[k] && k !== "부호" && n !== sq(HN[k])) add("head", "check", "예전 이름이나 다른 서식의 식별항목입니다: 【" + m[1] + "】", lineAt(i), "【" + HN[k] + "】");
        else if (k === "부호" && n !== "부호의설명") add("head", "info", "【부호의 설명】과 다른 이름입니다: 【" + m[1] + "】", lineAt(i), "【부호의 설명】");
        sec = k; cl = null; fg = null; l.sec = sec; l.h = "head"; if (m[2] && k !== "기타") l.rest = l.t.length - m[2].length; order.push({ k, i }); return;
      }
    }
    l.sec = sec; if (cl && sec === "청구" && l.t.trim()) cl.lines.push(i); if (fg && l.q.img) fg.img = true;
  });
  const has = k => order.some(o => o.k === k), of = k => L.map((l, i) => i).filter(i => L[i].sec === k && !L[i].h && L[i].t.trim());
  const at0 = k => { const o = order.find(o => o.k === k); return o ? lineAt(o.i) : null; };
  const whole = order.filter(o => ["기술분야", "배경", "과제", "수단", "효과", "상세"].includes(o.k)).length >= 3, only = !whole;
  const D = of("상세"), body = ["기술분야", "배경", "과제", "수단", "효과", "상세", "요약"];

  /* 문장 중간에서 끊긴 문단(PDF에서 붙여 넣은 글)은 이어서 본다 */
  const mids = [], nxt = new Map(), joined = new Map(); L.forEach((l, i) => { let z = i + 1; while (L[z] && !L[z].h && !L[z].t.trim() && !L[z].q.img) z++; const n = L[z]; if (!n || l.h || n.h || !l.sec || l.sec !== n.sec || !["배경", "과제", "수단", "효과", "상세", "요약"].includes(l.sec) || l.q.tbl || l.q.math || n.q.math || l.q.img) return; const a = l.t.trimEnd(), b = n.t.trim(); if (/^\s*(\(?[0-9A-Za-zⅠ-Ⅹⅰ-ⅹ가-하]{1,2}[).]|\d+[-.]\d+|제\s*\d+\s*실시예|[<\[■●○◆▶▫·\-*]|[^.:]{1,16}:\s)/.test(l.t)) return; if (a.length > 24 && b && !/[.:;,)\]>}"'’”=]$/.test(a) && !/^\[|^【|^\(?[0-9A-Za-zⅰ-ⅹ가-하][).]\s/.test(b) && HAN.test(a.slice(-1)) && !/(다|음|함|며|고)$/.test(a) || a.length > 24 && b && /[(\[]$|[(][^)]*$/.test(a) && !/[.;]$/.test(a)) { mids.push(i); nxt.set(i, z); joined.set(z, i); } });
  if (mids.length && !PDF) add("blank", "check", "문장 중간에서 문단이 나뉜 곳이 " + mids.length + "곳 있습니다. PDF에서 옮겨 붙인 글에 흔합니다.", mids.map(i => lineAt(i, Math.max(0, L[i].t.trimEnd().length - 10), L[i].t.trimEnd().length)), "다음 문단과 이어 붙입니다.");

  /* 2. 형식 */
  if (whole) {
    const figy = figs.length || has("도설명") || D.some(i => /(^|[^가-힣])도\s*\d/.test(L[i].t));
    for (const [k, n, need] of HEADS) if (!has(k)) { if (need === 1 || need === 3 && figy) add("miss", "fix", "【" + n + "】 항목이 없습니다.", null, "【" + n + "】"); else if (need === 2) add("miss", "check", "【선행기술문헌】 항목이 없습니다. 배경기술 문헌이 있으면 적습니다.", null, "【선행기술문헌】"); }
    const idx = Object.fromEntries(HEADS.map((h, i) => [h[0], i])); let top = -1, topk = "";
    for (const o of order) { if (idx[o.k] == null) continue; if (idx[o.k] < top) add("order", "fix", "【" + HN[o.k] + "】은 【" + HN[topk] + "】보다 앞에 와야 합니다.", lineAt(o.i)); else { top = idx[o.k]; topk = o.k; } }
    const seen = {}; for (const o of order) if (o.k !== "기타") { if (seen[o.k]) add("head", "check", "【" + (HN[o.k] || o.k) + "】이 두 번 나옵니다.", lineAt(o.i)); seen[o.k] = 1; }
  }
  const bl = L.map((l, i) => i).filter(i => !L[i].t.trim() && !L[i].q.img && !L[i].q.math && !L[i].q.tbl); while (bl.length && bl[bl.length - 1] === L.length - 1 && L.length - 1 > 0) { bl.pop(); break; }
  if (bl.length && !PDF) add("blank", "fix", "빈 문단이 " + bl.length + "곳 있습니다.", bl.map(i => lineAt(i)), "빈 문단을 지웁니다.");
  const ALT = { "‖": "d(a, b) 같은 함수", "∉": "조건식", "≈": "약", "–": "-", "—": "-", "‑": "-", "•": "·", "\u00a0": "일반 빈칸", "−": "-", "∙": "·", "⋅": "·", "ʹ": "′", "\u200b": "지움", "\ufeff": "지움" };
  { const m = new Map(); L.forEach((l, i) => { let s = 0; for (const ch of l.t) { if (!/[⟦⟧]/.test(ch) && wide(ch)) { if (!m.has(ch)) m.set(ch, []); m.get(ch).push(lineAt(i, s, s + ch.length)); } s += ch.length; } }); for (const [ch, a] of m) { const u = "U+" + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0"), inv = /[\s\u200b-\u200f\ufeff\u00ad\u2028-\u202f\u0300-\u036f]/.test(ch); add("code", "fix", "완성형 밖 문자 " + (inv ? "(보이지 않는 문자)" : "'" + ch + "'") + " " + u + "이 " + a.length + "곳 있습니다.", a, ALT[ch] || ""); } }
  if (nfd) add("code", "fix", "자음과 모음이 풀린 글자가 있는 문단이 " + nfd + "곳 있습니다. 맥에서 쓴 글을 붙일 때 생깁니다.", null, "해당 문단을 다시 붙여 넣습니다.");
  { const re = /⟦|⟧|\[TODO\]|\bTODO\b|\bTBD\b|[(\[]\s*(?:확인|추가|수정|보완)\s*(?:필요|요망|요)\s*[)\]]|\[메인\]|\[메모\]|XXX|[○◯]{2,}|\?{2,}|<(?!제\s*\d|(?:표|그림|실시예|비교예|식|수학식|도)\s*\d)[^<>\d\s=≤≥][^<>\n]{0,40}>/g; const a = []; L.forEach((l, i) => { for (const m of l.t.matchAll(re)) a.push([lineAt(i, m.index, m.index + m[0].length), m[0]]); }); if (a.length) add("memo", "fix", "작성 메모나 자리표시가 " + a.length + "곳 남아 있습니다: " + uniq(a.map(x => cut(x[1], 16))).slice(0, 4).join(", "), a.map(x => x[0]), "내용을 채우거나 지웁니다."); }
  { const X = opt && opt.doc || {}, hl = L.map((l, i) => i).filter(i => L[i].q.hl && L[i].t.trim()), van = L.map((l, i) => i).filter(i => L[i].q.van);
    if (X.ins || X.del) add("trace", "fix", "변경 추적이 남아 있습니다. 추가 " + (X.ins || 0) + "곳, 삭제 " + (X.del || 0) + "곳입니다. 점검은 변경을 모두 적용한 글로 했습니다.", L.map((l, i) => i).filter(i => L[i].q.rev && L[i].first).map(i => lineAt(i)), "변경 내용을 모두 적용한 뒤 추적을 끕니다.");
    if (X.notes) add("trace", "fix", "워드 메모가 " + X.notes + "개 남아 있습니다.", L.map((l, i) => i).filter(i => L[i].q.note && L[i].first).map(i => lineAt(i)), "메모를 지웁니다.");
    if (X.auto) { const a = L.map((l, i) => i).filter(i => L[i].q.auto && L[i].first && L[i].sec), c = a.filter(i => L[i].sec === "청구"); if (a.length) add("trace", c.length ? "fix" : "check", "워드 자동 번호로 단 기호가 " + a.length + "곳 있습니다" + (c.length ? "(청구범위 " + c.length + "곳)" : "") + ". 서식작성기나 한글로 옮길 때 사라질 수 있습니다.", (c.length ? c : a).map(i => lineAt(i)), "번호를 글자로 직접 적습니다."); }
    if (hl.length) add("trace", "check", "형광 표시가 있는 문단이 " + hl.length + "곳입니다. 출원 전에 지웁니다.", hl.map(i => lineAt(i)));
    if (van.length) add("trace", "fix", "숨긴 글자가 " + van.length + "곳 있습니다.", van.map(i => lineAt(i)), "숨김을 풀거나 지웁니다.");
    if (X.page) {
      const mm = v => Math.round(v / 56.7 * 10) / 10, g = X.page, a = []; if (Math.abs(mm(g.w) - 210) > 1.5 || Math.abs(mm(g.h) - 297) > 1.5) a.push("용지 " + mm(g.w) + "×" + mm(g.h) + "mm"); const mg = [["위", g.top], ["아래", g.bottom], ["왼쪽", g.left], ["오른쪽", g.right]].filter(x => x[1] != null && Math.abs(mm(x[1]) - 25) > 1); if (mg.length) a.push("여백 " + mg.map(x => x[0] + " " + mm(x[1])).join(", ") + "mm"); if (a.length) add("layout", "info", a.join(", ") + "입니다. 기준은 A4, 여백 25mm입니다.");
      const T = L.map((l, i) => i).filter(i => L[i].first && L[i].t.trim() && !L[i].h && !L[i].q.tbl && body.concat("부호", "청구", "도설명").includes(L[i].sec)), part = (f, say, sug) => { const b = T.filter(f); if (b.length) add("layout", "info", say(b), b.map(i => lineAt(i)), sug); };
      part(i => L[i].q.jc && !/^(both|distribute)$/.test(L[i].q.jc) && !L[i].q.math && !/^\s*\[수학식/.test(L[i].t) && !(i && L[i - 1].h === "eq"), b => "양쪽 맞춤이 아닌 본문이 " + b.length + "문단입니다.", "양쪽 맞춤");
      part(i => L[i].q.sz && L[i].q.sz !== 22, b => "11pt가 아닌 본문이 " + b.length + "문단입니다(" + uniq(b.map(i => L[i].q.sz / 2 + "pt")).slice(0, 4).join(", ") + ").", "11pt");
      part(i => L[i].q.line && Math.abs(L[i].q.line - 1.6) > .06, b => "줄간격이 1.6이 아닌 본문이 " + b.length + "문단입니다(" + uniq(b.map(i => Math.round(L[i].q.line * 100) / 100)).slice(0, 4).join(", ") + ").", "1.6");
      part(i => L[i].q.font && !/맑은|Malgun/i.test(L[i].q.font), b => "맑은 고딕이 아닌 본문이 " + b.length + "문단입니다(" + uniq(b.map(i => L[i].q.font)).slice(0, 3).join(", ") + ").", "맑은 고딕");
      part(i => L[i - 1] && L[i - 1].h === "eq" && L[i].q.jc === "center", b => "수식 줄이 가운데 정렬입니다. 왼쪽 정렬이 기준입니다.", "왼쪽 정렬");
    } }

  /* 3. 명칭 */
  const ti = of("명칭").concat(order.filter(o => o.k === "명칭" && L[o.i].rest).map(o => o.i))[0]; let title = "";
  if (ti != null) { const s = L[ti].t.slice(L[ti].rest || 0).trim(), m = s.match(/^([^{｛]+?)\s*[{｛]([^}｝]*)[}｝]?\s*$/); title = (m ? m[1] : s).trim(); if (!m) { const en = of("명칭").find(i => i !== ti && /[A-Za-z]{4}/.test(L[i].t)); add("title", "check", en != null ? "영문 명칭이 다른 문단에 있습니다. '한글 명칭{영문 명칭}' 꼴이 기준입니다." : "영문 명칭이 없습니다. '한글 명칭{영문 명칭}' 꼴이 기준입니다.", lineAt(ti)); } }
  if (title) {
    const T = sq(title); for (const [k, n] of [["기술분야", "기술분야"], ["요약", "요약"]]) { const a = of(k); if (a.length && !a.some(i => sq(L[i].t).includes(T))) { const i = a[0], g = L[i].t.match(/^(?:본|이)\s*(?:발명|고안)은\s*(.+?)에\s*(?:관한|대한)/); add("title", g || k === "기술분야" ? "fix" : "check", n + "에 발명의 명칭이 그대로 나오지 않습니다.", g ? lineAt(i, L[i].t.indexOf(g[1]), L[i].t.indexOf(g[1]) + g[1].length) : lineAt(i), "본 발명은 " + title + "에 관한 것이다."); } }
  }

  /* 4. 부호의 설명 표 */
  const signs = new Map(), names = new Map();                                   // 부호 → {name, i, used:[at], alt}
  for (const i of of("부호")) {
    const t = L[i].t, re = /(?:^|[\s,;\/|(])((?:[A-Za-z]{0,3}\d{1,4}[A-Za-z]?['′]?(?:-\d{1,2})?|[A-Z][a-z]?\d?)(?:\s*[,~]\s*(?:[A-Za-z]{0,3}\d{1,4}[A-Za-z]?['′]?(?:-\d{1,2})?|[A-Z][a-z]?\d?))*)\s*[:：]\s*/g, a = [...t.matchAll(re)];
    if (!a.length) { const m = t.match(/^\s*(\d{2,4}[a-z]?|[iS]\d{1,4})\s*[-–.…\s]\s*([가-힣].+)$/); if (m) a.push(Object.assign([m[0].slice(0, m[0].length - m[2].length), m[1]], { index: 0 })); }
    a.forEach((m, k) => { const s = m.index + m[0].length, e = k + 1 < a.length ? a[k + 1].index : t.length, name = t.slice(s, e).replace(/[\s,;\/|.]+$/, "").trim(); if (!name) return;
      for (const c of m[1].split(/\s*[,~]\s*/)) { const old = signs.get(c); if (old) { if (sq(old.name) !== sq(name)) add("sign", "fix", "부호 " + c + "이 두 번 나오고 이름이 다릅니다: '" + old.name + "', '" + name + "'", [old.at, lineAt(i, m.index, e)]); else add("sign", "check", "부호 " + c + "이 두 번 적혀 있습니다.", lineAt(i, m.index, e)); continue; } signs.set(c, { name, at: lineAt(i, s, s + name.length), used: [], calls: new Map() }); const q = sq(name); if (!names.has(q)) names.set(q, { name, codes: [] }); names.get(q).codes.push(c); } });
  }
  const odd = [...signs.keys()].filter(c => /^i\d+$/.test(c) && +c.slice(1) % 2 === 0); if (odd.length) add("sign", "check", "정보 부호는 홀수(i1, i3, …)를 씁니다: " + odd.join(", "), odd.map(c => signs.get(c).at));
  const letters = [...signs.keys()].filter(c => !new RegExp("^(?:" + TOK + ")$").test(c)).sort((a, b) => b.length - a.length).map(esc), TK = "(?:" + letters.concat(TOK).join("|") + ")", REF = new RegExp("\\(\\s*(" + TK + "(?:\\s*(?:,|및|~|내지)\\s*" + TK + ")*)\\s*\\)", "g");

  /* 5. 상세설명의 부호 */
  const unk = new Map(), alt = new Map();
  for (const i of D) {
    const t = L[i].t;
    for (const m of t.matchAll(REF)) {
      const cs = m[1].split(/\s*(?:,|및|~|내지)\s*/), pre = (joined.has(i) ? L[joined.get(i)].t : "") + t.slice(0, m.index), P = sq(pre);
      for (const c of cs) {
        const g = signs.get(c); if (!g && (YEAR.test(c) || cs.length === 1 && !HAN.test(pre.trimEnd().slice(-1)) && !/[A-Za-z0-9]$/.test(pre.trimEnd()))) continue;
        const a = lineAt(i, m.index, m.index + m[0].length), pw = pre.trim().split(/\s+/), w = (pw.pop() || "").replace(/^[^가-힣A-Za-z0-9]+/, "");
        if (!g) { if (!unk.has(c)) unk.set(c, { at: [], w: new Map() }); const u = unk.get(c); u.at.push(a); u.w.set(w, (u.w.get(w) || 0) + 1); continue; }
        g.used.push(a); if (cs.length > 1 || /^S\d/.test(c)) continue;
        if (!P.endsWith(sq(g.name)) && !bare(pre).endsWith(bare(g.name))) { const key = c + "\u0000" + w; if (!alt.has(key)) alt.set(key, { c, w, g, at: [] }); alt.get(key).at.push(lineAt(i, Math.max(0, Math.min(m.index, m.index - w.length)), m.index + m[0].length)); }
      }
    }
    for (const m of t.matchAll(/(?<![A-Za-z0-9(])(S\d{2,4})(?![\d)])/g)) { const g = signs.get(m[1]), a = lineAt(i, m.index, m.index + m[0].length); if (g) g.used.push(a); else { if (!unk.has(m[1])) unk.set(m[1], { at: [], w: new Map([["단계", 1]]) }); unk.get(m[1]).at.push(a); } }
  }
  if (signs.size) {
    const us = [...unk].filter(([c]) => /^S\d/.test(c)); if (us.length) add("sign", "fix", "단계 부호 " + cut(us.map(x => x[0]).join(", "), 60) + "이 【부호의 설명】에 없습니다.", us.flatMap(x => x[1].at), us[0][0] + " : 단계 이름");
    for (const [c, u] of unk) { if (/^S\d/.test(c)) continue; const w = [...u.w].sort((a, b) => b[1] - a[1])[0][0]; add("sign", "fix", "부호 " + c + (w && w !== "단계" ? "(" + w + ")" : "") + "이 【부호의 설명】에 없습니다.", u.at, /^S/.test(c) ? c + " : 단계 이름" : c + " : " + (w || "명칭")); }
    if (D.length) for (const [c, g] of signs) if (!g.used.length) { const inTxt = D.find(i => sq(L[i].t).includes(sq(g.name))); add("sign", "check", "부호 " + c + "(" + cut(g.name, 24) + ")가 상세설명에 나오지 않습니다.", g.at, inTxt != null ? "상세설명의 '" + cut(g.name, 20) + "' 뒤에 (" + c + ")를 붙이거나 표에서 지웁니다." : "상세설명에 넣거나 표에서 지웁니다."); }
    for (const { c, w, g, at } of alt.values()) { const N = sq(g.name), short = w.length > 1 && N.endsWith(w), space = false; g.calls.set(w, at.length); add("signname", short ? "check" : "fix", short ? "부호 " + c + "를 '" + cut((w.length < 5 && L[at[0].i].t.slice(0, at[0].s).match(/[가-힣A-Za-z]+\s*$/) || [""])[0] + w, 20) + "'로 줄여 불렀습니다. 부호의 설명은 '" + cut(g.name, 26) + "'입니다." : "부호 " + c + "의 이름이 부호의 설명과 다릅니다. 본문 '" + cut(w, 20) + "', 표 '" + cut(g.name, 26) + "'", at, g.name + "(" + c + ")"); }
    for (const [, v] of names) if (v.codes.length > 1) add("signname", "info", "'" + cut(v.name, 24) + "'에 부호가 여럿입니다: " + v.codes.join(", ") + ". 서로 다른 구성이면 이름도 나누는 편이 낫습니다.", v.codes.map(c => signs.get(c).at));
  } else if (unk.size && whole) {
    add("sign", "fix", "【부호의 설명】에서 부호를 읽지 못했습니다. '100 : 명칭' 꼴로 적습니다.", at0("부호"));
    for (const [c, u] of unk) { const v = [...u.w].filter(x => x[0]); if (v.length > 1 && !/^S/.test(c)) { const s = v.sort((a, b) => b[1] - a[1]).map(x => x[0]); if (!s.slice(1).every(x => s[0].endsWith(x) || x.endsWith(s[0]))) add("signname", "check", "부호 " + c + "를 여러 이름으로 불렀습니다: " + s.slice(0, 4).join(", "), u.at); } }
  }
  /* 관용 문단·도면 나열·끝의 효과 문단은 부호 없이 써도 된다 */
  const BOIL = /^(이하,?\s*(본 발명|첨부|도면)|또한,? 본 발명의 구성\s*요소를 설명하는|이상에서|이상의 설명|본 발명의 이점 및 특징|그러나 본 발명은 이하|이와 같이|전술한 본 발명|본 명세서에서 사용)/;
  const endAt = D.findIndex((i, k) => k > D.length / 2 && /^(이상에서|이와 같은|이상과 같이|전술한 바와 같이)/.test(L[i].t)), Dcore = (endAt > 0 ? D.slice(0, endAt) : D).filter(i => !BOIL.test(L[i].t) && !/^도\s*\d+(은|는)\s.*(이다|다)\.?$/.test(L[i].t));
  const known = [...signs].filter(([c, g]) => !/^S\d/.test(c) && sq(g.name).length > 1).map(([c, g]) => ({ c, n: g.name.replace(/\s*\([^()]*\)\s*$/, ""), q: bare(g.name) })).filter(k => k.q.length > 1).sort((a, b) => b.q.length - a.q.length);
  if (signs.size) {
    const by = new Map(), tb = sq(title).replace(/(방법및시스템|시스템및방법|장치및방법|방법및장치|시스템|방법|장치)$/, ""), TR = tb.length > 4 ? new RegExp([...tb].map(esc).join("\\s?"), "g") : null;
    for (const i of Dcore) { const t = L[i].t, used = new Uint8Array(t.length + 1); if (TR) for (const m of t.matchAll(TR)) used.fill(1, m.index, m.index + m[0].length);
      for (const k of known) for (const m of t.matchAll(new RegExp("(?<![가-힣A-Za-z0-9])" + [...k.q].map(esc).join("\\s?"), "g"))) { const e = m.index + m[0].length; if (used[m.index] || used[e - 1]) continue; const nx = t.slice(e); if (HAN.test(nx[0] || "") && !new RegExp("^(?:" + JOSA + "|의|에|에서|에게|들|도|만|이며|이고|이다|일|인|별|마다|까지|부터)(?![가-힣])").test(nx)) { continue; } used.fill(1, m.index, e); if (/^\s*\(/.test(nx) || k.q.length < 3) continue; if (!by.has(k.c)) by.set(k.c, { k, at: [] }); by.get(k.c).at.push(lineAt(i, m.index, e)); } }
    for (const { k, at } of by.values()) { const u = signs.get(k.c).used.length; if (known.filter(x => x.q === k.q).length > 1) continue; add("signmiss", "check", "'" + cut(k.n, 24) + "' 뒤에 부호가 없는 곳이 " + at.length + "곳입니다" + (u ? "(부호를 붙인 곳 " + u + "곳)." : "."), at, k.n + "(" + k.c + ")"); }
  }

  /* 6. 도면 */
  const FIG = /(?<![가-힣A-Za-z])도\s*(\d{1,3})([a-z](?![a-z])|\s*의\s*\([a-z]\)|\([a-z]\))?(?:\s*(?:내지|부터|~)\s*(?:도\s*)?(\d{1,3}))?/g;
  const inList = new Map(); for (const i of of("도설명")) for (const m of L[i].t.matchAll(/(?:^|[,.;]\s*|및\s+)도\s*(\d{1,3})([a-z]?)(?:\s*(?:내지|및|,|~)\s*도?\s*(\d{1,3})[a-z]?)?\s*(은|는)/g)) for (let n = +m[1]; n <= +(m[3] || m[1]); n++) if (!inList.has(n)) inList.set(n, lineAt(i));
  const inBody = new Map(), sub = []; for (const i of D) for (const m of L[i].t.matchAll(FIG)) { for (let n = +m[1]; n <= +(m[3] || m[1]) && n - m[1] < 60; n++) { if (!inBody.has(n)) inBody.set(n, []); inBody.get(n).push(lineAt(i, m.index, m.index + m[0].length)); } }
  for (const l of [...of("도설명"), ...D]) for (const m of L[l].t.matchAll(/(?<![가-힣A-Za-z])도\s*\d{1,3}[a-z](?![a-zA-Z])/g)) sub.push(lineAt(l, m.index, m.index + m[0].length)); figs.forEach(f => f.sfx && sub.push(lineAt(f.i)));
  if (sub.length) add("fig", "fix", "'도 4a' 같은 가지번호가 " + sub.length + "곳 있습니다. 국내 출원은 1부터 이어지는 숫자만 씁니다.", sub, "도면 번호를 다시 매깁니다.");
  const LN = [...inList.keys()].sort((a, b) => a - b), FN = uniq(figs.map(f => f.n)).sort((a, b) => a - b), BN = [...inBody.keys()].sort((a, b) => a - b), mx = Math.max(0, ...LN, ...FN);
  if (whole) {
    const gap = a => a.length ? [...Array(a[a.length - 1]).keys()].map(x => x + 1).filter(n => !a.includes(n)) : [];
    const g1 = gap(LN); if (g1.length) add("fig", "fix", "【도면의 간단한 설명】에 도 " + nums(g1) + "이 빠졌습니다.", at0("도설명")); const a1 = LN.filter(n => FN.length && !FN.includes(n)); if (a1.length) add("fig", "fix", "도 " + nums(a1) + "의 설명은 있는데 【도 " + a1[0] + "】 항목이 없습니다.", a1.map(n => inList.get(n))); const a2 = FN.filter(n => !LN.includes(n)); if (a2.length) add("fig", "fix", "【도 " + nums(a2) + "】이 【도면의 간단한 설명】에 없습니다.", figs.filter(f => a2.includes(f.n)).map(f => lineAt(f.i)));
    const a3 = BN.filter(n => mx && !LN.includes(n) && !FN.includes(n)); a3.forEach(n => add("fig", "fix", "본문에 나온 도 " + n + "이 도면 목록에 없습니다.", inBody.get(n), "도 1부터 도 " + mx + " 가운데 맞는 번호로 고칩니다."));
    if (D.length) { const a4 = LN.filter(n => !inBody.has(n)); if (a4.length) add("fig", "check", "상세설명에서 도 " + nums(a4) + "을 한 번도 부르지 않습니다.", a4.map(n => inList.get(n)), "도 " + a4[0] + fit(String(a4[0]).slice(-1), "을") + " 참조하면,"); }
    for (const i of of("도설명")) for (const m of L[i].t.matchAll(/(?:^|[,.;]\s*)도\s*(\d+)(은|는)/g)) { const j = fit(m[1].slice(-1), m[2]); if (j !== m[2]) add("josa", "fix", "'도 " + m[1] + m[2] + "'은 '도 " + m[1] + j + "'입니다.", lineAt(i, m.index, m.index + m[0].length), "도 " + m[1] + j); }
    const rp = of("대표도").map(i => [i, L[i].t.match(/도\s*(\d+)/g)]).filter(x => x[1]); if (has("대표도") && !rp.length && !L.some(l => l.sec === "대표도" && l.q.img)) add("fig", "fix", "【대표도】에 도면 번호가 없습니다.", at0("대표도"), "도 1"); rp.forEach(([i, a]) => { if (a.length > 1) add("fig", "fix", "대표도는 하나만 정합니다.", lineAt(i)); const n = +a[0].replace(/\D/g, ""); if (mx && !LN.includes(n) && !FN.includes(n)) add("fig", "fix", "대표도로 정한 도 " + n + "이 없습니다.", lineAt(i)); });
    if (KIND !== "txt" && !PDF) { const e = figs.filter(f => !f.img); if (e.length) add("fig", "check", (e.length === figs.length ? "도면 그림이 하나도 들어 있지 않습니다." : "【도 " + nums(uniq(e.map(f => f.n))) + "】 아래에 그림이 없습니다."), e.map(f => lineAt(f.i))); }
    const flow = of("도설명").filter(i => /순서도|흐름도|플로우/.test(L[i].t)), anyS = D.some(i => /S\d{2,4}/.test(L[i].t)) || [...signs.keys()].some(c => /^S\d/.test(c)); if (flow.length && !anyS && !D.some(i => /\([A-Za-z]\d?\)\s*단계|단계\s*\([A-Za-z]\)/.test(L[i].t))) add("fig", "check", "순서도가 있는데 상세설명에 단계 부호가 없습니다.", flow.map(i => lineAt(i)), "~하는 단계(S110)");
  }

  /* 7. 수학식 */
  const eq = []; L.forEach((l, i) => { const m = l.t.match(/^\s*([【\[(<])\s*수학식\s*(\d+)\s*[】\])>]/); if (m) eq.push({ n: +m[2], i, b: m[1] }); else for (const x of l.t.matchAll(/【\s*수학식\s*(\d+)\s*】/g)) add("eq", "fix", "본문 참조는 괄호 없이 '수학식 " + x[1] + "'로 씁니다.", lineAt(i, x.index, x.index + x[0].length), "수학식 " + x[1]); });
  { const fw = eq.filter(e => e.b !== "["); if (fw.length) add("eq", "fix", "수학식 번호는 [수학식 N]으로 적습니다. 【 】는 식별항목으로 읽혀 변환할 때 오류가 납니다.", fw.map(e => lineAt(e.i)), "[수학식 " + fw[0].n + "]"); const dn = eq.filter(e => L[e.i].sec === "상세"), a = dn.map(e => e.n); if (a.length && a.some((n, k) => n !== k + 1)) add("eq", "fix", "수학식 번호가 1부터 이어지지 않습니다: " + a.join(", "), dn.map(e => lineAt(e.i)));
    const call = new Map(); L.forEach((l, i) => { if (!l.h && !eq.some(e => e.i === i)) for (const m of l.t.matchAll(/수학식\s*(\d+)/g)) { if (!call.has(+m[1])) call.set(+m[1], []); call.get(+m[1]).push(lineAt(i, m.index, m.index + m[0].length)); } }); for (const [n, at] of call) if (!eq.some(e => e.n === n)) add("eq", "fix", "본문에 나온 수학식 " + n + "이 없습니다.", at); const un = dn.filter(e => !call.has(e.n)); if (un.length) add("eq", "check", "수학식 " + nums(un.map(e => e.n)) + "을 본문에서 부르지 않습니다.", un.map(e => lineAt(e.i)), "아래의 수학식 " + un[0].n + "과 같이");
    const nd = dn.filter(e => { for (let k = e.i + 1, c = 0; k < L.length && c < 5; k++) { if (!L[k].t.trim()) continue; if (L[k].h || eq.some(x => x.i === k)) break; c++; if (/여기서|여기에서|이\s?때,?\s*[A-Za-zα-ωΑ-Ω]|의미한다|나타낸다|가리킨다/.test(L[k].t)) return false; } return true; }); if (nd.length) add("eq", "check", "수학식 " + nums(nd.map(e => e.n)) + " 뒤에 변수 설명('여기서, …')이 보이지 않습니다.", nd.map(e => lineAt(e.i))); }

  /* 8. 청구항 */
  for (const c of claims) {
    let t = "", map = []; for (const i of c.lines) { const s = L[i].rest || 0, x = L[i].t.slice(s); if (t) t += " "; map.push({ a: t.length, i, s }); t += x; }
    c.t = t; c.at = (s, e) => { let k = 0; while (k + 1 < map.length && map[k + 1].a <= s) k++; const m = map[k]; if (!m) return lineAt(c.i); return lineAt(m.i, s - m.a + m.s, Math.min(L[m.i].t.length, e - m.a + m.s)); };
    c.len = t.replace(/\s+/g, " ").trim().length;
    const hd = t.match(/^\s*((?:상기\s*)?(?:제\s*\d+\s*항|청구항\s*(?:제\s*)?\d+)[\s\S]{0,90}?)(에\s*있어서|에\s*따른|에\s*의한|에\s*기재된|의\s|을\s|를\s|로\s|에\s)/); c.cites = []; c.dep = false;
    const far = hd ? null : t.match(/(?:제\s*\d+\s*항|청구항\s*\d+)(?:\s*(?:내지|또는|및|,|~)\s*(?:제\s*\d+\s*항|청구항\s*\d+))*/), src = hd ? hd[1] : far ? far[0] : "";
    if (src) { for (const m of src.matchAll(/(?:제\s*(\d+)\s*항|청구항\s*(?:제\s*)?(\d+))(?:\s*(?:내지|부터|~|∼|-)\s*(?:제\s*(\d+)\s*항|청구항\s*(\d+)))?/g)) { const a = +(m[1] || m[2]), b = +(m[3] || m[4] || a); for (let n = a; n <= b && n - a < 200; n++) c.cites.push(n); } c.cites = uniq(c.cites); c.src = src; c.srcAt = c.at(t.indexOf(src), t.indexOf(src) + src.length); c.dep = !!(hd && /있어서/.test(hd[2])); }
    c.head = c.dep ? hd[0].length : 0;
    /* 끝 명칭: 마지막 '~하는,' 뒤 */
    const z = t.replace(/[\s.]+$/, ""), cm = [...z.matchAll(/(?:는|은|한|된|인|고|할|며)\s*,\s*/g)].pop(), sp = [...z.matchAll(/(?:특징으로\s*하는|포함하는|구비하는|구성되는|이루어지는|구성된|이루어진|제공하는|수행하는|실행시키기\s*위한|저장된|기록된|갖는|가지는)\s+/g)].pop(); const ce = cm ? cm.index + cm[0].length : 0, sf = z.slice(ce).match(/특징으로\s*하는\s+/); let k = sf ? ce + sf.index + sf[0].length : ce > c.head ? ce : sp ? sp.index + sp[0].length : 0; if (k <= c.head || z.length - k > 160) k = 0; c.tailAt = k; c.tail = k ? z.slice(k).trim() : ""; const last = (c.tail || z).split(/\s+/).pop() || ""; c.last = last;
    c.kind = /(방법|프로세스|공정)$/.test(last) ? "방법" : /(기록매체|저장매체|매체|프로그램|컴퓨터프로그램제품)$/.test(last) ? "매체" : /시스템$/.test(last) ? "시스템" : "장치";
  }
  const C = new Map(claims.map(c => [c.n, c])), N = claims.length, one = claims.filter(c => !c.cites.length);
  const chains = (c, d = 0) => { const up = c.cites.map(n => C.get(n)).filter(x => x && x.n < c.n); if (!up.length || d > 12) return [[]]; const r = []; for (const u of up) for (const ch of chains(u, d + 1)) { r.push([u, ...ch]); if (r.length > 24) return r; } return r; };
  if (!N) { if (whole || has("청구")) add("cnum", "fix", "청구항을 찾지 못했습니다. 【청구항 1】 꼴로 적습니다.", at0("청구")); }
  else {
    const a = claims.map(c => c.n); a.forEach((n, k) => { if (n !== k + 1 && (k === 0 || a[k - 1] + 1 !== n)) add("cnum", "fix", k ? "청구항 " + a[k - 1] + " 다음이 청구항 " + n + "입니다." : "첫 청구항 번호가 " + n + "입니다.", lineAt(claims[k].i)); });
    const br = claims.filter(c => !c.bracket); if (br.length) add("head", "fix", "【청구항 N】 꼴이 아닌 청구항 표시가 " + br.length + "곳 있습니다.", br.map(c => lineAt(c.i)), "【청구항 " + br[0].n + "】");
    if (O.maxClaims && N > O.maxClaims) add("cnum", "fix", "청구항이 " + N + "개입니다. 한도는 " + O.maxClaims + "개입니다.", lineAt(claims[O.maxClaims].i));
    const c1 = C.get(1); if (c1 && O.claimLen && c1.len > O.claimLen) add("clen", "check", "청구항 1이 공백 포함 " + c1.len + "자입니다. 기준 " + O.claimLen + "자보다 " + (c1.len - O.claimLen) + "자 많습니다.", lineAt(c1.i)); one.filter(c => c.n !== 1 && O.claimLen && c.len > O.claimLen).forEach(c => add("clen", "info", "독립항인 청구항 " + c.n + "이 공백 포함 " + c.len + "자입니다.", lineAt(c.i)));
    const empty = claims.filter(c => !c.t.trim()); empty.forEach(c => add("shape", "fix", "청구항 " + c.n + "에 내용이 없습니다.", lineAt(c.i)));
    /* 종류 */
    const ks = uniq(one.map(c => c.kind)); if (ks.length > 2) add("cat", "fix", "독립항의 종류가 " + ks.length + "가지입니다(" + ks.join(", ") + "). 두 가지까지가 기준입니다.", one.map(c => lineAt(c.i))); else if (ks.length === 2 && !ks.includes("방법")) add("cat", "check", "독립항이 " + ks.join("과 ") + "입니다. 두 가지일 때는 장치와 방법, 또는 시스템과 방법으로 둡니다.", one.map(c => lineAt(c.i)));
    const cited = claims.filter(c => c.cites.length && !c.dep); cited.forEach(c => add("cat", "info", "청구항 " + c.n + "은 '제 N 항에 있어서'가 아닌 방식으로 다른 항을 인용합니다. 별도 종류의 항이면 그대로 둡니다.", c.srcAt));
    if (title) { const T = sq(title); one.forEach(c => { if (!c.tail) return; const base = sq(c.tail).slice(0, -sq(c.last).length), okLast = T.includes(sq(c.last)) || T.includes({ 방법: "방법", 시스템: "시스템", 매체: "매체" }[c.kind] || "\u0000"); if (!okLast) add("title", "check", "청구항 " + c.n + "의 '" + cut(c.last, 14) + "'가 발명의 명칭에 드러나지 않습니다.", c.at(c.tailAt, c.t.length)); else if (base.length > 3 && !T.includes(base)) add("title", "check", "청구항 " + c.n + "의 끝 명칭이 발명의 명칭과 다릅니다.", c.at(c.tailAt, c.t.length), title); }); }

    for (const c of claims) {
      if (!c.t.trim()) continue; const no = "청구항 " + c.n;
      /* 인용 */
      for (const n of c.cites) { if (!C.has(n)) add("cite", "fix", no + "이 없는 청구항 " + n + "을 인용합니다.", c.srcAt); else if (n >= c.n) add("cite", "fix", no + (n === c.n ? "이 자기 자신을 인용합니다." : "이 뒤에 있는 청구항 " + n + "을 인용합니다."), c.srcAt); }
      if (c.cites.length > 1) { const bad = c.cites.map(n => C.get(n)).filter(x => x && x.n < c.n && (x.cites.length > 1 || chains(x).some(ch => ch.some(y => y.cites.length > 1)))); if (bad.length) add("cite", "fix", no + "은 여러 항을 인용하면서, 마찬가지로 여러 항을 인용한 청구항 " + bad.map(x => x.n).join(", ") + "을 다시 인용합니다.", c.srcAt, "한 항만 인용하도록 고칩니다."); if (/항\s*(?:및|과|와|,)\s*제?\s*(?:청구항)?\s*\d+/.test(c.src) && !/중\s*(?:어느|선택|적어도)|또는/.test(c.t.slice(0, 120))) add("cite", "fix", no + "의 인용이 택일적이지 않습니다.", c.srcAt, "제 " + c.cites[0] + " 항 또는 제 " + c.cites[1] + " 항에 있어서,"); if (/내지|~|∼/.test(c.src) && !/중\s*(?:어느|선택)|하나/.test(c.t.slice(0, 120))) add("cite", "fix", no + "의 인용에 '중 어느 한 항에'가 없습니다.", c.srcAt, "제 " + c.cites[0] + " 항 내지 제 " + c.cites[c.cites.length - 1] + " 항 중 어느 한 항에 있어서,"); }
      const p = c.dep && C.get(c.cites[0]);
      if (p && p !== c) { let r = p, g = 0; while (r.dep && C.get(r.cites[0]) && r.cites[0] < r.n && g++ < 20) r = C.get(r.cites[0]); const T = sq(r.tail || r.last), Z = sq(c.t.replace(/[\s.]+$/, "")); if (T && !Z.endsWith(T)) { if (c.kind !== r.kind || c.kind === "장치" && c.last !== r.last && !sq(r.last).endsWith(sq(c.last)) && !sq(c.last).endsWith(sq(r.last))) add("tail", "fix", no + "은 '" + cut(c.last, 18) + "'로 끝나는데 인용한 청구항 " + r.n + "은 '" + cut(r.last, 18) + "'입니다.", c.at(c.tailAt || c.t.lastIndexOf(c.last), c.t.length), r.tail || r.last); else add("tail", "check", no + "의 끝 명칭이 청구항 " + r.n + "과 다릅니다.", c.at(c.tailAt || Math.max(0, c.t.length - 24), c.t.length), cut(r.tail || r.last, 70)); } }
      /* 형식 */
      const tr = c.t.trimEnd(); if (!/\.$/.test(tr)) add("shape", "fix", no + " 끝에 마침표가 없습니다.", c.at(Math.max(0, tr.length - 8), tr.length)); const mid = tr.slice(0, -1).match(/[가-힣)]\.\s+\S/); if (mid) add("shape", "fix", no + " 중간에 마침표가 있습니다. 청구항은 한 문장입니다.", c.at(mid.index, mid.index + mid[0].length));
      const cb = c.t.slice(c.head), clo = cb.match(/(으?로)\s*(구성되는|이루어지는|구성된|이루어진)(?=\s*,|\s+것을|\s+\S*(?:시스템|장치|방법|구조))/); if (clo) add("shape", "check", no + "의 '" + clo[0] + "'은 다른 구성을 배제하는 뜻으로 읽힐 수 있습니다.", c.at(c.head + clo.index, c.head + clo.index + clo[0].length), "를 포함하는");
      /* 구성 나열: '…; 및 …;' — '포함하고,'처럼 묶음이 닫히면 새로 센다 */
      { const seg = []; let s = c.head, group = 0; for (const m of c.t.slice(c.head).matchAll(/;\s*(및|그리고|과|와)?/g)) { const e = c.head + m.index, x = c.t.slice(s, e); if (seg.length && /(포함하고|구비하고|포함하며|구비하며|가지고|이고|수행하고)\s*,/.test(x)) group++; seg.push({ s, e, and: !!m[1], group, x }); s = e + m[0].length; } c.seg = seg; for (let g = 0; g <= group; g++) { const a = seg.filter(x => x.group === g); if (a.length > 1 && !a[a.length - 2].and && !/(?:및|또는)\s*$/.test(a[a.length - 2].x) && !/^\s*(를|을)?\s*(더\s*)?포함/.test(a[a.length - 1].x) && a[a.length - 1].x.trim().length > 6) add("shape", "check", no + "의 마지막 구성 앞에 '및'이 없습니다.", c.at(a[a.length - 2].e - 6 < 0 ? 0 : a[a.length - 2].e - 6, a[a.length - 2].e + 1), "; 및"); } }
      { const lab = [...c.t.matchAll(/(?:^|[;,]\s*(?:및\s*)?|및\s+)\(([A-Za-z])(\d{0,2})\)\s*(?!단계)/g)].map(m => [m[1], m[2], m.index]); const main = lab.filter(x => !x[1]), subl = lab.filter(x => x[1]); for (let k = 1; k < main.length; k++) if (main[k][0].charCodeAt(0) !== main[k - 1][0].charCodeAt(0) + 1) { add("shape", "check", no + "의 단계 기호가 (" + main[k - 1][0] + ") 다음 (" + main[k][0] + ")입니다.", c.at(main[k][2], main[k][2] + 5)); break; } for (let k = 1; k < subl.length; k++) if (subl[k][0] === subl[k - 1][0] && +subl[k][1] !== +subl[k - 1][1] + 1) { add("shape", "check", no + "의 단계 기호가 (" + subl[k - 1][0] + subl[k - 1][1] + ") 다음 (" + subl[k][0] + subl[k][1] + ")입니다.", c.at(subl[k][2], subl[k][2] + 6)); break; } }
      /* 표현 */
      const hit = (w, z, why) => { const re = new RegExp((HAN.test(w[0]) ? "(?<![가-힣])" : "") + w.split(/\s+/).map(esc).join("\\s*"), "g"); const a = [...cb.matchAll(re)].filter(m => !(w === "등의" && /[가-힣]$/.test(cb.slice(0, m.index))) && !(/^(하기|않|아닌|없이|크게|향상|개선)/.test(w) && false)); if (a.length) add("word", z, no + "에 '" + w + "'" + (a.length > 1 ? " " + a.length + "곳" : "") + ". " + why, a.map(m => c.at(c.head + m.index, c.head + m.index + m[0].length))); };
      list(O.vague).filter((w, _, a) => !a.some(x => x !== w && x.startsWith(w) && cb.includes(x))).forEach(w => hit(w, "check", "범위가 흐려져 불명확하다는 지적을 받기 쉽습니다."));
      if (!c.cites.length) list(O.indep).filter(w => !list(O.vague).includes(w)).forEach(w => { const re = new RegExp(w.split(/\s+/).map(esc).join("\\s*"), "g"), a = [...cb.matchAll(re)].filter(m => !(w === "크게" && /보다\s*$/.test(cb.slice(0, m.index)))); if (a.length) add("word", "check", "독립항인 " + no + "에 '" + w + "'" + (a.length > 1 ? " " + a.length + "곳" : "") + ". " + (w === "또는" ? "택일 기재라 구성이 갈립니다." : /않|아닌|없이/.test(w) ? "부정으로 한정한 표현입니다." : "구성보다 효과나 목적을 적은 표현입니다."), a.map(m => c.at(c.head + m.index, c.head + m.index + m[0].length))); });
      /* 부호·수치 */
      const rf = [...cb.matchAll(REF)].filter(m => /[가-힣]\s*$/.test(cb.slice(0, m.index)) && (signs.has(m[1].split(/\s*,\s*/)[0]) || /^\d{2,4}/.test(m[1])) && !YEAR.test(m[1])); if (rf.length) add("cref", "check", no + "에 도면부호가 " + rf.length + "곳 있습니다.", rf.map(m => c.at(c.head + m.index, c.head + m.index + m[0].length)), "부호를 뺍니다.");
      const qt = [...cb.matchAll(/(?<![A-Za-z\d제])\d+(?:[.,]\d+)?\s*(?:%|퍼센트|℃|도씨|mm|cm|㎜|㎝|㎛|nm|um|μm|kg|g(?![a-z])|초|분(?=\s|간|이)|시간|Hz|kHz|MHz|GHz|V(?![a-z])|A(?![a-z])|W(?![a-z])|MPa|kPa|배(?=\s|로|이)|회(?=\s|이)|개(?=\s|의|이)|비트|바이트|픽셀)/g)]; if (qt.length) add("cref", "check", no + "에 수치가 " + qt.length + "곳 있습니다: " + uniq(qt.map(m => m[0])).slice(0, 4).join(", ") + ". 확인되지 않은 수치는 상세설명의 실시예로 옮깁니다.", qt.map(m => c.at(c.head + m.index, c.head + m.index + m[0].length)));
    }

    /* 선행 기재 */
    const strip = s => sq(s.replace(/상기/g, " ").replace(REF, "")), all = new Map(claims.map(c => [c.n, strip(c.t)]));
    const elems = c => (c.seg || []).map(x => { const w = x.x.trim().replace(/^(및|그리고)\s+/, "").replace(/\s*\([^()]*\)\s*$/, "").split(/\s+/); let k = w.length - 1, n = [w[k]]; while (k > 0 && n.length < 4 && !MODI.test(w[k - 1]) && !ENDS.test(w[k - 1]) && !/[,;)]$/.test(w[k - 1])) n.unshift(w[--k]); return n.join(" "); }).filter(x => sq(x).length > 1 && !/^(단계|것|포함)/.test(x) && !/단계$/.test(x) && !/[()]|^\d/.test(x));
    claims.forEach(c => { c.elems = elems(c); c.nps = []; });
    for (const c of claims) {
      const ch = chains(c), miss = new Map();
      for (const m of c.t.matchAll(/(?<![가-힣])상기\s*/g)) {
        const s = m.index, rest = c.t.slice(s + m[0].length); if (c.head && s < c.head) continue; if (!rest) continue; let cand, show;
        const lb = rest.match(/^\(([A-Za-z]\d{0,2})\)/), pre = c.t.slice(0, s);
        const ctxs = ch.map(x => x.map(y => y.t).join(" ") + " " + pre);
        if (lb) { if (ctxs.some(x => x.includes("(" + lb[1] + ")"))) continue; miss.set("(" + lb[1] + ") 단계", { at: [c.at(s, s + m[0].length + lb[0].length)], some: false, cand: ["(" + lb[1] + ")"] }); continue; }
        const words = rest.split(/\s+/).slice(0, 9); cand = nps(words); if (!cand.length) continue; c.nps.push(cand); const Q = ctxs.map(strip), Q2 = Q.map(noUi), okIn = Q.map((q, k) => cand.some(x => q.includes(x) || noUi(x).length > 1 && Q2[k].includes(noUi(x)))); if (okIn.every(Boolean)) continue;
        /* 보여 줄 이름: 첫 조사까지 */
        let n = 0, acc = []; for (; n < words.length; n++) { const w = words[n].replace(/[,;.]+$/, ""), j = w.match(ENDS); if (n && (STOPW.test(w) || STOPW.test(w.replace(ENDS, "")))) break; acc.push(w); if (/[,;.]$/.test(words[n]) || j && !MODI.test(w) && w.length > j[0].length + (n ? 0 : 1) && !(j[0] === "이" && /높이|길이|깊이|차이$/.test(w)) && !(j[0] === "로" && /경로|회로|통로|선로$/.test(w))) { acc[acc.length - 1] = j && (!PAIR[j[0]] || fit(w.slice(-j[0].length - 1)[0] || "가", j[0]) === j[0]) && !MODI.test(w) ? w.slice(0, -j[0].length) : w; break; } } show = acc.slice(0, 5).join(" ");
        const len = m[0].length + words.slice(0, acc.length).join(" ").length, key = sq(show); if (!miss.has(key)) miss.set(key, { show, at: [], some: okIn.some(Boolean), cand, ch: okIn.map((o, k) => o ? 0 : ch[k][0] ? ch[k][0].n : 0).filter(Boolean) }); miss.get(key).at.push(c.at(s, s + len));
      }
      for (const [k, v] of miss) {
        const show = v.show || k; if (v.some) { add("ante", "check", "청구항 " + c.n + "의 '상기 " + show + "'가 청구항 " + uniq(v.ch).join(", ") + "을 인용할 때는 앞에 없습니다.", v.at); continue; }
        const other = claims.find(o => o !== c && o.n < c.n && v.cand.some(x => all.get(o.n).includes(x))), after = v.cand.some(x => strip(c.t.replace(new RegExp("상기\\s*" + show.split(/\s+/).map(esc).join("\\s*"), "g"), "")).includes(x));
        const pool = uniq([c, ...ch.flat()].flatMap(x => [...x.elems.map(sq), ...x.nps.filter(a => !a.some(y => v.cand.includes(y))).map(a => a[0])])), K = sq(show), big = s => [...Array(Math.max(1, s.length - 1)).keys()].map(i => s.slice(i, i + 2)), near = pool.map(p => { const a = big(p), b = big(K), h = a.filter(x => b.includes(x)).length; return [2 * h / (a.length + b.length), p]; }).sort((a, b) => b[0] - a[0])[0];
        let sug = ""; if (other && c.cites.length) sug = "청구항 " + other.n + "에서 처음 나옵니다. 청구항 " + other.n + "을 인용하거나 '상기'를 뺍니다."; else if (near && near[0] >= .5 && near[1] !== K) sug = "'" + near[1] + "'를 말하는 것이면 이름을 맞춥니다."; else if (after) sug = "처음 나오는 곳에서 '상기'를 뺍니다."; else sug = "앞에서 먼저 적거나 '상기'를 뺍니다.";
        add("ante", "fix", "청구항 " + c.n + "의 '상기 " + cut(show, 30) + "'가 앞에 나온 적이 없습니다.", v.at, sug);
      }
    }
    /* '상기' 빠짐: 이름난 구성요소가 두 번째 나올 때 */
    for (const c of claims) {
      const up = chains(c)[0], upT = up.map(x => x.t).join(" "), ks = uniq([c, ...up].flatMap(x => x.elems)).map(sq).concat(known.map(k => k.q)).filter((x, i, a) => x.length > 2 && a.indexOf(x) === i).sort((a, b) => b.length - a.length), used = new Uint8Array(c.t.length + 1), a = new Map(), T = sq(title);
      if (c.tailAt) used.fill(1, c.tailAt); const hits = [];
      for (const k of ks) { if (T && (T === k || sq(c.tail).endsWith(k) && k.length > sq(c.tail).length - 2)) continue; for (const m of c.t.matchAll(new RegExp("(?<![가-힣A-Za-z0-9])" + [...k].map(esc).join("\\s?"), "g"))) { const e = m.index + m[0].length, nx = c.t.slice(e); if (used[m.index] || used[e - 1]) continue; if (HAN.test(nx[0] || "") && !new RegExp("^(?:" + JOSA + "|의|에|에서|에게|들|이|까지)(?![가-힣])").test(nx)) continue; used.fill(1, m.index, e); hits.push({ k, s: m.index, e }); } }
      hits.sort((x, y) => x.s - y.s); const seen = new Set(ks.filter(k => strip(upT).includes(k)));
      for (const h of hits) { const before = c.t.slice(Math.max(0, h.s - 60), h.s), near = before.split(/[,;]/).pop(), okk = /상기(?:\s*\S+){0,4}\s*$/.test(near); if (seen.has(h.k) && !okk && h.s >= c.head) { if (!a.has(h.k)) a.set(h.k, []); a.get(h.k).push(h); } seen.add(h.k); }
      for (const [k, v] of a) add("sanggi", "check", "청구항 " + c.n + "의 '" + cut(c.t.slice(v[0].s, v[0].e), 24) + "'는 앞에 나온 구성인데 '상기'가 없습니다" + (v.length > 1 ? "(" + v.length + "곳)." : "."), v.map(h => c.at(h.s, h.e)), "상기 " + c.t.slice(v[0].s, v[0].e));
    }
    /* 뒷받침 */
    if (D.length) {
      const X = noUi(strip(D.map(i => L[i].t).join(" "))), done = new Set(); for (const c of claims) for (const e of c.elems) { const k = noUi(sq(e.replace(REF, ""))); if (done.has(k) || k.length < 3 || X.includes(k)) continue; done.add(k); const p = c.t.indexOf(e); const parts = e.split(/\s+/), tail = parts[parts.length - 1]; if (parts.length > 1 && X.includes(noUi(tail)) && tail.length > 4) continue; add("supp", "fix", "청구항 " + c.n + "의 '" + cut(e, 30) + "'가 상세설명에 나오지 않습니다.", c.at(p, p + e.length), "상세설명에 같은 이름으로 설명을 넣습니다."); }
      for (const c of claims) for (const cand of c.nps) { if (cand.some(k => X.includes(noUi(k)))) continue; const k = cand[0]; if (done.has(k) || k.length < 3 || !/[가-힣]{2}/.test(k)) continue; done.add(k); const p = c.t.search(new RegExp([...k].map(esc).join("\\s*"))); add("supp", "check", "청구항 " + c.n + "의 '" + cut(p < 0 ? k : c.t.slice(p).match(new RegExp("^" + [...k].map(esc).join("\\s*")))[0], 30) + "'가 상세설명에 그대로 나오지 않습니다.", p < 0 ? lineAt(c.i) : c.at(p, p + k.length + 2)); }
    }
    /* 과제의 해결 수단 */
    const S = of("수단"); if (S.length) {
      const W = S.map(i => sq(L[i].t.replace(REF, ""))), full = W.join("\u0001"), noDot = c => sq(c.t.slice(c.head).replace(REF, "")).replace(/\.$/, ""), miss = [];
      for (const c of claims) { const q = noDot(c); if (q.length < 6 || full.includes(q)) continue; if (c.cites.length) { miss.push(c); continue; }
        /* 가장 많이 겹치는 문단에서 처음 달라지는 곳을 찾는다 */
        const h = q.slice(0, 8), k = W.findIndex(w => w.includes(h)); if (k < 0) { add("sol", "fix", "독립항인 청구항 " + c.n + "의 문구가 【과제의 해결 수단】에 없습니다.", [lineAt(c.i), at0("수단")]); continue; }
        const w = W[k].slice(W[k].indexOf(h)); let d = 0; while (d < q.length && q[d] === w[d]) d++; add("sol", "check", "청구항 " + c.n + "의 문구가 【과제의 해결 수단】과 다릅니다. 청구항 '" + q.slice(Math.max(0, d - 6), d + 16) + "', 해결 수단 '" + w.slice(Math.max(0, d - 6), d + 16) + "'", [lineAt(c.lines[0] == null ? c.i : c.lines[0]), lineAt(S[k])]); }
      if (miss.length) add("sol", "check", "종속항 " + nums(miss.map(c => c.n)) + "의 문구가 【과제의 해결 수단】에 그대로 실려 있지 않습니다.", [at0("수단"), ...miss.map(c => lineAt(c.i))]);
    }
  }

  /* 9. 문장 */
  { const a = new Map(); for (const k of ["기술분야", "배경", "과제", "효과", "도설명", "상세", "요약"]) for (const i of of(k)) for (const m of L[i].t.matchAll(/(?<![가-힣])상기(?=\s|와|한|의|된|에|를|가|는|은|$)/g)) { if (!a.has(k)) a.set(k, []); a.get(k).push(lineAt(i, m.index, m.index + 2)); } for (const [k, at] of a) add("dsanggi", "fix", "【" + HN[k] + "】에 '상기'가 " + at.length + "곳 있습니다.", at, "'상기'를 빼고 부호를 붙인 이름만 씁니다."); }
  const txt = L.map((l, i) => i).filter(i => !L[i].h && L[i].t.trim() && L[i].sec && L[i].sec !== "부호" && L[i].sec !== "도면");
  const jo = new Map(), jadd = (w, c, j, i, s, e) => { const g = fit(c, j); if (g === j || c === "" || !HAN.test(c)) return; const k = w + j; if (!jo.has(k)) jo.set(k, { bad: w + j, good: w + g, at: [] }); if (!jo.get(k).at.some(a => a.i === i && a.s === s)) jo.get(k).at.push(lineAt(i, s, e)); };
  for (const i of txt) { const t = L[i].t; for (const m of t.matchAll(new RegExp("([가-힣]+)(\\s?\\(\\s*" + TK + "(?:\\s*,\\s*" + TK + ")*\\s*\\))(" + JOSA + ")(?=[\\s,.;:)]|$)", "g"))) jadd(m[1].slice(-12) + m[2], m[1].slice(-1), m[3], i, m.index, m.index + m[0].length); }
  { const nm = uniq(known.map(k => k.n).concat(claims.flatMap(c => c.elems || []))).filter(n => HAN.test(n.slice(-1)) && sq(n).length > 2); if (nm.length) { const re = new RegExp("(?<![가-힣])(" + uniq(nm.map(n => n.split(/\s+/).pop())).filter(x => x.length > 2).sort((a, b) => b.length - a.length).map(esc).join("|") + ")(" + JOSA + ")(?=[\\s,.;:)]|$)", "g"); if (re.source.length > 40) for (const i of txt) for (const m of L[i].t.matchAll(re)) jadd(m[1], m[1].slice(-1), m[2], i, m.index, m.index + m[0].length); } }
  for (const v of jo.values()) add("josa", "fix", "조사가 맞지 않습니다: '" + v.bad + "'" + (v.at.length > 1 ? " " + v.at.length + "곳" : ""), v.at, v.good);
  { const a = [], b = [], c = []; for (const i of txt) { const t = L[i].t.trim(), s = L[i].sec; for (const m of L[i].t.matchAll(/(습니다|입니다|합니다|됩니다|겠습니다|하세요|해요)(?=[.\s]|$)/g)) a.push(lineAt(i, m.index, m.index + m[0].length)); if (body.includes(s) && L[i].first !== false && t.length > 25 && !/[.:;,)\]}>"'’”]$/.test(t) && !L[i].q.math && !L[i].q.tbl && !/^\(?(?:비?특허문헌|<|\[)/.test(t) && !(i && L[i - 1].h === "eq") && /[가-힣]$/.test(t) && !/=/.test(t) && /다$|음$|함$|며$|고$/.test(t)) b.push(lineAt(i, Math.max(0, L[i].t.trimEnd().length - 6))); if (body.includes(s) && !BOIL.test(t) && !t.split(/(?<=다\.)\s*/).filter(Boolean).every(x => /^도\s*\d/.test(x)) && /[가-힣]다\.\s*[가-힣A-Za-z(]/.test(t)) { const n = (t.match(/다\.(?=\s|$|[가-힣])/g) || []).length; if (n > 1) c.push(lineAt(i)); } }
    if (a.length) add("tone", "fix", "'합니다'체가 " + a.length + "곳 섞여 있습니다.", a, "'~이다.', '~할 수 있다.'"); if (b.length) add("tone", "check", "마침표 없이 끝난 문단이 " + b.length + "곳입니다.", b); if (c.length) add("one", "check", "문장이 둘 이상인 문단이 " + c.length + "곳입니다.", c, "문장마다 문단을 나눕니다."); }
  /* 혼용 */
  const cnt = w => { const a = [], re = new RegExp("(?<![가-힣])" + w.split(/\s+/).map(esc).join("\\s+"), "g"); for (const i of txt) if (!BOIL.test(L[i].t)) for (const m of L[i].t.matchAll(re)) a.push(lineAt(i, m.index, m.index + m[0].length)); return a; };
  for (const p of list(O.pairs)) { const w = p.split("/").map(x => x.trim()).filter(Boolean); if (w.length < 2) continue; const h = w.map(x => [x, cnt(x)]).filter(x => x[1].length).sort((a, b) => b[1].length - a[1].length); if (h.length > 1) add("mix", "check", "같은 말을 다르게 적었습니다: " + h.map(x => "'" + x[0] + "' " + x[1].length + "곳").join(", "), h.slice(1).flatMap(x => x[1]), h[0][0]); }
  const allnames = uniq(known.map(k => k.n).concat(claims.flatMap(c => c.elems || []))).filter(n => sq(n).length > 3 && /^[가-힣A-Za-z0-9\s\-]+$/.test(n)), seenN = new Set();
  for (const n of allnames) { const q = sq(n); if (seenN.has(q)) continue; seenN.add(q); const v = new Map(), re = new RegExp("(?<![가-힣A-Za-z0-9])" + [...q].map(esc).join("\\s?") + "(?=\\(|\\s|[,.;:]|(?:" + JOSA + "|의|에|에서)(?![가-힣])|$)", "g"); for (const i of L.map((l, i) => i)) if (!L[i].h) for (const m of L[i].t.matchAll(re)) { if (/의\s|의$/.test(m[0]) && false) continue; if (!v.has(m[0])) v.set(m[0], []); v.get(m[0]).push(lineAt(i, m.index, m.index + m[0].length)); } if (v.size > 1 && !PDF) { const h = [...v].sort((a, b) => b[1].length - a[1].length); add("mix", "check", "띄어쓰기가 갈립니다: " + h.slice(0, 3).map(x => "'" + x[0] + "' " + x[1].length + "곳").join(", "), h.slice(1).flatMap(x => x[1]), h[0][0]); } }
  { const a = []; for (const i of txt) if (!["선행", "특허문헌", "비특허문헌"].includes(L[i].sec)) for (const m of L[i].t.matchAll(/특허청(?!구)/g)) a.push(lineAt(i, m.index, m.index + 3)); if (a.length) add("mix", "check", "'특허청'이 " + a.length + "곳 있습니다. 기관 이름은 지식재산처로 바뀌었습니다.", a, "지식재산처"); }
  for (const w of list(O.banned)) { const a = []; L.forEach((l, i) => { let k = -1; while ((k = l.t.indexOf(w, k + 1)) >= 0) a.push(lineAt(i, k, k + w.length)); }); if (a.length) add("banned", "fix", "쓰지 않기로 한 말 '" + w + "'이 " + a.length + "곳 있습니다.", a); }
  /* 오타 */
  { const Q = uniq(known.map(k => k.q)).filter(q => q.length > 3 && /^[가-힣0-9A-Za-z]+$/.test(q)), qs = new Set([...Q, ...claims.flatMap(c => (c.elems || []).map(sq))]), freq = new Map(); for (const i of txt.concat(of("부호"))) for (const m of L[i].t.matchAll(/[가-힣0-9A-Za-z]{4,}/g)) { let w = m[0]; const j = w.match(ENDS); if (j && w.length - j[0].length > 3) w = w.slice(0, -j[0].length); if (!freq.has(w)) freq.set(w, []); freq.get(w).push(lineAt(i, m.index, m.index + w.length)); }
    const jamo = (a, b) => { if (!HAN.test(a) || !HAN.test(b)) return 9; const x = SYL(a), y = SYL(b); return (Math.floor(x / 588) !== Math.floor(y / 588)) + (Math.floor(x % 588 / 28) !== Math.floor(y % 588 / 28)) + (x % 28 !== y % 28); };
    for (const [w, at] of freq) { if (qs.has(w) || at.length > 2) continue; for (const q of Q) { let bad = false; if (w.length === q.length) { const d = [...w].map((c, k) => c === q[k] ? 0 : k + 1).filter(Boolean); bad = d.length === 1 && jamo(w[d[0] - 1], q[d[0] - 1]) === 1 && !/[상하좌우내외전후]/.test(w[d[0] - 1]); } else if (Math.abs(w.length - q.length) === 1 && q.length > 5 && lev(w, q) === 1) { const lng = w.length > q.length ? w : q, sht = lng === w ? q : w; bad = !lng.startsWith(sht) && !lng.endsWith(sht); } if (bad) { add("typo", "check", "'" + w + "'는 '" + known.find(k => k.q === q).n + "'의 오타로 보입니다.", at, known.find(k => k.q === q).n); break; } } }
    const dup = [], br = []; L.forEach((l, i) => { if (l.h || !l.t) return; for (const m of l.t.matchAll(/(?<![가-힣])([가-힣]{2,})\s+\1(?=[\s,.]|$)/g)) if (!/^(각각|하나|점점|매우)$/.test(m[1])) dup.push([lineAt(i, m.index, m.index + m[0].length), m[0]]); for (const m of l.t.matchAll(/을를|를을|은는(?=\s)|\.\.(?!\.)(?<!\.\.\.)|,,|;;|\s+[,.](?=\s|$)/g)) if (!/\.\.\./.test(l.t.slice(Math.max(0, m.index - 2), m.index + 4))) dup.push([lineAt(i, m.index, m.index + m[0].length), m[0].trim()]); if (l.sec && l.sec !== "청구" && !l.q.math) { if (joined.has(i)) return; let T = l.t; for (let z = i; nxt.has(z); z = nxt.get(z)) T += L[nxt.get(z)].t; const k = odds(T); if (k >= 0) br.push(k < l.t.length ? lineAt(i, k, k + 1) : lineAt(i)); } });
    for (const c of claims) { const k = odds(c.t); if (k >= 0) br.push(c.at(k, k + 1)); }
    if (dup.length) add("typo", "check", "겹친 말이나 문장부호가 " + dup.length + "곳 있습니다: " + uniq(dup.map(x => cut(x[1], 14))).slice(0, 4).join(" / "), dup.map(x => x[0])); if (br.length) add("typo", "check", "괄호 짝이 맞지 않는 곳이 " + br.length + "곳입니다.", br); }
  /* 수치 범위 */
  { const a = [], b = []; for (let k = 0; k < D.length; k++) { const t = L[D[k]].t; if (!/(일\s?예로|예를\s*들어|예컨대)/.test(t) || !/\d+(?:\.\d+)?\s*[^\d,.]{0,10}(이상|초과)\s*[^\d.]{0,10}\d+(?:\.\d+)?\s*[^\d,.]{0,10}(이하|미만)/.test(t)) continue; const nx = D.slice(k, k + 5).map(i => L[i].t).join(" "); if (!/(보다\s*(작|낮|짧|좁|얇|크|높|길|넓|두꺼|많|적)|미만인 경우|초과하는 경우|벗어나)/.test(nx)) a.push(lineAt(D[k])); if (!/한정되지|제한되지/.test(nx)) b.push(lineAt(D[k])); } if (a.length) add("range", "check", "수치 범위를 벗어날 때의 문제가 없는 곳이 " + a.length + "곳입니다.", a, "이 때, ~가 이 범위보다 작으면 … 수 있고, 이 범위보다 크면 … 수 있다."); if (b.length) add("range", "check", "수치 범위 뒤에 '한정되지 않는다' 문장이 없는 곳이 " + b.length + "곳입니다.", b, "다만, 본 발명에서 ~는 이에 한정되지 않는다."); }
  if (whole && D.length > 6) { const hd = D.slice(0, 6).map(i => L[i].t).join(" "), tl = D.slice(-5).map(i => L[i].t).join(" "); if (!/(참조부호|동일한 부호|첨부(된|한)? 도면|예시적인 도면|한정되(는|지))/.test(hd)) add("boiler", "check", "상세설명 첫머리에 관용 문단이 보이지 않습니다.", lineAt(D[0])); if (!/(한정하기 위한 것이 아니|기술 사상을 예시|다양한 수정|권리범위|보호 범위|변형이 가능|한정되는 것은 아니)/.test(tl)) add("boiler", "check", "상세설명 끝에 관용 문단이 보이지 않습니다.", lineAt(D[D.length - 1])); }

  /* 정리 */
  const rank = { fix: 0, check: 1, info: 2 }, g = Object.keys(GROUPS), r = Object.keys(RULES); finds.forEach((f, k) => { f.id = k; f.group = RULES[f.rule][0]; });
  finds.sort((a, b) => rank[a.level] - rank[b.level] || g.indexOf(a.group) - g.indexOf(b.group) || r.indexOf(a.rule) - r.indexOf(b.rule) || (a.at[0] ? a.at[0].i : 0) - (b.at[0] ? b.at[0].i : 0) || a.id - b.id); finds.forEach((f, k) => f.id = k);
  const c1 = C.get(1), n = l => finds.filter(f => f.level === l).length;
  return { finds, title, whole, partial: only, lines: L.map(l => ({ p: l.p, off: l.off, t: l.t, sec: l.sec, h: l.h || "", no: l.no })), claims: claims.map(c => ({ n: c.n, i: c.i, len: c.len, cites: c.cites, dep: c.dep, kind: c.kind, tail: c.tail || c.last, elems: c.elems || [], t: c.t })), signs: [...signs].map(([c, s]) => ({ c, name: s.name, n: s.used.length, at: s.used, def: s.at, calls: [...s.calls] })).concat([...unk].map(([c, u]) => ({ c, name: "", n: u.at.length, at: u.at, def: null, calls: [...u.w] }))), figs: { list: LN, sheet: FN, body: BN }, stat: { fix: n("fix"), check: n("check"), info: n("info"), claims: N, indep: one.length, len1: c1 ? c1.len : 0, signs: signs.size, figs: mx, eqs: eq.length } };
}

/** 문안이 아니라 하는 방법을 적은 것인지 */
const tip = s => /니다\.$/.test(s);
/** 지적 목록을 글로 */
const LV = { fix: "고칠 것", check: "확인", info: "참고" };
function report(r, name, skip) {
  const f = r.finds.filter(x => !(skip && skip.has(x.id))), where = a => { const l = r.lines[a.i], h = l.h === "claim" ? "" : l.sec; const c = r.claims.filter(c => c.i <= a.i).pop(); return l.sec === "청구" && c ? "청구항 " + c.n : HN[h] ? "【" + HN[h] + "】" : ""; };
  const out = ["명세서 점검 결과: " + (name || r.title || ""), "고칠 것 " + f.filter(x => x.level === "fix").length + "건, 확인 " + f.filter(x => x.level === "check").length + "건, 참고 " + f.filter(x => x.level === "info").length + "건"];
  for (const lv of ["fix", "check", "info"]) { const a = f.filter(x => x.level === lv); if (!a.length) continue; out.push("", "[" + LV[lv] + "]"); a.forEach((x, k) => { out.push((k + 1) + ". " + x.msg); const q = x.at.slice(0, 3).map(p => { const l = r.lines[p.i]; if (!l.t.trim()) return ""; const s = Math.max(0, p.s - 14), e = Math.min(l.t.length, Math.max(p.e, p.s + 1) + 14); return where(p) + " " + (s ? "…" : "") + l.t.slice(s, Math.min(e, s + 60)).trim() + (Math.min(e, s + 60) < l.t.length ? "…" : ""); }).filter(Boolean); q.forEach(z => out.push("   위치: " + z.trim())); if (x.at.length > 3) out.push("   그 밖에 " + (x.at.length - 3) + "곳"); if (x.sug) out.push("   " + (tip(x.sug) ? "방법: " : "고칠 문안: ") + x.sug); }); }
  return out.join("\n");
}

const SC = { check, report, tip, RULES, GROUPS, DEFAULTS, HN, LV, fit, wide };
if (typeof module !== "undefined" && module.exports) module.exports = SC; else root.SC = SC;
})(typeof window !== "undefined" ? window : globalThis);
