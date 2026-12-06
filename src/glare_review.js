"use strict";
const DEFAULT_STRENGTH = 100;
const $ = id => document.getElementById(id);
const catalog = globalThis.glareReviewPhotoData;
delete globalThis.glareReviewPhotoData;
const labels = {good:"Looks good",more:"Needs more",less:"Overcorrected"};
const ratingButtons = [...document.querySelectorAll("[data-rating]")];
const photos = new Map(catalog.map(photo => [photo.id,photo]));
const storeKey = "holiday-collage-paper-retouch-feedback-v4";
let persistent = true;
let feedback = {};
try {
  const stored = JSON.parse(localStorage.getItem(storeKey) || "{}");
  for (const photo of catalog) {
    const entry = stored?.[photo.id];
    if (entry && typeof entry === "object") feedback[photo.id] = sanitize(entry);
  }
} catch { persistent = false; }
let current = catalog[0];
let visible = catalog;
let galleryButtons = new Map();
let strength = DEFAULT_STRENGTH;
let wipe = false;
let loadVersion = 0;
let pendingRender = 0;
let frame = null;
const canvas = $("adjusted-view");
const context = canvas.getContext("2d", {willReadFrequently:true});

function sanitize(entry) {
  return {
    rating: Object.hasOwn(labels, entry.rating) ? entry.rating : "",
    note: typeof entry.note === "string" ? entry.note.slice(0,1000) : "",
    strength: Number.isInteger(entry.strength) && entry.strength >= 0 && entry.strength <= 100
      ? entry.strength : DEFAULT_STRENGTH,
  };
}
function entryFor(id) { return feedback[id] || sanitize({}); }
function containsFeedback(entry) {
  return Boolean(entry.rating || entry.note.trim() || entry.strength !== DEFAULT_STRENGTH);
}
function setNotice(message) {
  $("notice").textContent = message;
}
function persist() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(feedback));
  } catch { persistent = false; }
  setNotice(persistent ? "Feedback saved in this browser." : "Feedback is in this tab. Export it before closing.");
}
function updateReview(change) {
  if (!current) return;
  const entry = sanitize({...entryFor(current.id), ...change});
  if (containsFeedback(entry)) feedback[current.id] = entry;
  else delete feedback[current.id];
  persist();
  updateProgress();
  updateControls();
  updateMarker(current.id);
}
function updateProgress() {
  const rated = Object.values(feedback).filter(entry => entry.rating).length;
  $("progress").textContent = `${rated} of ${catalog.length} rated`;
  $("export").disabled = !Object.keys(feedback).length;
}
function setRating(rating) {
  const existing = entryFor(current?.id).rating;
  updateReview({rating:existing === rating ? "" : rating});
  if (!["any","flagged","notes"].includes($("filter").value)) renderGallery();
}
function updateControls() {
  const entry = entryFor(current?.id);
  for (const button of ratingButtons) {
    button.setAttribute("aria-pressed", button.dataset.rating === entry.rating);
    button.disabled = !current;
  }
  $("strength").disabled = $("reset-strength").disabled = $("show-area").disabled = $("note").disabled = !current;
  const position = visible.indexOf(current);
  $("position").textContent = position === -1
    ? `${visible.length} matching`
    : `${position+1} / ${visible.length}`;
  $("previous").disabled = visible.length === 0 || position === 0;
  $("next").disabled = visible.length === 0 || position === visible.length - 1;
}
function matches(photo) {
  const group = $("group").value;
  const filter = $("filter").value;
  const search = $("search").value.toLowerCase().trim();
  if (group !== "all" && photo.person !== group) return false;
  if (search && !photo.filename.toLowerCase().includes(search)) return false;
  const entry = entryFor(photo.id);
  if (filter === "flagged") return photo.flagged;
  if (filter === "edge") return photo.reviewV4;
  if (filter === "pending") return entry.rating === "";
  if (filter === "notes") return Boolean(entry.note.trim());
  return filter === "any" || entry.rating === filter;
}
function updateMarker(id) {
  const card = galleryButtons.get(id);
  if (!card) return;
  const {rating,note} = entryFor(id);
  const marker = card.lastElementChild;
  marker.hidden = !rating && !note.trim();
  marker.dataset.rating = rating;
  const photo = photos.get(id);
  card.setAttribute("aria-label", [photo.filename, photo.person_name, rating ? labels[rating] : "unrated", note.trim() ? "has notes" : ""].filter(Boolean).join(", "));
}
function highlightSelection() {
  for (const [id, button] of galleryButtons) button.setAttribute("aria-current", id === current?.id);
}
function renderGallery() {
  visible = catalog.filter(matches);
  galleryButtons = new Map();
  const cards = visible.map(photo => {
    const button = document.createElement("button");
    const image = document.createElement("img");
    image.src = photo.thumb;
    image.alt = "";
    image.loading = "lazy";
    const label = document.createElement("small");
    label.textContent = photo.filename.replace(".HEIC","");
    button.title = photo.person_name;
    const marker = document.createElement("span");
    marker.className = "marker";
    marker.setAttribute("aria-hidden","true");
    const thumbnail = document.createElement("span");
    thumbnail.className = "photo-thumb";
    thumbnail.appendChild(image);
    button.append(thumbnail,label,marker);
    button.addEventListener("click", () => selectPhoto(photo));
    galleryButtons.set(photo.id, button);
    updateMarker(photo.id);
    return button;
  });
  if (!cards.length) {
    const empty = document.createElement("p");
    empty.className = "empty subtle";
    empty.textContent = "No photos match these filters.";
    cards.push(empty);
  }
  $("photo-list").replaceChildren(...cards);
  highlightSelection();
  updateControls();
}
function changeFilters() {
  renderGallery();
  if (!visible.includes(current)) selectPhoto(visible[0] || null);
}
function navigate(delta) {
  if (!visible.length) return;
  const index = visible.indexOf(current);
  const target = index === -1 ? visible[delta>0 ? 0 : visible.length-1] : visible[index+delta];
  if (!target) return;
  selectPhoto(target);
  galleryButtons.get(target.id)?.scrollIntoView({block:"nearest"});
}

