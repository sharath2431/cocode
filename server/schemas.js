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
