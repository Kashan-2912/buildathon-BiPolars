export type FarmerLang = "ur" | "en";

export interface CropOption {
  id: string;
  ur: string;
  en: string;
}

export const CROP_OPTIONS: CropOption[] = [
  { id: "rice", ur: "چاول", en: "Rice" },
  { id: "cotton", ur: "کپاس", en: "Cotton" },
  { id: "sugarcane", ur: "گنا", en: "Sugarcane" },
  { id: "maize", ur: "مکئی", en: "Maize" },
  { id: "wheat", ur: "گندم", en: "Wheat" },
];

export interface QuickSamplePlot {
  code: string;
  title: Record<FarmerLang, string>;
  meta: Record<FarmerLang, string>;
  note: Record<FarmerLang, string>;
  text: string;
}

export const QUICK_SAMPLE_PLOTS: QuickSamplePlot[] = [
  {
    code: "RJ-99",
    title: {
      ur: "راجن پور، پنجاب (RJ-99)",
      en: "Rajanpur, Punjab (RJ-99)",
    },
    meta: {
      ur: "کپاس · 2022-08-24",
      en: "Cotton · 2022-08-24",
    },
    note: {
      ur: "اگست 2022 سیلاب کی فوری سیٹلائٹ جانچ",
      en: "Aug 2022 flood live check",
    },
    text: "Plot RJ-99 at 29.22, 70.42 in Rajanpur, cotton crop flooded on 24 August 2022",
  },
  {
    code: "MEHAR-01",
    title: {
      ur: "میہڑ / دادو، سندھ (MEHAR-01)",
      en: "Mehar / Dadu, Sindh (MEHAR-01)",
    },
    meta: {
      ur: "چاول · 2022-08-26",
      en: "Rice · 2022-08-26",
    },
    note: {
      ur: "اگست 2022 چاول کے کھیت کی جانچ",
      en: "Aug 2022 rice flood check",
    },
    text: "Plot MEHAR-01 at 27.18, 67.78 in Dadu Sindh, rice crop flooded on 26 August 2022",
  },
  {
    code: "KASUR-01",
    title: {
      ur: "قصور / ستلج، پنجاب (KASUR-01)",
      en: "Kasur / Sutlej, Punjab (KASUR-01)",
    },
    meta: {
      ur: "چاول · 2025-08-28",
      en: "Rice · 2025-08-28",
    },
    note: {
      ur: "اگست 2025 ستلج مون سون جانچ",
      en: "Aug 2025 Sutlej flood check",
    },
    text: "Plot KASUR-01 at 31.02, 74.52 in Kasur, rice crop flooded on 28 August 2025",
  },
];

const STATUS_LABELS: Record<string, Record<FarmerLang, string>> = {
  DRAFT: { ur: "ابتدائی مسودہ", en: "Draft" },
  NEEDS_INFO: { ur: "مزید معلومات درکار", en: "Needs info" },
  AWAITING_CONFIRM: { ur: "تصدیق کا منتظر", en: "Awaiting confirm" },
  ANALYZING: { ur: "سیٹلائٹ جانچ جاری", en: "Analyzing" },
  AWAITING_HUMAN: { ur: "افسر کے زیرِ غور", en: "Under review" },
  FIELD_DISPATCH: { ur: "فیلڈ سروے طے", en: "Field visit" },
  APPROVED: { ur: "منظور شدہ", en: "Approved" },
  REJECTED: { ur: "مسترد", en: "Rejected" },
  CLOSED: { ur: "مکمل", en: "Completed" },
  DECIDED: { ur: "مکمل", en: "Completed" },
  PARKED: { ur: "روکا گیا", en: "Parked" },
};

const ROUTE_LABELS: Record<string, Record<FarmerLang, string>> = {
  FAST_TRACK: { ur: "تیز رفتار منظوری", en: "Fast-track" },
  STANDARD_REVIEW: { ur: "معیاری جانچ", en: "Standard review" },
  FIELD_VERIFICATION: { ur: "فیلڈ تصدیق", en: "Field verification" },
  PARKED: { ur: "عارضی طور پر رکا ہوا", en: "Parked" },
};

export function translateStatus(status: string, lang: FarmerLang): string {
  return STATUS_LABELS[status]?.[lang] ?? status;
}

export function translateClaimDisplayStatus(
  status: string,
  finalDecision: string | null | undefined,
  lang: FarmerLang
): string {
  if (finalDecision === "approve") {
    return lang === "ur" ? "منظور · مکمل" : "Approved · Completed";
  }
  if (finalDecision === "reject") {
    return lang === "ur" ? "مسترد · مکمل" : "Rejected · Completed";
  }
  return translateStatus(status, lang);
}

