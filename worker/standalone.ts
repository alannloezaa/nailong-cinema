import {handleCinemaRequest} from '../lib/cinema-http';

export default {
  fetch(request: Request, env: {DB: D1Database; BUCKET: R2Bucket}) {
    const {pathname} = new URL(request.url);
    if (pathname === '/health') return Response.json({ok: true});
    if (!pathname.startsWith('/api/')) return new Response(null, {status: 404});
    return handleCinemaRequest(request, env);
  },
};
