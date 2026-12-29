// Vercel function: GET /api/catalog
// The venues, their services, staff and opening hours, as stored in Postgres. The app also uses it
// to tell whether the booking server is up (503 means it keeps working on the device).
import { listCatalogue } from '../server/catalog';
import { db } from '../server/db';
import { handle, preflight, reply } from '../server/http';

export const OPTIONS = preflight;

export function GET() {
  return handle(async () => reply({ ok: true, businesses: await listCatalogue(await db()) }));
}
