const dayFormat = new Intl.DateTimeFormat('en', {timeZone:'Asia/Jerusalem', year:'numeric',month:'2-digit',day:'2-digit'});
const displayFormat = new Intl.DateTimeFormat('en', {dateStyle:'full',timeZone:'UTC'});
function windowDays(now) {
  const p = Object.fromEntries(dayFormat.formatToParts(now).map(({type,value})=>[type,value]));
  const last = Date.UTC(+p.year,+p.month-1,+p.day);
  return [new Date(last-6*86400000).toISOString().slice(0,10),new Date(last).toISOString().slice(0,10)];
}
function visibleEpisodes(episodes, now=new Date()) {
  const [first,last] = windowDays(now);
  const unique = new Map();
  for (const e of episodes) {
    if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || e.date<first || e.date>last || !Number.isInteger(e.seconds) || e.seconds<1 || typeof e.title!=='string' || typeof e.description!=='string') continue;
    unique.set(e.date,e);
  }
  return [...unique.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
function node(tag,text,cls) {
  const el = document.createElement(tag);
  if(text)el.textContent=text;
  if(cls)el.className=cls;
  return el;
}
const mounted=new Map();
let episodes=[], watchDates=new Set(), loaded=false, inFlight=false, renderedSignature='';
function makeEpisode(e,list) {
  const path='./episodes/'+e.date, card=node('article','','episode');
  const row=node('p','','meta'), date=node('time',displayFormat.format(new Date(e.date+'T00:00:00Z')));
  date.dateTime=e.date;
  const duration=node('span'), title=node('h2'), description=node('p','','description');
  row.append(date,duration);
  const audio=node('audio');
  audio.controls=true; audio.preload='none'; audio.src=path+'.mp3';
  audio.setAttribute('aria-label','Play '+date.textContent+' briefing');
  audio.addEventListener('play',()=>list.querySelectorAll('audio').forEach(a=>{if(a!==audio)a.pause()}));
  const links=node('div','','links'), transcript=node('a','Transcript & sources'), download=node('a','Download MP3');
  transcript.href=path+'.txt'; download.href=audio.getAttribute('src'); download.download='';
  const watch=node('a','Watch with captions');watch.href='./watch.html?date='+e.date;watch.hidden=!watchDates.has(e.date);
  links.append(watch,transcript,download);
  card.append(row,title,description,audio,links);
  return {card,title,description,duration,watch};
}
function render() {
  const recent=visibleEpisodes(episodes);
  const signature=JSON.stringify(recent.map(({date,title,description,seconds})=>[date,title,description,seconds,watchDates.has(date)]));
  if(signature===renderedSignature)return;
  renderedSignature=signature;
  const status=document.querySelector('#status'), list=document.querySelector('#episodes');
  status.textContent=recent.length ? '' : 'No episodes have been published in the last seven days.';
  const dates=new Set(recent.map(e=>e.date));
  for(const [date,entry] of mounted) {
    if(!dates.has(date)){entry.card.remove(); mounted.delete(date);}
  }
  let next=list.firstElementChild;
  for(const e of recent) {
    let entry=mounted.get(e.date);
    if(!entry) {
      entry=makeEpisode(e,list);
      mounted.set(e.date,entry);
      list.insertBefore(entry.card,next);
    } else {
      // Newest-first dates never reorder existing cards. Keep players mounted.
      next=entry.card.nextElementSibling;
    }
    entry.watch.hidden=!watchDates.has(e.date);
    const duration=' · '+Math.floor(e.seconds/60)+':'+String(e.seconds%60).padStart(2,'0');
    for(const [element,value] of [[entry.title,e.title],[entry.description,e.description],[entry.duration,duration]]) {
      if(element.textContent!==value)element.textContent=value;
    }
  }
}
async function reload() {
  if(inFlight)return;
  inFlight=true;
  try {
    const r=await fetch('./episodes.json',{cache:'no-store'});
    if(!r.ok)throw Error('Unavailable');
    const index=await r.json();
    if(index.version!==1 || !Array.isArray(index.episodes))throw Error('Invalid episode index');
    episodes=index.episodes; loaded=true; render();
    try {
      const wr=await fetch('./watch-index.json',{cache:'no-store'});
      if(wr.ok){const w=await wr.json();if(w.version===1&&Array.isArray(w.dates)){watchDates=new Set(w.dates);render();}}
    } catch {}
  } catch {
    if(loaded){render();return;}
    document.querySelector('#status').textContent='Episodes could not be loaded. Try refreshing this page.';
  } finally {inFlight=false;}
}
if(typeof document!=='undefined'){
  reload();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)reload();});
  setInterval(()=>{if(!document.hidden)reload();},120000);
}
