// Room viewer: rooms -> layouts -> 3D (built from the plan's layout file) or the floor plan editor.
(async function () {
  const RENO = window.RENO, THREE = window.THREE, MAT = RENO.MATERIALS, FIN = RENO.FINISHES;
  const $ = (id) => document.getElementById(id);
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { localStorage.setItem(k, v); } };
  const jget = (k, d) => { try { return JSON.parse(store.get(k)) ?? d; } catch (e) { return d; } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const PAINTS = [["#f7f5f2", "Warm white"], ["#ffffff", "White"], ["#efe6dc", "Sand"], ["#f1dedb", "Blush"], ["#dde6dc", "Sage"], ["#dceaec", "Pale aqua"], ["#e3e1dd", "Light grey"], ["#5d6b6e", "Slate"]];
  const DEFAULTS = { mode: "3d", finish: "pink", style: "wainscot", wh: "4", border: "1", paint: "f7f5f2" };

  // ---------- data ----------
  const ROOMSJ = await (await fetch("rooms/rooms.json", { cache: "no-cache" })).json(), ROOMS = ROOMSJ.rooms;
  try {                                                              // public materials added from photos
    const pub = await (await fetch("materials/materials.json", { cache: "no-cache" })).json();
    for (const m of pub.materials || []) MAT[m.id] = { ...m, public: true };
    for (const f of pub.finishes || []) FIN[f.id] = { ...f, public: true };
  } catch (e) { /* none yet */ }
  const myMats = jget("reno-materials", []);
  const myFins = jget("reno-finishes", []);
  for (const m of myMats) MAT[m.id] = { ...m, mine: true };
  for (const f of myFins) FIN[f.id] = { ...f, mine: true };

  // ---------- state (kept in the page address so links reopen the same view) ----------
  const readHash = () => Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  let S = { ...DEFAULTS, ...jget("reno-state", {}), ...readHash() };
  if (!ROOMS.find((r) => r.id === S.room)) S.room = ROOMS[0].id;
  function writeHash() {
    const keep = { ...S }; if (keep.finish !== "custom") { delete keep.wall; delete keep.floor; delete keep.shower; delete keep.swall; }
    for (const k in keep) if (keep[k] === undefined || keep[k] === "") delete keep[k];
    history.replaceState(null, "", "#" + new URLSearchParams(keep).toString());
    const { clean, ...persist } = keep; try { store.set("reno-state", JSON.stringify(persist)); } catch (e) {}
  }
  const room = () => ROOMS.find((r) => r.id === S.room) || ROOMS[0];
  const layout = () => { const r = room(); return r.layouts.find((l) => l.id === S.layout) || r.layouts[0]; };
  function slots() {
    if (S.finish !== "custom" && FIN[S.finish]) { const f = FIN[S.finish]; return { wall: f.wall, floor: f.floor, shower: f.shower, swall: f.swall || "" }; }
    return { wall: S.wall || "pink", floor: S.floor || "terrazzo", shower: S.shower || "terrazzo", swall: S.swall || "" };
  }
  const style = () => ({ mode: S.style, height: +S.wh, border: S.border !== "0" });
  if (S.clean) document.body.classList.add("clean");

  // ---------- renderer and camera ----------
  const canvas = $("c");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#e9e6e2");
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  let dirty = true; const redraw = () => { dirty = true; };
  const target = new THREE.Vector3(3, 3.5, 4); const sph = { r: 15, th: 0.6, ph: 1.05 };
  // fp = "look around" views: the camera stays put and dragging turns your head; otherwise dragging orbits round the target
  let fp = null;
  function placeCam() {
    const o = [Math.sin(sph.ph) * Math.sin(sph.th), Math.cos(sph.ph), Math.sin(sph.ph) * Math.cos(sph.th)];
    if (fp) { camera.position.set(...fp); target.set(fp[0] - o[0], fp[1] - o[1], fp[2] - o[2]); }
    else camera.position.set(target.x + sph.r * o[0], target.y + sph.r * o[1], target.z + sph.r * o[2]);
    camera.lookAt(target); redraw();
  }
  function setView(v) { fp = v.fp ? [...v.pos] : null; camera.fov = (v.fov || 55) * 1.06; camera.updateProjectionMatrix(); target.set(...v.look); const d = new THREE.Vector3(...v.pos).sub(target); sph.r = d.length(); sph.ph = Math.acos(d.y / sph.r); sph.th = Math.atan2(d.x, d.z); placeCam(); }
  let drag = null, pinch = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (!drag) return; const k = fp ? -0.5 : 1; sph.th -= k * (e.clientX - drag.x) * 0.006; sph.ph = Math.min(3.0, Math.max(0.15, sph.ph - k * (e.clientY - drag.y) * 0.006)); drag = { x: e.clientX, y: e.clientY }; placeCam(); if (S.view) { S.view = ""; markViews(); writeHash(); } });
  canvas.addEventListener("pointerup", () => (drag = null));
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (fp) { camera.fov = Math.min(95, Math.max(25, camera.fov * (1 + e.deltaY * 0.001))); camera.updateProjectionMatrix(); return redraw(); } sph.r = Math.min(40, Math.max(1.5, sph.r * (1 + e.deltaY * 0.001))); placeCam(); }, { passive: false });
  canvas.addEventListener("touchmove", (e) => { if (e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) { if (fp) { camera.fov = Math.min(95, Math.max(25, camera.fov * pinch / d)); camera.updateProjectionMatrix(); redraw(); } else { sph.r = Math.min(40, Math.max(1.5, sph.r * pinch / d)); placeCam(); } } pinch = d; drag = null; } }, { passive: true });
  canvas.addEventListener("touchend", () => (pinch = null));
  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.setViewOffset(w, h, 0, -Math.round(h * 0.09), w, h); camera.updateProjectionMatrix(); redraw(); }
  new ResizeObserver(resize).observe(canvas);
  (function loop() { if (dirty && S.mode !== "plan") { renderer.render(scene, camera); dirty = false; } requestAnimationFrame(loop); })();

  // ---------- which plan feeds the 3D: published file, my edits on this device, or an opened file ----------
  const published = {};
  // Room sizes are shared by every layout of a room: the plan editor keeps them in "reno-dims-<room>".
  const DIMS = [["room","W"],["room","L"],["room","H"],["room","openings"],["door","wall"],["door","w"],["door","x"],["door","height"],["win","wall"],["win","x"],["win","w"],["win","sill"],["win","top"],["win","fanTop"]];
  const dimKey = () => `reno-dims-${room().id}${room().dimsVersion ? "-" + room().dimsVersion : ""}`;
  async function planData(ly) {
    if (ly.data) return { data: ly.data, src: "file" };
    if (!published[ly.plan]) published[ly.plan] = await (await fetch(ly.plan, { cache: "no-cache" })).json();
    const pub = published[ly.plan];
    const local = jget(ly.planKey || "", null), dims = jget(dimKey(), null);
    const mine = JSON.parse(JSON.stringify(local && local.room ? local : pub));
    // plan edits saved before a field existed (e.g. window sill/top) take it from the published plan
    for (const [o, k] of DIMS) if (mine[o] && pub[o] && mine[o][k] == null && pub[o][k] != null) mine[o][k] = pub[o][k];
    if (dims) for (const [o, k] of DIMS) if (dims[o] && dims[o][k] != null) { mine[o] = mine[o] || {}; mine[o][k] = dims[o][k]; }
    const differs = JSON.stringify(mine) !== JSON.stringify(pub);
    if (differs && S.src !== "pub") return { data: mine, src: "local", other: true };
    return { data: pub, src: "pub", other: differs };
  }
  function showSource(info) {
    const b = $("srcBadge");
    if (info.src === "file") { b.innerHTML = "Showing an opened layout file (not saved to the site)"; b.classList.remove("hidden"); return; }
    if (!info.other) { b.classList.add("hidden"); return; }
    b.innerHTML = info.src === "local" ? 'Showing your plan edits on this device <button data-src="pub">Show published</button>' : 'Showing the published plan <button data-src="local">Show my edits</button>';
    b.classList.remove("hidden");
    b.querySelector("button").onclick = (e) => { S.src = e.target.dataset.src; writeHash(); load(); };
  }

  // ---------- build and finish ----------
  let model = null, views = {}, loadSeq = 0, sinkGroup = null;
  async function load(keepCam) {
    const seq = ++loadSeq, ly = layout();
    const info = await planData(ly); if (seq !== loadSeq) return;
    sinkGroup = (info.data.options || {}).sink || null;
    if (model) { scene.remove(model.group); model.dispose(); }
    model = RENO.buildModel(info.data, { fullWalls: info.src === "file" ? [] : ly.fullWalls, addons: addonSel(), fix: fixSel() }); scene.add(model.group);
    renderAddons(info.data); renderFixtures(info.data);
    model.buildWalls(style());
    showSource(info);
    views = { ...model.views }; for (const [k, v] of Object.entries(ly.views || {})) { if (v) views[k] = v; else delete views[k]; }
    renderViews(); renderToggles();
    if (!S.finish || (S.finish !== "custom" && !FIN[S.finish])) S.finish = ly.finish || "pink";
    await applyFinish();
    if (!keepCam) setView(views[S.view] || views.dollhouse); else redraw(); markViews();
    $("note3d").textContent = (model.unknown.length ? `Shown as plain boxes (no 3D shape yet): ${[...new Set(model.unknown)].join(", ")}. ` : "") + "Drag to orbit, scroll or pinch to zoom. Sizes are estimated from photos.";
  }
  // Fixtures (WC, basin, metal, counter, cabinets, mirror, window): state keys f_<option> = choice id
  // The layout "sink" add-on (counter / cabinet / pedestal) is driven by the Basin fixture instead (Nidhi): on a counter -> counter, else the stand-alone basin.

  function fixSel() { const o = {}; for (const k in S) if (k.startsWith("f_")) o[k.slice(2)] = S[k]; if (!o.basin && sinkGroup && sinkGroup.sel !== "pedestal") o.basin = "counter"; return o; }
  function renderFixtures(data) {
    const types = new Set((data.items || []).filter((it) => it && RENO.addonOn(it, addonSel(), data)).map((it) => it.t)), sel = fixSel();
    if (sinkGroup) types.add("basin");
    if (types.has("basin") && RENO.fixPick(sel, "basin") === "counter") types.add("basincounter");   // counter options apply to a basin on a counter too
    const rows = Object.entries(RENO.FIXTURES).filter(([, f]) => !f.only || [].concat(f.only).some((t) => types.has(t)));
    $("fixBox").classList.toggle("hidden", !rows.length || !!room().planOnly);
    $("fixtures").innerHTML = rows.map(([k, f]) => `<div class="row">${esc(f.name)} <select data-fx="${esc(k)}">` +
      Object.entries(f.choices).map(([c, label]) => `<option value="${esc(c)}"${c === RENO.fixPick(sel, k) ? " selected" : ""}>${esc(label)}</option>`).join("") + "</select></div>").join("");
    $("fixtures").querySelectorAll("[data-fx]").forEach((el) => (el.onchange = () => { S["f_" + el.dataset.fx] = el.value; writeHash(); load(true); }));
  }
  // Add-ons (items tagged opt in the layout): state keys a_<group> = choice id, or "0"/"1" for on/off ones
  function addonSel() { const o = {}; for (const k in S) if (k.startsWith("a_")) o[k.slice(2)] = S[k]; if (sinkGroup) o.sink = fixSel().basin === "counter" ? "counter" : "pedestal"; return o; }
  function addonParam() { return Object.entries(addonSel()).map(([k, v]) => `${k}:${v}`).join(","); }
  function renderAddons(data) {
    const all = RENO.addonGroups(data).filter((g) => g.id !== "sink"), groups = all.filter((g) => g.tab !== "lights"), sel = addonSel();
    renderLightOpts(all.filter((g) => g.tab === "lights"), all, sel);
    $("addonBox").classList.toggle("hidden", !groups.length); $("noOpts").classList.toggle("hidden", !!groups.length);
    $("addons").innerHTML = groups.map((g) => {
      const pick = RENO.addonPick(g, sel, groups);
      return `<label class="row">${esc(g.label)} <select data-ag="${esc(g.id)}">` +
        g.choices.map((c) => { const ok = RENO.addonOk(g, c.id, sel, groups); return `<option value="${esc(c.id)}"${c.id === pick ? " selected" : ""}${ok ? "" : " disabled"}>${esc(c.label)}</option>`; }).join("") + "</select></label>";
    }).join("");
    $("addons").querySelectorAll("[data-ag]").forEach((el) => (el.onchange = () => { S["a_" + el.dataset.ag] = el.value; writeHash(); frameFor = ""; load(); }));
  }
  async function applyFinish() {
    if (!model) return;
    const sl = slots();
    await Promise.all([sl.wall, sl.floor, sl.shower, sl.swall].filter(Boolean).map((id) => RENO.prepareMaterial(id).catch(() => {})));
    for (const t of model.tiled) {
      const id = t.role === "wall" ? sl.wall : t.role === "swall" ? sl.swall || sl.wall : t.role === "floor" ? sl.floor : sl.shower;
      if (t.mesh.material !== model.materials.white) { const m = t.mesh.material; if (m.map) m.map.dispose(); if (m.bumpMap) m.bumpMap.dispose(); m.dispose(); }
      t.mesh.material = RENO.surfaceMaterial(id, t.w, t.h, t.ox, t.oy);
    }
    const wm = MAT[sl.wall] || {};
    model.materials.trim.color.set(wm.trim || wm.grout || "#e6e1da");
    model.materials.paint.color.set("#" + S.paint); paintCeiling();
    markFinish(); redraw();
  }
  async function restyle() { if (!model) return; model.buildWalls(style()); await applyFinish(); markStyle(); writeHash(); }

  // ---------- UI ----------
  function renderRooms() {
    $("rooms").innerHTML = ROOMS.map((r) => `<button data-room="${esc(r.id)}" class="${r.id === room().id ? "on" : ""}">${esc(r.name)}</button>`).join("");
    $("rooms").querySelectorAll("button").forEach((b) => (b.onclick = () => { S.room = b.dataset.room; S.layout = room().layouts[0].id; S.view = ""; S.src = ""; S.finish = ""; renderRooms(); go(); }));
  }
  function renderLayouts() {
    const r = room();
    $("layouts").innerHTML = r.layouts.map((l) => `<button class="lay ${l.id === layout().id ? "on" : ""}" data-l="${esc(l.id)}"><b>${esc(l.name)}</b><small>${esc(l.summary || "")}</small></button>`).join("");
    $("layouts").querySelectorAll("button").forEach((b) => (b.onclick = () => { S.layout = b.dataset.l; S.view = ""; S.src = ""; go(); }));
  }
  function renderViews() {
    $("views").innerHTML = Object.entries(views).map(([k, v]) => `<button data-v="${esc(k)}">${esc(v.label || k)}</button>`).join("");
    $("views").querySelectorAll("button").forEach((b) => (b.onclick = () => { S.view = b.dataset.v; setView(views[S.view]); markViews(); writeHash(); }));
  }
  const markViews = () => $("views").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === S.view));
  // Lighting tab: day/evening, the lights switch, and the layout's light options (two-way on/off ones become checkboxes)
  function renderLightOpts(groups, all, sel) {
    const has = groups.length > 0;
    $("lightsTab").classList.toggle("hidden", !has);
    if (!has && document.querySelector('#ptabs [data-tab="lights"].on')) RENO_tab("opt");
    $("lightRows").innerHTML = groups.map((g) => {
      const pick = RENO.addonPick(g, sel, all), ids = g.choices.map((c) => c.id).sort().join(",");
      if (ids === "no,yes") { const ok = RENO.addonOk(g, "yes", sel, all);
        return `<label class="lrow${ok ? "" : " off"}"><input type="checkbox" data-lg="${esc(g.id)}"${pick === "yes" ? " checked" : ""}${ok ? "" : " disabled"}><span>${esc(g.label)}${ok ? "" : "<small>Needs the recessed niche (Options, Shower storage)</small>"}</span></label>`; }
      return `<label class="row">${esc(g.label)} <select data-lg="${esc(g.id)}">` + g.choices.map((c) => `<option value="${esc(c.id)}"${c.id === pick ? " selected" : ""}${RENO.addonOk(g, c.id, sel, all) ? "" : " disabled"}>${esc(c.label)}</option>`).join("") + "</select></label>";
    }).join("") + (has ? '<p class="hint">The light above the mirror is always there. There are no ceiling lights.</p>' : "");
    $("lightRows").querySelectorAll("[data-lg]").forEach((el) => (el.onchange = () => { S["a_" + el.dataset.lg] = el.type === "checkbox" ? (el.checked ? "yes" : "no") : el.value; writeHash(); frameFor = ""; load(); }));
  }
  function markDay() { const d = model && model.toggles.day; document.querySelectorAll("#dayNight [data-day]").forEach((b) => b.classList.toggle("on", !!d && (b.dataset.day === "1") === d.visible)); }
  document.querySelectorAll("#dayNight [data-day]").forEach((b) => (b.onclick = () => {
    const d = model && model.toggles.day; if (!d) return; d.visible = b.dataset.day === "1"; S.day = b.dataset.day;
    if (model.toggles.lamps && !d.visible) { model.toggles.lamps.visible = true; S.lamps = "1"; }
    writeHash(); redraw(); renderToggles();
  }));
  function renderToggles() {
    const el = $("toggles"); el.innerHTML = ""; setTimeout(markDay);
    for (const [k, g] of Object.entries(model.toggles)) {
      const b = document.createElement("button"); const set = (on) => { g.visible = on; b.textContent = `${g.label}: ${on ? "on" : "off"}`; b.classList.toggle("on", on); redraw(); };
      set(S[k] === "1" || (S[k] == null && g.visible)); b.onclick = () => { S[k] = g.visible ? "0" : "1"; set(S[k] === "1"); writeHash(); markDay(); }; el.appendChild(b);
    }
  }
  function renderFinishes() {
    const shown = Object.entries(FIN).filter(([, f]) => f.mine || f.public);     // built-in presets are hidden (Nidhi); only saved finishes show
    $("finishes").classList.toggle("hidden", !shown.length);
    $("finishes").innerHTML = shown.map(([k, f]) => `<button data-f="${esc(k)}">${esc(f.name)}</button>`).join("");
    $("finishes").querySelectorAll("button").forEach((b) => (b.onclick = () => { S.finish = b.dataset.f; writeHash(); applyFinish(); }));
    const opts = (kinds) => Object.entries(MAT).filter(([, m]) => kinds.includes(m.kind)).map(([k, m]) => `<option value="${esc(k)}">${esc(m.name)}${m.mine ? " (mine)" : ""}</option>`).join("");
    $("selWall").innerHTML = opts(["wall", "any"]); $("selSwall").innerHTML = `<option value="">Same as walls</option>` + opts(["wall", "any"]); $("selFloor").innerHTML = $("selShower").innerHTML = opts(["floor", "any"]);
    $("shareMats").classList.toggle("hidden", !myMats.length && !myFins.length);
  }
  function markFinish() {
    $("finishes").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.f === S.finish));
    const sl = slots(); $("selWall").value = sl.wall; $("selFloor").value = sl.floor; $("selShower").value = sl.shower; $("selSwall").value = sl.swall;
  }
  for (const [id, key] of [["selWall", "wall"], ["selSwall", "swall"], ["selFloor", "floor"], ["selShower", "shower"]]) {
    $(id).onchange = () => { const sl = slots(); S.finish = "custom"; Object.assign(S, sl, { [key]: $(id).value });
      const hit = Object.entries(FIN).find(([, f]) => (f.mine || f.public) && f.wall === S.wall && f.floor === S.floor && f.shower === S.shower && (f.swall || "") === (S.swall || "")); if (hit) S.finish = hit[0];
      writeHash(); applyFinish(); };
  }
  $("shuffle").onclick = () => {                     // a random mix of tiles, to play with
    const pick = (id, skipBlank) => { const o = [...$(id).options].filter((x) => !skipBlank || x.value); return o[Math.floor(Math.random() * o.length)].value; };
    $("selWall").value = pick("selWall"); $("selFloor").value = pick("selFloor"); $("selShower").value = Math.random() < 0.5 ? $("selFloor").value : pick("selShower");
    $("selSwall").value = Math.random() < 0.6 ? "" : pick("selSwall", true);
    S.finish = "custom"; S.wall = $("selWall").value; S.swall = $("selSwall").value; S.floor = $("selFloor").value; S.shower = $("selShower").value;
    writeHash(); applyFinish();
  };
  // tile style
  $("selWh").innerHTML = [3, 3.5, 4, 4.5, 5, 6].map((h) => `<option value="${h}">${Math.floor(h)}'${h % 1 ? "6" : "0"}"</option>`).join("");
  document.querySelectorAll("[data-style]").forEach((b) => (b.onclick = () => { S.style = b.dataset.style; restyle(); }));
  $("selWh").onchange = () => { S.wh = $("selWh").value; restyle(); };
  $("chkBorder").onchange = () => { S.border = $("chkBorder").checked ? "1" : "0"; restyle(); };
  function markStyle() {
    document.querySelectorAll("[data-style]").forEach((b) => b.classList.toggle("on", b.dataset.style === S.style));
    $("wainscotOpts").classList.toggle("hidden", S.style !== "wainscot");
    $("selWh").value = S.wh; $("chkBorder").checked = S.border !== "0";
    $("paintHint").textContent = S.style === "ceiling" ? "Tiles cover the walls, so this colour only shows if you paint the ceiling too." : "Paint runs from the top of the tiles up to the ceiling.";
  }
  // wall colour
  for (const [c, name] of PAINTS) { const b = document.createElement("button"); b.className = "sw"; b.style.background = c; b.title = name; b.dataset.c = c.slice(1); b.onclick = () => setPaint(c.slice(1)); $("swatches").insertBefore(b, $("paint")); }
  $("paint").oninput = (e) => setPaint(e.target.value.slice(1));
  function setPaint(hex) { S.paint = hex.toLowerCase(); if (model) { model.materials.paint.color.set("#" + S.paint); redraw(); } markPaint(); writeHash(); }
  function paintCeiling() { if (model) { model.ceiling.material = S.ceil === "1" ? model.materials.paint : model.materials.ceil; redraw(); } }
  $("chkCeil").onchange = () => { S.ceil = $("chkCeil").checked ? "1" : "0"; paintCeiling(); writeHash(); };
  function markPaint() { $("chkCeil").checked = S.ceil === "1"; $("paint").value = "#" + S.paint; $("swatches").querySelectorAll(".sw").forEach((b) => b.classList.toggle("on", b.dataset.c === S.paint)); }

  // 3D / floor plan
  document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { S.mode = b.dataset.mode; showMode(); writeHash(); }));
  let frameFor = "";
  const thumb = (src) => `<a href="${esc(src)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(src.replace(/\.jpg$/, "-t.jpg"))}" alt=""></a>`;
  $("tileThumbs").innerHTML = (ROOMSJ.tileSamples || []).map((src) => thumb(src)).join("");
  function renderGallery() { $("gallery").innerHTML = `<h3>Site photos: ${esc(room().name)}</h3><div class="thumbs">${(room().photos || []).map(thumb).join("")}</div>`; }
  function showMode() {
    if (room().planOnly && !layout().data && S.mode !== "photos") S.mode = "plan";      // rooms with no 3D yet (e.g. kitchen) open straight on the plan
    if (S.mode === "photos" && !(room().photos || []).length) S.mode = "3d";
    const photos = S.mode === "photos";
    $("photosBtn").classList.toggle("hidden", !(room().photos || []).length);
    $("gallery").style.display = photos ? "block" : "none";
    if (photos) renderGallery();
    const ly = layout(), plan = S.mode === "plan" && !ly.data;
    if (S.mode === "plan" && ly.data) S.mode = "3d";
    document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === S.mode));
    document.querySelector('[data-mode="plan"]').disabled = !!ly.data;
    document.querySelector('[data-mode="3d"]').disabled = !!room().planOnly && !ly.data;
    $("planFrame").style.display = plan ? "block" : "none"; document.body.classList.toggle("planmode", plan);
    $("panel").style.display = plan || photos ? "none" : ""; $("note3d").style.display = plan || photos ? "none" : "";
    document.body.classList.toggle("planmode", plan || photos);
    $("srcBadge").style.visibility = plan ? "hidden" : "";
    if (plan) { const ap = addonParam(), src = (ly.editor ? ly.editor : `plan-editor.html?room=${encodeURIComponent(room().id)}&layout=${encodeURIComponent(ly.id)}&embed=1&v=20261216i`) + (ap ? (ly.editor ? "?" : "&") + "addons=" + encodeURIComponent(ap) : ""); if (frameFor !== src) { $("planFrame").src = src; frameFor = src; } }
    else if (planStale) { planStale = false; load(); }
    resize();
  }
  let planStale = false;
  window.addEventListener("storage", (e) => { if (e.key === layout().planKey || e.key === dimKey()) { S.src = ""; planStale = true; if (S.mode !== "plan") { planStale = false; load(); } } });

  // share
  $("saveImg").onclick = () => { renderer.render(scene, camera); const a = document.createElement("a"); a.download = `${room().id}-${layout().id}-${S.finish}.png`; a.href = canvas.toDataURL("image/png"); a.click(); };
  $("copyLink").onclick = async () => { try { await navigator.clipboard.writeText(location.href); $("shareHint").textContent = "Link copied. It opens this room, layout, finish and view."; } catch (e) { $("shareHint").textContent = location.href; } };
  $("openFile").onclick = () => $("fileIn").click();
  $("fileIn").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return; e.target.value = "";
    try {
      const data = JSON.parse(await f.text()); if (!data.room || !Array.isArray(data.items)) throw new Error("not a layout file");
      let pr = ROOMS.find((r) => r.id === "preview"); if (!pr) { pr = { id: "preview", name: "Opened file", layouts: [] }; ROOMS.push(pr); }
      const id = "f" + pr.layouts.length; pr.layouts.push({ id, name: f.name.replace(/\.json$/i, ""), summary: `${data.room.W}' x ${data.room.L}', not saved to the site`, data });
      S.room = "preview"; S.layout = id; S.mode = "3d"; S.view = ""; renderRooms(); go();
    } catch (err) { $("shareHint").textContent = "That file isn't a layout file from the plan editor."; }
  };
  $("shareMats").onclick = () => {
    const blob = new Blob([JSON.stringify({ materials: myMats, finishes: myFins }, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.download = "my-materials.json"; a.href = URL.createObjectURL(blob); a.click();
    $("shareHint").textContent = "Send this file in the project chat to put these materials on the site for everyone.";
  };
  $("saveFinish").onclick = () => {
    const sl = slots(); $("finName").value = `${(MAT[sl.wall] || {}).name} + ${(MAT[sl.floor] || {}).name}`; $("finRow").classList.remove("hidden"); $("finName").select();
  };
  $("finCancel").onclick = () => $("finRow").classList.add("hidden");
  $("finOk").onclick = () => {
    const name = $("finName").value.trim(); if (!name) return;
    const f = { id: "myf-" + Date.now().toString(36), name, ...slots() }; myFins.push(f); FIN[f.id] = { ...f, mine: true };
    try { store.set("reno-finishes", JSON.stringify(myFins)); } catch (e) {}
    S.finish = f.id; $("finRow").classList.add("hidden"); renderFinishes(); markFinish(); writeHash();
  };

  // ---------- add a material from a photo ----------
  const dlg = $("matDlg"); let mImage = null, mImgEl = null;
  $("addMat").onclick = () => { mImage = null; mImgEl = null; $("mImg").value = ""; $("mName").value = ""; drawPreview(); dlg.showModal(); };
  $("mCancel").onclick = () => dlg.close();
  function draftMat() {
    const patch = $("mPhoto").value === "patch", w = Math.max(0.5, +$("mW").value || 4), h = Math.max(0.5, +$("mH").value || 4);
    return { name: $("mName").value.trim() || "My material", kind: $("mKind").value, photo: patch ? "patch" : "tile", tileW: w, tileH: h, patchW: w, patchH: h, grout: $("mGrout").value, groutMm: +$("mGw").value, gloss: $("mGloss").value, image: mImage, trim: $("mGrout").value };
  }
  function drawPreview() {
    const c = $("matPrev"), g = c.getContext("2d"); g.fillStyle = "#eee"; g.fillRect(0, 0, c.width, c.height);
    document.querySelectorAll(".mTileOnly").forEach((e) => e.classList.toggle("hidden", $("mPhoto").value === "patch"));
    $("mSizeLbl").textContent = $("mPhoto").value === "patch" ? "Patch size (inches)" : "Tile size (inches)";
    if (!mImgEl) { g.fillStyle = "#999"; g.font = "16px system-ui"; g.fillText("Choose a photo", 190, 260); return; }
    const p = RENO.photoCanvas(mImgEl, draftMat());
    const pat = g.createPattern(p.canvas, "repeat"), sx = c.width / 2 / p.sizeX, sy = c.height / 2 / p.sizeY;   // 2 ft across
    pat.setTransform(new DOMMatrix().scale((sx * p.sizeX) / p.canvas.width * 1, (sy * p.sizeY) / p.canvas.height));
    g.fillStyle = pat; g.fillRect(0, 0, c.width, c.height);
  }
  ["mPhoto", "mW", "mH", "mGrout", "mGw"].forEach((id) => ($(id).oninput = drawPreview));
  $("mImg").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const img = await RENO.loadImage(URL.createObjectURL(f)), k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    mImage = c.toDataURL("image/jpeg", 0.85); mImgEl = await RENO.loadImage(mImage);
    if (!$("mName").value) $("mName").value = f.name.replace(/\.[^.]+$/, "").slice(0, 40);
    drawPreview();
  };
  $("mSave").onclick = (e) => {
    e.preventDefault(); if (!mImage) { $("mErr").textContent = "Choose a photo first."; return; } $("mErr").textContent = "";
    const m = { id: "my-" + Date.now().toString(36), ...draftMat() };
    myMats.push(m);
    try { store.set("reno-materials", JSON.stringify(myMats)); } catch (err) { myMats.pop(); $("mErr").textContent = "This browser is out of space for more photos. Download your materials and send them in the project chat."; return; }
    MAT[m.id] = { ...m, mine: true }; dlg.close();
    const sl = slots(); S.finish = "custom"; Object.assign(S, sl);
    if (m.kind === "wall" || m.kind === "any") S.wall = m.id; else S.floor = m.id;
    renderFinishes(); writeHash(); applyFinish();
    $("shareHint").textContent = "Added. It's saved in this browser. To put it on the site, use Download my materials and send the file in the project chat.";
  };

  // ---------- go ----------
  function go() { renderRooms(); renderLayouts(); showMode(); writeHash(); load(); }
  renderFinishes(); markStyle(); markPaint();
  window.addEventListener("hashchange", () => { const h = readHash(); if (h.room !== S.room || h.layout !== S.layout) { S = { ...S, ...h }; go(); } });
  go();
})();
