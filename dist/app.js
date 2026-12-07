function loadImage(src) { return new Promise(resolve => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src; }); }
function encodePhoto(canvas) {
  // Keep enough detail for the large arrival animation while staying under the upload limit.
  let quality = .92, data = canvas.toDataURL('image/jpeg', quality);
  while (data.length > 2800000 && quality > .76) {
    quality -= .04;
    data = canvas.toDataURL('image/jpeg', quality);
  }
  while (data.length > 2800000) {
    const smaller = document.createElement('canvas');
    smaller.width = Math.max(1, Math.round(canvas.width * .8));
    smaller.height = Math.max(1, Math.round(canvas.height * .8));
    smaller.getContext('2d').drawImage(canvas, 0, 0, smaller.width, smaller.height);
    canvas = smaller; data = canvas.toDataURL('image/jpeg', quality);
  }
  return data;
}
async function resizePhoto(file) {
  const source = URL.createObjectURL(file);
  const image = await loadImage(source); URL.revokeObjectURL(source);
  if (!image) return null;
  const scale = Math.min(1, 1920 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas'); canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return encodePhoto(canvas);
}
function setupForm() {
  const form = document.querySelector('#contribution-form'); if (!form) return;
  const preview = document.querySelector('#photo-preview'), trigger = document.querySelector('#photo-trigger'), error = document.querySelector('#form-error');
  const cameraView = document.querySelector('#camera-view'), video = document.querySelector('#camera-video');
  const welcome = document.querySelector('#welcome-screen'), capture = document.querySelector('#capture-screen'), confirmation = document.querySelector('#confirmation-screen');
  const photoInput = document.querySelector('#photo');
  let imageData = '', stream = null, cameraRequest = 0;
  function stopCamera() { cameraRequest++; if (stream) stream.getTracks().forEach(track => track.stop()); stream = null; video.srcObject = null; cameraView.hidden = true; form.classList.remove('camera-open'); }
  function showPhoto(data) { imageData = data; preview.src = data; preview.hidden = false; trigger.classList.add('has-image'); trigger.querySelectorAll('span').forEach(el => el.hidden = true); error.textContent = ''; }
  photoInput?.addEventListener('change', async () => {
    const file = photoInput.files?.[0]; error.textContent = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { error.textContent = 'Please select an image file.'; photoInput.value = ''; return; }
    if (file.size > 5 * 1024 * 1024) { error.textContent = 'Please choose an image smaller than 5MB.'; photoInput.value = ''; return; }
    const photo = await resizePhoto(file);
    if (!photo) { error.textContent = 'We could not read that image. Please try another one.'; return; }
    showPhoto(photo);
  });
  trigger.addEventListener('click', () => photoInput?.click());
  trigger.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); photoInput?.click(); } });
  document.querySelector('#choose-photo')?.addEventListener('click', () => photoInput?.click());
  document.querySelector('#start-camera').addEventListener('click', async () => {
    stopCamera(); const request = cameraRequest; error.textContent = '';
    if (!navigator.mediaDevices?.getUserMedia) { error.textContent = 'Camera access is unavailable. Please use a secure connection.'; return; }
    try { const nextStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); if (request !== cameraRequest) { nextStream.getTracks().forEach(track => track.stop()); return; } stream = nextStream; video.srcObject = stream; cameraView.hidden = false; form.classList.add('camera-open'); await video.play(); }
    catch { stopCamera(); error.textContent = 'Could not open the camera. Please allow camera access and try again.'; }
  });
  document.querySelector('#begin-capture').addEventListener('click', () => { welcome.hidden = true; capture.hidden = false; document.querySelector('#start-camera').click(); });
  document.querySelector('#go-home').addEventListener('click', () => { stopCamera(); form.reset(); imageData = ''; preview.hidden = true; preview.removeAttribute('src'); trigger.classList.remove('has-image'); trigger.querySelectorAll('span').forEach(el => el.hidden = false); error.textContent = ''; confirmation.hidden = true; welcome.hidden = false; document.querySelector('#begin-capture').focus(); });
  document.querySelector('#cancel-camera').addEventListener('click', stopCamera);
  document.querySelector('#capture-photo').addEventListener('click', () => {
    if (!video.videoWidth || !video.videoHeight) { error.textContent = 'Please wait for the camera to start.'; return; }
    // Match the centered square visible in the live preview and on the wall.
    const side = Math.min(video.videoWidth, video.videoHeight);
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = Math.min(1920, side);
    const ctx = canvas.getContext('2d'); ctx.translate(canvas.width, 0); ctx.scale(-1, 1);
    ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    showPhoto(encodePhoto(canvas)); stopCamera();
  });
  window.addEventListener('pagehide', stopCamera);
  form.addEventListener('submit', async e => {
    e.preventDefault(); const name = document.querySelector('#name').value.trim();
    if (!name || !imageData) { error.textContent = 'Please add your name and a photo before sending.'; return; }
    const submit = form.querySelector('button[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true; error.textContent = '';
    try {
      const response = await fetch('/api/photos', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name, image: imageData, captureVersion: 3, special: location.pathname.endsWith('permanent-photo.html')}) });
      const result = await response.json().catch(() => ({})); if (!response.ok) throw new Error(result.error || 'The wall could not accept your photo. Please try again.'); stopCamera();
      capture.hidden = true; confirmation.hidden = false;
      const confirmationText = document.querySelector('#confirmation-copy');
      if (confirmationText) confirmationText.textContent = result.replaced ? 'Your photo has been updated on the wall.' : 'Your photo has been sent to the wall.';
      document.querySelector('#confirmation-title').focus();
    } catch (err) { error.textContent = err instanceof TypeError ? 'Could not connect to the wall. Check that the app is running and try again.' : (err.message || 'Could not send your photo. Please try again.'); }
    finally { submit.disabled = false; }
  });
}

setupForm();
