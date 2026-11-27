import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, X } from "lucide-react";
import { api } from "../../api";
import { Commissions } from "../../pages/WebServices";
import { useI18n, type Language } from "../../i18n/I18nContext";
export type Profile = {
  id: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  whatsappPhone?: string | null;
  role: string;
  organizationId: number | null;
  organizationName: string | null;
  avatarData: string | null;
  locale: Language;
  notificationPreferences?: {whatsapp:boolean;expiry:boolean;ai:boolean;services:boolean;agents:boolean};
};
export function ProfileSettings({
  profile,
  onClose,
  onSaved,
}: {
  profile: Profile;
  onClose: () => void;
  onSaved: (p: Profile) => void;
}) {
  const { t, setLanguage } = useI18n();
  const [avatar, setAvatar] = useState(profile.avatarData),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  function file(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
      f.size > 1024 * 1024
    ) {
      setError(t("Choose a PNG, JPEG, or WebP under 1 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const max = 512;
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) return setError(t("Unable to process this image."));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        setAvatar(canvas.toDataURL("image/webp", 0.84));
      };
      image.onerror = () => setError(t("Unable to process this image."));
      image.src = String(reader.result);
    };
    reader.onerror = () => setError(t("Unable to process this image."));
    reader.readAsDataURL(f);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const d = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const saved = await api<Profile>("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          fullName: d.fullName,
          phone: d.phone || null,
          locale: d.locale,
          avatarData: avatar,
        }),
      });
      setLanguage(saved.locale);
      onSaved(saved);
    } catch (x) {
      setError((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const initials = profile.fullName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="sa-modal-backdrop">
      <section className="sa-modal profile-modal">
        <header>
          <div>
            <h2>{t("Profile settings")}</h2>
            <p>{t("Update your personal information and photo.")}</p>
          </div>
          <button onClick={onClose}>
            <X />
          </button>
        </header>
        <form className="sa-form" onSubmit={submit}>
          {profile.role==="agent" && <Commissions compact/>}
          <div className="profile-photo-row">
            <button
              className="profile-photo"
              type="button"
              onClick={() => fileRef.current?.click()}
            >
              {avatar ? (
                <img src={avatar} alt={`${profile.fullName} profile`} />
              ) : (
                <span>{initials}</span>
              )}
              <i>
                <Camera />
              </i>
            </button>
            <div>
              <strong>{profile.fullName}</strong>
              <small>{profile.email}</small>
              <button type="button" onClick={() => fileRef.current?.click()}>
                {t("Change photo")}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={file}
              />
            </div>
          </div>
          <label>
            {t("Name")}
            <input name="fullName" defaultValue={profile.fullName} required />
          </label>
          <label>
            {t("Email")}
            <input value={profile.email || ""} disabled />
          </label>
          <label>
            {t("Phone")}
            <input
              name="phone"
              defaultValue={profile.phone || ""}
              placeholder="+971501234567"
            />
          </label>
          <label>
            {t("Language")}
            <select name="locale" defaultValue={profile.locale}>
              <option value="en">English</option>
              <option value="ar">العربية</option>
              <option value="fr">Français</option>
              <option value="ur">اردو</option>
            </select>
          </label>
          {error && <p className="form-error">{error}</p>}
          <footer>
            <button type="button" onClick={onClose}>
              {t("Cancel")}
            </button>
            <button className="sa-primary" disabled={busy}>
              {t("Save changes")}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
