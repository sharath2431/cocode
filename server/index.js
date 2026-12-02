// Starts the backend on your own computer: http://localhost:3001
// (Online, Vercel uses api/index.js instead.)
import { createRealApp } from './deps.js';

const PORT = Number(process.env.PORT) || 3001;
createRealApp().listen(PORT, () => console.log(`Cocode API running on http://localhost:${PORT}`));
