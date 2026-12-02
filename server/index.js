// Starts the backend on your own computer: http://localhost:3001
// (Online on Vercel, api/index.js is used instead.)
//
// In production (NODE_ENV=production, e.g. inside Docker) this same server also
// serves the built website from the dist/ folder, so ONE container runs everything.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createRealApp } from './deps.js';

const PORT = Number(process.env.PORT) || 3001;
const app = createRealApp();

const distDir = path.resolve('dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  // Any page that is not /api/... gets index.html; React Router then shows the right page.
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  console.log('Serving the website from dist/');
}

app.listen(PORT, () => console.log(`Cocode running on http://localhost:${PORT}`));
