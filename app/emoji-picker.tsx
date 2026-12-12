'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronDown,Search,X} from 'lucide-react';
type Emoji={e:string;l:string;k:string;g:string};
let cached:Promise<Emoji[]>|undefined;
const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const groups:Record<string,string>={'Smileys & Emotion':'Caritas','People & Body':'Personas','Component':'Tonos y pelo','Animals & Nature':'Animales','Food & Drink':'Comida','Travel & Places':'Lugares','Activities':'Actividades','Objects':'Objetos','Symbols':'Símbolos','Flags':'Banderas'};
const quickReactions=[['😂','Risa'],['❤️','Corazón'],['😮','Sorpresa'],['👏','Aplausos'],['😍','Me encanta'],['🍿','Palomitas']];

export default function EmojiPicker({url,onSelect,onClose,onActivity}:{url:string;onSelect:(emoji:string)=>void;onClose:()=>void;onActivity:()=>void}){
 const [expanded,setExpanded]=useState(false),[all,setAll]=useState<Emoji[]>([]),[query,setQuery]=useState(''),[group,setGroup]=useState('Smileys & Emotion'),[limit,setLimit]=useState(42),[error,setError]=useState(false);const panel=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!expanded)return;let alive=true;cached??=fetch(url).then(async r=>{if(!r.ok)throw new Error('catalog');return ((await r.json()) as {emojis:Emoji[]}).emojis;}).catch(e=>{cached=undefined;throw e;});cached.then(data=>{if(alive)setAll(data);}).catch(()=>{if(alive)setError(true);});return()=>{alive=false;};},[url,expanded]);
 useEffect(()=>{const outside=(e:PointerEvent)=>{const target=e.target as Element;if(!panel.current?.contains(target)&&!target.closest('[data-emoji-trigger]'))onClose();};const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key,true);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key,true);};},[onClose]);
 const matches=useMemo(()=>{const q=normalize(query.trim());return all.filter(item=>q?normalize(`${item.e} ${item.l} ${item.k}`).includes(q):!group||item.g===group);},[all,group,query]);
 return <div id="room-reactions" ref={panel} className="emoji-panel" role="dialog" aria-label="Elegir reacción" onPointerDownCapture={onActivity} onKeyDownCapture={onActivity} onWheel={onActivity} onScrollCapture={onActivity}>
  <div className="chat-heading"><h2>Reacciones</h2><button className="player-button" aria-label="Cerrar reacciones" onClick={onClose}><X size={19}/></button></div>
  {!expanded ? <>
   <div className="emoji-grid quick-reactions">{quickReactions.map(([emoji,label])=><button key={emoji} aria-label={label} onClick={()=>onSelect(emoji)}>{emoji}</button>)}</div>
   <button className="emoji-more" onClick={()=>setExpanded(true)}>Más emojis</button>
  </> : <>
   <div className="emoji-search"><Search size={16}/><input aria-label="Buscar emoji" placeholder="Buscar emoji" value={query} onChange={e=>{setQuery(e.target.value);setLimit(42);}}/></div>
   {!query.trim()&&<div className="emoji-category">
    <select aria-label="Categoría de emojis" value={group} onChange={e=>{setGroup(e.target.value);setLimit(42);}}><option value="">Todos</option>{Object.entries(groups).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
    <ChevronDown size={16} aria-hidden="true"/>
   </div>}
   <div className="emoji-grid">{matches.slice(0,limit).map(item=><button key={item.e} title={item.l} aria-label={item.l} onClick={()=>onSelect(item.e)}>{item.e}</button>)}{!all.length&&<p>{error?'No se pudieron cargar. Cierra y vuelve a intentar.':'Cargando…'}</p>}{all.length>0&&!matches.length&&<p>Sin resultados.</p>}</div>
   {matches.length>limit&&<button className="emoji-more" onClick={()=>setLimit(limit+42)}>Ver más</button>}
  </>}
 </div>;
}
