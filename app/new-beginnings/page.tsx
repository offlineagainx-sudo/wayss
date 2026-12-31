'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Sparkles, Plus, Check, Share2, Target, Trash2, Flag } from 'lucide-react';
import QuickCenter from '@/components/QuickCenter';

type Goal = { id:string; title:string; reason:string; milestone:string; done:boolean; createdAt:string };
const STORAGE_KEY='wayss:new-beginnings:2027';

export default function NewBeginningsPage(){
  const router=useRouter();
  const [goals,setGoals]=useState<Goal[]>([]);
  const [ready,setReady]=useState(false);
  const [title,setTitle]=useState('');
  const [reason,setReason]=useState('');
  const [milestone,setMilestone]=useState('');
  const [notice,setNotice]=useState('');

  useEffect(()=>{
    try{const raw=localStorage.getItem(STORAGE_KEY);if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed))setGoals(parsed);}}catch{}
    setReady(true);
  },[]);
  useEffect(()=>{if(ready)localStorage.setItem(STORAGE_KEY,JSON.stringify(goals));},[goals,ready]);

  const completed=useMemo(()=>goals.filter(g=>g.done).length,[goals]);
  function addGoal(){
    const clean=title.trim();
    if(!clean){setNotice('Pehle apna goal likho.');return;}
    setGoals(current=>[{id:crypto.randomUUID(),title:clean,reason:reason.trim(),milestone:milestone.trim(),done:false,createdAt:new Date().toISOString()},...current]);
    setTitle('');setReason('');setMilestone('');setNotice('Your first step is saved.');
  }
  function shareJourney(){
    const text=['MY NEW BEGINNINGS · 2027','A fresh year. A clear intention.',...goals.map(g=>(g.done?'✓ ':'○ ')+g.title),'One step at a time. #WAYSS'].join('\n');
    if(navigator.share){void navigator.share({title:'My New Beginnings 2027',text}).catch(()=>{});}
    else if(navigator.clipboard){void navigator.clipboard.writeText(text).then(()=>setNotice('Journey card text copied.')).catch(()=>setNotice('Could not copy right now.'));}
    else setNotice('Sharing is not available on this device.');
  }

  return <main className="feature-shell new-beginnings-shell">
    <header className="feature-top"><button className="icon-btn" onClick={()=>window.dispatchEvent(new Event('wayss:back-request'))} aria-label="Back"><ArrowLeft/></button><div><b>New Beginnings 2027</b><small>A little space for what comes next.</small></div><Sparkles className="new-beginnings-top-icon"/></header>
    <section className="feature-content new-beginnings-content">
      <div className="new-beginnings-hero">
        <span className="new-beginnings-kicker"><Sparkles size={14}/> A NEW CHAPTER · 2027</span>
        <h1>Start with <em>one step.</em></h1>
        <p>Big things begin quietly. Set an intention, choose your first milestone, and keep moving at your own pace.</p>
        <div className="new-beginnings-stats"><div><strong>{goals.length}</strong><span>Intentions</span></div><div><strong>{completed}</strong><span>Completed</span></div><div><strong>{goals.length?Math.round(completed/goals.length*100):0}%</strong><span>Progress</span></div></div>
      </div>

      <section className="new-beginnings-compose">
        <div className="new-beginnings-section-title"><span><Target size={18}/></span><div><h2>Plant your first intention</h2><p>Keep it personal. Start small. Make it yours.</p></div></div>
        <label className="new-beginnings-field">YOUR GOAL<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} placeholder="What do you want to make happen?"/></label>
        <label className="new-beginnings-field">WHY IT MATTERS <small>· OPTIONAL</small><textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={240} rows={2} placeholder="A sentence to remind yourself why…"/></label>
        <label className="new-beginnings-field">FIRST MILESTONE <small>· OPTIONAL</small><input value={milestone} onChange={e=>setMilestone(e.target.value)} maxLength={120} placeholder="What's one first step you can take?"/></label>
        <button className="new-beginnings-add" onClick={addGoal}><Plus size={17}/> Save intention</button>
        {notice&&<p className="new-beginnings-notice" role="status">{notice}</p>}
      </section>

      <section className="new-beginnings-list">
        <div className="new-beginnings-list-head"><div><h2>Your 2027 intentions</h2><p>Progress is personal. Every step counts.</p></div><button onClick={shareJourney} disabled={!goals.length}><Share2 size={16}/> Share</button></div>
        {!goals.length?<div className="new-beginnings-empty"><Flag size={25}/><b>Your next chapter starts here.</b><span>Add an intention above and it will live here.</span></div>:goals.map(goal=><article className={'new-beginnings-goal'+(goal.done?' is-done':'')} key={goal.id}>
          <button className="new-beginnings-check" onClick={()=>setGoals(current=>current.map(g=>g.id===goal.id?{...g,done:!g.done}:g))} aria-label={goal.done?'Mark as in progress':'Mark as complete'}>{goal.done?<Check size={17}/>:null}</button>
          <div className="new-beginnings-goal-copy"><b>{goal.title}</b>{goal.reason&&<p>{goal.reason}</p>}{goal.milestone&&<small><Flag size={12}/> First step: {goal.milestone}</small>}</div>
          <button className="new-beginnings-delete" onClick={()=>setGoals(current=>current.filter(g=>g.id!==goal.id))} aria-label="Delete intention"><Trash2 size={15}/></button>
        </article>)}
      </section>
      <p className="new-beginnings-foot">A fresh start doesn't need to be loud. Keep showing up for the things that matter.</p>
      <button className="new-beginnings-back" onClick={()=>router.push('/profile')}>Back to your WAYSS</button>
    </section>
    <QuickCenter/>
  </main>;
}
