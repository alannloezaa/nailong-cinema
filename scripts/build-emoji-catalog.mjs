import {writeFile,mkdir} from 'node:fs/promises';
const sources=['https://unicode.org/Public/emoji/latest/emoji-test.txt','https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-annotations-full/annotations/es/annotations.json','https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-annotations-derived-full/annotationsDerived/es/annotations.json'];
const data=await Promise.all(sources.map(async u=>{const r=await fetch(u);if(!r.ok)throw new Error(`${r.status}: ${u}`);return r.text();}));
const labels=Object.assign({},JSON.parse(data[1]).annotations?.annotations,JSON.parse(data[2]).annotationsDerived?.annotations);
const normalized=new Map(Object.entries(labels).map(([k,v])=>[k.replace(/\uFE0F/g,''),v]));
let group='';const emojis=[];
for(const line of data[0].split('\n')){if(line.startsWith('# group: ')){group=line.slice(9);continue;}const m=/^([0-9A-F ]+)\s*;\s*(fully-qualified|component)\s*#\s*(\S+)\s+E[\d.]+\s+(.+)$/.exec(line);if(!m)continue;const emoji=String.fromCodePoint(...m[1].trim().split(/\s+/).map(x=>parseInt(x,16))),label=labels[emoji]||normalized.get(emoji.replace(/\uFE0F/g,''));emojis.push({e:emoji,l:label?.tts?.[0]||m[4],k:[...(label?.default||[]),m[4]].join(' '),g:group});}
const version=/# Version: (.+)/.exec(data[0])?.[1];await mkdir('public',{recursive:true});await writeFile('public/emoji-catalog.json',JSON.stringify({version,emojis}));
await writeFile('public/emoji-data-license.txt',`Emoji data from Unicode and Unicode CLDR. Sources: ${sources.join(' ; ')}\nCopyright Unicode, Inc. Licensed under Unicode License V3: https://www.unicode.org/license.txt\n`);
console.log(JSON.stringify({version,count:emojis.length,spanishLabels:Object.keys(labels).length}));
