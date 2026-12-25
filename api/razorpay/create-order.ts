import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleCreateOrder } from '../../src/server/razorpay.ts';
import { HttpError, readJsonBody, sendJson, sendMethodNotAllowed } from '../../src/server/http.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendMethodNotAllowed(res, ['POST']);
    return;
  }

  try {
    const body = await readJsonBody(req);
    const result = await handleCreateOrder(body);
    sendJson(res, result.status, result.body);
  } catch (err) {
    if (err instanceof HttpError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    console.error(
      'Create order handler error:',
      err instanceof Error ? err.name : 'Unknown error'
    );
    sendJson(res, 500, { error: 'Failed to create checkout order.' });
  }
}
