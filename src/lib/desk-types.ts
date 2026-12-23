import type { AdvisorId, Event, Property, Work } from "./types";

export type Role = "user" | "agent" | "admin" | "super";
export type Area = "user" | "admin" | "super";
export const areaOf = (role: Role): Area => (role === "agent" ? "admin" : role);
export const areaPath: Record<Area, string> = { user: "/dashboard", admin: "/admin", super: "/super" };
export const roleName: Record<Role, string> = { user: "Client", agent: "Agent", admin: "Agency admin", super: "Super admin" };

export type Stage = "new" | "working" | "offer" | "contract" | "closed";
export const stages: [Stage, string][] = [["new", "New"], ["working", "Touring or preparing"], ["offer", "Offer"], ["contract", "Under contract"], ["closed", "Closed"]];
export const stageName = (stage: Stage) => stages.find(([id]) => id === stage)![1];

export type Me = { id: string; name: string; email: string; photo: string | null; role: Role; sandbox: boolean };
export type Person = { id: string; agency_id: string | null; agency: string | null; role: Role; name: string; email: string; photo: string | null; status: "invited" | "active" | "suspended"; seen_at: string | null; created_at: string };
export type Client = {
  id: string; agent_id: string | null; account_id: string | null; login: Person["status"] | null; name: string; side: "buyer" | "seller"; stage: Stage; area: string; budget: number; note: string;
  created_at: string; moved_at: string; live: boolean; address: string | null; notes: number; photos: number;
};
export type Task = { id: string; client_id: string; owner: "client" | "agent"; title: string; due: string | null; done_at: string | null };
export type Log = { id: number; actor: string; text: string; agency: string | null; created_at: string };
export type Listing = { id: string; address: string; city: string; price: number; beds: number; baths: number; sqft: number; verdict: "maybe" | "yes" | "no" };
export type Agency = { id: string; name: string; city: string; advisor: AdvisorId; greeting: string; status: "active" | "paused"; created_at: string };
export type Inquiry = { id: string; name: string; email: string; topic: string; message: string; status: "new" | "open" | "done"; created_at: string };

/** What sets the line: the payment (or the take-home), the homes it is compared with, a missed must-have, or an open question. */
export type Hold = "money" | "homes" | "must" | "open";
export type Must = { text: string; met: boolean | null };
export type Sent = { line: number; price: number; hold: Hold; at: string };
export type Counter = { price: number; text: string; at: string };
export type Decision = { limit: number; down: number; musts: Must[]; sent: Sent | null; counter: Counter | null; answer: "go" | "hold" | null };

export type UserDesk = {
  area: "user"; me: Me; agency: Agency | null; agent: { name: string; email: string; photo: string | null } | null; tasks: Task[]; listings: Listing[]; decision: Decision;
  home: { property: Property; placeholder: boolean; works: Work[]; events: Event[]; seen: number; notes: number; photos: number; people: number; published: boolean };
};
export type AdminDesk = {
  area: "admin"; me: Me; agency: Agency; people: Person[]; clients: Client[]; tasks: Task[]; log: Log[]; offered: AdvisorId[];
  lines: ({ client_id: string } & Pick<Decision, "sent" | "counter" | "answer">)[];
  feed: { id: number; client_id: string; author: string; own: boolean; kind: string; text: string; created_at: string }[];
};
export type SuperDesk = {
  area: "super"; me: Me; agencies: (Agency & { people: number; clients: number; closed: number })[]; people: Person[]; inquiries: Inquiry[]; log: Log[]; offered: AdvisorId[];
  /** What sets each line that clients sent, without names. */
  holds: Hold[];
  clients: { created_at: string; stage: Stage; moved_at: string }[];
  /** Only for the real platform, never for a sample one. */
  system: { bytes: number; limit: number; homes: number; notes: number; photos: number; samples: number; environment: string; commit: string; migrations: number; homesByDay: string[] } | null;
};
export type Desk = UserDesk | AdminDesk | SuperDesk;
export const contactTopics = ["Question about the site", "Brokerage or agent team", "Partnership", "My data", "Something isn’t working"] as const;
