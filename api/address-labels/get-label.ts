export const config = { runtime: 'edge' };

/**
 * Get label and entity info for address
 * 
 * Parameters:
 * // address: string (required) - Blockchain address
 */
export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // No data source is wired up for getLabel yet. Answer 501 instead of a successful empty
  // result so callers (and the models behind them) never read "no data" as "all clear".
  return new Response(
    JSON.stringify({
      success: false,
      error: 'Not implemented',
      message: 'getLabel has no data source behind it yet, so it cannot return results.',
    }),
    { headers: { 'Content-Type': 'application/json' }, status: 501 },
  );
}
