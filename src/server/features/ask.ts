import "server-only";
import type { Feature } from "./types";
import { SUGGESTED } from "./ask-engine";

// Ask WS One: questions answered from the person's own figures (ask-engine.ts).
// The suggested questions for the role are offered in the Ctrl K palette too.
export const feature: Feature = {
  key: "ask",
  async jumps(user) {
    return (SUGGESTED[user.role] ?? []).map((q) => ({ label: q, href: "/ask?q=" + encodeURIComponent(q), group: "Ask WS One" }));
  },
};
