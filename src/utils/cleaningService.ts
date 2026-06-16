import { ParsedCSVRow } from "./csvParser.js";
import { CleaningSummary } from "../types.js";

export interface CleanedFeedbackRow {
  original_id: string;
  timestamp: string;               // ISO 8601 or "unknown"
  source: string;                  // Normalized
  rating: number | null;           // Nullable rating
  feedback_text: string;
  sentiment: "positive" | "negative" | "neutral";
  category: "Billing" | "App Bug" | "Delivery" | "Staff/Support" | "Other";
  ai_summary: string | null;
}

/**
 * Validates and normalizes date/timestamp into ISO 8601 format.
 * Defaults to "unknown" if missing or invalid.
 */
export function standardizeTimestamp(rawTimestamp?: string): string {
  if (!rawTimestamp || rawTimestamp.trim() === "") {
    return "unknown";
  }
  try {
    const val = rawTimestamp.trim();
    // Check if checkable or already "unknown"
    if (val.toLowerCase() === "unknown") {
      return "unknown";
    }
    const parsed = new Date(val);
    if (isNaN(parsed.getTime())) {
      return "unknown";
    }
    return parsed.toISOString();
  } catch {
    return "unknown";
  }
}

/**
 * Normalizes source channels to a standardized Title Case style or fallback.
 */
export function normalizeSource(rawSource?: string): string {
  if (!rawSource || rawSource.trim() === "") {
    return "unknown";
  }
  const s = rawSource.trim().toLowerCase();
  if (s === "web" || s === "website") return "Web";
  if (s === "ios" || s === "iphone" || s === "ipad") return "iOS";
  if (s === "android" || s === "googleplay") return "Android";
  if (s === "email" || s === "mail") return "Email";
  if (s === "support" || s === "helpdesk") return "Support";
  if (s === "social" || s === "twitter" || s === "facebook" || s === "instagram") return "Social";
  // Return title-cased fallback if standard is not met
  return rawSource.trim().charAt(0).toUpperCase() + rawSource.trim().slice(1);
}

/**
 * Pipeline that handles parsing outputs, filters, normalizes, deduplicates and prepares telemetry records.
 */
export function cleanRawRows(rawRows: ParsedCSVRow[], requireRating: boolean = false): {
  cleaned: CleanedFeedbackRow[];
  summary: CleaningSummary;
} {
  const totalRows = rawRows.length;
  let duplicatesRemoved = 0;
  let invalidRowsRemoved = 0;

  const seenIds = new Set<string>();
  const seenTexts = new Set<string>();
  const cleaned: CleanedFeedbackRow[] = [];

  for (const row of rawRows) {
    const text = row.feedback_text?.trim() || "";

    // Requirement 4: Remove rows with empty feedback_text
    // Requirement 5: Remove rows where feedback_text length < 5
    if (text === "" || text.length < 5) {
      invalidRowsRemoved++;
      continue;
    }

    // Extricate the numerical rating correctly if there are star emojis or text characters, e.g. "1 ★" -> 1
    let isRatingProvided = false;
    let ratingVal: number | null = null;
    
    if (row.rating !== undefined && row.rating !== null && String(row.rating).trim() !== "") {
      const trimmedRating = String(row.rating).trim();
      const match = trimmedRating.match(/\d+/);
      if (match) {
        const r = parseInt(match[0], 10);
        if (!isNaN(r)) {
          isRatingProvided = true;
          ratingVal = Math.max(1, Math.min(5, r)); // Keep in bounds 1-5
        }
      }
    }

    // Require rating option enforcement
    if (requireRating && !isRatingProvided) {
      invalidRowsRemoved++;
      continue;
    }

    // Prepare duplicate checker signatures
    const textLower = text.toLowerCase();
    const origId = row.original_id?.trim() || "";

    // Requirement 3: Remove duplicate rows
    let isDup = false;
    if (origId && seenIds.has(origId)) {
      isDup = true;
    }
    if (seenTexts.has(textLower)) {
      isDup = true;
    }

    if (isDup) {
      duplicatesRemoved++;
      continue;
    }

    // Mark as seen
    if (origId) seenIds.add(origId);
    seenTexts.add(textLower);

    // Requirement 6: Normalize source values
    const normalizedSource = normalizeSource(row.source);

    // Requirement 7 & 8: Standardize timestamps to ISO 8601, missing = "unknown"
    const standardizedTime = standardizeTimestamp(row.timestamp);

    // Parse Rating (Nullable)
    const finalRating = ratingVal;

    const isGoodText = isFeedbackTextGood(text);
    const isBadText = isFeedbackTextBad(text);

    // Filter out mismatches between ratings and text content:
    // 1. rating <= 2 (bad rating) but has a good feedback text -> remove
    // 2. rating >= 4 (good rating) but has a bad feedback text -> remove
    if (finalRating !== null) {
      if (finalRating <= 2 && isGoodText) {
        invalidRowsRemoved++;
        continue;
      }
      if (finalRating >= 4 && isBadText) {
        invalidRowsRemoved++;
        continue;
      }
    }

    // Sentiment Validation: positive, negative, neutral
    let finalSentiment: "positive" | "negative" | "neutral" = "neutral";
    const rawSent = row.sentiment?.trim().toLowerCase() || "";
    if (rawSent === "positive" || rawSent === "negative" || rawSent === "neutral") {
      finalSentiment = rawSent;
    }

    // Update sentiments - if it is a bad review, mark it as "negative" instead of "neutral"
    if (finalSentiment === "neutral") {
      if ((finalRating !== null && finalRating <= 2) || isBadText) {
        finalSentiment = "negative";
      } else if ((finalRating !== null && finalRating >= 4) || isGoodText) {
        finalSentiment = "positive";
      }
    }

    // Category Validation: Billing, App Bug, Delivery, Staff/Support, Other
    let finalCategory: "Billing" | "App Bug" | "Delivery" | "Staff/Support" | "Other" = "Other";
    const rawCat = row.category?.trim() || "";
    
    // Check match ignoring case
    const catCheck = rawCat.toLowerCase();
    if (catCheck === "billing") {
      finalCategory = "Billing";
    } else if (catCheck === "app bug" || catCheck === "appbug" || catCheck === "bug") {
      finalCategory = "App Bug";
    } else if (catCheck === "delivery" || catCheck === "shipping") {
      finalCategory = "Delivery";
    } else if (catCheck === "staff" || catCheck === "support" || catCheck === "staff/support") {
      finalCategory = "Staff/Support";
    } else if (catCheck === "other") {
      finalCategory = "Other";
    } else {
      // If no valid standard catalog or empty from CSV, apply keyword classification
      finalCategory = classifyCategoryFromText(text);
    }

    // Double-check: if it ended up as "Other", try text classification to enrich it
    if (finalCategory === "Other") {
      finalCategory = classifyCategoryFromText(text);
    }

    cleaned.push({
      original_id: origId || `gen-${Math.random().toString(36).slice(2, 11)}`,
      timestamp: standardizedTime,
      source: normalizedSource,
      rating: finalRating,
      feedback_text: text,
      sentiment: finalSentiment,
      category: finalCategory,
      ai_summary: row.ai_summary?.trim() || null,
    });
  }

  const rowsKept = cleaned.length;

  return {
    cleaned,
    summary: {
      totalRows,
      duplicatesRemoved,
      invalidRowsRemoved,
      rowsKept,
    },
  };
}

