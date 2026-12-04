/**
 * Fixed message templates (Appendix B of PRD & SRD).
 * Urdu templates are pre-written by human authors and never generated freely by the LLM.
 */

export type TemplateId =
  | "T-ECHO"
  | "T-REQ-PLOT"
  | "T-REQ-DATE"
  | "T-REQ-CROP"
  | "T-REQ-PHOTO"
  | "T-REQ-LOCATION"
  | "T-REQ-DOC"
  | "T-OUT-APPROVED"
  | "T-OUT-REJECTED"
  | "T-OUT-FIELD"
  | "T-OUT-PARKED"
  | "T-STATUS-RECEIVED"
  | "T-STATUS-ANALYSING"
  | "T-STATUS-AWAITING_HUMAN"
  | "T-STATUS-PAUSED";

export interface BilingualTemplate {
  id: TemplateId;
  ur: string;
  en: string;
}

export const MESSAGE_TEMPLATES: Record<TemplateId, BilingualTemplate> = {
  "T-ECHO": {
    id: "T-ECHO",
    ur: "ہم نے یہ معلومات سمجھی ہیں: پلاٹ {plot}، فصل {crop}، نقصان کی تاریخ {date}۔ کیا یہ درست ہے؟",
    en: "We understood: plot {plot}, crop {crop}, loss date {date}. Is this correct?",
  },
  "T-REQ-PLOT": {
    id: "T-REQ-PLOT",
    ur: "براہِ کرم اپنا پلاٹ نمبر بتائیں تاکہ ہم آپ کی زمین تلاش کر سکیں۔",
    en: "Please tell us your plot number so we can find your land.",
  },
  "T-REQ-DATE": {
    id: "T-REQ-DATE",
    ur: "سیلاب نے آپ کی فصل کو کس تاریخ کو نقصان پہنچایا؟",
    en: "On what date did the flood damage your crop?",
  },
  "T-REQ-CROP": {
    id: "T-REQ-CROP",
    ur: "براہِ کرم بتائیں کہ کون سی فصل کو نقصان پہنچا (مثلاً چاول، کپاس، گنا یا مکئی)؟",
    en: "Please tell us which crop was damaged (for example rice, cotton, sugarcane, or maize).",
  },
  "T-REQ-PHOTO": {
    id: "T-REQ-PHOTO",
    ur: "براہِ کرم متاثرہ کھیت کی ایک واضح تصویر بھیجیں۔",
    en: "Please send one clear photo of the damaged field.",
  },
  "T-REQ-LOCATION": {
    id: "T-REQ-LOCATION",
    ur: "براہِ کرم کھیت سے اپنی لوکیشن شیئر کریں تاکہ ہم تصویر کی تصدیق کر سکیں۔",
    en: "Please share your location from the field so we can match your photo.",
  },
  "T-REQ-DOC": {
    id: "T-REQ-DOC",
    ur: "براہِ کرم تصویر کو دستاویز (Document) کے طور پر دوبارہ بھیجیں تاکہ اس کی لوکیشن محفوظ رہے۔",
    en: "Please resend the photo as a document so its location is kept.",
  },
  "T-OUT-APPROVED": {
    id: "T-OUT-APPROVED",
    ur: "آپ کا دعویٰ {code} افسر {adjuster} نے منظور کر لیا ہے۔",
    en: "Your claim {code} was approved by {adjuster}.",
  },
  "T-OUT-REJECTED": {
    id: "T-OUT-REJECTED",
    ur: "آپ کا دعویٰ {code} منظور نہیں ہوا۔ وجہ: {reason}۔ آپ نظرثانی کی درخواست کر سکتے ہیں۔",
    en: "Your claim {code} was not approved. Reason: {reason}. You can ask for a review.",
  },
  "T-OUT-FIELD": {
    id: "T-OUT-FIELD",
    ur: "ایک فیلڈ افسر آپ کے دعوے {code} کی تصدیق کے لیے آپ کے کھیت کا دورہ کرے گا۔",
    en: "An officer will visit your field to verify your claim {code}.",
  },
  "T-OUT-PARKED": {
    id: "T-OUT-PARKED",
    ur: "آپ کے دعوے {code} کو آگے بڑھانے کے لیے ہمیں اب بھی {missing} درکار ہے۔",
    en: "We still need {missing} to continue your claim {code}.",
  },
  "T-STATUS-RECEIVED": {
    id: "T-STATUS-RECEIVED",
    ur: "آپ کا دعویٰ {code} موصول ہو گیا ہے اور ابتدائی جانچ جاری ہے۔",
    en: "Your claim {code} has been received and initial intake is underway.",
  },
  "T-STATUS-ANALYSING": {
    id: "T-STATUS-ANALYSING",
    ur: "آپ کے دعوے {code} کے لیے سیٹلائٹ ریڈار اور شواہد کا تجزیہ جاری ہے۔",
    en: "Satellite radar and evidence analysis is underway for your claim {code}.",
  },
  "T-STATUS-AWAITING_HUMAN": {
    id: "T-STATUS-AWAITING_HUMAN",
    ur: "آپ کا دعویٰ {code} مکمل فائل کے ساتھ انسانی افسر (Adjuster) کے فیصلے کا منتظر ہے۔",
    en: "Your claim {code} dossier is complete and awaiting a human adjuster decision.",
  },
  "T-STATUS-PAUSED": {
    id: "T-STATUS-PAUSED",
    ur: "ایجنٹ کی خودکار کارروائی فی الحال ایڈمن کی جانب سے روکی گئی ہے۔",
    en: "Automated agent processing is currently paused by an administrator.",
  },
};

export function renderTemplate(
  templateId: TemplateId,
  values: Record<string, string>
): { template_id: TemplateId; ur: string; en: string } {
  const tpl = MESSAGE_TEMPLATES[templateId];
  let ur = tpl.ur;
  let en = tpl.en;
  for (const [key, val] of Object.entries(values)) {
    const safeVal = val ?? "—";
    ur = ur.replaceAll(`{${key}}`, safeVal);
    en = en.replaceAll(`{${key}}`, safeVal);
  }
  return { template_id: templateId, ur, en };
}

export function missingSlotToTemplateId(slot: string): TemplateId {
  switch (slot) {
    case "plot_code":
      return "T-REQ-PLOT";
    case "loss_date":
      return "T-REQ-DATE";
    case "crop":
      return "T-REQ-CROP";
    case "location":
      return "T-REQ-LOCATION";
    case "photo_doc":
      return "T-REQ-DOC";
    case "photo":
    default:
      return "T-REQ-PHOTO";
  }
}

export function missingSlotToUrduLabel(slot: string): string {
  switch (slot) {
    case "plot_code":
      return "پلاٹ نمبر";
    case "loss_date":
      return "نقصان کی تاریخ";
    case "crop":
      return "فصل کا نام";
    case "photo":
      return "کھیت کی تصویر";
    case "location":
      return "کھیت کی لوکیشن";
    case "photo_doc":
      return "لوکیشن والی تصویر";
    default:
      return slot;
  }
}

export function missingSlotToEnglishLabel(slot: string): string {
  switch (slot) {
    case "plot_code":
      return "plot number";
    case "loss_date":
      return "loss date";
    case "crop":
      return "crop";
    case "photo":
      return "field photo";
    case "location":
      return "field location";
    case "photo_doc":
      return "photo with location";
    default:
      return slot;
  }
}
