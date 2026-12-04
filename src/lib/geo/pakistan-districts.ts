export interface DistrictGeoSpec {
  district: string;
  lng: number;
  lat: number;
  aliases: string[];
}

/**
 * Flood-prone Pakistani agricultural districts across Punjab, Sindh, KP, and Balochistan.
 * Coordinates point to agricultural floodplains in Sentinel-1 IW coverage.
 */
export const PAKISTAN_DISTRICTS: DistrictGeoSpec[] = [
  { district: "Muzaffargarh", lng: 71.192, lat: 30.073, aliases: ["muzaffargarh", "muz", "مظفرگڑھ", "مظفر گڑھ"] },
  { district: "Rajanpur", lng: 70.42, lat: 29.22, aliases: ["rajanpur", "fazilpur", "راجن پور"] },
  { district: "Jhang", lng: 72.318, lat: 31.268, aliases: ["jhang", "جھنگ"] },
  { district: "Multan", lng: 71.475, lat: 30.157, aliases: ["multan", "ملتان"] },
  { district: "Bahawalpur", lng: 71.683, lat: 29.395, aliases: ["bahawalpur", "بہاولپور"] },
  { district: "Dadu", lng: 67.78, lat: 27.18, aliases: ["dadu", "mehar", "johi", "دادو", "میہڑ"] },
  { district: "Larkana", lng: 68.212, lat: 27.559, aliases: ["larkana", "لاڑکانہ"] },
  { district: "Sukkur", lng: 68.857, lat: 27.705, aliases: ["sukkur", "سکھر"] },
  { district: "Jacobabad", lng: 68.438, lat: 28.281, aliases: ["jacobabad", "جیکب آباد"] },
  { district: "Badin", lng: 68.838, lat: 24.656, aliases: ["badin", "بدین"] },
  { district: "Hyderabad", lng: 68.373, lat: 25.396, aliases: ["hyderabad", "حیدرآباد"] },
  { district: "Shaheed Benazirabad", lng: 68.409, lat: 26.244, aliases: ["nawabshah", "shaheed benazirabad", "benazirabad", "نوابشاہ"] },
  { district: "Mirpurkhas", lng: 69.015, lat: 25.527, aliases: ["mirpurkhas", "mirpur khas", "میرپورخاص"] },
  { district: "Sanghar", lng: 68.948, lat: 26.046, aliases: ["sanghar", "سانگھڑ"] },
  { district: "Thatta", lng: 67.923, lat: 24.747, aliases: ["thatta", "ٹھٹہ"] },
  { district: "Swat", lng: 72.357, lat: 34.772, aliases: ["swat", "سوات"] },
  { district: "Charsadda", lng: 71.747, lat: 34.149, aliases: ["charsadda", "چارسدہ"] },
  { district: "Nowshera", lng: 71.974, lat: 34.015, aliases: ["nowshera", "نوشہرہ"] },
  { district: "Peshawar", lng: 71.525, lat: 34.015, aliases: ["peshawar", "پشاور"] },
  { district: "Dera Ismail Khan", lng: 70.902, lat: 31.832, aliases: ["dera ismail khan", "d i khan", "dikhan", "ڈیرہ اسماعیل خان"] },
  { district: "Dera Ghazi Khan", lng: 70.635, lat: 30.056, aliases: ["dera ghazi khan", "d g khan", "dgkhan", "ڈیرہ غازی خان"] },
  { district: "Layyah", lng: 70.941, lat: 30.961, aliases: ["layyah", "لیہ"] },
  { district: "Rahim Yar Khan", lng: 70.295, lat: 28.42, aliases: ["rahim yar khan", "ryk", "رحیم یار خان"] },
  { district: "Lahore", lng: 74.343, lat: 31.52, aliases: ["lahore", "لاہور"] },
  { district: "Sialkot", lng: 74.531, lat: 32.495, aliases: ["sialkot", "سیالکوٹ"] },
  { district: "Gujranwala", lng: 74.187, lat: 32.161, aliases: ["gujranwala", "گوجرانوالہ"] },
  { district: "Faisalabad", lng: 73.079, lat: 31.418, aliases: ["faisalabad", "فیصل آباد"] },
  { district: "Sargodha", lng: 72.671, lat: 32.084, aliases: ["sargodha", "سرگودھا"] },
  { district: "Okara", lng: 73.453, lat: 30.808, aliases: ["okara", "اوکاڑہ"] },
  { district: "Sahiwal", lng: 73.111, lat: 30.668, aliases: ["sahiwal", "ساہیوال"] },
  { district: "Vehari", lng: 72.352, lat: 30.044, aliases: ["vehari", "وہاڑی"] },
  { district: "Kasur", lng: 74.52, lat: 31.02, aliases: ["kasur", "sutlej", "قصور"] },
  { district: "Nasirabad", lng: 67.916, lat: 28.532, aliases: ["nasirabad", "نصیرآباد"] },
  { district: "Jaffarabad", lng: 68.25, lat: 28.348, aliases: ["jaffarabad", "jafarabad", "جعفرآباد"] },
];

