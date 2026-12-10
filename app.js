import {
  defaults,
  period,
  spectrum,
  edges,
  profile,
  traceK,
  match,
  tau,
  weight,
  finiteModes,
  finiteResidual,
  finiteProfile,
  classifyFiniteMode,
} from "./physics.js?v=9";
import {axes} from "./diagram.js?v=1";
import {builtins,indicesAt,rangeOf,hasExtinction,extinctionAt} from "./material-laws.js?v=56";
import {createComplexView} from "./complex-view.js?v=56";
import {installMaterials,readMaterials,assignmentText} from "./material-library.js?v=56";
import {installProjects,views as viewNames} from "./projects.js?v=54";
import {captureFigures,captureTables,downloadFile} from "./workspace-export.js?v=53";
import {formatResult as fmt, setParameter, readParameter} from "./parameter-input.js?v=2";
const $ = (id) => document.getElementById(id),
  B = "#1b639a",
  G = "#D55E00",
  R = "#0072B2",
  V = "#7B3294",
  K = "#203040",
  grey = "#c7d4df",
  film = "#2e608d",
  silica = "#e4eff7";
// Illustrative geometry. The film uses measured passive crystal data.
function perovskiteExample(){
  const q={...defaults,d1:60,d2:85,d3:150,materials:{
    nh:builtins.find(m=>m.id==='cspbbr3'),nl:builtins.find(m=>m.id==='silica')
  }};
  return indicesAt({...q,f:period(q)/550},550);
}
const presets = {
  paper: {},
  sin: { d1: 150, d2: 160, d3: 200, nl: 1.45, nh: 2.014, nc: 1.45, f: 0.67 },
  uniform: { d1: 150, d3: 150 },
  reverse: { d1: 200, d3: 100 },
};
const ranges = {
  nl: ["Spacer n<sub>ℓ</sub>", 1, 4.2, 0.001],
  nh: ["Film n<sub>h</sub>", 1, 4.2, 0.001],
  nc: ["Cladding n<sub>c</sub>", 1, 4.2, 0.001],
  d1: ["Intercell spacer  d₁", 10, 800, 1],
  d2: ["Film  d₂", 10, 600, 1],
  d3: ["Intracell gap  d₃", 10, 800, 1],
  f: ["ωΛ / (2πc)", 0.08, 0.85, 0.001],
  lambda: ["Wavelength  λ (nm)", 100, 40000, 1],
};
let zoom = false;
let p = { ...defaults },
  tab = "bulk",
  hold = "f",
  pick = 0,
  modeData = [],
  finiteAll = [],
  field = [],
  sp,
  ms,
  sweep = null,
  job,
  seq = 0,
  key = "",
  timer;
const url = new URLSearchParams(location.hash.slice(1));
const views = new Set(["home","bulk","edge","finite","2d","design","docs"]);
function requestedView(params) {
  const view = params.get("view");
  if (views.has(view)) return view;
  // Older shared links may contain crystal parameters without an explicit view.
  if ([...params.keys()].some(k => k in defaults || ["cells","mode","hold"].includes(k))) return "bulk";
  const query = new URLSearchParams(location.search);
  return query.has("tool") || query.has("group") ? "design" : "home";
}
let docsModule, designModule, twoDModule, loading2D, twoDSourceKey = "";
let navigation = 0;
let sourceParams = new URLSearchParams(url);
sourceParams.delete("view");
sourceParams.delete("chapter");
sourceParams.delete("experiment");

function viewHash(view,chapter) {
  const params = new URLSearchParams(sourceParams);
  params.set("view",view);
  if (view === "docs" && chapter) params.set("chapter",chapter);
  return "#" + params;
}
function showPanel(view) {
  const planar = ["bulk","edge","finite"].includes(view);
  document.body.classList.remove("editing", "editing2d", "editingDesign");
  $("realOnly").hidden=!["bulk","2d","design","docs"].includes(view)||!hasExtinction(p);
  $("homeView").hidden = view !== "home";
  $("modelNav").hidden = view === "home";
  document.querySelector(".layout").hidden = !planar;
  $("twodView").hidden = view !== "2d";
  $("designView").hidden = view !== "design";
  $("docsView").hidden = view !== "docs";
  $("help").hidden = !planar;
  $("share").hidden = !planar && view !== "docs";
  document.querySelectorAll("[data-tab]").forEach(button =>
    button.setAttribute("aria-pressed", button.dataset.tab === view));
  if (view === "home") {
    $("homeMaterials").hidden=!p.materials;
    $("homeMaterials").textContent=assignmentText(p)+" Operating wavelength "+fmt(wave())+" nm.";
    for (const link of $("homeView").querySelectorAll("[data-open]")) link.hash = viewHash(link.dataset.open);
  }
  window.scrollTo(0, 0);
}

// Explicit defaults and a short link describe the same 2D starting point.
// Compare the physical inputs so a round trip through 1D retains solved modes.
function sourceKey2D(params) {
  const values = { ...defaults, cells:9, mode:0, ...Object.fromEntries(params) };
  delete values.view;
  delete values.chapter;
  delete values.hold;
  const key = new URLSearchParams(values);
  key.sort();
  return key.toString();
}
async function load2D() {
  const response = await fetch("finite2d.html?panel=54");
  if (!response.ok) throw new Error("Unable to load the 2D panel.");
  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  const panel = doc.querySelector("main.two-d");
  if (!panel) throw new Error("The 2D panel is unavailable.");
  $("twodView").replaceChildren(panel);
  const module = await import("./finite2d.js?v=54");
  twoDSourceKey = sourceKey2D(new URLSearchParams(location.hash.slice(1)));
  return module;
}

// A view change keeps the working parameters and any solved 2D modes in memory.
// Only the selected panel needs to load its solver or draw its plots.
async function openView(view, {push=false, transfer=null, initial=false, chapter=null, replaceDesign=false}={}) {
  const id = ++navigation;
  const experiment = new URLSearchParams(location.hash.slice(1)).get("experiment");
  $("navigationError").hidden = true;
  if (initial && view !== "home") $("homeView").hidden = true;
  if (push) history.pushState(null,"",viewHash(view,chapter));
  else if (!initial) history.replaceState(null,"",viewHash(view,chapter));
  try {
    if (view === "2d") {
      loading2D ??= load2D().catch(error => { loading2D = null; throw error; });
      twoDModule = await loading2D;
      if (id !== navigation) return;
      const key = sourceKey2D(sourceParams);
      if (key !== twoDSourceKey) {
        twoDModule.setSource(viewHash(view));
        twoDSourceKey = key;
      }
    } else if (view === "docs") {
      docsModule ??= await import("./docs/documentation.js?v=54");
      if (id !== navigation) return;
      docsModule.showChapter($("docsView"),chapter,viewHash,
        next=>openView("docs",{push:true,chapter:next}),
        model=>openView(model,{push:true}),{p,lambda:wave(),experiment});
    } else if (view === "design") {
      designModule ??= await import("./design.js?v=54");
      if (id !== navigation) return;
      const source = {p: {...p}, n: cells, lambda: wave()};
      const tool = initial ? new URLSearchParams(location.search).get("tool") : null;
      designModule.mountDesign(source,tool,!replaceDesign);
      if (transfer) designModule.openDispersion2D(transfer);
    }
    showPanel(view);
    if (["bulk","edge","finite"].includes(view)) {
      if (tab !== view) pick = 0;
      tab = view;
      render();
    }
    if (!initial) {
      const focus = view === "home" ? $("homeTitle") : view === "docs" ? $("chapterTitle") : document.querySelector('[data-tab][aria-pressed="true"]');
      focus?.focus({preventScroll:true});
    }
  } catch (error) {
    if (id !== navigation) return;
    showPanel("home");
    history.replaceState(null,"",viewHash("home"));
    $("navigationError").textContent = error.message || "Unable to open the selected view.";
    $("navigationError").hidden = false;
    return false;
  }
  return true;
}
window.addEventListener("dispersion2d", event => openView("design",{push:true,transfer:event.detail}));
let cells;
function readSource(params) {
  p = { ...defaults };
  for (const k in defaults) {
    if (!params.has(k)) continue;
    const v = params.get(k);
    if (k === "pol") p.pol = v === "TM" ? "TM" : "TE";
    else if (k === "linked") p.linked = v === "true";
    else if (+v >= ranges[k][1] && +v <= ranges[k][2]) p[k] = +v;
  }
  if(params.has("materials")){
    try{
      const materials=readMaterials(params.get("materials"));
      if(materials)p=checkedIndices({...p,materials});
    }catch(error){
      throw Error("Cannot load this material assignment. "+error.message);
    }
  }
  if (p.nh <= p.nl) p = { ...defaults };
  if (p.linked) p.nc = p.nl;
  const view = requestedView(params);
  tab = ["edge","finite"].includes(view) ? view : "bulk";
  cells = Math.min(40, Math.max(1, parseInt(params.get("cells")) || 9));
  hold = params.get("hold") === "lambda" ? "lambda" : "f";
  pick = Math.max(0, parseInt(params.get("mode")) || 0);
  $("complexQuantity").value=params.get("profile")||"components";
  if(!$("complexQuantity").value)$("complexQuantity").value="components";
  const length=Number(params.get("distance"));
  $("powerLength").value=length>0&&length<=1e6?length:1;
  $("preset").value = Object.keys(defaults).some(k => params.has(k)) ? "custom" : "paper";
  if(params.get("example")==="perovskite"&&!params.has("materials")){
    p=perovskiteExample();hold="lambda";cells=9;$("preset").value="perovskite";
  }
}
let initialError;
try{readSource(url);}catch(error){
  initialError=error.message;
  sourceParams=new URLSearchParams();
  readSource(sourceParams);
}
window.addEventListener("popstate", () => {
  const params = new URLSearchParams(location.hash.slice(1));
  const view = requestedView(params);
  // A pasted link can change only the fragment, without reloading the page.
  // A bare Home or model link keeps the current settings.
  if (view !== "home") {
    const incoming = new URLSearchParams(params);
    incoming.delete("view");
    incoming.delete("chapter");
    incoming.delete("experiment");
    if (incoming.size && incoming.toString() !== sourceParams.toString()) {
      entered.clear();
      readSource(params);
      sourceParams = incoming;
    } else if (params.has("mode") && ["bulk","edge","finite"].includes(view)) {
      tab = view;
      pick = Math.max(0,parseInt(params.get("mode")) || 0);
    }
  }
  openView(view,{chapter:params.get("chapter")});
});
const isEdge = () => tab === "edge",
  isFiniteGuide = () => tab === "finite",
  hasCladding = () => tab !== "bulk",
  complexGuide = () => hasCladding() && hasExtinction(p),
  wave = () => period(p) / p.f;
