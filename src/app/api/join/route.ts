import { joinHome, ownPage, Refused, route, text } from "@/lib/home";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const body = await request.json();
    const name = text(body.name, 40);
    if (!name) throw new Refused("Add your name, so the team knows who you are.");
    await joinHome(text(body.token, 80), name);
  });