export function translateRoute(
  route: string | null | undefined,
  lang: FarmerLang
): string {
  if (!route) return FARMER_COPY[lang].summary.pendingValue;
  return ROUTE_LABELS[route]?.[lang] ?? route;
}

export function translateCrop(
  crop: string | null | undefined,
  lang: FarmerLang
): string {
  if (!crop) return "";
  const lower = crop.toLowerCase();
  const match = CROP_OPTIONS.find((c) => c.id === lower);
  if (match) return match[lang];
  return crop;
}

export interface FarmerCopyShape {
  header: {
    brandTitle: string;
    brandShort: string;
    brandBadge: string;
    loadingAccount: string;
    notifications: string;
    signOut: string;
  };
  auth: {
    badge: string;
    signupTitle: string;
    loginTitle: string;
    signupSubtitle: string;
    loginSubtitle: string;
    tabSignup: string;
    tabLogin: string;
    nameLabel: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    phoneHint: string;
    pinLabel: string;
    pinPlaceholder: string;
    pinHint: string;
    submitSignup: string;
    submitLogin: string;
    highlights: [string, string, string];
    errName: string;
    errPhone: string;
    errPin: string;
    errFailed: string;
  };
  notifications: {
    popoverTitle: (count: number) => string;
    markAllRead: string;
    empty: string;
    bannerTitle: (claimCode: string) => string;
    moreCount: (count: number) => string;
    openClaim: string;
    dismiss: string;
  };
  chat: {
    assistantTitle: string;
    assistantSubtitleIdle: string;
    newBtn: string;
    underAdjusterReview: string;
    showSecondaryTranslation: string;
    hideSecondaryTranslation: string;
    emptyTitle: string;
    emptyBody: string;
    emptyChips: [string, string, string];
    runningSample: (label?: string) => string;
    thinking: string;
    confirmYes: string;
    confirmEdit: string;
    correctionTemplate: (plot: string, crop: string, date: string) => string;
    recordingActive: string;
    voiceChip: (kb: number) => string;
    removeVoice: string;
    removePhoto: string;
    removeGps: string;
    recordTitle: string;
    stopRecordTitle: string;
    photoTitle: string;
    gpsTitle: string;
    composerPlaceholder: string;
    send: string;
    sending: string;
  };
  errors: {
    micUnavailable: string;
    emptyInput: string;
    submitFailed: string;
    photoFailed: string;
    messageFailed: string;
    processFailed: string;
    tenancyNeedClaim: string;
    tenancyFailed: string;
    quickRunFailed: string;
    agentPaused: string;
  };
  summary: {
    title: string;
    empty: string;
    claimCode: string;
    plot: string;
    crop: string;
    lossDate: string;
    route: string;
    missingValue: string;
    pendingValue: string;
    attachLease: string;
  };
  quickActions: {
    tabPicker: string;
    tabSamples: string;
    searchPlaceholder: string;
    togglePlotList: string;
    noMatchingPlots: string;
    badgePlot: string;
    badgeDistrict: string;
    anyCrop: string;
    cropPrefix: string;
    cropLabel: string;
    floodDateLabel: string;
    sendClaim: string;
    addToChat: string;
    clearSelection: string;
    samplesHint: string;
    autoDossier: string;
    run: string;
  };
  claims: {
    title: (count: number) => string;
    newClaim: string;
    empty: string;
    pendingCrop: string;
    pendingDate: string;
  };
}

