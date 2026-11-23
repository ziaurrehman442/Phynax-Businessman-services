import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
const configured = process.env.EXPO_PUBLIC_API_URL as string | undefined;
const metroHost = (
  Constants.expoConfig?.hostUri ||
  Constants.expoGoConfig?.debuggerHost ||
  ""
).split(":")[0];
const base =
  configured ||
  Constants.expoConfig?.extra?.apiUrl ||
  (metroHost ? `http://${metroHost}:4000` : "http://10.0.2.2:4000");
export const realtimeUrl = base.replace(/^http/, "ws") + "/api/realtime";
export async function request<T>(path: string, options: RequestInit = {}) {
  const token = await SecureStore.getItemAsync("accessToken");
  const hasBody = options.body !== undefined && options.body !== null;
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      ...(hasBody ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || "Request failed");
  return body as T;
}
export async function saveAccessToken(token: string) {
  await SecureStore.setItemAsync("accessToken", token, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
export async function getAccessToken() {
  return SecureStore.getItemAsync("accessToken");
}
export async function clearAccessToken() {
  await SecureStore.deleteItemAsync("accessToken");
}
