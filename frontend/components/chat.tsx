"use client";

import { useMemo, useRef } from "react";
import Link from "next/link";
import type { UseChatHelpers } from "@ai-sdk/react";
import { ArrowUpIcon, DownloadIcon, FileTextIcon, MapPinIcon, PackageIcon, RotateCcwIcon, SquareIcon, TargetIcon, UsersIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupText, InputGroupTextarea } from "@/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Marker, MarkerContent } from "@/components/ui/marker";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Progress } from "@/components/ui/progress";
import { Trace, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { Spinner } from "@/components/ui/spinner";
import type { Brief, BriefResult } from "@/lib/agent/brief";
import { MAX_QUESTION_CHARS, MAX_TURNS } from "@/lib/agent/config";
import { figureIdFromLink } from "@/lib/agent/figures";
import { isToolPart, messageText, toolName, type ChatMessage } from "@/lib/agent/messages";
import type { Figure, ToolResult } from "@/lib/farm/types";
import { ConfirmRun } from "./confirm-run";
import { Markdown } from "./markdown";
import { StepStrip } from "./step-strip";
import { ToolSteps, UsedSources } from "./tool-steps";

const STARTS = [
  { icon: UsersIcon, title: "Size a programme", question: "We are planning a programme for farms under 0.5 ha in Dedza, Malawi. How many are there?" },
  { icon: TargetIcon, title: "Target an intervention", question: "Which districts in Malawi have the most farms under 0.5 ha?" },
  { icon: PackageIcon, title: "Calibrate a product", question: "Would a seed pack for 0.25 ha or for 0.5 ha suit more farms in Arsi, Ethiopia?" },
  { icon: MapPinIcon, title: "Design a survey", question: "Help me plan a survey of farms under 1 ha in Oromia, Ethiopia." },
];

type Props = {
  chat: UseChatHelpers<ChatMessage>;
  figures: Map<string, Figure>;
  areaNames: Map<string, string>;
  draft: string;
  setDraft: (text: string) => void;
  onOpenBrief: (brief: Brief) => void;
  onRestart: () => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
};

export function Chat({ chat, figures, areaNames, draft, setDraft, onOpenBrief, onRestart, inputRef }: Props) {
  const { messages, status, error, sendMessage, stop, addToolApprovalResponse } = chat;
  const busy = status === "submitted" || status === "streaming";
  const form = useRef<HTMLFormElement>(null);
  const asked = messages.filter((m) => m.role === "user").length;
  const full = asked >= MAX_TURNS;
  const canSend = draft.trim().length > 0 && !busy && !full;

  const send = (text: string) => {
    if (busy || full) return;
    void sendMessage({ text });
  };
  const start = (question: string) => {
    setDraft(question);
    inputRef.current?.focus();
  };

  return (
    <MessageScrollerProvider>
      <div className="flex h-full min-h-0 flex-col bg-white">
        {messages.length > 0 && <StepStrip messages={messages} />}
        <div className="min-h-0 flex-1">
          {messages.length === 0 ? (
            <Welcome onStart={start} />
          ) : (
            <MessageScroller>
              <MessageScrollerViewport>
                <MessageScrollerContent aria-busy={busy} className="gap-6 px-4 py-5">
                  {messages.map((message) =>
                    message.role === "user" ? (
                      <MessageScrollerItem key={message.id} messageId={message.id} scrollAnchor>
                        <Message align="end">
                          <MessageContent>
                            <Bubble align="end" variant="secondary">
                              <BubbleContent className="whitespace-pre-wrap">{messageText(message)}</BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    ) : (
                      <MessageScrollerItem key={message.id} messageId={message.id}>
                        <Reply
                          message={message}
                          last={message === messages.at(-1)}
                          busy={busy}
                          figures={figures}
                          areaNames={areaNames}
                          onOpenBrief={onOpenBrief}
                          onSend={send}
                          onApprove={(id, approved) => void addToolApprovalResponse({ id, approved })}
                        />
                      </MessageScrollerItem>
                    ),
                  )}
                  {status === "submitted" && (
                    <Trace>
                      <TraceLine status="running">
                        <TraceIcon><Spinner /></TraceIcon>
                        <TraceTitle>Reading your question</TraceTitle>
                      </TraceLine>
                    </Trace>
                  )}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t p-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{readError(error)}</AlertDescription>
            </Alert>
          )}
          <form
            ref={form}
            onSubmit={(event) => {
              event.preventDefault();
              if (!canSend) return;
              send(draft.trim());
              setDraft("");
            }}
          >
            <InputGroup>
              <InputGroupTextarea
                ref={inputRef}
                value={draft}
                maxLength={MAX_QUESTION_CHARS}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    form.current?.requestSubmit();
                  }
                }}
                placeholder={full ? "This conversation is full. Start a new one." : "Ask about farms in a country, region or district"}
                aria-label="Your question"
                disabled={full}
                className="max-h-40 min-h-14"
              />
              <InputGroupAddon align="block-end">
                {messages.length > 0 && (
                  <>
                    <InputGroupButton type="button" size="sm" variant="ghost" onClick={onRestart} disabled={busy}>
                      <RotateCcwIcon />
                      New
                    </InputGroupButton>
                    <Usage asked={asked} />
                  </>
                )}
                {busy ? (
                  <InputGroupButton type="button" size="icon-sm" variant="default" className="ml-auto" aria-label="Stop" onClick={() => void stop()}>
                    <SquareIcon />
                  </InputGroupButton>
                ) : (
                  <InputGroupButton type="submit" size="icon-sm" variant="default" className="ml-auto" aria-label="Send" disabled={!canSend}>
                    <ArrowUpIcon />
                  </InputGroupButton>
                )}
              </InputGroupAddon>
            </InputGroup>
          </form>
          <p className="text-xs text-muted-foreground">An AI writes the text and can be wrong. Figures come from published maps. Please leave out personal details. <Link href="/about" className="text-brand-70 underline underline-offset-2">How it works</Link>{" · "}<Link href="/docs" className="text-brand-70 underline underline-offset-2">Prompt templates</Link></p>
        </div>
      </div>
    </MessageScrollerProvider>
  );
}

