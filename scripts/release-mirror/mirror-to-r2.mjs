#!/usr/bin/env node
// node scripts/release-mirror/mirror-to-r2.mjs --dir <files> --version 2.7.1 --keep 2.7.0
// Upload installers before their manifests so every download link works during publication.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
if (!process.versions.bun) await import('../../packages/web/scripts/register-server-sources.mjs');
const { compareVersions } = await import('../../packages/web/server/lib/version-order.js');

const BUCKET = process.env.LING_RELEASE_BUCKET;
const MANIFEST_PATTERN = /^latest.*\.yml$/;
const RELEASE_FILE_PATTERN = /^ling-(\d+\.\d+\.\d+)-(?:(?:mac|win|linux|\d+)-|(?:x64|arm64)\.)/;
const PREFIX = 'desktop/stable/';

/** The file names a manifest lists under `url:` and `path:`. */
export const manifestFiles = (text) => [...text.matchAll(/^\s*(?:-\s*)?(?:url|path):\s*['"]?([^'"\s]+)['"]?\s*$/gm)].map((match) => match[1]);

export const releaseVersionOf = (name) => RELEASE_FILE_PATTERN.exec(name)?.[1] ?? null;

// Keep the previous release and any release still linked by the website.
// Windows differential updates need the blockmap for every installed version.
export const planMirror = (keys, version, keep = []) => {
  const versionOfKey = (key) => releaseVersionOf(key.slice(PREFIX.length));
  const versions = [...new Set(keys.map(versionOfKey).filter(Boolean))];
  const newer = versions.filter((other) => compareVersions(other, version) > 0).sort(compareVersions);
  if (newer.length > 0) return { refuse: `the mirror already serves ${newer.at(-1)}` };
  const newestFirst = [...new Set([version, ...versions])].sort((a, b) => compareVersions(b, a));
  const kept = new Set([...newestFirst.slice(0, 2), ...keep]);
  return {
    remove: keys.filter((key) => {
      const of = versionOfKey(key);
      if (of === null || kept.has(of)) return false;
      return !key.endsWith('.blockmap');
    }),
  };
};

/**
 * Runs `run` up to `attempts` times, pausing `pauseMs` between tries, and
 * rethrows the last failure. R2 sometimes fails a multipart upload as a whole
 * (`InvalidPart` on CompleteMultipartUpload, which the AWS CLI does not retry
 * itself); uploading the same file again under the same key is safe.
 */
export const retrying = (run, { attempts = 3, pauseMs = 10_000, onRetry = () => {} } = {}) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return run();
    } catch (error) {
      if (attempt >= attempts) throw error;
      onRetry(attempt, error);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, pauseMs);
    }
  }
};

const main = () => {
  const { values: { dir, version, keep } } = parseArgs({
    options: { dir: { type: 'string' }, version: { type: 'string' }, keep: { type: 'string' } },
  });
  if (!dir || !/^\d+\.\d+\.\d+$/.test(version ?? '')) {
    throw new Error('usage: mirror-to-r2.mjs --dir <files> --version <x.y.z> [--keep <version>]');
  }
  if (!BUCKET || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(BUCKET)) throw new Error('Invalid LING_RELEASE_BUCKET');
  const accountId = process.env.R2_ACCOUNT_ID;
  if (!accountId) throw new Error('R2_ACCOUNT_ID is not set');
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
  const aws = (...args) => execFileSync('aws', [...args, '--endpoint-url', endpoint], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const upload = (name, ...options) => uploadFrom(dir, name, ...options);
  const uploadFrom = (from, name, ...options) => {
    console.log(`upload ${name}`);
    retrying(
      () => aws('s3', 'cp', path.join(from, name), `s3://${BUCKET}/${PREFIX}${name}`, '--only-show-errors', ...options),
      { onRetry: (attempt) => console.log(`upload ${name} failed (attempt ${attempt}), retrying`) },
    );
  };

  const names = readdirSync(dir);
  const manifests = names.filter((name) => MANIFEST_PATTERN.test(name));
  const files = names.filter((name) => releaseVersionOf(name) === version);
  if (manifests.length === 0 || files.length === 0) throw new Error(`no manifests or ${version} files in ${dir}`);
  for (const manifest of manifests) {
    const text = readFileSync(path.join(dir, manifest), 'utf8');
    if (!new RegExp(`^version:\\s*['"]?${version.replaceAll('.', '\\.')}['"]?\\s*$`, 'm').test(text)) throw new Error(`${manifest} is not for ${version}`);
    for (const named of manifestFiles(text)) {
      if (!files.includes(named)) throw new Error(`${manifest} names ${named}, which is not in ${dir}`);
    }
  }

  const listed = JSON.parse(aws('s3api', 'list-objects-v2', '--bucket', BUCKET, '--prefix', PREFIX, '--output', 'json') || '{}');
  const plan = planMirror((listed.Contents ?? []).map((object) => object.Key), version, keep ? [keep] : []);
  if (plan.refuse) throw new Error(`not mirroring ${version}: ${plan.refuse}`);

  // A name that carries the version never changes once uploaded.
  for (const name of files) upload(name, '--cache-control', 'public, max-age=31536000, immutable');
  for (const name of manifests) upload(name, '--cache-control', 'no-cache', '--content-type', 'text/yaml');
  const indexDir = mkdtempSync(path.join(os.tmpdir(), 'mirror-index-'));
  writeFileSync(path.join(indexDir, 'files.json'), `${JSON.stringify({ version, files }, null, 2)}\n`);
  uploadFrom(indexDir, 'files.json', '--cache-control', 'no-cache', '--content-type', 'application/json');
  for (const key of plan.remove) {
    console.log(`delete ${key}`);
    aws('s3', 'rm', `s3://${BUCKET}/${key}`, '--only-show-errors');
  }
  console.log(`Mirrored ${files.length} files and ${manifests.length} manifests of ${version} to ${PREFIX}.`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
