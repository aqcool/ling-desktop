import { readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import * as lucide from "lucide-react";
import ts from "typescript";

const require = createRequire(import.meta.url);
const virtualPrefix = "virtual:ling-kubai-icon/";
const lucideAliases = {
  AlignCenter: "align-center",
  AlignLeft: "align-left",
  AlignRight: "align-right",
  ArrowRightLeft: "arrow-left-right",
  Box: "package",
  ChartColumn: "chart-column-increasing",
  CircleCheckBig: "circle-check",
  CirclePlay: "play-circle",
  CircleQuestionMark: "circle-help",
  CodeXml: "code",
  Earth: "globe",
  Ellipsis: "more-horizontal",
  FileCodeCorner: "file-code",
  FolderGit2: "folder-git",
  GitCommitHorizontal: "git-commit",
  Goal: "target-arrow",
  Maximize2: "expand",
  Minimize2: "shrink",
  MousePointer2: "cursor",
  NotepadText: "notepad",
  RefreshCcw: "rotate-ccw",
  RefreshCw: "rotate-cw",
  ScrollText: "scroll",
  Settings2: "sliders-vertical",
  SlidersHorizontal: "sliders",
  TextAlignCenter: "align-center",
  TextAlignEnd: "align-right",
  TextAlignStart: "align-left",
  TextWrap: "wrap-text",
  Trash2: "trash",
};

function lookupName(name) {
  return name.replace(/([a-z])([0-9A-Z])/g, "$1-$2").toLowerCase();
}

export async function createKubaiRendererIconsPlugin(uiSourceRoot) {
  const pkgRoot = dirname(require.resolve("kubai-icons-react/package.json"));
  const iconFiles = new Set(await readdir(join(pkgRoot, "dist/line/icons")));
  const root = uiSourceRoot.replaceAll("\\", "/") + "/";

  function kubaiName(canonical) {
    const name = lucideAliases[canonical] ?? lookupName(canonical);
    return iconFiles.has(`${name}.js`) ? name : undefined;
  }

  return {
    name: "ling:kubai-renderer-icons",
    enforce: "pre",
    resolveId(id) {
      if (id.startsWith(virtualPrefix)) return `\0${id}`;
      return null;
    },
    load(id) {
      if (!id.startsWith(`\0${virtualPrefix}`)) return null;
      const canonical = id.slice(virtualPrefix.length + 1);
      const icon = kubaiName(canonical);
      if (!icon) return null;
      return `
        import { ${canonical} as Original } from "lucide-react";
        import Kubai from "kubai-icons-react/line/icons/${icon}";
        import { createWorkspaceIcon } from "@/components/icons/windowIcons.js";
        export default createWorkspaceIcon(Original, Kubai);
      `;
    },
    transform(code, id) {
      if (!id.startsWith(root) || !/\.tsx?$/.test(id) || !code.includes("lucide-react")) {
        return null;
      }
      const source = ts.createSourceFile(id, code, ts.ScriptTarget.Latest);
      const edits = [];
      for (const statement of source.statements) {
        if (
          !ts.isImportDeclaration(statement) ||
          statement.moduleSpecifier.text !== "lucide-react"
        ) {
          continue;
        }
        const clause = statement.importClause;
        const bindings = clause?.namedBindings;
        if (
          !clause ||
          clause.isTypeOnly ||
          clause.name ||
          !bindings ||
          !ts.isNamedImports(bindings)
        ) {
          continue;
        }

        const imports = [];
        const retained = [];
        for (const specifier of bindings.elements) {
          const exportedName = (specifier.propertyName ?? specifier.name).text;
          const canonical = lucide[exportedName]?.displayName;
          if (specifier.isTypeOnly || !canonical || !kubaiName(canonical)) {
            retained.push(specifier.getText(source));
            continue;
          }
          imports.push(`import ${specifier.name.text} from "${virtualPrefix}${canonical}";`);
        }
        if (!imports.length) continue;
        if (retained.length)
          imports.unshift(`import { ${retained.join(", ")} } from "lucide-react";`);

        const start = statement.getStart(source);
        const end = statement.getEnd();
        // 保留原 import 占用的行数，正文和桌面覆盖率继续对应原源码行。
        const lines = statement.getText(source).split("\n").length - 1;
        edits.push({ start, end, replacement: imports.join(" ") + "\n".repeat(lines) });
      }
      if (!edits.length) return null;
      const transformed = edits.reduceRight(
        (current, { start, end, replacement }) =>
          current.slice(0, start) + replacement + current.slice(end),
        code,
      );
      return { code: transformed, map: null };
    },
  };
}
