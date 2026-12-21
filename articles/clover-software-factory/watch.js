const $=id=>document.getElementById(id);
const positionKey='feed-me-watch-clover-v1';
const source='https://clover.security/blog/how-clover-runs-its-own-software-factory/';
const audioPath='./narration.mp3';
const aud=$('audio'),caption=$('caption'), chapters=$('chapters');
const el=(tag,s='',classes='')=>{const x=document.createElement(tag);x.textContent=s;x.className=classes;return x};
const latest=(items,t,get)=>{let l=0,r=items.length;while(l<r){const m=(l+r)>>>1;if(get(items[m])<=t)l=m+1;else r=m;}return l-1;};
let data,slide=-2,cue=-2,word=-2,spans=[],frame=0,savedAt=0;
const stamp=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const tile=(a,b)=>{const q=el('div','','tile');q.append(el('strong',a),el('p',b));return q};
function photo(p){
 if(!p || !/^https:\/\//.test(p.src??'') || !/^https:\/\//.test(p.source??'') || !p.alt || !p.credit)return null;
 const f=el('figure','','photo'),img=el('img');img.alt=p.alt;img.src=p.src;img.referrerPolicy='no-referrer';img.decoding='async';
 const fc=el('figcaption');fc.append((p.caption||'File photo')+' · ');const a=el('a',p.credit);a.href=p.source;a.target='_blank';a.rel='noopener noreferrer';fc.append(a);
 if(p.license){fc.append(' · ');if(/^https:\/\//.test(p.licenseUrl??'')){const lic=el('a',p.license);lic.href=p.licenseUrl;lic.target='_blank';lic.rel='noopener noreferrer';fc.append(lic);}else fc.append(p.license);}
 img.addEventListener('error',()=>{img.hidden=true;f.classList.add('photo-missing');},{once:true});f.append(img,fc);return f;
}
function diagram(s){
 const g=el('div','',s.layout==='lanes'?'diagram-grid lanes':'diagram-grid');
 g.setAttribute('role','group');g.setAttribute('aria-label',s.sub||s.title);
 for(const [i,p] of s.panels.entries()){
  const col=el('section','','diagram-panel '+(i%3===1?'contrast':''));
  col.append(el('h3',p.label));
  for(const [j,n] of p.nodes.entries()){
   if(j){const down=el('span','↓','diagram-arrow');down.setAttribute('aria-hidden','true');col.append(down);}
   const layer=el('div','','diagram-node'+(n.boundary?' boundary':''));layer.append(el('strong',n.title));
   if(n.detail)layer.append(el('span',n.detail));
   if(n.pills?.length){const tags=el('div','','pills');for(const tag of n.pills)tags.append(el('span',tag));layer.append(tags);}
   col.append(layer);
  }
  if(p.footer)col.append(el('p',p.footer,'diagram-footer'));g.append(col);
 }
 return g;
}

function locator(m){
 if(!m?.title||!Array.isArray(m.paths)||!Array.isArray(m.points)||!m.points.length)return null;
 const f=el('figure','','locator');
 const svgEl=(tag,attrs={},value)=>{const x=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);if(value!==undefined)x.textContent=value;return x;};
 const svg=svgEl('svg',{viewBox:'0 0 360 190','aria-hidden':'true'});
 for(const d of m.paths)if(typeof d==='string'&&/^[MLZ0-9, -]+$/.test(d))svg.append(svgEl('path',{d,'fill-rule':'evenodd',class:m.disputed?'locator-land disputed':'locator-land'}));
 const list=el('ol','','locator-labels');
 for(const [i,p] of m.points.entries()){
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>360||p.y<0||p.y>190||!p.label)continue;
  svg.append(svgEl('circle',{cx:p.x,cy:p.y,r:10}),svgEl('text',{x:p.x,y:p.y+4,'text-anchor':'middle'},i+1));
  list.append(el('li',p.label));
 }
 if(!list.childElementCount)return null;
 const c=el('figcaption');c.append(el('strong',m.title),list);
 if(m.note)c.append(el('p',m.note));
 c.append(el('small','Locator only · Natural Earth outlines'+(m.disputed?' · Boundaries are generalized and do not imply recognition.':'') ));
 f.append(svg,c);return f;
}

function linkedCoverage(items){
 const links=(Array.isArray(items)?items:[]).slice(0,4).filter(p=>p&&typeof p.label==='string'&&p.label.trim()&&/^https:\/\//.test(p.url??''));
 if(!links.length)return null;
 const tray=el('section','','coverage-links');tray.setAttribute('aria-label','Publisher coverage');
 tray.append(el('strong','View publisher coverage'));
 for(const item of links){const a=el('a',item.label);a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';tray.append(a);}
 return tray;
}
function validChart(s){
 return typeof s.chartSource==='string' && /^https:\/\//.test(s.chartSource) &&
  Array.isArray(s.bars) && s.bars.length>0 &&
  s.bars.every(pair=>Array.isArray(pair) && pair.length===2 &&
   typeof pair[0]==='string' && pair[0].trim() && Number.isFinite(pair[1]) && pair[1]>=0 && pair[1]<=100);
}
function drawCounts(s){
 const block=el('section','','counts'),track=el('div','','count-track'),legend=el('ul','','count-key');
 track.setAttribute('aria-hidden','true');
 const colors=['#82e1c5','#86a5ff','#ffd277','#f694a9','#c2a3ed'];
 for(const [i,[label,n]] of s.values.entries()){
  const color=colors[i%colors.length];const bar=el('span');bar.style.flex=String(n);bar.style.background=color;track.append(bar);
  const li=el('li'),sw=el('span','','swatch');sw.style.background=color;sw.setAttribute('aria-hidden','true');
  li.append(sw,el('strong',String(n)),el('span',label));legend.append(li);
 }
 block.append(track,legend);return block;
}
function draw(s,i){
 $('section').textContent=s.section;$('topic').textContent=s.title;$('sub').textContent=s.sub;
 $('slidecount').textContent=' / '+(i+1)+' of '+data.slides.length;chapters.value=String(i);$('prev').disabled=i===0;$('next').disabled=i===data.slides.length-1;
 const v=$('visual');
 if(s.kind==='counts' && s.values?.length){const g=el('div','','cards');for(const [a,b] of s.cards)g.append(tile(a,b));v.replaceChildren(drawCounts(s),g);}
 else if(s.kind==='flow' && s.panels?.length){v.replaceChildren(diagram(s));}
 else if(s.kind==='chart' && validChart(s)){
  const g=el('div','','chart');
  for(const [name,val] of s.bars){const row=el('div');const b=el('div',val+'%','bar');b.style.width=Math.max(0,Math.min(100,val))+'%';row.append(el('strong',name),b);g.append(row)}
  const source=el('a','Chart source');source.href=s.chartSource;source.target='_blank';source.rel='noopener noreferrer';g.append(source);
  v.replaceChildren(g);
 }else{
  const dia=s.kind==='isolation';const g=el('div','','cards'+(dia?' diagram':''));
  const cards=dia&&s.cards.length===0?[['STANDARD PODS','Pod A + Pod B → shared host kernel'],['SANDBOXED POD','Pod → utility VM → separate guest kernel']]:(Array.isArray(s.cards)?s.cards:[]);
  for(const [a,b] of cards)g.append(tile(a,b));
  if(s.kind==='chart'&&!g.childElementCount)g.append(tile('CHART UNAVAILABLE','No verified chart data is available for this story.'));
  const pic=photo(s.photo);
  const maps=(Array.isArray(s.maps)?s.maps:[]).slice(0,3).map(locator).filter(Boolean);
  const coverage=linkedCoverage(s.coverage);
  if(maps.length||coverage){
   const media=el('div','','slide-media'+(maps.length&&(pic||coverage)?' with-photo':''));
   if(pic||coverage){const photos=el('div','','media-story');if(pic)photos.append(pic);if(coverage)photos.append(coverage);media.append(photos);}
   if(maps.length){const shelf=el('div','','locator-shelf');shelf.append(...maps);media.append(shelf);}
   v.replaceChildren(media,g);
  }else if(pic){const grid=el('div','','photo-grid');grid.append(pic,g);v.replaceChildren(grid);}else v.replaceChildren(g);
 }
}
function sync(){
 const t=aud.currentTime, i=Math.max(0,latest(data.slides,t,x=>x.t));
 if(i!==slide){draw(data.slides[i],i);slide=i;}
 let j=latest(data.cues,t,x=>x[0]);if(j>=0&&t>=data.cues[j][1])j=-1;
 if(j!==cue){cue=j;word=-2;spans=[];caption.replaceChildren();$('speaker').textContent='';
  if(j>=0){const c=data.cues[j];$('speaker').textContent=c[2];spans=c[3].map((w,k)=>{const s=el('span',w[1]);if(k)caption.append(' ');caption.append(s);return s;});}
 }
 if(cue>=0){const k=latest(data.cues[cue][3],t,x=>x[0]);if(k!==word){spans[word]?.classList.remove('spoken');spans[k]?.classList.add('spoken');word=k;}}
}
function loop(){sync();frame=aud.paused?0:requestAnimationFrame(loop);}
function save(){try{localStorage.setItem(positionKey,String(aud.ended?0:aud.currentTime));}catch{}}
async function start(){
 const r=await fetch('./timeline.json',{cache:'no-cache'});if(!r.ok)throw Error();data=await r.json();
 if(data.version!==1||!data.slides?.length||!data.cues?.length)throw Error();
 $('title').textContent=data.title;
 $('listen').href=audioPath;$('transcript').href=source;
 chapters.replaceChildren(...data.slides.map((s,i)=>{const o=el('option',stamp(s.t)+' · '+s.title);o.value=i;return o}));
 const go=i=>{if(i>=0&&i<data.slides.length){aud.currentTime=data.slides[i].t;sync();save();}};
 chapters.addEventListener('change',()=>go(Number(chapters.value)));
 $('prev').addEventListener('click',()=>go(slide-1));$('next').addEventListener('click',()=>go(slide+1));
 for(const ev of ['pause','seeking','seeked','ended','loadedmetadata','timeupdate'])aud.addEventListener(ev,()=>{sync();if(ev==='timeupdate'&&Math.abs(aud.currentTime-savedAt)>4){save();savedAt=aud.currentTime;}else if(['pause','seeked','ended'].includes(ev))save();});
 aud.addEventListener('loadedmetadata',()=>{try{const t=Number(localStorage.getItem(positionKey));if(t>1&&t<aud.duration-5&&!aud.currentTime)aud.currentTime=t;}catch{}},{once:true});
 aud.addEventListener('play',()=>{if(!frame)frame=requestAnimationFrame(loop);});
 aud.addEventListener('error',()=>{$('error').textContent='Audio could not load. Try the Open MP3 link or reload.';});
 aud.src=audioPath;$('error').textContent='';$('player').hidden=false;sync();
}
start().catch(()=>{$('error').textContent='The slide timeline could not load. You can still open the MP3.';});
