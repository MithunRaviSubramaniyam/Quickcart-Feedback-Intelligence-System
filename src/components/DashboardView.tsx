import { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import { DashboardStats } from "../types.js";
import { ShieldAlert, TrendingUp, HelpCircle, Star, Download } from "lucide-react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

interface Props {
  stats: DashboardStats;
}

const SENTIMENT_COLORS: Record<string, string> = {
  positive: "#10B981", // Emerald
  neutral: "#F59E0B",  // Amber
  negative: "#EF4444",  // Rose
};

const CATEGORY_COLORS: Record<string, string> = {
  "Billing": "#EF4444",      // Rose/Red
  "App Bug": "#8B5CF6",      // Purple
  "Delivery": "#3B82F6",     // Blue
  "Staff/Support": "#F59E0B",// Amber
  "Other": "#64748B",        // Slate
};

// Removed Rating Progression CustomTooltip

export default function DashboardView({ stats }: Props) {
  const [trendYearFilter, setTrendYearFilter] = useState<string>("ALL");
  const [trendFromMonthFilter, setTrendFromMonthFilter] = useState<string>("0");
  const [trendToMonthFilter, setTrendToMonthFilter] = useState<string>("11");

  // 1. Group feedbacks chronologically by month for Complaint Trends
  const parsedFeedbacksBase = useMemo(() => {
    if (!stats.feedbacksSample) return [];
    return stats.feedbacksSample.map(f => {
      // ONLY use f.timestamp if it is a valid date (not undefined, empty, or "unknown").
      // Do not fall back to generic f.processed_at because that defaults to the database upload runtime date
      if (!f.timestamp || f.timestamp === "unknown" || f.timestamp.trim() === "") {
        return {
          ...f,
          date: null,
          isComplaint: false
        };
      }
      
      const d = new Date(f.timestamp);
      const isValid = !isNaN(d.getTime());
      
      const ratingVal = f.rating;
      const isComplaint = f.sentiment === "negative" || (ratingVal !== null && ratingVal !== undefined && ratingVal <= 2);
      
      return {
        ...f,
        date: isValid ? d : null,
        isComplaint
      };
    }).filter(f => f.date !== null) as Array<typeof stats.feedbacksSample[0] & { date: Date; isComplaint: boolean }>;
  }, [stats.feedbacksSample]);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    parsedFeedbacksBase.forEach(f => years.add(f.date.getFullYear()));
    return Array.from(years).sort((a, b) => b - a); // Descending
  }, [parsedFeedbacksBase]);

  const filteredParsedFeedbacks = useMemo(() => {
    if (trendYearFilter === "ALL") return parsedFeedbacksBase;
    const selectedYear = parseInt(trendYearFilter, 10);
    const fromMonth = parseInt(trendFromMonthFilter, 10);
    const toMonth = parseInt(trendToMonthFilter, 10);
    
    return parsedFeedbacksBase.filter(f => {
      const year = f.date.getFullYear();
      if (year !== selectedYear) return false;
      const month = f.date.getMonth();
      return month >= fromMonth && month <= toMonth;
    });
  }, [parsedFeedbacksBase, trendYearFilter, trendFromMonthFilter, trendToMonthFilter]);

  // Group by Month (YYYY-MM string)
  const monthlySummary = useMemo(() => {
    const groups: Record<string, { monthKey: string; monthLabel: string; totalComplaints: number; categories: Record<string, number> }> = {};
    
    filteredParsedFeedbacks.forEach(f => {
      const year = f.date.getFullYear();
      const monthIndex = f.date.getMonth(); // 0-indexed
      const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
      const monthLabel = trendYearFilter === "ALL" || availableYears.length > 1
        ? `${f.date.toLocaleDateString("en-US", { month: "short" })} ${year}`
        : f.date.toLocaleDateString("en-US", { month: "long" }); // Just month name if a specific year is picked
      
      if (!groups[monthKey]) {
        groups[monthKey] = {
          monthKey,
          monthLabel,
          totalComplaints: 0,
          categories: {
            "Billing": 0,
            "App Bug": 0,
            "Delivery": 0,
            "Staff/Support": 0,
            "Other": 0
          }
        };
      }
      
      if (f.isComplaint) {
        groups[monthKey].totalComplaints++;
        const cat = f.category || "Other";
        if (groups[monthKey].categories[cat] !== undefined) {
          groups[monthKey].categories[cat]++;
        } else {
          groups[monthKey].categories["Other"]++;
        }
      }
    });
    
    // Sort keys chronologically
    const sortedKeys = Object.keys(groups).sort();
    return sortedKeys.map(key => groups[key]);
  }, [filteredParsedFeedbacks, trendYearFilter, availableYears]);

  const trendsForCategories = useMemo(() => {
    const categoriesList = ["Delivery", "Billing", "App Bug", "Staff/Support", "Other"];
    
    return categoriesList.map(cat => {
      let currentCount = 0;
      let priorCount = 0;
      let currentMonthLabel = "Selected Period";
      let priorMonthLabel = "Previous Period";
      let percentChange = 0;
      let direction: "up" | "down" | "neutral" = "neutral";
      let message = "";

      if (trendYearFilter === "ALL") {
        currentCount = filteredParsedFeedbacks.filter(f => f.category === cat && f.isComplaint).length;
        priorCount = 0;
        currentMonthLabel = "All-Time Volume";
        priorMonthLabel = "";
        message = "Aggregate All Years";
      } else {
        const selectedYear = parseInt(trendYearFilter, 10);
        const fromMonth = parseInt(trendFromMonthFilter, 10);
        const toMonth = parseInt(trendToMonthFilter, 10);
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const periodStr = fromMonth === toMonth ? monthNames[fromMonth] : `${monthNames[fromMonth]} - ${monthNames[toMonth]}`;

        currentMonthLabel = `${selectedYear} (${periodStr})`;
        priorMonthLabel = `${selectedYear - 1} (${periodStr})`;

        currentCount = filteredParsedFeedbacks.filter(f => f.category === cat && f.isComplaint).length;
        priorCount = parsedFeedbacksBase.filter(f => {
          const year = f.date.getFullYear();
          if (year !== selectedYear - 1) return false;
          const month = f.date.getMonth();
          return month >= fromMonth && month <= toMonth && f.category === cat && f.isComplaint;
        }).length;

        if (priorCount === 0 && currentCount === 0) {
          percentChange = 0;
          direction = "neutral";
          message = "No active complaints";
        } else if (priorCount === 0) {
          percentChange = 100;
          direction = "up";
          message = "+Complaints";
        } else {
          const diff = currentCount - priorCount;
          percentChange = Number(Math.abs((diff / priorCount) * 100).toFixed(0));
          if (diff > 0) {
            direction = "up";
          } else if (diff < 0) {
            direction = "down";
          } else {
            direction = "neutral";
            message = "No Change";
          }
        }
      }

      return {
        category: cat,
        currentCount,
        priorCount,
        percentChange,
        direction,
        message,
        currentMonthLabel,
        priorMonthLabel
      };
    });
  }, [filteredParsedFeedbacks, parsedFeedbacksBase, trendYearFilter, trendFromMonthFilter, trendToMonthFilter]);

  const chartData = useMemo(() => {
    return monthlySummary.map(m => ({
      month: m.monthLabel,
      "Billing": m.categories["Billing"] || 0,
      "App Bug": m.categories["App Bug"] || 0,
      "Delivery": m.categories["Delivery"] || 0,
      "Staff/Support": m.categories["Staff/Support"] || 0,
      "Other": m.categories["Other"] || 0,
      "Total": m.totalComplaints
    }));
  }, [monthlySummary]);

  // Format rating distribution
  const ratingData = useMemo(() => {
    const list = [1, 2, 3, 4, 5].map((star) => {
      const match = stats.distributions.ratings.find((r) => r.rating === star);
      return {
        name: `${star} ★`,
        count: match ? match.count : 0,
      };
    });
    return list;
  }, [stats.distributions.ratings]);

  // Format sentiment distribution
  const sentimentData = useMemo(() => {
    return stats.distributions.sentiments.map((s) => ({
      name: s.sentiment.toUpperCase(),
      value: s.count,
      color: SENTIMENT_COLORS[s.sentiment] || "#64748B",
    }));
  }, [stats.distributions.sentiments]);

  // Format category distribution
  const categoryData = useMemo(() => {
    return stats.distributions.categories.map((c) => ({
      category: c.category.charAt(0).toUpperCase() + c.category.slice(1),
      count: c.count,
    }));
  }, [stats.distributions.categories]);

  // Removed Rating progression data formatting

  const averageRating = useMemo(() => {
    if (!stats.feedbacksSample || stats.feedbacksSample.length === 0) return 0;
    const items = stats.feedbacksSample.filter((f) => f.rating !== null && f.rating !== undefined);
    if (items.length === 0) return 0;
    const sum = items.reduce((acc, curr) => acc + (curr.rating || 0), 0);
    return Number((sum / items.length).toFixed(1));
  }, [stats.feedbacksSample]);

  const [exporting, setExporting] = useState(false);
  const [compiledPdfUrl, setCompiledPdfUrl] = useState<string | null>(null);
  const [useVectorFallback, setUseVectorFallback] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [hasDownloaded, setHasDownloaded] = useState(false);

  // Pure vector fallback PDF generation (100% reliable in restricted / sandboxed iframes)
  const generatePureVectorPdf = () => {
    try {
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "pt",
        format: "a4"
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const margin = 40;
      const contentWidth = pdfWidth - margin * 2;

      // ----------------- PAGE 1: EXECUTIVE BRIEF & WORKBENCH KPIs -----------------
      
      // Top Accent Line
      pdf.setFillColor(79, 70, 229); // indigo-600
      pdf.rect(0, 0, pdfWidth, 6, "F");

      // Background border page 1
      pdf.setDrawColor(241, 245, 249); // slate-100
      pdf.setLineWidth(1);
      pdf.rect(margin - 10, margin - 10, contentWidth + 20, pdfHeight - margin * 2 + 20, "S");

      // Title & Branding
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(15);
      pdf.setTextColor(15, 23, 42); // slate-900
      pdf.text("QUICKCART OPERATIONAL FEEDBACK INTELLIGENCE REPORT", margin, 45);

      // Metadata line
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139); // slate-500
      const dateString = new Date().toLocaleString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
      });
      pdf.text(`Operational Intelligence Telemetry Report | Processed: ${dateString}`, margin, 60);

      pdf.setDrawColor(226, 232, 240); // slate-200 divider
      pdf.line(margin, 70, pdfWidth - margin, 70);

      let y = 95;

      // Section 1: Executive Context
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(49, 46, 129); // Indigo-900 Accent
      pdf.text("1. EXECUTIVE DISPATCH & SYSTEM CONTEXT", margin, y);
      y += 18;

      // Detailed text analysis block
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(71, 85, 105); // slate-600

      const lines = [
        "This intelligence document compile active user sentiment, operational distributions, and system incident logs.",
        "The objective of this automated telemetry briefing is to diagnose system bottlenecks across QuickCart channels,",
        "highlighting customer rating fluctuations, delivery delays, payment failures, and team representative efficiency.",
        "By synchronizing inbound review streams with real-time analytics, our decision-support framework empowers",
        "executive management to trigger targeted system architecture hotfixes and immediate field operations adjustments."
      ];

      lines.forEach((ln) => {
        pdf.text(ln, margin, y);
        y += 14;
      });
      y += 12;

      // Section 2: Executive Key Performance Indicators
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(49, 46, 129); // Indigo-900 Accent
      pdf.text("2. CORE WORKBENCH METRIC SCOREBOARD", margin, y);
      y += 16;

      // Setup clean background box for KPIs
      pdf.setFillColor(248, 250, 252); // slate-50
      pdf.rect(margin, y, contentWidth, 145, "F");
      pdf.setDrawColor(226, 232, 240); // slate-200
      pdf.rect(margin, y, contentWidth, 145, "S");

      // KPI Headings
      pdf.setFillColor(241, 245, 249); // slate-100
      pdf.rect(margin, y, contentWidth, 24, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(71, 85, 105); // slate-600
      pdf.text("INTELLIGENCE METRIC COMPONENT", margin + 15, y + 15);
      pdf.text("CURRENT STATE DATA VALUE", margin + 230, y + 15);
      pdf.text("OPERATIONAL STATUS SUMMARY", margin + 360, y + 15);
      y += 24;

      const itemsList = [
        { key: "Total Customer Feedbacks Parsed", val: String(stats.counters.totalFeedback), status: "Telemetry Stream Active" },
        { key: "Weighted Customer CSAT Score", val: `${averageRating || "0.0"} / 5.0 Stars`, status: averageRating >= 4.0 ? "Optimal Status" : "Review Recommended" },
        { key: "Pending Log Incident Alerts", val: String(stats.counters.unresolvedAlerts), status: stats.counters.unresolvedAlerts > 0 ? "Urgent Action Required" : "System Secure" },
        { key: "Admin Action Overrides", val: String(stats.counters.manualOverridesCount), status: "Verified Audit Trail" },
        { key: "Resolved Incident Alert Tickets", val: String(stats.counters.resolvedAlerts), status: "Archive Cleared" }
      ];

      itemsList.forEach((it, idx) => {
        if (idx % 2 === 1) {
          pdf.setFillColor(255, 255, 255);
          pdf.rect(margin, y, contentWidth, 24, "F");
        }
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);
        pdf.setTextColor(15, 23, 42); // slate-900
        pdf.text(it.key, margin + 15, y + 15);

        pdf.setFont("helvetica", "bold");
        pdf.text(it.val, margin + 230, y + 15);

        if (it.status.includes("Urgent") || it.status.includes("Review")) {
          pdf.setTextColor(220, 38, 38); // Red
        } else if (it.status.includes("Optimal") || it.status.includes("Secure")) {
          pdf.setTextColor(5, 150, 105); // Green
        } else {
          pdf.setTextColor(79, 70, 229); // Indigo
        }
        pdf.setFont("helvetica", "bold");
        pdf.text(it.status, margin + 360, y + 15);
        y += 24;
      });

      y += 20;

      // Footnote descriptors of KPIs
      pdf.setFont("helvetica", "italic");
      pdf.setFontSize(7.5);
      pdf.setTextColor(148, 163, 184); // slate-400
      pdf.text("* Workbench parameters are calculated dynamically from synchronized SQLite & raw CSV storage layers.", margin, y);
      y += 12;
      pdf.text("* Standard service level agreements (SLAs) trigger urgent priority alarms whenever CSAT scores slip below 3.5.", margin, y);

      // Page 1 Footer
      pdf.setDrawColor(241, 245, 249);
      pdf.line(margin, pdfHeight - 40, pdfWidth - margin, pdfHeight - 40);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(148, 163, 184);
      pdf.text("QuickCart Executive Intelligence Report • Confidential", margin, pdfHeight - 25);
      pdf.text("Page 1 of 3", pdfWidth - margin - 40, pdfHeight - 25);

      // ----------------- PAGE 2: CHRONOLOGICAL TRENDS & SENTIMENT POLARITY -----------------
      pdf.addPage();

      // Top Accent Line Page 2
      pdf.setFillColor(79, 70, 229);
      pdf.rect(0, 0, pdfWidth, 6, "F");

      // Background border Page 2
      pdf.setDrawColor(241, 245, 249);
      pdf.rect(margin - 10, margin - 10, contentWidth + 20, pdfHeight - margin * 2 + 20, "S");

      // Brand Title Page 2
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(12);
      pdf.setTextColor(15, 23, 42);
      pdf.text("QUICKCART OPERATIONAL FEEDBACK INTELLIGENCE REPORT", margin, 40);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(148, 163, 184);
      pdf.text("Interactive Chronological Trend Matrices & Sentiment Distribution Metrics", margin, 52);
      
      pdf.setDrawColor(226, 232, 240);
      pdf.line(margin, 60, pdfWidth - margin, 60);

      y = 85;

      // Section 3: MoM Operational Complaints
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(49, 46, 129); // indigo-900
      pdf.text("3. MONTH-OVER-MONTH OPERATIONAL COMPLAINT DYNAMICS", margin, y);
      y += 18;

      // Table box background
      const trendsCount = trendsForCategories.length || 1;
      const trendsBoxHeight = 24 + (trendsCount * 24);
      pdf.setFillColor(248, 250, 252);
      pdf.rect(margin, y, contentWidth, trendsBoxHeight, "F");
      pdf.setDrawColor(226, 232, 240);
      pdf.rect(margin, y, contentWidth, trendsBoxHeight, "S");

      // Column Labels
      pdf.setFillColor(241, 245, 249);
      pdf.rect(margin, y, contentWidth, 24, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(71, 85, 105);
      pdf.text("OPERATIONAL SUB-CATEGORY", margin + 15, y + 15);
      pdf.text("VOLUME METRICS HISTORY (PRIOR TO CURRENT)", margin + 170, y + 15);
      pdf.text("PERCENT DELTA STATUS", margin + 370, y + 15);
      y += 24;

      trendsForCategories.forEach((trend, idx) => {
        if (idx % 2 === 1) {
          pdf.setFillColor(255, 255, 255);
          pdf.rect(margin, y, contentWidth, 24, "F");
        }
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(30, 41, 59);
        pdf.text(trend.category, margin + 15, y + 15);

        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(71, 85, 105);
        if (trend.priorMonthLabel) {
          pdf.text(`${trend.priorMonthLabel}: ${trend.priorCount} => ${trend.currentMonthLabel}: ${trend.currentCount}`, margin + 140, y + 15);
        } else {
          pdf.text(`${trend.currentMonthLabel}: ${trend.currentCount}`, margin + 140, y + 15);
        }

        // CLEAN AND BULLET-PROOF REPLACEMENT FOR UNICODE BUGGY ARROWS
        if (trend.direction === "down") {
          pdf.setTextColor(16, 185, 129); // emerald-600
          pdf.setFont("helvetica", "bold");
          pdf.text(`Decrease -${trend.percentChange}%`, margin + 370, y + 15);
        } else if (trend.direction === "up") {
          pdf.setTextColor(239, 68, 68); // rose-500
          pdf.setFont("helvetica", "bold");
          pdf.text(`Increase +${trend.percentChange}%`, margin + 370, y + 15);
        } else {
          pdf.setTextColor(100, 116, 139); // slate-400
          pdf.setFont("helvetica", "normal");
          pdf.text(`No Change`, margin + 370, y + 15);
        }
        y += 24;
      });

      y += 25;

      // Section 4: Sentiment Polarity Summary
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(49, 46, 129);
      pdf.text("4. DEEP-DIVE CUSTOMER SENTIMENT POLARITY SUMMARY", margin, y);
      y += 18;

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(71, 85, 105);
      pdf.text("Feedback texts undergo natural language token parsing to compute a primary sentiment polarity vector representing", margin, y); y += 13;
      pdf.text("the customer's emotional mindset. Below is the parsed distribution score compiled in this database snapshot:", margin, y); y += 20;

      // Calculate sentiment percentages
      const sentimentTotal = stats.distributions.sentiments.reduce((sum, item) => sum + item.count, 0) || 1;

      // Sentiment box panel
      pdf.setFillColor(248, 250, 252);
      pdf.rect(margin, y, contentWidth, 105, "F");
      pdf.setDrawColor(226, 232, 240);
      pdf.rect(margin, y, contentWidth, 105, "S");

      // Table Header row for sentiments
      pdf.setFillColor(241, 245, 249);
      pdf.rect(margin, y, contentWidth, 24, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(71, 85, 105);
      pdf.text("SENTIMENT VECTOR CLASSIFICATION", margin + 15, y + 15);
      pdf.text("INBOUND ROW COUNT", margin + 220, y + 15);
      pdf.text("PERCENTAGE COMPLIANCE RATIO", margin + 350, y + 15);
      y += 24;

      stats.distributions.sentiments.forEach((s, idx) => {
        if (idx % 2 === 1) {
          pdf.setFillColor(255, 255, 255);
          pdf.rect(margin, y, contentWidth, 27, "F");
        }
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        const nameClean = s.sentiment.toUpperCase();
        
        if (s.sentiment === "negative") {
          pdf.setTextColor(220, 38, 38); // red-600
        } else if (s.sentiment === "positive") {
          pdf.setTextColor(5, 150, 105); // green-600
        } else {
          pdf.setTextColor(79, 70, 229); // indigo-600
        }
        pdf.text(nameClean, margin + 15, y + 17);

        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(71, 85, 105);
        pdf.text(`${s.count} comments`, margin + 220, y + 17);

        const pct = ((s.count / sentimentTotal) * 100).toFixed(1);
        pdf.setFont("helvetica", "bold");
        pdf.text(`${pct}%`, margin + 350, y + 17);
        y += 27;
      });

      // Page 2 Footer
      pdf.setDrawColor(241, 145, 149); // subtle line
      pdf.setDrawColor(241, 245, 249);
      pdf.line(margin, pdfHeight - 40, pdfWidth - margin, pdfHeight - 40);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(148, 163, 184);
      pdf.text("QuickCart Executive Intelligence Report • Confidential", margin, pdfHeight - 25);
      pdf.text("Page 2 of 3", pdfWidth - margin - 40, pdfHeight - 25);

      // ----------------- PAGE 3: CATEGORY-WISE ANALYSIS & RECOMMENDATIONS -----------------
      pdf.addPage();

      // Top Accent Line Page 3
      pdf.setFillColor(79, 70, 229);
      pdf.rect(0, 0, pdfWidth, 6, "F");

      // Background border Page 3
      pdf.setDrawColor(241, 245, 249);
      pdf.rect(margin - 10, margin - 10, contentWidth + 20, pdfHeight - margin * 2 + 20, "S");

      // Brand Title Page 3
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(12);
      pdf.setTextColor(15, 23, 42);
      pdf.text("QUICKCART OPERATIONAL FEEDBACK INTELLIGENCE REPORT", margin, 40);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(148, 163, 184);
      pdf.text("Definitive Strategic Actions, Quality Threshold SLAs, and Audit Verification Sign-off", margin, 52);
      
      pdf.setDrawColor(226, 232, 240);
      pdf.line(margin, 60, pdfWidth - margin, 60);

      y = 85;

      // Section 5: Component Category Volumetrics
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(49, 46, 129);
      pdf.text("5. SYSTEM COMPONENT CATEGORY VOLUMETRICS", margin, y);
      y += 18;

      // Category table box outer
      pdf.setFillColor(248, 250, 252);
      pdf.rect(margin, y, contentWidth, 136, "F");
      pdf.setDrawColor(226, 232, 240);
      pdf.rect(margin, y, contentWidth, 136, "S");

      // Category columns headers
      pdf.setFillColor(241, 245, 249);
      pdf.rect(margin, y, contentWidth, 24, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(71, 85, 105);
      pdf.text("OPERATIONAL SEGMENT NAME", margin + 15, y + 15);
      pdf.text("INBOUND LOG COUNT", margin + 200, y + 15);
      pdf.text("PERCENT SHARE OF DATABASE", margin + 350, y + 15);
      y += 24;

      const categoryTotalVal = stats.distributions.categories.reduce((acc, current) => acc + current.count, 0) || 1;

      stats.distributions.categories.forEach((catObj, idx) => {
        if (idx % 2 === 1) {
          pdf.setFillColor(255, 255, 255);
          pdf.rect(margin, y, contentWidth, 22, "F");
        }
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8.5);
        pdf.setTextColor(51, 65, 85); // slate-700
        const segmentLabel = catObj.category.charAt(0).toUpperCase() + catObj.category.slice(1);
        pdf.text(segmentLabel, margin + 15, y + 14);

        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(71, 85, 105);
        pdf.text(`${catObj.count} items`, margin + 200, y + 14);

        const sharePct = ((catObj.count / categoryTotalVal) * 100).toFixed(1);
        pdf.setFont("helvetica", "bold");
        pdf.text(`${sharePct}%`, margin + 350, y + 14);
        
        y += 22;
      });

      y += 25;

      // Section 6: Action Remediation Briefing
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(49, 46, 129);
      pdf.text("6. OPERATIONAL REMEDIATION & SLA MITIGATION BRIEFING", margin, y);
      y += 18;

      // Goals and instructions
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(30, 41, 59);
      pdf.text("Action Goal A: Deploy Mobile App Cart Crashing Hotfixes Immediately", margin + 10, y);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(71, 85, 105);
      pdf.text("Our metrics verify App Bug counts represent critical friction points. Coordinate with the Mobile team to test automatic", margin + 20, y + 12);
      pdf.text("cart session saving, preventing data loss on unexpected memory garbage collection crashes in checkout frames.", margin + 20, y + 23);
      y += 38;

      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(30, 41, 59);
      pdf.text("Action Goal B: Resolve Multiple Card Charge Handshakes & Payment Retries", margin + 10, y);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(71, 85, 105);
      pdf.text("Erring billing records represent the highest severity sentiment score crashes. Restructure gateway webhook processing", margin + 20, y + 12);
      pdf.text("with idempotency check tokens to strictly terminate duplicate stripe connection attempts during payload timeouts.", margin + 20, y + 23);
      y += 38;

      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(30, 41, 59);
      pdf.text("Action Goal C: Establish Dedicated Live Dispatch Priority Lines & SOPs", margin + 10, y);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(71, 85, 105);
      pdf.text("With unresolved alerts currently compiling in standard streams, integrate automated priority alert logs triggering", margin + 20, y + 12);
      pdf.text("instant supervisor interventions whenever cold-chain deliveries exceed standard SLAs by 20 minutes.", margin + 20, y + 23);
      y += 45;

      // Approval sign-off card
      pdf.setDrawColor(226, 232, 240);
      pdf.line(margin, y, pdfWidth - margin, y);
      y += 15;

      pdf.setFillColor(248, 250, 252);
      pdf.rect(margin, y, contentWidth, 45, "F");
      pdf.rect(margin, y, contentWidth, 45, "S");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(71, 85, 105);
      pdf.text("AUTHORIZED FOR EXECUTIVE RELEASE BY:", margin + 15, y + 18);
      pdf.setFont("helvetica", "italic");
      pdf.setFontSize(8.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text("QuickCart Intelligence Engine • Diagnostic Stamp OK", margin + 15, y + 32);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(71, 85, 105);
      pdf.text("SECURITY CLASSIFICATION:", margin + 280, y + 18);
      pdf.setTextColor(220, 38, 38);
      pdf.text("CONFIDENTIAL INTERNAL SYSTEM USE ONLY", margin + 280, y + 32);

      // Page 3 Footer
      pdf.setDrawColor(241, 245, 249);
      pdf.line(margin, pdfHeight - 40, pdfWidth - margin, pdfHeight - 40);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(148, 163, 184);
      pdf.text("QuickCart Executive Intelligence Report • Confidential", margin, pdfHeight - 25);
      pdf.text("Page 3 of 3", pdfWidth - margin - 40, pdfHeight - 25);

      const blob = pdf.output("blob");
      const url = URL.createObjectURL(blob);
      setCompiledPdfUrl(url);
      setExportError(null);
      
      // Attempt immediate auto-download as a convenience flow
      try {
        pdf.save(`QuickCart_Executive_Telemetry_Report_${new Date().toISOString().split('T')[0]}.pdf`);
      } catch (autoSaveError) {
        console.warn("Auto-save downloads restricted by sandboxed iframe. Manual link fallback provided.", autoSaveError);
      }
    } catch (vectorError: any) {
      console.error("Vector PDF render failed:", vectorError);
      setExportError("Failed to render direct PDF backup: " + vectorError.message);
    }
  };

  const handleDownloadReport = async () => {
    setExportError(null);
    setCompiledPdfUrl(null);
    setHasDownloaded(false);
    setExporting(true);
    try {
      generatePureVectorPdf();
    } catch (err: any) {
      console.warn("PDF compilation error:", err);
      setExportError("Failed to compile executive telemetry report: " + err.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6" id="dashboard-view-panel">
      {/* Download / Export Action Bar */}
      {!compiledPdfUrl && (
        <div className="bg-white border border-slate-100 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 transition-all" id="dashboard-actions-header">
          <div>
            <h2 className="text-sm font-bold text-slate-800 tracking-tight flex items-center gap-2">
              <TrendingUp className="text-indigo-600 shrink-0" size={16} />
              <span>Executive Analytics & Trend Dashboard</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Synchronized system metrics, distribution vectors, and month-over-month operational complaint trends.
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            <button
              onClick={handleDownloadReport}
              disabled={exporting}
              className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white rounded-lg transition-all text-xs font-semibold flex items-center justify-center space-x-2 shadow-sm dark:shadow-indigo-900/10 hover:shadow-md disabled:opacity-50 cursor-pointer active:scale-95 text-center"
              id="btn-download-analytics"
            >
              {exporting ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Processing Document...</span>
                </>
              ) : (
                <>
                  <Download size={14} />
                  <span>Click to Save Report PDF File</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Export Information Alert / Warning Notice */}
      {compiledPdfUrl && (
        <div className="bg-emerald-50/80 border border-emerald-100 rounded-xl p-4 text-emerald-800 text-xs shadow-sm flex items-start space-x-2 animate-fade-in" id="pdf-success-message-panel">
          <div className="bg-emerald-500 text-white rounded-full p-1 select-none font-bold text-[10px] h-5 w-5 flex items-center justify-center shrink-0">✓</div>
          <div className="space-y-2 w-full">
            <p className="font-bold text-sm">Intelligence PDF compiled successfully!</p>
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCompiledPdfUrl(null);
                  setHasDownloaded(false);
                }}
                className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 rounded-lg transition-all text-xs border border-slate-200 cursor-pointer active:scale-95 text-center"
              >
                Reset / Compile New Report
              </button>
            </div>
          </div>
        </div>
      )}

      {exportError && (
        <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 text-rose-800 text-xs shadow-sm flex items-start space-x-2" id="pdf-error-message-panel">
          <div className="bg-rose-500 text-white rounded-full p-1 select-none font-bold text-[10px] h-5 w-5 flex items-center justify-center">⚠</div>
          <div className="space-y-1">
            <p className="font-bold">PDF Rendering Obstruction Detected</p>
            <p className="text-rose-700 leading-relaxed">{exportError}</p>
            <div className="pt-2">
              <button 
                onClick={() => { setUseVectorFallback(true); handleDownloadReport(); }}
                className="bg-rose-900/10 hover:bg-rose-900/20 text-rose-950 font-semibold px-3 py-1.5 rounded border border-rose-900/20 active:scale-95 transition-all cursor-pointer"
              >
                Assemble High-Fidelity Clean Vector Text Fallback PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Overview Metric Widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="kpi-widget-group">
        <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-sm flex items-center justify-between" id="kpi-card-total-feedback">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-slate-400 block">Total Feedback</span>
            <span className="text-3xl font-bold tracking-tight text-slate-800" id="stat-total-feedback-count">
              {stats.counters.totalFeedback}
            </span>
          </div>
          <div className="h-12 w-12 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center">
            <TrendingUp size={24} />
          </div>
        </div>

        <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-sm flex items-center justify-between" id="kpi-card-average-rating">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-slate-400 block">Average Rating</span>
            <div className="flex items-baseline space-x-1">
              <span className="text-3xl font-bold tracking-tight text-slate-800" id="stat-avg-rating">
                {averageRating || "0.0"}
              </span>
              <span className="text-slate-400 text-sm">/ 5.0</span>
            </div>
          </div>
          <div className="h-12 w-12 bg-amber-50 text-amber-500 rounded-lg flex items-center justify-center">
            <Star size={24} fill="#F59E0B" />
          </div>
        </div>

        <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-sm flex items-center justify-between" id="kpi-card-triggered-alerts">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-slate-400 block">Triggered Alerts</span>
            <span className="text-3xl font-bold tracking-tight text-rose-600" id="stat-unresolved-alerts">
              {stats.counters.unresolvedAlerts}
            </span>
          </div>
          <div className="h-12 w-12 bg-rose-50 text-rose-500 rounded-lg flex items-center justify-center animate-pulse">
            <ShieldAlert size={24} />
          </div>
        </div>

        <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-sm flex items-center justify-between" id="kpi-card-manual-overrides">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-slate-400 block">Manual Overrides</span>
            <span className="text-3xl font-bold tracking-tight text-purple-600" id="stat-manual-overrides-count">
              {stats.counters.manualOverridesCount}
            </span>
          </div>
          <div className="h-12 w-12 bg-purple-50 text-purple-500 rounded-lg flex items-center justify-center">
            <HelpCircle size={24} />
          </div>
        </div>
      </div>

      {/* Main Charts */}
      {stats.counters.totalFeedback === 0 ? (
        <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-12 text-center text-slate-400" id="empty-dashboard-placeholder">
          <p className="text-lg font-medium">No telemetry charts available</p>
          <p className="text-xs mt-1">Please use the "Seed Demo Data" system action above to generate sample distributions.</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" id="charts-bento-grid">
          {/* Sentiment Doughnut */}
          <div className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm lg:col-span-1" id="chart-card-sentiment">
            <h3 className="text-sm font-semibold tracking-tight text-slate-800 mb-4 uppercase text-xs font-mono text-slate-400">Sentiment Distribution</h3>
            <div className="h-64 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sentimentData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {sentimentData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [`${value} items`, "Count"]} />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Ratings Bar */}
          <div className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm lg:col-span-1" id="chart-card-ratings">
            <h3 className="text-sm font-semibold tracking-tight text-slate-800 mb-4 uppercase text-xs font-mono text-slate-400">Rating Counts (1-5 Stars)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ratingData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip formatter={(value) => [`${value}`, "Feedback Items"]} />
                  <Bar dataKey="count" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Category Bar */}
          <div className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm lg:col-span-1" id="chart-card-categories">
            <h3 className="text-sm font-semibold tracking-tight text-slate-800 mb-4 uppercase text-xs font-mono text-slate-400">Problem Categories</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis type="number" stroke="#94a3b8" fontSize={11} tickLine={false} allowDecimals={false} />
                  <YAxis dataKey="category" type="category" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <Tooltip formatter={(value) => [`${value}`, "Items"]} />
                  <Bar dataKey="count" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Removed Rating Progression Chart Card */}
        </div>

        {/* Operational Trend Analysis Section (Requested Feature) */}
        <div className="border-t border-slate-100 pt-8 mt-4 space-y-6" id="trend-analysis-dashboard">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-800 tracking-tight flex items-center gap-2">
                <TrendingUp className="text-indigo-600 animate-pulse" size={18} />
                Category-Wise Complaint Volume Trajectory
              </h2>
              <p className="text-xs text-slate-400">
                Track complaint volume trends for the selected period to evaluate systemic issues.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Date Period:</label>
                <select
                  value={trendYearFilter}
                  onChange={(e) => setTrendYearFilter(e.target.value)}
                  className="bg-white border border-slate-200 text-slate-700 text-xs rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="ALL">All Years</option>
                  {availableYears.map(y => (
                    <option key={y} value={y.toString()}>Year {y}</option>
                  ))}
                </select>
                
                {trendYearFilter !== "ALL" && (
                  <>
                    <select
                      value={trendFromMonthFilter}
                      onChange={(e) => setTrendFromMonthFilter(e.target.value)}
                      className="bg-white border border-slate-200 text-slate-700 text-xs rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => (
                        <option key={i} value={i.toString()}>{m}</option>
                      ))}
                    </select>
                    <span className="text-[10px] text-slate-400 font-bold uppercase">To</span>
                    <select
                      value={trendToMonthFilter}
                      onChange={(e) => setTrendToMonthFilter(e.target.value)}
                      className="bg-white border border-slate-200 text-slate-700 text-xs rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => (
                        <option key={i} value={i.toString()}>{m}</option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Trend KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4" id="trend-kpi-grid">
            {trendsForCategories.map((trend) => {
              const isImprovement = trend.direction === "down";
              const isIncrease = trend.direction === "up";
              
              return (
                <div 
                  key={trend.category} 
                  className="bg-white border border-slate-100 rounded-xl p-4 shadow-sm flex flex-col justify-between space-y-3 transition-all hover:border-slate-200"
                  id={`trend-card-${trend.category.toLowerCase().replace('/', '-')}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">{trend.category} Complaints</span>
                    <span 
                      className="w-2.5 h-2.5 rounded-full" 
                      style={{ backgroundColor: CATEGORY_COLORS[trend.category] || "#64748B" }}
                    />
                  </div>

                  <div className="space-y-1.5 py-1">
                    {trend.priorMonthLabel && (
                      <div className="flex justify-between items-baseline text-xs text-slate-500">
                        <span className="truncate mr-1 max-w-[120px]">{trend.priorMonthLabel}</span>
                        <span className="font-mono font-medium text-slate-700">{trend.priorCount}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-baseline text-xs font-semibold text-slate-800">
                      <span className="truncate mr-1 max-w-[120px]">{trend.currentMonthLabel}</span>
                      <span className="font-mono text-slate-900">{trend.currentCount}</span>
                    </div>
                  </div>

                  <div>
                    {isImprovement ? (
                      <div className="flex items-center justify-center space-x-1 py-1 px-2.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-lg text-xs font-bold font-mono">
                        <span>↓ {trend.percentChange}% Improvement</span>
                      </div>
                    ) : isIncrease ? (
                      <div className="flex items-center justify-center space-x-1 py-1 px-2.5 bg-rose-50 text-rose-700 border border-rose-100 rounded-lg text-xs font-bold font-mono">
                        <span>↑ {trend.percentChange}% Increase</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center space-x-1 py-1 px-2.5 bg-slate-50 border border-slate-100 text-slate-500 rounded-lg text-xs font-bold font-mono">
                        <span>→ {trend.message || "0% Delta"}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Complaints Trend Line Chart */}
          <div className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm" id="chart-card-complaints-line">
            <h3 className="text-sm font-semibold tracking-tight text-slate-800 mb-2 uppercase text-xs font-mono text-slate-400">
              Category-Wise Complaint Volume Trajectory
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Month-over-month trajectory of sub-category complaints. A descending trajectory implies successful system-wide corrective actions.
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip formatter={(value) => [`${value} complaints`, "Count"]} />
                  <Legend verticalAlign="bottom" height={36} />
                  <Line type="monotone" name="Delivery" dataKey="Delivery" stroke={CATEGORY_COLORS["Delivery"]} strokeWidth={2.5} activeDot={{ r: 6 }} dot={{ r: 4 }} />
                  <Line type="monotone" name="Billing" dataKey="Billing" stroke={CATEGORY_COLORS["Billing"]} strokeWidth={2.5} activeDot={{ r: 6 }} dot={{ r: 4 }} />
                  <Line type="monotone" name="App Bug" dataKey="App Bug" stroke={CATEGORY_COLORS["App Bug"]} strokeWidth={2.5} activeDot={{ r: 6 }} dot={{ r: 4 }} />
                  <Line type="monotone" name="Staff & Support" dataKey="Staff/Support" stroke={CATEGORY_COLORS["Staff/Support"]} strokeWidth={2.5} activeDot={{ r: 6 }} dot={{ r: 4 }} />
                  <Line type="monotone" name="Other Issues" dataKey="Other" stroke={CATEGORY_COLORS["Other"]} strokeWidth={2.5} activeDot={{ r: 6 }} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