/**
 * Resolve explicit GPS coordinates or a Pakistani district name from free-form claim text.
 * Checks explicit lat/lng coordinates inside Pakistan (lat 23..38, lng 60..78) before district names.
 */
export function resolveLocationFromText(
  text: string
): { district: string; lng: number; lat: number } | null {
  const input = (text || "").trim();
  if (!input) return null;

  let matchedDistrict: { district: string; lng: number; lat: number } | null = null;
  for (const spec of PAKISTAN_DISTRICTS) {
    for (const alias of spec.aliases) {
      const isAscii = /^[a-z0-9\s]+$/i.test(alias);
      if (isAscii) {
        const rx = new RegExp(`\\b${alias.replace(/\s+/g, "\\s+")}\\b`, "i");
        if (rx.test(input)) {
          matchedDistrict = { district: spec.district, lng: spec.lng, lat: spec.lat };
          break;
        }
      } else if (input.includes(alias)) {
        matchedDistrict = { district: spec.district, lng: spec.lng, lat: spec.lat };
        break;
      }
    }
    if (matchedDistrict) break;
  }

  // Match explicit coordinates like "29.22, 70.42" or "[GPS: 29.104, 70.329]"
  const gpsRx = /(-?\d{2}(?:\.\d{1,6})?)\s*,\s*(-?\d{2}(?:\.\d{1,6})?)/g;
  for (const m of input.matchAll(gpsRx)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    // lat in [23, 38], lng in [60, 78]
    if (a >= 23 && a <= 38 && b >= 60 && b <= 78) {
      return {
        district: matchedDistrict?.district || "Field GPS Pin",
        lng: Number(b.toFixed(6)),
        lat: Number(a.toFixed(6)),
      };
    }
    // Also support lng, lat order
    if (b >= 23 && b <= 38 && a >= 60 && a <= 78) {
      return {
        district: matchedDistrict?.district || "Field GPS Pin",
        lng: Number(a.toFixed(6)),
        lat: Number(b.toFixed(6)),
      };
    }
  }

  return matchedDistrict;
}

/**
 * Deterministic fallback floodplain coordinate inside the Indus/Chenab agricultural belt
 * when an arbitrary custom plot code has no district name or GPS attached.
 */
export function fallbackCoordForPlotCode(plotCode: string): {
  district: string;
  lng: number;
  lat: number;
} {
  let hash = 0;
  for (let i = 0; i < plotCode.length; i++) {
    hash = (hash * 31 + plotCode.charCodeAt(i)) >>> 0;
  }
  const anchors = PAKISTAN_DISTRICTS.slice(0, 6); // Muzaffargarh, Rajanpur, Jhang, Multan, Bahawalpur, Dadu
  const base = anchors[hash % anchors.length];
  const dLng = (((hash >> 4) % 15) - 7) * 0.0025;
  const dLat = (((hash >> 8) % 15) - 7) * 0.002;
  return {
    district: base.district,
    lng: Number((base.lng + dLng).toFixed(6)),
    lat: Number((base.lat + dLat).toFixed(6)),
  };
}
