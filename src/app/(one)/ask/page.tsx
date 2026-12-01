import Link from "next/link";
import { PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { store } from "@/server/store";
import { SUGGESTED } from "@/server/features/ask-engine";
import { date } from "@/lib/format";
import { AskThread } from "./AskThread";
import "./ask.css";

export const metadata = { title: "Ask WS One" };

export default async function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireCap("ask");
  const { q } = await searchParams;
  const mine = (await store().events<{ q: string }>({ orgId: user.orgId, kinds: ["ask"], limit: 100 })).filter((e) => e.actor?.email === user.email).slice(0, 6);
  return (
    <>
      <PageHead title="Ask WS One" sub={process.env.ANTHROPIC_API_KEY ? "Answers from your own figures, with the screen each one came from" : "Answers from your own figures, with the screen each one came from. Claude joins when it is connected."} />
      <div className="wrap one">
        <AskThread suggested={SUGGESTED[user.role] ?? SUGGESTED.owner} initial={(q ?? "").slice(0, 600)} firstName={user.name.split(" ")[0]} />
        {mine.length > 0 && (
          <div className="ask ask-hist">
            <Panel title="Your earlier questions">
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {mine.map((e) => <li key={e.id}><Link href={"/ask?q=" + encodeURIComponent(e.data.q)}>{e.data.q}</Link> <span className="dash">· {date(e.at)}</span></li>)}
              </ul>
            </Panel>
          </div>
        )}
      </div>
    </>
  );
}
