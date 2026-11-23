import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
export type Language = "en" | "ar" | "fr" | "ur";
const messages: Record<Language, Record<string, string>> = {
  en: {
    Dashboard: "Dashboard",
    "Our services": "Our services",
    "My applications": "My applications",
    PLATFORM: "PLATFORM",
    CONTROL: "CONTROL",
    Companies: "Companies",
    "All customers": "All customers",
    "All agents": "All agents",
    Administrators: "Administrators",
    Services: "Services",
    Analytics: "Analytics",
    "Audit log": "Audit log",
    "System settings": "System settings",
    "Phynxa Platform": "Phynxa Platform",
    "Super admin": "Super admin",
    "Search anything…": "Search anything…",
    Overview: "Overview",
    "Active companies": "Active companies",
    "Total customers": "Total customers",
    "Platform agents": "Platform agents",
    "Administrators count": "Administrators",
    "Add company": "Add company",
    Search: "Search",
    Status: "Status",
    Actions: "Actions",
    Active: "Active",
    Suspended: "Suspended",
    Name: "Name",
    Company: "Company",
    Customers: "Customers",
    Agents: "Agents",
    Created: "Created",
    Edit: "Edit",
    Suspend: "Suspend",
    Activate: "Activate",
    "Create company": "Create company",
    "Company name": "Company name",
    Slug: "Slug",
    "Admin name": "Administrator name",
    "Admin email": "Administrator email",
    "Temporary password": "Temporary password",
    Cancel: "Cancel",
    Create: "Create",
    "Save changes": "Save changes",
    "Loading…": "Loading…",
    "No records found": "No records found",
    Role: "Role",
    Email: "Email",
    "Assigned agent": "Assigned agent",
    "Assign company": "Assign company",
    "Service name": "Service name",
    Description: "Description",
    "Add service": "Add service",
    Inactive: "Inactive",
    Event: "Event",
    Actor: "Actor",
    Entity: "Entity",
    Date: "Date",
    "Platform settings": "Platform settings",
    "Maintenance mode": "Maintenance mode",
    "Allow public signup": "Allow public signup",
    "Default language": "Default language",
    "Support email": "Support email",
    "Settings saved": "Settings saved",
    "Company created": "Company created",
    "Updated successfully": "Updated successfully",
    "Service created": "Service created",
    Refresh: "Refresh",
    "Platform control center": "Platform control center",
    "Good morning": "Good morning",
    "Good afternoon": "Good afternoon",
    "Good evening": "Good evening",
    "Recent platform activity": "Recent platform activity",
    "View and manage every organization on Phynxa.":
      "View and manage every organization on Phynxa.",
    "Manage platform users and company ownership.":
      "Manage platform users and company ownership.",
    "Manage services available across the platform.":
      "Manage services available across the platform.",
    "Review security and administrative events.":
      "Review security and administrative events.",
    "Configure platform-wide behavior.": "Configure platform-wide behavior.",
  },
  ar: {
    Dashboard: "لوحة التحكم",
    "Our services": "خدماتنا",
    "My applications": "طلباتي",
    PLATFORM: "المنصة",
    CONTROL: "التحكم",
    Companies: "الشركات",
    "All customers": "جميع العملاء",
    "All agents": "جميع الوكلاء",
    Administrators: "المسؤولون",
    Services: "الخدمات",
    Analytics: "التحليلات",
    "Audit log": "سجل التدقيق",
    "System settings": "إعدادات النظام",
    "Phynxa Platform": "منصة Phynxa",
    "Super admin": "المسؤول الأعلى",
    "Search anything…": "ابحث عن أي شيء…",
    Overview: "نظرة عامة",
    "Active companies": "الشركات النشطة",
    "Total customers": "إجمالي العملاء",
    "Platform agents": "وكلاء المنصة",
    "Administrators count": "المسؤولون",
    "Add company": "إضافة شركة",
    Search: "بحث",
    Status: "الحالة",
    Actions: "الإجراءات",
    Active: "نشط",
    Suspended: "موقوف",
    Name: "الاسم",
    Company: "الشركة",
    Customers: "العملاء",
    Agents: "الوكلاء",
    Created: "تاريخ الإنشاء",
    Edit: "تعديل",
    Suspend: "إيقاف",
    Activate: "تفعيل",
    "Create company": "إنشاء شركة",
    "Company name": "اسم الشركة",
    Slug: "المعرّف",
    "Admin name": "اسم المسؤول",
    "Admin email": "بريد المسؤول",
    "Temporary password": "كلمة مرور مؤقتة",
    Cancel: "إلغاء",
    Create: "إنشاء",
    "Save changes": "حفظ التغييرات",
    "Loading…": "جارٍ التحميل…",
    "No records found": "لا توجد سجلات",
    Role: "الدور",
    Email: "البريد الإلكتروني",
    "Assigned agent": "الوكيل المعيّن",
    "Assign company": "تعيين الشركة",
    "Service name": "اسم الخدمة",
    Description: "الوصف",
    "Add service": "إضافة خدمة",
    Inactive: "غير نشط",
    Event: "الحدث",
    Actor: "المنفذ",
    Entity: "الكيان",
    Date: "التاريخ",
    "Platform settings": "إعدادات المنصة",
    "Maintenance mode": "وضع الصيانة",
    "Allow public signup": "السماح بالتسجيل العام",
    "Default language": "اللغة الافتراضية",
    "Support email": "بريد الدعم",
    "Settings saved": "تم حفظ الإعدادات",
    "Company created": "تم إنشاء الشركة",
    "Updated successfully": "تم التحديث بنجاح",
    "Service created": "تم إنشاء الخدمة",
    Refresh: "تحديث",
    "Platform control center": "مركز التحكم بالمنصة",
    "Good morning": "صباح الخير",
    "Good afternoon": "مساء الخير",
    "Good evening": "مساء الخير",
    "Recent platform activity": "نشاط المنصة الأخير",
    "View and manage every organization on Phynxa.":
      "عرض وإدارة جميع الشركات على Phynxa.",
    "Manage platform users and company ownership.":
      "إدارة مستخدمي المنصة وملكية العملاء.",
    "Manage services available across the platform.":
      "إدارة الخدمات المتاحة في المنصة.",
    "Review security and administrative events.":
      "مراجعة أحداث الأمان والإدارة.",
    "Configure platform-wide behavior.": "ضبط إعدادات المنصة العامة.",
  },
  fr: {
    Dashboard: "Tableau de bord",
    "Our services": "Nos services",
    "My applications": "Mes demandes",
    PLATFORM: "PLATEFORME",
    CONTROL: "CONTRÔLE",
    Companies: "Entreprises",
    "All customers": "Tous les clients",
    "All agents": "Tous les agents",
    Administrators: "Administrateurs",
    Services: "Services",
    Analytics: "Analytique",
    "Audit log": "Journal d’audit",
    "System settings": "Paramètres système",
    "Phynxa Platform": "Plateforme Phynxa",
    "Super admin": "Super administrateur",
    "Search anything…": "Rechercher…",
    Overview: "Vue générale",
    "Active companies": "Entreprises actives",
    "Total customers": "Total clients",
    "Platform agents": "Agents de la plateforme",
    "Administrators count": "Administrateurs",
    "Add company": "Ajouter une entreprise",
    Search: "Rechercher",
    Status: "Statut",
    Actions: "Actions",
    Active: "Actif",
    Suspended: "Suspendu",
    Name: "Nom",
    Company: "Entreprise",
    Customers: "Clients",
    Agents: "Agents",
    Created: "Créé",
    Edit: "Modifier",
    Suspend: "Suspendre",
    Activate: "Activer",
    "Create company": "Créer une entreprise",
    "Company name": "Nom de l’entreprise",
    Slug: "Identifiant",
    "Admin name": "Nom de l’administrateur",
    "Admin email": "E-mail de l’administrateur",
    "Temporary password": "Mot de passe temporaire",
    Cancel: "Annuler",
    Create: "Créer",
    "Save changes": "Enregistrer",
    "Loading…": "Chargement…",
    "No records found": "Aucun résultat",
    Role: "Rôle",
    Email: "E-mail",
    "Assigned agent": "Agent assigné",
    "Assign company": "Assigner une entreprise",
    "Service name": "Nom du service",
    Description: "Description",
    "Add service": "Ajouter un service",
    Inactive: "Inactif",
    Event: "Événement",
    Actor: "Auteur",
    Entity: "Entité",
    Date: "Date",
    "Platform settings": "Paramètres de la plateforme",
    "Maintenance mode": "Mode maintenance",
    "Allow public signup": "Autoriser l’inscription publique",
    "Default language": "Langue par défaut",
    "Support email": "E-mail du support",
    "Settings saved": "Paramètres enregistrés",
    "Company created": "Entreprise créée",
    "Updated successfully": "Mise à jour réussie",
    "Service created": "Service créé",
    Refresh: "Actualiser",
    "Platform control center": "Centre de contrôle",
    "Good morning": "Bonjour",
    "Good afternoon": "Bon après-midi",
    "Good evening": "Bonsoir",
    "Recent platform activity": "Activité récente",
    "View and manage every organization on Phynxa.":
      "Afficher et gérer toutes les entreprises sur Phynxa.",
    "Manage platform users and company ownership.":
      "Gérer les utilisateurs et les appartenances.",
    "Manage services available across the platform.":
      "Gérer les services disponibles.",
    "Review security and administrative events.":
      "Consulter les événements de sécurité et administratifs.",
    "Configure platform-wide behavior.": "Configurer le comportement global.",
  },
  ur: {
    Dashboard: "ڈیش بورڈ",
    "Our services": "ہماری خدمات",
    "My applications": "میری درخواستیں",
    PLATFORM: "پلیٹ فارم",
    CONTROL: "کنٹرول",
    Companies: "کمپنیاں",
    "All customers": "تمام صارفین",
    "All agents": "تمام ایجنٹس",
    Administrators: "ایڈمنز",
    Services: "سروسز",
    Analytics: "تجزیات",
    "Audit log": "آڈٹ لاگ",
    "System settings": "سسٹم ترتیبات",
    "Phynxa Platform": "Phynxa پلیٹ فارم",
    "Super admin": "سپر ایڈمن",
    "Search anything…": "کچھ بھی تلاش کریں…",
    Overview: "جائزہ",
    "Active companies": "فعال کمپنیاں",
    "Total customers": "کل صارفین",
    "Platform agents": "پلیٹ فارم ایجنٹس",
    "Administrators count": "ایڈمنز",
    "Add company": "کمپنی شامل کریں",
    Search: "تلاش",
    Status: "حالت",
    Actions: "کارروائیاں",
    Active: "فعال",
    Suspended: "معطل",
    Name: "نام",
    Company: "کمپنی",
    Customers: "صارفین",
    Agents: "ایجنٹس",
    Created: "تخلیق",
    Edit: "ترمیم",
    Suspend: "معطل کریں",
    Activate: "فعال کریں",
    "Create company": "کمپنی بنائیں",
    "Company name": "کمپنی کا نام",
    Slug: "شناخت",
    "Admin name": "ایڈمن کا نام",
    "Admin email": "ایڈمن ای میل",
    "Temporary password": "عارضی پاس ورڈ",
    Cancel: "منسوخ",
    Create: "بنائیں",
    "Save changes": "تبدیلیاں محفوظ کریں",
    "Loading…": "لوڈ ہو رہا ہے…",
    "No records found": "کوئی ریکارڈ نہیں",
    Role: "کردار",
    Email: "ای میل",
    "Assigned agent": "مقررہ ایجنٹ",
    "Assign company": "کمپنی مقرر کریں",
    "Service name": "سروس کا نام",
    Description: "تفصیل",
    "Add service": "سروس شامل کریں",
    Inactive: "غیر فعال",
    Event: "واقعہ",
    Actor: "کارروائی کرنے والا",
    Entity: "ادارہ",
    Date: "تاریخ",
    "Platform settings": "پلیٹ فارم ترتیبات",
    "Maintenance mode": "مینٹیننس موڈ",
    "Allow public signup": "عوامی سائن اپ کی اجازت",
    "Default language": "ڈیفالٹ زبان",
    "Support email": "سپورٹ ای میل",
    "Settings saved": "ترتیبات محفوظ ہو گئیں",
    "Company created": "کمپنی بن گئی",
    "Updated successfully": "کامیابی سے اپ ڈیٹ ہوا",
    "Service created": "سروس بن گئی",
    Refresh: "تازہ کریں",
    "Platform control center": "پلیٹ فارم کنٹرول سینٹر",
    "Good morning": "صبح بخیر",
    "Good afternoon": "دوپہر بخیر",
    "Good evening": "شام بخیر",
    "Recent platform activity": "حالیہ پلیٹ فارم سرگرمی",
    "View and manage every organization on Phynxa.":
      "Phynxa پر تمام کمپنیوں کو دیکھیں اور منظم کریں۔",
    "Manage platform users and company ownership.":
      "صارفین اور کمپنی کی ملکیت منظم کریں۔",
    "Manage services available across the platform.":
      "پلیٹ فارم کی سروسز منظم کریں۔",
    "Review security and administrative events.":
      "سیکیورٹی اور انتظامی واقعات کا جائزہ لیں۔",
    "Configure platform-wide behavior.": "پلیٹ فارم کی عمومی ترتیبات طے کریں۔",
  },
};
const operations: Record<Language, Record<string, string>> = {
  en: {
    FINANCE: "FINANCE",
    Wallet: "Wallet",
    Transactions: "Transactions",
    "Payment gateway": "Payment gateway",
    "AI assistant": "AI assistant",
    Notifications: "Notifications",
    Backups: "Backups",
    "View all": "View all",
    "No notifications": "No notifications",
    "Wallet balance": "Wallet balance",
    "Total income": "Total income",
    "Total cash": "Total cash",
    "Gateway payments": "Gateway payments",
    "Wallet payments": "Wallet payments",
    "Total subtractions": "Total subtractions",
    "Transaction trend": "Transaction trend",
    "Income and deductions by month": "Income and deductions by month",
    "Payment methods": "Payment methods",
    "Cash, wallet and gateway income": "Cash, wallet and gateway income",
    "Request status": "Request status",
    "Current service request distribution":
      "Current service request distribution",
    "Agent workload": "Agent workload",
    "Active and completed requests": "Active and completed requests",
    "No data yet": "No data yet",
    "No transaction data yet": "No transaction data yet",
    "Payments overview": "Payments overview",
    "Platform wallet and payment totals.":
      "Platform wallet and payment totals.",
    "Live financial, request, and agent performance.":
      "Live financial, request, and agent performance.",
    "All cash, wallet and gateway transactions.":
      "All cash, wallet and gateway transactions.",
    "Configure Stripe securely for platform payments.":
      "Configure Stripe securely for platform payments.",
    "Create and download secure system snapshots.":
      "Create and download secure system snapshots.",
    "Security, payment, backup and system updates.":
      "Security, payment, backup and system updates.",
    "Ask questions about live platform finances, requests and agents.":
      "Ask questions about live platform finances, requests and agents.",
    "Create backup": "Create backup",
    "Gateway saved": "Gateway saved",
    Enabled: "Enabled",
    Disabled: "Disabled",
    Mode: "Mode",
    "Publishable key": "Publishable key",
    "Secret key": "Secret key",
    "Webhook secret": "Webhook secret",
    Reference: "Reference",
    Customer: "Customer",
    Method: "Method",
    Direction: "Direction",
    Amount: "Amount",
    "How can I help?": "How can I help?",
    "Ask about cash, gateway income, requests or agent workload.":
      "Ask about cash, gateway income, requests or agent workload.",
    "Ask about your platform…": "Ask about your platform…",
    cash: "Cash",
    wallet: "Wallet",
    gateway: "Gateway",
    income: "Income",
    subtraction: "Subtraction",
    refund: "Refund",
    pending: "Pending",
    completed: "Completed",
    failed: "Failed",
    refunded: "Refunded",
    active: "active",
    in_progress: "In progress",
    review: "Review",
    cancelled: "Cancelled",
    ready: "Ready",
    creating: "Creating",
  },
  ar: {
    FINANCE: "المالية",
    Wallet: "المحفظة",
    Transactions: "المعاملات",
    "Payment gateway": "بوابة الدفع",
    "AI assistant": "المساعد الذكي",
    Notifications: "الإشعارات",
    Backups: "النسخ الاحتياطية",
    "View all": "عرض الكل",
    "No notifications": "لا توجد إشعارات",
    "Wallet balance": "رصيد المحفظة",
    "Total income": "إجمالي الدخل",
    "Total cash": "إجمالي النقد",
    "Gateway payments": "مدفوعات البوابة",
    "Wallet payments": "مدفوعات المحفظة",
    "Total subtractions": "إجمالي الخصومات",
    "Transaction trend": "اتجاه المعاملات",
    "Income and deductions by month": "الدخل والخصومات حسب الشهر",
    "Payment methods": "طرق الدفع",
    "Cash, wallet and gateway income": "دخل النقد والمحفظة والبوابة",
    "Request status": "حالة الطلبات",
    "Current service request distribution": "توزيع طلبات الخدمة الحالية",
    "Agent workload": "عبء عمل الوكلاء",
    "Active and completed requests": "الطلبات النشطة والمكتملة",
    "No data yet": "لا توجد بيانات بعد",
    "No transaction data yet": "لا توجد بيانات معاملات بعد",
    "Payments overview": "نظرة عامة على المدفوعات",
    "Platform wallet and payment totals.": "إجماليات محفظة ومدفوعات المنصة.",
    "Live financial, request, and agent performance.":
      "بيانات مالية وطلبات وأداء الوكلاء مباشرة.",
    "All cash, wallet and gateway transactions.":
      "جميع معاملات النقد والمحفظة والبوابة.",
    "Configure Stripe securely for platform payments.":
      "إعداد Stripe بأمان لمدفوعات المنصة.",
    "Create and download secure system snapshots.":
      "إنشاء وتنزيل نسخ نظام آمنة.",
    "Security, payment, backup and system updates.":
      "تحديثات الأمان والدفع والنسخ والنظام.",
    "Ask questions about live platform finances, requests and agents.":
      "اسأل عن أموال المنصة وطلباتها ووكلائها.",
    "Create backup": "إنشاء نسخة احتياطية",
    "Gateway saved": "تم حفظ البوابة",
    Enabled: "مفعّل",
    Disabled: "معطّل",
    Mode: "الوضع",
    "Publishable key": "المفتاح العام",
    "Secret key": "المفتاح السري",
    "Webhook secret": "سر Webhook",
    Reference: "المرجع",
    Customer: "العميل",
    Method: "الطريقة",
    Direction: "الاتجاه",
    Amount: "المبلغ",
    "How can I help?": "كيف يمكنني المساعدة؟",
    "Ask about cash, gateway income, requests or agent workload.":
      "اسأل عن النقد أو دخل البوابة أو الطلبات أو الوكلاء.",
    "Ask about your platform…": "اسأل عن منصتك…",
    cash: "نقد",
    wallet: "محفظة",
    gateway: "بوابة",
    income: "دخل",
    subtraction: "خصم",
    refund: "استرداد",
    pending: "معلق",
    completed: "مكتمل",
    failed: "فشل",
    refunded: "مسترد",
    active: "نشط",
    in_progress: "قيد التنفيذ",
    review: "مراجعة",
    cancelled: "ملغي",
    ready: "جاهز",
    creating: "جارٍ الإنشاء",
  },
  fr: {
    FINANCE: "FINANCES",
    Wallet: "Portefeuille",
    Transactions: "Transactions",
    "Payment gateway": "Passerelle de paiement",
    "AI assistant": "Assistant IA",
    Notifications: "Notifications",
    Backups: "Sauvegardes",
    "View all": "Tout afficher",
    "No notifications": "Aucune notification",
    "Wallet balance": "Solde du portefeuille",
    "Total income": "Revenu total",
    "Total cash": "Total en espèces",
    "Gateway payments": "Paiements par passerelle",
    "Wallet payments": "Paiements portefeuille",
    "Total subtractions": "Total des déductions",
    "Transaction trend": "Tendance des transactions",
    "Income and deductions by month": "Revenus et déductions par mois",
    "Payment methods": "Modes de paiement",
    "Cash, wallet and gateway income":
      "Revenus espèces, portefeuille et passerelle",
    "Request status": "Statut des demandes",
    "Current service request distribution": "Répartition actuelle des demandes",
    "Agent workload": "Charge des agents",
    "Active and completed requests": "Demandes actives et terminées",
    "No data yet": "Aucune donnée",
    "No transaction data yet": "Aucune transaction",
    "Payments overview": "Vue des paiements",
    "Platform wallet and payment totals.":
      "Totaux du portefeuille et des paiements.",
    "Live financial, request, and agent performance.":
      "Finances, demandes et agents en temps réel.",
    "All cash, wallet and gateway transactions.":
      "Toutes les transactions espèces, portefeuille et passerelle.",
    "Configure Stripe securely for platform payments.":
      "Configurer Stripe en toute sécurité.",
    "Create and download secure system snapshots.":
      "Créer et télécharger des sauvegardes sécurisées.",
    "Security, payment, backup and system updates.":
      "Mises à jour de sécurité, paiement et système.",
    "Ask questions about live platform finances, requests and agents.":
      "Interroger les finances, demandes et agents.",
    "Create backup": "Créer une sauvegarde",
    "Gateway saved": "Passerelle enregistrée",
    Enabled: "Activé",
    Disabled: "Désactivé",
    Mode: "Mode",
    "Publishable key": "Clé publique",
    "Secret key": "Clé secrète",
    "Webhook secret": "Secret Webhook",
    Reference: "Référence",
    Customer: "Client",
    Method: "Méthode",
    Direction: "Direction",
    Amount: "Montant",
    "How can I help?": "Comment puis-je aider ?",
    "Ask about cash, gateway income, requests or agent workload.":
      "Demandez les espèces, revenus, demandes ou agents.",
    "Ask about your platform…": "Interrogez votre plateforme…",
    cash: "Espèces",
    wallet: "Portefeuille",
    gateway: "Passerelle",
    income: "Revenu",
    subtraction: "Déduction",
    refund: "Remboursement",
    pending: "En attente",
    completed: "Terminé",
    failed: "Échoué",
    refunded: "Remboursé",
    active: "actif",
    in_progress: "En cours",
    review: "Révision",
    cancelled: "Annulé",
    ready: "Prête",
    creating: "Création",
  },
  ur: {
    FINANCE: "مالیات",
    Wallet: "والٹ",
    Transactions: "لین دین",
    "Payment gateway": "پیمنٹ گیٹ وے",
    "AI assistant": "اے آئی اسسٹنٹ",
    Notifications: "اطلاعات",
    Backups: "بیک اپس",
    "View all": "سب دیکھیں",
    "No notifications": "کوئی اطلاع نہیں",
    "Wallet balance": "والٹ بیلنس",
    "Total income": "کل آمدنی",
    "Total cash": "کل نقد",
    "Gateway payments": "گیٹ وے ادائیگیاں",
    "Wallet payments": "والٹ ادائیگیاں",
    "Total subtractions": "کل کٹوتیاں",
    "Transaction trend": "لین دین کا رجحان",
    "Income and deductions by month": "ماہانہ آمدنی اور کٹوتیاں",
    "Payment methods": "ادائیگی کے طریقے",
    "Cash, wallet and gateway income": "نقد، والٹ اور گیٹ وے آمدنی",
    "Request status": "درخواستوں کی حالت",
    "Current service request distribution": "موجودہ درخواستوں کی تقسیم",
    "Agent workload": "ایجنٹ کام کا بوجھ",
    "Active and completed requests": "فعال اور مکمل درخواستیں",
    "No data yet": "ابھی کوئی ڈیٹا نہیں",
    "No transaction data yet": "ابھی کوئی لین دین نہیں",
    "Payments overview": "ادائیگیوں کا جائزہ",
    "Platform wallet and payment totals.":
      "پلیٹ فارم والٹ اور ادائیگیوں کا مجموعہ۔",
    "Live financial, request, and agent performance.":
      "مالیات، درخواستوں اور ایجنٹس کی براہ راست کارکردگی۔",
    "All cash, wallet and gateway transactions.":
      "تمام نقد، والٹ اور گیٹ وے لین دین۔",
    "Configure Stripe securely for platform payments.":
      "پلیٹ فارم ادائیگیوں کے لیے Stripe محفوظ طریقے سے ترتیب دیں۔",
    "Create and download secure system snapshots.":
      "محفوظ سسٹم بیک اپ بنائیں اور ڈاؤن لوڈ کریں۔",
    "Security, payment, backup and system updates.":
      "سیکیورٹی، ادائیگی، بیک اپ اور سسٹم اپ ڈیٹس۔",
    "Ask questions about live platform finances, requests and agents.":
      "مالیات، درخواستوں اور ایجنٹس کے بارے میں پوچھیں۔",
    "Create backup": "بیک اپ بنائیں",
    "Gateway saved": "گیٹ وے محفوظ ہو گیا",
    Enabled: "فعال",
    Disabled: "غیر فعال",
    Mode: "موڈ",
    "Publishable key": "پبلش ایبل کلید",
    "Secret key": "خفیہ کلید",
    "Webhook secret": "ویب ہک راز",
    Reference: "حوالہ",
    Customer: "صارف",
    Method: "طریقہ",
    Direction: "سمت",
    Amount: "رقم",
    "How can I help?": "میں کیسے مدد کر سکتا ہوں؟",
    "Ask about cash, gateway income, requests or agent workload.":
      "نقد، گیٹ وے آمدنی، درخواستوں یا ایجنٹس کے بارے میں پوچھیں۔",
    "Ask about your platform…": "اپنے پلیٹ فارم کے بارے میں پوچھیں…",
    cash: "نقد",
    wallet: "والٹ",
    gateway: "گیٹ وے",
    income: "آمدنی",
    subtraction: "کٹوتی",
    refund: "واپسی",
    pending: "زیر التوا",
    completed: "مکمل",
    failed: "ناکام",
    refunded: "واپس شدہ",
    active: "فعال",
    in_progress: "جاری",
    review: "جائزہ",
    cancelled: "منسوخ",
    ready: "تیار",
    creating: "بن رہا ہے",
  },
};
Object.assign(operations.en, { "Record transaction": "Record transaction" });
Object.assign(operations.ar, { "Record transaction": "تسجيل معاملة" });
Object.assign(operations.fr, {
  "Record transaction": "Enregistrer une transaction",
});
Object.assign(operations.ur, { "Record transaction": "لین دین درج کریں" });
Object.assign(operations.en, {
  "auth.login_success": "Login successful",
  "auth.login_failed": "Login failed",
  "auth.signup": "Account created",
  "auth.otp_requested": "OTP requested",
  "super_admin.organization_created": "Organization created",
  "super_admin.organization_updated": "Organization updated",
  "super_admin.user_updated": "User updated",
  "super_admin.client_assigned": "Client assigned",
  "super_admin.service_created": "Service created",
  "super_admin.service_updated": "Service updated",
  "super_admin.settings_updated": "Settings updated",
  "super_admin.stripe_updated": "Stripe updated",
  "super_admin.backup_created": "Backup created",
  "super_admin.transaction_recorded": "Transaction recorded",
  System: "System",
  organization: "Organization",
  user: "User",
  service: "Service",
  platform: "Platform",
  gateway: "Gateway",
  backup: "Backup",
  transaction: "Transaction",
});
Object.assign(operations.ar, {
  "auth.login_success": "تم تسجيل الدخول بنجاح",
  "auth.login_failed": "فشل تسجيل الدخول",
  "auth.signup": "تم إنشاء الحساب",
  "auth.otp_requested": "تم طلب رمز التحقق",
  "super_admin.organization_created": "تم إنشاء الشركة",
  "super_admin.organization_updated": "تم تحديث الشركة",
  "super_admin.user_updated": "تم تحديث المستخدم",
  "super_admin.client_assigned": "تم تعيين العميل",
  "super_admin.service_created": "تم إنشاء الخدمة",
  "super_admin.service_updated": "تم تحديث الخدمة",
  "super_admin.settings_updated": "تم تحديث الإعدادات",
  "super_admin.stripe_updated": "تم تحديث Stripe",
  "super_admin.backup_created": "تم إنشاء النسخة الاحتياطية",
  "super_admin.transaction_recorded": "تم تسجيل المعاملة",
  System: "النظام",
  organization: "الشركة",
  user: "المستخدم",
  service: "الخدمة",
  platform: "المنصة",
  gateway: "بوابة الدفع",
  backup: "النسخة الاحتياطية",
  transaction: "المعاملة",
});
Object.assign(operations.fr, {
  "auth.login_success": "Connexion réussie",
  "auth.login_failed": "Échec de la connexion",
  "auth.signup": "Compte créé",
  "auth.otp_requested": "Code OTP demandé",
  "super_admin.organization_created": "Entreprise créée",
  "super_admin.organization_updated": "Entreprise mise à jour",
  "super_admin.user_updated": "Utilisateur mis à jour",
  "super_admin.client_assigned": "Client assigné",
  "super_admin.service_created": "Service créé",
  "super_admin.service_updated": "Service mis à jour",
  "super_admin.settings_updated": "Paramètres mis à jour",
  "super_admin.stripe_updated": "Stripe mis à jour",
  "super_admin.backup_created": "Sauvegarde créée",
  "super_admin.transaction_recorded": "Transaction enregistrée",
  System: "Système",
  organization: "Entreprise",
  user: "Utilisateur",
  service: "Service",
  platform: "Plateforme",
  gateway: "Passerelle",
  backup: "Sauvegarde",
  transaction: "Transaction",
});
Object.assign(operations.ur, {
  "auth.login_success": "لاگ اِن کامیاب",
  "auth.login_failed": "لاگ اِن ناکام",
  "auth.signup": "اکاؤنٹ بن گیا",
  "auth.otp_requested": "تصدیقی کوڈ کی درخواست",
  "super_admin.organization_created": "کمپنی بن گئی",
  "super_admin.organization_updated": "کمپنی اپ ڈیٹ ہو گئی",
  "super_admin.user_updated": "صارف اپ ڈیٹ ہو گیا",
  "super_admin.client_assigned": "صارف مقرر ہو گیا",
  "super_admin.service_created": "سروس بن گئی",
  "super_admin.service_updated": "سروس اپ ڈیٹ ہو گئی",
  "super_admin.settings_updated": "ترتیبات اپ ڈیٹ ہو گئیں",
  "super_admin.stripe_updated": "Stripe اپ ڈیٹ ہو گیا",
  "super_admin.backup_created": "بیک اپ بن گیا",
  "super_admin.transaction_recorded": "لین دین درج ہو گیا",
  System: "سسٹم",
  organization: "کمپنی",
  user: "صارف",
  service: "سروس",
  platform: "پلیٹ فارم",
  gateway: "گیٹ وے",
  backup: "بیک اپ",
  transaction: "لین دین",
});
Object.assign(operations.en, {
  "Profile settings": "Profile settings",
  "Update your personal information and photo.":
    "Update your personal information and photo.",
  "Change photo": "Change photo",
  Phone: "Phone",
  Language: "Language",
  "Log out": "Log out",
  "Choose a PNG, JPEG, or WebP under 1 MB.":
    "Choose a PNG, JPEG, or WebP under 1 MB.",
  "profile.updated": "Profile updated",
});
Object.assign(operations.ar, {
  "Profile settings": "إعدادات الملف الشخصي",
  "Update your personal information and photo.":
    "حدّث معلوماتك الشخصية وصورتك.",
  "Change photo": "تغيير الصورة",
  Phone: "الهاتف",
  Language: "اللغة",
  "Log out": "تسجيل الخروج",
  "Choose a PNG, JPEG, or WebP under 1 MB.":
    "اختر صورة PNG أو JPEG أو WebP بحجم أقل من 1 ميغابايت.",
  "profile.updated": "تم تحديث الملف الشخصي",
});
Object.assign(operations.fr, {
  "Profile settings": "Paramètres du profil",
  "Update your personal information and photo.":
    "Mettez à jour vos informations et votre photo.",
  "Change photo": "Changer la photo",
  Phone: "Téléphone",
  Language: "Langue",
  "Log out": "Se déconnecter",
  "Choose a PNG, JPEG, or WebP under 1 MB.":
    "Choisissez une image PNG, JPEG ou WebP de moins de 1 Mo.",
  "profile.updated": "Profil mis à jour",
});
Object.assign(operations.ur, {
  "Profile settings": "پروفائل ترتیبات",
  "Update your personal information and photo.":
    "اپنی ذاتی معلومات اور تصویر اپ ڈیٹ کریں۔",
  "Change photo": "تصویر تبدیل کریں",
  Phone: "فون",
  Language: "زبان",
  "Log out": "لاگ آؤٹ",
  "Choose a PNG, JPEG, or WebP under 1 MB.":
    "ایک میگا بائٹ سے کم PNG، JPEG یا WebP تصویر منتخب کریں۔",
  "profile.updated": "پروفائل اپ ڈیٹ ہو گیا",
});
Object.assign(operations.en, {
  COMMUNICATION: "COMMUNICATION",
  Messages: "Messages",
  Meetings: "Meetings",
  "AI chat": "AI chat",
  "Real-time messages, support requests and complaints.":
    "Real-time messages, support requests and complaints.",
  "Schedule and manage secure meetings.":
    "Schedule and manage secure meetings.",
  "Ask Phynxa AI for help with your workspace.":
    "Ask Phynxa AI for help with your workspace.",
});
Object.assign(operations.ar, {
  COMMUNICATION: "التواصل",
  Messages: "الرسائل",
  Meetings: "الاجتماعات",
  "AI chat": "محادثة الذكاء الاصطناعي",
  "Real-time messages, support requests and complaints.":
    "رسائل فورية وطلبات دعم وشكاوى.",
  "Schedule and manage secure meetings.": "جدولة الاجتماعات الآمنة وإدارتها.",
  "Ask Phynxa AI for help with your workspace.":
    "اطلب المساعدة من ذكاء Phynxa لمساحة عملك.",
});
Object.assign(operations.fr, {
  COMMUNICATION: "COMMUNICATION",
  Messages: "Messages",
  Meetings: "Réunions",
  "AI chat": "Chat IA",
  "Real-time messages, support requests and complaints.":
    "Messages en temps réel, demandes d’assistance et réclamations.",
  "Schedule and manage secure meetings.":
    "Planifiez et gérez des réunions sécurisées.",
  "Ask Phynxa AI for help with your workspace.":
    "Demandez de l’aide à l’IA Phynxa pour votre espace de travail.",
});
Object.assign(operations.ur, {
  COMMUNICATION: "رابطہ",
  Messages: "پیغامات",
  Meetings: "میٹنگز",
  "AI chat": "اے آئی چیٹ",
  "Real-time messages, support requests and complaints.":
    "ریئل ٹائم پیغامات، سپورٹ درخواستیں اور شکایات۔",
  "Schedule and manage secure meetings.": "محفوظ میٹنگز شیڈول اور منظم کریں۔",
  "Ask Phynxa AI for help with your workspace.":
    "اپنے ورک اسپیس کے لیے Phynxa AI سے مدد لیں۔",
});
Object.assign(operations.en, {
  "User requests": "User requests",
  "Requests received during the last 7 days":
    "Requests received during the last 7 days",
  "Unable to process this image.": "Unable to process this image.",
});
Object.assign(operations.ar, {
  "User requests": "طلبات المستخدمين",
  "Requests received during the last 7 days":
    "الطلبات المستلمة خلال آخر 7 أيام",
  "Unable to process this image.": "تعذر معالجة هذه الصورة.",
});
Object.assign(operations.fr, {
  "User requests": "Demandes des utilisateurs",
  "Requests received during the last 7 days":
    "Demandes reçues au cours des 7 derniers jours",
  "Unable to process this image.": "Impossible de traiter cette image.",
});
Object.assign(operations.ur, {
  "User requests": "صارف کی درخواستیں",
  "Requests received during the last 7 days":
    "گزشتہ 7 دنوں میں موصول ہونے والی درخواستیں",
  "Unable to process this image.": "اس تصویر پر کارروائی نہیں ہو سکی۔",
});
const adminWorkspaceTranslations: Record<Language, Record<string, string>> = {
  en: {
    "Company workspace":"Company workspace","Good day":"Good day","Manage your customers, team and daily service operations.":"Manage your customers, team and daily service operations.","Add customer":"Add customer","Open applications":"Open applications","Company balance":"Company balance","Live team assignments":"Live team assignments","active requests":"active requests","Manage your company team and workload.":"Manage your company team and workload.","Manage customers owned by your company.":"Manage customers owned by your company.","Add agent":"Add agent","Assigned agent":"Assigned agent","Last login":"Last login","Actions":"Actions","Unassigned":"Unassigned","Suspend":"Suspend","Activate":"Activate","Temporary password":"Temporary password","Choose and price the services your company provides.":"Choose and price the services your company provides.","Assign agents and track every customer request.":"Assign agents and track every customer request.","Review customer documents in your company.":"Review customer documents in your company.","Company cash, wallet and gateway activity.":"Company cash, wallet and gateway activity.","Update your company contact and workspace details.":"Update your company contact and workspace details.","Company name":"Company name","Country code":"Country code","Settings saved":"Settings saved"
  },
  ar: {
    "Company workspace":"مساحة عمل الشركة","Good day":"مرحباً","Manage your customers, team and daily service operations.":"إدارة العملاء والفريق وعمليات الخدمات اليومية.","Add customer":"إضافة عميل","Open applications":"الطلبات المفتوحة","Company balance":"رصيد الشركة","Live team assignments":"مهام الفريق المباشرة","active requests":"طلبات نشطة","Manage your company team and workload.":"إدارة فريق الشركة وحجم العمل.","Manage customers owned by your company.":"إدارة عملاء شركتك.","Add agent":"إضافة وكيل","Assigned agent":"الوكيل المعين","Last login":"آخر دخول","Actions":"الإجراءات","Unassigned":"غير معين","Suspend":"تعليق","Activate":"تفعيل","Temporary password":"كلمة مرور مؤقتة","Choose and price the services your company provides.":"اختر خدمات شركتك وحدد أسعارها.","Assign agents and track every customer request.":"عيّن الوكلاء وتابع كل طلب.","Review customer documents in your company.":"مراجعة مستندات العملاء.","Company cash, wallet and gateway activity.":"حركة النقد والمحفظة وبوابة الدفع.","Update your company contact and workspace details.":"تحديث بيانات الشركة ومساحة العمل.","Company name":"اسم الشركة","Country code":"رمز الدولة","Settings saved":"تم حفظ الإعدادات"
  },
  fr: {
    "Company workspace":"Espace entreprise","Good day":"Bonjour","Manage your customers, team and daily service operations.":"Gérez vos clients, votre équipe et les opérations quotidiennes.","Add customer":"Ajouter un client","Open applications":"Demandes ouvertes","Company balance":"Solde de l’entreprise","Live team assignments":"Affectations en direct","active requests":"demandes actives","Manage your company team and workload.":"Gérez l’équipe et sa charge de travail.","Manage customers owned by your company.":"Gérez les clients de votre entreprise.","Add agent":"Ajouter un agent","Assigned agent":"Agent assigné","Last login":"Dernière connexion","Actions":"Actions","Unassigned":"Non assigné","Suspend":"Suspendre","Activate":"Activer","Temporary password":"Mot de passe temporaire","Choose and price the services your company provides.":"Choisissez et tarifez les services proposés.","Assign agents and track every customer request.":"Assignez les agents et suivez chaque demande.","Review customer documents in your company.":"Consultez les documents des clients.","Company cash, wallet and gateway activity.":"Activité caisse, portefeuille et passerelle.","Update your company contact and workspace details.":"Mettez à jour les informations de l’entreprise.","Company name":"Nom de l’entreprise","Country code":"Code pays","Settings saved":"Paramètres enregistrés"
  },
  ur: {
    "Company workspace":"کمپنی ورک اسپیس","Good day":"خوش آمدید","Manage your customers, team and daily service operations.":"اپنے صارفین، ٹیم اور روزمرہ خدمات کا انتظام کریں۔","Add customer":"صارف شامل کریں","Open applications":"کھلی درخواستیں","Company balance":"کمپنی بیلنس","Live team assignments":"ٹیم کی موجودہ ذمہ داریاں","active requests":"فعال درخواستیں","Manage your company team and workload.":"کمپنی ٹیم اور کام کا انتظام کریں۔","Manage customers owned by your company.":"اپنی کمپنی کے صارفین کا انتظام کریں۔","Add agent":"ایجنٹ شامل کریں","Assigned agent":"مقررہ ایجنٹ","Last login":"آخری لاگ اِن","Actions":"اقدامات","Unassigned":"غیر مقرر","Suspend":"معطل کریں","Activate":"فعال کریں","Temporary password":"عارضی پاس ورڈ","Choose and price the services your company provides.":"کمپنی کی خدمات منتخب کریں اور قیمت مقرر کریں۔","Assign agents and track every customer request.":"ایجنٹ مقرر کریں اور ہر درخواست ٹریک کریں۔","Review customer documents in your company.":"صارفین کی دستاویزات کا جائزہ لیں۔","Company cash, wallet and gateway activity.":"نقد، والٹ اور گیٹ وے سرگرمی۔","Update your company contact and workspace details.":"کمپنی کی معلومات اپ ڈیٹ کریں۔","Company name":"کمپنی کا نام","Country code":"ملک کا کوڈ","Settings saved":"ترتیبات محفوظ ہو گئیں"
  }
};
for (const language of Object.keys(adminWorkspaceTranslations) as Language[]) Object.assign(operations[language], adminWorkspaceTranslations[language]);

