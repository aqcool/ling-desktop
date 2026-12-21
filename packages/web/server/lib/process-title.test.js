import { describe, expect, it } from 'vitest';

import { PROCESS_TITLES, titledExecutable } from './process-title.js';

describe('the executable a long-lived process starts from', () => {
  const app = 'C:\\Users\\me\\AppData\\Local\\Programs\\Ling\\Ling.exe';

  it('is the named copy the Windows installer links next to the app, so Task Manager shows the name', () => {
    const seen = [];
    const exists = (file) => { seen.push(file); return true; };
    expect(titledExecutable(PROCESS_TITLES.openCode, app, 'win32', exists)).toBe('C:\\Users\\me\\AppData\\Local\\Programs\\Ling\\OpenCode.exe');
    expect(titledExecutable(PROCESS_TITLES.server, app, 'win32', exists)).toBe('C:\\Users\\me\\AppData\\Local\\Programs\\Ling\\Ling Server.exe');
    expect(seen).toHaveLength(2);
  });

  it('falls back to the app itself where no named copy exists, and elsewhere than Windows', () => {
    expect(titledExecutable(PROCESS_TITLES.git, app, 'win32', () => false)).toBe(app);
    expect(titledExecutable(PROCESS_TITLES.git, '/opt/Ling/ling', 'linux', () => true)).toBe('/opt/Ling/ling');
  });

  it('on macOS is the app\'s helper stub, a background process Activity Monitor names by its title', () => {
    const main = '/Applications/Ling.app/Contents/MacOS/Ling';
    const helper = '/Applications/Ling.app/Contents/Frameworks/Ling Helper.app/Contents/MacOS/Ling Helper';
    expect(titledExecutable(PROCESS_TITLES.server, main, 'darwin', (file) => file === helper)).toBe(helper);
    expect(titledExecutable(PROCESS_TITLES.openCode, helper, 'darwin', () => true)).toBe(helper);
    expect(titledExecutable(PROCESS_TITLES.server, main, 'darwin', () => false)).toBe(main);
    expect(titledExecutable(PROCESS_TITLES.server, '/usr/local/bin/node', 'darwin', () => true)).toBe('/usr/local/bin/node');
  });
});
