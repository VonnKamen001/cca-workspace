import {parseStockAnalysis,parseGoogleFinance,readSEC} from './additional-sources.mjs';
import {reconcileMarket} from './market-integrity.mjs';
export const METRICS=['Price','Market Cap','Enterprise Value','Sales','EBITDA','Income','EV/Sales','EV/EBITDA','P/E','Shs Outstand'];
export const SOURCE_ORDER=['Finviz','Macrotrends','Yahoo Finance','SEC Filings','Stock Analysis','Google Finance'];
const financial=new Set(['Sales','EBITDA','Income']);
const ratios=new Set(['EV/Sales','EV/EBITDA','P/E']);
const cooldown=new Map();
const clean=html=>html.replace(/<script\b[\s\S]*?<\/script>/gi,' ').replace(/<style\b[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;|&#160;/g,' ').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
export function number(value){if(value==null)return null;const match=String(value).trim().replaceAll(',','').replace(/^\$/,'').match(/^(-?\d+(?:\.\d+)?)\s*([KMBT])?$/i);if(!match)return null;const n=Number(match[1])*({K:1e3,M:1e6,B:1e9,T:1e12}[match[2]?.toUpperCase()]||1);return Number.isFinite(n)?n:null;}
function display(value){if(Math.abs(value)>=1e12)return (value/1e12).toFixed(2)+'T';if(Math.abs(value)>=1e9)return (value/1e9).toFixed(2)+'B';if(Math.abs(value)>=1e6)return (value/1e6).toFixed(2)+'M';return value.toFixed(2);}
function fact(key,value,source,url,options={}){return {key,value,display:options.display??display(value),source,url,currency:ratios.has(key)||key==='Shs Outstand'?null:options.currency??null,basis:financial.has(key)?'TTM':ratios.has(key)?'reported-multiple':key==='Shs Outstand'?'shares':'latest',period_end:options.period_end||null,as_of:options.as_of||null,retrieved_at:options.retrieved_at||new Date().toISOString(),snapshot_id:options.snapshot_id||null,market_session:options.market_session||null,provenance:options.provenance||null};}
export function finvizFacts(quote){return Object.fromEntries(METRICS.map(key=>{const value=number(quote.fields?.[key]);return [key,value===null?null:fact(key,value,'Finviz',quote.source_url,{display:quote.fields[key],currency:key==='Price'||key==='Market Cap'||key==='Enterprise Value'?'USD':null,as_of:key==='Price'?quote.quote_as_of:null,retrieved_at:quote.retrieved_at,snapshot_id:`Finviz:${quote.ticker}:${quote.retrieved_at}`,market_session:quote.quote_as_of?'regular':'source snapshot',provenance:'Finviz quote snapshot; a matching target-bound chart time is used only for the price'})];}));}
function jsonField(html,key){const escaped=key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const rx=new RegExp('"'+escaped+'"\\s*:\\s*\\{([^{}]{0,600})\\}','g');for(const match of html.matchAll(rx)){const raw=match[1].match(/"raw"\s*:\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/i);if(raw)return Number(raw[1]);}const simple=html.match(new RegExp('"'+escaped+'"\\s*:\\s*(-?\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?)','i'));return simple?Number(simple[1]):null;}
function scopedYahooJSON(html,ticker){
 const gathered=[];let visited=0;const modules=['price','financialData','defaultKeyStatistics','summaryDetail'];
 const isBound=url=>{try{const value=decodeURIComponent(url||'');return new RegExp('(?:quoteSummary/|symbols=)'+ticker.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:[?&,/]|$)','i').test(value);}catch{return false;}};
 function walk(node,bound=false,depth=0){if(!node||typeof node!=='object'||depth>18||++visited>30000)return;
 const symbol=typeof node.symbol==='string'?node.symbol:node.symbol?.raw;
 if(symbol===ticker)gathered.push(node);
 if(node.price?.symbol===ticker){for(const module of modules)if(node[module])gathered.push({[module]:node[module]});}
 if(bound&&node.quoteSummary?.result)for(const result of node.quoteSummary.result){if(result.price?.symbol&&result.price.symbol!==ticker)continue;for(const module of modules)if(result[module])gathered.push({[module]:result[module]});}
 if(bound&&(!node.price?.symbol||node.price.symbol===ticker))for(const module of modules)if(node[module])gathered.push({[module]:node[module]});
 if(typeof node.body==='string'){try{walk(JSON.parse(node.body),bound||isBound(node.url),depth+1);}catch{}}
 for(const [key,value] of Object.entries(node))if(key!=='body'&&typeof value==='object')walk(value,bound||isBound(node.url),depth+1);
 }
 for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){try{const bound=isBound(match[1].match(/data-url=["']([^"']+)["']/)?.[1]);walk(JSON.parse(match[2]),bound);}catch{}}
 return JSON.stringify(gathered);
}
function yahooBundle(html,ticker){
 const quotes=[],summaries=[];let visited=0;
 const boundURL=url=>{try{return new RegExp('(?:quoteSummary/|symbols=)'+ticker.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:[?&,/]|$)','i').test(decodeURIComponent(url||''));}catch{return false;}};
 function walk(node,bound=false,depth=0){if(!node||typeof node!=='object'||depth>18||++visited>30000)return;
 for(const q of node.quoteResponse?.result||[])if(q.symbol===ticker)quotes.push(q);
 for(const q of node.quoteSummary?.result||[])if(q.price?.symbol===ticker||(bound&&!q.price?.symbol))summaries.push(q);
 if(typeof node.body==='string'){try{walk(JSON.parse(node.body),bound||boundURL(node.url),depth+1);}catch{}}
 for(const [key,value]of Object.entries(node))if(key!=='body'&&typeof value==='object')walk(value,bound||boundURL(node.url),depth+1);
 }
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){try{walk(JSON.parse(m[2]),boundURL(m[1].match(/data-url=["']([^"']+)["']/)?.[1]));}catch{}}
 const raw=v=>Number.isFinite(v)?v:Number.isFinite(v?.raw)?v.raw:null;
 quotes.sort((a,b)=>(raw(b.regularMarketTime)||0)-(raw(a.regularMarketTime)||0));
 const summary=summaries.find(q=>q.price?.symbol===ticker)||summaries[0]||{};
 return {quote:quotes[0]||summary.price||{},summary,raw};
}
export function parseYahoo(html,url){
 const ticker=decodeURIComponent(new URL(url).pathname.split('/')[2]||'');
 const bundle=yahooBundle(html,ticker),current=bundle.quote,raw=bundle.raw;const retrieved_at=new Date().toISOString();const scoped=scopedYahooJSON(html,ticker);const financialCurrency=bundle.summary.financialData?.financialCurrency||scoped.match(/"financialCurrency"\s*:\s*"([A-Z]{3})"/)?.[1]||null;
 const pageText=clean(html);const quoteCurrency=current.currency||bundle.summary.price?.currency||scoped.match(/"currency"\s*:\s*"([A-Z]{3})"/)?.[1]||pageText.match(/Currency in ([A-Z]{3})/)?.[1]||null;
 const dateValue=raw(current.regularMarketTime);const asof=dateValue?new Date(dateValue*1000).toISOString():null;const quoteFrame=`Yahoo Finance:${ticker}:quote:${asof||retrieved_at}`;const tableFrame=`Yahoo Finance:${ticker}:statistics:${retrieved_at}`;
 const labels={'Price':[/^Price$/i],'Market Cap':[/^Market Cap(?:italization)?(?:\s|\(|$)/i],'Enterprise Value':[/^Enterprise Value(?:\s|\(|$)/i],'Sales':[/^Revenue\s*\(ttm\)/i],'EBITDA':[/^EBITDA(?:\s|$)/i],'Income':[/^Net Income Avi to Common\s*\(ttm\)/i,/^Net Income.*\(ttm\)/i],'EV/Sales':[/^Enterprise Value\/Revenue/i],'EV/EBITDA':[/^Enterprise Value\/EBITDA/i],'P/E':[/^Trailing P\/E/i],'Shs Outstand':[/^Shares Outstanding/i]};
 const structured={'Price':'regularMarketPrice','Market Cap':'marketCap','Enterprise Value':'enterpriseValue','Sales':'totalRevenue','EBITDA':'ebitda','Income':'netIncomeToCommon','EV/Sales':'enterpriseToRevenue','EV/EBITDA':'enterpriseToEbitda','P/E':'trailingPE','Shs Outstand':'sharesOutstanding'};
 const tables=[...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map(table=>({ttm:/Revenue\s*\(ttm\)/i.test(clean(table[1])),rows:[...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row=>[...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(cell=>clean(cell[1]))).filter(row=>row.length>=2)}));
 const quarter=tables.flatMap(table=>table.rows).find(row=>/^Most Recent Quarter/.test(row[0]))?.[1];const parsedQuarter=quarter?new Date(quarter+' UTC'):null;const period_end=parsedQuarter&&!Number.isNaN(parsedQuarter.valueOf())?parsedQuarter.toISOString().slice(0,10):null;
 const pageSymbol=clean(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]||'');const targetPage=pageSymbol.includes('('+ticker+')')||new RegExp('\\b'+ticker+'\\b').test(pageSymbol);
 const periodEpoch=raw(bundle.summary.defaultKeyStatistics?.mostRecentQuarter);const bundlePeriodEnd=periodEpoch?new Date(periodEpoch*1000).toISOString().slice(0,10):null;
 const facts={};let tableMarketCap=null;for(const key of METRICS){let value=null,shown=null;let provenance='displayed statistic';let stamp=null;let frame=tableFrame;
 // Prefer the target page's displayed current column over embedded historical or unrelated quote records.
 if(targetPage)for(const table of tables){for(const row of table.rows){if(labels[key]?.some(pattern=>pattern.test(row[0]))&&(key!=='EBITDA'||/ttm/i.test(row[0])||table.ttm)){value=number(row[1]);if(value!==null){shown=row[1];break;}}}if(value!==null)break;}
 if(key==='Market Cap')tableMarketCap=value;
 if(key==='Price'&&targetPage){const priceNode=html.match(/<span\b[^>]*data-testid=["']qsp-price["'][^>]*>([\s\S]*?)<\/span>/i);if(priceNode){value=number(clean(priceNode[1]));shown=clean(priceNode[1]);}else for(const tag of html.matchAll(/<fin-streamer\b([^>]*)>([\s\S]*?)<\/fin-streamer>/gi)){if(tag[1].includes('data-symbol="'+ticker+'"')&&tag[1].includes('data-field="regularMarketPrice"')){value=number(clean(tag[2]));shown=clean(tag[2]);break;}}}
 if(['Price','Market Cap','Shs Outstand'].includes(key)){
 const bundled=raw(current[structured[key]]);if(bundled!==null){value=bundled;shown=display(value);provenance='target-bound regular-market quote record';stamp=asof;frame=quoteFrame;}
 else if(key==='Price'){stamp=null;frame=null;provenance='displayed price; timestamp unconfirmed';}
 else{stamp=null;frame=tableFrame;}
 }
 if(financial.has(key)){const currentValue=raw(bundle.summary.financialData?.[structured[key]]??bundle.summary.defaultKeyStatistics?.[structured[key]]);if(currentValue!==null){value=currentValue;shown=display(value);provenance='target-bound TTM financial record';}}
 if(value===null)value=jsonField(scoped,structured[key]);
 facts[key]=value===null?null:fact(key,value,'Yahoo Finance',url,{display:shown??display(value),currency:financial.has(key)?financialCurrency:quoteCurrency,as_of:stamp,period_end:financial.has(key)?(bundlePeriodEnd||(targetPage?period_end:null)):null,retrieved_at,snapshot_id:frame,market_session:stamp?'regular':'unconfirmed',provenance});}
 if(facts['Enterprise Value']&&tableMarketCap!==null)facts['Enterprise Value'].reference_market_cap={value:tableMarketCap,currency:quoteCurrency,snapshot_id:tableFrame,provenance:'Market cap displayed in the same valuation table',as_of:null};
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
function compatible(a,b){if(['Price','Market Cap','Enterprise Value','EV/Sales','EV/EBITDA','P/E'].includes(a.key)&&(!a.as_of||!b.as_of)&&a.source!==b.source)return false;if(a.basis!==b.basis)return false;if(!ratios.has(a.key)&&a.key!=='Shs Outstand'&&(!a.currency||!b.currency||a.currency!==b.currency))return false;if(a.period_end&&b.period_end&&a.period_end!==b.period_end)return false;if(a.as_of&&b.as_of&&a.as_of!==b.as_of)return false;return true;}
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
 const supplemental=observations.filter(f=>['SEC Filings','Stock Analysis','Google Finance'].includes(f.source));const differences=supplemental.filter(f=>f.source!==selected.source&&f.currency===selected.currency&&f.basis===selected.basis&&Math.abs(f.value-selected.value)>Math.max(Math.abs(f.value),Math.abs(selected.value),1)*.005);
 if(differences.length)reason+=' Additional source figures differ; inspect their periods, definitions and quote dates.';
 return {...selected,status,reason,observations,additional_source_differences:differences.map(f=>({source:f.source,value:f.value,period_end:f.period_end,as_of:f.as_of}))};
}
export async function readPage(source,url,fetcher,options={}){
 const wait=cooldown.get(source);if(wait&&wait.until>Date.now())return {source,status:'cooldown',url,http_status:wait.http_status,checked_at:wait.checked_at,retry_after:new Date(wait.until).toISOString(),reason:`Source access was rejected earlier (HTTP ${wait.http_status}); paused to respect the restriction. This company was not checked during cooldown.`};
 try{const response=await fetcher(url,{signal:AbortSignal.timeout(9000),headers:{'User-Agent':source==='Google Finance'?'Mozilla/5.0 (compatible; CCAWorkspace/1.2; +https://cca-workspace.netlify.app)':'CCAWorkspace/1.2 (https://cca-workspace.netlify.app; public financial research)','Accept':options.json?'application/json':'text/html'}});const checked_at=new Date().toISOString();if(!response.ok){const status=response.status===403?'blocked':response.status===429?'rate-limited':response.status===401?'access-required':'error';if([401,403,429].includes(response.status)){const retry=Number(response.headers.get('retry-after'));cooldown.set(source,{until:Date.now()+(response.status===429?Math.max(Number.isFinite(retry)?retry:60,60)*1000:600000),http_status:response.status,checked_at});}return {source,status,url,http_status:response.status,checked_at,retry_after:cooldown.get(source)?.until?new Date(cooldown.get(source).until).toISOString():null,reason:`HTTP ${response.status}; no access bypass or immediate retry attempted.`};}const html=await response.text();if(html.length>(options.json?20000000:3000000))return {source,status:'error',url,checked_at,reason:'Unexpected page size.'};if(/<title>[^<]*(?:Just a moment|Access Denied|Robot Check|Consent)/i.test(html))return {source,status:'access-required',url,checked_at,reason:'The page requires an interactive access check; it was not bypassed.'};return {source,status:'retrieved',url,checked_at,html};}catch(error){return {source,status:error.name==='TimeoutError'||error.name==='AbortError'?'timeout':'error',url,checked_at:new Date().toISOString(),reason:error.name==='TimeoutError'?'Source request timed out.':error.message};}
}
export async function enrichSources(quote,fetcher=fetch){
 const ticker=quote.ticker;const slug=quote.name.toLowerCase().replace(/\b(inc|corp|corporation|co|ltd|adr|group|se)\b\.?/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||ticker.toLowerCase();
 const macroBase=`https://www.macrotrends.net/stocks/charts/${encodeURIComponent(ticker)}/${slug}`;
 const yahooURL=`https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}/key-statistics/`;
 // Finviz was read first. Read Macrotrends for fallback and Yahoo for conflict resolution.
 const [macro,yahoo,stock,sec]=await Promise.all([readPage('Macrotrends',`${macroBase}/ebitda`,fetcher),readPage('Yahoo Finance',yahooURL,fetcher),readPage('Stock Analysis',`https://stockanalysis.com/stocks/${encodeURIComponent(ticker.toLowerCase())}/statistics/`,fetcher),readSEC(ticker,readPage,fetcher)]);
 const exchange=sec.identity?.exchange;const googleExchange=/^nasdaq$/i.test(exchange||'')?'NASDAQ':/^nyse$/i.test(exchange||'')?'NYSE':/^nyse american$/i.test(exchange||'')?'NYSEAMERICAN':null;
 const google=googleExchange?await readPage('Google Finance',`https://www.google.com/finance/quote/${encodeURIComponent(ticker)}:${googleExchange}?hl=en`,fetcher):{source:'Google Finance',status:'not-found',checked_at:new Date().toISOString(),url:'https://www.google.com/finance/',reason:'No supported exchange identity was confirmed by the SEC directory; no listing was guessed.'};
 let macroFacts=macro.html?parseMacro(macro.html,macro.url,'EBITDA'):{};const details=[];
 if(macro.status==='retrieved'){const pages=await Promise.all([['Sales','revenue'],['Income','net-income']].map(async([key,path])=>({key,page:await readPage('Macrotrends',`${macroBase}/${path}`,fetcher)})));for(const {key,page}of pages){details.push(page);if(page.html)Object.assign(macroFacts,parseMacro(page.html,page.url,key));}}

 const yahooFacts=yahoo.html?parseYahoo(yahoo.html,yahoo.url):{};
 const datasets={'Finviz':finvizFacts(quote),'Macrotrends':macroFacts,'Yahoo Finance':yahooFacts,'SEC Filings':sec.facts,'Stock Analysis':stock.html?parseStockAnalysis(stock.html,stock.url):{},'Google Finance':google.html?parseGoogleFinance(google.html,google.url):{}};
 const finvizStatus={source:'Finviz',status:quote.finviz_error?'error':'retrieved',url:quote.source_url,checked_at:quote.retrieved_at,reason:quote.finviz_error||null};
 const statuses=[finvizStatus,macro,yahoo,...details,stock,...sec.checks,google].map(({html,...status})=>status);
 const decisions=Object.fromEntries(METRICS.map(key=>[key,resolveLiveMetric(key,datasets,statuses)]));
 return reconcileMarket({...quote,fields:Object.fromEntries(METRICS.map(key=>[key,decisions[key].display])),metric_sources:decisions,source_checks:statuses,source_flow_version:2,status:'source-flow-applied',note:'Finviz → Macrotrends → Yahoo Finance, then SEC Filings → Stock Analysis → Google Finance fallback applied per metric. Inspect each metric for values, comparisons, currency/period limits and access failures.'},datasets);
}
