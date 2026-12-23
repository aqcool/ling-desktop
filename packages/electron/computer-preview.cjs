const { ipcRenderer } = require('electron');
const send = (action, key) => ipcRenderer.send('ling:computer-preview', action, key);
const cards = new Map();
const shape = process.platform !== 'win32' && new ResizeObserver(() => {
  const bounds = Array.from(document.querySelectorAll('.window, nav'), (node) => node.getBoundingClientRect());
  if (process.platform === 'darwin') {
    // Fit the native window to the stack and its shadow without disabling clicks.
    const rtl = document.documentElement.dir === 'rtl';
    const width = Math.max(...bounds.map((rect) => rtl ? rect.right : innerWidth - rect.left));
    const height = Math.max(...bounds.map((rect) => rect.bottom));
    send('fit', { width: Math.ceil(width) + 12, height: Math.ceil(height) + 20 });
    return;
  }
  const rects = bounds.map(({ x, y, width, height }) => {
    return { x: Math.floor(x) - 8, y: Math.floor(y) - 8, width: Math.ceil(width) + 16, height: Math.ceil(height) + 20 };
  });
  send('shape', rects);
});

function updateFrame(key, frame) {
  const picture = cards.get(key);
  if (!picture) return;
  if (frame) picture.src = frame;
  else picture.removeAttribute('src');
}

ipcRenderer.on('ling:computer-preview', (_event, { turn, windows, stack, labels, rtl, key, frame }) => {
  if (frame !== undefined) return updateFrame(key, frame);
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  const selected = stack[0].key;
  const select = document.querySelector('select');
  select.parentElement.hidden = windows.length <= stack.length;
  select.parentElement.querySelector('span').textContent = windows.length + ' ▾';
  select.parentElement.title = select.ariaLabel = labels.switch;
  select.replaceChildren(...windows.map(({ key, label }, index) =>
    new Option((index + 1) + ' · ' + label, key, false, key === selected)));
  select.onchange = () => send('switch', select.value);

  cards.clear();
  if (shape) shape.disconnect();
  document.querySelector('section').replaceChildren(...stack.map(({ key, frame }) => {
    const name = windows.find((item) => item.key === key).label;
    const card = document.createElement(key === selected ? 'div' : 'button');
    card.className = 'window';
    card.ariaLabel = name;
    if (key === selected) card.role = 'img';
    else card.onclick = () => send('switch', key);
    const picture = document.createElement('img');
    picture.alt = '';
    picture.draggable = false;
    const caption = document.createElement('span');
    caption.dir = 'auto';
    caption.textContent = name;
    card.append(picture, caption);
    if (shape) shape.observe(card);
    cards.set(key, picture);
    updateFrame(key, frame);
    return card;
  }));
  for (const button of document.querySelectorAll('nav button')) {
    button.textContent = labels[button.id];
    button.onclick = () => send(button.id, button.id === 'stop' ? turn : selected);
  }
  if (shape) shape.observe(document.querySelector('nav'));
});

// Transparent margins belong to the chat. Forward motion so the stack can become clickable again.
if (process.platform === 'win32') {
  let passthrough = false;
  window.addEventListener('mousemove', (event) => {
    const outside = !event.target.closest('.window, nav');
    if (outside === passthrough) return;
    passthrough = outside;
    send('passthrough', outside);
  });
}
