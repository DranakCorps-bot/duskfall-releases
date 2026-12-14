// Build the hourly public artifact. No client identifiers or private game files.
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const root=resolve(process.argv[2]||'docs');
const repo='DranakCorps-bot/duskfall-releases';
const worker='https://duskfall-telemetry.eqbuddy-telemetry.workers.dev';
const now=Math.floor(Date.now()/1000);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const recent=n=>integer(n)&&n<=now+300&&now-n<21600;
const groups=['hero','weapon','tool','pair','foe'];

async function read(url, headers={}) {
  const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
}
async function downloads(){
  const seen=new Set(),found=new Set(),totals={zip:0,game:0};
  const headers={Accept:'application/vnd.github+json'};
  if(process.env.GH_TOKEN)headers.Authorization='Bearer '+process.env.GH_TOKEN;
  for(let i=1;i<=50;i++){
    const rows=await read('https://api.github.com/repos/'+repo+'/releases?per_page=100&page='+i,headers);
    if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid releases');
    for(const r of rows){
      if(r.draft||r.prerelease)continue;
      if(r.draft!==false||r.prerelease!==false||!Array.isArray(r.assets))throw Error('Invalid release');
      for(const a of r.assets){
        const type=a.name==='Duskfall-Windows.zip'?'zip':a.name==='Duskfall.game'?'game':null;
        if(!type||seen.has(a.id))continue;
        if(!integer(a.id)||!integer(a.download_count))throw Error('Invalid count');
        seen.add(a.id);found.add(type);
        totals[type]+=a.download_count;
      }
    }
    if(rows.length<100){
      if(found.size!==2)throw Error('Missing downloads');
      return totals;
    }
  }
  throw Error('Incomplete download list');
}
function select(type,data){
  if(type==='downloads'&&integer(data?.zip)&&integer(data.game))return {zip:data.zip,game:data.game};
  if(type==='hours'&&(data?.hours===null||integer(data?.hours)))return {hours:data.hours};
  if(type==='community'&&data?.totals){
    const result={totals:{}};
    for(const key of ['kills','runs','wins','deaths']){
      const n=data.totals[key];
      if(integer(n)&&n>=5)result.totals[key]=n;
    }
    for(const key of groups){
      if(!Array.isArray(data[key]))throw Error('Missing category');
      result[key]=data[key].slice(0,3).filter(row=>integer(row?.count)&&row.count>=5&&
        typeof row.name==='string'&&/^[\p{L}\p{N} +.'’–-]{1,70}$/u.test(row.name))
        .map(({name,count})=>({name,count}));
    }
    return result;
  }
  throw Error('Missing totals');
}
const old=await read('https://dranakcorps-bot.github.io/duskfall-releases/live.json').catch(()=>null);
const snapshot={};
async function update(key,source){
  try{
    const values=select(key,await source());
    snapshot[key]={asOf:now,...values};
    console.log(key+' refreshed');
  }catch{
    console.warn('::warning::Could not refresh '+key);
    const prior=old?.[key];
    if(recent(prior?.asOf)){
      try{snapshot[key]={asOf:prior.asOf,...select(key,prior)}}catch{}
    }
  }
}
await Promise.all([
  update('downloads',downloads),
  update('hours',()=>read(worker+'/stats')),
  update('community',()=>read(worker+'/community'))
]);
if(!Object.keys(snapshot).length)throw Error('No recent data, retaining the deployed site.');
// Bake the download numbers into HTML for readers without JavaScript as well.
const d=snapshot.downloads;
if(d){
  const file=resolve(root,'index.html');
  let html=await readFile(file,'utf8');
  const clock=new Date(d.asOf*1000).toISOString().slice(0,16).replace('T',' ')+' UTC';
  if(d.asOf>=Number(html.match(/data-snapshot="(\d+)"/)?.[1]||0)){
    html=html.replace(/data-snapshot="\d+">[^<]*/, 'data-snapshot="'+d.asOf+'">Downloads · '+clock);
    for(const [id,n] of [['zip-count',d.zip],['package-count',d.game]]){
      html=html.replace(new RegExp('id="'+id+'">[0-9,]+'), 'id="'+id+'">'+n.toLocaleString('en-US'));
    }
    await writeFile(file,html);
  }
}
await writeFile(resolve(root,'live.json'),JSON.stringify(snapshot)+'\n');