function Welcome({ onStart }: { onStart: (question: string) => void }) {
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="programme-pattern shrink-0 p-4">
        <div className="relative bg-brand-80 p-5 text-white">
          <h1 className="text-3xl leading-tight font-light text-brand-20">How many farms, how large, and where?</h1>
          <p className="mt-3 font-serif text-sm leading-relaxed">
            Ask about farms anywhere in sub-Saharan Africa. You get an answer you can trace, a one-page brief and a map.
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 p-4">
        <h2 className="text-sm font-semibold">Start with an example, then change it</h2>
        {STARTS.map(({ icon: Icon, title, question }) => (
          <Item key={title} variant="outline" size="sm" render={<button type="button" onClick={() => onStart(question)} />} className="text-left hover:border-brand-60 hover:bg-brand-5">
            <ItemMedia variant="icon" className="text-brand-60"><Icon /></ItemMedia>
            <ItemContent>
              <ItemTitle>{title}</ItemTitle>
              <ItemDescription className="line-clamp-none">{question}</ItemDescription>
            </ItemContent>
          </Item>
        ))}
        <p className="pt-1 text-sm text-muted-foreground">Or click the map to see the figures for a district.</p>
      </div>
    </div>
  );
}

type ReplyProps = {
  message: ChatMessage;
  last: boolean;
  busy: boolean;
  figures: Map<string, Figure>;
  areaNames: Map<string, string>;
  onOpenBrief: (brief: Brief) => void;
  onSend: (text: string) => void;
  onApprove: (id: string, approved: boolean) => void;
};

