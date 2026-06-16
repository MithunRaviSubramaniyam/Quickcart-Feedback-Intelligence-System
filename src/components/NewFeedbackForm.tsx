import { useState } from "react";
import { Star, FilePlus2, AlertTriangle, AlertCircle } from "lucide-react";

interface Props {
  onSubmitFeedback: (data: {
    feedback_text: string;
    rating: number | null;
    category: string;
    sentiment: string;
    source: string;
  }) => Promise<void>;
  onClose: () => void;
}

export default function NewFeedbackForm({ onSubmitFeedback, onClose }: Props) {
  const [feedback_text, setFeedbackText] = useState("");
  const [rating, setRating] = useState<number>(5);
  const [hasRating, setHasRating] = useState<boolean>(true);
  const [category, setCategory] = useState("Other");
  const [sentiment, setSentiment] = useState("positive");
  const [source, setSource] = useState("Web Simulator");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedback_text.trim()) {
      setErrorMsg("Feedback commentary is required to simulation submit.");
      return;
    }

    setSubmitting(true);
    setErrorMsg("");
    try {
      await onSubmitFeedback({
        feedback_text: feedback_text.trim(),
        rating: hasRating ? rating : null,
        category,
        sentiment,
        source: source.trim(),
      });
      // success, reset and close
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to post simulated feedback telemetry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRatingChange = (score: number) => {
    setRating(score);
    // Auto guess sentiment for easier user experience
    if (score >= 4) {
      setSentiment("positive");
    } else if (score === 3) {
      setSentiment("neutral");
    } else {
      setSentiment("negative");
    }
  };

  return (
    <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-sm max-w-lg mx-auto" id="new-feedback-simulator-form">
      <div className="flex items-center space-x-2.5 mb-4 pb-3 border-b border-slate-100" id="form-heading">
        <FilePlus2 className="text-blue-500" size={20} />
        <div>
          <h3 className="text-base font-bold text-slate-800 tracking-tight">Feedback Simulator Form</h3>
          <p className="text-xs text-slate-400">Generate custom simulated records directly into SQLite.</p>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-100 text-rose-700 p-3 rounded-lg text-xs flex items-center mb-4">
          <AlertCircle size={14} className="mr-2" />
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" id="feedback-post-fields">
        {/* Source and Category */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1 font-mono">Feedback Source</label>
            <input
              type="text"
              placeholder="e.g., Web App, Social Med"
              required
              className="w-full text-xs px-2.5 py-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              id="sim-source-input"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1 font-mono">Assigned Category</label>
            <select
              className="w-full text-xs px-2 py-2 border border-slate-200 rounded-md bg-white text-slate-700"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              id="sim-category-select"
            >
              <option value="Billing">Billing</option>
              <option value="App Bug">App Bug</option>
              <option value="Delivery">Delivery</option>
              <option value="Staff/Support">Staff/Support</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        {/* Rating Option Toggle */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide font-mono">Customer Rating Score</label>
            <label className="flex items-center space-x-1.5 text-xs cursor-pointer select-none">
              <input 
                type="checkbox" 
                checked={hasRating} 
                onChange={(e) => setHasRating(e.target.checked)}
                className="rounded text-blue-600 focus:ring-blue-500 text-xs"
              />
              <span className="text-slate-500 text-[10px] uppercase font-mono">Include Rating</span>
            </label>
          </div>

          {hasRating ? (
            <div className="flex items-center space-x-1.5" id="sim-star-selector">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  type="button"
                  key={num}
                  onClick={() => handleRatingChange(num)}
                  className="p-1 rounded hover:bg-slate-50 transition"
                >
                  <Star
                    size={24}
                    className={num <= rating ? "text-amber-400 fill-amber-400" : "text-slate-200"}
                  />
                </button>
              ))}
              <span className="font-mono text-xs font-bold text-slate-500 ml-2">({rating} of 5 Stars)</span>
            </div>
          ) : (
            <div className="p-2 border border-dashed border-slate-200 bg-slate-50 rounded text-center text-xs text-slate-400">
              This review will not have any star score (nullable rating)
            </div>
          )}

          {hasRating && rating <= 2 && (
            <div className="mt-1.5 text-[10px] text-rose-500 font-medium flex items-center">
              <AlertTriangle size={12} className="mr-1" /> NOTE: This will automatically log a CRITICAL Alert due to low score!
            </div>
          )}
        </div>

        {/* Sentiment */}
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1 font-mono">Assigned Sentiment</label>
          <select
            className="w-full text-xs px-2 py-2 border border-slate-200 rounded-md bg-white text-slate-700"
            value={sentiment}
            onChange={(e) => setSentiment(e.target.value)}
            id="sim-sentiment-select"
          >
            <option value="positive">POSITIVE</option>
            <option value="neutral">NEUTRAL</option>
            <option value="negative">NEGATIVE</option>
          </select>
        </div>

        {/* feedback_text */}
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1 font-mono">Feedback Text Commentary</label>
          <textarea
            rows={3}
            placeholder="e.g. My order was delayed more than five days. Poor logistics team execution!"
            required
            className="w-full text-xs px-2.5 py-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={feedback_text}
            onChange={(e) => setFeedbackText(e.target.value)}
            id="sim-feedback-input"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100" id="form-actions">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 text-xs font-semibold text-slate-500 hover:bg-slate-50 rounded shadow-sm transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow transition"
          >
            {submitting ? "Injecting..." : "Inject Feedback Data"}
          </button>
        </div>
      </form>
    </div>
  );
}
