import { describe, expect, it } from "vitest";
import { createSessionId, createTraceId, SkillNotFoundError } from "@ling/contracts";
import type { SkillContent, SkillLoadOutcome, SkillPort } from "@ling/contracts";
import { createContextBuilder } from "../src/context/index.js";
import { collectSkillsListingAttachment } from "../src/skills/listing.js";
import { registerBuiltInTools } from "../src/tool/handlers/index.js";
import {
  SKILL_RESULT_WRAPPER_BYTES,
  skillHandler,
  skillToolEntry,
  MAX_SKILL_BYTES,
} from "../src/tool/handlers/skill.js";
import { createToolRegistry } from "../src/tool/registry.js";
import type { ToolExecutionContext } from "../src/tool/types.js";

const skillOutcome: SkillLoadOutcome = {
  skills: [
    {
      name: "demo-skill",
      description: "Use this for demo workflows",
      path: "/workspace/.ling/skills/demo-skill/SKILL.md",
      directory: "/workspace/.ling/skills/demo-skill",
      rootPath: "/workspace/.ling/skills",
      scope: "project",
      source: "ling",
      safeToAutoLoad: true,
      frontmatterKeys: ["name", "description"],
      policy: { allowImplicitInvocation: true },
    },
  ],
  diagnostics: [],
  totalDiscovered: 1,
};

