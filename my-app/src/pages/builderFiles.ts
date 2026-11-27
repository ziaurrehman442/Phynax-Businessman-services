import DOMPurify from "dompurify";
import { strToU8, zipSync } from "fflate";
import bootstrap from "bootstrap/dist/css/bootstrap.min.css?raw";

import layoutCss from "./generated-site.css?raw";

export const pageKeys = [
  "Home",
  "About Us",
  "Services",
  "Gallery",
  "Contact Us",
  "Blog / News",
];
export type Setup = {
  templateId?: number;
  designKey?: string;
  layout?: "studio" | "journal" | "showcase";
  brand: string;
  brief: string;
  type: string;
  goal: string;
  audience: string;
  language: string;
  color: string;
  style: string;
  pages: string[];
  typescript: boolean;
  bootstrap: boolean;
};
export type SiteSection = { title: string; html: string; images: string[] };
export type SitePage = { key: string; sections: SiteSection[] };
export type Site = {
  options: Setup;
  pages: SitePage[];
  css: string;
  motion: string;
  animation?: {
    target: "sections" | "images" | "headings";
    duration: number;
    distance: number;
    easing: string;
  };
};
export type Job = {
  id: string;
  status: "reserved" | "completed" | "released";
  operation: string;
  tokens: number;
  reservedFils: number;
  chargedFils: number;
  createdAt: string;
};
export type BuilderState = {
  previewToken: string|null;
  revision: number;
  project: Site | null;
  balance: number;
  images: Record<string, string>;
  jobs: Job[];
};
export type PreviewSite=Omit<Site,"options">&{options:Pick<Setup,"brand"|"language"|"color"|"bootstrap"|"layout"|"designKey">};
export const esc = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const stem = (key: string) =>
  key === "Home"
    ? "index"
    : key
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/-$/, "");
const stock = ["studio", "wellness", "store", "property"];
export const imageUrl = (id: string, images: Record<string, string>) =>
  images[id] || (stock.includes(id) ? "/builder-" + id + ".jpg" : "");
const imageFile = (id: string, images: Record<string, string>) =>
  "assets/images/" +
  id +
  "." +
  (images[id]?.startsWith("data:image/png")
    ? "png"
    : images[id]?.startsWith("data:image/webp")
      ? "webp"
      : "jpg");
