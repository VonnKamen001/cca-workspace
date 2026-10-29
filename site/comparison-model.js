import {figure} from './peer-model.js?v=20261028-six-sources-r2';
export const MONETARY=['Price','Market Cap','Enterprise Value','Sales','EBITDA','Income'];
export const MULTIPLES={'EV/EBITDA':['Enterprise Value','EBITDA'],'EV/Sales':['Enterprise Value','Sales'],'P/E':['Market Cap','Income']};
export function metric(quote,key,mode='usd'){
 if(!quote)return {value:null,reason:'Company data unavailable'};
 if(mode==='reported'){const fact=quote.metric_sources?.[key]||{};const reported=Number.isFinite(fact.value)?fact.value:figure(quote.fields?.[key]);if(key==='P/E'&&reported===null){const calculated=metric(quote,key,'usd');if(Number.isFinite(calculated.value)||calculated.display_label)return {...calculated,reason:calculated.reason+' The source does not report this ratio, so the value is calculated from available inputs.'};}return {...fact,value:reported,negative_earnings:key==='P/E'&&reported<0,reason:fact.reason||'Reported source figure'};}
 if(MULTIPLES[key]){
 const integrity=quote.market_integrity;const safe=integrity?.status==='quote-coherent'&&(key==='P/E'||integrity.ev_usable);
 if(!safe)return {key,value:null,basis:'TTM',reason:'Market snapshot consistency is unconfirmed. Refresh; derived multiples are withheld.'};
 const [top,bottom]=MULTIPLES[key].map(k=>metric(quote,k,'usd'));
 const denominatorAllowed=key!=='EV/Sales'?Number.isFinite(bottom.value)&&bottom.value!==0:bottom.value>0;
 const valid=top.value>0&&denominatorAllowed&&bottom.basis==='TTM'&&top.currency===bottom.currency;
 const value=valid?top.value/bottom.value:null;const negativeEarnings=key==='P/E'&&Number.isFinite(value)&&value<0;const negativeEBITDA=key==='EV/EBITDA'&&Number.isFinite(value)&&value<0;const negativeDenominator=negativeEarnings||negativeEBITDA;const zeroEarnings=key==='P/E'&&bottom.value===0;const missingReason=zeroEarnings?'P/E is undefined because TTM net income is zero.':'Needs positive enterprise/equity value and a confirmed-currency TTM denominator (nonzero earnings for P/E).';const reported=(quote.metric_sources?.[key]?.observations||[]).find(f=>f.source===integrity.source)||quote.metric_sources?.[key];const definitionWarning=value>0&&reported?.value>0&&Math.abs(value-reported.value)/Math.max(value,reported.value)>.005;
 return {key,value,negative_earnings:negativeEarnings,negative_denominator:negativeDenominator,negative_label:negativeEBITDA?'Negative EBITDA · excluded from EV/EBITDA valuation':negativeEarnings?'Negative earnings · excluded from P/E valuation':null,display_label:zeroEarnings?'N/M — zero earnings':null,basis:'TTM',period_end:bottom.period_end,currency:null,source:'Calculated',market_integrity:integrity,reported_multiple:reported,definition_warning:definitionWarning,reason:(negativeEBITDA?'Calculated EV/EBITDA = enterprise value / TTM EBITDA. Negative EBITDA produces a negative multiple; displayed for completeness and excluded from EV/EBITDA peer summaries and valuation.':negativeEarnings?'Calculated P/E = market cap / TTM net income. Negative earnings produce a negative multiple; displayed for completeness and excluded from P/E peer summaries and valuation.':valid?'Calculated from selected USD inputs; unadjusted TTM.':missingReason)+(definitionWarning?` The source-reported multiple (${reported.value.toFixed(2)}×) differs. Financial definitions, share basis or timing need review; the two ratios are not certified as equivalent.`:''),as_of:top.as_of};
 }
 const fact=quote.normalized?.[key];return fact?{...fact,reason:fact.normalization==='unavailable'?'Currency or FX unavailable; excluded from USD comparison.':fact.reason}:{value:null,reason:'USD normalization unavailable'};
}
export function periodEligible(fact,targetFact,policy='rolling'){
 const financial=['Sales','EBITDA','Income'].includes(fact.key)||!!MULTIPLES[fact.key]||['TTM','reported-multiple','annual'].includes(fact.basis);
 if(!financial)return true;
 if(fact.basis!=='TTM'&&fact.basis!=='reported-multiple')return false;
 if(policy==='strict')return !!fact.period_end&&!!targetFact?.period_end&&fact.period_end===targetFact.period_end;
 if(fact.period_end&&targetFact?.period_end)return Math.abs(Date.parse(fact.period_end)-Date.parse(targetFact.period_end))<=100*86400000;
 return true;
}
export function peerValues(state,key){
 const target=metric(state.target,key,state.mode);const monetary=MONETARY.includes(key);let currency=target.currency;
 if(state.mode==='reported'&&monetary&&!currency){const currencies=[...new Set(state.rows.filter(r=>r.included!==false).map(r=>metric(r.quote,key,'reported').currency).filter(Boolean))];if(currencies.length===1)currency=currencies[0];}
 return state.rows.filter(row=>row.state==='ready'&&row.included!==false).map(row=>({row,fact:metric(row.quote,key,state.mode)})).filter(({fact})=>Number.isFinite(fact.value)&&(!MULTIPLES[key]||fact.value>0)&&(!monetary||!!fact.currency&&fact.currency===currency)&&periodEligible(fact,target,state.periodPolicy));
}
export function percentile(values,p){const v=[...values].sort((a,b)=>a-b);if(!v.length)return null;const i=(v.length-1)*p;const lo=Math.floor(i),hi=Math.ceil(i);return v[lo]+(v[hi]-v[lo])*(i-lo);}
export function summary(state,key,method='median'){const values=peerValues(state,key);if(values.length<2)return null;return {value:method==='mean'?values.reduce((n,v)=>n+v.fact.value,0)/values.length:percentile(values.map(v=>v.fact.value),.5),count:values.length};}
export function peerReview(row,target){
 const industry=row.quote?.industry||row.industry;const same=!!industry&&!!target.industry&&industry.toLowerCase()===target.industry.toLowerCase();
 const targetCap=metric(target,'Market Cap').value,cap=metric(row.quote,'Market Cap').value;
 const gap=cap>0&&targetCap>0?Math.max(cap/targetCap,targetCap/cap):row.scale_gap;
 const flags=[];if(!same)flags.push(industry?'Different industry — review business model':'Industry unconfirmed');if(gap>10)flags.push(`${gap.toFixed(1)}× size difference`);
 const facts=['Sales','EBITDA','Income'].map(key=>metric(row.quote,key));if(facts.some(f=>f.value===null))flags.push('Some USD financial inputs unavailable');if(facts.some(f=>!f.period_end))flags.push('Some reporting dates unconfirmed');
 return {industry:industry||'Industry unconfirmed',same,gap,flags,reason:row.selection||'User-selected peer'};
}
export function valuationModel(state){
 const key=state.valuationMetric||'EV/EBITDA';const modelState={...state,mode:'usd'};const values=peerValues(modelState,key);const price=metric(state.target,'Price');const cap=metric(state.target,'Market Cap');const ev=metric(state.target,'Enterprise Value');const denominator=metric(state.target,MULTIPLES[key][1]);
 const result={key,eligible:values,low:null,mid:null,high:null,price:price.value,cap:cap.value,ev:ev.value,denominator:denominator.value,bridge:key==='P/E'?0:Number.isFinite(ev.value)&&Number.isFinite(cap.value)?ev.value-cap.value:null,quartiles:[.25,.5,.75].map(p=>percentile(values.map(v=>v.fact.value),p)),currency:'USD'};
 if(values.length<2){result.reason='Select at least two peers with positive, compatible USD multiples.';return result;}
 if(!(price.value>0&&cap.value>0&&denominator.value>0)||(key!=='P/E'&&!(ev.value>0))){result.reason='Target needs confirmed-currency price, market cap and positive TTM earnings/revenue inputs; EV methods also need enterprise value.';return result;}
 if(state.target.market_integrity?.status!=='quote-coherent'||(key!=='P/E'&&!state.target.market_integrity.ev_usable)){result.reason='Target quote snapshot is unconfirmed. Refresh before valuing.';return result;}
 const dates=[price.as_of,cap.as_of,key==='P/E'?null:ev.as_of].filter(Boolean).map(Date.parse);if(dates.length>1&&Math.max(...dates)-Math.min(...dates)>3*86400000){result.reason='Target quote dates differ by more than three days. Refresh before valuing.';return result;}
 const range=result.quartiles.map(multiple=>((multiple*denominator.value-result.bridge)/cap.value)*price.value);
 if(range.some(v=>v<=0)){result.reason='The inferred equity bridge produces a nonpositive equity value. Review source figures and use another method.';return result;}
 [result.low,result.mid,result.high]=range;result.upside=result.mid/price.value-1;
 result.definition_warning=metric(state.target,key).definition_warning||values.some(({fact})=>fact.definition_warning);
 result.provisional=result.definition_warning||!state.target.market_integrity?.quote_as_of||state.target.market_integrity?.ev_method==='rebased provider bridge'||values.some(({row})=>!row.quote?.market_integrity?.quote_as_of)||values.some(({fact})=>!fact.period_end)||!denominator.period_end||dates.length<(key==='P/E'?2:3);
 result.reason=key==='P/E'?'Peer P/E quartiles × target net income, scaled by current market cap and share price.':'Peer multiple quartiles × target TTM denominator, minus the inferred non-equity bridge (EV − market cap), then scaled by current market cap and share price. The bridge retains the provider’s EV definition; individual debt, cash and minority-interest adjustments are not independently verified.';
 if(result.definition_warning)result.reason+=' Some recalculated multiples differ from provider-reported ratios; review denominator definitions and timing.';return result;
}
export function freshness(quote,now=Date.now()){
 const checks=(quote?.source_checks||[]).map(s=>Date.parse(s.checked_at)).filter(Number.isFinite);const oldest=checks.length?Math.min(...checks):Date.parse(quote?.retrieved_at);const age=(now-oldest)/60000;
 return {checkedAt:Number.isFinite(oldest)?new Date(oldest).toISOString():null,stale:!Number.isFinite(age)||age>15,label:!Number.isFinite(age)?'Check time unavailable':age<1?'Checked just now':`Checked ${Math.floor(age)} min ago`};
}
