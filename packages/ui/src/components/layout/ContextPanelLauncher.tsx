import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { FileTypeIcon } from '@/components/icons/FileTypeIcon';
import { Input } from '@/components/ui/input';
import { BLANK_URL, parseBrowserAddress } from '@/lib/browser/url';
import { isVSCodeRuntime } from '@/lib/desktop';
import { useI18n } from '@/lib/i18n';
import { getLanguageFromExtension, isImageFile, isPdfFile } from '@/lib/toolHelpers';
import { cn } from '@/lib/utils';
import { useFileSearchStore } from '@/stores/useFileSearchStore';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { ContextPanelRail } from './ContextPanelRail';

type FileHit = { path: string; name: string; relativePath: string };
type Result = { kind: 'file'; file: FileHit } | { kind: 'browser'; url: string };

function ResourceSearch({ directory, onOpen }: { directory: string; onOpen: () => void }) {
  const { t } = useI18n();
  const listId = React.useId();
  const [value, setValue] = React.useState('');
  const [index, setIndex] = React.useState(0);
  const [response, setResponse] = React.useState<{ query: string; files: FileHit[] | null }>();
  const query = value.trim();
  const browser = !isVSCodeRuntime();
  const explicitAddress = /:\/\/|^localhost(?:[:/]|$)|^[^/]+:\d+|[?#]/i.test(query);
  const fileName = !explicitAddress && (getLanguageFromExtension(query) || isImageFile(query) || isPdfFile(query));
  const address = browser && !fileName && !/^[./\\]/.test(query) ? parseBrowserAddress(query) : null;
  const url = address && address !== BLANK_URL ? new URL(address) : null;
  const search = Boolean(query && !explicitAddress);
  const hits = response?.query === query ? response.files : undefined;
  const results: Result[] = (hits ?? []).map((file) => ({ kind: 'file', file }));
  if (url && !url.username && !url.password) results.push({ kind: 'browser', url: url.href });
  const pending = search && hits === undefined;
  const placeholder = t(browser ? 'contextPanel.launcher.search' : 'mobile.files.search.placeholder');

  React.useEffect(() => {
    if (!search) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(() => {
      void useFileSearchStore.getState().searchFiles(directory, query, 12, { type: 'file', signal })
        .then((files) => { if (!signal.aborted) setResponse({ query, files }); })
        .catch(() => { if (!signal.aborted) setResponse({ query, files: null }); });
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [directory, query, search]);

  const open = (result: Result) => {
    const ui = useUIStore.getState();
    if (result.kind === 'file') ui.openContextFile(directory, result.file.path);
    else ui.openContextBrowser(directory, result.url);
    onOpen();
  };

  return (
    <div className="relative">
      <Input
        autoFocus
        role="combobox"
        aria-label={placeholder}
        aria-autocomplete="list"
        aria-controls={query ? listId : undefined}
        aria-expanded={Boolean(query)}
        aria-activedescendant={results[index] ? listId + '-' + index : undefined}
        className="h-12 rounded-full ps-10 pe-4 shadow-sm"
        placeholder={placeholder}
        value={value}
        onChange={(event) => { setValue(event.target.value); setIndex(0); }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && value) {
            event.stopPropagation();
            setValue('');
            setIndex(0);
          } else if (event.key === 'Enter' && results[index]) {
            event.preventDefault();
            open(results[index]);
          } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length) {
            event.preventDefault();
            const next = (index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
            setIndex(next);
            document.getElementById(listId + '-' + next)?.scrollIntoView({ block: 'nearest' });
          }
        }}
      />
      <Icon name="search" className="pointer-events-none absolute inset-s-4 top-4 size-4 text-muted-foreground" />
      {query && (
        <div id={listId} role="listbox" aria-label={placeholder} className="mt-3 max-h-60 overflow-y-auto">
          {!results.length ? (
            <div role="status" className="px-4 py-2 typography-ui-label text-muted-foreground">
              {t(pending ? 'commandPalette.empty.searchingFiles' : hits === null ? 'chat.search.error' : 'commandPalette.empty.noResults')}
            </div>
          ) : null}
          {results.map((result, i) => (
            <button
              key={result.kind === 'file' ? result.file.path : result.url}
              id={listId + '-' + i}
              role="option"
              aria-selected={i === index}
              tabIndex={-1}
              type="button"
              onClick={() => open(result)}
              className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start typography-ui-label hover:bg-interactive-hover', index === i && 'bg-interactive-hover')}
            >
              {result.kind === 'file' ? (
                <>
                  <FileTypeIcon filePath={result.file.path} className="size-4 shrink-0" />
                  <span dir="auto" className="truncate">{result.file.name}</span>
                  <span dir="auto" className="min-w-0 flex-1 truncate typography-micro text-muted-foreground">{result.file.relativePath}</span>
                </>
              ) : (
                <><Icon name="global" className="size-4 shrink-0" /><span dir="ltr" className="truncate">{result.url}</span></>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ContextPanelLauncher({ tabId }: { tabId?: string }) {
  const effectiveDirectory = useEffectiveDirectory();
  const directoryKey = effectiveDirectory ? normalizeContextPanelDirectoryKey(effectiveDirectory) : '';
  const finish = () => {
    if (tabId) useUIStore.getState().closeContextPanelTab(directoryKey, tabId);
  };

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-y-auto px-5 py-6">
      <div className="mx-auto my-auto w-full max-w-xl">
        <ResourceSearch key={directoryKey} directory={directoryKey} onOpen={finish} />
        <ContextPanelRail onOpen={finish} />
      </div>
    </div>
  );
}
