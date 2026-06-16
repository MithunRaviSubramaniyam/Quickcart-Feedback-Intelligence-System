import { useState, useMemo } from "react";
import { Feedback, AlertLog } from "../types.js";
import { Filter, Star, Edit3, ArrowRight, CheckCircle, AlertTriangle, AlertCircle, Laptop, Smartphone, Mail, Globe, MessageSquare } from "lucide-react";

interface Props {
  feedbackList: Feedback[];
  alerts?: AlertLog[];
  onTriggerOverride: (feedback: Feedback, field: string) => void;
  onRefresh: () => void;
}

export default function FeedbackListView({ feedbackList, alerts = [], onTriggerOverride, onRefresh }: Props) {
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [sentimentFilter, setSentimentFilter] = useState<string>("ALL");
  const [ratingFilter, setRatingFilter] = useState<string>("ALL");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");

  const handleClearFilters = () => {
    setCategoryFilter("ALL");
    setSentimentFilter("ALL");
    setRatingFilter("ALL");
    setStartDate("");
    setEndDate("");
    setSearchTerm("");
  };

  const filteredList = useMemo(() => {
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    
    return feedbackList.filter((item) => {
      const matchesCategory = categoryFilter === "ALL" || item.category === categoryFilter;
      const matchesSentiment = sentimentFilter === "ALL" || item.sentiment === sentimentFilter;
      
      let matchesRating = true;
      if (ratingFilter !== "ALL") {
        if (ratingFilter === "LOW") {
          matchesRating = item.rating !== null && item.rating !== undefined && item.rating <= 2;
        } else if (ratingFilter === "HIGH") {
          matchesRating = item.rating !== null && item.rating !== undefined && item.rating >= 4;
        } else {
          const targetRating = parseInt(ratingFilter, 10);
          matchesRating = item.rating === targetRating;
        }
      }

      let matchesDate = true;
      if (startDate || endDate) {
        if (item.timestamp) {
          const itemDateStr = item.timestamp.includes("T") ? item.timestamp.split("T")[0] : item.timestamp;
          if (startDate && itemDateStr < startDate) {
            matchesDate = false;
          }
          if (endDate && itemDateStr > endDate) {
            matchesDate = false;
          }
        } else {
          matchesDate = false;
        }
      }
      
      const text = `${item.original_id || ""} ${item.source || ""} ${item.feedback_text || ""}`.toLowerCase();
      const matchesSearch = text.includes(searchTerm.toLowerCase());

      if (!matchesCategory || !matchesSentiment || !matchesRating || !matchesDate || !matchesSearch) {
        return false;
      }

      // Check for duplicate database ID
      if (seenIds.has(item.id)) {
        return false;
      }
      seenIds.add(item.id);

      // Check for identical semantic signature (original ID and feedback text combo)
      const semanticKey = `${item.original_id || "gen"}_${item.feedback_text}`;
      if (seenKeys.has(semanticKey)) {
        return false;
      }
      seenKeys.add(semanticKey);

      return true;
    });
  }, [feedbackList, categoryFilter, sentimentFilter, ratingFilter, startDate, endDate, searchTerm]);

  const getSentimentBadge = (sentiment: string) => {
    switch (sentiment) {
      case "positive":
        return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">POSITIVE</span>;
      case "neutral":
        return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-100">NEUTRAL</span>;
      case "negative":
        return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-100">NEGATIVE</span>;
      default:
        return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-50 text-slate-700 border border-slate-100">{sentiment}</span>;
    }
  };

  const getSourceIcon = (source: string) => {
    const s = source.toLowerCase();
    if (s.includes("ios") || s.includes("android") || s.includes("phone")) {
      return <Smartphone size={14} className="text-slate-400" />;
    }
    if (s.includes("web")) {
      return <Globe size={14} className="text-slate-400" />;
    }
    if (s.includes("email") || s.includes("mail")) {
      return <Mail size={14} className="text-slate-400" />;
    }
    return <Laptop size={14} className="text-slate-400" />;
  };

  return (
    <div className="bg-white border border-slate-100 rounded-xl shadow-sm" id="feedback-list-console">
      {/* Filters Toolbar */}
      <div className="p-5 border-b border-slate-100 space-y-4" id="filters-toolbar">
        {/* Top bar: Search input + Clear Filters Button */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex-1 max-w-md relative">
            <input
              type="text"
              placeholder="Search original id, source, or text commentary..."
              className="w-full text-sm pl-3.5 pr-8 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white shadow-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              id="feedback-search-input"
            />
            {searchTerm && (
              <button 
                onClick={() => setSearchTerm("")}
                className="absolute right-2.5 top-2.5 text-xs text-slate-400 hover:text-slate-600 font-bold"
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          {(categoryFilter !== "ALL" || sentimentFilter !== "ALL" || ratingFilter !== "ALL" || startDate !== "" || endDate !== "" || searchTerm !== "") && (
            <button
              onClick={handleClearFilters}
              className="px-3 py-1.5 border border-rose-200 bg-rose-50/50 hover:bg-rose-50 text-rose-600 hover:text-rose-700 font-semibold text-xs rounded-lg transition-all duration-150 flex items-center space-x-1 cursor-pointer"
              id="btn-reset-filters"
            >
              <span>Reset Active Filters</span>
            </button>
          )}
        </div>

        {/* Bottom bar: Responsive Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end pt-2 border-t border-slate-100/60" id="filter-dropdowns">
          
          {/* Category Dropdown */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Topic Category</label>
            <select
              className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 font-semibold bg-slate-50 text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              id="filter-category-select"
            >
              <option value="ALL">All Categories</option>
              <option value="Billing">Billing</option>
              <option value="App Bug">App Bug</option>
              <option value="Delivery">Delivery</option>
              <option value="Staff/Support">Staff/Support</option>
              <option value="Other">Other</option>
            </select>
          </div>

          {/* Sentiment Dropdown */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Sentiment State</label>
            <select
              className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 font-semibold bg-slate-50 text-slate-650 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              value={sentimentFilter}
              onChange={(e) => setSentimentFilter(e.target.value)}
              id="filter-sentiment-select"
            >
              <option value="ALL">All Sentiments</option>
              <option value="positive">POSITIVE</option>
              <option value="neutral">NEUTRAL</option>
              <option value="negative">NEGATIVE</option>
            </select>
          </div>

          {/* Score Rating Dropdown */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Star Rating Score</label>
            <select
              className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 font-semibold bg-slate-50 text-slate-650 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              id="filter-rating-select"
            >
              <option value="ALL">All Ratings (1-5)</option>
              <option value="5">5 Stars ★★★★★</option>
              <option value="4">4 Stars ★★★★☆</option>
              <option value="3">3 Stars ★★★☆☆</option>
              <option value="2">2 Stars ★★☆☆☆</option>
              <option value="1">1 Star ★☆☆☆☆</option>
              <option value="LOW">Low Rating (≤ 2 Stars)</option>
              <option value="HIGH">High Rating (≥ 4 Stars)</option>
            </select>
          </div>

          {/* Start Date */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Start Date</label>
            <input
              type="date"
              className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500/20 bg-slate-50 text-slate-600 font-medium cursor-pointer"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              id="filter-start-date"
            />
          </div>

          {/* End Date */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">End Date</label>
            <input
              type="date"
              className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500/20 bg-slate-50 text-slate-600 font-medium cursor-pointer"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              id="filter-end-date"
            />
          </div>

        </div>
      </div>

      {/* Main Feedbacks Grid/Table */}
      <div className="overflow-x-auto" id="feedbacks-data-grid">
        {filteredList.length === 0 ? (
          <div className="p-12 text-center text-slate-400" id="empty-feedback-message">
            <p className="text-sm font-medium">No feedback matches selected parameters</p>
            <p className="text-xs mt-1">Try resetting the filters or upload a feedback CSV file.</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse" id="feedbacks-table">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-mono text-[10px] uppercase tracking-wider">
                <th className="py-3.5 px-6 font-medium">Ingested Details</th>
                <th className="py-3.5 px-4 font-medium text-center">Score</th>
                <th className="py-3.5 px-4 font-medium">Topic Category</th>
                <th className="py-3.5 px-4 font-medium">Sentiment State</th>
                <th className="py-3.5 px-4 font-medium">Feedback Text Commentary</th>
                <th className="py-3.5 px-6 font-medium text-right">System Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredList.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/50 transition-all" id={`row-${item.id}`}>
                  {/* Origin Ingest details */}
                  <td className="py-4 px-6">
                    <div className="flex items-center space-x-2">
                      {getSourceIcon(item.source)}
                      <span className="font-semibold text-slate-800">{item.source}</span>
                    </div>
                    <div className="text-slate-400 font-mono text-xs mt-0.5">ID: {item.original_id || "None"}</div>
                    <div className="text-[10px] text-slate-400 mt-1" title="Time of transaction">
                      📅 Date: {item.timestamp && item.timestamp.includes("T") ? item.timestamp.split("T")[0] : item.timestamp}
                    </div>
                  </td>

                  {/* Stars Score */}
                  <td className="py-4 px-3 text-center">
                    {item.rating !== null && item.rating !== undefined ? (
                      <div>
                        <div className="flex items-center justify-center space-x-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              size={11}
                              className={s <= item.rating! ? "text-amber-400 fill-amber-400" : "text-slate-200"}
                            />
                          ))}
                        </div>
                        {item.rating <= 2 && (
                          <span className="inline-flex text-[10px] text-rose-500 font-semibold items-center justify-center mt-1">
                            <AlertTriangle size={10} className="mr-0.5" /> High Risk
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 italic">None</span>
                    )}
                  </td>

                  {/* Topic Category */}
                  <td className="py-4 px-4 font-semibold text-slate-700 font-mono text-xs">
                    <div className="flex items-center space-x-2">
                      <span>{item.category}</span>
                      <button
                        onClick={() => onTriggerOverride(item, "category")}
                        className="p-1 rounded text-slate-400 hover:text-blue-500 hover:bg-blue-50 transition"
                        title="Override feedback category"
                      >
                        <Edit3 size={11} />
                      </button>
                    </div>
                  </td>

                  {/* Sentiment State */}
                  <td className="py-4 px-4">
                    <div className="flex items-center space-x-2">
                      {getSentimentBadge(item.sentiment)}
                      <button
                        onClick={() => onTriggerOverride(item, "sentiment")}
                        className="p-1 rounded text-slate-400 hover:text-blue-500 hover:bg-blue-50 transition"
                        title="Override feedback sentiment"
                      >
                        <Edit3 size={11} />
                      </button>
                    </div>
                  </td>



                  {/* Comments text */}
                  <td className="py-4 px-4 max-w-sm">
                    <p className="text-slate-600 line-clamp-2 hover:line-clamp-none transition-all cursor-help" title={item.feedback_text}>
                      {item.feedback_text}
                    </p>
                    {item.ai_summary && (
                      <div className="text-[10px] text-indigo-500 mt-1 max-w-xs truncate" title={item.ai_summary}>
                        🤖 Summary: {item.ai_summary}
                      </div>
                    )}
                    {alerts.filter(a => a.feedbackId === item.id).map(alert => (
                      <div key={alert.id} className="text-[10px] font-bold mt-1 uppercase tracking-wide flex items-center" style={{ color: alert.status === "RESOLVED" ? "#10b981" : "#f43f5e" }}>
                        <AlertCircle size={10} className="mr-1" />
                        System Alert: {alert.triggerType} ({alert.status})
                      </div>
                    ))}
                    {item.overrides && item.overrides.length > 0 && (
                      <div className="text-[10px] text-purple-600 font-medium mt-1">
                        {item.overrides.length} modification override(s) applied
                      </div>
                    )}
                  </td>

                  {/* Actions/Controls */}
                  <td className="py-4 px-6 text-right">
                    <div className="flex justify-end space-x-1.5" id="feedback-actions">
                      <button
                        onClick={() => onTriggerOverride(item, "category")}
                        className="px-2.5 py-1 border border-slate-200 text-xs text-slate-600 font-medium rounded-md hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition"
                      >
                        Categorize
                      </button>
                      <button
                        onClick={() => onTriggerOverride(item, "sentiment")}
                        className="px-2 py-1 bg-slate-50 text-xs text-slate-500 rounded-md hover:bg-indigo-50 hover:text-indigo-600 transition"
                      >
                        Override Sentiment
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
