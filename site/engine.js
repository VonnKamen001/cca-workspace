export const SOURCES = ['Finviz', 'Macrotrends', 'Yahoo Finance', 'SEC Filings', 'Stock Analysis', 'Google Finance'];
export const METRICS = ['revenue','ebitda','net_income','enterprise_value','market_cap','net_debt','preferred_equity','minority_interest','shares','price'];
export const LABELS = {revenue:'Revenue',ebitda:'EBITDA',net_income:'Net income',enterprise_value:'Enterprise value',market_cap:'Market cap',net_debt:'Net debt',preferred_equity:'Preferred equity',minority_interest:'Minority interest',shares:'Shares outstanding',price:'Share price'};
const nonnegative = new Set(['revenue','enterprise_value','market_cap','preferred_equity','minority_interest','price']);
function validDate(value) { const date = new Date(value + 'T00:00:00Z'); return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(date.valueOf()) && date.toISOString().slice(0,10) === value; }
export function parseCSV(text) {
  const rows = []; let row = [], field = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i=0;i<text.length;i++) { const c=text[i]; if(c==='"') { if(quoted && text[i+1]==='"'){field+='"';i++;}else if(quoted || field==='') quoted=!quoted;else throw new Error('Unexpected quote in CSV.'); } else if(c===',' && !quoted){row.push(field);field='';}else if((c==='\n'||c==='\r') && !quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(v=>v.trim()))rows.push(row);row=[];field='';}else field+=c; }
  if(quoted)throw new Error('CSV contains an unclosed quote.');
  row.push(field);if(row.some(v=>v.trim()))rows.push(row);
  if(rows.length<2)throw new Error('Add at least one source snapshot beneath the header.');
  const headers=rows.shift().map(v=>v.trim().toLowerCase());
  if(new Set(headers).size!==headers.length)throw new Error('The CSV contains duplicate column names.');
  const required=['ticker','name','industry','source','as_of','period','currency'];
  for(const key of required)if(!headers.includes(key))throw new Error(`Missing required column: ${key}.`);
  if(rows.length>5000)throw new Error('Import at most 5,000 rows at a time.');
  const seen=new Set();
  return rows.map((values,index)=>{
    const at=`Row ${index+2}`; if(values.length!==headers.length)throw new Error(`${at}: column count does not match the header.`);
    const record=Object.fromEntries(headers.map((key,i)=>[key,values[i].trim()]));
    for(const key of required)if(!record[key])throw new Error(`${at}: ${key} is required.`);
    record.ticker=record.ticker.toUpperCase();record.currency=record.currency.toUpperCase();
    if(!/^[A-Z0-9.^=-]{1,20}$/.test(record.ticker))throw new Error(`${at}: invalid ticker.`);
    if(record.name.length>150||record.industry.length>150)throw new Error(`${at}: company name or industry is too long.`);
    const source=SOURCES.find(s=>s.toLowerCase()===record.source.toLowerCase());
    if(!source)throw new Error(`${at}: use one of the six supported sources.`);record.source=source;
    if(!validDate(record.as_of))throw new Error(`${at}: as_of must be a valid YYYY-MM-DD date.`);
    if(!/^TTM:\d{4}-\d{2}-\d{2}$/.test(record.period)||!validDate(record.period.slice(4)))throw new Error(`${at}: period must be TTM:YYYY-MM-DD. Forward estimates are not supported yet.`);
    if(record.period.slice(4)>record.as_of)throw new Error(`${at}: the financial period cannot end after the snapshot date.`);
    if(!/^[A-Z]{3}$/.test(record.currency))throw new Error(`${at}: use a three-letter currency code.`);
    for(const key of METRICS){const value=record[key];if(value===undefined||value===''){record[key]=null;continue;}if(!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))throw new Error(`${at}: ${key} must be a number in whole units, without currency symbols, commas or K/M/B suffixes.`);record[key]=Number(value);if(!Number.isFinite(record[key])||Math.abs(record[key])>1e17)throw new Error(`${at}: ${key} is out of range.`);if(nonnegative.has(key)&&record[key]<0)throw new Error(`${at}: ${key} cannot be negative.`);if(key==='shares'&&record[key]<=0)throw new Error(`${at}: shares must be positive.`);}
    if(record.source_url){let url;try{url=new URL(record.source_url);}catch{throw new Error(`${at}: invalid source URL.`);}const hosts={'Finviz':['finviz.com','elite.finviz.com'],'Macrotrends':['macrotrends.net','www.macrotrends.net'],'Yahoo Finance':['finance.yahoo.com'],'SEC Filings':['sec.gov','www.sec.gov','data.sec.gov'],'Stock Analysis':['stockanalysis.com','www.stockanalysis.com'],'Google Finance':['www.google.com','google.com']}[source];if(url.protocol!=='https:'||!hosts.includes(url.hostname)||url.username||url.password||(source==='Google Finance'&&!url.pathname.startsWith('/finance/')))throw new Error(`${at}: source URL must be an HTTPS page on ${source}.`);record.source_url=url.href;}
    record.imported_at=new Date().toISOString();
    const key=recordKey(record);if(seen.has(key))throw new Error(`${at}: duplicate snapshot for this ticker, source, date and period.`);seen.add(key);return record;
  });
}
export function recordKey(r){return [r.ticker,r.source,r.as_of,r.period,r.currency].join('|');}
export function mergeRecords(previous,incoming){const merged=new Map(previous.map(r=>[recordKey(r),r]));incoming.forEach(r=>merged.set(recordKey(r),r));if(merged.size>5000)throw new Error('This browser supports up to 5,000 source snapshots.');return [...merged.values()];}
export function sameBasis(a,b){return !!a&&!!b&&a.currency===b.currency&&a.period===b.period&&a.as_of===b.as_of;}
function agrees(a,b){return Math.abs(a-b)<=Math.max(Math.abs(a),Math.abs(b),1)*0.005;}
export function resolveMetric(rows,key){
  const observations=SOURCES.map(source=>rows.filter(r=>r.source===source&&Number.isFinite(r[key])).sort((a,b)=>b.as_of.localeCompare(a.as_of)||b.period.localeCompare(a.period))[0]).filter(Boolean);
  if(!observations.length)return {value:null,source:null,status:'missing',reason:'No source snapshot contains this metric.',observations,key};
  const primary=observations[0],comparable=observations.filter(r=>sameBasis(primary,r)),excluded=observations.filter(r=>!sameBasis(primary,r));
  const conflict=comparable.some((a,i)=>comparable.slice(i+1).some(b=>!agrees(a[key],b[key])));
  let selected=primary,status=comparable.length>1?'agreement':'single-source',reason=comparable.length>1?'Available comparable source figures agree within a 0.5% rounding tolerance.':'Only one comparable source figure is available; this metric is not cross-checked.';
  if(conflict){selected=comparable.find(r=>r.source==='Yahoo Finance');if(!selected)return {value:null,source:null,status:'unresolved',reason:'Comparable figures disagree and a Yahoo Finance figure on the same basis is unavailable. Review required.',observations,key};status='yahoo-override';reason='Comparable figures disagree. Yahoo Finance was selected under your source rule.';}
  if(excluded.length)reason+=` ${excluded.map(r=>r.source).join(', ')} excluded because currency, period or snapshot date differs.`;
  return {value:selected[key],source:selected.source,status,reason,observations,key,basis:{currency:selected.currency,period:selected.period,as_of:selected.as_of},source_url:selected.source_url||null};
}
function usable(...facts){return facts.every(f=>Number.isFinite(f?.value))&&facts.every(f=>sameBasis(f.basis,facts[0].basis));}
function ratio(numerator,denominator){return usable(numerator,denominator)&&numerator.value>0&&denominator.value>0?numerator.value/denominator.value:null;}
export function buildCompany(rows){const meta=[...rows].sort((a,b)=>b.as_of.localeCompare(a.as_of)||SOURCES.indexOf(a.source)-SOURCES.indexOf(b.source))[0];const facts=Object.fromEntries(METRICS.map(key=>[key,resolveMetric(rows,key)]));return {ticker:meta.ticker,name:meta.name,industry:meta.industry,currency:meta.currency,as_of:meta.as_of,period:meta.period,facts,evRevenue:ratio(facts.enterprise_value,facts.revenue),evEbitda:ratio(facts.enterprise_value,facts.ebitda),pe:ratio(facts.market_cap,facts.net_income)};}
export function quantile(values,q){const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);if(!sorted.length)return null;const at=(sorted.length-1)*q,lo=Math.floor(at),hi=Math.ceil(at);return sorted[lo]+(sorted[hi]-sorted[lo])*(at-lo);}
export function buildUniverse(records){const groups=new Map();for(const r of records){if(!groups.has(r.ticker))groups.set(r.ticker,[]);groups.get(r.ticker).push(r);}return [...groups.values()].map(buildCompany);}
export function findCompany(universe,query){query=query.trim().toLowerCase();const ticker=query.match(/\(([a-z0-9.^=-]+)\)$/i)?.[1]||query;return universe.find(c=>c.ticker.toLowerCase()===ticker)||universe.find(c=>c.name.toLowerCase()===query)||null;}
export function peerCandidates(universe,target){return universe.filter(c=>c.ticker!==target.ticker&&c.industry.trim().toLowerCase()===target.industry.trim().toLowerCase());}
export function comparablePeer(peer,target){return sameBasis(peer.facts.enterprise_value.basis,target.facts.enterprise_value.basis)&&peer.evEbitda!==null;}
export function valuation(target,peers){
  const eligible=peers.filter(peer=>comparablePeer(peer,target));const multiples=eligible.map(c=>c.evEbitda);
  const result={eligible,median:eligible.length>=2?quantile(multiples,.5):null,low:null,mid:null,high:null,reason:''};
  if(eligible.length<2){result.reason='At least two selected peers with positive EBITDA and matching currency, period and snapshot date are needed.';return result;}
  const f=target.facts;
  if(!usable(f.ebitda,f.net_debt,f.preferred_equity,f.minority_interest,f.shares)||f.ebitda.value<=0||f.shares.value<=0||!sameBasis(f.ebitda.basis,f.enterprise_value.basis)){result.reason='Per-share valuation needs positive target EBITDA, shares, net debt, preferred equity and minority interest on the same basis. Enter explicit zero values where applicable.';return result;}
  const bridge=f.net_debt.value+f.preferred_equity.value+f.minority_interest.value;
  const price=q=>(quantile(multiples,q)*f.ebitda.value-bridge)/f.shares.value;
  result.low=price(.25);result.mid=price(.5);result.high=price(.75);result.reason='Peer EV/EBITDA quartiles applied to target EBITDA; subtract net debt, preferred equity and minority interest, then divide by shares. Indicative, unadjusted TTM comparison.';return result;
}
export function csvCell(value){let text=String(value??'');if(/^[=+\-@\t\r]/.test(text)&&!/^[-+]?\d+(\.\d+)?$/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
