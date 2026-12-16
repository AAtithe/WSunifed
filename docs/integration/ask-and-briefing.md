# Ask WS One and the Monday briefing: how they integrate

## Ask WS One

- Code: `src/server/features/ask-engine.ts` (tools, both answerers), `src/app/(one)/ask/` (page, thread, action), `src/components/AskBox.tsx` (top bar).
- Every tool reads `getPortal(user)`, which is already trimmed to the person's role and sites, and checks the capability again (`runTool`). So the assistant can never say more than the screens would show. When products go live, the tools read live figures with no change here.
- With `ANTHROPIC_API_KEY` set: a manual tool-use loop on the Messages API (`@anthropic-ai/sdk`), at most six rounds, model `WS_ONE_ASK_MODEL` (default `claude-opus-5-5`), effort `low` (chat), strict tool schemas, and server-side refusal fallbacks (`server-side-fallback-2026-07-01`, `fallbacks: "default"`). Claude is offered only the tools the role holds. A refusal or an API failure falls back to the offline answer, saying so.
- Without the key: a keyword answerer runs the same tools, so the demonstration works offline and both modes cite the same screens.
- Record: each question and answer is a store event of kind `ask` (question, answer text, mode, products).
- To decide before go-live: the model and its cost per question; whether answers may be shown to staff viewing as the client.

## Monday briefing

- Code: `src/server/features/briefing-email.ts` (email, approve links, sending), `src/server/features/briefing.ts` (per person, weekly run), `src/app/(one)/briefing/` (preview and send-to-me), `src/app/approve/[token]/page.tsx` (approve from email), `src/app/api/cron/briefing/route.ts` (weekly job), `vercel.json` (Monday 06:31 UTC).
- Email: the house layout from auto-ap's `brand_layout.py` (navy header, coral rule, heading, "Hi {first name},", details card, one button per action with the address written out, footer saying why and how to stop). Tables and inline styles only; everything escaped.
- Sending: Resend when `RESEND_API_KEY` is set (`EMAIL_FROM`), otherwise recorded as not sent. Needs the sending domain's DNS records before it goes to clients (TODO.md section 5).
- Approve links: only a pay run or a tronc distribution, sealed with `WS_ONE_SECRET`, bound to one person, group and decision, single use (`store().spend`), 48 hours. The page re-reads the item from the person's figures before showing or recording anything. When the authenticator is required (`mfaRequired()`, on outside demonstration mode) or the product is live, the link sends the person to sign in and approve inside WS One instead: a live TeamPay approval needs the person's own session and second factor.
- Weekly job: `GET /api/cron/briefing` with `Authorization: Bearer $CRON_SECRET` (constant time; refused when unset). One email per client person per group, each with their role's view. Each send is a store event of kind `briefing`.
- When WSOP is connected, the recipient list comes from its client record, and "reply to stop" becomes a stored preference.
