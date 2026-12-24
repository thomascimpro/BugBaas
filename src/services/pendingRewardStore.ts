// Earned bug rewards are written here before they are shown, and only removed once they are saved in the BugDex.
export type StoredReward = {
  bugId: string;
  caught?: boolean;
  id: string;
  source: string;
  starterBoostBonus?: boolean;
};

export type RewardStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<unknown>;
};

export type PendingRewardStore = {
  load: (uid: string) => Promise<StoredReward[]>;
  remove: (uid: string, id: string) => Promise<void>;
  save: (uid: string, reward: StoredReward) => Promise<void>;
};

const storageKey = (uid: string) => `bugbaas:pending-rewards:${uid}`;

function isStoredReward(value: unknown): value is StoredReward {
  const reward = value as Partial<StoredReward> | null;
  return Boolean(reward) && typeof reward?.id === "string" && typeof reward.bugId === "string" && typeof reward.source === "string";
}

export function createPendingRewardStore(storage: RewardStorage): PendingRewardStore {
  // One operation at a time, so quick successive changes never overwrite each other.
  let tail: Promise<unknown> = Promise.resolve();
  function inOrder<T>(task: () => Promise<T>): Promise<T> {
    const next = tail.then(task, task);
    tail = next.catch(() => undefined);
    return next;
  }

  async function read(uid: string): Promise<StoredReward[]> {
    const raw = await storage.getItem(storageKey(uid));
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isStoredReward) : [];
    } catch {
      return [];
    }
  }

  const write = (uid: string, rewards: StoredReward[]) => storage.setItem(storageKey(uid), JSON.stringify(rewards));

  return {
    load: (uid) => inOrder(() => read(uid)),
    remove: (uid, id) => inOrder(async () => {
      await write(uid, (await read(uid)).filter((reward) => reward.id !== id));
    }),
    save: (uid, reward) => inOrder(async () => {
      const rewards = await read(uid);
      const index = rewards.findIndex((item) => item.id === reward.id);
      if (index >= 0) rewards[index] = reward;
      else rewards.push(reward);
      await write(uid, rewards);
    })
  };
}
