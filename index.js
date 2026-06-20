// index.js — Entry point server Tabungan Digital
require("dotenv").config();

const express = require("express");
const cors    = require("cors");
const app     = express();

// ── Middleware ─────────────────────────────────────────────────────
app.use(cors({
  origin: "*", // Ganti dengan URL frontend kamu saat production
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Logger sederhana ──────────────────────────────────────────────
app.use((req, res, next) => {
  const ts = new Date().toLocaleString("id-ID");
  console.log(`[${ts}] ${req.method} ${req.path}`);
  next();
});

// ── Routes ────────────────────────────────────────────────────────
const transaksiRouter = require("./routes/transaksi");
const settingsRouter  = require("./routes/settings");

app.use("/api/transaksi", transaksiRouter);
app.use("/api/settings",  settingsRouter);

// ── Health check ──────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    status:  "ok",
    service: "Tabungan Digital API",
    version: "1.0.0",
    time:    new Date().toISOString(),
  });
});

// ── 404 handler ───────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.path} tidak ditemukan` });
});

// ── Error handler ─────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ success: false, message: "Internal server error" });
});

// ── Start server ──────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("\n╔══════════════════════════════════════╗");
  console.log("║   TABUNGAN DIGITAL API — RUNNING     ║");
  console.log(`║   http://localhost:${PORT}              ║`);
  console.log("╚══════════════════════════════════════╝\n");
  console.log("Endpoints:");
  console.log("  GET    /api/transaksi           → semua transaksi");
  console.log("  GET    /api/transaksi/summary   → saldo & statistik");
  console.log("  POST   /api/transaksi           → tambah (dari ESP32)");
  console.log("  DELETE /api/transaksi/:id       → hapus transaksi");
  console.log("  GET    /api/settings            → baca settings");
  console.log("  PUT    /api/settings/target     → update target");
  console.log("  POST   /api/settings/pin/verify → cek PIN");
  console.log("  PUT    /api/settings/pin/change → ganti PIN");
  console.log("  PUT    /api/settings/device     → update info ESP32");
  console.log("  DELETE /api/settings/reset      → reset saldo\n");
});
