import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Bell,
  Bot,
  CalendarDays,
  CheckCheck,
  CircleAlert,
  Headphones,
  MessageCircle,
  Mic,
  Plus,
  Paperclip,
  Pause,
  Play,
  Send,
  Square,
  Trash2,
  UserRound,
  Video,
} from "lucide-react";
import { api, messageImageUrl, type AuthResponse } from "../api";
import { subscribeRealtime } from "../realtime";

type Contact = {
  id: number;
  fullName: string;
  role: string;
  online: boolean;
  lastSeenAt?: string;
  avatarData?: string | null;
};
type Conversation = {
  id: number;
  kind: "direct" | "support" | "complaint";
  subject?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unread: number;
  participants: Contact[];
};
type Message = {
  id: number;
  conversationId: number;
  senderUserId: number;
  senderName: string;
  body: string;
  createdAt: string;
  messageType?: "text" | "image" | "video" | "audio" | "file";
  attachmentName?: string;
  attachmentMime?: string;
  attachmentData?: string;
};
type Meeting = {
  id: number;
  title: string;
  description?: string;
  startsAt: string;
  durationMinutes: number;
  meetingUrl?: string;
  status: string;
  response: string;
  createdBy: number;
  createdByName: string;
  participants: Contact[];
};
type AiMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  attachmentName?: string;
  attachmentMime?: string;
  attachmentData?: string;
  voiceMessage?: AiMessage | null;
};
type Attachment = { name: string; mime: string; data: string; extractedName?: string; ocrText?: string; documentNumber?: string; detectedExpiry?: string };
const allowedMedia = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/mp4",
  "audio/webm",
  "audio/wav",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
]);
async function readAttachment(file: File): Promise<Attachment> {
  if (!allowedMedia.has(file.type))
    throw new Error("Choose an image, video, audio, PDF, Word, Excel, or text document.");
  if (file.size > 8 * 1024 * 1024)
    throw new Error("Attachments must be 8 MB or smaller.");
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read this file."));
    reader.readAsDataURL(file);
  });
  return { name: file.name.slice(0, 255), mime: file.type, data };
}

function extractDocumentExpiry(text: string) {
  const words = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
  const natural = text.match(new RegExp(`(?:expiry|expiration|expires?|valid\\s+(?:until|to)|exp)\\s*(?:date)?\\s*[:\\-]?\\s*(\\d{1,2}\\s+(?:${words})\\s+\\d{2,4}|(?:${words})\\s+\\d{1,2},?\\s+\\d{2,4})`, "i"))?.[1];
  if (natural) {
    let value = natural;
    if (/^\d{1,2}\s+[a-z]+/i.test(value)) {
      const parts = value.replace(/,/g, "").split(/\s+/);
      value = `${parts[1]} ${parts[0]}, ${parts[2]}`;
    }
    const naturalDate = new Date(value);
    if (!Number.isNaN(naturalDate.getTime())) return naturalDate.toISOString().slice(0, 10);
  }
  const labelled = text.match(/(?:expiry|expiration|expires?|valid\s+(?:until|to)|exp)\s*(?:date)?\s*[:\-]?\s*(\d{4}[/.\-]\d{1,2}[/.\-]\d{1,2}|\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})/i)?.[1];
  if (!labelled) return "";
  const normalized = labelled.replace(/(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})/, "$3-$2-$1");
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

