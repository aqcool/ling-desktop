const CORE_VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
export const LING_ENGINE_PATTERN = /^(>=)?\d+\.\d+\.\d+$/;

type LingVersionParts = {
  major: number;
  minor: number;
  patch: number;
};

export const parseLingVersion = (value: string): LingVersionParts | null => {
  const core = String(value || '').trim().replace(/^v/i, '').split(/[-+]/)[0] ?? '';
  const match = CORE_VERSION.exec(core);
  if (!match) {
    return null;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
};

export const compareLingVersions = (left: string, right: string): number => {
  const a = parseLingVersion(left);
  const b = parseLingVersion(right);
  if (!a || !b) {
    return 0;
  }
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
};

export const lingEngineMinimum = (engine: string): string | null => {
  const trimmed = engine.trim();
  if (!LING_ENGINE_PATTERN.test(trimmed)) {
    return null;
  }
  const floor = trimmed.startsWith('>=') ? trimmed.slice(2) : trimmed;
  return parseLingVersion(floor) ? floor : null;
};

export const hostMeetsLingEngine = (
  hostVersion: string,
  engine: string,
): boolean => {
  const minimum = lingEngineMinimum(engine);
  if (!minimum) {
    return false;
  }
  if (!parseLingVersion(hostVersion)) {
    return false;
  }
  return compareLingVersions(hostVersion, minimum) >= 0;
};
