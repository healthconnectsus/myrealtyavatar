/** Serves the living advisors and answers typed questions (src/lib/avatar.ts). */
const AVATARS = "https://www.myavatarandme.com";

/** What a page may load. Anything from another site has to be added here first. */
export const policy = (scripts: string) =>
  [
    "default-src 'self'",
    `script-src 'self' ${scripts} ${AVATARS}${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${AVATARS}`,
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src 'self' blob: data: ${AVATARS}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
