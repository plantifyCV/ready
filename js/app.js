/* Ready for El Niño: page behavior.
   Content lives in data/links.json and data/checklist.json; edit those, not this file. */
(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const getJSON = url => fetch(url, {cache: "no-cache"}).then(r => { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); });
const inFrame = self !== top;

/* ---------- Workshop recap folds open; links to #workshop open it first ---------- */
const wsBox = $("wsBox");
document.addEventListener("click", e => { if (e.target.closest('a[href="#workshop"]') && wsBox) wsBox.open = true; }, true);
if (location.hash === "#workshop" && wsBox) wsBox.open = true;

/* ---------- Embedding in Weebly: report height and scroll targets to the parent page ---------- */
function scrollToY(y) { inFrame ? parent.postMessage({elnino: "scroll", y}, "*") : scrollTo({top: y, behavior: "smooth"}); }
if (inFrame) {
  document.documentElement.classList.add("framed");
  const send = () => parent.postMessage({elnino: "height", h: document.documentElement.scrollHeight}, "*");
  new ResizeObserver(send).observe(document.body);
  addEventListener("load", send);
  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const t = document.querySelector(a.getAttribute("href")); if (!t) return;
    e.preventDefault(); scrollToY(t.getBoundingClientRect().top + scrollY);
  });
}

/* ---------- Hero video: pause button, reduced motion, data saver ---------- */
const hero = document.querySelector(".hero"), vid = document.querySelector(".hero-video"), vt = $("vidToggle");
if (vid) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.connection?.saveData;
  const setBtn = paused => { vt.textContent = paused ? "Play" : "Pause"; vt.setAttribute("aria-pressed", paused); vt.setAttribute("aria-label", (paused ? "Play" : "Pause") + " background video"); };
  if (still) { vid.removeAttribute("autoplay"); vid.pause(); setBtn(true); }
  vid.addEventListener("play", () => setBtn(false));
  vid.addEventListener("pause", () => setBtn(true));
  vt.addEventListener("click", () => vid.paused ? vid.play() : vid.pause());
  const last = [...vid.querySelectorAll("source")].pop();
  last?.addEventListener("error", () => { hero.classList.add("novideo"); vid.remove(); });
}

/* ---------- Storm mode ---------- */
const stBtn = $("storm");
function storm(on) {
  document.body.classList.toggle("storm", on);
  stBtn.setAttribute("aria-pressed", on);
  stBtn.textContent = on ? "Exit storm mode" : "Storm mode";
  try { localStorage.setItem("en-storm", on ? "1" : ""); } catch (e) {}
}
stBtn.addEventListener("click", () => { storm(!document.body.classList.contains("storm")); scrollToY(document.querySelector(".bar").offsetTop); });
try { if (localStorage.getItem("en-storm")) storm(true); } catch (e) {}

