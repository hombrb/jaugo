import { createJaugoClient } from '@jaugo/api';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8787';
export const api = createJaugoClient({ baseUrl: API_URL });
