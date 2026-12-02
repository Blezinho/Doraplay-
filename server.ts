import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

interface VisitorStore {
  visitorIds: string[];
  totalVisits: number;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const VISITORS_FILE = path.join(DATA_DIR, 'visitors.json');

function loadVisitorStore(): VisitorStore {
  try {
    if (!fs.existsSync(VISITORS_FILE)) {
      return { visitorIds: [], totalVisits: 0 };
    }
    const raw = fs.readFileSync(VISITORS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<VisitorStore>;
    const visitorIds = Array.isArray(parsed.visitorIds)
      ? parsed.visitorIds.filter((id): id is string => typeof id === 'string')
      : [];
    const totalVisits =
      typeof parsed.totalVisits === 'number' && Number.isFinite(parsed.totalVisits)
        ? Math.max(0, Math.floor(parsed.totalVisits))
        : visitorIds.length;
    return { visitorIds, totalVisits };
  } catch {
    return { visitorIds: [], totalVisits: 0 };
  }
}

function saveVisitorStore(store: VisitorStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(VISITORS_FILE, JSON.stringify(store), 'utf8');
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

const visitorStore = loadVisitorStore();
const uniqueVisitorSet = new Set<string>(visitorStore.visitorIds);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4kb' }));

  app.get('/api/visitors', (_req, res) => {
    res.json({
      uniqueVisitors: uniqueVisitorSet.size,
      totalVisits: visitorStore.totalVisits,
    });
  });

  app.post('/api/visitors/hit', (req, res) => {
    const rawVisitorId =
      req.body && typeof req.body === 'object' ? (req.body as { visitorId?: unknown }).visitorId : undefined;

    visitorStore.totalVisits += 1;

    if (
      typeof rawVisitorId === 'string' &&
      /^[a-zA-Z0-9_-]{4,128}$/.test(rawVisitorId) &&
      !uniqueVisitorSet.has(rawVisitorId)
    ) {
      uniqueVisitorSet.add(rawVisitorId);
      visitorStore.visitorIds = Array.from(uniqueVisitorSet);
    }

    saveVisitorStore(visitorStore);

    res.json({
      uniqueVisitors: uniqueVisitorSet.size,
      totalVisits: visitorStore.totalVisits,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
