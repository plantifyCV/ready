/* Ready for El Niño: map of charging centers, shelters, sandbags and live conditions.
   Places live in data/places.json. Uses Leaflet 1.9.4 from cdnjs.
   Note: Leaflet's global is `L`, so nothing here may be named L. */
(() => {
/* Optional: paste a Mapbox PUBLIC token (starts with pk.) to use Mapbox's outdoors basemap.
   Leave empty to use the free OpenStreetMap basemap. Restrict the token to your GitHub Pages address. */
const MAPBOX_TOKEN = "";

const COL = {c: "#2a8a64", s: "#3d4fb8", b: "#e0a100"};
const LY = [
  {k: "c", n: "Charging centers", col: COL.c, on: 1},
  {k: "s", n: "Shelters", col: COL.s, on: 1},
  {k: "b", n: "Sandbags", col: COL.b, on: 0},
  {k: "radar", n: "Live radar", col: "#4aa3df", on: 1},
  {k: "alerts", n: "Weather alerts", col: "#c3342a", on: 1},
  {k: "flood", n: "Flood zones", col: "#5b7fd6", on: 0}
];
const st = {}; LY.forEach(l => st[l.k] = !!l.on);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const $ = id => document.getElementById(id);
const lay = $("layers"), plist = $("plist"), msg = $("mapmsg"), alertsEl = $("alerts");

let P = [];   // places, from data/places.json
const kinds = p => [p.charging && "Charging", p.shelter && "Shelter", p.sandbags && "Sandbags"].filter(Boolean).join(" · ");
const colOf = p => p.charging ? COL.c : p.shelter ? COL.s : COL.b;
const vis = p => (p.charging && st.c) || (p.shelter && st.s) || (p.sandbags && st.b);
const hasPin = p => typeof p.lat === "number" && typeof p.lng === "number";

lay.innerHTML = LY.map(l => `<button class="lyr" data-k="${l.k}" aria-pressed="${!!l.on}"><i style="background:${l.col}"></i>${l.n}</button>`).join("");
const popHTML = p => `<b>${esc(p.name)}</b><br>${esc(p.address)}<br><span style="color:#44597f">${kinds(p)}${p.note ? " · " + esc(p.note) : ""}</span><br><a href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.address)}" target="_blank" rel="noopener">Directions</a>`;
function drawList() {
  plist.innerHTML = P.map((p, i) => vis(p) ? `<button class="pl-i" data-i="${i}"><i style="background:${colOf(p)}"></i><div><b>${esc(p.name)}</b><span>${esc(p.address.replace(/, CA \d+$/, ""))} · ${kinds(p)}${hasPin(p) ? "" : " · Find in maps"}</span></div></button>` : "").join("");
}

let map = null, marks = [], radar, flood, alertLayer;
plist.addEventListener("click", e => {
  const b = e.target.closest(".pl-i"); if (!b) return; const p = P[+b.dataset.i];
  if (!map || !hasPin(p)) { window.open("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.address), "_blank"); return; }
  map.flyTo([p.lat, p.lng], 15); marks[+b.dataset.i].openPopup();
});
lay.addEventListener("click", e => {
  const b = e.target.closest(".lyr"); if (!b) return; const k = b.dataset.k;
  st[k] = !st[k]; b.setAttribute("aria-pressed", st[k]); drawList(); apply();
});
function apply() {
  alertsEl.style.display = st.alerts ? "" : "none"; if (!map) return;
  P.forEach((p, i) => { const m = marks[i]; if (!m) return; vis(p) ? m.addTo(map) : m.remove(); });
  [[radar, "radar"], [flood, "flood"], [alertLayer, "alerts"]].forEach(([l, k]) => { if (!l) return; st[k] ? l.addTo(map) : l.remove(); });
}

/* Alerts from the National Weather Service, for points across the Eden Area */
async function loadAlerts() {
  const pts = ["37.67,-122.09", "37.70,-122.07", "37.75,-122.00"], seen = new Map();
  try { for (const pt of pts) { const r = await fetch("https://api.weather.gov/alerts/active?point=" + pt, {headers: {Accept: "application/geo+json"}}); if (!r.ok) continue; const j = await r.json(); (j.features || []).forEach(f => seen.set(f.id, f)); } }
  catch (e) { alertsEl.innerHTML = `<div class="al ok">Live weather alerts show on the published site. For now, check <a href="https://www.weather.gov/mtr/" target="_blank" rel="noopener">weather.gov/mtr</a>.</div>`; return; }
  const list = [...seen.values()];
  alertsEl.innerHTML = list.length ? list.map(f => { const p = f.properties; const end = p.ends || p.expires; return `<div class="al"><b>${esc(p.event)}</b>${esc(p.headline || "")}${end ? `<br><small>Until ${esc(new Date(end).toLocaleString([], {weekday: "short", hour: "numeric", minute: "2-digit"}))}</small>` : ""}</div>`; }).join("")
    : `<div class="al ok">No active weather alerts for the Eden Area right now. Checked ${new Date().toLocaleTimeString([], {hour: "numeric", minute: "2-digit"})}.</div>`;
  if (!alertLayer) return; alertLayer.clearLayers(); let zf = 0;
  for (const f of list) {
    if (f.geometry) { alertLayer.addData(f); continue; }
    for (const z of (f.properties.affectedZones || [])) { if (zf >= 8) break; zf++; try { const r = await fetch(z); if (r.ok) { const g = await r.json(); if (g.geometry) alertLayer.addData({type: "Feature", geometry: g.geometry, properties: {event: f.properties.event}}); } } catch (e) {} }
  }
}

function initMap() {
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; document.head.appendChild(css);
  const js = document.createElement("script"); js.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
  js.onerror = () => { msg.textContent = "The map couldn't load. The list beside it still works."; loadAlerts(); };
  js.onload = () => {
    msg.remove();
    const touch = matchMedia("(pointer:coarse)").matches;
    map = L.map("map", {scrollWheelZoom: false, dragging: !touch, tap: false}).setView([37.675, -122.085], 12);
    const base = MAPBOX_TOKEN.startsWith("pk.")
      ? L.tileLayer("https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/tiles/{z}/{x}/{y}?access_token=" + MAPBOX_TOKEN, {tileSize: 512, zoomOffset: -1, maxZoom: 19, attribution: '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'})
      : L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'});
    base.addTo(map);
    flood = L.tileLayer.wms("https://hazards.fema.gov/arcgis/services/public/NFHL/MapServer/WMSServer", {layers: "28", format: "image/png", transparent: true, minZoom: 12, opacity: .5, attribution: "FEMA"});
    radar = L.tileLayer("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png", {opacity: .6, attribution: "NEXRAD via IEM"});
    alertLayer = L.geoJSON(null, {style: {color: "#c3342a", weight: 2, fillOpacity: .12}, onEachFeature: (f, l) => l.bindPopup(esc(f.properties.event || "Weather alert"))});
    marks = P.map(p => hasPin(p) ? L.circleMarker([p.lat, p.lng], {radius: 8, color: "#fff", weight: 2, fillColor: colOf(p), fillOpacity: 1}).bindPopup(popHTML(p)) : null);
    apply(); loadAlerts();
    setInterval(() => radar.setUrl("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png?t=" + Date.now()), 5 * 60 * 1000);
    setInterval(loadAlerts, 10 * 60 * 1000);
    map.on("click focus", () => { map.scrollWheelZoom.enable(); map.dragging.enable(); });
    map.getContainer().addEventListener("mouseleave", () => map.scrollWheelZoom.disable());
    if (touch) { const h = L.control({position: "bottomleft"}); h.onAdd = () => { const d = L.DomUtil.create("div", "maphint"); d.textContent = "Tap the map to move it"; return d; }; h.addTo(map); map.once("click", () => h.remove()); }
  };
  document.body.appendChild(js);
}

fetch("data/places.json", {cache: "no-cache"}).then(r => r.json()).then(d => { P = d.places; drawList(); initMap(); })
  .catch(err => { console.error(err); msg.textContent = "The map couldn't load. Try refreshing the page."; });
})();
