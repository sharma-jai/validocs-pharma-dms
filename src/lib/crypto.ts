import crypto from "crypto";

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  "validocs-21cfr-part11-demo-secret-key-change-in-production-2026";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function sha256(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function computeContentHash(html: string, versionNumber: string): string {
  return sha256(`${versionNumber}::${html.trim()}`);
}

export function computeSignatureHash(params: {
  signerId: string;
  signerEmail: string;
  meaning: string;
  documentHash: string;
  signedAtIso: string;
}): string {
  return sha256(
    `${params.signerId}|${params.signerEmail}|${params.meaning}|${params.documentHash}|${params.signedAtIso}`
  );
}

export function computeAuditEntryHash(params: {
  sequenceNumber: number;
  timestampIso: string;
  actorEmail: string;
  category: string;
  action: string;
  entityRef: string;
  fieldChanged: string;
  oldValue: string;
  newValue: string;
  reason: string;
  prevHash: string;
}): string {
  const payload = [
    params.sequenceNumber,
    params.timestampIso,
    params.actorEmail,
    params.category,
    params.action,
    params.entityRef,
    params.fieldChanged,
    params.oldValue,
    params.newValue,
    params.reason,
    params.prevHash,
  ].join("|");
  return sha256(payload);
}

export interface SessionPayload {
  userId: string;
  email: string;
  role: string;
  iat: number;
  lastActivity: number;
}

export function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", SESSION_SECRET)
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!decoded.userId || !decoded.email) return null;
    return decoded;
  } catch {
    return null;
  }
}
