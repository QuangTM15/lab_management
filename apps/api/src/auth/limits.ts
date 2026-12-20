import { Injectable } from "@nestjs/common";

// Per-process, short-lived limits. The database holds longer account lockouts.
// A source limit affects public auth routes only, never signed-in admins.
@Injectable()
export class Limits {
  private counters = new Map<string, { count: number; until: number }>();
  private blocked = new Map<string, number>();
  private expire() {
    const now = Date.now();
    for (const [k, v] of this.counters)
      if (v.until <= now) this.counters.delete(k);
    for (const [k, v] of this.blocked) if (v <= now) this.blocked.delete(k);
  }
  hit(key: string, cap: number, ip?: string) {
    this.expire();
    if (ip && this.blocked.has(ip)) return "limited";
    const counter = this.counters.get(key) ?? {
      count: 0,
      until: Date.now() + 60000,
    };
    this.counters.set(key, counter);
    if (++counter.count <= cap) return "ok";
    if (ip) this.blocked.set(ip, counter.until);
    return counter.count === cap + 1 ? "first" : "limited";
  }
  list() {
    this.expire();
    return Array.from(this.blocked, ([ip, until]) => ({
      ip,
      until: new Date(until),
    }));
  }
  clear(ip: string) {
    this.blocked.delete(ip);
    this.counters.delete("guest:" + ip);
  }
}
