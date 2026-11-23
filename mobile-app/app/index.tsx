import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Bell, Bot, BriefcaseBusiness, CalendarDays, ChevronRight, CircleUserRound, FileText, Home as HomeIcon, MessageCircle, PackageSearch, Paperclip, Settings as SettingsIcon, Sparkles, UsersRound, WalletCards } from "lucide-react-native";
import * as Notifications from "expo-notifications";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import {
  clearAccessToken,
  getAccessToken,
  realtimeUrl,
  request,
  saveAccessToken,
} from "../src/api/client";
import { registerForPushNotifications } from "../src/notifications/register";

type User = { id: number; fullName: string; role: string };
type Auth = { accessToken: string; user: User };
type Conversation = {
  id: number;
  subject?: string;
  kind: string;
  lastMessage?: string;
  unread: number;
  participants: { id: number; fullName: string; online: boolean }[];
};
type Message = {
  id: number;
  senderUserId: number;
  body: string;
  createdAt: string;
};
type Notice = { id: number; type?:string; title: string; message: string; readAt?: string; createdAt?:string };
type Meeting = { id: number; title: string; startsAt: string; status: string };
type CatalogService = { id:number; name:string; description?:string; subServices:{id:number;name:string;description?:string;steps?:{totalPrice:number;currency:string}[];requestFields?:{id:number;label:string;fieldType:string;placeholder?:string;options?:string[];documentType?:string}[]}[] };
type CustomerRequest = { id:number; service:string; subService?:string; status:string; agent?:string; quotedTotal?:number; currency?:string; createdAt:string };
type CustomerDocument = { id:number; name:string; documentType?:string; status:string; expiresAt?:string; originalName?:string };
type Overview = { metrics:{totalRequests:number;activeRequests:number;completedRequests:number;documents:number;expiringDocuments:number;walletBalance:number;assignedAgents:number}; agents:{id:number;fullName:string}[]; recent:CustomerRequest[] };

WebBrowser.maybeCompleteAuthSession();

function MotionScreen({children,identity}:{children:React.ReactNode;identity:string}){
  const opacity=useState(()=>new Animated.Value(0))[0],translate=useState(()=>new Animated.Value(14))[0];
  useEffect(()=>{opacity.setValue(0);translate.setValue(14);Animated.parallel([Animated.timing(opacity,{toValue:1,duration:260,easing:Easing.out(Easing.cubic),useNativeDriver:true}),Animated.spring(translate,{toValue:0,damping:18,stiffness:170,mass:.7,useNativeDriver:true})]).start()},[identity]);
  return <Animated.View style={{flex:1,opacity,transform:[{translateY:translate}]}}>{children}</Animated.View>
}
function MobileThinkingDots(){const pulse=useState(()=>new Animated.Value(0))[0];useEffect(()=>{const loop=Animated.loop(Animated.sequence([Animated.timing(pulse,{toValue:1,duration:520,useNativeDriver:true}),Animated.timing(pulse,{toValue:0,duration:520,useNativeDriver:true})]));loop.start();return()=>loop.stop()},[]);return <View style={s.mobileThinking}><Bot size={16} color="#079b84"/>{[0,.2,.4].map((offset,index)=><Animated.View key={index} style={[s.mobileThinkingDot,{opacity:pulse.interpolate({inputRange:[0,1],outputRange:[.28+offset/2,1]}),transform:[{translateY:pulse.interpolate({inputRange:[0,1],outputRange:[0,index===1?-5:-3]})}]}]}/>)}</View>}
const mobileTabs=[{name:"Home",Icon:HomeIcon},{name:"Services",Icon:PackageSearch},{name:"Applications",Icon:BriefcaseBusiness},{name:"Documents",Icon:FileText},{name:"More",Icon:CircleUserRound}];

