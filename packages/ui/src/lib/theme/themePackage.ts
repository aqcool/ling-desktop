import { z } from 'zod';
import { isDesktopLocalOriginActive } from '@/lib/desktop';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { generateUuid } from '@/lib/uuid';
import type { Theme } from '@/types/theme';
import { compactTheme, parseThemeDefinition, type ThemeDefinition } from './definition';
import { ThemeImportError } from './importErrors';

const THEME_PACKAGE_EXTENSION = '.octheme';
const MAX_THEME_PACKAGE_BYTES = 48 * 1024 * 1024;

type PackageInput = Blob | { url: string };

export interface ThemePackageSource {
  package: PackageInput;
  digest: string;
  replace: { id: string; revision: string } | null;
}

const errorBody = z.object({
  error: z.enum(['invalid', 'conflict', 'locked', 'changed', 'size', 'source', 'download', 'save']),
  name: z.string().optional(),
});

const inspection = z.object({
  theme: z.unknown(),
  digest: z.string().min(1),
  conflict: z.object({ id: z.string(), name: z.string(), locked: z.boolean(), revision: z.string() }).nullable(),
});

export const isThemePackageSource = <Definition extends object>(value: Definition | ThemePackageSource): value is ThemePackageSource => 'package' in value;

export const isThemePackageFile = (name: string): boolean => name.toLowerCase().endsWith(THEME_PACKAGE_EXTENSION);

const credentials = (): RequestCredentials => (isDesktopLocalOriginActive() ? 'omit' : 'include');

function postPackage(source: PackageInput, fields: Record<string, string>): Promise<Response> {
  if (source instanceof Blob) {
    if (source.size > MAX_THEME_PACKAGE_BYTES) throw new ThemeImportError('size');
    return runtimeFetch(`/api/config/themes/package?${new URLSearchParams(fields).toString()}`, {
      method: 'POST',
      credentials: credentials(),
      headers: { 'Content-Type': 'application/octet-stream', Accept: 'application/json' },
      body: source,
    });
  }
  return runtimeFetch('/api/config/themes/package/from-url', {
    method: 'POST',
    credentials: credentials(),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ url: source.url, ...fields }),
  });
}

export function sendThemePackage(request: ThemePackageSource): Promise<Response> {
  return postPackage(request.package, request.replace
    ? { digest: request.digest, replace: request.replace.id, revision: request.replace.revision }
    : { digest: request.digest });
}

export async function inspectThemePackage(source: PackageInput) {
  let response: Response;
  try {
    response = await postPackage(source, { mode: 'inspect' });
  } catch (error) {
    if (error instanceof ThemeImportError) throw error;
    throw new ThemeImportError('save');
  }
  if (!response.ok) throw await themePackageError(response);
  const parsed = inspection.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ThemeImportError('save');
  return parsed.data;
}

export async function themePackageError(response: Response): Promise<ThemeImportError> {
  const body = errorBody.safeParse(await response.json().catch(() => null));
  if (!body.success) return new ThemeImportError('save');
  return new ThemeImportError(body.data.error, body.data.name ?? null);
}

export async function downloadThemePackage(themeId: string) {
  const response = await runtimeFetch(`/api/config/themes/${encodeURIComponent(themeId)}/package`, { credentials: credentials() });
  if (!response.ok) throw new Error('export');
  const file = new File([await response.blob()], `${themeId}${THEME_PACKAGE_EXTENSION}`, { type: 'application/zip' });
  return { file, revision: response.headers.get('X-Theme-Revision') };
}

export function copyTheme(theme: Theme) {
  const source = compactTheme(theme);
  source.metadata.id = `custom-${generateUuid()}`;
  return source;
}

export async function createThemeFile(theme: ThemeDefinition, assets: Record<string, Uint8Array> = {}) {
  const { zipSync, strToU8 } = await import('fflate');
  const bytes = zipSync({ ...assets, 'theme.json': strToU8(JSON.stringify(theme)) }, { level: 0 });
  return new File([bytes.slice()], `${theme.metadata.id}.octheme`, { type: 'application/zip' });
}

export async function readThemeForEditing(theme: Theme, edit: boolean) {
  const id = theme.metadata.id;
  const { file, revision } = await downloadThemePackage(id);
  if (file.size > MAX_THEME_PACKAGE_BYTES) throw new ThemeImportError('size');

  const { unzipSync, strFromU8 } = await import('fflate');
  let remaining = MAX_THEME_PACKAGE_BYTES;
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) => {
      remaining -= entry.originalSize;
      if (remaining < 0) throw new ThemeImportError('size');
      return entry.compression === 0 && entry.size === entry.originalSize &&
        (entry.name === `${id}.json` || /^[^./\\][^/\\]*\.(png|jpe?g|webp|woff2?|ttf|otf)$/i.test(entry.name));
    },
  });
  const source = parseThemeDefinition(JSON.parse(strFromU8(entries[`${id}.json`])));
  delete entries[`${id}.json`];
  if (source.metadata.id !== id || (theme.background?.image && !source.background?.image)
    || (theme.fontFiles?.ui && !source.fontFiles?.ui) || (theme.fontFiles?.code && !source.fontFiles?.code)) {
    throw new ThemeImportError('changed');
  }
  const replace = edit && revision ? { id, revision } : null;
  if (!replace) source.metadata.id = `custom-${generateUuid()}`;
  return { source, assets: entries, replace };
}
