import {env} from 'cloudflare:workers';
import {handleCinemaRequest} from '../../../lib/cinema-http';

export const dynamic='force-dynamic';
export const GET=(request:Request)=>handleCinemaRequest(request,env);
export const HEAD=GET;
export const POST=GET;
export const PUT=GET;
export const DELETE=GET;
export const OPTIONS=GET;
