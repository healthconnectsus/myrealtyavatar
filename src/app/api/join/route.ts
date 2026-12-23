import { limit, readBody } from "@/lib/guard";
import { joinHome, ownPage, Refused, route, text } from "@/lib/home";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    await limit("join");
    const body = await readBody(request);
    const name = text(body.name, 40);
    if (!name) throw new Refused("Add your name, so the team knows who you are.");
    await joinHome(text(body.token, 80), name);
  });
