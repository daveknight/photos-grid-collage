"use strict";
const demo = globalThis.holidayCollageDemoData;
const catalog = demo?.photos ?? globalThis.holidayCollagePhotoData;
delete globalThis.holidayCollagePhotoData;
delete globalThis.holidayCollageDemoData;
const byId = Object.fromEntries(catalog.map(photo => [photo.id, photo]));
const people = new Map(catalog.map(photo => [photo.person_id, photo.person_name]));
const inwardGazes = ["Down-right","Down","Down-left","Right","Camera","Left","Up-right","Up","Up-left"];
const tile = id => ({id, lock:false});
const defaultAdjustment = Object.freeze({x:0, y:0, zoom:100});
const defaultGlobalCrop = Object.freeze({globalX:0, globalY:0, globalZoom:100});
const globalCropControls = [["global-pan-x","globalX"],["global-pan-y","globalY"],["global-zoom","globalZoom"]];
const cropControls = {
  photoCrops: [["pan-x","x"],["pan-y","y"],["zoom","zoom"]],
  personCrops: [["person-pan-x","x"],["person-pan-y","y"],["person-zoom","zoom"]],
};
const $ = id => document.getElementById(id);
const editorKey = demo ? "holiday-collage-demo-v1" : "holiday-collage-editor-v1";
const legacySavedKey = "holiday-collage-layouts-v1";
const legacyDraftKey = "holiday-collage-draft-v1";
const backupFormat = "holiday-collage-backup";
const filters = ["person","gaze","expression","hat"];
const preferenceIds = ["photo-version","png-size",...filters];
const defaultZoomScale = .85;
let saved = [];
let pendingRestore = false;
const starterIds = demo ? demo.presets.inward : [...people.keys()].map(personId => {
  const first = catalog.find(photo => photo.person_id === personId);
  return (taggedPhoto(personId,"headwear") ?? first).id;
});
let tiles = starterIds.map(tile);
let selected = 0;
let settings = {...defaultGlobalCrop, photoCrops:{}, personCrops:{}};

function validOffset(value) {
  return Number.isFinite(value) && Math.abs(value) <= 50;
}

function validAdjustment(value) {
  return value && Number.isFinite(value.zoom) && value.zoom >= 55 && value.zoom <= 210 &&
    validOffset(value.x) && validOffset(value.y);
}

function validAdjustmentMap(map, hasKey) {
  return map && typeof map === "object" && !Array.isArray(map) &&
    Object.entries(map).every(([key, value]) => hasKey(key) && validAdjustment(value));
}

function validLayout(layout) {
  if (!layout || !Array.isArray(layout.tiles) || layout.tiles.length !== 9 ||
      !Number.isFinite(layout.globalZoom) || layout.globalZoom < 75) return false;
  const {globalX = 0, globalY = 0} = layout;
  if (!validOffset(globalX) || !validOffset(globalY)) return false;
  const version = layout.version ?? 1;
  if (![1,2,3].includes(version) || layout.globalZoom > (version === 3 ? 160 : 135)) return false;
  if (version >= 2 && (!validAdjustmentMap(layout.photoCrops, key => Object.hasOwn(byId,key)) ||
      !validAdjustmentMap(layout.personCrops, key => people.has(key)))) return false;
  const seen = new Set();
  for (const item of layout.tiles) {
    const photo = item && Number.isInteger(item.id) && byId[item.id];
    if (!photo || seen.has(photo.person_id) || typeof item.lock !== "boolean" ||
        (version === 1 && !validAdjustment(item))) return false;
    seen.add(photo.person_id);
  }
  return true;
}

function optionList(el, entries) {
  el.replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
}
optionList($("person"), [["slot","Selected person"],["any","All people"],...people]);
optionList($("gaze"), [["any","Any direction"],...["Camera","Left","Right","Up","Down","Up-left","Up-right","Down-left","Down-right","Cross-eyed"].map(value => [value,value])]);
for (const id of ["expression","hat"]) optionList($(id), [["any","Either"],["yes","Yes"],["no","No"]]);
if (demo) {
  optionList($("photo-version"), [["original","Original"]]);
  $("photo-version-control").hidden = true;
  $("collection-summary").textContent = `Demo · ${people.size} animal characters · ${catalog.length} portraits.`;
}

function clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }

function adjustmentFor(scope, key, cropSettings = settings) {
  return cropSettings[scope][key] ?? defaultAdjustment;
}

