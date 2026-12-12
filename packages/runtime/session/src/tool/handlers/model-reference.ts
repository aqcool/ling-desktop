import type { ModelCatalogEntry, ModelSelection } from "@ling/contracts";
import {
  LING_MODEL_REASONING_SEPARATOR,
  formatModelPickerValue,
} from "@ling/shared/model-selection";

/**
 * 解析结果。失败一律带 `candidates`：模型猜错一个名字之后最有用的下一步信息就是「那这里
 * 有哪些」，否则它只会换个拼法再猜一次。
 */
type ModelReferenceResolution =
  | { ok: true; selection: ModelSelection; entry: ModelCatalogEntry; canonical: string }
  | {
      ok: false;
      reason: "not_found" | "ambiguous" | "other_provider" | "disabled" | "reasoning_level_unknown";
      message: string;
      candidates: ModelCatalogEntry[];
    };

/**
 * `not_found` 清单的行数上界。一份配了几十个 provider 的目录能列出几百行，而这段文案是
 * 直接进模型上下文的——超出的部分换一句「其余去调 ListModels」，那是**能拿到全量**的路，
 * 截断则不是。
 */
const MODEL_REFERENCE_CANDIDATE_LINES = 40;

export function resolveModelReference(
  text: string,
  entries: ModelCatalogEntry[],
): ModelReferenceResolution {
  const { reference, level } = splitReasoningLevel(text.trim());
  const qualified = isQualifiedReference(reference);
  const matches = matchEntries(reference, qualified, entries);
  if (matches.length === 0) return notFoundResolution(text, entries);

  const enabled = matches.filter((entry) => entry.disabledReason === undefined);
  if (enabled.length === 0) return disabledResolution(text, matches);

  // provider 边界（第 2、3 档）。只看**可用**的匹配：当前 provider 下的同名条目若被禁用，裸名
  // 同样不得溜到别的 provider 去——那仍是用户没要过的一张账单。
  const sessionEntry = entries.find((entry) => entry.current);
  const guarded = !qualified && sessionEntry !== undefined;
  const home = guarded
    ? enabled.filter((entry) => sameToken(entry.providerId, sessionEntry.providerId))
    : enabled;
  if (guarded && home.length === 0) return otherProviderResolution(text, sessionEntry, enabled);

  // 同一个 provider/model 在目录里出现两次是宿主的问题，静默取第一个会让「我选的到底是哪一个」
  // 没有答案；没有 `current` 条目时裸名撞多个 provider 也落到这里。
  const entry = home.length === 1 ? home[0]! : home.find((candidate) => candidate.current);
  if (entry === undefined) return ambiguousResolution(text, home);

  const options = resolveReasoningOptions(entry, level);
  if (options === undefined) {
    // `resolveReasoningOptions` 只在给了档位又对不上时回 undefined，所以这里的 level 必在场。
    return reasoningLevelUnknownResolution(text, entry, level ?? "");
  }

  const selection: ModelSelection = {
    // 注册表的拼写，不是用户的：`canonical` 要能逐字回填进下一次调用。
    providerId: entry.providerId,
    modelId: entry.modelId,
    ...options,
  };
  return { ok: true, selection, entry, canonical: formatModelPickerValue(selection) };
}

/**
 * 归一化后的 `subagent_model` → 结构化选型。**只用在 handler 里**：走到那里的字符串已经过
 * `resolveInput` 的解析，所以解不开只可能是有人绕过了归一化——那是接线故障，按接线故障喊出来，
 * 而不是静默把用户要的模型丢掉（子代理会安静地跑在会话模型上，没人看得出来）。
 */

/** 目录条目的规范 id（不含档位）：`ListModels` 的 `id` 与失败清单里的那一行同一个形。 */
export function formatModelCatalogId(entry: ModelCatalogEntry): string {
  return `${entry.providerId}/${entry.modelId}`;
}

/**
 * 切出 `$level`。搜索起点跟着 provider 分隔符走（`parseModelPickerValue` 同款）：provider id
 * 里不会有 `$`，但把整串当模型名扫会让 `a$b/c` 这种畸形串被切在错的位置。
 */
function splitReasoningLevel(text: string): { reference: string; level?: string } {
  const providerSeparatorIndex = text.indexOf("/");
  const searchFrom = providerSeparatorIndex + 1;
  const index = text.indexOf(LING_MODEL_REASONING_SEPARATOR, searchFrom);
  // 空的一侧（`$high`、`glm$`）不算档位：那是拼错，让它落到 not_found 去列清单。
  if (index <= searchFrom || index >= text.length - 1) return { reference: text };
  return { reference: text.slice(0, index), level: text.slice(index + 1) };
}

/** 带 `/`（且 provider 段非空）即全称；其余按裸 `modelId` 处理。 */
function isQualifiedReference(reference: string): boolean {
  return reference.indexOf("/") > 0;
}

/** 候选集：全称按两段比，裸名按 `modelId` 比（provider 边界在调用方守）。 */
function matchEntries(
  reference: string,
  qualified: boolean,
  entries: ModelCatalogEntry[],
): ModelCatalogEntry[] {
  if (qualified) {
    const providerSeparatorIndex = reference.indexOf("/");
    const providerId = reference.slice(0, providerSeparatorIndex);
    const modelId = reference.slice(providerSeparatorIndex + 1);
    return entries.filter(
      (entry) => sameToken(entry.providerId, providerId) && sameToken(entry.modelId, modelId),
    );
  }
  return entries.filter((entry) => sameToken(entry.modelId, reference));
}

