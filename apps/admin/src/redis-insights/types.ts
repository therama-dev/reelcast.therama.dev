export type HealthStatus = "healthy" | "warning" | "critical";
export type CheckStatus = HealthStatus | "unknown";
export type WindowOption = "7" | "14" | "30" | "90" | "all";
export type Granularity = "daily" | "weekly";

export interface NamespaceSummary {
  namespace: string;
  hits: number;
  misses: number;
  hitRatio: number | null;
  sets: number;
  commands: number;
  errors: number;
  invalidated: number;
  operations: number;
  p50Ms: number | null;
  p99Ms: number | null;
}

export interface TrendPoint {
  bucket: string;
  apiHitRatio: number | null;
  hits: number;
  misses: number;
  errors: number;
  p50Ms: number | null;
  p99Ms: number | null;
  commandsProcessed: number;
  evictedKeys: number;
  expiredKeys: number;
  netInputMb: number;
  netOutputMb: number;
  peakMemoryMb: number;
  peakClients: number;
  peakOpsPerSec: number;
}

interface ReportBase {
  generatedAt: string;
  windowDays: number | null;
  granularity: Granularity;
  enabled: boolean;
  namespaces: NamespaceSummary[];
  trends: TrendPoint[];
}

export interface LiveReport extends ReportBase {
  available: true;
  health: {
    score: number;
    overallStatus: HealthStatus;
    checks: Array<{
      id: string;
      label: string;
      status: CheckStatus;
      value: string;
      target: string;
      detail: string;
      recommendation?: string;
    }>;
  };
  instance: {
    version: string;
    uptimeSeconds: number;
    usedMemory: number;
    peakMemory: number;
    maxMemory: number;
    evictionPolicy: string;
    fragmentationRatio: number;
    connectedClients: number;
    blockedClients: number;
    maxClients: number;
    opsPerSec: number;
    defaultTtlSeconds: number;
    databases: Array<{ db: string; keys: number; expires: number; avgTtlMs: number }>;
    persistence: {
      aofEnabled: boolean;
      aofSizeBytes: number;
      lastAofWrite: string | null;
      lastAofRewrite: string | null;
      lastRdbSave: string | null;
    };
  };
  live: {
    apiHitRatio: number | null;
    p99Ms: number | null;
    serverHitRatio: number | null;
    evictedKeys: number;
    expiredKeys: number;
    rejectedConnections: number;
    commandStats: Array<{
      command: string;
      calls: number;
      usecPerCall: number;
      failedCalls: number;
    }>;
    slowlog: Array<{
      id: number;
      at: string;
      durationMs: number;
      command: string;
      namespace: string | null;
    }>;
  };
  keyspace: {
    sampledKeys: number;
    complete: boolean;
    namespaces: Array<{
      namespace: string;
      keys: number;
      bytes: number;
      largestBytes: number;
      withoutTtl: number;
      avgTtlSeconds: number | null;
    }>;
  };
}

export interface OfflineReport extends ReportBase {
  available: false;
  health: null;
  instance: null;
  live: null;
  keyspace: null;
}

export type RedisInsightsData = LiveReport | OfflineReport;
