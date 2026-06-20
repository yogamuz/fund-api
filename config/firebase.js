// config/firebase.js
const admin = require("firebase-admin");
const serviceAccount = require("../serviceAccountKey2.json"); // taruh file JSON di root

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();
const COLLECTIONS = {
  TRANSAKSI: "transaksi",
  SETTINGS:  "settings",
};

module.exports = { db, admin, COLLECTIONS };