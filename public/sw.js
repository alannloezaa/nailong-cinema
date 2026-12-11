// The movie is read from device storage. No network request is made for saved video bytes.
const DB='nailong-cinema-offline';
let database;
function open(){return database??=new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{r.result.createObjectStore('files',{keyPath:'key'});r.result.createObjectStore('chunks',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function get(store,key){const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
async function localVideo(request){
 const key=new URL(request.url).searchParams.get('key'),file=key&&await get('files',key);
 if(!file?.complete)return new Response('Guarda la película en este dispositivo primero.',{status:404});
 let start=0,end=file.size-1,status=200;const range=request.headers.get('Range');
 if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416,headers:{'Content-Range':`bytes */${file.size}`}});if(!m[1])start=Math.max(0,file.size-Number(m[2]));else{start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}if(start>end||start>=file.size)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${file.size}`}});status=206;}
 const headers={'Content-Type':file.type,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes','Cache-Control':'no-store'};if(status===206)headers['Content-Range']=`bytes ${start}-${end}/${file.size}`;
 if(request.method==='HEAD')return new Response(null,{status,headers});let cursor=start;
 const stream=new ReadableStream({async pull(controller){try{if(cursor>end){controller.close();return;}const part=Math.floor(cursor/file.partSize),record=await get('chunks',`${key}:${part}`);if(!record?.blob)throw new Error('Falta una parte guardada.');const from=cursor-part*file.partSize,length=Math.min(record.blob.size-from,end-cursor+1);controller.enqueue(new Uint8Array(await record.blob.slice(from,from+length).arrayBuffer()));cursor+=length;}catch(e){controller.error(e);}}});
 return new Response(stream,{status,headers});
}
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(u.origin===self.location.origin&&u.pathname.endsWith('/offline-media'))event.respondWith(localVideo(event.request));});
