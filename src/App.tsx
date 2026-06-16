import { useState, useEffect, useCallback, useMemo } from "react";
import { Feedback, AlertLog, AuditLog, DashboardStats } from "./types.js";
import DashboardView from "./components/DashboardView.js";
import FeedbackListView from "./components/FeedbackListView.js";
import AlertsView from "./components/AlertsView.js";
import AuditTrailView from "./components/AuditTrailView.js";
import NewFeedbackForm from "./components/NewFeedbackForm.js";
import ManualOverrideModal from "./components/ManualOverrideModal.js";
import CSVUploadComponent from "./components/CSVUploadComponent.js";
import { motion, AnimatePresence } from "motion/react";
import { 
  Activity, 
  BarChart4, 
  MessageSquare, 
  ShieldAlert, 
  History, 
  RefreshCw, 
  Database, 
  PlusCircle, 
  Clock, 
  Compass,
  AlertCircle,
  Upload
} from "lucide-react";

export default function App() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "feedback" | "alerts" | "audit" | "csv-upload">("dashboard");
  
  // App state
  const [feedbackList, setFeedbackList] = useState<Feedback[]>([]);
  const [alerts, setAlerts] = useState<AlertLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  
  // Track selected CSV upload IDs to show only insights for that uploaded CSV
  const [uploadedFeedbackIds, setUploadedFeedbackIds] = useState<string[] | null>(null);

  // Filter feedback items dynamically
  const filteredFeedbackListForViews = useMemo(() => {
    if (!uploadedFeedbackIds) return feedbackList;
    return feedbackList.filter(item => uploadedFeedbackIds.includes(item.id));
  }, [feedbackList, uploadedFeedbackIds]);

  // Filter alerts dynamically
  const filteredAlertsForViews = useMemo(() => {
    if (!uploadedFeedbackIds) return alerts;
    return alerts.filter(item => uploadedFeedbackIds.includes(item.feedbackId));
  }, [alerts, uploadedFeedbackIds]);

  // Dynamically compute stats from the current filtered feedback array
  const computedStats = useMemo<DashboardStats | null>(() => {
    if (!stats) return null;
    
    const list = filteredFeedbackListForViews;
    const alertList = filteredAlertsForViews;
    
    const totalFeedback = list.length;
    const unresolvedAlerts = alertList.filter(a => a.status === "UNRESOLVED").length;
    const resolvedAlerts = alertList.filter(a => a.status === "RESOLVED").length;
    
    // Count overrides only for the filtered list
    const manualOverridesCount = list.reduce((acc, current) => {
      return acc + (current.overrides?.length || 0);
    }, 0);

    const ratingCountsMap: Record<number, number> = {};
    const sentimentCountsMap: Record<string, number> = {};
    const categoryCountsMap: Record<string, number> = {};

    list.forEach(item => {
      if (item.rating !== null && item.rating !== undefined) {
        ratingCountsMap[item.rating] = (ratingCountsMap[item.rating] || 0) + 1;
      }
      if (item.sentiment) {
        sentimentCountsMap[item.sentiment] = (sentimentCountsMap[item.sentiment] || 0) + 1;
      }
      if (item.category) {
        categoryCountsMap[item.category] = (categoryCountsMap[item.category] || 0) + 1;
      }
    });

    const ratings = Object.entries(ratingCountsMap).map(([rating, count]) => ({
      rating: Number(rating),
      count,
    }));

    const sentiments = Object.entries(sentimentCountsMap).map(([sentiment, count]) => ({
      sentiment,
      count,
    }));

    const categories = Object.entries(categoryCountsMap).map(([category, count]) => ({
      category,
      count,
    }));

    const feedbacksSample = list.map(item => ({
      rating: item.rating,
      sentiment: item.sentiment,
      category: item.category,
      processed_at: item.processed_at,
      timestamp: item.timestamp,
    }));

    return {
      counters: {
        totalFeedback,
        unresolvedAlerts,
        resolvedAlerts,
        manualOverridesCount,
      },
      distributions: {
        ratings,
        sentiments,
        categories,
      },
      feedbacksSample,
    };
  }, [stats, filteredFeedbackListForViews, filteredAlertsForViews]);
  
  // UI States
  const [loading, setLoading] = useState<boolean>(true);
  const [showSimulator, setShowSimulator] = useState<boolean>(false);
  const [overrideTarget, setOverrideTarget] = useState<{ feedback: Feedback; field: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Central refresh mechanism
  const refreshData = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const [feedRes, alertsRes, auditsRes, statsRes] = await Promise.all([
        fetch("/api/feedback"),
        fetch("/api/alerts"),
        fetch("/api/audit-logs"),
        fetch("/api/dashboard/stats"),
      ]);

      if (!feedRes.ok || !alertsRes.ok || !auditsRes.ok || !statsRes.ok) {
        throw new Error("One or more server telemetry requests failed.");
      }

      const [feedData, alertsData, auditsData, statsData] = await Promise.all([
        feedRes.json(),
        alertsRes.json(),
        auditsRes.json(),
        statsRes.json(),
      ]);

      setFeedbackList(feedData);
      setAlerts(alertsData);
      setAuditLogs(auditsData);
      setStats(statsData);
    } catch (err: any) {
      console.error("Failed to load QuickCart stats:", err);
      setErrorMessage("Unable to sync telemetry. Ensure server is active and SQLite database is loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    refreshData();
  }, [refreshData]);



  // Submit Feedback Simulation
  const handleNewFeedbackSubmit = async (data: any) => {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const errRes = await res.json();
      throw new Error(errRes.error || "Failed to submit customer review.");
    }
    const newFeedback = await res.json();
    setUploadedFeedbackIds(prev => prev ? [...prev, newFeedback.id] : null);
    await refreshData();
  };

  // Resolve Alert Log
  const handleResolveAlert = async (id: string, comment: string) => {
    const res = await fetch(`/api/alerts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "RESOLVED", resolvedBy: "admin@quickcart.com" }),
    });
    if (!res.ok) throw new Error("Failed to update status on target alert.");
    await refreshData();
  };

  // Apply Parameter Override Mutator
  const handleApplyOverride = async (overrideData: any) => {
    const res = await fetch("/api/overrides", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(overrideData),
    });
    if (!res.ok) {
      const errRes = await res.json();
      throw new Error(errRes.error || "Override database update rejected.");
    }
    await refreshData();
  };

  // On CSV upload success, cache inserted IDs, reload core dataset, and switch to dashboard automatically
  const handleCSVUploadSuccess = useCallback(async (insertedIds: string[]) => {
    setUploadedFeedbackIds(insertedIds);
    await refreshData();
    setActiveTab("dashboard");
  }, [refreshData]);

  const pendingAlertsCount = filteredAlertsForViews.filter(a => a.status !== "RESOLVED").length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col" id="app-viewport">
      {/* Primary Navigation Shell */}
      <header className="bg-slate-900 text-white shadow-md sticky top-0 z-40" id="main-app-header">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          {/* Logo Branding */}
          <div className="flex items-center space-x-3" id="brand-logo-panel">
            <div className="bg-gradient-to-tr from-blue-500 to-indigo-600 p-2 rounded-lg text-white">
              <Activity size={24} className="animate-pulse" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent">
                QuickCart Feedback Intelligence
              </h1>
              <div className="flex items-center space-x-2 text-[10px] font-mono text-slate-400 mt-0.5">
                <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span>TELEMETRY ACTIVE</span>
                <span>•</span>
                <span>SQLITE DIRECT SQL</span>
              </div>
            </div>
          </div>

          {/* Quick Actions Global Panel */}
          <div className="flex flex-wrap items-center gap-2.5" id="header-system-controls">
            <button
              onClick={() => setShowSimulator(true)}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition text-xs font-semibold flex items-center space-x-1.5 shadow"
            >
              <PlusCircle size={14} />
              <span>Simulator Post</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6" id="dashboard-main-stage">
        
        {/* Tab Selection Row - Always visible to ensure seamless ingestion access */}
        <div className="flex border-b border-slate-200" id="tabs-navigation-panel">
          <button
            onClick={() => setActiveTab("dashboard")}
            className={`pb-4 px-4 font-semibold text-sm transition-all border-b-2 flex items-center space-x-2 ${
              activeTab === "dashboard"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
          >
            <BarChart4 size={16} />
            <span>Overview Analytics</span>
          </button>
          <button
            onClick={() => setActiveTab("feedback")}
            className={`pb-4 px-4 font-semibold text-sm transition-all border-b-2 flex items-center space-x-2 ${
              activeTab === "feedback"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
          >
            <MessageSquare size={16} />
            <span>Feedback Console ({filteredFeedbackListForViews.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("alerts")}
            className={`pb-4 px-4 font-semibold text-sm transition-all border-b-2 flex items-center space-x-2 ${
              activeTab === "alerts"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
          >
            <ShieldAlert size={16} />
            <span>System Alerts</span>
            {pendingAlertsCount > 0 && (
              <span className="bg-rose-500 text-white text-[10px] font-bold h-5 px-1.5 rounded-full flex items-center justify-center animate-bounce">
                {pendingAlertsCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("audit")}
            className={`pb-4 px-4 font-semibold text-sm transition-all border-b-2 flex items-center space-x-2 ${
              activeTab === "audit"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
          >
            <History size={16} />
            <span>Audit Logs ({auditLogs.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("csv-upload")}
            className={`pb-4 px-4 font-semibold text-sm transition-all border-b-2 flex items-center space-x-2 ${
              activeTab === "csv-upload"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-indigo-500 hover:text-indigo-600"
            }`}
          >
            <Upload size={16} />
            <span className="text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded text-[11px] uppercase tracking-wide">
              CSV Ingest Pipeline
            </span>
          </button>
        </div>

        {/* Selective telemetry isolation notification banner */}
        {uploadedFeedbackIds && (
          <div className="bg-indigo-50 border border-indigo-100 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs text-xs font-semibold text-indigo-900" id="filter-selective-banner">
            <div className="flex items-center space-x-2">
              <span className="flex h-2 w-2 rounded-full bg-indigo-600 animate-pulse shrink-0" />
              <span>Currently showing analytics & feedback entries derived strictly from the uploaded CSV file ({filteredFeedbackListForViews.length} insights recorded).</span>
            </div>
            <button 
              onClick={() => setUploadedFeedbackIds(null)}
              className="px-3.5 py-1.5 bg-white hover:bg-slate-50 border border-indigo-200 text-indigo-700 rounded-lg shadow-xs cursor-pointer transition active:scale-95 font-bold uppercase tracking-wider text-[10px]"
            >
              Reset to Show Full Log Database
            </button>
          </div>
        )}

        {/* Active Tab View Render Stage */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.15 }}
            className="outline-none"
          >
            {activeTab === "dashboard" && (computedStats || stats) && <DashboardView stats={computedStats || stats!} />}
            {activeTab === "dashboard" && !(computedStats || stats) && (
              <div className="bg-white border border-slate-100 rounded-xl p-12 text-center max-w-2xl mx-auto shadow-sm">
                <p className="text-slate-500">Dashboard telemetry data is unavailable. Please check backend connection or upload a CSV.</p>
              </div>
            )}
            {activeTab === "feedback" && (
              <FeedbackListView
                feedbackList={filteredFeedbackListForViews}
                alerts={filteredAlertsForViews}
                onRefresh={refreshData}
                onTriggerOverride={(feedback, field) => setOverrideTarget({ feedback, field })}
              />
            )}
            {activeTab === "alerts" && (
              <AlertsView alerts={filteredAlertsForViews} onResolveAlert={handleResolveAlert} />
            )}
            {activeTab === "audit" && <AuditTrailView auditLogs={auditLogs} />}
            {activeTab === "csv-upload" && <CSVUploadComponent onUploadSuccess={handleCSVUploadSuccess} />}
          </motion.div>
        </AnimatePresence>

        {/* Global Modal Overlay: New Feedback Simulator Posting Form */}
        {showSimulator && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-xl border border-slate-100 max-w-lg w-full overflow-hidden">
              <NewFeedbackForm
                onSubmitFeedback={handleNewFeedbackSubmit}
                onClose={() => setShowSimulator(false)}
              />
            </div>
          </div>
        )}

        {/* Global Modal Overlay: Manual Value Correction System Override */}
        {overrideTarget && (
          <ManualOverrideModal
            feedback={overrideTarget.feedback}
            field={overrideTarget.field}
            onClose={() => setOverrideTarget(null)}
            onApplyOverride={handleApplyOverride}
          />
        )}
      </main>

      {/* Corporate Footprint Info */}
      <footer className="bg-slate-900 text-slate-400 border-t border-slate-800 text-xs py-4 px-6 text-center" id="main-app-footer">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <p>© 2026 QuickCart Inc. Feedback Intelligence System.</p>
        </div>
      </footer>
    </div>
  );
}
