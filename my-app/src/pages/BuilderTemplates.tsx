import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "../api";
import { onlineDocument, type PreviewSite, type Setup } from "./builderFiles";
import "./builder-templates.css";

type Template = {
  id:number;
  featured:boolean;
  design:{key:string;title:string;color:string;image:string;guide:string;source:string|null};
  layout:NonNullable<Setup["layout"]>;
  structure:{key:string;sections:number;photos?:number[]}[];
};
const copy:Record<string,[string,string][]> = {
  Home:[["Build your business with Phynxa","Bring your company setup, documents and service requests together in one place."],["Find the right service","Explore support for the next stage of your business."],["Work with our team","Plan your next steps with a dedicated service agent."]],
  Services:[["Business services","Explore the ways Phynxa can support your company."],["Company setup","Organize the documents and decisions for your new business."],["Ongoing support","Coordinate service requests with your assigned team."]],
  "About Us":[["Meet Phynxa","We bring business owners and service teams together."],["Our approach","Every engagement starts with understanding the business."],["How we work","Follow each request from preparation to completion."]],
  Gallery:[["Inside Phynxa","A look at the spaces where business takes shape."],["The workspace","Spaces for focused planning and collaboration."],["Meeting places","Room to share ideas and decide what comes next."]],
  "Contact Us":[["Connect with Phynxa","Tell our team about the business services you need."],["Prepare your enquiry","Include the service you are considering and the timing you have in mind."]],
  "Blog / News":[["Notes from Phynxa","Ideas for starting and running a business."],["Preparing for company setup","Start by assembling a list of your business activities and documents."],["Planning for renewals","Keep upcoming milestones in one shared calendar."]]
};
const name = (t:Template)=>t.design.title+(t.featured?"":" · Layout "+t.id);
function sample(t:Template):PreviewSite {
  const photos=[t.design.image,"property","studio","store"];
  return {options:{brand:"Phynxa",layout:t.layout,designKey:t.design.key,language:"English",color:t.design.color,bootstrap:false},css:"",motion:"none",
    pages:t.structure.map(p=>({key:p.key,sections:Array.from({length:p.sections},(_,i)=>{
      const items=copy[p.key];
      const [title,body]=items[i%items.length];
      const count=p.photos?.[i]??(i===0||p.key==="Gallery"?1:0);
      return {title,html:"<p>"+body+"</p>",images:Array.from({length:count},(_,j)=>photos[(i+j)%photos.length])};
    })}))};
}
export default function BuilderTemplates({selected,onSelect}:{selected:number;onSelect:(value:Pick<Setup,"layout"|"templateId"|"pages"|"designKey">)=>void}){
  const [templates,setTemplates]=useState<Template[]>([]),[preview,setPreview]=useState<Template|null>(null);
  const [before,setBefore]=useState<number>(),[more,setMore]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[retry,setRetry]=useState(0);
  const gallery = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const list = gallery.current;
    if (!list) return;
    function measure() {
      if (!list) return;
      const offset = Math.abs(list.scrollLeft);
      setEdges({ start: offset < 2, end: offset + list.clientWidth >= list.scrollWidth - 2 });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => { observer.disconnect(); list.removeEventListener("scroll", measure); };
  }, [templates]);
  function browse(direction: number) {
    const list = gallery.current;
    if (!list) return;
    const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
    const sign = getComputedStyle(list).direction === "rtl" ? -1 : 1;
    list.scrollBy({ left: sign * direction * (list.clientWidth + gap) });
  }
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");
    api<Template[]>("/api/web-services/builder/templates"+(before?"?before="+before:"")).then(rows=>{
      if(!active)return;
      setTemplates(current=>before?[...current,...rows.filter(r=>!current.some(t=>t.id===r.id))]:rows);
      setMore(rows.filter(t=>!t.featured).length===24);
    }).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});
    return ()=>{active=false};
  },[before,retry]);
  useEffect(()=>{if(preview)dialog.current?.showModal();else dialog.current?.close()},[preview]);
  const doc=useMemo(()=>preview?onlineDocument(sample(preview),{},preview.structure[0].key,true):"",[preview]);
  function choose(t:Template){onSelect({templateId:t.id,layout:t.layout,designKey:t.design.key,pages:t.structure.map(p=>p.key)});setPreview(null)}
  const chosen=selected || templates.find(t=>t.featured && t.design.key==="black")?.id;
  return <section className="builder-templates"><div className="builder-template-heading"><h2>Website templates</h2>
      {(!edges.start || !edges.end) && <div className="builder-gallery-controls">
        <button type="button" aria-label="Previous templates" disabled={edges.start} onClick={()=>browse(-1)}><ChevronLeft/></button>
        <button type="button" aria-label="Next templates" disabled={edges.end} onClick={()=>browse(1)}><ChevronRight/></button>
      </div>}</div><p>Start from a black canvas or choose a design reference. The AI creates an original website using your brief. Templates are free; AI generation uses your wallet.</p>
    <div className="builder-template-list" ref={gallery} role="region" aria-label="Website templates">{templates.map(t=><div className="builder-template-card" key={t.id} data-selected={chosen===t.id}>
      <div className="builder-template-cover" data-layout={t.layout} data-design={t.design.key} style={{backgroundColor:t.design.color}}><img loading="lazy" src={"/builder-"+t.design.image+".jpg"} alt=""/><img src="/phynxa-logo.svg" alt="Phynxa"/></div>
      <h3>{name(t)}</h3><small>{t.design.guide}</small>
      {t.design.source && <a className="builder-source" href={t.design.source} target="_blank" rel="noreferrer">View publisher’s reference ↗</a>}
      <div><button type="button" onClick={()=>setPreview(t)}>Preview</button><button type="button" aria-pressed={chosen===t.id} onClick={()=>choose(t)}>{chosen===t.id?"Selected":"Choose"}</button></div>
    </div>)}</div>{error&&<p role="alert">{error} <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>}{loading&&<small>Loading templates…</small>}{more&&!loading&&!error&&<button type="button" onClick={()=>setBefore(Math.min(...templates.filter(t=>!t.featured).map(t=>t.id)))}>More templates</button>}
    <dialog className="builder-template-dialog" ref={dialog} onClose={()=>setPreview(null)}>{preview&&<><header><strong>{name(preview)}</strong><button type="button" onClick={()=>choose(preview)}>Use this template</button><button type="button" onClick={()=>setPreview(null)}>Close</button></header><iframe sandbox="allow-scripts" title={name(preview)+" sample website"} srcDoc={doc}/></>}</dialog>
  </section>;
}
