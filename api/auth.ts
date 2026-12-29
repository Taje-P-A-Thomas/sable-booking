// Vercel function: /api/auth
// GET: the signed-in account (or null). POST { action }: 'signup' | 'signin' | 'demo' | 'signout'.
// The session token comes back once, in the answer, and is sent as "Authorization: Bearer <token>".
import { currentUser, demoSignIn, signIn, signOut, signUp } from '../server/auth';
import { db, tx } from '../server/db';
import { resetDemoIfStale } from '../server/demo';
import { handle, HttpError, preflight, readBody, reply } from '../server/http';

export const OPTIONS = preflight;

export function GET(request: Request) {
  return handle(async () => reply({ ok: true, user: await currentUser(await db(), request) }));
}

export function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);
    const pool = await db();
    switch (body.action) {
      case 'signup':
        return reply({ ok: true, ...(await signUp(pool, request, body)) }, 201);
      case 'signin':
        return reply({ ok: true, ...(await signIn(pool, request, body)) });
      case 'demo': {
        const out = await demoSignIn(pool, request, body.as === 'owner' ? 'owner' : 'customer');
        await tx((c) => resetDemoIfStale(c, out.user));
        return reply({ ok: true, ...out });
      }
      case 'signout':
        await signOut(pool, request);
        return reply({ ok: true });
      default:
        throw new HttpError(400, 'invalid', 'Unknown account action.');
    }
  });
}
