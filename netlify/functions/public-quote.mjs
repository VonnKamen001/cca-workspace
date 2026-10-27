import {normalizeQuote} from '../lib/normalization.mjs';
import {enrichSources} from '../lib/source-flow.mjs';
const cache = new Map();
let industryBlockedUntil=0;
const aliases={apple:'AAPL',microsoft:'MSFT',nvidia:'NVDA',amazon:'AMZN',alphabet:'GOOGL',google:'GOOGL',meta:'META',tesla:'TSLA',netflix:'NFLX',adobe:'ADBE',salesforce:'CRM',oracle:'ORCL',walmart:'WMT',costco:'COST',intel:'INTC',amd:'AMD'};
const text=html=>html.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
export function parsePublicQuote(html,ticker){
 const title=html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]||'';
 const name=text(title).replace(new RegExp(`^${ticker.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\s*[-–]\\s*`,'i'),'').replace(/\s+Stock Price and Quote.*$/i,'');
 const snapshot=[...html.matchAll(/<table\b[^>]*class="[^"]*snapshot-table2[^\"]*"[^>]*>([\s\S]*?)<\/table>/gi)].map(match=>match[1]).join('\n');
 if(!snapshot||!name||name==='Finviz - Stock Screener')throw new Error('Finviz did not return a readable company quote.');
 const cells=[...snapshot.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>text(m[1]));
 const values={};for(let i=0;i+1<cells.length;i+=2)values[cells[i]]=cells[i+1];
 const industryLink=html.match(/<a[^>]+href="[^"]*[?&](?:amp;)?f=(ind_[a-z0-9_]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
 const keys=['EBITDA','Market Cap','Enterprise Value','Income','Sales','P/E','EV/EBITDA','EV/Sales','Shs Outstand','Price'];
 const fields=Object.fromEntries(keys.map(key=>[key,values[key]&&values[key]!=='-'?values[key]:null]));
 const peersStart=html.indexOf('>Peers</a>'),peersEnd=html.indexOf('>Held by</a>',peersStart);
 const peersSection=peersStart>=0?html.slice(peersStart,peersEnd>peersStart?peersEnd:peersStart+30000):'';
 const peerDetails=[...peersSection.matchAll(/<span\b[^>]*data-boxover-ticker="[A-Z0-9.-]{1,15}"[^>]*>/g)].map(match=>{const attr=key=>match[0].match(new RegExp('data-boxover-'+key+'="([^"]*)"'))?.[1];return {ticker:attr('ticker'),name:text(attr('company')||''),industry:text(attr('industry')||''),market_cap:attr('value')||null};}).filter(p=>p.ticker&&p.ticker!==ticker);
 const peers=peerDetails.map(p=>p.ticker);
 let quote_as_of=null;const chartJSON=html.match(/\bvar\s+data\s*=\s*(\{[\s\S]*?\});\s*window\.globalChartConfig\.quoteData\s*=\s*data/);
 if(chartJSON){try{const chart=JSON.parse(chartJSON[1]);const price=Number(fields.Price);const age=Date.now()-chart.lastTime*1000;if(chart.ticker===ticker&&Number.isFinite(chart.lastClose)&&Number.isFinite(price)&&Math.abs(chart.lastClose-price)<=Math.max(price,1)*.0001&&Number.isFinite(age)&&age>=-300000&&age<14*86400000)quote_as_of=new Date(chart.lastTime*1000).toISOString();}catch{}}
 return {ticker,name,quote_as_of,industry:industryLink?text(industryLink[2]):null,industry_filter:industryLink?.[1]||null,fields,peer_details:peerDetails,peers:[...new Set(peers)].filter(t=>t!==ticker).slice(0,12),source:'Finviz',source_url:`https://finviz.com/quote.ashx?t=${encodeURIComponent(ticker)}`,retrieved_at:new Date().toISOString(),status:'unverified',period:'Reporting period not established',note:'Public-page figures, not cross-checked. Reporting periods and quote timestamps may differ. No full valuation is generated from this snapshot.'};
}
async function quote(ticker,fresh=false){
 const saved=cache.get(ticker);if(!fresh&&saved&&Date.now()-saved.time<60000)return saved.value;
 const response=await fetch(`https://finviz.com/quote.ashx?t=${encodeURIComponent(ticker)}&p=d`,{signal:AbortSignal.timeout(10000),headers:{'User-Agent':'CCAWorkspace/1.0 (public quote research)','Accept':'text/html'}});
 if(!response.ok)throw new Error(`Finviz returned HTTP ${response.status}. Public-page access is unavailable; no retry or access bypass was attempted.`);
 const html=await response.text();if(html.length>2000000)throw new Error('Unexpected quote response size.');
 const value=parsePublicQuote(html,ticker);cache.set(ticker,{time:Date.now(),value});if(cache.size>150)cache.delete(cache.keys().next().value);return value;
}

