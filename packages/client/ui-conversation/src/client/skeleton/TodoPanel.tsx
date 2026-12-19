import type { Context } from '@deepseek-ai/cordis'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TodoItem } from '@deepseek-ai/dsh-tool-todo/client'
import { Trace, TraceIcon, CircleCheckIcon, CircleDotIcon, CircleIcon, ListTodoIcon, TraceLine, TraceTitle, TraceCollapsible, TraceCollapsibleTrigger, TraceCollapsibleContent } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { NS } from '../locales.ts'

export interface TodoPanelProps {
  /** The session's current plan (empty renders nothing) — selected by the dock adapter. */
  todos: readonly TodoItem[]
  /** The dock entry's locale seat, passed down as a plain prop. */
  t: TodoDockProps['t']
}

export function TodoPanel({ todos, t }: TodoPanelProps) {
  if (todos.length === 0) return null

  return (
    <Trace className="max-h-[30vh] overflow-y-auto">
      <TraceCollapsible defaultOpen>
        <TraceCollapsibleTrigger>
          <TraceLine><TraceIcon><ListTodoIcon /></TraceIcon><TraceTitle>{t('todo.title')}</TraceTitle></TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent className="flex flex-col gap-2">
          {todos.map((item, index) => {
            const status = item.status
            return (
              <TraceLine key={index} {...(status === 'completed' ? {} : { status: status === 'in_progress' ? 'running' as const : 'pending' as const })}>
                <TraceIcon>
                  {status === 'completed' ? <CircleCheckIcon /> : status === 'in_progress' ? <CircleDotIcon /> : <CircleIcon />}
                </TraceIcon>
                <TraceTitle className="whitespace-normal">{item.content}</TraceTitle>
              </TraceLine>
            )
          })}
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}

/** Props for the projected todo dock. */
export type TodoDockProps = PropsRuntime<'conversation.input.dock'> & PropsLocale<'conversation'>

/** Renders the current todo projection, or nothing when it is absent. */
export function TodoDock({ useProjection, t }: TodoDockProps) {
  const todos = useProjection('todos')
  return <TodoPanel todos={todos ?? []} t={t} />
}

/** Registers the projected todo dock. */
export const todoDockEntry = {
  name: 'conversation-todo-dock',
  inject: ['slots'],
  apply(ctx: Context): void {
    ctx.slots.inject('conversation.input.dock', () =>
      ctx.slots.register({ name: 'conversation.input.dock', id: 'todo', order: 0, locale: NS }, TodoDock))
  },
}
