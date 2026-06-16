import { useState, useMemo } from "react";
import { AlertLog, Feedback } from "../types.js";
import { CheckCircle2, ShieldAlert, Zap, Clock, ShieldCheck, Mail, Filter } from "lucide-react";

interface Props {
  alerts: AlertLog[];
  onResolveAlert: (id: string, comment: string) => Promise<void>;
}

export default function AlertsView({ alerts, onResolveAlert }: Props) {
  const [activeTab, setActiveTab] = useState<"ALL" | "UNRESOLVED" | "RESOLVED">("UNRESOLVED");
  const [resolverNotes, setResolverNotes] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<Record<string, boolean>>({});

  // Filters for Alert Desk
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [triggerFilter, setTriggerFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [ratingFilter, setRatingFilter] = useState<string>("ALL");

  const uniqueTriggerTypes = useMemo(() => {
    const types = new Set<string>();
    alerts.forEach((a) => {
      if (a.triggerType) {
        types.add(a.triggerType);
      }
    });
    return Array.from(types).sort();
  }, [alerts]);

  const uniqueCategories = useMemo(() => {
    const cats = new Set<string>();
    alerts.forEach((a) => {
      if (a.feedback?.category) {
        cats.add(a.feedback.category);
      }
    });
    return Array.from(cats).sort();
  }, [alerts]);

  const handleClearFilters = () => {
    setTriggerFilter("ALL");
    setCategoryFilter("ALL");
    setRatingFilter("ALL");
    setSearchTerm("");
  };

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      // 1. Tab Selector (Main Status Filter)
      if (activeTab === "UNRESOLVED" && alert.status === "RESOLVED") return false;
      if (activeTab === "RESOLVED" && alert.status !== "RESOLVED") return false;

      // 3. Trigger Scenario
      if (triggerFilter !== "ALL" && alert.triggerType !== triggerFilter) return false;

      // 4. Topic Category (if alert has associated feedback)
      if (categoryFilter !== "ALL") {
        if (!alert.feedback || alert.feedback.category !== categoryFilter) {
          return false;
        }
      }

      // 5. Star Rating (if alert has associated feedback)
      if (ratingFilter !== "ALL") {
        if (!alert.feedback) return false;
        const rVal = alert.feedback.rating;
        if (rVal === null || rVal === undefined) return false;

        if (ratingFilter === "LOW") {
          if (rVal > 2) return false;
        } else if (ratingFilter === "HIGH") {
          if (rVal < 4) return false;
        } else {
          if (rVal !== parseInt(ratingFilter, 10)) return false;
        }
      }

      // 6. Search Term within messages, triggers or commentary
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        const msgMatch = (alert.message || "").toLowerCase().includes(query);
        const triggerMatch = (alert.triggerType || "").toLowerCase().includes(query);
        const fbTextMatch = alert.feedback && alert.feedback.feedback_text 
          ? alert.feedback.feedback_text.toLowerCase().includes(query) 
          : false;
        const fbIdMatch = alert.feedback && alert.feedback.original_id 
          ? String(alert.feedback.original_id).toLowerCase().includes(query) 
          : false;

        if (!msgMatch && !triggerMatch && !fbTextMatch && !fbIdMatch) {
          return false;
        }
      }

      return true;
    });
  }, [alerts, activeTab, triggerFilter, categoryFilter, ratingFilter, searchTerm]);

  const handleResolve = async (id: string) => {
    const note = resolverNotes[id] || "Alert acknowledged and addressed by Support Operator.";
    setSubmitting((prev) => ({ ...prev, [id]: true }));
    try {
      await onResolveAlert(id, note);
      // clear note
      setResolverNotes((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (err) {
      console.error("Failed to resolve alert:", err);
    } finally {
      setSubmitting((prev) => ({ ...prev, [id]: false }));
    }
  };

  return (
    <div className="bg-white border border-slate-100 rounded-xl shadow-sm" id="alerts-control-desk">
      {/* View Selectors */}
      <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4" id="alerts-desk-tabs">
        <div>
          <h2 className="text-base font-bold text-slate-800 tracking-tight" id="alerts-desk-title">Alert Desk Engine</h2>
          <p className="text-xs text-slate-400 mt-0.5">Automated safety and dissatisfaction alarms triggered by telemetry classifiers.</p>
        </div>

        <div className="flex bg-slate-100 p-1.5 rounded-lg space-x-1" id="alerts-state-filter-tabs">
          <button
            onClick={() => setActiveTab("UNRESOLVED")}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
              activeTab === "UNRESOLVED"
                ? "bg-white text-rose-600 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Active / Unresolved ({alerts.filter((a) => a.status !== "RESOLVED").length})
          </button>
          <button
            onClick={() => setActiveTab("RESOLVED")}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
              activeTab === "RESOLVED"
                ? "bg-white text-emerald-600 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Archived / Resolved ({alerts.filter((a) => a.status === "RESOLVED").length})
          </button>
          <button
            onClick={() => setActiveTab("ALL")}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
              activeTab === "ALL"
                ? "bg-white text-slate-800 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            All Hist ({alerts.length})
          </button>
        </div>
      </div>

      {/* Filter Section */}
      <div className="p-4 bg-slate-50 border-b border-slate-100 flex flex-wrap items-end gap-3 rounded-none overflow-visible">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Search Keyword
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Search triggers or messages..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs p-2 pl-8 border border-slate-200 rounded-md bg-white focus:outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-400"
            />
            <Filter size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
          </div>
        </div>

        <div className="min-w-[120px]">
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Category
          </label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full text-xs p-2 border border-slate-200 rounded-md bg-white text-slate-700 cursor-pointer focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            {uniqueCategories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="min-w-[160px]">
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Trigger Type
          </label>
          <select
            value={triggerFilter}
            onChange={(e) => setTriggerFilter(e.target.value)}
            className="w-full text-xs p-2 border border-slate-200 rounded-md bg-white text-slate-700 cursor-pointer focus:outline-none"
          >
            <option value="ALL">All Triggers</option>
            {uniqueTriggerTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[140px]">
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Rating Level
          </label>
          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="w-full text-xs p-2 border border-slate-200 rounded-md bg-white text-slate-700 cursor-pointer focus:outline-none"
          >
            <option value="ALL">Any</option>
            <option value="LOW">Low (1-2 Stars)</option>
            <option value="HIGH">High (4-5 Stars)</option>
            <option value="1">1 Star</option>
            <option value="2">2 Stars</option>
            <option value="3">3 Stars</option>
            <option value="4">4 Stars</option>
            <option value="5">5 Stars</option>
          </select>
        </div>

        <div>
           {/* Clear Filter Button */}
           <button
             onClick={handleClearFilters}
             className="px-3 py-2 text-xs font-semibold text-slate-500 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-800 transition"
           >
             Clear Filters
           </button>
        </div>
      </div>

      {/* Alerts Logs Dataset List */}
      <div className="divide-y divide-slate-100" id="alerts-list">
        {filteredAlerts.length === 0 ? (
          <div className="p-12 text-center text-slate-400" id="empty-alerts-placeholder">
            <div className="h-12 w-12 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mx-auto mb-3">
              <ShieldCheck size={24} />
            </div>
            <p className="text-sm font-medium">No alerts flagged in this class</p>
            <p className="text-xs mt-1">Excellent job! Customer support SLA thresholds are healthy.</p>
          </div>
        ) : (
          filteredAlerts.map((alert) => (
            <div key={alert.id} className={`p-6 transition-all ${alert.status === 'RESOLVED' ? 'bg-slate-50/40' : 'bg-white'}`} id={`alert-item-${alert.id}`}>
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="flex items-start space-x-3.5">
                  {/* Status Indicator */}
                  <div className="mt-0.5">
                    {alert.status === "RESOLVED" ? (
                      <div className="bg-emerald-100 text-emerald-600 p-2 rounded-full">
                        <CheckCircle2 size={18} />
                      </div>
                    ) : alert.severity === "CRITICAL" ? (
                      <div className="bg-rose-100 text-rose-500 p-2 rounded-full animate-bounce">
                        <ShieldAlert size={18} />
                      </div>
                    ) : (
                      <div className="bg-amber-100 text-amber-500 p-2 rounded-full">
                        <Zap size={18} />
                      </div>
                    )}
                  </div>

                  {/* Message Detail Block */}
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-mono font-bold tracking-wider uppercase bg-slate-100 px-2 py-0.5 rounded text-slate-600">
                        {alert.triggerType}
                      </span>
                      <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded ${
                        alert.severity === "CRITICAL"
                          ? "bg-rose-500 text-white"
                          : alert.severity === "WARNING"
                          ? "bg-amber-400 text-slate-900"
                          : "bg-blue-100 text-blue-800"
                      }`}>
                        {alert.severity}
                      </span>
                    </div>

                    <p className="mt-2 text-sm font-medium text-slate-800">{alert.message}</p>

                    {/* Feedback reference panel */}
                    {alert.feedback && (
                      <div className="mt-3.5 bg-slate-50 border border-slate-100 rounded-lg p-3 max-w-2xl text-xs" id={`alert-reference-${alert.id}`}>
                        <div className="flex items-center space-x-2 font-semibold text-slate-600">
                          <span className="text-slate-800">Source: {alert.feedback.source}</span>
                          <span className="text-slate-300">|</span>
                          <span className="font-mono text-[11px] text-slate-400 flex items-center">
                            ID: {alert.feedback.original_id || "None"}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-500 italic">" {alert.feedback.feedback_text} "</p>
                        <div className="mt-2 flex items-center space-x-2">
                          <span className="text-slate-400 font-mono">Topic: {alert.feedback.category.toUpperCase()}</span>
                          <span className="text-slate-300">•</span>
                          <span className="text-slate-400 font-mono">Rating: {alert.feedback.rating !== null && alert.feedback.rating !== undefined ? `${alert.feedback.rating}/5` : "N/A"}</span>
                        </div>
                      </div>
                    )}

                    {/* Metadata items */}
                    <div className="flex items-center space-x-4 mt-3 text-slate-400 text-xs font-mono">
                      <span className="flex items-center"><Clock size={12} className="mr-1" /> Flagged: {new Date(alert.createdAt).toLocaleDateString()}</span>
                      {alert.resolvedAt && (
                        <span className="flex items-center text-emerald-600"><Clock size={12} className="mr-1" /> Resolved: {new Date(alert.resolvedAt).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Resolution Controls */}
                {alert.status !== "RESOLVED" && (
                  <div className="w-full md:w-auto md:min-w-[240px] bg-slate-50 border border-slate-100 rounded-lg p-3 space-y-2 text-right">
                    <label className="block text-left text-[10px] font-semibold text-slate-500 font-mono uppercase">Operator Notes (For Audit Trail)</label>
                    <textarea
                      placeholder="Comment on resolution action..."
                      className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-rose-500"
                      rows={2}
                      value={resolverNotes[alert.id] || ""}
                      onChange={(e) => setResolverNotes({ ...resolverNotes, [alert.id]: e.target.value })}
                      id={`resolver-note-${alert.id}`}
                    />
                    <button
                      onClick={() => handleResolve(alert.id)}
                      disabled={submitting[alert.id]}
                      className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded shadow transition"
                    >
                      {submitting[alert.id] ? "Resolving..." : "Mark Alert Resolved"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
