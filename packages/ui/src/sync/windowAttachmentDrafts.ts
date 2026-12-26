import type { AttachedFile } from '@/stores/types/sessionTypes';
import { z } from 'zod';

const STORE = 'drafts';
const USAGE = 'usage';
const MAX_BYTES = 128 * 1024 * 1024;
const MAX_DRAFTS = 50;
const usageSchema = z.array(z.object({ key: z.string(), bytes: z.number(), savedAt: z.number() }));
const SAVED_AT = 'savedAt';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const recordSchema = z.object({
    savedAt: z.number(),
    deleted: z.boolean().optional(),
    files: z.array(z.looseObject({
        id: z.string(), file: z.instanceof(File), dataUrl: z.string(), mimeType: z.string(),
        filename: z.string(), size: z.number(), source: z.enum(['local', 'server', 'vscode']),
        serverPath: z.string().optional(), vscodePath: z.string().optional(), vscodeSource: z.enum(['file', 'selection']).optional(),
        agentPath: z.string().optional(), sourceDocumentId: z.string().optional(), draftAttachmentId: z.string().optional(),
        saveOnSend: z.boolean().optional(), saveCopyOnSend: z.boolean().optional(),
        original: z.object({ mimeType: z.string(), dataUrl: z.string(), saveOnSend: z.boolean().optional() }).optional(),
    })),
});
let database: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
    if (database) return database;
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('ling-window-attachment-drafts', 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE).createIndex(SAVED_AT, SAVED_AT);
        request.onsuccess = () => {
            request.result.onversionchange = () => {
                request.result.close();
                database = undefined;
            };
            resolve(request.result);
        };
        request.onerror = () => reject(request.error);
    });
    database = opening.catch((error) => {
        database = undefined;
        throw error;
    });
    return database;
}

export function trimDraftUsage(usage: z.infer<typeof usageSchema>, now: number) {
    let bytes = 0;
    const keep: typeof usage = [];
    const drop: string[] = [];
    for (const row of [...usage].sort((a, b) => b.savedAt - a.savedAt)) {
        if (row.savedAt < now - MAX_AGE_MS || keep.length >= MAX_DRAFTS || bytes + row.bytes > MAX_BYTES) {
            drop.push(row.key);
        } else {
            keep.push(row);
            bytes += row.bytes;
        }
    }
    return { keep, drop };
}

export type WindowAttachmentEdit = { clear: boolean; files: ReadonlyMap<string, AttachedFile | null> };

export async function discardWindowAttachmentDraft(key: string): Promise<void> {
    if (!('indexedDB' in globalThis)) return;
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite');
        const store = transaction.objectStore(STORE);
        const usage = store.get(USAGE);
        usage.onsuccess = () => {
            const rows = usageSchema.safeParse(usage.result).data ?? [];
            store.put(rows.filter((row) => row.key !== key), USAGE);
        };
        store.put({ files: [], deleted: true, savedAt: Date.now() }, key);
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
    });
}

export async function saveWindowAttachmentDrafts(drafts: ReadonlyMap<string, WindowAttachmentEdit>): Promise<void> {
    if (!('indexedDB' in globalThis) || !drafts.size) return;
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite');
        const store = transaction.objectStore(STORE);
        const expired = store.index(SAVED_AT).openKeyCursor(IDBKeyRange.upperBound(Date.now() - MAX_AGE_MS, true));
        expired.onsuccess = () => {
            const cursor = expired.result;
            if (!cursor) return;
            store.delete(cursor.primaryKey);
            cursor.continue();
        };
        const usage = store.get(USAGE);
        const updated: z.infer<typeof usageSchema> = [];
        let remaining = drafts.size;
        const finish = () => {
            if (--remaining) return;
            const unchanged = (usageSchema.safeParse(usage.result).data ?? []).filter((row) => !drafts.has(row.key));
            const { keep, drop } = trimDraftUsage([...updated, ...unchanged], Date.now());
            for (const key of drop) store.delete(key);
            store.put(keep, USAGE);
        };
        for (const [key, edit] of drafts) {
            const request = store.get(key);
            request.onsuccess = () => {
                const stored = recordSchema.safeParse(request.result).data;
                if (stored?.deleted) return finish();
                const files = new Map<string, AttachedFile>(!edit.clear && stored && stored.savedAt >= Date.now() - MAX_AGE_MS
                    ? stored.files.map((file) => [file.id, file]) : []);
                const idsByName = new Map([...files.values()].map((file) => [file.filename.toLowerCase(), file.id]));
                for (const [id, file] of edit.files) {
                    const current = files.get(id);
                    if (current) idsByName.delete(current.filename.toLowerCase());
                    if (!file) {
                        files.delete(id);
                        continue;
                    }
                    const name = file.filename.toLowerCase();
                    const previousId = idsByName.get(name);
                    if (previousId && previousId !== id) files.delete(previousId);
                    idsByName.set(name, id);
                    files.set(id, file);
                }
                if (files.size) {
                    const savedAt = Date.now();
                    const list = [...files.values()];
                    const bytes = list.reduce((sum, file) =>
                        sum + file.file.size + file.dataUrl.length + (file.original?.dataUrl.length ?? 0), 0);
                    updated.push({ key, savedAt, bytes });
                    if (bytes <= MAX_BYTES) store.put({ files: list, savedAt }, key);
                } else store.delete(key);
                finish();
            };
        }
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
    });
}

export async function readWindowAttachmentDraft(key: string): Promise<AttachedFile[]> {
    if (!('indexedDB' in globalThis)) return [];
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const request = db.transaction(STORE).objectStore(STORE).get(key);
        request.onsuccess = () => {
            const record = recordSchema.safeParse(request.result).data;
            resolve(record && record.savedAt >= Date.now() - MAX_AGE_MS ? record.files : []);
        };
        request.onerror = () => reject(request.error);
    });
}
