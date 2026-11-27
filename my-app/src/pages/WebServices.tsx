import { useEffect, useState, type FormEvent } from "react";
import { DomainFinder } from "./DomainFinder";
import { api, type AuthResponse } from "../api";
import "./web-services.css";
import "./domain-dashboard.css";

const root = "/api/web-services";
export type Offer = {
  id: number;
  kind: "domain" | "hosting";
  sku: string;
  price: number;
  label: string;
};
export type Result = Offer & { domain: string; available: boolean; premium?:boolean };
export type Order = {
  uuid: string;
  domain: string;
  label: string;
  kind: string;
  status: string;
  price: number;
  agent?: string;
  earned?: number;
  createdAt?: string;
  orderId?: string;
  name?: string;
  email?: string;
  nameservers?: string[];
  sku?: string;
};
type Configuration = {
  id: string;
  name: string;
  category: string;
  provider: string;
  provider_id: string;
  category_id: string;
};
type AdminOffer = Offer & {
  enabled: number;
  configuration_id: string;
  provider_id: string;
  category_id: string;
  commission_pct: number;
};
const money = (amount: number) =>
  new Intl.NumberFormat("en-AE", { style: "currency", currency: "AED" }).format(
    amount,
  );
const write = (body: unknown, method = "POST") => ({
  method,
  body: JSON.stringify(body),
});
const statuses: Record<string, string> = {
  paid: "Paid · awaiting provisioning",
  review: "Paid · provider review",
  active: "Active",
  refunded: "Returned to wallet",
};

export function Commissions({ compact = false }: { compact?: boolean }) {
  const [data, setData] = useState<{
    balance: number;
    code: number;
    items: {
      uuid: string;
      domain: string;
      label: string;
      amount: number;
      earnedAt: string;
    }[];
  }>();
  const [error, setError] = useState("");
  useEffect(() => {
    api<NonNullable<typeof data>>(root + "/commissions")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <section className="web-card">
      <h2>Referral commissions</h2>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <strong>{money(data.balance)}</strong>
          <p>
            Agent referral code <b>{data.code}</b>
          </p>
          {!compact &&
            (data.items.length ? (
              data.items.map((i) => (
                <div className="web-line" key={i.uuid}>
                  <span>
                    {i.domain} · {i.label}
                    <small>{new Date(i.earnedAt).toLocaleDateString()}</small>
                  </span>
                  <b>{money(i.amount)}</b>
                </div>
              ))
            ) : (
              <p>No commissions earned yet.</p>
            ))}
        </>
      )}
    </section>
  );
}

