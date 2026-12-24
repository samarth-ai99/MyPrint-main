import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPdfDownloadResponse } from '../../src/server/pdfDownload.ts';
import { HttpError, readJsonBody, sendJson, sendMethodNotAllowed } from '../../src/server/http.ts';

function getBearerToken(req: IncomingMessage): string | null {
  const raw = req.headers.authorization;
  if (typeof raw !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match?.[1]?.trim() || null;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendMethodNotAllowed(res, ['POST']);
    return;
  }

  try {
    const body = await readJsonBody(req, 16 * 1024);
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const result = await createPdfDownloadResponse({
      orderId,
      idToken: getBearerToken(req),
    });
    sendJson(res, result.status, result.body);
  } catch (err) {
    if (err instanceof HttpError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    console.error(
      'PDF download handler error:',
      err instanceof Error ? err.name : 'Unknown error'
    );
    sendJson(res, 500, { error: 'Could not prepare the PDF download. Please try again.' });
  }
}
