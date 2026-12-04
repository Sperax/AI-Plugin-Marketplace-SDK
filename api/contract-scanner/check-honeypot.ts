export const config = { runtime: 'edge' };

/**
 * Check if token is honeypot
 * 
 * Parameters:
 * // address: string (required) - Token contract address
 * // chain: string - Chain ID
 */
export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // No data source is wired up for checkHoneypot yet. Answer 501 instead of a successful empty
  // result so callers (and the models behind them) never read "no data" as "all clear".
  return new Response(
    JSON.stringify({
      success: false,
      error: 'Not implemented',
      message: 'checkHoneypot has no data source behind it yet, so it cannot return results.',
    }),
    { headers: { 'Content-Type': 'application/json' }, status: 501 },
  );
}
