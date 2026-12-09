import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  approveAndExecuteRun,
  getActiveRun,
  injectDisruptionAndAdapt,
  rejectAndReplanRun,
  startIncidentRun,
  subscribeToRun,
} from './server/agent.ts';
import { createNominalMetrics, SCENARIO_PRESETS } from './server/scenarios.ts';
import {
  clearIncidents,
  deleteIncident,
  getIncident,
  listIncidents,
} from './server/storage.ts';
import { buildProjectZipBuffer } from './server/zipExport.ts';
import type { CircumstanceMode } from './src/types/incident.ts';

dotenv.config({ path: '.env.local' });
dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const ID_PATTERN = /^[a-zA-Z0-9_-]{4,64}$/;
const VALID_CIRCUMSTANCES = new Set<CircumstanceMode>([
  'standard',
  'tool_failure',
  'policy_conflict',
]);

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.get('/api/scenarios', (_req: Request, res: Response) => {
    res.json({
      scenarios: SCENARIO_PRESETS,
      baselineMetrics: createNominalMetrics(),
    });
  });

  app.get('/api/export-zip', async (_req: Request, res: Response) => {
    try {
      const zipBuffer = await buildProjectZipBuffer();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="autoops-commander.zip"');
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.send(zipBuffer);
    } catch {
      res.status(500).json({ error: 'Failed to generate project zip archive' });
    }
  });

  app.get('/api/incidents', async (_req: Request, res: Response) => {
    try {
      const incidents = await listIncidents();
      res.json({ incidents });
    } catch {
      res.status(500).json({ error: 'Failed to load run history' });
    }
  });

  app.get('/api/incidents/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    if (!ID_PATTERN.test(id)) {
      res.status(400).json({ error: 'Invalid run ID' });
      return;
    }
    const run = getActiveRun(id) ?? (await getIncident(id));
    if (!run) {
      res.status(404).json({ error: 'Run not found' });
      return;
    }
    res.json({ incident: run });
  });

  app.get('/api/incidents/:id/stream', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    if (!ID_PATTERN.test(id)) {
      res.status(400).json({ error: 'Invalid run ID' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendSnapshot = (payload: unknown) => {
      res.write(`event: snapshot\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const current = getActiveRun(id) ?? (await getIncident(id));
    if (current) {
      sendSnapshot(current);
    }

    const unsubscribe = subscribeToRun(id, (updated) => {
      sendSnapshot(updated);
    });

    const keepalive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 15_000);

    req.on('close', () => {
      clearInterval(keepalive);
      unsubscribe();
    });
  });

  app.post('/api/incidents/start', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const scenarioId = typeof body.scenarioId === 'string' ? body.scenarioId.trim() : 'custom';
    const customGoal =
      typeof body.customGoal === 'string' ? body.customGoal.trim().slice(0, 500) : '';
    const demoMode = typeof body.demoMode === 'boolean' ? body.demoMode : false;
    const rawCircumstance =
      typeof body.circumstance === 'string' ? (body.circumstance as CircumstanceMode) : 'standard';
    const circumstance: CircumstanceMode = VALID_CIRCUMSTANCES.has(rawCircumstance)
      ? rawCircumstance
      : 'standard';

    if (!scenarioId && !customGoal) {
      res.status(400).json({ error: 'Provide a scenarioId or customGoal' });
      return;
    }

    try {
      const incident = await startIncidentRun({
        scenarioId,
        customGoal,
        demoMode,
        circumstance,
      });
      res.status(201).json({ incident });
    } catch {
      res.status(500).json({ error: 'Failed to start autonomous workflow' });
    }
  });

  app.post('/api/incidents/:id/approve', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    if (!ID_PATTERN.test(id)) {
      res.status(400).json({ error: 'Invalid run ID' });
      return;
    }
    const existing = getActiveRun(id) ?? (await getIncident(id));
    if (!existing) {
      res.status(404).json({ error: 'Run not found' });
      return;
    }
    if (existing.phase !== 'awaiting_approval') {
      res.status(409).json({ error: 'Run is not awaiting approval' });
      return;
    }

    try {
      const updated = await approveAndExecuteRun(existing);
      res.json({ incident: updated });
    } catch {
      res.status(500).json({ error: 'Failed to execute approved action' });
    }
  });

  app.post('/api/incidents/:id/reject', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    if (!ID_PATTERN.test(id)) {
      res.status(400).json({ error: 'Invalid run ID' });
      return;
    }
    const existing = getActiveRun(id) ?? (await getIncident(id));
    if (!existing) {
      res.status(404).json({ error: 'Run not found' });
      return;
    }
    if (existing.phase !== 'awaiting_approval') {
      res.status(409).json({ error: 'Run is not awaiting approval' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const feedback =
      typeof body.feedback === 'string' ? body.feedback.trim().slice(0, 300) : '';

    try {
      const updated = await rejectAndReplanRun(existing, feedback);
      res.json({ incident: updated });
    } catch {
      res.status(500).json({ error: 'Failed to re-plan workflow' });
    }
  });

  app.post('/api/incidents/:id/disrupt', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    if (!ID_PATTERN.test(id)) {
      res.status(400).json({ error: 'Invalid run ID' });
      return;
    }
    const existing = getActiveRun(id) ?? (await getIncident(id));
    if (!existing) {
      res.status(404).json({ error: 'Run not found' });
      return;
    }
    if (existing.phase !== 'awaiting_approval') {
      res.status(409).json({ error: 'Live disruption can be injected at the approval gate' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const disruption =
      typeof body.disruption === 'string' ? body.disruption.trim().slice(0, 300) : '';

    try {
      const updated = await injectDisruptionAndAdapt(existing, disruption);
      res.json({ incident: updated });
    } catch {
      res.status(500).json({ error: 'Failed to adapt to injected disruption' });
    }
  });

  app.delete('/api/incidents/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    if (!ID_PATTERN.test(id)) {
      res.status(400).json({ error: 'Invalid run ID' });
      return;
    }
    const deleted = await deleteIncident(id);
    if (!deleted) {
      res.status(404).json({ error: 'Run not found' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/incidents', async (_req: Request, res: Response) => {
    await clearIncidents();
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AutoOps Commander server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap();
