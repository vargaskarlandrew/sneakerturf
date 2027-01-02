import {day,manila,metrics,readRows,report,csv} from './sales-metrics.js'
import './sales-report.css'

const fmt = new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',minimumFractionDigits:0,maximumFractionDigits:2})
const value=(k,n)=>k==='units'?n.toLocaleString():fmt.format(n/100)
const pct=n=>n===null?'N/A':(n>0?'+':'')+n.toFixed(1)+'%'
const dates=(start,end)=>day(start)+(day(start)===day(end-1)?'':' – '+day(end-1))
const modes=['Daily','Weekly','Monthly','Yearly','All time','Custom']

export function mountSales(root,db){
  const today=day(manila(Date.now()))
  root.innerHTML=`
    <div class="eyebrow">SNEAKER TURF PH / BUSINESS HUB</div>
    <div class="sr-head"><h1>Sales analytics</h1><div><button id="sr-refresh">Refresh</button>
    <button id="sr-export" disabled>Export CSV</button> <button id="sr-print" disabled>Print / PDF</button></div></div>
    <div id="sr-modes">${modes.map(m=>'<button>'+m+'</button>').join('')}</div>
    <form hidden><label>From <input type="date" required max="${today}" value="${today.slice(0,8)}01"></label>
    <label>Through <input type="date" required max="${today}" value="${today}"></label><button>Generate report</button></form>
    <small role="status">Loading sales…</small><div id="sr-body"></div>`
  const $=s=>root.querySelector(s)
  const [from,to]=root.querySelectorAll('input')
  let dirty=false, mode='Monthly',metric='revenue',sales,expenses,r,running=false,pending=false,failed=false
  function draw(){
    root.querySelectorAll('#sr-modes button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===mode))
    $('form').hidden=mode!=='Custom'
    $('#sr-export').disabled=$('#sr-print').disabled=true
    if(!sales||dirty)return
    try{r=report(sales,expenses,mode,from.value,to.value)}
    catch(e){$('#sr-body').textContent=e.message;return}
    $('#sr-export').disabled=$('#sr-print').disabled=failed
    const {current,previous,buckets,range:{start,stop,prior,priorEnd}}=r
    const compare=prior!==null
    const prev=k=>compare?'Prior '+value(k,previous[k]):'All recorded dates'
    const nums=buckets.flatMap(b=>[b.current[metric],b.previous[metric]])
    const low=Math.min(0,...nums), high=Math.max(0,...nums),span=high-low||1
    const base=-low/span*100
    const bar=(n,cls)=>`<i class="${cls}" style="bottom:${base+Math.min(n,0)*100/span}%;height:${Math.abs(n)*100/span}%"></i>`
    const detail=b=>b.label+' · '+value(metric,b.current[metric])+(compare?' · Prior '+value(metric,b.previous[metric]):'')
    const keys=Object.keys(metrics)
    $('#sr-body').innerHTML=`
    <p>${dates(start,stop)} ${compare?' vs '+dates(prior,priorEnd):''} · Manila time</p>
    <div class="sr-cards">${keys.map(k=>`<button data-k="${k}" aria-pressed="${k===metric}">${metrics[k]}<strong>${value(k,current[k])}</strong><small>${prev(k)}</small></button>`).join('')}
    <div>Sales growth<strong>${pct(r.growth)}</strong><small>${!compare?'No earlier period':!previous.revenue?'No prior revenue':'Revenue vs prior'}</small></div></div>
    <section class="panel"><div class="sr-head"><h2>${metrics[metric]} by ${r.grain.toLowerCase()}</h2>
    <small>● Current ${compare?'<span style="color:#986332">● Previous</span>':''}</small></div>
    <output>${detail(buckets.at(-1))}</output>
    <div class="sr-scroll"><div class="sr-plot" style="min-width:${buckets.length*22}px;--base:${base}%">
    ${buckets.map((b,i)=>`<button data-index="${i}" aria-label="${detail(b)}">${bar(b.current[metric],'now')}${compare?bar(b.previous[metric],'prior'):''}</button>`).join('')}
    </div></div><div class="sr-head"><small>${buckets[0].label}</small><small>${buckets.at(-1).label}</small></div></section>
    <section class="panel"><h2>Sales report</h2><div class="tablewrap"><table><thead><tr><th>${r.grain}</th>${keys.map(k=>'<th>'+metrics[k]+'</th>').join('')}<th>Growth</th></tr></thead>
    <tbody>${buckets.map(b=>`<tr><td>${b.label}</td>${keys.map(k=>'<td>'+value(k,b.current[k])+'</td>').join('')}<td>${pct(b.previous.revenue?(b.current.revenue/b.previous.revenue-1)*100:null)}</td></tr>`).join('')}</tbody></table></div>
    <p>Net profit deducts recorded cost of goods and expenses. Voided sales are excluded. Current periods compare through the same Manila time, capped at the end of the prior period. Expenses use whole dates.</p></section>`
    root.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{metric=b.dataset.k;draw();$('[data-k="'+metric+'"]').focus({preventScroll:true})})
    root.querySelectorAll('[data-index]').forEach(b=>b.onfocus=b.onpointerenter=b.onclick=()=>{$('output').textContent=detail(buckets[b.dataset.index])})
  }
  async function update(){
    if(!root.isConnected)return
    if(running){pending=true;return}
    running=true
    try{
      const rows=await Promise.all([readRows(db,'sales','*'),readRows(db,'expenses','id,spent_at,amount')])
      if(!root.isConnected)return
      ;[sales,expenses]=rows
      failed=false
      const now=Date.now()
      from.max=to.max=day(manila(now))
      $('[role=status]').textContent='Updated '+new Date(now).toLocaleTimeString('en-PH',{timeZone:'Asia/Manila'})+' PHT'
      draw()
    }catch{
      failed=true
      $('[role=status]').textContent='Could not refresh. Displayed figures may be outdated. Retry before exporting.'
      $('#sr-export').disabled=$('#sr-print').disabled=true
    }finally{running=false;if(pending){pending=false;update()}}
  }
  root.querySelectorAll('#sr-modes button').forEach(b=>b.onclick=()=>{dirty=false;mode=b.textContent;draw()})
  $('form').onsubmit=e=>{e.preventDefault();dirty=false;draw()}
  $('form').oninput=()=>{ dirty=true;$('#sr-body').textContent='Select Generate report to apply dates.';$('#sr-export').disabled=$('#sr-print').disabled=true }
  $('#sr-refresh').onclick=update
  $('#sr-print').onclick=()=>window.print()
  $('#sr-export').onclick=()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(['\uFEFF',csv(r)],{type:'text/csv;charset=utf-8'}))
    a.download='SneakerTurf-sales-'+day(r.range.start)+'-'+day(r.range.stop-1)+'.csv'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  const visible=()=>{if(!document.hidden)update()}
  const timer=setInterval(visible,60000)
  document.addEventListener('visibilitychange',visible)
  root.refresh=update
  root.cleanup=()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visible)}
  draw()
  update()
}
