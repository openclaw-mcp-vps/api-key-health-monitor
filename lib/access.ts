import crypto from "node:crypto";

const ACCESS_SECRET = process.env.ACCESS_COOKIE_SECRET ?? "dev-local-access-secret";

function signatureForEmail(email: string) {
  return crypto
    .createHmac("sha256", ACCESS_SECRET)
    .update(email.trim().toLowerCase())
    .digest("hex");
}

export function createAccessToken(email: string) {
  const payload = `${email.trim().toLowerCase()}|${signatureForEmail(email)}`;
  return Buffer.from(payload).toString("base64url");
}

export function readAccessToken(token: string | undefined) {
  if (!token) {
    return null;
  }

  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const [email, signature] = decoded.split("|");
    if (!email || !signature) {
      return null;
    }

    const expected = signatureForEmail(email);
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      return null;
    }

    return email;
  } catch {
    return null;
  }
}
