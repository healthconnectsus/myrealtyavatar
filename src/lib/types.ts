export type Mode = "buyer" | "seller";
export type AdvisorId = "nina" | "mateo" | "amara" | "aiko";

export type Property = {
  mode: Mode;
  address: string;
  city: string;
  price: number;
  beds: number;
  baths: number;
  sqft: number;
  payoff: number;
  is_sample: boolean;
};

/** A renovation the person picked, with the cost they expect to pay. */
export type Work = { id: string; cost: number };

export type Deck = { title: string; intro: string; steps: string[]; photos: string[]; advisor: AdvisorId };

export type Member = { id: string; name: string; role: string; is_owner: boolean; sample: boolean; agent: boolean; online: boolean; me: boolean };
export type Note = {
  id: string;
  member_id: string;
  author: string;
  title: string;
  body: string;
  audio: string | null;
  seconds: number;
  shared: boolean;
  mine: boolean;
  created_at: string;
};
export type Photo = { id: string; author: string; room: string; url: string; shared: boolean; mine: boolean; created_at: string };
export type Event = { id: number; author: string; mine: boolean; kind: string; text: string; ref: string | null; created_at: string };

export type HomeState = {
  property: Property;
  works: Work[];
  deck: Deck;
  deckPublished: boolean;
  deckToken: string;
  inviteToken: string;
  expires_at: string;
  me: { id: string; name: string; is_owner: boolean; seen: number; account: boolean };
  /** Asked by email and not here yet. Only the person who opened the home sees them. */
  invited: { id: string; email: string }[];
  members: Member[];
  notes: Note[];
  photos: Photo[];
  events: Event[];
};
