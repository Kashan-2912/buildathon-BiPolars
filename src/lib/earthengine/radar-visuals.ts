export interface RadarThumbs {
  pre: string;
  post: string;
  mask: string;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(seed: number): () => number {
  let s = seed || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function projectPolygonToSvg(
  ring: [number, number][],
  width: number,
  height: number,
  pad: number
): string {
  const lngs = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const spanX = Math.max(maxLng - minLng, 0.0005);
  const spanY = Math.max(maxLat - minLat, 0.0005);

  return ring
    .map(([lng, lat]) => {
      const x = pad + ((lng - minLng) / spanX) * (width - pad * 2);
      const y = height - pad - ((lat - minLat) / spanY) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function toSvgDataUri(svg: string): string {
  const encoded = encodeURIComponent(svg)
    .replace(/'/g, "%27")
    .replace(/"/g, "%22");
  return `data:image/svg+xml;utf8,${encoded}`;
}

/**
 * Generates crisp, deterministic SAR Sentinel-1 visual tiles (Pre-flood VV, Post-flood VV,
 * and Binary Flood Mask overlay) for a given polygon and flooded_pct.
 */
export function generateRadarThumbs(params: {
  plotId: string;
  ring: [number, number][];
  floodedPct: number;
  preDate: string;
  postDate: string;
}): RadarThumbs {
  const W = 400;
  const H = 300;
  const polyPoints = projectPolygonToSvg(params.ring, W, H, 48);
  const rand = seededRand(hashSeed(params.plotId + params.postDate));

  // Create deterministic speckle cells across a 20x15 grid
  const cols = 20;
  const rows = 15;
  const cw = W / cols;
  const ch = H / rows;

  let preCells = "";
  let postCells = "";
  let maskCells = "";

  const floodRatio = Math.max(0, Math.min(1, params.floodedPct / 100));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const n = rand();
      const baseGray = Math.round(70 + n * 85); // SAR backscatter texture
      const x = (c * cw).toFixed(1);
      const y = (r * ch).toFixed(1);

      preCells += `<rect x="${x}" y="${y}" width="${cw + 0.5}" height="${ch + 0.5}" fill="rgb(${baseGray},${baseGray},${baseGray})" />`;

      // Spatial flood cluster wave inside field
      const wave =
        (Math.sin(c * 0.45 + r * 0.35) + 1) * 0.25 +
        (r / rows) * 0.45 +
        n * 0.3;
      const isFlooded = floodRatio > 0.02 && wave < floodRatio * 1.05;

      if (isFlooded) {
        // Dark specular reflection in Sentinel-1 VV (below -15 dB)
        const dark = Math.round(14 + n * 24);
        postCells += `<rect x="${x}" y="${y}" width="${cw + 0.5}" height="${ch + 0.5}" fill="rgb(${dark},${dark + 8},${dark + 22})" />`;
        maskCells += `<rect x="${x}" y="${y}" width="${cw + 0.5}" height="${ch + 0.5}" fill="rgba(0,114,178,0.68)" />`;
      } else {
        const postGray = Math.round(68 + n * 82);
        postCells += `<rect x="${x}" y="${y}" width="${cw + 0.5}" height="${ch + 0.5}" fill="rgb(${postGray},${postGray},${postGray})" />`;
      }
    }
  }

  const clipDef = `<defs><clipPath id="plotClip"><polygon points="${polyPoints}" /></clipPath></defs>`;
  const plotOutline = `<polygon points="${polyPoints}" fill="none" stroke="#E69F00" stroke-width="2.5" stroke-dasharray="5,3" />`;
  const gridLines = `<g stroke="rgba(255,255,255,0.08)" stroke-width="0.5"><line x1="0" y1="100" x2="400" y2="100"/><line x1="0" y1="200" x2="400" y2="200"/><line x1="133" y1="0" x2="133" y2="300"/><line x1="266" y1="0" x2="266" y2="300"/></g>`;

  const preSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${clipDef}<rect width="${W}" height="${H}" fill="#1b2430"/>${preCells}${gridLines}<polygon points="${polyPoints}" fill="rgba(86,180,233,0.10)" />${plotOutline}<rect x="10" y="10" width="166" height="24" rx="4" fill="rgba(15,23,42,0.85)"/><text x="18" y="26" fill="#f8fafc" font-family="monospace" font-size="11">PRE S1-VV ${params.preDate}</text></svg>`;

  const postSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${clipDef}<rect width="${W}" height="${H}" fill="#0f172a"/>${preCells}<g clip-path="url(#plotClip)">${postCells}</g>${gridLines}${plotOutline}<rect x="10" y="10" width="174" height="24" rx="4" fill="rgba(15,23,42,0.85)"/><text x="18" y="26" fill="#f8fafc" font-family="monospace" font-size="11">POST S1-VV ${params.postDate}</text><rect x="275" y="10" width="115" height="24" rx="4" fill="rgba(0,114,178,0.9)"/><text x="283" y="26" fill="#ffffff" font-family="monospace" font-size="11">FLOOD ${params.floodedPct.toFixed(1)}%</text></svg>`;

  const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${clipDef}<rect width="${W}" height="${H}" fill="#0f172a"/>${preCells}<g clip-path="url(#plotClip)">${maskCells}</g>${gridLines}${plotOutline}<rect x="10" y="10" width="188" height="24" rx="4" fill="rgba(15,23,42,0.85)"/><text x="18" y="26" fill="#38bdf8" font-family="monospace" font-size="11">WATER MASK ${params.floodedPct.toFixed(1)}%</text></svg>`;

  return {
    pre: toSvgDataUri(preSvg),
    post: toSvgDataUri(postSvg),
    mask: toSvgDataUri(maskSvg),
  };
}
