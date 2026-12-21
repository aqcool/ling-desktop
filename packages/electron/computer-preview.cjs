const { ipcRenderer } = require('electron');
const send = (action, id) => ipcRenderer.send('ling:computer-preview', action, id);

ipcRenderer.on('ling:computer-preview', (_event, { sessions, selected, reset, labels, rtl, frame }) => {
  const picture = document.querySelector('img');
  if (frame !== undefined) {
    if (picture.dataset.selected !== selected) return;
    if (frame) picture.src = frame;
    else picture.removeAttribute('src');
    return;
  }
  if (reset || picture.dataset.selected !== selected) picture.removeAttribute('src');
  document.documentElement.dir = rtl ? "rtl" : "ltr";
  picture.dataset.selected = selected;
  picture.alt = labels.waiting;
  const select = document.querySelector('select');
  select.ariaLabel = labels.switch;
  select.replaceChildren(...sessions.map(({ id, label }, index) =>
    new Option((index + 1) + ' · ' + (label || labels.waiting) + ' · ' + id.slice(-5), id, false, id === selected)));
  select.onchange = () => send('switch', select.value);
  for (const button of document.querySelectorAll('button')) {
    button.textContent = labels[button.id];
    button.onclick = () => send(button.id, selected);
  }
});
