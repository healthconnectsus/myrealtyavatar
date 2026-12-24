import { one, query } from "@/lib/db";
import { newInvite, ownPage, Refused, REMOVED, requireMe, route, uuid } from "@/lib/home";

/** The person who opened the home takes somebody off the team. The invitation changes too, or they could walk back in. */
export const DELETE = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    if (!me.is_owner) throw new Refused("Only the person who opened this home can do that.", 403);
    const id = uuid((await params).id);
    // The agent reads the home through the agency, so taking this row away would only look like shutting them out.
    if (await one("select 1 as x from client where agent_member_id = $1", [id])) throw new Refused("This is your agent. Ask the agency to close your file with them.", 409);
    const gone = await one<{ id: string }>(
      "update member set role = $3, token_hash = 'removed ' || id where id = $1 and home_id = $2 and not is_owner and token_hash is not null and role <> $3 returning id",
      [id, me.home_id, REMOVED],
    );
    if (!gone) throw new Refused("This person isn’t on the team.", 404);
    await query("update client set member_id = null where member_id = $1", [gone.id]); // somebody with an account gets an empty home of their own again
    await query("delete from watch where member_id = $1", [gone.id]); // nothing they asked for is announced any more
    await newInvite(me.home_id);
  });
