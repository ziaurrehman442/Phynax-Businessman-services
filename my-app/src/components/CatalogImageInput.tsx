import { useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, Trash2 } from "lucide-react";

type Props = { value?: string | null; onChange: (value: string) => void; label?: string };

async function optimizeImage(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Choose a JPG, PNG or WebP image.");
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("The image is invalid."));
    element.src = source;
  });
  const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  const result = canvas.toDataURL("image/webp", 0.82);
  if (result.length > 1_500_000) throw new Error("The optimized image is still too large. Choose a smaller image.");
  return result;
}

export function CatalogImageInput({ value, onChange, label = "Service image" }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  async function selected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    try { onChange(await optimizeImage(file)); }
    catch (reason) { setError((reason as Error).message); }
    finally { event.target.value = ""; }
  }
  return <div className="catalog-image-input">
    <span>{label}</span>
    <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={selected} />
    <div>
      {value ? <img src={value} alt="Service preview" /> : <div className="catalog-image-placeholder"><ImagePlus /></div>}
      <button type="button" onClick={() => input.current?.click()}><ImagePlus /> {value ? "Replace image" : "Upload image"}</button>
      {value && <button type="button" className="remove-image" onClick={() => onChange("")}><Trash2 /> Remove</button>}
    </div>
    <small>JPG, PNG or WebP. Images are optimized automatically.</small>
    {error && <small className="form-error">{error}</small>}
  </div>;
}
