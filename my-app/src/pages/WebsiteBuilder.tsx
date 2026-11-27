import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Code2,
  Download,
  Eye,
  ExternalLink,
  File,
  Folder,
  Globe,
  ImagePlus,
  LayoutTemplate,
  LoaderCircle,
  MessageSquare,
  Monitor,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Upload,
  Wallet,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { api } from "../api";
import {
  esc,
  imageIds,
  imagePath,
  imageUrl,
  pageKeys,
  projectFiles,
  privatePreviewPath,
  projectZip,
  saveFile,
  singleFile,
  onlineDocument,
  stem,
  type BuilderState,
  type Setup,
} from "./builderFiles";
import BuilderTemplates from "./BuilderTemplates";
import "./website-studio.css";

const endpoint = "/api/web-services/builder";
const initial: Setup = {
  brand: "",
  brief: "",
  type: "Business website",
  goal: "Get new customers",
  audience: "",
  language: "English",
  color: "#009f92",
  style: "Modern & elegant",
  pages: ["Home"],
  typescript: false,
  bootstrap: true,
};
const templates = [
  {
    title: "Business website",
    detail: "for a service company",
    icon: Store,
    brief:
      "Build a polished website for a business services company with a clear introduction, service highlights and contact information.",
  },
  {
    title: "Online store",
    detail: "a product showcase",
    icon: ShoppingBag,
    brief:
      "Design a boutique product catalogue with editorial photography, featured collections and a section about the brand.",
  },
  {
    title: "Real estate website",
    detail: "with property listings",
    icon: LayoutTemplate,
    brief:
      "Create a premium property showcase with listing highlights, neighbourhood guides and an introduction to the agency.",
  },
  {
    title: "Booking website",
    detail: "for a spa or clinic",
    icon: Workflow,
    brief:
      "Create a calming wellness website with treatment descriptions, a photo gallery and instructions for requesting an appointment.",
  },
];
const colors = ["#009f92", "#14c7b0", "#91e8d4", "#d8c6ad", "#9385ee"];
const money = (n: number) => "AED " + n.toFixed(2);
const steps = [
  ["Setup & Describe", "Tell us what you need"],
  ["Generate", "Confirm wallet usage"],
  ["Review & Edit", "Preview and customize"],
  ["Export", "Download your website"],
];
type Edit = {
  scope: "content" | "styles" | "motion";
  section: number | null;
  request: string;
  page: string;
};
function FileTree({
  paths,
  selected,
  onSelect,
  prefix = "",
}: {
  paths: string[];
  selected: string;
  onSelect: (file: string) => void;
  prefix?: string;
}) {
  const children = [
    ...new Set(paths.map((path) => path.slice(prefix.length).split("/")[0])),
  ];
  return (
    <>
      {children.map((name) => {
        const path = prefix + name;
        const inside = paths.filter((p) => p.startsWith(path + "/"));
        if (inside.length)
          return (
            <details open key={path}>
              <summary>
                <Folder size={14} /> {name}
              </summary>
              <FileTree
                paths={inside}
                selected={selected}
                onSelect={onSelect}
                prefix={path + "/"}
              />
            </details>
          );
        return (
          <button
            key={path}
            title={path}
            aria-pressed={path === selected}
            onClick={() => onSelect(path)}
          >
            <File />
            {name}
          </button>
        );
      })}
    </>
  );
}
function savedSetup(user: number) {
  try {
    return {
      ...initial,
      ...JSON.parse(sessionStorage.getItem("studio-setup-" + user) || "{}"),
    } as Setup;
  } catch {
    return initial;
  }
}
function oldDraft(user: number) {
  try {
    const d = JSON.parse(
      localStorage.getItem("website-draft-" + user) || "null",
    )?.draft;
    if (!d?.sections?.length) return null;
    return (
      "<!doctype html><meta charset=utf-8><title>" +
      esc(d.brand) +
      "</title><h1>" +
      esc(d.headline) +
      "</h1><p>" +
      esc(d.intro) +
      "</p>" +
      d.sections
        .map(
          (s: { title: string; body: string }) =>
            "<h2>" + esc(s.title) + "</h2><p>" + esc(s.body) + "</p>",
        )
        .join("")
    );
  } catch {
    return null;
  }
}
export function WebsiteBuilder({
  userId,
  navigate,
}: {
  userId: number;
  navigate: (s: string) => void;
}) {
  const [state, setState] = useState<BuilderState | null>(null),
    [setup, setSetup] = useState(() => savedSetup(userId)),
    [step, setStep] = useState(0),
    [edit, setEdit] = useState<Edit | null>(null);
  const [page, setPage] = useState("Home"),
    [section, setSection] = useState<number | null>(null),
    [scope, setScope] = useState<Edit["scope"]>("content"),
    [request, setRequest] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [notice, setNotice] = useState(""),
    [preview, setPreview] = useState(""),
    [phone, setPhone] = useState(false),
    [view, setView] = useState("preview"),
    [file, setFile] = useState("index.html");
  const [imageTarget, setImageTarget] = useState<{
      page: string;
      section: number;
      index: number | null;
    } | null>(null),
    [legacy] = useState(() => oldDraft(userId));
  const iframe = useRef<HTMLIFrameElement>(null),
    submitLock = useRef(false),
    jobKey = useRef(""),
    fileInput = useRef<HTMLInputElement>(null);
  const deviceStage = useRef<HTMLDivElement>(null);
  const [deviceScale,setDeviceScale]=useState(1);
  useEffect(()=>{
    const stage=deviceStage.current;
    if(!phone || !stage) return;
    // Scale the case for display while keeping the embedded site's layout viewport at 390 × 844.
    const fit=()=>setDeviceScale(Math.min(1,(stage.clientWidth-32)/410,Math.max(420,window.innerHeight-170)/890));
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(stage);
    window.addEventListener("resize",fit);
    return ()=>{observer.disconnect();window.removeEventListener("resize",fit);};
  },[phone,step,view]);
  const project = state?.project || null,
    pages = project?.pages || [],
    current = pages.find((p) => p.key === page) || pages[0],
    hold = edit ? 50 : setup.pages.length * 50;
  const pending = state?.jobs.some((j) => j.status === "reserved") || false;
  const source = useMemo(
    () => (project ? projectFiles(project, state!.images) : {}),
    [project, state?.images],
  );
  const assets = project
    ? Object.fromEntries(
        imageIds(project).map((id) => [
          imagePath(id, state!.images),
          imageUrl(id, state!.images),
        ]),
      )
    : {};
  async function load(first = false) {
    const next = await api<BuilderState>(endpoint);
    setState(next);
    if (first && next.project) {
      setSetup(next.project.options);
      setStep(2);
    }
    return next;
  }
  useEffect(() => {
    load(true)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [userId]);
  useEffect(() => {
    try {
      sessionStorage.setItem("studio-setup-" + userId, JSON.stringify(setup));
    } catch {}
  }, [setup, userId]);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(
      () =>
        load()
          .then((n) => {
            if (!n.jobs.some((j) => j.status === "reserved") && n.project)
              setStep(2);
          })
          .catch((e) => setError(e.message)),
      4000,
    );
    return () => clearInterval(timer);
  }, [pending]);
  useEffect(() => {
    if (!project || !current) return;
    const html = onlineDocument(project,state!.images,current.key);
    const handler = `<script>document.addEventListener('click',e=>{const img=e.target.closest('.section-images img');if(!img)return;const sec=img.closest('.site-section');const pg=img.closest('.site-page');parent.postMessage({kind:'studio-image',slug:pg.id.slice(5),section:[...pg.children].indexOf(sec),index:[...img.parentNode.children].indexOf(img)},'*');});</script>`;
    const navigation = `<script>document.addEventListener('preview-page',event=>parent.postMessage({kind:'studio-page',slug:event.detail},'*'));</script>`;
    setPreview(html.replace("</body>",handler+navigation+"</body>"));
  }, [project, state?.images, current?.key]);
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (
        !iframe.current ||
        e.source !== iframe.current.contentWindow || !e.data
      )
        return;
      const p = pages.find((v) => stem(v.key) === e.data.slug);
      if (e.data.kind === "studio-page" && p) {
        setPage(p.key);
        setSection(null);
        return;
      }
      if (e.data.kind !== "studio-image") return;
      if (!p?.sections[e.data.section]?.images[e.data.index]) return;
      setPage(p.key);
      setSection(e.data.section);
      setImageTarget({
        page: p.key,
        section: e.data.section,
        index: e.data.index,
      });
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [pages]);
  function field<K extends keyof Setup>(key: K, value: Setup[K]) {
    setSetup((s) => ({ ...s, [key]: value }));
  }
  function confirmGenerate(e: FormEvent) {
    e.preventDefault();
    setError("");
    setEdit(null);
    jobKey.current = crypto.randomUUID();
    setStep(1);
  }
  function confirmEdit() {
    if (!request.trim() || !current) return;
    setEdit({
      scope,
      section: scope === "content" ? section : null,
      page: current.key,
      request,
    });
    setError("");
    jobKey.current = crypto.randomUUID();
    setStep(1);
  }
  async function generate() {
    if (submitLock.current || pending || !state) return;
    submitLock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const id = jobKey.current || crypto.randomUUID();
    jobKey.current = id;
    try {
      const next = await api<BuilderState>(endpoint + "/jobs", {
        method: "POST",
        body: JSON.stringify({
          id,
          revision: state.revision,
          ...(edit
            ? { operation: "edit", ...edit }
            : { operation: "generate", options: {...setup,templateId:setup.designKey?setup.templateId:undefined} }),
        }),
      });
      setState(next);
      const job = next.jobs.find((j) => j.id === id);
      if (job?.status === "completed") {
        setStep(2);
        setRequest("");
        setSection(null);
        setPage(edit?.page || "Home");
        setEdit(null);
        setNotice(
          job.tokens.toLocaleString() +
            " tokens used · " +
            money(job.chargedFils / 100) +
            " charged.",
        );
      } else if (job?.status === "released") {
        setError("The reservation was released. You can try again.");
        jobKey.current = crypto.randomUUID();
      }
    } catch (e) {
      setError((e as Error).message);
      try {
        const next = await load();
        const j = next.jobs.find((j) => j.id === id);
        if (j?.status === "completed") {
          setStep(2);
          setError("");
        }
        if (j?.status === "released") jobKey.current = crypto.randomUUID();
      } catch {}
    } finally {
      setBusy(false);
      submitLock.current = false;
    }
  }
  async function upload(f: File) {
    if (!imageTarget || !state) return;
    setError("");
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
      f.size > 1024 * 1024
    ) {
      setError("Choose a JPG, PNG or WebP under 1 MB.");
      return;
    }
    setBusy(true);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(Error("Image could not be read."));
        r.readAsDataURL(f);
      });
      const next = await api<BuilderState>(endpoint + "/images", {
        method: "POST",
        body: JSON.stringify({
          ...imageTarget,
          revision: state.revision,
          data,
        }),
      });
      setState(next);
      setImageTarget(null);
      setNotice("Image saved. No tokens used.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function download(kind: "single" | "zip" | "file") {
    if (!project || !state) return;
    setError("");
    try {
      if (kind === "single")
        saveFile(
          "website.html",
          await singleFile(project, state.images),
          "text/html",
        );
      else if (kind === "zip") await projectZip(project, state.images);
      else if (file in source)
        saveFile(file.split("/").pop()!, source[file], "text/plain");
      else if (assets[file]) {
        const r = await fetch(assets[file]);
        if (!r.ok) throw Error("Image unavailable.");
        saveFile(
          file.split("/").pop()!,
          await r.blob(),
          "application/octet-stream",
        );
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const disabled = busy || pending;
  return (
    <section className="studio">
      <header className="studio-banner">
        <div className="studio-mark">
          <Sparkles />
        </div>
        <div>
          <h1>Build Your Website with AI</h1>
          <p>
            Turn your business details and design preferences into a complete
            static website with images, content and animation.
          </p>
        </div>
        <div className="studio-art" aria-hidden="true">
          <i />
          <i />
          <i />
          <b />
          <span />
          <Code2 />
        </div>
        <button
          className="studio-close"
          aria-label="Close builder"
          onClick={() => navigate("Dashboard")}
        >
          <X />
        </button>
      </header>
      <nav className="studio-steps" aria-label="Website builder steps">
        {steps.map(([title, desc], i) => (
          <button
            key={title}
            aria-current={step === i ? "step" : undefined}
            disabled={disabled || i === 1 || (i > 1 && !project)}
            onClick={() => {
              setStep(i);
              setError("");
              setEdit(null);
            }}
          >
            <b>{step > i ? <Check /> : i + 1}</b>
            <span>
              <strong>{title}</strong>
              <small>{desc}</small>
            </span>
          </button>
        ))}
      </nav>
      {error && (
        <div role="alert" className="studio-alert">
          {error}
        </div>
      )}
      {notice && step === 2 && (
        <p role="status" className="studio-notice">
          {notice}
        </p>
      )}
      {step === 0 && (
        <form onSubmit={confirmGenerate}>
          <BuilderTemplates selected={setup.designKey ? setup.templateId ?? 0 : 0} onSelect={choice=>setSetup(s=>({...s,...choice}))}/>
          <div className="studio-columns">
            <section className="studio-panel">
              <header>
                <MessageSquare />
                <div>
                  <h2>Describe Your Website</h2>
                  <p>
                    The more details you share, the better your website will be.
                  </p>
                </div>
              </header>
              <label className="studio-brief">
                <span>Describe the website you want to build</span>
                <textarea
                  required
                  minLength={12}
                  maxLength={5000}
                  value={setup.brief}
                  onChange={(e) => field("brief", e.target.value)}
                  placeholder="A modern website for a wellness spa in Dubai with services, pricing, a photo gallery and contact details."
                />
                <small>{setup.brief.length.toLocaleString()} / 5,000</small>
              </label>
              <h3>
                <Zap /> Example prompts
              </h3>
              <div className="studio-examples">
                {templates.map((t) => (
                  <button
                    type="button"
                    key={t.title}
                    onClick={() =>
                      setSetup((s) => ({ ...s, brief: t.brief, type: t.title }))
                    }
                  >
                    <t.icon />
                    <span>
                      <b>{t.title}</b>
                      <small>{t.detail}</small>
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <section className="studio-panel studio-options">
              <label>
                Business name (optional)
                <input
                  maxLength={100}
                  placeholder="Bright Auras Wellness"
                  value={setup.brand}
                  onChange={(e) => field("brand", e.target.value)}
                />
              </label>
              <div className="studio-pair">
                <label>
                  Website type
                  <select
                    value={setup.type}
                    onChange={(e) => field("type", e.target.value)}
                  >
                    {templates.map((t) => (
                      <option key={t.title}>{t.title}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Website goal
                  <select
                    value={setup.goal}
                    onChange={(e) => field("goal", e.target.value)}
                  >
                    {[
                      "Get new customers",
                      "Showcase my work",
                      "Introduce my business",
                      "Present products",
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Target audience (optional)
                <input
                  maxLength={180}
                  value={setup.audience}
                  onChange={(e) => field("audience", e.target.value)}
                  placeholder="Individuals focused on wellness and fitness"
                />
              </label>
              <fieldset>
                <legend>Language</legend>
                <div className="studio-segment">
                  {["English", "Arabic"].map((v) => (
                    <button
                      type="button"
                      key={v}
                      aria-pressed={setup.language === v}
                      onClick={() => field("language", v)}
                    >
                      <Globe /> {v === "English" ? "English" : "العربية"}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="studio-pair">
                <fieldset>
                  <legend>Brand color</legend>
                  <div className="studio-colors">
                    {colors.map((v) => (
                      <button
                        type="button"
                        key={v}
                        aria-label={"Use " + v}
                        aria-pressed={setup.color === v}
                        style={{ background: v }}
                        onClick={() => field("color", v)}
                      >
                        {setup.color === v && <Check />}
                      </button>
                    ))}
                    <input
                      aria-label="Custom brand color"
                      type="color"
                      value={setup.color}
                      onChange={(e) => field("color", e.target.value)}
                    />
                  </div>
                </fieldset>
                <label>
                  Style / Design
                  <select
                    value={setup.style}
                    onChange={(e) => field("style", e.target.value)}
                  >
                    {[
                      "Modern & elegant",
                      "Futuristic",
                      "Warm & editorial",
                      "Minimal",
                      "Bold & colorful",
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <fieldset>
                <legend>Pages to include</legend>
                <div className="studio-checks">
                  {pageKeys.map((p) => (
                    <label key={p}>
                      <input
                        type="checkbox"
                        checked={setup.pages.includes(p)}
                        disabled={p === "Home"}
                        onChange={(e) =>
                          field(
                            "pages",
                            e.target.checked
                              ? [...setup.pages, p]
                              : setup.pages.filter((k) => k !== p),
                          )
                        }
                      />
                      {p}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="studio-checks">
                <label>
                  <input
                    type="checkbox"
                    checked={setup.bootstrap}
                    onChange={(e) => field("bootstrap", e.target.checked)}
                  />
                  Bootstrap CSS
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={setup.typescript}
                    onChange={(e) => field("typescript", e.target.checked)}
                  />
                  TypeScript source
                </label>
              </div>
            </section>
          </div>
          <footer className="studio-footer">
            <Sparkles />
            <div>
              <b>AI website studio</b>
              <small>1 million tokens = AED 50 · pay for tokens used</small>
            </div>
            <button type="button" onClick={() => navigate("Dashboard")}>
              Cancel
            </button>
            <button className="studio-primary" disabled={loading || disabled}>
              Continue <ArrowRight />
            </button>
          </footer>
        </form>
      )}
      {step === 1 && (
        <section className="studio-panel studio-payment">
          <header>
            <Wallet />
            <div>
              <h2>{edit ? "Review your update" : "Review your generation"}</h2>
              <p>
                {edit
                  ? edit.request
                  : (setup.brand || "Website from your brief") + " · " + setup.pages.join(", ")}
              </p>
            </div>
          </header>
          <dl>
            <div>
              <dt>Wallet balance</dt>
              <dd>{money(state?.balance || 0)}</dd>
            </div>
            <div>
              <dt>Maximum prepaid reservation</dt>
              <dd>{money(hold)}</dd>
            </div>
            <div>
              <dt>Token allowance</dt>
              <dd>{(hold / 50).toLocaleString()} million</dd>
            </div>
            <div>
              <dt>Usage rate</dt>
              <dd>AED 50 / 1M tokens</dd>
            </div>
          </dl>
          <p>
            We reserve {money(hold)} before starting. The final charge uses the
            provider’s input and output token total, rounded up to the next
            fils. Unused funds return to your wallet. For example, 10,000 tokens
            cost AED 0.50.
          </p>
          {!edit && project && (
            <p>
              This generation replaces your current project after it succeeds.
              Download your existing website first if you want a copy.
            </p>
          )}
          <div className="studio-actions">
            <button disabled={disabled} onClick={() => setStep(edit ? 2 : 0)}>
              <ArrowLeft /> Back
            </button>
            <button onClick={() => navigate("Wallet")}>Top up wallet</button>
            <button
              disabled={disabled || !state || state.balance < hold}
              className="studio-primary"
              onClick={generate}
            >
              {disabled ? <LoaderCircle /> : <Sparkles />}
              {disabled
                ? "Generating…"
                : "Reserve " + money(hold) + " & generate"}
            </button>
          </div>
        </section>
      )}
      {step === 2 && project && current && state && (
        <>
          <div className="studio-workspace">
            <aside className="studio-panel studio-tree">
              <h2>
                <Folder /> Project files
              </h2>
              <FileTree
                paths={[...Object.keys(source), ...Object.keys(assets)]}
                selected={view === "code" ? file : ""}
                onSelect={(f) => {
                  setFile(f);
                  setView("code");
                }}
              />
            </aside>
            <section className="studio-panel studio-canvas">
              <div className="studio-toolbar">
                <button
                  aria-pressed={view === "preview"}
                  onClick={() => setView("preview")}
                >
                  <Eye /> Preview
                </button>
                {state.previewToken && <a className="studio-full-preview" href={privatePreviewPath(state.previewToken,project.options.brand,current.key)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> Open full preview</a>}
                <button
                  aria-pressed={view === "code"}
                  onClick={() => setView("code")}
                >
                  <Code2 /> Files
                </button>
                <select
                  aria-label="Preview page"
                  value={current.key}
                  onChange={(e) => {
                    setPage(e.target.value);
                    setSection(null);
                    setView("preview");
                  }}
                >
                  {pages.map((p) => (
                    <option key={p.key}>{p.key}</option>
                  ))}
                </select>
                <button
                  aria-label="Toggle phone preview"
                  title={phone?"Return to desktop preview":"Preview on iPhone 14"}
                  aria-pressed={phone}
                  onClick={() => {setView("preview");setPhone(view!=="preview" || !phone);}}
                >
                  {phone ? <Monitor /> : <Smartphone />}
                </button>
              </div>
              {view === "preview" ? (
                <div ref={deviceStage} className={"studio-frame" + (phone ? " studio-device-stage" : "")}>
                  <div className="studio-device-footprint" style={phone?{width:410*deviceScale,height:890*deviceScale}:undefined}>
                  <div className="studio-device-body" style={phone?{transform:"scale("+deviceScale+")"}:undefined}>
                  <iframe
                    ref={iframe}
                    title="Live website preview"
                    sandbox="allow-scripts"
                    srcDoc={preview}
                  />
                  </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="studio-toolbar">
                    <strong>{file}</strong>
                    <button onClick={() => download("file")}>
                      <Download /> Download file
                    </button>
                  </div>
                  {assets[file] ? (
                    <img
                      className="studio-file-image"
                      src={assets[file]}
                      alt={file}
                    />
                  ) : (
                    <pre>{source[file] || "Select a file."}</pre>
                  )}
                </>
              )}
            </section>
          </div>
          <div className="studio-columns">
            <section className="studio-panel">
              <h2>
                <Sparkles /> Request a revision
              </h2>
              <div className="studio-pair">
                <label>
                  Update
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value as Edit["scope"])}
                  >
                    <option value="content">Page content</option>
                    <option value="styles">Site stylesheet</option>
                    <option value="motion">Site animation</option>
                  </select>
                </label>
                <label>
                  Part of {current.key}
                  <select
                    disabled={scope !== "content"}
                    value={section ?? ""}
                    onChange={(e) =>
                      setSection(
                        e.target.value === "" ? null : Number(e.target.value),
                      )
                    }
                  >
                    <option value="">Whole page</option>
                    {current.sections.map((s, i) => (
                      <option key={i} value={i}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <textarea
                aria-label="Revision request"
                rows={3}
                maxLength={5000}
                value={request}
                onChange={(e) => setRequest(e.target.value)}
                placeholder="Make this section warmer and highlight the appointment process."
              />
              <button
                disabled={disabled || request.trim().length < 4}
                onClick={confirmEdit}
              >
                Review update cost <ChevronRight />
              </button>
            </section>
            <section className="studio-panel">
              <h2>
                <ImagePlus /> Edit images
              </h2>
              <p>
                Click an image in the preview to replace it, or choose a section
                below. Image changes are free.
              </p>
              {current.sections.map((s, i) => (
                <div className="studio-image-row" key={i}>
                  <b>{s.title}</b>
                  <div>
                    {s.images.map((id, j) => (
                      <button
                        key={j}
                        aria-label={
                          "Replace image " + (j + 1) + " in " + s.title
                        }
                        onClick={() =>
                          setImageTarget({
                            page: current.key,
                            section: i,
                            index: j,
                          })
                        }
                      >
                        <img src={imageUrl(id, state.images)} alt="" />
                      </button>
                    ))}
                    <button
                      aria-label={"Add image to " + s.title}
                      onClick={() =>
                        setImageTarget({
                          page: current.key,
                          section: i,
                          index: null,
                        })
                      }
                    >
                      <ImagePlus />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </div>
          <footer className="studio-footer">
            <Code2 />
            <div>
              <b>{project.options.brand}</b>
              <small>Static website · revision {state.revision}</small>
            </div>
            <button className="studio-primary" onClick={() => setStep(3)}>
              Export website <ArrowRight />
            </button>
          </footer>
        </>
      )}
      {step === 3 && project && (
        <section className="studio-panel">
          <h2>
            <Download /> Export your website
          </h2>
          <div className="studio-exports">
            <button onClick={() => download("single")}>
              <File />
              <b>Single HTML file</b>
              <small>All pages, styles, images and animation embedded.</small>
            </button>
            <button onClick={() => download("zip")}>
              <Folder />
              <b>Full project ZIP</b>
              <small>
                Separate HTML pages, CSS, scripts and image assets, ready for
                static hosting.
              </small>
            </button>
          </div>
          <button onClick={() => setStep(2)}>Return to editor</button>
        </section>
      )}
      {state?.jobs.length ? (
        <details className="studio-usage">
          <summary>Token usage &amp; wallet history</summary>
          {state.jobs.map((j) => (
            <div key={j.id}>
              <span>
                {new Date(j.createdAt).toLocaleString()} · {j.operation} ·{" "}
                {j.status}
              </span>
              <b>
                {j.tokens.toLocaleString()} tokens ·{" "}
                {money(j.chargedFils / 100)}
              </b>
            </div>
          ))}
        </details>
      ) : null}
      {legacy && (
        <button
          className="studio-legacy"
          onClick={() => saveFile("previous-draft.html", legacy, "text/html")}
        >
          Download previous builder draft
        </button>
      )}
      {imageTarget && (
        <div className="studio-overlay">
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Edit website image"
            className="studio-panel"
          >
            <button
              aria-label="Close image editor"
              disabled={busy}
              onClick={() => setImageTarget(null)}
            >
              <X />
            </button>
            <h2>
              {imageTarget.index === null ? "Add an image" : "Replace image"}
            </h2>
            <p>
              {imageTarget.page} ·{" "}
              {
                pages.find((p) => p.key === imageTarget.page)?.sections[
                  imageTarget.section
                ]?.title
              }
            </p>
            <p>JPG, PNG or WebP · maximum 1 MB</p>
            {error && <p role="alert">{error}</p>}
            <input
              ref={fileInput}
              type="file"
              hidden
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = "";
              }}
            />
            <button
              disabled={busy}
              className="studio-primary"
              onClick={() => fileInput.current?.click()}
            >
              <Upload /> Choose image
            </button>
          </section>
        </div>
      )}
    </section>
  );
}
