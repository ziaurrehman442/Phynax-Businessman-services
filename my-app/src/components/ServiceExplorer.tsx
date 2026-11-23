import { ArrowLeft, BookMarked, PackageSearch } from "lucide-react";

type Props = {
  services: any[];
  selected: any | null;
  onSelect: (service: any | null) => void;
  onAction: (service: any, subService?: any) => void;
  actionLabel?: string;
  title?: string;
  description?: string;
};

function ServiceImage({ item }: { item: any }) {
  return item.imageData ? <img src={item.imageData} alt="" /> : <PackageSearch />;
}

export function ServiceExplorer({
  services,
  selected,
  onSelect,
  onAction,
  actionLabel = "Request a service",
  title = "Our Business Services",
  description = "Services available from your Phynxa company",
}: Props) {
  const items = selected ? selected.subServices || [] : services;
  return (
    <section className="service-explorer">
      <header className="service-explorer-title">
        {selected && (
          <button className="service-back" onClick={() => onSelect(null)}>
            <ArrowLeft /> Back to services
          </button>
        )}
        <BookMarked />
        <h1>{selected?.name || title}</h1>
        <p>{selected?.description || description}</p>
      </header>
      <div className="service-explorer-grid">
        {items.map((item: any) => (
          <article key={item.serviceId || item.id}>
            <button
              className="service-explorer-image"
              onClick={() => !selected && onSelect(item)}
              aria-label={!selected ? `View ${item.name}` : item.name}
            >
              <ServiceImage item={item} />
            </button>
            <div className="service-explorer-copy">
              <h2>{item.name}</h2>
              <p>{item.description || "Professional support from your service team"}</p>
            </div>
            <button
              className="service-explorer-action"
              onClick={() => (selected ? onAction(selected, item) : onSelect(item))}
            >
              {selected ? actionLabel : "View services"}
            </button>
          </article>
        ))}
        {!items.length && <div className="service-explorer-empty">No services are available yet.</div>}
      </div>
    </section>
  );
}
