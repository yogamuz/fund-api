// routes/transaksi.js
const express = require("express");
const router = express.Router();
const { db, COLLECTIONS } = require("../config/firebase");
const { esp32Auth } = require("../middleware/auth");

// ─── SSE clients registry ─────────────────────────────────────────
const sseClients = new Set();

function broadcastUpdate(payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  sseClients.forEach((client) => {
    try {
      client.write(data);
    } catch {
      sseClients.delete(client);
    }
  });
}

// ─── Helper ───────────────────────────────────────────────────────
const NOMINAL_MAP = {
  100000: "Merah",
  50000: "Biru",
  20000: "Hijau",
  10000: "Ungu",
};

// ═══════════════════════════════════════════════════════════════════
//  GET /api/transaksi/stream  ← SSE real-time
// ═══════════════════════════════════════════════════════════════════
router.get("/stream", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // penting untuk Nginx proxy
  });
  res.flushHeaders();

  // Kirim heartbeat setiap 25 detik agar koneksi tidak putus
  const heartbeat = setInterval(() => {
    try {
      res.write(": heartbeat\n\n");
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  sseClients.add(res);

  req.on("close", () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// ═══════════════════════════════════════════════════════════════════
//  GET /api/transaksi
// ═══════════════════════════════════════════════════════════════════
router.get("/", async (req, res) => {
  try {
    const { type, limit } = req.query;

    let query = db.collection(COLLECTIONS.TRANSAKSI).orderBy("waktu", "desc");

    if (limit) query = query.limit(parseInt(limit));

    if (type && ["deposit", "withdraw"].includes(type)) {
      query = db
        .collection(COLLECTIONS.TRANSAKSI)
        .where("type", "==", type)
        .orderBy("waktu", "desc")
        .limit(parseInt(limit));
    }

    const snapshot = await query.get();
    const transaksi = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      waktu: doc.data().waktu?.toDate?.()?.toISOString() ?? doc.data().waktu,
    }));

    res.json({ success: true, count: transaksi.length, data: transaksi });
  } catch (err) {
    console.error("GET /transaksi error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
//  GET /api/transaksi/summary
// ═══════════════════════════════════════════════════════════════════
router.get("/summary", async (req, res) => {
  try {
    const settingsDoc = await db
      .collection(COLLECTIONS.SETTINGS)
      .doc("main")
      .get();
    const settings = settingsDoc.exists
      ? settingsDoc.data()
      : { saldo: 0, target: 500000 };

    const snapshot = await db.collection(COLLECTIONS.TRANSAKSI).get();
    let totalIn = 0;
    let totalOut = 0;
    let depositCount = 0;
    let withdrawCount = 0;

    snapshot.docs.forEach((doc) => {
      const tx = doc.data();
      if (tx.type === "deposit") {
        totalIn += tx.nominal;
        depositCount++;
      } else {
        totalOut += tx.nominal;
        withdrawCount++;
      }
    });

    res.json({
      success: true,
      data: {
        saldo: settings.saldo ?? 0,
        target: settings.target ?? 500000,
        totalIn,
        totalOut,
        totalTransaksi: snapshot.size,
        depositCount,
        withdrawCount,
        deviceInfo: settings.deviceInfo ?? {},
      },
    });
  } catch (err) {
    console.error("GET /transaksi/summary error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
//  POST /api/transaksi  ← trigger SSE broadcast di sini
// ═══════════════════════════════════════════════════════════════════
router.post("/", esp32Auth, async (req, res) => {
  try {
    const { nominal, type = "deposit", sensor = {} } = req.body;

    const validNominal = [10000, 20000, 50000, 100000];
    if (!nominal || !validNominal.includes(parseInt(nominal))) {
      return res.status(400).json({
        success: false,
        message: `Nominal tidak valid. Harus salah satu dari: ${validNominal.join(", ")}`,
      });
    }

    if (!["deposit", "withdraw"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Type harus "deposit" atau "withdraw"',
      });
    }

    const nom = parseInt(nominal);

    const settingsRef = db.collection(COLLECTIONS.SETTINGS).doc("main");
    const settingsDoc = await settingsRef.get();
    const currentSaldo = settingsDoc.exists
      ? (settingsDoc.data().saldo ?? 0)
      : 0;

    if (type === "withdraw" && currentSaldo < nom) {
      return res.status(400).json({
        success: false,
        message: `Saldo tidak cukup. Saldo saat ini: ${currentSaldo}`,
      });
    }

    const newSaldo =
      type === "deposit" ? currentSaldo + nom : currentSaldo - nom;

    const txData = {
      nominal: nom,
      type,
      warna: NOMINAL_MAP[nom] ?? "Unknown",
      total_saldo: newSaldo,
      waktu: new Date(),
      sensor,
    };

    const docRef = await db.collection(COLLECTIONS.TRANSAKSI).add(txData);
    await settingsRef.set({ saldo: newSaldo }, { merge: true });

    // ── Broadcast ke semua SSE client ─────────────────────────────
    broadcastUpdate({ type: "transaksi_baru", saldo: newSaldo });

    res.status(201).json({
      success: true,
      message: "Transaksi berhasil disimpan",
      data: {
        id: docRef.id,
        nominal: nom,
        type,
        warna: NOMINAL_MAP[nom],
        saldo_baru: newSaldo,
      },
    });
  } catch (err) {
    console.error("POST /transaksi error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
//  POST /api/transaksi/withdraw-all
//  Withdraw semua saldo sekaligus
// ═══════════════════════════════════════════════════════════════════
router.post("/withdraw-all", esp32Auth, async (req, res) => {
  try {
    const settingsRef = db.collection(COLLECTIONS.SETTINGS).doc("main");
    const settingsDoc = await settingsRef.get();
    const currentSaldo = settingsDoc.exists
      ? (settingsDoc.data().saldo ?? 0)
      : 0;

    if (currentSaldo <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Saldo sudah kosong" });
    }

    const txData = {
      nominal: currentSaldo,
      type: "withdraw",
      warna: "Semua",
      total_saldo: 0,
      waktu: new Date(),
      sensor: {},
    };

    const docRef = await db.collection(COLLECTIONS.TRANSAKSI).add(txData);
    await settingsRef.set({ saldo: 0 }, { merge: true });

    broadcastUpdate({ type: "transaksi_baru", saldo: 0 });

    res.status(201).json({
      success: true,
      message: "Withdraw semua berhasil",
      data: { id: docRef.id, nominal: currentSaldo, saldo_baru: 0 },
    });
  } catch (err) {
    console.error("POST /transaksi/withdraw-all error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
//  DELETE /api/transaksi/:id
// ═══════════════════════════════════════════════════════════════════
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await db.collection(COLLECTIONS.TRANSAKSI).doc(id).delete();
    res.json({ success: true, message: `Transaksi ${id} dihapus` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
