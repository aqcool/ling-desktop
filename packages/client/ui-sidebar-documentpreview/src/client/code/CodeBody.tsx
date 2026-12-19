/** Incrementally highlighted source; the document owner supplies the accumulated text and wrap preference. */
import type { ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { CodeBlock, languageForPath, useCodeDisplay } from '@deepseek-ai/dsh-client-ui-components/client'
import { parseFileAddress } from '@deepseek-ai/dsh-util-workspace-path'
import type { DocumentPreviewProps } from '../document/contract.ts'
import type {} from './locales.ts'

/** Document owner props and this renderer's localized controls. */
export type CodeBodyProps = DocumentPreviewProps & PropsLocale<'sidebarCodePreview'>

/** @param props - accumulated document contents and framework props. @returns one stable CodeBlock, or no body for byte contents. */
export function CodeBody({ resourceAddress, content, wrap, scrollportRef, t }: CodeBodyProps): ReactNode {
  const display = useCodeDisplay()
  if (content.kind !== 'text') return null
  const file = parseFileAddress(resourceAddress)
  if (file === undefined) throw new Error(`ui-sidebar-documentpreview: not a file address "${resourceAddress}"`)
  const language = languageForPath(file.path)
  return (
    <div className="group/code flex flex-auto flex-col size-full min-w-0 min-h-0 overflow-hidden whitespace-normal" data-code-preview data-wrap={wrap}>
      <CodeBlock
        className="[--dsl-code-block-border-radius:0px] [--dsl-code-block-line-white-space:pre] group-data-[wrap=true]/code:[--dsl-code-block-line-white-space:pre-wrap] [--dsl-code-block-background:transparent] flex flex-auto flex-col h-full min-h-0 static m-0 min-w-0 [&>[data-code-block-content]]:relative [&>[data-code-block-content]]:block [&>[data-code-block-content]]:flex-auto [&>[data-code-block-content]]:min-w-0 [&>[data-code-block-content]]:min-h-0 [&>[data-code-block-content]]:overflow-auto [&>[data-code-block-content]::-webkit-scrollbar-track]:m-0.5 [&_pre]:box-border [&_pre]:p-4 [&_pre]:min-w-full [&_pre]:overflow-visible [&_pre]:whitespace-pre [&_pre]:break-normal [&_pre]:[overflow-wrap:normal] group-data-[wrap=true]/code:[&_pre]:whitespace-pre-wrap group-data-[wrap=true]/code:[&_pre]:wrap-anywhere"
        contentRef={scrollportRef}
        code={content.text}
        lang={language}
        streaming={!content.eof}
        wrap={wrap}
        lineNumbers={display.lineNumbers ?? true}
        copyLabel={t('copy')}
        copiedLabel={t('copied')}
        toolbarLabels={{ codeLabel: t('codeBlock.title'), wrapLabel: t('codeBlock.wrap'), unwrapLabel: t('codeBlock.unwrap') }}
      />
    </div>
  )
}
