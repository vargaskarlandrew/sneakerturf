const DAY = 86400000
const offset = 8 * 3600000
export const day = t => new Date(t).toISOString().slice(0,10)
export const manila = t => t + offset
const empty = () => ({revenue:0,cost:0,expenses:0,profit:0,units:0})
const cents = value => Math.round(Number(value)*100)
export const growth = (n,p) => p > 0 ? (n-p)*100/p : null

// Work on a shifted UTC timeline so the browser timezone never changes the period.
export function periods(mode,from,to,now,first) {
  const today = Date.parse(day(now))
  const d = new Date(today), y=d.getUTCFullYear(), m=d.getUTCMonth()
  let start=today, prior=today-DAY, end=today+DAY
  if(mode==='Weekly'){
    start -= (d.getUTCDay()+6)%7*DAY
    prior=start-7*DAY
  } else if(mode==='Monthly'){
    start=Date.UTC(y,m,1)
    prior=Date.UTC(y,m-1,1)
  } else if(mode==='Yearly'){
    start=Date.UTC(y,0,1)
    prior=Date.UTC(y-1,0,1)
  } else if(mode==='All time'){
    start=Math.min(today,first)
    prior=null
  } else if(mode==='Custom'){
    start=Date.parse(from)
    end=Date.parse(to)+DAY
    if(!Number.isFinite(start+end)||start>=end||end>today+DAY) throw Error('Choose a valid range ending today or earlier.')
    prior=start-(end-start)
  }
  const stop=Math.min(end,now+1)
  let priorEnd=prior===null?null:Math.min(start,prior+(stop-start))
  if(mode==='Yearly'){
    const last=new Date(Date.UTC(y-1,m+1,0)).getUTCDate()
    priorEnd=Date.UTC(y-1,m,Math.min(last,d.getUTCDate()))+stop-today
  }
  return {start,end,stop,prior,priorEnd}
}

export function report(sales,expenses,mode,from,to,clock=Date.now()){
  const now=manila(clock)
  const rows=[]
  let first=Date.parse(day(now))
  for(const s of sales){
    const t=manila(Date.parse(s.sold_at))
    if(s.voided_at || !Number.isFinite(t) || t>now) continue
    rows.push({t,units:s.quantity,revenue:cents(s.unit_price)*s.quantity,cost:cents(s.unit_cost)*s.quantity,expenses:0})
    first=Math.min(first,Date.parse(day(t)))
  }
  for(const e of expenses){
    const t=Date.parse(e.spent_at)
    if(!Number.isFinite(t)||t>now) continue
    rows.push({t,units:0,revenue:0,cost:0,expenses:cents(e.amount)})
    first=Math.min(first,t)
  }
  const range=periods(mode,from,to,now,first)
  const {start,end,prior,stop,priorEnd}=range
  const days=(end-start)/DAY
  const grain=days===1?'Hour':days<=62?'Day':days<=1096?'Month':'Year'
  const key=t=>new Date(t).toISOString().slice(0,{Hour:13,Day:10,Month:7,Year:4}[grain]).replace('T',' ')
  const buckets=new Map()
  function group(t,base){
    const id=key(t)
    if(!buckets.has(id)) buckets.set(id,{label:id+(grain==='Hour'?':00':''),current:empty(),previous:empty()})
    return buckets.get(id)[base]
  }
  const current=empty(),previous=empty()
  for(let t=start;t<stop;){
    group(t,'current')
    const date=new Date(t)
    if(grain==='Year') t=Date.UTC(date.getUTCFullYear()+1,0)
    else if(grain==='Month') t=Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1)
    else t+=grain==='Hour'?3600000:DAY
  }
  for(const row of rows){
    const t=row.t
    const active=t>=start&&t<stop
    if(!active&&(prior===null||t<prior||t>=priorEnd))continue
    let aligned=active?t:start+(t-prior)
    if(!active&&mode==='Yearly'){
      const dt=new Date(t)
      aligned=Date.UTC(dt.getUTCFullYear()+1,dt.getUTCMonth(),1)
      if(grain==='Day') aligned+=Math.min(dt.getUTCDate()-1,(Date.UTC(dt.getUTCFullYear()+1,dt.getUTCMonth()+1,0)-aligned)/DAY)*DAY
    }
    for(const total of [active?current:previous,group(aligned,active?'current':'previous')]){
      for(const k of ['units','revenue','cost','expenses']) total[k]+=row[k]
      total.profit=total.revenue-total.cost-total.expenses
    }
  }
  return {range,current,previous,grain,buckets:[...buckets.values()],growth:growth(current.revenue,previous.revenue)}
}

export const metrics={revenue:'Revenue',profit:'Net profit',units:'Units sold',cost:'Cost of goods sold',expenses:'Expenses'}
export function csv(r){
  const {start,stop,prior,priorEnd}=r.range
  const stamp=t=>new Date(t).toISOString().slice(0,19).replace('T',' ')
  const values=v=>Object.keys(metrics).map(k=>k==='units'?v[k]:(v[k]/100).toFixed(2))
  return [
    ['Sales report (PHP, Manila time)',stamp(start),stamp(stop-1)],
    prior===null?['No previous period']:['Previous period',stamp(prior),stamp(priorEnd-1)],
    ['Revenue growth (%)',r.growth===null?'N/A':r.growth.toFixed(2)],
    ['Period',...Object.values(metrics)],
    ['Current',...values(r.current)],
    ...(prior===null?[]:[['Previous',...values(r.previous)]]),
    [],[r.grain,...Object.values(metrics),...(prior===null?[]:Object.values(metrics).map(k=>'Previous '+k))],
    ...r.buckets.map(b=>[b.label,...values(b.current),...(prior===null?[]:values(b.previous))])
  ].map(row=>row.join(',')).join('\r\n')
}

export async function readRows(db,table,fields){
  const rows=[]
  let last
  while(true){
    let query=db.from(table).select(fields).order('id').limit(500)
    if(last)query=query.gt('id',last)
    const {data,error}=await query
    if(error)throw error
    rows.push(...data)
    if(data.length<500)return rows
    last=data.at(-1).id
  }
}
