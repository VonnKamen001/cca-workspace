export const METRICS=['Price','Market Cap','Enterprise Value','Sales','EBITDA','Income','EV/Sales','EV/EBITDA','P/E','Shs Outstand'];
export const SOURCE_ORDER=['Finviz','Macrotrends','Yahoo Finance'];
const financial=new Set(['Sales','EBITDA','Income']);
const ratios=new Set(['EV/Sales','EV/EBITDA','P/E']);
const cooldown=new Map();
const clean=html=>html.replace(/<script\b[\s\S]*?<\/script>/gi,' ').replace(/<style\b[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;|&#160;/g,' ').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
export function number(value){if(value==null)return null;const match=String(value).trim().replaceAll(',','').replace(/^\$/,'').match(/^(-?\d+(?:\.\d+)?)\s*([KMBT])?$/i);if(!match)return null;const n=Number(match[1])*({K:1e3,M:1e6,B:1e9,T:1e12}[match[2]?.toUpperCase()]||1);return Number.isFinite(n)?n:null;}
function display(value){if(Math.abs(value)>=1e12)return (value/1e12).toFixed(2)+'T';if(Math.abs(value)>=1e9)return (value/1e9).toFixed(2)+'B';if(Math.abs(value)>=1e6)return (value/1e6).toFixed(2)+'M';return value.toFixed(2);}
function fact(key,value,source,url,options={}){return {key,value,display:options.display??display(value),source,url,currency:ratios.has(key)||key==='Shs Outstand'?null:options.currency??null,basis:financial.has(key)?'TTM':ratios.has(key)?'reported-multiple':key==='Shs Outstand'?'shares':'latest',period_end:options.period_end||null,as_of:options.as_of||null,retrieved_at:new Date().toISOString()};}
export function finvizFacts(quote){return Object.fromEntries(METRICS.map(key=>{const value=number(quote.fields?.[key]);return [key,value===null?null:fact(key,value,'Finviz',quote.source_url,{display:quote.fields[key],currency:key==='Price'||key==='Market Cap'||key==='Enterprise Value'?'USD':null})];}));}
function jsonField(html,key){const escaped=key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const rx=new RegExp('"'+escaped+'"\\s*:\\s*\\{([^{}]{0,600})\\}','g');for(const match of html.matchAll(rx)){const raw=match[1].match(/"raw"\s*:\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/i);if(raw)return Number(raw[1]);}const simple=html.match(new RegExp('"'+escaped+'"\\s*:\\s*(-?\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?)','i'));return simple?Number(simple[1]):null;}
function unwrappedScripts(html){let result=html;for(const match of html.matchAll(/<script\b[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{const data=JSON.parse(match[1]);if(typeof data.body==='string'&&data.body.length<2000000)result+='\n'+data.body;}catch{}}return result;}
export function parseYahoo(html,url){
 const raw=unwrappedScripts(html);const financialCurrency=raw.match(/"financialCurrency"\s*:\s*"([A-Z]{3})"/)?.[1]||null;
 const quoteCurrency=raw.match(/"currency"\s*:\s*"([A-Z]{3})"/)?.[1]||clean(html).match(/Currency in ([A-Z]{3})/)?.[1]||null;
 const dateValue=jsonField(raw,'regularMarketTime');const asof=dateValue?new Date(dateValue*1000).toISOString().slice(0,10):null;
 const labels={'Price':[/^Price$/i,/^Previous Close$/i],'Market Cap':[/^Market Cap(?:italization)?(?:\s|\()/i],'Enterprise Value':[/^Enterprise Value(?:\s|\()/i],'Sales':[/^Revenue\s*\(ttm\)/i],'EBITDA':[/^EBITDA(?:\s|$)/i],'Income':[/^Net Income Avi to Common\s*\(ttm\)/i,/^Net Income.*\(ttm\)/i],'EV/Sales':[/^Enterprise Value\/Revenue/i],'EV/EBITDA':[/^Enterprise Value\/EBITDA/i],'P/E':[/^Trailing P\/E/i],'Shs Outstand':[/^Shares Outstanding/i]};
 const structured={'Price':'regularMarketPrice','Market Cap':'marketCap','Enterprise Value':'enterpriseValue','Sales':'totalRevenue','EBITDA':'ebitda','Income':'netIncomeToCommon','EV/Sales':'enterpriseToRevenue','EV/EBITDA':'enterpriseToEbitda','P/E':'trailingPE','Shs Outstand':'sharesOutstanding'};
 const tableRows=[...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row=>[...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(cell=>clean(cell[1]))).filter(row=>row.length>=2);
 const facts={};for(const key of METRICS){let value=jsonField(raw,structured[key]);let shown=null;let matchLabel=null;if(value===null){for(const row of tableRows){if(labels[key]?.some(pattern=>pattern.test(row[0]))){matchLabel=row[0];value=number(row[1]);if(value!==null){shown=row[1];break;}}}}
 // An EBITDA table row is accepted only when explicitly identified as TTM.
 if(key==='EBITDA'&&value!==null&&matchLabel&&!/ttm/i.test(matchLabel))value=null;
 facts[key]=value===null?null:fact(key,value,'Yahoo Finance',url,{display:shown??display(value),currency:financial.has(key)?financialCurrency:quoteCurrency,as_of:asof});}
 return facts;
}
export function parseMacro(html,url,key){
 const titleMap={'EBITDA':'EBITDA','Sales':'revenue','Income':'net income'};const label=titleMap[key];if(!label)return {};
 const content=clean(html);const rx=new RegExp(label+'\\s+for\\s+the\\s+(?:twelve|12)\\s+months\\s+ending\\s+([A-Za-z]+\\s+\\d{1,2},?\\s+\\d{4})\\s+was\\s+(-?)\\$\\s*(-?[\\d,.]+)\\s*([BMT])?','i');
 const match=content.match(rx);if(!match)return {};
 const value=number((match[2]||'')+match[3]+(match[4]||''));if(value===null)return {};
 const date=new Date(match[1]+' UTC');const period_end=Number.isNaN(date.valueOf())?null:date.toISOString().slice(0,10);
 const currency=/(?:Millions|Billions) of (?:U\.?S\.?\s*\$|USD)|(?:Currency|currency) (?:in|is) USD/i.test(content)?'USD':null;
 return {[key]:fact(key,value,'Macrotrends',url,{currency,period_end})};
}
function compatible(a,b){if(a.basis!==b.basis)return false;if(!ratios.has(a.key)&&a.key!=='Shs Outstand'&&(!a.currency||!b.currency||a.currency!==b.currency))return false;if(a.period_end&&b.period_end&&a.period_end!==b.period_end)return false;if(a.as_of&&b.as_of&&a.as_of!==b.as_of)return false;return true;}
export function resolveLiveMetric(key,datasets,statuses){
 const observations=SOURCE_ORDER.map(source=>datasets[source]?.[key]).filter(Boolean);const initial=observations[0];
 const blocked=statuses.filter(s=>['blocked','rate-limited','cooldown','timeout','error','access-required'].includes(s.status));
 if(!initial)return {key,value:null,display:null,source:null,status:blocked.length?'access-blocked':'not-found',reason:blocked.length?'No readable figure was retrieved. One or more source checks failed; this is not proof the metric is absent.':'No readable figure for this metric was found on the retrieved pages.',observations};
 const comparable=observations.filter(other=>compatible(initial,other));let selected=initial;let status='single-source';let reason=`${initial.source} supplies the first available figure.`;
 const disagreement=comparable.some((a,index)=>comparable.slice(index+1).some(b=>Math.abs(a.value-b.value)>Math.max(Math.abs(a.value),Math.abs(b.value),1)*.005));
 if(disagreement){const yahoo=comparable.find(f=>f.source==='Yahoo Finance');if(!yahoo)return {key,value:null,display:null,source:null,status:'unresolved-conflict',reason:'Comparable figures disagree, but Yahoo Finance is unavailable on the same basis. Review required.',observations};selected=yahoo;status='yahoo-override';reason='Comparable figures disagree. Yahoo Finance is selected under your source rule.';}
 else if(comparable.length>1){status='agreement-provisional';reason='Available comparable figures agree within 0.5%. Exact reporting/quote dates still require confirmation.';}
 if(observations.some(other=>!compatible(initial,other)))reason+=' Other figures have a different or unconfirmed currency, period or date and were not treated as equivalent.';
 if(blocked.length)reason+=' Some source checks could not be completed.';
 return {...selected,status,reason,observations};
}
async function readPage(source,url,fetcher){
 const wait=cooldown.get(source);if(wait&&wait.until>Date.now())return {source,status:'cooldown',url,http_status:wait.http_status,checked_at:wait.checked_at,reason:`Source access was rejected earlier (HTTP ${wait.http_status}); paused to respect the restriction. This company was not checked during cooldown.`};
 try{const response=await fetcher(url,{signal:AbortSignal.timeout(9000),headers:{'User-Agent':'CCAWorkspace/1.0 (public financial comparison)','Accept':'text/html'}});const checked_at=new Date().toISOString();if(!response.ok){const status=response.status===403?'blocked':response.status===429?'rate-limited':response.status===401?'access-required':'error';if([401,403,429].includes(response.status)){const retry=Number(response.headers.get('retry-after'));cooldown.set(source,{until:Date.now()+(response.status===429?Math.max(Number.isFinite(retry)?retry:60,60)*1000:600000),http_status:response.status,checked_at});}return {source,status,url,http_status:response.status,checked_at,reason:`HTTP ${response.status}; no access bypass or immediate retry attempted.`};}const html=await response.text();if(html.length>3000000)return {source,status:'error',url,checked_at,reason:'Unexpected page size.'};if(/<title>[^<]*(?:Just a moment|Access Denied|Robot Check|Consent)/i.test(html))return {source,status:'access-required',url,checked_at,reason:'The page requires an interactive access check; it was not bypassed.'};return {source,status:'retrieved',url,checked_at,html};}catch(error){return {source,status:error.name==='TimeoutError'||error.name==='AbortError'?'timeout':'error',url,checked_at:new Date().toISOString(),reason:error.name==='TimeoutError'?'Source request timed out.':error.message};}
}
export async function enrichSources(quote,fetcher=fetch){
 const ticker=quote.ticker;const slug=quote.name.toLowerCase().replace(/\b(inc|corp|corporation|co|ltd|adr|group|se)\b\.?/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||ticker.toLowerCase();
 const macroBase=`https://www.macrotrends.net/stocks/charts/${encodeURIComponent(ticker)}/${slug}`;
 const yahooURL=`https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}/key-statistics/`;
 // Finviz was read first. Read Macrotrends for fallback and Yahoo for conflict resolution.
 const [macro,yahoo]=await Promise.all([readPage('Macrotrends',`${macroBase}/ebitda`,fetcher),readPage('Yahoo Finance',yahooURL,fetcher)]);
 let macroFacts=macro.html?parseMacro(macro.html,macro.url,'EBITDA'):{};const details=[];
 if(macro.status==='retrieved'){for(const [key,path] of [['Sales','revenue'],['Income','net-income']]){const page=await readPage('Macrotrends',`${macroBase}/${path}`,fetcher);details.push(page);if(page.html)Object.assign(macroFacts,parseMacro(page.html,page.url,key));if(['blocked','rate-limited','cooldown'].includes(page.status))break;}}
 const yahooFacts=yahoo.html?parseYahoo(yahoo.html,yahoo.url):{};
 const datasets={'Finviz':finvizFacts(quote),'Macrotrends':macroFacts,'Yahoo Finance':yahooFacts};
 const finvizStatus={source:'Finviz',status:quote.finviz_error?'error':'retrieved',url:quote.source_url,checked_at:quote.retrieved_at,reason:quote.finviz_error||null};
 const statuses=[finvizStatus,macro,yahoo,...details].map(({html,...status})=>status);
 const decisions=Object.fromEntries(METRICS.map(key=>[key,resolveLiveMetric(key,datasets,statuses)]));
 return {...quote,fields:Object.fromEntries(METRICS.map(key=>[key,decisions[key].display])),metric_sources:decisions,source_checks:statuses,status:'source-flow-applied',note:'Finviz → Macrotrends → Yahoo Finance source selection applied per metric. Inspect each metric for values, comparisons, currency/period limits and access failures.'};
}
