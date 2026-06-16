import { useState } from "react";
import { Feedback } from "../types.js";
import { Hammer, AlertTriangle, UserCheck } from "lucide-react";

interface Props {
  feedback: Feedback;
  field: string; // "category", "sentiment"
  onApplyOverride: (data: {
    feedbackId: string;
    field: string;
    newValue: string;
    reason: string;
    appliedBy: string;
  }) => Promise<void>;
  onClose: () => void;
}

export default function ManualOverrideModal({ feedback, field, onApplyOverride, onClose }: Props) {
  const [newValue, setNewValue] = useState<string>(() => {
    return (feedback as any)[field] || "";
  });
  const [reason, setReason] = useState("");
  const [appliedBy, setAppliedBy] = useState("admin@quickcart.com");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const originalValue = (feedback as any)[field] || "N/A";

  const handleOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMsg("Explicit override reason required for system accountability audit logs.");
      return;
    }
    if (newValue === originalValue) {
      setErrorMsg("New value must be different from the current value to record a mutation override.");
      return;
    }

    setLoading(true);
    setErrorMsg("");
    try {
      await onApplyOverride({
        feedbackId: feedback.id,
        field,
        newValue,
        reason,
        appliedBy,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to submit database manual override transaction.");
    } finally {
      setLoading(false);
    }
  };

  const getSelectOptions = () => {
    switch (field) {
      case "category":
        return (
          <>
            <option value="Billing">Billing</option>
            <option value="App Bug">App Bug</option>
            <option value="Delivery">Delivery</option>
            <option value="Staff/Support">Staff/Support</option>
            <option value="Other">Other</option>
          </>
        );
      case "sentiment":
        return (
          <>
            <option value="positive">POSITIVE</option>
            <option value="neutral">NEUTRAL</option>
            <option value="negative">NEGATIVE</option>
          </>
        );
      case "enrichment_status":
        return (
          <>
            <option value="PENDING">PENDING</option>
            <option value="PROCESSED">PROCESSED</option>
            <option value="ENRICHED">ENRICHED</option>
          </>
        );
      default:
        return (
          <>
            <option value={newValue}>{newValue}</option>
          </>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" id="manual-override-overlay">
      <div className="bg-white border border-slate-100 rounded-xl shadow-xl w-full max-w-md overflow-hidden" id="override-modal-container">
        {/* Header decoration */}
        <div className="bg-purple-650 bg-purple-700 text-white p-5 flex items-center space-x-3" id="modal-decor-header">
          <Hammer size={20} />
          <div>
            <h3 className="text-sm font-bold tracking-tight uppercase font-mono">Manual Override Operator</h3>
            <p className="text-xs text-purple-100 mt-0.5">Force correct classification metadata in database.</p>
          </div>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleOverrideSubmit} className="p-5 space-y-4 font-sans" id="override-form">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-100 text-rose-700 p-2.5 rounded text-xs leading-snug">
              <span className="font-bold">Error:</span> {errorMsg}
            </div>
          )}

          {/* Customer quick card info */}
          <div className="bg-slate-50 border border-slate-100 rounded-lg p-3 text-xs text-slate-500">
            <div className="font-semibold text-slate-700">Source: {feedback.source}</div>
            <p className="italic mt-1">" {feedback.feedback_text} "</p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs" id="value-transformation-comparison">
            {/* Original */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 font-mono uppercase mb-0.5">Original Value</label>
              <div className="py-2 px-3 bg-slate-100 border border-slate-200 rounded font-mono text-slate-600 truncate uppercase">
                {originalValue}
              </div>
            </div>

            {/* Target Value Selection */}
            <div>
              <label className="block text-[10px] font-bold text-slate-500 font-mono uppercase mb-0.5">New Force Value</label>
              <select
                className="w-full py-1.5 px-2 bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-purple-600 font-mono uppercase"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                id="override-newval-select"
              >
                {getSelectOptions()}
              </select>
            </div>
          </div>

          {/* Performed operator email/identity */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 font-mono uppercase mb-1">Operator Signature</label>
            <div className="relative">
              <input
                type="email"
                required
                className="w-full text-xs px-2.5 py-1.5 pl-8 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-purple-600 font-mono"
                value={appliedBy}
                onChange={(e) => setAppliedBy(e.target.value)}
                id="override-operator-input"
              />
              <span className="absolute left-2.5 top-2.5 text-slate-400">
                <UserCheck size={13} />
              </span>
            </div>
          </div>

          {/* Reason formulation */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 font-mono uppercase mb-1">Override Audit Reason</label>
            <textarea
              placeholder="Provide a clear explanation for manually overriding this system-categorized value (required)..."
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full text-xs p-2 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-purple-600 leading-normal"
              id="override-reason-textarea"
            />
          </div>

          {/* Advisory Alert warning label */}
          <div className="bg-amber-50 text-amber-800 p-3 rounded border border-amber-100 text-[10px] flex items-start leading-normal">
            <AlertTriangle size={15} className="mr-2 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Regulatory Advisory:</strong> Applying this override logs a non-repudiation audit receipt referencing your operator signature. All changes are logged.
            </span>
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100" id="override-action-footer">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-1.5 border border-slate-250 text-xs font-semibold text-slate-500 hover:bg-slate-50 rounded shadow-sm transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-1.5 bg-purple-650 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs rounded shadow transition"
              id="confirm-override-button"
            >
              {loading ? "Mutating Database..." : "Commit Override"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
