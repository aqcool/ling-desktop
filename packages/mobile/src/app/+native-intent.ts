import { chatTarget } from '@/lib/chatLinks';
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const target = chatTarget(path);
  return target ? '/?jump=' + target.jump + (target.message ? '&message=' + target.message : '') : path;
}
