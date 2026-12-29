import { timingSafeEqual } from 'crypto';
import { createServer, IncomingMessage, ServerResponse } from 'http';
import { crontabEnv, isJob, parseCrontab, type CrontabJob } from './crontab';
import type { CrontabStore } from './crontab-store';
import type { History } from './history';
import type { JobId, JobOutput } from './job-log';
import type { SchedulerStatus } from './scheduler';
import type { Asset } from './static-assets';

export interface ApiOptions {
  user: string;
  password: string;
  store: CrontabStore;
  status: () => SchedulerStatus;
  /** Starts a job now; false when it is already running. */
  run: (job: CrontabJob, env: Record<string, string>) => boolean;
  output: () => JobOutput[];
  /** Keeps the output of a job that was edited. */
  move: (from: JobId, to: JobId) => void;
  history: Pick<History, 'list' | 'read'>;
  /** The built UI, keyed by request path. */
  assets?: Map<string, Asset>;
}

interface Reply {
  status: number;
  body: object;
  headers?: Record<string, string>;
}

const MAX_BODY_BYTES = 1_000_000;
const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};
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

class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** The JSON body of a write, after checking that it may be accepted. */
const readWrite = async (
  request: IncomingMessage
): Promise<Record<string, unknown>> => {
  if (isCrossSite(request)) throw new Refusal(403, 'Cross-site request');
  if (!request.headers['content-type']?.startsWith('application/json'))
    throw new Refusal(415, 'Expected application/json');

  const body = await readBody(request);
  if (body === undefined) throw new Refusal(413, 'Body too large');
  try {
    return JSON.parse(body) ?? {};
  } catch {
    throw new Refusal(400, 'Invalid JSON');
  }
};

const isJobId = (value: unknown): value is JobId =>
  typeof value === 'object' &&
  value !== null &&
  'schedule' in value &&
  typeof value.schedule === 'string' &&
  'command' in value &&
  typeof value.command === 'string';

/**
 * Moves output only when the saved file really replaced one job with the other;
 * an identical job still under the old name keeps it.
 */
const moveOutput = (
  content: string,
  moved: unknown,
  move: ApiOptions['move']
) => {
  const { from, to } = Object(moved);
  if (!isJobId(from) || !isJobId(to)) return;

  const jobs = parseCrontab(content).entries.filter(isJob);
  const has = ({ schedule, command }: JobId) =>
    jobs.some((job) => job.schedule === schedule && job.command === command);
  if (!has(from) && has(to)) move(from, to);
};

const save = async (
  request: IncomingMessage,
  { store, move }: ApiOptions
): Promise<Reply> => {
  const { content, version, moved } = await readWrite(request);
  if (typeof content !== 'string' || typeof version !== 'string')
    throw new Refusal(400, 'Expected content and version strings');

  const result = await store.save(content, version);
  if (result.status === 'saved') moveOutput(content, moved, move);
  return { status: SAVE_STATUS[result.status], body: result };
};

/** Only jobs that are in the file can be run, picked by their position. */
const runNow = async (
  request: IncomingMessage,
  { store, run }: ApiOptions
): Promise<Reply> => {
  const { job, version } = await readWrite(request);
  if (typeof job !== 'number' || typeof version !== 'string')
    throw new Refusal(400, 'Expected a job number and a version string');

  const current = await store.read();
  if (current.version !== version)
    throw new Refusal(409, 'The crontab has changed');
  const { entries } = parseCrontab(current.content);
  const target = entries.filter(isJob)[job];
  if (!target) throw new Refusal(404, 'No such job');
  if (!run(target, crontabEnv(entries)))
    throw new Refusal(409, 'The job is already running');

  return { status: 202, body: {} };
};

const route = async (
  request: IncomingMessage,
  options: ApiOptions
): Promise<Reply> => {
  const { user, password, store, status, output, history, assets } = options;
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
  if (endpoint === 'PUT /api/crontab') return save(request, options);
  if (endpoint === 'POST /api/run') return runNow(request, options);
  if (endpoint === 'GET /api/output') return { status: 200, body: output() };
  if (endpoint === 'GET /api/scheduler') {
    // Schedules run in the container's time zone, not the browser's.
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    return { status: 200, body: { ...status(), timeZone } };
  }
  if (endpoint === 'GET /api/history')
    return { status: 200, body: await history.list() };
  if (endpoint.startsWith('GET /api/history/')) {
    const content = await history.read(endpoint.split('/').pop() ?? '');
    return content === undefined
      ? failure(404, 'No such version')
      : { status: 200, body: { content } };
  }
  const asset = assets?.get((request.url ?? '').split('?')[0] ?? '');
  if (request.method !== 'GET' || !asset) return failure(404, 'Not found');
  return {
    status: 200,
    body: asset.content,
    headers: { 'Content-Type': asset.type },
  };
};

const send = (response: ServerResponse, { status, body, headers }: Reply) => {
  response.writeHead(status, {
    'Content-Type': 'application/json',
    ...SECURITY_HEADERS,
    ...headers,
  });
  response.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

export const createApiServer = (options: ApiOptions) =>
  createServer((request, response) => {
    route(request, options)
      .catch((error: unknown) => {
        if (error instanceof Refusal)
          return failure(error.status, error.message);
        console.error(error);
        return failure(500, 'Internal error');
      })
      .then((reply) => send(response, reply));
  });
