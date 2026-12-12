const PART=8*1024*1024, LIMIT=8_000_000_000;
const STORAGE_OPERATIONS_PER_DAY={upload:4000,download:20000};
export const pagesOrigins=new Set(['https://alannloezaa.github.io','https://alannloeza.github.io']);
const json=(data:unknown,status=200,extra:Record<string,string>={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...extra}});
const random=()=>[...crypto.getRandomValues(new Uint8Array(24))].map(x=>x.toString(16).padStart(2,'0')).join('');
const hash=async(s:string)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const byteHash=async(b:ArrayBuffer)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const fail=(message:string,status=400):never=>{throw Object.assign(new Error(message),{status});};

async function reserveStorageOperation(db:D1DatabaseSession,kind:keyof typeof STORAGE_OPERATIONS_PER_DAY){
 const day=new Date().toISOString().slice(0,10);
 const result=await db.prepare(`
  INSERT INTO storage_operations (period,count) VALUES (?,1)
  ON CONFLICT (period) DO UPDATE SET count=count+1 WHERE count<?
 `).bind(`${day}:${kind}`,STORAGE_OPERATIONS_PER_DAY[kind]).run();
 if(!result.meta.changes)fail('La sala alcanzó su límite diario de almacenamiento. Intenta mañana.',429);
}
export async function cinema(req:Request,env:{DB?:D1Database;BUCKET?:R2Bucket}){
 try{
  if(!env.DB||!env.BUCKET)return json({error:'El almacenamiento se está preparando. Intenta de nuevo en un momento.'},503);
  const db=env.DB.withSession('first-primary'),bucket=env.BUCKET,url=new URL(req.url),p=url.pathname.split('/').filter(Boolean).slice(1);
  const origin=req.headers.get('Origin');
  if(!['GET','HEAD'].includes(req.method)&&origin&&origin!==url.origin&&!pagesOrigins.has(origin))fail('Origen no permitido.',403);
  const body=async()=>await req.json() as any;
  const partsFor=async(upload:string)=>(await db.prepare('SELECT part AS partNumber,etag,digest FROM upload_parts WHERE upload=? ORDER BY part').bind(upload).all()).results as any[];
  const setCookie=(id:string,key:string)=>({'Set-Cookie':`nc_${id}=${key}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${url.protocol==='https:'?'; Secure':''}`});
  if(p[0]==='create'&&req.method==='POST'){
   const b=await body(),id=random().slice(0,16),key=random(),title=String(b.title||'Nuestra sala').trim().slice(0,60)||'Nuestra sala';
   await db.prepare('INSERT INTO rooms (id,secret,title,updated) VALUES (?,?,?,?)').bind(id,await hash(key),title,Date.now()).run();
   return json({id,key},200,setCookie(id,key));
  }
  const id=p[0];if(!id||!/^[a-f0-9]{16}$/.test(id))fail('Sala no encontrada.',404);
  const room:any=await db.prepare('SELECT * FROM rooms WHERE id=?').bind(id).first();if(!room)fail('La sala no existe.',404);
  if(p[1]==='join'&&req.method==='POST'){
   const b=await body();if(await hash(String(b.key||''))!==room.secret)fail('El enlace privado no es válido.',403);
   return json({ok:true},200,setCookie(id,String(b.key)));
  }
  const key=req.headers.get('Authorization')?.replace(/^Bearer /,'')||req.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(`nc_${id}=`))?.split('=')[1];
  if(!key||await hash(key)!==room.secret)fail('Necesitas el enlace privado para entrar.',401);
  if(p[1]==='title'&&req.method==='POST'){const b=await body(),title=String(b.title||'').trim().slice(0,60);if(!title)fail('Escribe un nombre para la sala.');await db.prepare('UPDATE rooms SET title=? WHERE id=?').bind(title,id).run();return json({ok:true,title});}
  if(!p[1]&&req.method==='GET'){
   const [msgs,pending,people]=await Promise.all([db.prepare('SELECT * FROM messages WHERE room=? ORDER BY id DESC LIMIT 60').bind(id).all(),db.prepare('SELECT id,name,size,parts FROM uploads WHERE room=?').bind(id).first(),db.prepare('SELECT id,name,saved,saving,seen FROM devices WHERE room=? AND seen>? ORDER BY seen DESC').bind(id,Date.now()-60000).all()]);
   const {secret,...safe}=room;return json({room:safe,messages:msgs.results.reverse(),pending,people:people.results,now:Date.now()});
  }
  if(p[1]==='ready'&&req.method==='POST'){
   const b=await body(),device=String(b.device||'').slice(0,80);
   if(!device)fail('Dispositivo no válido.');
   const mediaKey=room.media_key;
   const saved=mediaKey&&b.saved===mediaKey?mediaKey:null;
   const saving=!saved&&mediaKey&&b.saving===mediaKey?mediaKey:null;
   await db.prepare(`
    INSERT INTO devices (id,room,name,saved,saving,seen) VALUES (?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,saved=excluded.saved,saving=excluded.saving,seen=excluded.seen
   `).bind(`${id}:${device}`,id,String(b.name||'Acompañante').slice(0,30),saved,saving,Date.now()).run();
   return json({ok:true});
  }
  if(p[1]==='control'&&req.method==='POST'){
   const b=await body(),pos=Number(b.position),seq=Number(b.seq),controller=String(b.controller||'').slice(0,80);if(!Number.isFinite(pos)||pos<0||pos>86400)fail('Posición no válida.');if(!room.media_key)fail('Primero sube la película.');if(b.media_key!==room.media_key)fail('La película de la sala cambió.',409);if(!controller||!Number.isSafeInteger(seq)||seq<1)fail('Control no válido.');
   const cid=`${id}:${controller}`,result=await db.batch([db.prepare('INSERT OR IGNORE INTO control_sequences (id,seq) VALUES (?,0)').bind(cid),db.prepare('UPDATE rooms SET position=?,playing=?,updated=?,version=version+1 WHERE id=? AND media_key=? AND ?>COALESCE((SELECT seq FROM control_sequences WHERE id=?),0)').bind(pos,b.playing?1:0,Date.now(),id,b.media_key,seq,cid),db.prepare('UPDATE control_sequences SET seq=? WHERE id=? AND seq<?').bind(seq,cid,seq)]);return json({ok:true,applied:result[1].meta.changes===1});
  }
  if(p[1]==='chat'&&req.method==='POST'){
   const b=await body(),text=String(b.body||'').trim().slice(0,600),name=String(b.name||'Nailong').trim().slice(0,30)||'Nailong';if(!text)fail('Escribe un mensaje.');
   const created=Date.now(),kind=b.kind==='reaction'?'reaction':'text',result=await db.prepare('INSERT INTO messages (room,name,body,created,kind) VALUES (?,?,?,?,?)').bind(id,name,text,created,kind).run();return json({id:result.meta.last_row_id,name,body:text,created,kind});
  }
  if(p[1]==='upload'&&!p[2]&&req.method==='POST'){
   const b=await body(),size=Number(b.size),type=String(b.type),name=String(b.name||'Película').slice(0,220),fingerprint=String(b.fingerprint||'');
   if(!/^[a-f0-9]{64}$/.test(fingerprint))fail('Primero verifica el archivo para subirlo.');
   if(!Number.isSafeInteger(size)||size<1||size>4_000_000_000)fail('Puedes subir archivos de hasta 4 GB.');
   if(!['video/mp4','video/webm','video/quicktime'].includes(type))fail('Usa MP4, WebM o MOV compatible con tu navegador.');
   if(room.media_key)fail('Borra la película anterior antes de subir otra.',409);
   const old:any=await db.prepare('SELECT * FROM uploads WHERE room=?').bind(id).first();
   if(old){if(old.fingerprint===fingerprint&&old.size===size)return json({id:old.id,parts:await partsFor(old.id),partSize:PART});fail('Este archivo no coincide con la subida pendiente. Selecciona el original o cancela la subida.',409);}
   const uid=random(),objectKey=`${id}/${uid}`;
   const result=await db.prepare('INSERT INTO uploads (id,room,key,upload_id,name,size,type,parts,fingerprint) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COALESCE(SUM(size),0) FROM rooms)+(SELECT COALESCE(SUM(size),0) FROM uploads)+?<=?').bind(uid,id,objectKey,'pending',name,size,type,'[]',fingerprint,size,LIMIT).run();
   if(!result.meta.changes)fail('No queda espacio gratuito. Elimina una película o una subida pendiente.',409);
   try{await reserveStorageOperation(db,'upload');const multi=await bucket.createMultipartUpload(objectKey,{httpMetadata:{contentType:type}});await db.prepare('UPDATE uploads SET upload_id=? WHERE id=?').bind(multi.uploadId,uid).run();}
   catch(e){await db.prepare('DELETE FROM uploads WHERE id=?').bind(uid).run();throw e;}
   return json({id:uid,parts:[],partSize:PART});
  }
  if(p[1]==='upload'&&p[2]){
   const up:any=await db.prepare('SELECT * FROM uploads WHERE id=? AND room=?').bind(p[2],id).first();if(!up)fail('La subida ya no está disponible.',404);
   const multi=bucket.resumeMultipartUpload(up.key,up.upload_id);
   if(req.method==='DELETE'){await multi.abort();await db.batch([db.prepare('DELETE FROM upload_parts WHERE upload=?').bind(up.id),db.prepare('DELETE FROM uploads WHERE id=?').bind(up.id)]);return json({ok:true});}
   if(req.method==='PUT'){
    const n=Number(p[3]),count=Math.ceil(up.size/PART);if(!Number.isInteger(n)||n<1||n>count)fail('Parte no válida.');
    const bytes=await req.arrayBuffer(),expected=n===count?up.size-PART*(count-1):PART;if(bytes.byteLength!==expected)fail('Parte incompleta. Vuelve a intentar.');
    const digest=await byteHash(bytes);
    await reserveStorageOperation(db,'upload');
    const saved=await multi.uploadPart(n,bytes);
    await db.prepare('INSERT INTO upload_parts (id,upload,part,etag,digest) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET etag=excluded.etag,digest=excluded.digest').bind(`${up.id}:${n}`,up.id,n,saved.etag,digest).run();return json({ok:true});
   }
   if(req.method==='POST'&&p[3]==='finish'){
    const parts=await partsFor(up.id);
    if(parts.length!==Math.ceil(up.size/PART)||parts.some((x,i)=>x.partNumber!==i+1))fail('Faltan partes. Selecciona el mismo archivo para reanudar.');
    if(await hash(`nc1:${up.size}:${parts.map(p=>p.digest).join(':')}`)!==up.fingerprint)fail('La verificación del archivo no coincide. Cancela esta subida e inténtala de nuevo.');
    await reserveStorageOperation(db,'upload');
    await multi.complete(parts.map(p=>({partNumber:p.partNumber,etag:p.etag})));
    await db.batch([db.prepare('UPDATE rooms SET media_key=?,fingerprint=?,name=?,size=?,type=?,position=0,playing=0,updated=?,version=version+1 WHERE id=?').bind(up.key,up.fingerprint,up.name,up.size,up.type,Date.now(),id),db.prepare('DELETE FROM upload_parts WHERE upload=?').bind(up.id),db.prepare('DELETE FROM uploads WHERE id=?').bind(up.id)]);return json({ok:true});
   }
  }
  if(p[1]==='media'){
   if(!room.media_key)fail('No hay una película.',404);
   if(url.searchParams.has('key')&&url.searchParams.get('key')!==room.media_key)fail('La película de la sala cambió. Descarga la nueva.',409);
   if(req.method==='DELETE'){await bucket.delete(room.media_key);await db.prepare('UPDATE rooms SET media_key=NULL,name=NULL,size=0,type=NULL,position=0,playing=0,version=version+1,updated=? WHERE id=?').bind(Date.now(),id).run();return json({ok:true});}
   if(['GET','HEAD'].includes(req.method)){
    let start=0,end=room.size-1,status=200;const range=req.headers.get('Range');
    if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416,headers:{'Content-Range':`bytes */${room.size}`}});if(!m[1])start=Math.max(0,room.size-Number(m[2]));else{start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}if(start>end||start>=room.size)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${room.size}`}});status=206;}
    const headers=new Headers({'Content-Type':room.type||'video/mp4','Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Media-Key':room.media_key,'ETag':`"${room.media_key}"`});if(status===206)headers.set('Content-Range',`bytes ${start}-${end}/${room.size}`);
    if(req.method==='HEAD')return new Response(null,{status,headers});
    await reserveStorageOperation(db,'download');
    const object=await bucket.get(room.media_key,{range:{offset:start,length:end-start+1}});if(!object)return json({error:'El archivo no está disponible.'},404);return new Response(object.body,{status,headers});
   }
  }
  return json({error:'Ruta no encontrada.'},404);
 }catch(e:any){return json({error:e.status?e.message:'No se pudo completar. Vuelve a intentar.'},e.status||500);}
}