function cropFor(photo, cropSettings = settings, shot = adjustmentFor("photoCrops", photo.id, cropSettings)) {
  const person = adjustmentFor("personCrops", photo.person_id, cropSettings);
  const zoom = defaultZoomScale * cropSettings.globalZoom * shot.zoom * person.zoom / 1000000;
  const side = Math.min(photo.w, photo.h, photo.base * photo.h / zoom);
  // Offsets are measured in source-image coordinates so zoom never scales them.
  const {globalX = 0, globalY = 0} = cropSettings;
  const centerX = (photo.eyeX + (shot.x + person.x + globalX) / 100) * photo.w;
  const centerY = (photo.eyeY + (shot.y + person.y + globalY) / 100) * photo.h;
  const x = clamp(centerX - side / 2, 0, photo.w - side);
  const y = clamp(centerY - side / 2, 0, photo.h - side);
  return {x, y, side};
}

function legacyAdjustment(photo, item, globalZoom) {
  const side = Math.min(photo.w, photo.h, photo.base * photo.h / (globalZoom * item.zoom / 10000));
  const oldX = clamp(photo.cx * photo.w + item.x * side / 100 - side / 2, 0, photo.w - side);
  const oldY = clamp(photo.cy * photo.h + item.y * side / 100 - side / 2, 0, photo.h - side);
  return {
    x: 100 * ((oldX + side / 2) / photo.w - photo.eyeX),
    y: 100 * ((oldY + side / 2) / photo.h - photo.eyeY),
    zoom: item.zoom,
  };
}

function photoEdit(photo, version) {
  if (version === "original") return null;
  return photo.retouchV4 ?? photo.retouchV3 ?? photo.retouchV2 ?? photo.retouch;
}
function photoThumbnail(photo) {
  return photoEdit(photo, $("photo-version").value)?.thumb || photo.thumb;
}

function paintPhoto(frame, photo, {x,y,side} = cropFor(photo)) {
  let img = frame.firstElementChild;
  if (!img) {
    img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.draggable = false;
    frame.appendChild(img);
  }
  const version = $("photo-version").value;
  if (img.dataset.id !== String(photo.id) || img.dataset.version !== version) {
    img.src = photoThumbnail(photo);
    img.dataset.id = photo.id;
    img.dataset.version = version;
  }
  Object.assign(img.style, {width: `${100 * photo.w / side}%`, height: `${100 * photo.h / side}%`,
    left: `${-100 * x/side}%`, top: `${-100 * y/side}%`});
}

const grid = $("grid");
const swapButton = $("swap-mode");
const dragHint = $("drag-hint");
const dragFeedback = $("drag-feedback");
const cropHint = "Drag a photo to adjust its crop.";
const swapHint = "Drag one unlocked tile onto another to swap them.";
let swapMode = false;
let tileDrag = null;
let suppressDragClick = false;

function paintTilePhoto(button, item) {
  const photo = byId[item.id];
  paintPhoto(button.children[0], photo);
  button.children[1].textContent = photo.person_name;
}

function renderGrid() {
  if (tileDrag?.pan || tileDrag?.preview) {
    const wasPanning = Boolean(tileDrag.pan);
    clearTileDrag();
    if (wasPanning) renderControls();
  }
  if (!grid.children.length) {
    for (let index = 0; index < 9; index++) {
      const button = document.createElement("button");
      button.className = "cell";
      button.innerHTML = '<span class="crop-photo"></span><span class="slot-label"></span><span class="lock-mark" title="Locked" aria-hidden="true" hidden></span><span class="tile-move-handle" aria-hidden="true"></span>';
      button.addEventListener("click", () => { selected = index; renderDraft(); });
      grid.appendChild(button);
    }
  }
  Array.from(grid.children).forEach((button, index) => {
    const item = tiles[index];
    const photo = byId[item.id];
    button.dataset.movable = String(!item.lock);
    button.setAttribute("aria-pressed", index === selected);
    button.setAttribute("aria-label", `Tile ${index+1}, ${photo.person_name}, ${photo.gaze}${item.lock ? ", locked" : ""}`);
    paintTilePhoto(button, item);
    button.children[2].hidden = !item.lock;
  });
}

