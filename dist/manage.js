const list = document.querySelector('#user-list');
const status = document.querySelector('#manage-status');
const search = document.querySelector('#search-users');
const filter = document.querySelector('#filter-users');
let users = [];

function display() {
  const query = search.value.trim().toLocaleLowerCase();
  const visible = users.filter(user => user.name.toLocaleLowerCase().includes(query) && (filter.value === 'all' || (filter.value === 'special') === !!user.special));
  list.replaceChildren();
  status.textContent = users.length ? `${visible.length} of ${users.length} guests` : 'The wall is empty.';
  if (users.length && !visible.length) status.textContent = 'No guests match your search.';
  for (const user of visible) {
    const card = document.createElement('article'); card.className = 'user-card';
    const img = document.createElement('img'); img.src = user.image; img.alt = ''; img.loading = 'lazy';
    img.onerror = () => { if (img.getAttribute('src') !== user.localImage) img.src = user.localImage; };
    const info = document.createElement('div'); info.className = 'user-info';
    const name = document.createElement('strong'); name.textContent = user.name;
    const kind = document.createElement('span'); kind.textContent = user.special ? 'Special user' : 'Guest';
    info.append(name, kind);
    const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Remove';
    button.addEventListener('click', async () => {
      if (!confirm(`Remove ${user.name} from the wall?`)) return;
      button.disabled = true;
      try {
        const response = await fetch(`/api/photos/${user.id}`, {method: 'DELETE'});
        if (!response.ok && response.status !== 404) throw new Error('Could not remove this guest. Please try again.');
        users = users.filter(item => item.id !== user.id); display();
      } catch (error) { status.textContent = error.message || 'Could not connect to the wall.'; button.disabled = false; }
    });
    card.append(img, info, button); list.append(card);
  }
}
async function refresh() {
  try { const response = await fetch('/api/photos', {cache:'no-store'}); if (!response.ok) throw new Error(); users = await response.json(); display(); }
  catch { status.textContent = 'Could not load guests. Please check the connection and refresh.'; }
}
search.addEventListener('input', display); filter.addEventListener('change', display); refresh();
