import {resolveLiveMetric} from './source-flow.mjs';
const fxCache=new Map();
const moneyKeys=new Set(['Price','Market Cap','Enterprise Value','Sales','EBITDA','Income']);
export async function usdRate(currency,fetcher=fetch){
 if(currency==='USD')return {currency,rate:1,status:'identity',as_of:null};
 if(!/^[A-Z]{3}$/.test(currency||''))return {currency,status:'unknown-currency',rate:null};
 const saved=fxCache.get(currency);if(saved&&saved.until>Date.now())return saved.value;
 const symbol=`USD${currency}=X`,url=`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
 let value;try{
 const response=await fetcher(url,{signal:AbortSignal.timeout(6000),headers:{'User-Agent':'CCAWorkspace/1.0 (currency comparison)','Accept':'application/json'}});
 if(!response.ok){value={currency,rate:null,status:response.status===429?'rate-limited':'blocked',http_status:response.status,url};}
 else{const data=await response.json();const meta=data.chart?.result?.[0]?.meta;const stamp=meta?.regularMarketTime;const age=Date.now()-stamp*1000;
 if(![symbol,`${currency}=X`].includes(meta?.symbol)||meta.currency!==currency||!(meta.regularMarketPrice>0)||!Number.isFinite(age)||age>7*86400000||age< -86400000)throw new Error('No recent, matching Yahoo FX quote.');
 value={currency,quote_symbol:meta.symbol,rate:1/meta.regularMarketPrice,status:'retrieved',as_of:new Date(stamp*1000).toISOString(),url,source_url:`https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/`,method:'USD per original currency unit; inverse of Yahoo USD currency pair'};}
 }catch(error){value={currency,rate:null,status:'unavailable',url,reason:error.message};}
 value.checked_at=new Date().toISOString();value.retry_after=new Date(Date.now()+(value.rate?3600000:600000)).toISOString();fxCache.set(currency,{until:Date.parse(value.retry_after),value});return value;
}
export async function normalizeQuote(quote,fetcher=fetch){
 const normalized={};const rates={};
 for(const [key,original] of Object.entries(quote.metric_sources||{})){
 let decision=original;
 let currency=decision.currency;let corroborated=null;
 if(moneyKeys.has(key)&&!currency&&Number.isFinite(decision.value)){
 const matches=(decision.observations||[]).filter(o=>o.currency&&Math.abs(o.value-decision.value)<=Math.max(Math.abs(decision.value),1)*.005);
 const currencies=[...new Set(matches.map(o=>o.currency))];if(currencies.length===1){currency=currencies[0];corroborated=matches.find(o=>o.currency===currency);}
 }
 if(moneyKeys.has(key)&&!currency){
 const verified=(original.observations||[]).filter(f=>f.currency&&Number.isFinite(f.value)&&(!['Sales','EBITDA','Income'].includes(key)||f.basis==='TTM'));
 if(verified.length){const datasets=Object.fromEntries(verified.map(f=>[f.source,{[key]:f}]));const resolved=resolveLiveMetric(key,datasets,quote.source_checks||[]);decision={...resolved,observations:original.observations,reason:'USD view uses the first usable confirmed-currency source under the source priority rule. The original selected figure is retained in the original-currency view. '+resolved.reason};currency=decision.currency;}
 }
 if(!moneyKeys.has(key)){normalized[key]={...decision,original_currency:null,original_value:decision.value,normalization:'not-monetary'};continue;}
 if(currency&&!rates[currency])rates[currency]=await usdRate(currency,fetcher);
 const fx=rates[currency];const value=Number.isFinite(decision.value)&&fx?.rate?decision.value*fx.rate:null;
 normalized[key]={...decision,value,display:value===null?null:String(value),currency:value===null?null:'USD',original_value:decision.value,original_currency:currency||null,fx:fx||null,normalization:value===null?'unavailable':fx.rate===1?'USD source figure':'spot FX conversion',original_priority_source:original.source,currency_evidence:corroborated?{source:corroborated.source,url:corroborated.url,reason:'Currency corroborated by a matching source figure within 0.5%; reporting date remains independently checked.'}:null};
 }
 return {...quote,normalized,fx_rates:rates,normalized_at:new Date().toISOString(),normalization_note:'USD monetary comparison. FX uses current Yahoo quotes, not historical TTM average rates. Original source figures are retained. Unknown currencies and failed FX are excluded.'};
}
