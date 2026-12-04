export const config = { runtime: 'edge' };

/**
 * Scan token for security risks
 * 
 * Parameters:
 * // address: string (required) - Token contract address
 * // chain: string - Chain ID (default: 1 for Ethereum)
 */
export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // No data source is wired up for scanToken yet. Answer 501 instead of a successful empty
  // result so callers (and the models behind them) never read "no data" as "all clear".
  return new Response(
    JSON.stringify({
      success: false,
      error: 'Not implemented',
      message: 'scanToken has no data source behind it yet, so it cannot return results.',
    }),
    { headers: { 'Content-Type': 'application/json' }, status: 501 },
  );
}
