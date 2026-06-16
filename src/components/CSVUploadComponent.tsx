import { useState, useCallback } from "react";
import { parseCSV } from "../utils/csvParser.js";
import { cleanRawRows, CleanedFeedbackRow } from "../utils/cleaningService.js";
import { CleaningSummary } from "../types.js";
import { 
  FileCheck2, 
  Trash2, 
  Upload, 
  Database, 
  AlertCircle, 
  CheckCircle, 
  ArrowRight, 
  FileUp, 
  Info,
  Layers,
  Sparkles,
  RefreshCw,
  Loader2,
  Download
} from "lucide-react";

interface Props {
  onUploadSuccess: (insertedIds: string[]) => void;
}

export default function CSVUploadComponent({ onUploadSuccess }: Props) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [fileName, setFileName] = useState<string>("");
  const [loading, setLoading] = useState(false);
  
  // Cleaned States
  const [rawCount, setRawCount] = useState<number>(0);
  const [rawRows, setRawRows] = useState<any[]>([]);
  const [requireRating, setRequireRating] = useState<boolean>(false);
  const [cleanedSummary, setCleanedSummary] = useState<CleaningSummary | null>(null);
  const [cleanedRows, setCleanedRows] = useState<CleanedFeedbackRow[]>([]);
  
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [saveLoading, setSaveLoading] = useState(false);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  }, []);

  const processFile = useCallback(async (file: File) => {
    if (!file) return;
    if (!file.name.endsWith(".csv")) {
      setStatusMessage({ type: "error", text: "Invalid file type. Please upload a .csv file." });
      return;
    }

    setFileName(file.name);
    setLoading(true);
    setStatusMessage(null);
    setCleanedSummary(null);
    setCleanedRows([]);

    try {
      const text = await file.text();
      // Parse CSV
      const rawParsed = await parseCSV(text);
      setRawCount(rawParsed.length);
      setRawRows(rawParsed);

      // Clean rows
      const { cleaned, summary } = cleanRawRows(rawParsed, requireRating);
      
      // Artificial premium delay to show the processor loader screen
      await new Promise((resolve) => setTimeout(resolve, 7000));

      setCleanedRows(cleaned);
      setCleanedSummary(summary);
      
      if (cleaned.length === 0) {
        setStatusMessage({ 
          type: "error", 
          text: "All uploaded rows were filtered out during cleaning because they contained duplicates, are shorter than 5 chars, lacked feedback_text, or lacked rating if required." 
        });
      } else {
        setStatusMessage({ 
          type: "success", 
          text: `File parsed and cleaned successfully! ${cleaned.length} rows are valid and primed for ingestion.` 
        });
      }
    } catch (err: any) {
      console.error(err);
      setStatusMessage({ type: "error", text: "Failed to parse CSV. Error: " + err.message });
    } finally {
      setLoading(false);
    }
  }, [requireRating]);

  const handleToggleRequireRating = (required: boolean) => {
    setRequireRating(required);
    if (rawRows.length > 0) {
      const { cleaned, summary } = cleanRawRows(rawRows, required);
      setCleanedRows(cleaned);
      setCleanedSummary(summary);
      if (cleaned.length === 0) {
        setStatusMessage({ 
          type: "error", 
          text: "All uploaded rows were filtered out during cleaning because they contained duplicates, are shorter than 5 chars, lacked feedback_text, or lacked rating if required." 
        });
      } else {
        setStatusMessage({ 
          type: "success", 
          text: `Recalculated! ${cleaned.length} rows kept using current rating validation rule.` 
        });
      }
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  }, [processFile]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  }, [processFile]);

  const handleIngestToDatabase = async () => {
    if (cleanedRows.length === 0) return;
    setSaveLoading(true);
    try {
      // Artificial premium delay to show the processor loader screen during DB ingest
      await new Promise((resolve) => setTimeout(resolve, 1500));

      const response = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: cleanedRows,
          summary: cleanedSummary
        })
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || "Bulk insert action failed");
      }

      const result = await response.json();
      
      setStatusMessage({
        type: "success",
        text: `Successfully saved ${result.insertedCount} cleaned feedback records to SQLite! Automation triggers generated logs successfully.`
      });
      // Clear current CSV preview states
      setCleanedRows([]);
      setCleanedSummary(null);
      setFileName("");
      
      // Trigger parent reload
      onUploadSuccess(result.insertedIds || []);
    } catch (err: any) {
      console.error(err);
      setStatusMessage({ type: "error", text: "Failed to persist cleaned records: " + err.message });
    } finally {
      setSaveLoading(false);
    }
  };

  const handleReset = () => {
    setFileName("");
    setCleanedSummary(null);
    setCleanedRows([]);
    setStatusMessage(null);
  };

  const handleDownloadCleanedCSV = () => {
    if (cleanedRows.length === 0) return;

    // Header values
    const headers = [
      "Original ID",
      "Source Channel",
      "Correct Formatted Date",
      "Star Rating",
      "Assigned Topic Category",
      "Sentiment State",
      "Improvised Cleaned Text",
      "System Alert Triggered",
      "Alert Severity"
    ];

    // Rows values map
    const rows = cleanedRows.map((row) => {
      // Correct formatted date (e.g. YYYY-MM-DD or raw standard format)
      const formattedDate = row.timestamp && row.timestamp.includes("T") 
        ? row.timestamp.split("T")[0] 
        : row.timestamp;

      // Classify if system alert would be triggered
      // Alert matches backend criteria in server.ts: rating <= 2 or sentiment is negative
      const isLowRating = row.rating !== null && row.rating <= 2;
      const isNegativeSentiment = row.sentiment === "negative";
      const alertTriggered = isLowRating || isNegativeSentiment;
      
      let alertMsg = "NO";
      let severityMed = "";
      if (alertTriggered) {
        severityMed = "CRITICAL";
        if (isLowRating && isNegativeSentiment) {
          alertMsg = "YES - LOW_RATING & NEGATIVE_SENTIMENT";
        } else if (isLowRating) {
          alertMsg = "YES - LOW_RATING";
        } else {
          alertMsg = "YES - NEGATIVE_SENTIMENT";
        }
      }

      return [
        row.original_id || "",
        row.source || "",
        formattedDate || "",
        row.rating !== null ? `${row.rating} ★` : "",
        row.category || "",
        row.sentiment ? row.sentiment.toUpperCase() : "NEUTRAL",
        row.feedback_text || "",
        alertMsg,
        severityMed
      ];
    });

    const escapeCell = (val: string) => {
      if (val === null || val === undefined) return '""';
      let cleanVal = val.toString().trim();
      if (cleanVal.includes('"') || cleanVal.includes(",") || cleanVal.includes("\n") || cleanVal.includes("\r")) {
        cleanVal = `"${cleanVal.replace(/"/g, '""')}"`;
      }
      return cleanVal;
    };

    const csvContent = [
      headers.map(h => escapeCell(h)).join(","),
      ...rows.map(r => r.map(c => escapeCell(c)).join(","))
    ].join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeBaseName = fileName ? fileName.replace(/\.csv$/i, "") : "customer_feedback";
    link.href = url;
    link.download = `${safeBaseName}_cleaned_improvised_${new Date().toISOString().split("T")[0]}.csv`;
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6" id="csv-upload-pipeline-component">
      {/* Visual Header */}
      <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-800 flex items-center space-x-2">
            <Upload size={22} className="text-blue-600" />
            <span>CSV Ingest & Cleaning Engine</span>
          </h2>
          <p className="text-slate-500 text-xs mt-1 max-w-2xl leading-normal">
            Upload custom <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-rose-600 text-[11px]">customer_feedback_raw.csv</code> files. 
            The system standards remove duplicates, empty feedback strings, standardizes timestamp values, and maps topics to valid state parameters automatically.
          </p>
        </div>
        {cleanedRows.length > 0 && (
          <button
            onClick={handleReset}
            className="px-3.5 py-2 border border-slate-200 text-xs font-semibold hover:border-slate-300 text-slate-600 hover:text-slate-900 rounded-lg flex items-center space-x-2 transition cursor-pointer"
          >
            <Trash2 size={14} className="text-rose-500" />
            <span>Clear CSV Target</span>
          </button>
        )}
      </div>

      {/* Cleansing Rules Optimization Mode */}
      <div className="bg-slate-50 border border-slate-150 rounded-xl p-5 shadow-sm space-y-4" id="cleansing-strategy-panel">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 bg-blue-50 rounded-lg text-blue-600 block">
              <Layers size={16} />
            </span>
            <div>
              <h3 className="text-xs font-mono uppercase tracking-wider text-slate-500 font-bold">
                Rating Ingestion Strategy
              </h3>
              <p className="text-[11px] text-slate-400">Choose how the pipeline behaves when star ratings are missing in the raw CSV.</p>
            </div>
          </div>
          <span className="hidden md:inline-block text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full font-mono font-medium">
            Active Mode: {requireRating ? "Strict" : "Flexible"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Card Option 1: Clean data with no rating (Allow missing ratings) */}
          <button
            type="button"
            onClick={() => handleToggleRequireRating(false)}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-start space-x-3 ${
              !requireRating
                ? "bg-white border-blue-500 shadow-sm ring-1 ring-blue-500/25"
                : "bg-white/60 border-slate-200 hover:border-slate-300 hover:bg-white"
            }`}
          >
            <div className={`mt-0.5 rounded-full h-4 w-4 shrink-0 flex items-center justify-center border ${
              !requireRating ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white"
            }`}>
              {!requireRating && <span className="block h-1.5 w-1.5 rounded-full bg-white" />}
            </div>
            <div>
              <span className="block text-xs font-bold text-slate-700">Clean the data with no rating</span>
              <span className="block text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                Allow rows with unavailable or blank ratings to proceed. Sentiment indicators will still trigger critical alerts for negative records.
              </span>
            </div>
          </button>

          {/* Card Option 2: The rating has to be there (Strict validation) */}
          <button
            type="button"
            onClick={() => handleToggleRequireRating(true)}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-start space-x-3 ${
              requireRating
                ? "bg-white border-blue-500 shadow-sm ring-1 ring-blue-500/25"
                : "bg-white/60 border-slate-200 hover:border-slate-300 hover:bg-white"
            }`}
          >
            <div className={`mt-0.5 rounded-full h-4 w-4 shrink-0 flex items-center justify-center border ${
              requireRating ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white"
            }`}>
              {requireRating && <span className="block h-1.5 w-1.5 rounded-full bg-white" />}
            </div>
            <div>
              <span className="block text-xs font-bold text-slate-700">The rating has to be there</span>
              <span className="block text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                Filter out and discard any row that does not contain a valid star rating (1-5) in the CSV. Strictly maintains rated metrics completeness.
              </span>
            </div>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div 
          className={`p-4 rounded-xl text-sm border flex items-start shadow-sm transition-all animate-fadeIn ${
            statusMessage.type === "success" 
              ? "bg-emerald-50 border-emerald-100 text-emerald-800" 
              : "bg-rose-50 border-rose-100 text-rose-800"
          }`}
          id="upload-status-alert"
        >
          {statusMessage.type === "success" ? (
            <CheckCircle size={18} className="mr-3 mt-0.5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle size={18} className="mr-3 mt-0.5 text-rose-600 shrink-0" />
          )}
          <div>
            <span className="font-bold block uppercase font-mono text-[11px] tracking-wider">
              {statusMessage.type === "success" ? "System Success" : "Pipeline Processing Error"}
            </span>
            <p className="mt-0.5 text-xs">{statusMessage.text}</p>
          </div>
        </div>
      )}

      {/* Dynamic Processing Loader Page */}
      {(loading || saveLoading) && (
        <div className="bg-white border border-slate-100 rounded-2xl p-12 shadow-sm text-center flex flex-col items-center justify-center space-y-6 min-h-[400px] animate-fadeIn" id="pipeline-processing-loader">
          {/* Animated Glowing Ring & Spinner */}
          <div className="relative flex items-center justify-center">
            <div className="absolute h-16 w-16 bg-blue-100 rounded-full animate-ping opacity-30" />
            <div className="h-14 w-14 bg-gradient-to-tr from-blue-600 to-indigo-650 text-white rounded-2xl flex items-center justify-center shadow-lg transform rotate-45 animate-pulse">
              <RefreshCw className="animate-spin -rotate-45" size={24} />
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-lg font-bold text-slate-800 tracking-tight flex items-center justify-center space-x-2">
              <Sparkles className="text-blue-600 animate-pulse" size={18} />
              <span>{loading ? "Initializing Intelligence Pipeline..." : "Ingesting Raw Datasets..."}</span>
            </h3>
            <p className="text-slate-500 text-xs max-w-sm mx-auto leading-normal">
              {loading 
                ? "Decrypting feedback streams, running duplicate mapping matrices, and cleaning text tokens..." 
                : "Writing valid records to SQLite database via Prisma transaction blocks & initializing system alert logs..."
              }
            </p>
          </div>

          {/* Sequential step list with high-end feel */}
          <div className="w-full max-w-xs text-left bg-slate-50 rounded-xl p-4 border border-slate-100 divide-y divide-slate-150 font-sans text-xs">
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-500 flex items-center">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 mr-2" />
                Initialize File Ingestion
              </span>
              <span className="font-mono text-emerald-600 font-bold">Complete</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-500 flex items-center">
                <span className={`inline-block h-1.5 w-1.5 rounded-full mr-2 ${loading ? "bg-amber-500 animate-pulse" : "bg-emerald-500"}`} />
                Deterministic Cleansing Stage
              </span>
              <span className={`font-mono font-bold ${loading ? "text-amber-600" : "text-emerald-600"}`}>
                {loading ? "Running..." : "Complete"}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-500 flex items-center">
                <span className={`inline-block h-1.5 w-1.5 rounded-full mr-2 ${saveLoading ? "bg-blue-600 animate-pulse" : "bg-slate-300"}`} />
                Secure SQLite DB Commit
              </span>
              <span className={`font-mono font-bold ${saveLoading ? "text-blue-600" : "text-slate-400"}`}>
                {saveLoading ? "Writing..." : "Pending"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* CSV Drag Zone */}
      {cleanedRows.length === 0 && !loading && !saveLoading && (
        <label 
          className={`relative border-2 border-dashed rounded-2xl p-12 text-center flex flex-col items-center justify-center transition-all cursor-pointer ${
            isDragActive 
              ? "border-blue-500 bg-blue-50/40" 
              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
          }`}
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          id="csv-drag-upload-box"
        >
          <input 
            type="file" 
            accept=".csv" 
            className="absolute inset-0 opacity-0 cursor-pointer" 
            onChange={handleFileInput}
            disabled={loading}
          />
          
          <div className="h-14 w-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center shadow-inner mb-4">
            <FileUp size={28} />
          </div>
          
          <div>
            <h3 className="text-sm font-bold text-slate-700">
              Drag and drop your raw CSV file here
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              or browse computer storage for <span className="font-semibold text-blue-600">customer_feedback_raw.csv</span>
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-[10px] text-slate-400 uppercase font-mono tracking-wider">
            <span>• Deduplication filter</span>
            <span>• Time standardizer</span>
            <span>• Feedback trimming</span>
          </div>
        </label>
      )}

      {/* Processing report overlay & Preview Panel */}
      {cleanedSummary && !loading && !saveLoading && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn" id="summary-dashboard-cards">
          {/* Summary stats counts */}
          <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-sm lg:col-span-1 space-y-6">
            <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold border-b pb-3 mb-1">
              Pipeline Cleaning Summary
            </h3>

            {/* KPI metric details */}
            <div className="space-y-4">
              {/* Total */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Total Uploaded Rows:</span>
                <span className="font-mono font-bold text-slate-800 text-sm bg-slate-150 px-2 py-0.5 rounded bg-slate-100">
                  {cleanedSummary.totalRows}
                </span>
              </div>

              {/* Duplicates */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 flex items-center">
                  <span className="h-2 w-2 rounded-full bg-amber-500 mr-2" />
                  Duplicates Removed:
                </span>
                <span className="font-mono font-bold text-amber-600 text-sm bg-amber-50 px-2 py-0.5 rounded">
                  -{cleanedSummary.duplicatesRemoved}
                </span>
              </div>

              {/* Invalid Rows */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 flex items-center">
                  <span className="h-2 w-2 rounded-full bg-rose-500 mr-2" />
                  Discarded (Invalid length/empty):
                </span>
                <span className="font-mono font-bold text-rose-600 text-sm bg-rose-50 px-2 py-0.5 rounded">
                  -{cleanedSummary.invalidRowsRemoved}
                </span>
              </div>

              {/* Rows Kept */}
              <div className="flex items-center justify-between border-t pt-3 font-bold text-slate-800">
                <span className="text-xs">Cleansed Rows Kept:</span>
                <span className="font-mono text-sm bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-md">
                  {cleanedSummary.rowsKept}
                </span>
              </div>
            </div>

            {/* Ingestion button trigger package */}
            <div className="pt-2">
              <button
                onClick={handleIngestToDatabase}
                disabled={saveLoading || cleanedRows.length === 0}
                className="w-full py-2.5 bg-blue-650 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-md hover:shadow-lg transition flex items-center justify-center space-x-2 text-xs cursor-pointer"
              >
                <Database size={15} />
                <span>
                  {saveLoading ? "Persisting to SQLite..." : `Ingest & Commit ${cleanedRows.length} Rows`}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCleanedCSV}
                disabled={cleanedRows.length === 0}
                className="w-full mt-2 py-2 border border-blue-200 text-blue-750 hover:bg-blue-50 hover:text-blue-900 font-semibold rounded-lg shadow-sm transition flex items-center justify-center space-x-2 text-xs cursor-pointer bg-white active:scale-95"
                id="btn-download-cleaned-csv"
              >
                <Download size={14} className="text-blue-600 animate-pulse" />
                <span>Download Cleaned CSV File</span>
              </button>

              <p className="text-[10px] text-slate-400 mt-2 text-center">
                Commits valid data records and triggers dynamic critical alarms logic natively in back-end logic.
              </p>
            </div>
          </div>

          {/* First 20 Raw Preview table */}
          <div className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between border-b pb-3.5 mb-1.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-800 tracking-tight">
                  Cleansed Feedback Review Preview
                </h3>
                <p className="text-xs text-slate-400">Displaying the first 20 rows of the parsed & aligned dataset.</p>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleDownloadCleanedCSV}
                  className="px-2.5 py-1 border border-slate-200 text-[11px] font-semibold text-slate-600 hover:text-blue-700 hover:border-blue-300 hover:bg-blue-50/20 rounded-lg transition-all duration-150 flex items-center space-x-1.5 cursor-pointer active:scale-95"
                  id="btn-fast-download-cleaned"
                  title="Download fully cleaned & formatted CSV data file with calculated columns"
                >
                  <Download size={12} className="text-blue-500" />
                  <span>Download Cleaned CSV</span>
                </button>
                <span className="text-[10px] bg-slate-100 px-2.5 py-1 rounded-md text-slate-500 uppercase font-mono font-bold shadow-inner">
                  CSV: {fileName}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[300px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[9px] uppercase tracking-wider">
                    <th className="py-2.5 px-3 font-semibold">Orig ID</th>
                    <th className="py-2.5 px-3 font-semibold">Source</th>
                    <th className="py-2.5 px-3 font-semibold">Normalized Timestamp</th>
                    <th className="py-2.5 px-2 font-semibold">Rating</th>
                    <th className="py-2.5 px-3 font-semibold">Topic</th>
                    <th className="py-2.5 px-3 font-semibold">Sentiment</th>
                    <th className="py-2.5 px-4 font-semibold">Text Commentary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cleanedRows.slice(0, 20).map((row, index) => (
                    <tr key={index} className="hover:bg-slate-50/50 transition">
                      <td className="py-2 px-3 font-mono text-[10px] text-slate-500">
                        {row.original_id || "gen"}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-700">
                        {row.source}
                      </td>
                      <td className="py-2 px-3 text-[10px] font-mono text-slate-400">
                        {row.timestamp && row.timestamp.includes("T") ? row.timestamp.split("T")[0] : row.timestamp}
                      </td>
                      <td className="py-2 px-2 text-slate-600 font-bold font-mono">
                        {row.rating !== null ? `${row.rating} ★` : "-"}
                      </td>
                      <td className="py-2 px-3 text-slate-600 font-bold font-mono">
                        {row.category}
                      </td>
                      <td className="py-2 px-3 font-medium">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-mono ${
                          row.sentiment === "positive" ? "bg-emerald-50 text-emerald-700 font-bold" :
                          row.sentiment === "negative" ? "bg-rose-50 text-rose-750 text-rose-600 font-bold" :
                          "bg-amber-50 text-amber-700 font-bold"
                        }`}>
                          {row.sentiment.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2 px-4 max-w-xs truncate text-[11px]" title={row.feedback_text}>
                        {row.feedback_text}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {cleanedRows.length > 20 && (
              <p className="text-[10px] text-slate-400 italic text-center pt-2">
                And {cleanedRows.length - 20} more cleaned records in bulk ingest queue...
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
