import { AsyncLocalStorage } from "node:async_hooks";

type Transport = typeof globalThis.fetch;
const transports = new AsyncLocalStorage<Transport>();
let active = 0;
let restore: (() => void) | undefined;

// Pi 的 OAuth 实现直接调用全局 fetch。按异步调用链路由，避免登录期间把其他窗口或普通请求送进同一代理。
export async function withPiAuthFetch<T>(
  transport: Transport,
  operation: () => Promise<T>,
): Promise<T> {
  if (transport === globalThis.fetch) return operation();
  if (active++ === 0) {
    const original = globalThis.fetch;
    const routed: Transport = (...args) => {
      const current = transports.getStore();
      return current ? transports.exit(() => current(...args)) : original(...args);
    };
    globalThis.fetch = routed;
    restore = () => {
      if (globalThis.fetch === routed) globalThis.fetch = original;
    };
  }
  try {
    return await transports.run(transport, operation);
  } finally {
    if (--active === 0) {
      restore?.();
      restore = undefined;
    }
  }
}
