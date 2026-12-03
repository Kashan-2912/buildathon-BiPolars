import * as jpeg from "jpeg-js";

function toAsciiBytes(str: string): number[] {
  return Array.from(str).map((c) => c.charCodeAt(0));
}

function uint16BE(val: number): [number, number] {
  return [(val >> 8) & 0xff, val & 0xff];
}

function uint32BE(val: number): [number, number, number, number] {
  return [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
}

function toDmsRationals(decimalDeg: number): [number, number, number, number, number, number] {
  const abs = Math.abs(decimalDeg);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = Math.round((minFloat - min) * 60 * 1000);
  return [deg, 1, min, 1, sec, 1000];
}

/**
 * Creates a real, valid JPEG buffer with optional embedded EXIF GPS & DateTimeOriginal
 * (plus optional water-like blue-brown pixels so both exifr and perceptual dHash work realistically).
 */
export function createSyntheticJpeg(options: {
  lat?: number;
  lng?: number;
  takenAt?: string; // "YYYY:MM:DD HH:MM:SS" or ISO
  variant?: "flooded" | "dry" | "distinct";
  seedOffset?: number;
  quality?: number;
}): Uint8Array {
  const width = 64;
  const height = 48;
  const rgba = new Uint8Array(width * height * 4);
  const offset = options.seedOffset ?? 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (options.variant === "dry") {
        // Warm golden-green dry crop rows with smooth gradient
        rgba[idx] = Math.min(255, 140 + Math.round((x / width) * 60));
        rgba[idx + 1] = Math.min(255, 145 + Math.round((y / height) * 55));
        rgba[idx + 2] = 65;
      } else if (options.variant === "distinct") {
        // High-contrast diagonal checkerboard for distinct pHash separation
        const stripe = (x + y + offset) % 16 < 8 ? 225 : 30;
        rgba[idx] = stripe;
        rgba[idx + 1] = 110;
        rgba[idx + 2] = 255 - stripe;
      } else {
        // Smooth sky horizon + flooded field reflection gradient (stable across JPEG compression)
        if (y < height * 0.38) {
          rgba[idx] = 155 + Math.round((x / width) * 35);
          rgba[idx + 1] = 185 + Math.round((x / width) * 35);
          rgba[idx + 2] = 225;
        } else {
          rgba[idx] = 72 + Math.round(((width - x) / width) * 45);
          rgba[idx + 1] = 88 + Math.round((y / height) * 45);
          rgba[idx + 2] = 105 + Math.round(((width - x) / width) * 40);
        }
      }
      rgba[idx + 3] = 255;
    }
  }

  const encoded = jpeg.encode({ data: rgba, width, height }, options.quality ?? 85);
  const rawBytes = new Uint8Array(encoded.data);

  if (
    options.lat === undefined &&
    options.lng === undefined &&
    options.takenAt === undefined
  ) {
    return rawBytes;
  }

  // Build minimal Big-Endian TIFF/EXIF APP1 block and insert right after SOI (FF D8)
  const exifData = buildExifApp1(options.lat, options.lng, options.takenAt);
  const out = new Uint8Array(2 + exifData.length + (rawBytes.length - 2));
  out[0] = rawBytes[0]; // 0xFF
  out[1] = rawBytes[1]; // 0xD8
  out.set(exifData, 2);
  out.set(rawBytes.slice(2), 2 + exifData.length);
  return out;
}

