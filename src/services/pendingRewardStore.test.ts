import assert from "node:assert/strict";
import test from "node:test";
import { createPendingRewardStore } from "./pendingRewardStore.ts";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => { data.set(key, value); }
  };
}

test("rewards saved at the same moment are all kept", async () => {
  const storage = memoryStorage();
  const store = createPendingRewardStore(storage);
  await Promise.all(Array.from({ length: 15 }, (_, index) => store.save("anna", { bugId: "mier", id: `radar-${index}`, source: "bug_splat" })));
  // A new store on the same storage stands for an app restart.
  assert.equal((await createPendingRewardStore(storage).load("anna")).length, 15);
});

test("a caught reward replaces the waiting one until it is removed", async () => {
  const store = createPendingRewardStore(memoryStorage());
  await store.save("anna", { bugId: "mier", id: "a", source: "bug_splat" });
  void store.save("anna", { bugId: "mier", caught: true, id: "a", source: "bug_splat" });
  assert.deepEqual(await store.load("anna"), [{ bugId: "mier", caught: true, id: "a", source: "bug_splat" }]);
  await store.remove("anna", "a");
  assert.deepEqual(await store.load("anna"), []);
});

test("rewards stay with their own user and damaged data is ignored", async () => {
  const storage = memoryStorage();
  const store = createPendingRewardStore(storage);
  await store.save("anna", { bugId: "mier", id: "a", source: "bug_splat" });
  assert.deepEqual(await store.load("bob"), []);
  storage.data.set("bugbaas:pending-rewards:bob", "{kapot");
  assert.deepEqual(await store.load("bob"), []);
});

test("one failed write does not block later writes", async () => {
  const storage = memoryStorage();
  let failNext = true;
  const store = createPendingRewardStore({
    ...storage,
    setItem: async (key, value) => {
      if (failNext) {
        failNext = false;
        throw new Error("opslag vol");
      }
      await storage.setItem(key, value);
    }
  });
  await assert.rejects(store.save("anna", { bugId: "mier", id: "a", source: "bug_splat" }));
  await store.save("anna", { bugId: "mot", id: "b", source: "bug_splat" });
  assert.deepEqual((await store.load("anna")).map((reward) => reward.id), ["b"]);
});
