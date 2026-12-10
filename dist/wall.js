const canvas = document.querySelector('#mosaic-canvas');
const ctx = canvas.getContext('2d');
const tile = 64;
const specialCapacity = 130, regularCapacity = 670;
let cols, rows, slots, specialSlots, regularSlots;
// Trim the transparent margins while preserving the existing wall-logo size.
const logo = new Image(); logo.src = 'omaxe-wall-logo.png';
const logoCrop = {x: 40, y: 190, width: 2090, height: 360};
const logoOpacity = .4, logoTileOpacity = .2;
const tagline = 'Turning dreams into reality';
let photos = [], known = new Map(), queue = [], busy = false, first = true, revealLogo = false, activeId = null, activeAnimation = null, refreshing = false, refreshAgain = false;
function logoBounds() {
  const width = Math.min(canvas.width * .88, canvas.height * 1.8);
  const height = width * logoCrop.height / logoCrop.width;
  const taglineGap = height * .15;
  const taglineHeight = height * .32;
  const groupHeight = height + taglineGap + taglineHeight;
  return {
    left: (canvas.width - width) / 2,
    top: (canvas.height - groupHeight) / 2,
    width,
    height,
    taglineY: (canvas.height - groupHeight) / 2 + height + taglineGap + taglineHeight * .72,
    taglineSize: taglineHeight
  };
}
function specialRegion() {
  const bounds = logoBounds();
  const width = canvas.width;
  const height = bounds.height * ((541 - 198) / logoCrop.height + .12);
  // The logo crop includes a small transparent top margin; extend the tiles to
  // the visible logo edge so that margin does not leave another empty strip.
  const bottom = bounds.top + bounds.height * (198 - logoCrop.y) / logoCrop.height;
  return {left: 0,
    top: bounds.top - height, width, height: bottom - (bounds.top - height)};
}
function layout() {
  // Keep any existing legacy slots visible if the wall previously exceeded 670 regular users.
  const regularSlotCount = Math.max(regularCapacity, ...photos.filter(p => !p.special && Number.isInteger(p.slot)).map(p => p.slot + 1));
  // Keep enough regular slots while reserving the special portrait area.
  let gridCapacity = specialCapacity + regularSlotCount;
  do {
    cols = Math.max(1, Math.round(Math.sqrt(gridCapacity * innerWidth / innerHeight)));
    rows = Math.ceil(gridCapacity / cols);
    canvas.width = cols * tile; canvas.height = rows * tile;
    const area = specialRegion(), bounds = logoBounds();
    slots = Array.from({length: cols * rows}, (_, i) => ({x: (i % cols) * tile, y: Math.floor(i / cols) * tile, width: tile, height: tile, i}));
    regularSlots = slots.filter(p => {
      const outsideSpecial = p.x + p.width <= area.left || p.x >= area.left + area.width || p.y + p.height <= area.top || p.y >= bounds.top;
      // Every part of the wall, including the logo area, receives portraits.
      return outsideSpecial;
    });
    gridCapacity += 100;
  } while (regularSlots.length < regularSlotCount);

  const area = specialRegion(), specialCols = 26, specialRows = 5;
  const width = area.width / specialCols, height = area.height / specialRows;
  specialSlots = Array.from({length: specialCapacity}, (_, i) => ({
    x: area.left + (i % specialCols) * width,
    y: area.top + Math.floor(i / specialCols) * height,
    width, height, i
  }));
  // Sample the whole screen, including its edges, for the regular slots.
  // Then interleave the positions so early arrivals spread across the wall.
  const available = regularSlots;
  const distributed = Array.from({length: regularSlotCount}, (_, i) =>
    available[Math.floor(i * (available.length - 1) / (regularSlotCount - 1))]);
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  let stride = Math.floor(regularSlotCount * .61);
  while (gcd(stride, regularSlotCount) !== 1) stride++;
  regularSlots = Array.from({length: regularSlotCount}, (_, i) =>
    distributed[(i * stride) % regularSlotCount]);
  render();
}
function position(photo) {
  return (photo.special ? specialSlots : regularSlots)[photo.slot];
}
function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  function drawBrand() {
    if (!logo.complete || !logo.naturalWidth) return;
    const bounds = logoBounds();
    const opacity = revealLogo ? 1 : logoOpacity;
    ctx.save(); ctx.globalAlpha = opacity;
    ctx.drawImage(logo, logoCrop.x, logoCrop.y, logoCrop.width, logoCrop.height, bounds.left, bounds.top, bounds.width, bounds.height);
    ctx.fillStyle = '#c7c7c7';
    ctx.font = `italic 700 ${Math.max(18, bounds.taglineSize)}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const textWidth = ctx.measureText(tagline).width;
    ctx.translate(canvas.width / 2, bounds.taglineY);
    ctx.scale(bounds.width / textWidth, 1);
    ctx.fillText(tagline, 0, 0);
    ctx.restore();
  }
  const waiting = new Set(queue.map(p => p.id));
  const visible = p => { const pos = position(p); return pos && p.img?.complete && p.img.naturalWidth && p.id !== activeId && !waiting.has(p.id); };
  const drawPhoto = (target, p) => {
    const pos = position(p), img = p.img;
    if (p.special) {
      // Fit the entire original portrait, accounting for the canvas scaling to the screen.
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width / canvas.width || 1, scaleY = rect.height / canvas.height || 1;
      const scale = Math.min(pos.width * scaleX / img.naturalWidth, pos.height * scaleY / img.naturalHeight);
      const width = img.naturalWidth * scale / scaleX, height = img.naturalHeight * scale / scaleY;
      // Fill each tile with a softened image backdrop while keeping the complete
      // undistorted portrait visible in the foreground.
      const cover = Math.max(pos.width * scaleX / img.naturalWidth, pos.height * scaleY / img.naturalHeight) * 1.15;
      const backgroundWidth = img.naturalWidth * cover / scaleX, backgroundHeight = img.naturalHeight * cover / scaleY;
      target.save();
      target.beginPath(); target.rect(pos.x, pos.y, pos.width, pos.height); target.clip();
      target.fillStyle = '#e9e3d9'; target.fillRect(pos.x, pos.y, pos.width, pos.height);
      target.filter = 'blur(8px)';
      target.drawImage(img, pos.x + (pos.width - backgroundWidth) / 2, pos.y + (pos.height - backgroundHeight) / 2, backgroundWidth, backgroundHeight);
      target.restore();
      target.drawImage(img, pos.x + (pos.width - width) / 2, pos.y + (pos.height - height) / 2, width, height);
    } else {
      const size = Math.min(img.width, img.height);
      target.drawImage(img, (img.width-size)/2, (img.height-size)/2, size, size, pos.x, pos.y, pos.width, pos.height);
    }
  };
  const bounds = logoBounds();
  const regularPhotos = photos.filter(p => !p.special && visible(p));
  // Keep normal tiles vivid, while the same tiles fade underneath the logo.
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, canvas.width, canvas.height);
  ctx.rect(bounds.left, bounds.top, bounds.width, bounds.height);
  ctx.clip('evenodd');
  regularPhotos.forEach(p => drawPhoto(ctx, p));
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(bounds.left, bounds.top, bounds.width, bounds.height); ctx.clip();
  ctx.globalAlpha = logoTileOpacity;
  regularPhotos.forEach(p => drawPhoto(ctx, p));
  ctx.restore();
  photos.filter(p => p.special && visible(p)).forEach(p => drawPhoto(ctx, p));
  drawBrand();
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
    first = false; layout(); drain();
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
