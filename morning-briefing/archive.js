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
function render() {
  const status=document.querySelector('#status'), list=document.querySelector('#episodes');
  const recent=visibleEpisodes(episodes);
  status.textContent=recent.length ? '' : 'No episodes have been published in the last seven days.';
  list.replaceChildren();
  for(const e of recent) {
    const path='./episodes/'+e.date, card=node('article','','episode');
    const row=node('p','','meta'), date=node('time',displayFormat.format(new Date(e.date+'T00:00:00Z')));
    date.dateTime=e.date; row.append(date,' · '+Math.floor(e.seconds/60)+':'+String(e.seconds%60).padStart(2,'0'));
    const audio=node('audio');audio.controls=true;audio.preload='none';audio.src=path+'.mp3';audio.setAttribute('aria-label','Play '+date.textContent+' briefing');
    audio.addEventListener('play',()=>list.querySelectorAll('audio').forEach(a=>{if(a!==audio)a.pause()}));
    const links=node('div','','links'), transcript=node('a','Transcript & sources'), download=node('a','Download MP3');
    transcript.href=path+'.txt';download.href=audio.getAttribute('src');download.download='';
    links.append(transcript,download);
    card.append(row,node('h2',e.title),node('p',e.description,'description'),audio,links);list.append(card);
  }
}
let episodes=[],loaded=false,renderedDay='';
async function reload() {
  try {
    const r=await fetch('./episodes.json',{cache:'no-store'});
    if(!r.ok)throw Error('Unavailable');
    const index=await r.json();
    if(index.version!==1 || !Array.isArray(index.episodes))throw Error('Invalid episode index');
    renderedDay=windowDays(new Date())[1]; episodes=index.episodes; loaded=true; render();
  } catch {
    if(loaded){render();return;}
    document.querySelector('#status').textContent='Episodes could not be loaded. Try refreshing this page.';
  }
}
if(typeof document!=='undefined'){
  reload();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)reload();});
  setInterval(()=>{if(!document.hidden && renderedDay!==windowDays(new Date())[1])reload();},60000);
}
