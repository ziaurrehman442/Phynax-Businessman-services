(() => {
  const script = document.currentScript;
  if (!script || !script.dataset.agent) return;
  const endpoint = new URL("widget/" + encodeURIComponent(script.dataset.agent) + "/messages", script.src);
  const host = document.createElement("div");
  const root = host.attachShadow({mode:"open"});
  root.innerHTML = `<style>
    :host{position:fixed;bottom:18px;right:18px;z-index:2147483600;font:15px/1.4 system-ui;color:#152727}
    *{box-sizing:border-box} button{background:#08685e;color:white;border:0;border-radius:10px;padding:11px 16px;cursor:pointer;font:inherit}button:disabled{opacity:.6}
    section{width:min(340px,calc(100vw - 36px));background:white;border:1px solid #cbd9d7;border-radius:14px;padding:14px;box-shadow:0 5px 30px #142a2733;margin-bottom:8px}header{font-weight:700}
    #log{max-height:min(46vh,360px);overflow:auto}p{white-space:pre-wrap;overflow-wrap:anywhere}form{display:flex;gap:5px}input{width:100%;min-width:0;border:1px solid #a8bdb9;border-radius:8px;padding:8px}audio{width:100%}
  </style><section hidden><header>Business assistant</header><div id="log" aria-live="polite"></div><form><input required maxlength="4000" aria-label="Message" placeholder="Ask a question"><button>Send</button></form></section><button id="toggle" aria-expanded="false">Chat</button>`;
  document.body.append(host);
  const panel=root.querySelector("section"),toggle=root.querySelector("#toggle"),form=root.querySelector("form"),input=root.querySelector("input"),send=form.querySelector("button"),log=root.querySelector("#log");
  const conversation=crypto.randomUUID();
  toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)input.focus()};
  function line(text){const p=document.createElement("p");p.textContent=text;log.append(p);log.scrollTop=log.scrollHeight}
  let pending=null;
  form.onsubmit=async e=>{
    e.preventDefault();
    const question=input.value.trim();if(!question||send.disabled)return;
    if(!pending||pending.question!==question){pending={question,conversation,request:crypto.randomUUID()};line("You · "+question)}
    send.disabled=true;input.disabled=true;
    try{
      const response=await fetch(endpoint,{method:"POST",credentials:"omit",headers:{"Content-Type":"text/plain"},body:JSON.stringify(pending)});
      if(!response.ok)throw Error(response.status===402?"This assistant has run out of message credits.":"The assistant is unavailable. Please try again.");
      const reply=await response.json();if(reply.text)line(reply.text);
      if(reply.audio){const player=document.createElement("audio");player.controls=true;player.src=reply.audio;log.append(player);log.scrollTop=log.scrollHeight}
      pending=null;input.value="";
    }catch(error){line(error.message)}finally{send.disabled=false;input.disabled=false;input.focus()}
  };
})();
