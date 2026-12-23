import { acceptInvite } from "@/lib/account";
import { areaOf, areaPath } from "@/lib/desk-types";
import { readBody } from "@/lib/guard";
import { ownPage, route, text } from "@/lib/home";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const body = await readBody(request);
    const role = await acceptInvite(text(body.token, 80), text(body.name, 60), text(body.email, 120), body.password);
    return { to: areaPath[areaOf(role)] };
  });