async function addDocumentOcr(attachment: Attachment): Promise<Attachment> {
  if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(attachment.mime)) return attachment;
  const blob = await fetch(attachment.data).then((response) => response.blob());
  let source: Blob | HTMLCanvasElement = blob;
  if (attachment.mime === "application/pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const pdf = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
    const page = await pdf.getPage(1), viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
    canvas.width = viewport.width; canvas.height = viewport.height;
    if (!context) return attachment;
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    source = canvas;
  }
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");
  try {
    const result = await worker.recognize(source);
    const text = result.data.text.slice(0, 20000);
    const documentNumber = text.match(/(?:passport|document|id|identity)\s*(?:no|number|#)?\s*[:\-]?\s*([A-Z0-9-]{5,20})/i)?.[1] || "";
    const labelledName = text.match(/(?:full\s*name|name|given\s*names?)\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{4,80})/i)?.[1]?.trim();
    const extractedName = labelledName || text.split(/\r?\n/).map((line) => line.trim()).find((line) => /^[A-Za-z][A-Za-z .'-]{4,80}$/.test(line) && line.split(/\s+/).length >= 2 && !/(passport|identity|nationality|government|authority)/i.test(line)) || "";
    return { ...attachment, ocrText: text, extractedName, documentNumber, detectedExpiry: extractDocumentExpiry(text) };
  } finally {
    await worker.terminate();
  }
}
function useMediaComposer(
  setAttachment: (value: Attachment | null) => void,
  setError: (value: string) => void,
) {
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const discard = useRef(false);
  const stopResolver = useRef<((value: Attachment | null) => void) | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  useEffect(() => {
    if (!recording) return;
    const startedAt = Date.now();
    setRecordingSeconds(0);
    const timer = window.setInterval(
      () => setRecordingSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      500,
    );
    return () => window.clearInterval(timer);
  }, [recording]);
  async function accept(file?: File) {
    if (!file) return;
    try {
      setAttachment(await readAttachment(file));
      setError("");
    } catch (error) {
      setError((error as Error).message);
    }
  }
  async function startRecording() {
    if (recorder.current || recording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const next = new MediaRecorder(stream, { mimeType: mime });
      chunks.current = [];
      discard.current = false;
      next.ondataavailable = (event) =>
        event.data.size && chunks.current.push(event.data);
      next.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        let result: Attachment | null = null;
        if (!discard.current) {
          try {
            result = await readAttachment(
              new File(
                chunks.current,
                `Voice message.${mime.includes("webm") ? "webm" : "m4a"}`,
                { type: mime },
              ),
            );
            setAttachment(result);
            setError("");
          } catch (error) {
            setError((error as Error).message);
          }
        }
        setRecording(false);
        setRecordingSeconds(0);
        recorder.current = null;
        stopResolver.current?.(result);
        stopResolver.current = null;
      };
      recorder.current = next;
      next.start();
      setRecording(true);
    } catch {
      setError("Microphone permission is required to record audio.");
    }
  }
  function stopRecording() {
    return new Promise<Attachment | null>((resolve) => {
      if (!recorder.current || recorder.current.state === "inactive") {
        resolve(null);
        return;
      }
      stopResolver.current = resolve;
      recorder.current.stop();
    });
  }
  function discardRecording() {
    discard.current = true;
    if (recorder.current && recorder.current.state !== "inactive") {
      recorder.current.stop();
    }
  }
  function toggleRecording() {
    if (recording) return stopRecording();
    return startRecording();
  }
  return {
    recording,
    recordingSeconds,
    startRecording,
    stopRecording,
    discardRecording,
    toggleRecording,
    accept,
    drop: (event: React.DragEvent) => {
      event.preventDefault();
      void accept(event.dataTransfer.files?.[0]);
    },
    paste: (event: React.ClipboardEvent) => {
      const file = Array.from(event.clipboardData.files)[0];
      if (file) void accept(file);
    },
  };
}

function formatMediaTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const minutes = Math.floor(value / 60);
  return `${minutes}:${String(Math.floor(value % 60)).padStart(2, "0")}`;
}

const voiceWaveHeights = [
  8, 14, 22, 34, 45, 30, 52, 38, 25, 42, 31, 48, 56, 36, 26, 44, 32, 39,
  50, 28, 41, 55, 35, 24, 46, 38, 52, 31, 20, 42, 29, 36, 48, 32, 25, 39,
  30, 21, 34, 26, 18,
];