// These labels are shared by routed pages, dialogs, tables and form controls.
// Keeping them here also lets legacy screens (which still contain literal English
// copy) use the same translations as screens that call t() directly.
const sharedUiTranslations: Record<Language, Record<string, string>> = {
  en: {},
  ar: {
    "Settings": "الإعدادات", "Save changes": "حفظ التغييرات", "Save": "حفظ", "Cancel": "إلغاء", "Close": "إغلاق",
    "Search": "بحث", "Search...": "بحث...", "Loading...": "جارٍ التحميل...", "No data found": "لا توجد بيانات",
    "Name": "الاسم", "Email": "البريد الإلكتروني", "Phone": "الهاتف", "Status": "الحالة", "Actions": "الإجراءات",
    "Date": "التاريخ", "Amount": "المبلغ", "Type": "النوع", "Reference ID": "الرقم المرجعي", "Payment method": "طريقة الدفع",
    "Profile Information": "معلومات الملف الشخصي", "First name": "الاسم الأول", "Last name": "اسم العائلة",
    "Mobile Number": "رقم الجوال", "WhatsApp Number": "رقم واتساب", "Language": "اللغة",
    "Notification Settings": "إعدادات الإشعارات", "WhatsApp Notifications": "إشعارات واتساب",
    "Document Expiry Reminders": "تذكيرات انتهاء المستندات", "Service Updates": "تحديثات الخدمات",
    "Agent Assignment Alerts": "تنبيهات تعيين الوكيل", "Settings saved successfully.": "تم حفظ الإعدادات بنجاح.",
    "Your Wallet Balance": "رصيد محفظتك", "Your available wallet balance": "رصيد محفظتك المتاح", "Add Funds": "إضافة رصيد",
    "Transaction History": "سجل المعاملات", "Search transactions...": "البحث في المعاملات...", "Current Balance": "الرصيد الحالي",
    "Recharge Wallet": "شحن المحفظة", "Choose Recharge Amount": "اختر مبلغ الشحن", "Choose Payment Method": "اختر طريقة الدفع",
    "Pay with Online Card": "الدفع بالبطاقة عبر الإنترنت", "Pay via Bank Transfer": "الدفع عبر التحويل البنكي",
    "Upload payment receipt": "رفع إيصال الدفع", "Submit Receipt": "إرسال الإيصال", "Recharge Now": "اشحن الآن",
    "Bank Transfer Accounts": "حسابات التحويل البنكي", "Bank Transfer Reviews": "مراجعات التحويل البنكي",
    "Bank name": "اسم البنك", "Account holder name": "اسم صاحب الحساب", "Account number": "رقم الحساب", "IBAN": "رقم الآيبان",
    "SWIFT code": "رمز سويفت", "Payment instructions": "تعليمات الدفع", "Add bank account": "إضافة حساب بنكي",
    "Approve": "موافقة", "Decline": "رفض", "Enable": "تفعيل", "Disable": "تعطيل", "View receipt": "عرض الإيصال",
    "Messages": "الرسائل", "Meetings": "الاجتماعات", "AI chat": "محادثة الذكاء الاصطناعي", "Linked contacts": "جهات الاتصال المرتبطة",
    "Write a message...": "اكتب رسالة...", "New chat": "محادثة جديدة", "Documents": "المستندات", "Family & staff": "العائلة والموظفون",
    "Dashboard": "لوحة التحكم", "Our services": "خدماتنا", "My applications": "طلباتي", "Assigned agents": "الوكلاء المعينون",
    "Wallet": "المحفظة", "pending": "قيد الانتظار", "approved": "تمت الموافقة", "declined": "مرفوض", "completed": "مكتمل", "failed": "فشل"
  },
  fr: {
    "Settings": "Paramètres", "Save changes": "Enregistrer", "Save": "Enregistrer", "Cancel": "Annuler", "Close": "Fermer",
    "Search": "Rechercher", "Search...": "Rechercher...", "Loading...": "Chargement...", "No data found": "Aucune donnée trouvée",
    "Name": "Nom", "Email": "E-mail", "Phone": "Téléphone", "Status": "Statut", "Actions": "Actions",
    "Date": "Date", "Amount": "Montant", "Type": "Type", "Reference ID": "ID de référence", "Payment method": "Mode de paiement",
    "Profile Information": "Informations du profil", "First name": "Prénom", "Last name": "Nom de famille",
    "Mobile Number": "Numéro de téléphone", "WhatsApp Number": "Numéro WhatsApp", "Language": "Langue",
    "Notification Settings": "Paramètres de notification", "WhatsApp Notifications": "Notifications WhatsApp",
    "Document Expiry Reminders": "Rappels d’expiration des documents", "Service Updates": "Mises à jour des services",
    "Agent Assignment Alerts": "Alertes d’affectation d’agent", "Settings saved successfully.": "Paramètres enregistrés.",
    "Your Wallet Balance": "Solde de votre portefeuille", "Your available wallet balance": "Solde disponible", "Add Funds": "Ajouter des fonds",
    "Transaction History": "Historique des transactions", "Search transactions...": "Rechercher des transactions...", "Current Balance": "Solde actuel",
    "Recharge Wallet": "Recharger le portefeuille", "Choose Recharge Amount": "Choisir le montant", "Choose Payment Method": "Choisir le mode de paiement",
    "Pay with Online Card": "Payer par carte en ligne", "Pay via Bank Transfer": "Payer par virement bancaire",
    "Upload payment receipt": "Téléverser le reçu", "Submit Receipt": "Envoyer le reçu", "Recharge Now": "Recharger maintenant",
    "Bank Transfer Accounts": "Comptes de virement bancaire", "Bank Transfer Reviews": "Vérification des virements",
    "Bank name": "Nom de la banque", "Account holder name": "Titulaire du compte", "Account number": "Numéro de compte", "SWIFT code": "Code SWIFT",
    "Payment instructions": "Instructions de paiement", "Add bank account": "Ajouter un compte bancaire", "Approve": "Approuver", "Decline": "Refuser",
    "Enable": "Activer", "Disable": "Désactiver", "View receipt": "Voir le reçu", "Messages": "Messages", "Meetings": "Réunions",
    "AI chat": "Chat IA", "Linked contacts": "Contacts liés", "Write a message...": "Écrire un message...", "New chat": "Nouvelle discussion",
    "Documents": "Documents", "Family & staff": "Famille et personnel", "Dashboard": "Tableau de bord", "Our services": "Nos services",
    "My applications": "Mes demandes", "Assigned agents": "Agents assignés", "Wallet": "Portefeuille", "pending": "en attente",
    "approved": "approuvé", "declined": "refusé", "completed": "terminé", "failed": "échoué"
  },
  ur: {
    "Settings": "ترتیبات", "Save changes": "تبدیلیاں محفوظ کریں", "Save": "محفوظ کریں", "Cancel": "منسوخ کریں", "Close": "بند کریں",
    "Search": "تلاش", "Search...": "تلاش کریں...", "Loading...": "لوڈ ہو رہا ہے...", "No data found": "کوئی ڈیٹا نہیں ملا",
    "Name": "نام", "Email": "ای میل", "Phone": "فون", "Status": "حالت", "Actions": "اقدامات", "Date": "تاریخ",
    "Amount": "رقم", "Type": "قسم", "Reference ID": "حوالہ نمبر", "Payment method": "ادائیگی کا طریقہ",
    "Profile Information": "پروفائل کی معلومات", "First name": "پہلا نام", "Last name": "آخری نام", "Mobile Number": "موبائل نمبر",
    "WhatsApp Number": "واٹس ایپ نمبر", "Language": "زبان", "Notification Settings": "اطلاعات کی ترتیبات",
    "WhatsApp Notifications": "واٹس ایپ اطلاعات", "Document Expiry Reminders": "دستاویز کی میعاد کی یاد دہانی",
    "Service Updates": "سروس اپ ڈیٹس", "Agent Assignment Alerts": "ایجنٹ تفویض کے انتباہات", "Settings saved successfully.": "ترتیبات محفوظ ہو گئیں۔",
    "Your Wallet Balance": "آپ کا والیٹ بیلنس", "Your available wallet balance": "دستیاب والیٹ بیلنس", "Add Funds": "رقم شامل کریں",
    "Transaction History": "لین دین کی تاریخ", "Search transactions...": "لین دین تلاش کریں...", "Current Balance": "موجودہ بیلنس",
    "Recharge Wallet": "والیٹ ری چارج کریں", "Choose Recharge Amount": "ری چارج رقم منتخب کریں", "Choose Payment Method": "ادائیگی کا طریقہ منتخب کریں",
    "Pay with Online Card": "آن لائن کارڈ سے ادائیگی", "Pay via Bank Transfer": "بینک ٹرانسفر سے ادائیگی",
    "Upload payment receipt": "ادائیگی کی رسید اپ لوڈ کریں", "Submit Receipt": "رسید جمع کریں", "Recharge Now": "ابھی ری چارج کریں",
    "Bank Transfer Accounts": "بینک ٹرانسفر اکاؤنٹس", "Bank Transfer Reviews": "بینک ٹرانسفر جائزے", "Bank name": "بینک کا نام",
    "Account holder name": "اکاؤنٹ ہولڈر کا نام", "Account number": "اکاؤنٹ نمبر", "SWIFT code": "سوئفٹ کوڈ",
    "Payment instructions": "ادائیگی کی ہدایات", "Add bank account": "بینک اکاؤنٹ شامل کریں", "Approve": "منظور کریں", "Decline": "مسترد کریں",
    "Enable": "فعال کریں", "Disable": "غیر فعال کریں", "View receipt": "رسید دیکھیں", "Messages": "پیغامات", "Meetings": "میٹنگز",
    "AI chat": "اے آئی چیٹ", "Linked contacts": "منسلک رابطے", "Write a message...": "پیغام لکھیں...", "New chat": "نئی چیٹ",
    "Documents": "دستاویزات", "Family & staff": "خاندان اور عملہ", "Dashboard": "ڈیش بورڈ", "Our services": "ہماری خدمات",
    "My applications": "میری درخواستیں", "Assigned agents": "تفویض شدہ ایجنٹس", "Wallet": "والیٹ", "pending": "زیر التوا",
    "approved": "منظور شدہ", "declined": "مسترد", "completed": "مکمل", "failed": "ناکام"
  }
};
Object.assign(sharedUiTranslations.ar, {
  "Family & Staff Management":"إدارة العائلة والموظفين", "Recently Added Members":"الأعضاء المضافون مؤخراً", "Member":"العضو", "Contact":"التواصل", "Services":"الخدمات", "Access":"الوصول",
  "Add New Member":"إضافة عضو جديد", "No family or staff members found.":"لم يتم العثور على أفراد عائلة أو موظفين.", "Profile Photo":"صورة الملف الشخصي",
  "Drag & drop or click to upload":"اسحب وأفلت أو انقر للرفع", "Account Access Settings":"إعدادات الوصول إلى الحساب", "View all":"عرض الكل",
  "Services available from your Phynxa company":"الخدمات المتاحة من شركة Phynxa", "My assigned agents":"الوكلاء المعينون لي", "Service agent":"وكيل الخدمة",
  "Staff members":"الموظفون", "My active services":"خدماتي النشطة", "No active applications.":"لا توجد طلبات نشطة.", "Documents expiring":"مستندات قاربت على الانتهاء",
  "Recent requests":"الطلبات الأخيرة", "Your latest service activity":"أحدث نشاط لخدماتك", "Service":"الخدمة", "Agent":"الوكيل", "Updated":"آخر تحديث",
  "Your agents":"وكلاؤك", "People handling your services":"الأشخاص المسؤولون عن خدماتك", "Request New Service":"طلب خدمة جديدة", "Select service...":"اختر خدمة...",
  "Select sub service...":"اختر خدمة فرعية...", "Optional":"اختياري", "Request submitted successfully":"تم إرسال الطلب بنجاح", "New service request":"طلب خدمة جديد",
  "Upload supporting documents":"رفع المستندات الداعمة", "Request summary":"ملخص الطلب", "Main service":"الخدمة الرئيسية", "Sub-service":"الخدمة الفرعية",
  "Beneficiary":"المستفيد", "Workflow":"سير العمل", "Document":"المستند", "Total quotation":"إجمالي عرض السعر", "Submit request":"إرسال الطلب",
  "Application":"الطلب", "Submitted":"تاريخ الإرسال", "Quoted total":"إجمالي عرض السعر", "Government fee":"الرسوم الحكومية", "Company fee":"رسوم الشركة",
  "Service Name":"اسم الخدمة", "Assigned Agent":"الوكيل المعين", "Requested For":"مطلوبة لـ", "Me":"أنا", "No assigned services yet.":"لا توجد خدمات معينة بعد.",
  "Upload Document":"رفع مستند", "Upload Documents":"رفع المستندات", "Images and PDF files supported":"يدعم الصور وملفات PDF", "My Documents":"مستنداتي",
  "Uploaded Documents":"المستندات المرفوعة", "Document Type":"نوع المستند", "Document Number":"رقم المستند", "Expiry Date":"تاريخ الانتهاء", "Days Left":"الأيام المتبقية",
  "AI Source":"مصدر الذكاء الاصطناعي", "No documents uploaded yet.":"لم يتم رفع مستندات بعد.", "Done":"تم", "Receipt Submitted":"تم إرسال الإيصال",
  "Secure Card Payment":"دفع آمن بالبطاقة", "Enter Your Card Details":"أدخل بيانات بطاقتك", "Cancel And Go Back":"إلغاء والعودة"
});
Object.assign(sharedUiTranslations.fr, {
  "Family & Staff Management":"Gestion de la famille et du personnel", "Recently Added Members":"Membres ajoutés récemment", "Member":"Membre", "Contact":"Contact", "Services":"Services", "Access":"Accès",
  "Add New Member":"Ajouter un membre", "No family or staff members found.":"Aucun membre trouvé.", "Profile Photo":"Photo de profil", "Drag & drop or click to upload":"Glissez-déposez ou cliquez pour téléverser",
  "Account Access Settings":"Paramètres d’accès au compte", "View all":"Tout voir", "My assigned agents":"Mes agents assignés", "Service agent":"Agent de service", "Staff members":"Personnel",
  "My active services":"Mes services actifs", "No active applications.":"Aucune demande active.", "Documents expiring":"Documents arrivant à expiration", "Recent requests":"Demandes récentes",
  "Your latest service activity":"Votre activité de service récente", "Service":"Service", "Agent":"Agent", "Updated":"Mis à jour", "Your agents":"Vos agents",
  "People handling your services":"Personnes en charge de vos services", "Request New Service":"Demander un nouveau service", "Select service...":"Sélectionner un service...",
  "Select sub service...":"Sélectionner un sous-service...", "Optional":"Facultatif", "Request submitted successfully":"Demande envoyée avec succès", "New service request":"Nouvelle demande de service",
  "Upload supporting documents":"Téléverser les justificatifs", "Request summary":"Résumé de la demande", "Main service":"Service principal", "Sub-service":"Sous-service",
  "Beneficiary":"Bénéficiaire", "Workflow":"Processus", "Document":"Document", "Total quotation":"Devis total", "Submit request":"Envoyer la demande", "Application":"Demande",
  "Submitted":"Envoyée", "Quoted total":"Devis total", "Government fee":"Frais gouvernementaux", "Company fee":"Frais de l’entreprise", "Service Name":"Nom du service",
  "Assigned Agent":"Agent assigné", "Requested For":"Demandé pour", "Me":"Moi", "No assigned services yet.":"Aucun service assigné.", "Upload Document":"Téléverser un document",
  "Upload Documents":"Téléverser des documents", "Images and PDF files supported":"Images et fichiers PDF acceptés", "My Documents":"Mes documents", "Uploaded Documents":"Documents téléversés",
  "Document Type":"Type de document", "Document Number":"Numéro du document", "Expiry Date":"Date d’expiration", "Days Left":"Jours restants", "AI Source":"Source IA",
  "No documents uploaded yet.":"Aucun document téléversé.", "Done":"Terminé", "Receipt Submitted":"Reçu envoyé", "Secure Card Payment":"Paiement sécurisé par carte",
  "Enter Your Card Details":"Saisissez les informations de votre carte", "Cancel And Go Back":"Annuler et revenir"
});
Object.assign(sharedUiTranslations.ur, {
  "Family & Staff Management":"خاندان اور عملے کا انتظام", "Recently Added Members":"حال ہی میں شامل کیے گئے اراکین", "Member":"رکن", "Contact":"رابطہ", "Services":"خدمات", "Access":"رسائی",
  "Add New Member":"نیا رکن شامل کریں", "No family or staff members found.":"کوئی خاندانی یا عملے کا رکن نہیں ملا۔", "Profile Photo":"پروفائل تصویر",
  "Drag & drop or click to upload":"اپ لوڈ کرنے کے لیے ڈریگ کریں یا کلک کریں", "Account Access Settings":"اکاؤنٹ رسائی کی ترتیبات", "View all":"سب دیکھیں",
  "My assigned agents":"میرے تفویض شدہ ایجنٹس", "Service agent":"سروس ایجنٹ", "Staff members":"عملے کے اراکین", "My active services":"میری فعال خدمات",
  "No active applications.":"کوئی فعال درخواست نہیں۔", "Documents expiring":"میعاد ختم ہونے والی دستاویزات", "Recent requests":"حالیہ درخواستیں", "Your latest service activity":"آپ کی تازہ سروس سرگرمی",
  "Service":"سروس", "Agent":"ایجنٹ", "Updated":"اپ ڈیٹ", "Your agents":"آپ کے ایجنٹس", "People handling your services":"آپ کی خدمات سنبھالنے والے افراد",
  "Request New Service":"نئی سروس کی درخواست", "Select service...":"سروس منتخب کریں...", "Select sub service...":"ذیلی سروس منتخب کریں...", "Optional":"اختیاری",
  "Request submitted successfully":"درخواست کامیابی سے جمع ہو گئی", "New service request":"نئی سروس درخواست", "Upload supporting documents":"معاون دستاویزات اپ لوڈ کریں",
  "Request summary":"درخواست کا خلاصہ", "Main service":"مرکزی سروس", "Sub-service":"ذیلی سروس", "Beneficiary":"مستفید", "Workflow":"کام کا بہاؤ",
  "Document":"دستاویز", "Total quotation":"کل کوٹیشن", "Submit request":"درخواست جمع کریں", "Application":"درخواست", "Submitted":"جمع شدہ", "Quoted total":"کل کوٹیشن",
  "Government fee":"سرکاری فیس", "Company fee":"کمپنی فیس", "Service Name":"سروس کا نام", "Assigned Agent":"تفویض شدہ ایجنٹ", "Requested For":"درخواست برائے",
  "Me":"میں", "No assigned services yet.":"ابھی کوئی سروس تفویض نہیں۔", "Upload Document":"دستاویز اپ لوڈ کریں", "Upload Documents":"دستاویزات اپ لوڈ کریں",
  "Images and PDF files supported":"تصاویر اور PDF فائلیں قابل قبول ہیں", "My Documents":"میری دستاویزات", "Uploaded Documents":"اپ لوڈ شدہ دستاویزات",
  "Document Type":"دستاویز کی قسم", "Document Number":"دستاویز نمبر", "Expiry Date":"میعاد ختم ہونے کی تاریخ", "Days Left":"باقی دن", "AI Source":"اے آئی ماخذ",
  "No documents uploaded yet.":"ابھی کوئی دستاویز اپ لوڈ نہیں ہوئی۔", "Done":"مکمل", "Receipt Submitted":"رسید جمع ہو گئی", "Secure Card Payment":"محفوظ کارڈ ادائیگی",
  "Enter Your Card Details":"اپنے کارڈ کی تفصیلات درج کریں", "Cancel And Go Back":"منسوخ کر کے واپس جائیں"
});
Object.assign(sharedUiTranslations.ar,{"All statuses":"كل الحالات","All types":"كل الأنواع","All methods":"كل الطرق","Income":"إيداع","Payment":"دفع","Refund":"استرداد","From date":"من تاريخ","To date":"إلى تاريخ","Clear filters":"مسح الفلاتر","transactions":"معاملات","No transactions match these filters.":"لا توجد معاملات تطابق هذه الفلاتر.","Export to Excel":"تصدير إلى Excel","Filter transactions":"تصفية المعاملات","bank_transfer":"تحويل بنكي","gateway":"بطاقة إلكترونية","cancelled":"ملغى"});
Object.assign(sharedUiTranslations.fr,{"All statuses":"Tous les statuts","All types":"Tous les types","All methods":"Tous les modes","Income":"Crédit","Payment":"Paiement","Refund":"Remboursement","From date":"Date de début","To date":"Date de fin","Clear filters":"Effacer les filtres","transactions":"transactions","No transactions match these filters.":"Aucune transaction ne correspond à ces filtres.","Export to Excel":"Exporter vers Excel","Filter transactions":"Filtrer les transactions","bank_transfer":"Virement bancaire","gateway":"Carte en ligne","cancelled":"annulé"});
Object.assign(sharedUiTranslations.ur,{"All statuses":"تمام حالتیں","All types":"تمام اقسام","All methods":"تمام طریقے","Income":"آمدنی","Payment":"ادائیگی","Refund":"رقم واپسی","From date":"شروع کی تاریخ","To date":"آخری تاریخ","Clear filters":"فلٹر صاف کریں","transactions":"لین دین","No transactions match these filters.":"ان فلٹرز سے کوئی لین دین نہیں ملا۔","Export to Excel":"Excel میں برآمد کریں","Filter transactions":"لین دین فلٹر کریں","bank_transfer":"بینک ٹرانسفر","gateway":"آن لائن کارڈ","cancelled":"منسوخ"});
for (const language of Object.keys(sharedUiTranslations) as Language[]) Object.assign(operations[language], sharedUiTranslations[language]);
const Context = createContext<{
  language: Language;
  setLanguage: (l: Language) => void;
  t: (key: string) => string;
}>({ language: "en", setLanguage: () => {}, t: (k) => k });

