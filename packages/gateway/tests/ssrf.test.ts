import { UnsafeUrlError, assertPublicHttpUrl, guardedFetch } from '@sperax/chat-plugins-gateway';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('assertPublicHttpUrl', () => {
  it.each([
    'https://api.example.com/x',
    'http://8.8.8.8/dns',
    'https://[2606:4700:4700::1111]/',
    'http://172.32.0.1/',
    'http://100.63.255.255/',
  ])('accepts %s', (url) => {
    expect(assertPublicHttpUrl(url).href).toBe(new URL(url).href);
  });

  it.each([
    'http://localhost/',
    'http://LOCALHOST./',
    'http://app.localhost/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://printer.local/',
    'http://127.0.0.1/',
    'http://127.1/',
    'http://2130706433/',
    'http://0x7f.0.0.1/',
    'http://0177.0.0.1/',
    'http://0.0.0.0/',
    'http://10.1.2.3/',
    'http://172.16.0.1/',
    'http://172.31.255.255/',
    'http://192.168.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://100.64.0.1/',
    'http://224.0.0.1/',
    'http://[::1]/',
    'http://[::]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:a9fe:a9fe]/',
    'http://[fe80::1]/',
    'http://[fd00::1]/',
    'http://[64:ff9b::7f00:1]/',
    'http://[2002:7f00:1::]/',
    'file:///etc/passwd',
    'ftp://example.com/',
    'gopher://example.com/',
    'https://user:pw@example.com/',
    'not a url',
    '',
  ])('rejects %s', (url) => {
    expect(() => assertPublicHttpUrl(url)).toThrow(UnsafeUrlError);
  });

  it('lets an operator opt in to private networks but still requires http(s)', () => {
    expect(() => assertPublicHttpUrl('http://localhost:3000/', { allowPrivateNetworks: true })).not.toThrow();
    expect(() => assertPublicHttpUrl('file:///etc/passwd', { allowPrivateNetworks: true })).toThrow(
      UnsafeUrlError,
    );
  });
});

describe('guardedFetch', () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);

  afterEach(() => fetchMock.mockReset());

  it('follows a public redirect and downgrades POST to GET on 302', async () => {
    fetchMock
      .mockResolvedValueOnce({ headers: new Headers({ location: '/next' }), status: 302 })
      .mockResolvedValueOnce({ headers: new Headers(), status: 200 });

    const res = await guardedFetch('https://a.example.com/start', { body: 'x', method: 'POST' });

    expect(res.status).toBe(200);
    expect(fetchMock.mock.calls[1][0]).toBe('https://a.example.com/next');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'GET', redirect: 'manual' });
    expect(fetchMock.mock.calls[1][1].body).toBeUndefined();
  });

  it('keeps the method and body on 307', async () => {
    fetchMock
      .mockResolvedValueOnce({ headers: new Headers({ location: 'https://b.example.com/' }), status: 307 })
      .mockResolvedValueOnce({ headers: new Headers(), status: 200 });

    await guardedFetch('https://a.example.com/', { body: 'x', method: 'POST' });

    expect(fetchMock.mock.calls[1][1]).toMatchObject({ body: 'x', method: 'POST' });
  });

  it('stops at a redirect to a metadata address', async () => {
    fetchMock.mockResolvedValueOnce({
      headers: new Headers({ location: 'http://169.254.169.254/' }),
      status: 301,
    });

    await expect(guardedFetch('https://a.example.com/')).rejects.toThrow(UnsafeUrlError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up on redirect loops', async () => {
    fetchMock.mockResolvedValue({ headers: new Headers({ location: '/again' }), status: 302 });

    await expect(guardedFetch('https://a.example.com/')).rejects.toThrow(/too many redirects/);
  });
});
