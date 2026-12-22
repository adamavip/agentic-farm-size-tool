import "server-only";
import type { ChatMessage } from "../agent/messages";
import { getKv } from "./kv";

const KEEP_SECONDS = 24 * 60 * 60;

export async function loadChat(id: string): Promise<ChatMessage[]> {
  const saved = await getKv().get(`chat:${id}`);
  return saved ? (JSON.parse(saved) as ChatMessage[]) : [];
}

export async function saveChat(id: string, messages: ChatMessage[]): Promise<void> {
  await getKv().set(`chat:${id}`, JSON.stringify(messages), KEEP_SECONDS);
}
