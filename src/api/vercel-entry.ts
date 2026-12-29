import type http from 'node:http';
import { handleApiRequest, type ApiRequest } from './router.ts';

export default async function handler(req: ApiRequest, res: http.ServerResponse): Promise<void> {
  await handleApiRequest(req, res);
}
