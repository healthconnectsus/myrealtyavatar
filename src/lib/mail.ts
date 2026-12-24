import "server-only";
import { limit } from "./account";

/** Links in an email always point at our own address, whatever address the request came in on. */
const site = () => {
  if (process.env.VERCEL_ENV === "production") return "https://www.myrealtyavatar.com";
  return process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : "http://localhost:3000";
};
const FROM = process.env.EMAIL_FROM || "MyRealtyAvatar <invites@myrealtyavatar.com>";

/** Names people typed go into an email that carries our name, so they must not become links or extra lines there. */
const plain = (text: string) => text.replace(/\s+/g, " ").replace(/[<>/\\@]|:(?=\S)/g, " ").replace(/\.(?=\S)/g, ". ").replace(/ +/g, " ").trim();
const html = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** Call this before anything is saved: one person can send so many invitations an hour, and one address can get so many. */
export async function limitInvites(sender: string, to: string) {
  await limit("mail", 40, sender);
  await limit("mail-to", 5, `mail ${to.toLowerCase()}`);
}

export type Invitation = {
  to: string;
  /** Who gets it, when we know. */
  name?: string;
  from: { name: string; email: string };
  /** The rest of the sentence that starts with the sender's name. */
  asks: string;
  gets: string;
  button: string;
  path: string;
};

/** Sends an invitation through Resend and says whether Resend took it. It never throws, so that an account just made isn't lost. */
export async function sendInvitation({ to, name, from, asks, gets, button, path }: Invitation) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("Invitation not sent: RESEND_API_KEY is not set here.");
    return false;
  }
  const link = site() + path;
  const sender = plain(from.name) || "Someone";
  const hello = name ? `Hello ${plain(name)},` : "Hello,";
  const lead = `${sender} (${from.email}) ${plain(asks)}.`;
  const foot = `The link is only for you. It works once, for 7 days. If you don’t know ${sender}, ignore this email and nothing happens.`;
  const text = [hello, lead, gets, `${button}: ${link}`, foot, "MyRealtyAvatar"].join("\n\n");
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head>
<body style="margin:0;background:#f4f6f7;font-family:Helvetica,Arial,sans-serif;color:#14181d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px"><tr><td style="padding:32px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://www.myrealtyavatar.com/avatar/nina.jpg" width="56" height="56" alt="" style="display:block;border-radius:28px;object-fit:cover;object-position:top"></td>
<td style="padding-left:14px;font-size:18px;font-weight:bold">MyRealtyAvatar</td></tr></table>
<p style="margin:26px 0 0;font-size:16px;line-height:1.55">${html(hello)}</p>
<p style="margin:12px 0 0;font-size:16px;line-height:1.55">${html(lead)}</p>
<p style="margin:12px 0 26px;font-size:16px;line-height:1.55">${html(gets)}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#00705e;border-radius:99px"><a href="${html(link)}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">${html(button)}</a></td></tr></table>
<p style="margin:26px 0 0;font-size:13px;line-height:1.5;color:#5b6570">If the button doesn’t work, open this address:<br><a href="${html(link)}" style="color:#00705e;word-break:break-all">${html(link)}</a></p>
<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#5b6570">${html(foot)}</p>
</td></tr></table></td></tr></table></body></html>`;
  try {
    const response = await fetch(`${process.env.RESEND_BASE_URL || "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [to], reply_to: from.email, subject: `${sender} ${plain(asks)}`.slice(0, 150), html: body, text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return true;
    // Resend's own reason, such as a domain that isn't verified yet. It never holds the key.
    console.error("Invitation not sent:", response.status, (await response.text()).slice(0, 500));
  } catch (error) {
    console.error("Invitation not sent:", error);
  }
  return false;
}
