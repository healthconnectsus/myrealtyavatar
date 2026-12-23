import { Landing } from "@/components/landing";
import { readMarket } from "@/lib/market-data";
import "@/styles/landing.css";

/** The front page shows current figures, so it is built again twice a day. */
export const revalidate = 43200;

export default async function Page() {
  return <Landing first={await readMarket("19740")} />;
}
