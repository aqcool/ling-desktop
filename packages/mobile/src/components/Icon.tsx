import copy from 'kubai-icons/line/icons/copy';
import map from 'kubai-icons/line/icons/map';
import scan from 'kubai-icons/line/icons/scan-qr';
import { SvgXml } from 'react-native-svg';
import menu from 'kubai-icons/line/icons/menu';
import folder from 'kubai-icons/line/icons/folder-open';
import phone from 'kubai-icons/line/icons/smartphone';
import mac from 'kubai-icons/line/icons/laptop';
import down from 'kubai-icons/line/icons/chevron-down';
import send from 'kubai-icons/line/icons/arrow-up';
import plus from 'kubai-icons/line/icons/plus';
import close from 'kubai-icons/line/icons/x';
import settings from 'kubai-icons/line/icons/settings';
import sparkles from 'kubai-icons/line/icons/sparkles';
import check from 'kubai-icons/line/icons/check';
import file from 'kubai-icons/line/icons/file-text';
import move from 'kubai-icons/line/icons/repeat';
import back from 'kubai-icons/line/icons/chevron-left';
import next from 'kubai-icons/line/icons/chevron-right';
import search from 'kubai-icons/line/icons/search';
import more from 'kubai-icons/line/icons/more-horizontal';
import pin from 'kubai-icons/line/icons/pin';
import unpin from 'kubai-icons/line/icons/pin-off';
import rename from 'kubai-icons/line/icons/pencil';
import archive from 'kubai-icons/line/icons/archive';
import restore from 'kubai-icons/line/icons/rotate-ccw';
import overview from 'kubai-icons/line/icons/inbox';
import usage from 'kubai-icons/line/icons/chart-pie';
import schedule from 'kubai-icons/line/icons/calendar-clock';
import pending from 'kubai-icons/line/icons/circle-alert';
import chat from 'kubai-icons/line/icons/message-circle';
import disconnect from 'kubai-icons/line/icons/wifi-off';
import reconnect from 'kubai-icons/line/icons/wifi';
import play from 'kubai-icons/line/icons/play';
import approval from 'kubai-icons/line/icons/shield-check';
import bot from 'kubai-icons/line/icons/bot';
import blocks from 'kubai-icons/line/icons/blocks';
import bell from 'kubai-icons/line/icons/bell';
import palette from 'kubai-icons/line/icons/palette';
import database from 'kubai-icons/line/icons/database';
import globe from 'kubai-icons/line/icons/globe';
import mic from 'kubai-icons/line/icons/mic';
import plug from 'kubai-icons/line/icons/plug';
import puzzle from 'kubai-icons/line/icons/puzzle';
import power from 'kubai-icons/line/icons/power';
import cpu from 'kubai-icons/line/icons/cpu';
import user from 'kubai-icons/line/icons/user';
import lock from 'kubai-icons/line/icons/lock';
import info from 'kubai-icons/line/icons/info';
import command from 'kubai-icons/line/icons/command';
import shield from 'kubai-icons/line/icons/shield';
import wand from 'kubai-icons/line/icons/wand';
import server from 'kubai-icons/line/icons/server';
import trash from 'kubai-icons/line/icons/trash';
import list from 'kubai-icons/line/icons/list';
import calendar from 'kubai-icons/line/icons/calendar';
import layers from 'kubai-icons/line/icons/layers';
import workflow from 'kubai-icons/line/icons/workflow';
import terminal from 'kubai-icons/line/icons/terminal';
import pause from 'kubai-icons/line/icons/pause';
import users from 'kubai-icons/line/icons/users';
import route from 'kubai-icons/line/icons/route';
import notebook from 'kubai-icons/line/icons/notebook';
import board from 'kubai-icons/line/icons/git-pull-request';
import compare from 'kubai-icons/line/icons/git-fork';
import branch from 'kubai-icons/line/icons/git-branch';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';

const glyphs = {
  copy,
  map,
  scan,
  bot,
  blocks,
  bell,
  palette,
  database,
  globe,
  mic,
  plug,
  puzzle,
  power,
  cpu,
  user,
  lock,
  info,
  command,
  shield,
  wand,
  server,
  trash,
  list,
  calendar,
  layers,
  workflow,
  terminal,
  pause,
  users,
  route,
  notebook,
  board,
  compare,
  branch,
  back,
  next,
  search,
  more,
  pin,
  unpin,
  rename,
  archive,
  restore,
  overview,
  usage,
  schedule,
  pending,
  chat,
  disconnect,
  reconnect,
  play,
  approval,
  menu,
  folder,
  phone,
  mac,
  down,
  send,
  plus,
  close,
  settings,
  sparkles,
  check,
  file,
  move,
};
export type IconName = keyof typeof glyphs;
export function Icon({ name, size = 19, color }: { name: IconName; size?: number; color?: string }) {
  const theme = usePalette();
  const { rtl } = useI18n();
  const glyph = glyphs[rtl && name === 'back' ? 'next' : rtl && name === 'next' ? 'back' : name];
  const paths = glyph.markup.replace(/ data-l="[^"]*"/g, '');
  return (
    <SvgXml
      width={size}
      height={size}
      color={color ?? theme.ink}
      xml={'<svg viewBox="' + glyph.viewBox + '">' + paths + '</svg>'}
    />
  );
}
