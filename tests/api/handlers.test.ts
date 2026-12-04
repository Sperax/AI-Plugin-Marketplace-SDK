import { afterEach, describe, expect, it, mock } from 'bun:test';

import coingeckoPrice from '../../api/coingecko/price';
import dexscreenerPair from '../../api/dexscreener/pair';
import checkAddress from '../../api/sanctions-check/check-address';
import checkUrl from '../../api/phishing-detector/check-url';
import estimateGas from '../../api/gas-estimator/estimate-gas';

const post = (body: unknown) =>
  new Request('https://example.com/api', { body: JSON.stringify(body), method: 'POST' });

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('upstream url construction', () => {
  it('dexscreener/pair encodes path segments so they cannot escape the pairs endpoint', async () => {
    const fetchMock = mock(async () => Response.json({ pairs: [{ chainId: 'x' }] }));
    globalThis.fetch = fetchMock as any;

    await dexscreenerPair(post({ chainId: 'ethereum', pairAddress: '../../search?q=evil#' }));

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toBe(
      'https://api.dexscreener.com/latest/dex/pairs/ethereum/..%2F..%2Fsearch%3Fq%3Devil%23',
    );
  });

  it('coingecko/price encodes vs_currencies so extra query parameters cannot be injected', async () => {
    const fetchMock = mock(async () => Response.json({}));
    globalThis.fetch = fetchMock as any;

    await coingeckoPrice(post({ ids: 'bitcoin', vs_currencies: 'usd&x_cg_pro_api_key=1' }));

    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.searchParams.get('vs_currencies')).toBe('usd&x_cg_pro_api_key=1');
    expect(url.searchParams.has('x_cg_pro_api_key')).toBe(false);
  });
});

describe('endpoints that have no backing data source', () => {
  it.each([
    ['sanctions-check/check-address', checkAddress],
    ['phishing-detector/check-url', checkUrl],
    ['gas-estimator/estimate-gas', estimateGas],
  ])('%s never reports a successful empty result', async (_name, handler) => {
    const res = await handler(post({ address: '0x0', url: 'https://example.com' }));
    const body = await res.json();

    expect(res.status).toBe(501);
    expect(body.success).toBe(false);
    expect(body.data).toBeUndefined();
  });
});
