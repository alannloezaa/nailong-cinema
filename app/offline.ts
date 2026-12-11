export type SavedFilm={key:string;room:string;name:string;size:number;type:string;fingerprint?:string;partSize:number;completed:number;complete:boolean};
const PART=8*1024*1024;
let database:Promise<IDBDatabase>|undefined;
function open(){return database??=new Promise((resolve,reject)=>{const r=indexedDB.open('nailong-cinema-offline',1);r.onupgradeneeded=()=>{r.result.createObjectStore('files',{keyPath:'key'});r.result.createObjectStore('chunks',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function getSaved(key:string):Promise<SavedFilm|undefined>{const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('files').objectStore('files').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function putPart(file:SavedFilm,part:number,blob:Blob,digest:string){const db=await open();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(['chunks','files'],'readwrite');tx.objectStore('chunks').put({id:`${file.key}:${part}`,blob,digest});tx.objectStore('files').put(file);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});}
const digest=async(bytes:ArrayBuffer)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
async function savedDigest(key:string,part:number){const db=await open();return new Promise<any>((resolve,reject)=>{const r=db.transaction('chunks').objectStore('chunks').get(`${key}:${part}`);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function enableOffline(base:string){if(!('serviceWorker'in navigator))throw new Error('Este navegador no admite el guardado para reproducción local. Usa Safari, Chrome o Edge actualizado.');await navigator.serviceWorker.register(`${base}sw.js`,{scope:base});await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Recarga la página para activar la reproducción local.')),12000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve();},{once:true});});}
export async function storeFilm(spec:Omit<SavedFilm,'partSize'|'completed'|'complete'>,source:File|((start:number,end:number,signal:AbortSignal)=>Promise<Blob>),onProgress:(percent:number)=>void,signal:AbortSignal){
 let file=await getSaved(spec.key);if(file&&spec.fingerprint&&file.fingerprint!==spec.fingerprint)throw new Error('La copia local no coincide. Libera su espacio en Personalizar y descárgala otra vez.');if(file?.complete){onProgress(100);return file;}
 file=file||{...spec,partSize:PART,completed:0,complete:false};const total=Math.ceil(spec.size/PART);
 const estimate=await navigator.storage?.estimate();if(estimate?.quota&&estimate.usage!==undefined&&estimate.quota-estimate.usage<spec.size-file.completed*PART+PART)throw new Error('No hay espacio suficiente en este dispositivo. Libera espacio y vuelve a intentar.');
 try{await navigator.storage?.persist();}catch{}
 const digests:string[]=[];if(spec.fingerprint)for(let part=0;part<file.completed;part++){const prior=await savedDigest(spec.key,part);if(!prior?.blob)throw new Error('La copia quedó incompleta. Libera su espacio y descárgala otra vez.');digests.push(prior.digest||await digest(await prior.blob.arrayBuffer()));}
 for(let part=file.completed;part<total;part++){
  if(signal.aborted)throw new Error('Descarga pausada. Puedes continuar después.');
  const start=part*PART,end=Math.min(spec.size,start+PART);let blob:Blob;
  if(source instanceof File)blob=source.slice(start,end);else{let last:unknown;for(let attempt=0;attempt<3;attempt++){try{blob=await source(start,end-1,signal);last=null;break;}catch(e){last=e;if(signal.aborted)throw e;}}if(last)throw last;blob=blob!;}
  if(blob.size!==end-start)throw new Error('Llegó una parte incompleta. Vuelve a intentar para continuar.');
  const chunkDigest=spec.fingerprint?await digest(await blob.arrayBuffer()):'';digests.push(chunkDigest);const complete=part+1===total;
  if(complete&&spec.fingerprint&&await digest(new TextEncoder().encode(`nc1:${spec.size}:${digests.join(':')}`).buffer)!==spec.fingerprint)throw new Error('No se pudo verificar la película. Libera su copia local y vuelve a descargarla.');
  file={...file,completed:part+1,complete};await putPart(file,part,blob,chunkDigest);onProgress(Math.round((part+1)/total*100));
 }
 return file;
}
export async function removeSaved(key:string){const file=await getSaved(key);if(!file)return;const db=await open();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(['files','chunks'],'readwrite');for(let part=0;part<file.completed;part++)tx.objectStore('chunks').delete(`${key}:${part}`);tx.objectStore('files').delete(key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}
