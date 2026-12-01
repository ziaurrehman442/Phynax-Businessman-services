(async () => {
  const script = document.currentScript;
  if (!script || !script.dataset.agent) return;
  const endpoint = new URL("widget/" + encodeURIComponent(script.dataset.agent) + "/messages", script.src);
  let accent = "#087569";
  // Wait for the browser's origin to be authorized before creating any UI.
  try {
    const access = await fetch(new URL("access", endpoint), {
      method: "POST", mode: "cors", credentials: "omit", cache: "no-store",
    });
    if (access.status !== 204) return;
    const savedColor = access.headers.get("X-Widget-Color");
    if (/^#[0-9a-f]{6}$/i.test(savedColor || "")) accent = savedColor;
  } catch {
    return;
  }
  const host = document.createElement("div");
  const [red, green, blue] = accent.slice(1).match(/../g).map(hex => {
    const n = parseInt(hex, 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  host.style.setProperty("--phynxa-accent", accent);
  host.style.setProperty("--phynxa-ink", luminance > 0.179 ? "#000" : "#fff");
  const root = host.attachShadow({mode:"open"});
  const chatIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.6a8.5 8.5 0 0 1-8.6 8.4 9 9 0 0 1-3.5-.7L4 20.5l1.1-4.2a8.2 8.2 0 0 1-1.6-4.7 8.5 8.5 0 0 1 17 0Z"/><path d="M8.5 10.2h7m-7 3.5h4.5"/></svg>';
  const brandMark = `<svg viewBox="0 0 146 146" aria-hidden="true" focusable="false"><defs><linearGradient id="phynxa-brand-blue" x1="4" y1="15" x2="128" y2="130" gradientUnits="userSpaceOnUse"><stop stop-color="#00B7E7"/><stop offset=".55" stop-color="#007DA6"/><stop offset="1" stop-color="#07516E"/></linearGradient></defs>
    <path d="M68 7c9 29-2 45-28 57 23 1 39-6 49-22 1 22-13 36-40 44 24 6 43 2 56-12-2 25-18 38-47 42 17 9 35 10 51 3-15 20-36 24-62 12-25-12-35-37-28-67C28 37 44 18 68 7Z" fill="url(#phynxa-brand-blue)"/>
  <path d="M78 26c19 8 31 2 42-16-1 20-10 33-27 39 15 3 29-1 41-12-6 21-19 32-41 34" stroke="#F3AF00" stroke-width="8" stroke-linecap="round"/>
  <path d="M65 57c17 10 25 25 25 45-17-12-29-7-37 15-7-25-3-45 12-60Z" fill="#00A75A"/><circle cx="72" cy="45" r="8" fill="#EF8B00"/></svg>`;
  const closeIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  root.innerHTML = `<style>
    :host { all: initial; position: fixed; right: max(14px, env(safe-area-inset-right)); bottom: max(14px, env(safe-area-inset-bottom)); z-index: 2147483600; display: flex; flex-direction: column; align-items: flex-end; gap: 10px; color: #183232; font: 15px/1.5 system-ui,sans-serif; color-scheme: light; direction: ltr; }
    * { box-sizing: border-box; }
    svg { display: block; width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    button { border: 0; background: none; color: inherit; font: inherit; cursor: pointer; display: grid; place-items: center; padding: 0; }
    button:focus-visible, input:focus-visible { outline: 3px solid var(--phynxa-accent); outline-offset: 2px; }
    button:disabled { opacity: .55; cursor: wait; }
    #toggle { width: 56px; height: 56px; border-radius: 50%; background: var(--phynxa-accent); color: var(--phynxa-ink); box-shadow: 0 5px 18px #00382e44; }
    #toggle:hover { filter: brightness(.95); }
    #toggle svg { width: 28px; height: 28px; }
    section { width: min(380px, calc(100vw - 32px)); height: min(510px, calc(100vh - 100px)); height: min(510px, calc(100dvh - 100px)); display: grid; grid-template-rows: auto minmax(0,1fr) auto; background: #f7faf9; border: 1px solid #cbded9; border-radius: 20px; overflow: hidden; box-shadow: 0 14px 48px #133c3629; }
    [hidden] { display: none; }
    header { display: flex; align-items: center; gap: 11px; padding: 14px 16px; color: var(--phynxa-ink); background: var(--phynxa-accent); }
    .avatar { display: grid; place-items: center; width: 38px; height: 38px; background: white; flex: none; border-radius: 12px; }
    .avatar svg { width: 30px; height: 30px; fill: none; stroke: none; }
    header strong, header small { display: block; }
    header strong { font-size: 17px; line-height: 1.25; }
    header small { font-size: 12px; color: inherit; }
    #close { margin-left: auto; width: 34px; height: 34px; border-radius: 50%; }
    #close:hover { background: #ffffff25; }
    #log { overflow-y: auto; overscroll-behavior: contain; padding: 16px; }
    #empty { margin: 12px 0; color: #516663; font-size: 14px; text-align: center; }
    .bubble { width: fit-content; max-width: 88%; margin: 0 auto 10px 0; padding: 10px 13px; background: white; border: 1px solid #dce7e3; border-radius: 15px 15px 15px 4px; overflow-wrap: anywhere; }
    .bubble p { margin: 0; white-space: pre-wrap; }
    .visitor { margin: 0 0 10px auto; color: var(--phynxa-ink); background: var(--phynxa-accent); border-color: var(--phynxa-accent); border-radius: 15px 15px 4px 15px; }
    .bubble audio { display: block; width: 235px; max-width: 100%; height: 38px; }
    .bubble p + audio { margin-top: 8px; }
    .status { font-size: 13px; color: #516663; }
    form { display: flex; align-items: center; gap: 8px; border-top: 1px solid #dce7e3; padding: 11px; background: white; }
    input { min-width: 0; flex: 1; font: inherit; font-size: 16px; color: #183232; background: #f5f8f7; border: 1px solid #dce7e3; border-radius: 12px; padding: 9px 12px; }
    form button { width: 40px; height: 40px; border-radius: 12px; color: var(--phynxa-ink); background: var(--phynxa-accent); }
  </style>
  <section id="panel" role="dialog" aria-label="Chat with Phynxa" hidden>
    <header><span class="avatar">${brandMark}</span><div><strong>Phynxa</strong><small>AI assistant</small></div><button id="close" aria-label="Close chat">${closeIcon}</button></header>
    <div id="log" role="log" aria-label="Chat messages" aria-live="polite"><p id="empty">How can I help you?</p></div>
    <form><input required maxlength="4000" aria-label="Message" placeholder="Type a message…"><button aria-label="Send message"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 3-7 18-3-8-8-3 18-7Zm0 0L11 13"/></svg></button></form>
  </section><button id="toggle" aria-label="Open chat with Phynxa" aria-controls="panel" aria-expanded="false">${chatIcon}</button>`;
  document.body.append(host);
  const panel = root.querySelector("#panel"), toggle = root.querySelector("#toggle");
  const form = root.querySelector("form"), input = form.querySelector("input"), send = form.querySelector("button"), log = root.querySelector("#log");
  const conversation = crypto.randomUUID();
  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close chat" : "Open chat with Phynxa");
    toggle.innerHTML = open ? closeIcon : chatIcon;
    if (open && !input.disabled) input.focus();
    else toggle.focus();
  }
  toggle.onclick = () => setOpen(panel.hidden);
  root.querySelector("#close").onclick = () => setOpen(false);
  root.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) setOpen(false);
  });
  function bubble(sender, text, audio) {
    root.querySelector("#empty")?.remove();
    const item = document.createElement("div");
    item.className = "bubble " + sender;
    item.setAttribute("role", "group");
    item.setAttribute("aria-label", sender === "visitor" ? "You" : "Phynxa");
    if (text) {
      const p = document.createElement("p");
      p.dir = "auto";
      p.textContent = text;
      item.append(p);
    }
    if (audio) {
      const player = document.createElement("audio");
      player.controls = true;
      player.src = audio;
      player.setAttribute("aria-label", "Phynxa voice reply");
      item.append(player);
    }
    log.append(item);
    log.scrollTop = log.scrollHeight;
    return item;
  }
  let pending = null;
  form.onsubmit = async event => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question || send.disabled) return;
    if (!pending || pending.question !== question) {
      pending = {question, conversation, request: crypto.randomUUID()};
      bubble("visitor", question);
    }
    send.disabled = input.disabled = true;
    const waiting = bubble("status", "Phynxa is replying…");
    try {
      const response = await fetch(endpoint, {method:"POST", credentials:"omit", headers:{"Content-Type":"text/plain"}, body:JSON.stringify(pending)});
      if (!response.ok) throw Error(response.status === 402 ? "This assistant has run out of message credits." : "The assistant is unavailable. Please try again.");
      const reply = await response.json();
      if (reply.text || reply.audio) bubble("assistant", reply.text, reply.audio);
      pending = null;
      input.value = "";
    } catch (error) {
      bubble("status", error.message);
    } finally {
      waiting.remove();
      send.disabled = input.disabled = false;
      if (!panel.hidden && root.activeElement) input.focus();
    }
  };
})();