const metric = (l, v) =>
  '<div class="metric"><span>' +
  l +
  "</span><b>" +
  v +
  "</b></div>";
const math = (tex, displayMode = false) =>
  window.katex.renderToString(tex, { throwOnError: false, displayMode });
$("interfaceAxes").innerHTML = axes(427, 47, 1.1);
document.querySelectorAll("[data-tex]").forEach((el) => {
  el.innerHTML = math(el.dataset.tex);
});
const sw = (c, l, block = false) =>
  '<span class="key"><i class="swatch ' +
  (block ? "block" : "") +
  '" style="background:' +
  c +
  '"></i><span>' +
  l +
  "</span></span>";
function control(k) {
  const [label, min, max, step] = ranges[k];
  return (
    '<div class="control"><label for="n' +
    k +
    '">' +
    label +
    '</label><input id="n' +
    k +
    '" type="number" step="any" min="' +
    min +
    '" max="' +
    max +
    '" data-k="' +
    k +
    '"><input id="r' +
    k +
    '" type="range" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" aria-label="' +
    label.replace(/<\/?sub>/g, "") +
    ' slider" data-k="' +
    k +
    '"></div>'
  );
}
$("materials").innerHTML = control("nh") + control("nl");
$("external").innerHTML = control("nc");
$("dims").innerHTML = ["d1", "d2", "d3"].map(control).join("");
$("freq").innerHTML = control("f") + control("lambda");
// Preserve typed precision while the parameter still has that value. A
// wavelength or dimerization reconstructed from the geometry can differ
// from the typed number by floating-point roundoff.
const entered = new Map();
function syncNumber(input, key, value) {
  const typed = entered.get(key);
  if (typed !== undefined &&
      Math.abs(value-typed) <= 8*Number.EPSILON*Math.max(1,Math.abs(value))) {
    setParameter(input, typed, true);
  } else {
    entered.delete(key);
    setParameter(input, value);
  }
}
function encodeGuide(values){
  const params=new URLSearchParams(values);
  if(values.materials)params.set("materials",JSON.stringify(values.materials));
  else params.delete("materials");
  return params;
}
function checkedIndices(q){
  const values=indicesAt(q,period(q)/q.f);
  if(hasExtinction(q))extinctionAt(q,period(q)/q.f);
  if(![values.nh,values.nl,values.nc].every(n=>n>=1&&n<=4.2))throw Error("Material indices must stay between 1 and 4.2.");
  if(values.nh<=values.nl)throw Error("The film index must exceed the spacer index.");
  return values;
}
function sync() {
  const [lo,hi]=rangeOf(p.materials,p.linked);
  const minLambda=Math.max(period(p)/.85,lo),maxLambda=Math.min(period(p)/.08,hi);
  for(const id of ["nf","rf"]){
    $(id).min=period(p)/maxLambda;
    $(id).max=period(p)/minLambda;
  }
  $("rf").step=p.materials?"any":"0.001";
  $("assignedMaterials").textContent=assignmentText(p);
  $("assignedMaterials").hidden=!p.materials;
  for (const id of ["nlambda", "rlambda"]) {
    $(id).min = minLambda;
    $(id).max = maxLambda;
  }
  $("rlambda").step = "any";
  for (const k in ranges) {
    const v = k === "lambda" ? wave() : p[k];
    syncNumber($("n" + k), k === "nc" && p.linked ? "nl" : k, v);
    $("r" + k).value = v;
    for (const t of ["n", "r"])
      $(t + k).disabled = !!p.materials?.[k] || (k === "nc" && (p.linked || !hasCladding()));
  }
  $("linked").checked = p.linked;
  $("linked").disabled = !hasCladding();
  $("finiteControls").hidden = !isFiniteGuide();
  $("cells").value = cells;
  $("hold").value = hold;
  $("holdHint").textContent = hold === "f"
    ? "The wavelength scales with the period so that Λ/λ stays constant."
    : "Changing the period changes Λ/λ while the wavelength stays fixed.";
  const k=extinctionAt(p,wave());
  const showEdgeHoldHint = isEdge() && Math.abs(p.nc - p.nl) < 1e-10 && Math.abs(k.nc-k.nl)<1e-14;
  $("realOnly").hidden=tab!=="bulk"||!hasExtinction(p);
  $("edgeHoldHint").hidden = !showEdgeHoldHint;
  $("edgeHoldHint").textContent = showEdgeHoldHint
    ? "With matched cladding and fixed λ, d₂ and d₃, changing d₁ alters the penetration depth. The effective index stays constant as long as the edge mode exists."
    : "";
  $("cladHint").textContent = !hasCladding()
    ? "The cladding index applies only to the waveguides."
    : p.linked
      ? "Uncheck to set an independent cladding index."
      : isFiniteGuide() ? "The same cladding surrounds both ends." : "The cladding occupies z < 0.";
  $("range").textContent = "Available wavelength range for this period"+(p.materials?" and these materials":"")+" is "+fmt(minLambda)+"–"+fmt(maxLambda)+" nm.";
  $("period").textContent = Number(period(p).toFixed(2)) + " nm";
  $("delta").textContent = Number((p.d2 / period(p)).toFixed(2));
  const sum = p.d1 + p.d3,
    limit = Math.min(sum / 2 - 10, 800 - sum / 2) / (2 * period(p));
  for (const id of ["dimer", "slideDelta"]) {
    const el = $(id);
    el.min = -limit;
    el.max = limit;
    el.disabled = limit <= 0;
  }
  const delta = (p.d3 - p.d1) / (4 * period(p));
  syncNumber($("dimer"), "dimer", delta);
  $("slideDelta").value = delta;
  document
    .querySelectorAll("[data-pol]")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.pol === p.pol));
  sourceParams = encodeGuide({ ...p, hold, mode: pick, cells });
  if(complexGuide()){
    sourceParams.set("profile",$("complexQuantity").value);
    sourceParams.set("distance",$("powerLength").value);
  }
  history.replaceState(null, "", viewHash(tab));
}
$("cells").onchange = (e) => {
  const n = Number(e.target.value);
  if (!Number.isInteger(n) || n < 1 || n > 40) { e.target.value = cells; return; }
  cells = n; pick = 0; $("preset").value = "custom"; render();
};
function dimer(v, manual) {
  const L = period(p),
    mid = (p.d1 + p.d3) / 2,
    a = mid - 2 * L * v,
    b = mid + 2 * L * v;
  if (
    !Number.isFinite(v) ||
    Math.min(a, b) < 9.999999 ||
    Math.max(a, b) > 800.000001
  ) {
    $("error").textContent =
      "The two spacer widths must stay between 10 and 800 nm.";
    sync();
    return;
  }
  if (manual) entered.set("dimer", v);
  else entered.delete("dimer");
  p.d1 = Math.max(10, Math.min(800, a));
  p.d3 = Math.max(10, Math.min(800, b));
  $("preset").value = "custom";
  render();
}
$("dimer").onchange = (e) => dimer(readParameter(e.target), true);
$("slideDelta").oninput = (e) => dimer(e.target.valueAsNumber);
$("zoom").onclick = () => {
  zoom = !zoom;
  $("zoom").textContent = zoom ? "Full map" : "Zoom in";
  projected();
};
function change(k, v, manual = false) {
  const q = { ...p },
    w = wave();
  const min = k === "lambda" ? period(q) / 0.85 : ranges[k][1];
  const max = k === "lambda" ? period(q) / 0.08 : ranges[k][2];
  if (!Number.isFinite(v) || v < min - 1e-9 || v > max + 1e-9)
    return (
      "Enter a value between " + fmt(min) + " and " + fmt(max) + (k === "lambda" ? " nm." : ".")
    );
  if (k === "lambda") q.f = period(q) / v;
  else q[k] = v;
  if (q.linked) q.nc = q.nl;
  if (hold === "lambda" && k.startsWith("d")) q.f = period(q) / w;
  if (q.nh <= q.nl) return "The film index must exceed the spacer index.";
  if (q.f < 0.08 - 1e-10 || q.f > 0.85 + 1e-10)
    return "This change puts the normalized frequency outside 0.08–0.85. Adjust the wavelength or hold frequency fixed.";
  q.f = Math.min(0.85, Math.max(0.08, q.f));
  try{Object.assign(q,checkedIndices(q));}catch(error){return error.message;}
  if (manual) entered.set(k, v);
  else entered.delete(k);
  p = q;
  $("preset").value = "custom";
  render();
  return "";
}
document.querySelectorAll("[data-k]").forEach((el) => {
  el.addEventListener(el.type === "range" ? "input" : "change", () => {
    const err = change(el.dataset.k, readParameter(el), el.type === "number");
    $("error").textContent = err;
    if (err) sync();
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") el.blur();
  });
});
$("linked").onchange = (e) => {
  try{p=checkedIndices({...p,linked:e.target.checked});}
  catch(error){$("error").textContent=error.message;sync();return;}
  entered.delete("nc");
  $("preset").value = "custom";
  render();
};
$("hold").onchange = (e) => {
  hold = e.target.value;
  sync();
};
function preset(k) {
  entered.clear();
  p = k==="perovskite"?perovskiteExample():{ ...defaults, ...presets[k] };
  if (k === "paper"||k==="perovskite") cells = 9;
  hold = k==="perovskite"?"lambda":"f";
  $("powerLength").value=1;
  $("complexQuantity").value="components";
  pick = 0;
  $("preset").value = k;
  render();
}
$("preset").onchange = (e) => preset(e.target.value);
$("reset").onclick = () => preset("paper");
document.querySelectorAll("[data-pol]").forEach(
  (b) =>
    (b.onclick = () => {
      p.pol = b.dataset.pol;
      pick = 0;
      render();
    }),
);
document.querySelectorAll("[data-tab],[data-open]").forEach(control => {
  control.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return;
    event.preventDefault();
    const view = control.dataset.tab || control.dataset.open;
    if (view === requestedView(new URLSearchParams(location.hash.slice(1)))) return;
    const current=requestedView(new URLSearchParams(location.hash.slice(1)));
    if(current==="2d")shareEdited2D();
    const chapter=view==="docs" ? ({bulk:"bulk",edge:"edge",finite:"finite","2d":"eim",design:"dimer"})[current] : null;
    openView(view,{push:true,chapter});
  };
});
$("openParams").onclick = () => {
  document.body.classList.add("editing");
  scrollTo(0, 0);
  $("reset").focus();
};
$("applyMobile").onclick = () => {
  document.body.classList.remove("editing");
  scrollTo(0, 0);
  $("openParams").focus();
  requestAnimationFrame(render);
};
$("help").onclick = () => $("about").showModal();
document.body.classList.toggle(
  "dark",
  localStorage.getItem("theme") === "dark",
);
$("theme").onclick = () =>
  localStorage.setItem(
    "theme",
    document.body.classList.toggle("dark") ? "dark" : "light",
  );
