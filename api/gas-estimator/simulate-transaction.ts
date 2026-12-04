export const config = { runtime: 'edge' };

/**
 * Full transaction simulation
 * 
 * Parameters:
 * // to: string (required) - Target address
 * // from: string (required) - Sender address
 * // data: string - Calldata
 */
export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // No data source is wired up for simulateTransaction yet. Answer 501 instead of a successful empty
  // result so callers (and the models behind them) never read "no data" as "all clear".
  return new Response(
    JSON.stringify({
      success: false,
      error: 'Not implemented',
      message: 'simulateTransaction has no data source behind it yet, so it cannot return results.',
    }),
    { headers: { 'Content-Type': 'application/json' }, status: 501 },
  );
}
