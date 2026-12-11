import React, { useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Popover, Dialog } from "radix-ui";
import { ZCodeIntlProvider } from "@/i18n/IntlProvider.js";
import "@/styles.css";
import { AIAgentLanes } from "@/components/kokonutui/ai-agent-lanes.js";
import { PageReferences } from "@/components/kokonutui/ai-attachment.js";
import Checkpoint from "@/components/kokonutui/ai-checkpoint.js";
import { RunOutput } from "@/components/kokonutui/ai-code-run.js";
import DiffReview from "@/components/kokonutui/ai-diff-review.js";
import { ChangedFileTree } from "@/components/kokonutui/ai-file-tree.js";
import { RewriteReview } from "@/components/kokonutui/ai-inline-edit.js";
import { AILoadingState } from "@/components/kokonutui/ai-loading.js";
import { MemoryDisclosure } from "@/components/kokonutui/ai-memory.js";
import AIModelSelector from "@/components/kokonutui/ai-model-selector.js";
import {
  SuggestionDeck,
  SuggestionPreviewScope,
  useSuggestionPreview,
} from "@/components/kokonutui/ai-suggestions.js";
import { HoldToAllow } from "@/components/kokonutui/ai-tool-approval.js";
import { UploadList } from "@/components/kokonutui/ai-upload.js";
import { RecordingControls } from "@/components/kokonutui/ai-voice.js";
import Paths from "@/components/kokonutui/background-paths.js";
import Grid from "@/components/kokonutui/bento-grid.js";
import EmptyState, {
  EmptyStateCollection,
  EmptyStateTarget,
  CollectionCount,
} from "@/components/kokonutui/empty-state.js";
import { AlertSteps } from "@/components/kokonutui/inline-alert.js";
import Lightbox, { measureLightbox } from "@/components/kokonutui/lightbox-grid.js";
import { MetricTrend } from "@/components/kokonutui/metric-card.js";
import Morph from "@/components/kokonutui/morph-popover.js";
import { promiseToast } from "@/components/ui/toast.js";
import Status, { StatusIslandRow } from "@/components/kokonutui/status-island.js";
import Toolbar from "@/components/kokonutui/toolbar.js";
function SuggestionPlaceholder() {
  return <span>{useSuggestionPreview()}</span>;
}
function Scene() {
  const [count, setCount] = useState(0);
  const [uploaded, setUploaded] = useState(""),
    [text, setText] = useState(""),
    [approved, setApproved] = useState(false),
    [model, setModel] = useState("");
  const [active, setActive] = useState<string | null>("a"),
    [page, setPage] = useState(1),
    [saved, setSaved] = useState(false),
    [draft, setDraft] = useState(""),
    [file, setFile] = useState(""),
    [voice, setVoice] = useState("");
  const row = useRef<HTMLDivElement>(null),
    origin = useRef<HTMLButtonElement>(null),
    finish = useRef<() => void>(() => {});
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-4">
      <section data-case="paths" className="relative h-28 overflow-hidden">
        <Paths />
      </section>
      <section data-case="upload">
        <UploadList
          files={[{ id: "1", filename: "file.pdf", uploadStatus: "failed" }]}
          onRemove={() => setUploaded("removed")}
          onRetry={() => setUploaded("retried")}
        />
        <span>{uploaded}</span>
      </section>
      <section data-case="code">
        <RunOutput text="[3,10,16,11]" running={false} failed={false}>
          [3,10,16,11]
        </RunOutput>
      </section>
      <section data-case="edit">
        <RewriteReview
          text="Initial text"
          instruction="Edit"
          rewrite={async () => "Edited text"}
          onAccept={setText}
        />
        <span>{text}</span>
      </section>
      <section data-case="approval">
        <HoldToAllow onConfirm={() => setApproved(true)} />
        {approved && <span>approved</span>}
      </section>
      <section data-case="models">
        <AIModelSelector
          label={model}
          value={model}
          onChange={setModel}
          groups={[
            {
              key: "example",
              label: "Models",
              items: ["Pro", "Flash"].map((name) => ({
                key: name,
                value: name.toLowerCase(),
                name,
              })),
            },
          ]}
        />
        <span>chosen {model}</span>
      </section>
      <section data-case="grid">
        <Grid
          items={["First", "Second", "Third"].map((id) => ({
            id,
            title: id,
            render: () => <button type="button">Open {id}</button>,
          }))}
        />
      </section>
      <section data-case="lanes">
        <AIAgentLanes
          lanes={[
            { id: "p", name: "Pi", steps: [{ tool: "think", label: "Pi", start: 0, end: 12 }] },
            {
              id: "a",
              name: "Viewer",
              steps: [{ tool: "read", label: "Read", start: 2, end: 10, result: "done" }],
            },
          ]}
        />
      </section>
      <section data-case="metrics">
        <MetricTrend
          label="Tokens"
          segments={["Input", "Output"]}
          data={Array.from({ length: 14 }, (_, i) => ({
            date: "2026-11-" + String(i + 1).padStart(2, "0"),
            parts: [2 + i, 15 - i],
          }))}
          periods={[3, 7]}
          defaultPeriod={7}
        />
      </section>
      <section data-case="menu">
        <Popover.Root>
          <Popover.Trigger>Details</Popover.Trigger>
          <Morph>Popover content</Morph>
        </Popover.Root>
      </section>
      <section data-case="pages">
        <PageReferences current={page} total={5} onPick={setPage} />
        <span>page {page}</span>
      </section>
      <section data-case="memory">
        <MemoryDisclosure read={async () => "memory contents"} title="Read memory" actions={null} />
      </section>
      <section data-case="suggest">
        <SuggestionPreviewScope>
          <SuggestionPlaceholder />
          <SuggestionDeck prompts={{ abc: "Write a test", def: "Review code" }}>
            <button data-draft-suggested-prompt="abc" onClick={() => setDraft("abc")}>
              Write
            </button>
            <button data-draft-suggested-prompt="def" onClick={() => setDraft("def")}>
              Inspect
            </button>
          </SuggestionDeck>
        </SuggestionPreviewScope>
        <span>{draft}</span>
      </section>
      <section data-case="diff">
        <DiffReview name="sample.ts" hunks={[["-old", "+new"], ["+next"]]}>
          {(lines) => <pre>{lines.join("\n")}</pre>}
        </DiffReview>
      </section>
      <section data-case="tree">
        <ChangedFileTree
          files={[{ path: "demo.txt", status: "added", additions: 2, deletions: 0 }]}
          onSelect={setFile}
        />
        <span>selected {file}</span>
      </section>
      <section data-case="checkpoint">
        <Checkpoint turnId="t" pending={false} timestamp={1700000000000} reverted={saved}>
          <button onClick={() => setSaved(true)}>Restore</button>
        </Checkpoint>
      </section>
      <section data-case="alert">
        <AlertSteps
          checks={[{ id: "confirm", label: "Confirm", state: saved ? "passed" : "waiting" }]}
        />
      </section>
      <section data-case="voice">
        <RecordingControls
          recording
          discard={() => setVoice("discarded")}
          confirm={() => setVoice("confirmed")}
        >
          waveform
        </RecordingControls>
        <span>{voice}</span>
      </section>
      <section data-case="loading">
        <AILoadingState
          steps={[
            { id: "test", label: "Read", status: "done", detail: ["Ready"] },
            { id: "test2", label: "Check", status: "running", detail: ["tool log"] },
          ]}
        />
      </section>
      <section data-case="empty">
        <EmptyStateCollection>
          {count === 0 ? (
            <EmptyState>Empty</EmptyState>
          ) : (
            <EmptyStateTarget first>
              <CollectionCount value={count}>{count} items</CollectionCount>
            </EmptyStateTarget>
          )}
          <button type="button" onClick={() => setCount((c) => c + 1)}>
            Add
          </button>
        </EmptyStateCollection>
      </section>
      <section data-case="lightbox">
        <Lightbox>
          <Dialog.Root>
            <Dialog.Trigger data-image-thumbnail-trigger="" ref={origin}>
              Enlarge
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed left-1/2 top-1/2 z-50 size-72 -translate-x-1/2 -translate-y-1/2 bg-background data-open:animate-in data-closed:animate-out"
                onAnimationStart={(e) => {
                  if (origin.current && !e.currentTarget.dataset.kokonutMorph)
                    measureLightbox(e.currentTarget, origin.current);
                }}
              >
                <Dialog.Title>Preview</Dialog.Title>
                <Dialog.Close>Close</Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </Lightbox>
      </section>
      <section data-case="toast">
        <button
          onClick={() =>
            void promiseToast(
              () =>
                new Promise<void>((resolve) => {
                  finish.current = resolve;
                }),
              { pending: "Saving", success: () => "Saved", failure: "Failed" },
            )
          }
        >
          Begin
        </button>
        <button onClick={() => finish.current()}>Finish</button>
      </section>
      <section data-case="island">
        <StatusIslandRow ref={row} active={active} onActivate={setActive}>
          {["a", "b"].map((id) => (
            <Status key={id} data-status-capsule={id} onClick={() => setActive(id)}>
              {id}
            </Status>
          ))}
        </StatusIslandRow>
        <span>active {active}</span>
      </section>
      <section data-case="dock" data-row-id="1">
        <Toolbar compact>
          <button>Copy</button>
          <button>Open</button>
        </Toolbar>
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <ZCodeIntlProvider initialLocale="en-US">
    <Scene />
  </ZCodeIntlProvider>,
);
