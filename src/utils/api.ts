/**
 * JSON POST helper for the checkout API.
 *
 * A static deploy answers unknown /api paths with an HTML 404 page (or a
 * platform error page). Parsing that as JSON throws Safari's unhelpful
 * "The string did not match the expected pattern", so the body is read as
 * text first and every failure becomes a sentence a student can act on.
 */
export async function postJson<T>(
  url: string,
  body: unknown,
  timeoutMs = 20000
): Promise<T & { error?: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new Error(
      controller.signal.aborted
        ? 'The payment server took too long to respond. Please retry.'
        : 'Could not reach the payment server. Check your connection and retry.'
    );
  } finally {
    window.clearTimeout(timer);
  }

  const raw = await res.text();
  let data: (T & { error?: string }) | null = null;
  try {
    data = raw ? (JSON.parse(raw) as T & { error?: string }) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    if (data?.error) {
      throw new Error(data.error);
    }
    if (res.status === 404 || res.status === 405) {
      throw new Error(
        'Checkout is not available on this deployment yet. Please try again in a little while.'
      );
    }
    throw new Error(`Checkout failed (server error ${res.status}). Please retry in a moment.`);
  }

  if (!data) {
    throw new Error('Checkout returned an unexpected response. Please retry.');
  }

  return data;
}