function gridSlot(element) {
  const cell = element?.closest(".cell");
  return Array.from(grid.children).indexOf(cell);
}
function canSwap(from, to) {
  return from !== to && tiles[from] && tiles[to] && !tiles[from].lock && !tiles[to].lock;
}
function swapTiles(from, to) {
  if (!canSwap(from,to)) return;
  const first = byId[tiles[from].id].person_name;
  const second = byId[tiles[to].id].person_name;
  [tiles[from],tiles[to]] = [tiles[to],tiles[from]];
  clearTileDrag();
  selected = to;
  renderDraft();
  say(`Swapped ${first} and ${second}.`);
  grid.children[to].focus({preventScroll:true});
}
function restoreSwapTarget(drag) {
  if (!drag.target) return;
  drag.target.classList.remove("drop-target");
  paintTilePhoto(drag.target, tiles[drag.hovered]);
}
function clearTileDrag() {
  const drag = tileDrag;
  tileDrag = null;
  if (!drag) return;
  if (drag.preview) {
    drag.preview.remove();
    drag.source.classList.remove("drag-source");
    paintTilePhoto(drag.source, tiles[drag.from]);
    restoreSwapTarget(drag);
  }
  grid.classList.remove("is-dragging");
  dragFeedback.textContent = "";
  if (drag.source.hasPointerCapture(drag.pointerId)) drag.source.releasePointerCapture(drag.pointerId);
}
function cancelTileDrag() {
  const wasPanning = Boolean(tileDrag?.pan);
  clearTileDrag();
  if (wasPanning) render();
}
swapButton.addEventListener("click", () => {
  cancelTileDrag();
  swapMode = !swapMode;
  swapButton.setAttribute("aria-pressed", swapMode);
  grid.dataset.dragMode = swapMode ? "swap" : "crop";
  dragHint.textContent = swapMode ? swapHint : cropHint;
});

function beginPhotoPan(drag, bounds) {
  selected = drag.from;
  render();
  const photo = byId[drag.item.id];
  const shot = adjustmentFor("photoCrops",photo.id);
  const person = adjustmentFor("personCrops",photo.person_id);
  const crop = cropFor(photo);
  drag.pan = {photo, shot, crop, pixelsPerPoint:crop.side / bounds.width, adjustment:shot,
    centerX:photo.eyeX + (person.x + settings.globalX) / 100,
    centerY:photo.eyeY + (person.y + settings.globalY) / 100};
}
function panOffset(origin, side, size, delta, offset, center) {
  // Start at the visible crop so dragging back from a clamped edge responds immediately.
  const next = clamp(origin - delta, 0, size - side);
  if (next === origin) return offset;
  const requested = 100 * ((next + side / 2) / size - center);
  return Math.round(10 * clamp(requested,-50,50)) / 10;
}
function previewPhotoPan(drag, event) {
  const {photo, shot, crop, pixelsPerPoint, centerX, centerY} = drag.pan;
  const x = panOffset(crop.x,crop.side,photo.w,(event.clientX - drag.startX) * pixelsPerPoint,shot.x,centerX);
  const y = panOffset(crop.y,crop.side,photo.h,(event.clientY - drag.startY) * pixelsPerPoint,shot.y,centerY);
  drag.pan.adjustment = {...shot,x,y};
  paintPhoto(drag.source.firstElementChild,photo,cropFor(photo,settings,drag.pan.adjustment));
  showCropValue("pan-x",x);
  showCropValue("pan-y",y);
}

function beginSwap(drag, bounds) {
  drag.preview = document.createElement("div");
  drag.preview.className = "tile-drag-preview";
  drag.preview.setAttribute("aria-hidden","true");
  drag.preview.style.width = `${bounds.width}px`;
  drag.preview.style.height = `${bounds.height}px`;
  drag.offsetX = drag.startX - bounds.left;
  drag.offsetY = drag.startY - bounds.top;
  drag.preview.appendChild(drag.source.firstElementChild.cloneNode(true));
  document.body.appendChild(drag.preview);
  drag.source.classList.add("drag-source");
}
function previewSwap(drag, event) {
  drag.preview.style.transform = `translate(${event.clientX - drag.offsetX}px, ${event.clientY - drag.offsetY}px)`;
  const to = gridSlot(document.elementFromPoint(event.clientX,event.clientY));
  if (drag.hovered === to) return;
  restoreSwapTarget(drag);
  drag.hovered = to;
  drag.target = canSwap(drag.from,to) ? grid.children[to] : null;
  drag.preview.hidden = Boolean(drag.target);
  if (drag.target) {
    drag.source.classList.remove("drag-source");
    drag.target.classList.add("drop-target");
    paintTilePhoto(drag.source, tiles[to]);
    paintTilePhoto(drag.target, drag.item);
    const first = byId[drag.item.id].person_name;
    const second = byId[tiles[to].id].person_name;
    dragFeedback.textContent = `Release to swap ${first} and ${second}.`;
  } else {
    drag.source.classList.add("drag-source");
    paintTilePhoto(drag.source, drag.item);
    dragFeedback.textContent = tiles[to]?.lock ? "That tile is locked." : "";
  }
}

