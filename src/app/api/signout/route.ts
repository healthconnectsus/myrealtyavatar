import { endSession } from "@/lib/account";
import { query } from "@/lib/db";
import { ownPage, route } from "@/lib/home";
import { findAccount } from "@/lib/session";

export const POST = () =>
  route(async () => {
    await ownPage();
    const account = await findAccount();
    await endSession();
    // Leaving the sample deletes it. The demo home itself stays.
    if (account?.sandbox_id) await query("delete from sandbox where id = $1", [account.sandbox_id]);
  });
