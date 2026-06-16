// Global Shared Interfaces For QuickCart Feedback Intelligence System

export interface Feedback {
  id: string;
  original_id?: string | null;
  timestamp: string;               // ISO 8601 standardized or "unknown"
  source: string;
  rating?: number | null;          // rating (nullable)
  feedback_text: string;
  sentiment: "positive" | "negative" | "neutral" | string;
  category: "Billing" | "App Bug" | "Delivery" | "Staff/Support" | "Other" | string;
  ai_summary?: string | null;
  enrichment_status: string;       // "PENDING" | "PROCESSED" | "ENRICHED"
  processed_at: string;
  alerts?: AlertLog[];
  overrides?: ManualOverride[];
}

export interface CleaningSummary {
  totalRows: number;
  duplicatesRemoved: number;
  invalidRowsRemoved: number;
  rowsKept: number;
}

export interface AuditLog {
  id: string;
  action: string;
  entityName: string;
  entityId: string;
  performedBy: string;
  details: string;
  createdAt: string;
}

export interface AlertLog {
  id: string;
  triggerType: string;
  message: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  status: "UNRESOLVED" | "ACKNOWLEDGED" | "RESOLVED";
  resolvedAt: string | null;
  createdAt: string;
  feedbackId: string;
  feedback?: Feedback;
}

export interface ManualOverride {
  id: string;
  reason: string;
  field: string;
  originalValue: string;
  newValue: string;
  appliedBy: string;
  createdAt: string;
  feedbackId: string;
}

export interface DashboardStats {
  counters: {
    totalFeedback: number;
    unresolvedAlerts: number;
    resolvedAlerts: number;
    manualOverridesCount: number;
  };
  distributions: {
    ratings: { rating: number; count: number }[];
    sentiments: { sentiment: string; count: number }[];
    categories: { category: string; count: number }[];
  };
  feedbacksSample: {
    rating?: number | null;
    sentiment: string;
    category: string;
    processed_at: string;
    timestamp?: string | null;
  }[];
}
