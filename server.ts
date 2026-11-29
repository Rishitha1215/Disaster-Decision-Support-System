import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer, type ViteDevServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FASTAPI_HOST = '127.0.0.1';
const FASTAPI_PORT = Number(process.env.FASTAPI_PORT || 8001);
const FASTAPI_BASE_URL = `http://${FASTAPI_HOST}:${FASTAPI_PORT}`;

let pythonProcess: ChildProcess | null = null;

function resolvePythonExecutable(): string {
  const venvPython = path.resolve(__dirname, '.venv', 'bin', 'python');
  if (fs.existsSync(venvPython)) {
    return venvPython;
  }
  return 'python3';
}

async function isFastApiHealthy(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`${FASTAPI_BASE_URL}/api/health`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

async function startFastApiBackend(): Promise<void> {
  if (await isFastApiHealthy()) {
    console.log(`[DSSAP] FastAPI backend already healthy on ${FASTAPI_BASE_URL}`);
    return;
  }

  const pyExe = resolvePythonExecutable();
  console.log(`[DSSAP] Starting Python FastAPI + Qiskit backend via ${pyExe}...`);

  pythonProcess = spawn(
    pyExe,
    [
      '-m',
      'uvicorn',
      'backend.api.main:app',
      '--host',
      FASTAPI_HOST,
      '--port',
      String(FASTAPI_PORT),
      '--log-level',
      'warning',
    ],
    {
      cwd: __dirname,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    },
  );

  pythonProcess.stdout?.on('data', (chunk) => {
    const line = String(chunk).trim();
    if (line) console.log(`[FastAPI] ${line}`);
  });
  pythonProcess.stderr?.on('data', (chunk) => {
    const line = String(chunk).trim();
    if (line) console.error(`[FastAPI] ${line}`);
  });
  pythonProcess.on('exit', (code) => {
    console.warn(`[DSSAP] FastAPI process exited with code ${code}`);
    pythonProcess = null;
  });

  // Wait up to 20s for FastAPI to become ready
  for (let i = 0; i < 40; i++) {
    if (await isFastApiHealthy()) {
      console.log(`[DSSAP] FastAPI + Qiskit backend ready on ${FASTAPI_BASE_URL}`);
      return;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.warn('[DSSAP] FastAPI health check timed out; continuing to serve gateway.');
}

async function startServer(): Promise<void> {
  await startFastApiBackend();

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Reverse proxy all /api/* requests strictly to local FastAPI backend
  app.use('/api', async (req, res) => {
    if (!(await isFastApiHealthy()) && !pythonProcess) {
      await startFastApiBackend();
    }
    const targetUrl = `${FASTAPI_BASE_URL}/api${req.url}`;
    try {
      const headers: Record<string, string> = {};
      if (req.headers['content-type']) {
        headers['content-type'] = String(req.headers['content-type']);
      }
      if (req.headers['accept']) {
        headers['accept'] = String(req.headers['accept']);
      }

      const init: RequestInit = {
        method: req.method,
        headers,
      };

      if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
        init.body = JSON.stringify(req.body);
        headers['content-type'] = 'application/json';
      }

      const upstream = await fetch(targetUrl, init);
      res.status(upstream.status);

      const contentType = upstream.headers.get('content-type');
      if (contentType) res.setHeader('Content-Type', contentType);
      const contentDisposition = upstream.headers.get('content-disposition');
      if (contentDisposition) res.setHeader('Content-Disposition', contentDisposition);

      const arrayBuf = await upstream.arrayBuffer();
      res.send(Buffer.from(arrayBuf));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Backend communication error';
      res.status(502).json({
        detail: `Failed to reach Python FastAPI Qiskit backend: ${message}`,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist', 'index.html'));
  const httpServer = http.createServer(app);
  let viteServer: ViteDevServer | null = null;

  if (!isProd) {
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        // Attach Vite's WebSocket server directly to the Express HTTP server on port 3000
        // so reverse proxies (HTTPS/WSS on 443 -> Nginx -> 3000) forward WebSocket upgrades
        // cleanly without opening or referencing standalone port 24678.
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[DSSAP] Disaster Decision Support System running on http://0.0.0.0:${PORT}`);
  });

  const cleanup = () => {
    if (pythonProcess) {
      pythonProcess.kill('SIGTERM');
    }
    const closeHttp = () => httpServer.close(() => process.exit(0));
    if (viteServer) {
      void viteServer.close().finally(closeHttp);
    } else {
      closeHttp();
    }
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

startServer().catch((err) => {
  console.error('[DSSAP] Startup error:', err);
  process.exit(1);
});
