import { importX509, jwtVerify, type JWTPayload } from "jose";

let certificates: { expiresAt: number; byKid: Record<string, string> } | null = null;

async function googleCertificates(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certificates && certificates.expiresAt > now) return certificates.byKid;
  const res = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
    { signal: AbortSignal.timeout(8_000) }
  );
  if (!res.ok) throw new Error("Could not verify Google sign-in");
  const byKid = (await res.json()) as Record<string, string>;
  certificates = { expiresAt: now + 60 * 60 * 1000, byKid };
  return byKid;
}

export async function verifyFirebaseIdToken(token: string): Promise<JWTPayload> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (!projectId) throw new Error("Firebase project is not configured");
  const certs = await googleCertificates();
  const { payload } = await jwtVerify(
    token,
    async (header) => {
      const pem = header.kid ? certs[header.kid] : undefined;
      if (!pem) throw new Error("Unknown Google signing key");
      return importX509(pem, "RS256");
    },
    {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    }
  );
  if (!payload.sub) throw new Error("Google account is missing");
  return payload;
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}