$("share").onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("share").textContent = "Copied";
    setTimeout(() => ($("share").textContent = "Copy link"), 1400);
  } catch {
    prompt("Copy this link", location.href);
  }
};
$("mode").onchange = (e) => {
  pick = +e.target.value;
  render();
};
const line = (x, y, u, v, c = K, w = 1, d = "") =>
  '<line x1="' +
  x +
  '" y1="' +
  y +
  '" x2="' +
  u +
  '" y2="' +
  v +
  '" stroke="' +
  c +
  '" stroke-width="' +
  w +
  '" stroke-dasharray="' +
  d +
  '"/>';
const rect = (x, y, w, h, c) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  Math.max(0, w) +
  '" height="' +
  Math.max(0, h) +
  '" fill="' +
  c +
  '"/>';
const txt = (x, y, t, c = K, a = "middle", size = 13) =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" fill="' +
  c +
  '" text-anchor="' +
  a +
  '" font-size="' +
  size +
  '">' +
  t +
  "</text>";
const dot = (x, y, c, r = 4) =>
  '<circle cx="' +
  x +
  '" cy="' +
  y +
  '" r="' +
  r +
  '" fill="' +
  c +
  '" stroke="white" stroke-width="1.3"/>';
const path = (list, c, w = 2) =>
  '<path d="' +
  list
    .map(([x, y], i) => (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2))
    .join("") +
  '" stroke="' +
  c +
  '" stroke-width="' +
  w +
  '" fill="none" stroke-linejoin="round"/>';
const svg = (w, h, s, label, click = false) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
  w +
  " " +
  h +
  '" style="font-family:Arial,Helvetica,sans-serif;background:white" role="img" aria-label="' +
  label +
  '" ' +
  (click ? 'data-click="yes"' : "") +
  ">" +
  rect(0, 0, w, h, "white") +
  s +
  "</svg>";
