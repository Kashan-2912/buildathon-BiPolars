"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Mic,
  Square,
  Send,
  Image as ImageIcon,
  MapPin,
  FileText,
  Check,
  Edit3,
  AlertCircle,
  Loader2,
  RotateCcw,
  X,
  Search,
  ChevronDown,
  Bell,
  LogOut,
  Phone,
  User,
  KeyRound,
  Plus,
  Satellite,
  Sparkles,
  Languages,
  Calendar,
} from "lucide-react";
import {
  CorbelShell,
  CorbelThemeQuickBar,
} from "@/components/CorbelThemeProvider";
import { LanguageToggle, cn } from "@/components/ui/MotionPrimitives";
import {
  CROP_OPTIONS,
  FARMER_COPY,
  QUICK_SAMPLE_PLOTS,
  translateClaimDisplayStatus,
  translateCrop,
  translateRoute,
  type FarmerLang,
} from "@/lib/i18n/farmer-copy";

interface ChatMessage {
  id: string;
  direction: "inbound" | "outbound";
  template_id: string | null;
  content: string;
  content_en: string | null;
  created_at: string;
}

interface StatusPayload {
  claim_id: string;
  claim_code: string;
  status: string;
  final_decision?: string | null;
  route: string | null;
  extracted: {
    plot_code: string | null;
    crop: string | null;
    loss_date: string | null;
  };
  missing_slots: string[];
  status_banner: { ur: string; en: string; template_id: string };
  messages: ChatMessage[];
}

interface PlotDirectoryItem {
  code: string;
  district: string;
  crop: string | null;
  area_ha: number;
  lat: number;
  lng: number;
  kind: "registered" | "district";
  aliases: string[];
}

interface FarmerUser {
  account_id: string;
  farmer_id: string;
  display_name: string;
  phone_masked: string;
}

interface FarmerClaimSummary {
  claim_id: string;
  claim_token: string;
  claim_code: string;
  plot_code: string | null;
  crop: string | null;
  loss_date: string | null;
  status: string;
  final_decision?: string | null;
  route: string | null;
  created_at: string;
  updated_at: string;
}

interface FarmerNotification {
  id: string;
  claim_id: string;
  claim_token: string;
  claim_code: string;
  plot_code: string | null;
  status: string;
  route: string | null;
  template_id: string | null;
  ur: string;
  en: string;
  created_at: string;
}

function statusPillClasses(
  status: string,
  finalDecision?: string | null
): { badge: string; dot: string } {
  if (finalDecision === "reject" || status === "REJECTED") {
    return {
      badge:
        "bg-[var(--cb-down-soft)] text-[var(--cb-down)] border-[var(--cb-line)]",
      dot: "bg-[var(--cb-down)]",
    };
  }
  if (
    finalDecision === "approve" ||
    status === "APPROVED" ||
    status === "CLOSED" ||
    status === "DECIDED"
  ) {
    return {
      badge:
        "bg-[var(--cb-up-soft)] text-[var(--cb-up)] border-[var(--cb-line)]",
      dot: "bg-[var(--cb-up)]",
    };
  }
  switch (status) {
    case "AWAITING_HUMAN":
    case "FIELD_DISPATCH":
    case "EVIDENCE":
    case "ANALYSIS":
    case "ROUTED":
      return {
        badge:
          "bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)] border-[var(--cb-line)]",
        dot: "bg-[var(--cb-primary)]",
      };
    case "PARKED":
      return {
        badge:
          "bg-[var(--cb-warn-soft)] text-[var(--cb-warn)] border-[var(--cb-line)]",
        dot: "bg-[var(--cb-warn)]",
      };
    default:
      return {
        badge:
          "bg-[var(--cb-well)] text-[var(--cb-muted)] border-[var(--cb-line)]",
        dot: "bg-[var(--cb-muted)]",
      };
  }
}

function resolveApiError(
  json: { error?: { code?: string; message?: string } } | null | undefined,
  status: number,
  fallback: string
): string {
  if (
    status === 409 ||
    json?.error?.code === "AGENT_PAUSED" ||
    /stop switch|agent_enabled/i.test(json?.error?.message || "")
  ) {
    return "__AGENT_PAUSED__";
  }
  return json?.error?.message || fallback;
}

function ChatStreamSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading conversation">
      <div className="flex justify-end">
        <div className="cb-skeleton h-12 w-56 rounded-[18px] rounded-ee-md" />
      </div>
      <div className="flex justify-start">
        <div className="cb-pane w-full max-w-md space-y-2 rounded-[18px] rounded-es-md p-3.5">
          <div className="cb-skeleton h-3 w-3/4 rounded-full" />
          <div className="cb-skeleton h-3 w-11/12 rounded-full" />
          <div className="cb-skeleton h-2.5 w-24 rounded-full" />
        </div>
      </div>
      <div className="flex justify-end">
        <div className="cb-skeleton h-10 w-44 rounded-[18px] rounded-ee-md" />
      </div>
      <div className="flex justify-start">
        <div className="cb-pane w-full max-w-sm space-y-2 rounded-[18px] rounded-es-md p-3.5">
          <div className="cb-skeleton h-3 w-4/5 rounded-full" />
          <div className="cb-skeleton h-3 w-1/2 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function SummaryGridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-1.5" aria-busy="true">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="cb-well rounded-[14px] border border-[var(--cb-line)] px-2.5 py-2 space-y-1.5"
        >
          <div className="cb-skeleton h-2.5 w-14 rounded-full" />
          <div className="cb-skeleton h-3.5 w-20 rounded-md" />
        </div>
      ))}
    </div>
  );
}

