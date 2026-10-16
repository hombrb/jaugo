import { createHash, createHmac } from 'node:crypto';
import type { BlobStore } from './blob-store';

/**
 * Accès à Cloudflare R2 via son API compatible S3 (signature AWS SigV4), sans SDK.
 * Utilisé par l'ingestion qui tourne dans GitHub Actions.
 */
export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  fetch?: typeof fetch;
  /** Nouvelles tentatives après une erreur réseau, un 5xx ou un 429 (défaut 3). */
  retries?: number;
  /** Délai avant la première nouvelle tentative, doublé à chaque essai (défaut 500 ms). */
  retryDelayMs?: number;
}

const isRetryable = (status: number) => status >= 500 || status === 429;

const sha256hex = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
const hmac = (key: string | Buffer, data: string) => createHmac('sha256', key).update(data).digest();

const encodeSegment = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export interface SignInput {
  method: string;
  url: URL;
  headers: Record<string, string>;
  payloadHash: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  service: string;
  date: Date;
}

/** Renvoie les en-têtes à ajouter (x-amz-date, x-amz-content-sha256, authorization). */
export function signV4(input: SignInput): Record<string, string> {
  const amzDate = input.date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8);
  const headers: Record<string, string> = {
    ...Object.fromEntries(Object.entries(input.headers).map(([k, v]) => [k.toLowerCase(), v.trim()])),
    host: input.url.host,
    'x-amz-content-sha256': input.payloadHash,
    'x-amz-date': amzDate,
  };
  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join('');
  const signedHeaders = names.join(';');
  const canonicalUri = input.url.pathname.split('/').map((s) => encodeSegment(decodeURIComponent(s))).join('/');
  const canonicalQuery = [...input.url.searchParams]
    .map(([k, v]) => [encodeSegment(k), encodeSegment(v)])
    .sort(([a], [b]) => (a! < b! ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  const canonicalRequest = [input.method, canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, input.payloadHash].join('\n');
  const scope = `${day}/${input.region}/${input.service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonicalRequest)].join('\n');
  const key = hmac(hmac(hmac(hmac(`AWS4${input.secretAccessKey}`, day), input.region), input.service), 'aws4_request');
  const signature = createHmac('sha256', key).update(stringToSign).digest('hex');
  return {
    'x-amz-date': amzDate,
    'x-amz-content-sha256': input.payloadHash,
    authorization: `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export function r2Store(config: R2Config): BlobStore {
  const doFetch = config.fetch ?? fetch;
  const base = `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}/`;

  const retries = config.retries ?? 3;
  const retryDelayMs = config.retryDelayMs ?? 500;

  async function attempt(method: 'GET' | 'PUT', key: string, body?: string) {
    const url = new URL(base + key.split('/').map(encodeSegment).join('/'));
    const headers: Record<string, string> = body === undefined ? {} : { 'content-type': 'application/json; charset=utf-8' };
    const signed = signV4({
      method,
      url,
      headers,
      payloadHash: sha256hex(body ?? ''),
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      region: 'auto',
      service: 's3',
      date: new Date(),
    });
    return doFetch(url, { method, headers: { ...headers, ...signed }, body });
  }

  /** R2 renvoie parfois un 502 passager : on réessaie (en re-signant) plutôt que d'abandonner tout le run. */
  async function request(method: 'GET' | 'PUT', key: string, body?: string): Promise<Response> {
    for (let i = 0; ; i++) {
      let res: Response | undefined;
      try {
        res = await attempt(method, key, body);
      } catch (e) {
        if (i >= retries) throw e;
      }
      if (res && (!isRetryable(res.status) || i >= retries)) return res;
      await res?.body?.cancel();
      await new Promise((r) => setTimeout(r, retryDelayMs * 2 ** i));
    }
  }

  return {
    async get(key) {
      const res = await request('GET', key);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`R2 GET ${key}: HTTP ${res.status}`);
      return res.text();
    },
    async put(key, body) {
      const res = await request('PUT', key, body);
      if (!res.ok) throw new Error(`R2 PUT ${key}: HTTP ${res.status} ${await res.text()}`);
    },
  };
}

export function r2ConfigFromEnv(env: NodeJS.ProcessEnv = process.env): R2Config {
  const missing = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Variables manquantes : ${missing.join(', ')}`);
  return {
    accountId: env.R2_ACCOUNT_ID!,
    accessKeyId: env.R2_ACCESS_KEY_ID!,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
    bucket: env.R2_BUCKET!,
  };
}