grid.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || tileDrag) return;
  suppressDragClick = false;
  if (event.pointerType === "touch" && !event.target.closest(".tile-move-handle")) return;
  const from = gridSlot(event.target);
  if (!tiles[from] || (swapMode && tiles[from].lock)) return;
  const source = grid.children[from];
  tileDrag = {source, from, item:tiles[from], pointerId:event.pointerId,
    startX:event.clientX, startY:event.clientY};
  source.setPointerCapture(event.pointerId);
});
grid.addEventListener("pointermove", event => {
  const drag = tileDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  if (tiles[drag.from] !== drag.item) {
    cancelTileDrag();
    return;
  }
  if (!drag.preview && !drag.pan) {
    if (Math.hypot(event.clientX - drag.startX,event.clientY - drag.startY) < 6) return;
    const bounds = drag.source.getBoundingClientRect();
    if (swapMode) beginSwap(drag,bounds);
    else beginPhotoPan(drag,bounds);
    grid.classList.add("is-dragging");
    suppressDragClick = true;
  }
  if (drag.pan) previewPhotoPan(drag,event);
  else previewSwap(drag,event);
});
grid.addEventListener("pointerup", event => {
  const drag = tileDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  if (tiles[drag.from] !== drag.item) {
    cancelTileDrag();
    return;
  }
  if (drag.pan) previewPhotoPan(drag,event);
  if (drag.preview) {
    const to = gridSlot(document.elementFromPoint(event.clientX,event.clientY));
    if (canSwap(drag.from,to)) {
      swapTiles(drag.from,to);
      return;
    }
  }
  clearTileDrag();
  if (drag.pan) {
    const {shot, adjustment} = drag.pan;
    if (adjustment.x !== shot.x || adjustment.y !== shot.y) settings.photoCrops[drag.item.id] = adjustment;
    renderDraft();
  }
});
for (const eventName of ["pointercancel","lostpointercapture"]) {
  grid.addEventListener(eventName, event => {
    if (tileDrag?.pointerId === event.pointerId) cancelTileDrag();
  });
}
grid.addEventListener("click", event => {
  if (!suppressDragClick || !event.detail) return;
  event.stopPropagation();
  suppressDragClick = false;
}, true);
grid.addEventListener("keydown", event => {
  if (event.key === "Escape" && tileDrag) {
    cancelTileDrag();
    return;
  }
  if (!swapMode || tileDrag || !event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  const steps = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3};
  if (!Object.hasOwn(steps,event.key)) return;
  const from = gridSlot(event.target);
  if (from < 0) return;
  event.preventDefault();
  const step = steps[event.key];
  const to = from + step;
  if (Math.abs(step) === 1 && Math.floor(from / 3) !== Math.floor(to / 3)) return;
  swapTiles(from,to);
});

function matches(photo) {
  return ($("gaze").value === "any" || photo.gaze === $("gaze").value) &&
    ($("expression").value === "any" || photo.funny_face === $("expression").value) &&
    ($("hat").value === "any" || photo.headwear === $("hat").value);
}
function renderPhotos() {
  const current = tiles[selected];
  const person = $("person").value === "slot" ? byId[current.id].person_id : $("person").value;
  const results = catalog.filter(photo => (person === "any" || photo.person_id === person) && matches(photo));
  $("results").textContent = `${results.length} of ${catalog.length} photos${current.lock ? " · Selected tile locked" : ""}`;
  const buttons = results.map(photo => {
    const button = document.createElement("button");
    button.className = "thumb";
    button.setAttribute("aria-pressed", photo.id === current.id);
    const other = tiles.find(item => byId[item.id].person_id === photo.person_id);
    button.disabled = current.lock || (other !== current && other.lock);
    button.title = [photo.photo, photo.gaze, photo.headwear_type, photo.review_note,
      photo.glare_review === "yes" ? "Glare to review" : ""].filter(Boolean).join(" · ");
    const image = document.createElement("img");
    image.className = "photo";
    image.src = photoThumbnail(photo);
    image.alt = "";
    image.loading = "lazy";
    const label = document.createElement("strong");
    label.textContent = `${photo.person_name} · ${demo ? photo.pose : `IMG_${photo.id}`}`;
    const notes = document.createElement("small");
    notes.textContent = [photo.gaze, photo.funny_face === "yes" ? "Funny" : "",
      photo.headwear === "yes" ? "Headwear" : "", photo.glare_review === "yes" ? "Glare" : ""].filter(Boolean).join(" · ");
    button.append(image, label, notes);
    button.addEventListener("click", () => pick(photo));
    return button;
  });
  $("photos").replaceChildren(...buttons);
}
function renderControls() {
  const item = tiles[selected];
  const photo = byId[item.id];
  $("lock").setAttribute("aria-pressed", item.lock);
  $("lock").textContent = item.lock ? "Unlock selected" : "Lock selected";
  $("fill-unlocked").disabled = tiles.every(item => item.lock);
  $("crop-title").textContent = `Crop · ${photo.person_name} · ${demo ? photo.pose : `IMG_${photo.id}`}`;
  $("crop-note").textContent = [photo.headwear_type, photo.review_note,
    photo.glare_review === "yes" ? "Glare to review" : ""].filter(Boolean).join(" · ");
  $("person-crop-title").textContent = `All photos of ${photo.person_name}`;
  for (const [scope, controls] of Object.entries(cropControls)) {
    const key = scope === "photoCrops" ? photo.id : photo.person_id;
    const adjustment = adjustmentFor(scope, key);
    for (const [id, field] of controls) showCropValue(id, adjustment[field]);
  }
  for (const [id, field] of globalCropControls) showCropValue(id, settings[field]);
}
function render() { renderGrid(); renderPhotos(); renderControls(); }
function renderDraft() {
  render();
  persistDraft();
}
function say(message) { $("status").textContent = message; }

