const STORAGE_KEY = 'haier-mosaic-contributors-v1';
const pendingKey = 'haier-mosaic-new-contributor-v1';

function getEntries() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; } }
function saveEntries(entries) { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-24))); }
function seedAvatar(index, name = '') {
  const colors = [['#d5f0e8','#164d78'],['#ffd2b0','#823827'],['#b9cff4','#163d73'],['#f3ca81','#6a3e21'],['#c9ead4','#277259'],['#f3b9bf','#7d3150'],['#c9c2eb','#49376e'],['#aad6d6','#19616a']];
  const [bg, face] = colors[index % colors.length]; const initials = (name || ['AM','RK','TS','LN','JM','SK','AV','NP'][index % 8]).slice(0,2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><circle cx="60" cy="46" r="25" fill="#f2b58d"/><path d="M25 120c3-33 20-48 35-48s33 15 36 48" fill="${face}"/><path d="M35 43c2-22 46-31 51 1-10-9-33-15-51-1" fill="${face}"/><text x="60" y="110" text-anchor="middle" font-family="Arial" font-size="10" font-weight="700" fill="white">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
function loadImage(src) { return new Promise(resolve => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src; }); }

function setupForm() {
  const form = document.querySelector('#contribution-form'); if (!form) return;
  const photo = document.querySelector('#photo'), preview = document.querySelector('#photo-preview'), trigger = document.querySelector('#photo-trigger'), error = document.querySelector('#form-error'); let imageData = '';
  photo.addEventListener('change', () => { const file = photo.files[0]; error.textContent = ''; if (!file) return; if (file.size > 5 * 1024 * 1024) { error.textContent = 'Please choose an image smaller than 5MB.'; photo.value = ''; return; } const reader = new FileReader(); reader.onload = () => { imageData = reader.result; preview.src = imageData; preview.hidden = false; trigger.classList.add('has-image'); trigger.querySelectorAll('span').forEach(el => el.hidden = true); }; reader.readAsDataURL(file); });
  form.addEventListener('submit', e => { e.preventDefault(); const name = form.name.value.trim(); if (!name || !imageData) { error.textContent = 'Please add your name and a photo before sending.'; return; } const entry = { name, image: imageData, at: Date.now() }; const entries = getEntries(); entries.push(entry); saveEntries(entries); sessionStorage.setItem(pendingKey, JSON.stringify(entry)); window.location.href = 'wall.html'; });
}

async function drawMosaic() {
  const canvas = document.querySelector('#mosaic-canvas'); if (!canvas) return;
  const entries = getEntries(); const count = 128 + entries.length; document.querySelector('#tile-count').textContent = count;
  const width = 1400, height = 500, scale = Math.max(1, Math.min(2, devicePixelRatio || 1)); canvas.width = width * scale; canvas.height = height * scale; const ctx = canvas.getContext('2d'); ctx.scale(scale, scale);
  const sources = Array.from({length: 36}, (_, i) => seedAvatar(i)).concat(entries.map(x => x.image)); const images = (await Promise.all(sources.map(loadImage))).filter(Boolean);
  const layer = document.createElement('canvas'); layer.width = width; layer.height = height; const lctx = layer.getContext('2d'); const tileW = 24, tileH = 24, cols = Math.ceil(width/tileW), rows = Math.ceil(height/tileH);
  for (let y=0; y<rows; y++) for (let x=0; x<cols; x++) { const img = images[(x * 7 + y * 13 + (x*y)%11) % images.length]; const xx=x*tileW, yy=y*tileH; lctx.drawImage(img, xx, yy, tileW, tileH); lctx.fillStyle = 'rgba(3,23,72,.07)'; lctx.fillRect(xx,yy,tileW,tileH); lctx.strokeStyle='rgba(255,255,255,.38)'; lctx.lineWidth=.6; lctx.strokeRect(xx+.3,yy+.3,tileW-.6,tileH-.6); }
  ctx.save(); ctx.font = '900 380px Arial Black, Arial, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('Haier', width/2, height/2+7); ctx.globalCompositeOperation = 'source-in'; ctx.drawImage(layer, 0, 0); ctx.restore();
  ctx.font = '900 380px Arial Black, Arial, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(225,246,255,.35)'; ctx.lineWidth = 2; ctx.strokeText('Haier', width/2, height/2+7);
  const pending = sessionStorage.getItem(pendingKey); if (pending) { try { const item = JSON.parse(pending); const toast = document.querySelector('#celebration'); document.querySelector('#welcome-name').textContent = item.name; document.querySelector('#welcome-avatar').style.backgroundImage = `url('${item.image}')`; toast.hidden = false; sessionStorage.removeItem(pendingKey); } catch {} }
  document.querySelector('.close-celebration')?.addEventListener('click', () => document.querySelector('#celebration').hidden = true);
}
setupForm(); drawMosaic();