const originalText = new WeakMap<Text, string>();
const lastLocalizedText = new WeakMap<Text, string>();
const originalAttributes = new WeakMap<Element, Map<string, string>>();

function translateLegacyDom(root: Node, language: Language) {
  const translate = (value: string) => operations[language][value] || messages[language][value] || value;
  const translateTextNode = (node: Text) => {
    const parent = node.parentElement;
    if (!parent || ["SCRIPT", "STYLE", "NOSCRIPT"].includes(parent.tagName)) return;
    // React may reuse a Text node when API data changes. Keep that new value as
    // its source, but do not mistake our own localization mutation for new copy.
    const lastLocalized = lastLocalizedText.get(node);
    if (!originalText.has(node) || (lastLocalized !== undefined && node.data !== lastLocalized)) {
      originalText.set(node, node.data);
    }
    const source = originalText.get(node) || "";
    const trimmed = source.trim();
    if (!trimmed) return;
    const localized = translate(trimmed);
    const next = localized === trimmed ? source : source.replace(trimmed, localized);
    lastLocalizedText.set(node, next);
    // Assigning identical text still emits a characterData mutation in browsers,
    // so this guard is required to prevent an endless MutationObserver loop.
    if (node.data !== next) node.data = next;
  };
  const translateElement = (element: Element) => {
    const attributes = ["placeholder", "title", "aria-label"];
    let originals = originalAttributes.get(element);
    if (!originals) {
      originals = new Map();
      originalAttributes.set(element, originals);
    }
    for (const attribute of attributes) {
      if (!element.hasAttribute(attribute)) continue;
      if (!originals.has(attribute)) originals.set(attribute, element.getAttribute(attribute) || "");
      element.setAttribute(attribute, translate(originals.get(attribute) || ""));
    }
  };
  if (root.nodeType === Node.TEXT_NODE) translateTextNode(root as Text);
  if (root.nodeType === Node.ELEMENT_NODE) translateElement(root as Element);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) translateTextNode(node as Text);
    else translateElement(node as Element);
    node = walker.nextNode();
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(
    () => (localStorage.getItem("phynxa_language") as Language) || "en",
  );
  const setLanguage = (l: Language) => {
    localStorage.setItem("phynxa_language", l);
    setLanguageState(l);
  };
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = ["ar", "ur"].includes(language)
      ? "rtl"
      : "ltr";
  }, [language]);
  useEffect(() => {
    translateLegacyDom(document.body, language);
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        mutation.addedNodes.forEach((node) => translateLegacyDom(node, language));
        if (mutation.type === "characterData") translateLegacyDom(mutation.target, language);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [language]);
  return (
    <Context.Provider
      value={{
        language,
        setLanguage,
        t: (key) =>
          operations[language][key] ||
          messages[language][key] ||
          operations.en[key] ||
          messages.en[key] ||
          key,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useI18n = () => useContext(Context);
