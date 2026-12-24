import { readBody } from "@/lib/guard";
import { ownPage, route, text } from "@/lib/home";
import { joinByEmail } from "@/lib/team-invite";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const body = await readBody(request);
    await joinByEmail(text(body.token, 80), text(body.name, 60), body.password);
    return { to: "/home?tab=team" };
  });
