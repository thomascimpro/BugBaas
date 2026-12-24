const maxTickGapMs = 500;

/** Game time that stands still while the app is in the background and no ticks run. */
export class GameClock {
  private lastTickAt = 0;
  private pausedMs = 0;

  restart(): number {
    this.pausedMs = 0;
    this.lastTickAt = Date.now();
    return this.lastTickAt;
  }

  now(): number {
    return Date.now() - this.pausedMs;
  }

  tick(tickMs: number): number {
    const realNow = Date.now();
    const gap = realNow - this.lastTickAt;
    if (gap > maxTickGapMs) this.pausedMs += gap - tickMs;
    this.lastTickAt = realNow;
    return this.now();
  }
}