export const FARMER_COPY: Record<FarmerLang, FarmerCopyShape> = {
  ur: {
    header: {
      brandTitle: "کسان سیلاب کلیم پورٹل",
      brandShort: "کسان پورٹل",
      brandBadge: "سیٹلائٹ کلیم اسسٹنٹ",
      loadingAccount: "آپ کا کسان اکاؤنٹ لوڈ ہو رہا ہے...",
      notifications: "اطلاعات",
      signOut: "لاگ آؤٹ",
    },
    auth: {
      badge: "کسان سیلاب کلیم پورٹل",
      signupTitle: "نیا کسان اکاؤنٹ بنائیں",
      loginTitle: "اپنے موبائل نمبر سے لاگ اِن کریں",
      signupSubtitle:
        "اپنا پورا نام، 11 ہندسوں کا پاکستانی موبائل نمبر اور 4 ہندسوں کا پن درج کریں۔",
      loginSubtitle:
        "اپنا رجسٹرڈ 11 ہندسوں کا موبائل نمبر اور 4 ہندسوں کا پن درج کریں۔",
      tabSignup: "نیا اکاؤنٹ",
      tabLogin: "لاگ اِن",
      nameLabel: "آپ کا پورا نام",
      namePlaceholder: "محمد بلال",
      phoneLabel: "موبائل نمبر",
      phonePlaceholder: "03001234567",
      phoneHint: "11 ہندسے · 03XXXXXXXXX",
      pinLabel: "4 ہندسوں کا پن",
      pinPlaceholder: "1234",
      pinHint: "بالکل 4 ہندسے",
      submitSignup: "کسان اکاؤنٹ بنائیں",
      submitLogin: "لاگ اِن کریں",
      highlights: [
        "اردو آواز اور تحریر",
        "سیٹلائٹ ریڈار تصدیق",
        "فوری کلیم اپڈیٹس",
      ],
      errName: "براہ کرم اپنا پورا نام درج کریں (2 سے 60 حروف)۔",
      errPhone:
        "03 سے شروع ہونے والا درست 11 ہندسوں کا پاکستانی موبائل نمبر درج کریں (مثلاً 03001234567)۔",
      errPin: "پن بالکل 4 ہندسوں کا ہونا ضروری ہے (مثلاً 1234)۔",
      errFailed: "اکاؤنٹ کی تصدیق نہیں ہو سکی۔ براہ کرم دوبارہ کوشش کریں۔",
    },
    notifications: {
      popoverTitle: (count) => `کلیم اپڈیٹس اور اطلاعات (${count})`,
      markAllRead: "سب پڑھے ہوئے نشان زد کریں",
      empty:
        "ابھی کوئی اطلاع نہیں ہے۔ جیسے ہی افسر آپ کے کلیم کی منظوری، جانچ یا کھیت کے معائنے کا فیصلہ کرے گا، آپ کو یہاں اطلاع ملے گی۔",
      bannerTitle: (claimCode) => `اطلاع · ${claimCode}`,
      moreCount: (count) => `+${count} مزید`,
      openClaim: "کلیم کھولیں",
      dismiss: "بند کریں",
    },
    chat: {
      assistantTitle: "کسان سیلاب کلیم اسسٹنٹ",
      assistantSubtitleIdle: "اردو آواز، تحریر اور کھیت کی تصاویر سے دعویٰ درج کریں",
      newBtn: "نیا کلیم",
      underAdjusterReview: "ایڈجسٹر کے زیرِ غور",
      showSecondaryTranslation: "انگریزی دکھائیں",
      hideSecondaryTranslation: "انگریزی چھپائیں",
      emptyTitle: "السلام علیکم! اپنی فصل کے سیلاب نقصان کی اطلاع بھیجیں",
      emptyBody:
        "اردو میں بول کر یا لکھ کر اپنا پلاٹ نمبر (مثلاً MZ-101)، فصل اور سیلاب کی تاریخ بتائیں — یا ساتھ والے پینل سے پلاٹ یا ضلع منتخب کریں۔",
      emptyChips: ["اردو آواز", "کھیت کی تصویر", "GPS لوکیشن"],
      runningSample: (label) =>
        label
          ? `${label} کی جانچ جاری ہے — سیٹلائٹ ریڈار اور ڈوزیئر تیار ہو رہا ہے...`
          : "کلیم کی جانچ اور سیٹلائٹ ڈوزیئر تیار ہو رہا ہے...",
      thinking: "سیٹلائٹ ریڈار اور کلیم کی تفصیل جانچی جا رہی ہے...",
      confirmYes: "جی ہاں، درست ہے",
      confirmEdit: "درست کریں",
      correctionTemplate: (plot, crop, date) =>
        `تصحیح: پلاٹ ${plot}، فصل ${crop}، تاریخ ${date}`,
      recordingActive: "آواز ریکارڈ ہو رہی ہے — مکمل ہونے پر روکیں",
      voiceChip: (kb) => `آواز ${kb} KB`,
      removeVoice: "ریکارڈ شدہ آواز ہٹائیں",
      removePhoto: "تصویر ہٹائیں",
      removeGps: "لوکیشن پن ہٹائیں",
      recordTitle: "اردو آواز ریکارڈ کریں",
      stopRecordTitle: "ریکارڈنگ روکیں",
      photoTitle: "کھیت کی تصاویر لگائیں",
      gpsTitle: "موجودہ GPS لوکیشن شامل کریں",
      composerPlaceholder: "پلاٹ نمبر، فصل اور سیلاب کی تاریخ لکھیں...",
      send: "بھیجیں",
      sending: "بھیجا جا رہا ہے...",
    },
    errors: {
      micUnavailable:
        "اس براؤزر میں مائیکروفون دستیاب نہیں۔ براہ کرم اردو یا انگریزی میں لکھیں یا نمونہ پلاٹ منتخب کریں۔",
      emptyInput:
        "براہ کرم پیغام لکھیں، آواز ریکارڈ کریں، لوکیشن لگائیں یا تصویر شامل کریں۔",
      submitFailed: "کلیم جمع کرانے میں مسئلہ پیش آیا۔",
      photoFailed: "تصویر اپ لوڈ نہیں ہو سکی۔",
      messageFailed: "پیغام بھیجا نہیں جا سکا۔",
      processFailed: "کلیم پر کارروائی نہیں ہو سکی۔",
      tenancyNeedClaim:
        "پہلے ابتدائی کلیم پیغام بھیجیں، پھر کرایہ نامہ / پٹہ منسلک کریں۔",
      tenancyFailed: "کرایہ نامہ اپ لوڈ نہیں ہو سکا۔",
      quickRunFailed: "کلیم چلانے میں مسئلہ پیش آیا۔",
      agentPaused:
        "کلیم کی خودکار سروس اس وقت دفتر کی جانب سے عارضی طور پر روکی گئی ہے۔ براہِ کرم کچھ دیر بعد دوبارہ کوشش کریں۔",
    },
    summary: {
      title: "موجودہ کلیم کا خلاصہ",
      empty: "ابھی کوئی فعال کلیم نہیں ہے۔ شروع کرنے کے لیے پیغام یا آواز بھیجیں۔",
      claimCode: "کلیم کوڈ",
      plot: "پلاٹ",
      crop: "فصل",
      lossDate: "نقصان کی تاریخ",
      route: "راؤٹ",
      missingValue: "نامکمل",
      pendingValue: "زیرِ التوا",
      attachLease: "کرایہ نامہ / پٹہ منسلک کریں (RAI-6)",
    },
    quickActions: {
      tabPicker: "پلاٹ اور ضلع",
      tabSamples: "نمونہ پلاٹس",
      searchPlaceholder: "ضلع یا پلاٹ تلاش کریں (دادو، MZ-101، چاول)...",
      togglePlotList: "پلاٹ فہرست کھولیں یا بند کریں",
      noMatchingPlots:
        "کوئی پلاٹ یا ضلع نہیں ملا۔ آپ چیٹ میں براہِ راست پلاٹ کوڈ لکھ سکتے ہیں۔",
      badgePlot: "پلاٹ",
      badgeDistrict: "ضلع",
      anyCrop: "کوئی بھی فصل",
      cropPrefix: "فصل:",
      cropLabel: "فصل",
      floodDateLabel: "سیلاب کی تاریخ (2022–2026)",
      sendClaim: "کلیم بھیجیں",
      addToChat: "چیٹ میں لکھیں",
      clearSelection: "انتخاب صاف کریں",
      samplesHint:
        "فوری سیٹلائٹ جانچ کے لیے کسی بھی تصدیق شدہ پلاٹ پر کلک کریں۔",
      autoDossier: "خودکار ڈوزیئر",
      run: "چلائیں",
    },
    claims: {
      title: (count) => `میرے کلیمز (${count})`,
      newClaim: "نیا کلیم",
      empty: "آپ کے جمع کرائے گئے کلیمز یہاں نظر آئیں گے۔",
      pendingCrop: "فصل نامکمل",
      pendingDate: "تاریخ نامکمل",
    },
  },
  en: {
    header: {
      brandTitle: "Farmer Flood Claim Portal",
      brandShort: "Farmer Portal",
      brandBadge: "Satellite Claim Assistant",
      loadingAccount: "Loading farmer account...",
      notifications: "Notifications",
      signOut: "Sign out",
    },
    auth: {
      badge: "Farmer Flood Claim Portal",
      signupTitle: "Create farmer account",
      loginTitle: "Sign in with your mobile number",
      signupSubtitle:
        "Enter your full name, 11-digit Pakistani mobile number, and 4-digit PIN.",
      loginSubtitle:
        "Enter your registered 11-digit mobile number and 4-digit PIN.",
      tabSignup: "Create account",
      tabLogin: "Sign in",
      nameLabel: "Full name",
      namePlaceholder: "Muhammad Bilal",
      phoneLabel: "Mobile number",
      phonePlaceholder: "03001234567",
      phoneHint: "11 digits · 03XXXXXXXXX",
      pinLabel: "4-digit PIN",
      pinPlaceholder: "1234",
      pinHint: "Exact 4 digits",
      submitSignup: "Create farmer account",
      submitLogin: "Sign in",
      highlights: [
        "Urdu voice & text",
        "Satellite radar check",
        "Live claim updates",
      ],
      errName: "Please enter your full name (2 to 60 letters).",
      errPhone:
        "Enter a valid 11-digit Pakistani mobile number starting with 03 (e.g. 03001234567).",
      errPin: "PIN must be exactly 4 numeric digits (e.g. 1234).",
      errFailed: "Authentication failed. Please try again.",
    },
    notifications: {
      popoverTitle: (count) => `Claim updates & alerts (${count})`,
      markAllRead: "Mark all read",
      empty:
        "No notifications yet. You will be alerted here as soon as an officer approves, reviews, or schedules a visit for your claim.",
      bannerTitle: (claimCode) => `Notification · ${claimCode}`,
      moreCount: (count) => `+${count} more`,
      openClaim: "Open claim",
      dismiss: "Dismiss",
    },
    chat: {
      assistantTitle: "Farmer Flood Claim Assistant",
      assistantSubtitleIdle: "Report crop flood damage via Urdu voice, text, or photos",
      newBtn: "New",
      underAdjusterReview: "Under adjuster review",
      showSecondaryTranslation: "Show Urdu",
      hideSecondaryTranslation: "Hide Urdu",
      emptyTitle: "Assalam-o-Alaikum! Report your crop flood damage",
      emptyBody:
        "Speak in Urdu or type any plot (for example MZ-101), crop, and flood date — or select a verified plot or district from the side panel.",
      emptyChips: ["Voice note", "Field photos", "GPS pin"],
      runningSample: (label) =>
        label
          ? `Running ${label} — analyzing satellite radar & building dossier...`
          : "Analyzing claim & building dossier...",
      thinking: "Analyzing satellite radar & claim details...",
      confirmYes: "Yes, confirm",
      confirmEdit: "Edit details",
      correctionTemplate: (plot, crop, date) =>
        `Correction: Plot ${plot}, crop ${crop}, date ${date}`,
      recordingActive: "Recording voice note — tap stop when finished",
      voiceChip: (kb) => `Voice ${kb} KB`,
      removeVoice: "Remove recorded voice note",
      removePhoto: "Remove photo",
      removeGps: "Remove location pin",
      recordTitle: "Record Urdu voice note",
      stopRecordTitle: "Stop recording",
      photoTitle: "Attach field photos",
      gpsTitle: "Attach browser GPS pin",
      composerPlaceholder: "Type plot code, crop, and flood date...",
      send: "Send",
      sending: "Sending...",
    },
    errors: {
      micUnavailable:
        "Microphone access unavailable in this browser. Type Urdu or English text, or use a sample plot.",
      emptyInput:
        "Enter Urdu or English text, record voice, attach location, or add a photo.",
      submitFailed: "Failed to submit claim.",
      photoFailed: "Photo upload failed.",
      messageFailed: "Message failed.",
      processFailed: "Failed to process claim.",
      tenancyNeedClaim:
        "Submit your initial claim message first, then attach lease document.",
      tenancyFailed: "Lease upload failed.",
      quickRunFailed: "Failed to run claim.",
      agentPaused:
        "Automated claim processing is temporarily paused by the office. Please try again shortly.",
    },
    summary: {
      title: "Session summary",
      empty: "No active claim session yet. Send a message or voice note to start.",
      claimCode: "Claim code",
      plot: "Plot",
      crop: "Crop",
      lossDate: "Loss date",
      route: "Route",
      missingValue: "Missing",
      pendingValue: "Pending",
      attachLease: "Attach tenancy lease (RAI-6)",
    },
    quickActions: {
      tabPicker: "Plot & District",
      tabSamples: "Sample Plots",
      searchPlaceholder: "Search Dadu, MZ-101, دادو, rice...",
      togglePlotList: "Toggle plot list",
      noMatchingPlots:
        "No matching plot or district found. You can still type any plot code in chat.",
      badgePlot: "Plot",
      badgeDistrict: "District",
      anyCrop: "Any crop",
      cropPrefix: "Crop:",
      cropLabel: "Crop",
      floodDateLabel: "Flood date (2022–2026)",
      sendClaim: "Send claim",
      addToChat: "Add to chat",
      clearSelection: "Clear selection",
      samplesHint:
        "Click any verified Pakistan flood plot to build its live satellite dossier immediately.",
      autoDossier: "Auto dossier",
      run: "Run",
    },
    claims: {
      title: (count) => `My claims (${count})`,
      newClaim: "New claim",
      empty: "Claims you submit appear here so you can check updates anytime.",
      pendingCrop: "Pending crop",
      pendingDate: "Pending date",
    },
  },
};
