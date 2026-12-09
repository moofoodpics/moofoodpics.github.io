// A small local tool for re-rating every review, one at a time.
// Run: npm run rate, then open http://localhost:4330
// It writes the new score and notes straight into src/content/reviews/<name>.md,
// and remembers which ones you've done in scripts/data/rating-progress.json.
import {createServer} from 'node:http';
import {readFileSync, writeFileSync, readdirSync, existsSync} from 'node:fs';
import {extname} from 'node:path';

const root = new URL('../', import.meta.url);
const reviewsDir = new URL('src/content/reviews/', root);
const progressFile = new URL('scripts/data/rating-progress.json', root);
const cities = Object.fromEntries(JSON.parse(readFileSync(new URL('src/data/cities.json', root), 'utf8')).map(c => [c.id, c.name]));
const PORT = Number(process.env.PORT ?? 4330);

const progress = () => existsSync(progressFile) ? JSON.parse(readFileSync(progressFile, 'utf8')) : {done: {}};

// Frontmatter here is one "key: JSON value" per line, which is how the importer and sync write it.
function parse(id) {
  const text = readFileSync(new URL(`${id}.md`, reviewsDir), 'utf8');
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return null;
  const data = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const raw = line.slice(i + 1).trim();
    try { data[line.slice(0, i).trim()] = JSON.parse(raw); } catch { data[line.slice(0, i).trim()] = raw.replace(/^['"]|['"]$/g, ''); }
  }
  return {front: m[1], data, body: m[2].trim()};
}

function list() {
  const done = progress().done;
  return readdirSync(reviewsDir).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3)).map(id => {
    const r = parse(id);
    if (!r) return null;
    const d = r.data;
    return {id, title: d.title, city: cities[d.city] ?? d.city, date: String(d.date ?? ''), type: d.type ?? 'food',
      score: d.score == null ? '' : String(d.score), images: d.images ?? [], instagram: d.instagram ?? '', notes: r.body,
      done: Boolean(done[id]), was: done[id]?.was ?? null};
  }).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
}

function save(id, score, notes) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error('Bad review name');
  const r = parse(id);
  if (!r) throw new Error('Could not read that review');
  score = String(score ?? '').trim();
  if (score && !(/^\d{1,2}(\.\d+)?$/.test(score) && +score <= 10)) throw new Error('Score must be a number from 0 to 10');
  const line = `score: ${score ? JSON.stringify(score) : 'null'}`;
  const front = /^score:.*$/m.test(r.front) ? r.front.replace(/^score:.*$/m, line) : `${r.front}\n${line}`;
  writeFileSync(new URL(`${id}.md`, reviewsDir), `---\n${front}\n---\n\n${String(notes ?? '').trim()}\n`);
  const p = progress();
  p.done[id] = {was: p.done[id]?.was ?? (r.data.score == null ? null : String(r.data.score)), at: new Date().toISOString()};
  writeFileSync(progressFile, JSON.stringify(p, null, 2) + '\n');
}

const TYPES = {'.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png'};

createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); return res.end(PAGE); }
    if (req.method === 'GET' && url.pathname === '/api/reviews') { res.writeHead(200, {'content-type': 'application/json'}); return res.end(JSON.stringify(list())); }
    if (req.method === 'GET' && url.pathname.startsWith('/food/')) {
      const file = new URL(`public${decodeURIComponent(url.pathname)}`, root);
      if (!url.pathname.includes('..') && existsSync(file)) { res.writeHead(200, {'content-type': TYPES[extname(url.pathname)] ?? 'application/octet-stream'}); return res.end(readFileSync(file)); }
    }
    if (req.method === 'POST' && url.pathname === '/api/save') {
      let body = '';
      req.on('data', c => (body += c));
      req.on('end', () => {
        try { const {id, score, notes} = JSON.parse(body); save(id, score, notes); res.writeHead(200, {'content-type': 'application/json'}); res.end('{"ok":true}'); }
        catch (e) { res.writeHead(400, {'content-type': 'application/json'}); res.end(JSON.stringify({error: e.message})); }
      });
      return;
    }
    res.writeHead(404); res.end('Not found');
  } catch (e) { res.writeHead(500); res.end(e.message); }
}).listen(PORT, '127.0.0.1', () => console.log(`Rating tool: http://localhost:${PORT}`));

