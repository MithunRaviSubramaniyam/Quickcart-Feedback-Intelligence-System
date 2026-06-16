import Papa from "papaparse";

export interface ParsedCSVRow {
  original_id?: string;
  timestamp?: string;
  source?: string;
  rating?: string | number;
  feedback_text?: string;
  sentiment?: string;
  category?: string;
  ai_summary?: string;
}

/**
 * Parses raw CSV content using Papaparse.
 * Supports auto-detecting headers or maps column names dynamically.
 */
export function parseCSV(csvContent: string): Promise<ParsedCSVRow[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<any>(csvContent, {
      header: true,
      skipEmptyLines: "greedy",
      complete: (results) => {
        const rows = results.data.map((row: any) => {
          // Normalize column names to match expected layout
          const normalized: ParsedCSVRow = {};
          
          const keys = Object.keys(row);
          for (const key of keys) {
            const cleanKey = key.trim().toLowerCase();
            const val = row[key];
            const normKey = cleanKey.replace(/[^a-z0-9]/g, "");

            if (
              cleanKey === "id" ||
              normKey === "id" ||
              normKey === "originalid" ||
              normKey === "origid"
            ) {
              normalized.original_id = val;
            } else if (
              normKey === "timestamp" ||
              normKey === "time" ||
              normKey === "date" ||
              normKey === "normalizedtimestamp" ||
              normKey === "correctformatteddate" ||
              normKey === "formatteddate"
            ) {
              normalized.timestamp = val;
            } else if (
              normKey === "source" ||
              normKey === "channel" ||
              normKey === "medium" ||
              normKey === "sourcechannel"
            ) {
              normalized.source = val;
            } else if (
              normKey === "rating" ||
              normKey === "score" ||
              normKey === "stars" ||
              normKey === "starrating"
            ) {
              normalized.rating = val;
            } else if (
              normKey === "feedbacktext" ||
              normKey === "comment" ||
              normKey === "text" ||
              normKey === "feedback" ||
              normKey === "improvisedcleanedtext" ||
              normKey === "textcommentary"
            ) {
              normalized.feedback_text = val;
            } else if (normKey === "sentiment" || normKey === "sentimentstate") {
              normalized.sentiment = val;
            } else if (normKey === "category" || normKey === "topic" || normKey === "assignedtopiccategory") {
              normalized.category = val;
            } else if (normKey === "aisummary" || normKey === "summary") {
              normalized.ai_summary = val;
            } else {
              // Fallback: if names are not exact, map common prefixes or just assign
              if (!normalized.feedback_text && normKey.includes("text")) normalized.feedback_text = val;
              if (!normalized.original_id && normKey === "id") normalized.original_id = val;
              if (!normalized.timestamp && normKey.includes("time")) normalized.timestamp = val;
            }
          }

          return normalized;
        });

        resolve(rows);
      },
      error: (error) => {
        reject(error);
      },
    });
  });
}
