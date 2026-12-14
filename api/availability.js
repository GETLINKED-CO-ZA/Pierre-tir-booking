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
    if (!store.configured()) return res.status(500).json({ error: "The database has not been connected in Vercel yet." });

    // Block password guessing: 10 wrong tries locks that visitor out for 15 minutes
    const key = `booking:fails:${String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim()}`;
    if (Number(await store.redis("GET", key)) >= 10) return res.status(429).json({ error: "Too many wrong passwords. Try again in 15 minutes." });

    const { password, settings } = req.body || {};
    if (!crypto.timingSafeEqual(hash(password), hash(process.env.ADMIN_PASSWORD))) {
      await store.redis("INCR", key);
      await store.redis("EXPIRE", key, 900);
      return res.status(401).json({ error: "Wrong password." });
    }
    return res.status(200).json(settings ? await store.save(settings) : await store.load());
  } catch (error) {
    console.error("Availability error:", error);
    return res.status(500).json({ error: "Could not reach the database. Please try again." });
  }
};