export function WebServices({
  user,
  navigate,
  dashboard=false,
  onOrders,
}: {
  user: AuthResponse["user"];
  dashboard?:boolean;
  onOrders?:(orders:Order[])=>void;
  navigate: (page: string) => void;
}) {
  const [offers, setOffers] = useState<Offer[]>([]),
    [orders, setOrders] = useState<Order[]>([]);
  const [domain, setDomain] = useState(""),
    [selected, setSelected] = useState<Result>(),
    [host, setHost] = useState(0);
  const [existing, setExisting] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const refresh = () => api<Order[]>(root + "/orders").then(items=>{setOrders(items);onOrders?.(items);});
  useEffect(() => {
    Promise.all([
      api<Offer[]>(root + "/offers").then(setOffers),
      refresh(),
    ]).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!orders.some((i) => i.status === "paid" || i.status === "review"))
      return;
    const timer = setInterval(
      () => refresh().catch((e) => setError(e.message)),
      15000,
    );
    return () => clearInterval(timer);
  }, [orders]);
  const hosting = offers.find((o) => o.id === host);
  const total = (selected?.price || 0) + (hosting?.price || 0);
  async function pay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const contact = Object.fromEntries(
        [
          "name",
          "email",
          "phone",
          "address1",
          "city",
          "state",
          "postcode",
          "country_code",
        ].map((k) => [k, f.get(k)]),
      );
      await api(
        root + "/orders",
        write({
          id: key,
          domain: domain.trim(),
          domainOffer: selected?.id || null,
          hostingOffer: host || null,
          total,
          referral: f.get("referral") ? Number(f.get("referral")) : null,
          contact: selected ? {...contact,nameservers:String(f.get("nameservers")).trim().split(/[\s,]+/)} : contact,
        }),
      );
      setNotice("Payment received. Track each service below.");
      setSelected(undefined);
      setExisting(false);
      setHost(0);

      setKey(crypto.randomUUID());
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="web-services">
      <DomainFinder userId={user.id} offers={offers} onReset={()=>{setSelected(undefined);setExisting(false);}} onSelect={(r,h)=>{setSelected(r);setDomain(r.domain);setHost(h);setExisting(false);setNotice("");}}/>
      {!dashboard && offers.some((o) => o.kind === "hosting") && (
          <button
            className="web-link"
            onClick={() => {
              setSelected(undefined);
              setDomain("");
              setExisting(true);
              setNotice("");
            }}
          >
            Get hosting for a domain I own
          </button>
        )}
      {(selected || existing) && (
        <form className="web-card" onSubmit={pay}>
          <h2>{selected ? selected.domain : "Hosting for your domain"}</h2>
          {existing && (
            <label>
              Domain you own
              <input
                required
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="example.com"
              />
            </label>
          )}
          <label>
            Hosting package
            <select
              required={existing}
              value={host || ""}
              onChange={(e) => setHost(Number(e.target.value))}
            >
              <option value="">
                {existing ? "Choose hosting" : "Domain only"}
              </option>
              {offers
                .filter((o) => o.kind === "hosting")
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label} · {money(o.price)} / first year
                  </option>
                ))}
            </select>
          </label>
          {selected && <label>DNS nameservers<input name="nameservers" required defaultValue="ns1.dnsowl.com, ns2.dnsowl.com, ns3.dnsowl.com"/><small>Use the NameSilo defaults or enter your hosting provider’s nameservers.</small></label>}
          <h3>{existing ? "Account contact" : "Registrant details"}</h3>
          <div className="web-fields">
            {(
              [
                ["name", "Full name", user.fullName],
                ["email", "Email", user.email || ""],
                ["phone", "International phone", ""],
                ["address1", "Street address", ""],
                ["city", "City", ""],
                ["state", "State or region", ""],
                ["postcode", "Postal code", ""],
                ["country_code", "Country code (2 letters)", ""],
                ["referral", "Agent referral code (optional)", ""],
              ] as const
            ).map(([k, label, value]) => (
              <label key={k}>
                {label}
                <input
                  name={k}
                  defaultValue={value}
                  required={k !== "referral" && k !== "state"}
                  type={
                    k === "email"
                      ? "email"
                      : k === "referral"
                        ? "number"
                        : "text"
                  }
                  min={k === "referral" ? 1 : undefined}
                  pattern={
                    k === "phone"
                      ? "\\+[1-9][0-9]{6,14}"
                      : k === "country_code"
                        ? "[A-Za-z]{2}"
                        : undefined
                  }
                  placeholder={k === "phone" ? "+971501234567" : undefined}
                />
              </label>
            ))}
          </div>
          <div className="web-line">
            <strong>First-year total {money(total)}</strong>
            <button disabled={busy || !total}>
              Pay {money(total)} from wallet
            </button>
          </div>
          <button
            type="button"
            className="web-link"
            onClick={() => navigate("Wallet")}
          >
            View wallet or add funds
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!dashboard && <section className="web-card">
        <h2>My domains &amp; hosting</h2>
        {orders.length === 0 ? (
          <p>Your purchased services will appear here.</p>
        ) : (
          orders.map((o) => (
            <div className="web-line" key={o.uuid}>
              <span>
                <b>{o.domain}</b>
                <small>
                  {o.label} · {o.kind} · {money(o.price)}
                </small>
                {o.agent && (
                  <small>
                    Referred by {o.agent}
                    {o.earned != null ? " · Commission " + money(o.earned) : ""}
                  </small>
                )}
                <details><summary>Service details</summary>
                  <small>Order {o.orderId}</small>
                  {o.createdAt && <small>Purchased {new Date(o.createdAt).toLocaleDateString()} · First year</small>}
                  <small>{o.kind==="domain"?"Registrant":"Hosting contact"} · {o.name} · {o.email}</small>
                  {o.kind==="hosting" && <small>Package · {o.sku}</small>}
                  {o.kind==="domain" && o.nameservers && <small>DNS · {o.nameservers.join(", ")}</small>}
                </details>
              </span>
              <strong>{statuses[o.status]}</strong>
            </div>
          ))
        )}
      </section>}
    </div>
  );
}

