import { notFound, unprocessable } from '../lib/AppError.js';

/** @typedef {import('zod').ZodType} Schema */

/** @param {import('zod').core.$ZodIssue[]} issues */
const toDetails = (issues) =>
  issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));

/**
 * Validates and replaces req.body / req.query / req.params with the parsed
 * (coerced, trimmed) values of the shared zod schemas (CLAUDE.md 8).
 *
 * - Invalid params (e.g. a malformed UUID) → 404: that resource cannot exist.
 * - Invalid body or query → 422 VALIDATION_ERROR with `details: [{ path, message }]`.
 *
 * @param {{ body?: Schema, query?: Schema, params?: Schema }} schemas
 * @returns {import('express').RequestHandler}
 */
export function validate({ body, query, params }) {
  return (req, _res, next) => {
    if (params) {
      const result = params.safeParse(req.params);
      if (!result.success) throw notFound();
      req.params = result.data;
    }

    const issues = [];
    const parsed = {};
    for (const [key, schema] of Object.entries({ query, body })) {
      if (!schema) continue;
      const result = schema.safeParse(req[key] ?? {});
      if (result.success) parsed[key] = result.data;
      else issues.push(...result.error.issues);
    }
    if (issues.length > 0) {
      throw unprocessable('Please check the highlighted fields.', toDetails(issues));
    }

    if (parsed.body !== undefined) req.body = parsed.body;
    if (parsed.query !== undefined) {
      // Express 5 exposes req.query as a getter; redefine it to hold the parsed value.
      Object.defineProperty(req, 'query', {
        value: parsed.query,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }
    next();
  };
}
