const { ipcRenderer } = require('electron');
const channel = 'ling:computer-permission';

ipcRenderer.on(channel, (_, { title, permission, appName, instruction, reveal, icon, rtl }) => {
  const helper = document.getElementById('helper');
  const settings = document.getElementById('settings');
  const finder = document.getElementById('finder');
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  document.querySelector('h1').textContent = title;
  document.querySelector('p').textContent = instruction;
  settings.querySelector('span').textContent = permission;
  helper.querySelector('img').src = icon;
  helper.querySelector('bdi').textContent = appName;
  helper.title = reveal;
  finder.textContent = reveal;
  let dragged = false;
  helper.onpointerdown = () => { dragged = false; };
  helper.ondragstart = (event) => {
    event.preventDefault();
    dragged = true;
    ipcRenderer.send(channel, 'drag');
  };
  finder.onclick = () => ipcRenderer.send(channel, 'reveal');
  helper.onclick = (event) => { if (!dragged || !event.detail) finder.click(); };
  settings.onclick = () => ipcRenderer.send(channel, 'settings');
});
