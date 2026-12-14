// Shared by the API files: reads and writes the owner's available days and times.
const { get, put } = require("@vercel/blob");
const FILE = "booking/availability.json"; // kept in a PRIVATE Blob store

const hasEnv = end => Object.keys(process.env).some(k => k.endsWith(end) && process.env[k]);
const tokenName = Object.keys(process.env).find(k => k.endsWith("BLOB_READ_WRITE_TOKEN"));
const auth = tokenName ? { token: process.env[tokenName] } : {};

const TIMES = ["09:00","09:30","10:00","10:30","11:00","11:30","12:00","12:30","13:00","13:30","14:00","14:30","15:00","15:30","16:00"];
// Used until the owner saves for the first time. Days: 0 = Sunday ... 6 = Saturday.
const defaults = () => ({ weekly: [0,1,2,3,4,5,6].map(() => [...TIMES]), dates: {}, maxAdvanceDays: 90 });

const configured = () => hasEnv("BLOB_STORE_ID") || hasEnv("BLOB_READ_WRITE_TOKEN");

async function load() {
  if (!configured()) return defaults();
  // useCache: false makes sure visitors get the latest save, not an old copy
  const file = await get(FILE, { access: "private", useCache: false, ...auth });
  return file ? JSON.parse(await new Response(file.stream).text()) : defaults();
}

const cleanTimes = list => [...new Set((Array.isArray(list) ? list : []).filter(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))].sort();

// South Africa is always UTC+2
const now = () => { const iso = new Date(Date.now() + 2 * 3600000).toISOString(); return { date: iso.slice(0, 10), time: iso.slice(11, 16) }; };

async function save(input) {
  const today = now().date;
  const max = Number(input.maxAdvanceDays);
  const settings = {
    weekly: [0,1,2,3,4,5,6].map(i => cleanTimes(input.weekly && input.weekly[i])),
    dates: {},
    maxAdvanceDays: Number.isInteger(max) && max >= 1 && max <= 730 ? max : 90
  };
  Object.entries(input.dates || {}).slice(0, 500).forEach(([date, times]) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today) settings.dates[date] = cleanTimes(times);
  });
  await put(FILE, JSON.stringify(settings), { access: "private", allowOverwrite: true, contentType: "application/json", ...auth });
  return settings;
}

// The times a visitor may book on a given date
function slotsFor(settings, date) {
  const day = new Date(`${date}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(day) || day.toISOString().slice(0, 10) !== date) return [];
  const current = now();
  const last = new Date(Date.parse(`${current.date}T12:00:00Z`) + settings.maxAdvanceDays * 86400000);
  if (date < current.date || day > last) return [];
  const times = settings.dates[date] || settings.weekly[day.getUTCDay()];
  return date === current.date ? times.filter(t => t > current.time) : times;
}

module.exports = { configured, load, save, slotsFor };
