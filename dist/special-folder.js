const folderInput = document.querySelector('#folder-input');
const filesInput = document.querySelector('#files-input');
const list = document.querySelector('#folder-list');
const status = document.querySelector('#folder-status');
const upload = document.querySelector('#upload-folder');
let items = [], busy = false, cloudTimer = null;

function selectFiles(files) {
  if (busy) return;
  if (cloudTimer) { clearTimeout(cloudTimer); cloudTimer = null; }
  for (const item of items) if (item.preview) URL.revokeObjectURL(item.preview);
  const images = Array.from(files).filter(file => !file.name.startsWith('.') && (file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)));
  items = images.map(file => ({file, name: file.name.replace(/\.[^.]+$/, '').trim().replace(/\s+/g, ' '), preview: URL.createObjectURL(file), state: 'Ready'}));
  const counts = new Map();
  for (const item of items) { const key = item.name.toLocaleLowerCase(); counts.set(key, (counts.get(key) || 0) + 1); }
  for (const item of items) {
    if (!item.name || item.name.length > 80) item.error = 'Use a filename with a name of 1–80 characters.';
    else if (counts.get(item.name.toLocaleLowerCase()) > 1) item.error = 'Duplicate name — rename one file before uploading.';
  }
  render();
}

function render() {
  list.replaceChildren();
  for (const item of items) {
    const row = document.createElement('li'); row.className = 'folder-row';
    const img = document.createElement('img'); img.src = item.preview; img.alt = ''; img.loading = 'lazy';
    const details = document.createElement('div'); details.className = 'folder-details';
    const name = document.createElement('strong'); name.textContent = item.name || '(empty filename)';
    const filename = document.createElement('span'); filename.textContent = item.file.webkitRelativePath || item.file.name;
    const state = document.createElement('span'); state.className = item.error ? 'folder-error' : 'folder-state'; state.textContent = item.error || item.state;
    details.append(name, filename, state); row.append(img, details); list.append(row);
  }
  const errors = items.filter(item => item.error).length;
  const saved = items.filter(item => item.saved).length;
  status.textContent = !items.length ? 'No photos selected.' : errors ? `${items.length} photos selected. Fix ${errors} filename or upload error${errors === 1 ? '' : 's'} before retrying.` : busy ? `Uploading: ${saved} of ${items.length} saved.` : saved === items.length ? `${saved} photos saved to the wall.` : `${items.length} photos selected. Review the names before uploading.`;
  upload.disabled = busy || !items.length || items.some(item => item.error && !item.retryable) || saved === items.length;
  upload.textContent = busy ? 'Uploading…' : saved ? 'Retry remaining photos' : 'Upload special users';
  folderInput.disabled = filesInput.disabled = busy;
}

async function updateCloudStatus(attempt = 0) {
  const pending = items.filter(item => item.saved && !item.cloud);
  if (!pending.length) return;
  try {
    const response = await fetch('/api/photos', {cache: 'no-store'});
    if (!response.ok) throw new Error();
    const photos = await response.json();
    for (const item of pending) {
      const match = photos.find(photo => photo.id === item.id);
      if (match && /^https:\/\/res\.cloudinary\.com\//.test(match.image)) { item.cloud = true; item.state = 'Saved to wall and Cloudinary'; }
      else if (attempt >= 10) item.state = 'Saved to wall; Cloudinary upload pending';
    }
    render();
  } catch { if (attempt >= 10) { pending.forEach(item => { item.state = 'Saved to wall; Cloudinary status unavailable'; }); render(); } }
  if (attempt < 10 && items.some(item => item.saved && !item.cloud)) cloudTimer = setTimeout(() => updateCloudStatus(attempt + 1), 3000);
}

async function uploadFiles() {
  if (busy || !items.length || items.some(item => item.error && !item.retryable)) return;
  busy = true; render();
  for (const item of items) {
    if (item.saved) continue;
    item.error = ''; item.retryable = false; item.state = 'Preparing photo…'; render();
    try {
      const image = await resizePhoto(item.file);
      if (!image) throw new Error('Could not read this image. Try another format.');
      item.state = 'Saving to wall…'; render();
      const response = await fetch('/api/photos', {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({name:item.name, image, special:true, captureVersion:3})});
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not save this photo.');
      item.id = result.id; item.saved = true; item.state = result.replaced ? 'Updated on wall; Cloudinary pending' : 'Saved to wall; Cloudinary pending';
    } catch (error) { item.error = error.message || 'Could not connect to the wall.'; item.retryable = true; }
    render();
  }
  busy = false; render(); updateCloudStatus();
}
folderInput.addEventListener('change', () => selectFiles(folderInput.files));
filesInput.addEventListener('change', () => selectFiles(filesInput.files));
upload.addEventListener('click', uploadFiles);
