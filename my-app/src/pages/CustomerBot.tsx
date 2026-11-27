import {useEffect,useRef,useState} from "react";
import {api} from "../api";
import "./customer-bot.css";

type Bot={widgetKey:string;name:string;knowledge:string;website:string;web:boolean;whatsapp:boolean;text:boolean;voice:boolean};
type State={bot:Bot;credits:number;pending:string[];connection:null|{id:number;status:string;qr:string|null;error:string|null};history:{id:number;channel:string;question:string;answer:string;hasAudio:boolean;createdAt:string}[]};
const base="/api/customer-bot";
const scriptUrl=(import.meta.env.VITE_API_URL||"http://localhost:4000").replace(/\/$/,"")+base+"/widget.js";
export default function CustomerBot(){
  const [state,setState]=useState<State>(),[draft,setDraft]=useState<Bot>(),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[recordings,setRecordings]=useState<Record<number,string>>({});
  const purchase=useRef<string|null>(null);
  function settings(b:Bot){return {...b,web:!!b.web,whatsapp:!!b.whatsapp,text:!!b.text,voice:!!b.voice}}
  async function refresh(check=false){
    let data=await api<State>(base+"/");
    if(check && data.pending.length){
      for(const id of data.pending) await api(base+"/confirm",{method:"POST",body:JSON.stringify({id})});
      data=await api<State>(base+"/");
    }
    setState(data);setDraft(d=>d||settings(data.bot));
  }
  useEffect(()=>{refresh(true).catch(e=>{setError(e.message);refresh().catch(()=>{})})},[]);
  const status=state?.connection?.status;
  useEffect(()=>{
    if(!status || status==="CONNECTED")return;
    const timer=setInterval(()=>refresh().catch(e=>setError(e.message)),4000);
    return ()=>clearInterval(timer);
  },[status]);
  async function action(fn:()=>Promise<void>){
    if(busy)return;setBusy(true);setError("");setNotice("");
    try{await fn()}catch(e){setError(e instanceof Error?e.message:"Operation failed.")}finally{setBusy(false)}
  }
  const snippet=state?`<script defer src="${scriptUrl}" data-agent="${state.bot.widgetKey}"></script>`:"";
  return <main className="customer-bot"><header><h1>Your AI agent</h1><p>Answer customer questions on your website and WhatsApp using your business knowledge.</p></header>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!state||!draft?<button onClick={()=>action(()=>refresh(true))}>Reload agent</button>:<>
      <section><h2>Message credits</h2><strong>{state.credits} replies available</strong><p>US$10 buys 30 replies across both channels. A text and voice answer together uses one credit.</p>
      <button disabled={busy} onClick={()=>action(async()=>{purchase.current??=crypto.randomUUID();const r=await api<{url:string}>(base+"/checkout",{method:"POST",body:JSON.stringify({request:purchase.current,returnPath:location.pathname})});location.assign(r.url)})}>Buy 30 replies · US$10</button> <button disabled={busy} onClick={()=>action(()=>refresh(true))}>Refresh balance</button></section>
      <form onSubmit={e=>{e.preventDefault();action(async()=>{await api(base+"/settings",{method:"PUT",body:JSON.stringify(draft)});await refresh();setNotice("Agent settings saved.")})}}>
      <section><h2>Business knowledge</h2><label>Business or agent name<input required maxLength={100} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
      <label>What should the agent know?<textarea rows={7} maxLength={20000} placeholder="Add your services, prices, hours, policies and answers to common questions." value={draft.knowledge} onChange={e=>setDraft({...draft,knowledge:e.target.value})}/></label></section>
      <section><h2>Channels and replies</h2><div className="bot-options">{([["web","Website widget"],["whatsapp","WhatsApp auto-replies"],["text","Text replies"],["voice","Voice replies"]] as const).map(([key,label])=><label key={key}><input type="checkbox" checked={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.checked})}/>{label}</label>)}</div>
      <label>Website address<input type="url" required={draft.web} placeholder="https://www.example.com" value={draft.website} onChange={e=>setDraft({...draft,website:e.target.value})}/></label>
      <button disabled={busy}>Save agent</button></section></form>
      <section><h2>Install the website widget</h2><p>Enable the website channel, save its address, and paste this snippet before the closing body tag on that website.</p><textarea readOnly value={snippet} aria-label="Website embed code" rows={2}/><button onClick={()=>action(async()=>{await navigator.clipboard.writeText(snippet);setNotice("Widget code copied.")})}>Copy widget</button></section>
      <section><h2>Connect WhatsApp</h2><p>{status||"No number connected"}</p>{state.connection?.qr&&<><p>In WhatsApp, open Linked devices, choose Link a device and scan this QR code.</p><img width={220} src={state.connection.qr} alt="WhatsApp pairing QR code"/></>}
      {state.connection?.error&&<p>{state.connection.error}</p>}<button disabled={busy||status==="CONNECTED"} onClick={()=>action(async()=>{await api(base+"/connect",{method:"POST"});await refresh()})}>{status==="DISCONNECTED"?"Reconnect WhatsApp":"Connect WhatsApp"}</button></section>
      <section><h2>Saved replies</h2><button disabled={busy} onClick={()=>action(()=>refresh())}>Refresh replies</button>{!state.history.length&&<p>Replies will appear here when your agent answers a visitor.</p>}
      {state.history.map(r=><article key={r.id}><small>{r.channel} · {new Date(r.createdAt).toLocaleString()}</small><h3>{r.question}</h3><p>{r.answer}</p>{recordings[r.id]?<audio controls src={recordings[r.id]}/>:!!r.hasAudio&&<button onClick={()=>action(async()=>{const a=await api<{audio:string}>(base+"/replies/"+r.id+"/audio");setRecordings(v=>({...v,[r.id]:a.audio}))})}>Load voice reply</button>}</article>)}</section>
    </>}</main>
}
