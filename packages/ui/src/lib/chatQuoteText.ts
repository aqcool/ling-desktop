import { z } from 'zod';

export type ChatQuoteAnchor = {
    text: string;
    prefix: string;
    suffix: string;
    start: number;
    page?: { partId: string; kind?: 'ui' };
};

export const chatQuoteAnchorSchema = z.object({
    text: z.string(),
    prefix: z.string(),
    suffix: z.string(),
    start: z.number(),
    page: z.object({ partId: z.string(), kind: z.literal('ui').optional() }).optional(),
});

export const CHAT_QUOTE_CONTEXT_LENGTH = 32;
export const MAX_OCCURRENCES = 200;

export function hasContextAt(stream: string, anchor: ChatQuoteAnchor, index: number): boolean {
    const end = index + anchor.text.length;
    const before = stream.slice(Math.max(0, index - anchor.prefix.length), index);
    const after = stream.slice(end, Math.min(stream.length, end + anchor.suffix.length));
    return anchor.prefix.endsWith(before) && anchor.suffix.startsWith(after);
}

export function locateChatQuote(stream: string, anchor: ChatQuoteAnchor): number | null {
    if (!anchor.text) return null;
    if ((anchor.prefix || anchor.suffix) && Number.isSafeInteger(anchor.start) && anchor.start >= 0 &&
        stream.startsWith(anchor.text, anchor.start) && hasContextAt(stream, anchor, anchor.start)) {
        return anchor.start;
    }
    const occurrences: number[] = [];
    for (let index = stream.indexOf(anchor.text); index !== -1 && occurrences.length < MAX_OCCURRENCES; index = stream.indexOf(anchor.text, index + 1)) {
        occurrences.push(index);
    }
    if (occurrences.length <= 1) return occurrences[0] ?? null;
    if (!anchor.prefix && !anchor.suffix) return null;

    const inContext = occurrences.filter((index) => hasContextAt(stream, anchor, index));
    if (inContext.length === 0) return null;
    return inContext.reduce((best, index) => (
        Math.abs(index - anchor.start) < Math.abs(best - anchor.start) ? index : best
    ));
}

export function quoteAt(stream:string,start:number,end:number):ChatQuoteAnchor {
    return {
        text:stream.slice(start,end),
        prefix:stream.slice(Math.max(0,start-CHAT_QUOTE_CONTEXT_LENGTH),start),
        suffix:stream.slice(end,end+CHAT_QUOTE_CONTEXT_LENGTH),
        start,
    };
}
