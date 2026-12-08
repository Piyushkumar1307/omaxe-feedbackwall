const canvas = document.querySelector('#mosaic-canvas');
const ctx = canvas.getContext('2d');
const tile = 64;
const specialCapacity = 130, regularCapacity = 800, totalCapacity = specialCapacity + regularCapacity;
let cols, rows, slots, specialSlots, regularSlots;
// Trim the transparent margins while preserving the existing wall-logo size.
const logo = new Image(); logo.src = 'omaxe-wall-logo.png';
const blueMask = new Image(); blueMask.src = 'omaxe-blue-mask.png';
const specialCanvas = document.createElement('canvas');
const specialCtx = specialCanvas.getContext('2d');
const logoCrop = {x: 40, y: 190, width: 2090, height: 360};
let photos = [], known = new Map(), queue = [], busy = false, first = true, revealLogo = false, activeId = null, activeAnimation = null, refreshing = false, refreshAgain = false;
function logoBounds() {
  const width = Math.min(canvas.width * .88, canvas.height * 1.8);
  const height = width * logoCrop.height / logoCrop.width;
  return {left: (canvas.width - width) / 2, top: (canvas.height - height) / 2, width, height};
}
function specialRegion() {
  const bounds = logoBounds();
  const width = bounds.width;
  const height = bounds.height * (541 - 198) / logoCrop.height;
  const gap = bounds.height * .12;
  return {left: bounds.left,
    top: bounds.top - gap - height, width, height};
}
function layout() {
  // Keep enough regular slots while reserving the special portrait area.
  let gridCapacity = totalCapacity;
  do {
    cols = Math.max(1, Math.round(Math.sqrt(gridCapacity * innerWidth / innerHeight)));
    rows = Math.ceil(gridCapacity / cols);
    canvas.width = cols * tile; canvas.height = rows * tile;
    const area = specialRegion(), bounds = logoBounds();
    // Avoid assigning a regular portrait wholly to the red mark or white letters.
    let maskPixels = null;
    if (blueMask.complete && blueMask.naturalWidth) {
      specialCanvas.width = canvas.width; specialCanvas.height = canvas.height;
      specialCtx.drawImage(blueMask, logoCrop.x, logoCrop.y, logoCrop.width, logoCrop.height, bounds.left, bounds.top, bounds.width, bounds.height);
      maskPixels = specialCtx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    slots = Array.from({length: cols * rows}, (_, i) => ({x: (i % cols) * tile, y: Math.floor(i / cols) * tile, width: tile, height: tile, i}));
    regularSlots = slots.filter(p => {
      const outsideSpecial = p.x + p.width <= area.left || p.x >= area.left + area.width || p.y + p.height <= area.top || p.y >= bounds.top;
      const cx = Math.floor(p.x + p.width / 2), cy = Math.floor(p.y + p.height / 2);
      const insideLogo = cx >= bounds.left && cx < bounds.left + bounds.width && cy >= bounds.top && cy < bounds.top + bounds.height;
      const visibleOnLogo = !insideLogo || (maskPixels && maskPixels[(cy * canvas.width + cx) * 4 + 3] > 128);
      return outsideSpecial && visibleOnLogo;
    });
    gridCapacity += 100;
  } while (regularSlots.length < regularCapacity);

  const area = specialRegion(), specialCols = 26, specialRows = 5;
  const width = area.width / specialCols, height = area.height / specialRows;
  specialSlots = Array.from({length: specialCapacity}, (_, i) => ({
    x: area.left + (i % specialCols) * width,
    y: area.top + Math.floor(i / specialCols) * height,
    width, height, i
  }));
  // Sample the whole screen, including its edges, for exactly 800 regular slots.
  // Then interleave the positions so early arrivals spread across the wall.
  const available = regularSlots;
  const distributed = Array.from({length: regularCapacity}, (_, i) =>
    available[Math.floor(i * (available.length - 1) / (regularCapacity - 1))]);
  regularSlots = Array.from({length: regularCapacity}, (_, i) =>
    distributed[(i * 487) % regularCapacity]);
  render();
}
function position(photo) {
  return (photo.special ? specialSlots : regularSlots)[photo.slot];
}
function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  function drawLogo() {
    if (!logo.complete || !logo.naturalWidth) return;
    const bounds = logoBounds();
    ctx.save(); ctx.globalAlpha = revealLogo ? 1 : .4;
    ctx.drawImage(logo, logoCrop.x, logoCrop.y, logoCrop.width, logoCrop.height, bounds.left, bounds.top, bounds.width, bounds.height);
    ctx.restore();
  }
  drawLogo();
  // Strengthen the blue part independently of the red mark.
  if (!revealLogo && logo.complete && logo.naturalWidth) {
    const bounds = logoBounds();
    const x = bounds.left + bounds.width * (444 - logoCrop.x) / logoCrop.width;
    const y = bounds.top + bounds.height * (198 - logoCrop.y) / logoCrop.height;
    const width = bounds.width * (2122 - 444) / logoCrop.width;
    const height = bounds.height * (541 - 198) / logoCrop.height;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, width, height); ctx.clip();
    ctx.globalAlpha = .5;
    ctx.drawImage(logo, logoCrop.x, logoCrop.y, logoCrop.width, logoCrop.height, bounds.left, bounds.top, bounds.width, bounds.height);
    ctx.restore();
  }
  const waiting = new Set(queue.map(p => p.id));
  const visible = p => { const pos = position(p); return pos && p.img?.complete && p.img.naturalWidth && p.id !== activeId && !waiting.has(p.id); };
  const drawPhoto = (target, p) => {
    const pos = position(p), img = p.img, size = Math.min(img.width, img.height);
    target.drawImage(img, (img.width-size)/2, (img.height-size)/2, size, size, pos.x, pos.y, pos.width, pos.height);
  };
  const bounds = logoBounds();
  const regularPhotos = photos.filter(p => !p.special && visible(p));
  // Draw regular portraits at full opacity outside the logo.
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, canvas.width, canvas.height);
  ctx.rect(bounds.left, bounds.top, bounds.width, bounds.height);
  ctx.clip('evenodd');
  regularPhotos.forEach(p => drawPhoto(ctx, p));
  ctx.restore();
  // On the logo, retain the blue-only mask and softer portrait opacity.
  if (!revealLogo && blueMask.complete && blueMask.naturalWidth) {
    if (specialCanvas.width !== canvas.width || specialCanvas.height !== canvas.height) {
      specialCanvas.width = canvas.width; specialCanvas.height = canvas.height;
    }
    specialCtx.clearRect(0, 0, canvas.width, canvas.height);
    specialCtx.globalCompositeOperation = 'source-over';
    regularPhotos.forEach(p => drawPhoto(specialCtx, p));
    specialCtx.globalCompositeOperation = 'destination-in';
    specialCtx.drawImage(blueMask, logoCrop.x, logoCrop.y, logoCrop.width, logoCrop.height, bounds.left, bounds.top, bounds.width, bounds.height);
    specialCtx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalAlpha = .25;
    ctx.drawImage(specialCanvas, 0, 0);
    ctx.restore();
  }
  photos.filter(p => p.special && visible(p)).forEach(p => drawPhoto(ctx, p));
}
logo.onload = layout;
blueMask.onload = layout;
async function animate(photo) {
  const pos = position(photo); if (!pos) return;
  if (!photo.img?.naturalWidth) return;
  activeId = photo.id; render();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { activeId = null; render(); return; }
  const card = photo.img.cloneNode(); card.className = 'arrival-photo'; card.alt = ''; document.body.append(card);
  try {
    const rect = canvas.getBoundingClientRect(), size = Math.min(360, innerWidth*.62, innerHeight*.55);
    const x = rect.left + (pos.x + pos.width/2)/canvas.width*rect.width, y = rect.top + (pos.y + pos.height/2)/canvas.height*rect.height;
    const anim = card.animate([
      {left:'50%',top:'50%',width:size+'px',height:size+'px',opacity:0,transform:'translate(-50%,-50%) scale(.55)',offset:0,easing:'cubic-bezier(.2,.8,.2,1.25)'},
      {left:'50%',top:'50%',width:size+'px',height:size+'px',opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:400/3250},
      {left:'50%',top:'50%',width:size+'px',height:size+'px',opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:2400/3250,easing:'cubic-bezier(.65,0,.25,1)'},
      {left:x+'px',top:y+'px',width:pos.width/canvas.width*rect.width+'px',height:pos.height/canvas.height*rect.height+'px',opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:1}
    ],{duration:3250,fill:'forwards'});
    activeAnimation = anim;
    await anim.finished;
  } finally { activeAnimation = null; card.remove(); activeId = null; render(); }
}
async function drain() { if (busy) return; busy = true; try { while(queue.length) { try { await animate(queue.shift()); } catch (e) { if (e.name !== 'AbortError') console.error('Photo animation failed', e); } } } finally { busy = false; render(); } }
async function refresh() {
  if (refreshing) { refreshAgain = true; return; }
  refreshing = true;
  try {
    const response = await fetch('/api/photos', {cache:'no-store'}); if (!response.ok) return;
    const data = await response.json();
    const currentIds = new Set(data.map(p => p.id));
    queue = queue.filter(p => currentIds.has(p.id));
    if (activeId !== null && !currentIds.has(activeId)) activeAnimation?.cancel();
    const previous = new Map(photos.map(p => [p.id, p]));
    photos = await Promise.all(data.map(async p => {
      const cached = previous.get(p.id);
      if (cached && cached.updated === p.updated && cached.img?.naturalWidth) return {...p, image: cached.image, img: cached.img};
      const load = src => new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = src; });
      let img;
      try { img = await load(p.image); }
      catch { try { img = await load(p.localImage); p.image = p.localImage; } catch { img = null; } }
      return {...p,img};
    }));
    photos.forEach(p => { if (!first && known.get(p.id) !== p.updated) queue.push(p); known.set(p.id,p.updated); });
    first = false; render(); drain();
  } catch (e) { console.error('Wall connection unavailable', e); }
  finally { refreshing = false; if (refreshAgain) { refreshAgain = false; refresh(); } }
}
async function updateReveal() { try { const response = await fetch('/api/reveal', {cache:'no-store'}); const state = await response.json(); if (revealLogo !== state.revealed) { revealLogo = state.revealed; render(); } } catch (e) { console.error(e); } }
async function watchChanges() {
  let token = '';
  while (true) {
    try {
      const response = await fetch('/api/changes?since=' + encodeURIComponent(token), {cache:'no-store'});
      if (!response.ok) throw new Error('Change notifications unavailable');
      const next = (await response.json()).token;
      if (next !== token) { token = next; refresh(); updateReveal(); }
    } catch (e) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      refresh(); updateReveal();
    }
  }
}
layout(); window.addEventListener('resize', layout);
updateReveal(); refresh(); watchChanges();
