import { Worker } from 'node:worker_threads';
import { EventEmitter } from 'node:events';
import { realpathSync } from 'node:fs';
import path from 'node:path';

export function launchGuestServiceWorker({ entry, packageRoot, env }) {
  const script = realpathSync(entry);
  const root = realpathSync(packageRoot);
  if (!script.startsWith(root + path.sep)) throw new Error('Service entry is outside the package');

  // The embedded Node library cannot launch a second copy of itself. Each service owns its own worker,
  // environment, module cache and HTTP listener for as long as the app process is alive.
  const worker = new Worker(script, { env, execArgv: [], stdout: true, stderr: true });
  const events = new EventEmitter();
  let exitCode = null;
  let signalCode = null;
  let terminating = false;
  worker.on('error', () => {
    // Worker exit is authoritative. The uncaught error must not crash the app or expose its data.
  });
  worker.once('exit', (code) => {
    exitCode = code;
    events.emit('exit', code, signalCode);
  });
  return {
    get exitCode() {
      return exitCode;
    },
    get signalCode() {
      return exitCode === null ? null : signalCode;
    },
    pid: undefined,
    stdout: worker.stdout,
    stderr: worker.stderr,
    once(event, listener) {
      events.once(event, listener);
    },
    kill(signal) {
      if (exitCode !== null || terminating) return false;
      terminating = true;
      signalCode = signal;
      void worker.terminate().catch(() => {
        terminating = false;
      });
      return true;
    },
  };
}
