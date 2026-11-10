import { useEffect,useState } from 'react';
import { api,setAccessToken,type AuthResponse } from './api';
import AuthPage from './pages/AuthPage';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { SuperContent,type Page as SuperPage } from './pages/super-admin/SuperAdminApp';
import './dashboard.css';

export default function App(){
  const[auth,setAuth]=useState<AuthResponse|null>(null);const[checking,setChecking]=useState(true);const[superPage,setSuperPage]=useState<SuperPage>('Dashboard');
  useEffect(()=>{api<AuthResponse>('/refresh',{method:'POST'}).then(value=>{setAccessToken(value.accessToken);setAuth(value);window.history.replaceState({},'',`/${value.user.role}/dashboard`)}).catch(()=>{}).finally(()=>setChecking(false))},[]);
  const accept=(value:AuthResponse)=>{setAccessToken(value.accessToken);setAuth(value);window.history.replaceState({},'',`/${value.user.role}/dashboard`)};
  const logout=async()=>{await api('/logout',{method:'POST'}).catch(()=>{});setAccessToken(null);setAuth(null);window.history.replaceState({},'','/login')};
  if(checking)return <main className="boot"><img src="/phynxa-logo.svg" alt="Phynxa"/><span className="boot-spinner"/></main>;
  if(!auth)return <AuthPage onAuthenticated={accept}/>;
  if(auth.user.role==='super_admin')return <AppShell user={auth.user} onLogout={logout} activePage={superPage} pageDescription={superDescriptions[superPage]} onNavigate={page=>setSuperPage(page as SuperPage)}><SuperContent user={auth.user} page={superPage} navigate={setSuperPage}/></AppShell>;
  return <AppShell user={auth.user} onLogout={logout}><DashboardPage user={auth.user}/></AppShell>;
}
const superDescriptions:Record<SuperPage,string>={Dashboard:'Platform control center',Companies:'View and manage every organization on Phynxa.','All customers':'Manage platform users and company ownership.','All agents':'Manage platform users and company ownership.',Administrators:'Manage platform users and company ownership.',Services:'Manage services available across the platform.',Analytics:'Live financial, request, and agent performance.',Wallet:'Platform wallet and payment totals.',Transactions:'All cash, wallet and gateway transactions.','Payment gateway':'Configure Stripe securely for platform payments.','AI assistant':'Ask questions about live platform finances, requests and agents.',Notifications:'Security, payment, backup and system updates.',Backups:'Create and download secure system snapshots.','Audit log':'Review security and administrative events.','System settings':'Configure platform-wide behavior.'};
