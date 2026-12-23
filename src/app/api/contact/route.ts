import { emailOk, limit } from "@/lib/account";
import { query } from "@/lib/db";
import { contactTopics } from "@/lib/desk-types";
import { readBody } from "@/lib/guard";
import { ownPage, Refused, route, text } from "@/lib/home";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const body = await readBody(request);
    const name = text(body.name, 60), email = text(body.email, 120), message = text(body.message, 2000);
    const topic = contactTopics.find((item) => item === body.topic);
    if (!name) throw new Refused("Add your name.");
    if (!emailOk(email)) throw new Refused("Check the email address, so we can answer you.");
    if (!topic) throw new Refused("Pick a topic.");
    if (!message) throw new Refused("Write your message first.");
    await limit("contact", 5);
    await query("insert into inquiry (name, email, topic, message) values ($1, $2, $3, $4)", [name, email, topic, message]);
  });