function pick(photo) {
  const current = tiles[selected];
  const other = tiles.findIndex(item => byId[item.id].person_id === photo.person_id);
  if (current.id === photo.id || current.lock || (other !== selected && tiles[other].lock)) return;
  const candidate = tiles[other];
  if (other !== selected) tiles[other] = current;
  tiles[selected] = candidate.id === photo.id ? candidate : tile(photo.id);
  renderDraft();
}
for (const id of filters) $(id).addEventListener("change", () => {
  renderPhotos();
  persistDraft();
});
$("lock").addEventListener("click", () => { tiles[selected].lock = !tiles[selected].lock; renderDraft(); });

function taggedPhoto(personId, field) {
  const options = catalog.filter(photo => photo.person_id === personId && photo[field] === "yes");
  return options.find(photo => photo.gaze === "Camera") ?? options[0];
}
function photoForFill(photo, index, kind) {
  if (kind === "random") {
    const options = catalog.filter(candidate => candidate.person_id === photo.person_id &&
      candidate.id !== photo.id && matches(candidate));
    return options[Math.floor(Math.random() * options.length)];
  }
  const preset = demo?.presets[kind];
  if (kind !== "inward") {
    if (preset) return byId[preset.find(id => byId[id].person_id === photo.person_id)];
    return taggedPhoto(photo.person_id, kind === "headwear" ? "headwear" : "funny_face");
  }
  const preferred = byId[preset?.[index]];
  if (preferred?.person_id === photo.person_id) return preferred;
  const direction = (preferred?.gaze ?? inwardGazes[index]).toLowerCase();
  const directions = new Set([direction, ...direction.split("-"), "camera"]);
  const options = catalog.filter(candidate => candidate.person_id === photo.person_id && candidate.headwear !== "yes");
  for (const gaze of directions) {
    if (photo.headwear !== "yes" && photo.gaze.toLowerCase() === gaze) return photo;
    const match = options.find(candidate => candidate.gaze.toLowerCase() === gaze);
    if (match) return match;
  }
}
function fillUnlocked(kind) {
  const unlocked = tiles.filter(item => !item.lock).length;
  if (!unlocked) {
    say("Unlock a tile to fill it.");
    return;
  }
  let changed = 0;
  const next = tiles.map((item,index) => {
    if (item.lock) return item;
    const photo = photoForFill(byId[item.id],index,kind);
    if (!photo || photo.id === item.id) return item;
    changed++;
    return tile(photo.id);
  });
  if (changed) {
    tiles = next;
    renderDraft();
    say(`Updated ${changed} of ${unlocked} unlocked tiles.`);
  } else {
    say(kind === "random" ? "No unlocked tiles have another shot matching the filters." : "The unlocked tiles already match this fill.");
  }
}
$("fill-unlocked").addEventListener("change", event => {
  const select = event.target;
  const choice = select.value;
  select.value = "";
  if (["random","headwear","inward","funny"].includes(choice)) fillUnlocked(choice);
});
function showCropValue(id, value) {
  $(id).value = value;
  $(`${id}-value`).textContent = `${Math.round(value * 10) / 10}%`;
}

for (const [id, field] of globalCropControls) {
  $(id).addEventListener("input", event => {
    const value = Number(event.target.value);
    settings[field] = value;
    showCropValue(id, value);
    renderGrid();
    persistDraft();
  });
}
for (const [scope, controls] of Object.entries(cropControls)) {
  for (const [id, field] of controls) {
    $(id).addEventListener("input", event => {
      const photo = byId[tiles[selected].id];
      const key = scope === "photoCrops" ? photo.id : photo.person_id;
      const value = Number(event.target.value);
      settings[scope][key] = {...adjustmentFor(scope,key), [field]:value};
      showCropValue(id,value);
      renderGrid();
      persistDraft();
    });
  }
}
$("reset-crop").addEventListener("click", () => {
  delete settings.photoCrops[tiles[selected].id];
  renderGrid();
  renderControls();
  persistDraft();
});
$("reset-person-crop").addEventListener("click", () => {
  delete settings.personCrops[byId[tiles[selected].id].person_id];
  renderGrid();
  renderControls();
  persistDraft();
});

