import { query } from "@/lib/db";
import { ownPage, Refused, requireMe, route, uuid } from "@/lib/home";

/** Takes an invitation back. The link in the email stops working. */
export const DELETE = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    if (!me.is_owner) throw new Refused("Only the person who opened this home can do that.", 403);
    await query("delete from home_invite where id = $1 and home_id = $2", [uuid((await params).id), me.home_id]);
  });