export default function App() {
  const [user, setUser] = useState<User | null>(null),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false);
  async function login() {
    setBusy(true);
    try {
      const r = await request<Auth>("/api/auth/login/password", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      await saveAccessToken(r.accessToken);
      setUser(r.user);
      void registerForPushNotifications();
    } catch (e) {
      Alert.alert(
        "Sign in failed",
        e instanceof Error ? e.message : "Please try again",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!user) return <AuthScreen onAuthenticated={async auth=>{await saveAccessToken(auth.accessToken);setUser(auth.user);void registerForPushNotifications()}}/>;
  if (user) {
    const logout=async()=>{await clearAccessToken();setUser(null)};
    return user.role==="user"?<Workspace user={user} onLogout={logout}/>:<RolePending user={user} onLogout={logout}/>;
  }
  return (
    <SafeAreaView style={s.login}>
      <View style={s.card}>
        <Text style={s.logo}>
          Phyn<Text style={s.accent}>xa</Text>
        </Text>
        <Text style={s.label}>Email</Text>
        <TextInput
          style={s.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
        />
        <Text style={s.label}>Password</Text>
        <TextInput
          style={s.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        <Pressable style={s.primary} onPress={login}>
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.primaryText}>Sign in</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function AuthScreen({onAuthenticated}:{onAuthenticated:(auth:Auth)=>Promise<void>}){
  const[mode,setMode]=useState<"signin"|"signup">("signin"),[method,setMethod]=useState<"password"|"otp">("password"),[showPassword,setShowPassword]=useState(false),[busy,setBusy]=useState(false),[otpSent,setOtpSent]=useState(false),[message,setMessage]=useState("");
  const[email,setEmail]=useState(""),[password,setPassword]=useState(""),[fullName,setFullName]=useState(""),[countryCode,setCountryCode]=useState("+92"),[phone,setPhone]=useState(""),[destination,setDestination]=useState(""),[code,setCode]=useState("");
  const googleWebClientId=process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
  const[googleRequest,googleResponse,promptGoogle]=Google.useIdTokenAuthRequest({webClientId:googleWebClientId,iosClientId:process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,androidClientId:process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID},{scheme:"phynxa"});
  useEffect(()=>{if(googleResponse?.type!=="success")return;const credential=googleResponse.params.id_token;if(!credential)return;setBusy(true);void request<Auth>("/api/auth/login/google",{method:"POST",body:JSON.stringify({credential})}).then(onAuthenticated).catch(e=>setMessage(e.message)).finally(()=>setBusy(false))},[googleResponse]);
  function choose(next:"signin"|"signup"){setMode(next);setMethod("password");setOtpSent(false);setMessage("")}
  async function submit(){setBusy(true);setMessage("");try{let auth:Auth;if(mode==="signup")auth=await request<Auth>("/api/auth/signup",{method:"POST",body:JSON.stringify({fullName,email,phone:`${countryCode}${phone.replace(/\D/g,"")}`,password})});else if(method==="otp"){if(!otpSent){await request("/api/auth/login/otp/request",{method:"POST",body:JSON.stringify({destination})});setOtpSent(true);setMessage("If the account exists, a verification code has been sent.");return}auth=await request<Auth>("/api/auth/login/otp/verify",{method:"POST",body:JSON.stringify({destination,code})})}else auth=await request<Auth>("/api/auth/login/password",{method:"POST",body:JSON.stringify({email,password})});await onAuthenticated(auth)}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
  return <LinearGradient colors={["#eef2ff","#e9fffb","#fdf2f8"]} start={{x:0,y:0}} end={{x:1,y:1}} style={s.authPage}><SafeAreaView style={{flex:1}}><ScrollView contentContainerStyle={s.authScroll} keyboardShouldPersistTaps="handled"><View style={s.authGlow}/><View style={s.authCard}>
    <Text style={s.logo}>Phyn<Text style={s.accent}>xa</Text></Text>
    <View style={s.authTabs}><Pressable style={[s.authTab,mode==="signin"&&s.authTabActive]} onPress={()=>choose("signin")}><Text style={[s.authTabText,mode==="signin"&&s.authTabTextActive]}>Sign in</Text></Pressable><Pressable style={[s.authTab,mode==="signup"&&s.authTabActive]} onPress={()=>choose("signup")}><Text style={[s.authTabText,mode==="signup"&&s.authTabTextActive]}>Sign up</Text></Pressable></View>
    <Pressable style={[s.googleButton,!googleRequest&&{opacity:.5}]} disabled={!googleRequest||busy} onPress={()=>void promptGoogle()}><Text style={s.googleMark}>G</Text><Text style={s.googleText}>{mode==="signin"?"Sign in":"Sign up"} with Google</Text></Pressable>
    <View style={s.divider}><View style={s.dividerLine}/><Text style={s.dividerText}>or use your email</Text><View style={s.dividerLine}/></View>
    {mode==="signin"&&<View style={s.methodTabs}><Pressable style={[s.methodTab,method==="password"&&s.methodChosen]} onPress={()=>setMethod("password")}><Text style={method==="password"?s.methodChosenText:undefined}>Password</Text></Pressable><Pressable style={[s.methodTab,method==="otp"&&s.methodChosen]} onPress={()=>setMethod("otp")}><Text style={method==="otp"?s.methodChosenText:undefined}>One-time code</Text></Pressable></View>}
    {mode==="signup"&&<><Text style={s.label}>Name</Text><TextInput style={s.authInput} value={fullName} onChangeText={setFullName} placeholder="Zia ur rehman"/><Text style={s.label}>Phone number</Text><View style={s.phoneRow}><ScrollView horizontal contentContainerStyle={{gap:5}}>{["+92","+971","+966","+44","+1"].map(x=><Pressable key={x} style={[s.codeChoice,countryCode===x&&s.codeChoiceActive]} onPress={()=>setCountryCode(x)}><Text style={countryCode===x?s.choiceActiveText:undefined}>{x}</Text></Pressable>)}</ScrollView><TextInput style={s.phoneInput} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="300 123 4567"/></View></>}
    {method==="password"&&<><Text style={s.label}>Email</Text><TextInput style={s.authInput} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com"/><Text style={s.label}>Password</Text><View style={s.passwordRow}><TextInput style={s.passwordInput} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} placeholder="••••••••••••"/><Pressable onPress={()=>setShowPassword(!showPassword)}><Text style={s.passwordToggle}>{showPassword?"Hide":"Show"}</Text></Pressable></View>{mode==="signup"&&<Text style={s.hint}>At least 12 characters with uppercase, lowercase, number and symbol.</Text>}{mode==="signin"&&<Pressable onPress={()=>{setMethod("otp");setMessage("Use a one-time code to recover access securely.")}}><Text style={s.forgot}>Forgot password?</Text></Pressable>}</>}
    {mode==="signin"&&method==="otp"&&<><Text style={s.label}>Email or phone</Text><TextInput style={s.authInput} value={destination} onChangeText={setDestination} autoCapitalize="none" placeholder="you@example.com or +971…"/>{otpSent&&<><Text style={s.label}>Verification code</Text><TextInput style={s.authInput} value={code} onChangeText={setCode} maxLength={6} keyboardType="number-pad" placeholder="000000"/></>}</>}
    {!!message&&<Text style={s.authMessage}>{message}</Text>}<Pressable style={s.authSubmit} disabled={busy} onPress={()=>void submit()}>{busy?<ActivityIndicator color="#fff"/>:<Text style={s.primaryText}>{mode==="signup"?"Create account":method==="otp"&&!otpSent?"Send code":"Sign in"}</Text>}</Pressable>
    {mode==="signup"&&<Text style={s.legal}>By creating an account you agree to our Terms and Privacy Policy.</Text>}
  </View></ScrollView></SafeAreaView></LinearGradient>
}

function RolePending({user,onLogout}:{user:User;onLogout:()=>Promise<void>}){
  return <SafeAreaView style={s.login}><View style={s.card}><Text style={s.logo}>Phyn<Text style={s.accent}>xa</Text></Text><Text style={s.title}>{user.role.replace("_"," ")} mobile workspace</Text><Text style={s.muted}>This role will be added after its web dashboard is complete and tested. The customer mobile app is available now.</Text><Pressable style={[s.primary,{marginTop:24}]} onPress={()=>void onLogout()}><Text style={s.primaryText}>Sign out</Text></Pressable></View></SafeAreaView>
}

function Workspace({ user,onLogout }: { user: User;onLogout:()=>Promise<void> }) {
  const [tab, setTab] = useState("Home"),
    [morePage, setMorePage] = useState("Menu"),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let ws: WebSocket | null = null,
      timer: ReturnType<typeof setInterval> | null = null;
    void getAccessToken().then((token) => {
      if (!token) return;
      ws = new WebSocket(realtimeUrl);
      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: "authenticate", token }));
        timer = setInterval(
          () => ws?.send(JSON.stringify({ type: "heartbeat" })),
          20000,
        );
      };
      ws.onmessage = (frame) => {
        try {
          const event = JSON.parse(String(frame.data));
          if (event.type !== "authenticated") {
            setRevision((x) => x + 1);
            if (event.type === "notification.created")
              void Notifications.scheduleNotificationAsync({
                content: { title: event.data.title, body: event.data.message },
                trigger: null,
              });
          }
        } catch {}
      };
    });
    return () => {
      if (timer) clearInterval(timer);
      ws?.close();
    };
  }, [user.id]);
  return (
    <SafeAreaView style={s.workspace}>
      <View style={s.header}>
        <View style={s.headerAvatar}><Text style={s.headerAvatarText}>{user.fullName[0]}</Text></View>
        <View style={{flex:1}}>
          <Text style={s.hello}>Hello, {user.fullName.split(" ")[0]}</Text>
          <Text style={s.muted}>Welcome to your workspace</Text>
        </View>
        <Text style={s.online}>● Online</Text>
      </View>
      <View style={s.body}><MotionScreen identity={`${tab}-${morePage}`}>
        {tab === "Home" && <CustomerHome user={user} navigate={setTab} />}
        {tab === "Services" && <Services navigate={setTab} />}
        {tab === "Applications" && <Applications revision={revision} />}
        {tab === "Documents" && <Documents revision={revision} />}
        {tab === "More" && morePage === "Menu" && <MoreMenu open={setMorePage} />}
        {tab === "More" && morePage !== "Menu" && <View style={{flex:1}}>
          <Pressable style={s.backBar} onPress={()=>setMorePage("Menu")}><Text style={s.link}>‹ More</Text></Pressable>
          {morePage === "Messages" && <Messages user={user} revision={revision} />}
          {morePage === "Meetings" && <Meetings revision={revision} />}
          {morePage === "AI" && <AiChat />}
          {morePage === "Notifications" && <Alerts revision={revision} />}
          {morePage === "Wallet" && <Wallet revision={revision} />}
          {morePage === "Agents" && <SimpleCustomerList endpoint="agents" title="Assigned agents" />}
          {morePage === "Family" && <FamilyStaff />}
          {morePage === "Settings" && <Settings user={user} onLogout={onLogout} />}
        </View>}
      </MotionScreen></View>
      <View style={s.tabs}>
        {mobileTabs.map(({name:x,Icon}) => (
          <Pressable
            key={x}
            style={[s.tab, tab === x && s.activeTab]}
            onPress={() => setTab(x)}
          >
            <Icon size={19} strokeWidth={tab===x?2.5:1.8} color={tab===x?"#078f79":"#858b91"}/>
            <Text style={[s.tabText, tab === x && s.activeTabText]}>{x}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}
function Home() {
  return (
    <ScrollView contentContainerStyle={s.content}>
      <Text style={s.title}>Phynxa workspace</Text>
      <Text style={s.muted}>
        Messages, support, meetings and notifications update in real time.
      </Text>
      {[
        "Message your linked agent",
        "Contact company support",
        "Schedule a meeting",
        "Receive live updates",
      ].map((x) => (
        <View style={s.feature} key={x}>
          <Text style={s.dot}>●</Text>
          <Text>{x}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function CustomerHome({user,navigate}:{user:User;navigate:(page:string)=>void}) {
  const [data,setData]=useState<Overview|null>(null),[services,setServices]=useState<CatalogService[]>([]);
  useEffect(()=>{void Promise.all([request<Overview>("/api/customer/overview").then(setData),request<{items:CatalogService[]}>("/api/customer/services/catalog").then(r=>setServices(r.items))]).catch(e=>Alert.alert("Dashboard",e.message))},[]);
  return <ScrollView contentContainerStyle={s.content}>
    <Text style={s.title}>Welcome back, {user.fullName.split(" ")[0]}!</Text><Text style={s.muted}>Here is what is happening with your services today.</Text>
    <LinearGradient colors={["#12bfa0","#e6bff1","#12bfa0"]} start={{x:0,y:0}} end={{x:1,y:1}} style={s.hero}><View style={s.heroSpark}><Sparkles size={28} color="#fff"/></View><Text style={s.heroEyebrow}>PHYNXA SERVICES</Text><Text style={s.heroTitle}>All Your Visa &amp; Business Services, Managed in One Place</Text><View style={s.heroActions}><Pressable style={s.heroButton} onPress={()=>navigate("Services")}><PackageSearch size={15} color="#fff"/><Text style={s.primaryText}>Request service</Text></Pressable><Pressable style={s.heroButtonAlt} onPress={()=>navigate("Documents")}><FileText size={15} color="#078d78"/><Text style={s.heroButtonAltText}>Upload documents</Text></Pressable></View></LinearGradient>
    {!data?<ActivityIndicator color="#12bfa0"/>:<View style={s.metricGrid}>{[["Active services",data.metrics.activeRequests],["Applications",data.metrics.totalRequests],["Documents",data.metrics.documents],["Wallet",`AED ${data.metrics.walletBalance.toLocaleString()}`]].map(([label,value])=><View key={label} style={s.metric}><Text style={s.metricValue}>{value}</Text><Text style={s.metricLabel}>{label}</Text></View>)}</View>}
    <View style={s.row}><Text style={s.sectionTitle}>Our services</Text><Pressable onPress={()=>navigate("Services")}><Text style={s.link}>View all</Text></Pressable></View>
    {services.slice(0,4).map(service=><Pressable key={service.id} style={s.serviceCard} onPress={()=>navigate("Services")}><View style={s.serviceIcon}><Text style={s.serviceIconText}>{service.name[0]}</Text></View><View style={{flex:1}}><Text style={s.rowTitle}>{service.name}</Text><Text style={s.muted} numberOfLines={2}>{service.description||"Professional support from your service team."}</Text></View><Text style={s.chevron}>›</Text></Pressable>)}
    {!!data?.recent.length&&<><Text style={s.sectionTitle}>Recent applications</Text>{data.recent.slice(0,3).map(item=><View key={item.id} style={s.listRow}><View style={{flex:1}}><Text style={s.rowTitle}>{item.subService||item.service}</Text><Text style={s.muted}>{item.agent||"Awaiting assignment"}</Text></View><Text style={s.status}>{item.status.replaceAll("_"," ")}</Text></View>)}</>}
  </ScrollView>
}

function Services({navigate}:{navigate:(page:string)=>void}) {
  const [items,setItems]=useState<CatalogService[]>([]),[query,setQuery]=useState(""),[selected,setSelected]=useState<{service:CatalogService;sub:CatalogService["subServices"][number]}|null>(null),[notes,setNotes]=useState(""),[fieldValues,setFieldValues]=useState<Record<number,string>>({}),[busy,setBusy]=useState(false);
  const load=()=>request<{items:CatalogService[]}>("/api/customer/services/catalog").then(r=>setItems(r.items));
  useEffect(()=>{void load().catch(e=>Alert.alert("Services",e.message))},[]);
  async function submit(){if(!selected)return;setBusy(true);try{await request("/api/customer/requests",{method:"POST",body:JSON.stringify({serviceId:selected.service.id,subServiceId:selected.sub.id,notes,fieldValues:(selected.sub.requestFields||[]).map(field=>({fieldId:field.id,value:fieldValues[field.id]||"",documentId:null}))})});Alert.alert("Request submitted","Your application was created successfully.");setSelected(null);setNotes("");setFieldValues({});navigate("Applications")}catch(e){Alert.alert("Unable to request service",(e as Error).message)}finally{setBusy(false)}}
  if(selected)return <ScrollView contentContainerStyle={s.content}><Pressable onPress={()=>setSelected(null)}><Text style={s.link}>‹ Services</Text></Pressable><Text style={s.title}>{selected.sub.name}</Text><Text style={s.muted}>{selected.sub.description||selected.service.description}</Text><View style={s.formCard}>{(selected.sub.requestFields||[]).map(field=><View key={field.id}><Text style={s.label}>{field.label}</Text>{field.fieldType==="document"?<Text style={s.documentHint}>Upload {field.documentType||"the required document"} from the Documents tab, then submit your request.</Text>:field.options?.length?<ScrollView horizontal>{field.options.map(option=><Pressable key={option} style={[s.choice,fieldValues[field.id]===option&&s.choiceActive]} onPress={()=>setFieldValues(v=>({...v,[field.id]:option}))}><Text style={fieldValues[field.id]===option?s.choiceActiveText:undefined}>{option}</Text></Pressable>)}</ScrollView>:<TextInput style={s.smallInput} value={fieldValues[field.id]||""} onChangeText={value=>setFieldValues(v=>({...v,[field.id]:value}))} placeholder={field.placeholder||field.label}/>}</View>)}<Text style={s.label}>Additional notes</Text><TextInput style={s.textArea} multiline value={notes} onChangeText={setNotes} placeholder="Tell us anything the service team should know"/><Pressable style={s.primary} disabled={busy} onPress={submit}>{busy?<ActivityIndicator color="#fff"/>:<Text style={s.primaryText}>Submit request</Text>}</Pressable></View></ScrollView>;
  const visible=items.filter(x=>`${x.name} ${x.description||""}`.toLowerCase().includes(query.toLowerCase()));
  return <ScrollView contentContainerStyle={s.content}><Text style={s.title}>Our services</Text><Text style={s.muted}>Services available from your Phynxa company.</Text><TextInput style={s.search} value={query} onChangeText={setQuery} placeholder="Search services…"/>{visible.map(service=><View key={service.id} style={s.catalogCard}><Text style={s.sectionTitle}>{service.name}</Text><Text style={s.muted}>{service.description}</Text>{service.subServices.map(sub=><Pressable key={sub.id} style={s.subService} onPress={()=>setSelected({service,sub})}><View style={{flex:1}}><Text style={s.rowTitle}>{sub.name}</Text><Text style={s.muted} numberOfLines={2}>{sub.description||"Request this service"}</Text></View><Text style={s.chevron}>›</Text></Pressable>)}</View>)}</ScrollView>
}

function Applications({revision}:{revision:number}) {
  const [items,setItems]=useState<CustomerRequest[]>([]),[selected,setSelected]=useState<CustomerRequest|null>(null);
  useEffect(()=>{void request<{items:CustomerRequest[]}>("/api/customer/requests").then(r=>setItems(r.items)).catch(e=>Alert.alert("Applications",e.message))},[revision]);
  if(selected)return <ScrollView contentContainerStyle={s.content}><Pressable onPress={()=>setSelected(null)}><Text style={s.link}>‹ Applications</Text></Pressable><Text style={s.title}>{selected.subService||selected.service}</Text><View style={s.detailCard}>{[["Status",selected.status.replaceAll("_"," ")],["Agent",selected.agent||"Awaiting assignment"],["Submitted",new Date(selected.createdAt).toLocaleDateString()],["Quote",selected.quotedTotal?`${selected.currency||"AED"} ${Number(selected.quotedTotal).toFixed(2)}`:"Pending"]].map(([a,b])=><View style={s.detailRow} key={a}><Text style={s.muted}>{a}</Text><Text style={s.rowTitle}>{b}</Text></View>)}</View></ScrollView>;
  return <ScrollView contentContainerStyle={s.content}><Text style={s.title}>My applications</Text><Text style={s.muted}>Track every service request and assignment.</Text>{items.map(item=><Pressable key={item.id} style={s.listRow} onPress={()=>setSelected(item)}><View style={s.avatar}><Text>{item.service[0]}</Text></View><View style={{flex:1}}><Text style={s.rowTitle}>{item.subService||item.service}</Text><Text style={s.muted}>{item.agent||new Date(item.createdAt).toLocaleDateString()}</Text></View><Text style={s.status}>{item.status.replaceAll("_"," ")}</Text></Pressable>)}{!items.length&&<Text style={s.empty}>No applications yet.</Text>}</ScrollView>
}

function Documents({revision}:{revision:number}) {
  const [items,setItems]=useState<CustomerDocument[]>([]),[types,setTypes]=useState<{id:number;name:string;requiresExpiry:boolean}[]>([]),[show,setShow]=useState(false),[typeId,setTypeId]=useState<number|null>(null),[name,setName]=useState(""),[expiry,setExpiry]=useState("");
  const load=()=>Promise.all([request<{items:CustomerDocument[]}>("/api/customer/documents").then(r=>setItems(r.items)),request<{items:{id:number;name:string;requiresExpiry:boolean}[]}>("/api/customer/document-types").then(r=>setTypes(r.items))]);
  useEffect(()=>{void load().catch(e=>Alert.alert("Documents",e.message))},[revision]);
  async function upload(){if(!typeId)return Alert.alert("Document type","Choose a document type first.");const picked=await DocumentPicker.getDocumentAsync({type:["application/pdf","image/jpeg","image/png","image/webp"],copyToCacheDirectory:true});if(picked.canceled)return;const asset=picked.assets[0];try{const base64=await FileSystem.readAsStringAsync(asset.uri,{encoding:FileSystem.EncodingType.Base64});await request("/api/customer/documents",{method:"POST",body:JSON.stringify({documentTypeId:typeId,name:name||asset.name,originalName:asset.name,mimeType:asset.mimeType||"application/pdf",fileData:`data:${asset.mimeType||"application/pdf"};base64,${base64}`,expiresAt:expiry||null,nameMismatchConfirmed:false})});setShow(false);setName("");setExpiry("");await load()}catch(e){Alert.alert("Upload failed",(e as Error).message)}}
  async function remove(id:number){Alert.alert("Delete document","This cannot be undone.",[{text:"Cancel"},{text:"Delete",style:"destructive",onPress:()=>void request(`/api/customer/documents/${id}`,{method:"DELETE"}).then(load).catch(e=>Alert.alert("Delete",e.message))}])}
  return <ScrollView contentContainerStyle={s.content}><View style={s.row}><View><Text style={s.title}>Documents</Text><Text style={s.muted}>Manage your secure documents.</Text></View><Pressable onPress={()=>setShow(!show)}><Text style={s.link}>{show?"Cancel":"Upload"}</Text></Pressable></View>{show&&<View style={s.formCard}><Text style={s.label}>Document type</Text><ScrollView horizontal showsHorizontalScrollIndicator={false}>{types.map(t=><Pressable key={t.id} style={[s.choice,typeId===t.id&&s.choiceActive]} onPress={()=>setTypeId(t.id)}><Text style={typeId===t.id?s.choiceActiveText:undefined}>{t.name}</Text></Pressable>)}</ScrollView><TextInput style={s.smallInput} value={name} onChangeText={setName} placeholder="Document name"/><TextInput style={s.smallInput} value={expiry} onChangeText={setExpiry} placeholder="Expiry date (YYYY-MM-DD, optional)"/><Pressable style={s.primary} onPress={upload}><Text style={s.primaryText}>Choose file and upload</Text></Pressable></View>}{items.map(x=><Pressable key={x.id} style={s.listRow} onLongPress={()=>remove(x.id)}><View style={s.avatar}><Text>DOC</Text></View><View style={{flex:1}}><Text style={s.rowTitle}>{x.name}</Text><Text style={s.muted}>{x.documentType||x.originalName}{x.expiresAt?` · ${new Date(x.expiresAt).toLocaleDateString()}`:""}</Text></View><Text style={s.status}>{x.status}</Text></Pressable>)}{!items.length&&<Text style={s.empty}>No documents uploaded.</Text>}</ScrollView>
}

function MoreMenu({open}:{open:(page:string)=>void}) { const links=[{title:"Wallet",sub:"Balance and transactions",Icon:WalletCards},{title:"Agents",sub:"Your assigned service team",Icon:BriefcaseBusiness},{title:"Family",sub:"Family and staff members",Icon:UsersRound},{title:"Messages",sub:"Conversations and support",Icon:MessageCircle},{title:"Meetings",sub:"Video appointments",Icon:CalendarDays},{title:"AI",sub:"Phynxa assistant",Icon:Bot},{title:"Notifications",sub:"Updates and reminders",Icon:Bell},{title:"Settings",sub:"Profile and preferences",Icon:SettingsIcon}];return <ScrollView contentContainerStyle={s.content}><Text style={s.title}>More</Text><Text style={s.muted}>Everything you need to manage your Phynxa account.</Text>{links.map(({title,sub,Icon})=><Pressable key={title} style={s.menuRow} onPress={()=>open(title)}><View style={s.menuIcon}><Icon size={20} color="#0b9f87"/></View><View style={{flex:1}}><Text style={s.rowTitle}>{title}</Text><Text style={s.muted}>{sub}</Text></View><ChevronRight size={20} color="#12a98f"/></Pressable>)}</ScrollView> }

function Wallet({revision}:{revision:number}) {const [overview,setOverview]=useState<Overview|null>(null),[items,setItems]=useState<any[]>([]);useEffect(()=>{void Promise.all([request<Overview>("/api/customer/overview").then(setOverview),request<{items:any[]}>("/api/customer/transactions").then(r=>setItems(r.items))]).catch(e=>Alert.alert("Wallet",e.message))},[revision]);return <ScrollView contentContainerStyle={s.content}><Text style={s.title}>Wallet</Text><View style={s.walletCard}><Text style={s.muted}>Available balance</Text><Text style={s.walletBalance}>AED {overview?.metrics.walletBalance.toLocaleString()||"0"}</Text></View><Text style={s.sectionTitle}>Transactions</Text>{items.map(x=><View key={x.id} style={s.listRow}><View style={{flex:1}}><Text style={s.rowTitle}>{x.description||"Wallet transaction"}</Text><Text style={s.muted}>{new Date(x.createdAt).toLocaleDateString()} · {x.paymentMethod}</Text></View><Text style={x.direction==="income"?s.income:s.expense}>{x.direction==="income"?"+":"−"}{x.currency} {Number(x.amount).toFixed(2)}</Text></View>)}</ScrollView>}

function SimpleCustomerList({endpoint,title}:{endpoint:string;title:string}){const[items,setItems]=useState<any[]>([]);useEffect(()=>{void request<{items:any[]}>(`/api/customer/${endpoint}`).then(r=>setItems(r.items)).catch(e=>Alert.alert(title,e.message))},[]);return <ScrollView contentContainerStyle={s.content}><Text style={s.title}>{title}</Text>{items.map(x=><View key={x.id} style={s.listRow}><View style={s.avatar}><Text>{x.fullName?.[0]||"A"}</Text></View><View style={{flex:1}}><Text style={s.rowTitle}>{x.fullName}</Text><Text style={s.muted}>{x.email||x.phone||"Service agent"}</Text></View>{x.online&&<Text style={s.online}>Online</Text>}</View>)}{!items.length&&<Text style={s.empty}>Nothing to show yet.</Text>}</ScrollView>}

function FamilyStaff(){const[items,setItems]=useState<any[]>([]),[show,setShow]=useState(false),[name,setName]=useState(""),[role,setRole]=useState("");const load=()=>request<{items:any[]}>("/api/customer/family-members").then(r=>setItems(r.items));useEffect(()=>{void load()},[]);async function add(){try{await request("/api/customer/family-members",{method:"POST",body:JSON.stringify({fullName:name,relationshipRole:role,dashboardAccess:false})});setShow(false);setName("");setRole("");await load()}catch(e){Alert.alert("Add member",(e as Error).message)}}return <ScrollView contentContainerStyle={s.content}><View style={s.row}><Text style={s.title}>Family &amp; staff</Text><Pressable onPress={()=>setShow(!show)}><Text style={s.link}>{show?"Cancel":"Add"}</Text></Pressable></View>{show&&<View style={s.formCard}><TextInput style={s.smallInput} value={name} onChangeText={setName} placeholder="Full name"/><TextInput style={s.smallInput} value={role} onChangeText={setRole} placeholder="Relationship or role"/><Pressable style={s.primary} onPress={add}><Text style={s.primaryText}>Add member</Text></Pressable></View>}{items.map(x=><View key={x.id} style={s.listRow}><View style={s.avatar}><Text>{x.fullName[0]}</Text></View><View><Text style={s.rowTitle}>{x.fullName}</Text><Text style={s.muted}>{x.relationshipRole}</Text></View></View>)}</ScrollView>}

function Settings({user,onLogout}:{user:User;onLogout:()=>Promise<void>}){const[profile,setProfile]=useState<any>(null),[name,setName]=useState(user.fullName),[phone,setPhone]=useState("");useEffect(()=>{void request<any>("/api/profile").then(x=>{setProfile(x);setName(x.fullName);setPhone(x.phone||"")})},[]);async function save(){try{const next=await request<any>("/api/profile",{method:"PATCH",body:JSON.stringify({fullName:name,phone:phone||null,locale:profile?.locale||"en",avatarData:profile?.avatarData||null,notificationPreferences:profile?.notificationPreferences})});setProfile(next);Alert.alert("Settings","Profile saved.")}catch(e){Alert.alert("Settings",(e as Error).message)}}return <ScrollView contentContainerStyle={s.content}><Text style={s.title}>Settings</Text><View style={s.formCard}><Text style={s.label}>Full name</Text><TextInput style={s.smallInput} value={name} onChangeText={setName}/><Text style={s.label}>Mobile number</Text><TextInput style={s.smallInput} value={phone} onChangeText={setPhone} keyboardType="phone-pad"/><Pressable style={s.primary} onPress={save}><Text style={s.primaryText}>Save profile</Text></Pressable></View><Pressable style={s.logout} onPress={()=>void onLogout()}><Text style={s.logoutText}>Sign out</Text></Pressable></ScrollView>}

function Messages({ user, revision }: { user: User; revision: number }) {
  const [items, setItems] = useState<Conversation[]>([]),
    [selected, setSelected] = useState<Conversation | null>(null),
    [messages, setMessages] = useState<Message[]>([]),
    [text, setText] = useState(""),
    [support, setSupport] = useState(false),
    [complaint, setComplaint] = useState(false),
    [subject, setSubject] = useState(""),
    [details, setDetails] = useState("");
  const load = () =>
    request<{ items: Conversation[] }>(
      "/api/communications/conversations",
    ).then((r) => setItems(r.items));
  useEffect(() => {
    void load();
  }, [revision]);
  async function open(c: Conversation) {
    setSelected(c);
    const r = await request<{ items: Message[] }>(
      `/api/communications/conversations/${c.id}/messages`,
    );
    setMessages(r.items);
    await request(`/api/communications/conversations/${c.id}/read`, {
      method: "PATCH",
    });
    void load();
  }
  async function send() {
    if (!selected || !text.trim()) return;
    const r = await request<Message>(
      `/api/communications/conversations/${selected.id}/messages`,
      { method: "POST", body: JSON.stringify({ body: text.trim() }) },
    );
    setMessages((x) => [...x, r]);
    setText("");
  }
  async function createSupport() {
    try {
      const r = await request<{ id: number }>(
        "/api/communications/conversations/support",
        {
          method: "POST",
          body: JSON.stringify({ subject, message: details, complaint }),
        },
      );
      setSupport(false);
      await load();
      await open({
        id: r.id,
        subject,
        kind: complaint ? "complaint" : "support",
        unread: 0,
        participants: [],
      });
    } catch (e) {
      Alert.alert("Support", (e as Error).message);
    }
  }
  if (selected)
    return (
      <View style={s.screen}>
        <Pressable onPress={() => setSelected(null)}>
          <Text style={s.link}>‹ Conversations</Text>
        </Pressable>
        <Text style={s.title}>
          {selected.subject ||
            selected.participants.find((p) => p.id !== user.id)?.fullName ||
            "Support"}
        </Text>
        <FlatList
          style={{ flex: 1 }}
          data={messages}
          keyExtractor={(x) => String(x.id)}
          renderItem={({ item }) => (
            <View
              style={[
                s.bubble,
                item.senderUserId === user.id ? s.mine : s.theirs,
              ]}
            >
              <Text style={item.senderUserId === user.id ? s.white : undefined}>
                {item.body}
              </Text>
            </View>
          )}
        />
        <View style={s.composer}>
          <TextInput
            style={s.composerInput}
            value={text}
            onChangeText={setText}
            placeholder="Message…"
          />
          <Pressable style={s.send} onPress={send}>
            <Text style={s.white}>Send</Text>
          </Pressable>
        </View>
      </View>
    );
  return (
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.row}>
        <Text style={s.title}>Messages</Text>
        <Pressable onPress={() => setSupport(!support)}>
          <Text style={s.link}>Support</Text>
        </Pressable>
      </View>
      {support && (
        <View style={s.support}>
          <TextInput
            style={s.smallInput}
            value={subject}
            onChangeText={setSubject}
            placeholder="Subject"
          />
          <TextInput
            style={[s.smallInput, { height: 90 }]}
            value={details}
            onChangeText={setDetails}
            multiline
            placeholder="Describe the problem or complaint"
          />
          <Pressable
            style={s.complaintToggle}
            onPress={() => setComplaint(!complaint)}
          >
            <Text style={complaint ? s.complaintActive : undefined}>
              {complaint ? "✓ " : "○ "}This is a complaint about an agent or
              service
            </Text>
          </Pressable>
          <Pressable style={s.primary} onPress={createSupport}>
            <Text style={s.primaryText}>Send to support</Text>
          </Pressable>
        </View>
      )}
      {items.map((c) => (
        <Pressable key={c.id} style={s.listRow} onPress={() => open(c)}>
          <View style={s.avatar}>
            <Text>{(c.subject || "M")[0]}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.rowTitle}>
              {c.subject ||
                c.participants.find((p) => p.id !== user.id)?.fullName ||
                "Support"}
            </Text>
            <Text style={s.muted} numberOfLines={1}>
              {c.lastMessage || c.kind}
            </Text>
          </View>
          {Number(c.unread) > 0 && <Text style={s.badge}>{c.unread}</Text>}
        </Pressable>
      ))}
    </ScrollView>
  );
}
function Meetings({ revision }: { revision: number }) {
  const [items, setItems] = useState<Meeting[]>([]);
  useEffect(() => {
    void request<{ items: Meeting[] }>("/api/communications/meetings").then(
      (r) => setItems(r.items),
    );
  }, [revision]);
  return (
    <ScrollView contentContainerStyle={s.content}>
      <Text style={s.title}>Meetings</Text>
      {items.map((x) => (
        <View style={s.listRow} key={x.id}>
          <View style={s.avatar}>
            <Text>V</Text>
          </View>
          <View>
            <Text style={s.rowTitle}>{x.title}</Text>
            <Text style={s.muted}>
              {new Date(x.startsAt).toLocaleString()} · {x.status}
            </Text>
          </View>
        </View>
      ))}
      {!items.length && <Text style={s.empty}>No meetings scheduled.</Text>}
    </ScrollView>
  );
}
function AiChat() {
  const [items, setItems] = useState<
      { id: number; role: string; content: string }[]
    >([]),
    [text, setText] = useState(""),
    [attachment, setAttachment] = useState<{name:string;mime:string;data:string}|null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    void request<{ items: { id: number; role: string; content: string }[] }>(
      "/api/communications/ai",
    ).then((r) => setItems(r.items));
  }, []);
  async function send() {
    if ((!text.trim()&&!attachment) || busy) return;
    const content = text.trim();
    setText("");
    setItems((old) => [...old, { id: Date.now(), role: "user", content:content||(attachment?`Uploaded ${attachment.name}`:"") }]);
    setBusy(true);
    try {
      const reply = await request<{
        id: number;
        role: string;
        content: string;
      }>("/api/communications/ai", {
        method: "POST",
        body: JSON.stringify({ body: content,attachmentName:attachment?.name,attachmentMime:attachment?.mime,attachmentData:attachment?.data }),
      });
      setAttachment(null);
      setItems((old) => [...old, reply]);
    } catch(error) {
      Alert.alert("Phynxa AI",(error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function pickDocument(){const picked=await DocumentPicker.getDocumentAsync({type:["application/pdf","image/jpeg","image/png","image/webp"],copyToCacheDirectory:true});if(picked.canceled)return;const asset=picked.assets[0];const mime=asset.mimeType||"application/pdf";const base64=await FileSystem.readAsStringAsync(asset.uri,{encoding:FileSystem.EncodingType.Base64});setAttachment({name:asset.name,mime,data:`data:${mime};base64,${base64}`})}
  return (
    <View style={s.screen}>
      <Text style={s.title}>Phynxa AI</Text>
      <Text style={s.muted}>
        Ask naturally, choose a service, upload documents one by one, and let Phynxa AI prepare your request.
      </Text>
      <FlatList
        style={{ flex: 1, marginTop: 12 }}
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <View style={[s.bubble, item.role === "user" ? s.mine : s.theirs]}>
            <Text style={item.role === "user" ? s.white : undefined}>
              {item.content}
            </Text>
          </View>
        )}
        ListFooterComponent={busy?<MobileThinkingDots/>:undefined}
      />
      {attachment&&<View style={s.aiAttachment}><Paperclip size={16} color="#078f79"/><Text numberOfLines={1} style={{flex:1}}>{attachment.name}</Text><Pressable onPress={()=>setAttachment(null)}><Text style={s.link}>Remove</Text></Pressable></View>}
      <View style={s.composer}>
        <Pressable style={s.attachCircle} onPress={()=>void pickDocument()}><Paperclip size={18} color="#078f79"/></Pressable>
        <TextInput
          style={s.composerInput}
          value={text}
          onChangeText={setText}
          placeholder="Ask Phynxa AI…"
        />
        <Pressable style={s.send} onPress={send}>
          <Text style={s.white}>{busy ? "…" : "Send"}</Text>
        </Pressable>
      </View>
    </View>
  );
}
function Alerts({ revision }: { revision: number }) {
  const [items, setItems] = useState<Notice[]>([]);
  const load = () =>
    request<{ items: Notice[] }>("/api/communications/notifications").then(
      (r) => setItems(r.items),
    );
  useEffect(() => {
    void load();
  }, [revision]);
  async function open(x: Notice) {
    if (!x.readAt)
      await request(`/api/communications/notifications/${x.id}/read`, {
        method: "PATCH",
      });
    await load();
  }
  return (
    <ScrollView contentContainerStyle={s.notificationPage}>
      <View style={s.notificationTitle}><View style={s.notificationTitleIcon}/><Text style={s.notificationHeading}>Notifications &amp; Reminders</Text></View>
      <View style={s.notificationTimeline}/>
      {items.map((x) => (
        <Pressable
          key={x.id}
          style={[s.notificationCard, !x.readAt && s.notificationUnread]}
          onPress={() => open(x)}
        >
          <View style={s.notificationDot}><Text style={s.notificationDotText}>!</Text></View>
          <View style={{flex:1}}>
            <Text style={s.rowTitle}>{x.title}</Text>
            <Text style={s.notificationMeta}>{x.type||"Update"}{x.createdAt?`  ${new Date(x.createdAt).toLocaleString()}`:""}</Text>
            <Text style={s.notificationBody}>{x.message}</Text>
          </View>
        </Pressable>
      ))}
      {!items.length&&<Text style={s.empty}>No notifications.</Text>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  login: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
    backgroundColor: "#f7f7f8",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 30,
    padding: 28,
    elevation: 4,
  },
  logo: {
    fontSize: 38,
    fontWeight: "800",
    color: "#007fa8",
    textAlign: "center",
    marginBottom: 32,
  },
  accent: { color: "#55a945" },
  label: { fontWeight: "600", marginBottom: 8 },
  input: {
    height: 56,
    borderWidth: 1,
    borderColor: "#dcdce2",
    borderRadius: 18,
    paddingHorizontal: 17,
    marginBottom: 18,
  },
  primary: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: "#0088aa",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  primaryText: { color: "#fff", fontWeight: "700" },
  workspace: { flex: 1, backgroundColor: "#f7f8f9" },
  header: {
    minHeight: 78,
    paddingHorizontal: 18,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e8e8ea",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap:12,
  },
  headerAvatar:{width:42,height:42,borderRadius:21,backgroundColor:"#e4faf6",alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:"#c7eee7"},
  headerAvatarText:{fontSize:16,fontWeight:"800",color:"#078f79"},
  headerStatus:{height:34,paddingHorizontal:11,borderRadius:17,backgroundColor:"#effaf7",flexDirection:"row",alignItems:"center",gap:6},
  onlineDot:{width:7,height:7,borderRadius:4,backgroundColor:"#17a46d"},
  hello: { fontSize: 18, fontWeight: "700" },
  online: { color: "#16945d", fontSize: 12 },
  muted: { fontSize: 12, color: "#7a7d84", marginTop: 3 },
  body: { flex: 1 },
  content: { padding: 20, gap: 12 },
  screen: { flex: 1, padding: 18 },
  title: { fontSize: 24, fontWeight: "800", marginBottom: 4 },
  feature: {
    backgroundColor: "#fff",
    padding: 17,
    borderRadius: 15,
    flexDirection: "row",
    gap: 12,
  },
  dot: { color: "#008ba4" },
  tabs: {
    height: 74,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#e5e5e7",
    flexDirection: "row",
    paddingHorizontal:8,
    paddingTop:7,
    paddingBottom:8,
    elevation:12,
    shadowColor:"#102a2b",
    shadowOpacity:.1,
    shadowRadius:18,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    gap:3,
  },
  activeTab: { backgroundColor: "#e5faf6" },
  tabText: { fontSize: 9, color: "#73767c" },
  activeTabText: { color: "#007f98", fontWeight: "700" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  link: { color: "#00859e", fontWeight: "700", paddingVertical: 8 },
  support: { backgroundColor: "#fff", borderRadius: 16, padding: 13, gap: 10 },
  complaintToggle: { paddingVertical: 8 },
  complaintActive: { color: "#b13c32", fontWeight: "700" },
  smallInput: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 12,
    padding: 12,
    textAlignVertical: "top",
  },
  listRow: {
    backgroundColor: "#fff",
    borderRadius: 15,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  unread: {
    backgroundColor: "#edf9fa",
    borderWidth: 1,
    borderColor: "#cbe9ed",
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#e7f5f7",
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 14, fontWeight: "700", marginBottom: 4 },
  badge: {
    backgroundColor: "#008ba4",
    color: "#fff",
    padding: 5,
    borderRadius: 10,
    fontSize: 10,
  },
  empty: { textAlign: "center", color: "#777", marginTop: 50 },
  bubble: { padding: 11, borderRadius: 14, maxWidth: "78%", marginVertical: 4 },
  mine: { alignSelf: "flex-end", backgroundColor: "#17181c" },
  theirs: { alignSelf: "flex-start", backgroundColor: "#fff" },
  white: { color: "#fff" },
  composer: { flexDirection: "row", gap: 8 },
  composerInput: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: "#ddd",
    backgroundColor: "#fff",
    borderRadius: 24,
    paddingHorizontal: 16,
  },
  send: {
    backgroundColor: "#0088aa",
    borderRadius: 24,
    paddingHorizontal: 17,
    justifyContent: "center",
  },
  backBar:{paddingHorizontal:18,paddingTop:4,backgroundColor:"#f7f8f9"},
  hero:{marginTop:10,padding:22,borderRadius:24,gap:12,overflow:"hidden",minHeight:220},
  heroSpark:{position:"absolute",right:18,top:18,width:52,height:52,borderRadius:26,backgroundColor:"#ffffff30",alignItems:"center",justifyContent:"center"},
  heroEyebrow:{fontSize:10,fontWeight:"800",letterSpacing:1.2,color:"#dffff9"},
  heroTitle:{fontSize:23,lineHeight:30,fontWeight:"800",color:"#fff"},
  heroActions:{flexDirection:"row",gap:8,flexWrap:"wrap"},
  heroButton:{minHeight:40,paddingHorizontal:15,borderRadius:20,backgroundColor:"#17181c",alignItems:"center",justifyContent:"center",flexDirection:"row",gap:7},
  heroButtonAlt:{minHeight:40,paddingHorizontal:15,borderRadius:20,backgroundColor:"#fff",alignItems:"center",justifyContent:"center",flexDirection:"row",gap:7},
  heroButtonAltText:{color:"#078d78",fontWeight:"700"},
  metricGrid:{flexDirection:"row",flexWrap:"wrap",gap:10},
  metric:{width:"48%",minHeight:90,padding:14,borderRadius:17,backgroundColor:"#fff",borderWidth:1,borderColor:"#e6efee"},
  metricValue:{fontSize:21,fontWeight:"800",color:"#151719"},
  metricLabel:{fontSize:11,color:"#777",marginTop:7},
  sectionTitle:{fontSize:17,fontWeight:"800",color:"#222",marginTop:5},
  serviceCard:{padding:14,borderRadius:18,backgroundColor:"#fff",flexDirection:"row",alignItems:"center",gap:12,borderWidth:1,borderColor:"#e7eeee"},
  serviceIcon:{width:44,height:44,borderRadius:14,backgroundColor:"#ddfaf4",alignItems:"center",justifyContent:"center"},
  serviceIconText:{fontSize:17,fontWeight:"800",color:"#099b83"},
  chevron:{fontSize:28,color:"#12a98f"},
  status:{fontSize:9,textTransform:"capitalize",backgroundColor:"#e0f7f2",color:"#078b75",paddingHorizontal:9,paddingVertical:6,borderRadius:12,overflow:"hidden"},
  formCard:{backgroundColor:"#fff",borderRadius:18,padding:15,gap:12,borderWidth:1,borderColor:"#e3ebea"},
  textArea:{minHeight:120,borderWidth:1,borderColor:"#dcdfe0",borderRadius:13,padding:12,textAlignVertical:"top"},
  search:{height:50,borderWidth:1,borderColor:"#dfe8e7",borderRadius:18,backgroundColor:"#fff",paddingHorizontal:16},
  catalogCard:{backgroundColor:"#fff",borderRadius:20,padding:16,gap:10,borderWidth:1,borderColor:"#e3eeec"},
  subService:{flexDirection:"row",alignItems:"center",gap:8,paddingVertical:12,borderTopWidth:1,borderTopColor:"#edf0f0"},
  detailCard:{backgroundColor:"#fff",borderRadius:20,padding:16,gap:4},
  detailRow:{paddingVertical:12,borderBottomWidth:1,borderBottomColor:"#eee",flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
  choice:{paddingHorizontal:13,paddingVertical:9,borderRadius:18,backgroundColor:"#f0f2f2",marginRight:7},
  choiceActive:{backgroundColor:"#12bfa0"},
  choiceActiveText:{color:"#fff",fontWeight:"700"},
  menuRow:{minHeight:68,padding:15,borderRadius:17,backgroundColor:"#fff",flexDirection:"row",alignItems:"center",borderWidth:1,borderColor:"#e8eeee"},
  menuIcon:{width:42,height:42,borderRadius:14,backgroundColor:"#e8faf6",alignItems:"center",justifyContent:"center",marginRight:12},
  walletCard:{padding:22,borderRadius:22,backgroundColor:"#17181c"},
  walletBalance:{fontSize:28,fontWeight:"800",color:"#fff",marginTop:8},
  income:{color:"#0a9c69",fontWeight:"800"},
  expense:{color:"#b4443c",fontWeight:"800"},
  logout:{minHeight:48,borderRadius:24,borderWidth:1,borderColor:"#e8b9b5",alignItems:"center",justifyContent:"center",marginTop:10},
  logoutText:{color:"#a23830",fontWeight:"700"},
  authPage:{flex:1,backgroundColor:"#edf8f6"},
  authScroll:{flexGrow:1,justifyContent:"center",padding:20,overflow:"hidden"},
  authGlow:{position:"absolute",width:340,height:340,borderRadius:170,backgroundColor:"#cff8f0",top:-90,right:-130},
  authCard:{width:"100%",maxWidth:480,alignSelf:"center",backgroundColor:"#ffffffee",borderRadius:30,padding:24,elevation:8,shadowColor:"#123",shadowOpacity:.12,shadowRadius:30,gap:8,borderWidth:1,borderColor:"#ffffff"},
  authTabs:{height:48,borderRadius:16,backgroundColor:"#f1f4f4",padding:4,flexDirection:"row",marginBottom:8},
  authTab:{flex:1,borderRadius:12,alignItems:"center",justifyContent:"center"},
  authTabActive:{backgroundColor:"#fff",elevation:2},
  authTabText:{fontWeight:"700",color:"#777"},
  authTabTextActive:{color:"#111"},
  googleButton:{height:50,borderWidth:1,borderColor:"#dfe3e4",borderRadius:16,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:10},
  googleMark:{fontSize:20,fontWeight:"900",color:"#4285f4"},
  googleText:{fontWeight:"700",color:"#333"},
  divider:{flexDirection:"row",alignItems:"center",gap:10,marginVertical:9},
  dividerLine:{height:1,backgroundColor:"#e5e7e8",flex:1},
  dividerText:{fontSize:11,color:"#8a8d91"},
  methodTabs:{flexDirection:"row",gap:8,marginBottom:6},
  methodTab:{flex:1,height:40,borderRadius:12,borderWidth:1,borderColor:"#e1e5e6",alignItems:"center",justifyContent:"center"},
  methodChosen:{backgroundColor:"#e7faf6",borderColor:"#12bfa0"},
  methodChosenText:{color:"#078d78",fontWeight:"700"},
  authInput:{height:52,borderWidth:1,borderColor:"#dce2e3",borderRadius:15,paddingHorizontal:15,backgroundColor:"#fcfdfd",marginBottom:8},
  phoneRow:{gap:8,marginBottom:8},
  codeChoice:{paddingHorizontal:11,height:35,borderRadius:12,backgroundColor:"#f0f2f2",alignItems:"center",justifyContent:"center"},
  codeChoiceActive:{backgroundColor:"#12bfa0"},
  phoneInput:{height:52,borderWidth:1,borderColor:"#dce2e3",borderRadius:15,paddingHorizontal:15},
  passwordRow:{height:52,borderWidth:1,borderColor:"#dce2e3",borderRadius:15,paddingHorizontal:15,flexDirection:"row",alignItems:"center",marginBottom:5},
  passwordInput:{flex:1},
  passwordToggle:{color:"#078d78",fontWeight:"700",padding:8},
  hint:{fontSize:10,color:"#777",lineHeight:15},
  forgot:{color:"#078d78",fontWeight:"700",fontSize:12,textAlign:"right",paddingVertical:7},
  authMessage:{fontSize:11,color:"#a33b34",backgroundColor:"#fff1ef",padding:10,borderRadius:10},
  authSubmit:{height:50,borderRadius:16,backgroundColor:"#12bfa0",alignItems:"center",justifyContent:"center",marginTop:6},
  legal:{fontSize:10,lineHeight:15,color:"#7c8084",textAlign:"center",marginTop:7},
  notificationPage:{padding:20,paddingBottom:40,gap:20,backgroundColor:"#effbf8",minHeight:"100%"},
  notificationTitle:{flexDirection:"row",alignItems:"center",gap:11,marginBottom:5},
  notificationTitleIcon:{width:32,height:32,borderRadius:8,backgroundColor:"#12bfa0"},
  notificationHeading:{fontSize:22,fontWeight:"800",color:"#12a98f",flex:1},
  notificationTimeline:{position:"absolute",left:38,top:86,bottom:25,width:1,backgroundColor:"#79dfd1"},
  notificationCard:{minHeight:145,marginLeft:30,padding:20,borderWidth:1,borderColor:"#bcebe5",borderRadius:22,backgroundColor:"#ecfffb",flexDirection:"row",gap:15},
  notificationUnread:{backgroundColor:"#dffff8"},
  notificationDot:{position:"absolute",left:-38,top:25,width:34,height:34,borderRadius:17,backgroundColor:"#12bfa0",alignItems:"center",justifyContent:"center",elevation:6},
  notificationDotText:{color:"#fff",fontWeight:"900"},
  notificationMeta:{fontSize:9,color:"#777",textTransform:"capitalize",marginBottom:7},
  notificationBody:{fontSize:12,lineHeight:18,color:"#5b6161"},
  documentHint:{fontSize:11,lineHeight:17,color:"#6a716f",backgroundColor:"#eefaf7",padding:11,borderRadius:10},
  aiAttachment:{minHeight:42,borderRadius:13,backgroundColor:"#e9faf6",paddingHorizontal:12,flexDirection:"row",alignItems:"center",gap:8,marginBottom:8},
  attachCircle:{width:48,height:48,borderRadius:24,backgroundColor:"#e6faf6",alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:"#c6eee7"},
  mobileThinking:{alignSelf:"flex-start",minWidth:78,height:42,borderRadius:15,backgroundColor:"#eaf9f6",paddingHorizontal:12,flexDirection:"row",alignItems:"center",gap:5,marginVertical:5},
  mobileThinkingDot:{width:6,height:6,borderRadius:3,backgroundColor:"#12bfa0"},
});
