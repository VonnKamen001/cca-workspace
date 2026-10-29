// Public providers: never substitute quarterly or annual financials for TTM.
const clean=s=>String(s||'').replace(/<script\b[\s\S]*?<\/script>/gi,' ').replace(/<style\b[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&middot;/g,'·').replace(/\s+/g,' ').trim();
const numeric=s=>{const m=String(s??'').replaceAll(',','').replace(/^\$/,'').trim().match(/^(-?\d+(?:\.\d+)?)\s*([KMBT])?$/i);return m?Number(m[1])*({K:1e3,M:1e6,B:1e9,T:1e12}[m[2]?.toUpperCase()]||1):null;};
const financial=new Set(['Sales','Income','EBITDA']);
function fact(key,value,source,url,options={}){return {key,value,display:String(value),source,url,currency:['P/E','EV/Sales','EV/EBITDA','Shs Outstand'].includes(key)?null:options.currency||null,basis:financial.has(key)?'TTM':['P/E','EV/Sales','EV/EBITDA'].includes(key)?'reported-multiple':key==='Shs Outstand'?'shares':'latest',period_end:null,as_of:null,retrieved_at:new Date().toISOString(),...options,currency:['P/E','EV/Sales','EV/EBITDA','Shs Outstand'].includes(key)?null:options.currency||null};}
function rows(html){return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)].map(c=>({text:clean(c[2]),exact:c[1].match(/\btitle="(-?[\d,.]+)"/)?.[1]}))).filter(r=>r.length>=2);}
export function parseStockAnalysis(html,url){
 const ticker=new URL(url).pathname.split('/')[2]?.toUpperCase();const visible=clean(html);
 if(!ticker||!visible.includes(`(${ticker})`))return {};
 const currency=visible.match(new RegExp('(?:NASDAQ|NYSE|NYSEAMERICAN|OTC|BATS):\\s*'+ticker.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*·[^·]{0,80}·\\s*([A-Z]{3})'))?.[1]||null;
 const frame=`Stock Analysis:${ticker}:${new Date().toISOString()}`,out={};
 const labels={'Market Cap':'Market Cap','Enterprise Value':'Enterprise Value','Shares Outstanding':'Shs Outstand','Revenue':'Sales','Net Income':'Income','EBITDA':'EBITDA','PE Ratio':'P/E','EV / Sales':'EV/Sales','EV / EBITDA':'EV/EBITDA'};
 const financialCurrency=html.match(/curr:\{[^}]*financial:"([A-Z]{3})"/)?.[1]||currency;const ttm=/In the last 12 months/i.test(visible);const financialUnit=financialCurrency===currency?currency:null;
 for(const row of rows(html)){const key=labels[row[0].text];if(!key||financial.has(key)&&!ttm||out[key])continue;const value=numeric(row[1].exact||row[1].text);if(value===null)continue;out[key]=fact(key,value,'Stock Analysis',url,{currency:financial.has(key)?financialUnit:currency,snapshot_id:frame,provenance:financial.has(key)?'Statistics income statement explicitly labeled last 12 months; end date unconfirmed':'Target statistics page; exact quote time unconfirmed'});}
 // Use the regular-session quote before the At close label, never the later after-hours quote.
 const pricePart=html.match(/<div\b[^>]*class="[^"]*text-4xl[^\"]*"[^>]*>([\s\S]*?)<\/div>/i);
 const price=pricePart?numeric(clean(pricePart[1])):null;
 if(price>0)out.Price=fact('Price',price,'Stock Analysis',url,{currency,snapshot_id:frame,provenance:'Regular-session displayed quote; timestamp not inferred from retrieval'});
 return out;
}
export function parseGoogleFinance(html,url){
 const symbol=decodeURIComponent(new URL(url).pathname.split('/').pop()||''),ticker=symbol.split(':')[0];
 const title=clean(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]);if(!ticker||!title.includes(`(${ticker})`))return {};
 const visible=clean(html),currency=visible.match(/Closed:[\s\S]{0,100}?·\s*([A-Z]{3})/)?.[1]||html.match(/data-currency-code="([A-Z]{3})"/)?.[1]||null;
 const frame=`Google Finance:${symbol}:${new Date().toISOString()}`,out={};
 const node=html.match(/<div\b[^>]*class="N6SYTe"[^>]*>([\s\S]*?)<\/div>/i)||html.match(/<div\b[^>]*class="YMlKec fxKbKc"[^>]*>([\s\S]*?)<\/div>/i);
 const price=node?numeric(clean(node[1])):null;if(price>0)out.Price=fact('Price',price,'Google Finance',url,{currency,snapshot_id:frame,provenance:'Target regular-session quote; exact timestamp unconfirmed'});
 const labels={'Mkt. cap':'Market Cap','Market cap':'Market Cap','Shares outstanding':'Shs Outstand','P/E ratio':'P/E'};
 for(const [label,key]of Object.entries(labels)){const escaped=label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const m=visible.match(new RegExp('(?:^| )'+escaped+'\\s+(-?[\\d,.]+\\s*[KMBT]?)(?: |$)','i'));const value=m?numeric(m[1]):null;if(value!==null)out[key]=fact(key,value,'Google Finance',url,{currency,snapshot_id:frame,provenance:'Target overview statistic; no quarterly financials treated as TTM'});}
 return out;
}
const day=s=>Date.parse(s+'T00:00:00Z')/86400000;
const duration=r=>day(r.end)-day(r.start)+1;
function latestRows(series){const map=new Map();for(const r of series||[]){if(!r.start||!r.end||!Number.isFinite(r.val)||!['10-K','10-Q','20-F','40-F','6-K','10-K/A','10-Q/A','20-F/A'].includes(r.form)||day(r.end)>Date.now()/86400000||Date.parse(r.filed)>Date.now())continue;const key=r.start+':'+r.end,old=map.get(key);if(!old||r.filed>old.filed)map.set(key,r);}return [...map.values()];}
export function secTTM(series){
 const all=latestRows(series),candidates=[];
 for(const annual of all.filter(r=>duration(r)>=350&&duration(r)<=380))candidates.push({value:annual.val,start:annual.start,end:annual.end,components:[annual],method:'Reported full fiscal year (12 months)'});
 // TTM = last full fiscal year + current YTD - matching prior-year YTD.
 for(const current of all.filter(r=>duration(r)>110&&duration(r)<345||duration(r)>=65&&duration(r)<=110)){
  for(const annual of all.filter(r=>duration(r)>=350&&duration(r)<=380&&Math.abs(day(current.start)-day(r.end)-1)<=1)){
   const prior=all.filter(r=>r.start===annual.start&&Math.abs(duration(r)-duration(current))<=8&&Math.abs(day(current.end)-day(r.end)-365)<=9).sort((a,b)=>b.filed.localeCompare(a.filed))[0];
   if(prior)candidates.push({value:annual.val+current.val-prior.val,start:new Date((day(prior.end)+1)*86400000).toISOString().slice(0,10),end:current.end,components:[annual,current,prior],method:'Full fiscal year + current YTD − matching prior-year YTD'});
  }
 }
 // Four non-overlapping, consecutive reported quarters (no overlapping YTD rows).
 const quarters=all.filter(r=>duration(r)>=65&&duration(r)<=110);
 for(const last of quarters){const chain=[last];for(let i=0;i<3;i++){const prev=quarters.filter(r=>Math.abs(day(chain[0].start)-day(r.end)-1)<=1).sort((a,b)=>b.filed.localeCompare(a.filed))[0];if(!prev)break;chain.unshift(prev);}if(chain.length===4&&day(last.end)-day(chain[0].start)>=350&&day(last.end)-day(chain[0].start)<=379)candidates.push({value:chain.reduce((n,r)=>n+r.val,0),start:chain[0].start,end:last.end,components:chain,method:'Sum of four consecutive non-overlapping reported quarters'});}
 return candidates.sort((a,b)=>b.end.localeCompare(a.end)||Math.max(...b.components.map(r=>Date.parse(r.filed)))-Math.max(...a.components.map(r=>Date.parse(r.filed))))[0]||null;
}
export function parseSECFacts(data,identity){
 if(Number(data?.cik)!==Number(identity.cik))return {};
 const namespaces=data.facts||{},out={};const tags={Sales:['RevenueFromContractWithCustomerExcludingAssessedTax','RevenueFromContractWithCustomerIncludingAssessedTax','SalesRevenueNet','Revenues','Revenue'],Income:['NetIncomeLossAvailableToCommonStockholdersBasic','NetIncomeLoss','ProfitLoss']};
 for(const [key,names]of Object.entries(tags)){const choices=[];for(const [ns,facts]of Object.entries(namespaces))for(const [priority,tag]of names.entries())for(const [currency,series]of Object.entries(facts[tag]?.units||{})){if(!/^[A-Z]{3}$/.test(currency))continue;const ttm=secTTM(series);if(ttm)choices.push({...ttm,currency,tag,namespace:ns,priority});}
  const chosen=choices.sort((a,b)=>b.end.localeCompare(a.end)||a.priority-b.priority)[0];if(!chosen)continue;
  const filings=chosen.components.map(r=>({form:r.form,filed:r.filed,start:r.start,end:r.end,value:r.val,accession:r.accn,url:`https://www.sec.gov/Archives/edgar/data/${Number(identity.cik)}/${r.accn.replaceAll('-','')}/`}));
  out[key]=fact(key,chosen.value,'SEC Filings',[...filings].sort((a,b)=>b.filed.localeCompare(a.filed))[0].url,{currency:chosen.currency,period_end:chosen.end,period_start:chosen.start,derived:chosen.components.length>1,provenance:`${chosen.namespace}:${chosen.tag}. ${chosen.method}. No adjusted earnings assumed.`,filing_components:filings,definition:key==='Income'&&chosen.tag!=='NetIncomeLossAvailableToCommonStockholdersBasic'?'Consolidated net income; may differ from income available to common shareholders':'Reported financial statement measure'});
 }
 // EBITDA is non-GAAP and has no universal SEC tag. Do not invent missing adjustments.
 return out;
}
let tickerCache=null;const factCache=new Map();let secQueue=Promise.resolve();
export async function readSEC(ticker,readPage,fetcher){
 const checks=[];const get=async url=>{const job=secQueue.then(()=>readPage('SEC Filings',url,fetcher,{json:true}));secQueue=job.then(()=>new Promise(r=>setTimeout(r,150)),()=>{});const result=await job;checks.push(result);return result;};
 let directory=tickerCache?.until>Date.now()?tickerCache.data:null;
 if(!directory){const page=await get('https://www.sec.gov/files/company_tickers_exchange.json');if(page.html){try{directory=JSON.parse(page.html);if(!Array.isArray(directory.fields)||!Array.isArray(directory.data))throw Error('Unrecognized SEC ticker directory');tickerCache={data:directory,until:Date.now()+86400000};}catch(error){page.status='error';page.reason=error.message;}}}
 const data=directory?.data?.find(row=>row[directory.fields.indexOf('ticker')]===ticker);const identity=data?Object.fromEntries(directory.fields.map((key,i)=>[key,data[i]])):null;
 if(!identity){if(directory)checks.push({source:'SEC Filings',status:'not-found',url:'https://www.sec.gov/files/company_tickers_exchange.json',checked_at:new Date().toISOString(),reason:'No matching SEC ticker/CIK entry. No company was guessed.'});return {facts:{},checks,identity:null};}
 const url=`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(identity.cik).padStart(10,'0')}.json`;
 let raw=factCache.get(identity.cik);if(!raw||raw.until<Date.now()){raw=null;const page=await get(url);if(page.html){try{raw={data:JSON.parse(page.html),until:Date.now()+600000,checked_at:page.checked_at};factCache.set(identity.cik,raw);if(factCache.size>100)factCache.delete(factCache.keys().next().value);}catch(error){page.status='error';page.reason='SEC facts JSON could not be read.';}}}else checks.push({source:'SEC Filings',status:'retrieved',url,checked_at:raw.checked_at,reason:'Public SEC facts cache (up to 10 minutes).'});
 return {facts:raw?parseSECFacts(raw.data,identity):{},checks,identity};
}
