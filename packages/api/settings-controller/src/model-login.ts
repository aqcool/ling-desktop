/** Private settings interaction for the OAuth flows registered by llm-pi-ai. */
import { ReadableStream } from 'node:stream/web'
import type { Context } from '@deepseek-ai/cordis'
import type { AuthorizationPrompt } from '@deepseek-ai/dsh-authorization'
import { credentialKeyId, credentialKeyScope, type CredentialKey } from '@deepseek-ai/dsh-credentials'
import { principalOf, RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import type { ModelAccount, ModelLoginFrame, ModelLoginReply } from './types.ts'

function unavailable(): never {
  throw new RemoteError('models/provider-credentials-unavailable', 'Provider account unavailable', {})
}

function flows(ctx: Context) {
  if (principalOf(ctx.invocation) !== undefined) unavailable()
  return (ctx.get('authorization')?.list() ?? []).filter(entry =>
    credentialKeyScope(entry.key) === 'llm-pi-ai' && entry.methods.some(method => method.id === 'oauth'))
}

function accountKey(ctx: Context, provider: string): CredentialKey {
  const flow = flows(ctx).find(entry => credentialKeyId(entry.key) === provider)
  if (flow === undefined || flow.inFlight) unavailable()
  return flow.key
}

/**
 * Read tags only. Never send a credential record to the editor.
 * @param ctx - Host context for the owner's settings request.
 * @returns Pi providers with OAuth and the presence of a local grant for each.
 */
export async function listAccounts(ctx: Context): Promise<ModelAccount[]> {
  const offered = flows(ctx)
  const credentials = ctx.get('credentials')
  if (credentials === undefined || !offered.length) return []
  const records = new Map((await credentials.listRecords()).map(record => [record.key, record.kind]))
  return offered.filter(flow => records.get(flow.key) !== 'api-key').map(({ key }) => ({
    provider: credentialKeyId(key), signedIn: records.get(key) === 'grant',
  }))
}

/**
 * Remove only a registered grant, preserving named API keys.
 * @param ctx - Host context for the owner's settings request.
 * @param provider - Registered Pi provider ID.
 */
export async function logout(ctx: Context, provider: string): Promise<void> {
  const key = accountKey(ctx, provider)
  const credentials = ctx.get('credentials')
  if (credentials === undefined) unavailable()
  const info = await credentials.describeRecord(key)
  if (info.kind === 'grant' && accountKey(ctx, provider) === key) await credentials.deleteRecord(key)
}

/**
 * Withdraw a pending prompt when the browser callback completes first.
 * @param ctx - Host context with the owner's private reply stream.
 * @param provider - Registered Pi provider ID.
 * @param signal - Cancels the attempt when the editor closes the stream.
 * @returns Sign-in notices, prompts, withdrawals and the final outcome.
 */
export async function* login(ctx: Context, provider: string, signal: AbortSignal): AsyncIterable<ModelLoginFrame> {
  const authorization = ctx.get('authorization')
  const invocation = ctx.invocation
  if (invocation === undefined || authorization === undefined) unavailable()
  const key = accountKey(ctx, provider)
  const info = await ctx.get('credentials')?.describeRecord(key)
  if (!info?.writable || info.kind === 'api-key') unavailable()
  const answers = invocation.uplink<ModelLoginReply>()[Symbol.asyncIterator]()
  const stop = new AbortController()
  const lifetime = AbortSignal.any([signal, invocation.peer.signal, stop.signal])
  let sequence = 0
  const output = new ReadableStream<ModelLoginFrame>({
    start(controller) {
      const send = (frame: ModelLoginFrame): void => {
        if (!lifetime.aborted) controller.enqueue(frame)
      }
      const prompt = async (question: AuthorizationPrompt): Promise<string> => {
        const id = ++sequence
        const active = question.signal === undefined ? lifetime : AbortSignal.any([lifetime, question.signal])
        active.throwIfAborted()
        if (question.kind === 'select') {
          send({ kind: 'select', id, message: question.message, options: question.options.map(({ id, label }) => ({ id, label })) })
        } else {
          send({ kind: question.kind, id, message: question.message,
            ...question.placeholder === undefined ? {} : { placeholder: question.placeholder } })
        }
        const withdrawn = Promise.withResolvers<never>()
        const abort = (): void => {
          send({ kind: 'withdrawn', id })
          withdrawn.reject(active.reason)
        }
        active.addEventListener('abort', abort, { once: true })
        try {
          const answer = await Promise.race([answers.next(), withdrawn.promise])
          if (answer.done || answer.value.id !== id || answer.value.value.length > 16384
            || (question.kind === 'select' && !question.options.some(option => option.id === answer.value.value))) unavailable()
          return answer.value.value
        } finally {
          active.removeEventListener('abort', abort)
        }
      }
      void authorization.begin({
        key, method: 'oauth', signal: lifetime,
        interaction: { prompt, notify: (notice) => { send({ kind: 'notice', ...notice }) } },
      }).then(
        (outcome) => { send({ kind: outcome.status }) },
        // 供应商异常可能带有完整的换票响应，不能转发或写入日志。
        () => { send({ kind: 'failed' }) },
      ).finally(() => { if (!stop.signal.aborted) controller.close() })
    },
    cancel() { stop.abort() },
  })
  try {
    yield* output
  } finally {
    stop.abort()
    await answers.return?.()
  }
}