export function parseIndustryPeers(html){
 const parts=html.split(/data-row-key="([A-Z0-9.-]+)"/g);const companies=[];
 for(let i=1;i<parts.length;i+=2){const ticker=parts[i],body=parts[i+1];const cell=key=>{const match=body.match(new RegExp('<div[^>]+data-column-id="'+key+'"[^>]*>([\\s\\S]*?)<\\/div>','i'));return match?text(match[1]):null;};companies.push({ticker,name:cell('company'),industry:cell('industry'),market_cap:cell('marketCap')});}
 return companies;
}
export function numericFigure(value){if(value===null||value===undefined)return null;const match=String(value).replaceAll(',','').match(/^(-?\d+(?:\.\d+)?)\s*([KMBT])?$/i);if(!match)return null;return Number(match[1])*({K:1e3,M:1e6,B:1e9,T:1e12}[match[2]?.toUpperCase()]||1);}
export function rankSuggestedPeers(target){
 const size=numericFigure(target.fields['Market Cap']);const family=target.industry?.split(' - ')[0];const tier=peer=>peer.industry===target.industry?0:family&&peer.industry?.split(' - ')[0]===family?1:2;const distance=peer=>{const cap=numericFigure(peer.market_cap);return size>0&&cap>0?Math.abs(Math.log(cap/size)):1e9;};
 return [...(target.peer_details||[])].sort((a,b)=>tier(a)-tier(b)||distance(a)-distance(b)).map(peer=>({...peer,selection:peer.industry===target.industry?'Same industry; ranked by market-cap proximity':tier(peer)===1?'Related industry; Finviz suggested peer':'Finviz suggested peer; review business comparability',scale_gap:size>0&&numericFigure(peer.market_cap)>0?Math.max(size/numericFigure(peer.market_cap),numericFigure(peer.market_cap)/size):null}));
}
async function discoverPeers(target){
 if(Date.now()<industryBlockedUntil)throw new Error('The public industry screener is temporarily unavailable; using industry metadata from the accessible quote page.');
 if(!/^ind_[a-z0-9_]+$/.test(target.industry_filter||''))throw new Error('The public page does not provide a readable industry filter.');
 const key='industry:'+target.industry_filter;let pool=cache.get(key)?.value;
 if(!pool||Date.now()-cache.get(key).time>600000){const response=await fetch(`https://finviz.com/screener.ashx?v=111&f=${target.industry_filter}&o=-marketcap`,{signal:AbortSignal.timeout(10000),headers:{'User-Agent':'CCAWorkspace/1.0 (public industry research)','Accept':'text/html'}});if(!response.ok){if(response.status===403||response.status===429)industryBlockedUntil=Date.now()+600000;throw new Error(`Public industry discovery unavailable (HTTP ${response.status}).`);}const html=await response.text();if(html.length>3000000)throw new Error('Unexpected industry response size.');pool=parseIndustryPeers(html);if(!pool.length)throw new Error('No readable companies in the public industry screener.');cache.set(key,{time:Date.now(),value:pool});}
 const targetSize=numericFigure(target.fields['Market Cap']);const distance=c=>{const size=numericFigure(c.market_cap);return targetSize>0&&size>0?Math.abs(Math.log(size/targetSize)):Number.MAX_VALUE;};
 const ranked=pool.filter(c=>c.ticker!==target.ticker&&c.industry?.toLowerCase()===target.industry?.toLowerCase()).sort((a,b)=>distance(a)-distance(b)).map(c=>({...c,selection:'Same industry; ranked by market-cap proximity within the public screener results',scale_gap:targetSize>0&&numericFigure(c.market_cap)>0?Math.max(targetSize/numericFigure(c.market_cap),numericFigure(c.market_cap)/targetSize):null}));
 for(const peer of rankSuggestedPeers(target))if(ranked.length<5&&!ranked.some(c=>c.ticker===peer.ticker))ranked.push(peer);
 return ranked.slice(0,12);
}

export default async(request)=>{
 if(request.method!=='GET')return Response.json({error:'GET only.'},{status:405,headers:{Allow:'GET'}});
 const query=(new URL(request.url).searchParams.get('query')||'').trim();
 const ticker=query.match(/\(([A-Z0-9.-]{1,15})\)$/i)?.[1]?.toUpperCase()||aliases[query.toLowerCase()]||query.toUpperCase();
 if(ticker==='APPL')return Response.json({error:'Did you mean Apple? Apple’s ticker is AAPL, not APPL.',suggestion:{ticker:'AAPL',name:'Apple'}},{status:400,headers:{'Cache-Control':'no-store'}});
 if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker))return Response.json({error:'Please enter the stock ticker, such as AAPL. Name lookup currently supports a small set of common companies.'},{status:400});
 try{let primary;try{primary=await quote(ticker,new URL(request.url).searchParams.get('fresh')==='1');}catch(error){primary={ticker,name:ticker,fields:{},peers:[],peer_details:[],industry:null,source:'Finviz',source_url:`https://finviz.com/quote.ashx?t=${encodeURIComponent(ticker)}`,retrieved_at:new Date().toISOString(),finviz_error:error.message};}const result=await enrichSources(primary);if(!Object.values(result.fields).some(value=>numericFigure(value)!==null))return Response.json({error:`No usable financial figures were retrieved for ${ticker}. Check the ticker or try again later; source access may be blocked.`},{status:502,headers:{'Cache-Control':'no-store'}});if(new URL(request.url).searchParams.get('discover')==='1'){try{result.peer_candidates=await discoverPeers(result);result.peer_discovery='same-industry';}catch(error){result.peer_candidates=rankSuggestedPeers(result);result.peer_discovery='suggested-fallback';result.discovery_note=error.message;}}return Response.json(await normalizeQuote(result),{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});}catch(error){return Response.json({error:error.name==='TimeoutError'?'Finviz did not respond in time. Try later or import source snapshots.':error.message},{status:502,headers:{'Cache-Control':'no-store'}});}
};
export const config={rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip','domain'],action:'rate_limit'}};
