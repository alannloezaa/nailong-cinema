import {cinema,pagesOrigins} from './cinema';

export async function handleCinemaRequest(request: Request, env: {DB?: D1Database; BUCKET?: R2Bucket}) {
  const cors = new Headers({Vary: 'Origin'});
  const origin = request.headers.get('Origin');
  if (origin && pagesOrigins.has(origin)) {
    cors.set('Access-Control-Allow-Origin', origin);
    cors.set('Access-Control-Expose-Headers', 'Content-Range, Content-Length, X-Media-Key, ETag');
  }
  if (request.method === 'OPTIONS') {
    cors.set('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, DELETE, OPTIONS');
    cors.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Range');
    cors.set('Access-Control-Max-Age', '86400');
    return new Response(null, {status: 204, headers: cors});
  }
  const response = await cinema(request, env);
  cors.forEach((value, key) => response.headers.set(key, value));
  return response;
}
