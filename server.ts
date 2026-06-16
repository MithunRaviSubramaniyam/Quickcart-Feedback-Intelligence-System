import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { prisma } from "./src/db/client.js";
import crypto from "crypto";

// Load environment variables with force override
import dotenv from "dotenv";
dotenv.config({ override: true });

// Ensure fallback db path is set if .env is missing
if (!process.env.SQLITE_URL) {
  process.env.SQLITE_URL = "file:./dev.db";
}

// Check for ESM vs CJS environments safely without temporal dead zone warnings
let currentFilename = "";
if (typeof import.meta !== "undefined" && import.meta.url) {
  try {
    currentFilename = fileURLToPath(import.meta.url);
  } catch (e) {
    // Ignore error
  }
}
const finalFilename = currentFilename || (typeof module !== "undefined" && (module as any).filename ? (module as any).filename : "");
const __filename = finalFilename;
const __dirname = __filename ? path.dirname(__filename) : process.cwd();

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || "3000", 10);

  // Enable JSON request body parsing with higher limit for bulk CSV uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Log requests in development
  app.use((req, res, next) => {
    if (process.env.NODE_ENV !== "production") {
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    }
    next();
  });

  // --- API ROUTES ---

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      database: "SQLite + Prisma",
      system: "QuickCart Feedback Intelligence System (CSV Redesigned)"
    });
  });

  // 1. Feedback Endpoints (Redesigned)
  app.get("/api/feedback", async (req, res) => {
    try {
      const { category, sentiment, enrichment_status } = req.query;
      
      const filter: any = {};
      if (category) filter.category = String(category);
      if (sentiment) filter.sentiment = String(sentiment);
      if (enrichment_status) filter.enrichment_status = String(enrichment_status);

      const items = await prisma.feedback.findMany({
        where: filter,
        orderBy: { processed_at: "desc" },
        include: {
          alerts: true,
          overrides: true,
        },
      });
      res.json(items);
    } catch (error: any) {
      console.error("Error fetching feedback:", error);
      res.status(500).json({ error: "Failed to fetch feedback", details: error.message });
    }
  });

  // 2. Upload API Endpoint (New Requirement)
  app.post("/api/upload", async (req, res) => {
    try {
      const { rows, summary } = req.body;

      if (!rows || !Array.isArray(rows)) {
        return res.status(400).json({ error: "No rows provided or rows is not an array" });
      }

      console.log(`Received bulk upload. Inserting ${rows.length} rows...`);

      // Generate UUIDs and clean data for bulk insertion
      const feedbackData = rows.map((row) => {
        const ratingVal = row.rating !== null && row.rating !== undefined && String(row.rating).trim() !== "" ? Number(row.rating) : null;
        return {
          id: row.id || crypto.randomUUID(),
          original_id: row.original_id || null,
          timestamp: row.timestamp || "unknown",
          source: row.source || "unknown",
          rating: ratingVal,
          feedback_text: row.feedback_text,
          sentiment: row.sentiment || "neutral",
          category: row.category || "Other",
          ai_summary: row.ai_summary || null,
          enrichment_status: "PROCESSED"
        };
      });

      const alertData: any[] = [];
      for (const item of feedbackData) {
        if ((item.rating !== null && item.rating <= 2) || item.sentiment === "negative") {
          alertData.push({
            id: crypto.randomUUID(),
            feedbackId: item.id,
            triggerType: item.rating !== null && item.rating <= 2 ? "LOW_RATING" : "NEGATIVE_SENTIMENT",
            message: `Automated CSV Flag: rating of ${item.rating ?? "N/A"} / ${item.sentiment} sentiment detected.`,
            severity: "CRITICAL",
            status: "UNRESOLVED",
          });
        }
      }

      // Execute bulk creation in parallel/atomic steps under a transaction
      await prisma.$transaction([
        prisma.feedback.createMany({ data: feedbackData }),
        prisma.alertLog.createMany({ data: alertData })
      ]);

      const insertedCount = feedbackData.length;

      // Create corporate security transaction AuditLog
      const statsSummary = summary || { totalRows: rows.length, duplicatesRemoved: 0, invalidRowsRemoved: 0, rowsKept: rows.length };
      await prisma.auditLog.create({
        data: {
          action: "CSV_INGESTION",
          entityName: "Feedback",
          entityId: "BULK_UPLOAD",
          performedBy: "CSV_UPLOAD_PIPELINE",
          details: `Processed pipeline upload. Kept: ${statsSummary.rowsKept}, Duplicates removed: ${statsSummary.duplicatesRemoved}, Invalid discarded: ${statsSummary.invalidRowsRemoved}. Kept rows committed to database.`,
        }
      });

      res.status(201).json({
        success: true,
        insertedCount,
        insertedIds: feedbackData.map(f => f.id),
        summary: statsSummary
      });
    } catch (error: any) {
      console.error("Error committing feedback ingestion:", error);
      res.status(500).json({ error: "Failed to persist cleaned feedback", details: error.message });
    }
  });

  // 3. Simple Manual Feedback Simulation Post
  app.post("/api/feedback", async (req, res) => {
    try {
      const { rating, feedback_text, category, sentiment, source } = req.body;
      
      if (!feedback_text || !category || !sentiment) {
        return res.status(400).json({ error: "Missing required feedback fields" });
      }

      const ratingVal = rating !== undefined && rating !== null ? Number(rating) : null;

      const feedback = await prisma.feedback.create({
        data: {
          original_id: `manual-${Math.random().toString(36).slice(2, 9)}`,
          timestamp: new Date().toISOString(),
          source: source || "Web Simulator",
          rating: ratingVal,
          feedback_text,
          sentiment,
          category,
          ai_summary: "Simulated review submitted by operator dashboard manual form.",
          enrichment_status: "PROCESSED",
        },
      });

      // System Audit Log
      await prisma.auditLog.create({
        data: {
          action: "CREATE_FEEDBACK",
          entityName: "Feedback",
          entityId: feedback.id,
          performedBy: "OPERATOR_SIMULATOR",
          details: `Single simulated feedback record posted for rating ${ratingVal ?? "N/A"} and category ${category}`,
        },
      });

      // Auto Trigger Alarm if score is low or negative
      if ((ratingVal !== null && ratingVal <= 2) || sentiment === "negative") {
        await prisma.alertLog.create({
          data: {
            feedbackId: feedback.id,
            triggerType: "LOW_RATING_OR_NEGATIVE",
            message: `Manual simulation alert: low score of ${ratingVal ?? "N/A"} or negative sentiment detected.`,
            severity: "CRITICAL",
            status: "UNRESOLVED",
          },
        });
      }

      res.status(201).json(feedback);
    } catch (error: any) {
      console.error("Error creating manuals:", error);
      res.status(500).json({ error: "Failed to save feedback", details: error.message });
    }
  });

  // 4. Alert Log Endpoints
  app.get("/api/alerts", async (req, res) => {
    try {
      const alerts = await prisma.alertLog.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          feedback: true,
        },
      });
      res.json(alerts);
    } catch (error: any) {
      console.error("Error fetching alerts:", error);
      res.status(500).json({ error: "Failed to fetch alerts" });
    }
  });

  app.patch("/api/alerts/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { status, resolvedBy } = req.body; 

      if (!status) {
        return res.status(400).json({ error: "Status is required" });
      }

      const updatedAlert = await prisma.alertLog.update({
        where: { id },
        data: {
          status,
          resolvedAt: status === "RESOLVED" ? new Date() : null,
        },
      });

      // Create Audit Log entry
      await prisma.auditLog.create({
        data: {
          action: `UPDATE_ALERT_${status}`,
          entityName: "AlertLog",
          entityId: id,
          performedBy: resolvedBy || "SYSTEM_OPERATOR",
          details: `Alert log status updated to ${status}`,
        },
      });

      res.json(updatedAlert);
    } catch (error: any) {
      console.error("Error updating alert status:", error);
      res.status(500).json({ error: "Failed to update alert" });
    }
  });

  // 5. Manual Override Endpoints (Redesigned matching new variables/fields)
  app.post("/api/overrides", async (req, res) => {
    try {
      const { feedbackId, field, newValue, reason, appliedBy } = req.body;

      if (!feedbackId || !field || newValue === undefined || !reason || !appliedBy) {
        return res.status(400).json({ error: "Missing manual override data fields" });
      }

      // Find original feedback
      const feedback = await prisma.feedback.findUnique({
        where: { id: feedbackId },
      });

      if (!feedback) {
        return res.status(404).json({ error: "Target feedback record not found" });
      }

      const originalValue = (feedback as any)[field]?.toString() || "";

      // Perform transaction: add override log and update feedback info
      const [overrideRecord, updatedFeedback] = await prisma.$transaction([
        prisma.manualOverride.create({
          data: {
            feedbackId,
            field,
            originalValue,
            newValue: String(newValue),
            reason,
            appliedBy,
          },
        }),
        prisma.feedback.update({
          where: { id: feedbackId },
          data: {
            [field]: newValue,
            enrichment_status: "ENRICHED"
          },
        }),
      ]);

      // Create Audit Log record
      await prisma.auditLog.create({
        data: {
          action: "APPLY_OVERRIDE",
          entityName: "ManualOverride",
          entityId: overrideRecord.id,
          performedBy: appliedBy,
          details: `Manually altered '${field}' field from '${originalValue}' to '${newValue}' on feedback ID ${feedbackId}. Reason: ${reason}`,
        },
      });

      res.status(201).json({ overrideRecord, updatedFeedback });
    } catch (error: any) {
      console.error("Error applying manual override:", error);
      res.status(500).json({ error: "Failed to apply manual override", details: error.message });
    }
  });

  // 6. Audit Log Endpoint
  app.get("/api/audit-logs", async (req, res) => {
    try {
      const logs = await prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 100, 
      });
      res.json(logs);
    } catch (error: any) {
      console.error("Error fetching audit logs:", error);
      res.status(500).json({ error: "Failed to fetch audit logs" });
    }
  });

  // 7. Dashboard Summary Statistics (Redesigned)
  app.get("/api/dashboard/stats", async (req, res) => {
    try {
      const totalFeedback = await prisma.feedback.count();
      const unresolvedAlerts = await prisma.alertLog.count({
        where: { status: "UNRESOLVED" },
      });
      const resolvedAlerts = await prisma.alertLog.count({
        where: { status: "RESOLVED" },
      });
      const manualOverridesCount = await prisma.manualOverride.count();

      const ratingCounts = await prisma.feedback.groupBy({
        by: ["rating"],
        where: { rating: { not: null } },
        _count: { id: true },
      });

      const sentimentCounts = await prisma.feedback.groupBy({
        by: ["sentiment"],
        _count: { id: true },
      });

      const categoryCounts = await prisma.feedback.groupBy({
        by: ["category"],
        _count: { id: true },
      });

      // Get rating distribution history for Recharts
      const feedbacks = await prisma.feedback.findMany({
        orderBy: { processed_at: "asc" },
        select: {
          rating: true,
          sentiment: true,
          category: true,
          processed_at: true,
          timestamp: true,
        },
      });

      res.json({
        counters: {
          totalFeedback,
          unresolvedAlerts,
          resolvedAlerts,
          manualOverridesCount,
        },
        distributions: {
          ratings: ratingCounts.map((r) => ({ rating: r.rating!, count: r._count.id })),
          sentiments: sentimentCounts.map((s) => ({ sentiment: s.sentiment, count: s._count.id })),
          categories: categoryCounts.map((c) => ({ category: c.category, count: c._count.id })),
        },
        feedbacksSample: feedbacks,
      });
    } catch (error: any) {
      console.error("Error summarizing dashboard stats:", error);
      res.status(500).json({ error: "Failed to generate system analytics", details: error.message });
    }
  });

  // --- FRONTEND SERVING (Vite Middleware / Dist assets integration) ---

  if (process.env.NODE_ENV !== "production") {
    // Mount Vite development server as middleware
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production: serve bundled client assets from /dist
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[QuickCart Server] running on http://localhost:${PORT}`);
  });
}

startServer();
