"use client";

import { useState } from "react";
import { contactTopics } from "@/lib/desk-types";
import { call } from "./use-home";

export function ContactForm() {
  const [state, setState] = useState<"write" | "busy" | "sent">("write");
  const [error, setError] = useState("");
  if (state === "sent") return <p className="contact-sent" role="status"><b>Thank you, we have your message.</b> We’ll answer by email.</p>;
  return (
    <form
      className="contact-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = Object.fromEntries(new FormData(event.currentTarget));
        setState("busy");
        setError("");
        try {
          await call("/api/contact", "POST", body);
          setState("sent");
        } catch (problem) {
          setError((problem as Error).message);
          setState("write");
        }
      }}
    >
      <label>Your name<input name="name" autoComplete="name" maxLength={60} required /></label>
      <label>Your email<input name="email" type="email" autoComplete="email" maxLength={120} required /></label>
      <label className="wide">What is it about?<select name="topic">{contactTopics.map((topic) => <option key={topic}>{topic}</option>)}</select></label>
      <label className="wide">Message<textarea name="message" rows={5} maxLength={2000} required /></label>
      {error && <p className="error wide" role="alert">{error}</p>}
      <button className="btn hot" disabled={state === "busy"}>{state === "busy" ? "Sending…" : "Send message"}</button>
    </form>
  );
}