function ClaimsListSkeleton() {
  return (
    <div className="space-y-1.5" aria-busy="true">
      {Array.from({ length: 3 }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-2 rounded-[16px] border border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-2.5 py-2"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="cb-skeleton h-3 w-32 rounded-full" />
            <div className="cb-skeleton h-2.5 w-24 rounded-full" />
          </div>
          <div className="cb-skeleton h-5 w-16 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export default function FarmerChatPage() {
  const [lang, setLang] = useState<FarmerLang>("ur");
  const t = FARMER_COPY[lang];
  const isRtl = lang === "ur";
  const dir = isRtl ? "rtl" : "ltr";

  const [farmerUser, setFarmerUser] = useState<FarmerUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authTab, setAuthTab] = useState<"signup" | "login">("signup");
  const [authName, setAuthName] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authPin, setAuthPin] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [myClaims, setMyClaims] = useState<FarmerClaimSummary[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [claimLoading, setClaimLoading] = useState(false);
  const [notifications, setNotifications] = useState<FarmerNotification[]>([]);
  const [seenNotifIds, setSeenNotifIds] = useState<string[]>([]);
  const [notifPanelOpen, setNotifPanelOpen] = useState(false);

  const [claimId, setClaimId] = useState<string | null>(null);
  const [claimToken, setClaimToken] = useState<string | null>(null);
  const [statusData, setStatusData] = useState<StatusPayload | null>(null);

  const [textInput, setTextInput] = useState("");
  const [selectedPhotos, setSelectedPhotos] = useState<File[]>([]);
  const [browserGps, setBrowserGps] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [recording, setRecording] = useState(false);
  const [pendingAudio, setPendingAudio] = useState<Blob | null>(null);
  const [showSecondaryTranslation, setShowSecondaryTranslation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quickStatusText, setQuickStatusText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [quickActionTab, setQuickActionTab] = useState<"picker" | "samples">(
    "picker"
  );
  const [directoryPlots, setDirectoryPlots] = useState<PlotDirectoryItem[]>([]);
  const [plotSearch, setPlotSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedPlot, setSelectedPlot] = useState<PlotDirectoryItem | null>(
    null
  );
  const [pickerCrop, setPickerCrop] = useState("cotton");
  const [pickerDate, setPickerDate] = useState("2025-08-28");

  const pickerRef = useRef<HTMLDivElement | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const didInitialRestoreRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingMimeRef = useRef<string>("audio/webm");
  const pendingStopResolveRef = useRef<((blob: Blob | null) => void) | null>(
    null
  );

  const refreshStatus = useCallback(async (cId: string, token: string) => {
    const res = await fetch(`/api/claims/${cId}/status`, {
      headers: { "x-claim-token": token },
    });
    if (res.ok) {
      const data = (await res.json()) as StatusPayload;
      setStatusData(data);
    }
  }, []);

  const loadFarmerInbox = useCallback(async () => {
    try {
      const [cRes, nRes] = await Promise.all([
        fetch("/api/farmer/claims"),
        fetch("/api/farmer/notifications"),
      ]);
      const isInitialRestore = !didInitialRestoreRef.current;
      if (cRes.ok) {
        const cJson = (await cRes.json()) as { claims?: FarmerClaimSummary[] };
        const list = cJson.claims ?? [];
        setMyClaims(list);
        setInboxLoading(false);
        if (isInitialRestore && list.length > 0) {
          didInitialRestoreRef.current = true;
          setClaimId(list[0].claim_id);
          setClaimToken(list[0].claim_token);
          setClaimLoading(true);
          try {
            await refreshStatus(list[0].claim_id, list[0].claim_token);
          } finally {
            setClaimLoading(false);
          }
        } else {
          didInitialRestoreRef.current = true;
        }
      }
      if (nRes.ok) {
        const nJson = (await nRes.json()) as {
          notifications?: FarmerNotification[];
        };
        setNotifications(nJson.notifications ?? []);
      }
    } catch {
      // ignore transient network poll error
    } finally {
      setInboxLoading(false);
    }
  }, [refreshStatus]);

  useEffect(() => {
    fetch("/api/farmer/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d?.authenticated && d.farmer) {
          setInboxLoading(true);
          setFarmerUser(d.farmer as FarmerUser);
        }
      })
      .finally(() => setAuthChecking(false));
  }, []);

  useEffect(() => {
    if (!farmerUser) {
      setMyClaims([]);
      setNotifications([]);
      setSeenNotifIds([]);
      didInitialRestoreRef.current = false;
      return;
    }
    try {
      const raw = localStorage.getItem(
        `fca_seen_notifs_${farmerUser.account_id}`
      );
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setSeenNotifIds(parsed);
      }
    } catch {
      // ignore localStorage errors
    }
    loadFarmerInbox();
    const pollInbox = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      loadFarmerInbox();
    };
    const timer = setInterval(pollInbox, 12000);
    const onVisibility = () => {
      if (!document.hidden) loadFarmerInbox();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [farmerUser, loadFarmerInbox]);

  useEffect(() => {
    if (!claimId || !claimToken) return;
    if (statusData?.status === "CLOSED" || statusData?.status === "DECIDED") {
      return;
    }
    const pollStatus = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      refreshStatus(claimId, claimToken);
    };
    const timer = setInterval(pollStatus, 8000);
    const onVisibility = () => {
      if (!document.hidden) refreshStatus(claimId, claimToken);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [claimId, claimToken, statusData?.status, refreshStatus]);

  useEffect(() => {
    fetch("/api/plots")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ok && Array.isArray(d.plots)) {
          setDirectoryPlots(d.plots as PlotDirectoryItem[]);
        }
      })
      .catch(() => {
        // optional helper directory
      });
  }, []);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifPanelOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [statusData?.messages.length, submitting]);

  function persistSeenNotifs(ids: string[]) {
    setSeenNotifIds(ids);
    if (farmerUser) {
      try {
        localStorage.setItem(
          `fca_seen_notifs_${farmerUser.account_id}`,
          JSON.stringify(ids)
        );
      } catch {
        // ignore localStorage errors
      }
    }
  }

  function markNotifSeen(notifId: string) {
    if (seenNotifIds.includes(notifId)) return;
    persistSeenNotifs([...seenNotifIds, notifId]);
  }

  function markAllNotifsSeen() {
    persistSeenNotifs(notifications.map((n) => n.id));
  }

  function normalizeClientPakPhone(raw: string): string | null {
    let digits = raw.replace(/[^\d+]/g, "");
    if (digits.startsWith("+")) digits = digits.slice(1);
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.startsWith("923") && digits.length === 12) {
      digits = `0${digits.slice(2)}`;
    }
    return /^03\d{9}$/.test(digits) ? digits : null;
  }

  async function handleFarmerAuth() {
    setAuthError(null);
    const trimmedName = authName.trim();
    if (
      authTab === "signup" &&
      (trimmedName.length < 2 ||
        trimmedName.length > 60 ||
        !/[A-Za-z\u0600-\u06FF]/.test(trimmedName))
    ) {
      setAuthError(t.auth.errName);
      return;
    }
    const normalizedPhone = normalizeClientPakPhone(authPhone);
    if (!normalizedPhone) {
      setAuthError(t.auth.errPhone);
      return;
    }
    const trimmedPin = authPin.trim();
    if (!/^\d{4}$/.test(trimmedPin)) {
      setAuthError(t.auth.errPin);
      return;
    }
    setAuthSubmitting(true);
    try {
      const endpoint =
        authTab === "signup"
          ? "/api/farmer/auth/signup"
          : "/api/farmer/auth/login";
      const payload =
        authTab === "signup"
          ? { name: trimmedName, phone: normalizedPhone, pin: trimmedPin }
          : { phone: normalizedPhone, pin: trimmedPin };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json?.error?.message || t.auth.errFailed);
        return;
      }
      setInboxLoading(true);
      setFarmerUser(json.farmer as FarmerUser);
      setAuthName("");
      setAuthPhone("");
      setAuthPin("");
    } catch (e) {
      setAuthError(String(e));
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleFarmerLogout() {
    await fetch("/api/farmer/auth/me", { method: "POST" });
    setInboxLoading(false);
    setClaimLoading(false);
    setFarmerUser(null);
    resetChat();
  }

  async function openClaimFromInbox(cId: string, token: string) {
    setClaimId(cId);
    setClaimToken(token);
    setStatusData(null);
    setErrorMsg(null);
    setClaimLoading(true);
    try {
      await refreshStatus(cId, token);
    } finally {
      setClaimLoading(false);
    }
  }

  async function handleOneClickSubmit(messageText: string, label?: string) {
    setClaimId(null);
    setClaimToken(null);
    setStatusData(null);
    setErrorMsg(null);
    setSubmitting(true);
    setQuickStatusText(t.chat.runningSample(label));
    try {
      const form = new FormData();
      form.append("text", messageText);
      form.append("auto_run", "true");
      const res = await fetch("/api/claims", { method: "POST", body: form });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(
          resolveApiError(json, res.status, t.errors.quickRunFailed)
        );
        return;
      }
      setClaimId(json.claim_id);
      setClaimToken(json.claim_token);
      setTextInput("");
      setPendingAudio(null);
      setSelectedPhotos([]);
      await refreshStatus(json.claim_id, json.claim_token);
      await loadFarmerInbox();
    } catch (e) {
      setErrorMsg(String(e));
    } finally {
      setSubmitting(false);
      setQuickStatusText(null);
    }
  }

  function buildPickerMessage(
    plot: PlotDirectoryItem,
    crop: string,
    date: string
  ): string {
    return `Plot ${plot.code} at ${plot.lat}, ${plot.lng} in ${plot.district}, ${crop} crop flooded on ${date}`;
  }

  const searchNeedle = plotSearch.trim().toLowerCase();
  const filteredPlots = directoryPlots
    .filter((p) => {
      if (!searchNeedle) return true;
      return (
        p.code.toLowerCase().includes(searchNeedle) ||
        p.district.toLowerCase().includes(searchNeedle) ||
        (p.crop && p.crop.toLowerCase().includes(searchNeedle)) ||
        p.aliases.some((a) => a.toLowerCase().includes(searchNeedle))
      );
    })
    .slice(0, 45);

  function pickAudioMimeType(): string {
    if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
      return "audio/webm";
    }
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/ogg;codecs=opus",
      "audio/mp4",
    ];
    return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || "";
  }

  function audioFilenameForMime(mime: string, prefix: string): string {
    if (mime.includes("mp4")) return `${prefix}.mp4`;
    if (mime.includes("ogg")) return `${prefix}.ogg`;
    return `${prefix}.webm`;
  }

  async function startRecording() {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chosenMime = pickAudioMimeType();
      const rec = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      recordingMimeRef.current = rec.mimeType || chosenMime || "audio/webm";
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const baseMime =
          (rec.mimeType || recordingMimeRef.current || "audio/webm").split(
            ";"
          )[0] || "audio/webm";
        const blob =
          chunksRef.current.length > 0
            ? new Blob(chunksRef.current, { type: baseMime })
            : null;
        if (blob && blob.size > 0) {
          setPendingAudio(blob);
        }
        stream.getTracks().forEach((t) => t.stop());
        const resolveStop = pendingStopResolveRef.current;
        pendingStopResolveRef.current = null;
        if (resolveStop) {
          resolveStop(blob && blob.size > 0 ? blob : null);
        }
      };
      mediaRecorderRef.current = rec;
      rec.start(250);
      setRecording(true);
    } catch {
      setErrorMsg(t.errors.micUnavailable);
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

  function stopRecordingAndGetBlob(): Promise<Blob | null> {
    return new Promise((resolve) => {
      const rec = mediaRecorderRef.current;
      if (!rec || rec.state === "inactive") {
        setRecording(false);
        resolve(null);
        return;
      }
      pendingStopResolveRef.current = resolve;
      setRecording(false);
      rec.stop();
    });
  }

  function captureBrowserLocation() {
    setErrorMsg(null);
    if (!navigator.geolocation) {
      setBrowserGps({ lat: 30.073, lng: 71.192 });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBrowserGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      () => {
        setBrowserGps({ lat: 30.073, lng: 71.192 });
      },
      { timeout: 4000 }
    );
  }

  async function handleSend() {
    let activeAudio = pendingAudio;
    if (recording) {
      const stoppedBlob = await stopRecordingAndGetBlob();
      if (!activeAudio && stoppedBlob) {
        activeAudio = stoppedBlob;
      }
    }

    if (
      !textInput.trim() &&
      !activeAudio &&
      selectedPhotos.length === 0 &&
      !browserGps
    ) {
      setErrorMsg(t.errors.emptyInput);
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);

    const gpsFallbackText =
      browserGps && !textInput.trim() && !activeAudio
        ? `My field location is ${browserGps.lat}, ${browserGps.lng}`
        : "";
    const outgoingText = textInput.trim() || gpsFallbackText;

    try {
      if (!claimId || !claimToken) {
        const form = new FormData();
        form.append("text", outgoingText);
        if (activeAudio) {
          form.append(
            "audio",
            activeAudio,
            audioFilenameForMime(activeAudio.type, "voice")
          );
        }
        for (const p of selectedPhotos) {
          form.append("photos", p);
        }
        if (browserGps) {
          form.append("lat", String(browserGps.lat));
          form.append("lng", String(browserGps.lng));
        }

        const res = await fetch("/api/claims", { method: "POST", body: form });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setErrorMsg(
            resolveApiError(json, res.status, t.errors.submitFailed)
          );
          return;
        }
        setClaimId(json.claim_id);
        setClaimToken(json.claim_token);
        setTextInput("");
        setPendingAudio(null);
        setSelectedPhotos([]);
        setBrowserGps(null);
        await refreshStatus(json.claim_id, json.claim_token);
        await loadFarmerInbox();
      } else {
        const hadPhotos = selectedPhotos.length > 0;
        if (hadPhotos) {
          const evForm = new FormData();
          for (const p of selectedPhotos) evForm.append("files", p);
          if (browserGps) {
            evForm.append("lat", String(browserGps.lat));
            evForm.append("lng", String(browserGps.lng));
          }
          const evRes = await fetch(`/api/claims/${claimId}/evidence`, {
            method: "POST",
            headers: { "x-claim-token": claimToken },
            body: evForm,
          });
          if (!evRes.ok) {
            const evErr = await evRes.json().catch(() => null);
            setErrorMsg(
              resolveApiError(evErr, evRes.status, t.errors.photoFailed)
            );
            return;
          }
          setSelectedPhotos([]);
          if (browserGps && !textInput.trim() && !activeAudio) {
            setBrowserGps(null);
          }
        }

        if (outgoingText || activeAudio || (browserGps && !hadPhotos)) {
          const form = new FormData();
          form.append("text", outgoingText);
          if (activeAudio) {
            form.append(
              "audio",
              activeAudio,
              audioFilenameForMime(activeAudio.type, "reply")
            );
          }
          if (browserGps) {
            form.append("lat", String(browserGps.lat));
            form.append("lng", String(browserGps.lng));
          }
          const msgRes = await fetch(`/api/claims/${claimId}/messages`, {
            method: "POST",
            headers: { "x-claim-token": claimToken },
            body: form,
          });
          const msgJson = await msgRes.json().catch(() => null);
          if (!msgRes.ok) {
            setErrorMsg(
              resolveApiError(msgJson, msgRes.status, t.errors.messageFailed)
            );
            return;
          }
          setTextInput("");
          setPendingAudio(null);
          setBrowserGps(null);
        }
        await refreshStatus(claimId, claimToken);
        await loadFarmerInbox();
      }
    } catch (e) {
      setErrorMsg(String(e));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmEcho() {
    if (!claimId || !claimToken) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/claims/${claimId}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-claim-token": claimToken,
        },
        body: JSON.stringify({ confirm: true }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(resolveApiError(json, res.status, t.errors.processFailed));
        return;
      }
      await refreshStatus(claimId, claimToken);
      await loadFarmerInbox();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadTenancy(file: File) {
    if (!claimId || !claimToken) {
      setErrorMsg(t.errors.tenancyNeedClaim);
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append("type", "tenancy_doc");
      form.append("files", file);
      const res = await fetch(`/api/claims/${claimId}/evidence`, {
        method: "POST",
        headers: { "x-claim-token": claimToken },
        body: form,
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setErrorMsg(resolveApiError(j, res.status, t.errors.tenancyFailed));
      } else {
        await refreshStatus(claimId, claimToken);
        await loadFarmerInbox();
      }
    } finally {
      setSubmitting(false);
    }
  }

  function resetChat() {
    setClaimLoading(false);
    setClaimId(null);
    setClaimToken(null);
    setStatusData(null);
    setTextInput("");
    setSelectedPhotos([]);
    setPendingAudio(null);
    setBrowserGps(null);
    setErrorMsg(null);
  }

  const lastMessage =
    statusData?.messages?.[statusData.messages.length - 1] ?? null;
  const isCompleted =
    statusData?.status === "CLOSED" ||
    statusData?.status === "DECIDED" ||
    Boolean(statusData?.final_decision);
  const isUnderReview =
    ["AWAITING_HUMAN", "EVIDENCE", "ANALYSIS", "ROUTED"].includes(
      statusData?.status || ""
    ) && !isCompleted;
  const showEchoButtons =
    lastMessage?.template_id === "T-ECHO" && !isCompleted && !isUnderReview;

  const unreadNotifs = notifications.filter(
    (n) => !seenNotifIds.includes(n.id)
  );
  const latestUnread = unreadNotifs[0] ?? null;

  if (authChecking) {
    return (
      <CorbelShell
        dir={dir}
        lang={lang}
        className={cn(
          "flex min-h-screen flex-col lg:h-screen lg:overflow-hidden",
          isRtl && "font-urdu"
        )}
      >
        <header className="sticky top-0 z-40 h-14 shrink-0 border-b border-[var(--cb-line)] bg-[var(--cb-glass-2)] backdrop-blur-md">
          <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--cb-pill)] text-[var(--cb-on-pill)] shadow-sm">
                <Satellite className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <span className="text-sm font-semibold tracking-tight text-[var(--cb-text)]">
                {t.header.brandShort}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <LanguageToggle lang={lang} onChange={setLang} />
              <CorbelThemeQuickBar compact />
              <div className="cb-skeleton h-8 w-24 rounded-full" />
            </div>
          </div>
        </header>

        <main className="mx-auto grid w-full max-w-[1440px] flex-1 min-h-0 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-12 lg:overflow-hidden">
          <section className="cb-pane flex h-[74vh] min-h-0 flex-col overflow-hidden rounded-[24px] lg:col-span-8 lg:h-full">
            <div className="cb-ocean flex shrink-0 items-center justify-between gap-3 rounded-b-none px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="cb-skeleton h-2.5 w-2.5 rounded-full" />
                <div className="space-y-1.5">
                  <div className="cb-skeleton h-3.5 w-40 rounded-full" />
                  <div className="cb-skeleton h-2.5 w-28 rounded-full" />
                </div>
              </div>
              <div className="cb-skeleton h-7 w-20 rounded-full" />
            </div>
            <div className="flex-1 min-h-0 overflow-hidden p-4">
              <ChatStreamSkeleton />
            </div>
            <div className="shrink-0 border-t border-[var(--cb-line)] bg-[var(--cb-glass-2)] p-3">
              <div className="flex items-center gap-2">
                <div className="cb-skeleton h-9 w-9 rounded-full" />
                <div className="cb-skeleton h-9 w-9 rounded-full" />
                <div className="cb-skeleton h-9 flex-1 rounded-full" />
                <div className="cb-skeleton h-9 w-20 rounded-full" />
              </div>
            </div>
          </section>

          <aside className="flex min-h-0 flex-col gap-3 lg:col-span-4 lg:h-full lg:overflow-hidden">
            <div className="cb-pane shrink-0 space-y-2.5 p-3.5">
              <div className="flex items-center justify-between">
                <div className="cb-skeleton h-3.5 w-28 rounded-full" />
                <div className="cb-skeleton h-5 w-16 rounded-full" />
              </div>
              <SummaryGridSkeleton />
              <div className="cb-skeleton h-8 w-full rounded-full" />
            </div>

            <div className="cb-pane shrink-0 space-y-2.5 p-3.5">
              <div className="cb-skeleton h-8 w-full rounded-full" />
              <div className="cb-skeleton h-9 w-full rounded-full" />
              <div className="grid grid-cols-2 gap-1.5">
                <div className="cb-skeleton h-8 rounded-[12px]" />
                <div className="cb-skeleton h-8 rounded-[12px]" />
              </div>
            </div>

            <div className="cb-pane flex flex-1 min-h-0 flex-col space-y-2.5 overflow-hidden p-3.5">
              <div className="flex items-center justify-between">
                <div className="cb-skeleton h-3.5 w-24 rounded-full" />
                <div className="cb-skeleton h-7 w-20 rounded-full" />
              </div>
              <ClaimsListSkeleton />
            </div>
          </aside>
        </main>
      </CorbelShell>
    );
  }

  if (!farmerUser) {
    return (
      <CorbelShell
        dir={dir}
        lang={lang}
        className={cn("flex flex-col", isRtl && "font-urdu")}
      >
        <header className="sticky top-0 z-40 h-14 shrink-0 border-b border-[var(--cb-line)] bg-[var(--cb-glass-2)] backdrop-blur-md">
          <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--cb-pill)] text-[var(--cb-on-pill)] shadow-sm">
                <Satellite className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <span className="text-sm font-semibold tracking-tight text-[var(--cb-text)] sm:text-[15px]">
                {t.header.brandTitle}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <LanguageToggle lang={lang} onChange={setLang} />
              <CorbelThemeQuickBar compact />
            </div>
          </div>
        </header>

        <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 items-center px-4 py-8 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="w-full"
          >
            <div className="cb-pane rounded-[26px] p-6 sm:p-7 space-y-5">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--cb-line)] bg-[var(--cb-up-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--cb-up)]">
                  <span className="cb-ping relative h-2 w-2 rounded-full bg-current" />
                  <span>{t.auth.badge}</span>
                </span>
                <h1 className="text-xl font-bold tracking-tight text-[var(--cb-text)]">
                  {authTab === "signup"
                    ? t.auth.signupTitle
                    : t.auth.loginTitle}
                </h1>
                <p className="text-xs leading-relaxed text-[var(--cb-muted)]">
                  {authTab === "signup"
                    ? t.auth.signupSubtitle
                    : t.auth.loginSubtitle}
                </p>
              </div>

              <div
                role="tablist"
                className="cb-well grid w-full grid-cols-2 gap-1 rounded-full p-1"
              >
                {(
                  [
                    { id: "signup", label: t.auth.tabSignup },
                    { id: "login", label: t.auth.tabLogin },
                  ] as const
                ).map((tab) => {
                  const active = authTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setAuthTab(tab.id);
                        setAuthError(null);
                      }}
                      className={cn(
                        "relative h-8 rounded-full text-xs font-semibold transition-colors",
                        active
                          ? "text-[var(--cb-text)]"
                          : "text-[var(--cb-muted)] hover:text-[var(--cb-text)]"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="farmer-auth-pill"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 32,
                          }}
                          className="absolute inset-0 rounded-full bg-[var(--cb-float)] shadow-sm ring-1 ring-[var(--cb-line)]"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                {authError && (
                  <motion.div
                    key="auth-error"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="flex items-start gap-2 rounded-[14px] border border-[var(--cb-line)] bg-[var(--cb-down-soft)] px-3 py-2.5 text-xs font-medium text-[var(--cb-down)]"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      strokeWidth={1.75}
                    />
                    <span>{authError}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-3.5">
                {authTab === "signup" && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--cb-text)]">
                      {t.auth.nameLabel}
                    </label>
                    <div className="cb-input flex items-center gap-2.5 px-3">
                      <User
                        className="h-4 w-4 shrink-0 text-[var(--cb-muted)]"
                        strokeWidth={1.6}
                      />
                      <input
                        type="text"
                        value={authName}
                        placeholder={t.auth.namePlaceholder}
                        onChange={(e) => setAuthName(e.target.value)}
                        className="h-full w-full bg-transparent text-sm text-[var(--cb-text)] placeholder:text-[var(--cb-faint)] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--cb-text)]">
                    {t.auth.phoneLabel}
                  </label>
                  <div
                    dir="ltr"
                    className="cb-input flex items-center gap-2.5 px-3"
                  >
                    <Phone
                      className="h-4 w-4 shrink-0 text-[var(--cb-muted)]"
                      strokeWidth={1.6}
                    />
                    <input
                      type="tel"
                      dir="ltr"
                      inputMode="numeric"
                      maxLength={11}
                      value={authPhone}
                      placeholder={t.auth.phonePlaceholder}
                      onChange={(e) => {
                        setAuthError(null);
                        setAuthPhone(
                          e.target.value.replace(/\D/g, "").slice(0, 11)
                        );
                      }}
                      className="font-mono-code h-full w-full bg-transparent text-left text-sm text-[var(--cb-text)] placeholder:text-[var(--cb-faint)] focus:outline-none"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--cb-faint)]">
                    {t.auth.phoneHint}
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--cb-text)]">
                    {t.auth.pinLabel}
                  </label>
                  <div
                    dir="ltr"
                    className="cb-input flex items-center gap-2.5 px-3"
                  >
                    <KeyRound
                      className="h-4 w-4 shrink-0 text-[var(--cb-muted)]"
                      strokeWidth={1.6}
                    />
                    <input
                      type="password"
                      dir="ltr"
                      inputMode="numeric"
                      pattern="\d{4}"
                      maxLength={4}
                      value={authPin}
                      placeholder={t.auth.pinPlaceholder}
                      onChange={(e) => {
                        setAuthError(null);
                        setAuthPin(
                          e.target.value.replace(/\D/g, "").slice(0, 4)
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !authSubmitting) {
                          handleFarmerAuth();
                        }
                      }}
                      className="font-mono-code h-full w-full bg-transparent text-left text-sm text-[var(--cb-text)] placeholder:text-[var(--cb-faint)] focus:outline-none"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--cb-faint)]">
                    {t.auth.pinHint}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={authSubmitting}
                  onClick={handleFarmerAuth}
                  className="cb-btn cb-btn-ink w-full"
                >
                  {authSubmitting && (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      strokeWidth={1.75}
                    />
                  )}
                  <span>
                    {authTab === "signup"
                      ? t.auth.submitSignup
                      : t.auth.submitLogin}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-[var(--cb-line)] pt-3">
                {t.auth.highlights.map((item) => (
                  <span
                    key={item}
                    className="cb-well inline-flex items-center gap-1 rounded-full border border-[var(--cb-line)] px-2.5 py-1 text-[11px] font-medium text-[var(--cb-muted)]"
                  >
                    <Sparkles
                      className="h-3 w-3 text-[var(--cb-primary)]"
                      strokeWidth={1.75}
                    />
                    <span>{item}</span>
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        </main>
      </CorbelShell>
    );
  }

  return (
    <CorbelShell
      dir={dir}
      lang={lang}
      className={cn(
        "flex min-h-screen flex-col lg:h-screen lg:overflow-hidden",
        isRtl && "font-urdu"
      )}
    >
      {/* Dedicated Farmer Portal Header (isolated — never links to /adjuster or /governance) */}
      <header className="sticky top-0 z-40 h-14 shrink-0 border-b border-[var(--cb-line)] bg-[var(--cb-glass-2)] backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--cb-pill)] text-[var(--cb-on-pill)] shadow-sm">
              <Satellite className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-bold tracking-tight text-[var(--cb-text)] sm:text-[15px]">
                  {t.header.brandShort}
                </span>
                <span className="hidden items-center rounded-full border border-[var(--cb-line)] bg-[var(--cb-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--cb-primary-ink)] md:inline-flex">
                  {t.header.brandBadge}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguageToggle lang={lang} onChange={setLang} />
            <CorbelThemeQuickBar compact />

            {/* Notification Bell + Glass Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifPanelOpen((v) => !v)}
                aria-label={t.header.notifications}
                className={cn(
                  "relative inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors duration-150",
                  unreadNotifs.length > 0
                    ? "border-[var(--cb-line-2)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]"
                    : "border-[var(--cb-line-2)] bg-[var(--cb-glass-2)] text-[var(--cb-text)] hover:bg-[var(--cb-glass-3)]"
                )}
              >
                <Bell className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">
                  {t.header.notifications}
                </span>
                {unreadNotifs.length > 0 && (
                  <motion.span
                    initial={{ scale: 0.7 }}
                    animate={{ scale: 1 }}
                    className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--cb-down)] px-1 font-mono-code tabular text-[10px] font-semibold text-white"
                  >
                    {unreadNotifs.length}
                  </motion.span>
                )}
              </button>

              <AnimatePresence>
                {notifPanelOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="cb-float absolute end-0 z-50 mt-2 w-80 overflow-hidden rounded-[22px] sm:w-96"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-2.5">
                      <span className="text-xs font-semibold text-[var(--cb-text)]">
                        {t.notifications.popoverTitle(notifications.length)}
                      </span>
                      {unreadNotifs.length > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotifsSeen}
                          className="text-[11px] font-semibold text-[var(--cb-primary-ink)] hover:underline"
                        >
                          {t.notifications.markAllRead}
                        </button>
                      )}
                    </div>
                    <div className="cb-scroll max-h-72 divide-y divide-[var(--cb-line)] overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-6 text-center text-xs leading-relaxed text-[var(--cb-muted)]">
                          {t.notifications.empty}
                        </div>
                      ) : (
                        notifications.map((n) => {
                          const isUnread = !seenNotifIds.includes(n.id);
                          return (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                markNotifSeen(n.id);
                                openClaimFromInbox(n.claim_id, n.claim_token);
                                setNotifPanelOpen(false);
                              }}
                              className={cn(
                                "cb-row w-full px-4 py-2.5 text-start transition-colors",
                                isUnread && "bg-[var(--cb-primary-soft)]"
                              )}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <bdi
                                  dir="ltr"
                                  className="font-mono-code font-semibold text-[var(--cb-primary-ink)]"
                                >
                                  {n.claim_code}
                                  {n.plot_code ? ` · ${n.plot_code}` : ""}
                                </bdi>
                                <span className="flex items-center gap-1.5 text-[var(--cb-faint)]">
                                  {isUnread && (
                                    <span className="h-2 w-2 rounded-full bg-[var(--cb-down)]" />
                                  )}
                                  <bdi
                                    dir="ltr"
                                    className="font-mono-code tabular"
                                  >
                                    {n.created_at.slice(11, 16)}
                                  </bdi>
                                </span>
                              </div>
                              <div className="mt-1 text-xs font-medium leading-relaxed text-[var(--cb-text)]">
                                {lang === "ur" ? n.ur : n.en}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="cb-well hidden items-center gap-2 rounded-full border border-[var(--cb-line)] px-2.5 py-1 text-xs md:flex">
              <User
                className="h-3.5 w-3.5 text-[var(--cb-primary)]"
                strokeWidth={1.75}
              />
              <span className="font-semibold text-[var(--cb-text)]">
                {farmerUser.display_name}
              </span>
              <bdi
                dir="ltr"
                className="font-mono-code tabular text-[11px] text-[var(--cb-muted)]"
              >
                {farmerUser.phone_masked}
              </bdi>
            </div>

            <button
              type="button"
              onClick={handleFarmerLogout}
              className="cb-btn cb-btn-sm h-8 px-2.5 text-xs"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">{t.header.signOut}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Compact Dismissible Notification Banner (only when unread notifications exist) */}
      <AnimatePresence>
        {latestUnread && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className={cn(
              "shrink-0 overflow-hidden border-b border-[var(--cb-line)]",
              latestUnread.template_id === "T-OUT-APPROVED"
                ? "bg-[var(--cb-up-soft)]"
                : latestUnread.template_id === "T-OUT-REJECTED"
                  ? "bg-[var(--cb-down-soft)]"
                  : "bg-[var(--cb-primary-soft)]"
            )}
          >
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Bell
                  className="h-4 w-4 shrink-0 text-[var(--cb-primary-ink)]"
                  strokeWidth={1.75}
                />
                <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                  <span className="font-bold text-[var(--cb-text)]">
                    {t.notifications.bannerTitle(latestUnread.claim_code)}
                  </span>
                  {unreadNotifs.length > 1 && (
                    <span className="rounded-full bg-[var(--cb-glass-3)] px-2 py-0.5 text-[10px] font-semibold text-[var(--cb-muted)]">
                      {t.notifications.moreCount(unreadNotifs.length - 1)}
                    </span>
                  )}
                  <span className="truncate text-[var(--cb-text)]">
                    {lang === "ur" ? latestUnread.ur : latestUnread.en}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    markNotifSeen(latestUnread.id);
                    openClaimFromInbox(
                      latestUnread.claim_id,
                      latestUnread.claim_token
                    );
                  }}
                  className="cb-btn cb-btn-ink cb-btn-sm h-7 px-3 text-[11px]"
                >
                  {t.notifications.openClaim}
                </button>
                <button
                  type="button"
                  onClick={() => markNotifSeen(latestUnread.id)}
                  className="cb-btn cb-btn-sm h-7 px-3 text-[11px]"
                >
                  {t.notifications.dismiss}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Zero-Scroll Desktop 2-Column Workspace */}
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 min-h-0 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-12 lg:overflow-hidden">
        {/* Left/Main Chat Column (lg:col-span-8) */}
        <section className="cb-pane flex h-[74vh] min-h-0 flex-col overflow-hidden rounded-[24px] lg:col-span-8 lg:h-full">
          {/* Compact Claim Header Strip */}
          <div className="cb-ocean flex shrink-0 items-center justify-between gap-3 rounded-b-none px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="cb-ping relative h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--cb-up)] text-[var(--cb-up)]" />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-[var(--cb-text)]">
                  {t.chat.assistantTitle}
                </div>
                <div className="truncate text-[11px] text-[var(--cb-muted)]">
                  {(inboxLoading || claimLoading) && !statusData ? (
              <SummaryGridSkeleton />
            ) : statusData ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <bdi dir="ltr" className="font-mono-code tabular">
                        {statusData.claim_code}
                      </bdi>
                      <span>·</span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          isCompleted
                            ? statusData.final_decision === "reject"
                              ? "border-rose-300/40 bg-rose-500/20 text-rose-100"
                              : "border-emerald-300/40 bg-emerald-500/20 text-emerald-100"
                            : isUnderReview
                              ? "border-sky-300/40 bg-sky-500/20 text-sky-100"
                              : "border-white/20 bg-white/10 text-white"
                        )}
                      >
                        {translateClaimDisplayStatus(
                          statusData.status,
                          statusData.final_decision,
                          lang
                        )}
                      </span>
                    </span>
                  ) : inboxLoading || claimLoading ? (
                    <span className="mt-0.5 inline-block h-2.5 w-32 rounded-full bg-white/25 animate-pulse" />
                  ) : (
                    t.chat.assistantSubtitleIdle
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowSecondaryTranslation((v) => !v)}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/20"
              >
                <Languages className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>
                  {showSecondaryTranslation
                    ? t.chat.hideSecondaryTranslation
                    : t.chat.showSecondaryTranslation}
                </span>
              </button>
              {claimId && (
                <button
                  type="button"
                  onClick={resetChat}
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors",
                    isCompleted
                      ? "bg-white text-[#14202a] shadow-sm hover:bg-white/90"
                      : "border border-white/20 bg-white/10 text-white hover:bg-white/20"
                  )}
                >
                  {isCompleted ? (
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ) : (
                    <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                  )}
                  <span>{isCompleted ? t.claims.newClaim : t.chat.newBtn}</span>
                </button>
              )}
            </div>
          </div>

          {/* DB-Rendered Status Banner (GR-5) */}
          {statusData && (
            <div className="shrink-0 border-b border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-4 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--cb-text)] sm:text-[13px]">
                  {lang === "ur"
                    ? statusData.status_banner.ur
                    : statusData.status_banner.en}
                </span>
                {isCompleted ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      statusPillClasses(
                        statusData.status,
                        statusData.final_decision
                      ).badge
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        statusPillClasses(
                          statusData.status,
                          statusData.final_decision
                        ).dot
                      )}
                    />
                    {translateClaimDisplayStatus(
                      statusData.status,
                      statusData.final_decision,
                      lang
                    )}
                  </span>
                ) : isUnderReview ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--cb-line)] bg-[var(--cb-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--cb-primary-ink)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--cb-primary)]" />
                    {t.chat.underAdjusterReview}
                  </span>
                ) : null}
              </div>
              {showSecondaryTranslation && (
                <div
                  dir={isRtl ? "ltr" : "rtl"}
                  className={cn(
                    "mt-1 text-[11px] text-[var(--cb-muted)]",
                    !isRtl && "font-urdu"
                  )}
                >
                  <bdi dir="ltr" className="font-mono-code">
                    [{statusData.status}]
                  </bdi>{" "}
                  {lang === "ur"
                    ? statusData.status_banner.en
                    : statusData.status_banner.ur}
                </div>
              )}
            </div>
          )}

          {/* Internally Scrollable Message Stream */}
          <div className="cb-scroll flex-1 min-h-0 space-y-3 overflow-y-auto p-4">
            {(inboxLoading || claimLoading) && !statusData ? (
              <ChatStreamSkeleton />
            ) : !statusData ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="mx-auto mt-4 max-w-lg"
              >
                <div className="cb-float rounded-[22px] p-5 sm:p-6 space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--cb-line)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]">
                      <Sparkles className="h-4 w-4" strokeWidth={1.75} />
                    </div>
                    <h2 className="text-sm font-bold text-[var(--cb-text)] sm:text-[15px]">
                      {t.chat.emptyTitle}
                    </h2>
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--cb-muted)] sm:text-[13px]">
                    {t.chat.emptyBody}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <span className="cb-well inline-flex items-center gap-1.5 rounded-full border border-[var(--cb-line)] px-3 py-1 text-[11px] font-semibold text-[var(--cb-text)]">
                      <Mic
                        className="h-3 w-3 text-[var(--cb-primary)]"
                        strokeWidth={1.75}
                      />
                      <span>{t.chat.emptyChips[0]}</span>
                    </span>
                    <span className="cb-well inline-flex items-center gap-1.5 rounded-full border border-[var(--cb-line)] px-3 py-1 text-[11px] font-semibold text-[var(--cb-text)]">
                      <ImageIcon
                        className="h-3 w-3 text-[var(--cb-primary)]"
                        strokeWidth={1.75}
                      />
                      <span>{t.chat.emptyChips[1]}</span>
                    </span>
                    <span className="cb-well inline-flex items-center gap-1.5 rounded-full border border-[var(--cb-line)] px-3 py-1 text-[11px] font-semibold text-[var(--cb-text)]">
                      <MapPin
                        className="h-3 w-3 text-[var(--cb-primary)]"
                        strokeWidth={1.75}
                      />
                      <span>{t.chat.emptyChips[2]}</span>
                    </span>
                  </div>

                  {quickStatusText && (
                    <div className="flex items-center gap-2 rounded-[14px] border border-[var(--cb-line)] bg-[var(--cb-primary-soft)] px-3 py-2 text-xs font-semibold text-[var(--cb-primary-ink)]">
                      <Loader2
                        className="h-3.5 w-3.5 shrink-0 animate-spin"
                        strokeWidth={1.75}
                      />
                      <span>{quickStatusText}</span>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              statusData.messages.map((m) => {
                const isInbound = m.direction === "inbound";
                const primaryContent =
                  lang === "en" && m.content_en ? m.content_en : m.content;
                const secondaryContent =
                  lang === "en"
                    ? m.content_en && m.content !== m.content_en
                      ? m.content
                      : null
                    : m.content_en && m.content_en !== m.content
                      ? m.content_en
                      : null;
                const primaryHasUrdu = /[\u0600-\u06FF]/.test(primaryContent);

                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22 }}
                    className={cn(
                      "flex",
                      isInbound ? "justify-end" : "justify-start"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[85%] rounded-[20px] px-4 py-2.5 sm:max-w-[78%]",
                        isInbound
                          ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)] shadow-sm"
                          : "cb-float text-[var(--cb-text)]"
                      )}
                    >
                      <div
                        className={cn(
                          "text-start text-sm leading-relaxed",
                          primaryHasUrdu && "font-urdu text-[15px]"
                        )}
                      >
                        {primaryHasUrdu ? (
                          primaryContent
                        ) : (
                          <bdi dir="ltr">{primaryContent}</bdi>
                        )}
                      </div>

                      {showSecondaryTranslation && secondaryContent && (
                        <div
                          dir={isRtl ? "ltr" : "rtl"}
                          className={cn(
                            "mt-1.5 border-t pt-1.5 text-start text-xs",
                            isInbound
                              ? "border-white/20 opacity-85"
                              : "border-[var(--cb-line)] text-[var(--cb-muted)]",
                            !isRtl && "font-urdu"
                          )}
                        >
                          {secondaryContent}
                        </div>
                      )}

                      <div
                        dir="ltr"
                        className={cn(
                          "mt-1 flex items-center justify-end gap-2 font-mono-code tabular text-[10px]",
                          isInbound ? "opacity-75" : "text-[var(--cb-faint)]"
                        )}
                      >
                        {m.template_id && <bdi dir="ltr">{m.template_id}</bdi>}
                        <bdi dir="ltr">{m.created_at.slice(11, 16)}</bdi>
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}

            {/* Animated Thinking Indicator */}
            {submitting && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex justify-start"
              >
                <div className="cb-float inline-flex items-center gap-2.5 rounded-[18px] px-4 py-2.5 text-xs font-semibold text-[var(--cb-muted)]">
                  <span className="flex items-center gap-1">
                    {[0, 1, 2].map((idx) => (
                      <motion.span
                        key={idx}
                        animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
                        transition={{
                          duration: 0.9,
                          repeat: Infinity,
                          delay: idx * 0.16,
                        }}
                        className="h-1.5 w-1.5 rounded-full bg-[var(--cb-primary)]"
                      />
                    ))}
                  </span>
                  <span>{t.chat.thinking}</span>
                </div>
              </motion.div>
            )}

            {/* Inline Echo Confirmation Action Buttons */}
            {showEchoButtons && (
              <div className="flex flex-wrap justify-start gap-2 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmEcho}
                  className="cb-btn cb-btn-ink cb-btn-sm h-9 px-4 text-xs"
                >
                  <Check className="h-4 w-4" strokeWidth={1.75} />
                  <span>{t.chat.confirmYes}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTextInput(
                      t.chat.correctionTemplate(
                        statusData?.extracted.plot_code || "MZ-101",
                        statusData?.extracted.crop || "rice",
                        statusData?.extracted.loss_date || "2025-08-18"
                      )
                    )
                  }
                  className="cb-btn cb-btn-sm h-9 px-4 text-xs"
                >
                  <Edit3
                    className="h-4 w-4 text-[var(--cb-muted)]"
                    strokeWidth={1.75}
                  />
                  <span>{t.chat.confirmEdit}</span>
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Pending Attachments, Recording Wave & Error Strip */}
          {(selectedPhotos.length > 0 ||
            pendingAudio ||
            browserGps ||
            errorMsg ||
            recording) && (
            <div className="shrink-0 space-y-1.5 border-t border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-4 py-2 text-xs">
              {recording && (
                <div className="flex items-center gap-2.5 font-semibold text-[var(--cb-down)]">
                  <span className="flex h-4 items-center gap-0.5">
                    {[0.5, 1, 0.7, 0.9, 0.4].map((h, i) => (
                      <motion.span
                        key={i}
                        animate={{ scaleY: [h, 1, 0.35, h] }}
                        transition={{
                          duration: 0.75,
                          repeat: Infinity,
                          delay: i * 0.1,
                        }}
                        className="h-3.5 w-0.5 origin-center rounded-full bg-[var(--cb-down)]"
                      />
                    ))}
                  </span>
                  <span>{t.chat.recordingActive}</span>
                </div>
              )}

              {errorMsg && (
                <div className="flex items-center gap-2 font-semibold text-[var(--cb-down)]">
                  <AlertCircle
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                  />
                  <span>
                    {errorMsg === "__AGENT_PAUSED__"
                      ? t.errors.agentPaused
                      : errorMsg}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 text-[var(--cb-text)]">
                {pendingAudio && (
                  <span className="cb-float inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold">
                    <Mic
                      className="h-3 w-3 text-[var(--cb-primary)]"
                      strokeWidth={1.75}
                    />
                    <span>
                      {t.chat.voiceChip(Math.round(pendingAudio.size / 1024))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingAudio(null)}
                      title={t.chat.removeVoice}
                      className="rounded-full p-0.5 text-[var(--cb-muted)] hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]"
                    >
                      <X className="h-3 w-3" strokeWidth={1.75} />
                    </button>
                  </span>
                )}

                {selectedPhotos.map((f, i) => (
                  <span
                    key={`${f.name}-${i}`}
                    className="cb-float inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono-code text-[11px]"
                  >
                    <ImageIcon
                      className="h-3 w-3 text-[var(--cb-primary)]"
                      strokeWidth={1.75}
                    />
                    <span className="max-w-[140px] truncate">{f.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPhotos((prev) =>
                          prev.filter((_, idx) => idx !== i)
                        )
                      }
                      title={t.chat.removePhoto}
                      className="rounded-full p-0.5 text-[var(--cb-muted)] hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]"
                    >
                      <X className="h-3 w-3" strokeWidth={1.75} />
                    </button>
                  </span>
                ))}

                {browserGps && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--cb-line)] bg-[var(--cb-primary-soft)] px-2.5 py-1 font-mono-code tabular text-[11px] font-semibold text-[var(--cb-primary-ink)]">
                    <MapPin className="h-3 w-3" strokeWidth={1.75} />
                    <bdi dir="ltr">
                      {browserGps.lat}, {browserGps.lng}
                    </bdi>
                    <button
                      type="button"
                      onClick={() => setBrowserGps(null)}
                      title={t.chat.removeGps}
                      className="rounded-full p-0.5 opacity-75 hover:bg-black/10 hover:opacity-100"
                    >
                      <X className="h-3 w-3" strokeWidth={1.75} />
                    </button>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Docked AI Prompt Composer */}
          <div className="shrink-0 border-t border-[var(--cb-line)] bg-[var(--cb-glass-2)] p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => (recording ? stopRecording() : startRecording())}
                title={recording ? t.chat.stopRecordTitle : t.chat.recordTitle}
                className={cn(
                  "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all duration-150",
                  recording
                    ? "border-[var(--cb-down)] bg-[var(--cb-down)] text-white shadow-sm"
                    : "border-[var(--cb-line-2)] bg-[var(--cb-glass-2)] text-[var(--cb-text)] hover:bg-[var(--cb-glass-3)]"
                )}
              >
                {recording && (
                  <span className="absolute -inset-1 animate-ping rounded-full bg-[var(--cb-down)] opacity-35" />
                )}
                {recording ? (
                  <Square className="relative h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Mic className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>

              <label
                title={t.chat.photoTitle}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--cb-line-2)] bg-[var(--cb-glass-2)] text-[var(--cb-text)] transition-colors hover:bg-[var(--cb-glass-3)]"
              >
                <ImageIcon className="h-4 w-4" strokeWidth={1.75} />
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []).slice(0, 5);
                    setSelectedPhotos(files);
                  }}
                />
              </label>

              <button
                type="button"
                onClick={captureBrowserLocation}
                title={t.chat.gpsTitle}
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors",
                  browserGps
                    ? "border-[var(--cb-line-2)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]"
                    : "border-[var(--cb-line-2)] bg-[var(--cb-glass-2)] text-[var(--cb-text)] hover:bg-[var(--cb-glass-3)]"
                )}
              >
                <MapPin className="h-4 w-4" strokeWidth={1.75} />
              </button>

              <input
                type="text"
                dir="auto"
                value={textInput}
                maxLength={4000}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !submitting) handleSend();
                }}
                placeholder={t.chat.composerPlaceholder}
                className={cn(
                  "cb-input h-10 min-w-0 flex-1 rounded-full px-4 text-sm",
                  isRtl && "font-urdu text-[15px]"
                )}
              />

              <button
                type="button"
                disabled={submitting}
                onClick={handleSend}
                className="cb-btn cb-btn-ink h-10 shrink-0 px-4 text-xs sm:text-sm"
              >
                {submitting ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    strokeWidth={1.75}
                  />
                ) : (
                  <Send className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span className="hidden sm:inline">
                  {submitting ? t.chat.sending : t.chat.send}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Right/Compact Side Rail (lg:col-span-4) */}
        <aside className="flex min-h-0 flex-col gap-3 lg:col-span-4 lg:h-full lg:overflow-hidden">
          {/* a) Session Summary Card — ALWAYS visible without scrolling */}
          <div className="cb-pane shrink-0 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--cb-text)] sm:text-[13px]">
                {t.summary.title}
              </span>
              {statusData && (
                <span className="inline-flex items-center rounded-full border border-[var(--cb-line)] bg-[var(--cb-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--cb-primary-ink)]">
                  {translateRoute(statusData.route, lang)}
                </span>
              )}
            </div>

            {(inboxLoading || claimLoading) && !statusData ? (
              <SummaryGridSkeleton />
            ) : statusData ? (
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <div className="cb-well rounded-[14px] border border-[var(--cb-line)] px-2.5 py-1.5">
                  <div className="text-[10px] text-[var(--cb-faint)]">
                    {t.summary.claimCode}
                  </div>
                  <div className="mt-0.5 truncate font-mono-code tabular text-xs font-bold text-[var(--cb-text)]">
                    <bdi dir="ltr">{statusData.claim_code}</bdi>
                  </div>
                </div>
                <div className="cb-well rounded-[14px] border border-[var(--cb-line)] px-2.5 py-1.5">
                  <div className="text-[10px] text-[var(--cb-faint)]">
                    {t.summary.plot}
                  </div>
                  <div className="mt-0.5 truncate font-mono-code tabular text-xs font-semibold text-[var(--cb-text)]">
                    {statusData.extracted.plot_code ? (
                      <bdi dir="ltr">{statusData.extracted.plot_code}</bdi>
                    ) : (
                      <span className="text-[var(--cb-faint)]">
                        {t.summary.missingValue}
                      </span>
                    )}
                  </div>
                </div>
                <div className="cb-well rounded-[14px] border border-[var(--cb-line)] px-2.5 py-1.5">
                  <div className="text-[10px] text-[var(--cb-faint)]">
                    {t.summary.crop}
                  </div>
                  <div className="mt-0.5 truncate text-xs font-semibold text-[var(--cb-text)]">
                    {statusData.extracted.crop ? (
                      translateCrop(statusData.extracted.crop, lang)
                    ) : (
                      <span className="text-[var(--cb-faint)]">
                        {t.summary.missingValue}
                      </span>
                    )}
                  </div>
                </div>
                <div className="cb-well rounded-[14px] border border-[var(--cb-line)] px-2.5 py-1.5">
                  <div className="text-[10px] text-[var(--cb-faint)]">
                    {t.summary.lossDate}
                  </div>
                  <div className="mt-0.5 truncate font-mono-code tabular text-xs font-semibold text-[var(--cb-text)]">
                    {statusData.extracted.loss_date ? (
                      <bdi dir="ltr">{statusData.extracted.loss_date}</bdi>
                    ) : (
                      <span className="text-[var(--cb-faint)]">
                        {t.summary.missingValue}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="cb-well rounded-[14px] border border-[var(--cb-line)] px-3 py-2 text-[11px] leading-relaxed text-[var(--cb-muted)]">
                {t.summary.empty}
              </p>
            )}

            <label className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-dashed border-[var(--cb-line-2)] bg-[var(--cb-glass-2)] px-3 text-[11px] font-semibold text-[var(--cb-text)] transition-colors hover:bg-[var(--cb-glass-3)]">
              <FileText
                className="h-3.5 w-3.5 shrink-0 text-[var(--cb-primary)]"
                strokeWidth={1.75}
              />
              <span className="truncate">{t.summary.attachLease}</span>
              <input
                type="file"
                accept="image/*,application/pdf,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadTenancy(f);
                }}
              />
            </label>
          </div>

          {/* b) Quick Actions Tabbed Mini-Card (Plot & District Picker | Quick Sample Plots) */}
          <div className="cb-pane shrink-0 p-3.5 space-y-2.5">
            <div
              role="tablist"
              className="cb-well grid w-full grid-cols-2 gap-1 rounded-full p-1"
            >
              {(
                [
                  { id: "picker", label: t.quickActions.tabPicker },
                  { id: "samples", label: t.quickActions.tabSamples },
                ] as const
              ).map((tab) => {
                const active = quickActionTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setQuickActionTab(tab.id)}
                    className={cn(
                      "relative h-7 rounded-full text-xs font-semibold transition-colors",
                      active
                        ? "text-[var(--cb-text)]"
                        : "text-[var(--cb-muted)] hover:text-[var(--cb-text)]"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="farmer-quick-actions"
                        transition={{
                          type: "spring",
                          stiffness: 440,
                          damping: 34,
                        }}
                        className="absolute inset-0 rounded-full bg-[var(--cb-float)] shadow-sm ring-1 ring-[var(--cb-line)]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {quickActionTab === "picker" ? (
              <div ref={pickerRef} className="space-y-2">
                <div className="relative">
                  <div className="cb-input flex h-8 items-center gap-2 rounded-full px-3">
                    <Search
                      className="h-3.5 w-3.5 shrink-0 text-[var(--cb-muted)]"
                      strokeWidth={1.75}
                    />
                    <input
                      type="text"
                      dir="auto"
                      value={plotSearch}
                      onFocus={() => setDropdownOpen(true)}
                      onChange={(e) => {
                        setPlotSearch(e.target.value);
                        setDropdownOpen(true);
                      }}
                      placeholder={t.quickActions.searchPlaceholder}
                      className="h-full w-full bg-transparent text-xs text-[var(--cb-text)] placeholder:text-[var(--cb-faint)] focus:outline-none focus-visible:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDropdownOpen((v) => !v)}
                      title={t.quickActions.togglePlotList}
                      className="text-[var(--cb-muted)] hover:text-[var(--cb-text)]"
                    >
                      <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>

                  {dropdownOpen && (
                    <div className="cb-float cb-scroll absolute inset-x-0 z-40 mt-2 max-h-44 overflow-y-auto rounded-[18px]">
                      {filteredPlots.length === 0 ? (
                        <div className="px-3 py-2 text-[11px] text-[var(--cb-muted)]">
                          {t.quickActions.noMatchingPlots}
                        </div>
                      ) : (
                        filteredPlots.map((p) => (
                          <button
                            key={`${p.kind}-${p.code}`}
                            type="button"
                            onClick={() => {
                              setSelectedPlot(p);
                              setPlotSearch(`${p.code} — ${p.district}`);
                              if (p.crop) setPickerCrop(p.crop);
                              setDropdownOpen(false);
                            }}
                            className="cb-row flex w-full items-center justify-between gap-2 border-b border-[var(--cb-line)] px-3 py-1.5 text-start text-xs last:border-b-0"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-[var(--cb-text)]">
                                <bdi dir="ltr" className="font-mono-code">
                                  {p.code}
                                </bdi>{" "}
                                · {p.district}
                              </div>
                              <div className="truncate text-[10px] text-[var(--cb-faint)]">
                                {p.crop
                                  ? `${t.quickActions.cropPrefix} ${translateCrop(p.crop, lang)}`
                                  : t.quickActions.anyCrop}{" "}
                                ·{" "}
                                <bdi dir="ltr" className="font-mono-code">
                                  {p.lat}, {p.lng}
                                </bdi>
                              </div>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                p.kind === "registered"
                                  ? "bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]"
                                  : "bg-[var(--cb-well)] text-[var(--cb-muted)]"
                              )}
                            >
                              {p.kind === "registered"
                                ? t.quickActions.badgePlot
                                : t.quickActions.badgeDistrict}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {selectedPlot && (
                  <div className="cb-well space-y-2 rounded-[16px] border border-[var(--cb-line)] p-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[var(--cb-text)]">
                        <bdi dir="ltr" className="font-mono-code">
                          {selectedPlot.code}
                        </bdi>{" "}
                        · {selectedPlot.district}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPlot(null);
                          setPlotSearch("");
                        }}
                        title={t.quickActions.clearSelection}
                        className="text-[var(--cb-muted)] hover:text-[var(--cb-text)]"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {CROP_OPTIONS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setPickerCrop(c.id)}
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                            pickerCrop === c.id
                              ? "border-transparent bg-[var(--cb-pill)] text-[var(--cb-on-pill)]"
                              : "border-[var(--cb-line)] bg-[var(--cb-glass-2)] text-[var(--cb-text)] hover:bg-[var(--cb-glass-3)]"
                          )}
                        >
                          {c[lang]}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <div
                        dir="ltr"
                        className="cb-input flex h-7 flex-1 items-center gap-1.5 rounded-full px-2.5"
                      >
                        <Calendar
                          className="h-3 w-3 shrink-0 text-[var(--cb-muted)]"
                          strokeWidth={1.75}
                        />
                        <input
                          type="date"
                          value={pickerDate}
                          min="2015-01-01"
                          max={new Date().toISOString().slice(0, 10)}
                          onChange={(e) => setPickerDate(e.target.value)}
                          className="font-mono-code h-full w-full bg-transparent text-[11px] text-[var(--cb-text)] focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={submitting || !pickerDate}
                        onClick={() =>
                          handleOneClickSubmit(
                            buildPickerMessage(
                              selectedPlot,
                              pickerCrop,
                              pickerDate
                            ),
                            selectedPlot.code
                          )
                        }
                        className="cb-btn cb-btn-ink cb-btn-sm h-7 shrink-0 px-2.5 text-[11px]"
                      >
                        {t.quickActions.sendClaim}
                      </button>
                      <button
                        type="button"
                        disabled={submitting || !pickerDate}
                        onClick={() =>
                          setTextInput(
                            buildPickerMessage(
                              selectedPlot,
                              pickerCrop,
                              pickerDate
                            )
                          )
                        }
                        className="cb-btn cb-btn-sm h-7 shrink-0 px-2.5 text-[11px]"
                      >
                        {t.quickActions.addToChat}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--cb-muted)]">
                  <span className="truncate">{t.quickActions.samplesHint}</span>
                  <span className="shrink-0 rounded-full bg-[var(--cb-primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--cb-primary-ink)]">
                    {t.quickActions.autoDossier}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {QUICK_SAMPLE_PLOTS.map((p, idx) => (
                    <button
                      key={p.code}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleOneClickSubmit(p.text, p.code)}
                      className={cn(
                        "flex flex-col justify-between rounded-[14px] border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-2 text-start transition-colors hover:bg-[var(--cb-glass-3)] disabled:opacity-50",
                        idx === 2 && "col-span-2"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-[11px] font-semibold text-[var(--cb-text)]">
                          {p.title[lang]}
                        </span>
                        <span className="shrink-0 text-[10px] font-bold text-[var(--cb-primary-ink)]">
                          {t.quickActions.run}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-[var(--cb-faint)]">
                        {p.meta[lang]}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* c) My Claims Card — internal scroll list + New Claim button */}
          <div className="cb-pane flex flex-1 min-h-0 flex-col overflow-hidden p-3.5">
            <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--cb-text)] sm:text-[13px]">
                {t.claims.title(myClaims.length)}
              </span>
              <button
                type="button"
                onClick={resetChat}
                className="cb-btn cb-btn-sm h-7 px-2.5 text-[11px]"
              >
                <Plus className="h-3 w-3" strokeWidth={1.75} />
                <span>{t.claims.newClaim}</span>
              </button>
            </div>

            {inboxLoading && myClaims.length === 0 ? (
              <ClaimsListSkeleton />
            ) : myClaims.length === 0 ? (
              <p className="text-xs leading-relaxed text-[var(--cb-muted)]">
                {t.claims.empty}
              </p>
            ) : (
              <div className="cb-scroll flex-1 min-h-0 space-y-1.5 overflow-y-auto pe-0.5">
                {myClaims.map((c) => {
                  const isActive = c.claim_id === claimId;
                  const pill = statusPillClasses(c.status, c.final_decision);
                  return (
                    <button
                      key={c.claim_id}
                      type="button"
                      onClick={() =>
                        openClaimFromInbox(c.claim_id, c.claim_token)
                      }
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-[16px] border px-2.5 py-2 text-start text-xs transition-colors",
                        isActive
                          ? "border-[var(--cb-primary)] bg-[var(--cb-primary-soft)]"
                          : "border-[var(--cb-line)] bg-[var(--cb-surface-2)] hover:bg-[var(--cb-glass-3)]"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-mono-code text-[11px] font-bold text-[var(--cb-text)]">
                          <bdi dir="ltr">
                            {c.claim_code}
                            {c.plot_code ? ` · ${c.plot_code}` : ""}
                          </bdi>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[var(--cb-muted)]">
                          {c.crop
                            ? translateCrop(c.crop, lang)
                            : t.claims.pendingCrop}{" "}
                          ·{" "}
                          <bdi dir="ltr" className="font-mono-code">
                            {c.loss_date || t.claims.pendingDate}
                          </bdi>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          pill.badge
                        )}
                      >
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", pill.dot)}
                        />
                        {translateClaimDisplayStatus(
                          c.status,
                          c.final_decision,
                          lang
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </main>
    </CorbelShell>
  );
}
