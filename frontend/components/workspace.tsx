"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Chat as ChatSession, useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import type { Brief } from "@/lib/agent/brief";
import { isToolPart, messageText, toolName, type ChatMessage } from "@/lib/agent/messages";
import type { AreaRef, Figure, ToolResult } from "@/lib/farm/types";
import { AreaCard, type PickedArea } from "./area-card";
import { BriefView } from "./brief-view";
import { acceptedBrief, Chat } from "./chat";
import { SiteHeader } from "./site-header";

const FarmMap = dynamic(() => import("./farm-map").then((m) => m.FarmMap), {
  ssr: false,
  loading: () => <p className="m-auto text-sm text-muted-foreground">Loading the map…</p>,
});

type View = "chat" | "map" | "brief";

/** Sends only what is new. The server keeps the conversation under an id made on the first question. */
function makeTransport() {
  let id: string | undefined;
  return new DefaultChatTransport<ChatMessage>({
    api: "/api/chat",
    prepareSendMessagesRequest: ({ messages }) => {
      id ??= crypto.randomUUID();
      const last = messages.at(-1);
      if (last?.role === "user") return { body: { id, text: messageText(last) } };
      const approvals = (last?.parts ?? []).flatMap((p) =>
        isToolPart(p) && p.state === "approval-responded" ? [{ id: p.approval.id, approved: p.approval.approved }] : [],
      );
      return { body: { id, approvals } };
    },
  });
}

export function Workspace() {
  const [session, setSession] = useState(0);
  return <Conversation key={session} name={`conversation-${session}`} onRestart={() => setSession((s) => s + 1)} />;
}

function Conversation({ name, onRestart }: { name: string; onRestart: () => void }) {
  // Held here, not inside useChat, which stops an answer when the page is left.
  const [conversation] = useState(
    () => new ChatSession<ChatMessage>({ id: name, transport: makeTransport(), sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses }),
  );
  const chat = useChat<ChatMessage>({ chat: conversation });
  const { messages } = chat;
  const [view, setView] = useState<View>("chat");
  const [draft, setDraft] = useState("");
  const [opened, setOpened] = useState<Brief>();
  const [picked, setPicked] = useState<PickedArea>();
  const input = useRef<HTMLTextAreaElement>(null);

  const results = useMemo(
    () =>
      messages.flatMap((m) =>
        m.parts.flatMap((p) => (isToolPart(p) && p.state === "output-available" && toolName(p) !== "write_brief" ? [p.output as ToolResult] : [])),
      ),
    [messages],
  );
  const figures = useMemo(() => new Map<string, Figure>(results.flatMap((r) => r.figures.map((f) => [f.id, f] as const))), [results]);
  const areaNames = useMemo(() => new Map(results.flatMap((r) => r.areas.map((a) => [a.id, a.fullName] as const))), [results]);
  const lastBrief = messages.map(acceptedBrief).findLast(Boolean);
  const brief = opened ?? lastBrief;

  // Show on the map what the last tool worked on, or the area someone clicked.
  const latest = results.findLast((r) => r.areas.length > 0);
  const shown = picked?.status === "ready" ? picked.result : latest;
  const areaKey = shown?.areas.map((a) => a.id).join("|") ?? "";
  // A sample stays on the map while later steps look at the same area.
  const sample = results.findLast((r) => r.points?.length);
  const points = shown?.points ?? (sample && shown?.areas.some((a) => a.id === sample.areas[0]?.id) ? sample.points : undefined);
  // The key stands for the areas, so the map does not move on every new word.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const areas = useMemo<AreaRef[]>(() => shown?.areas ?? [], [areaKey]);
  const pointKey = JSON.stringify(points ?? []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mapPoints = useMemo(() => points ?? [], [pointKey]);

  const request = useRef(0);
  const pick = useCallback(async (lon: number, lat: number) => {
    const mine = ++request.current;
    setPicked({ status: "loading" });
    let next: PickedArea;
    try {
      const response = await fetch(`/api/area?lon=${lon.toFixed(4)}&lat=${lat.toFixed(4)}`);
      const body = await response.json();
      next = response.ok ? { status: "ready", result: body as ToolResult } : { status: "error", message: body.message };
    } catch {
      next = { status: "error", message: "The figures could not be loaded. Try again." };
    }
    if (mine === request.current) setPicked(next);
  }, []);

  const ask = (name: string) => {
    setDraft(`How many farms are there in ${name}, and how large are they?`);
    setPicked(undefined);
    setView("chat");
    requestAnimationFrame(() => input.current?.focus());
  };

  const tab = "rounded-sm px-3 py-1.5 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-20 disabled:opacity-50";
  const on = "bg-brand-30 text-brand-80 hover:bg-brand-20";
  const showBrief = view === "brief" && brief;
  return (
    <div className="print-root flex h-dvh flex-col">
      <SiteHeader>
        <button type="button" className={`${tab} lg:hidden ${view === "chat" ? on : ""}`} aria-pressed={view === "chat"} onClick={() => setView("chat")}>Ask</button>
        <button type="button" className={`${tab} ${view === "map" ? on : view === "chat" ? "lg:bg-brand-30 lg:text-brand-80 lg:hover:bg-brand-20" : ""}`} aria-pressed={!showBrief} onClick={() => setView("map")}>Map</button>
        <button type="button" className={`${tab} ${showBrief ? on : ""}`} aria-pressed={Boolean(showBrief)} disabled={!brief} onClick={() => setView("brief")}>Brief</button>
        <Link href="/docs" className={`${tab} hidden sm:block`}>Docs</Link>
        <Link href="/about" className={`${tab} hidden sm:block`}>About</Link>
      </SiteHeader>
      <main className="print-root grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_28rem]">
        <div className={`print-root relative min-h-0 min-w-0 ${view === "chat" ? "hidden lg:block" : ""}`}>
          <div className={`no-print absolute inset-0 flex ${showBrief ? "invisible" : ""}`}>
            <FarmMap areas={areas} points={mapPoints} onPick={pick} />
            {picked && <AreaCard picked={picked} onAsk={ask} onClose={() => { request.current++; setPicked(undefined); }} />}
          </div>
          {showBrief && (
            <div className="print-root absolute inset-0 overflow-y-auto bg-muted sm:p-6 print:static print:p-0">
              <BriefView brief={brief} />
            </div>
          )}
        </div>
        <div className={`no-print min-h-0 border-l ${view === "chat" ? "" : "hidden lg:block"}`}>
          <Chat
            chat={chat}
            figures={figures}
            areaNames={areaNames}
            draft={draft}
            setDraft={setDraft}
            inputRef={input}
            onRestart={onRestart}
            onOpenBrief={(b) => {
              setOpened(b);
              setView("brief");
            }}
          />
        </div>
      </main>
    </div>
  );
}