function AudioPlayer({ src }: { src: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const toggle = async () => {
    const element = audio.current;
    if (!element) return;
    if (element.paused) await element.play();
    else element.pause();
  };
  return (
    <div className="voice-player">
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button type="button" onClick={toggle} aria-label={playing ? "Pause voice message" : "Play voice message"}>
        {playing ? <Pause /> : <Play />}
      </button>
      <div className="voice-waveform">
        <div aria-hidden="true">
          {voiceWaveHeights.map((height, index) => (
            <i
              className={
                index / voiceWaveHeights.length <=
                (duration ? currentTime / duration : 0)
                  ? "played"
                  : ""
              }
              key={index}
              style={{ height }}
            />
          ))}
        </div>
        <input
          aria-label="Voice message progress"
          type="range"
          min="0"
          max={duration || 0}
          step="0.01"
          value={Math.min(currentTime, duration || 0)}
          onChange={(event) => {
            const value = Number(event.target.value);
            if (audio.current) audio.current.currentTime = value;
            setCurrentTime(value);
          }}
        />
      </div>
      <span className="voice-duration">
        {formatMediaTime(playing ? currentTime : duration)}
      </span>
    </div>
  );
}
function Media({
  item,
}: {
  item: {
    attachmentName?: string;
    attachmentMime?: string;
    attachmentData?: string;
  };
}) {
  if (item.attachmentMime === "audio/x-phynxa-speech")
    return <DeviceVoicePlayer text={(item as { content?: string }).content || ""} />;
  if (!item.attachmentData || !item.attachmentMime) return null;
  if (item.attachmentMime.startsWith("image/"))
    return (
      <img
        className="message-media image"
        src={messageImageUrl(item.attachmentData)}
        alt={item.attachmentName || "Attachment"}
      />
    );
  if (item.attachmentMime.startsWith("video/"))
    return (
      <video
        className="message-media"
        src={item.attachmentData}
        controls
        preload="metadata"
      />
    );
  if (item.attachmentMime.startsWith("audio/"))
    return <AudioPlayer src={item.attachmentData} />;
  return (
    <a
      className="message-file"
      href={item.attachmentData}
      download={item.attachmentName}
    >
      📎 {item.attachmentName || "Download file"}
    </a>
  );
}

function DeviceVoicePlayer({ text }: { text: string }) {
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const progressTimer = useRef<number | null>(null);
  const playbackRun = useRef(0);
  const startedAt = useRef(0);
  const startedFrom = useRef(0);
  useEffect(() => {
    window.speechSynthesis.getVoices();
    const loadVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
  }, []);
  const clean = text.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "").replace(/[*#]/g, "").replace(/^[-•]\s+/gm, "").replace(/\s{2,}/g, " ").trim();
  const seconds = Math.max(2, Math.ceil(clean.split(/\s+/).length / 2.5));
  function stopProgress() { if (progressTimer.current) window.clearInterval(progressTimer.current); progressTimer.current = null; }
  function speakFrom(startAt: number) {
    const run = ++playbackRun.current;
    window.speechSynthesis.cancel();
    stopProgress();
    const safeStart = Math.max(0, Math.min(startAt, seconds));
    const words = clean.split(/\s+/), startWord = Math.floor((safeStart / seconds) * words.length);
    const utterance = new SpeechSynthesisUtterance(words.slice(startWord).join(" "));
    const voices = window.speechSynthesis.getVoices();
    const femaleVoice = voices.find((voice) => /\b(zira|aria|jenny|sonia|samantha|ava|female)\b/i.test(voice.name) && /^en/i.test(voice.lang))
      || voices.find((voice) => /\b(zira|aria|jenny|sonia|samantha|ava|female)\b/i.test(voice.name));
    if (femaleVoice) { utterance.voice = femaleVoice; utterance.lang = femaleVoice.lang; } else utterance.lang = "en-US";
    utterance.rate = 1; utterance.pitch = 1.08;
    utterance.onend = () => {
      if (playbackRun.current !== run) return;
      stopProgress(); setCurrentTime(seconds); setPlaying(false);
    };
    utterance.onerror = () => {
      if (playbackRun.current !== run) return;
      stopProgress(); setPlaying(false);
    };
    startedAt.current = performance.now();
    startedFrom.current = safeStart;
    setCurrentTime(safeStart);
    setPlaying(true);
    window.speechSynthesis.speak(utterance);
    progressTimer.current = window.setInterval(() => {
      if (playbackRun.current !== run) return;
      const elapsed = (performance.now() - startedAt.current) / 1000;
      setCurrentTime(Math.min(seconds, startedFrom.current + elapsed));
    }, 100);
  }
  function toggle() {
    if (playing) {
      playbackRun.current += 1;
      window.speechSynthesis.cancel(); stopProgress(); setPlaying(false); return;
    }
    speakFrom(currentTime >= seconds ? 0 : currentTime);
  }
  useEffect(() => () => { playbackRun.current += 1; window.speechSynthesis.cancel(); stopProgress(); }, []);
  return (
    <div className="voice-player device-speech-player">
      <button type="button" onClick={toggle} aria-label={playing ? "Pause voice reply" : "Play voice reply"}>{playing ? <Pause /> : <Play />}</button>
      <div className="voice-waveform">
        <div aria-hidden="true">
          {voiceWaveHeights.map((height, index) => (
            <i className={index / voiceWaveHeights.length <= currentTime / seconds ? "played" : ""} key={index} style={{ height }} />
          ))}
        </div>
        <input
          aria-label="Voice message position"
          type="range"
          min="0"
          max={seconds}
          step="0.01"
          value={Math.min(currentTime, seconds)}
          onChange={(event) => {
            const value = Number(event.target.value);
            setCurrentTime(value);
            if (playing) speakFrom(value);
          }}
        />
      </div>
      <span className="voice-duration">{formatMediaTime(playing ? currentTime : seconds)}</span>
    </div>
  );
}

function Toast({
  type,
  title,
  message,
  onClose,
}: {
  type: "success" | "error";
  title: string;
  message: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 4500);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);
  return (
    <div className={`app-toast ${type}`} role={type === "error" ? "alert" : "status"}>
      <span>{type === "success" ? "✓" : "!"}</span>
      <div>
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
      <button type="button" onClick={onClose} aria-label="Dismiss notification">×</button>
    </div>
  );
}

function Avatar({ person }: { person: Contact }) {
  const initials = person.fullName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className="chat-avatar">
      {person.avatarData ? <img src={person.avatarData} alt="" /> : initials}
      <i className={person.online ? "online" : ""} />
    </span>
  );
}

