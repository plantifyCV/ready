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
const box = $("sections"), chips = $("chips"), q = $("q"), empty = $("empty");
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
  const v = q.value.trim().toLowerCase(); let shown = 0;
  box.querySelectorAll(".sec[data-sec]").forEach(sec => {
    let n = 0;
    sec.querySelectorAll(".card").forEach(c => {
      const ok = (!tag || c.dataset.g === tag) && (!v || c.textContent.toLowerCase().includes(v));
      c.classList.toggle("hide", !ok); if (ok) n++;
    });
    sec.classList.toggle("hide", !n); shown += n;
  });
  empty.style.display = shown ? "none" : "block";
  ["sandbags", "roads"].forEach(id => { const p = $(id); p.classList.toggle("hide", !!v && !p.textContent.toLowerCase().includes(v)); });
}
q.addEventListener("input", filter);
chips.addEventListener("click", e => {
  const b = e.target.closest(".chip"); if (!b) return;
  tag = b.dataset.t; chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", c === b)); filter();
});

/* ---------- Prep checklist (ticks saved in this browser) ---------- */
const ck = $("chks");
function renderChecklist(items) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem("en-checks") || "{}"); } catch (e) {}
  ck.innerHTML = items.map((c, i) => `<label class="chk"><input type="checkbox" id="c${i}"${saved["c" + i] ? " checked" : ""}><span>${esc(c)}</span></label>`).join("");
  prog();
}
function prog() {
  const all = ck.querySelectorAll("input"), d = [...all].filter(x => x.checked).length;
  $("pbar").style.width = (all.length ? d / all.length * 100 : 0) + "%";
  $("pcount").textContent = `${d} of ${all.length} done`;
  const o = {}; all.forEach(x => { if (x.checked) o[x.id] = 1; });
  try { localStorage.setItem("en-checks", JSON.stringify(o)); } catch (e) {}
}
ck.addEventListener("change", prog);
$("reset").addEventListener("click", () => { ck.querySelectorAll("input").forEach(x => x.checked = false); prog(); });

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
