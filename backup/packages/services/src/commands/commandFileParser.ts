import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import type { CommandConfig } from "@ling/shared";
import { stringify } from "yaml";

export function parseCommand(content: string) {
  const { frontmatter, body } = parseFrontmatter<Record<string, unknown>>(content);
  return {
    prompt: body,
    content: body,
    description: typeof frontmatter.description === "string" ? frontmatter.description : undefined,
    argumentHint:
      typeof frontmatter["argument-hint"] === "string" ? frontmatter["argument-hint"] : undefined,
  };
}

export function serializeCommand(config: CommandConfig, previous = "") {
  const { frontmatter } = parseFrontmatter<Record<string, unknown>>(previous);
  const fields = {
    ...frontmatter,
    description: config.description?.trim() || undefined,
    "argument-hint": config.argumentHint?.trim() || undefined,
  };
  if (!config.prompt.trim()) throw new Error("Empty Pi prompt");
  return "---\n" + stringify(fields) + "---\n" + config.prompt;
}