function InlineRichText({ content }: { content: string }) {
  const parts = content.split(/(\*\*[^*\n]+\*\*)/g);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={index}>{part.slice(2, -2)}</strong>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

function RichMessage({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  return (
    <div className="rich-chat-message">
      {lines.map((line, index) => {
        const value = line.trim();
        if (!value) return <span className="rich-message-gap" key={index} />;
        const bullet = value.match(/^[-•]\s+(.+)/);
        const numbered = value.match(/^(\d+[a-z]?[.)])\s+(.+)/i);
        const heading = value.match(/^#{1,3}\s+(.+)/);
        if (bullet) return <div className="rich-message-bullet" key={index}><i>•</i><span><InlineRichText content={bullet[1]} /></span></div>;
        if (numbered) return <div className="rich-message-bullet numbered" key={index}><i>{numbered[1]}</i><span><InlineRichText content={numbered[2]} /></span></div>;
        if (heading) return <div className="rich-message-heading" key={index}><InlineRichText content={heading[1]} /></div>;
        return <div className="rich-message-line" key={index}><InlineRichText content={value} /></div>;
      })}
    </div>
  );
}

export function CommunicationPage({
  user,
  page,
  navigate,
}: {
  user: AuthResponse["user"];
  page: string;
  navigate: (page: string) => void;
}) {
  if (page === "Notifications") return <NotificationInbox navigate={navigate} />;
  if (page === "Meetings") return <MeetingsPage user={user} />;
  if (page === "AI chat") return <AiChat user={user} />;
  return <MessagesPage user={user} />;
}

function NotificationInbox({navigate}:{navigate:(page:string)=>void}) {
  const [items, setItems] = useState<
    {
      id: number;
      type: string;
      title: string;
      message: string;
      link?: string | null;
      readAt?: string;
      createdAt: string;
    }[]
  >([]);
  const load = () =>
    api<{ items: typeof items }>("/api/communications/notifications").then(
      (result) => setItems(result.items),
    );
  useEffect(() => {
    void load();
    let timer: number | undefined;
    const unsubscribe = subscribeRealtime((event) => {
      if (event.type.startsWith("notification.")) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void load(), 300);
      }
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);
  async function open(id: number, read: boolean) {
    if (!read) {
      setItems((current) =>
        current.map((item) =>
          item.id === id ? { ...item, readAt: new Date().toISOString() } : item,
        ),
      );
      await api(`/api/communications/notifications/${id}/read`, {
        method: "PATCH",
      });
    }
  }
  async function follow(item:(typeof items)[number]) {
    await open(item.id,Boolean(item.readAt));
    if(!item.link)return;
    if(/^https?:\/\//i.test(item.link)){window.open(item.link,"_blank","noopener,noreferrer");return}
    navigate(item.link);
  }
  const iconFor=(type:string)=>type==="meeting"?"/figma/notification-meeting.svg":type==="request"?"/figma/notification-service.svg":type==="payment"?"/figma/notification-hosting.svg":"/figma/notification-bell.svg";
  const actionFor=(type:string)=>type==="meeting"?"Join Session":type==="request"?"View Service Details":type==="payment"?"View Wallet":"View Details";
  async function readAll() {
    const now = new Date().toISOString();
    setItems((current) =>
      current.map((item) => ({ ...item, readAt: item.readAt || now })),
    );
    await api("/api/communications/notifications/read-all", {
      method: "PATCH",
    });
  }
  return (
    <section className="notification-inbox-page">
      <header className="notification-inbox-title"><Bell/><h1>Notifications &amp; Reminders</h1><button onClick={readAll}><CheckCheck/> Mark all read</button></header>
      <div className="notification-timeline">
        {items.map((item) => (
          <article
            key={item.id}
            className={item.readAt ? "" : "unread"}
          >
            <i><img src={iconFor(item.type)} alt=""/></i>
            <div className="notification-card-content"><h2>{item.title}</h2><small>{item.type} &nbsp; {new Date(item.createdAt).toLocaleString()}</small><p>{item.message}</p><footer>{item.link&&<button className="notification-primary" onClick={()=>follow(item)}><ArrowRight/>{actionFor(item.type)}</button>}<button onClick={()=>open(item.id,Boolean(item.readAt))}>{item.readAt?"Read":"Mark as read"}</button></footer></div>
          </article>
        ))}
        {!items.length && <div className="empty-list">No notifications.</div>}
      </div>
    </section>
  );
}

function MessagesPage({ user }: { user: AuthResponse["user"] }) {
  const [conversations, setConversations] = useState<Conversation[]>([]),
    [contacts, setContacts] = useState<Contact[]>([]),
    [selected, setSelected] = useState<number | null>(null),
    [messages, setMessages] = useState<Message[]>([]),
    [text, setText] = useState(""),
    [attachments, setAttachments] = useState<Attachment[]>([]),
    [supportOpen, setSupportOpen] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const mediaComposer = useMediaComposer((value) => {
    if (!value) return;
    setAttachments((current) => {
      if (current.length >= 10) {
        setError("You can attach up to 10 files to one message.");
        return current;
      }
      return [...current, value];
    });
  }, setError);
  async function addAttachments(files: File[]) {
    if (!files.length) return;
    const results = await Promise.allSettled(files.map(readAttachment));
    const valid = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    const failed = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    const available = Math.max(0, 10 - attachments.length);
    const next = valid.slice(0, available);
    if (next.length) setAttachments((current) => [...current, ...next]);
    if (valid.length > available || files.length > 10) {
      setError("You can attach up to 10 files to one message.");
    } else if (failed) {
      setError((failed.reason as Error).message);
    } else if (next.length) {
      setSuccess(`${next.length} ${next.length === 1 ? "attachment is" : "attachments are"} ready to send.`);
    }
  }
  const loadLists = () =>
    Promise.all([
      api<{ items: Conversation[] }>("/api/communications/conversations").then(
        (r) => setConversations(r.items),
      ),
      api<{ items: Contact[] }>("/api/communications/contacts").then((r) =>
        setContacts(r.items),
      ),
    ]).catch((e) => setError(e.message));
  const openConversation = async (id: number) => {
    setSelected(id);
    const result = await api<{ items: Message[] }>(
      `/api/communications/conversations/${id}/messages`,
    );
    setMessages(result.items);
    await api(`/api/communications/conversations/${id}/read`, {
      method: "PATCH",
    });
    await loadLists();
  };
  useEffect(() => {
    void loadLists();
  }, []);
  useEffect(() => {
    let syncTimer: number | undefined;
    const scheduleLists = () => {
      window.clearTimeout(syncTimer);
      syncTimer = window.setTimeout(() => void loadLists(), 300);
    };
    const unsubscribe = subscribeRealtime((event) => {
      if (event.type === "presence.updated") scheduleLists();
      if (event.type !== "message.created") return;
      const conversationId = Number(event.data.conversationId || 0);
      if (selected && conversationId === selected)
        void openConversation(selected);
      else scheduleLists();
    });
    return () => {
      window.clearTimeout(syncTimer);
      unsubscribe();
    };
  }, [selected]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);
  async function startDirect(contact: Contact) {
    const result = await api<{ id: number }>(
      "/api/communications/conversations/direct",
      { method: "POST", body: JSON.stringify({ userId: contact.id }) },
    );
    await loadLists();
    await openConversation(result.id);
  }
  async function sendMessage(body: string, media: Attachment | null) {
    if (!selected || (!body && !media)) return;
    const sent = await api<Message>(
      `/api/communications/conversations/${selected}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          body,
          attachmentName: media?.name,
          attachmentMime: media?.mime,
          attachmentData: media?.data,
        }),
      },
    );
    setMessages((items) => [...items, sent]);
    await loadLists();
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    if (mediaComposer.recording) return;
    const body = text.trim();
    const media = attachments;
    if (!body && !media.length) return;
    setText("");
    setAttachments([]);
    if (!media.length) await sendMessage(body, null);
    else {
      for (let index = 0; index < media.length; index += 1) {
        await sendMessage(index === 0 ? body : "", media[index]);
      }
    }
  }
  async function sendRecording() {
    const media = await mediaComposer.stopRecording();
    if (!media) return;
    setAttachments([]);
    await sendMessage("", media);
  }
  const active = conversations.find(
    (conversation) => conversation.id === selected,
  );
  const other = active?.participants.find((person) => person.id !== user.id);
  return (
    <section className="communication-page">
      {error && <Toast type="error" title="Unable to continue" message={error} onClose={() => setError("")} />}
      {success && <Toast type="success" title="Attachments ready" message={success} onClose={() => setSuccess("")} />}
      <aside className="conversation-list">
        <header>
          <div>
            <h2>Messages</h2>
            <p>Live conversations and support</p>
          </div>
          <button title="Contact support" onClick={() => setSupportOpen(true)}>
            <Headphones />
          </button>
        </header>
        {!!contacts.length && (
          <div className="linked-contacts">
            <strong>Linked contacts</strong>
            <div>
              {contacts.map((contact) => (
                <button key={contact.id} onClick={() => startDirect(contact)}>
                  <Avatar person={contact} />
                  <span>
                    {contact.fullName}
                    <small>{contact.online ? "Online" : "Offline"}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="conversation-items">
          {conversations.map((conversation) => {
            const person =
              conversation.participants.find((item) => item.id !== user.id) ||
              conversation.participants[0];
            return (
              <button
                className={selected === conversation.id ? "active" : ""}
                key={conversation.id}
                onClick={() => openConversation(conversation.id)}
              >
                {person ? (
                  <Avatar person={person} />
                ) : (
                  <span className="chat-avatar">
                    <Headphones />
                  </span>
                )}
                <span>
                  <strong>
                    {conversation.subject || person?.fullName || "Support"}
                  </strong>
                  <small>
                    {conversation.lastMessage ||
                      (conversation.kind === "complaint"
                        ? "Complaint"
                        : "Start a conversation")}
                  </small>
                </span>
                {Number(conversation.unread) > 0 && (
                  <b>{conversation.unread}</b>
                )}
              </button>
            );
          })}
        </div>
      </aside>
      <article
        className="chat-panel"
        onDragOver={(event) => event.preventDefault()}
        onDrop={mediaComposer.drop}
      >
        {active ? (
          <>
            <header>
              {other ? (
                <Avatar person={other} />
              ) : (
                <span className="chat-avatar">
                  <Headphones />
                </span>
              )}
              <div>
                <h2>{active.subject || other?.fullName || "Support"}</h2>
                <p>
                  {other
                    ? other.online
                      ? "Online now"
                      : other.lastSeenAt
                        ? `Last seen ${new Date(other.lastSeenAt).toLocaleString()}`
                        : "Offline"
                    : active.kind}
                </p>
              </div>
              {active.kind === "complaint" && (
                <span className="complaint-tag">
                  <CircleAlert /> Complaint
                </span>
              )}
            </header>
            <div className="message-stream">
              {messages.map((message) => (
                <div
                  className={
                    message.senderUserId === user.id ? "mine" : "theirs"
                  }
                  key={message.id}
                >
                  <Media item={message} />
                  {message.body && <p>{message.body}</p>}
                  <small>
                    {new Date(message.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {message.senderUserId === user.id && <CheckCheck />}
                  </small>
                </div>
              ))}
              <div ref={end} />
            </div>
            <form className="message-composer" onSubmit={send}>
              {!!attachments.length && (
                <div className="composer-attachment-stack">
                  {attachments.map((attachment, attachmentIndex) => (
                  <div className={`composer-attachment ${attachment.mime.startsWith("image/") || attachment.mime.startsWith("video/") || attachment.mime.startsWith("audio/") ? "has-media" : "document"}`} key={`${attachment.name}-${attachmentIndex}`}>
                    <div className="composer-attachment-preview">
                      {attachment.mime.startsWith("audio/") ? (
                        <AudioPlayer src={attachment.data} />
                      ) : attachment.mime.startsWith("video/") ? (
                        <video src={attachment.data} controls preload="metadata" />
                      ) : attachment.mime.startsWith("image/") ? (
                        <img src={attachment.data} alt="Attachment preview" />
                      ) : (
                        <Paperclip />
                      )}
                    </div>
                    <span title={attachment.name}>{attachment.name}</span>
                    <button type="button" className="remove-attachment" onClick={() => setAttachments((current) => current.filter((_, index) => index !== attachmentIndex))} title="Remove attachment">
                      <Trash2 />
                    </button>
                  </div>
                  ))}
                </div>
              )}
              <div className="composer-row">
                {!mediaComposer.recording && (
                  <label className="attach-button" title="Attach image, video, audio or PDF">
                    <Paperclip />
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt"
                      onChange={async (event) => {
                        const files = Array.from(event.target.files || []);
                        if (!files.length) return;
                        await addAttachments(files);
                        event.target.value = "";
                      }}
                    />
                  </label>
                )}
                {mediaComposer.recording ? (
                  <>
                    <div className="recording-status">
                      <i />
                      <span>Recording voice message</span>
                      <b>{formatMediaTime(mediaComposer.recordingSeconds)}</b>
                    </div>
                    <button type="button" className="voice-send" onClick={sendRecording} title="Send voice message"><Send /></button>
                    <button type="button" className="voice-stop" onClick={() => void mediaComposer.stopRecording()} title="Stop recording"><Square /></button>
                    <button type="button" className="voice-delete" onClick={mediaComposer.discardRecording} title="Delete recording"><Trash2 /></button>
                  </>
                ) : (
                  <>
                    {!attachments.some((item) => item.mime.startsWith("audio/")) && (
                      <input
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                        placeholder="Write a message…"
                        maxLength={5000}
                        onPaste={mediaComposer.paste}
                      />
                    )}
                    {!text.trim() && !attachments.length ? (
                      <button type="button" onClick={mediaComposer.startRecording} title="Record audio"><Mic /></button>
                    ) : (
                      <button type="submit" title="Send message"><Send /></button>
                    )}
                  </>
                )}
              </div>
            </form>
          </>
        ) : (
          <div className="empty-chat">
            <MessageCircle />
            <h2>Select a conversation</h2>
            <p>Message your linked agent or contact support.</p>
            <button onClick={() => setSupportOpen(true)}>
              <Headphones /> Contact support
            </button>
          </div>
        )}
      </article>
      {supportOpen && (
        <SupportModal
          onClose={() => setSupportOpen(false)}
          onCreated={async (id) => {
            setSupportOpen(false);
            await loadLists();
            await openConversation(id);
          }}
        />
      )}
    </section>
  );
}

function SupportModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (id: number) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await api<{ id: number }>(
        "/api/communications/conversations/support",
        {
          method: "POST",
          body: JSON.stringify({
            subject: form.get("subject"),
            message: form.get("message"),
            complaint: form.get("complaint") === "on",
          }),
        },
      );
      onCreated(result.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sa-modal-backdrop">
      <section className="sa-modal support-modal">
        <header>
          <div>
            <h2>Contact support</h2>
            <p>Your message goes directly to your company administrator.</p>
          </div>
          <button onClick={onClose}>×</button>
        </header>
        <form className="sa-form support-form" onSubmit={submit}>
          {error && <p className="sa-error">{error}</p>}
          <label>
            Subject
            <input name="subject" required minLength={3} maxLength={180} />
          </label>
          <label>
            Details
            <textarea name="message" required rows={6} maxLength={5000} />
          </label>
          <label className="complaint-check">
            <input type="checkbox" name="complaint" /> This is a complaint about
            an agent or service
          </label>
          <footer>
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="sa-primary" disabled={busy}>
              {busy ? "Sending…" : "Send to support"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function MeetingsPage({ user }: { user: AuthResponse["user"] }) {
  const [items, setItems] = useState<Meeting[]>([]),
    [contacts, setContacts] = useState<Contact[]>([]),
    [showForm, setShowForm] = useState(false),
    [error, setError] = useState("");
  const load = () =>
    Promise.all([
      api<{ items: Meeting[] }>("/api/communications/meetings").then((r) =>
        setItems(r.items),
      ),
      api<{ items: Contact[] }>("/api/communications/contacts").then((r) =>
        setContacts(r.items),
      ),
    ]).catch((e) => setError(e.message));
  useEffect(() => {
    void load();
    return subscribeRealtime((event) => {
      if (event.type.startsWith("meeting.")) void load();
    });
  }, []);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/communications/meetings", {
        method: "POST",
        body: JSON.stringify({
          title: form.get("title"),
          description: form.get("description"),
          startsAt: new Date(String(form.get("startsAt"))).toISOString(),
          durationMinutes: Number(form.get("duration")),
          participantIds: [Number(form.get("participant"))],
        }),
      });
      setShowForm(false);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const joinUrl=(meeting:Meeting)=>{if(!meeting.meetingUrl)return "";const separator=meeting.meetingUrl.includes("#")?"&":"#";return `${meeting.meetingUrl}${separator}userInfo.email=${encodeURIComponent(user.email||"")}&userInfo.displayName=${encodeURIComponent(user.fullName)}`};
  return (
    <section className="meetings-page">
      <header className="section-title">
        <div>
          <h1>Meetings</h1>
          <p>Schedule and manage meetings with linked customers and agents.</p>
        </div>
        <button
          className="primary-action"
          onClick={() => setShowForm(!showForm)}
        >
          <Plus /> Schedule meeting
        </button>
      </header>
      {error && <p className="sa-error">{error}</p>}
      {showForm && (
        <form className="meeting-form" onSubmit={create}>
          <label>
            Title
            <input name="title" required />
          </label>
          <label>
            Participant
            <select name="participant" required>
              <option value="">Select contact</option>
              {contacts.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.fullName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date and time
            <input name="startsAt" type="datetime-local" required />
          </label>
          <label>
            Duration
            <select name="duration" defaultValue="30">
              <option value="15">15 minutes</option>
              <option value="30">30 minutes</option>
              <option value="60">1 hour</option>
            </select>
          </label>
          <label className="wide">
            Description
            <textarea name="description" rows={3} />
          </label>
          <footer className="wide">
            <button type="button" onClick={() => setShowForm(false)}>
              Cancel
            </button>
            <button className="sa-primary">Create meeting</button>
          </footer>
        </form>
      )}
      <div className="meeting-list">
        {items.map((meeting) => (
          <article key={meeting.id}>
            <i>
              <Video />
            </i>
            <div>
              <h3>{meeting.title}</h3>
              <p>
                <CalendarDays /> {new Date(meeting.startsAt).toLocaleString()} ·{" "}
                {meeting.durationMinutes} min
              </p>
              <span>
                {meeting.participants.map((p) => p.fullName).join(", ")}
              </span>
            </div>
            <b className={`meeting-status ${meeting.status}`}>
              {meeting.status}
            </b>
            {meeting.meetingUrl && meeting.status !== "cancelled" && (
              <a href={joinUrl(meeting)} target="_blank" rel="noreferrer">
                <ArrowRight/> Join Session
              </a>
            )}
          </article>
        ))}
        {!items.length && (
          <div className="empty-list">
            <CalendarDays />
            <p>No meetings scheduled.</p>
          </div>
        )}
      </div>
    </section>
  );
}

function AiChat({ user }: { user: AuthResponse["user"] }) {
  type AiConversation = {
    id: number;
    title: string;
    preview?: string;
    updatedAt: string;
  };
  const [items, setItems] = useState<AiMessage[]>([]),
    [conversations, setConversations] = useState<AiConversation[]>([]),
    [selected, setSelected] = useState<number | null>(null),
    [text, setText] = useState(""),
    [attachment, setAttachment] = useState<Attachment | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const mediaComposer = useMediaComposer(setAttachment, setError);
  async function loadConversations(selectFirst = true) {
    const r = await api<{ items: AiConversation[] }>(
      "/api/communications/ai/conversations",
    );
    setConversations(r.items);
    if (selectFirst && !selected && r.items[0]) await open(r.items[0].id);
  }
  async function open(id: number) {
    setSelected(id);
    const r = await api<{ items: AiMessage[] }>(
      `/api/communications/ai/conversations/${id}/messages`,
    );
    setItems(r.items);
  }
  async function newChat() {
    const chat = await api<AiConversation>(
      "/api/communications/ai/conversations",
      { method: "POST" },
    );
    setConversations((old) => [chat, ...old]);
    setSelected(chat.id);
    setItems([]);
  }
  async function removeChat(event: React.MouseEvent, id: number) {
    event.stopPropagation();
    if (!window.confirm("Delete this chat?")) return;
    await api(`/api/communications/ai/conversations/${id}`, {
      method: "DELETE",
    });
    const remaining = conversations.filter((x) => x.id !== id);
    setConversations(remaining);
    if (selected === id) {
      if (remaining[0]) await open(remaining[0].id);
      else await newChat();
    }
  }
  useEffect(() => {
    void loadConversations();
  }, []);
  async function send(event: FormEvent | null, recorded?: Attachment) {
    event?.preventDefault();
    const typed = text.trim();
    const selectedAttachment = recorded || attachment;
    if (!text.trim() && !selectedAttachment) return;
    let conversationId = selected;
    if (!conversationId) {
      const created = await api<AiConversation>(
        "/api/communications/ai/conversations",
        { method: "POST" },
      );
      conversationId = created.id;
      setSelected(created.id);
    }
    const content = typed;
    let media = selectedAttachment;
    if (media && !media.ocrText && ["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(media.mime)) {
      setBusy(true);
      try { media = await addDocumentOcr(media); } catch { /* The backend will ask for missing OCR fields when needed. */ }
    }
    setText("");
    setAttachment(null);
    setItems((old) => [
      ...old,
      {
        id: Date.now(),
        role: "user",
        content,
        attachmentName: media?.name,
        attachmentMime: media?.mime,
        attachmentData: media?.data,
        createdAt: new Date().toISOString(),
      },
    ]);
    setBusy(true);
    setError("");
    try {
      const reply = await api<AiMessage>(
        `/api/communications/ai/conversations/${conversationId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({
            body: content,
            attachmentName: media?.name,
            attachmentMime: media?.mime,
            attachmentData: media?.data,
            extractedName: media?.extractedName,
            ocrText: media?.ocrText,
            documentNumber: media?.documentNumber,
            detectedExpiry: media?.detectedExpiry,
          }),
        },
      );
      setItems((old) => [...old, reply, ...(reply.voiceMessage ? [reply.voiceMessage] : [])]);
      await loadConversations(false);
    } catch (reason) {
      setError((reason as Error).message || "Phynxa AI could not respond.");
      if (media) setAttachment(media);
    } finally {
      setBusy(false);
    }
  }
  async function sendAiRecording() {
    const media = await mediaComposer.stopRecording();
    if (media) await send(null, media);
  }
  return (
    <section className="shared-ai ai-with-history">
      <aside className="ai-history">
        <header>
          <strong>Chats</strong>
          <button onClick={newChat}>
            <Plus /> New chat
          </button>
        </header>
        <div>
          {conversations.map((chat) => (
            <button
              className={selected === chat.id ? "active" : ""}
              onClick={() => open(chat.id)}
              key={chat.id}
            >
              <span>
                <strong>{chat.title}</strong>
                <small>{chat.preview || "No messages yet"}</small>
              </span>
              <i
                onClick={(event) => removeChat(event, chat.id)}
                title="Delete chat"
              >
                <Trash2 />
              </i>
            </button>
          ))}
        </div>
      </aside>
      <div
        className="ai-chat-main"
        onDragOver={(event) => event.preventDefault()}
        onDrop={mediaComposer.drop}
      >
        <header>
          <i>
            <Bot />
          </i>
          <div>
            <h1>Phynxa AI</h1>
            <p>
              {user.role === "agent"
                ? "Check assigned applications, workload, clients, steps, charges, and update statuses."
                : "Ask about messaging, support, complaints, meetings, or your workspace."}
            </p>
          </div>
        </header>
        <div className="shared-ai-stream">
          {error && <Toast type="error" title="Unable to continue" message={error} onClose={() => setError("")} />}
          {!items.length && (
            <div className="ai-welcome">
              <Bot />
              <h2>How can I help?</h2>
              <p>
                Try “How do I contact my agent?” or “I need to make a
                complaint.”
              </p>
            </div>
          )}
          {items.map((item) => (
            <div className={item.role} key={item.id}>
              {item.role === "assistant" && <span className="ai-reply-avatar"><Bot /></span>}
              <div className="ai-message-copy">
                {item.role === "assistant" && <small className="ai-reply-name">Phynxa AI</small>}
                <Media item={item} />
                {item.role === "assistant" && item.attachmentMime?.startsWith("audio/") ? (
                  <span className="sr-only">{item.content}</span>
                ) : (
                  <RichMessage content={item.content} />
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="assistant typing" role="status" aria-label="Phynxa AI is thinking">
              <Bot />
              <span className="thinking-dots"><i /><i /><i /></span>
            </div>
          )}
        </div>
        <form className="ai-composer" onSubmit={send}>
          {attachment && (
            <div className="composer-attachment-stack">
              <div className={`composer-attachment ${attachment.mime.startsWith("image/") || attachment.mime.startsWith("video/") || attachment.mime.startsWith("audio/") ? "has-media" : "document"}`}>
                <div className="composer-attachment-preview">
                  {attachment.mime.startsWith("audio/") ? (
                    <AudioPlayer src={attachment.data} />
                  ) : attachment.mime.startsWith("video/") ? (
                    <video src={attachment.data} controls preload="metadata" />
                  ) : attachment.mime.startsWith("image/") ? (
                    <img src={attachment.data} alt="Attachment preview" />
                  ) : (
                    <Paperclip />
                  )}
                </div>
                <span title={attachment.name}>{attachment.name}</span>
                <button type="button" className="remove-attachment" onClick={() => setAttachment(null)} title="Remove attachment"><Trash2 /></button>
              </div>
            </div>
          )}
          <div className="composer-row">
            {!mediaComposer.recording && (
              <label className="attach-button" title="Attach media">
                <Paperclip />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (file) await mediaComposer.accept(file);
                    event.target.value = "";
                  }}
                />
              </label>
            )}
            {mediaComposer.recording ? (
              <>
                <div className="recording-status"><i /><span>Recording voice message</span><b>{formatMediaTime(mediaComposer.recordingSeconds)}</b></div>
                <button type="button" className="voice-send" onClick={sendAiRecording} title="Send voice message"><Send /></button>
                <button type="button" className="voice-stop" onClick={() => void mediaComposer.stopRecording()} title="Stop recording"><Square /></button>
                <button type="button" className="voice-delete" onClick={mediaComposer.discardRecording} title="Delete recording"><Trash2 /></button>
              </>
            ) : (
              <>
                {!attachment?.mime.startsWith("audio/") && (
                  <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Ask Phynxa AI…" onPaste={mediaComposer.paste} />
                )}
                {!text.trim() && !attachment ? (
                  <button type="button" onClick={mediaComposer.startRecording} title="Record audio"><Mic /></button>
                ) : (
                  <button disabled={busy} title="Send to AI"><Send /></button>
                )}
              </>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