const arabic: Record<string, string> = {
  Home: "الرئيسية",
  "About Us": "من نحن",
  Services: "الخدمات",
  Gallery: "المعرض",
  "Contact Us": "اتصل بنا",
  "Blog / News": "الأخبار",
};
function fragment(html: string, site: PreviewSite, single: boolean) {
  const node = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: [
      "div",
      "span",
      "p",
      "b",
      "strong",
      "em",
      "small",
      "h1",
      "h2",
      "h3",
      "h4",
      "ul",
      "ol",
      "li",
      "a",
      "br",
      "blockquote",
      "article",
      "aside",
      "hr",
      "dl",
      "dt",
      "dd",
    ],
    ALLOWED_ATTR: ["class", "href", "id"],
    ALLOW_DATA_ATTR: false,
  });
  for (const a of node.querySelectorAll("a")) {
    const href = a.getAttribute("href") || "";
    const dest = site.pages.find((p) => stem(p.key) + ".html" === href || ["#"+stem(p.key), "#"+stem(p.key).split("-")[0]].includes(href) || (p.key==="Home" && href==="#home"));
    if (dest) a.setAttribute("href", single ? "#page-" + stem(dest.key) : stem(dest.key)+".html");
    else if (!dest && !/^(#[-\w]+|mailto:[^\s<>]+|tel:[+\d ()-]+)$/.test(href))
      a.removeAttribute("href");
  }
  const container = document.createElement("div");
  const heading = node.querySelector("h1");
  const title = heading?.textContent?.trim();
  heading?.remove();
  container.append(node);
  return {title, html:container.innerHTML, hasAction:!!container.querySelector("a[href]")};
}
function styles(s: PreviewSite) {
  const brand = /^#[\da-f]{6}$/i.test(s.options.color) ? s.options.color : "#009f92";
  const rgb = [1,3,5].map(i=>parseInt(brand.slice(i,i+2),16));
  const luminance = rgb.map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+.055)/1.055)**2.4);
  const light = luminance[0]*.2126+luminance[1]*.7152+luminance[2]*.0722>.179;
  return `@layer project{${s.css}}\n:root{--brand:${brand};--accent:var(--brand);--bs-primary:var(--brand);--bs-primary-rgb:${rgb.join(",")};--on-brand:${light?"#000":"#fff"};--brand-ink:${light?"color-mix(in srgb,var(--brand) 46%,black)":brand}}\n${layoutCss}`;
}
function animation(s: PreviewSite, ts: boolean) {
  const settings = s.animation || {
    target: "sections" as const,
    duration: 550,
    distance: 16,
    easing: "ease-out",
  };
  const selector = {
    sections: ".site-section",
    images: ".section-images img",
    headings: ".section-copy h1,.section-copy h2",
  }[settings.target];
  const from =
    s.motion === "zoom"
      ? "scale(.95)"
      : s.motion === "slide"
        ? "translateX(-" + settings.distance + "px)"
        : "translateY(" + settings.distance + "px)";
  return s.motion === "none"
    ? "// Animations are disabled for this project."
    : `if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
  const reveal = (element${ts ? ": Element" : ""}) => element.animate(
    [{opacity: 0, transform: "${from}"}, {opacity: 1, transform: "none"}],
    {duration: ${settings.duration}, easing: "${settings.easing}"}
  );
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) { reveal(entry.target); observer.unobserve(entry.target); }
    }
  });
  document.querySelectorAll("${selector}").forEach(section => observer.observe(section));
}`;
}
const menuScript = `(() => {
  const button = document.querySelector('.site-menu-toggle');
  const nav = document.getElementById('site-navigation');
  if (!(button instanceof HTMLButtonElement) || !nav) return;
  const mobile = matchMedia('(max-width: 700px)');
  const close = () => button.setAttribute('aria-expanded', 'false');
  button.hidden = false;
  button.addEventListener('click', () => {
    button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !button.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
      close();
      button.focus();
    }
  });
  nav.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && !nav.contains(event.relatedTarget) && event.relatedTarget !== button) close();
  });
  mobile.addEventListener('change', close);
})();`;
function render(
  s: PreviewSite,
  pages: SitePage[],
  images: Record<string, string>,
  single: boolean,
  start: string,
  online = false,
  sample = false,
) {
  const ar = s.options.language === "Arabic";
  const link = (k: string) => (single ? "#page-" + stem(k) : stem(k) + ".html");
  const nav = s.pages
    .map(
      (p) =>
        `<a href="${link(p.key)}">${esc(ar ? arabic[p.key] || p.key : p.key)}</a>`,
    )
    .join("\n");
  const brand = sample ? `<img src="${location.origin}/phynxa-logo.svg" alt="Phynxa">` : esc(s.options.brand);
  const sections = pages.map(p => {
    const blocks = p.sections.map((sec,i)=>{
      const content = fragment(sec.html,s,single);
      const tag = i ? "h2" : "h1";
      const next = s.pages.find(page=>page.key==="Services") || s.pages.find(page=>page.key!==p.key);
      const action = !i && p.key==="Home" && next && !content.hasAction
        ? `<a class="site-cta" href="${link(next.key)}">${esc(ar?arabic[next.key]:next.key)}</a>` : "";
      const photos = sec.images.map((id,j)=>{
        const src = online ? images[id] || new URL(imageUrl(id,images),location.origin).href : single ? images[id] : imageFile(id,images);
        return `<img src="${esc(src)}" decoding="async" ${i || j ? 'loading="lazy"' : 'fetchpriority="high"'} alt="${esc(sec.title)}">`;
      }).join("");
      return `<section class="site-section${i?"":" site-hero"}"><div class="section-copy"><${tag}>${esc(content.title || sec.title)}</${tag}>${content.html}${action}</div>${photos?`<div class="section-images">${photos}</div>`:""}</section>`;
    }).join("");
    return `<div class="site-page" data-page="${stem(p.key)}" id="page-${stem(p.key)}">${blocks}</div>`;
  }).join("\n");
  const singleNav = single
    ? `const firstPage = document.getElementById('page-${stem(start)}');
function showPage(page) {
  if (!page) return;
  document.querySelectorAll('.site-page').forEach(el => { el.hidden = el !== page; });
}
${online ? `showPage(firstPage);
document.addEventListener('click', event => {
  const href = event.target.closest('a[href]')?.getAttribute('href');
  if (!href?.startsWith('#')) return;
  // A srcdoc fragment can resolve against the host app URL. Keep local navigation inside the frame.
  event.preventDefault();
  const target = document.getElementById(href.slice(1));
  const page = target?.closest('.site-page');
  if (!page) return;
  showPage(page);
  if (target === page) window.scrollTo(0, 0);
  else target.scrollIntoView();
  document.dispatchEvent(new CustomEvent('preview-page', { detail: page.dataset.page }));
});` : `function followHash() {
  const target = document.getElementById(location.hash.slice(1));
  showPage(target?.closest('.site-page') || firstPage);
}
followHash();
window.addEventListener('hashchange', followHash);`}`
    : "";
  return `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: ${online?location.origin:""}; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; form-action 'none'; base-uri 'none'"><title>${esc(s.options.brand)}</title>${single ? `<style>${s.options.bootstrap ? bootstrap : ""}\n${styles(s)}\n[hidden]{display:none!important}</style>` : `${s.options.bootstrap ? '<link rel="stylesheet" href="assets/bootstrap.min.css">' : ""}<link rel="stylesheet" href="assets/site.css">`}</head><body data-design="${esc(s.options.designKey || "")}" data-layout="${s.options.layout || "studio"}"><header class="site-header"><strong class="site-wordmark">${brand}</strong><button type="button" hidden class="site-menu-toggle" aria-expanded="false" aria-controls="site-navigation" aria-label="${ar ? "القائمة" : "Menu"}"><span aria-hidden="true"></span></button><nav id="site-navigation" aria-label="${ar ? "التنقل الرئيسي" : "Main navigation"}">${nav}</nav></header><main>${sections}</main><footer class="site-footer">${brand}<a href="${link(s.pages[0].key)}">${esc(ar?arabic[s.pages[0].key]:s.pages[0].key)}</a></footer>${single ? `<script>${menuScript}\n${singleNav}\n${animation(s, false)}</script>` : '<script src="assets/motion.js"></script>'}</body></html>`;
}
export function projectFiles(s: Site, images: Record<string, string>) {
  const files: Record<string, string> = {};
  for (const p of s.pages)
    files[stem(p.key) + ".html"] = render(s, [p], images, false, p.key);
  files["assets/site.css"] = styles(s);
  files["assets/motion.js"] = menuScript + "\n" + animation(s, false);
  if (s.options.typescript) files["src/motion.ts"] = menuScript + "\n" + animation(s, true);
  if (s.options.bootstrap) files["assets/bootstrap.min.css"] = bootstrap;
  return files;
}
export const imageIds = (s: Site) => [
  ...new Set(s.pages.flatMap((p) => p.sections.flatMap((sec) => sec.images))),
];
export const imagePath = imageFile;
const stockCache = new Map<string, Promise<string>>();
async function embedded(id: string, images: Record<string, string>) {
  if (images[id]) return images[id];
  let task = stockCache.get(id);
  if (!task) {
    task = (async () => {
      const r = await fetch(imageUrl(id, images));
      if (!r.ok) throw Error("Could not load a website image.");
      const blob = await r.blob();
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(Error("Image could not be opened."));
        reader.readAsDataURL(blob);
      });
    })();
    stockCache.set(id, task);
    task.catch(() => stockCache.delete(id));
  }
  return task;
}
export function onlineDocument(s:PreviewSite,images:Record<string,string>,start:string,sample=false){
  return render(s,s.pages,images,true,start,true,sample);
}
export async function singleFile(
  s: Site,
  images: Record<string, string>,
  start = "Home",
) {
  const pairs = await Promise.all(
    imageIds(s).map(async (id) => [id, await embedded(id, images)]),
  );
  return render(s, s.pages, Object.fromEntries(pairs), true, start);
}
export function privatePreviewPath(token:string,brand:string,key:string){
  const name=brand.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-|-$/g,"")||"website";
  return "/preview/"+token+"/"+encodeURIComponent(name)+"/"+(key==="Home"?"home":stem(key));
}
export async function privatePageDocument(site:PreviewSite,images:Record<string,string>,token:string,key:string){
  const page=site.pages.find(p=>p.key===key)!;
  const doc=new DOMParser().parseFromString(render(site,[page],images,true,key,true),"text/html");
  for(const link of doc.querySelectorAll<HTMLAnchorElement>("a[href]")){
    const dest=site.pages.find(p=>link.getAttribute("href")==="#page-"+stem(p.key));
    if(dest){link.setAttribute("href",new URL(privatePreviewPath(token,site.options.brand,dest.key),location.origin).href);link.target="_top";link.rel="noreferrer";}
  }
  return "<!doctype html>"+doc.documentElement.outerHTML;
}
export function saveFile(name: string, body: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function projectZip(s: Site, images: Record<string, string>) {
  const files: Record<string, Uint8Array> = {};
  for (const [path, txt] of Object.entries(projectFiles(s, images)))
    files[path] = strToU8(txt);
  for (const id of imageIds(s)) {
    const data = await embedded(id, images);
    files[imageFile(id, images)] = Uint8Array.from(
      atob(data.split(",")[1]),
      (c) => c.charCodeAt(0),
    );
  }
  saveFile(
    "website.zip",
    new Uint8Array(zipSync(files, { level: 5 })).buffer,
    "application/zip",
  );
}
