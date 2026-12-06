export interface SubsystemStatus {
  id: string;
  name: string;
  status: "OPERATIONAL" | "DEGRADED" | "DOWN" | string;
  description: string;
}

export interface SystemTelemetry {
  status: "OPERATIONAL" | "DEGRADED" | "DOWN" | string;
  timestamp: string;
  gateway: {
    service: string;
    version: string;
    status: string;
    uptimeSeconds: number;
    usedMemoryMb: number;
    maxMemoryMb: number;
    activeThreads: number;
  };
  database: {
    provider: string;
    status: string;
    pingMs: number;
    error?: string;
  };
  subsystems: SubsystemStatus[];
  emailDiagnostics?: {
    smtpDown?: boolean;
    smtpStatus?: string;
    relayOnline?: boolean;
    relayStatus?: string;
    resendConfigured?: boolean;
    resendStatus?: string;
    resendOwnerOnlyMode?: boolean;
    primaryProvider?: string;
    message?: string;
  };
  incidents: {
    id: string;
    title: string;
    severity: string;
    status: string;
    createdAt: string;
  }[];
}
