import React, { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert, Image, Modal, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { Text, TextInput } from "../components/AppText";
import { BusyText } from "../components/loading";
import { MotionPressable as Pressable, Chevron, Float3D, Gleam, ProgressFill, useGrowingCount } from "../components/motion";
import { Bug3D } from "../components/Bug3D";
import { StagePicture } from "../components/GardenWorld";
import { BugArtImage } from "../components/BugArtImage";
import { BugJarArt } from "../components/BugJarArt";
import { CharacterAvatarImage } from "../components/CharacterAvatarImage";
import { BugDexUnlockModal } from "../components/BugDexUnlockModal";
import { MythicRarityFrame } from "../components/MythicRarityFrame";
import { TradeAnimationModal } from "../components/TradeAnimationModal";
import { BugDexDropResult, DailyUpgradeUsage, bugDexInventoryMap, clearBugDexInventoryCache, combineBugDexDuplicates, combineDifferentBugDexUpgrade, combineRequiredCount, differentUpgradeRequiredCount, entryByBugId, getDailyUpgradeUsage, listBugDexInventory, listBugDexUnlocks } from "../services/bugDexService";
import { allBugDexSetId, bugDexSetById, bugDexSets } from "../services/bugDexSetService";
import { bugMasteryLevelCap, bugMasteryNextUnlockLevel, bugMasterySessionSkill, bugMasterySkills, bugMasteryUnlockedSkills, bugMasteryXpForNextLevel, clearBugMasteryCache, copyBugMasteryForTrade, listBugMastery, normalizeBugMastery } from "../services/bugMasteryService";
import { activeBugSquadBonusList, maxActiveBugSquadSize, sanitizeActiveBugSquad, BugSquadBonusCategory } from "../services/bugSquadService";
import { bugDexEntryName, bugDexEntryNote, bugDexEntryTitle, rarityLabel, useI18n } from "../services/i18n";
import { notifyTradeAccepted, notifyTradeRequest } from "../services/notificationService";
import { bugDexEntries, BugDexEntry, BugDexRarity, getTierForPoints, userTiers } from "../services/pointsService";
import { cancelTradeRequest, createTradeRequest, listTradeRequests, markTradeRequesterSeen, respondToTradeRequest } from "../services/tradeService";
import { listUsersLight, updateUserBugSquad } from "../services/userService";
import { BugDexInventoryItem, BugDexUnlock, BugMastery, BugMasterySkill, TradeRequest, User } from "../types";
import { showAlert } from "../services/appAlert";
import { sharedStyles } from "./sharedStyles";

type Props = {
  openTradeRequest?: number;
  onUserUpdated?: (user: User) => void;
  user: User;
  onBack: () => void;
};

type UpgradeRarity = Exclude<BugDexRarity, "Mythisch">;
type DexRarityFilter = BugDexRarity | "all";
type TradeRoleFilter = BugMastery["role"] | "all";
type TradeCopyOption = { bugId: string; copyNumber: number; item: BugDexInventoryItem; key: string; totalCopies: number };

const rarityColors: Record<BugDexRarity, string> = {
  Gewoon: "#2f9e44",
  Zeldzaam: "#228be6",
  Episch: "#9c36b5",
  Legendarisch: "#f59f00",
  Mythisch: "#ef4444"
};
const rarityStars: Record<BugDexRarity, string> = {
  Gewoon: "★",
  Zeldzaam: "★★",
  Episch: "★★★",
  Legendarisch: "★★★★",
  Mythisch: "★★★★★"
};
const raritySortOrder: Record<BugDexRarity, number> = {
  Mythisch: 0,
  Legendarisch: 1,
  Episch: 2,
  Zeldzaam: 3,
  Gewoon: 4
};
const upgradeRarities: UpgradeRarity[] = ["Gewoon", "Zeldzaam", "Episch", "Legendarisch"];
const rarityFilters: DexRarityFilter[] = ["all", "Gewoon", "Zeldzaam", "Episch", "Legendarisch", "Mythisch"];
const tradeRoleFilters: TradeRoleFilter[] = ["all", "attack", "speed", "shield", "chaos", "support"];
const emptyUpgradeSelections: Record<UpgradeRarity, string[]> = {
  Gewoon: [],
  Zeldzaam: [],
  Episch: [],
  Legendarisch: []
};
const nextRarityLabel: Record<UpgradeRarity, BugDexRarity> = {
  Gewoon: "Zeldzaam",
  Zeldzaam: "Episch",
  Episch: "Legendarisch",
  Legendarisch: "Mythisch"
};
const emptyDailyUpgradeUsage: DailyUpgradeUsage = {
  "Gewoon-Zeldzaam": false,
  "Zeldzaam-Episch": false,
  "Episch-Legendarisch": false,
  "Legendarisch-Mythisch": false
};
const bugDexWorkshopImage = require("../../assets/generated/bugdex-workshop-shortcut.png");
const bugDexUpgradeImage = require("../../assets/generated/bugdex-upgrades-button-hd.png");
const rarityStarImage = require("../../assets/buddy/kenney/extracted/ui-pack/PNG/Yellow/Default/star.png");
const maxTradeBugSelection = 6;

const completedTradeStorageKey = (uid: string) => `bugbaas:seenCompletedTrades:${uid}`;

async function readClosedCompletedTradeIds(uid: string): Promise<string[]> {
  const raw = await AsyncStorage.getItem(completedTradeStorageKey(uid));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

async function saveClosedCompletedTradeId(uid: string, tradeId: string): Promise<void> {
  const current = await readClosedCompletedTradeIds(uid);
  if (current.includes(tradeId)) return;
  await AsyncStorage.setItem(completedTradeStorageKey(uid), JSON.stringify([...current, tradeId]));
}

function VisibilityIcon({ active, slashed }: { active: boolean; slashed: boolean }) {
  return (
    <View style={styles.visibilityIcon}>
      <View style={[styles.visibilityEye, active && styles.visibilityEyeActive]}>
        <View style={[styles.visibilityPupil, active && styles.visibilityPupilActive]} />
      </View>
      {slashed && <View style={styles.visibilitySlash} />}
    </View>
  );
}

function RarityStars({ compact = false, rarity, style }: { compact?: boolean; rarity: BugDexRarity; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.rarityStarsPill, compact && styles.rarityStarsPillCompact, { backgroundColor: rarityColors[rarity] }, style]}>
      <Text style={[styles.rarityStarsText, compact && styles.rarityStarsTextCompact]}>{rarityStars[rarity]}</Text>
    </View>
  );
}

function RarityStarImages({ rarity, size = 10 }: { rarity: BugDexRarity; size?: number }) {
  return (
    <View style={styles.rarityImageStarsRow}>
      {Array.from({ length: rarityStars[rarity].length }, (_, index) => (
        <Image key={index} resizeMode="contain" source={rarityStarImage} style={{ height: size, width: size }} />
      ))}
    </View>
  );
}

function RarityUpgradeRoute({ rarity, targetRarity, label }: { rarity: BugDexRarity; targetRarity: BugDexRarity; label: string }) {
  return (
    <View accessibilityLabel={label} style={styles.rarityUpgradeRoute}>
      <RarityStars compact rarity={rarity} />
      <Text style={styles.rarityUpgradeArrow}>→</Text>
      <RarityStars compact rarity={targetRarity} />
    </View>
  );
}

