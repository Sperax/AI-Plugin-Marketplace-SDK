export const config = { runtime: 'edge' };

/**
 * Get list of active grant programs
 * 
 * Parameters:
 * // category: string - Filter by category (defi, infrastructure, tooling)
 */
export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  return new Response(
    '## Not implemented\n\n`getActiveGrants` has no data source behind it yet, so it cannot return results.',
    { headers: { 'Content-Type': 'text/plain' }, status: 501 },
  );
}
