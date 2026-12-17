import type { Logger } from "@ling/contracts";
import { createMemorySampleWriteGate, memoryUsageToSampleFields, type MemorySample } from "@ling/shared";
import type { LingProtocolAgentServer } from "./server.js";

const MAINTENANCE_INTERVAL_MS = 60_000;

export function startProtocolMaintenance(server: LingProtocolAgentServer, logger: Logger): {
  stop(): void;
} {
  const memoryDiagnosticsGate = createMemorySampleWriteGate();
  const maintenance = setInterval(() => {
    try {
      server.rebalanceResidentSessions();
      server.pruneSessionEventStores();
      server.pruneDetachedChildPublishers();
      const sample: MemorySample = {
        role: "agent_node",
        ...memoryUsageToSampleFields(process.memoryUsage()),
        counters: server.collectMemoryDiagnostics(),
      };
      const reason = memoryDiagnosticsGate.evaluate(sample, Date.now());
      if (reason) {
        const { role: _role, counters, ...memoryFields } = sample;
        logger.info("Process memory sample", {
          event: "ling_protocol.process.memory_sample",
          reason,
          ...memoryFields,
          counters,
        });
      }
    } catch (error) {
      logger.warn("Periodic protocol maintenance failed", {
        event: "ling_protocol.maintenance.failed",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  }, MAINTENANCE_INTERVAL_MS);
  maintenance.unref();

  return {
    stop() {
      clearInterval(maintenance);
    },
  };
}
