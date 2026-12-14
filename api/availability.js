// GET: anyone can read the available times. POST: the owner signs in and saves.
const crypto = require("crypto");
const store = require("../lib/availability");

const hash = v => crypto.createHash("sha256").update(String(v)).digest();

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "GET") return res.status(200).json(await store.load());
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

    if (!process.env.ADMIN_PASSWORD) return res.status(500).json({ error: "ADMIN_PASSWORD has not been added in Vercel yet." });
    if (!store.configured()) return res.status(500).json({ error: "The Blob store has not been connected in Vercel yet." });

    const { password, settings } = req.body || {};
    if (!crypto.timingSafeEqual(hash(password), hash(process.env.ADMIN_PASSWORD))) {
      await new Promise(done => setTimeout(done, 2000)); // slows down password guessing
      return res.status(401).json({ error: "Wrong password." });
    }
    return res.status(200).json(settings ? await store.save(settings) : await store.load());
  } catch (error) {
    console.error("Availability error:", error);
    return res.status(500).json({ error: "Could not reach the Blob store. Please try again." });
  }
};
