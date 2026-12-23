export function chatTarget(path: string) {
  const target = /^(?:ling:\/\/|\/?)session\/([A-Za-z0-9_-]{1,128})(?:\?message=([A-Za-z0-9_-]{1,128}))?$/.exec(path);
  return target ? { jump: target[1], message: target[2] } : undefined;
}

export function chatFilePath(directory: string, href: string) {
  if (/^[a-z][\w+.-]*:/i.test(href) && !href.startsWith('file:///')) return;
  try {
    const path = decodeURIComponent(href.split(/[?#]/, 1)[0])
      .replace(/^file:\/\//, '')
      .replace(/^\.\//, '');
    const root = directory.replaceAll('\\', '/').replace(/\/$/, '') + '/';
    const local = path.startsWith(root) ? path.slice(root.length) : path;
    if (/[\0:\\]/.test(local) || local.split('/').some((p) => !p || p === '..' || p === '.')) return;
    return local;
  } catch {
    return;
  }
}