function snapshot() {
  return JSON.parse(JSON.stringify({version:3, tiles, ...settings}));
}
function applyLayout(layout, activeTile = 0) {
  if (!validLayout(layout)) throw new Error("The layout must contain these nine people, one per tile.");
  tiles = layout.tiles.map(({id, lock}) => ({id, lock}));
  const version = layout.version ?? 1;
  const globalZoom = version === 3 ? layout.globalZoom : layout.globalZoom / defaultZoomScale;
  const {globalX = 0, globalY = 0} = layout;
  if (version >= 2) {
    const {photoCrops, personCrops} = JSON.parse(JSON.stringify(layout));
    settings = {globalX, globalY, globalZoom, photoCrops, personCrops};
  } else {
    const photoCrops = Object.fromEntries(layout.tiles.map(item =>
      [item.id, legacyAdjustment(byId[item.id], item, layout.globalZoom)]));
    settings = {globalX, globalY, globalZoom, photoCrops, personCrops:{}};
  }
  selected = Number.isInteger(activeTile) && activeTile >= 0 && activeTile < tiles.length ? activeTile : 0;
}
function restore(layout) {
  applyLayout(layout);
  renderDraft();
  say("Layout loaded.");
}
function showDraftStatus(message) {
  const status = $("draft-status");
  if (status.textContent !== message) status.textContent = message;
}
function draftSnapshot() {
  const preferences = Object.fromEntries(preferenceIds.map(id => [id, $(id).value]));
  return {layout:snapshot(), selected, preferences};
}
function editorBackup() {
  return {format:backupFormat, version:1, draft:draftSnapshot(), savedLayouts:saved};
}
function validSavedLayout(entry) {
  return entry && typeof entry.name === "string" && validLayout(entry.layout);
}
function parseBackup(text) {
  const backup = JSON.parse(text);
  const draft = backup?.draft;
  const preferences = draft?.preferences;
  if (!demo && ["v1","v2","v3","v4"].includes(preferences?.["photo-version"])) {
    preferences["photo-version"] = "retouched";
  }
  if (backup?.format !== backupFormat || backup.version !== 1 ||
      !validLayout(draft?.layout) || !Number.isInteger(draft.selected) ||
      draft.selected < 0 || draft.selected >= draft.layout.tiles.length ||
      !Array.isArray(backup.savedLayouts) || !backup.savedLayouts.every(validSavedLayout) ||
      !preferenceIds.every(id => Array.from($(id).options).some(option => option.value === preferences?.[id]))) {
    throw new Error("Choose a valid Holiday Collage backup JSON file.");
  }
  return backup;
}
function applyEditorBackup(backup) {
  applyLayout(backup.draft.layout,backup.draft.selected);
  for (const id of preferenceIds) $(id).value = backup.draft.preferences[id];
  saved = backup.savedLayouts;
}
function writeBackup(backup) {
  try {
    // One write keeps the restored draft and saved layouts together.
    localStorage.setItem(editorKey, JSON.stringify(backup));
    return true;
  } catch { return false; }
}
function persistEditor(changes) {
  if (pendingRestore) {
    pendingRestore = !writeBackup(editorBackup());
    return !pendingRestore;
  }
  let stored;
  try { stored = JSON.parse(localStorage.getItem(editorKey) || "null"); }
  catch {}
  const base = stored?.format === backupFormat ? stored : editorBackup();
  return writeBackup({...base, ...changes});
}
function persistDraft() {
  showDraftStatus(persistEditor({draft:draftSnapshot()})
    ? "Draft autosaved in this browser."
    : "Browser storage is unavailable. Export a backup to keep your edits.");
}
function loadEditor() {
  try {
    const state = localStorage.getItem(editorKey);
    if (state) {
      applyEditorBackup(parseBackup(state));
      showDraftStatus("Autosaved draft restored.");
      return;
    }
  } catch {
    showDraftStatus("The editor state could not be restored from this browser.");
    return;
  }
  if (demo) {
    showDraftStatus("Demo changes autosave in this browser.");
    return;
  }
  try {
    const layouts = JSON.parse(localStorage.getItem(legacySavedKey) || "[]");
    if (Array.isArray(layouts)) saved = layouts.filter(validSavedLayout);
  } catch {}
  try {
    const data = localStorage.getItem(legacyDraftKey);
    if (data) {
      const draft = JSON.parse(data);
      applyLayout(draft?.layout,draft?.selected);
      showDraftStatus("Autosaved draft restored.");
    } else {
      showDraftStatus("Crop changes autosave in this browser.");
    }
  } catch {
    showDraftStatus("The draft could not be restored from this browser.");
  }
}
function persistSaved() {
  return persistEditor({savedLayouts:saved});
}
function refreshSaved() {
  const list = $("saved-layout-list");
  const rows = saved.map((entry,index) => {
    const row = document.createElement("li");
    const open = document.createElement("button");
    open.className = "saved-name";
    open.textContent = entry.name;
    open.addEventListener("click", () => {
      restore(entry.layout);
      $("saved-layouts").close();
    });
    const remove = document.createElement("button");
    remove.className = "delete-saved";
    remove.textContent = "Delete";
    remove.setAttribute("aria-label",`Delete ${entry.name}`);
    remove.addEventListener("click", () => {
      if (!confirm(`Delete the saved layout “${entry.name}”?`)) return;
      saved.splice(index,1);
      const persisted = persistSaved();
      refreshSaved();
      $("saved-layout-status").textContent = persisted
        ? `Deleted “${entry.name}”.`
        : "Removed for this session. Browser storage could not be updated.";
      const nextRow = saved.length ? list.children[Math.min(index,saved.length-1)] : null;
      (nextRow?.firstElementChild ?? $("close-saved")).focus();
    });
    row.append(open,remove);
    return row;
  });
  if (!rows.length) {
    const empty = document.createElement("li");
    empty.textContent = "No saved collages yet.";
    rows.push(empty);
  }
  list.replaceChildren(...rows);
}
$("save").addEventListener("click", () => {
  const name = prompt("Name this collage", `Collage ${saved.length+1}`)?.trim();
  if (!name) return;
  saved.push({name, layout: snapshot()});
  if (persistSaved()) say(`Saved “${name}” in this browser.`);
  else say("Saved for this session. Use Export to keep a copy.");
});
$("open-saved").addEventListener("click", () => {
  $("saved-layout-status").textContent = "";
  refreshSaved();
  $("saved-layouts").showModal();
});
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const fileMenus = [$("export-menu"), $("import-menu")];
for (const menu of fileMenus) {
  function closeMenu() {
    menu.open = false;
    menu.firstElementChild.focus();
  }
  menu.addEventListener("click", event => {
    if (event.target.closest("button")) closeMenu();
  }, true);
  menu.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.open) {
      event.preventDefault();
      closeMenu();
    }
  });
  menu.addEventListener("focusout", event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
}
document.addEventListener("click", event => {
  for (const menu of fileMenus) {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  }
});
$("download-layout").addEventListener("click", () => {
  download(new Blob([JSON.stringify(snapshot(), null, 2)], {type:"application/json"}), "holiday-layout.json");
});
$("import-layout").addEventListener("click", () => $("layout-file").click());
$("layout-file").addEventListener("change", async () => {
  try {
    const file = $("layout-file").files[0];
    if (file) restore(JSON.parse(await file.text()));
  } catch (error) { say(error.message); }
  finally { $("layout-file").value = ""; }
});

