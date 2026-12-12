import { Worker } from "node:worker_threads";

import {
  isLingDataSizeScanResult,
  type LingDataSizeScanRequest,
  type LingDataSizeScanResult,
} from "./lingDataSizeScanner.js";

export function scanLingDataDirectoryInWorker(
  request: LingDataSizeScanRequest,
  signal: AbortSignal,
): Promise<LingDataSizeScanResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./lingDataSizeWorker.js", import.meta.url), {
      workerData: request,
    });
    let settled = false;

    const finish = (run: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      signal.removeEventListener("abort", abort);
      run();
    };
    const abort = () => {
      void worker.terminate();
      finish(() => reject(new DOMException("Ling data size scan aborted", "AbortError")));
    };

    worker.once("message", (message: unknown) => {
      const response = message as { ok?: unknown; result?: unknown; error?: unknown };
      if (response.ok === true && isLingDataSizeScanResult(response.result)) {
        finish(() => resolve(response.result as LingDataSizeScanResult));
        return;
      }
      finish(() =>
        reject(
          new Error(
            response.ok === false && typeof response.error === "string"
              ? response.error
              : "Invalid Ling data size worker response",
          ),
        ),
      );
    });
    worker.once("error", (error) => finish(() => reject(error)));
    worker.once("exit", (code) => {
      if (code !== 0) {
        finish(() => reject(new Error(`Ling data size worker exited with code ${code}`)));
      }
    });
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) {
      abort();
      return;
    }
    worker.unref();
  });
}
