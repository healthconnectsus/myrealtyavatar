import { NextResponse, type NextRequest } from "next/server";
import { policy } from "@/lib/policy";

/**
 * Pages that show what people wrote get a stricter policy: a script runs only with this visit's own one-time key.
 * They have to be rendered per visit for that (connection() in the page). All other pages are built ahead and use next.config.ts.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const value = policy(`'nonce-${nonce}' 'strict-dynamic'`);
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", value);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", value);
  return response;
}

export const config = { matcher: ["/home/:path*", "/decide/:path*", "/join/:path*", "/p/:path*", "/dashboard/:path*", "/admin/:path*", "/super/:path*", "/signin", "/welcome/:path*", "/register/:path*"] };
