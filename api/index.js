// Entry point for Vercel. Every request to /api/... is sent here (see vercel.json).
// An Express app is just a function (req, res), which is exactly what Vercel expects.
import { createRealApp } from '../server/deps.js';

export default createRealApp();
