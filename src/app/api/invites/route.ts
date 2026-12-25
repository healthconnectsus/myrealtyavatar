import { readBody } from "@/lib/guard";
import { ownPage, requireMe, route, text } from "@/lib/home";
import { inviteByEmail } from "@/lib/team-invite";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    await inviteByEmail(me, text((await readBody(request)).email, 120));
  });
