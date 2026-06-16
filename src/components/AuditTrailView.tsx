import { AuditLog } from "../types.js";
import { ListFilter, Shield, Users, HelpCircle, HardDrive } from "lucide-react";

interface Props {
  auditLogs: AuditLog[];
}

export default function AuditTrailView({ auditLogs }: Props) {
  const getActionIcon = (action: string) => {
    if (action.includes("CREATE")) return <HardDrive size={13} className="text-blue-500" />;
    if (action.includes("ALERT")) return <Shield size={13} className="text-rose-500" />;
    if (action.includes("OVERRIDE")) return <Users size={13} className="text-purple-500" />;
    return <HelpCircle size={13} className="text-slate-400" />;
  };

  const getActionClass = (action: string) => {
    if (action.includes("CREATE")) return "bg-blue-50 text-blue-700 border-blue-100";
    if (action.includes("ALERT")) return "bg-rose-50 text-rose-700 border-rose-100";
    if (action.includes("OVERRIDE")) return "bg-purple-50 text-purple-700 border-purple-100";
    return "bg-slate-50 text-slate-700 border-slate-100";
  };

  return (
    <div className="bg-white border border-slate-100 rounded-xl shadow-sm" id="audit-trail-desk">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-800 tracking-tight" id="audit-trail-title">Security & Action Audit Logs</h2>
          <p className="text-xs text-slate-400 mt-0.5">Chronological system state transitions and administrative manual corrections.</p>
        </div>
        <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" title="System auditing engine active" />
      </div>

      <div className="overflow-x-auto" id="audit-logs-table-container">
        {auditLogs.length === 0 ? (
          <div className="p-12 text-center text-slate-400" id="empty-audit-logs">
            <p className="text-sm font-medium">No system entries registered</p>
            <p className="text-xs mt-1">Interactions with feedback channels, alerts or overrides populate the security trail.</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse" id="audit-logs-table">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-mono text-[10px] uppercase tracking-wider">
                <th className="py-3 px-6 font-medium">Event ID / Time</th>
                <th className="py-3 px-4 font-medium">Action Event</th>
                <th className="py-3 px-4 font-medium">Target Entity</th>
                <th className="py-3 px-4 font-medium">Responsible Principal</th>
                <th className="py-3 px-6 font-medium">Chronological Logs & Mutation Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm font-sans">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/50 transition-all" id={`audit-row-${log.id}`}>
                  {/* ID & Date */}
                  <td className="py-3.5 px-6">
                    <div className="font-mono text-xs text-slate-400" title={log.id}>#{log.id.slice(0, 8)}</div>
                    <div className="text-[10px] text-slate-300 mt-0.5">
                      {new Date(log.createdAt).toLocaleDateString()} at {new Date(log.createdAt).toLocaleTimeString()}
                    </div>
                  </td>

                  {/* Action Category Badges */}
                  <td className="py-3.5 px-4">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase font-mono border ${getActionClass(log.action)}`}>
                      <span className="mr-1">{getActionIcon(log.action)}</span>
                      {log.action}
                    </span>
                  </td>

                  {/* Entity Type / ID */}
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                    <span className="font-bold text-slate-600">{log.entityName}</span>
                    <span className="block text-[10px] text-slate-400">ID: {log.entityId.slice(0, 8)}...</span>
                  </td>

                  {/* Operator Principal Email / System */}
                  <td className="py-3.5 px-4">
                    <span className="text-xs font-mono bg-slate-100 border border-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                      {log.performedBy}
                    </span>
                  </td>

                  {/* Detailed Description */}
                  <td className="py-3.5 px-6 text-slate-600 max-w-xl text-xs leading-relaxed">
                    {log.details}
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
