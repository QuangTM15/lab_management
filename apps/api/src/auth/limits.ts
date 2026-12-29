import { Injectable } from "@nestjs/common";

type Counter = { count: number; until: number };

// Bounded, process-local rate limits. Use a single API instance for this Beta.
@Injectable()
export class Limits {
  private counters = new Map<string, Counter>();
  private blocked = new Map<string, number>();
  private nextSweep = 0;

  private expire(now = Date.now(), force = false) {
    if (!force && now < this.nextSweep) return;
    this.nextSweep = now + 30000;
    for (const [k, v] of this.counters)
      if (v.until <= now) this.counters.delete(k);
    for (const [k, v] of this.blocked)
      if (v <= now) this.blocked.delete(k);
  }

  hit(key: string, cap: number, ip?: string, windowMs = 60000) {
    const now = Date.now();
    this.expire(now);
    if (ip && (this.blocked.get(ip) ?? 0) > now) return "limited";
    let counter = this.counters.get(key);
    if (!counter || counter.until <= now) {
      // Do not evict live counters: rotating source identifiers cannot reset quotas.
      if (this.counters.size >= 10000 && !counter) return "limited";
      counter = { count: 0, until: now + windowMs };
      this.counters.set(key, counter);
    }
    if (counter.count > cap) return "limited";
    if (++counter.count <= cap) return "ok";
    if (ip) this.blocked.set(ip, counter.until);
    return "first";
  }

  list() {
    this.expire(Date.now(), true);
    return Array.from(this.blocked, ([ip, until]) => ({ ip, until: new Date(until) }));
  }

  clear(ip: string) {
    this.blocked.delete(ip);
    this.counters.delete("guest:" + ip);
    this.counters.delete("edge:" + ip);
  }
}
