import fs from 'node:fs/promises';
import path from 'node:path';
import type { IncidentRun } from '../src/types/incident.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'incidents.json');

function assertConfinedPath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (resolved !== DATA_DIR && !resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Storage path escapes confined /data directory');
  }
  return resolved;
}

interface StorePayload {
  incidents: IncidentRun[];
  updatedAt: string;
}

async function ensureStoreFile(): Promise<void> {
  assertConfinedPath(STORE_FILE);
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(STORE_FILE);
  } catch {
    const initial: StorePayload = {
      incidents: [],
      updatedAt: new Date().toISOString(),
    };
    await fs.writeFile(STORE_FILE, JSON.stringify(initial, null, 2), 'utf-8');
  }
}

async function readStore(): Promise<StorePayload> {
  await ensureStoreFile();
  const raw = await fs.readFile(STORE_FILE, 'utf-8');
  try {
    const parsed = JSON.parse(raw) as StorePayload;
    if (!Array.isArray(parsed.incidents)) {
      return { incidents: [], updatedAt: new Date().toISOString() };
    }
    return parsed;
  } catch {
    return { incidents: [], updatedAt: new Date().toISOString() };
  }
}

async function writeStore(payload: StorePayload): Promise<void> {
  await ensureStoreFile();
  const tempFile = assertConfinedPath(
    path.resolve(DATA_DIR, `incidents.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`)
  );
  await fs.writeFile(tempFile, JSON.stringify(payload, null, 2), 'utf-8');
  await fs.rename(tempFile, STORE_FILE);
}

export async function listIncidents(): Promise<IncidentRun[]> {
  const store = await readStore();
  return [...store.incidents].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function getIncident(id: string): Promise<IncidentRun | null> {
  const store = await readStore();
  return store.incidents.find((item) => item.id === id) ?? null;
}

export async function saveIncident(run: IncidentRun): Promise<void> {
  const store = await readStore();
  const idx = store.incidents.findIndex((item) => item.id === run.id);
  const updatedRun = { ...run, updatedAt: new Date().toISOString() };
  if (idx >= 0) {
    store.incidents[idx] = updatedRun;
  } else {
    store.incidents.unshift(updatedRun);
  }
  store.incidents = store.incidents.slice(0, 40);
  store.updatedAt = new Date().toISOString();
  await writeStore(store);
}

export async function deleteIncident(id: string): Promise<boolean> {
  const store = await readStore();
  const next = store.incidents.filter((item) => item.id !== id);
  if (next.length === store.incidents.length) {
    return false;
  }
  store.incidents = next;
  store.updatedAt = new Date().toISOString();
  await writeStore(store);
  return true;
}

export async function clearIncidents(): Promise<void> {
  await writeStore({
    incidents: [],
    updatedAt: new Date().toISOString(),
  });
}
