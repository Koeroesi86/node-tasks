import { timingSafeEqual } from 'crypto';
import { createServer, IncomingMessage, ServerResponse } from 'http';
import type { CrontabStore } from './crontab-store';
import type { SchedulerStatus } from './scheduler';

export interface ApiOptions {
  user: string;
  password: string;
  store: CrontabStore;
  status: () => SchedulerStatus;
}

interface Reply {
  status: number;
  body: object;
  headers?: Record<string, string>;
}

const MAX_BODY_BYTES = 1_000_000;
const SAVE_STATUS = { saved: 200, conflict: 409, invalid: 422 };

const failure = (status: number, error: string): Reply => ({
  status,
  body: { error },
});

/** Constant time, apart from revealing the length of the expected value. */
const isAuthorised = (request: IncomingMessage, expected: string) => {
  const given = Buffer.from(request.headers.authorization ?? '');
  const wanted = Buffer.from(
    `Basic ${Buffer.from(expected).toString('base64')}`
  );
  return given.length === wanted.length && timingSafeEqual(given, wanted);
};

/**
 * Browsers attach basic auth to requests from other sites, so writes must prove
 * where they come from. Clients that are not browsers send neither header.
 */
const isCrossSite = ({ headers }: IncomingMessage) => {
  const site = headers['sec-fetch-site'];
  if (site) return site !== 'same-origin' && site !== 'none';
  if (!headers.origin) return false;
  return headers.origin.replace(/^https?:\/\//, '') !== headers.host;
};

/** Resolves with undefined when the body is too large. */
const readBody = (request: IncomingMessage) =>
  new Promise<string | undefined>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      // The rest is drained, not kept, so the reply can still be delivered.
      if (size <= MAX_BODY_BYTES) chunks.push(chunk);
    });
    request.on('end', () =>
      resolve(
        size > MAX_BODY_BYTES ? undefined : Buffer.concat(chunks).toString()
      )
    );
    request.on('error', reject);
  });

const parseSave = (body: string) => {
  try {
    const { content, version } = JSON.parse(body) ?? {};
    return typeof content === 'string' && typeof version === 'string'
      ? { content, version }
      : undefined;
  } catch {
    return undefined;
  }
};

const save = async (
  request: IncomingMessage,
  store: CrontabStore
): Promise<Reply> => {
  if (isCrossSite(request)) return failure(403, 'Cross-site request');
  if (!request.headers['content-type']?.startsWith('application/json'))
    return failure(415, 'Expected application/json');

  const body = await readBody(request);
  if (body === undefined) return failure(413, 'Body too large');
  const change = parseSave(body);
  if (!change) return failure(400, 'Expected content and version strings');

  const result = await store.save(change.content, change.version);
  return { status: SAVE_STATUS[result.status], body: result };
};

const route = async (
  request: IncomingMessage,
  { user, password, store, status }: ApiOptions
): Promise<Reply> => {
  const endpoint = `${request.method} ${request.url}`;
  // Open for container health checks; it reveals nothing but up or down.
  if (endpoint === 'GET /api/health') {
    const { running } = status();
    return { status: running ? 200 : 503, body: { running } };
  }
  if (!isAuthorised(request, `${user}:${password}`))
    return {
      ...failure(401, 'Unauthorised'),
      headers: { 'WWW-Authenticate': 'Basic realm="node-tasks"' },
    };
  if (endpoint === 'GET /api/crontab')
    return { status: 200, body: await store.read() };
  if (endpoint === 'PUT /api/crontab') return save(request, store);
  if (endpoint === 'GET /api/scheduler') return { status: 200, body: status() };
  return failure(404, 'Not found');
};

const send = (response: ServerResponse, { status, body, headers }: Reply) => {
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(JSON.stringify(body));
};

export const createApiServer = (options: ApiOptions) =>
  createServer((request, response) => {
    route(request, options)
      .catch((error: unknown) => {
        console.error(error);
        return failure(500, 'Internal error');
      })
      .then((reply) => send(response, reply));
  });