function Reply({ message, last, busy, figures, areaNames, onOpenBrief, onSend, onApprove }: ReplyProps) {
  const tools = message.parts.filter(isToolPart);
  const text = messageText(message);
  const brief = acceptedBrief(message);
  const cited = useMemo(() => {
    const ids = [...text.matchAll(/\((#figure=[^)]+)\)/g)].map((m) => figureIdFromLink(m[1]) ?? "");
    return [...new Set(ids)].flatMap((id) => figures.get(id) ?? []);
  }, [text, figures]);
  const working = last && busy;
  const sample = tools.flatMap((p) => (p.state === "output-available" && toolName(p) === "sampling_frame" ? [p.output as ToolResult] : [])).at(-1);
  return (
    <Message>
      <MessageContent className="gap-4">
        <ToolSteps parts={tools} busy={working} />
        {tools.map((part) =>
          part.state === "approval-requested" ? (
            <ConfirmRun key={part.toolCallId} part={part} areaNames={areaNames} disabled={busy || !last} onAnswer={(ok) => onApprove(part.approval.id, ok)} />
          ) : null,
        )}
        {text && (
          <div className="flex flex-col gap-3 text-sm">
            <Markdown figures={figures}>{text}</Markdown>
          </div>
        )}
        {brief && (
          <Item variant="outline" className="border-brand-60">
            <ItemMedia variant="icon" className="text-brand-60"><FileTextIcon /></ItemMedia>
            <ItemContent>
              <ItemTitle>{brief.title}</ItemTitle>
              <ItemDescription>Brief with {brief.figures.length} {brief.figures.length === 1 ? "figure" : "figures"}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button size="sm" onClick={() => onOpenBrief(brief)}>Open brief</Button>
            </ItemActions>
          </Item>
        )}
        {!working && sample?.table && (
          <Button size="sm" variant="outline" className="self-start" onClick={() => saveCsv(sample.table!, `survey-clusters-${sample.areas[0]?.name ?? "area"}`)}>
            <DownloadIcon />
            Download cluster list (CSV)
          </Button>
        )}
        {!working && <UsedSources figures={cited} />}
        {last && !busy && !brief && cited.length > 0 && (
          <Button size="sm" variant="outline" className="self-start" onClick={() => onSend("Write this up as a brief.")}>
            <FileTextIcon />
            Write a brief
          </Button>
        )}
        {last && !busy && brief && (
          <>
            <Marker variant="separator">
              <MarkerContent>Your check</MarkerContent>
            </Marker>
            <div className="flex flex-col items-start gap-2">
              <Button size="sm" onClick={() => onSend("Yes, the area and size group are right.")}>Area and size group are right</Button>
              {brief.follow_ups.map((q) => (
                <Button key={q} size="sm" variant="outline" className="h-auto max-w-full py-1.5 text-left whitespace-normal" onClick={() => onSend(q)}>
                  {q}
                </Button>
              ))}
            </div>
          </>
        )}
      </MessageContent>
    </Message>
  );
}

function Usage({ asked }: { asked: number }) {
  return (
    <HoverCard>
      <HoverCardTrigger delay={80} render={<InputGroupText tabIndex={0} className="cursor-default text-xs" />}>
        {asked} of {MAX_TURNS}
      </HoverCardTrigger>
      <HoverCardContent className="flex w-60 flex-col gap-2 text-sm">
        <span className="font-medium">Questions in this conversation</span>
        <Progress value={(asked / MAX_TURNS) * 100} aria-label="Questions used" />
        <span className="text-muted-foreground">Start a new conversation when you change topic. It keeps answers quick.</span>
      </HoverCardContent>
    </HoverCard>
  );
}

export function acceptedBrief(message: ChatMessage): Brief | undefined {
  const outputs = message.parts.flatMap((p) =>
    isToolPart(p) && toolName(p) === "write_brief" && p.state === "output-available" ? [p.output as BriefResult] : [],
  );
  const result = outputs.findLast((o) => o.ok);
  return result?.ok ? result.brief : undefined;
}

function saveCsv(table: NonNullable<ToolResult["table"]>, name: string) {
  const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const text = [table.columns, ...table.rows].map((row) => row.map((v) => cell(/^\d{1,3}(,\d{3})+$/.test(String(v)) ? String(v).replace(/,/g, "") : v)).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readError(error: Error): string {
  try {
    const { message } = JSON.parse(error.message) as { message?: string };
    if (message) return message;
  } catch {
    // Not one of our own messages, so say something general.
  }
  return "The answer did not come through. Check your connection and try again.";
}
