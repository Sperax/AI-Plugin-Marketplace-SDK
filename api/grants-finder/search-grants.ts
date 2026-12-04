export const config = { runtime: 'edge' };

/**
 * Search grants by keyword
 * 
 * Parameters:
 * // query: string (required) - Search term
 */
export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  return new Response(
    '## Not implemented\n\n`searchGrants` has no data source behind it yet, so it cannot return results.',
    { headers: { 'Content-Type': 'text/plain' }, status: 501 },
  );
}
