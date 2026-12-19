import { memo } from 'react'
import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ChatViewSlotProps, UseDisclosure, UsePresentation } from '../contract/slots.ts'
import { reasoningText } from '../reasoning-text.ts'

/** Filter provider signatures before handing the step to the selected renderer. */
export const ReasoningRow = memo(function ReasoningRow({
  text: rawText, running, textInteractionSource = false, renderSlot,
}: {
  text: string
  running: boolean
  textInteractionSource?: boolean
  useDisclosure: UseDisclosure
  usePresentation: UsePresentation
  t: ChatViewSlotProps['t']
} & Pick<PropsRenderSlots<'conversation.chat.reasoning.body'>, 'renderSlot'>) {
  const text = reasoningText(rawText)
  if (text !== rawText && text.trim() === '') return null
  return (
    <div data-text-interaction-source={textInteractionSource && !running ? '' : undefined}>
      {renderSlot('conversation.chat.reasoning.body', { rawText, text, running })}
    </div>
  )
})