function stack() {
  const kappa=complexGuide()?extinctionAt(p,wave()):null;
  const index=k=>fmt(p[k])+(!kappa?.[k]?"":(kappa[k]>0?" + ":" − ")+fmt(Math.abs(kappa[k]))+"i");
  const width = Math.max(300, $("stack").clientWidth),
    w = width - 68,
    orientation = axes(width - 43, 58),
    L = period(p);
  if (isFiniteGuide()) {
    const left = w < 350 ? 43 : 55, right = w - left, u = (right-left)/cells,
      a = p.d1/(2*L), b = p.d2/L;
    let s = rect(9,32,w-18,36,"#e8e2f2") + rect(left,32,right-left,36,silica);
    for(let i=0;i<cells;i++){
      for(const q of [a,1-a-b]) s+=rect(left+(i+q)*u,32,b*u,36,film);
      s+=line(left+i*u,27,left+i*u,72,K,1,"3 3");
    }
    s+=line(left,27,left,72,R,1.3)+line(right,27,right,72,R,1.3);
    s+=txt((9+left)/2,54,"Clad.",K,"middle",11)+txt((right+w-9)/2,54,"Clad.",K,"middle",11);
    s+=txt((left+right)/2,18,cells+" cells (Λ = "+fmt(L)+" nm)",K,"middle",12);
    s+=txt(left,87,"z = −NΛ/2",K,"middle",11)+txt(right,87,"z = +NΛ/2",K,"middle",11);
    $("stack").innerHTML=svg(width,96,s+orientation,"Finite multilayer with cladding on both sides. Light propagates along +y, out of the page.");
    $("geoTitle").textContent="Finite multilayer";
    $("legend").innerHTML=sw(film,"Film n<sub>h</sub> = "+index("nh"),true)+sw("#b5d3e6","Spacer n<sub>ℓ</sub> = "+index("nl"),true)+sw("#c5b7df","Cladding n<sub>c</sub> = "+index("nc"),true)+"<span>Propagation along +y, out of the page</span>";
    return;
  }
  const edge = isEdge(),
    N = w < 550 ? 2 : 4,
    P = Math.max(55, w * 0.19),
    U = (w - P - 14) / N;
  let s = rect(9, 32, w - 23, 36, silica),
    a = p.d1 / (2 * L),
    b = p.d2 / L;
  if (edge)
    s +=
      rect(9, 32, P - 9, 36, p.nc === p.nl ? silica : "#e8e2f2") +
      txt((P + 9) / 2, 54, "Clad.");
  for (let i = edge ? 0 : -1; i < N; i++) {
    for (const u of [a, 1 - a - b]) {
      const x = P + (i + u) * U;
      if (x + b * U <= 9) continue;
      s += rect(Math.max(9, x), 32, x + b * U - Math.max(9, x), 36, film);
      if (i === 0 && b * U > 22) s += txt(x + (b * U) / 2, 54, 'n<tspan baseline-shift="-0.28em" font-size="10">h</tspan>', "white");
    }
    if (i >= 0)
      s += line(
        P + i * U,
        26,
        P + i * U,
        74,
        i === 0 && edge ? R : K,
        1.3,
        i === 0 && edge ? "" : "4 3",
      );
  }
  s +=
    line(P, 18, P + U, 18) +
    line(P, 14, P, 25) +
    line(P + U, 14, P + U, 25) +
    txt(P + U / 2, 13, "Λ = " + fmt(L) + " nm", K, "middle", 12);
  s +=
    txt(P, 88, edge ? "z = 0" : "Cell start", edge ? R : K, "middle", 12) +
    txt(P + U / 2, 88, "d₃", K) +
    txt(P + U, 88, "d₁", K);
  if (b * U > 19 && (a + b / 2) * U > 42)
    s += txt(P + (a + b / 2) * U, 88, "d₂");
  $("stack").innerHTML = svg(
    width,
    96,
    s + orientation,
    "The cell starts halfway through the intercell spacer. Light propagates along +y, out of the page.",
  );
  $("geoTitle").textContent = edge
    ? "Semi-infinite multilayer"
    : "Periodic multilayer";
  $("legend").innerHTML =
    sw(film, "Film n<sub>h</sub> = " + index("nh"), true) +
    sw("#b5d3e6", "Spacer n<sub>ℓ</sub> = " + index("nl"), true) +
    (edge
      ? sw(
          p.nc === p.nl ? "#b5d3e6" : "#c5b7df",
          "Cladding n<sub>c</sub> = " + index("nc"),
          true,
        )
      : "") +
    "<span>Propagation along +y, out of the page</span>";
}
function ticks(low, high, n = 5) {
  const t = (high - low) / n,
    u = 10 ** Math.floor(Math.log10(t)),
    v = [1, 2, 2.5, 5, 10].find((a) => a * u >= t) * u;
  const out = [];
  for (let i = Math.ceil(low / v - 1e-8); i <= high / v + 1e-8; i++)
    out.push(i * v);
  return out;
}
function chart(id, x0, x1, y0, y1, xlab, ylab, draw, opts = {}) {
  const el = $(id),
    w = el.getBoundingClientRect().width || 300,
    h = id === "detail" ? Math.min(400, Math.max(300, w * 0.66)) : el.clientHeight,
    l = 70,
    r = w - 18,
    t = 20,
    b = h - 57;
  const X = (x) => l + ((x - x0) / (x1 - x0)) * (r - l),
    Y = (y) => b - ((y - y0) / (y1 - y0)) * (b - t);
  let s =
    '<defs><clipPath id="clip' +
    id +
    '"><rect x="' +
    l +
    '" y="' +
    t +
    '" width="' +
    (r - l) +
    '" height="' +
    (b - t) +
    '"/></clipPath></defs><g clip-path="url(#clip' +
    id +
    ')">' +
    draw(X, Y, l, r, t, b) +
    "</g>";
  s +=
    '<rect x="' +
    l +
    '" y="' +
    t +
    '" width="' +
    (r - l) +
    '" height="' +
    (b - t) +
    '" fill="none" stroke="' +
    K +
    '"/>';
  for (const x of opts.xt || ticks(x0, x1, w < 420 ? 4 : 6))
    s +=
      line(X(x), b, X(x), b - 5) +
      line(X(x), t, X(x), t + 5) +
      txt(X(x), b + 19, fmt(x), K, "middle", 14);
  for (const y of ticks(y0, y1, 6))
    s +=
      line(l, Y(y), l + 5, Y(y)) +
      line(r, Y(y), r - 5, Y(y)) +
      txt(l - 8, Y(y) + 5, fmt(y), K, "end", 14);
  const math = (t) =>
    t.replace(
      /n_eff|k_z|k_y|H_x|E_x|k₀|Z₀|Y₀/g,
      (v) =>
        v[0] +
        '<tspan baseline-shift="-0.28em" font-size="12">' +
        ({ n_eff: "eff", k_z: "z", k_y: "y", H_x: "x", E_x: "x" }[v] || "0") +
        "</tspan>",
    );
  s +=
    txt((l + r) / 2, h - 11, math(xlab), K, "middle", w < 360 ? 14 : 15) +
    '<g transform="translate(17 ' +
    (t + b) / 2 +
    ') rotate(-90)">' +
    txt(0, 0, math(ylab), K, "middle", 15) +
    "</g>";
  el.innerHTML = svg(w, h, s, ylab + " versus " + xlab, !!opts.click);
  const g = el.firstChild,
    tip = document.createElement("span");
  tip.className = "tip";
  tip.hidden = true;
  el.append(tip);
  function point(e) {
    const z = g.getBoundingClientRect(),
      a = ((e.clientX - z.left) * w) / z.width,
      c = ((e.clientY - z.top) * h) / z.height;
    return [
      x0 + ((a - l) / (r - l)) * (x1 - x0),
      y0 + ((b - c) / (b - t)) * (y1 - y0),
      a,
      c,
    ];
  }
  g.onpointermove = (e) => {
    const [x, y, a, c] = point(e);
    tip.hidden = a < l || a > r || c < t || c > b;
    tip.textContent = fmt(x) + ", " + fmt(y);
    tip.style.left = Math.max(0, Math.min(w - 120, a + 8)) + "px";
    tip.style.top = Math.max(0, c - 30) + "px";
  };
  g.onpointerleave = () => (tip.hidden = true);
  if (opts.click)
    g.onclick = (e) => {
      const [x, y, a, c] = point(e);
      if (a >= l && a <= r && c >= t && c <= b) opts.click(x, y);
    };
}
function projected() {
  $("zoom").disabled = !sweep;
  document.querySelector("[data-save=project]").disabled = !sweep;
  if (!sweep) {
    $("project").innerHTML =
      '<div class="empty">Calculating projected bands…</div>';
    return;
  }
  const {rows,min,max}=sweep,dy=(max-min)/rows.length,
    xmax=Math.max(p.nh*p.f,...rows.map(row=>Math.max(row.nh||0,hasCladding()?row.nc||0:0)*row.f),p.materials?0:p.nh*max);
  const focus = modeData[pick]?.x ?? (p.f * (p.nl + p.nh)) / 2,
    dx = Math.max(0.035, p.f * 0.21),
    dyZoom = Math.max(0.035, p.f * 0.12);
  chart(
    "project",
    zoom ? Math.max(0, focus - dx) : 0,
    zoom ? Math.min(xmax, focus + dx) : xmax,
    zoom ? Math.max(min, p.f - dyZoom) : min,
    zoom ? Math.min(max, p.f + dyZoom) : max,
    "k_yΛ / (2π) = n_eff Λ / λ",
    "ωΛ / (2πc) = Λ / λ",
    (X, Y, l, r, t, b) => {
      let s = "",
        last = new Map();
      for (const row of rows)
        for (const [a, h] of row.b)
          s += rect(
            X(a),
            Y(row.f + dy / 2),
            X(h) - X(a),
            Y(0) - Y(dy) + 0.45,
            grey,
          );
      const separate=rows.some(row=>row.nc!==row.nl);
      for(const k of isEdge()&&separate?["nl","nh","nc"]:["nl","nh"]){
        let curve="",start=true;
        for(const row of rows){
          if(!Number.isFinite(row[k])){start=true;continue;}
          curve+=(start?"M":"L")+X(row.f*row[k])+" "+Y(row.f);
          start=false;
        }
        s+='<path d="'+curve+'" fill="none" stroke="'+(k==="nc"?V:G)+'" stroke-width="1.5"'+(k==="nc"?' stroke-dasharray="6 4"':'')+'/>';
      }
      if (isEdge()) {
        for (const row of rows)
          for (const [ord, x] of row.e) {
            const prev = last.get(ord);
            if (prev && row.f - prev.f < 1.1 * dy)
              s += line(X(prev.x), Y(prev.f), X(x), Y(row.f), R, 2.7);
            last.set(ord, { x, f: row.f });
          }
      }
      s += line(l, Y(p.f), r, Y(p.f), K, 1.35, "5 4");
      if (isEdge()) for (const m of ms) s += dot(X(m.x), Y(p.f), R, 5);
      else if (isFiniteGuide()) for (const m of finiteAll) s += dot(X(m.x),Y(p.f),m.kind==="edge-localized"?R:m.kind==="bulk-like"?K:"#7B3294",4);
      else if (modeData[pick]) s += dot(X(modeData[pick].x), Y(p.f), B, 5);
      if(complexGuide()&&modeData[pick])
        s+='<circle cx="'+X(modeData[pick].x)+'" cy="'+Y(p.f)+'" r="8" fill="none" stroke="'+K+'" stroke-width="1.7"/>';
      return s;
    },
    {
      click: (x, y) => {
        const error=change("f",Math.min(+$("rf").max,Math.max(+$("rf").min,p.materials?y:+y.toFixed(3))));
        if(error){$("error").textContent=error;return;}
        if (modeData.length) {
          pick = modeData.reduce(
            (i, m, j) =>
              Math.abs(m.x - x) < Math.abs(modeData[i].x - x) ? j : i,
            0,
          );
          render();
        }
      },
    },
  );
  $("specKey").innerHTML =
    sw(grey, "Bulk bands", true) +
    sw(G, "Material light lines") +
    (isEdge()
      ? sw(R, "Guided edge modes") +
        (rows.some(row=>row.nc!==row.nl) ? sw(V, "Cladding light line") : "")
      : isFiniteGuide() ? sw(R,"Edge-localized") + sw(K,"Bulk-like") + sw("#7B3294","Other or unclassified") : "");
}
function requestSweep() {
  const next=JSON.stringify([p.d1,p.d2,p.d3,p.pol,p.linked,p.materials,
    ...["nh","nl","nc"].map(k=>p.materials?.[k]||k==="nc"&&p.linked?null:p[k])]);
  if (next !== key) {
    key = next;
    seq++;
    const id = seq;
    sweep = null;
    clearTimeout(timer);
    job?.terminate();
    timer = setTimeout(() => {
      job = new Worker("./sweep.js?v=54", { type: "module" });
      job.onmessage = (e) => {
        if (e.data.id !== seq) return;
        sweep = e.data;
        if (!document.querySelector(".layout").hidden) projected();
        $("status").textContent = complex.pending?"Solving modes":"Up to date";
        $("csv").disabled = complex.pending;
        $("projectsDialog").dispatchEvent(new Event("bandsReady"));
      };
      job.onerror = () => {
        $("status").textContent = "Map failed";
        $("error").textContent =
          "Could not compute the map. Reload the page or check the local server.";
        $("projectsDialog").dispatchEvent(new Event("bandsReady"));
      };
      const [lo,hi]=rangeOf(p.materials,p.linked);
      job.postMessage({id,p,min:period(p)/hi,max:Math.min(.9,period(p)/lo)});
    }, 90);
  }
  $("status").textContent = sweep ? complex.pending?"Solving modes":"Up to date" : "Updating map";
  $("csv").disabled = !sweep||complex.pending;
}
function bulk() {
  $("edgeExplanation").hidden = true;
  $("rightTitle").textContent = "Transverse Bloch wavevector";
  const m = modeData[pick],
    n = m?.band;
  chart(
    "detail",
    -1,
    1,
    0,
    p.nh * 1.04,
    "k_z Λ / π",
    "n_eff = k_y / k₀",
    (X, Y) => {
      let s = "";
      for (const [i, b] of sp.bands.entries()) {
        const pts = [];
        for (let j = 0; j <= 140; j++) {
          const x =
            b.l.x +
            (b.h.x - b.l.x) * (0.5 - 0.5 * Math.cos((Math.PI * j) / 140));
          const k =
            j === 0 && b.l.parity
              ? b.l.k
              : j === 140 && b.h.parity
                ? b.h.k
                : traceK(p, p.f, x);
          pts.push([k, x / p.f]);
        }
        for (const sign of [-1, 1])
          s += path(
            pts.map(([k, y]) => [X(sign * k), Y(y)]),
            B,
            2.2,
          );
        for (const e of [b.l, b.h])
          if (e.parity)
            for (const sign of e.k ? [-1, 1] : [1])
              s += dot(
                X(sign * e.k),
                Y(e.x / p.f),
                e.parity === "even" ? G : V,
                m?.x === e.x ? 6 : 3.3,
              );
      }
      return s;
    },
    {
      xt: [-1, -0.5, 0, 0.5, 1],
      click: (x, y) => {
        let best = Infinity;
        modeData.forEach((v, i) => {
          const d = (Math.abs(x) - v.k) ** 2 + ((y - v.x / p.f) / p.nh) ** 2;
          if (d < best) {
            best = d;
            pick = i;
          }
        });
        render();
      },
    },
  );
  $("detailText").innerHTML =
    sw(G, "Even") +
    " &nbsp; " +
    sw(V, "Odd") +
    "<br>Select a band edge to see its field. Even and odd refer to reflection about the centre of the unit cell.";
  $("metrics").innerHTML =
    metric("Normalized frequency Λ/λ", fmt(p.f)) +
    metric("Vacuum wavelength", fmt(wave()) + " nm") +
    metric("Selected n<sub>eff</sub>", m ? fmt(m.x / p.f) : "—") +
    metric(
      n ? "Zak phase of band " + n : "Zak phase",
      n ? sp.bands[n - 1].zak : "—",
    );
  $("results").innerHTML =
    table(
      [
        "Band",
        "Lower n<sub>eff</sub>",
        "Upper n<sub>eff</sub>",
        "Centre parity",
        "Boundary parity",
        "Zak phase",
      ],
      sp.bands.map((b, i) => [
        i + 1,
        fmt(b.l.x / p.f),
        fmt(b.h.x / p.f),
        [b.l, b.h].find((e) => e.k === 0)?.parity || "—",
        [b.l, b.h].find((e) => e.k === 1)?.parity || "—",
        b.zak,
      ]),
    ) +
    '<p class="hint">The table covers real, positive propagation constants. A band that extends outside this range is shown only in part. At a degeneracy, the individual Zak phases are undefined.</p>';
}
const table = (heads, rows) =>
  "<table><thead><tr>" +
  heads.map((h) => "<th>" + h + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map((r) => "<tr>" + r.map((v) => "<td>" + v + "</td>").join("") + "</tr>")
    .join("") +
  "</tbody></table>";
function edge() {
  $("edgeExplanation").hidden = false;
  const m = ms[pick],
    pol = p.pol === "TE";
  $("fieldRatioDefinition").innerHTML = pol
    ? "<strong>TE field ratio at the interface.</strong> " + math(String.raw`Z=E_y/H_x`) + " is the surface impedance, evaluated in the crystal and the cladding using the same field directions. " + math(String.raw`Z_0\approx 376.730\,\Omega`) + " is the free-space impedance. The axis shows " + math(String.raw`\operatorname{Im}(Z/Z_0)`) + "."
    : "<strong>TM field ratio at the interface.</strong> " + math(String.raw`Y=-H_y/E_x`) + " is the surface admittance, evaluated in the crystal and the cladding using the same field directions. " + math(String.raw`Y_0=1/Z_0`) + " is the free-space admittance, with " + math(String.raw`Z_0\approx 376.730\,\Omega`) + ". The axis shows " + math(String.raw`\operatorname{Im}(Y/Y_0)`) + ".";
  $("rightTitle").textContent = pol ? "Surface impedance" : "Surface admittance";
  $("metrics").innerHTML =
    metric("Guided modes", ms.length) +
    metric("Selected n<sub>eff</sub>", m ? fmt(m.x / p.f) : "—") +
    metric("Cell factor  ζ", m ? fmt(m.factor) : "—") +
    metric("Decay length / Λ", m ? fmt(m.depth) : "—");
  const gap =
    m?.gap ||
    sp.gaps.find((g) => g.h.x > p.nc * p.f && g.l.parity && g.h.parity);
  if (gap) {
    const lo = Math.max(gap.l.x, p.nc * p.f),
      hi = gap.h.x;
    // exp(-i omega t); TE uses Ey/Hx, TM uses -Hy/Ex. Both give +i times the scaled derivative.
    const scale = 1 / (tau * p.f),
      rows = Array.from({ length: 251 }, (_, i) => {
        const x = lo + (hi - lo) * (0.00001 + (0.99998 * i) / 250),
          v = match(p, p.f, x);
        return [x / p.f, v.left * scale, v.right * scale];
      });
    const mid = rows[125],
      h = Math.max(
        0.08,
        Math.abs(mid[2]) * 2.4,
        rows.at(-1)[1] * 1.45,
        m ? m.left * scale * 1.6 : 0,
      );
    chart(
      "detail",
      lo / p.f,
      hi / p.f,
      -h,
      h,
      "Trial effective index",
      pol ? "Im(Z / Z₀)" : "Im(Y / Y₀)",
      (X, Y, l, r) => {
        let s = line(l, Y(0), r, Y(0), "#adb6be");
        for (const j of [1, 2])
          s += path(
            rows.map((v) => [
              X(v[0]),
              Y(Math.min(5 * h, Math.max(-5 * h, v[j]))),
            ]),
            j === 1 ? V : B,
            2.3,
          );
        if (m) s += dot(X(m.x / p.f), Y(m.left * scale), R, 5);
        return s;
      },
    );
    $("detailText").innerHTML =
      sw(B, "Crystal") +
      " &nbsp; " +
      sw(V, "Cladding") +
      "<br>" +
      (m
        ? "The intersection gives n<sub>eff</sub> = " + fmt(m.x / p.f) + "."
        : "The curves do not intersect in this gap.");
  } else {
    $("detail").innerHTML =
      '<div class="empty">No open internal gap overlaps the evanescent cladding range at this frequency.</div>';
    $("detailText").textContent =
      "Try a different frequency, lower the cladding index or change the layer spacing.";
  }
  $("results").innerHTML = ms.length
    ? table(
        ["Gap", "n<sub>eff</sub>", "k<sub>y</sub>Λ / 2π", "Cell factor", "Decay length (µm)"],
        ms.map((v) => [
          v.order,
          fmt(v.x / p.f),
          fmt(v.x),
          fmt(v.factor),
          fmt((v.depth * period(p)) / 1000),
        ]),
      )
    : "No bound edge mode found at this frequency.";
}
function drawField() {
  $("edgeCriterion").hidden = !isFiniteGuide();
  if (isFiniteGuide()) return drawFiniteField();
  const m = modeData[pick],
    edge = isEdge(),
    name = p.pol === "TE" ? "H_x" : "E_x";
  $("fieldTitle").textContent = edge
    ? "Guided edge mode"
    : "Bloch field";
  $("mode").innerHTML = modeData
    .map(
      (v, i) =>
        '<option value="' +
        i +
        '">' +
        (edge
          ? "Gap " + v.order + ", effective index " + fmt(v.x / p.f)
          : "Band " +
            v.band +
            " at the " +
            (v.k ? "zone boundary" : "zone centre") +
            " (" + v.parity + ")") +
        "</option>",
    )
    .join("");
  $("mode").hidden = !m;
  $("mode").value = pick;
  field = m ? profile(p, p.f, m) : [];
  if (!m) {
    $("field").innerHTML =
      '<div class="empty">' +
      (edge
        ? "There is no guided edge mode at this frequency. Select a point on a blue branch in the band diagram."
        : "There is no band edge at this frequency.") +
      "</div>";
    $("fieldText").textContent = "";
    return;
  }
  const L = period(p),
    a = p.d1 / (2 * L),
    b = p.d2 / L;
  chart(
    "field",
    -1.5,
    edge ? 7 : 1.5,
    -1.15,
    1.15,
    "Transverse position  z / Λ",
    "Normalized " + name,
    (X, Y, l, r, t, h) => {
      let s = edge ? rect(l, t, X(0) - l, h - t, "#f1edf6") : "";
      for (let i = edge ? 0 : -1; i < (edge ? 7 : 2); i++) {
        const start = edge ? i : i - 0.5;
        for (const u of [a, 1 - a - b])
          s += rect(
            X(start + u),
            t,
            X(start + u + b) - X(start + u),
            h - t,
            "#d7e7f4",
          );
        s += line(X(start), t, X(start), h, "#657385", 1, "5 4");
      }
      s +=
        line(l, Y(0), r, Y(0), "#adb6be") +
        line(X(0), t, X(0), h, edge ? R : K, 1.25, edge ? "" : "2 3");
      return (
        s +
        path(
          field.map(([z, y]) => [X(z), Y(y)]),
          edge ? R : m.parity === "even" ? G : V,
          2.2,
        )
      );
    },
  );
  $("fieldText").textContent = edge
    ? "The crystal starts at z = 0 and continues beyond the seven periods shown. The field " +
      (m.factor < 0 ? "changes sign and " : "") +
      "retains " +
      fmt(100 * Math.abs(m.factor)) +
      "% of its amplitude each period. In the cladding, the decay length is " +
      fmt((period(p) * weight(p, p.nc)) / m.left / 1000) +
      " µm."
    : "The dashed lines separate the three unit cells. The field is " +
      m.parity +
      " about z = 0. " +
      (m.k
        ? "At the zone boundary, it changes sign from one cell to the next."
        : "At the zone centre, it repeats after one period.");
}
function finiteView() {
  $("edgeExplanation").hidden = true;
  $("rightTitle").textContent = "Field continuity at the right interface";
  const m=modeData[pick];
  $("metrics").innerHTML=metric("Unit cells N",cells)+metric("Edge-localized modes",modeData.length)+metric("Selected n<sub>eff</sub>",m?fmt(m.x/p.f):"—")+metric("Field symmetry",m?m.parity:"—");
  const lo=p.nc+1e-8, hi=p.nh-1e-8;
  if(lo>=hi){$("detail").innerHTML='<div class="empty">The cladding index is too high for a guided mode.</div>';$("detailText").textContent="";$("results").textContent="No guided modes found at this frequency.";return;}
  chart("detail",lo,hi,-1.05,1.05,"Trial effective index","Normalized field mismatch",(X,Y,l,r)=>{
    let s=line(l,Y(0),r,Y(0),"#adb6be");
    for(const [parity,c] of [["even",G],["odd",V]]) {
      const points=Array.from({length:501},(_,i)=>{const n=lo+(hi-lo)*i/500; return [X(n),Y(finiteResidual(p,p.f,n*p.f,cells,parity))]});
      s+=path(points,c,2);
    }
    for(const v of finiteAll)s+=dot(X(v.x/p.f),Y(0),v.kind==="edge-localized"?R:v.kind==="bulk-like"?K:"#7B3294",4);
    return s;
  });
  $("detailText").innerHTML=sw(G,"Even")+ " &nbsp; "+sw(V,"Odd")+"<br>Each zero matches the tangential fields at the right cladding interface. Blue markers indicate edge-localized modes. The left interface is satisfied by symmetry.<br><br>The normalized mismatch at the right interface is" +
    '<div class="formula">' + math(String.raw`\frac{v_2+g v_1}{\sqrt{v_1^2+v_2^2}\sqrt{1+g^2}}`, true) + '</div>' +
    "Here " + math(String.raw`v_1=H_x`) + " for TE or " + math(String.raw`v_1=E_x`) + " for TM, with " + math(String.raw`v_2=s\,\partial v_1/\partial(z/\Lambda)`) + " and " + math(String.raw`g=s_c\Lambda\sqrt{\beta^2-k_0^2 n_c^2}`) + ". We use " + math(String.raw`s=1/n^2`) + " for TE and " + math(String.raw`s=1`) + " for TM. The semi-infinite view uses the same field continuity, displayed as an intersection of surface field ratios.";
  $("results").innerHTML=finiteAll.length?table(["Mode","n<sub>eff</sub>","Symmetry","Classification"],finiteAll.map(v=>[v===m?`<strong>${v.number} (selected)</strong>`:v.number,fmt(v.x/p.f),v.parity,v.kind])):"No guided modes found at this frequency.";
}
function drawFiniteField() {
  const m=modeData[pick], name=p.pol==="TE"?"H_x":"E_x", L=period(p), a=p.d1/(2*L),b=p.d2/L;
  $("fieldTitle").textContent="Edge mode";
  $("mode").innerHTML=modeData.map((v,i)=>'<option value="'+i+'">Mode '+v.number+' ('+v.parity+'), effective index '+fmt(v.x/p.f)+'</option>').join("");
  $("mode").hidden=!m; $("mode").value=pick;
  field=m?finiteProfile(p,p.f,cells,m):[];
  if (!m) {
    $("field").innerHTML = '<div class="empty">There is no edge-localized mode at this frequency.</div>';
    $("fieldText").textContent = finiteAll.length ? "The table lists the other guided modes." : "";
    return;
  }
  const left=-cells/2, right=cells/2;
  chart("field",left-1.5,right+1.5,-1.15,1.15,"Transverse position z / Λ","Normalized "+name,(X,Y,l,r,t,h)=>{
    let s=rect(l,t,X(left)-l,h-t,"#f1edf6")+rect(X(right),t,r-X(right),h-t,"#f1edf6");
    for(let i=0;i<cells;i++){
      const start=left+i;
      for(const q of [a,1-a-b])s+=rect(X(start+q),t,X(start+q+b)-X(start+q),h-t,"#d7e7f4");
      s+=line(X(start),t,X(start),h,"#657385",1,"5 4");
    }
    s+=line(X(right),t,X(right),h,R,1.2)+line(X(left),t,X(left),h,R,1.2)+line(l,Y(0),r,Y(0),"#adb6be");
    return s+path(field.map(([z,y])=>[X(z),Y(y)]),m.parity==="even"?G:V,2.2);
  });
  const closePair = modeData.some(v => v !== m && Math.abs(v.x - m.x) / p.f < 0.001);
  $("fieldText").textContent =
    "Mode numbers refer to the full guided spectrum in the table. The blue lines mark the two cladding interfaces. The field is " + m.parity + " about the centre of the waveguide (z = 0)." +
    (closePair ? " Two modes can have the same rounded index. Very small splittings may be below the numerical resolution." : "");

}
function drawResults(){
  if(complexGuide())complex.draw(pick);
  else{
    isFiniteGuide()?finiteView():isEdge()?edge():bulk();
    drawField();
  }
  document.querySelectorAll("[data-save]").forEach(b=>b.disabled=!$(b.dataset.save).querySelector("svg"));
}
const complex=createComplexView({chart,metric,table,line,rect,path,sw,
  onReady(){
    if(!document.querySelector(".layout").hidden&&complexGuide()){
      drawResults();
      if(sweep)$("status").textContent="Up to date";
      $("csv").disabled=!sweep;
      $("projectsDialog").dispatchEvent(new Event("bandsReady"));
    }
  },
  onChange(){sync();drawResults();}
});
function render() {
  if (document.querySelector(".layout").hidden) return;
  const active=complexGuide();
  for(const id of ["complexNote","complexQuantity","powerControl"])$(id).hidden=!active;
  $("bandsTitle").textContent=active?"Reference bands":"Projected bands";
  $("bandHint").textContent=active?"The ring marks the selected mode in the lossless reference (κ = 0). Select a point to solve at that wavelength.":"Select a frequency in the diagram. The dashed line marks your selection.";
  $("error").textContent = "";
  $("additionalTitle").textContent = isEdge() ? "Field matching at the interface" : isFiniteGuide() ? "Field matching" : "Bloch bands at the selected frequency";
  sp = spectrum(p, p.f);
  ms = edges(p, p.f, sp);
  finiteAll = isFiniteGuide() ? finiteModes(p,p.f,cells).map((m,i)=>({...classifyFiniteMode(p,p.f,cells,m,sp),number:i+1})) : [];
  modeData = isFiniteGuide() ? (active
    ? [...finiteAll].sort((a,b)=>Number(b.kind==="edge-localized")-Number(a.kind==="edge-localized"))
    : finiteAll.filter(m=>m.kind==="edge-localized")) : isEdge()
    ? ms
    : sp.bands.flatMap((b, i) =>
        [b.l, b.h].filter((e) => e.parity).map((e) => ({ ...e, band: i + 1 })),
      );
  if(active)complex.set(p,isFiniteGuide()?cells:0,modeData);
  else complex.clear();
  pick = Math.min(pick, Math.max(0, modeData.length - 1));
  sync();
  stack();
  requestSweep();
  projected();
  drawResults();
}
document.querySelectorAll("[data-save]").forEach(
  (b) =>
    (b.onclick = () => {
      const g = $(b.dataset.save).querySelector("svg");
      if (!g) return;
      const copy = g.cloneNode(true);
      copy.setAttribute("width", g.viewBox.baseVal.width);
      copy.setAttribute("height", g.viewBox.baseVal.height);
      downloadFile(
        "ssh-" + tab + "-" + b.dataset.save + ".svg",
        new XMLSerializer().serializeToString(copy),
        "image/svg+xml",
      );
    }),
);
function planarCSV() {
  const rows = [
    ["quantity", "value"],
    ...Object.entries(p).filter(([k])=>k!=="materials"),
    ...(p.materials?[["material_models",JSON.stringify(p.materials)]]:[]),
    ["period_nm", period(p)],
    ["wavelength_nm", wave()],
    ["view", tab],
    ["field_selection", $("mode").selectedOptions[0]?.textContent || "none"],
    [],
    ...(complexGuide()?[...complex.csv(),[],["lossless_reference_only","Bands, classification and projected sweep below use real indices."]]:[]),
    ["f", "band", "ky_min", "ky_max", "zak"],
  ];
  sp.bands.forEach((b, i) => rows.push([p.f, i + 1, b.l.x, b.h.x, b.zak]));
  if (isEdge())
    rows.push(
      [],
      ["gap", "neff", "cell_factor", "depth_periods"],
      ...ms.map((m) => [m.order, m.x / p.f, m.factor, m.depth]),
    );
  if (isFiniteGuide()) rows.push([],["finite_mode","neff","parity","classification"],...finiteAll.map(m=>[m.number,m.x/p.f,m.parity,m.kind]),["cells",cells]);
  rows.push(
    [],
    ...(complexGuide()?[]:[["z_over_period", "normalized_field"],...field]),
    [],
    ["f", "type", "index", "ky_low", "ky_high"],
  );
  for (const r of sweep?.rows || []) {
    r.b.forEach(([a, b], i) => rows.push([r.f, "bulk", i + 1, a, b]));
    if (isEdge()) r.e.forEach(([i, x]) => rows.push([r.f, "edge", i, x, x]));
  }
  if(p.materials)rows.push([],["wavelength_nm","nh","nl","nc"],...(sweep?.rows||[]).filter(r=>r.nh).map(r=>[period(p)/r.f,r.nh,r.nl,r.nc]));
  return rows.map(row=>row.map(x=>/[,"\n\r]/.test(String(x))?'"'+String(x).replaceAll('"','""')+'"':x).join(",")).join("\n");
}
$("csv").onclick = () => downloadFile("ssh-"+tab+".csv",planarCSV(),"text/csv");
$("additionalAnalysis").addEventListener("toggle", () => { if ($("additionalAnalysis").open) render(); });
// Both 1D plots share a CSS height. Redraw on viewport height changes as well
// as width changes so the SVG axes and pointer coordinates stay aligned.
const plotResize = new ResizeObserver(() => {
  if (!$("project").clientWidth) return;
  stack();
  projected();
  if(complexGuide())drawResults();
  else{
    drawField();
    if ($("additionalAnalysis").open) {
      isFiniteGuide() ? finiteView() : isEdge() ? edge() : bulk();
    }
  }
});
plotResize.observe($("project"));
plotResize.observe($("field"));

// A transferable structure uses the common 1D convention (nm). Keep native
// solver settings separately, including the 2D height, mesh and solved fields.
function sharedGuide(){return {p:{...p},n:cells,lambda:wave()};}
function incompatible(g){
  if(!g||!Number.isInteger(g.n)||g.n<1||g.n>40)return "The common models require 1 to 40 cells.";
  if(!(g.p.nh>g.p.nl)||!["TE","TM"].includes(g.p.pol))return "The common models require a higher film index and a TE or TM polarization.";
  for(const k of ["d1","d2","d3","nl","nh","nc","f"]){
    const [,lo,hi]=ranges[k],value=k==="f"?period(g.p)/g.lambda:g.p[k];
    if(!(value>=lo-1e-12&&value<=hi+1e-12)){
      const name=k==="f"?"Λ/λ":k;
      return "This structure is outside the shared range for "+name+" ("+lo+" to "+hi+(k.startsWith("d")?" nm":"")+"). You can still save and reopen the original project.";
    }
  }
  return "";
}
function paramsFor(g,mode=g.mode??0,fixed="lambda"){
  const {d1,d2,d3,nh,nl,nc,linked,pol}=g.p;
  const f=Math.max(.08,Math.min(.85,period(g.p)/g.lambda));
  return encodeGuide({d1,d2,d3,nh,nl,nc,linked:!!linked&&nc===nl,pol,f,cells:g.n,mode,hold:fixed,materials:g.p.materials});
}
function adopt(params){
  entered.clear();
  readSource(params);
  sourceParams=new URLSearchParams(params);
  for(const k of ["view","chapter","experiment"])sourceParams.delete(k);
}
function shareEdited2D(){
  let g;
  try{g=twoDModule.currentGuide2D();}catch{return;}
  if(incompatible(g))return;
  const next=paramsFor(g);
  const before=paramsFor(sharedGuide());
  if(next.size===before.size&&[...next].every(([k,v])=>v===before.get(k)||Math.abs(Number(v)-Number(before.get(k)))<1e-12))return;
  adopt(next);
  twoDSourceKey=sourceKey2D(sourceParams);
}
function captureProject(){
  const q=new URLSearchParams(location.hash.slice(1)),view=requestedView(q);
  if(view==="home")return null;
  if(["editing","editing2d","editingDesign"].some(c=>document.body.classList.contains(c))){
    throw Error("Return to the results view before saving so the figures are visible.");
  }
  const source=encodeGuide({...p,cells,mode:pick,hold}).toString();
  const record={view,source,title:viewNames[view],guide:sharedGuide(),csv:[],note:"",settings:{}};
  let root;
  if(view==="2d"){
    root=$("twodView");
    Object.assign(record,twoDModule.captureProject2D({includeFields:false}));
    record.hasField=twoDModule.hasField2D(record.settings);
  }else if(view==="design"){
    root=$("designView");
    Object.assign(record,designModule.captureDesignProject());
    if(record.settings.sweep)record.title=record.settings.sweep.design?"2D dispersion design":"2D mode dispersion";
    else if(record.settings.data)record.title=$("designFlow").querySelector("h1")?.textContent||record.title;
  }else if(view==="docs"){
    root=$("docsView").querySelector("article");
    record.chapter=q.get("chapter")||"fields";
    record.experiment=q.get("experiment");
    record.title=root.querySelector(".doc-context span").textContent;
    record.note="This chapter uses illustrative examples. The shared structure is available in the models.";
    Object.assign(record,docsModule.captureDimerProject(cells));
  }else{
    root=document.querySelector(".layout main");
    if(complex.pending||(!sweep&&$("status").textContent!=="Map failed"))return {pending:true};
    if(complexGuide())record.source=sourceParams.toString();
    if(view==="finite")record.guide.mode=pick;
    record.settings={zoom,additional:$("additionalAnalysis").open};
    record.note=$("mode").selectedOptions[0]?.textContent||"No field selected.";
    if(complexGuide())record.note+=". Complex 1D mode. Bands and classification use the lossless reference. "+$("complexSummary").textContent;
    record.csv.push({name:"Bands, modes and field",text:planarCSV()});
  }
  record.figures??=captureFigures(root);
  record.tables??=captureTables(root);
  return record;
}
async function openProjectView(view,params,chapter,experiment){
  params.set("view",view);
  if(chapter)params.set("chapter",chapter);
  if(experiment)params.set("experiment",experiment);
  adopt(params);
  const url=new URL(location.href);
  for(const key of ["tool","group","model","solver"])url.searchParams.delete(key);
  url.hash=params.toString();
  history.pushState(null,"",url);
  if(!await openView(view,{chapter,replaceDesign:true}))throw Error($("navigationError").textContent||"Could not open this model.");
}
async function resumeProject(record){
  const {view,settings,guide}=record;
  const params=view==="2d"&&!incompatible(guide)?paramsFor(guide):new URLSearchParams(record.source);
  if(["bulk","edge","finite"].includes(view)){
    zoom=settings.zoom;
    $("zoom").textContent=zoom?"Full map":"Zoom in";
    $("additionalAnalysis").open=settings.additional;
  }
  await openProjectView(view,params,record.chapter,record.experiment);
  if(view==="2d")twoDModule.restoreProject2D(settings);
  if(view==="design")designModule.restoreDesignProject(settings);
}
installProjects({
  capture:captureProject,resume:resumeProject,incompatible,
  canExplore:({p,lambda})=>p.d1>=30&&p.d1<=400&&p.d3>=30&&p.d3<=400&&p.d2>=40&&p.d2<=220&&lambda>=700&&lambda<=2500,
  transfer:(g,view)=>{
    if(incompatible(g))throw Error(incompatible(g));
    if(view==="2d")twoDSourceKey="";
    return openProjectView(view,paramsFor(g,view==="2d"?g.mode:0),view==="docs"?"dimer":null);
  },
  fieldFile:async settings=>{
    loading2D??=load2D().catch(error=>{loading2D=null;throw error;});
    return (await loading2D).fieldCSV2D(settings);
  }
});
function materialSource(){
  const params=new URLSearchParams(location.hash.slice(1)),view=requestedView(params);
  let guide=sharedGuide(),note="Assignments apply to the shared waveguide. Manual indices remain constant with wavelength.",matched=false;
  if(view==="2d"){
    guide=twoDModule.currentGuide2D({allowInvalidMaterials:true});
    note="Applying materials clears the calculated modes. The height, solver and mesh settings stay unchanged.";
  }else if(view==="design"){
    guide=designModule.currentDesignGuide()||guide;
    note="Applying materials starts this design again from its periodic reference. Save the current result in Projects first if you need it.";
  }else if(view==="docs"&&params.get("chapter")==="dimer"){
    guide=docsModule.currentDimerGuide(cells);
    matched=true;
    note="The interactive dimer uses the spacer material for the cladding.";
  }
  return {guide,note,matched};
}
async function applyMaterials(g){
  const current=new URLSearchParams(location.hash.slice(1)),view=requestedView(current);
  const problem=incompatible(g);
  if(problem&&view!=="2d"&&view!=="design")throw Error(problem.split(" You can still")[0]);
  if(view==="docs"&&current.get("chapter")==="dimer"&&(g.lambda<700||g.lambda>2500))
    throw Error("The interactive dimer covers 700 to 2500 nm.");
  if(view==="2d"||view==="design"){
    const params=encodeGuide({...g.p,cells:g.n,mode:0,hold:"lambda",view});
    if(view==="2d")twoDModule.setSource("#"+params);
    else designModule.applyDesignMaterials(g);
    if(!problem){
      adopt(params);
      history.replaceState(null,"",viewHash(view));
    }
    $("realOnly").hidden=!hasExtinction(g.p);
    if(view==="2d")twoDSourceKey=sourceKey2D(sourceParams);
  }else{
    await openProjectView(view,paramsFor(g,0,hold),current.get("chapter"));
  }
}
installMaterials({source:materialSource,apply:applyMaterials});
if(initialError){
  history.replaceState(null,"","#view=home");
  showPanel("home");
  $("navigationError").textContent=initialError;
  $("navigationError").hidden=false;
}else openView(requestedView(url),{initial:true,chapter:url.get("chapter")});
