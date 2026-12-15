'use client';
import {useEffect,useRef,useState} from 'react';
import {Film,Link2,Download,HardDrive,Maximize2,Minimize2,MessageCircle,Settings2,Upload,Play,Pause,X,WifiOff,Trash2,Smile,Pencil,Send,RotateCcw,RotateCw,Volume2,VolumeX,Check} from 'lucide-react';
import {enableOffline,getSaved,storeFilm,removeSaved,type SavedFilm} from './offline';
import {fileFingerprint} from './file-fingerprint';
import EmojiPicker from './emoji-picker';
import {createPlaybackSync,playbackTarget,type PlaybackSample} from './playback-sync';
let roomKey='';
const base=()=>typeof location!=='undefined'&&location.pathname.startsWith('/nailong-cinema/')?'/nailong-cinema/':'/';
const asset=(name:string)=>`${base()}${name}`;
const apiOrigin=()=>typeof window!=='undefined'?String((window as any).NAILONG_API||''):'';
type RoomMessage = {id:number; name:string; body:string; created:number; kind:'text'|'reaction'};
function setPlaybackRate(video:HTMLVideoElement|null,rate=1){
 if(!video||video.playbackRate===rate)return;
 try{video.playbackRate=rate;}catch{/* Keep playback available when the engine rejects this rate. */}
}
function formatTime(seconds:number){
 const elapsed=Math.max(0,Math.floor(seconds));
 const fields=[Math.floor(elapsed/60)%60,elapsed%60];
 if(elapsed>=3600)fields.unshift(Math.floor(elapsed/3600));
 return fields.map((value,index)=>index?String(value).padStart(2,'0'):String(value)).join(':');
}
async function api(path:string,method='GET',body?:unknown,signal?:AbortSignal){
 const controller=new AbortController(),abort=()=>controller.abort();if(signal?.aborted)controller.abort();signal?.addEventListener('abort',abort,{once:true});const timeout=setTimeout(abort,method==='PUT'?180000:12000);
 try{const r=await fetch(`${apiOrigin()}/api/${path}`,{method,credentials:apiOrigin()?'omit':'same-origin',signal:controller.signal,headers:{...(roomKey?{Authorization:`Bearer ${roomKey}`} :{}),...(body&&!(body instanceof Blob)?{'Content-Type':'application/json'}:{})},body:body instanceof Blob?body:body?JSON.stringify(body):undefined});let data:any;try{data=await r.json();}catch{throw new Error('La sala no respondió. Vuelve a intentar.');}if(!r.ok)throw new Error(data.error||'No se pudo conectar.');return data;}finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);}
}
export default function Cinema({deploymentPending=false}: {deploymentPending?:boolean} = {}){
 const [emojiOpen,setEmojiOpen]=useState(false),[hashProgress,setHashProgress]=useState<number|null>(null),[titleDraft,setTitleDraft]=useState(''),[profileDraft,setProfileDraft]=useState(''),[needsProfile,setNeedsProfile]=useState(false),[preferencesLoaded,setPreferencesLoaded]=useState(false),[controlsVisible,setControlsVisible]=useState(true);
 const renameModal=useRef<HTMLDialogElement>(null),profileModal=useRef<HTMLDialogElement>(null),controlsQueue=useRef<Promise<unknown>>(Promise.resolve()),controlsPending=useRef(0),controllerId=useRef(''),controlSeq=useRef(0),uiTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const [id,setId]=useState(''),[invite,setInvite]=useState(''),[name,setName]=useState(''),[data,setData]=useState<any>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[uploadProgress,setUploadProgress]=useState<number|null>(null),[downloadProgress,setDownloadProgress]=useState<number|null>(null),[connected,setConnected]=useState(false),[blocked,setBlocked]=useState(false),[last,setLast]=useState(''),[saved,setSaved]=useState<SavedFilm>(),[workerReady,setWorkerReady]=useState(false),[theater,setTheater]=useState(false),[showChat,setShowChat]=useState(false),[theme,setTheme]=useState('cafe'),[reactions,setReactions]=useState(true),[floating,setFloating]=useState<any[]>([]),[playing,setPlaying]=useState(false);
 const [position,setPosition]=useState(0),[duration,setDuration]=useState(0),[muted,setMuted]=useState(false),[scrub,setScrub]=useState<number|null>(null),[waiting,setWaiting]=useState(false);
 const [roomPlaying,setRoomPlaying]=useState(false),[sendingControls,setSendingControls]=useState(false),[seeking,setSeeking]=useState(false);
 const video=useRef<HTMLVideoElement>(null),stage=useRef<HTMLDivElement>(null),chat=useRef<HTMLDivElement>(null),settings=useRef<HTMLDialogElement>(null),latest=useRef<any>(null),stopUpload=useRef(false),downloadAbort=useRef<AbortController|null>(null),seenReactions=useRef(new Set<number>()),initializedReactions=useRef(false),reactionTimers=useRef<ReturnType<typeof setTimeout>[]>([]),reactionsOn=useRef(true);
 const sample=useRef<PlaybackSample|null>(null),sync=useRef(createPlaybackSync()),playAttempt=useRef<{key:string}|null>(null),roomPlayingRef=useRef(false),requestRoomUpdate=useRef(()=>{}),scrubbing=useRef(false),controlsSettledAt=useRef(0),reactionPickerTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),chatPanel=useRef<HTMLElement>(null),pendingDraft=useRef(''),lastRead=useRef(0),stickToBottom=useRef(true);
 const sentTexts=useRef(new Set<number>());
 const [pendingTexts,setPendingTexts]=useState(0);
 const room=data?.room,localReady=!!(saved?.complete&&saved.key===room?.media_key&&(!room?.fingerprint||saved.fingerprint===room.fingerprint)&&workerReady),working=hashProgress!==null||uploadProgress!==null||downloadProgress!==null;
 const messages:RoomMessage[]=data?.messages??[];
 const newestMessageId=messages.at(-1)?.id;
 const chatVisible=showChat&&!(theater&&emojiOpen);
 const openPanel=chatVisible||emojiOpen;
 const [deviceId,setDeviceId]=useState('');
 const savingMedia=downloadProgress!==null?room?.media_key:null;
 function remember(roomId:string,key:string){const link=`${location.origin}${base()}?s=${roomId}#${key}`;localStorage.setItem(`nc-link-${roomId}`,link);localStorage.setItem('nc-last',link);setInvite(link);setLast(link);}
 useEffect(()=>{
  const roomId=new URLSearchParams(location.search).get('s')||'',storedName=localStorage.getItem('nc-name')||'';setName(storedName||(roomId?'':'Alan'));setLast(localStorage.getItem('nc-last')||'');setTheme(localStorage.getItem('nc-theme-v2')||'cafe');setReactions(localStorage.getItem('nc-reactions')!=='off');setPreferencesLoaded(true);
  enableOffline(base()).then(()=>setWorkerReady(true)).catch(e=>setError(e.message));
  if(roomId&&!deploymentPending){const stored=localStorage.getItem(`nc-link-${roomId}`);roomKey=location.hash.slice(1)||(stored?new URL(stored).hash.slice(1):'');if(roomKey)api(`${roomId}/join`,'POST',{key:roomKey}).then(()=>{remember(roomId,roomKey);history.replaceState({},'',`${base()}?s=${roomId}`);setId(roomId);if(!storedName)setNeedsProfile(true);}).catch(e=>setError(e.message));else setId(roomId);}
  return()=>{downloadAbort.current?.abort();reactionTimers.current.forEach(clearTimeout);};
 },[]);
 useEffect(()=>{
  if(!preferencesLoaded)return;
  document.documentElement.dataset.theme=theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='oliva'?'#121713':theme==='noche'?'#111420':'#111215');
  localStorage.setItem('nc-theme-v2',theme);
 },[theme,preferencesLoaded]);
 useEffect(()=>{if(needsProfile)profileModal.current?.showModal();else profileModal.current?.close();},[needsProfile]);
 useEffect(()=>{document.title=room?.title?`${room.title} · Nailong Cinema`:'Nailong Cinema';},[room?.title]);
 useEffect(()=>{reactionsOn.current=reactions;localStorage.setItem('nc-reactions',reactions?'on':'off');},[reactions]);
 useEffect(()=>{if(!room?.media_key){setSaved(undefined);return;}let alive=true;getSaved(room.media_key).then(file=>{if(alive)setSaved(file);}).catch(()=>{});return()=>{alive=false;};},[room?.media_key]);
 useEffect(()=>{
  if(!id)return;
  const device=localStorage.getItem('nc-device')||crypto.randomUUID();
  localStorage.setItem('nc-device',device);
  setDeviceId(device);
  const pulse=()=>api(`${id}/ready`,'POST',{device,name:name||'Acompañante',saved:localReady?room?.media_key:null,saving:savingMedia}).catch(()=>{});
  pulse();
  const timer=setInterval(pulse,15000);
  return()=>clearInterval(timer);
 },[id,name,localReady,room?.media_key,savingMedia]);
 function floatReaction(m:any){
  if(m.kind!=='reaction'||seenReactions.current.has(m.id))return;
  seenReactions.current.add(m.id);
  if(!reactionsOn.current)return;
  setFloating(items=>[...items.slice(-3),{...m,x:18+Math.random()*60,tilt:-8+Math.random()*16}]);
  const timer=setTimeout(()=>{
   reactionTimers.current=reactionTimers.current.filter(active=>active!==timer);
   setFloating(items=>items.filter(item=>item.id!==m.id));
  },2400);
  reactionTimers.current.push(timer);
 }
 function setRoomTransport(nextPlaying:boolean){
  roomPlayingRef.current=nextPlaying;
  setRoomPlaying(nextPlaying);
 }
 function pauseVideo(v:HTMLVideoElement){
  playAttempt.current=null;
  setPlaybackRate(v);
  v.pause();
  setBlocked(false);
  setWaiting(false);
 }
 function tryPlayback(v:HTMLVideoElement,fromGesture=false){
  if(!v.paused||v.ended)return;
  const key=`${v.dataset.mediaKey}:${sample.current?.room.version??''}`;
  if(!fromGesture&&playAttempt.current?.key===key)return;
  const attempt={key};
  playAttempt.current=attempt;
  void v.play().then(()=>{
   if(video.current!==v||playAttempt.current!==attempt)return;
   playAttempt.current=null;
   setBlocked(false);
  }).catch(error=>{
   if(video.current!==v||playAttempt.current!==attempt)return;
   if(error?.name==='NotAllowedError')setBlocked(true);
   else if(error?.name==='AbortError')playAttempt.current=null;
   else setError('No se pudo reproducir este archivo en este navegador.');
  });
 }
 function synchronize(recovering=false){
  const v=video.current,current=sample.current;
  if(!v||!current||v.dataset.mediaKey!==current.room.media_key||controlsPending.current||current.receivedAt<controlsSettledAt.current)return;
  const nextPlaying=Boolean(current.room.playing);
  setRoomTransport(nextPlaying);
  // Pausing is safe during a seek, buffering or while play() is still pending.
  if(!nextPlaying)pauseVideo(v);
  if(scrubbing.current||document.hidden){
   setPlaybackRate(v);
   return;
  }
  const canStart=Boolean(v.readyState&&!v.seeking);
  const {position,rate}=sync.current.adjustment(current,v,performance.now(),recovering);
  setPlaybackRate(v,rate);
  if(position!==undefined)v.currentTime=position;
  if(nextPlaying&&canStart)tryPlayback(v);
 }
 useEffect(()=>{
  if(!id)return;let active=true,timer:ReturnType<typeof setTimeout>;const controller=new AbortController();
  let polling=false,pollAgain=false,recovering=false;
  async function poll(){
   if(!active)return;
   if(polling){pollAgain=true;return;}
   polling=true;
   try{
    const requestedAt=performance.now(),next=await api(id,'GET',undefined,controller.signal);
    if(!active)return;
    const receivedAt=performance.now();
    if(!latest.current||next.room.version>=latest.current.room.version){
     const previous=latest.current;
     latest.current=next;
     if(!previous||['room','messages','pending','people'].some(key=>JSON.stringify(previous[key])!==JSON.stringify(next[key])))setData(next);
     if(requestedAt>=controlsSettledAt.current&&!controlsPending.current){
      sample.current={room:next.room,now:next.now,receivedAt,roundTrip:receivedAt-requestedAt};
      synchronize(recovering);
      recovering=false;
     }
    }
    if(initializedReactions.current)next.messages.filter((m:any)=>m.created>next.now-10000).forEach(floatReaction);
    else{next.messages.forEach((m:any)=>seenReactions.current.add(m.id));initializedReactions.current=true;lastRead.current=next.messages.at(-1)?.id??0;}
    setConnected(true);
   }catch(e:any){if(active){setPlaybackRate(video.current);setConnected(false);if(!latest.current)setError(e.message);}}
   finally{
    polling=false;
    if(active)timer=setTimeout(poll,pollAgain?0:document.hidden?3000:800);
    pollAgain=false;
   }
  }
  const refresh=()=>{clearTimeout(timer);void poll();};
  const visible=()=>{if(document.hidden)setPlaybackRate(video.current);else{recovering=true;refresh();}};
  requestRoomUpdate.current=refresh;
  poll();document.addEventListener('visibilitychange',visible);
  return()=>{active=false;requestRoomUpdate.current=()=>{};clearTimeout(timer);controller.abort();document.removeEventListener('visibilitychange',visible);};
 },[id]);
 useEffect(()=>{
  if(!chatVisible)return;
  lastRead.current=newestMessageId??lastRead.current;
  if(stickToBottom.current&&chat.current)chat.current.scrollTop=chat.current.scrollHeight;
 },[chatVisible,newestMessageId]);
 useEffect(()=>{
  if(!openPanel)return;
  const panel=emojiOpen?stage.current?.querySelector<HTMLElement>('.emoji-panel'):chatPanel.current;
  if(panel&&getComputedStyle(panel).position==='relative')panel.scrollIntoView({block:'nearest'});
 },[openPanel,emojiOpen]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),5000);return()=>clearTimeout(timer);},[notice]);
 useEffect(()=>{
  const changed=()=>{if(!document.fullscreenElement)setTheater(false);};
  document.addEventListener('fullscreenchange',changed);
  return()=>document.removeEventListener('fullscreenchange',changed);
 },[]);
 useEffect(()=>{
  if(!theater||!stage.current)return;
  const element=stage.current, viewport=window.visualViewport;
  const prior=document.body.style.overflow;
  document.body.style.overflow='hidden';
  const resize=()=>{
   if(!viewport||document.fullscreenElement||viewport.scale!==1){
    element.style.removeProperty('--theater-height');
    element.style.removeProperty('--theater-top');
    return;
   }
   element.style.setProperty('--theater-height',`${viewport.height}px`);
   element.style.setProperty('--theater-top',`${viewport.offsetTop}px`);
  };
  resize();
  window.addEventListener('resize',resize);
  viewport?.addEventListener('resize',resize);
  viewport?.addEventListener('scroll',resize);
  return()=>{
   document.body.style.overflow=prior;
   window.removeEventListener('resize',resize);
   viewport?.removeEventListener('resize',resize);
   viewport?.removeEventListener('scroll',resize);
   element.style.removeProperty('--theater-height');
   element.style.removeProperty('--theater-top');
  };
 },[theater]);
 async function cinemaMode(){
  if(theater){
   setTheater(false);
   if(document.fullscreenElement===stage.current)await document.exitFullscreen().catch(()=>{});
   return;
  }
  setTheater(true);
  try{await stage.current?.requestFullscreen?.();}catch{/* The in-page theater fits the viewport on browsers without element fullscreen. */}
 }
 async function create(){if(!name.trim())return;saveName(name.trim());setBusy(true);setError('');try{const next=await api('create','POST',{title:'Nuestra sala'});roomKey=next.key;remember(next.id,next.key);history.replaceState({},'',`${base()}?s=${next.id}`);setId(next.id);}catch(e:any){setError(e.message);}finally{setBusy(false);}}
 function saveName(value:string){setName(value);localStorage.setItem('nc-name',value);}
 function control(v:HTMLVideoElement,nextPlaying:boolean){
  if(!id)return;
  setPlaybackRate(v);
  setRoomTransport(nextPlaying);
  controllerId.current||=crypto.randomUUID();
  const payload={playing:nextPlaying,position:v.currentTime,media_key:v.dataset.mediaKey,controller:controllerId.current,seq:++controlSeq.current};
  controlsPending.current++;
  setSendingControls(true);
  controlsQueue.current=controlsQueue.current.then(async()=>{
   try{await api(`${id}/control`,'POST',payload);}
   catch(e:any){setError(e.message);}
   finally{
    controlsSettledAt.current=performance.now();
    controlsPending.current--;
    if(!controlsPending.current){setSendingControls(false);requestRoomUpdate.current();}
   }
  });
 }
 function commandPlayback(nextPlaying:boolean){
  const v=video.current;
  if(!v)return;
  if(nextPlaying&&v.ended)v.currentTime=0;
  control(v,nextPlaying);
  if(nextPlaying)tryPlayback(v,true);
  else pauseVideo(v);
 }
 function followPlayback(){
  const v=video.current;
  const current=sample.current;
  if(!v||!current?.room.playing||current.room.media_key!==v.dataset.mediaKey)return;
  const target=playbackTarget(current,performance.now()-current.receivedAt,v.duration);
  if(target<v.duration&&Math.abs(target-v.currentTime)>.35)v.currentTime=target;
  tryPlayback(v,true);
 }
 function playFromTap(){
  const v=video.current;
  if(v)commandPlayback(v.ended||!roomPlayingRef.current);
 }
 function seekFromControl(value:number){
  const v=video.current;
  if(!v||!Number.isFinite(v.duration))return;
  const resume=roomPlayingRef.current;
  v.currentTime=Math.max(0,Math.min(value,v.duration));
  setPosition(v.currentTime);
  control(v,resume&&v.currentTime<v.duration);
 }
 useEffect(()=>{
  if(!localReady||!('mediaSession' in navigator))return;
  const media=navigator.mediaSession;
  const handlers:Partial<Record<MediaSessionAction,MediaSessionActionHandler>>={
   play:()=>{if(roomPlayingRef.current)followPlayback();else commandPlayback(true);},
   pause:()=>commandPlayback(false),
   seekto:({seekTime})=>{if(seekTime!==undefined)seekFromControl(seekTime);},
   seekbackward:({seekOffset=10})=>{if(video.current)seekFromControl(video.current.currentTime-seekOffset);},
   seekforward:({seekOffset=10})=>{if(video.current)seekFromControl(video.current.currentTime+seekOffset);},
  };
  for(const action of Object.keys(handlers) as MediaSessionAction[]){
   try{media.setActionHandler(action,handlers[action]!);}catch{/* Some browsers implement a subset of actions. */}
  }
  return()=>{
   for(const action of Object.keys(handlers) as MediaSessionAction[]){
    try{media.setActionHandler(action,null);}catch{/* An unsupported action was never registered. */}
   }
  };
 },[id,localReady]);
 useEffect(()=>{
  if(localReady&&'mediaSession' in navigator)navigator.mediaSession.playbackState=playing?'playing':'paused';
  return()=>{if(localReady&&'mediaSession' in navigator)navigator.mediaSession.playbackState='none';};
 },[localReady,playing]);
 async function send(text=message,kind:RoomMessage['kind']='text'){
  if(!text.trim())return;
  if(!name.trim()){setNeedsProfile(true);return;}
  if(kind==='text')setPendingTexts(count=>count+1);
  try{
   const result:RoomMessage=await api(`${id}/chat`,'POST',{name,body:text,kind});
   if(kind==='text'){
    sentTexts.current.add(result.id);
    if(text===pendingDraft.current){pendingDraft.current='';setMessage('');}
   }else floatReaction(result);
   requestRoomUpdate.current();
   setError('');
  }catch(e:any){setError(e.message);}
  finally{if(kind==='text')setPendingTexts(count=>count-1);}
 }
 async function saveLocal(file?:File,spec=room){
  if(!spec?.media_key||!workerReady)return;setError('');const controller=new AbortController();downloadAbort.current=controller;setDownloadProgress(0);
  try{const result=await storeFilm({key:spec.media_key,room:id,name:spec.name,size:spec.size,type:spec.type,fingerprint:spec.fingerprint},file||(async(start,end,signal)=>{const r=await fetch(`${apiOrigin()}/api/${id}/media?key=${encodeURIComponent(spec.media_key)}`,{credentials:apiOrigin()?'omit':'same-origin',signal,headers:{Range:`bytes=${start}-${end}`,Authorization:`Bearer ${roomKey}`}});if(r.status===409)throw new Error('La película de la sala cambió. Descarga la nueva.');if(r.status!==206||r.headers.get('Content-Range')!==`bytes ${start}-${end}/${spec.size}`||r.headers.get('X-Media-Key')!==spec.media_key||r.headers.get('ETag')!==`"${spec.media_key}"`)throw new Error('No se pudo verificar esta descarga. Puedes reanudarla.');return r.blob();}),setDownloadProgress,controller.signal);setSaved(result);}
  catch(e:unknown){setError(controller.signal.aborted?'Descarga pausada. Se conservan las partes guardadas.':e instanceof Error&&e.name==='QuotaExceededError'?'No hay suficiente espacio en este dispositivo. Libera espacio y reanuda.':e instanceof Error?e.message:'No se pudo guardar la película. Vuelve a intentar.');}finally{setDownloadProgress(null);downloadAbort.current=null;}
 }
 async function upload(file:File){
  setError('');stopUpload.current=false;setHashProgress(0);let wake:any;
  try{
   if(file.size>4e9)throw new Error('El límite por película es de 4 GB.');const ext=file.name.split('.').at(-1)?.toLowerCase(),type=file.type||({mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime'} as any)[ext||''];if(!type||!document.createElement('video').canPlayType(type))throw new Error('Usa MP4 con video H.264 y audio AAC, o un WebM/MOV compatible.');
   try{wake=await (navigator as any).wakeLock?.request('screen');}catch{}
   const fingerprint=await fileFingerprint(file,setHashProgress);setHashProgress(null);setUploadProgress(0);const up=await api(`${id}/upload`,'POST',{name:file.name,size:file.size,type,fingerprint}),done=new Set(up.parts.map((p:any)=>p.partNumber)),count=Math.ceil(file.size/up.partSize);let finished=done.size;setUploadProgress(Math.round(finished/count*100));
   for(let part=1;part<=count;part++){if(stopUpload.current)throw new Error('Subida pausada. Selecciona el mismo archivo para continuar.');if(done.has(part))continue;let failure:any;for(let attempt=0;attempt<3;attempt++){try{await api(`${id}/upload/${up.id}/${part}`,'PUT',file.slice((part-1)*up.partSize,Math.min(file.size,part*up.partSize)));failure=null;break;}catch(e){failure=e;}}if(failure)throw failure;finished++;setUploadProgress(Math.floor(finished/count*100));}
   await api(`${id}/upload/${up.id}/finish`,'POST',{});setUploadProgress(null);await saveLocal(file,{media_key:`${id}/${up.id}`,name:file.name,size:file.size,type,fingerprint});
  }catch(e:any){setError(e.message);}finally{setHashProgress(null);setUploadProgress(null);try{await wake?.release();}catch{}}
 }
 async function copyInvite(){if(!invite){setError('Abre la invitación original para poder copiarla.');return;}try{await navigator.clipboard.writeText(invite);setNotice('Link copiado.');}catch{setNotice(invite);}}
 async function remove(){if(!confirm('¿Borrar la película de la sala y liberar el espacio en la nube? Las copias descargadas permanecen en sus dispositivos.'))return;try{await api(`${id}/media`,'DELETE');setNotice('Película eliminada de la sala.');}catch(e:any){setError(e.message);}}
 async function discard(){if(!data?.pending||!confirm('¿Cancelar la subida pendiente?'))return;try{await api(`${id}/upload/${data.pending.id}`,'DELETE');setNotice('Subida cancelada.');}catch(e:any){setError(e.message);}}
 async function renameRoom(){const title=titleDraft.trim();if(!title)return;try{const result=await api(`${id}/title`,'POST',{title});if(latest.current)latest.current={...latest.current,room:{...latest.current.room,title:result.title}};setData((current:any)=>current?{...current,room:{...current.room,title:result.title}}:current);renameModal.current?.close();}catch(e:any){setError(e.message);}}
 function revealTools(){
  setControlsVisible(true);
  clearTimeout(uiTimer.current);
  if(playing&&!(theater&&openPanel)&&!scrubbing.current)uiTimer.current=setTimeout(()=>setControlsVisible(false),3200);
 }
 function closeChat(restoreFocus=false){
  if(chatPanel.current?.contains(document.activeElement))(document.activeElement as HTMLElement).blur();
  setShowChat(false);
  if(restoreFocus)stage.current?.querySelector<HTMLElement>('[data-chat-trigger]')?.focus({preventScroll:true});
 }
 function keepReactionsOpen(){
  clearTimeout(reactionPickerTimer.current);
  reactionPickerTimer.current=setTimeout(()=>setEmojiOpen(false),9000);
 }
 useEffect(()=>{
  if(emojiOpen)keepReactionsOpen();
  return()=>clearTimeout(reactionPickerTimer.current);
 },[emojiOpen]);
 useEffect(()=>{
  revealTools();
  return()=>clearTimeout(uiTimer.current);
 },[playing,theater,openPanel]);
 useEffect(()=>{
  setPosition(0);setDuration(0);setPlaying(false);setBlocked(false);setWaiting(false);setSeeking(false);setScrub(null);
  setRoomTransport(Boolean(sample.current?.room.media_key===room?.media_key&&sample.current?.room.playing));
  scrubbing.current=false;playAttempt.current=null;
 },[room?.media_key,localReady]);
 function playerKey(event:React.KeyboardEvent){
  if(event.key==='Escape'){
   if(emojiOpen){setEmojiOpen(false);event.preventDefault();}
   else if(showChat){closeChat(true);event.preventDefault();}
   else if(theater&&!document.fullscreenElement){void cinemaMode();event.preventDefault();}
   return;
  }
  if(!localReady||(event.target as HTMLElement).closest('input,select,button,textarea'))return;
  const v=video.current;
  if(!v)return;
  if(event.key===' '){event.preventDefault();playFromTap();}
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();seekFromControl(v.currentTime+(event.key==='ArrowLeft'?-10:10));}
  if(event.key.toLowerCase()==='f')void cinemaMode();
 }
 const movieName=room?.name?.replace(/\.[^.]+$/,'')||'';
 const unreadCount=chatVisible||pendingTexts?0:messages.filter(m=>m.id>lastRead.current&&m.kind==='text'&&!sentTexts.current.has(m.id)).length;
 const unreadLabel=unreadCount===1?'1 mensaje sin leer':unreadCount>1?`${unreadCount} mensajes sin leer`:'';
 const others=((data?.people??[]) as {id:string;name:string;saved:string|null;saving?:string|null}[]).filter(person=>person.id!==`${id}:${deviceId}`);
 const transfer=hashProgress??uploadProgress??downloadProgress,transferLabel=hashProgress!==null?'Preparando película':uploadProgress!==null?'Subiendo película':'Descargando película';
 const showControls=controlsVisible||!playing||(theater&&openPanel);
 const playbackStatus=!localReady||blocked?'':waiting?'Cargando video…':sendingControls||seeking?'Sincronizando…':'';
 return <main className={id?'cinema-room':''}>
  <header className="topbar">
   <a className="brand" href={base()}><img src={asset('nailong-logo.png')} alt=""/><span>Nailong <strong>Cinema</strong></span></a>
   <button className="icon-button glass-control" aria-label="Personalizar" title="Personalizar" onClick={()=>settings.current?.showModal()}><Settings2 size={19}/></button>
  </header>
  {!id?<section className="welcome">
   <div className="welcome-copy">
    <h1>Mi plan favorito es contigo.</h1>
    {deploymentPending?<p role="status">Las salas aún no están disponibles en esta dirección.</p>:<>
     <form onSubmit={e=>{e.preventDefault();create();}}>
      <label>Tu nombre<input value={name} required maxLength={30} onChange={e=>saveName(e.target.value)} autoComplete="nickname"/></label>
      <button className="primary" disabled={busy||!name.trim()} type="submit"><Film size={18}/>{busy?'Preparando…':'Crear sala'}</button>
     </form>
     {last&&<a className="back" href={last}>Volver a mi sala</a>}
    </>}
   </div>
   <div className="welcome-scene"><img className="welcome-art" src={asset('nailong-cinema.webp')} alt="Nailong con palomitas"/></div>
  </section>:<>
   <div className="room-heading">
    <div className="room-name">
     <h1>{room?.title||'Nuestra sala'}</h1>
     <button className="icon-button" aria-label="Cambiar nombre de la sala" title="Cambiar nombre" disabled={!data} onClick={()=>{setTitleDraft(room?.title||'Nuestra sala');renameModal.current?.showModal();}}><Pencil size={16}/></button>
    </div>
    <button className="soft glass-control" disabled={!invite} onClick={copyInvite}><Link2 size={17}/>Invitar</button>
   </div>
   <div ref={stage} className={`cinema-stage ${theater?'theater':''} ${chatVisible?'chat-open':''} ${openPanel?'panel-open':''} ${showControls?'show-controls':''}`} onKeyDown={playerKey}>
    <section className="player-column">
     <div className="screen" aria-label="Reproductor" tabIndex={localReady?0:undefined}
       onPointerMove={event=>{if(event.pointerType==='mouse')revealTools();}} onFocusCapture={revealTools}>
      {localReady ? <>
       <video key={room.media_key} data-media-key={room.media_key} ref={video} muted={muted}
         src={`${base()}offline-media?key=${encodeURIComponent(room.media_key)}`} playsInline preload="auto"
         onPlay={()=>setPlaying(true)} onPause={()=>{setPlaying(false);setWaiting(false);}}
         onEnded={()=>{setPlaying(false);setWaiting(false);}} onPlaying={()=>{setWaiting(false);setBlocked(false);}}
         onWaiting={e=>{setPlaybackRate(e.currentTarget);if(roomPlayingRef.current)setWaiting(true);}}
         onSeeking={e=>{setPlaybackRate(e.currentTarget);setSeeking(true);}} onSeeked={()=>{setSeeking(false);synchronize();}}
         onTimeUpdate={e=>setPosition(e.currentTarget.currentTime)}
         onDurationChange={e=>setDuration(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:0)}
         onLoadedMetadata={()=>synchronize()}
         onError={()=>{setWaiting(false);setError('No se pudo reproducir la copia local. Revisa el formato o vuelve a descargarla.');}}/>
       <button type="button" className="screen-tap" tabIndex={-1} aria-label="Mostrar u ocultar controles" onClick={()=>{
        if(emojiOpen)setEmojiOpen(false);
        else if(playing&&controlsVisible)setControlsVisible(false);
        else revealTools();
       }}/>
       {blocked&&<button className="activate" onClick={followPlayback}><Play size={18}/>Toca para seguir</button>}
       {playbackStatus&&<span className="player-status" role="status">{playbackStatus}</span>}
      </> : <div className="empty">
       <div className="empty-copy">
        <h2 title={movieName||undefined}>{movieName||'La película de hoy'}</h2>
        {room?.media_key ? <>
         <p>Guárdala en este dispositivo para empezar.</p>
         <button className="primary" disabled={working||!workerReady} onClick={()=>saveLocal()}><Download size={17}/>{saved&&!saved.complete?'Continuar descarga':'Descargar película'}</button>
        </> : <>
         <label className={`file-button ${working||!data?'disabled':''}`}><Upload size={17}/>{data?.pending?'Continuar subida':'Subir película'}
          <input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" disabled={working||!data} onChange={e=>{const file=e.target.files?.[0];if(file)upload(file);e.target.value='';}}/>
         </label>
        </>}
       </div>
       <img src={asset('nailong-cinema.webp')} alt=""/>
      </div>}
      <div className="reaction-layer" aria-hidden="true">{floating.map(item=><div className="floating-reaction" key={item.id} style={{left:`${item.x}%`,'--tilt':`${item.tilt}deg`} as any}><span>{item.body}</span><small>{item.name}</small></div>)}</div>
      <div className="playback-controls">
       {localReady&&<>
        <div className="transport">
         <button className="player-button skip-button" aria-label="Retroceder 10 segundos" onClick={()=>seekFromControl((video.current?.currentTime??0)-10)}><RotateCcw size={17}/><span aria-hidden="true">−10 s</span></button>
         <button className="player-button play-button" aria-label={roomPlaying&&!video.current?.ended?'Pausar':'Reproducir'} onClick={playFromTap}>{roomPlaying&&!video.current?.ended?<Pause size={27} fill="currentColor"/>:<Play size={27} fill="currentColor"/>}</button>
         <button className="player-button skip-button" aria-label="Adelantar 10 segundos" onClick={()=>seekFromControl((video.current?.currentTime??0)+10)}><RotateCw size={17}/><span aria-hidden="true">+10 s</span></button>
        </div>
       <div className="playback-bar">
        <div className="timeline">
         <span>{formatTime(scrub??position)}</span>
         <input type="range" min={0} max={duration||1} step={0.1} disabled={!duration} value={Math.min(scrub??position,duration)}
          aria-label="Posición de reproducción" aria-valuetext={`${formatTime(scrub??position)} de ${formatTime(duration)}`}
          onPointerDown={()=>{scrubbing.current=true;setPlaybackRate(video.current);clearTimeout(uiTimer.current);}}
          onPointerUp={e=>{if(scrubbing.current){scrubbing.current=false;seekFromControl(Number(e.currentTarget.value));setScrub(null);revealTools();}}}
          onPointerCancel={()=>{scrubbing.current=false;setScrub(null);revealTools();}}
          onChange={e=>{const value=Number(e.target.value);if(scrubbing.current)setScrub(value);else seekFromControl(value);}}/>
         <span>{formatTime(duration)}</span>
        </div>
        <div className="player-actions">
         <button className="player-button" aria-label={muted?'Activar sonido':'Silenciar'} onClick={()=>setMuted(!muted)}>{muted?<VolumeX size={20}/>:<Volume2 size={20}/>}</button>
         <button className="player-button" aria-label={theater?'Salir de pantalla completa':'Pantalla completa'} title={theater?'Salir de pantalla completa':'Pantalla completa'} onClick={cinemaMode}>{theater?<Minimize2 size={20}/>:<Maximize2 size={20}/>}</button>
        </div>
       </div>
       </>}
      </div>
     </div>
     <div className="social-tray">
      <div className="social-actions" role="group" aria-label="Chat y reacciones"
       onPointerMove={event=>{if(event.pointerType==='mouse')revealTools();}} onFocusCapture={revealTools}>
        <button className={`player-button ${chatVisible?'selected':''}`} data-chat-trigger aria-label="Chat" aria-description={unreadLabel||undefined} aria-expanded={chatVisible} aria-controls={chatVisible?'room-chat':undefined} onClick={()=>{
         if(chatVisible)closeChat();else{if(theater)setEmojiOpen(false);stickToBottom.current=true;setShowChat(true);}
        }}><MessageCircle size={20}/><span className="social-label">Chat</span>{unreadCount>0&&<span className="unread" aria-hidden="true">{unreadCount}</span>}</button>
        <button className={`player-button ${emojiOpen?'selected':''}`} data-emoji-trigger aria-label="Reacciones" aria-expanded={emojiOpen} aria-controls={emojiOpen?'room-reactions':undefined} onClick={()=>setEmojiOpen(!emojiOpen)}><Smile size={20}/><span className="social-label">Reacciones</span></button>
      </div>
      <span className="sr" role="status">{unreadLabel}</span>
      {emojiOpen&&<EmojiPicker url={asset('emoji-catalog.json')} onActivity={keepReactionsOpen} onClose={()=>setEmojiOpen(false)} onSelect={emoji=>{setEmojiOpen(false);void send(emoji,'reaction');}}/>}
     </div>
    {transfer!==null&&<div className="transfer"><div><span>{transferLabel}</span><strong>{transfer}%</strong></div><progress aria-label={transferLabel} value={transfer} max="100"/>{hashProgress===null&&<button className="quiet" onClick={()=>uploadProgress!==null?stopUpload.current=true:downloadAbort.current?.abort()}>Pausar</button>}</div>}
    {data?.pending&&!working&&!room?.media_key&&<div className="pending"><span>{data.pending.name}</span><button className="quiet" onClick={discard}>Cancelar subida</button></div>}
    </section>
    {chatVisible&&<aside id="room-chat" ref={chatPanel} className="chat" aria-label="Chat de la sala">
     <div className="chat-heading"><h2>Chat</h2><button className="player-button" aria-label="Cerrar chat" onClick={()=>closeChat(true)}><X size={19}/></button></div>
     <div ref={chat} className="messages" role="log" aria-live="polite" onScroll={e=>{
      const list=e.currentTarget;stickToBottom.current=list.scrollHeight-list.scrollTop-list.clientHeight<40;
     }}>{messages.length?messages.map(m=><div className={`message ${m.kind==='reaction'?'emoji-message':''}`} key={m.id}><div><strong>{m.name}</strong><time dateTime={new Date(m.created).toISOString()}>{new Date(m.created).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})}</time></div><p>{m.body}</p></div>):<p className="chat-empty">Aquí aparecerán sus mensajes.</p>}</div>
     <form onSubmit={e=>{e.preventDefault();stickToBottom.current=true;void send();}}>
      <label className="sr" htmlFor="message">Mensaje</label>
      <input id="message" value={message} maxLength={600} onChange={e=>{pendingDraft.current=e.target.value;setMessage(e.target.value);}} placeholder="Escribe un mensaje" autoComplete="off" enterKeyHint="send"/>
      <button className="send-button" type="submit" disabled={!message.trim()} aria-label="Enviar mensaje"><Send size={17}/></button>
     </form>
    </aside>}
    {theater&&(error||notice)&&<div className="theater-notice" role="status">{error||notice}<button aria-label="Cerrar aviso" onClick={()=>{setError('');setNotice('');}}><X size={15}/></button></div>}
   </div>
   {room?.media_key&&<ul className="readiness" aria-label="Película guardada por dispositivo">
    <li className="readiness-item">
     <span className="readiness-icon" data-ready={localReady}><Check size={15}/></span>
     <div><strong>Tú</strong><span>{localReady?'Guardada aquí':downloadProgress!==null?`Descargando · ${downloadProgress}%`:'Falta descargar'}</span></div>
    </li>
    {others.map(person=>{
     const ready=person.saved===room.media_key;
     return <li key={person.id} className="readiness-item">
      <span className="readiness-icon" data-ready={ready}><Check size={15}/></span>
      <div><strong>{person.name}</strong><span>{ready?'Película guardada':person.saving===room.media_key?'Descargando':'Pendiente de guardar'}</span></div>
     </li>;
    })}
    {others.length===0&&<li className="readiness-waiting">Esperando a tu compañía</li>}
   </ul>}
   {!connected&&data&&<p className="room-offline" role="status"><WifiOff size={15}/>Sin conexión a la sala</p>}
  </>}
  {!theater&&error&&<div className="error" role="alert">{error}<button aria-label="Cerrar error" onClick={()=>setError('')}><X size={17}/></button></div>}{!theater&&notice&&<div className="notice" role="status">{notice}</div>}
  <dialog ref={renameModal}><form onSubmit={e=>{e.preventDefault();renameRoom();}}><div className="dialog-heading"><h2>Nombre de la sala</h2><button className="icon-button" type="button" aria-label="Cerrar" onClick={()=>renameModal.current?.close()}><X size={18}/></button></div><label className="sr" htmlFor="room-title">Nombre de la sala</label><input id="room-title" value={titleDraft} onChange={e=>setTitleDraft(e.target.value)} maxLength={60} required autoFocus/><button className="primary" type="submit" disabled={!titleDraft.trim()}>Guardar</button></form></dialog>
  <dialog ref={profileModal} onCancel={e=>{if(!name.trim())e.preventDefault();}}><form onSubmit={e=>{e.preventDefault();if(profileDraft.trim()){saveName(profileDraft.trim());setNeedsProfile(false);}}}><h2>Tu nombre</h2><label className="sr" htmlFor="profile-name">Tu nombre</label><input id="profile-name" value={profileDraft} onChange={e=>setProfileDraft(e.target.value)} maxLength={30} required autoFocus autoComplete="nickname"/><button className="primary" type="submit" disabled={!profileDraft.trim()}>Entrar</button><a className="back" href={base()}>Volver</a></form></dialog>
  <dialog ref={settings}><div className="dialog-heading"><h2>Personalizar</h2><button className="icon-button" aria-label="Cerrar personalización" onClick={()=>settings.current?.close()}><X size={18}/></button></div><label>Tu nombre<input value={name} maxLength={30} onChange={e=>saveName(e.target.value)}/></label><label>Ambiente<select value={theme} onChange={e=>setTheme(e.target.value)}><option value="cafe">Grafito</option><option value="oliva">Oliva</option><option value="noche">Noche</option></select></label><label className="switch-row"><span>Reacciones en pantalla</span><input type="checkbox" checked={reactions} onChange={e=>setReactions(e.target.checked)}/></label>{room?.media_key&&<div className="settings-movie"><span>{movieName}</span><div><label className={`file-button secondary ${working?'disabled':''}`}><HardDrive size={16}/>Usar archivo local<input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" disabled={working} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;settings.current?.close();try{setHashProgress(0);const fingerprint=await fileFingerprint(file,setHashProgress);setHashProgress(null);if(file.size!==room.size||fingerprint!==room.fingerprint)throw new Error('Este archivo no coincide con la película de la sala.');await saveLocal(file);}catch(error:any){setHashProgress(null);setError(error.message);}}}/></label><button className="quiet" disabled={working} onClick={async()=>{if(confirm('¿Eliminar la copia local de este dispositivo?')){await removeSaved(room.media_key);setSaved(undefined);settings.current?.close();}}}>Liberar espacio local</button><button className="quiet danger" disabled={working} onClick={()=>{settings.current?.close();remove();}}><Trash2 size={14}/>Eliminar película de la sala</button></div></div>}</dialog>
  {!id&&<footer><a href="https://alannloezaa.github.io/nailong-fm/" target="_blank" rel="noreferrer">Nailong FM ↗</a></footer>}
 </main>;
}
