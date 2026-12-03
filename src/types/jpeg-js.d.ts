declare module "jpeg-js" {
  export interface BufferRet {
    data: Uint8Array;
    width: number;
    height: number;
    comments?: string[];
  }
  export function decode(
    jpegData: Uint8Array | ArrayBuffer,
    opts?: { useTArray?: boolean; colorTransform?: boolean; formatAsRGBA?: boolean; tolerantDecoding?: boolean; maxResolutionInMP?: number; maxMemoryUsageInMB?: number }
  ): BufferRet;
  export function encode(
    imgData: { data: Uint8Array; width: number; height: number },
    quality?: number
  ): { data: Uint8Array; width: number; height: number };
}
