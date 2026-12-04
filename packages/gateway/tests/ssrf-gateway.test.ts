import { PluginErrorType, PluginRequestPayload } from '@sperax/plugin-sdk';
import { Gateway } from '@sperax/chat-plugins-gateway';
// @ts-ignore
import SwaggerClient from 'swagger-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('swagger-client', () => ({
  default: vi.fn(),
}));

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const manifestFor = (api: Record<string, any>, extra: Record<string, any> = {}) => ({
  api: [
    {
      description: '',
      name: 'test-api',
      parameters: { properties: {}, type: 'object' },
      ...api,
    },
  ],
  identifier: 'abc',
  meta: {},
  ...extra,
});

const payloadFor = (overrides: Partial<PluginRequestPayload>): PluginRequestPayload => ({
  apiName: 'test-api',
  arguments: '{}',
  identifier: 'abc',
  ...overrides,
});

const rejection = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as { errorType: unknown; success: false };
  }
  throw new Error('expected the gateway to reject the request');
};

describe('Gateway outbound request guard', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.mocked(SwaggerClient).mockReset();
  });

  it('refuses to POST to a cloud metadata address from an inline manifest', async () => {
    const gateway = new Gateway();
    const err = await rejection(
      gateway.execute(
        payloadFor({
          manifest: manifestFor({ url: 'http://169.254.169.254/latest/meta-data/' }) as any,
        }),
      ),
    );

    expect(err.errorType).toBe(PluginErrorType.BadRequest);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a loopback market index url', async () => {
    const gateway = new Gateway();
    const err = await rejection(
      gateway.execute(payloadFor({ indexUrl: 'http://localhost:8080/index.json' })),
    );

    expect(err.errorType).toBe(PluginErrorType.BadRequest);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a private manifest url listed in the market index', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({
        plugins: [
          {
            author: 'a',
            createdAt: '2024-01-01',
            homepage: 'https://example.com',
            identifier: 'abc',
            manifest: 'http://10.0.0.5/manifest.json',
            meta: { avatar: 'x', description: 'd', tags: [], title: 't' },
            schemaVersion: 1,
          },
        ],
        schemaVersion: 1,
      }),
      ok: true,
      status: 200,
    });
    const gateway = new Gateway();
    const err = await rejection(
      gateway.execute(payloadFor({ indexUrl: 'https://index.example.com/index.json' })),
    );

    expect(err.errorType).toBe(PluginErrorType.BadRequest);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses an openapi spec url on a private network', async () => {
    const gateway = new Gateway();
    const err = await rejection(
      gateway.execute(
        payloadFor({
          manifest: manifestFor({}, { openapi: 'http://192.168.1.10/openapi.json' }) as any,
        }),
      ),
    );

    expect(err.errorType).toBe(PluginErrorType.BadRequest);
    expect(SwaggerClient).not.toHaveBeenCalled();
  });

  it('does not follow a redirect to a private address', async () => {
    fetchMock.mockResolvedValueOnce({
      headers: new Headers({ location: 'http://127.0.0.1:9000/admin' }),
      ok: false,
      status: 302,
      text: async () => '',
    });
    const gateway = new Gateway();
    const err = await rejection(
      gateway.execute(
        payloadFor({ manifest: manifestFor({ url: 'https://api.example.com/run' }) as any }),
      ),
    );

    expect(err.errorType).toBe(PluginErrorType.BadRequest);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('still calls a public plugin api', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => 'ok' });
    const gateway = new Gateway();
    const res = await gateway.execute(
      payloadFor({ manifest: manifestFor({ url: 'https://api.example.com/run' }) as any }),
    );

    expect(res.data).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports malformed arguments as a bad request instead of throwing a SyntaxError', async () => {
    const gateway = new Gateway();
    const err = await rejection(
      gateway.execute(
        payloadFor({
          arguments: '{not json',
          manifest: manifestFor({ url: 'https://api.example.com/run' }) as any,
        }),
      ),
    );

    expect(err.errorType).toBe(PluginErrorType.BadRequest);
  });
});
