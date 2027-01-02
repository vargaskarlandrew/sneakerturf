import test from 'node:test'
import assert from 'node:assert/strict'
import {report,csv,day,readRows} from '../src/sales-metrics.js'
const clock=Date.parse('2027-01-02T04:00Z')
const sale=(sold_at,quantity=1)=>({quantity,sold_at,unit_price:'100.55',unit_cost:'60.20'})
const rows=[sale('2027-01-01T16:00Z',2),sale('2026-12-01T20:01Z'),sale('2026-12-02T05:00Z'),{...sale('2027-01-02T01:00Z'),voided_at:'2027-01-02'},sale('2027-01-02T05:00Z')]
const expenses=[{spent_at:'2027-01-02',amount:'20.55'}]
const run=(mode,f,t)=>report(rows,expenses,mode,f,t,clock)
test('uses sale snapshots, posted expenses, Manila time, and matching elapsed prior month',()=>{
  const r=run('Monthly')
  assert.deepEqual(r.current,{revenue:20110,cost:12040,expenses:2055,profit:6015,units:2})
  assert.equal(r.growth,100)
  assert.equal(r.previous.units,1)
  assert.match(csv(r),/Current,201.10,60.15,2,120.40,20.55/)
  assert.equal(run('Daily').buckets[0].current.units,2)
  assert.equal(day(run('Weekly').range.start),'2026-12-28')
  assert.equal(day(run('Yearly').range.prior),'2026-01-01')
})
test('all time, custom ranges, loss and unavailable growth',()=>{
  const a=run('All time')
  assert.equal(a.growth,null)
  assert.equal(a.current.units,4)
  assert.equal(run('Custom','2026-12-01','2026-12-02').current.units,2)
  assert.throws(()=>run('Custom','2027-01-02','2027-01-01'))
  assert.equal(report([],expenses,'Monthly',null,null,clock).current.profit,-2055)
})
test('reconciles chart totals across leap years and long histories',()=>{
  for(const mode of ['Daily','Weekly','Monthly','Yearly','All time','Custom']){
    const r=report([sale('2024-02-29T00:00Z'),sale('2025-02-28T00:00Z')],[],mode,'2024-12-01','2025-03-01',Date.parse('2025-03-01T05:00Z'))
    for(const side of ['current','previous'])assert.equal(r[side].units,r.buckets.reduce((n,b)=>n+b[side].units,0))
  }
})
test('pages beyond the initial result and fails closed on read error',async()=>{
  const data=Array.from({length:1050},(_,id)=>({id:id+1}))
  const db={from:()=>({select(){return this},order(){return this},limit(){this.data=data.slice(0,500);return this},gt(k,id){return {data:data.slice(id,id+500)}}})}
  assert.equal((await readRows(db,'sales','*')).length,1050)
  db.from=()=>({select(){return this},order(){return this},limit(){return {error:new Error('offline')}}})
  await assert.rejects(readRows(db,'sales','*'),/offline/)
})
