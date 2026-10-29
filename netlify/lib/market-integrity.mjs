const keys=['Price','Market Cap','Enterprise Value','Shs Outstand'];
const positive=f=>Number.isFinite(f?.value)&&f.value>0;
export function reconcileMarket(quote,datasets){
 const decisions={...quote.metric_sources};const candidates=[];
 for(const source of ['Finviz','Yahoo Finance','Stock Analysis','Google Finance']){
 const facts=datasets[source]||{},price=facts.Price,cap=facts['Market Cap'],shares=facts['Shs Outstand'];
 if(!positive(price)||!positive(cap)||!positive(shares)||price.currency!==cap.currency){candidates.push({source,valid:false,reason:'A same-currency price, market cap and reported shares are required.'});continue;}
 const frame=price.snapshot_id;const aligned=!!frame&&frame===cap.snapshot_id&&frame===shares.snapshot_id;const implied=price.value*shares.value;const difference=Math.abs(cap.value-implied)/Math.max(cap.value,implied);
 const valid=aligned&&difference<=.005;candidates.push({source,valid,reason:!aligned?'Price, cap and shares are not bound to one source snapshot.':difference>.005?'Market cap differs from price × reported shares by more than 0.5%. Share-class/ADR basis or quote timing needs review.':'Price, market cap and reported shares reconcile within the 0.5% rounding/basis tolerance.',difference,implied_market_cap:implied,reported_market_cap:cap.value,price:price.value,shares:shares.value,quote_as_of:price.as_of||null,snapshot_id:frame||null});
 }
 const valid=candidates.filter(c=>c.valid);let chosen=valid[0];
 // A Yahoo override may select the quote group only when both frames have confirmed near-synchronous times.
 const f=valid.find(c=>c.source==='Finviz'),y=valid.find(c=>c.source==='Yahoo Finance');
 if(f&&y&&f.quote_as_of&&y.quote_as_of&&Math.abs(Date.parse(f.quote_as_of)-Date.parse(y.quote_as_of))<=300000&&Math.abs(f.reported_market_cap-y.reported_market_cap)/Math.max(f.reported_market_cap,y.reported_market_cap)>.005)chosen=y;
 const notes=[];let evUsable=false;let evMethod=null;
 if(chosen){const facts=datasets[chosen.source];for(const key of ['Price','Market Cap','Shs Outstand']){const original=decisions[key];decisions[key]={...facts[key],observations:original?.observations||[],status:'snapshot-selected',reason:`${chosen.source} supplies the internally consistent quote group. ${chosen.reason} ${chosen.quote_as_of?'The source quote timestamp is retained.':'Exact market quote time is unconfirmed; retrieval time is not substituted.'}`};}
 const original=decisions['Enterprise Value'];const ev=facts['Enterprise Value'];const cap=facts['Market Cap'];
 if(positive(ev)&&ev.currency===cap.currency&&ev.snapshot_id===cap.snapshot_id){evUsable=true;evMethod='same-source snapshot';decisions['Enterprise Value']={...ev,observations:original?.observations||[],status:'snapshot-selected',reason:`Enterprise value is retained from the same ${chosen.source} snapshot as price and market cap. Exact EV timestamp and individual balance-sheet adjustments may remain unconfirmed.`};}
 else if(positive(ev)&&ev.currency===cap.currency&&positive(ev.reference_market_cap)){
 // Preserve the provider's full EV-equity bridge; do not assume missing debt, cash or minority interests are zero.
 const reference=ev.reference_market_cap,bridge=ev.value-reference.value,value=cap.value+bridge;
 if(reference.snapshot_id===ev.snapshot_id&&reference.currency===cap.currency&&value>0){evUsable=true;evMethod='rebased provider bridge';decisions['Enterprise Value']={...ev,value,display:String(value),as_of:cap.as_of,snapshot_id:cap.snapshot_id,status:'derived-rebased',derived:true,reference_value:ev.value,reference_market_cap:reference,bridge_value:bridge,bridge_as_of:ev.as_of||null,reason:'Indicative EV = current quote market cap + (reported EV − market cap from the same statistics table). This preserves the provider’s inferred non-equity bridge; that bridge may be dated or rounded and is not independently verified.',observations:original?.observations||[]};notes.push('EV is estimated by rebasing a reported statistics-table bridge, not presented as a fresh reported EV.');}
 }
 if(!evUsable){decisions['Enterprise Value']={key:'Enterprise Value',value:null,display:null,source:null,status:'snapshot-unconfirmed',observations:original?.observations||[],reason:'No enterprise value can be aligned with the selected quote group. EV multiples and EV-based valuation are withheld.'};notes.push('Enterprise value could not be aligned with the quote group.');}
 if(!chosen.quote_as_of)notes.push('Exact quote time is unconfirmed. These are source snapshot figures, not a certified real-time quote.');
 }else{notes.push('No internally consistent price / cap / reported-share snapshot was found. Derived multiples and valuation are withheld.');}
 const result={status:chosen?'quote-coherent':'unconfirmed',source:chosen?.source||null,snapshot_id:chosen?.snapshot_id||null,quote_as_of:chosen?.quote_as_of||null,quote_session:chosen?datasets[chosen.source].Price.market_session||'source snapshot':null,ev_usable:evUsable,ev_method:evMethod,tolerance:.005,candidates,notes,checked_at:new Date().toISOString()};
 return {...quote,metric_sources:decisions,fields:{...quote.fields,...Object.fromEntries(keys.map(key=>[key,decisions[key]?.display??null]))},market_integrity:result};
}
