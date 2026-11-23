import { useEffect, useState } from "react";
import {
  Building2,
  CircleDollarSign,
  Landmark,
  RefreshCw,
  WalletCards,
} from "lucide-react";
import { api } from "../../api";
const money = (value: number) =>
  `AED ${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function AccountantApp() {
  const [data, setData] = useState<any>(),
    [error, setError] = useState("");
  const load = () =>
    api<any>("/api/accounting/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);
  async function configure(company: any) {
    const rate = window.prompt(
      `Commission percentage for ${company.name}`,
      String(company.commissionRate),
    );
    if (rate === null) return;
    const frequency = window.prompt(
      "Settlement frequency: daily, weekly, monthly, or manual",
      company.settlementFrequency || "monthly",
    );
    if (!frequency) return;
    await api("/api/accounting/settings", {
      method: "PUT",
      body: JSON.stringify({
        organizationId: company.id,
        commissionRate: Number(rate),
        commissionBasis: "all_collections",
        settlementFrequency: frequency,
        nextSettlementAt: null,
      }),
    });
    load();
  }
  async function settle(company: any) {
    const now = new Date(),
      from = company.lastSettledTo
        ? new Date(company.lastSettledTo)
        : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    await api("/api/accounting/settlements", {
      method: "POST",
      body: JSON.stringify({
        organizationId: company.id,
        periodFrom: from.toISOString(),
        periodTo: now.toISOString(),
        note: "Accountant settlement run",
      }),
    });
    load();
  }
  if (!data)
    return (
      <div className="sa-state">
        <RefreshCw className="spin" />
        {error || "Loading accounting dashboard…"}
      </div>
    );
  return (
    <section className="accountant-dashboard">
      <header>
        <div>
          <p>Phynxa accounting</p>
          <h1>Accounting dashboard</h1>
          <span>Used wallet funds, refundable balances, commission and settlements.</span>
        </div>
        <button onClick={load}>
          <RefreshCw /> Refresh
        </button>
      </header>
      <div className="accountant-metrics">
        {[
          [WalletCards, "Cash-funded usage today", data.today.cash],
          [Landmark, "Gateway-funded usage today", data.today.gateway],
          [WalletCards, "Unused customer wallets", data.today.unusedWallet],
          [CircleDollarSign, "Phynxa commission", data.today.commission],
          [Building2, "Net settlement", data.today.settlement],
        ].map(([Icon, label, value]: any) => (
          <article key={label}>
            <i>
              <Icon />
            </i>
            <span>
              <small>{label}</small>
              <strong className={Number(value) < 0 ? "negative" : ""}>
                {money(value)}
              </strong>
            </span>
          </article>
        ))}
      </div>
      <article className="accountant-panel">
        <header>
          <div>
            <h2>Company settlement position</h2>
            <p>
              Only completed service-step deductions are settled. Unused wallet funds remain refundable customer money.
            </p>
          </div>
        </header>
        <div className="accountant-table">
          <div>
            <span>Company</span>
            <span>Used cash</span>
            <span>Used gateway</span>
            <span>Total used</span>
            <span>Unused wallet</span>
            <span>Commission</span>
            <span>Settlement / owed</span>
            <span>Schedule</span>
          </div>
          {data.companies.map((company: any) => (
            <article key={company.id}>
              <strong>{company.name}</strong>
              <span>{money(company.cash)}</span>
              <span>{money(company.gateway)}</span>
              <span>{money(company.total)}</span>
              <span>{money(company.unusedTotal)}</span>
              <span>
                {company.commissionRate}% · {money(company.commission)}
              </span>
              <b className={company.settlement < 0 ? "negative" : ""}>
                {money(company.settlement)}
              </b>
              <span>
                {company.settlementFrequency}
                {data.global && (
                  <small>
                    <button onClick={() => configure(company)}>
                      Configure
                    </button>
                    <button onClick={() => settle(company)}>Settle now</button>
                  </small>
                )}
              </span>
            </article>
          ))}
        </div>
      </article>
      <article className="accountant-panel">
        <header>
          <div>
            <h2>Settlement history</h2>
            <p>
              Positive amounts are payable to the company; negative amounts are
              owed to Phynxa.
            </p>
          </div>
        </header>
        <div className="accountant-history">
          {data.history.map((item: any) => (
            <article key={item.id}>
              <span>
                <strong>{item.organization}</strong>
                <small>
                  {new Date(item.periodFrom).toLocaleDateString()} –{" "}
                  {new Date(item.periodTo).toLocaleDateString()}
                </small>
              </span>
              <span>
                Gateway<strong>{money(item.gateway)}</strong>
              </span>
              <span>
                Commission<strong>{money(item.commission)}</strong>
              </span>
              <b className={Number(item.settlement) < 0 ? "negative" : ""}>
                {money(item.settlement)}
              </b>
              <em className={item.status}>
                {item.status.replaceAll("_", " ")}
              </em>
            </article>
          ))}
          {!data.history.length && (
            <div className="sa-state">No settlements created yet.</div>
          )}
        </div>
      </article>
    </section>
  );
}
