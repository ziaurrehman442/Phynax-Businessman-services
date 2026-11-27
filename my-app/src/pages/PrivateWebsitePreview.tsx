import {useEffect,useState} from "react";
import {previewApiUrl} from "../api";
import {privatePageDocument,privatePreviewPath,type PreviewSite} from "./builderFiles";

export default function PrivateWebsitePreview(){
  const [html,setHtml]=useState(""),[error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    async function open(){
      const path=location.pathname.replace(/\/$/,"");
      const match=/^\/preview\/([a-f0-9-]{36})\/[^/]+\/[^/]+$/i.exec(path);
      if(!match)throw Error("This preview address is invalid.");
      const token=match[1];
      const response=await fetch(previewApiUrl(token)+"?page="+encodeURIComponent(path.split("/").pop()!),{signal:controller.signal,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
      if(!response.ok)throw Error(response.status===404?"This website preview is unavailable.":"Could not load the website preview.");
      const {project,images}=await response.json() as {project:PreviewSite;images:Record<string,string>};
      const page=project.pages.find(p=>privatePreviewPath(token,project.options.brand,p.key)===path);
      if(!page)throw Error("This page does not exist in the current website.");
      const content=await privatePageDocument(project,images,token,page.key);
      if(!controller.signal.aborted){document.title=project.options.brand+" · "+page.key;setHtml(content);}
    }
    open().catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    // Fetch the latest project when returning from the browser's back-forward cache.
    const restore=(e:PageTransitionEvent)=>{if(e.persisted)location.reload();};
    window.addEventListener("pageshow",restore);
    return ()=>{controller.abort();window.removeEventListener("pageshow",restore);};
  },[]);
  if(!html)return <main className="boot"><p role="status">{error||"Opening website preview…"}</p></main>;
  return <iframe title="Website preview" referrerPolicy="no-referrer" sandbox="allow-scripts allow-top-navigation-by-user-activation" srcDoc={html} style={{position:"fixed",inset:0,width:"100%",height:"100%",border:0,background:"white"}}/>;
}
