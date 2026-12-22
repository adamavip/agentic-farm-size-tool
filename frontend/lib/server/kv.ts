import "server-only";

/** The little storage the app needs: conversations and daily counters. */
export interface Kv {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, seconds: number): Promise<void>;
  /** Add to a counter that starts at 0 and disappears after some seconds. */
  add(key: string, amount: number, seconds: number): Promise<number>;
}

export class MemoryKv implements Kv {
  private readonly items = new Map<string, { value: string; until: number }>();

  private read(key: string) {
    const item = this.items.get(key);
    if (item && item.until > Date.now()) return item;
    this.items.delete(key);
    return undefined;
  }
  async get(key: string) {
    return this.read(key)?.value ?? null;
  }
  async set(key: string, value: string, seconds: number) {
    if (this.items.size > 2000) {
      const now = Date.now();
      for (const [k, item] of this.items) if (item.until <= now) this.items.delete(k);
      // Only conversations make room. Daily counters must not be lost.
      const oldest = [...this.items.keys()].find((k) => k.startsWith("chat:"));
      if (this.items.size > 2000 && oldest) this.items.delete(oldest);
    }
    this.items.set(key, { value, until: Date.now() + seconds * 1000 });
  }
  async add(key: string, amount: number, seconds: number) {
    const item = this.read(key);
    const next = Number(item?.value ?? 0) + amount;
    this.items.set(key, { value: String(next), until: item?.until ?? Date.now() + seconds * 1000 });
    return next;
  }
}

/** Redis over its web address, as provided by Upstash through Vercel. */
export class RedisKv implements Kv {
  constructor(private readonly url: string, private readonly token: string) {}

  private async run(commands: (string | number)[][]): Promise<unknown[]> {
    const response = await fetch(`${this.url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Redis answered with status ${response.status}`);
    return ((await response.json()) as { result?: unknown; error?: string }[]).map((r) => {
      if (r.error) throw new Error("Redis refused a command");
      return r.result;
    });
  }
  async get(key: string) {
    const [value] = await this.run([["GET", key]]);
    return typeof value === "string" ? value : null;
  }
  async set(key: string, value: string, seconds: number) {
    await this.run([["SET", key, value, "EX", seconds]]);
  }
  async add(key: string, amount: number, seconds: number) {
    const [total] = await this.run([["INCRBY", key, amount], ["EXPIRE", key, seconds, "NX"]]);
    return Number(total);
  }
}

const holder = globalThis as typeof globalThis & { __farmKv?: Kv };

export function getKv(): Kv {
  if (holder.__farmKv) return holder.__farmKv;
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return (holder.__farmKv = new RedisKv(url, token));
  // Memory is not shared between servers, so limits would not hold in public.
  if (process.env.VERCEL) throw new Error("Connect a Redis store before deploying: limits and conversations need one.");
  return (holder.__farmKv = new MemoryKv());
}
