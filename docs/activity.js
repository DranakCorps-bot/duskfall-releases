// The HTML keeps a dated snapshot if a request fails, times out or is rate limited.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const format = n => n.toLocaleString('en-US');
  function downloadBars(zip, game) {
    const max=Math.max(1,zip,game);
    for (const [id,n] of [['zip-count',zip],['package-count',game]]) {
      const total=byId(id).parentElement;
      total.classList.add('fileTotal');
      total.style.setProperty('--share',100*n/max+'%');
    }
  }

  const stamp=seconds=>new Date(seconds*1000).toISOString().slice(0,16).replace('T',' ')+' UTC';
  const cadence=10*60*1000;
  let lastCheck=0, busy=false;
  const fresh=entry=>Number.isSafeInteger(entry?.asOf)&&entry.asOf*1000<=Date.now()+300000&&Date.now()-entry.asOf*1000<21600000;
  const defaultNote=byId('hours-note').textContent;

  function showSnapshot(snapshot){
    const d=snapshot.downloads;
    const date=byId('download-date');
    if (fresh(d)&&d.asOf>=Number(date.dataset.snapshot)&&[d.zip,d.game].every(n=>Number.isSafeInteger(n)&&n>=0)){
      byId('zip-count').textContent=format(d.zip);
      byId('package-count').textContent=format(d.game);
      date.dataset.snapshot=String(d.asOf);
      date.textContent='Downloads · '+stamp(d.asOf);
      downloadBars(d.zip,d.game);
    }
    const h=snapshot.hours;
    const active=fresh(h)&&Number.isSafeInteger(h.hours)&&h.hours>=0;
    const hours=byId('play-hours');
    hours.classList.toggle('pending',!active);
    hours.textContent=active?(h.hours===0?'Under 1':format(h.hours)):'Unavailable';
    byId('hours-note').textContent=active?'Active playtime through '+stamp(h.asOf)+'. Menus and pauses are excluded.':defaultNote;
    byId('community-charts').replaceChildren();
    if (fresh(snapshot.community)) community(snapshot.community);
  }
  // No visitor, installation or hero filters. The service suppresses
  // small cohorts separately for each total and each ranked entry.
  function node(tag,cls,label) {
    const el=document.createElement(tag);
    el.className=cls;
    if (label!==undefined) el.textContent=label;
    return el;
  }
  function community(data) {
    if (!data?.totals) return;
    const wrap=byId('community-charts');
    const positive=n=>Number.isSafeInteger(n)&&n>0;
    const summary=node('dl','combatTotals');
    for (const [key,label] of Object.entries({runs:'Runs',kills:'Enemies defeated',wins:'Sector wins',deaths:'Deaths'})) {
      if (!positive(data.totals[key])) continue;
      const metric=node('div','');
      metric.append(node('dt','',label),node('dd','',format(data.totals[key])));
      summary.append(metric);
    }
    const grid=node('div','rankGrid');
    const groups={hero:'Top heroes',pair:'Matching pairs',weapon:'Weapons',tool:'Tools',foe:'Enemies defeated'};
    for (const [key,label] of Object.entries(groups)) {
      if (!Array.isArray(data[key])) continue;
      const rows=data[key].filter(r=>typeof r?.name==='string'&&r.name.length<=70&&positive(r.count)).slice(0,3);
      if (!rows.length) continue;
      const section=node('div','rankGroup rank-'+key);
      const head=node('h4','',label);
      head.append(node('span','',key==='foe'?'Kills':'Runs'));
      const list=node('ol','');
      const max=Math.max(...rows.map(r=>r.count));
      for (const {name,count} of rows) {
        const row=node('li','');
        row.style.setProperty('--share',100*count/max+'%');
        row.append(node('span','',name),node('b','',format(count)));
        list.append(row);
      }
      section.append(head,list);
      grid.append(section);
    }
    if (!summary.children.length && !grid.children.length) return;
    const title=node('h3','communityTitle','In the field');
    title.append(node('span','','Last 30 days · '+stamp(data.asOf)));
    wrap.replaceChildren(title);
    if (summary.children.length) wrap.append(summary);
    if (grid.children.length) wrap.append(grid);
    wrap.append(node('p','rankNote','Each entry requires five reporting installations. Gear counts once per run. Co-op kills count once per team.'));
  }

  // One same-origin snapshot for all panels. Pages publishes it hourly.
  // A visible tab checks for a newer copy every 10 minutes. Background tabs
  // do no work and catch up once on return. No identifier or account cookies.
  let latest={};
  async function refresh(){
    if(document.hidden||busy||Date.now()-lastCheck<cadence-1000)return;
    busy=true;
    lastCheck=Date.now();
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),8000);
    try {
      const response=await fetch('live.json',{credentials:'omit',cache:'no-cache',
        referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal});
      if(!response.ok)throw Error('Snapshot unavailable');
      const data=await response.json();
      for(const key of ['downloads','hours','community']){
        if(fresh(data[key])&&(!latest[key]||latest[key].asOf<=data[key].asOf))latest[key]=data[key];
      }
    } catch { /* Retain the last dated snapshot, respecting the six-hour cutoff. */ }
    finally {clearTimeout(timeout);busy=false}
    showSnapshot(latest);
  }
  const fromPage=id=>Number(byId(id).textContent.replace(/,/g,''));
  downloadBars(fromPage('zip-count'),fromPage('package-count'));
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pageshow',refresh);
  setInterval(refresh,cadence);
  refresh();
})();
