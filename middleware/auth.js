// middleware/auth.js
// Middleware untuk validasi token dari ESP32
// ESP32 harus kirim header: Authorization: Bearer <ESP32_SECRET_TOKEN>

function esp32Auth(req, res, next) {
  const authHeader = req.headers["authorization"];

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized: Token tidak ditemukan",
    });
  }

  const token = authHeader.split(" ")[1];

  if (token !== process.env.ESP32_SECRET_TOKEN) {
    return res.status(403).json({
      success: false,
      message: "Forbidden: Token tidak valid",
    });
  }

  next();
}

module.exports = { esp32Auth };