$("export-backup").addEventListener("click", () => {
  download(new Blob([JSON.stringify(editorBackup(), null, 2)], {type:"application/json"}), "holiday-collage-backup.json");
  say("Exported a backup of the current work and all saved collages.");
});
$("import-backup").addEventListener("click", () => $("backup-file").click());
$("backup-file").addEventListener("change", async () => {
  try {
    const file = $("backup-file").files[0];
    if (!file) return;
    const backup = parseBackup(await file.text());
    if (!confirm("Restore this backup? It will replace the current collage, settings, and saved collages in this browser.")) return;
    const persisted = writeBackup(backup);
    applyEditorBackup(backup);
    pendingRestore = !persisted;
    render();
    refreshSaved();
    showDraftStatus(persisted
      ? "Restored backup saved in this browser."
      : "Backup restored for this session. Browser storage is unavailable.");
    say(`Restored the editor and ${saved.length} saved ${saved.length === 1 ? "collage" : "collages"}.`);
  } catch (error) {
    say(error instanceof SyntaxError ? "Choose a valid Holiday Collage backup JSON file." : error.message);
  } finally { $("backup-file").value = ""; }
});

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
function toBlob(canvas, mime = "image/png", quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob); else reject(new Error("Image encoding failed."));
  }, mime, quality));
}
function loadImage(src) {
  return new Promise((resolve,reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("A photo could not be loaded."));
    image.src = src;
  });
}
async function drawTile(ctx, item, cropSettings, left, top, size, version) {
  const photo = byId[item.id];
  const source = await loadImage(photo.full);
  const {x, y, side} = cropFor(photo, cropSettings);
  ctx.drawImage(source,x,y,side,side,left,top,size,size);
  const edit = photoEdit(photo, version);
  if (!edit) return;
  const clipLeft = Math.max(x,edit.x), clipTop = Math.max(y,edit.y);
  const clipRight = Math.min(x+side,edit.x+edit.width), clipBottom = Math.min(y+side,edit.y+edit.height);
  const width = clipRight-clipLeft, height = clipBottom-clipTop;
  if (width <= 0 || height <= 0) return;
  const patch = await loadImage(edit.patch);
  const scale = size/side;
  ctx.drawImage(patch,clipLeft-edit.x,clipTop-edit.y,width,height,
    left+(clipLeft-x)*scale,top+(clipTop-y)*scale,width*scale,height*scale);
}
const crcTable = Array.from({length:256}, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value >>> 0;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}
function zipFiles(files) {
  // ZIP store mode keeps the already-compressed JPEG bytes intact.
  const locals = [], directory = [];
  let position = 0, directorySize = 0;
  function header(size, fields) {
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    for (const [offset, value, width] of fields) {
      if (width === 4) view.setUint32(offset,value,true);
      else view.setUint16(offset,value,true);
    }
    return bytes;
  }
  for (const {name, bytes} of files) {
    const filename = new TextEncoder().encode(name);
    const crc = crc32(bytes);
    const size = bytes.length;
    const local = header(30, [[0,0x04034b50,4],[4,20],[12,0x21],[14,crc,4],
      [18,size,4],[22,size,4],[26,filename.length]]);
    const central = header(46, [[0,0x02014b50,4],[4,20],[6,20],[14,0x21],[16,crc,4],
      [20,size,4],[24,size,4],[28,filename.length],[42,position,4]]);
    locals.push(local,filename,bytes);
    directory.push(central,filename);
    position += local.length + filename.length + size;
    directorySize += central.length + filename.length;
  }
  const end = header(22, [[0,0x06054b50,4],[8,files.length],[10,files.length],
    [12,directorySize,4],[16,position,4]]);
  return new Blob([...locals,...directory,end],{type:"application/zip"});
}
function pngDimensions(requestedWidth, sourceTileSize) {
  if (requestedWidth === 0) {
    const gap = Math.round(sourceTileSize * .018);
    return {size:sourceTileSize, gap, width:sourceTileSize * 3 + gap * 2};
  }
  // The preset widths and gaps are multiples of three, so all tiles use whole pixels.
  const gap = Math.round(requestedWidth * .006 / 3) * 3;
  return {size:(requestedWidth - 2 * gap) / 3, gap, width:requestedWidth};
}

