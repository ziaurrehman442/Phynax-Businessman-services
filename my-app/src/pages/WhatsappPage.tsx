import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  Bot,
  CheckCircle2,
  FileText,
  MessageCircle,
  Mic,
  Paperclip,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Square,
  X,
  WifiOff,
} from "lucide-react";
import { api, type AuthResponse } from "../api";
import { subscribeRealtime } from "../realtime";

type Account = {
  id: number;
  accountType: "platform" | "company" | "agent";
  organizationId?: number;
  ownerUserId?: number;
  displayName: string;
  phone?: string;
  status: "INITIALIZING" | "SCAN_QR" | "CONNECTED" | "DISCONNECTED";
  qrData?: string;
  autoReplyEnabled: boolean;
  knowledge?: string;
  lastError?: string;
  organization?: string;
  ownerName?: string;
};
type Message = {
  id: number;
  accountId?: number;
  phone: string;
  name?: string;
  matchedUserId?: number;
  direction: "incoming" | "outgoing";
  senderType: "customer" | "ai" | "manual" | "system";
  body: string;
  messageType?: "text" | "image" | "video" | "audio" | "document";
  attachmentName?: string;
  attachmentMime?: string;
  attachmentData?: string;
  createdAt: string;
};
type PendingAttachment = { id: string; name: string; mime: string; data: string };