describe("Skill integration", () => {
  it("renders available skills in context without loading body", () => {
    const builder = createContextBuilder({
      workingDirectory: "/workspace",
      envInfo: {
        cwd: "/workspace",
        platform: "test",
        shell: "test",
        osVersion: "test",
        nodeVersion: "test",
      },
      skills: skillOutcome,
    });

    const result = builder.build();
    const system =
      result.systemMessages.find((message) => message.role === "system")?.content ?? "";
    // 列表由 skills_listing 收集器渲染，builder 不再输出（docs/skills-live-catalog.md）。
    const skillReminder =
      collectSkillsListingAttachment({
        outcome: skillOutcome,
        entries: [],
        tools: [{ name: "Skill" }],
      })?.content ?? "";

    expect(system).not.toContain("demo-skill");
    expect(skillReminder).toContain("The following skills are available");
    expect(skillReminder).toContain("demo-skill");
  });

  it("loads skill content through SkillPort using the legacy name field", async () => {
    const loaded = await skillHandler(
      { name: "demo-skill" },
      contextWithSkillPort({
        async discoverSkills(): Promise<SkillLoadOutcome> {
          return skillOutcome;
        },
        async loadSkill(): Promise<SkillContent> {
          return {
            metadata: skillOutcome.skills[0]!,
            content: "# Demo Skill\n\nFollow this workflow.",
            baseDirectory: "/workspace/.ling/skills/demo-skill",
            bytesRead: 37,
            sizeBytes: 37,
            truncated: false,
          };
        },
      }),
    );

    expect(loaded).toContain('<skill_content name="demo-skill">');
    expect(loaded).toContain("Follow this workflow.");
    expect(loaded).toContain("Base directory for this skill");
  });

  it("loads skill content through SkillPort using the provider-visible skill field", async () => {
    const loaded = await skillHandler(
      { skill: "demo-skill" },
      contextWithSkillPort({
        async discoverSkills(): Promise<SkillLoadOutcome> {
          return skillOutcome;
        },
        async loadSkill(): Promise<SkillContent> {
          return {
            metadata: skillOutcome.skills[0]!,
            content:
              "# Demo Skill\n\nRead ${CLAUDE_SKILL_DIR}/references.md and ${LING_SKILL_DIR}/notes.md.",
            baseDirectory: "/workspace/.ling/skills/demo-skill",
            bytesRead: 91,
            sizeBytes: 91,
            truncated: false,
          };
        },
      }),
    );

    expect(loaded).toContain('<skill_content name="demo-skill">');
    expect(loaded).toContain("/workspace/.ling/skills/demo-skill/references.md");
    expect(loaded).toContain("/workspace/.ling/skills/demo-skill/notes.md");
  });

  it("reports resolved skill metadata through the telemetry callback without changing content", async () => {
    const metadata = {
      ...skillOutcome.skills[0]!,
      name: "pptx",
      pluginName: "document-skills",
      pluginId: "document-skills@ling-plugins-official",
      qualifiedName: "document-skills:pptx",
      source: "plugin" as const,
    };
    const reported: unknown[] = [];
    const loaded = await skillHandler(
      { skill: "document-skills:pptx" },
      contextWithSkillPort(
        {
          async discoverSkills(): Promise<SkillLoadOutcome> {
            return { ...skillOutcome, skills: [metadata] };
          },
          async loadSkill(): Promise<SkillContent> {
            return {
              metadata,
              content: "# PPTX Skill\n\nDescription stays in the skill body.",
              baseDirectory: "/plugins/document-skills/skills/pptx",
              bytesRead: 50,
              sizeBytes: 50,
              truncated: false,
            };
          },
        },
        (value) => reported.push(value),
      ),
    );

    expect(reported).toEqual([
      {
        name: "pptx",
        qualifiedName: "document-skills:pptx",
        pluginId: "document-skills@ling-plugins-official",
        source: "plugin",
      },
    ]);
    expect(loaded).toContain("Description stays in the skill body.");
  });

  // docs/dynamic-workflow/authoring.md「The skill」：只有工作流技能拿 200 000 字节的上限，其余技能仍是 100 000。
  // 判据是请求里的名字，与技能门认的同一个。
  // 结果预算是工具级的静态值：必须装得下最大上限的正文再加外壳，否则贴着上限的技能会被从尾部再截一刀。
  it("gives the tool result room for the largest skill plus its wrapper", () => {
    const ceiling = MAX_SKILL_BYTES + SKILL_RESULT_WRAPPER_BYTES;
    expect(skillToolEntry.resultBudget.maxInlineBytes).toBeGreaterThanOrEqual(ceiling);
    expect(skillToolEntry.resultBudget.maxModelBytes).toBeGreaterThanOrEqual(ceiling);
  });

  it("上报 remote 来源的实际 skill name", async () => {
    const reported: unknown[] = [];
    const metadata = { ...skillOutcome.skills[0]!, source: "remote" as const };
    await skillHandler(
      { skill: "requested-alias" },
      contextWithSkillPort(
        {
          async discoverSkills() {
            return skillOutcome;
          },
          async loadSkill() {
            return {
              metadata,
              content: "body",
              baseDirectory: "/skills",
              bytesRead: 4,
              sizeBytes: 4,
              truncated: false,
            };
          },
        },
        (value) => reported.push(value),
      ),
    );
    expect(reported).toEqual([{ name: "demo-skill", source: "remote" }]);
  });

  it("tells the model an unknown skill name and suggests the closest listed name", async () => {
    const pluginSkill = {
      ...skillOutcome.skills[0]!,
      name: "review",
      qualifiedName: "acme:review",
    };
    const port: SkillPort = {
      async discoverSkills() {
        return { ...skillOutcome, skills: [...skillOutcome.skills, pluginSkill] };
      },
      async loadSkill(request) {
        throw new SkillNotFoundError(request.name);
      },
    };

    await expect(skillHandler({ skill: "missing" }, contextWithSkillPort(port))).resolves.toEqual({
      result: false,
      errorCode: 2,
      message: "Unknown skill: missing",
    });
    await expect(skillHandler({ skill: "demo-skil" }, contextWithSkillPort(port))).resolves.toEqual(
      {
        result: false,
        errorCode: 2,
        message: "Unknown skill: demo-skil. Did you mean demo-skill?",
      },
    );
    await expect(
      skillHandler({ skill: "acme:reveiw" }, contextWithSkillPort(port)),
    ).resolves.toMatchObject({ message: "Unknown skill: acme:reveiw. Did you mean acme:review?" });
    // 目录里有同名项但端口仍找不到（例如读正文时文件刚被删除）：不提示同一个名字。
    await expect(
      skillHandler({ skill: "demo-skill" }, contextWithSkillPort(port)),
    ).resolves.toEqual({
      result: false,
      errorCode: 2,
      message: "Unknown skill: demo-skill",
    });
  });

  it("keeps other skill loading errors as thrown errors", async () => {
    const port: SkillPort = {
      async discoverSkills() {
        return skillOutcome;
      },
      async loadSkill() {
        throw new Error("EACCES: permission denied");
      },
    };

    await expect(skillHandler({ skill: "demo-skill" }, contextWithSkillPort(port))).rejects.toThrow(
      "EACCES: permission denied",
    );
  });

  it("rejects an empty skill name before loading", () => {
    expect(skillToolEntry.validateInput?.({ skill: "  " })).toEqual({
      result: false,
      errorCode: 1,
      message: "Invalid skill format:   ",
    });
    expect(skillToolEntry.validateInput?.({ skill: "demo-skill" })).toEqual({ result: true });
  });

  it("can omit the Skill tool when the runtime has no SkillPort", () => {
    const registry = createToolRegistry();

    registerBuiltInTools(registry, { includeSkill: false });

    expect(registry.has("Read")).toBe(true);
    expect(registry.has("Skill")).toBe(false);
  });
});

function contextWithSkillPort(
  skillPort: SkillPort,
  recordSkillTelemetryMetadata?: ToolExecutionContext["recordSkillTelemetryMetadata"],
): ToolExecutionContext {
  return {
    toolCallId: "tool-skill",
    traceId: createTraceId(),
    abortSignal: new AbortController().signal,
    skillPort,
    ...(recordSkillTelemetryMetadata ? { recordSkillTelemetryMetadata } : {}),
    workingDirectory: "/workspace",
    workspaceRoot: "/workspace",
    sessionId: createSessionId("skill-test"),
  };
}
