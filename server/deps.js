// The "composition root": builds the REAL app by plugging real services into createApp().
// Used by server/index.js (your computer) and api/index.js (Vercel).
import { createApp } from './app.js';
import { loadConfig, missingSettings } from './config.js';
import { createSupabaseService } from './services/supabase.js';
import { createModelService } from './services/models.js';
import { createEmbedder } from './services/embeddings.js';

export function createRealApp() {
  const config = loadConfig();

  const missing = missingSettings(config);
  if (missing.length) console.warn(`⚠️  Missing settings in .env: ${missing.join(', ')}`);

  const supabase = createSupabaseService(config);
  const models = createModelService();

  return createApp({
    config,
    verifyUser: supabase.verifyUser,
    countToday: supabase.countToday,
    logUsage: supabase.logUsage,
    saveAnalysis: supabase.saveAnalysis,
    listAnalyses: supabase.listAnalyses,
    deleteAnalysis: supabase.deleteAnalysis,
    clearAnalyses: supabase.clearAnalyses,
    isFreeModel: models.isFreeModel,
    embedder: createEmbedder({ apiKey: config.openRouterKey, model: config.embeddingModel, appUrl: config.appUrl }),
    rag: {
      listDocuments: supabase.listDocuments,
      countDocuments: supabase.countDocuments,
      insertDocument: supabase.insertDocument,
      insertChunks: supabase.insertChunks,
      deleteDocument: supabase.deleteDocument,
      matchChunks: supabase.matchChunks,
    },
    fetchImpl: fetch,
  });
}
