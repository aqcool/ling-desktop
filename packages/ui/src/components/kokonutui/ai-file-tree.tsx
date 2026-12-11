"use client";

/**
 * @author: @kokonutui
 * @description: AI File Tree
 * @version: 1.0.0
 * @date: 2026-12-07
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { ChevronRight, FileCode2, FileJson, FileText, Folder, FolderOpen } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { cn } from "@/components/lib/utils.js";

export type FileChangeStatus = "added" | "modified" | "deleted" | "renamed";

export interface ChangedFile {
  /** The file's path from the project root, e.g. `app/checkout/page.tsx`. */
  path: string;
  status: FileChangeStatus;
  additions: number;
  deletions: number;
  /** True while the agent is still writing the file. */
  writing?: boolean;
}

export interface AIFileTreeProps {
  files: ChangedFile[];
  /** The selected file's path. */
  selected?: string | null;
  /** Called with a file's path when it is picked. */
  onSelect?: (path: string) => void;
  className?: string;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const INDENT = 14;

interface DirNode {
  kind: "dir";
  /** One or more path segments: single-child folders are joined. */
  name: string;
  path: string;
  children: TreeNode[];
}
interface FileNode {
  kind: "file";
  name: string;
  file: ChangedFile;
}
type TreeNode = DirNode | FileNode;

/** Builds the tree, folders first, and joins folders that hold one folder. */
function buildTree(files: ChangedFile[]): TreeNode[] {
  const root: DirNode = { kind: "dir", name: "", path: "", children: [] };
  for (const file of files) {
    const parts = file.path.split("/");
    let dir = root;
    parts.slice(0, -1).forEach((part, i) => {
      const path = parts.slice(0, i + 1).join("/");
      let next = dir.children.find((c): c is DirNode => c.kind === "dir" && c.path === path);
      if (!next) {
        next = { kind: "dir", name: part, path, children: [] };
        dir.children.push(next);
      }
      dir = next;
    });
    dir.children.push({ kind: "file", name: parts.at(-1) ?? file.path, file });
  }

  const compact = (node: TreeNode): TreeNode => {
    if (node.kind === "file") {
      return node;
    }
    let dir = node;
    while (dir.children.length === 1 && dir.children[0]?.kind === "dir") {
      const only = dir.children[0];
      dir = { ...only, name: `${dir.name}/${only.name}` };
    }
    const children = dir.children.map(compact).sort((a, b) => {
      if (a.kind !== b.kind) {
        return a.kind === "dir" ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
    return { ...dir, children };
  };

  // The root itself is never joined: its folders are the tree's top rows.
  return root.children.map(compact).sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === "dir" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

const totals = (node: TreeNode): { add: number; del: number; writing: boolean } => {
  if (node.kind === "file") {
    return {
      add: node.file.additions,
      del: node.file.deletions,
      writing: Boolean(node.file.writing),
    };
  }
  return node.children.map(totals).reduce(
    (sum, t) => ({
      add: sum.add + t.add,
      del: sum.del + t.del,
      writing: sum.writing || t.writing,
    }),
    { add: 0, del: 0, writing: false },
  );
};

const BADGE: Record<FileChangeStatus, { letter: string; className: string }> = {
  added: { letter: "A", className: "text-emerald-600 in-[.dark]:text-emerald-400" },
  modified: { letter: "M", className: "text-sky-600 in-[.dark]:text-sky-400" },
  deleted: { letter: "D", className: "text-rose-600 in-[.dark]:text-rose-400" },
  renamed: { letter: "R", className: "text-violet-600 in-[.dark]:text-violet-400" },
};

/** A tint per file type, so the tree reads at a glance. */
function iconOf(name: string) {
  const ext = name.split(".").at(-1) ?? "";
  if (ext === "tsx" || ext === "jsx") {
    return { Icon: FileCode2, tint: "text-sky-500 in-[.dark]:text-sky-400" };
  }
  if (ext === "ts" || ext === "js") {
    return { Icon: FileCode2, tint: "text-blue-600 in-[.dark]:text-blue-400" };
  }
  if (ext === "json") {
    return { Icon: FileJson, tint: "text-orange-500 in-[.dark]:text-orange-400" };
  }
  if (ext === "css") {
    return { Icon: FileCode2, tint: "text-fuchsia-500 in-[.dark]:text-fuchsia-400" };
  }
  return { Icon: FileText, tint: "text-zinc-400 in-[.dark]:text-zinc-500" };
}

/** ↑ and ↓ move between rows while focus is inside the tree. */
function useArrowKeys() {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const list = ref.current;
      if (
        !list?.contains(document.activeElement) ||
        (event.key !== "ArrowDown" && event.key !== "ArrowUp")
      ) {
        return;
      }
      const rows = [...list.querySelectorAll<HTMLElement>("[data-row]")];
      const at = rows.indexOf(document.activeElement as HTMLElement);
      const next = rows[at + (event.key === "ArrowDown" ? 1 : -1)];
      if (next) {
        event.preventDefault();
        next.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return ref;
}

export function ChangedFileTree({
  files,
  selected: selectedProp,
  onSelect,
  className,
}: AIFileTreeProps) {
  const [ownSelected, setOwnSelected] = useState<string | null>(null);
  const selected = selectedProp === undefined ? ownSelected : selectedProp;
  const tree = buildTree(files);
  const all = files.reduce(
    (sum, f) => ({ add: sum.add + f.additions, del: sum.del + f.deletions }),
    { add: 0, del: 0 },
  );
  const writing = files.find((f) => f.writing);
  const list = useArrowKeys();
  const share = all.add + all.del === 0 ? 0 : all.add / (all.add + all.del);

  const select = (path: string) => {
    setOwnSelected(path);
    onSelect?.(path);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          "w-full max-w-sm rounded-[22px] bg-zinc-950/[0.035] p-1 ring-1 ring-black/[0.03] in-[.dark]:bg-white/[0.035] in-[.dark]:ring-white/[0.04]",
          className,
        )}
        data-state={writing ? "writing" : "done"}
      >
        <div className="overflow-hidden rounded-[18px] bg-white shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)] ring-1 ring-black/[0.06] in-[.dark]:bg-zinc-900 in-[.dark]:shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_12px_32px_-16px_rgb(0_0_0/0.7)] in-[.dark]:ring-white/[0.08]">
          <div className="relative flex h-11 items-center gap-2 px-3.5">
            <span className="font-medium text-ui-base text-foreground">Changed files</span>
            <span className="text-ui-sm text-zinc-400 tabular-nums in-[.dark]:text-zinc-500">
              {files.length}
            </span>
            <span className="ml-auto flex gap-1.5 font-mono text-ui-sm tabular-nums">
              {all.add > 0 ? (
                <span className="text-emerald-600 in-[.dark]:text-emerald-400">+{all.add}</span>
              ) : null}
              {all.del > 0 ? (
                <span className="text-rose-600 in-[.dark]:text-rose-400">−{all.del}</span>
              ) : null}
            </span>
            {/* Added against removed, as one bar along the header's edge. */}
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 flex h-px bg-black/[0.06] in-[.dark]:bg-white/[0.06]"
            >
              <span
                className="h-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{ width: `${share * 100}%` }}
              />
              <span
                className="h-full bg-gradient-to-r from-rose-400 to-rose-500 transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{ width: `${(1 - share) * 100}%` }}
              />
            </span>
          </div>
          <ul className="px-1.5 py-1.5" ref={list}>
            <Nodes depth={0} nodes={tree} onSelect={select} selected={selected} />
          </ul>
          <div className="flex h-9 items-center gap-3 border-black/[0.06] border-t px-3.5 text-ui-sm text-zinc-400 in-[.dark]:border-white/[0.06] in-[.dark]:text-zinc-500">
            <span className="min-w-0 truncate">
              {writing ? (
                <Shimmer>{`Writing ${writing.path.split("/").at(-1)}`}</Shimmer>
              ) : (
                `${files.length} ${files.length === 1 ? "file" : "files"} changed`
              )}
            </span>
            <span className="ml-auto hidden shrink-0 items-center gap-1.5 sm:flex [@media(pointer:coarse)]:hidden">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              move
              <Kbd>↵</Kbd>
              open
            </span>
          </div>
        </div>
        <p aria-live="polite" className="sr-only">
          {writing ? `Writing ${writing.path}` : ""}
        </p>
      </div>
    </MotionConfig>
  );
}

function Nodes({
  nodes,
  depth,
  selected,
  onSelect,
}: {
  nodes: TreeNode[];
  depth: number;
  selected: string | null;
  onSelect: (path: string) => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {nodes.map((node) =>
        node.kind === "dir" ? (
          <Dir
            depth={depth}
            key={`d:${node.path}`}
            node={node}
            onSelect={onSelect}
            selected={selected}
          />
        ) : (
          <File
            depth={depth}
            key={`f:${node.file.path}`}
            node={node}
            onSelect={onSelect}
            selected={selected === node.file.path}
          />
        ),
      )}
    </AnimatePresence>
  );
}

const rowEnter = {
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: "auto" },
  exit: { opacity: 0, height: 0 },
  transition: { duration: 0.28, ease: EASE_OUT },
} as const;

function Dir({
  node,
  depth,
  selected,
  onSelect,
}: {
  node: DirNode;
  depth: number;
  selected: string | null;
  onSelect: (path: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const sum = totals(node);
  return (
    <motion.li {...rowEnter} className="list-none overflow-hidden">
      <button
        aria-expanded={open}
        className="flex h-7 w-full items-center gap-1.5 rounded-lg pr-2 text-left text-ui-base text-zinc-700 outline-hidden transition-colors duration-150 hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-violet-500/40 in-[.dark]:text-zinc-300 in-[.dark]:hover:bg-white/[0.04]"
        data-row=""
        onClick={() => setOpen((o) => !o)}
        style={{ paddingLeft: 6 + depth * INDENT }}
        type="button"
      >
        <ChevronRight
          aria-hidden="true"
          className={cn(
            "size-3 shrink-0 text-zinc-400 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
            open && "rotate-90",
          )}
        />
        {open ? (
          <FolderOpen
            aria-hidden="true"
            className="size-3.5 shrink-0 fill-zinc-400/15 text-zinc-400 in-[.dark]:fill-zinc-500/20 in-[.dark]:text-zinc-500"
          />
        ) : (
          <Folder
            aria-hidden="true"
            className="size-3.5 shrink-0 fill-zinc-400/15 text-zinc-400 in-[.dark]:fill-zinc-500/20 in-[.dark]:text-zinc-500"
          />
        )}
        <span className="min-w-0 truncate">{node.name}</span>
        {open ? null : <Counts add={sum.add} del={sum.del} />}
        {!open && sum.writing ? <WritingDot /> : null}
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.ul
            animate={{ height: "auto", opacity: 1 }}
            className="relative overflow-hidden"
            exit={{ height: 0, opacity: 0 }}
            initial={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
          >
            {/* Indent guide */}
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-1 w-px bg-gradient-to-b from-zinc-200 to-transparent in-[.dark]:from-zinc-700"
              style={{ left: 11.5 + depth * INDENT }}
            />
            <Nodes
              depth={depth + 1}
              nodes={node.children}
              onSelect={onSelect}
              selected={selected}
            />
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}

function File({
  node,
  depth,
  selected,
  onSelect,
}: {
  node: FileNode;
  depth: number;
  selected: boolean;
  onSelect: (path: string) => void;
}) {
  const { file } = node;
  const badge = BADGE[file.status];
  const { Icon, tint } = iconOf(node.name);
  return (
    <motion.li {...rowEnter} className="list-none overflow-hidden">
      <button
        aria-current={selected ? "true" : undefined}
        className={cn(
          "relative isolate flex h-7 w-full items-center gap-1.5 overflow-hidden rounded-lg pr-2 text-left text-ui-base outline-hidden transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-violet-500/40",
          selected
            ? "bg-violet-500/[0.08] text-zinc-950 ring-1 ring-violet-500/15 ring-inset in-[.dark]:bg-violet-400/[0.12] in-[.dark]:text-white in-[.dark]:ring-violet-400/20"
            : "text-zinc-600 hover:bg-zinc-50 in-[.dark]:text-zinc-400 in-[.dark]:hover:bg-white/[0.04]",
        )}
        data-row=""
        data-state={file.writing ? "writing" : file.status}
        onClick={() => onSelect(file.path)}
        style={{ paddingLeft: 6 + depth * INDENT + 15 }}
        type="button"
      >
        {file.writing ? <Sweep /> : null}
        <Icon
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0",
            file.status === "deleted" ? "text-zinc-300 in-[.dark]:text-zinc-600" : tint,
          )}
        />
        <span
          className={cn(
            "min-w-0 truncate",
            file.status === "deleted" &&
              "text-zinc-400 line-through decoration-zinc-300 in-[.dark]:text-zinc-500 in-[.dark]:decoration-zinc-600",
          )}
        >
          {node.name}
        </span>
        {file.writing ? <WritingDot /> : null}
        <Counts add={file.additions} del={file.deletions} />
        <span
          className={cn(
            "w-3 shrink-0 text-center font-mono font-semibold text-ui-xs",
            badge.className,
          )}
        >
          {badge.letter}
        </span>
      </button>
    </motion.li>
  );
}

/** + and − counts with a five-square bar, like a diffstat. */
function Counts({ add, del }: { add: number; del: number }) {
  const total = add + del;
  // Bigger changes fill more squares, split between added and removed.
  const filled = total === 0 ? 0 : Math.min(5, Math.ceil(total / 12));
  const greens = total === 0 ? 0 : Math.round((add / total) * filled);
  const reds = filled - greens;
  return (
    <span className="ml-auto flex shrink-0 items-center gap-2 pl-2">
      <span className="flex gap-1 font-mono text-ui-sm tabular-nums">
        {add > 0 ? (
          <span className="text-emerald-600 in-[.dark]:text-emerald-400">+{add}</span>
        ) : null}
        {del > 0 ? <span className="text-rose-600 in-[.dark]:text-rose-400">−{del}</span> : null}
      </span>
      <span aria-hidden="true" className="flex gap-[2px]">
        {Array.from({ length: 5 }, (_, i) => (
          <span
            className={cn(
              "size-[6px] rounded-[1.5px] transition-colors duration-300",
              i < greens && "bg-emerald-500 in-[.dark]:bg-emerald-400",
              i >= greens && i < greens + reds && "bg-rose-500 in-[.dark]:bg-rose-400",
              i >= greens + reds && "bg-zinc-200 in-[.dark]:bg-zinc-700",
            )}
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed five squares
            key={i}
          />
        ))}
      </span>
    </span>
  );
}

function WritingDot() {
  return (
    <motion.span
      animate={{ opacity: [0.35, 1, 0.35] }}
      aria-label="Writing"
      className="size-1.5 shrink-0 rounded-full bg-gradient-to-br from-violet-400 to-fuchsia-500 shadow-[0_0_6px_rgb(168_85_247/0.7)]"
      role="img"
      transition={{
        duration: 1,
        ease: "easeInOut",
        repeat: Number.POSITIVE_INFINITY,
      }}
    />
  );
}

/** A violet light that passes along the row while the agent writes it. */
function Sweep() {
  return (
    <motion.span
      animate={{ transform: "translateX(100%)" }}
      aria-hidden="true"
      className="absolute inset-0 -z-10 bg-gradient-to-r from-transparent via-violet-500/[0.12] to-transparent in-[.dark]:via-violet-400/[0.16]"
      initial={{ transform: "translateX(-100%)" }}
      transition={{
        duration: 1.4,
        ease: [0.65, 0, 0.35, 1],
        repeat: Number.POSITIVE_INFINITY,
      }}
    />
  );
}

function Kbd({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] bg-white px-1 font-sans text-ui-xs text-zinc-500 shadow-[0_0_0_1px_rgb(0_0_0/0.08),0_1px_0_rgb(0_0_0/0.08)] in-[.dark]:bg-white/[0.06] in-[.dark]:text-zinc-400 in-[.dark]:shadow-[0_0_0_1px_rgb(255_255_255/0.08),inset_0_1px_0_rgb(255_255_255/0.06)]"
    >
      {children}
    </span>
  );
}

/** Sweeps a light across text while it runs; off for reduced motion. */
function Shimmer({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const sweep = el.animate([{ backgroundPosition: "100% 0" }, { backgroundPosition: "0% 0" }], {
      duration: 1600,
      iterations: Number.POSITIVE_INFINITY,
      easing: "linear",
    });
    return () => sweep.cancel();
  }, []);
  return (
    <span
      className="bg-[length:250%_100%] bg-[position:100%_0] bg-clip-text text-transparent [--base:#71717a] [background-image:linear-gradient(90deg,var(--base)_38%,#8b5cf6_50%,var(--base)_62%)] in-[.dark]:[--base:#a1a1aa] in-[.dark]:[background-image:linear-gradient(90deg,var(--base)_38%,#c4b5fd_50%,var(--base)_62%)]"
      ref={ref}
    >
      {children}
    </span>
  );
}

export default function AIFileTreeRow({
  selected,
  deleted,
  loading,
  children,
  className,
  ...props
}: ComponentProps<"div"> & { selected: boolean; deleted: boolean; loading?: boolean }) {
  return (
    <div
      role="treeitem"
      aria-selected={selected}
      tabIndex={0}
      draggable={!deleted}
      className={cn(
        "group/file-tree-row relative flex h-7 w-full min-w-0 items-center gap-1.5 rounded-lg py-1 pr-2 text-left text-ui-base text-foreground-subtle outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-input-border-focused",
        deleted ? "cursor-default" : "cursor-pointer",
        selected
          ? "bg-selected font-medium text-foreground"
          : "hover:bg-surface-hover hover:text-foreground",
        className,
      )}
      {...props}
    >
      {loading && <Sweep />}
      {children}
    </div>
  );
}