export function WhatsappPage({ user }: { user: AuthResponse["user"] }) {
  const [accounts, setAccounts] = useState<Account[]>([]),
    [selected, setSelected] = useState<number>(),
    [messages, setMessages] = useState<Message[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [showCreate, setShowCreate] = useState(false);
  const [phone, setPhone] = useState(""),
    [body, setBody] = useState(""),
    [knowledge, setKnowledge] = useState(""),
    [attachments, setAttachments] = useState<PendingAttachment[]>([]),
    [activePhone, setActivePhone] = useState(""),
    [contactSearch, setContactSearch] = useState(""),
    [dragging, setDragging] = useState(false),
    [recording, setRecording] = useState(false),
    [recordingSeconds, setRecordingSeconds] = useState(0),
    [qrOpen, setQrOpen] = useState(false),
    [qrSeconds, setQrSeconds] = useState(20),
    [modalQr, setModalQr] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const qrRefreshInFlightRef = useRef(false);
  const waitingForQrRef = useRef(false);
  const account = useMemo(
    () => accounts.find((item) => item.id === selected),
    [accounts, selected],
  );
  const contacts = useMemo(() => {
    const grouped = new Map<string,{phone:string;name:string;last:Message}>();
    messages.forEach(message => {
      const existing=grouped.get(message.phone);
      // AI audio is the second half of the same reply. Keep it in the opened
      // chat, but use the latest meaningful text as the chat-list preview.
      const isAiVoice=message.senderType==="ai"&&message.messageType==="audio";
      grouped.set(message.phone,{phone:message.phone,name:message.name||existing?.name||message.phone,last:isAiVoice&&existing?existing.last:message});
    });
    return [...grouped.values()].sort((a,b)=>new Date(b.last.createdAt).getTime()-new Date(a.last.createdAt).getTime()).filter(item=>`${item.name} ${item.phone}`.toLowerCase().includes(contactSearch.toLowerCase()));
  },[messages,contactSearch]);
  const activeContact=contacts.find(item=>item.phone===activePhone)||contacts[0];
  const activeMessages=messages.filter(message=>message.phone===(activeContact?.phone||""));
  useEffect(()=>{if(activeContact&&phone!==activeContact.phone){setActivePhone(activeContact.phone);setPhone(activeContact.phone)}},[activeContact?.phone]);
  async function loadAccounts() {
    try {
      const result = await api<{ items: Account[] }>("/api/whatsapp/accounts");
      const normalized = result.items.map((item) => ({
        ...item,
        autoReplyEnabled: Boolean(item.autoReplyEnabled),
      }));
      setAccounts(normalized);
      setSelected((value) =>
        value && normalized.some((x) => x.id === value)
          ? value
          : normalized[0]?.id,
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function loadMessages(id = selected) {
    if (!id) return;
    try {
      const result = await api<{ items: Message[] }>(
        `/api/whatsapp/accounts/${id}/messages`,
      );
      setMessages(result.items);
      const latest=result.items[result.items.length-1];
      if(latest&&!activePhone){setActivePhone(latest.phone);setPhone(latest.phone)}
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void loadAccounts();
  }, []);
  useEffect(() => {
    if (selected) {
      void loadMessages(selected);
      const found = accounts.find((x) => x.id === selected);
      setKnowledge(found?.knowledge || "");
    }
  }, [selected]);
  useEffect(() => {
    if (!account || account.status === "CONNECTED") return;
    const timer = window.setInterval(() => void loadAccounts(), 10_000);
    return () => window.clearInterval(timer);
  }, [account?.id, account?.status]);
  useEffect(() => {
    if (qrOpen && account?.status === "CONNECTED") setQrOpen(false);
  }, [qrOpen, account?.status]);
  useEffect(() => {
    if (!qrOpen || !account?.qrData || account.qrData === modalQr) return;
    setModalQr(account.qrData);
    setQrSeconds(20);
    waitingForQrRef.current = false;
  }, [qrOpen, account?.qrData, modalQr]);
  useEffect(() => {
    if (!qrOpen || !account || account.status === "CONNECTED" || !modalQr) return;
    const timer = window.setInterval(() => {
      setQrSeconds((seconds) => {
        if (seconds <= 1) {
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [qrOpen, account?.id, account?.status, modalQr]);
  useEffect(() => () => {
    if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
    recorderRef.current?.stop();
    recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);
  useEffect(
    () =>
      subscribeRealtime((event) => {
        if (event.type === "whatsapp.status") {
          const data = event.data as unknown as Partial<Account> & {
            accountId: number;
          };
          setAccounts((items) =>
            items.map((item) =>
              item.id === data.accountId
                ? {
                    ...item,
                    status: data.status || item.status,
                    qrData: data.qrData || item.qrData,
                    lastError: data.lastError,
                  }
                : item,
            ),
          );
        }
        if (event.type === "whatsapp.message") {
          const data = event.data as unknown as Message;
          if (data.accountId === selected)
            setMessages((items) =>
              items.some((x) => x.id === data.id) ? items : [...items, data],
            );
        }
        if (event.type === "whatsapp.error")
          setError(String(event.data.message || "WhatsApp automation failed."));
      }),
    [selected],
  );
  async function saveSettings(next?: boolean) {
    if (!account) return;
    setBusy(true);
    try {
      await api(`/api/whatsapp/accounts/${account.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          autoReplyEnabled: next ?? account.autoReplyEnabled,
          knowledge,
        }),
      });
      setAccounts((items) =>
        items.map((x) =>
          x.id === account.id
            ? { ...x, autoReplyEnabled: next ?? x.autoReplyEnabled, knowledge }
            : x,
        ),
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    if (!account || (!body.trim() && !attachments.length)) return;
    setBusy(true);
    try {
      if (attachments.length) {
        for (let index = 0; index < attachments.length; index += 1) {
          const attachment = attachments[index];
          await api(`/api/whatsapp/accounts/${account.id}/messages`, {
            method: "POST",
            body: JSON.stringify({ phone, body: index === 0 ? body : "", attachmentName:attachment.name, attachmentMime:attachment.mime, attachmentData:attachment.data }),
          });
        }
      } else {
        await api(`/api/whatsapp/accounts/${account.id}/messages`, {
          method: "POST",
          body: JSON.stringify({ phone, body }),
        });
      }
      setBody("");
      setAttachments([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function addFiles(files: FileList | File[]) {
    const selectedFiles = Array.from(files);
    const tooLarge = selectedFiles.find((file) => file.size > 20 * 1024 * 1024);
    if (tooLarge) { setError(`${tooLarge.name} is larger than the 20 MB WhatsApp limit.`); return; }
    const converted = await Promise.all(selectedFiles.map((file) => new Promise<PendingAttachment>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
      reader.onload = () => resolve({ id: `${Date.now()}-${Math.random()}`, name:file.name, mime:file.type || "application/octet-stream", data:String(reader.result) });
      reader.readAsDataURL(file);
    })));
    setAttachments((current) => [...current, ...converted].slice(0, 10));
    setError("");
  }
  function handleDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length) void addFiles(event.dataTransfer.files);
  }
  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported by this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferred = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm"].find((mime) => MediaRecorder.isTypeSupported(mime));
      const recorder = new MediaRecorder(stream, preferred ? { mimeType: preferred } : undefined);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        const mime = recorder.mimeType || "audio/webm";
        const extension = mime.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(chunks, { type: mime });
        const reader = new FileReader();
        reader.onload = () => setAttachments((current) => [...current, { id:`voice-${Date.now()}`, name:`Voice message ${new Date().toLocaleTimeString().replaceAll(":", "-")}.${extension}`, mime, data:String(reader.result) }].slice(0, 10));
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((track) => track.stop());
        recorderRef.current = null;
        recorderStreamRef.current = null;
      };
      recorderRef.current = recorder;
      recorderStreamRef.current = stream;
      recorder.start(250);
      setRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => setRecordingSeconds((value) => value + 1), 1000);
    } catch (reason) {
      setError((reason as Error).message || "Microphone permission is required to record a voice message.");
    }
  }
  function stopRecording() {
    if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
    recordingTimerRef.current = null;
    recorderRef.current?.stop();
    setRecording(false);
  }
  async function relink(showBusy = true) {
    if (!account || qrRefreshInFlightRef.current) return;
    qrRefreshInFlightRef.current = true;
    if (showBusy) setBusy(true);
    try {
      await api(`/api/whatsapp/accounts/${account.id}/relink`, {
        method: "POST",
      });
      setAccounts((items) =>
        items.map((item) =>
          item.id === account.id
            ? {
                ...item,
                status: "INITIALIZING",
                lastError: undefined,
              }
            : item,
        ),
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      qrRefreshInFlightRef.current = false;
      if (showBusy) setBusy(false);
    }
  }
  async function openQr() {
    setModalQr(account?.qrData || "");
    waitingForQrRef.current = false;
    setQrOpen(true);
    setQrSeconds(20);
    await relink();
  }
  return (
    <section className="wa-page">
      <header className="wa-heading">
        <div>
          <span>Communication workspace</span>
          <h1>WhatsApp automation</h1>
          <p>
            Connect business numbers, supervise conversations and let Phynxa AI
            reply naturally.
          </p>
        </div>
        <button
          className="wa-primary"
          onClick={() => setShowCreate(!showCreate)}
        >
          <Plus size={18} /> Add WhatsApp
        </button>
      </header>
      {error && <div className="wa-error">{error}</div>}
      {showCreate && (
        <CreateAccount
          user={user}
          onDone={() => {
            setShowCreate(false);
            void loadAccounts();
          }}
        />
      )}
      <div className="wa-layout">
        <aside className="wa-accounts">
          <div className="wa-panel-title">
            <h2>Connected numbers</h2>
            <button onClick={() => void loadAccounts()} aria-label="Refresh">
              <RefreshCw size={17} />
            </button>
          </div>
          {accounts.length ? (
            accounts.map((item) => (
              <button
                key={item.id}
                className={`wa-account ${selected === item.id ? "active" : ""}`}
                onClick={() => setSelected(item.id)}
              >
                <span
                  className={`wa-status-dot ${item.status.toLowerCase()}`}
                />
                <span>
                  <strong>{item.displayName}</strong>
                  <small>
                    {item.phone ||
                      item.ownerName ||
                      item.organization ||
                      "Waiting for connection"}
                  </small>
                </span>
                <em>{item.accountType}</em>
              </button>
            ))
          ) : (
            <div className="wa-empty">
              <Smartphone />
              <strong>No WhatsApp number yet</strong>
              <small>Add a number and scan its QR code.</small>
            </div>
          )}
        </aside>
        <main className="wa-workspace">
          {account ? (
            <>
              <div className="wa-account-head">
                <div>
                  <h2>{account.displayName}</h2>
                  <p>
                    {account.phone || "Not connected yet"} ·{" "}
                    {account.ownerName ||
                      account.organization ||
                      "Phynxa platform"}
                  </p>
                </div>
                <div className="wa-account-actions">
                  <StatusBadge status={account.status} />
                  {account.status !== "CONNECTED" && (
                    <button className="wa-generate-qr" type="button" disabled={busy} onClick={() => void openQr()}>
                      <QrCode size={16} /> Generate QR
                    </button>
                  )}
                </div>
              </div>
              {account.status === "SCAN_QR" && account.qrData && (
                <div className="wa-qr">
                  <div>
                    <QrCode size={28} />
                    <h3>Scan with WhatsApp</h3>
                    <p>
                      Open WhatsApp → Linked devices → Link a device. The
                      session stays signed in after restart.
                    </p>
                  </div>
                  <img
                    src={account.qrData}
                    alt="WhatsApp authentication QR code"
                    title="Click to generate a fresh QR code"
                    onClick={() => void relink()}
                  />
                  <button className="wa-qr-refresh" type="button" disabled={busy} onClick={() => void relink()}>
                    <RefreshCw size={16} /> Generate a fresh QR
                  </button>
                </div>
              )}
              {account.lastError && (
                <div className="wa-error">{account.lastError}</div>
              )}
              <div className="wa-ai">
                <div className="wa-ai-title">
                  <span>
                    <Bot />
                    <strong>
                      {account.accountType === "platform"
                        ? "Phynxa system assistant"
                        : "Phynxa AI auto-reply"}
                    </strong>
                  </span>
                  {account.accountType !== "platform" && (
                    <label className="wa-switch">
                      <input
                        type="checkbox"
                        checked={Boolean(account.autoReplyEnabled)}
                        onChange={(e) => void saveSettings(e.target.checked)}
                      />
                      <i />
                    </label>
                  )}
                </div>
                <p>
                  {account.accountType === "platform"
                    ? "Uses the complete Phynxa AI workflow to identify clients, collect requirements, manage documents and register service requests."
                    : "Known clients are greeted by name. Unknown numbers are asked for their name and service details without exposing private customer data."}
                </p>
                {account.accountType !== "platform" && (
                  <>
                    <textarea
                      value={knowledge}
                      onChange={(e) => setKnowledge(e.target.value)}
                      placeholder="Add company or agent knowledge: hours, services, tone, FAQs and escalation instructions…"
                    />
                    <button disabled={busy} onClick={() => void saveSettings()}>
                      Save AI knowledge
                    </button>
                  </>
                )}
              </div>
              <div className="wa-chat">
                <aside className="wa-thread-list">
                  <header><h2>Chats</h2><span>{contacts.length}</span></header>
                  <label><Search size={16}/><input value={contactSearch} onChange={e=>setContactSearch(e.target.value)} placeholder="Search chats"/></label>
                  <div>{contacts.map(contact=><button key={contact.phone} className={(activeContact?.phone===contact.phone)?"active":""} onClick={()=>{setActivePhone(contact.phone);setPhone(contact.phone)}}><i>{contact.name.slice(0,1).toUpperCase()}</i><span><strong>{contact.name}</strong><small>{contact.last.body||contact.last.attachmentName||"Media"}</small></span><time>{new Date(contact.last.createdAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</time></button>)}</div>
                </aside>
                <div className="wa-panel-title">
                  <div className="wa-active-contact"><i>{activeContact?.name.slice(0,1).toUpperCase()||"?"}</i><span><h2>{activeContact?.name||"Select a chat"}</h2><small>{activeContact?.phone||"Choose a contact from the left"}</small></span></div>
                  {activeContact&&<div className="wa-contact-actions"><a className="wa-call" href={`https://wa.me/${activeContact.phone.replace(/\D/g,"")}`} target="_blank" rel="noreferrer" title={`Open WhatsApp chat with ${activeContact.name}`}><MessageCircle size={18}/><span>Open chat</span></a><a className="wa-call" href={`tel:${activeContact.phone}`} title={`Call ${activeContact.name}`}><Phone size={18}/><span>Call</span></a></div>}
                </div>
                <div className="wa-feed">
                  {messages.length ? (
                    activeMessages.map((message) => (
                      <article
                        key={`${message.id}-${message.createdAt}`}
                        className={message.direction}
                      >
                        <div>
                          <strong>
                            {message.direction === "incoming"
                              ? message.name || message.phone
                              : message.senderType === "ai"
                                ? "Phynxa AI"
                                : "Team reply"}
                          </strong>
                          <MediaMessage message={message} />
                          {message.body && <p>{message.body}</p>}
                          <small>
                            {message.phone} ·{" "}
                            {new Date(message.createdAt).toLocaleString()}
                          </small>
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="wa-empty">
                      <MessageCircle />
                      <strong>No messages yet</strong>
                      <small>
                        New customer messages will appear here instantly.
                      </small>
                    </div>
                  )}
                </div>
                <form className={`wa-compose ${dragging ? "dragging" : ""}`} onSubmit={sendMessage} onDragEnter={(event)=>{event.preventDefault();setDragging(true)}} onDragOver={(event)=>event.preventDefault()} onDragLeave={(event)=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setDragging(false)}} onDrop={handleDrop}>
                  <input
                    list="wa-recipients"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Choose recipient or enter +971…"
                    required
                    pattern="\+[1-9][0-9]{7,14}"
                  />
                  <datalist id="wa-recipients">
                    {Array.from(
                      new Map(
                        messages.map((item) => [
                          item.phone,
                          item.name || item.phone,
                        ]),
                      ).entries(),
                    ).map(([number, name]) => (
                      <option key={number} value={number}>
                        {name}
                      </option>
                    ))}
                  </datalist>
                  <div>
                    {attachments.length > 0 && <div className="wa-file-queue">{attachments.map((attachment)=><span className="wa-file-chip" key={attachment.id}>{attachment.mime.startsWith("audio/")?<Mic size={15}/>:<FileText size={15}/>}<span>{attachment.name}</span><button type="button" onClick={()=>setAttachments((current)=>current.filter((item)=>item.id!==attachment.id))}><X size={14}/></button></span>)}</div>}
                    {dragging && <div className="wa-drop-overlay"><Paperclip size={25}/><strong>Drop files to attach</strong><small>Up to 10 files, 20 MB each</small></div>}
                    <label className="wa-attach" title="Attach multiple images, videos, audio files or documents"><Paperclip size={18}/><input type="file" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={e=>{if(e.target.files)void addFiles(e.target.files);e.target.value=""}}/></label>
                    <button className={`wa-record ${recording ? "recording" : ""}`} type="button" title={recording ? "Stop recording" : "Record voice message"} onClick={()=>recording?stopRecording():void startRecording()}>{recording?<Square size={16}/>:<Mic size={18}/>}<span>{recording ? `${Math.floor(recordingSeconds/60)}:${String(recordingSeconds%60).padStart(2,"0")}` : "Voice"}</span></button>
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder="Write a manual reply…"
                    />
                    <button
                      className="wa-primary"
                      disabled={busy || recording || account.status !== "CONNECTED" || (!body.trim() && !attachments.length)}
                    >
                      <Send size={17} /> Send
                    </button>
                  </div>
                </form>
              </div>
            </>
          ) : (
            <div className="wa-empty large">
              <Smartphone />
              <h2>Select or add a WhatsApp account</h2>
              <p>Each company and agent can connect a separate number.</p>
            </div>
          )}
        </main>
      </div>
      {qrOpen && account && (
        <div className="wa-qr-modal" role="dialog" aria-modal="true" aria-label="Connect WhatsApp">
          <button className="wa-qr-backdrop" type="button" aria-label="Close QR window" onClick={()=>setQrOpen(false)}/>
          <div className="wa-qr-dialog">
            <header>
              <div><span><QrCode size={20}/></span><div><h2>Link {account.displayName}</h2><p>Scan this code from WhatsApp on your phone</p></div></div>
              <button type="button" onClick={()=>setQrOpen(false)} aria-label="Close"><X size={20}/></button>
            </header>
            <div className="wa-qr-steps"><strong>1</strong><span>Open WhatsApp</span><i>→</i><strong>2</strong><span>Linked devices</span><i>→</i><strong>3</strong><span>Link a device</span></div>
            <div className="wa-qr-code-wrap">
              {modalQr ? <img src={modalQr} alt="WhatsApp authentication QR code"/> : <div className="wa-qr-loading"><RefreshCw/><strong>Generating secure QR code…</strong></div>}
            </div>
            <button className="wa-qr-now" type="button" onClick={()=>{waitingForQrRef.current=true;void relink(false)}}><RefreshCw size={17}/> Refresh QR</button>
            <small>The popup closes automatically when WhatsApp connects.</small>
          </div>
        </div>
      )}
    </section>
  );
}

function MediaMessage({message}:{message:Message}) {
  if (!message.attachmentData) return null;
  if (message.messageType === "audio" || message.attachmentMime?.startsWith("audio/")) return <audio controls preload="metadata" src={message.attachmentData}/>;
  if (message.messageType === "image" || message.attachmentMime?.startsWith("image/")) return <a href={message.attachmentData} download={message.attachmentName}><img className="wa-media-image" src={message.attachmentData} alt={message.attachmentName || "WhatsApp image"}/></a>;
  if (message.messageType === "video" || message.attachmentMime?.startsWith("video/")) return <video controls preload="metadata" src={message.attachmentData}/>;
  return <a className="wa-document" href={message.attachmentData} download={message.attachmentName || "WhatsApp file"}><FileText size={18}/>{message.attachmentName || "Download document"}</a>;
}

function StatusBadge({ status }: { status: Account["status"] }) {
  const Icon =
    status === "CONNECTED"
      ? CheckCircle2
      : status === "DISCONNECTED"
        ? WifiOff
        : QrCode;
  return (
    <span className={`wa-badge ${status.toLowerCase()}`}>
      <Icon size={15} />
      {status.replace("_", " ")}
    </span>
  );
}
function CreateAccount({
  user,
  onDone,
}: {
  user: AuthResponse["user"];
  onDone: () => void;
}) {
  const [type, setType] = useState<Account["accountType"]>(
      user.role === "agent"
        ? "agent"
        : user.role === "admin"
          ? "company"
          : "platform",
    ),
    [name, setName] = useState(""),
    [organizationId, setOrganizationId] = useState(""),
    [ownerUserId, setOwnerUserId] = useState(""),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/whatsapp/accounts", {
        method: "POST",
        body: JSON.stringify({
          accountType: type,
          displayName: name,
          organizationId: organizationId ? Number(organizationId) : undefined,
          ownerUserId: ownerUserId ? Number(ownerUserId) : undefined,
          autoReplyEnabled: false,
        }),
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <form className="wa-create" onSubmit={submit}>
      <div>
        <h2>Add WhatsApp account</h2>
        <p>After saving, scan the QR code once to persist the session.</p>
      </div>
      {error && <div className="wa-error">{error}</div>}
      <select
        value={type}
        onChange={(e) => setType(e.target.value as Account["accountType"])}
        disabled={user.role === "agent"}
      >
        {user.role === "super_admin" && (
          <option value="platform">Platform OTP number</option>
        )}
        <option value="company">Company number</option>
        <option value="agent">Agent number</option>
      </select>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Display name"
        required
      />
      {user.role === "super_admin" && type !== "platform" && (
        <input
          value={organizationId}
          onChange={(e) => setOrganizationId(e.target.value)}
          placeholder="Company ID"
          inputMode="numeric"
          required
        />
      )}
      {type === "agent" && user.role !== "agent" && (
        <input
          value={ownerUserId}
          onChange={(e) => setOwnerUserId(e.target.value)}
          placeholder="Agent user ID"
          inputMode="numeric"
          required
        />
      )}
      <button className="wa-primary">
        <Plus size={17} /> Create and show QR
      </button>
    </form>
  );
}
