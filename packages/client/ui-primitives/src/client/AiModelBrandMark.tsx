import { siClaude, siDeepseek, siGooglegemini, siMistralai, siOllama } from 'simple-icons'

/** Provider artwork shared by the model directory and the composer. */
export function AiModelBrandMark({ name, provider }: { name: string; provider?: string | undefined }) {
  const key = `${name} ${provider ?? ''}`.toLowerCase()
  const mark = key.includes('deepseek') ? siDeepseek
    : key.includes('claude') || key.includes('anthropic') ? siClaude
      : key.includes('gemini') ? siGooglegemini
        : key.includes('mistral') ? siMistralai
          : key.includes('ollama') ? siOllama : undefined
  if (!mark) return <span aria-hidden className="inline-grid size-4 shrink-0 place-items-center rounded bg-muted text-xs">{name.charAt(0)}</span>
  return (
    <svg aria-hidden className="size-4 shrink-0" viewBox="0 0 24 24" fill="currentColor">
      <path d={mark.path} />
    </svg>
  )
}
