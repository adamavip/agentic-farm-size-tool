import "server-only";
import { createHash } from "node:crypto";
import { limits } from "../agent/config";
import { getKv } from "./kv";

const DAY = 24 * 60 * 60;
const today = () => new Date().toISOString().slice(0, 10);

/** A visitor code that changes every day. The address itself is never stored. */
export function visitorCode(request: Request): string {
  const address = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  return createHash("sha256").update(`${today()}|${process.env.AI_GATEWAY_API_KEY ?? ""}|${address}`).digest("hex").slice(0, 24);
}

export type Refusal = { status: number; message: string };

export async function checkQuestion(request: Request): Promise<Refusal | undefined> {
  const { off, questionsPerVisitorPerDay, spendPerDayUsd } = limits();
  if (off) return { status: 503, message: "The assistant is switched off for now. The map still works." };
  const kv = getKv();
  const spent = Number((await kv.get(`spend:${today()}`)) ?? 0) / 1e6;
  if (spent >= spendPerDayUsd) return { status: 429, message: "The assistant has reached its limit for today. It opens again at midnight UTC. The map still works." };
  const asked = await kv.add(`questions:${today()}:${visitorCode(request)}`, 1, DAY);
  if (asked > questionsPerVisitorPerDay)
    return { status: 429, message: `You have asked ${questionsPerVisitorPerDay} questions today, which is the daily limit. It resets at midnight UTC.` };
  return undefined;
}

/** Confirming a scenario also calls the model, so the daily spend still applies. */
export async function checkSpend(): Promise<Refusal | undefined> {
  const { off, spendPerDayUsd } = limits();
  if (off) return { status: 503, message: "The assistant is switched off for now. The map still works." };
  const spent = Number((await getKv().get(`spend:${today()}`)) ?? 0) / 1e6;
  return spent >= spendPerDayUsd ? { status: 429, message: "The assistant has reached its limit for today. It opens again at midnight UTC." } : undefined;
}

export async function recordSpend(usd: number): Promise<void> {
  if (usd > 0) await getKv().add(`spend:${today()}`, Math.ceil(usd * 1e6), 2 * DAY);
}

export async function checkMcp(request: Request): Promise<Refusal | undefined> {
  const calls = await getKv().add(`mcp:${today()}:${visitorCode(request)}`, 1, DAY);
  return calls > limits().mcpCallsPerVisitorPerDay ? { status: 429, message: "Daily limit reached. It resets at midnight UTC." } : undefined;
}
