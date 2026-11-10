import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
const base=Constants.expoConfig?.extra?.apiUrl as string;
export async function request<T>(path:string,options:RequestInit={}){const token=await SecureStore.getItemAsync('accessToken');const response=await fetch(`${base}${path}`,{...options,headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`} :{}),...options.headers}});const body=await response.json().catch(()=>({}));if(!response.ok)throw new Error(body.message||'Request failed');return body as T;}
export async function saveAccessToken(token:string){await SecureStore.setItemAsync('accessToken',token,{keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY});}
