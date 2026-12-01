import {useState,useRef} from "react";
import {Globe as Globe2,Search,Heart,History,Gem,Layers3,ChevronRight,ShoppingCart,X} from "lucide-react";
import {api} from "../api";
import type {Offer,Result} from "./WebServices";

const tabs=[["Results",Search],["History",History],["Favorites",Heart],["Premium Domains",Gem]] as const;
type Tab=typeof tabs[number][0];
const amount=(n:number)=>"AED "+n.toFixed(2);
function read(key:string):string[]{try{const a=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(a)?a.filter(v=>typeof v==="string").slice(0,30):[];}catch{return [];}}
export function DomainFinder({userId,offers,onSelect,onReset}:{userId:number;offers:Offer[];onSelect:(r:Result,hosting:number)=>void;onReset:()=>void}){
 const prefix="domain-finder-"+userId+"-";
 const [term,setTerm]=useState(""),[tab,setTab]=useState<Tab>("Results"),[results,setResults]=useState<Result[]>(),[pending,setPending]=useState(false),[error,setError]=useState("");
 const [history,setHistory]=useState(()=>read(prefix+"history")),[favorites,setFavorites]=useState(()=>read(prefix+"favorites"));
 const rail=useRef<HTMLDivElement>(null);
 function save(kind:"history"|"favorites",values:string[]){const list=values.slice(0,30);(kind==="history"?setHistory:setFavorites)(list);try{localStorage.setItem(prefix+kind,JSON.stringify(list));}catch{/* Storage can be disabled. */}}
 async function lookup(value:string){
   const name=value.trim().toLowerCase();if(!name||pending)return;
   setTerm(name);setPending(true);setError("");setTab("Results");onReset();setResults(undefined);
   save("history",[name,...history.filter(v=>v!==name)]);
   try{setResults(await api<Result[]>("/api/web-services/search?name="+encodeURIComponent(name)));}catch(e){setError((e as Error).message);}finally{setPending(false);}
 }
 const plans=offers.filter(o=>o.kind==="domain"),host=offers.find(o=>o.kind==="hosting");
 const sample=(term.trim().split(".")[0]||"brightauras").toLowerCase();
 type Card={domain:string;offer?:Offer;result?:Result;bundle?:boolean};
 const base:Card[]=results?results.map(r=>({domain:r.domain,result:r,offer:r})):plans.map(o=>({domain:sample+"."+o.sku,offer:o}));
 const cards=tab==="Premium Domains"?base.filter(c=>c.result?.premium):[...base];
 if(tab==="Results"&&cards[0]&&host)cards.splice(1,0,{...cards[0],bundle:true});
 return <section className="finder"><div className="finder-globe" aria-hidden="true"><Globe2/><b>WWW</b></div>
 <header><Globe2/><div><h2>Find Your Perfect <em>Domain</em></h2><p>Search for a domain name, check availability and register it in seconds.</p></div></header>
 <form onSubmit={e=>{e.preventDefault();void lookup(term);}}><Search/><input aria-label="Domain name" value={term} onChange={e=>setTerm(e.target.value)} placeholder="brightauras" required maxLength={253}/>{term&&<button type="button" className="clear" aria-label="Clear search" onClick={()=>{setTerm("");setResults(undefined);setError("");onReset();}}><X/></button>}<button disabled={pending}>{pending?"Searching…":"Search Domains"}</button></form>
 <div className="finder-tabs" aria-label="Domain views">{tabs.map(([name,Icon])=><button type="button" aria-pressed={tab===name} key={name} onClick={()=>setTab(name)}><Icon/>{name}</button>)}</div>
 {error&&<p role="alert">{error}</p>}
 {tab==="History"||tab==="Favorites"?<div className="finder-list">{(tab==="History"?history:favorites).map(v=><button disabled={pending} key={v} onClick={()=>lookup(v)}><Search/>{v}</button>)}{!(tab==="History"?history:favorites).length&&<p>{tab==="History"?"Your searches will appear here.":"Tap a heart to save a domain."}</p>}</div>:
 <div className="finder-slide"><div ref={rail} className="finder-cards">{cards.map((c,i)=>{
 const r=c.result,price=c.offer?.price;const disabled=pending||(r&&(!r.available||r.premium||!r.id))||Boolean(c.bundle&&r&&!host);
 return <article key={(c.offer?.id||c.domain)+"-"+i} className={i<2?"featured":""}><div className="finder-tags">{i<2&&<small>{c.bundle?"DOMAIN + HOSTING":r?.premium?"PREMIUM DOMAIN":r?.available?"AVAILABLE":"DOMAIN NAME"}</small>}<button type="button" aria-label={(favorites.includes(c.domain)?"Remove favorite ":"Save favorite ")+c.domain} aria-pressed={favorites.includes(c.domain)} onClick={()=>save("favorites",favorites.includes(c.domain)?favorites.filter(v=>v!==c.domain):[c.domain,...favorites])}><Heart fill={favorites.includes(c.domain)?"currentColor":"none"}/></button></div>
 <h3>{c.bundle?c.domain.split(".")[0]:c.domain}</h3>{c.bundle&&<div className="finder-chips"><b>.{c.domain.split(".").slice(1).join(".")}</b><b>{host?.label||"Hosting"}</b></div>}
 <p>{r?.premium?"Premium pricing":price!==undefined&&(!c.bundle||host)?<><strong>{amount(price+(c.bundle?host?.price||0:0))}</strong> / first year</>:c.bundle?"Domain & hosting options":"Check availability"}</p>
 <button className="finder-buy" disabled={!!disabled} onClick={()=>r?onSelect(r,c.bundle&&host?host.id:0):lookup(c.domain)}>{i===0?<ShoppingCart/>:<Layers3/>}{r?(r.premium?"Premium domain":r.available&&!r.id?"Registration not offered":r.available?(c.bundle?"Get Bundle":i===0?"Register Domain":"Register"):"Unavailable"):(c.bundle?"Check bundle":"Check domain")}</button></article>;
 })}{!cards.length&&<p>{tab==="Premium Domains"?"No premium domains in these search results.":"No matching domain offers are on sale."}</p>}</div>{cards.length>3&&<button className="finder-next" aria-label="Scroll domain options" onClick={()=>rail.current?.scrollBy({left:240,behavior:"smooth"})}><ChevronRight/></button>}</div>}</section>;
}

