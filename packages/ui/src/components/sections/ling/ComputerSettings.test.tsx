import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { I18nProvider } from '@/lib/i18n';
import { ComputerSettings } from './ComputerSettings';

test('session changes update the list without rechecking permissions', async () => {
  const page = new Window({ url: 'http://localhost/' });
  const globals = {
    window: page, document: page.document, Element: page.Element, HTMLElement: page.HTMLElement,
    Event: page.Event, CustomEvent: page.CustomEvent, localStorage: page.localStorage,
    Node: page.Node, ResizeObserver: page.ResizeObserver, IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previous = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  Object.assign(globalThis, globals);
  const status = {
    platform: 'darwin', enabled: true, ready: true, accessibilityLabel: 'Device Control and Data Access',
    accessibility: false, screen: false, sessions: [],
  };
  let reads = 0;
  Object.assign(page, { __LING_DESKTOP__: { invoke: async () => { reads++; return { ...status }; } } });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.body);
  try {
    await act(async () => root.render(<I18nProvider><ComputerSettings /></I18nProvider>));
    expect(document.body.textContent).toContain(status.accessibilityLabel);
    const refresh = async () => {
      await act(async () => { page.dispatchEvent(new page.Event('ling:computer-permissions')); });
      return document.querySelectorAll('[role="status"]').length;
    };
    status.accessibility = true;
    expect(await refresh()).toBe(1);
    status.screen = true;
    expect(await refresh()).toBe(2);
    const before = reads;
    await act(async () => {
      page.dispatchEvent(new page.CustomEvent('ling:computer-sessions', { detail: [{ id: 'a', label: 'Calculator' }] }));
    });
    expect(document.body.textContent).toContain('Calculator');
    expect(reads).toBe(before);
    status.accessibility = false;
    expect(await refresh()).toBe(1);
  } finally {
    act(() => root.unmount());
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    await page.happyDOM.close();
  }
});
