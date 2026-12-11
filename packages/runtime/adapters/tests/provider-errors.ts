// 模拟供应商的 HTTP 故障，避免测试依赖特定 SDK 的异常构造器。
export class HttpFailure extends Error {
  constructor(fields: { message?: string; statusCode?: number; [key: string]: unknown }) {
    super(fields.message);
    Object.assign(this, fields, { responseStatus: fields.statusCode });
  }
}
export class RetryFailure extends Error {
  constructor(fields: { message?: string; errors: unknown[]; [key: string]: unknown }) {
    super(fields.message);
    Object.assign(this, fields, { lastError: fields.errors.at(-1) });
  }
}