async function exportImages(asZip) {
  const layout = snapshot();
  const version = $("photo-version").value;
  const smallestCrop = Math.floor(Math.min(...layout.tiles.map(item => cropFor(byId[item.id], layout).side)));
  const exportButtons = [$("export-tiles"),$("export-grid")];
  exportButtons.forEach(button => button.disabled = true);
  say("Preparing images…");
  try {
    if (asZip) {
      const size = Math.min(1100, smallestCrop);
      const files = [];
      for (const [index,item] of layout.tiles.entries()) {
        const canvas = makeCanvas(size,size);
        await drawTile(canvas.getContext("2d"),item,layout,0,0,size,version);
        const blob = await toBlob(canvas,"image/jpeg",.95);
        const name = `${String(index+1).padStart(2,"0")}-${byId[item.id].person_id}-IMG_${item.id}.jpg`;
        files.push({name,bytes:new Uint8Array(await blob.arrayBuffer())});
      }
      download(zipFiles(files),"holiday-collage-tiles.zip");
      say(`Exported nine ${size} × ${size} tiles in grid order.`);
    } else {
      const {size, gap, width:gridWidth} = pngDimensions(Number($("png-size").value), smallestCrop);
      const canvas = makeCanvas(gridWidth,gridWidth);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#f4f2e9";
      ctx.fillRect(0,0,gridWidth,gridWidth);
      for (const [index,item] of layout.tiles.entries()) {
        await drawTile(ctx,item,layout,(index%3)*(size+gap),Math.floor(index/3)*(size+gap),size,version);
      }
      download(await toBlob(canvas),"holiday-collage.png");
      const detailNote = size > smallestCrop ? " Some tiles are enlarged beyond their crop resolution." : "";
      say(`Exported a ${gridWidth.toLocaleString()} × ${gridWidth.toLocaleString()} PNG.${detailNote}`);
    }
  } catch (error) { say(error.message); }
  finally { exportButtons.forEach(button => button.disabled = false); }
}
$("photo-version").addEventListener("change", renderDraft);
$("png-size").addEventListener("change", persistDraft);
$("export-tiles").addEventListener("click", () => exportImages(true));
$("export-grid").addEventListener("click", () => exportImages(false));
loadEditor();
render();
