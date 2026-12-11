import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, MIN, workspace, addEvent, perform, totals, dispatchJob, matchJobs, worklist } from '../callback-desk/recovery-core.js';
import { alertKey } from '../tools/recovery/service.mjs';

const t = Date.parse('2026-12-07T14:00:00Z');
const caller = {phone:'4045550123', name:'Casey Sample', service:'AC repair'};
const job = {...caller, id:'J19', at:t+500, updated:t+700, status:'booked'};
const start = () => {
  const s = workspace('Demo Data');
  perform(s, {...caller, op:'add', at:t}, t);
  return s;
};
const change = (s,stage,fields={}) => perform(s,{op:'outcome',lead:s.leads[0].id,stage,...fields},t+100);
test('repeat calls stay together',()=>{
  const s=start();
  addEvent(s,{...caller,at:t+500},t+500);
  assert.equal(s.leads.length,1);
  assert.equal(totals(s,t+600).missed,2);
});
test('estimates are separate from earned and reported amounts',()=>{
  const s=start();
  change(s,'estimate',{amount:65025,due:t+DAY});
  const r=totals(s,t+600);
  assert.equal(r.outstanding,65025);
  assert.equal(r.invoiced,0);
  assert.equal(r.reported,0);
});
test('owner completion never manufactures invoice proof',()=>{
  const s=start();
  change(s,'booked');change(s,'completed',{amount:18000});
  const r=totals(s,t+600);
  assert.equal(r.reported,18000);
  assert.equal(r.invoiced,0);
});
test('urgent retry stays paused until its due time',()=>{
  const s=start();
  perform(s,{op:'edit',lead:s.leads[0].id,...caller,urgent:true},t+10);
  change(s,'retry',{due:t+60*MIN,attempted:true});
  assert.equal(alertKey(s,t+15*MIN),'');
  assert.ok(alertKey(s,t+61*MIN));
});
test('job pause suppresses notifications without clearing work',()=>{
  const s=start();
  perform(s,{op:'busy',minutes:30},t);
  assert.equal(alertKey(s,t+10),'');
  assert.ok(alertKey(s,t+31*MIN));
  assert.equal(worklist(s,t+31*MIN).length,1);
});
test('outbound activity asks for confirmation',()=>{
  const s=start();
  addEvent(s,{...caller,at:t+400,kind:'outbound'},t+400);
  assert.equal(s.leads[0].stage,'review');
  assert.equal(totals(s,t+500).booked.length,0);
});
test('a later answered call delivered first also suppresses callbacks',()=>{
  const s=workspace('Demo Data');
  addEvent(s,{...caller,at:t+600,kind:'answered'},t+600);
  addEvent(s,{...caller,at:t},t+600);
  assert.equal(s.leads[0].stage,'review');
});
test('a mismatched dispatch name needs review',()=>{
  const s=start();
  dispatchJob(s,{...job,name:'Different name'},t+800,'Job export');matchJobs(s,t+800);
  assert.equal(s.leads[0].stage,'review');
});
test('signed invoices count once even with a replay',()=>{
  const s=start();
  const row={...job,status:'completed',invoice:'INV-33',amount:32700};
  for(let i=0;i<2;i++){dispatchJob(s,row,t+800,'Dispatch feed');matchJobs(s,t+800)}
  assert.equal(totals(s,t+900).signed,32700);
  assert.equal(s.jobs.length,1);
});
test('stale dispatch events cannot reactivate a cancellation',()=>{
  const s=start();
  dispatchJob(s,job,t+800,'Dispatch feed');matchJobs(s,t+800);
  dispatchJob(s,{...job,status:'canceled',updated:t+900},t+1000,'Dispatch feed');
  dispatchJob(s,job,t+1000,'Dispatch feed');
  assert.equal(s.leads[0].stage,'canceled');
  assert.throws(()=>dispatchJob(s,{...job,updated:t+1100},t+1100,'Dispatch feed'));
});
test('a duplicate form creates one inquiry and zero missed calls',()=>{
  const s=workspace('Demo Data');
  for(let i=0;i<2;i++)addEvent(s,{...caller,at:t,id:'form:12',kind:'form'},t);
  assert.equal(s.leads.length,1);
  assert.equal(totals(s,t+100).missed,0);
});
test('a phone-only inquiry can gain details before a job match',()=>{
  const s=workspace('Demo Data');
  addEvent(s,{phone:caller.phone,at:t},t);
  dispatchJob(s,job,t+800,'Job export');matchJobs(s,t+800);
  assert.equal(s.leads[0].stage,'review');
  perform(s,{op:'edit',lead:s.leads[0].id,...caller,qualified:true},t+900);
  assert.equal(s.leads[0].stage,'booked');
  assert.equal(totals(s,t+910).qualified.length,1);
});
