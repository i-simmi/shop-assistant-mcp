// A daily ceiling on estimated model spend. The day is the UTC date, so the cap resets at
// midnight UTC. The total lives in memory: a restart resets it, which is stated in the README.
export interface SpendCap {
  record(usd: number): void;
  isExhausted(): boolean;
  spentTodayUsd(): number;
}

export function createSpendCap(options: { capUsd: number; now?: () => Date }): SpendCap {
  const now = options.now ?? (() => new Date());
  let day = '';
  let spent = 0;

  function rollOver(): void {
    const today = now().toISOString().slice(0, 10);
    if (today !== day) {
      day = today;
      spent = 0;
    }
  }

  return {
    record(usd) {
      rollOver();
      spent += usd;
    },
    isExhausted() {
      rollOver();
      return spent >= options.capUsd;
    },
    spentTodayUsd() {
      rollOver();
      return spent;
    },
  };
}