function buildExifApp1(
  lat?: number,
  lng?: number,
  takenAt?: string
): Uint8Array {
  // Construct TIFF bytes starting at offset 0 (Big-Endian "MM")
  const tiff: number[] = [
    0x4d, 0x4d, // "MM"
    0x00, 0x2a, // 42
    0x00, 0x00, 0x00, 0x08, // offset to IFD0 = 8
  ];

  const hasGps = lat !== undefined && lng !== undefined;
  const hasTime = takenAt !== undefined;

  const ifd0Entries: Array<{ tag: number; type: number; count: number; valueOrOffset: number }> = [];
  const extraData: number[] = [];

  // Placeholder offsets resolved after layout
  const ifd0Count = (hasTime ? 1 : 0) + (hasGps ? 1 : 0);
  const ifd0Size = 2 + ifd0Count * 12 + 4;
  let cursor = 8 + ifd0Size;

  let exifIfdOffset = 0;
  let dateStrOffset = 0;
  let formattedDate = "";
  if (hasTime && takenAt) {
    formattedDate = takenAt.includes("T")
      ? takenAt.slice(0, 19).replace("T", " ").replace(/-/g, ":")
      : takenAt;
    if (formattedDate.length === 10) formattedDate += " 10:30:00";
    // ExifIFD pointer tag 0x8769
    exifIfdOffset = cursor;
    // ExifIFD has 1 entry (DateTimeOriginal 0x9003)
    const exifIfdSize = 2 + 1 * 12 + 4;
    dateStrOffset = exifIfdOffset + exifIfdSize;
    const dateBytes = [...toAsciiBytes(formattedDate), 0];

    ifd0Entries.push({
      tag: 0x8769,
      type: 4, // LONG
      count: 1,
      valueOrOffset: exifIfdOffset,
    });

    // Write ExifIFD
    extraData.push(...uint16BE(1)); // count
    extraData.push(...uint16BE(0x9003)); // DateTimeOriginal
    extraData.push(...uint16BE(2)); // ASCII
    extraData.push(...uint32BE(dateBytes.length));
    extraData.push(...uint32BE(dateStrOffset));
    extraData.push(...uint32BE(0)); // next IFD
    extraData.push(...dateBytes);

    cursor += exifIfdSize + dateBytes.length;
  }

  if (hasGps && lat !== undefined && lng !== undefined) {
    const gpsIfdOffset = cursor;
    ifd0Entries.push({
      tag: 0x8825, // GPSInfoIFDPointer
      type: 4,
      count: 1,
      valueOrOffset: gpsIfdOffset,
    });

    // 4 GPS entries: 1(LatRef), 2(Lat), 3(LngRef), 4(Lng)
    const gpsIfdSize = 2 + 4 * 12 + 4;
    const latValsOffset = gpsIfdOffset + gpsIfdSize;
    const lngValsOffset = latValsOffset + 24;

    const latRef = lat >= 0 ? "N" : "S";
    const lngRef = lng >= 0 ? "E" : "W";

    // Tag 1: GPSLatitudeRef (ASCII count 2 inline)
    extraData.push(...uint16BE(4)); // 4 entries
    extraData.push(...uint16BE(0x0001), ...uint16BE(2), ...uint32BE(2));
    extraData.push(latRef.charCodeAt(0), 0, 0, 0);

    // Tag 2: GPSLatitude (3 RATIONALs = 24 bytes)
    extraData.push(...uint16BE(0x0002), ...uint16BE(5), ...uint32BE(3));
    extraData.push(...uint32BE(latValsOffset));

    // Tag 3: GPSLongitudeRef (ASCII count 2 inline)
    extraData.push(...uint16BE(0x0003), ...uint16BE(2), ...uint32BE(2));
    extraData.push(lngRef.charCodeAt(0), 0, 0, 0);

    // Tag 4: GPSLongitude (3 RATIONALs = 24 bytes)
    extraData.push(...uint16BE(0x0004), ...uint16BE(5), ...uint32BE(3));
    extraData.push(...uint32BE(lngValsOffset));

    extraData.push(...uint32BE(0)); // next IFD

    const latRat = toDmsRationals(lat);
    for (const v of latRat) extraData.push(...uint32BE(v));
    const lngRat = toDmsRationals(lng);
    for (const v of lngRat) extraData.push(...uint32BE(v));
  }

  // Sort IFD0 entries by tag ID ascending per TIFF spec
  ifd0Entries.sort((a, b) => a.tag - b.tag);
  tiff.push(...uint16BE(ifd0Entries.length));
  for (const e of ifd0Entries) {
    tiff.push(...uint16BE(e.tag), ...uint16BE(e.type), ...uint32BE(e.count), ...uint32BE(e.valueOrOffset));
  }
  tiff.push(...uint32BE(0));
  tiff.push(...extraData);

  const exifHeader = [...toAsciiBytes("Exif"), 0, 0];
  const app1Payload = [...exifHeader, ...tiff];
  const length = app1Payload.length + 2;
  return new Uint8Array([0xff, 0xe1, ...uint16BE(length), ...app1Payload]);
}
