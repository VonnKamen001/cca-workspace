const cache = new Map();
const aliases={apple:'AAPL',microsoft:'MSFT',nvidia:'NVDA',amazon:'AMZN',alphabet:'GOOGL',google:'GOOGL',meta:'META',tesla:'TSLA',netflix:'NFLX',adobe:'ADBE',salesforce:'CRM',oracle:'ORCL',walmart:'WMT',costco:'COST',intel:'INTC',amd:'AMD'};
const text=html=>html.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
export function parsePublicQuote(html,ticker){
 const title=html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]||'';
 const name=text(title).replace(new RegExp(`^${ticker.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\s*[-–]\\s*`,'i'),'').replace(/\s+Stock Price and Quote.*$/i,'');
 const snapshot=[...html.matchAll(/<table\b[^>]*class="[^"]*snapshot-table2[^\"]*"[^>]*>([\s\S]*?)<\/table>/gi)].map(match=>match[1]).join('\n');
 if(!snapshot||!name||name==='Finviz - Stock Screener')throw new Error('Finviz did not return a readable company quote.');
 const cells=[...snapshot.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>text(m[1]));
 const values={};for(let i=0;i+1<cells.length;i+=2)values[cells[i]]=cells[i+1];
 const keys=['Market Cap','Enterprise Value','Income','Sales','P/E','EV/EBITDA','EV/Sales','Shs Outstand','Price'];
 const fields=Object.fromEntries(keys.map(key=>[key,values[key]&&values[key]!=='-'?values[key]:null]));
 const peers=[...html.matchAll(/data-boxover-ticker="([A-Z0-9.-]{1,15})"/g)].map(m=>m[1]);
 return {ticker,name,fields,peers:[...new Set(peers)].filter(t=>t!==ticker).slice(0,6),source:'Finviz',source_url:`https://finviz.com/quote.ashx?t=${encodeURIComponent(ticker)}`,retrieved_at:new Date().toISOString(),status:'unverified',period:'Reporting period not established',note:'Public-page figures, not cross-checked. Reporting periods and quote timestamps may differ. No full valuation is generated from this snapshot.'};
}
async function quote(ticker){
 const saved=cache.get(ticker);if(saved&&Date.now()-saved.time<600000)return saved.value;
 const response=await fetch(`https://finviz.com/quote.ashx?t=${encodeURIComponent(ticker)}&p=d`,{signal:AbortSignal.timeout(10000),headers:{'User-Agent':'CCAWorkspace/1.0 (public quote research)','Accept':'text/html'}});
 if(!response.ok)throw new Error(`Finviz returned HTTP ${response.status}. Public-page access is unavailable; no retry or access bypass was attempted.`);
 const html=await response.text();if(html.length>2000000)throw new Error('Unexpected quote response size.');
 const value=parsePublicQuote(html,ticker);cache.set(ticker,{time:Date.now(),value});if(cache.size>150)cache.delete(cache.keys().next().value);return value;
}
export default async(request)=>{
 if(request.method!=='GET')return Response.json({error:'GET only.'},{status:405,headers:{Allow:'GET'}});
 const query=(new URL(request.url).searchParams.get('query')||'').trim();
 const ticker=query.match(/\(([A-Z0-9.-]{1,15})\)$/i)?.[1]?.toUpperCase()||aliases[query.toLowerCase()]||query.toUpperCase();
 if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker))return Response.json({error:'Please enter the stock ticker, such as AAPL. Name lookup currently supports a small set of common companies.'},{status:400});
 try{const result=await quote(ticker);return Response.json(result,{headers:{'Cache-Control':'private, max-age=300','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});}catch(error){return Response.json({error:error.name==='TimeoutError'?'Finviz did not respond in time. Try later or import source snapshots.':error.message},{status:502,headers:{'Cache-Control':'no-store'}});}
};
export const config={rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip','domain'],action:'rate_limit'}};
