// Docs Q&A = RAG (Retrieval-Augmented Generation).
//
//   UPLOAD:  text -> split into chunks -> embeddings (vectors) -> stored in PostgreSQL (pgvector)
//   ASK:     question -> embedding -> find the most similar chunks (vector search)
//            -> give ONLY those chunks to the AI -> streamed answer with citations [S1], [S2] ...
//
//   GET    /api/rag/documents        list my documents
//   POST   /api/rag/documents        upload one document  { name, content }
//   DELETE /api/rag/documents/:id    delete one document (its chunks are deleted too)
//   POST   /api/rag/ask              ask a question       { question, model, documentIds? }
import express from 'express';
import { AppError } from '../errors.js';
import { requireUser } from '../middleware/auth.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { ragAskSchema, ragDocumentIdSchema, ragUploadSchema } from '../schemas.js';
import { chunkText } from '../rag/chunker.js';
import { buildRagMessages, NOT_FOUND_ANSWER } from '../rag/prompt.js';
import { startCompletion } from '../services/openrouter.js';
import { guardAiRequest } from '../services/aiGuard.js';
import { abortOnClose, pipeStream, sendEvent, startStream } from '../services/streaming.js';

export const MAX_CHUNKS_PER_DOCUMENT = 300;
export const TOP_K = 6; // how many chunks we give to the AI

export function ragRouter(deps) {
  const { config, verifyUser, embedder, rag, fetchImpl } = deps;
  const router = express.Router();
  router.use(requireUser(verifyUser));

  router.get('/documents', async (req, res) => {
    res.json({ documents: await rag.listDocuments(req.token) });
  });

  router.post('/documents', validateBody(ragUploadSchema), async (req, res) => {
    const { name, content } = req.valid.body;
    const { token, user } = req;

    if ((await rag.countDocuments(token)) >= config.maxDocumentsPerUser) {
      throw new AppError(409, 'TOO_MANY_DOCUMENTS', `You can keep at most ${config.maxDocumentsPerUser} documents. Delete one first.`);
    }

    // 1. Split into chunks
    const chunks = chunkText(content);
    if (chunks.length > MAX_CHUNKS_PER_DOCUMENT) {
      throw new AppError(400, 'DOCUMENT_TOO_LONG', `This file is too long (${chunks.length} chunks, max ${MAX_CHUNKS_PER_DOCUMENT}).`);
    }

    // 2. Embeddings (counts as one AI call for the daily limit)
    await guardAiRequest(deps, { token, userId: user.id, models: [] });
    const vectors = await embedder.embed(chunks.map((c) => `${name}\n${c.content}`)); // file name adds context

    // 3. Store the document, then its chunks with their vectors.
    const document = await rag.insertDocument(token, {
      user_id: user.id,
      name,
      char_count: content.length,
      chunk_count: chunks.length,
      embedding_model: embedder.model,
    });
    try {
      await rag.insertChunks(
        token,
        chunks.map((c, i) => ({
          document_id: document.id,
          user_id: user.id,
          chunk_index: c.index,
          start_line: c.startLine,
          end_line: c.endLine,
          content: c.content,
          embedding: vectors[i],
          embedding_model: embedder.model,
        }))
      );
    } catch (err) {
      await rag.deleteDocument(token, document.id).catch(() => {}); // don't leave a half-saved document
      throw err;
    }
    res.status(201).json({ document });
  });

  router.delete('/documents/:id', validateParams(ragDocumentIdSchema), async (req, res) => {
    const deleted = await rag.deleteDocument(req.token, req.valid.params.id);
    if (!deleted) throw new AppError(404, 'NOT_FOUND', 'This document was not found.');
    res.status(204).end();
  });

  router.post('/ask', validateBody(ragAskSchema), async (req, res) => {
    const { question, model, documentIds } = req.valid.body;
    const { token, user } = req;

    const used = await guardAiRequest(deps, { token, userId: user.id, models: [model] });

    // RETRIEVAL: embed the question, then find the most similar chunks (cosine similarity).
    const [queryVector] = await embedder.embed([question]);
    const matches = await rag.matchChunks(token, {
      embedding: queryVector,
      model: embedder.model,
      count: TOP_K,
      documentIds: documentIds?.length ? documentIds : null,
    });

    const sources = matches.map((m, i) => ({
      label: `S${i + 1}`,
      chunkId: m.id,
      documentId: m.document_id,
      documentName: m.document_name,
      startLine: m.start_line,
      endLine: m.end_line,
      similarity: Math.round(m.similarity * 1000) / 1000,
      content: m.content,
    }));

    const headers = { 'X-Usage-Remaining': String(Math.max(0, config.dailyLimit - used - 1)) };

    // Nothing to search in: answer directly, without calling the AI.
    if (sources.length === 0) {
      startStream(res, headers);
      sendEvent(res, 'sources', []);
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: NOT_FOUND_ANSWER } }] })}\n\n`);
      res.write('data: [DONE]\n\n');
      return res.end();
    }

    // GENERATION: the AI answers using only these sources, streamed to the browser.
    const controller = abortOnClose(res);
    const upstream = await startCompletion({
      fetchImpl,
      apiKey: config.openRouterKey,
      appUrl: config.appUrl,
      model,
      signal: controller.signal,
      messages: buildRagMessages(question, sources),
    });
    startStream(res, headers);
    sendEvent(res, 'sources', sources); // first: which chunks were used
    await pipeStream(res, upstream); // then: the answer
  });

  return router;
}
