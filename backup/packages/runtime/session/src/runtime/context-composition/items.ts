import { normalizedInstructionSources } from "../../context/sections/request-user-context.js";
import { estimateTokens } from "../../context/utils.js";
import type { SessionContext } from "../internal.js";
import type { ContextCompositionNamedSize } from "./classifier.js";

export function collectContextCompositionItems(runtime: SessionContext): {
  instructionItems: ContextCompositionNamedSize[];
} {
  return {
    instructionItems: collectInstructionItems(runtime),
  };
}

function collectInstructionItems(runtime: SessionContext): ContextCompositionNamedSize[] {
  const instructions = runtime.contextSourceSnapshot?.userInstructions;
  const items: ContextCompositionNamedSize[] = instructions
    ? normalizedInstructionSources(instructions)
        .filter((source) => source.content.trim().length > 0)
        .map((source) => sizedItem(source.filePath || source.fileName, source.content))
    : [];
  return items;
}

function sizedItem(name: string, content: string): ContextCompositionNamedSize {
  return { name, chars: content.length, tokens: estimateTokens(content) };
}
