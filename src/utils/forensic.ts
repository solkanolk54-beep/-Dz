export interface ForensicManifestInput {
  caseSeed: string;
  latitude: number;
  longitude: number;
  receiptNumber: string;
  ntpTimestampIso: string;
  imageByteSize: number;
}

export function buildForensicManifestString(input: ForensicManifestInput): string {
  return [
    `seed=${input.caseSeed}`,
    `lat=${input.latitude.toFixed(6)}`,
    `lng=${input.longitude.toFixed(6)}`,
    `receipt=${input.receiptNumber.trim()}`,
    `ntp=${input.ntpTimestampIso}`,
    `bytes=${input.imageByteSize}`,
  ].join('|');
}

export async function computeClientForensicSha256(
  imageBytes: ArrayBuffer | null,
  manifest: ForensicManifestInput,
): Promise<string> {
  const encoder = new TextEncoder();
  const manifestBytes = encoder.encode(buildForensicManifestString(manifest));

  const combined = new Uint8Array(
    (imageBytes ? imageBytes.byteLength : 0) + manifestBytes.byteLength,
  );
  if (imageBytes) {
    combined.set(new Uint8Array(imageBytes), 0);
    combined.set(manifestBytes, imageBytes.byteLength);
  } else {
    combined.set(manifestBytes, 0);
  }

  const digest = await crypto.subtle.digest('SHA-256', combined);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
