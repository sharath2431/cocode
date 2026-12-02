// Input validation rules, written with the Zod library.
// A schema describes what a valid request body looks like. If the browser sends
// anything else, the request is rejected with a 400 error BEFORE any work is done.
// Rule: never trust data that comes from the browser.
import { z } from 'zod';
import { ANALYSIS_TYPES, LEVELS } from '../src/services/prompts.js';

export const MAX_CODE_LENGTH = 20_000;

export const analyzeSchema = z.object({
  type: z.enum(Object.keys(ANALYSIS_TYPES), { message: 'Unknown analysis type.' }),
  code: z
    .string({ message: 'Code must be text.' })
    .max(MAX_CODE_LENGTH, `Code is too long (max ${MAX_CODE_LENGTH} characters).`)
    .refine((code) => code.trim().length > 0, 'Please paste some code first.'),
  language: z.string({ message: 'Missing language.' }).min(1, 'Missing language.').max(30),
  model: z.string({ message: 'Missing model.' }).min(1, 'Missing model.').max(200),
  level: z.enum(Object.keys(LEVELS), { message: 'Unknown level.' }).default('beginner'),
});

// GET /api/history?limit=20&cursor=...&q=python
export const historyQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
  q: z.string().trim().max(100).optional(),
});

// DELETE /api/history/:id  (ids are UUIDs)
export const historyIdSchema = z.object({
  id: z.uuid({ message: 'Invalid history id.' }),
});

// ---- Docs Q&A (RAG) ----
export const MAX_DOCUMENT_CHARS = 200_000;

// POST /api/rag/documents
export const ragUploadSchema = z.object({
  name: z.string({ message: 'Missing file name.' }).trim().min(1, 'Missing file name.').max(200, 'File name is too long.'),
  content: z
    .string({ message: 'File content must be text.' })
    .max(MAX_DOCUMENT_CHARS, `File is too large (max ${MAX_DOCUMENT_CHARS} characters).`)
    .refine((t) => t.trim().length > 0, 'The file is empty.'),
});

// POST /api/rag/ask
export const ragAskSchema = z.object({
  question: z.string({ message: 'Please type a question.' }).trim().min(3, 'Please type a question.').max(1000, 'Question is too long.'),
  model: z.string({ message: 'Missing model.' }).min(1, 'Missing model.').max(200),
  documentIds: z.array(z.uuid({ message: 'Invalid document id.' })).max(50).optional(),
});

// DELETE /api/rag/documents/:id
export const ragDocumentIdSchema = z.object({
  id: z.uuid({ message: 'Invalid document id.' }),
});

// ---- Agent ----
const testResultSchema = z.object({
  name: z.string().max(100),
  passed: z.boolean(),
  error: z.string().max(1000).optional(),
});

// POST /api/agent/step
export const agentStepSchema = z.object({
  language: z.enum(['python', 'javascript'], { message: 'The agent supports Python and JavaScript.' }),
  code: z
    .string({ message: 'Code must be text.' })
    .max(MAX_CODE_LENGTH, `Code is too long (max ${MAX_CODE_LENGTH} characters).`)
    .refine((c) => c.trim().length > 0, 'Please paste some code first.'),
  model: z.string({ message: 'Missing model.' }).min(1, 'Missing model.').max(200),
  previous: z
    .object({
      fixed_code: z.string().max(30_000),
      results: z.array(testResultSchema).max(20),
      loadError: z.string().max(1000).optional(),
    })
    .optional(),
});

// ---- Model comparison ----
// POST /api/compare
export const compareSchema = z.object({
  type: z.enum(Object.keys(ANALYSIS_TYPES), { message: 'Unknown analysis type.' }),
  level: z.enum(Object.keys(LEVELS), { message: 'Unknown level.' }).default('beginner'),
  code: z
    .string({ message: 'Code must be text.' })
    .max(MAX_CODE_LENGTH, `Code is too long (max ${MAX_CODE_LENGTH} characters).`)
    .refine((c) => c.trim().length > 0, 'Please paste some code first.'),
  language: z.string().min(1).max(30),
  models: z
    .array(z.string().min(1).max(200))
    .min(2, 'Choose 2 or 3 models to compare.')
    .max(3, 'Choose 2 or 3 models to compare.')
    .refine((m) => new Set(m).size === m.length, 'Choose different models.'),
  judgeModel: z.string().min(1).max(200).optional(),
});
