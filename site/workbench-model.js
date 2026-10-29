import {PUBLIC_COLUMNS} from './peer-model.js?v=20261028-six-sources-r2';
import {metric,MULTIPLES,valuationModel,freshness} from './comparison-model.js?v=20261028-six-sources-r2';
export const SNAPSHOT_VERSION=1;
const tickerPattern=/^[A-Z][A-Z0-9.-]{0,14}$/;
const providers=['finviz.com','macrotrends.net','yahoo.com','sec.gov','stockanalysis.com'];
function safeURL(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&(providers.some(host=>u.hostname===host||u.hostname.endsWith('.'+host))||['google.com','www.google.com'].includes(u.hostname)&&u.pathname.startsWith('/finance/'));}catch{return false;}}
export function validateSnapshot(value){
 if(!value||value.version!==SNAPSHOT_VERSION||!value.state?.target||!Array.isArray(value.state.rows)||value.state.rows.length>10)throw new Error('Choose a supported CCA analysis file (up to 10 peers).');
 value.id=typeof value.id==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(value.id)?value.id:globalThis.crypto.randomUUID();value.title=String(value.title||'Saved comparison').slice(0,90);value.savedAt=Number.isFinite(Date.parse(value.savedAt))?value.savedAt:new Date().toISOString();
 const state=value.state;if(!tickerPattern.test(state.target.ticker)||state.rows.some(r=>!tickerPattern.test(r.ticker)))throw new Error('The analysis contains an invalid ticker.');
 const seen=new Set([state.target.ticker]);for(const row of state.rows){if(seen.has(row.ticker))throw new Error('Duplicate company in analysis.');seen.add(row.ticker);if(row.quote&&row.quote.ticker!==row.ticker)throw new Error('Company data does not match its ticker.');}
 let count=0;function walk(node,depth=0){if(depth>20||++count>45000)throw new Error('Analysis file is too complex.');if(!node||typeof node!=='object')return;for(const [key,item]of Object.entries(node)){if(['__proto__','prototype','constructor'].includes(key))throw new Error('Unsupported analysis field.');if(/(?:^url$|_url$)/i.test(key)&&item&&!safeURL(item))throw new Error('Analysis contains an unsupported source link.');if(typeof item==='number'&&!Number.isFinite(item))throw new Error('Analysis has an invalid number.');if(typeof item==='string'&&item.length>50000)throw new Error('Analysis text is too long.');if(typeof item==='object')walk(item,depth+1);}}
 walk(state);if(!['usd','reported'].includes(state.mode))state.mode='usd';if(!['strict','rolling'].includes(state.periodPolicy))state.periodPolicy='rolling';if(!MULTIPLES[state.valuationMetric])state.valuationMetric='EV/EBITDA';
 state.notes=typeof state.notes==='string'?state.notes.slice(0,4000):'';state.peerNotes=Object.fromEntries(Object.entries(state.peerNotes||{}).filter(([key,v])=>tickerPattern.test(key)&&typeof v==='string').map(([k,v])=>[k,v.slice(0,1000)]));
 state.loading=false;state.rows=state.rows.map(row=>({...row,state:row.quote?'ready':'error',included:row.included!==false}));state.awaitingPeerApproval=false;state.lastRetry=null;
 return value;
}
export function makeSnapshot(state,title){
 if(state.loading||state.awaitingPeerApproval)throw new Error('Finish the comparison before saving.');
 const clean=JSON.parse(JSON.stringify(state));delete clean.lastRetry;delete clean.message;for(const row of clean.rows)delete row.priorQuote;
 return validateSnapshot({version:SNAPSHOT_VERSION,id:state.savedId||globalThis.crypto.randomUUID(),title:String(title||`${state.target.ticker} comparison`).trim().slice(0,90),savedAt:new Date().toISOString(),state:clean});
}
export function coverage(state,now=Date.now()){
 const selected=[{ticker:state.target.ticker,quote:state.target},...state.rows.filter(r=>r.included!==false)];const result={total:selected.length*PUBLIC_COLUMNS.length,available:0,crossChecked:0,derived:0,uncertain:0,missing:0,unknownDates:0,definitionWarnings:0,blockedChecks:0,staleCompanies:0,missingItems:[]};
 for(const row of selected){if(freshness(row.quote,now).stale)result.staleCompanies++;result.blockedChecks+=(row.quote?.source_checks||[]).filter(c=>c.status!=='retrieved').length;for(const [key,label]of PUBLIC_COLUMNS){const fact=metric(row.quote,key,'usd');if(!Number.isFinite(fact.value)){result.missing++;result.missingItems.push(`${row.ticker} · ${label}`);continue;}result.available++;if(fact.definition_warning)result.definitionWarnings++;if(MULTIPLES[key])result.derived++;else if(fact.status==='agreement-provisional')result.crossChecked++;else result.uncertain++;if((fact.basis==='TTM'||MULTIPLES[key])&&!fact.period_end)result.unknownDates++;}}
 result.score=result.total?Math.round(result.available/result.total*100):0;return result;
}
export function sensitivity(state){
 const model=valuationModel(state);const multiple=model.quartiles[1];const step=Number.isFinite(state.sensitivityStep)&&state.sensitivityStep>=1&&state.sensitivityStep<=40?state.sensitivityStep:10;const changes=[-2,-1,0,1,2].map(n=>n*step/100);const multiples=Number.isFinite(multiple)?changes.map(delta=>multiple*(1+delta)):[];
 const cells=changes.map(delta=>multiples.map(m=>{if(model.mid===null)return null;const equity=m*model.denominator*(1+delta)-model.bridge;return equity>0?equity/model.cap*model.price:null;}));
 return {model,changes,multiples,cells,denominatorLabel:state.valuationMetric==='P/E'?'net income':state.valuationMetric==='EV/Sales'?'revenue':'EBITDA'};
}
