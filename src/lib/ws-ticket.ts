import { jwtVerify, SignJWT } from "jose";

/**
 * Short-lived ticket that proves who a WebSocket client is.
 * The Next.js app signs it (the user is already logged in there); the WebSocket
 * server verifies it. This works even when the two run on different domains,
 * where the Auth.js session cookie wouldn't be sent.
 */
const ISSUER = "voxelmarket-app";
const AUDIENCE = "voxelmarket-ws";
const TTL = "60s";

export type TicketClaims = { userId: string; name: string };

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET must be set");
  return new TextEncoder().encode(secret);
}

export function signTicket(claims: TicketClaims) {
  return new SignJWT({ name: claims.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(TTL)
    .sign(key());
}

export async function verifyTicket(token: string): Promise<TicketClaims> {
  const { payload } = await jwtVerify(token, key(), {
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithms: ["HS256"],
  });
  if (!payload.sub) throw new Error("Ticket has no subject");
  return { userId: payload.sub, name: String(payload.name ?? "Someone") };
}
