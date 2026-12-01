import {useEffect,useRef,useState} from "react";
import { Bot as BotIcon, BookOpen, Cable, Coins, Copy, Globe2, Headphones, History, MessageCircle, RefreshCw, Save, Settings2, SlidersHorizontal, Wallet } from "lucide-react";
import {api} from "../api";
import "./customer-bot.css";

type Bot={widgetKey:string;widgetColor:string;name:string;knowledge:string;website:string;web:boolean;whatsapp:boolean;text:boolean;voice:boolean};
type State={bot:Bot;credits:number;pending:string[];connection:null|{id:number;status:string;qr:string|null;error:string|null};history:{id:number;channel:string;question:string;answer:string;hasAudio:boolean;createdAt:string}[]};
const base="/api/customer-bot";
const scriptUrl=(import.meta.env.VITE_API_URL||"http://localhost:4000").replace(/\/$/,"")+base+"/widget.js";
export default function CustomerBot(){
  const [state,setState]=useState<State>(),[draft,setDraft]=useState<Bot>(),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[recordings,setRecordings]=useState<Record<number,string>>({});
  const [view,setView] = useState<"settings" | "connections" | "history">("settings");
  const purchase=useRef<string|null>(null);
  function settings(b:Bot){return {...b,widgetColor:b.widgetColor || "#087569",web:!!b.web,whatsapp:!!b.whatsapp,text:!!b.text,voice:!!b.voice}}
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
  return <main className="customer-bot">
    <header className="bot-hero">
      <div className="bot-intro">
        <span className="bot-mark"><BotIcon size={30} aria-hidden="true"/></span>
        <h1>Your AI agent</h1>
        <p>Answer customer questions on your website and WhatsApp using your business knowledge.</p>
      </div>
      {state && <section className="bot-balance" aria-label="Message credits">
        <div className="bot-heading"><Wallet size={17}/> Message credits
          <button className="bot-refresh" aria-label="Refresh balance" title="Refresh balance" disabled={busy} onClick={()=>action(()=>refresh(true))}><RefreshCw size={16}/></button>
        </div>
        <div className="bot-total"><strong>{state.credits}</strong> replies available</div>
        <p>A text and voice answer together use one credit across both channels.</p>
        <button className="bot-primary" disabled={busy} onClick={()=>action(async()=>{
          purchase.current??=crypto.randomUUID();
          const result=await api<{url:string}>(base+"/checkout",{method:"POST",body:JSON.stringify({request:purchase.current,returnPath:location.pathname})});
          location.assign(result.url);
        })}><Coins size={16}/> Buy 30 replies · US$10</button>
      </section>}
    </header>
    {error && <p className="bot-feedback" role="alert">{error}</p>}
    {notice && <p className="bot-feedback" role="status">{notice}</p>}
    {!state || !draft ? error ? <button onClick={()=>action(()=>refresh(true))}>Reload agent</button> : <p role="status">Loading agent…</p> : <>
      <nav className="bot-nav" aria-label="AI agent sections">
        {([["settings","Agent settings",Settings2],["connections","Connections",Cable],["history","Saved replies",History]] as const).map(([key,label,Icon])=>
          <button key={key} type="button" aria-current={view===key?"page":undefined} onClick={()=>setView(key)}><Icon size={17}/>{label}</button>)}
      </nav>
      {view==="settings" && <form className="bot-grid" onSubmit={event=>{
        event.preventDefault();
        action(async()=>{await api(base+"/settings",{method:"PUT",body:JSON.stringify(draft)});await refresh();setNotice("Agent settings saved.")});
      }}>
        <section className="bot-card">
          <h2><BookOpen/>Business knowledge</h2>
          <label className="bot-field">Business or agent name<input required maxLength={100} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
          <label className="bot-field">What should the agent know?<textarea rows={9} maxLength={20000} placeholder="Add your services, prices, hours, policies and answers to common questions." value={draft.knowledge} onChange={e=>setDraft({...draft,knowledge:e.target.value})}/></label>
        </section>
        <section className="bot-card">
          <h2><SlidersHorizontal/>Channels and replies</h2>
          {([["Channels",[["web","Website widget"],["whatsapp","WhatsApp auto-replies"]]],["Reply formats",[["text","Text replies"],["voice","Voice replies"]]]] as const).map(([group,options])=>
            <fieldset key={group}><legend>{group}</legend>{options.map(([key,label])=>
              <label key={key} className="bot-switch">{label}<input type="checkbox" role="switch" checked={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.checked})}/></label>)}</fieldset>)}
          <div className="bot-field">
            <label htmlFor="widget-color">Widget color</label>
            <div className="bot-color-row">
              <input id="widget-color" type="color" value={/^#[0-9a-f]{6}$/i.test(draft.widgetColor) ? draft.widgetColor : "#087569"} onChange={e=>setDraft({...draft,widgetColor:e.target.value})}/>
              <input aria-label="Widget hex color" type="text" required pattern="#[0-9a-fA-F]{6}" maxLength={7} title="Enter a six-digit hex color such as #087569" value={draft.widgetColor} onChange={e=>setDraft({...draft,widgetColor:e.target.value})}/>
            </div>
          </div>
          <label className="bot-field">Website address<input type="url" required={draft.web} placeholder="https://www.example.com" value={draft.website} onChange={e=>setDraft({...draft,website:e.target.value})}/></label>
        </section>
        <div className="bot-save"><button className="bot-primary" disabled={busy}><Save size={16}/>Save agent</button></div>
      </form>}
      {view==="connections" && <div className="bot-grid">
        <section className="bot-card"><h2><Globe2/>Website widget</h2>
          <p>Enable the website channel, save its address, and paste this snippet before the closing body tag on your website.</p>
          <textarea className="bot-code" readOnly value={snippet} aria-label="Website embed code" rows={5}/>
          <button disabled={busy} onClick={()=>action(async()=>{await navigator.clipboard.writeText(snippet);setNotice("Widget code copied.")})}><Copy size={16}/>Copy widget code</button>
        </section>
        <section className="bot-card"><h2><MessageCircle/>WhatsApp connection</h2>
          <span className="bot-status">{status==="SCAN_QR"?"Ready to scan":status?status.toLowerCase().replaceAll("_"," "):"No number connected"}</span>
          {state.connection?.qr && <><p>In WhatsApp, open Linked devices, choose Link a device and scan this code.</p><img className="bot-qr" src={state.connection.qr} alt="WhatsApp pairing QR code"/></>}
          {state.connection?.error && <p role="alert">{state.connection.error}</p>}
          {status==="INITIALIZING" && <p role="status">Opening WhatsApp and preparing your QR code?</p>}
          {status!=="CONNECTED" && status!=="INITIALIZING" && !state.connection?.qr && <button disabled={busy} onClick={()=>action(async()=>{await api(base+"/connect",{method:"POST"});await refresh()})}><Cable size={16}/>{status==="DISCONNECTED"?"Reconnect WhatsApp":"Connect WhatsApp"}</button>}
        </section>
      </div>}
      {view==="history" && <section className="bot-card bot-history">
        <div className="bot-history-heading"><h2><History/>Saved replies</h2><button disabled={busy} onClick={()=>action(()=>refresh())}><RefreshCw size={15}/>Refresh replies</button></div>
        {!state.history.length && <p>Replies will appear here when your agent answers a visitor.</p>}
        {state.history.map(r=><article key={r.id}>
          <div className="bot-meta"><span>{r.channel.toLowerCase()==="whatsapp"?"WhatsApp":r.channel}</span><time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleString()}</time></div>
          <h3>{r.question}</h3><p>{r.answer}</p>
          {recordings[r.id]?<audio controls src={recordings[r.id]}/>:!!r.hasAudio && <button disabled={busy} onClick={()=>action(async()=>{const a=await api<{audio:string}>(base+"/replies/"+r.id+"/audio");setRecordings(v=>({...v,[r.id]:a.audio}))})}><Headphones size={15}/>Load voice reply</button>}
        </article>)}
      </section>}
    </>}
  </main>;
}

