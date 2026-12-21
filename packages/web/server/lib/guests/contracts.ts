import type { AttachMode, GuestCapability, GuestIconPack, LingManifest, PublicSocketBinding } from '@ling/sdk';
import type { GitOrigin } from './persist.js';

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export type GuestPackage = Partial<Omit<LingManifest['contributes'], 'panel' | 'background' | 'page' | 'attach' | 'statusSection' | 'iconPacks'>> & {
  id: string;
  name: string;
  icon: string;
  packageRoot: string;
  iconPacks?: GuestIconPack[];
  entry?: string;
  entryDock?: NonNullable<LingManifest['contributes']['panel']['dock']>;
  entrySize?: number;
  entryMobile?: true;
  backgroundEntry?: string;
  version?: string;
  engines?: LingManifest['engines'];
  attach?: AttachMode;
  attachEntry?: string;
  pageEntry?: string;
  pageTitle?: string;
  pageMobile?: true;
  statusEntry?: string;
  statusSource?: { path: string; interval: number };
  statusTitle?: string;
  statusHeight?: number;
  statusDefaultExpanded?: boolean;
  statusRequiresProject?: boolean;
};

export type GuestRecord = GuestPackage & {
  source?: string;
  path?: string | null;
  enabled?: boolean;
  notifyEnabled?: boolean;
  capabilityGrants?: GuestCapability[];
  gitOrigin?: GitOrigin | undefined;
  socketBindings?: PublicSocketBinding[] | undefined;
  revision?: number;
  storageId?: unknown;
  enterpriseBlocked?: GuestCapability[];
  folders?: string[] | undefined;
  update?: { version: string };
};
