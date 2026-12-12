'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const CACHE_DIR =
  process.env.MLBBHUB_CACHE ||
  path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'mlbbhub');

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36';
const TIMEOUT = 30000;

const memory = new Map();
const inflight = new Map();

function keyFor(url) {
  return crypto.createHash('sha1').update(url).digest('hex');
}

function fileFor(url) {
  return path.join(CACHE_DIR, `${keyFor(url)}.json`);
}

async function readDisk(url) {
  try {
    const raw = await fsp.readFile(fileFor(url), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && parsed.url === url && typeof parsed.body === 'string') return parsed;
  } catch {
  }
  return null;
}

async function writeDisk(url, body) {
  try {
    await fsp.mkdir(CACHE_DIR, { recursive: true });
    const file = fileFor(url);
    const temp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(temp, JSON.stringify({ url, at: Date.now(), body }), 'utf8');
    await fsp.rename(temp, file);
  } catch {
  }
}

async function fetchOnce(url, { json = false, timeout = TIMEOUT } = {}) {
  const response = await fetch(url, {
    headers: {
      'user-agent': UA,
      accept: json
        ? 'application/json'
        : 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9,id;q=0.8',
    },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status} dari ${new URL(url).pathname}`);
    error.status = response.status;
    throw error;
  }
  return response.text();
}
async function get(url, { ttl = 15 * 60 * 1000, json = false, timeout = TIMEOUT } = {}) {
  const now = Date.now();
  const cached = memory.get(url);
  if (cached && cached.expires > now) return { body: cached.body, at: cached.at, stale: cached.stale };

  if (inflight.has(url)) return inflight.get(url);

  const task = (async () => {
    const disk = await readDisk(url);
    if (disk && now - disk.at < ttl) {
      const value = { body: disk.body, at: disk.at, stale: false };
      memory.set(url, { ...value, expires: disk.at + ttl });
      return value;
    }
    try {
      const body = await fetchOnce(url, { json, timeout });
      await writeDisk(url, body);
      const value = { body, at: Date.now(), stale: false };
      memory.set(url, { ...value, expires: value.at + ttl });
      return value;
    } catch (error) {
      if (disk) {
        const value = { body: disk.body, at: disk.at, stale: true };
        memory.set(url, { ...value, expires: Date.now() + 30 * 1000 });
        return value;
      }
      throw error;
    }
  })().finally(() => inflight.delete(url));

  inflight.set(url, task);
  return task;
}

async function getJson(url, options = {}) {
  const result = await get(url, { ...options, json: true });
  try {
    return { data: JSON.parse(result.body), at: result.at, stale: result.stale };
  } catch {
    throw new Error(`Balasan ${new URL(url).pathname} bukan JSON.`);
  }
}

async function clearCache() {
  memory.clear();
  try {
    const entries = await fsp.readdir(CACHE_DIR);
    await Promise.all(
      entries
        .filter((name) => /^[0-9a-f]{40}\.json$/.test(name))
        .map((name) => fsp.unlink(path.join(CACHE_DIR, name)).catch(() => {}))
    );
  } catch {
  }
}

function cacheInfo() {
  try {
    const entries = fs.readdirSync(CACHE_DIR).filter((name) => name.endsWith('.json'));
    let bytes = 0;
    for (const name of entries) {
      try {
        bytes += fs.statSync(path.join(CACHE_DIR, name)).size;
      } catch {
      }
    }
    return { count: entries.length, bytes, dir: CACHE_DIR };
  } catch {
    return { count: 0, bytes: 0, dir: CACHE_DIR };
  }
}

function resetMemory() {
  memory.clear();
  inflight.clear();
}

function formatAge(at) {
  if (!at) return '–';
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (seconds < 60) return `${seconds} detik lalu`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return `${Math.round(hours / 24)} hari lalu`;
}

module.exports = { get, getJson, clearCache, cacheInfo, formatAge, resetMemory, CACHE_DIR };
