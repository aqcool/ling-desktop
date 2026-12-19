import type { Context } from '@deepseek-ai/cordis'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TodoItem } from '@deepseek-ai/dsh-tool-todo/client'
import { AiTodo } from '@deepseek-ai/dsh-client-ui-primitives/client'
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
    <AiTodo
      className="max-h-[30vh] overflow-y-auto"
      title={t('todo.title')}
      todos={todos.map((item, index) => ({
        id: `${index}:${item.content}`,
        content: item.content,
        status: item.status,
      }))}
    />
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
