import {
  useCallback,
  useEffect as reactUseEffect,
  useState,
  type DependencyList,
  type FormEvent,
} from "react";
import {
  Bot,
  CloudDownload,
  CreditCard,
  DatabaseBackup,
  RefreshCw,
  Send,
  WalletCards,
} from "lucide-react";
import { api, getAccessToken } from "../../api";
import { useI18n } from "../../i18n/I18nContext";
import { subscribeRealtime } from "../../realtime";
type Analytics = {
  wallet: {
    totalIncome: number;
    cash: number;
    walletIncome: number;
    gateway: number;
    subtractions: number;
    balance: number;
    currency: string;
  };
  paymentMethods: { method: string; amount: number; count: number }[];
  transactionTrend: {
    month: string;
    income: number;
    deductions: number;
    transactions: number;
  }[];
  requestStatuses: { status: string; count: number }[];
  agentWorkload: {
    name: string;
    total: number;
    completed: number;
    active: number;
  }[];
};
const useEffect = (effect: () => unknown, deps: DependencyList) =>
  reactUseEffect(() => {
    effect();
  }, deps);
const money = (n: number) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "AED",
    maximumFractionDigits: 2,
  }).format(n || 0);
const colors = ["#008da8", "#59b89b", "#f2ad42", "#7f70d8", "#e46e62"];
export function AnalyticsPage({
  walletOnly = false,
}: {
  walletOnly?: boolean;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<Analytics>();
  const [error, setError] = useState("");
  useEffect(() => {
    api<Analytics>("/api/super-admin/analytics")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  if (error) return <p className="sa-alert">{error}</p>;
  if (!data)
    return (
      <div className="sa-state">
        <RefreshCw className="spin" />
        {t("Loading…")}
      </div>
    );
  const total = Math.max(1, ...data.transactionTrend.map((x) => x.income));
  const requestTotal = Math.max(
    1,
    data.requestStatuses.reduce((n, r) => n + Number(r.count), 0),
  );
  return (
    <>
      <div className="sa-heading">
        <div>
          <h1>{t(walletOnly ? "Wallet" : "Analytics")}</h1>
          <p>
            {t(
              walletOnly
                ? "Platform wallet and payment totals."
                : "Live financial, request, and agent performance.",
            )}
          </p>
        </div>
      </div>
      <div className="wallet-grid">
        <WalletMetric
          label={t("Wallet balance")}
          value={money(data.wallet.balance)}
        />
        <WalletMetric
          label={t("Total income")}
          value={money(data.wallet.totalIncome)}
        />
        <WalletMetric label={t("Total cash")} value={money(data.wallet.cash)} />
        <WalletMetric
          label={t("Gateway payments")}
          value={money(data.wallet.gateway)}
        />
        <WalletMetric
          label={t("Wallet payments")}
          value={money(data.wallet.walletIncome)}
        />
        <WalletMetric
          label={t("Total subtractions")}
          value={money(data.wallet.subtractions)}
        />
      </div>
      {!walletOnly && (
        <div className="analytics-grid">
          <Graph
            title={t("Transaction trend")}
            subtitle={t("Income and deductions by month")}
          >
            <div className="real-bars">
              {data.transactionTrend.length ? (
                data.transactionTrend.map((x) => (
                  <div key={x.month}>
                    <span>
                      <i
                        style={{
                          height: `${Math.max(3, (x.income / total) * 100)}%`,
                        }}
                      />
                      <b
                        style={{
                          height: `${Math.max(2, (x.deductions / total) * 100)}%`,
                        }}
                      />
                    </span>
                    <small>{x.month.slice(5)}</small>
                  </div>
                ))
              ) : (
                <Empty />
              )}
            </div>
          </Graph>
          <Graph
            title={t("Payment methods")}
            subtitle={t("Cash, wallet and gateway income")}
          >
            <div className="method-graph">
              {data.paymentMethods.length ? (
                data.paymentMethods.map((x, i) => (
                  <div key={x.method}>
                    <span>
                      <i
                        style={{
                          width: `${(x.amount / Math.max(1, data.wallet.totalIncome)) * 100}%`,
                          background: colors[i],
                        }}
                      />
                    </span>
                    <p>
                      {t(x.method)}
                      <b>{money(Number(x.amount))}</b>
                    </p>
                  </div>
                ))
              ) : (
                <Empty />
              )}
            </div>
          </Graph>
          <Graph
            title={t("Request status")}
            subtitle={t("Current service request distribution")}
          >
            <div className="donut-wrap">
              <div
                className="donut"
                style={{
                  background: `conic-gradient(${data.requestStatuses.map((x, i) => `${colors[i % colors.length]} ${(data.requestStatuses.slice(0, i).reduce((n, r) => n + Number(r.count), 0) / requestTotal) * 100}% ${(data.requestStatuses.slice(0, i + 1).reduce((n, r) => n + Number(r.count), 0) / requestTotal) * 100}%`).join(",") || "#eee 0 100%"}`,
                }}
              >
                <span>
                  {requestTotal === 1 && data.requestStatuses.length === 0
                    ? 0
                    : requestTotal}
                </span>
              </div>
              <div className="graph-legend">
                {data.requestStatuses.map((x, i) => (
                  <p key={x.status}>
                    <i style={{ background: colors[i] }} />
                    {t(x.status)}
                    <b>{x.count}</b>
                  </p>
                ))}
              </div>
            </div>
          </Graph>
          <Graph
            title={t("Agent workload")}
            subtitle={t("Active and completed requests")}
          >
            <div className="agent-bars">
              {data.agentWorkload.length ? (
                data.agentWorkload.slice(0, 6).map((x, i) => (
                  <div key={x.name}>
                    <p>
                      {x.name}
                      <b>
                        {x.active} {t("active")}
                      </b>
                    </p>
                    <span>
                      <i
                        style={{
                          width: `${(x.active / Math.max(1, ...data.agentWorkload.map((a) => Number(a.total)))) * 100}%`,
                          background: colors[i % colors.length],
                        }}
                      />
                    </span>
                  </div>
                ))
              ) : (
                <Empty />
              )}
            </div>
          </Graph>
        </div>
      )}
    </>
  );
}
function WalletMetric({ label, value }: { label: string; value: string }) {
  return (
    <article>
      <i>
        <WalletCards />
      </i>
      <p>
        {label}
        <strong>{value}</strong>
      </p>
    </article>
  );
}
function Graph({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="graph-card">
      <header>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </header>
      {children}
    </section>
  );
}
function Empty() {
  const { t } = useI18n();
  return <p className="graph-empty">{t("No data yet")}</p>;
}
export function TransactionsPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]),
    [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [show, setShow] = useState(false);
  const load = useCallback(
    () =>
      api<{ items: any[] }>(
        `/api/super-admin/transactions?search=${encodeURIComponent(search)}`,
      )
        .then((r) => setItems(r.items))
        .catch((e) => setError(e.message)),
    [search],
  );
  useEffect(() => {
    load();
  }, [load]);
  return (
    <>
      <div className="sa-heading">
        <div>
          <h1>{t("Transactions")}</h1>
          <p>{t("All cash, wallet and gateway transactions.")}</p>
        </div>
        <button className="sa-primary" onClick={() => setShow(true)}>
          {t("Record transaction")}
        </button>
      </div>
      <div className="sa-toolbar">
        <label>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search")}
          />
        </label>
        <button onClick={load}>
          <RefreshCw />
          {t("Refresh")}
        </button>
      </div>
      {error && <p className="sa-alert">{error}</p>}
      <div className="sa-table-card">
        <table>
          <thead>
            <tr>
              <th>{t("Reference")}</th>
              <th>{t("Customer")}</th>
              <th>{t("Method")}</th>
              <th>{t("Direction")}</th>
              <th>{t("Amount")}</th>
              <th>{t("Status")}</th>
              <th>{t("Date")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.id}>
                <td>
                  {x.reference || `#${x.id}`}
                  <small>{x.description}</small>
                </td>
                <td>
                  {x.customer || "—"}
                  <small>{x.organization}</small>
                </td>
                <td>
                  <span className="sa-status active">{t(x.paymentMethod)}</span>
                </td>
                <td>{t(x.direction)}</td>
                <td>
                  <strong>
                    {x.currency} {Number(x.amount).toFixed(2)}
                  </strong>
                </td>
                <td>{t(x.status)}</td>
                <td>{new Date(x.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items.length && (
          <div className="sa-state">{t("No records found")}</div>
        )}
      </div>
      {show && (
        <TransactionModal
          close={() => setShow(false)}
          done={() => {
            setShow(false);
            load();
          }}
        />
      )}
    </>
  );
}
function TransactionModal({
  close,
  done,
}: {
  close: () => void;
  done: () => void;
}) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api("/api/super-admin/transactions", {
        method: "POST",
        body: JSON.stringify(d),
      });
      done();
    } catch (x) {
      setError((x as Error).message);
    }
  }
  return (
    <div className="sa-modal-backdrop">
      <section className="sa-modal">
        <header>
          <h2>{t("Record transaction")}</h2>
          <button onClick={close}>×</button>
        </header>
        <form className="sa-form" onSubmit={submit}>
          <div>
            <label>
              {t("Method")}
              <select name="paymentMethod">
                <option value="cash">{t("cash")}</option>
                <option value="wallet">{t("wallet")}</option>
                <option value="gateway">{t("gateway")}</option>
              </select>
            </label>
            <label>
              {t("Direction")}
              <select name="direction">
                <option value="income">{t("income")}</option>
                <option value="subtraction">{t("subtraction")}</option>
                <option value="refund">{t("refund")}</option>
              </select>
            </label>
          </div>
          <div>
            <label>
              {t("Amount")}
              <input
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                required
              />
            </label>
            <label>
              Currency
              <input
                name="currency"
                defaultValue="AED"
                maxLength={3}
                required
              />
            </label>
          </div>
          <label>
            {t("Reference")}
            <input name="reference" />
          </label>
          <label>
            {t("Description")}
            <textarea name="description" />
          </label>
          {error && <p className="form-error">{error}</p>}
          <footer>
            <button type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="sa-primary">{t("Create")}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
export function GatewayPage() {
  const { t } = useI18n();
  const [data, setData] = useState<any>(),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [banks, setBanks] = useState<any[]>([]),
    [transfers, setTransfers] = useState<any[]>([]);
  const loadBanking = () => Promise.all([
    api<{items:any[]}>("/api/super-admin/bank-accounts").then(r=>setBanks(r.items)),
    api<{items:any[]}>("/api/super-admin/bank-transfers").then(r=>setTransfers(r.items)),
  ]);
  useEffect(() => {
    api("/api/super-admin/gateway")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(()=>{void loadBanking()},[]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      setData(
        await api("/api/super-admin/gateway", {
          method: "PUT",
          body: JSON.stringify({
            enabled: f.get("enabled") === "on",
            mode: f.get("mode"),
            publishableKey: f.get("publishableKey"),
            secretKey: f.get("secretKey") || undefined,
            webhookSecret: f.get("webhookSecret") || undefined,
          }),
        }),
      );
      setMessage(t("Gateway saved"));
    } catch (x) {
      setError((x as Error).message);
    }
  }
  if (!data)
    return (
      <div className="sa-state">
        <RefreshCw className="spin" />
      </div>
    );
  return (
    <>
      <div className="sa-heading">
        <div>
          <h1>{t("Payment gateway")}</h1>
          <p>{t("Configure Stripe securely for platform payments.")}</p>
        </div>
      </div>
      <form className="gateway-card" onSubmit={submit}>
        <div className="gateway-brand">
          <i>
            <CreditCard />
          </i>
          <div>
            <strong>Stripe</strong>
            <span>
              {data.enabled ? t("Enabled") : t("Disabled")} · {data.mode}
            </span>
          </div>
          <label>
            <input
              name="enabled"
              type="checkbox"
              defaultChecked={data.enabled}
            />
          </label>
        </div>
        <label>
          {t("Mode")}
          <select name="mode" defaultValue={data.mode}>
            <option value="test">Test</option>
            <option value="live">Live</option>
          </select>
        </label>
        <label>
          {t("Publishable key")}
          <input name="publishableKey" defaultValue={data.publishableKey} />
        </label>
        <label>
          {t("Secret key")}
          <input
            name="secretKey"
            type="password"
            placeholder={data.hasSecret ? "•••••••• saved" : "sk_..."}
          />
        </label>
        <label>
          {t("Webhook secret")}
          <input
            name="webhookSecret"
            type="password"
            placeholder={data.hasWebhookSecret ? "•••••••• saved" : "whsec_..."}
          />
        </label>
        {error && <p className="sa-alert">{error}</p>}
        {message && <p className="sa-success">{message}</p>}
        <button className="sa-primary">{t("Save changes")}</button>
      </form>
      <section className="bank-admin-card">
        <h2>Bank Transfer Accounts</h2>
        <form onSubmit={async event=>{event.preventDefault();const formElement=event.currentTarget;const form=new FormData(formElement);await api("/api/super-admin/bank-accounts",{method:"POST",body:JSON.stringify(Object.fromEntries(form))});formElement.reset();await loadBanking()}}>
          <input name="bankName" placeholder="Bank name" required/><input name="accountName" placeholder="Account holder name" required/><input name="accountNumber" placeholder="Account number"/><input name="iban" placeholder="IBAN"/><input name="swiftCode" placeholder="SWIFT code"/><input name="instructions" placeholder="Payment instructions"/><button className="sa-primary">Add bank account</button>
        </form>
        <div className="bank-admin-list">{banks.map(bank=><article key={bank.id}><div><strong>{bank.bankName}</strong><span>{bank.accountName}</span><small>{bank.iban||bank.accountNumber}</small></div><button onClick={async()=>{await api(`/api/super-admin/bank-accounts/${bank.id}`,{method:"PATCH",body:JSON.stringify({active:!bank.active})});await loadBanking()}}>{bank.active?"Disable":"Enable"}</button></article>)}</div>
      </section>
      <section className="bank-admin-card transfer-review-card">
        <h2>Bank Transfer Reviews</h2>
        <div className="transfer-review-list">{transfers.map(transfer=><article key={transfer.id}><div><strong>{transfer.customer}</strong><span>{transfer.bankName} · {transfer.accountName}</span><small>AED {Number(transfer.amount).toFixed(2)} · {new Date(transfer.createdAt).toLocaleString()}</small></div><a href={transfer.receiptData} target="_blank" rel="noreferrer">View receipt</a><em className={transfer.status}>{transfer.status}</em>{transfer.status==="pending"&&<span className="transfer-review-actions"><button onClick={async()=>{await api(`/api/super-admin/bank-transfers/${transfer.id}`,{method:"PATCH",body:JSON.stringify({status:"approved"})});await loadBanking()}}>Approve</button><button onClick={async()=>{await api(`/api/super-admin/bank-transfers/${transfer.id}`,{method:"PATCH",body:JSON.stringify({status:"declined"})});await loadBanking()}}>Decline</button></span>}</article>)}</div>
      </section>
    </>
  );
}
export function BackupsPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const load = () =>
    api<{ items: any[] }>("/api/super-admin/backups")
      .then((r) => setItems(r.items))
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  async function create() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api("/api/super-admin/backups", { method: "POST" });
      await load();
      setMessage(t("Database and code backups created successfully."));
    } catch (x) {
      setError((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function restore(id: number, filename: string) {
    const confirmation = window.prompt(
      `${t("This replaces the current database with")} ${filename}.\n${t("Type RESTORE to continue.")}`,
    );
    if (confirmation !== "RESTORE") return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api(`/api/super-admin/backups/${id}/restore`, {
        method: "POST",
        body: JSON.stringify({ confirmation }),
      });
      setMessage(t("Database restored successfully. Please sign in again if your session changed."));
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="sa-heading">
        <div>
          <h1>{t("Backups")}</h1>
          <p>{t("Create and download secure system snapshots.")}</p>
        </div>
        <button className="sa-primary" onClick={create} disabled={busy}>
          <DatabaseBackup />
          {t("Create backup")}
        </button>
      </div>
      {error && <p className="sa-alert">{error}</p>}
      {message && <p className="sa-success">{message}</p>}
      <div className="backup-list">
        {items.map((b) => (
          <article key={b.id}>
            <i>
              <DatabaseBackup />
            </i>
            <div>
              <strong>{b.filename || `Backup #${b.id}`}</strong>
              <span>
                {new Date(b.createdAt).toLocaleString()} ·{" "}
                {b.sizeBytes
                  ? `${(b.sizeBytes / 1024).toFixed(1)} KB`
                  : b.status}
              </span>
            </div>
            <span
              className={`sa-status ${b.status === "ready" ? "active" : "inactive"}`}
            >
              {t(b.status)}
            </span>
            {b.status === "ready" && (
              <div className="backup-actions">
                <button title={t("Download")} onClick={() => downloadBackup(b.id, b.filename)}>
                  <CloudDownload />
                </button>
                {b.type === "database" && (
                  <button title={t("Restore")} disabled={busy} onClick={() => restore(b.id, b.filename)}>
                    <RefreshCw />
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
async function downloadBackup(id: number, filename?: string) {
  const base = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const token = getAccessToken();
  const r = await fetch(`${base}/api/super-admin/backups/${id}/download`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  if (!r.ok) return;
  const blob = await r.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename || `phynxa-backup-${id}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
export function NotificationsPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const load = () =>
    api<{ items: any[] }>("/api/super-admin/notifications").then((r) =>
      setItems(r.items),
    );
  useEffect(() => {
    load();
  }, []);
  reactUseEffect(
    () => subscribeRealtime((event) => {
      if (event.type === "notification.created") load();
    }),
    [],
  );
  async function read(id: number) {
    await api(`/api/super-admin/notifications/${id}/read`, { method: "PATCH" });
    load();
  }
  return (
    <>
      <div className="sa-heading">
        <div>
          <h1>{t("Notifications")}</h1>
          <p>{t("Security, payment, backup and system updates.")}</p>
        </div>
      </div>
      <div className="notifications-page">
        {items.map((n) => (
          <button
            className={n.readAt ? "" : "unread"}
            key={n.id}
            onClick={() => read(n.id)}
          >
            <i />
            <div>
              <strong>{n.title}</strong>
              <p>{n.message}</p>
              <span>{new Date(n.createdAt).toLocaleString()}</span>
            </div>
          </button>
        ))}
      </div>
    </>
  );
}
export function AssistantPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]),
    [busy, setBusy] = useState(false),
    [settings, setSettings] = useState<any>(null),
    [apiKey, setApiKey] = useState(""),
    [elevenLabsApiKey, setElevenLabsApiKey] = useState(""),
    [settingsMessage, setSettingsMessage] = useState("");
  const load = () =>
    api<{ items: any[] }>("/api/super-admin/assistant").then((r) =>
      setItems(r.items),
    );
  useEffect(() => {
    void Promise.all([
      load(),
      api("/api/super-admin/ai-settings").then(setSettings),
    ]);
  }, []);
  async function saveProvider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSettingsMessage("");
    try {
      const next = await api("/api/super-admin/ai-settings", {
        method: "PUT",
        body: JSON.stringify({
          enabled: Boolean(settings.enabled),
          provider: settings.provider,
          model: settings.model,
          apiKey,
          ttsProvider: settings.ttsProvider || "default",
          elevenLabsApiKey,
          elevenLabsVoiceId: settings.elevenLabsVoiceId || "",
          elevenLabsModel: settings.elevenLabsModel || "eleven_multilingual_v2",
        }),
      });
      setSettings(next);
      setApiKey("");
      setElevenLabsApiKey("");
      setSettingsMessage("AI provider settings saved securely.");
    } catch (error) {
      setSettingsMessage((error as Error).message);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form),
      message = String(f.get("message") || "");
    if (!message) return;
    setBusy(true);
    await api("/api/super-admin/assistant", {
      method: "POST",
      body: JSON.stringify({ message }),
    });
    form.reset();
    await load();
    setBusy(false);
  }
  return (
    <>
      <div className="sa-heading">
        <div>
          <h1>{t("AI assistant")}</h1>
          <p>
            {t(
              "Ask questions about live platform finances, requests and agents.",
            )}
          </p>
        </div>
      </div>
      {settings && <form className="ai-provider-card" onSubmit={saveProvider}>
        <header><Bot/><div><h2>Customer AI provider</h2><p>Choose OpenAI or Gemini. API keys are encrypted before storage and are never returned to the browser.</p></div><label><input name="enabled" type="checkbox" checked={Boolean(settings.enabled)} onChange={(event) => setSettings({...settings, enabled: event.target.checked})}/> Enabled</label></header>
        <label>Provider<select name="provider" value={settings.provider} onChange={(event) => setSettings({...settings, provider: event.target.value})}><option value="openai">OpenAI / ChatGPT</option><option value="gemini">Google Gemini</option></select></label>
        <label>Model<input name="model" value={settings.model} onChange={(event) => setSettings({...settings, model: event.target.value})} placeholder="gpt-4.1-mini or gemini-flash-latest"/></label>
        <label>API key<input name="apiKey" type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={settings.hasApiKey ? "Key saved — leave blank to keep it" : "Paste provider API key"} autoComplete="new-password"/></label>
        <label>Voice provider<select value={settings.ttsProvider||"default"} onChange={(event)=>setSettings({...settings,ttsProvider:event.target.value})}><option value="default">Current provider voice</option><option value="elevenlabs">ElevenLabs</option></select></label>
        {settings.ttsProvider==="elevenlabs"&&<><label>ElevenLabs API key<input type="password" value={elevenLabsApiKey} onChange={(event)=>setElevenLabsApiKey(event.target.value)} placeholder={settings.hasElevenLabsApiKey?"Key saved — leave blank to keep it":"Paste ElevenLabs API key"} autoComplete="new-password"/></label><label>ElevenLabs Voice ID<input value={settings.elevenLabsVoiceId||""} onChange={(event)=>setSettings({...settings,elevenLabsVoiceId:event.target.value})} placeholder="Paste the Voice ID from ElevenLabs"/></label><label>ElevenLabs model<select value={settings.elevenLabsModel||"eleven_multilingual_v2"} onChange={(event)=>setSettings({...settings,elevenLabsModel:event.target.value})}><option value="eleven_multilingual_v2">Multilingual v2 — stable quality</option><option value="eleven_flash_v2_5">Flash v2.5 — fast replies</option></select></label></>}
        <button className="sa-primary">Save AI integration</button>
        {settingsMessage && <p className="ai-provider-message">{settingsMessage}</p>}
      </form>}
      <section className="assistant-card">
        <div className="assistant-messages">
          {!items.length && (
            <div className="assistant-empty">
              <Bot />
              <strong>{t("How can I help?")}</strong>
              <p>
                {t(
                  "Ask about cash, gateway income, requests or agent workload.",
                )}
              </p>
            </div>
          )}
          {items.map((m) => (
            <div className={m.role} key={m.id}>
              {m.content}
            </div>
          ))}
        </div>
        <form onSubmit={submit}>
          <input
            name="message"
            placeholder={t("Ask about your platform…")}
            autoComplete="off"
          />
          <button disabled={busy}>
            <Send />
          </button>
        </form>
      </section>
    </>
  );
}
