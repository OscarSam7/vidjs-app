import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";

export interface VerifiedGoogleUser {
  email: string;
  name: string;
}

export async function verifyGoogleIdToken(
  credential: string
): Promise<{ ok: true; user: VerifiedGoogleUser } | { ok: false; error: string; status: number }> {
  try {
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!verifyRes.ok) {
      return {
        ok: false,
        error: "El token de Google es inválido o ha expirado.",
        status: 400,
      };
    }

    const tokenInfo = await verifyRes.json();

    const expectedClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (expectedClientId && tokenInfo.aud && tokenInfo.aud !== expectedClientId) {
      return {
        ok: false,
        error: "La credencial de Google no corresponde a esta aplicación.",
        status: 401,
      };
    }

    if (tokenInfo.email_verified === "true" || tokenInfo.email_verified === true) {
      const email = String(tokenInfo.email || "").toLowerCase().trim();
      if (!email) {
        return {
          ok: false,
          error: "Google no proporcionó un correo electrónico válido.",
          status: 400,
        };
      }
      const name = String(tokenInfo.name || tokenInfo.given_name || "Usuario Google").trim();
      return {
        ok: true,
        user: { email, name },
      };
    }

    return {
      ok: false,
      error: "El correo de Google no se encuentra verificado.",
      status: 400,
    };
  } catch (err) {
    console.error("[GOOGLE_TOKEN_VERIFY_ERROR]", err);
    return {
      ok: false,
      error: "No se pudo comunicar con los servidores de autenticación de Google.",
      status: 502,
    };
  }
}

function getPinSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "vidjs_super_secret_fallback_key_2026_dev_only";
  return new TextEncoder().encode(`gpin:${secret}`);
}

export function hashEmailPin(email: string, pin: string): string {
  const secret = process.env.JWT_SECRET || "vidjs_super_secret_fallback_key_2026_dev_only";
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.toLowerCase().trim()}:${pin.trim()}`)
    .digest("hex");
}

export async function signClientPinChallenge(clientId: string, email: string, pin: string): Promise<string> {
  const pinHash = hashEmailPin(email, pin);
  return new SignJWT({
    sub: clientId,
    email: email.toLowerCase().trim(),
    pinHash,
    purpose: "CLIENT_GMAIL_PIN",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(getPinSecret());
}

export async function verifyClientPinChallenge(
  token: string,
  email: string,
  pin: string
): Promise<{ valid: boolean; clientId?: string }> {
  try {
    const { payload } = await jwtVerify(token, getPinSecret());
    if (payload.purpose !== "CLIENT_GMAIL_PIN") return { valid: false };
    const normalizedEmail = email.toLowerCase().trim();
    if (payload.email !== normalizedEmail) return { valid: false };

    const expectedHash = hashEmailPin(normalizedEmail, pin);
    const actualHash = String(payload.pinHash || "");
    if (!actualHash || actualHash.length !== expectedHash.length) {
      return { valid: false };
    }
    const isMatch = crypto.timingSafeEqual(
      Buffer.from(actualHash, "utf8"),
      Buffer.from(expectedHash, "utf8")
    );
    if (!isMatch) return { valid: false };
    return { valid: true, clientId: String(payload.sub || "") };
  } catch {
    return { valid: false };
  }
}

export function hashPasswordSignature(passwordHash: string): string {
  return crypto.createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

export async function signClientResetChallenge(
  clientId: string,
  email: string,
  code: string,
  passwordHash: string
): Promise<string> {
  const codeHash = hashEmailPin(email, code);
  const pwdSig = hashPasswordSignature(passwordHash);
  return new SignJWT({
    sub: clientId,
    email: email.toLowerCase().trim(),
    codeHash,
    pwdSig,
    purpose: "CLIENT_PWD_RESET",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(getPinSecret());
}

export async function verifyClientResetChallenge(
  token: string,
  email: string,
  code: string,
  currentPasswordHash: string
): Promise<{ valid: boolean; clientId?: string }> {
  try {
    const { payload } = await jwtVerify(token, getPinSecret());
    if (payload.purpose !== "CLIENT_PWD_RESET") return { valid: false };
    const normalizedEmail = email.toLowerCase().trim();
    if (payload.email !== normalizedEmail) return { valid: false };

    const expectedPwdSig = hashPasswordSignature(currentPasswordHash);
    const actualPwdSig = String(payload.pwdSig || "");
    if (!actualPwdSig || actualPwdSig !== expectedPwdSig) return { valid: false };

    const expectedHash = hashEmailPin(normalizedEmail, code);
    const actualHash = String(payload.codeHash || "");
    if (!actualHash || actualHash.length !== expectedHash.length) {
      return { valid: false };
    }
    const isMatch = crypto.timingSafeEqual(
      Buffer.from(actualHash, "utf8"),
      Buffer.from(expectedHash, "utf8")
    );
    if (!isMatch) return { valid: false };
    return { valid: true, clientId: String(payload.sub || "") };
  } catch {
    return { valid: false };
  }
}
