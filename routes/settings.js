// routes/settings.js
const express  = require("express");
const router   = express.Router();
const crypto   = require("crypto");
const { db, COLLECTIONS } = require("../config/firebase");

const DEFAULT_PIN = "669966"; // PIN default saat pertama kali deploy (bisa diubah setelahnya)

// Helper: hash PIN dengan SHA-256
const hashPin = (pin) => crypto.createHash("sha256").update(String(pin)).digest("hex");

// ═══════════════════════════════════════════════════════════════════
//  GET /api/settings
//  Ambil semua settings (target, device info, dll)
// ═══════════════════════════════════════════════════════════════════
router.get("/", async (req, res) => {
  try {
    const doc  = await db.collection(COLLECTIONS.SETTINGS).doc("main").get();
    const data = doc.exists ? doc.data() : {};

    // Jangan kembalikan PIN hash ke frontend!
    const { pinHash, ...safeData } = data;

    res.json({ success: true, data: safeData });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
//  PUT /api/settings/target
//  Update target tabungan dari frontend
//  Body: { "target": 1000000 }
// ═══════════════════════════════════════════════════════════════════
router.put("/target", async (req, res) => {
  try {
    const { target } = req.body;

    if (!target || isNaN(target) || parseInt(target) <= 0) {
      return res.status(400).json({ success: false, message: "Target tidak valid" });
    }

    await db.collection(COLLECTIONS.SETTINGS).doc("main").set(
      { target: parseInt(target) },
      { merge: true }
    );

    res.json({ success: true, message: "Target berhasil diupdate", data: { target: parseInt(target) } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
//  POST /api/settings/pin/verify
//  Verifikasi PIN (dipakai ESP32 saat buka kotak)
//  Body: { "pin": "123456" }
// ═══════════════════════════════════════════════════════════════════
router.post("/pin/verify", async (req, res) => {
  try {
    const { pin } = req.body;

    if (!pin || String(pin).length !== 6) {
      return res.status(400).json({ success: false, message: "PIN harus 6 digit" });
    }

    const doc  = await db.collection(COLLECTIONS.SETTINGS).doc("main").get();
    const data = doc.exists ? doc.data() : {};

    // Jika PIN belum pernah di-set, default "669966"
    const storedHash = data.pinHash ?? hashPin(DEFAULT_PIN);
    const inputHash  = hashPin(pin);

    const valid = storedHash === inputHash;

    if (valid) {
      // Catat transaksi withdraw saat kotak dibuka
      // (ESP32 bisa langsung POST /transaksi setelah ini)
      res.json({ success: true, valid: true, message: "PIN benar, kotak terbuka" });
    } else {
      res.status(401).json({ success: false, valid: false, message: "PIN salah" });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
//  PUT /api/settings/pin/change
//  Ganti PIN dari frontend / ESP32
//  Body: { "pinLama": "000000", "pinBaru": "123456" }
// ═══════════════════════════════════════════════════════════════════
router.put("/pin/change", async (req, res) => {
  try {
    const { pinLama, pinBaru } = req.body;

    if (!pinLama || !pinBaru) {
      return res.status(400).json({ success: false, message: "pinLama dan pinBaru wajib diisi" });
    }
    if (String(pinBaru).length !== 6 || isNaN(pinBaru)) {
      return res.status(400).json({ success: false, message: "PIN baru harus 6 digit angka" });
    }

    const doc        = await db.collection(COLLECTIONS.SETTINGS).doc("main").get();
    const data       = doc.exists ? doc.data() : {};
    const storedHash = data.pinHash ?? hashPin(DEFAULT_PIN);

    if (hashPin(pinLama) !== storedHash) {
      return res.status(401).json({ success: false, message: "PIN lama salah" });
    }

    await db.collection(COLLECTIONS.SETTINGS).doc("main").set(
      { pinHash: hashPin(pinBaru) },
      { merge: true }
    );

    res.json({ success: true, message: "PIN berhasil diubah" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
//  PUT /api/settings/device
//  Update info device ESP32 (IP, MAC, WiFi, dll)
//  Body: { "ip": "...", "mac": "...", "wifi": "..." }
// ═══════════════════════════════════════════════════════════════════
router.put("/device", async (req, res) => {
  try {
    const { ip, mac, wifi, chip } = req.body;

    await db.collection(COLLECTIONS.SETTINGS).doc("main").set(
      { deviceInfo: { ip, mac, wifi, chip, lastSeen: new Date() } },
      { merge: true }
    );

    res.json({ success: true, message: "Info device diupdate" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
//  DELETE /api/settings/reset
//  Reset saldo ke 0 (danger zone)
// ═══════════════════════════════════════════════════════════════════
router.delete("/reset", async (req, res) => {
  try {
    await db.collection(COLLECTIONS.SETTINGS).doc("main").set(
      { saldo: 0 },
      { merge: true }
    );
    res.json({ success: true, message: "Saldo direset ke 0" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
