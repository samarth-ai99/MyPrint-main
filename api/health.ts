import type { IncomingMessage, ServerResponse } from 'node:http';
import { getHealth } from '../src/server/razorpay.ts';
import { sendJson, sendMethodNotAllowed } from '../src/server/http.ts';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET') {
    sendMethodNotAllowed(res, ['GET']);
    return;
  }
  sendJson(res, 200, getHealth());
}
