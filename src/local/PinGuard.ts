/**
 * Brute-force protection for the PIN: after `maxFailures` wrong PINs from one
 * address that address is locked for `lockMs`. A 4-digit PIN then takes days
 * to guess instead of seconds.
 */
export class PinGuard {
  private failures = new Map<string, { count: number; lockedUntil: number }>();

  constructor(
    private readonly maxFailures = 5,
    private readonly lockMs = 5 * 60 * 1000,
    private readonly now: () => number = Date.now,
  ) {}

  /** Milliseconds this address still has to wait, 0 if it may try. */
  lockedFor(addr: string): number {
    const f = this.failures.get(addr);
    return f ? Math.max(0, f.lockedUntil - this.now()) : 0;
  }

  /** Returns true if `given` matches; counts failures per address. */
  check(addr: string, given: unknown, expected: string): boolean {
    if (this.lockedFor(addr) > 0) {
      return false;
    }
    if (
      typeof given === 'string' &&
      expected.length > 0 &&
      given === expected
    ) {
      this.failures.delete(addr);
      return true;
    }
    const f = this.failures.get(addr) ?? { count: 0, lockedUntil: 0 };
    f.count++;
    if (f.count >= this.maxFailures) {
      f.count = 0;
      f.lockedUntil = this.now() + this.lockMs;
    }
    this.failures.set(addr, f);
    return false;
  }
}
