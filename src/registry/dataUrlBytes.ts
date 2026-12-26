/** Decode a signature `data:` URL (or raw base64) without `fetch()`, which CSP `connect-src` blocks. */
export function bytesFromDataUrl(value: string): Uint8Array {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("Signature image is empty.");
  const comma = trimmed.indexOf(",");
  const header = comma >= 0 ? trimmed.slice(0, comma) : "";
  const payload = (comma >= 0 ? trimmed.slice(comma + 1) : trimmed).replace(/\s/g, "");
  if (!payload) throw new Error("Signature image is empty.");
  if (comma >= 0) {
    if (!/^data:/i.test(header) || !/;base64/i.test(header)) {
      throw new Error("Signature image must be a base64 data URL.");
    }
  }
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function mimeFromDataUrl(value: string, fallback = "application/octet-stream") {
  const match = /^data:([^;,]+)/i.exec(value.trim());
  return match?.[1] || fallback;
}

export function blobFromDataUrl(value: string): Blob {
  const bytes = bytesFromDataUrl(value);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: mimeFromDataUrl(value) });
}