/* ---------- Link sections, search and topic chips ---------- */
const box = $("sections"), chips = $("chips");
let tag = "";
function renderLinks(data) {
  const T = data.tags;
  box.innerHTML = data.sections.map((s, i) => `
   <section class="sec${s.links.some(x => x.urgent) ? "" : " calm"}" id="${esc(s.id)}" data-sec="${esc(s.id)}">
    <div class="sec-head"><span class="num" aria-hidden="true">${i + 1}</span><div><h2>${esc(s.title)}</h2><p>${esc(s.about)}</p></div></div>
    <div class="grid">${s.links.map(x => `
     <a class="card${x.urgent ? " urgent" : ""}" href="${esc(x.url)}" target="_blank" rel="noopener" data-g="${esc(x.tag)}">
      <span class="tag">${esc(T[x.tag] || x.tag)}</span><h3>${esc(x.name)}</h3><p>${esc(x.about)}</p>
      <small>${esc(new URL(x.url).hostname.replace(/^www\./, ""))}</small></a>`).join("")}
    </div></section>`).join("");
  chips.innerHTML = `<button class="chip" aria-pressed="true" data-t="">All</button>` +
    Object.entries(T).map(([k, v]) => `<button class="chip" aria-pressed="false" data-t="${esc(k)}">${esc(v)}</button>`).join("");
  // Sandbags, roads and the map sit right after Emergency safety
  $("emergency")?.after($("local"));
}
function filter() {
  let shown = 0;
  box.querySelectorAll(".sec[data-sec]").forEach(sec => {
    let n = 0;
    sec.querySelectorAll(".card").forEach(c => {
      const ok = !tag || c.dataset.g === tag;
      c.classList.toggle("hide", !ok); if (ok) n++;
    });
    sec.classList.toggle("hide", !n); shown += n;
  });
  // The hand-written sandbag and road boxes follow the topics they belong to
  $("sandbags")?.classList.toggle("hide", !!tag && !["home", "help"].includes(tag));
  $("roads")?.classList.toggle("hide", !!tag && tag !== "roads");
  const loc = $("local"); if (loc) loc.classList.toggle("hide", !!tag && ["sandbags", "roads"].every(id => $(id)?.classList.contains("hide")));
  // Say what's filtered, right above the links (they sit below the map, out of sight of the top bar)
  const note = $("filterNote"), chip = chips.querySelector(`.chip[data-t="${tag}"]`);
  if (!tag) { note.hidden = true; return; }
  const what = chip ? `<b>${esc(chip.textContent.trim())}</b>` : "";
  note.innerHTML = `<span>Showing ${shown} ${shown === 1 ? "link" : "links"} for ${what}.</span><button type="button" id="filterAll">Show all</button>`;
  note.hidden = false;
  $("filterAll").onclick = () => { tag = ""; chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", c.dataset.t === "")); filter(); };
}
/* Jump down to the filtered links, below the sticky bar */
function toResults() {
  const el = $("filterNote").hidden ? box : $("filterNote"), bar = document.querySelector(".bar");
  scrollToY(el.getBoundingClientRect().top + scrollY - (inFrame ? 0 : (bar ? bar.offsetHeight : 0) + 12));
}
chips.addEventListener("click", e => {
  const b = e.target.closest(".chip"); if (!b) return;
  tag = b.dataset.t; chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", c === b)); filter();
  if (tag) toResults();
});

/* ---------- Prep checklist (ticks saved in this browser, by item id) ---------- */
const ck = $("chks");
// Ticks saved before Dec 2026 were stored by position ("c0", "c1"…); this maps the old positions to ids.
const OLD_CHECK_IDS = ["ac-alert", null, "sandbags", "gutters", "charge", "go-bag", "contacts", "photos", "flood-risk", null, null, null, "radio"];
function loadChecks() {
  try {
    const now = localStorage.getItem("en-checks2"); if (now) return JSON.parse(now);
    const old = JSON.parse(localStorage.getItem("en-checks") || "{}"), o = {};
    Object.keys(old).forEach(k => { const id = OLD_CHECK_IDS[+k.slice(1)]; if (id) o[id] = 1; });
    return o;
  } catch (e) { return {}; }
}
function renderChecklist(items) {
  const saved = loadChecks();
  ck.innerHTML = items.map((c, i) => { const id = typeof c === "string" ? "item" + i : c.id, text = typeof c === "string" ? c : c.text;
    return `<label class="chk"><input type="checkbox" id="chk-${esc(id)}" data-id="${esc(id)}"${saved[id] ? " checked" : ""}><span>${esc(text)}</span></label>`; }).join("");
  prog();
}
function prog() {
  const all = ck.querySelectorAll("input"), d = [...all].filter(x => x.checked).length;
  $("pbar").style.width = (all.length ? d / all.length * 100 : 0) + "%";
  $("pcount").textContent = `${d} of ${all.length} done`;
  const o = {}; all.forEach(x => { if (x.checked) o[x.dataset.id] = 1; });
  try { localStorage.setItem("en-checks2", JSON.stringify(o)); } catch (e) {}
}
ck.addEventListener("change", prog);
$("reset").addEventListener("click", () => { ck.querySelectorAll("input").forEach(x => x.checked = false); prog(); });

/* ---------- Dated content (data/status.json) ----------
   Status boxes show from "from" through "until", then hide. After season.until the hero
   switches to the evergreen wording; after workshop_until the workshop recap hides.
   Add ?today=YYYY-MM-DD to the address to preview another date. */
const todayParam = new URLSearchParams(location.search).get("today");
const TODAY = /^\d{4}-\d{2}-\d{2}$/.test(todayParam || "") ? todayParam : (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
const onOrBefore = day => !day || TODAY <= day;   // YYYY-MM-DD strings compare in date order
const onOrAfter = day => !day || TODAY >= day;
function applyDated(d) {
  // Hero wording
  const inSeason = onOrBefore(d.season?.until), words = inSeason ? d.season?.during : d.season?.after;
  if (words) {
    const t = document.querySelector("#heroTitle .ht-main"), l = $("heroLede");
    if (t && words.title) t.textContent = words.title.replace(/ (\S+)$/, "\u00a0$1");
    if (l && words.lede) l.textContent = words.lede;
    if (words.pageTitle) document.title = words.pageTitle;
  }
  // Workshop recap
  if (!onOrBefore(d.workshop_until)) {
    $("workshop")?.remove();
    const c2 = $("heroCta2"); if (c2) { c2.textContent = "Find help near you"; c2.setAttribute("href", "#charging"); }
  }
  // Status strip
  const items = (d.status?.items || []).filter(x => onOrAfter(x.from) && onOrBefore(x.until));
  const sec = $("status"), grid = $("statusGrid");
  if (!sec || !grid) return;
  if (!items.length) { sec.hidden = true; return; }
  grid.innerHTML = items.map(x => `<div><b>${esc(x.big)}</b><span>${esc(x.text)}</span></div>`).join("") + (d.status.asof ? `<p class="asof">${esc(d.status.asof)}</p>` : "");
  sec.hidden = false;
}
getJSON("data/status.json").then(applyDated).catch(err => console.error(err));

/* ---------- Load data ---------- */
getJSON("data/links.json").then(renderLinks).then(filter).catch(err => {
  console.error(err);
  box.innerHTML = `<p class="loading">The resource list couldn't load. Try refreshing the page. If you're opening this file directly from your computer, run a small local web server instead.</p>`;
});
getJSON("data/checklist.json").then(d => renderChecklist(d.items)).catch(err => console.error(err));
getJSON("data/partners.json").then(d => {
  $("logos").innerHTML = d.partners.map(p => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener"${p.dark ? ' class="dark"' : ""}>
    <img src="${esc(p.logo)}" alt="" loading="lazy"><span>${esc(p.name)}</span></a></li>`).join("");
}).catch(err => { console.error(err); $("partners").classList.add("hide"); });
})();
