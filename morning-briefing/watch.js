const $=id=>document.getElementById(id);
const date=new URLSearchParams(location.search).get('date');
const aud=$('audio'),caption=$('caption'), chapters=$('chapters');
const el=(tag,s='',classes='')=>{const x=document.createElement(tag);x.textContent=s;x.className=classes;return x};
const latest=(items,t,get)=>{let l=0,r=items.length;while(l<r){const m=(l+r)>>>1;if(get(items[m])<=t)l=m+1;else r=m;}return l-1;};
let data,slide=-2,cue=-2,word=-2,spans=[],frame=0,savedAt=0;
const stamp=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const tile=(a,b)=>{const q=el('div','','tile');q.append(el('strong',a),el('p',b));return q};
function draw(s,i){
 $('section').textContent=s.section;$('topic').textContent=s.title;$('sub').textContent=s.sub;
 $('slidecount').textContent=' / '+(i+1)+' of '+data.slides.length;chapters.value=String(i);
 const v=$('visual');
 if(s.kind==='chart'){
  const g=el('div','','chart');
  for(const [name,val] of (s.bars??[['Correct answers',51],['Random guessing',33]])){const row=el('div');const b=el('div',val+'%','bar');b.style.width=Math.max(0,Math.min(100,val))+'%';row.append(el('strong',name),b);g.append(row)}
  v.replaceChildren(g);
 }else{
  const dia=s.kind==='isolation';const g=el('div','','cards'+(dia?' diagram':''));
  const cards=dia&&s.cards.length===0?[['STANDARD PODS','Pod A + Pod B → shared host kernel'],['SANDBOXED POD','Pod → utility VM → separate guest kernel']]:s.cards;
  for(const [a,b] of cards)g.append(tile(a,b));v.replaceChildren(g);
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
function save(){try{localStorage.setItem('brief-watch-'+date,String(aud.ended?0:aud.currentTime));}catch{}}
async function start(){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date??''))throw Error();
 const r=await fetch('./watch-data/'+date+'.json');if(!r.ok)throw Error();data=await r.json();
 if(data.date!==date || data.version!==1 || !data.slides?.length || !data.cues?.length)throw Error();
 $('title').textContent=data.title;const path='./episodes/'+date;
 $('listen').href=path+'.mp3';$('transcript').href=path+'.txt';
 chapters.replaceChildren(...data.slides.map((s,i)=>{const o=el('option',stamp(s.t)+' · '+s.title);o.value=i;return o}));
 chapters.addEventListener('change',()=>{aud.currentTime=data.slides[Number(chapters.value)].t;sync();save();});
 for(const ev of ['pause','seeking','seeked','ended','loadedmetadata','timeupdate'])aud.addEventListener(ev,()=>{sync();if(ev==='timeupdate'&&Math.abs(aud.currentTime-savedAt)>4){save();savedAt=aud.currentTime;}else if(['pause','seeked','ended'].includes(ev))save();});
 aud.addEventListener('loadedmetadata',()=>{try{const t=Number(localStorage.getItem('brief-watch-'+date));if(t>1&&t<aud.duration-5&&!aud.currentTime)aud.currentTime=t;}catch{}},{once:true});
 aud.addEventListener('play',()=>{if(!frame)frame=requestAnimationFrame(loop);});
 aud.addEventListener('error',()=>{$('error').textContent='Audio could not load. Try the Listen only link or reload.';});
 aud.src=path+'.mp3';$('error').textContent='';$('player').hidden=false;sync();
}
start().catch(()=>{$('error').textContent='This episode does not have a Watch presentation yet. The audio is available in the archive.';});