function updateStrength(value) {
  strength = value;
  $("strength").value = String(value);
  $("intensity-value").textContent = `${value}%`;
  queueRender();
}
function queueRender() {
  cancelAnimationFrame(pendingRender);
  if (!frame) return;
  pendingRender = requestAnimationFrame(() => {
    context.drawImage(frame.original,0,0);
    context.globalAlpha = strength/100;
    if ($("show-area").checked) {
      frame.overlay ||= affectedOverlay(frame.original,frame.retouched);
      context.drawImage(frame.overlay,0,0);
    } else {
      context.drawImage(frame.retouched,0,0);
    }
    context.globalAlpha = 1;
  });
}
function makeLayer(original,patch) {
  const layer = document.createElement("canvas");
  layer.width = original.naturalWidth;
  layer.height = original.naturalHeight;
  const paint = layer.getContext("2d", {willReadFrequently:true});
  paint.drawImage(original,0,0);
  if (patch) paint.drawImage(patch,0,0);
  return layer;
}
function affectedOverlay(before,after) {
  const layer = document.createElement("canvas");
  layer.width = after.width;
  layer.height = after.height;
  const paint = layer.getContext("2d", {willReadFrequently:true});
  paint.drawImage(before,0,0);
  const left = paint.getImageData(0,0,layer.width,layer.height);
  paint.drawImage(after,0,0);
  const right = paint.getImageData(0,0,layer.width,layer.height);
  for (let i=0; i<right.data.length; i+=4) {
    const difference = Math.max(Math.abs(left.data[i]-right.data[i]),
      Math.abs(left.data[i+1]-right.data[i+1]),Math.abs(left.data[i+2]-right.data[i+2]));
    right.data[i] = 48;
    right.data[i+1] = 219;
    right.data[i+2] = 220;
    right.data[i+3] = difference > 5 ? 158 : 0;
  }
  paint.putImageData(right,0,0);
  return layer;
}
function renderComparison() {
  const original = frame.original;
  for (const id of ["original-view","wipe-original"]) {
    const view = $(id);
    view.width = original.width;
    view.height = original.height;
    view.getContext("2d").drawImage(original,0,0);
  }
  updateOverlay();
}
function loadPreview(src) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}
async function selectPhoto(photo) {
  current = photo;
  const version = ++loadVersion;
  frame = null;
  cancelAnimationFrame(pendingRender);
  if (context) context.clearRect(0,0,canvas.width,canvas.height);
  $("pictures").hidden = !photo;
  $("filename").textContent = photo?.filename || "No matching photo";
  $("person-label").textContent = photo ? `· ${photo.person_name}` : "";
  $("loading").textContent = photo ? "Loading the retouched preview…" : "";
  const openCopy = $("open-retouched");
  const png = photo?.retouchedV4 ?? photo?.retouchedV3 ?? photo?.retouchedV2 ?? photo?.retouched;
  openCopy.hidden = !png || typeof location === "undefined" || location.protocol !== "file:";
  if (png) openCopy.href = `local-assets/${png}`;
  const prior = $("prior-note");
  const priorDetails = photo ? [photo.v3Rating,photo.v3Note,photo.v3Strength ? `${photo.v3Strength}% strength` : ""].filter(Boolean) : [];
  prior.hidden = priorDetails.length === 0;
  prior.textContent = priorDetails.length ? `Earlier feedback · ${priorDetails.join(" · ")}` : "";
  const entry = entryFor(photo?.id);
  $("note").value = entry.note;
  updateStrength(entry.strength);
  updateControls();
  highlightSelection();
  if (!photo) return;
  if (!context) {
    $("loading").textContent = "This browser could not prepare canvas previews.";
    return;
  }
  try {
    const [original,patch] = await Promise.all([
      loadPreview(photo.image),
      loadPreview(photo.patchV4 ?? photo.patchV3 ?? photo.patchV2 ?? photo.patch),
    ]);
    if (version !== loadVersion) return;
    canvas.width = original.naturalWidth;
    canvas.height = original.naturalHeight;
    frame = {original:makeLayer(original),retouched:makeLayer(original,patch)};
    renderComparison();
    $("loading").textContent = photo.reviewV4 ? "Check the tight edge for remaining glare or small plaid changes." : "";
  } catch {
    if (version === loadVersion) $("loading").textContent = "This photo could not be prepared. Try selecting it again.";
  }
}
function setSplit(value) {
  const position = Math.max(0,Math.min(100,Math.round(value)));
  $("split").value = String(position);
  $("pictures").style.setProperty("--split", `${position}%`);
}
function setMode(compareWithWipe) {
  wipe = compareWithWipe;
  $("pictures").classList.toggle("wipe",wipe);
  $("side-mode").setAttribute("aria-pressed",!wipe);
  $("wipe-mode").setAttribute("aria-pressed",wipe);
  $("split-control").hidden = !wipe;
}
function updateOverlay() {
  $("adjusted-label").textContent = $("show-area").checked ? "Affected area" : "Retouched";
  queueRender();
}
function pointSplit(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  setSplit(100*(event.clientX-rect.left)/rect.width);
}
function csvField(value) {
  let text = String(value);
  if (/^\s*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"','""') + '"';
}
function feedbackCsv() {
  const rows = [["source_filename","person","feedback","strength_percent","note","person_name"]];
  for (const photo of catalog) {
    const entry = feedback[photo.id];
    if (entry && containsFeedback(entry)) {
      rows.push([photo.filename, photo.person, labels[entry.rating] || "", entry.strength, entry.note.trim(), photo.person_name]);
    }
  }
  return "\uFEFF" + rows.map(row => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}
function exportFeedback() {
  const blob = new Blob([feedbackCsv()],{type:"text/csv;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "paper_retouch_feedback.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),10000);
  setNotice("Feedback CSV exported.");
}

$("group").replaceChildren(new Option("All people","all"),
  ...Array.from(new Map(catalog.map(photo => [photo.person, photo.person_name])),
    ([id, name]) => new Option(name, id)));
for (const id of ["group","filter"]) $(id).addEventListener("change",changeFilters);
$("search").addEventListener("input",changeFilters);
$("previous").addEventListener("click",() => navigate(-1));
$("next").addEventListener("click",() => navigate(1));
for (const button of ratingButtons) button.addEventListener("click",() => setRating(button.dataset.rating));
$("note").addEventListener("input",() => updateReview({note:$("note").value}));
$("note").addEventListener("blur",() => {
  if ($("filter").value === "notes") renderGallery();
});
$("strength").addEventListener("input",() => updateStrength(Number($("strength").value)));
$("strength").addEventListener("change",() => updateReview({strength}));
$("reset-strength").addEventListener("click",() => {
  updateStrength(DEFAULT_STRENGTH);
  updateReview({strength:DEFAULT_STRENGTH});
});
$("show-area").addEventListener("change",updateOverlay);
$("side-mode").addEventListener("click",() => setMode(false));
$("wipe-mode").addEventListener("click",() => setMode(true));
$("split").addEventListener("input",event => setSplit(Number(event.target.value)));
$("wipe-target").addEventListener("pointerdown",event => {
  if (!wipe || event.button !== 0) return;
  event.currentTarget.setPointerCapture(event.pointerId);
  pointSplit(event);
});
$("wipe-target").addEventListener("pointermove",event => {
  if (wipe && event.currentTarget.hasPointerCapture(event.pointerId)) pointSplit(event);
});
$("export").addEventListener("click",exportFeedback);
document.addEventListener("keydown",event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.target.closest("input, textarea, select, button, [contenteditable]")) return;
  const keys = {"1":"good","2":"more","3":"less"};
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    navigate(event.key === "ArrowRight" ? 1 : -1);
  } else if (current && Object.hasOwn(keys,event.key)) setRating(keys[event.key]);
});
setSplit(50);
updateProgress();
renderGallery();
selectPhoto(current);
galleryButtons.get(current.id)?.scrollIntoView({block:"nearest"});