export function BugDexScreen({ openTradeRequest = 0, onUserUpdated, user, onBack }: Props) {
  const { t, tr } = useI18n();
  const [inventory, setInventory] = useState<BugDexInventoryItem[]>([]);
  const [unlockHistory, setUnlockHistory] = useState<BugDexUnlock[]>([]);
  const [masteryByBugId, setMasteryByBugId] = useState<Record<string, BugMastery>>({});
  const [masteryByUserId, setMasteryByUserId] = useState<Record<string, Record<string, BugMastery>>>({});
  const [inventoriesByUserId, setInventoriesByUserId] = useState<Record<string, BugDexInventoryItem[]>>({});
  const [unlocksByUserId, setUnlocksByUserId] = useState<Record<string, BugDexUnlock[]>>({});
  const [users, setUsers] = useState<User[]>([]);
  const [trades, setTrades] = useState<TradeRequest[]>([]);
  const [recipientInventory, setRecipientInventory] = useState<BugDexInventoryItem[]>([]);
  const [recipientUnlockHistory, setRecipientUnlockHistory] = useState<BugDexUnlock[]>([]);
  const [recipientUnlocksLoaded, setRecipientUnlocksLoaded] = useState(false);
  const [drop, setDrop] = useState<BugDexDropResult | null>(null);
  const [completedTrade, setCompletedTrade] = useState<TradeRequest | null>(null);
  const [closedCompletedTradeIds, setClosedCompletedTradeIds] = useState<string[]>([]);
  const [closedCompletedTradeIdsLoaded, setClosedCompletedTradeIdsLoaded] = useState(false);
  const [activeSquadIds, setActiveSquadIds] = useState<string[]>(sanitizeActiveBugSquad(user.activeBugSquad));
  const [squadBusyId, setSquadBusyId] = useState("");
  const [squadExpanded, setSquadExpanded] = useState(false);
  const [tradeOfferCopyKeys, setTradeOfferCopyKeys] = useState<string[]>([]);
  const [tradeOfferRarityFilter, setTradeOfferRarityFilter] = useState<DexRarityFilter>("all");
  const [tradeOfferRoleFilter, setTradeOfferRoleFilter] = useState<TradeRoleFilter>("all");
  const [tradeOfferSearch, setTradeOfferSearch] = useState("");
  const [tradeRecipientId, setTradeRecipientId] = useState("");
  const [tradeRequestCopyKeys, setTradeRequestCopyKeys] = useState<string[]>([]);
  const [tradeRequestRarityFilter, setTradeRequestRarityFilter] = useState<DexRarityFilter>("all");
  const [tradeRequestRoleFilter, setTradeRequestRoleFilter] = useState<TradeRoleFilter>("all");
  const [tradeRequestSearch, setTradeRequestSearch] = useState("");
  const [tradeBusy, setTradeBusy] = useState("");
  const [tradeError, setTradeError] = useState("");
  const [showLocked, setShowLocked] = useState(false);
  const [selectedRarityFilter, setSelectedRarityFilter] = useState<DexRarityFilter>("all");
  const [selectedSetId, setSelectedSetId] = useState(allBugDexSetId);
  const [setPickerOpen, setSetPickerOpen] = useState(false);
  const [tradeExpanded, setTradeExpanded] = useState(false);
  const [upgradeExpanded, setUpgradeExpanded] = useState(false);
  const [upgradeBusy, setUpgradeBusy] = useState("");
  const [upgradeError, setUpgradeError] = useState("");
  const [dailyUpgradeUsage, setDailyUpgradeUsage] = useState<DailyUpgradeUsage>(emptyDailyUpgradeUsage);
  const [upgradeSelections, setUpgradeSelections] = useState<Record<UpgradeRarity, string[]>>(emptyUpgradeSelections);
  const [selectedBugId, setSelectedBugId] = useState("");
  const scrollRef = useRef<ScrollView | null>(null);
  const tradeSectionY = useRef(0);
  const inventoryById = bugDexInventoryMap(inventory);
  const unlockById = Object.fromEntries(unlockHistory.map((item) => [item.bugId, item]));
  const tier = getTierForPoints(user.totalPoints);
  const unlockedCount = inventory.length;
  const unlockedBugIds = new Set([...inventory.map((item) => item.bugId), ...unlockHistory.map((item) => item.bugId)]);
  const everUnlockedCount = unlockedBugIds.size;
  const totalCount = bugDexEntries.length;
  const progress = Math.round((everUnlockedCount / totalCount) * 100);
  const selectedSet = selectedSetId === allBugDexSetId ? null : bugDexSetById(selectedSetId);
  const selectedSetBugIds = selectedSet ? new Set(selectedSet.bugIds) : null;
  const selectedEntries = selectedSetBugIds ? bugDexEntries.filter((entry) => selectedSetBugIds.has(entry.id)) : bugDexEntries;
  const selectedSetOwnedCount = selectedSetBugIds ? [...unlockedBugIds].filter((bugId) => selectedSetBugIds.has(bugId)).length : everUnlockedCount;
  const selectedSetTotalCount = selectedEntries.length;
  const selectedSetProgress = selectedSetTotalCount ? Math.round((selectedSetOwnedCount / selectedSetTotalCount) * 100) : 0;
  const selectedSetLabel = selectedSet ? t(selectedSet.labelKey) : t("bugdex.set.all");
  const selectedSetDescription = selectedSet ? t(selectedSet.descriptionKey) : t("bugdex.set.all.description");
  const unlockedEntries = inventory.map((item) => entryByBugId(item.bugId)).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  const activeSquadEntries = activeSquadIds.map((bugId) => entryByBugId(bugId)).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  const activeSquadCounts = activeSquadIds.reduce<Record<string, number>>((counts, bugId) => {
    counts[bugId] = (counts[bugId] ?? 0) + 1;
    return counts;
  }, {});
  const headerEntry = unlockedEntries[unlockedEntries.length - 1];
  const dexCards = selectedEntries
    .filter((entry) => selectedRarityFilter === "all" || entry.rarity === selectedRarityFilter)
    .map((entry) => ({ entry, index: bugDexEntries.findIndex((item) => item.id === entry.id), inventoryItem: inventoryById[entry.id], unlockItem: unlockById[entry.id] }))
    .filter(({ inventoryItem }) => showLocked || Boolean(inventoryItem));
  const tradeInventory = sortTradeInventory(inventory.filter((item) => item.count > 0));
  const tradeCopyOptions = tradeInventory
    .map((item) => tradeCopyOptionsForItem(item, spendableCountForItem(item))[0])
    .filter((option): option is TradeCopyOption => Boolean(option));
  const filteredTradeCopyOptions = filterTradeOptions(tradeCopyOptions, tradeOfferRarityFilter, tradeOfferRoleFilter, tradeOfferSearch, masteryByBugId);
  const tradeOfferIds = tradeOfferCopyKeys.map(tradeCopyBugId);
  const squadChoiceInventory = [...tradeInventory].sort((a, b) => {
    const firstEntry = entryByBugId(a.bugId);
    const secondEntry = entryByBugId(b.bugId);
    const rarityDiff = (firstEntry ? raritySortOrder[firstEntry.rarity] : 99) - (secondEntry ? raritySortOrder[secondEntry.rarity] : 99);
    if (rarityDiff !== 0) return rarityDiff;
    return bugName(a.bugId).localeCompare(bugName(b.bugId));
  });
  const recipientTradeInventory = sortTradeInventory(recipientInventory.filter((item) => item.count > 0));
  const recipientMasteryMap = tradeRecipientId ? masteryMapForUser(tradeRecipientId) : {};
  const recipientTradeCopyOptions = recipientTradeInventory
    .map((item) => tradeCopyOptionsForItem(item, item.count)[0])
    .filter((option): option is TradeCopyOption => Boolean(option));
  const filteredRecipientTradeCopyOptions = filterTradeOptions(recipientTradeCopyOptions, tradeRequestRarityFilter, tradeRequestRoleFilter, tradeRequestSearch, recipientMasteryMap);
  const tradeRequestIds = tradeRequestCopyKeys.map(tradeCopyBugId);
  const recipientUnlockedTradeBugIds = new Set([...recipientInventory.map((item) => item.bugId), ...recipientUnlockHistory.map((item) => item.bugId)]);
  const upgradeOptions = upgradeRarities.map((rarity) => {
    const items = inventory
      .filter((item) => item.count > 0 && entryByBugId(item.bugId)?.rarity === rarity)
      .sort((a, b) => b.count - a.count || bugName(a.bugId).localeCompare(bugName(b.bugId)));
    return { items, rarity, targetRarity: nextRarityLabel[rarity] };
  });
  const duplicateUpgradeOptions = upgradeOptions.flatMap(({ items, rarity, targetRarity }) => {
    const requiredSameCount = combineRequiredCount(rarity);
    return items
      .filter((item) => spendableCountForItem(item) >= requiredSameCount)
      .map((item) => ({ item, rarity, requiredSameCount, targetRarity }));
  });
  const selectedRecipient = users.find((item) => item.uid === tradeRecipientId);
  const incomingTrades = trades.filter((trade) => trade.toUserId === user.uid && trade.status === "Open");
  const outgoingTrades = trades.filter((trade) => trade.fromUserId === user.uid && trade.status === "Open");
  const tradeHistory = trades.filter((trade) => trade.status !== "Open").slice(0, 8);

  function activeCountForBug(bugId: string) {
    return activeSquadCounts[bugId] ?? 0;
  }

  function spendableCountForItem(item: BugDexInventoryItem | null | undefined) {
    return item ? Math.max(0, item.count - activeCountForBug(item.bugId)) : 0;
  }

  function canSpendBugCopy(item: BugDexInventoryItem | null | undefined) {
    return spendableCountForItem(item) > 0;
  }

  function tradeCopyKey(bugId: string, copyNumber: number) {
    return `${bugId}#${copyNumber}`;
  }

  function tradeCopyBugId(copyKey: string) {
    return copyKey.split("#")[0] || copyKey;
  }

  function tradeCopyOptionsForItem(item: BugDexInventoryItem, count: number): TradeCopyOption[] {
    return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, index) => ({
      bugId: item.bugId,
      copyNumber: index + 1,
      item,
      key: tradeCopyKey(item.bugId, index + 1),
      totalCopies: Math.max(0, Math.floor(count))
    }));
  }

  function copyLabel(option: Pick<TradeCopyOption, "copyNumber" | "totalCopies">) {
    return option.totalCopies > 1 ? t("bugdex.copyLabel", { copy: option.copyNumber }) : "";
  }

  useEffect(() => {
    void refreshAll();
  }, [user.uid]);

  useEffect(() => {
    if (openTradeRequest <= 0) return;
    setTradeExpanded(true);
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ animated: true, y: Math.max(0, tradeSectionY.current - 16) });
    }, 80);
    return () => clearTimeout(timer);
  }, [openTradeRequest]);

  useEffect(() => {
    let active = true;
    setClosedCompletedTradeIdsLoaded(false);
    setClosedCompletedTradeIds([]);
    void readClosedCompletedTradeIds(user.uid).then((ids) => {
      if (!active) return;
      setClosedCompletedTradeIds(ids);
      setClosedCompletedTradeIdsLoaded(true);
    }).catch(() => {
      if (!active) return;
      setClosedCompletedTradeIdsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [user.uid]);

  useEffect(() => {
    if (!closedCompletedTradeIdsLoaded) return;
    const acceptedOwnTrade = trades.find((trade) =>
      trade.fromUserId === user.uid &&
      trade.status === "Geaccepteerd" &&
      !trade.requesterSeenAt &&
      !closedCompletedTradeIds.includes(trade.id)
    );
    if (!acceptedOwnTrade || completedTrade) return;
    setCompletedTrade(acceptedOwnTrade);
    // A colleague changed this inventory by accepting, so the copy kept on this device is out of date.
    clearBugDexInventoryCache(user.uid);
    clearBugMasteryCache(user.uid);
    void Promise.all([refreshInventory(), refreshMastery()]).catch(() => undefined);
  }, [closedCompletedTradeIds, closedCompletedTradeIdsLoaded, completedTrade, trades, user.uid]);

  useEffect(() => {
    const availableIds = new Set(inventory.filter((item) => item.count > 0).map((item) => item.bugId));
    const activeCounts = activeSquadIds.reduce<Record<string, number>>((counts, bugId) => {
      counts[bugId] = (counts[bugId] ?? 0) + 1;
      return counts;
    }, {});
    const isSelectable = (bugId: string) => {
      const item = inventory.find((candidate) => candidate.bugId === bugId);
      return availableIds.has(bugId) && Boolean(item && item.count - (activeCounts[bugId] ?? 0) > 0);
    };
    setUpgradeSelections((current) => ({
      Gewoon: current.Gewoon.filter(isSelectable),
      Zeldzaam: current.Zeldzaam.filter(isSelectable),
      Episch: current.Episch.filter(isSelectable),
      Legendarisch: current.Legendarisch.filter(isSelectable)
    }));
  }, [activeSquadIds, inventory]);

  useEffect(() => {
    const validKeys = new Set(tradeCopyOptions.map((item) => item.key));
    const nextOfferKeys = tradeOfferCopyKeys.filter((key) => validKeys.has(key));
    if (nextOfferKeys.length === tradeOfferCopyKeys.length) return;
    setTradeOfferCopyKeys(nextOfferKeys);
    setTradeRecipientId("");
    setTradeRequestCopyKeys([]);
    setRecipientInventory([]);
  }, [activeSquadIds, inventory, tradeCopyOptions, tradeOfferCopyKeys]);

  async function refreshAll() {
    await Promise.all([refreshInventory(), refreshMastery(), refreshTrades(), refreshDailyUpgradeUsage(), refreshTradeUsers()]);
  }

  async function refreshMastery() {
    const items = await listBugMastery(user).catch(() => []);
    setMasteryByBugId(Object.fromEntries(items.map((item) => [item.bugId, item])));
  }

  async function refreshTradeUsers() {
    const tradeUsers = (await listUsersLight()).filter((item) => item.uid !== user.uid);
    setUsers(tradeUsers);
  }

  async function refreshInventory() {
    const items = await listBugDexInventory(user);
    const unlocks = await listBugDexUnlocks(user).catch(() => []);
    setInventory(items);
    setUnlockHistory(unlocks);
    const storedSquad = sanitizeActiveBugSquad(user.activeBugSquad);
    const availableSquad = sanitizeActiveBugSquad(storedSquad, items);
    setActiveSquadIds(availableSquad);
    if (storedSquad.join("|") !== availableSquad.join("|")) {
      const updated = await updateUserBugSquad({ ...user, activeBugSquad: storedSquad }, availableSquad);
      onUserUpdated?.(updated);
    }
  }

  async function refreshTrades() {
    setTrades(await listTradeRequests(user));
  }

  async function refreshDailyUpgradeUsage() {
    setDailyUpgradeUsage(await getDailyUpgradeUsage(user));
  }

  async function upgradeDifferent(rarity: UpgradeRarity, bugIds: string[]) {
    if (bugIds.some((bugId) => !canSpendBugCopy(inventoryById[bugId]))) {
      setUpgradeError(t("bugdex.activeSquadLocked"));
      return;
    }
    setUpgradeBusy(rarity);
    setUpgradeError("");
    try {
      const result = await combineDifferentBugDexUpgrade(user, bugIds);
      setDrop(result);
      setUpgradeSelections((current) => ({ ...current, [rarity]: [] }));
      await Promise.all([refreshInventory(), refreshDailyUpgradeUsage()]);
    } catch (error) {
      setUpgradeError(error instanceof Error ? error.message : t("bugdex.upgradeFailed"));
    } finally {
      setUpgradeBusy("");
    }
  }

  async function upgradeSame(rarity: UpgradeRarity, bugId: string) {
    const item = inventoryById[bugId];
    const requiredCount = combineRequiredCount(rarity);
    if (spendableCountForItem(item) < requiredCount) {
      setUpgradeError(t("bugdex.needCount", { count: requiredCount }));
      return;
    }
    const busyKey = `${rarity}:${bugId}`;
    setUpgradeBusy(busyKey);
    setUpgradeError("");
    try {
      const result = await combineBugDexDuplicates(user, bugId);
      setDrop(result);
      setUpgradeSelections((current) => ({ ...current, [rarity]: [] }));
      await Promise.all([refreshInventory(), refreshDailyUpgradeUsage()]);
    } catch (error) {
      setUpgradeError(error instanceof Error ? error.message : t("bugdex.upgradeFailed"));
    } finally {
      setUpgradeBusy("");
    }
  }

  function toggleUpgradeSelection(rarity: UpgradeRarity, bugId: string) {
    if (!canSpendBugCopy(inventoryById[bugId])) return;
    setUpgradeSelections((current) => {
      const selected = current[rarity];
      const requiredCount = differentUpgradeRequiredCount(rarity);
      if (selected.includes(bugId)) return { ...current, [rarity]: selected.filter((item) => item !== bugId) };
      if (selected.length >= requiredCount) return current;
      return { ...current, [rarity]: [...selected, bugId] };
    });
  }

  function bugName(bugId: string) {
    const entry = entryByBugId(bugId);
    return entry ? bugDexEntryName(entry, t) : "Bug";
  }

  function bugRarity(bugId: string) {
    return entryByBugId(bugId)?.rarity ?? "Gewoon";
  }

  function bugTradeLabel(bugId: string) {
    return `${bugName(bugId)} (${rarityStars(bugRarity(bugId))})`;
  }

  function rarityStars(rarity: BugDexRarity) {
    const counts: Record<BugDexRarity, number> = {
      Gewoon: 1,
      Zeldzaam: 2,
      Episch: 3,
      Legendarisch: 4,
      Mythisch: 5
    };
    return "★".repeat(counts[rarity]);
  }

  function tradeBugIds(trade: TradeRequest, side: "offer" | "request") {
    const ids = side === "offer" ? trade.offerBugIds : trade.requestBugIds;
    const fallback = side === "offer" ? trade.offerBugId : trade.requestBugId;
    return (Array.isArray(ids) && ids.length ? ids : [fallback]).filter(Boolean);
  }

  function bugTradeListLabel(bugIds: string[]) {
    if (bugIds.length <= 1) return bugIds[0] ? bugTradeLabel(bugIds[0]) : "";
    return bugIds.map(bugTradeLabel).join(" + ");
  }

  function sortTradeInventory(items: BugDexInventoryItem[]) {
    return [...items].sort((a, b) => {
      const rarityDiff = raritySortOrder[bugRarity(a.bugId)] - raritySortOrder[bugRarity(b.bugId)];
      if (rarityDiff !== 0) return rarityDiff;
      return bugName(a.bugId).localeCompare(bugName(b.bugId));
    });
  }

  function filterTradeOptions(options: TradeCopyOption[], rarityFilter: DexRarityFilter, roleFilter: TradeRoleFilter, search: string, masteryMap: Record<string, BugMastery>) {
    const normalizedSearch = search.trim().toLowerCase();
    return options.filter((option) => {
      const entry = entryByBugId(option.bugId);
      const mastery = masteryForBugId(option.bugId, masteryMap);
      const matchesRarity = rarityFilter === "all" || entry?.rarity === rarityFilter;
      const matchesRole = roleFilter === "all" || mastery.role === roleFilter;
      const matchesSearch = !normalizedSearch || bugName(option.bugId).toLowerCase().includes(normalizedSearch) || (entry ? bugDexEntryTitle(entry, t).toLowerCase().includes(normalizedSearch) : false);
      return matchesRarity && matchesRole && matchesSearch;
    });
  }

  function toggleTradeOfferRarityFilter(rarity: BugDexRarity) {
    setTradeOfferRarityFilter((current) => current === rarity ? "all" : rarity);
  }

  function toggleTradeRequestRarityFilter(rarity: BugDexRarity) {
    setTradeRequestRarityFilter((current) => current === rarity ? "all" : rarity);
  }

  function toggleTradeOfferRoleFilter(role: BugMastery["role"]) {
    setTradeOfferRoleFilter((current) => current === role ? "all" : role);
  }

  function toggleTradeRequestRoleFilter(role: BugMastery["role"]) {
    setTradeRequestRoleFilter((current) => current === role ? "all" : role);
  }

  function renderTradeFilters(selectedRarity: DexRarityFilter, onSelectRarity: (rarity: BugDexRarity) => void, selectedRole: TradeRoleFilter, onSelectRole: (role: BugMastery["role"]) => void, search: string, onSearch: (value: string) => void) {
    return (
      <View style={styles.tradeFilterBlock}>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={t("bugdex.tradeSearchPlaceholder")}
          placeholderTextColor="#7b9086"
          style={styles.tradeSearchInput}
          value={search}
          onChangeText={onSearch}
        />
        <View style={styles.tradeRarityFilterRow}>
          {rarityFilters.filter((rarity): rarity is BugDexRarity => rarity !== "all").map((rarity) => {
            const active = selectedRarity === rarity;
            return (
              <Pressable
                key={rarity}
                accessibilityLabel={rarityLabel(rarity, t)}
                style={[styles.tradeRarityFilterButton, active && styles.tradeRarityFilterButtonActive, { borderColor: active ? rarityColors[rarity] : "rgba(255,255,255,0.18)" }]}
                onPress={() => onSelectRarity(rarity)}
              >
                <RarityStarImages rarity={rarity} size={8} />
              </Pressable>
            );
          })}
        </View>
        <View style={styles.tradeRarityFilterRow}>
          {tradeRoleFilters.filter((role): role is BugMastery["role"] => role !== "all").map((role) => {
            const active = selectedRole === role;
            return (
              <Pressable
                key={role}
                accessibilityLabel={masteryRoleLabel(role)}
                style={[styles.tradeRoleFilterButton, active && styles.tradeChipActive]}
                onPress={() => onSelectRole(role)}
              >
                <Text style={[styles.tradeRoleFilterText, active && styles.tradeChipTextActive]}>{masteryRoleLabel(role)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  function tradePartnerName(trade: TradeRequest) {
    return trade.fromUserId === user.uid ? trade.toUserName : trade.fromUserName;
  }

  function tradeStatusLabel(status: TradeRequest["status"]) {
    if (status === "Geaccepteerd") return t("bugdex.tradeStatusAccepted");
    if (status === "Afgewezen") return t("bugdex.tradeStatusRejected");
    if (status === "Geannuleerd") return t("bugdex.tradeStatusCancelled");
    return t("bugdex.tradeStatusOpen");
  }

  function bugBuffText(bugId: string) {
    const bonus = activeBugSquadBonusList([bugId])[0];
    return bonus ? `${squadBonusLabel(bonus.category)} ${squadBonusValue(bonus.category, bonus.value)}` : "";
  }

  function masteryForEntry(entry: BugDexEntry) {
    return masteryByBugId[entry.id] ?? normalizeBugMastery(entry.id);
  }

  function masteryMapForUser(uid: string) {
    return uid === user.uid ? masteryByBugId : masteryByUserId[uid] ?? {};
  }

  function masteryForBugId(bugId: string, masteryMap: Record<string, BugMastery> = masteryByBugId) {
    return masteryMap[bugId] ?? normalizeBugMastery(bugId);
  }

  function tradeMasteryText(bugId: string, masteryMap: Record<string, BugMastery> = masteryByBugId) {
    const mastery = masteryForBugId(bugId, masteryMap);
    return `${t("bugdex.mastery.levelShort", { level: mastery.level })} - ${masteryRankLabel(mastery.rank)} - ${masteryRoleLabel(mastery.role)}`;
  }

  function masteryRoleLabel(role: BugMastery["role"]) {
    return t(`bugdex.mastery.role.${role}`);
  }

  function masteryRankLabel(rank: BugMastery["rank"]) {
    return t(`bugdex.mastery.rank.${rank}`);
  }

  function masterySkillLabel(skillId: string) {
    return t(`bugdex.mastery.skill.${skillId}`);
  }

  function masterySkillDescription(skillId: string) {
    return t(`bugdex.mastery.skillDesc.${skillId}`);
  }

  function masteryRoleSummary(role: BugMastery["role"]) {
    return t(`bugdex.mastery.roleSummary.${role}`);
  }

  function masterySkillMode(skill: BugMasterySkill) {
    return skill.kind === "passive" ? t("bugdex.mastery.alwaysOn") : skill.kind === "master" ? t("bugdex.mastery.oncePerRun") : t("bugdex.mastery.canTrigger");
  }

  function renderMasterySkillCard(skill: BugMasterySkill, state: "current" | "next") {
    return (
      <View key={`${state}-${skill.id}`} style={[styles.masteryFocusCard, state === "next" && styles.masteryFocusCardNext]}>
        <Text style={styles.masteryFocusLabel}>{state === "current" ? t("bugdex.mastery.now") : t("bugdex.mastery.next")}</Text>
        <View style={styles.skillTitleRow}>
          <Text style={styles.skillName}>{masterySkillLabel(skill.id)}</Text>
          <Text style={styles.skillLevel}>Lv. {skill.unlockedAtLevel}</Text>
        </View>
        <Text style={styles.skillMeta}>{masterySkillMode(skill)}</Text>
        <Text style={styles.skillDescription}>{masterySkillDescription(skill.id)}</Text>
      </View>
    );
  }

  function masteryNextText(mastery: BugMastery) {
    const nextLevel = bugMasteryNextUnlockLevel(mastery.level);
    return nextLevel ? t("bugdex.mastery.nextLevel", { level: nextLevel }) : t("bugdex.mastery.maxed");
  }

  function masteryCardMeta(entry: BugDexEntry) {
    const mastery = masteryForEntry(entry);
    const firstSkill = bugMasteryUnlockedSkills(mastery.role, mastery.level).find((skill) => skill.kind !== "passive");
    return firstSkill
      ? t("bugdex.mastery.cardSkill", { skill: masterySkillLabel(firstSkill.id) })
      : masteryNextText(mastery);
  }

  function masteryProgress(entry: BugDexEntry, mastery = masteryForEntry(entry)) {
    const xpNeeded = mastery.level >= bugMasteryLevelCap ? 0 : bugMasteryXpForNextLevel(mastery.level, entry.rarity);
    return xpNeeded > 0 ? Math.min(100, Math.round((mastery.xp / xpNeeded) * 100)) : 100;
  }

  function renderTradeBugSummary(bugIds: string[], masteryMap: Record<string, BugMastery>) {
    const copyCounts: Record<string, number> = {};
    return (
      <View style={styles.tradeSummaryList}>
        {bugIds.map((bugId, index) => {
          copyCounts[bugId] = (copyCounts[bugId] ?? 0) + 1;
          const duplicateCount = bugIds.filter((item) => item === bugId).length;
          const option = { copyNumber: copyCounts[bugId], totalCopies: duplicateCount };
          return (
            <View key={`${bugId}-${index}`} style={styles.tradeSummaryItem}>
              <Text style={styles.tradeRequestText}>{bugTradeLabel(bugId)} {copyLabel(option)}</Text>
              <Text style={styles.tradeMasteryText}>{tradeMasteryText(bugId, masteryMap)}</Text>
            </View>
          );
        })}
      </View>
    );
  }

  async function copyAcceptedTradeMastery(trade: TradeRequest) {
    const offerIds = tradeBugIds(trade, "offer");
    const requestIds = tradeBugIds(trade, "request");
    await Promise.all([
      ...offerIds.map((bugId) => copyBugMasteryForTrade({ uid: trade.fromUserId }, { uid: trade.toUserId }, bugId, trade.id)),
      ...requestIds.map((bugId) => copyBugMasteryForTrade({ uid: trade.toUserId }, { uid: trade.fromUserId }, bugId, trade.id))
    ]);
  }

  function openTradeWorkshop() {
    setTradeExpanded(true);
    setTimeout(() => {
      scrollRef.current?.scrollTo({ animated: true, y: Math.max(0, tradeSectionY.current - 16) });
    }, 80);
  }

  function upgradeRouteUsedToday(sourceRarity: UpgradeRarity) {
    return dailyUpgradeUsage[`${sourceRarity}-${nextRarityLabel[sourceRarity]}` as keyof DailyUpgradeUsage];
  }

  async function toggleActiveSquadBug(bugId: string) {
    if (squadBusyId) return;
    const selected = activeSquadIds.includes(bugId);
    const nextIds = selected
      ? activeSquadIds.filter((item) => item !== bugId)
      : activeSquadIds.length >= maxActiveBugSquadSize
        ? activeSquadIds
        : [...activeSquadIds, bugId];
    if (nextIds.join("|") === activeSquadIds.join("|")) return;

    setSquadBusyId(bugId);
    try {
      const updated = await updateUserBugSquad({ ...user, activeBugSquad: activeSquadIds }, nextIds);
      const nextSquad = sanitizeActiveBugSquad(updated.activeBugSquad, inventory);
      setActiveSquadIds(nextSquad);
      onUserUpdated?.(updated);
    } finally {
      setSquadBusyId("");
    }
  }

  function squadBonusLabel(category: BugSquadBonusCategory): string {
    return t(`bugdex.squadBonus.${category}`);
  }

  function squadBonusValue(category: BugSquadBonusCategory, value: number): string {
    return `+${Math.round(value * 100)}%`;
  }

  function serviceErrorText(message: string) {
    const routeMatch = message.match(/^Vandaag is (.+) -> (.+) al gebruikt\.$/);
    if (routeMatch) return t("bugdex.routeAlreadyUsed", { from: tr(routeMatch[1]), to: tr(routeMatch[2]) });

    const requiredMatch = message.match(/^Je hebt x(\d+) nodig om te combineren\.$/);
    if (requiredMatch) return t("bugdex.needCount", { count: requiredMatch[1] });

    return tr(message);
  }

  async function chooseRecipient(uid: string) {
    const recipient = users.find((item) => item.uid === uid);
    setTradeRecipientId(uid);
    setTradeRequestCopyKeys([]);
    const cachedInventory = inventoriesByUserId[uid];
    const cachedUnlocks = unlocksByUserId[uid];
    setRecipientInventory(cachedInventory ?? []);
    setRecipientUnlockHistory(cachedUnlocks ?? []);
    setRecipientUnlocksLoaded(Boolean(cachedUnlocks));
    if (!recipient) return;
    const [freshInventory, freshMastery, freshUnlocks] = await Promise.all([
      listBugDexInventory(recipient, { force: true }),
      listBugMastery(recipient).catch(() => []),
      listBugDexUnlocks(recipient).catch(() => [])
    ]);
    setRecipientInventory(freshInventory);
    setRecipientUnlockHistory(freshUnlocks);
    setRecipientUnlocksLoaded(true);
    setInventoriesByUserId((current) => ({ ...current, [uid]: freshInventory }));
    setUnlocksByUserId((current) => ({ ...current, [uid]: freshUnlocks }));
    setMasteryByUserId((current) => ({ ...current, [uid]: Object.fromEntries(freshMastery.map((item) => [item.bugId, item])) }));
  }

  async function sendTradeRequest() {
    if (!selectedRecipient || !tradeOfferIds.length || !tradeRequestIds.length) return;
    if (tradeOfferIds.some((bugId) => !canSpendBugCopy(inventoryById[bugId]))) {
      setTradeError(t("bugdex.activeSquadLocked"));
      return;
    }
    setTradeBusy("send");
    setTradeError("");
    try {
      await createTradeRequest(user, selectedRecipient, tradeOfferIds, tradeRequestIds);
      await notifyTradeRequest(selectedRecipient.uid, user, bugTradeListLabel(tradeOfferIds));
      setTradeOfferCopyKeys([]);
      setTradeRecipientId("");
      setTradeRequestCopyKeys([]);
      setRecipientInventory([]);
      setRecipientUnlockHistory([]);
      setRecipientUnlocksLoaded(false);
      setTradeExpanded(false);
      await Promise.all([refreshTrades(), refreshTradeUsers()]);
    } catch (error) {
      setTradeError(error instanceof Error ? error.message : t("bugdex.tradeFailed"));
    } finally {
      setTradeBusy("");
    }
  }

  async function respondTrade(trade: TradeRequest, accept: boolean) {
    setTradeBusy(trade.id);
    setTradeError("");
    try {
      const result = await respondToTradeRequest(user, trade, accept);
      if (accept) {
        await copyAcceptedTradeMastery(trade).catch(() => undefined);
        setCompletedTrade(result);
        setTradeExpanded(false);
        await notifyTradeAccepted(trade.fromUserId, user, bugTradeListLabel(tradeBugIds(trade, "request")));
      }
      await refreshAll();
    } catch (error) {
      const message = error instanceof Error ? error.message : t("bugdex.tradeProcessFailed");
      setTradeError(message);
      showAlert(t("bugdex.trade"), serviceErrorText(message));
    } finally {
      setTradeBusy("");
    }
  }

  async function cancelTrade(trade: TradeRequest) {
    setTradeBusy(trade.id);
    setTradeError("");
    try {
      await cancelTradeRequest(user, trade);
      await Promise.all([refreshTrades(), refreshTradeUsers()]);
    } catch (error) {
      setTradeError(error instanceof Error ? error.message : t("bugdex.tradeProcessFailed"));
    } finally {
      setTradeBusy("");
    }
  }

  function closeTradeResult() {
    const trade = completedTrade;
    if (!trade) return;
    setClosedCompletedTradeIds((current) => current.includes(trade.id) ? current : [...current, trade.id]);
    void saveClosedCompletedTradeId(user.uid, trade.id).catch(() => undefined);
    setCompletedTrade(null);
    setTradeExpanded(false);
    if (trade.fromUserId === user.uid && trade.status === "Geaccepteerd" && !trade.requesterSeenAt) {
      void markTradeRequesterSeen(user, trade).then(refreshTrades).catch(() => undefined);
    }
  }

  const shownCards = useGrowingCount(dexCards.length);
  const dexList = (
    <>
      <View style={styles.setCard}>
        <Pressable
          accessibilityRole="button"
          style={styles.setPickerButton}
          onPress={() => setSetPickerOpen((current) => !current)}
        >
          <View style={styles.setPickerTextBlock}>
            <Text style={styles.setLabel}>{selectedSetLabel}</Text>
            <Text style={styles.setMeta}>
              {t("bugdex.setProgress", { owned: selectedSetOwnedCount, total: selectedSetTotalCount, progress: selectedSetProgress })}
            </Text>
          </View>
          <Chevron open={setPickerOpen} />
        </Pressable>
        <Text style={styles.setDescription}>{selectedSetDescription}</Text>
        {setPickerOpen && (
          <View style={styles.setOptions}>
            {[{ id: allBugDexSetId, labelKey: "bugdex.set.all" }, ...bugDexSets].map((set) => {
              const active = selectedSetId === set.id;
              return (
                <Pressable
                  key={set.id}
                  accessibilityRole="button"
                  style={[styles.setOption, active && styles.setOptionActive]}
                  onPress={() => {
                    setSelectedSetId(set.id);
                    setSetPickerOpen(false);
                  }}
                >
                  <Text style={[styles.setOptionText, active && styles.setOptionTextActive]}>{t(set.labelKey)}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <View style={styles.dexToolbar}>
        <View>
          <Text style={styles.dexToolbarTitle}>{t("bugdex.discovered")}</Text>
          <Text style={styles.dexToolbarMeta}>{showLocked ? t("bugdex.allVisible") : t("bugdex.focusUnlocked")}</Text>
        </View>
        <Pressable
          accessibilityLabel={showLocked ? t("bugdex.hideUnknown") : t("bugdex.showUnknown")}
          accessibilityRole="button"
          hitSlop={8}
          style={[styles.lockedToggle, showLocked && styles.lockedToggleActive]}
          onPress={() => setShowLocked((current) => !current)}
        >
          <VisibilityIcon active={showLocked} slashed={showLocked} />
        </Pressable>
      </View>

      <View style={styles.rarityFilterCard}>
        <Text style={styles.rarityFilterTitle}>{t("bugdex.filterRarity")}</Text>
        <View style={styles.rarityFilterRow}>
          {rarityFilters.map((rarity) => {
            const active = selectedRarityFilter === rarity;
            const label = rarity === "all" ? t("bugdex.filterAll") : rarityLabel(rarity, t);
            const rarityChipStyle = rarity === "all"
              ? active && styles.rarityFilterChipActive
              : active && { backgroundColor: "rgba(13,48,34,0.92)", borderColor: rarityColors[rarity] };
            return (
              <Pressable
                key={rarity}
                accessibilityLabel={label}
                accessibilityRole="button"
                style={[styles.rarityFilterChip, rarity !== "all" && styles.rarityFilterStarChip, rarityChipStyle]}
                onPress={() => setSelectedRarityFilter(rarity)}
              >
                {rarity === "all" ? (
                  <Text style={[styles.rarityFilterChipText, active && styles.rarityFilterChipTextActive]}>{label}</Text>
                ) : (
                  <RarityStarImages rarity={rarity} size={11} />
                )}
              </Pressable>
            );
          })}
        </View>
      </View>

      {dexCards.length ? (
        <View style={styles.grid}>
          {dexCards.slice(0, shownCards).map(({ entry, index, inventoryItem, unlockItem }, position) => {
            const color = rarityColors[entry.rarity];
            const owned = Boolean(inventoryItem);
            const everHad = !owned && Boolean(unlockItem);
            const revealed = owned || everHad;
            const isMythic = owned && entry.rarity === "Mythisch";
            const mastery = masteryForEntry(entry);
            const Card = revealed ? Pressable : View;
            return (
              <Card key={entry.id} {...(revealed ? { enterIndex: position, onPress: () => setSelectedBugId(entry.id) } : {})} style={[styles.card, !revealed && styles.lockedCard, everHad && styles.everHadCard, isMythic && styles.mythicCard, { borderColor: revealed ? color : "rgba(255,255,255,0.18)" }]}>
                <View style={styles.cardTop}>
                  <View style={[styles.numberPill, { backgroundColor: revealed ? color : "#87958e" }]}>
                    <Text style={styles.numberText}>{String(index + 1).padStart(2, "0")}</Text>
                  </View>
                  {revealed ? <RarityStars rarity={entry.rarity} compact /> : <Text style={[styles.rarity, { color: "#cfe6d6" }]}>???</Text>}
                </View>
                <View style={[styles.bugWrap, !revealed && styles.lockedBugWrap, everHad && styles.everHadBugWrap, isMythic && styles.mythicBugWrap]}>
                  {revealed ? <BugArtImage bugId={entry.id} size={92} /> : <Text style={styles.lockedMark}>?</Text>}
                </View>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, !revealed && styles.lockedName, everHad && styles.everHadText]} numberOfLines={1}>{revealed ? bugDexEntryName(entry, t) : t("bugdex.unknown")}</Text>
                  {owned && inventoryItem.count > 1 && <Text style={styles.countPill}>x{inventoryItem.count}</Text>}
                </View>
                <Text style={[styles.title, !revealed && styles.lockedText, everHad && styles.everHadText]}>{owned ? bugDexEntryTitle(entry, t) : everHad ? t("bugdex.everHadNotOwned") : t("bugdex.notDiscovered")}</Text>
                {revealed ? (
                  <View style={styles.masteryCardBlock}>
                    <View style={styles.masteryMiniRow}>
                      <Text style={styles.masteryMiniPill}>{t("bugdex.mastery.levelShort", { level: mastery.level })}</Text>
                      <Text style={[styles.masteryMiniPill, styles.masteryRolePill]}>{masteryRoleLabel(mastery.role)}</Text>
                    </View>
                    <Text style={styles.masteryCardMeta} numberOfLines={1}>{masteryCardMeta(entry)}</Text>
                    <View style={styles.masteryCardTrack}>
                      <View style={[styles.masteryCardFill, { backgroundColor: color, width: `${masteryProgress(entry, mastery)}%` }]} />
                    </View>
                  </View>
                ) : (
                  <Text style={[styles.note, styles.lockedText]}>{t("bugdex.findHint")}</Text>
                )}
              </Card>
            );
          })}
        </View>
      ) : (
        <View style={styles.emptyDexCard}>
          <Text style={styles.emptyDexTitle}>{t("bugdex.noneFound")}</Text>
          <Text style={styles.emptyDexText}>{t("bugdex.showUnknownHint")}</Text>
        </View>
      )}
    </>
  );

  return (
    <ScrollView ref={scrollRef} contentContainerStyle={styles.content} style={sharedStyles.screen} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[sharedStyles.title, styles.headerTitle]}>BugDex</Text>
          <Text style={styles.headerMeta}>{everUnlockedCount}/{totalCount} {t("bugdex.discoveredCount", { count: "", progress }).trim()}</Text>
        </View>
        {headerEntry ? (
          <View style={styles.headerBugWrap}>
            <Float3D key={headerEntry.id}><BugArtImage bugId={headerEntry.id} size={84} /></Float3D>
          </View>
        ) : (
          <View style={styles.headerEmptyIcon}>
            <Text style={styles.headerEmptyText}>?</Text>
          </View>
        )}
      </View>

      <Pressable style={[styles.squadFeatureCard, squadExpanded && styles.squadFeatureCardActive]} onPress={() => setSquadExpanded((current) => !current)}>
        <View style={styles.squadFeatureOverlay}>
          <View style={styles.squadFeatureCopy}>
            <Text style={styles.squadFeatureTitle}>{t("bugdex.activeSquad")}</Text>
            <Text style={styles.squadFeatureMeta}>{t("bugdex.activeSquadMeta", { count: activeSquadIds.length, max: maxActiveBugSquadSize })}</Text>
          </View>
          <View style={styles.squadFeatureAction}>
            <Text style={styles.squadFeatureActionText}>{squadExpanded ? t("common.close") : t("bugdex.chooseSquad")}</Text>
          </View>
        </View>
        <View style={styles.activeJarPreview}>
          {Array.from({ length: maxActiveBugSquadSize }).map((_, index) => {
            const entry = activeSquadEntries[index];
            return (
              <View key={entry?.id ?? index} style={styles.activeJarMini}>
                <BugJarArt bugId={entry?.id} rarity={entry?.rarity} size={104} unlocked={Boolean(entry)} />
                <Text style={styles.activeJarMiniName} numberOfLines={1}>
                  {entry ? bugDexEntryName(entry, t) : t("bugdex.squadEmptySlot")}
                </Text>
              </View>
            );
          })}
        </View>
      </Pressable>

      {squadExpanded && (
        <View style={styles.squadPanel}>
          <View style={styles.squadJarBugs}>
            {Array.from({ length: maxActiveBugSquadSize }).map((_, index) => {
              const bugId = activeSquadIds[index];
              const entry = bugId ? entryByBugId(bugId) : null;
              const mastery = entry ? masteryForEntry(entry) : null;
              return (
                <View key={index} style={styles.squadBugJarWrap}>
                  <View style={styles.squadJarSlot}>
                    {entry ? (
                      <>
                        <BugArtImage bugId={entry.id} size={78} />
                        <Text style={styles.squadSlotName} numberOfLines={1}>{bugDexEntryName(entry, t)}</Text>
                        {mastery && (
                          <View style={styles.squadMasteryBadge}>
                            <View style={styles.squadMasteryRow}>
                              <Text style={styles.squadMasteryPill}>{t("bugdex.mastery.levelShort", { level: mastery.level })}</Text>
                              <Text style={[styles.squadMasteryPill, styles.squadMasteryRolePill]} numberOfLines={1}>{masteryRoleLabel(mastery.role)}</Text>
                            </View>
                            <Text style={styles.squadMasteryMeta} numberOfLines={1}>{masteryCardMeta(entry)}</Text>
                            <View style={styles.squadMasteryTrack}>
                              <ProgressFill percent={masteryProgress(entry, mastery)} style={[styles.squadMasteryFill, { backgroundColor: rarityColors[entry.rarity] }]} />
                            </View>
                          </View>
                        )}
                      </>
                    ) : (
                      <>
                        <Text style={styles.squadEmptyMark}>+</Text>
                        <Text style={styles.squadSlotBonus}>{t("bugdex.squadEmptySlot")}</Text>
                      </>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
          <Text style={styles.tradeHint}>{t("bugdex.activeSquadHint")}</Text>
          <View style={styles.chipRow}>
            {squadChoiceInventory.map((item) => {
              const entry = entryByBugId(item.bugId);
              if (!entry) return null;
              const selected = activeSquadIds.includes(item.bugId);
              const disabled = !selected && activeSquadIds.length >= maxActiveBugSquadSize;
              const mastery = masteryForEntry(entry);
              return (
                <Pressable
                  key={item.bugId}
                  disabled={disabled || squadBusyId === item.bugId}
                  style={[styles.squadBugChip, selected && styles.squadBugChipActive, disabled && styles.squadBugChipDisabled]}
                  onPress={() => toggleActiveSquadBug(item.bugId)}
                >
                  <BugArtImage bugId={item.bugId} size={34} />
                  <Text style={[styles.squadBugChipText, selected && styles.squadBugChipTextActive]} numberOfLines={1}>{bugName(item.bugId)}</Text>
                  <RarityStars rarity={entry.rarity} compact />
                  <View style={[styles.squadChipMastery, selected && styles.squadChipMasteryActive]}>
                    <Text style={[styles.squadChipMasteryLevel, selected && styles.squadBugChipTextActive]}>{t("bugdex.mastery.levelShort", { level: mastery.level })}</Text>
                    <Text style={[styles.squadBugChipMeta, selected && styles.squadBugChipTextActive]} numberOfLines={1}>{masteryRoleLabel(mastery.role)}</Text>
                    <View style={styles.squadChipTrack}>
                      <View style={[styles.squadChipFill, { backgroundColor: rarityColors[entry.rarity], width: `${masteryProgress(entry, mastery)}%` }]} />
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
      </View>
      )}

      <Pressable
        style={[styles.workshopFeatureCard, tradeExpanded && styles.workshopFeatureCardActive]}
        onLayout={(event) => {
          tradeSectionY.current = event.nativeEvent.layout.y;
        }}
        onPress={() => setTradeExpanded((current) => !current)}
      >
        <Image resizeMode="cover" source={bugDexWorkshopImage} style={styles.workshopFeatureImage} />
        <View style={styles.workshopFeatureBody}>
          <Text style={styles.workshopFeatureTitle}>{t("bugdex.trade")}</Text>
          <Text style={styles.workshopFeatureMeta}>{t("bugdex.tradeOpenMeta", { incoming: incomingTrades.length, open: outgoingTrades.length })}</Text>
        </View>
        <View style={styles.workshopFeatureAction}>
          <Text style={styles.workshopFeatureActionText}>{tradeExpanded ? t("common.close") : t("common.open")}</Text>
        </View>
      </Pressable>

      {tradeExpanded && (
      <View style={styles.tradePanel}>
        <View style={styles.tradeHeader}>
          <Text style={styles.tradeTitle}>{t("bugdex.trade")}</Text>
          <Text style={styles.tradeMeta}>{t("bugdex.tradeOpenMeta", { incoming: incomingTrades.length, open: outgoingTrades.length })}</Text>
        </View>
        <Text style={styles.tradeHint}>{t("bugdex.tradeHint")}</Text>
        {tradeCopyOptions.length ? (
          <View style={styles.tradeSection}>
            <Text style={styles.tradeLabel}>{t("bugdex.offerBug")}</Text>
            {renderTradeFilters(tradeOfferRarityFilter, toggleTradeOfferRarityFilter, tradeOfferRoleFilter, toggleTradeOfferRoleFilter, tradeOfferSearch, setTradeOfferSearch)}
            <View style={styles.chipRow}>
              {filteredTradeCopyOptions.map((option) => {
                const item = option.item;
                const rarity = bugRarity(option.bugId);
                const selected = tradeOfferCopyKeys.includes(option.key);
                const maxSelected = !selected && tradeOfferCopyKeys.length >= maxTradeBugSelection;
                return (
                  <Pressable
                    key={option.key}
                    disabled={maxSelected}
                    style={[styles.tradeBugChip, selected && styles.tradeChipActive, maxSelected && styles.activeSquadLockedChip]}
                    onPress={() => setTradeOfferCopyKeys((current) => current.includes(option.key) ? current.filter((key) => key !== option.key) : [...current, option.key])}
                  >
                    <View style={styles.tradeJarWrap}>
                      <BugJarArt bugId={option.bugId} rarity={rarity} size={48} unlocked />
                    </View>
                    <Text style={[styles.tradeChipText, selected && styles.tradeChipTextActive]} numberOfLines={1}>{bugName(option.bugId)}</Text>
                    <RarityStars rarity={rarity} compact />
                    {option.totalCopies > 1 && <Text style={[styles.tradeCopyMeta, selected && styles.tradeChipTextActive]}>x{option.totalCopies}</Text>}
                    {!!selectedRecipient && recipientUnlocksLoaded && !recipientUnlockedTradeBugIds.has(option.bugId) && (
                      <Text style={[styles.tradeNeedPill, selected && styles.tradeNeedPillActive]}>{t("bugdex.colleagueNeedsThis")}</Text>
                    )}
                    <Text style={[styles.bugBuffMeta, selected && styles.tradeChipTextActive]} numberOfLines={2}>{tradeMasteryText(option.bugId)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <Text style={styles.tradeEmpty}>{t("bugdex.noTradeBugs")}</Text>
        )}
        {tradeOfferIds.length > 0 && (
          <View style={styles.tradeSection}>
            <Text style={styles.tradeLabel}>{t("bugdex.chooseColleague")}</Text>
            <View style={styles.characterGrid}>
              {users.map((item) => (
                <Pressable key={item.uid} style={[styles.characterCard, tradeRecipientId === item.uid && styles.tradeChipActive]} onPress={() => chooseRecipient(item.uid)}>
                  <CharacterAvatarImage characterId={item.characterId} selected={tradeRecipientId === item.uid} size={64} />
                  <Text style={[styles.characterName, tradeRecipientId === item.uid && styles.tradeChipTextActive]} numberOfLines={1}>{item.displayName}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {!!selectedRecipient && (
          <View style={styles.tradeSection}>
            <Text style={styles.tradeLabel}>{t("bugdex.requestBug")}</Text>
            {renderTradeFilters(tradeRequestRarityFilter, toggleTradeRequestRarityFilter, tradeRequestRoleFilter, toggleTradeRequestRoleFilter, tradeRequestSearch, setTradeRequestSearch)}
            {recipientTradeCopyOptions.length ? (
              <View style={styles.chipRow}>
                {filteredRecipientTradeCopyOptions.map((option) => {
                  const recipientMastery = tradeRecipientId ? masteryMapForUser(tradeRecipientId) : {};
                  const selected = tradeRequestCopyKeys.includes(option.key);
                  const maxSelected = !selected && tradeRequestCopyKeys.length >= maxTradeBugSelection;
                  return (
                    <Pressable key={option.key} disabled={maxSelected} style={[styles.tradeBugChip, selected && styles.tradeChipActive, maxSelected && styles.activeSquadLockedChip]} onPress={() => setTradeRequestCopyKeys((current) => current.includes(option.key) ? current.filter((key) => key !== option.key) : [...current, option.key])}>
                      <BugJarArt bugId={option.bugId} rarity={bugRarity(option.bugId)} size={48} unlocked />
                      <Text style={[styles.tradeChipText, selected && styles.tradeChipTextActive]} numberOfLines={1}>{bugName(option.bugId)}</Text>
                      <RarityStars rarity={bugRarity(option.bugId)} compact />
                      {option.totalCopies > 1 && <Text style={[styles.tradeCopyMeta, selected && styles.tradeChipTextActive]}>x{option.totalCopies}</Text>}
                      {!unlockedBugIds.has(option.bugId) && (
                        <Text style={[styles.tradeNeedPill, selected && styles.tradeNeedPillActive]}>{t("bugdex.youNeedThis")}</Text>
                      )}
                      <Text style={[styles.bugBuffMeta, selected && styles.tradeChipTextActive]} numberOfLines={2}>{tradeMasteryText(option.bugId, recipientMastery)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.tradeEmpty}>{t("bugdex.colleagueNoBugs")}</Text>
            )}
          </View>
        )}
        {tradeOfferIds.length > 0 && tradeRequestIds.length > 0 && (
          <Pressable style={styles.tradeButton} disabled={tradeBusy === "send"} onPress={sendTradeRequest}>
            <BusyText busy={Boolean(tradeBusy === "send")} style={styles.tradeButtonText}>{t("bugdex.sendTrade")}</BusyText>
          </Pressable>
        )}
        {incomingTrades.map((trade) => (
          <View key={trade.id} style={styles.tradeRequest}>
            <Text style={styles.tradeRequestTitle}>{t("bugdex.tradeIncomingFrom", { name: trade.fromUserName })}</Text>
            {tradeBusy === trade.id && <Text style={styles.tradeRequestText}>...</Text>}
            <View style={styles.tradeSwapBox}>
              <Text style={styles.tradeSwapLabel}>{t("bugdex.theyOffer")}</Text>
              {renderTradeBugSummary(tradeBugIds(trade, "offer"), masteryMapForUser(trade.fromUserId))}
              <Text style={styles.tradeSwapLabel}>{t("bugdex.theyWantFromYou")}</Text>
              {renderTradeBugSummary(tradeBugIds(trade, "request"), masteryMapForUser(trade.toUserId))}
            </View>
            <View style={styles.tradeActions}>
              <Pressable style={styles.acceptButton} disabled={tradeBusy === trade.id} onPress={() => respondTrade(trade, true)}>
                <BusyText busy={Boolean(tradeBusy === trade.id)} style={styles.actionText}>{t("bugdex.accept")}</BusyText>
              </Pressable>
              <Pressable style={styles.rejectButton} disabled={tradeBusy === trade.id} onPress={() => respondTrade(trade, false)}>
                <Text style={styles.actionText}>{t("bugdex.reject")}</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {outgoingTrades.map((trade) => (
          <View key={trade.id} style={styles.tradeRequest}>
            <Text style={styles.tradeRequestTitle}>{t("bugdex.tradeOutgoingTo", { name: trade.toUserName })}</Text>
            <View style={styles.tradeSwapBox}>
              <Text style={styles.tradeSwapLabel}>{t("bugdex.youOffer")}</Text>
              {renderTradeBugSummary(tradeBugIds(trade, "offer"), masteryMapForUser(trade.fromUserId))}
              <Text style={styles.tradeSwapLabel}>{t("bugdex.youAskFromThem")}</Text>
              {renderTradeBugSummary(tradeBugIds(trade, "request"), masteryMapForUser(trade.toUserId))}
            </View>
            <Pressable style={styles.cancelButton} disabled={tradeBusy === trade.id} onPress={() => cancelTrade(trade)}>
              <BusyText busy={Boolean(tradeBusy === trade.id)} style={styles.cancelButtonText}>{t("bugdex.cancelTrade")}</BusyText>
            </Pressable>
          </View>
        ))}
        {tradeHistory.length > 0 && (
          <View style={styles.tradeHistoryBlock}>
            <Text style={styles.tradeHistoryTitle}>{t("bugdex.tradeHistory")}</Text>
            {tradeHistory.map((trade) => {
              const receivedIds = trade.toUserId === user.uid ? tradeBugIds(trade, "offer") : tradeBugIds(trade, "request");
              const gaveIds = trade.toUserId === user.uid ? tradeBugIds(trade, "request") : tradeBugIds(trade, "offer");
              return (
                <View key={trade.id} style={styles.tradeHistoryItem}>
                  <View style={styles.tradeHistoryHeader}>
                    <Text style={styles.tradeHistoryName}>{tradePartnerName(trade)}</Text>
                    <Text style={styles.tradeStatusPill}>{tradeStatusLabel(trade.status)}</Text>
                  </View>
                  <Text style={styles.tradeRequestText}>{t("bugdex.youReceived")}: {bugTradeListLabel(receivedIds) || "-"}</Text>
                  <Text style={styles.tradeRequestText}>{t("bugdex.youGave")}: {bugTradeListLabel(gaveIds) || "-"}</Text>
                </View>
              );
            })}
          </View>
        )}
        {!!tradeError && <Text style={sharedStyles.error}>{serviceErrorText(tradeError)}</Text>}
      </View>
      )}

      <Pressable
        style={[styles.workshopFeatureCard, upgradeExpanded && styles.workshopFeatureCardActive]}
        onPress={() => setUpgradeExpanded((current) => !current)}
      >
        <Image resizeMode="cover" source={bugDexUpgradeImage} style={styles.workshopFeatureImage} />
        <View style={styles.workshopFeatureBody}>
          <Text style={styles.workshopFeatureTitle}>{t("bugdex.upgrades")}</Text>
          <Text style={styles.workshopFeatureMeta}>{t("bugdex.threeDifferent")}</Text>
        </View>
        <View style={styles.workshopFeatureAction}>
          <Text style={styles.workshopFeatureActionText}>{upgradeExpanded ? t("common.close") : t("common.open")}</Text>
        </View>
      </Pressable>

      {upgradeExpanded && (
      <View style={styles.upgradePanel}>
        <View style={styles.tradeHeader}>
          <Text style={styles.tradeTitle}>{t("bugdex.upgrades")}</Text>
          <Text style={styles.tradeMeta}>{t("bugdex.threeDifferent")}</Text>
        </View>
        <Text style={styles.tradeHint}>{t("bugdex.dailyUpgradeHint")}</Text>
        {upgradeOptions.map(({ items, rarity, targetRarity }) => {
          const requiredDifferentCount = differentUpgradeRequiredCount(rarity);
          const ready = items.length >= requiredDifferentCount;
          const selectedBugIds = upgradeSelections[rarity].filter((bugId) => items.some((item) => item.bugId === bugId));
          const routeUsedToday = upgradeRouteUsedToday(rarity);
          const canUpgrade = selectedBugIds.length === requiredDifferentCount && !routeUsedToday;
          return (
            <View key={rarity} style={[styles.upgradeRow, ready && { borderColor: routeUsedToday ? "rgba(255,255,255,0.18)" : rarityColors[targetRarity] }, routeUsedToday && styles.upgradeRowUsed]}>
              <View style={styles.upgradeTextBlock}>
                <RarityUpgradeRoute label={`${rarityLabel(rarity, t)} -> ${rarityLabel(targetRarity, t)}`} rarity={rarity} targetRarity={targetRarity} />
                <Text style={styles.upgradeMeta}>{routeUsedToday ? t("bugdex.routeUsed") : t("bugdex.availableDifferent", { count: items.length, required: requiredDifferentCount })}</Text>
                {items.length >= requiredDifferentCount && !routeUsedToday && (
                  <View style={styles.upgradeChoiceGrid}>
                    {items.map((item) => {
                      const selected = selectedBugIds.includes(item.bugId);
                      const activeLocked = !canSpendBugCopy(item);
                      const disabled = activeLocked || (!selected && selectedBugIds.length >= requiredDifferentCount);
                      const rarityColor = rarityColors[bugRarity(item.bugId)];
                      return (
                        <Pressable
                          key={item.bugId}
                          disabled={disabled}
                          style={[
                            styles.upgradeChoice,
                            selected && { backgroundColor: rarityColors[targetRarity], borderColor: rarityColors[targetRarity] },
                            disabled && styles.upgradeChoiceDisabled,
                            activeLocked && styles.activeSquadLockedChip
                          ]}
                          onPress={() => toggleUpgradeSelection(rarity, item.bugId)}
                        >
                          <View style={styles.tradeJarWrap}>
                            {activeLocked ? <BugJarArt bugId={item.bugId} rarity={bugRarity(item.bugId)} size={46} unlocked /> : <BugArtImage bugId={item.bugId} size={32} />}
                            {activeLocked && (
                              <View style={styles.activeSquadLockBadge}>
                                <Text style={styles.activeSquadLockText}>LOCK</Text>
                              </View>
                            )}
                          </View>
                          <Text style={[styles.upgradeChoiceText, selected && styles.upgradeChoiceTextActive]} numberOfLines={1}>{bugName(item.bugId)}</Text>
                          <RarityStars rarity={bugRarity(item.bugId)} compact />
                          {activeLocked && <Text style={[styles.activeSquadLockedText, { borderColor: rarityColor }]}>{t("bugdex.activeSquadLockedShort")}</Text>}
                          <Text style={[styles.bugBuffMeta, selected && styles.upgradeChoiceTextActive]} numberOfLines={2}>{bugBuffText(item.bugId)}</Text>
                          {item.count > 1 && <Text style={[styles.upgradeChoiceCount, selected && styles.upgradeChoiceTextActive]}>x{item.count}</Text>}
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
              {ready ? (
                <Pressable style={[styles.upgradeButton, { backgroundColor: canUpgrade ? rarityColors[targetRarity] : "#87958e" }]} disabled={!canUpgrade || upgradeBusy === rarity} onPress={() => upgradeDifferent(rarity, selectedBugIds)}>
                  <BusyText busy={Boolean(upgradeBusy === rarity)} style={styles.upgradeButtonText}>{routeUsedToday ? t("common.tomorrow") : canUpgrade ? t("bugdex.upgradeAction") : t("bugdex.chooseThree", { required: requiredDifferentCount })}</BusyText>
                </Pressable>
              ) : (
                <Text style={styles.upgradeLocked}>{t("bugdex.notYet")}</Text>
              )}
            </View>
          );
        })}
        <View style={styles.sameUpgradeSection}>
          <View style={styles.sameUpgradeSectionHeader}>
            <Text style={styles.sameUpgradeSectionTitle}>{t("bugdex.duplicateUpgrades")}</Text>
            <Text style={styles.sameUpgradeSectionMeta}>{t("bugdex.duplicateUpgradesMeta")}</Text>
          </View>
          {duplicateUpgradeOptions.length > 0 ? (
            <View style={styles.sameUpgradeList}>
              {duplicateUpgradeOptions.map(({ item, rarity, requiredSameCount, targetRarity }) => {
                const busyKey = `${rarity}:${item.bugId}`;
                return (
                  <Pressable key={`${rarity}:${item.bugId}`} style={[styles.sameUpgradeButton, { borderColor: rarityColors[targetRarity] }]} disabled={upgradeBusy === busyKey} onPress={() => upgradeSame(rarity, item.bugId)}>
                    <BugArtImage bugId={item.bugId} size={36} />
                    <View style={styles.sameUpgradeTextBlock}>
                      <Text style={styles.sameUpgradeBugName} numberOfLines={1}>{bugName(item.bugId)}</Text>
                      <Text style={styles.sameUpgradeMeta}>{t("bugdex.combineCount", { count: requiredSameCount })} - x{spendableCountForItem(item)}</Text>
                    </View>
                    <BusyText busy={Boolean(upgradeBusy === busyKey)} style={[styles.sameUpgradeCta, { color: rarityColors[targetRarity] }]}>{t("bugdex.upgradeAction")}</BusyText>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Text style={styles.sameUpgradeEmpty}>{t("bugdex.noDuplicateUpgrades")}</Text>
          )}
        </View>
        {!!upgradeError && <Text style={sharedStyles.error}>{serviceErrorText(upgradeError)}</Text>}
      </View>
      )}

      <View style={styles.tierPanel}>
        <View style={styles.tierHeader}>
          <Text style={styles.tierPanelTitle}>{t("bugdex.tiers")}</Text>
          <Text style={styles.tierPanelMeta}>{tr(tier.title)}</Text>
        </View>
        <View style={styles.tierGrid}>
          {userTiers.map((item) => {
            const current = item.title === tier.title;
            return (
              <View key={item.title} style={[styles.tierCard, { backgroundColor: "rgba(9,38,27,0.9)", borderColor: item.frameColor }, current && styles.tierCardCurrent]}>
                <View style={[styles.tierGlow, { backgroundColor: item.frameAccent }]} />
                <View style={[styles.tierImageWrap, { backgroundColor: `${item.frameAccent}66`, borderColor: item.frameColor }]}>
                  <View style={[styles.tierCornerBadge, { backgroundColor: item.frameAccent, borderColor: item.frameColor }]}>
                    <BugArtImage bugId={item.bugArtId} fallbackLevel={item.evolutionLevel} fallbackVariant={item.insect} size={26} />
                  </View>
                  <View style={[styles.tierCircuit, styles.tierCircuitTop, { backgroundColor: item.frameColor }]} />
                  <View style={[styles.tierCircuit, styles.tierCircuitBottom, { backgroundColor: item.frameColor }]} />
                  <BugArtImage bugId={item.bugArtId} fallbackLevel={item.evolutionLevel} fallbackVariant={item.insect} size={Math.max(44, item.bugSize * 0.66)} />
                  <View style={[styles.tierMedal, { backgroundColor: item.frameAccent, borderColor: item.frameColor }]}>
                    <Text style={[styles.tierStar, { color: item.frameColor }]}>★</Text>
                  </View>
                </View>
                <Text style={[styles.tierTitle, { color: item.frameAccent }]} numberOfLines={1}>{tr(item.title)}</Text>
                <Text style={styles.tierMeta}>{item.minPoints}+ {t("common.pointsShort")}</Text>
                <Text style={styles.tierDescription} numberOfLines={2}>{tr(item.description)}</Text>
                <Text style={[styles.tierReward, { color: item.frameAccent }]} numberOfLines={1}>{tr(item.rewardText)}</Text>
                {current && <Text style={styles.tierCurrentPill}>{t("bugdex.current")}</Text>}
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.progressTrack}>
        <ProgressFill percent={progress} style={styles.progressFill} />
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryTile}>
          <Text style={styles.summaryValue}>{unlockedCount}</Text>
          <Text style={styles.summaryLabel}>{t("bugdex.caught")}</Text>
        </View>
        <View style={styles.summaryTile}>
          <Text style={styles.summaryValue}>{everUnlockedCount}</Text>
          <Text style={styles.summaryLabel}>{t("bugdex.unlockedShort")}</Text>
        </View>
        <View style={styles.summaryTile}>
          <Text style={styles.summaryValue}>{totalCount - everUnlockedCount}</Text>
          <Text style={styles.summaryLabel}>{t("bugdex.toGo")}</Text>
        </View>
      </View>

      {dexList}

      <Pressable style={sharedStyles.secondaryButton} onPress={onBack}>
        <Text style={sharedStyles.secondaryButtonText}>{t("common.back")}</Text>
      </Pressable>
      {renderBugMasteryModal()}
      <BugDexUnlockModal drop={drop} onClose={() => setDrop(null)} />
      <TradeAnimationModal currentUser={user} trade={completedTrade} onClose={closeTradeResult} />
    </ScrollView>
  );

  function renderBugMasteryModal() {
    const entry = selectedBugId ? entryByBugId(selectedBugId) : null;
    if (!entry) return null;
    const inventoryItem = inventoryById[entry.id];
    const unlockItem = unlockById[entry.id];
    const mastery = masteryForEntry(entry);
    const color = rarityColors[entry.rarity];
    const xpNeeded = mastery.level >= bugMasteryLevelCap ? 0 : bugMasteryXpForNextLevel(mastery.level, entry.rarity);
    const xpProgress = xpNeeded > 0 ? Math.min(100, Math.round((mastery.xp / xpNeeded) * 100)) : 100;
    const unlockedSkills = bugMasteryUnlockedSkills(mastery.role, mastery.level);
    const currentSkill = bugMasterySessionSkill(mastery) ?? unlockedSkills.find((skill) => skill.kind === "passive") ?? null;
    const nextLevel = bugMasteryNextUnlockLevel(mastery.level);
    const nextSkills = nextLevel ? bugMasterySkills.filter((skill) => skill.role === mastery.role && skill.unlockedAtLevel === nextLevel) : [];
    const nextSkill = nextSkills[0] ?? null;
    const active = activeSquadIds.includes(entry.id);
    const sources = inventoryItem?.sources ?? unlockItem?.sources ?? [];
    return (
      <Modal animationType="slide" transparent visible={Boolean(selectedBugId)} onRequestClose={() => setSelectedBugId("")}>
        <View style={styles.modalBackdrop}>
          <View style={styles.masteryModal}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeaderRow}>
                <View style={[styles.modalBugArt, { borderColor: color }]}>
                  <View style={styles.modalStage}><StagePicture /></View>
                  {entry.rarity === "Mythisch" ? (
                    <>
                      <MythicRarityFrame size={226} style={styles.modalMythicFrame} />
                      <Bug3D bugId={entry.id} size={186} />
                    </>
                  ) : (
                    <Bug3D bugId={entry.id} size={200} />
                  )}
                  {["Episch", "Legendarisch", "Mythisch"].includes(entry.rarity) && <Gleam />}
                </View>
                <View style={styles.modalTitleBlock}>
                  <Text style={styles.modalName}>{bugDexEntryName(entry, t)}</Text>
                  <Text style={styles.modalSubtitle}>{bugDexEntryTitle(entry, t)}</Text>
                  <View style={styles.modalChipRow}>
                    <Text style={[styles.modalChip, { backgroundColor: color }]}>{rarityLabel(entry.rarity, t)}</Text>
                    <Text style={styles.modalChip}>{masteryRoleLabel(mastery.role)}</Text>
                    <Text style={styles.modalChip}>{masteryRankLabel(mastery.rank)}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.masteryProgressPanel}>
                <View style={styles.masteryProgressHeader}>
                  <Text style={styles.masteryLevel}>{t("bugdex.mastery.level", { level: mastery.level })}</Text>
                  <Text style={styles.masteryXp}>{xpNeeded > 0 ? t("bugdex.mastery.xp", { current: mastery.xp, total: xpNeeded }) : t("bugdex.mastery.maxed")}</Text>
                </View>
                <View style={styles.masteryTrack}>
                  <ProgressFill percent={xpProgress} style={[styles.masteryFill, { backgroundColor: color }]} />
                </View>
                <Text style={styles.masteryNext}>{nextSkills.length ? t("bugdex.mastery.nextSkill", { level: nextLevel ?? 20, skill: nextSkills.map((skill) => masterySkillLabel(skill.id)).join(" + ") }) : masteryNextText(mastery)}</Text>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.modalSectionTitle}>{t("bugdex.mastery.whatDoesItDo")}</Text>
                <View style={styles.masteryExplainPanel}>
                  <Text style={styles.masteryExplainRole}>{masteryRoleLabel(mastery.role)}</Text>
                  <Text style={styles.masteryExplainText}>{masteryRoleSummary(mastery.role)}</Text>
                  <View style={styles.masteryFocusGrid}>
                    {currentSkill ? renderMasterySkillCard(currentSkill, "current") : <Text style={styles.modalMuted}>{t("bugdex.mastery.noSkills")}</Text>}
                    {nextSkill ? renderMasterySkillCard(nextSkill, "next") : <Text style={styles.masteryMaxPill}>{t("bugdex.mastery.maxed")}</Text>}
                  </View>
                </View>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.modalSectionTitle}>{t("bugdex.mastery.allUnlocks")}</Text>
                <View style={styles.skillGrid}>
                  {unlockedSkills.length ? unlockedSkills.map((skill) => (
                    <View key={skill.id} style={styles.skillPill}>
                      <View style={styles.skillTitleRow}>
                        <Text style={styles.skillName}>{masterySkillLabel(skill.id)}</Text>
                        <Text style={styles.skillLevel}>Lv. {skill.unlockedAtLevel}</Text>
                      </View>
                      <Text style={styles.skillMeta}>{t(`bugdex.mastery.skillKind.${skill.kind}`)}</Text>
                      <Text style={styles.skillDescription}>{masterySkillDescription(skill.id)}</Text>
                    </View>
                  )) : (
                    <Text style={styles.modalMuted}>{t("bugdex.mastery.noSkills")}</Text>
                  )}
                  {nextSkills.map((skill) => (
                    <View key={`next-${skill.id}`} style={[styles.skillPill, styles.skillPillLocked]}>
                      <View style={styles.skillTitleRow}>
                        <Text style={styles.skillName}>{masterySkillLabel(skill.id)}</Text>
                        <Text style={styles.skillLevel}>Lv. {skill.unlockedAtLevel}</Text>
                      </View>
                      <Text style={styles.skillMeta}>{t(`bugdex.mastery.skillKind.${skill.kind}`)}</Text>
                      <Text style={styles.skillDescription}>{masterySkillDescription(skill.id)}</Text>
                    </View>
                  ))}
                </View>
              </View>

              <View style={styles.modalStatsGrid}>
                <View style={styles.modalStat}>
                  <Text style={styles.modalStatValue}>{inventoryItem?.count ?? 0}</Text>
                  <Text style={styles.modalStatLabel}>{t("bugdex.mastery.owned")}</Text>
                </View>
                <View style={styles.modalStat}>
                  <Text style={styles.modalStatValue}>{active ? t("bugdex.mastery.active") : t("bugdex.mastery.inactive")}</Text>
                  <Text style={styles.modalStatLabel}>{t("bugdex.activeSquad")}</Text>
                </View>
                <View style={styles.modalStat}>
                  <Text style={styles.modalStatValue}>{mastery.duelUses + mastery.soloUses}</Text>
                  <Text style={styles.modalStatLabel}>{t("bugdex.mastery.uses")}</Text>
                </View>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.modalSectionTitle}>{t("bugdex.mastery.sources")}</Text>
                <Text style={styles.modalMuted}>{sources.length ? [...new Set(sources.map((source) => t(`bugdex.source.${bugSourceGroup(source)}`)))].join(" + ") : t("bugdex.mastery.noSources")}</Text>
              </View>

              <Pressable style={styles.modalCloseButton} onPress={() => setSelectedBugId("")}>
                <Text style={styles.modalCloseText}>{t("common.close")}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }
}

/** Many technical sources, a few words the player knows. */
function bugSourceGroup(source: string): string {
  if (/mission/.test(source)) return "mission";
  if (/^solo/.test(source)) return "solo";
  if (/duel|season|arcade/.test(source)) return "duel";
  if (/login/.test(source)) return "daily";
  if (/rank/.test(source)) return "rank";
  if (/combine|upgrade/.test(source)) return "combine";
  if (/trade/.test(source)) return "trade";
  if (/scan/.test(source)) return "scan";
  if (/radar|movement/.test(source)) return "movement";
  if (/buddy/.test(source)) return "buddy";
  if (/splat|foreground|catch/.test(source)) return "catch";
  return "report";
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 120
  },
  header: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
    padding: 14
  },
  squadFeatureCard: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    overflow: "hidden"
  },
  squadFeatureCardActive: {
    borderColor: "#69c88d"
  },
  squadFeatureOverlay: {
    alignItems: "center",
    backgroundColor: "transparent",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    left: 0,
    padding: 12,
    position: "relative",
    right: 0,
    top: 0
  },
  squadFeatureCopy: {
    flex: 1
  },
  squadFeatureTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900"
  },
  squadFeatureMeta: {
    color: "#dff0d8",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 2
  },
  squadFeatureAction: {
    backgroundColor: "#ffc93a",
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  squadFeatureActionText: {
    color: "#3b2300",
    fontSize: 14,
    fontWeight: "900"
  },
  workshopFeatureCard: {
    alignItems: "center",
    backgroundColor: "rgba(59,77,41,0.94)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
    overflow: "hidden",
    padding: 10
  },
  workshopFeatureCardActive: {
    backgroundColor: "rgba(59,79,41,0.94)",
    borderColor: "#b88a1d"
  },
  workshopFeatureImage: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 18,
    height: 76,
    width: 92
  },
  workshopFeatureBody: {
    flex: 1,
    minWidth: 0
  },
  workshopFeatureTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900"
  },
  workshopFeatureMeta: {
    color: "#ecd8a2",
    fontSize: 11,
    fontWeight: "900",
    lineHeight: 15,
    marginTop: 3
  },
  workshopFeatureAction: {
    alignItems: "center",
    backgroundColor: "#ffc93a",
    borderRadius: 18,
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  workshopFeatureActionText: {
    color: "#3b2300",
    fontSize: 11,
    fontWeight: "900"
  },
  activeJarPreview: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderTopColor: "rgba(255,255,255,0.18)",
    borderTopWidth: 0,
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    minHeight: 92,
    padding: 12
  },
  activeJarMini: {
    alignItems: "center",
    flex: 1,
    minWidth: 0
  },
  activeJarMiniName: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "900",
    marginTop: 4,
    textAlign: "center",
    width: "100%"
  },
  preview: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    marginBottom: 12,
    minHeight: 92,
    padding: 12
  },
  previewTile: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 18,
    height: 68,
    justifyContent: "center",
    width: 68
  },
  headerText: {
    flex: 1
  },
  headerTitle: {
    color: "#ffffff"
  },
  headerMeta: {
    color: "#dff0d8",
    fontSize: 14,
    fontWeight: "900"
  },
  headerBugWrap: {
    alignItems: "center",
    height: 84,
    justifyContent: "center",
    width: 84
  },
  headerMythicFrame: {
    zIndex: 1
  },
  headerMythicBug: {
    zIndex: 2
  },
  headerEmptyIcon: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 18,
    height: 74,
    justifyContent: "center",
    width: 74
  },
  headerEmptyText: {
    color: "#dff0d8",
    fontSize: 38,
    fontWeight: "900"
  },
  progressTrack: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 18,
    height: 12,
    marginBottom: 12,
    overflow: "hidden"
  },
  progressFill: {
    backgroundColor: "#128255",
    height: "100%"
  },
  tierPanel: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    display: "none",
    marginBottom: 12,
    padding: 12
  },
  tierHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10
  },
  tierPanelTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900"
  },
  tierPanelMeta: {
    color: "#94fad1",
    fontSize: 12,
    fontWeight: "900"
  },
  tierGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  tierCard: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 18,
    borderWidth: 3,
    minHeight: 226,
    overflow: "visible",
    padding: 9,
    width: "48%"
  },
  tierCardCurrent: {
    backgroundColor: "rgba(59,81,41,0.94)",
    shadowColor: "#14332a",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 5
  },
  tierImageWrap: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 18,
    minHeight: 98,
    justifyContent: "center",
    marginBottom: 14,
    overflow: "visible"
  },
  tierGlow: {
    bottom: 0,
    left: 0,
    opacity: 0.18,
    position: "absolute",
    right: 0,
    top: 0
  },
  tierCornerBadge: {
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    left: -1,
    position: "absolute",
    top: -1,
    width: 50,
    zIndex: 2
  },
  tierCircuit: {
    height: 2,
    opacity: 0.4,
    position: "absolute",
    width: 30
  },
  tierCircuitTop: {
    right: 10,
    top: 12
  },
  tierCircuitBottom: {
    bottom: 12,
    left: 10
  },
  tierMedal: {
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 2,
    bottom: -12,
    height: 30,
    justifyContent: "center",
    position: "absolute",
    width: 42,
    zIndex: 2
  },
  tierStar: {
    fontSize: 17,
    fontWeight: "900",
    lineHeight: 20
  },
  tierTitle: {
    fontSize: 14,
    fontWeight: "900"
  },
  tierMeta: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "900",
    marginTop: 2
  },
  tierDescription: {
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "800",
    lineHeight: 14,
    marginTop: 5
  },
  tierReward: {
    fontSize: 10,
    fontWeight: "900",
    marginTop: 6
  },
  tierCurrentPill: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 18,
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "900",
    marginTop: 7,
    paddingHorizontal: 7,
    paddingVertical: 3
  },
  summaryRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12
  },
  summaryTile: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    padding: 10
  },
  summaryValue: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "900"
  },
  summaryLabel: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "900"
  },
  squadDropdown: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    padding: 12
  },
  squadDropdownActive: {
    backgroundColor: "#173126",
    borderColor: "#69c88d"
  },
  squadDropdownTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900"
  },
  squadDropdownTitleActive: {
    color: "#ffffff"
  },
  squadDropdownMeta: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2
  },
  squadDropdownMetaActive: {
    color: "#dff0d8"
  },
  squadPanel: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    padding: 12
  },
  squadJarBugs: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginBottom: 10
  },
  squadBugJarWrap: {
    alignItems: "center",
    flex: 1
  },
  squadBugJarLid: {
    backgroundColor: "#6d5441",
    borderColor: "#3e2e24",
    borderRadius: 18,
    borderWidth: 1,
    height: 13,
    marginBottom: -4,
    width: 58,
    zIndex: 2
  },
  squadJarShine: {
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 999,
    height: 76,
    left: 10,
    position: "absolute",
    top: 12,
    transform: [{ rotate: "10deg" }],
    width: 10
  },
  squadJarSlot: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 142,
    padding: 8,
    width: "100%"
  },
  squadJarBase: {
    backgroundColor: "rgba(41,67,56,0.22)",
    borderRadius: 999,
    bottom: 7,
    height: 8,
    left: 12,
    position: "absolute",
    right: 12
  },
  squadJarMythicFrame: {
    top: 5,
    zIndex: 1
  },
  squadJarMythicBug: {
    zIndex: 2
  },
  squadSlotName: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "900",
    marginTop: 4,
    textAlign: "center"
  },
  squadSlotBonus: {
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "900",
    marginTop: 2,
    textAlign: "center"
  },
  squadMasteryBadge: {
    alignSelf: "stretch",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    gap: 4,
    marginTop: 6,
    padding: 6
  },
  squadMasteryRow: {
    flexDirection: "row",
    gap: 4,
    justifyContent: "center",
    minWidth: 0
  },
  squadMasteryPill: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 999,
    color: "#ffffff",
    flexShrink: 0,
    fontSize: 9,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  squadMasteryRolePill: {
    backgroundColor: "rgba(255,255,255,0.12)",
    color: "#94fad1",
    flexShrink: 1,
    maxWidth: 58
  },
  squadMasteryMeta: {
    color: "#cfe6d6",
    fontSize: 9,
    fontWeight: "900",
    textAlign: "center"
  },
  squadMasteryTrack: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    height: 4,
    overflow: "hidden"
  },
  squadMasteryFill: {
    height: "100%"
  },
  squadRoleBadge: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "#9db6a8",
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 5,
    paddingHorizontal: 4,
    paddingVertical: 3
  },
  squadRoleLabel: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "900",
    textAlign: "center"
  },
  squadRoleValue: {
    color: "#a8e6c7",
    fontSize: 10,
    fontWeight: "900",
    marginTop: 1,
    textAlign: "center"
  },
  squadRoleDescription: {
    color: "#cfe6d6",
    fontSize: 9,
    fontWeight: "800",
    lineHeight: 11,
    marginTop: 3,
    textAlign: "center"
  },
  squadEmptyMark: {
    color: "#cfe6d6",
    fontSize: 28,
    fontWeight: "900",
    marginTop: 12
  },
  squadBonusList: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 18,
    gap: 7,
    marginBottom: 10,
    padding: 8
  },
  squadBonusItem: {
    gap: 2
  },
  squadBonusText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "800"
  },
  squadBonusDescription: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "700",
    lineHeight: 15
  },
  tradeDropdown: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    padding: 12
  },
  tradeDropdownActive: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)"
  },
  tradeDropdownTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900"
  },
  tradeDropdownTitleActive: {
    color: "#ffffff"
  },
  tradeDropdownMeta: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2
  },
  tradeDropdownMetaActive: {
    color: "#dff0d8"
  },
  tradePanel: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    padding: 12
  },
  tradeHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10
  },
  tradeTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900"
  },
  tradeMeta: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "900"
  },
  tradeSection: {
    marginBottom: 10
  },
  tradeLabel: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 6
  },
  tradeFilterBlock: {
    gap: 7,
    marginBottom: 8
  },
  tradeSearchInput: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  tradeRarityFilterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6
  },
  tradeRarityFilterButton: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    borderWidth: 2,
    justifyContent: "center",
    minHeight: 32,
    minWidth: 44,
    paddingHorizontal: 7,
    paddingVertical: 6
  },
  tradeRarityFilterButtonActive: {
    backgroundColor: "#ffc93a"
  },
  tradeRoleFilterButton: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 30,
    paddingHorizontal: 9,
    paddingVertical: 6
  },
  tradeRoleFilterText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "900"
  },
  rarityImageStarsRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 1,
    justifyContent: "center"
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7
  },
  tradeChip: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  tradeChipActive: {
    backgroundColor: "#ffc93a",
    borderColor: "rgba(255,208,80,0.6)"
  },
  tradeBugChip: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 112,
    paddingHorizontal: 8,
    paddingVertical: 8,
    width: 96
  },
  squadBugChip: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 118,
    paddingHorizontal: 8,
    paddingVertical: 8,
    width: 108
  },
  tradeJarWrap: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    position: "relative"
  },
  activeSquadLockedChip: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,208,80,0.6)",
    opacity: 1
  },
  activeSquadLockBadge: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 28,
    paddingHorizontal: 5,
    paddingVertical: 2,
    position: "absolute",
    right: -8,
    top: -4
  },
  activeSquadLockText: {
    color: "#ffffff",
    fontSize: 7,
    fontWeight: "900"
  },
  activeSquadLockedText: {
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 999,
    borderWidth: 1,
    color: "#fce291",
    fontSize: 8,
    fontWeight: "900",
    marginTop: 3,
    overflow: "hidden",
    paddingHorizontal: 6,
    paddingVertical: 2,
    textAlign: "center"
  },
  squadBugChipActive: {
    backgroundColor: "#173126",
    borderColor: "#69c88d"
  },
  squadBugChipDisabled: {
    opacity: 0.45
  },
  squadBugChipText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 4,
    textAlign: "center",
    width: "100%"
  },
  squadBugChipTextActive: {
    color: "#ffffff"
  },
  squadBugChipMeta: {
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "900",
    marginTop: 4,
    textAlign: "center"
  },
  squadChipMastery: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 5,
    paddingHorizontal: 6,
    paddingVertical: 4,
    width: "100%"
  },
  squadChipMasteryActive: {
    backgroundColor: "rgba(255,255,255,0.14)",
    borderColor: "#69c88d"
  },
  squadChipMasteryLevel: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "900",
    textAlign: "center"
  },
  squadChipTrack: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    height: 4,
    marginTop: 4,
    overflow: "hidden"
  },
  squadChipFill: {
    height: "100%"
  },
  squadBugChipAttack: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "900",
    textAlign: "center"
  },
  squadAttackBadge: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    marginTop: 5,
    paddingHorizontal: 5,
    paddingVertical: 3,
    width: "100%"
  },
  squadAttackBadgeActive: {
    backgroundColor: "rgba(255,255,255,0.14)",
    borderColor: "#69c88d"
  },
  squadAttackIcon: {
    height: 18,
    width: 18
  },
  tradeChipText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 4,
    textAlign: "center",
    width: "100%"
  },
  tradeChipTextActive: {
    color: "#ffffff"
  },
  tradeChipMeta: {
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "900",
    marginTop: 2
  },
  tradeCopyMeta: {
    color: "#cfe6d6",
    fontSize: 9,
    fontWeight: "900",
    marginTop: 2
  },
  bugBuffMeta: {
    color: "#cfe6d6",
    fontSize: 9,
    fontWeight: "900",
    lineHeight: 11,
    marginTop: 3,
    textAlign: "center",
    width: "100%"
  },
  tradeNeedPill: {
    backgroundColor: "rgba(59,81,41,0.94)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 999,
    borderWidth: 1,
    color: "#fce291",
    fontSize: 9,
    fontWeight: "900",
    marginTop: 4,
    overflow: "hidden",
    paddingHorizontal: 6,
    paddingVertical: 2,
    textAlign: "center"
  },
  tradeNeedPillActive: {
    backgroundColor: "#f5c542",
    color: "#ffffff"
  },
  tradeRarityPill: {
    borderRadius: 999,
    color: "#ffffff",
    fontSize: 8,
    fontWeight: "900",
    marginTop: 3,
    maxWidth: "100%",
    overflow: "hidden",
    paddingHorizontal: 6,
    paddingVertical: 2,
    textAlign: "center"
  },
  rarityStarsPill: {
    alignItems: "center",
    borderColor: "rgba(255,255,255,0.78)",
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 3,
    minHeight: 18,
    minWidth: 38,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  rarityStarsPillCompact: {
    minHeight: 16,
    minWidth: 30,
    paddingHorizontal: 5,
    paddingVertical: 1
  },
  rarityStarsText: {
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "900",
    lineHeight: 12,
    textAlign: "center"
  },
  rarityStarsTextCompact: {
    fontSize: 8,
    lineHeight: 10
  },
  tradeButton: {
    alignItems: "center",
    backgroundColor: "#128255",
    borderRadius: 18,
    marginBottom: 10,
    paddingVertical: 10
  },
  tradeButtonText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  tradeRequest: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 18,
    marginTop: 8,
    padding: 10
  },
  tradeRequestTitle: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900"
  },
  tradeRequestText: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2
  },
  tradeMasteryText: {
    color: "#94fad1",
    fontSize: 11,
    fontWeight: "900",
    marginTop: 1
  },
  tradeSummaryItem: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 5,
    paddingHorizontal: 7,
    paddingVertical: 5
  },
  tradeSummaryList: {
    gap: 2
  },
  tradeSwapBox: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 8,
    padding: 9
  },
  tradeSwapLabel: {
    color: "#94fad1",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0,
    marginTop: 4,
    textTransform: "uppercase"
  },
  tradeHistoryBlock: {
    marginTop: 12
  },
  tradeHistoryTitle: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900",
    marginBottom: 4
  },
  tradeHistoryItem: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 6,
    padding: 9
  },
  tradeHistoryHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4
  },
  tradeHistoryName: {
    color: "#ffffff",
    flex: 1,
    fontSize: 13,
    fontWeight: "900"
  },
  tradeStatusPill: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 7,
    paddingVertical: 3
  },
  tradeActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8
  },
  acceptButton: {
    alignItems: "center",
    backgroundColor: "#128255",
    borderRadius: 18,
    flex: 1,
    paddingVertical: 8
  },
  rejectButton: {
    alignItems: "center",
    backgroundColor: "#d9483a",
    borderRadius: 18,
    flex: 1,
    paddingVertical: 8
  },
  cancelButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#d9483a",
    borderRadius: 18,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  cancelButtonText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  },
  actionText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  },
  tradeEmpty: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800"
  },
  tradeHint: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 16,
    marginBottom: 10,
    padding: 9
  },
  tradeWarning: {
    backgroundColor: "rgba(59,77,41,0.94)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    color: "#f4a299",
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 10,
    padding: 9
  },
  characterGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9
  },
  characterCard: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 104,
    padding: 8,
    width: 92
  },
  characterName: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "900",
    marginTop: 6,
    textAlign: "center",
    width: "100%"
  },
  upgradePanel: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    padding: 12
  },
  upgradeRow: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
    padding: 10
  },
  upgradeRowUsed: {
    opacity: 0.72
  },
  upgradeTextBlock: {
    flex: 1
  },
  rarityUpgradeRoute: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  rarityUpgradeArrow: {
    color: "#cfe6d6",
    fontSize: 16,
    fontWeight: "900"
  },
  upgradeMeta: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "800",
    lineHeight: 15,
    marginTop: 3
  },
  sameUpgradeSection: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 12,
    padding: 10
  },
  sameUpgradeSectionHeader: {
    gap: 3,
    marginBottom: 2
  },
  sameUpgradeSectionTitle: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900"
  },
  sameUpgradeSectionMeta: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "800",
    lineHeight: 15
  },
  sameUpgradeEmpty: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "800",
    marginTop: 8
  },
  sameUpgradeList: {
    gap: 8,
    marginTop: 10
  },
  sameUpgradeTitle: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  },
  sameUpgradeButton: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 10
  },
  sameUpgradeTextBlock: {
    flex: 1
  },
  sameUpgradeBugName: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  sameUpgradeMeta: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "800",
    marginTop: 2
  },
  sameUpgradeCta: {
    fontSize: 12,
    fontWeight: "900"
  },
  upgradeChoiceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    marginTop: 8
  },
  upgradeChoice: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 104,
    paddingHorizontal: 7,
    paddingVertical: 7,
    width: 86
  },
  upgradeChoiceDisabled: {
    opacity: 0.42
  },
  upgradeChoiceText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "900",
    marginTop: 4,
    textAlign: "center",
    width: "100%"
  },
  upgradeChoiceCount: {
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "900",
    marginTop: 2
  },
  upgradeChoiceTextActive: {
    color: "#ffffff"
  },
  upgradeButton: {
    alignItems: "center",
    borderRadius: 18,
    minWidth: 78,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  upgradeButtonText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  },
  upgradeLocked: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "900"
  },
  dexToolbar: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    padding: 12
  },
  dexToolbarTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900"
  },
  dexToolbarMeta: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2
  },
  rarityFilterCard: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    padding: 12
  },
  rarityFilterTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900",
    marginBottom: 8
  },
  rarityFilterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  rarityFilterChip: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  rarityFilterStarChip: {
    minWidth: 48,
    paddingHorizontal: 9
  },
  rarityFilterChipActive: {
    backgroundColor: "#ffc93a",
    borderColor: "rgba(255,255,255,0.18)"
  },
  rarityFilterChipText: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "900"
  },
  rarityFilterChipTextActive: {
    color: "#ffffff"
  },
  setCard: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    padding: 12
  },
  setPickerButton: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between"
  },
  setPickerTextBlock: {
    flex: 1
  },
  setLabel: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "900"
  },
  setMeta: {
    color: "#94fad1",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 3
  },
  setChevron: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900"
  },
  setDescription: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
    marginTop: 8
  },
  setOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12
  },
  setOption: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  setOptionActive: {
    backgroundColor: "#128255",
    borderColor: "#128255"
  },
  setOptionText: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "900"
  },
  setOptionTextActive: {
    color: "#ffffff"
  },
  lockedToggle: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 46
  },
  lockedToggleActive: {
    backgroundColor: "#ffc93a",
    borderColor: "rgba(255,208,80,0.6)"
  },
  visibilityIcon: {
    alignItems: "center",
    height: 22,
    justifyContent: "center",
    width: 28
  },
  visibilityEye: {
    alignItems: "center",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 999,
    borderWidth: 2,
    height: 15,
    justifyContent: "center",
    transform: [{ scaleX: 1.35 }],
    width: 18
  },
  visibilityEyeActive: {
    borderColor: "rgba(255,255,255,0.18)"
  },
  visibilityPupil: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 999,
    height: 6,
    width: 6
  },
  visibilityPupilActive: {
    backgroundColor: "rgba(13,48,34,0.92)"
  },
  visibilitySlash: {
    backgroundColor: "#f5c542",
    borderRadius: 999,
    height: 3,
    position: "absolute",
    transform: [{ rotate: "-38deg" }],
    width: 30
  },
  lockedToggleText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  },
  lockedToggleTextActive: {
    color: "#ffffff"
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  card: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 218,
    padding: 10,
    width: "48%"
  },
  lockedCard: {
    backgroundColor: "rgba(255,255,255,0.12)"
  },
  everHadCard: {
    backgroundColor: "rgba(255,255,255,0.12)",
    opacity: 0.78
  },
  mythicCard: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 2,
    shadowColor: "#7c3aed",
    shadowOffset: { height: 4, width: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 9
  },
  cardTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8
  },
  numberPill: {
    backgroundColor: "#87958e",
    borderRadius: 18,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  numberText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "900"
  },
  rarity: {
    fontSize: 11,
    fontWeight: "900"
  },
  bugWrap: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
    minHeight: 112
  },
  mythicBugWrap: {
    minHeight: 112
  },
  cardMythicFrame: {
    zIndex: 1
  },
  cardMythicBug: {
    zIndex: 2
  },
  lockedBugWrap: {
    opacity: 0.86
  },
  everHadBugWrap: {
    opacity: 0.55
  },
  lockedMark: {
    color: "#cfe6d6",
    fontSize: 44,
    fontWeight: "900"
  },
  nameRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6
  },
  name: {
    color: "#ffffff",
    flex: 1,
    fontSize: 15,
    fontWeight: "900"
  },
  lockedName: {
    color: "#cfe6d6"
  },
  countPill: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 18,
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "900",
    paddingHorizontal: 6,
    paddingVertical: 3
  },
  title: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 2
  },
  note: {
    color: "#cfe6d6",
    fontSize: 11,
    lineHeight: 15,
    marginTop: 7
  },
  masteryCardBlock: {
    gap: 5,
    marginTop: 8
  },
  masteryMiniRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5
  },
  masteryMiniPill: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 999,
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 7,
    paddingVertical: 3
  },
  masteryRolePill: {
    backgroundColor: "rgba(255,255,255,0.12)",
    color: "#94fad1"
  },
  masteryCardMeta: {
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "900"
  },
  masteryCardTrack: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    height: 5,
    overflow: "hidden"
  },
  masteryCardFill: {
    height: "100%"
  },
  modalBackdrop: {
    backgroundColor: "rgba(20,51,42,0.58)",
    flex: 1,
    justifyContent: "flex-end"
  },
  masteryModal: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: "92%",
    padding: 18
  },
  modalHeaderRow: {
    flexDirection: "column",
    gap: 14,
    marginBottom: 16
  },
  modalBugArt: {
    overflow: "hidden",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 26,
    borderWidth: 2,
    height: 250,
    justifyContent: "center",
    width: "100%"
  },
  modalMythicFrame: {
    top: 12
  },
  modalStage: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
    overflow: "hidden"
  },
  modalTitleBlock: {
    alignItems: "center",
    flex: undefined,
    justifyContent: "center"
  },
  modalName: {
    textAlign: "center",
    color: "#ffffff",
    fontSize: 32,
    fontWeight: "900",
    lineHeight: 38
  },
  modalSubtitle: {
    color: "#cfe6d6",
    fontSize: 16,
    fontWeight: "900",
    marginTop: 4
  },
  modalChipRow: {
    justifyContent: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10
  },
  modalChip: {
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 999,
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  masteryProgressPanel: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    padding: 12
  },
  masteryProgressHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  masteryLevel: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900"
  },
  masteryXp: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "900"
  },
  masteryTrack: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    height: 10,
    marginTop: 10,
    overflow: "hidden"
  },
  masteryFill: {
    borderRadius: 999,
    height: "100%"
  },
  masteryNext: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 8
  },
  modalSection: {
    marginBottom: 12
  },
  modalSectionTitle: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900",
    marginBottom: 8
  },
  masteryExplainPanel: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    padding: 10
  },
  masteryExplainRole: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  masteryExplainText: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 17,
    marginTop: 3
  },
  masteryFocusGrid: {
    gap: 7,
    marginTop: 10
  },
  masteryFocusCard: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  masteryFocusCardNext: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    opacity: 0.78
  },
  masteryFocusLabel: {
    color: "#94fad1",
    fontSize: 10,
    fontWeight: "900",
    marginBottom: 4,
    textTransform: "uppercase"
  },
  masteryMaxPill: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 999,
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  skillGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7
  },
  skillPill: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 132,
    paddingHorizontal: 10,
    paddingVertical: 8,
    width: "48%"
  },
  skillPillLocked: {
    opacity: 0.64
  },
  skillTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    justifyContent: "space-between"
  },
  skillName: {
    color: "#ffffff",
    flex: 1,
    fontSize: 12,
    fontWeight: "900"
  },
  skillLevel: {
    backgroundColor: "#f5c542",
    borderRadius: 999,
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  skillMeta: {
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "800",
    marginTop: 2
  },
  skillDescription: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "700",
    lineHeight: 15,
    marginTop: 5
  },
  modalStatsGrid: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12
  },
  modalStat: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    padding: 10
  },
  modalStatValue: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900",
    textAlign: "center"
  },
  modalStatLabel: {
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "900",
    marginTop: 2,
    textAlign: "center"
  },
  modalMuted: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 16
  },
  modalCloseButton: {
    alignItems: "center",
    backgroundColor: "#ffc93a",
    borderRadius: 18,
    marginTop: 4,
    paddingVertical: 12
  },
  modalCloseText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900"
  },
  lockedText: {
    color: "#cfe6d6"
  },
  everHadText: {
    color: "#cfe6d6"
  },
  emptyDexCard: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    width: "100%"
  },
  emptyDexTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "900",
    marginTop: 8
  },
  emptyDexText: {
    color: "#cfe6d6",
    flex: 1,
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 16,
    textAlign: "center"
  },
  combineButton: {
    alignItems: "center",
    backgroundColor: "#ffc93a",
    borderRadius: 18,
    marginTop: 8,
    paddingVertical: 8
  },
  combineButtonDisabled: {
    backgroundColor: "#87958e"
  },
  combineText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  }
});