/**
 * 档位选择。返回 `undefined` 表示给的档位不合法（调用点据此回 `reasoning_level_unknown`）；
 * 返回 `{}` 表示这个模型不带档位——注意这与「档位为空字符串」不是一回事，所以不能用空值合并。
 */
function resolveReasoningOptions(
  entry: ModelCatalogEntry,
  level: string | undefined,
): { options?: { reasoningLevel: string } } | undefined {
  if (level !== undefined) {
    // 注册表自己的拼写胜出：用户打的 `HIGH` 要变成目录里的 `high`，否则 canonical 回填一次就变形。
    const matched = entry.reasoningLevels.find((candidate) => sameToken(candidate, level));
    return matched === undefined ? undefined : { options: { reasoningLevel: matched } };
  }
  if (entry.reasoningLevels.length === 0 || entry.defaultReasoningLevel === undefined) return {};
  return { options: { reasoningLevel: entry.defaultReasoningLevel } };
}

/**
 * 找不到：列出**可选用**的 id。禁用的不进清单——让模型从一份它挑了也用不了的名单里挑，
 * 只会换来第二次失败。当前会话那一条打上 `[current]`：它是「什么都不设」的等价物，标出来
 * 模型才知道选它等于没选。
 */
function notFoundResolution(text: string, entries: ModelCatalogEntry[]): ModelReferenceResolution {
  const candidates = entries.filter((entry) => entry.disabledReason === undefined);
  const shown = candidates.slice(0, MODEL_REFERENCE_CANDIDATE_LINES);
  const overflow = candidates.length - shown.length;
  const lines = shown.map(
    (entry) => `${formatModelCatalogId(entry)}${entry.current ? " [current]" : ""}`,
  );
  if (overflow > 0) lines.push(`… and ${overflow} more.`);
  const body =
    candidates.length === 0
      ? "No models are configured on this host."
      : ["Available models:", ...lines].join("\n");
  return {
    ok: false,
    reason: "not_found",
    message: `No configured model matches \`${text}\`. ${body}\n\nPass one of these ids, or call ListModels.`,
    candidates,
  };
}

/**
 * 裸名只在别的 provider 下有：不替用户跨账单。文案把规则说给模型听——它多半是自作主张挑了
 * 个「轻量」模型，该做的是去问用户；真是用户点名的，全称就在清单里，抄过去即可。
 */
function otherProviderResolution(
  text: string,
  sessionEntry: ModelCatalogEntry,
  candidates: ModelCatalogEntry[],
): ModelReferenceResolution {
  const lines = candidates.map((entry) => formatModelCatalogId(entry));
  // 会话 provider 用人类可读名：team plan 的 providerId 是一串 UUID，印出来谁也认不出。
  const sessionProvider = sessionEntry.providerLabel ?? sessionEntry.providerId;
  return {
    ok: false,
    reason: "other_provider",
    message: `\`${text}\` is not configured under the session's provider (${sessionProvider}), only under:\n${lines.join("\n")}\n\nA bare model name never moves the subagents to another provider. Do not pick one on your own: if you think it would help, ask the user first; once they asked for that model, pass its full \`providerId/modelId\`.`,
    candidates,
  };
}

/** 同名挂在多个 provider 下，且没有一条是当前会话的：只能让调用方写全称。 */
function ambiguousResolution(
  text: string,
  candidates: ModelCatalogEntry[],
): ModelReferenceResolution {
  const lines = candidates.map((entry) => formatModelCatalogId(entry));
  return {
    ok: false,
    reason: "ambiguous",
    message: `\`${text}\` is configured under more than one provider:\n${lines.join("\n")}\n\nPass the full \`providerId/modelId\` of the one you want.`,
    candidates,
  };
}

/** 只匹配到禁用条目：连理由一起说出来，否则用户看到的是「这个模型不存在」而它明明在列表里。 */
function disabledResolution(
  text: string,
  candidates: ModelCatalogEntry[],
): ModelReferenceResolution {
  const lines = candidates.map(
    (entry) => `${formatModelCatalogId(entry)} — ${entry.disabledReason}`,
  );
  return {
    ok: false,
    reason: "disabled",
    message: `\`${text}\` matches a model that cannot be used on this host:\n${lines.join("\n")}\n\nResolve that with the user, or call ListModels and pick another id.`,
    candidates,
  };
}

/** 档位不合法：模型认对了，只是档位打错——所以清单给的是**这个模型的**档位，不是整张目录。 */
function reasoningLevelUnknownResolution(
  text: string,
  entry: ModelCatalogEntry,
  level: string,
): ModelReferenceResolution {
  const id = formatModelCatalogId(entry);
  const levels =
    entry.reasoningLevels.length === 0
      ? `${id} has no reasoning levels — drop the \`$\` suffix.`
      : `Its levels are: ${entry.reasoningLevels.join(", ")}.${
          entry.defaultReasoningLevel === undefined
            ? ""
            : ` Omit the suffix to use ${entry.defaultReasoningLevel}.`
        }`;
  return {
    ok: false,
    reason: "reasoning_level_unknown",
    message: `\`${level}\` is not a reasoning level of ${id}. ${levels}`,
    candidates: [entry],
  };
}

/** id 的比较口径：两端去空白后大小写不敏感。注册表里 id 是标识符，不是自由文本。 */
function sameToken(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}