export function ProviderManagement() {
  const [configs, setConfigs] = useState<Configuration[]>([]),
    [offers, setOffers] = useState<AdminOffer[]>([]),
    [orders, setOrders] = useState<Order[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const refresh = () =>
    Promise.all([
      api<AdminOffer[]>(root + "/admin/offers").then(setOffers),
      api<Order[]>(root + "/admin/orders").then(setOrders),
    ]);
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
    api<Configuration[]>(root + "/admin/configurations")
      .then(setConfigs)
      .catch((e) => setError(e.message));
  }, []);
  async function change(path: string, body: unknown, method = "POST") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(root + path, write(body, method));
      await refresh();
      setNotice("Changes saved.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const c = configs.find((v) => v.id === f.get("config"));
    if (!c) return;
    void change("/admin/offers", {
      kind: f.get("kind"),
      label: f.get("label"),
      sku: f.get("sku"),
      category_id: c.category_id,
      provider_id: c.provider_id,
      configuration_id: c.id,
      price: Number(f.get("price")),
      commission_pct: Number(f.get("commission")),
      enabled: f.get("enabled") === "on",
    });
  }
  return (
    <div className="web-services">
      <section className="web-card">
        <h2>Upmind providers</h2>
        {configs.map((c) => (
          <div className="web-line" key={c.id}>
            <span>
              <b>{c.name}</b>
              <small>
                {c.category} · {c.provider}
              </small>
            </span>
            {offers.some((o) => o.configuration_id === c.id) && (
              <button
                disabled={busy}
                onClick={() =>
                  change(
                    "/admin/configurations/" + encodeURIComponent(c.id),
                    {
                      enabled: !offers.some(
                        (o) => o.configuration_id === c.id && o.enabled,
                      ),
                    },
                    "PATCH",
                  )
                }
              >
                {offers.some((o) => o.configuration_id === c.id && o.enabled)
                  ? "Disable provider"
                  : "Enable provider"}
              </button>
            )}
          </div>
        ))}
        <h3>Add or update an offer</h3>
        <form onSubmit={save}>
          <div className="web-fields">
            <label>
              Upmind configuration
              <select required name="config">
                <option value="">Select a provider</option>
                {configs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Service
              <select name="kind">
                <option value="domain">Domain registration</option>
                <option value="hosting">Web hosting</option>
              </select>
            </label>
            <label>
              Customer-facing name
              <input required name="label" placeholder="NameSilo .com" />
            </label>
            <label>
              Extension or hosting package identifier
              <input required name="sku" placeholder="com" />
            </label>
            <label>
              First-year price (AED)
              <input required type="number" step=".01" min=".01" name="price" />
            </label>
            <label>
              Agent commission (%)
              <input
                required
                type="number"
                step=".01"
                min="0"
                max="100"
                defaultValue="0"
                name="commission"
              />
            </label>
          </div>
          <label>
            <input type="checkbox" name="enabled" /> Enable sales
          </label>
          <button disabled={busy || !configs.length}>Save offer</button>
        </form>
      </section>
      <section className="web-card">
        <h2>Service offers</h2>
        {offers.map((o) => (
          <div className="web-line" key={o.id}>
            <span>
              {o.label}
              <small>
                {o.sku} · {money(o.price)} · {o.commission_pct}% commission
              </small>
            </span>
            <button
              disabled={busy}
              onClick={() =>
                change("/admin/offers", { ...o, enabled: !o.enabled })
              }
            >
              {o.enabled ? "Disable" : "Enable"}
            </button>
          </div>
        ))}
      </section>
      <section className="web-card">
        <h2>Provisioning queue</h2>
        {!orders.length && <p>No orders awaiting provisioning.</p>}
        {orders.map((o) => (
          <div className="web-line" key={o.uuid}>
            <span>
              {o.domain} · {o.label}
              <small>
                {statuses[o.status]} · Upmind request {o.uuid}
              </small>
            </span>
            {o.status === "review" && (
              <div>
                {(["active", "refunded"] as const).map((s) => (
                  <button
                    key={s}
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          s === "active"
                            ? "Have you verified activation in Upmind?"
                            : "Have you verified the provider did not deliver this service? Return its payment to the customer wallet?",
                        )
                      )
                        void change("/admin/orders/" + o.uuid + "/resolve", {
                          status: s,
                        });
                    }}
                  >
                    {s === "active" ? "Confirm activation" : "Refund item"}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
