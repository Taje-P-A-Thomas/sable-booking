// Small HTTP helpers shared by the api/ functions: JSON replies with CORS for the phone apps,
// typed errors that become clear messages, and reading the request body and bearer token.
import { ServiceUnavailable } from './db';

const CORS = {
  'cache-control': 'no-store',
  // The phone apps call from outside the browser and send the session as a bearer token, never a cookie.
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
};

/** An error with a status code and a message that is safe to show in the app. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

export const preflight = () => new Response(null, { status: 204, headers: CORS });

/** Runs a handler and turns every failure into a JSON answer the app understands. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return reply({ ok: false, error: e.code, message: e.message, ...e.extra }, e.status);
    if (e instanceof ServiceUnavailable) {
      return reply({ ok: false, error: 'offline', message: 'The booking server is offline right now.' }, 503);
    }
    // Only the error's kind is logged: never bodies, passwords or tokens.
    console.error('sable api error:', (e as Error)?.name, (e as { code?: string })?.code ?? '');
    return reply({ ok: false, error: 'server', message: 'Something went wrong on the server. Try again.' }, 500);
  }
}

/** The JSON body as a plain object ({} when missing or not an object). */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text().catch(() => '');
  if (text.length > 20000) throw new HttpError(413, 'too_large', 'That request is too large.');
  if (!text) return {};
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    throw new HttpError(400, 'bad_json', 'The request could not be read.');
  }
}

/** The session token from "Authorization: Bearer <token>", or null. */
export function bearer(request: Request) {
  const h = request.headers.get('authorization') || '';
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,100})$/.exec(h.trim());
  return m ? m[1] : null;
}

/** The caller's IP address as Vercel reports it ('unknown' locally). */
export function clientIp(request: Request) {
  const fwd = request.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0] : request.headers.get('x-real-ip') || 'unknown').trim().slice(0, 64);
}

/** Reads a query parameter. */
export const param = (request: Request, name: string) => new URL(request.url).searchParams.get(name);

export const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
