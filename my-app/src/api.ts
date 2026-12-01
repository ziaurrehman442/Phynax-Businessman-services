const base = import.meta.env.VITE_API_URL || "http://localhost:4000";
export const messageImageUrl = (src: string) => src.startsWith("/api/message-images/") ? base.replace(/\/$/, "") + src : src;
export const previewApiUrl=(token:string)=>base+"/api/web-services/builder/previews/"+encodeURIComponent(token);
export type AuthResponse = {
  accessToken: string;
  user: {
    id: number;
    fullName: string;
    email: string | null;
    role: "user" | "agent" | "admin" | "accountant" | "super_admin";
  };
};
let accessToken: string | null = null;
let refreshPromise: Promise<AuthResponse | null> | null = null;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};
export const getAccessToken = () => accessToken;
export const realtimeUrl = () => `${base.replace(/^http/, "ws")}/api/realtime`;
async function refreshAccessToken() {
  if (!refreshPromise)
    refreshPromise = fetch(`${base}/api/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (response) => {
        if (!response.ok) return null;
        const auth = await response.json() as AuthResponse;
        setAccessToken(auth.accessToken);
        return auth;
      })
      .finally(() => { refreshPromise = null; });
  return refreshPromise;
}
export async function api<T>(path: string, options: RequestInit = {}) {
  const url = path.startsWith("/api/") ? path : `/api/auth${path}`;
  const hasBody = options.body !== undefined && options.body !== null;
  let res = await fetch(`${base}${url}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(hasBody ? { "content-type": "application/json" } : {}),
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  });
  if (res.status === 401 && url !== "/api/auth/refresh") {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      res = await fetch(`${base}${url}`, {
        ...options,
        credentials: "include",
        headers: {
          ...(hasBody ? { "content-type": "application/json" } : {}),
          authorization: `Bearer ${refreshed.accessToken}`,
          ...options.headers,
        },
      });
    }
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || "Something went wrong.");
  }
  return (res.status === 204 ? undefined : res.json()) as Promise<T>;
}
