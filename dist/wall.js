const canvas = document.querySelector('#mosaic-canvas');
const ctx = canvas.getContext('2d');
const tile = 64;
const specialCapacity = 130, regularCapacity = 800, totalCapacity = specialCapacity + regularCapacity;
let cols, rows, slots, specialSlots, regularSlots;
// Trim the transparent margins while preserving the existing wall-logo size.
const logo = new Image(); logo.src = 'omaxe-wall-logo.png';
const logoCrop = {x: 40, y: 190, width: 2090, height: 360};
let photos = [], known = new Map(), queue = [], busy = false, first = true, revealLogo = false, activeId = null, activeAnimation = null, refreshing = false, refreshAgain = false;
function logoBounds() {
  const width = Math.min(canvas.width * .88, canvas.height * 1.8);
  const height = width * logoCrop.height / logoCrop.width;
  return {left: (canvas.width - width) / 2, top: (canvas.height - height) / 2, width, height};
}
function layout() {
  cols = Math.max(1, Math.round(Math.sqrt(totalCapacity * innerWidth / innerHeight)));
  rows = Math.ceil(totalCapacity / cols);
  canvas.width = cols * tile; canvas.height = rows * tile;
  slots = Array.from({length: cols * rows}, (_, i) => ({x: (i % cols) * tile, y: Math.floor(i / cols) * tile, i}));
  const bounds = logoBounds(), right = bounds.left + bounds.width, bottom = bounds.top + bounds.height;
  // Reserve the nearest complete cells outside the actual logo, never over it.
  const candidates = slots.filter(p => p.x + tile <= bounds.left || p.x >= right || p.y + tile <= bounds.top || p.y >= bottom).sort((a,b) => {
    const distance = p => {
      const dx = Math.max(bounds.left - (p.x + tile), p.x - right, 0);
      const dy = Math.max(bounds.top - (p.y + tile), p.y - bottom, 0);
      return dx * dx + dy * dy;
    };
    return distance(a) - distance(b) || a.i - b.i;
  });
  specialSlots = candidates.slice(0, specialCapacity);
  // If the last portrait starts a lone row, fill a gap beside the frame instead.
  const frame = new Set(specialSlots.slice(0, -1).map(p => p.i));
  const neighbors = p => {
    const col = p.x / tile, row = p.y / tile;
    const horizontal = Number(col > 0 && frame.has(p.i - 1)) + Number(col < cols - 1 && frame.has(p.i + 1));
    const vertical = Number(row > 0 && frame.has(p.i - cols)) + Number(row < rows - 1 && frame.has(p.i + cols));
    return {horizontal, score: horizontal * 2 + vertical};
  };
  const last = specialSlots[specialSlots.length - 1];
  if (last && !neighbors(last).horizontal) {
    let best = last, score = neighbors(last).score;
    for (const candidate of candidates.slice(specialCapacity)) {
      const neighbor = neighbors(candidate);
      if (neighbor.horizontal && neighbor.score > score) { best = candidate; score = neighbor.score; }
    }
    specialSlots[specialSlots.length - 1] = best;
  }
  const reserved = new Set(specialSlots.map(p => p.i));
  regularSlots = slots.filter(p => !reserved.has(p.i));
  // Spread early arrivals across the wall while keeping ordering deterministic.
  regularSlots.sort((a, b) => ((a.i * 487) % slots.length) - ((b.i * 487) % slots.length) || a.i - b.i);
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
  if (!revealLogo) drawLogo();
  const waiting = new Set(queue.map(p => p.id));
  photos.forEach(p => { const pos = position(p); if (!pos || !p.img?.complete || !p.img.naturalWidth || p.id === activeId || waiting.has(p.id)) return; const img = p.img, s = Math.min(img.width,img.height); ctx.drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,pos.x,pos.y,tile,tile); });
  if (revealLogo) drawLogo();
}
logo.onload = layout;
async function animate(photo) {
  const pos = position(photo); if (!pos) return;
  if (!photo.img?.naturalWidth) return;
  activeId = photo.id; render();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { activeId = null; render(); return; }
  const card = photo.img.cloneNode(); card.className = 'arrival-photo'; card.alt = ''; document.body.append(card);
  try {
    const rect = canvas.getBoundingClientRect(), size = Math.min(360, innerWidth*.62, innerHeight*.55);
    const x = rect.left + (pos.x + tile/2)/canvas.width*rect.width, y = rect.top + (pos.y + tile/2)/canvas.height*rect.height;
    const anim = card.animate([
      {left:'50%',top:'50%',width:size+'px',height:size+'px',opacity:0,transform:'translate(-50%,-50%) scale(.55)',offset:0,easing:'cubic-bezier(.2,.8,.2,1.25)'},
      {left:'50%',top:'50%',width:size+'px',height:size+'px',opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:400/3250},
      {left:'50%',top:'50%',width:size+'px',height:size+'px',opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:2400/3250,easing:'cubic-bezier(.65,0,.25,1)'},
      {left:x+'px',top:y+'px',width:tile/canvas.width*rect.width+'px',height:tile/canvas.height*rect.height+'px',opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:1}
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
