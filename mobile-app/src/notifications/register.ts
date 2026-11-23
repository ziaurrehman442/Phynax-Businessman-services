import * as Device from 'expo-device';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { request } from '../api/client';

Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false})});
export async function registerForPushNotifications(){
  if(!Device.isDevice)return null;
  if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('updates',{name:'Service updates',importance:Notifications.AndroidImportance.HIGH});
  let permission=(await Notifications.getPermissionsAsync()).status;if(permission!=='granted')permission=(await Notifications.requestPermissionsAsync()).status;if(permission!=='granted')return null;
  const projectId=Constants.expoConfig?.extra?.eas?.projectId??Constants.easConfig?.projectId??process.env.EXPO_PUBLIC_EAS_PROJECT_ID;if(!projectId)return null;
  const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
  await request('/api/devices',{method:'POST',body:JSON.stringify({token,platform:Platform.OS})});return token;
}