const PAGE = /* html */ `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Re-rate · moofoodpics</title>
<style>
:root{--bg:#f2ede3;--bg2:#e9e2d4;--fg:#1c1a16;--fg2:#4a463e;--mu:#857e70;--line:rgb(28 26 22/.12);--ac:#b4532f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 "IBM Plex Mono",ui-monospace,Menlo,monospace}
header{display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:14px 24px;border-bottom:1px solid var(--line)}
header b{font-weight:500}header .sp{flex:1}select,button,input,textarea{font:inherit;color:inherit}
select,button{background:none;border:1px solid var(--line);padding:5px 10px;cursor:pointer}button:hover{border-color:var(--fg)}
.bar{height:3px;background:var(--line)}.bar i{display:block;height:100%;background:var(--ac);transition:width .3s}
main{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:32px;padding:24px;height:calc(100svh - 60px)}
.pics{display:flex;flex-direction:column;gap:8px;min-height:0}.big{flex:1;min-height:0;background:var(--bg2);display:grid;place-items:center}
.big img{max-width:100%;max-height:100%;object-fit:contain}.thumbs{display:flex;gap:6px;overflow-x:auto}
.thumbs img{width:56px;height:72px;object-fit:cover;opacity:.55;cursor:pointer}.thumbs img.on{opacity:1;outline:1px solid var(--fg)}
.side{display:flex;flex-direction:column;gap:14px;min-height:0;overflow:auto}
h1{font:300 34px/1.1 "IBM Plex Serif",Georgia,serif;margin:0}.meta{color:var(--mu);font-size:12px}
.meta a{color:inherit}.tag{display:inline-block;border:1px solid var(--line);padding:0 6px;margin-left:6px}
label{font-size:12px;color:var(--mu);display:block;margin-bottom:6px}
.score{font:300 44px/1 "IBM Plex Mono",monospace;width:180px;background:none;border:0;border-bottom:1px solid var(--fg);color:var(--ac);padding:4px 0}
.score:focus,textarea:focus{outline:none;border-color:var(--ac)}
.was{font-size:12px;color:var(--mu);margin-top:6px}
textarea{width:100%;min-height:150px;background:none;border:1px solid var(--line);padding:10px;font:15px/1.6 "IBM Plex Serif",Georgia,serif;resize:vertical}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.save{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.err{color:#a32d2d;font-size:12px;min-height:18px}.keys{font-size:11px;color:var(--mu)}
.hist{display:flex;align-items:flex-end;gap:4px;height:46px}.hist div{flex:1;background:var(--ac);opacity:.75;min-height:1px}
.hl{display:flex;gap:4px;font-size:10px;color:var(--mu)}.hl span{flex:1;text-align:center}
.empty{color:var(--mu);padding:60px}
@media(max-width:800px){main{grid-template-columns:1fr;height:auto}.big{height:50svh}}
</style></head><body>
<header><b>Re-rate</b><span id="count"></span><span class="sp"></span>
<select id="type"><option value="food">Food</option><option value="cafe">Cafés</option><option value="">Everything</option></select>
<select id="show"><option value="todo">Not re-rated yet</option><option value="all">All</option><option value="done">Already re-rated</option></select>
<select id="order"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="high">Highest old score</option><option value="low">Lowest old score</option></select>
</header><div class="bar"><i id="prog"></i></div>
<main id="main"></main>
<script>
let all=[],items=[],i=0,img=0;
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function load(keep){all=await (await fetch('/api/reviews')).json();filter(keep)}
function filter(keep){
  const t=$('#type').value,s=$('#show').value,o=$('#order').value,cur=items[i]?.id;
  items=all.filter(r=>(!t||r.type===t)&&(s==='all'||(s==='done')===r.done));
  const n=r=>r.was??r.score;items.sort((a,b)=>o==='new'?b.date.localeCompare(a.date):o==='old'?a.date.localeCompare(b.date):o==='high'?(+n(b)||-1)-(+n(a)||-1):(+n(a)||99)-(+n(b)||99));
  i=keep&&cur?Math.max(0,items.findIndex(r=>r.id===cur)):0;img=0;render()}
function hist(){
  const pool=all.filter(r=>r.done&&r.score!==''&&(!$('#type').value||r.type===$('#type').value)),b=Array(11).fill(0);
  pool.forEach(r=>b[Math.min(10,Math.floor(+r.score))]++);const mx=Math.max(1,...b);
  return '<div><label>Your new scores so far ('+pool.length+')</label><div class="hist">'+b.map(v=>'<div style="height:'+(v/mx*100)+'%" title="'+v+'"></div>').join('')+'</div><div class="hl">'+b.map((_,k)=>'<span>'+k+'</span>').join('')+'</div></div>'}
function render(){
  const pool=all.filter(r=>!$('#type').value||r.type===$('#type').value),d=pool.filter(r=>r.done).length;
  $('#count').textContent=d+' of '+pool.length+' re-rated';$('#prog').style.width=(pool.length?d/pool.length*100:0)+'%';
  const r=items[i];
  if(!r){$('#main').innerHTML='<p class="empty">Nothing left here. Switch the filter to see the rest.</p>';return}
  const pics=r.images.length?r.images:[];
  $('#main').innerHTML='<div class="pics"><div class="big">'+(pics.length?'<img src="'+esc(pics[img])+'" alt="">':'<span class="meta">No photo'+(r.instagram?' · <a target="_blank" href="'+esc(r.instagram)+'">open on Instagram</a>':'')+'</span>')+'</div>'+
  (pics.length>1?'<div class="thumbs">'+pics.map((p,k)=>'<img data-k="'+k+'" class="'+(k===img?'on':'')+'" src="'+esc(p)+'" alt="">').join('')+'</div>':'')+'</div>'+
  '<div class="side"><div class="meta">'+(i+1)+' / '+items.length+(r.done?'<span class="tag">re-rated</span>':'')+'</div>'+
  '<h1>'+esc(r.title)+'</h1><div class="meta">'+esc(r.city)+' · '+esc(r.date)+' · '+(r.type==='cafe'?'Café':'Food')+(r.instagram?' · <a target="_blank" href="'+esc(r.instagram)+'">Instagram</a>':'')+'</div>'+
  '<div><label for="score">Score out of 10</label><input id="score" class="score" inputmode="decimal" autocomplete="off" value="'+esc(r.score)+'"><div class="was">Was '+esc(r.was??(r.score||'not scored'))+'</div></div>'+
  '<div><label for="notes">Review</label><textarea id="notes" placeholder="What you ate, what stood out, would you go back">'+esc(r.notes)+'</textarea></div>'+
  '<div class="err" id="err"></div><div class="row"><button id="prev">← Back</button><button id="skip">Skip</button><button class="save" id="save">Save and next →</button></div>'+
  '<div class="keys">Enter in the score box saves and moves on. Shift+Enter in the review does the same. Esc skips.</div>'+hist()+'</div>';
  $('#score').focus();$('#score').select();
  document.querySelectorAll('.thumbs img').forEach(t=>t.onclick=()=>{img=+t.dataset.k;render()});
  $('#prev').onclick=()=>go(-1);$('#skip').onclick=()=>go(1);$('#save').onclick=save;
  $('#score').oninput=()=>$('#err').textContent='';
  $('#score').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save()}};
  $('#notes').onkeydown=e=>{if(e.key==='Enter'&&e.shiftKey){e.preventDefault();save()}};
}
function go(d){i=Math.min(Math.max(0,i+d),Math.max(0,items.length-1));img=0;render()}
async function save(){
  const r=items[i],score=$('#score').value.trim(),notes=$('#notes').value;
  if(score&&!(/^\\d{1,2}(\\.\\d+)?$/.test(score)&&+score<=10)){$('#err').textContent='Enter a number from 0 to 10, like 8.5';$('#score').focus();return}
  const res=await fetch('/api/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:r.id,score,notes})});
  if(!res.ok){$('#err').textContent=(await res.json()).error||'Could not save';return}
  const was=r.was??r.score;Object.assign(r,{score,notes,done:true,was});
  if($('#show').value==='todo'){items.splice(i,1);if(i>=items.length)i=Math.max(0,items.length-1)}else i=Math.min(i+1,items.length-1);
  img=0;render()}
document.addEventListener('keydown',e=>{if(e.key==='Escape')go(1)});
['#type','#show','#order'].forEach(s=>$(s).onchange=()=>filter());
load();
</script></body></html>`;