/**
 * Automatically classifies feedback text into semantic categories
 * based on contextual keywords.
 */
export function classifyCategoryFromText(text: string): "Billing" | "App Bug" | "Delivery" | "Staff/Support" | "Other" {
  const t = text.toLowerCase();
  
  const billingKeywords = [
    "billing", "mismatch", "charge", "charged", "double charge", "price", "fee", "refund", 
    "invoice", "payment", "failed", "deducted", "coupon", "save50", "wallet", "discrepancy", 
    "money", "cost", "pay", "deduct"
  ];
  if (billingKeywords.some(kw => t.includes(kw))) {
    return "Billing";
  }

  const appBugKeywords = [
    "bug", "crash", "crashed", "crashes", "freeze", "freezing", "frozen", "greyed", 
    "button", "stuck", "loading", "login", "rotate", "not working", "fails", "glitch", "app is slow"
  ];
  if (appBugKeywords.some(kw => t.includes(kw))) {
    return "App Bug";
  }

  const deliveryKeywords = [
    "delivery", "delivered", "shipping", "courier", "package", "parcel", "arrived", "late", 
    "food", "groceries", "door", "house", "building", "address", "driver", "cold"
  ];
  if (deliveryKeywords.some(kw => t.includes(kw))) {
    return "Delivery";
  }

  const supportKeywords = [
    "staff", "support", "helpdesk", "agent", "priya", "meera", "anil", "neha", "vikram", 
    "representative", "chat", "email", "emails", "phone", "replied"
  ];
  if (supportKeywords.some(kw => t.includes(kw))) {
    return "Staff/Support";
  }

  return "Other";
}

/**
 * Determines if the feedback text contains positive expressions,
 * indicating it is a "good" review/feedback.
 */
export function isFeedbackTextGood(text: string): boolean {
  const t = text.toLowerCase();
  
  const goodKeywords = [
    "thank you", "thanks", "helpful", "so well", "solved my issue", 
    "friendly", "fantastic", "smooth", "love this app", "great experience", 
    "super easy", "quick checkout", "well done", "awesome", "is very good", 
    "works fine", "efficient", "perfect", "good experience", "five stars",
    "excel", "excellent", "superb", "brilliant", "outstanding", "great", 
    "wonderful", "amazing", "good", "satisfied", "satisfactory", "happy", 
    "love", "helpful", "reliable", "impressed", "seamless", "snappy"
  ];

  const badKeywords = [
    "crashed", "crash", "freez", "frozen", "did not apply", "charged twice", 
    "double charge", "service fee", "wrong door", "never received", 
    "drains my battery", "ridiculous", "refund still", "rude", "cold food"
  ];

  const hasGood = goodKeywords.some(kw => t.includes(kw));
  const hasBad = badKeywords.some(kw => t.includes(kw));

  return hasGood && !hasBad;
}

/**
 * Determines if the feedback text contains negative/frustrated expressions,
 * indicating it is a "bad" review/feedback.
 */
export function isFeedbackTextBad(text: string): boolean {
  const t = text.toLowerCase();
  const badKeywords = [
    "crashed", "crash", "freez", "frozen", "not working", "fails", "failing", 
    "stuck", "closed", "did not apply", "charged twice", "double charge", 
    "nothing arrived", "service fee", "never agreed", "wrong door", "never received", 
    "drains my battery", "ridiculous", "refund still", "rude", "cold food", 
    "impoli", "refund is 'on the way'", "terrible", "greyed out", "bad", "worst",
    "awful", "horrible", "waste", "useless", "disappointed", "disappointing",
    "furious", "unhappy", "frustrated", "frustrating", "poor", "annoyed"
  ];
  return badKeywords.some(kw => t.includes(kw));
}
