import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { MotionPressable as Pressable } from "./motion";
import { entryByBugId } from "../services/bugDexService";
import { BugDexRarity, bugDexEntries } from "../services/pointsService";
import { bugDexEntryName, useI18n } from "../services/i18n";
import { presenceLabel } from "../services/presenceService";
import { User } from "../types";
import { BugArtImage } from "./BugArtImage";
import { CharacterAvatarImage } from "./CharacterAvatarImage";
import { MedalIcon } from "./MedalIcon";

const topThreeStyles = [
  { border: "#f5c542", background: "rgba(74,56,8,0.94)", shine: "#f4d76a", pill: "#6f560c", pillText: "#fff7d6", bugId: "doodshoofdvlinder" },
  { border: "#b9c1c8", background: "rgba(44,58,64,0.94)", shine: "#dfe5e8", pill: "#5d6870", pillText: "#ffffff", bugId: "boktor" },
  { border: "#b87842", background: "rgba(74,42,20,0.94)", shine: "#e2a56d", pill: "#7b431f", pillText: "#ffffff", bugId: "duizendpoot" }
];

export type LastCatchSummary = {
  bugId: string;
  lastUnlockedAt: string;
  rarity: BugDexRarity;
};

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

export function LeaderboardRow({ index, lastCatch, metricLabel, metricValue, user, onPress }: { index: number; lastCatch?: LastCatchSummary; metricLabel?: string; metricValue?: number; user: User; onPress: () => void }) {
  const { t } = useI18n();
  const isLeader = index === 0;
  const medal = topThreeStyles[index];
  const status = presenceLabel(user, t);
  const lastCatchEntry = lastCatch ? entryByBugId(lastCatch.bugId) : null;
  const lastCatchColor = lastCatch ? rarityColors[lastCatch.rarity] : "rgba(255,255,255,0.18)";

  return (
    <Pressable enterIndex={index} style={[styles.row, medal ? { backgroundColor: medal.background, borderColor: medal.border } : styles.standardRow, medal && styles.topThreeRow, isLeader && styles.leader]} onPress={onPress}>
      {medal ? <View style={[styles.shine, { backgroundColor: medal.shine }]} /> : null}
      <View style={styles.rankSlot}>
        <MedalIcon index={index} size={index < 3 ? 52 : 38} />
      </View>
      <View style={styles.topThreeCharacter}>
        <CharacterAvatarImage characterId={user.characterId} size={isLeader ? 64 : 54} />
        {medal ? <BugArtImage bugId={medal.bugId} size={isLeader ? 30 : 26} /> : null}
      </View>
      <View style={styles.body}>
        <View style={styles.nameRow}>
          <Text adjustsFontSizeToFit ellipsizeMode="tail" minimumFontScale={0.82} numberOfLines={1} style={styles.name}>{user.displayName}</Text>
          <Text ellipsizeMode="tail" numberOfLines={1} style={[styles.status, medal && { backgroundColor: medal.pill, color: medal.pillText }]}>{status}</Text>
        </View>
        <Text style={styles.subMeta}>{t("leader.bugDex", { caught: Math.min(user.bugDexCount ?? 0, bugDexEntries.length), total: bugDexEntries.length })}</Text>
        <View style={styles.lastCatchRow}>
          {lastCatch && lastCatchEntry ? (
            <>
              <View style={[styles.lastCatchBug, { borderColor: lastCatchColor }]}>
                <BugArtImage bugId={lastCatch.bugId} size={30} />
              </View>
              <View style={styles.lastCatchTextBlock}>
                <Text style={styles.lastCatchTitle} numberOfLines={1}>{bugDexEntryName(lastCatchEntry, t)}</Text>
                <Text style={[styles.lastCatchMeta, { color: lastCatchColor }]} numberOfLines={2}>{rarityStars[lastCatch.rarity]} - {formatLastCaughtAt(lastCatch.lastUnlockedAt, t)}</Text>
              </View>
            </>
          ) : (
            <Text style={styles.noCatchText}>{t("leader.noLastCatch")}</Text>
          )}
        </View>
      </View>
      <View style={[styles.scorePill, medal && { backgroundColor: medal.pill }]}>
        <Text adjustsFontSizeToFit minimumFontScale={0.76} numberOfLines={1} style={[styles.points, medal && { color: medal.pillText }]}>{metricValue ?? user.totalPoints}</Text>
        <Text ellipsizeMode="tail" numberOfLines={1} style={[styles.pointsLabel, medal && { color: medal.pillText }]}>{metricLabel ?? t("leader.score")}</Text>
      </View>
    </Pressable>
  );
}

function formatLastCaughtAt(value: string, t: (key: string, params?: Record<string, string | number>) => string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return t("leader.timeUnknown");
  const diffMs = Date.now() - timestamp;
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diffMs < minute) return t("leader.timeNow");
  if (diffMs < hour) return t("leader.timeMinutes", { count: Math.max(1, Math.floor(diffMs / minute)) });
  if (diffMs < day) return t("leader.timeHours", { count: Math.max(1, Math.floor(diffMs / hour)) });
  if (diffMs < 2 * day) return t("leader.timeYesterday");
  return new Date(timestamp).toLocaleDateString("nl-NL", { day: "2-digit", month: "2-digit" });
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 2,
    flexDirection: "row",
    gap: 10,
    minHeight: 128,
    marginBottom: 10,
    overflow: "hidden",
    padding: 12,
    shadowColor: "#14332a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6
  },
  standardRow: {
    borderColor: "transparent",
    borderWidth: 0
  },
  leader: {
    borderWidth: 3
  },
  topThreeRow: {
    shadowOpacity: 0.14,
    shadowRadius: 9
  },
  shine: {
    height: 44,
    opacity: 0.55,
    position: "absolute",
    right: -22,
    top: -22,
    transform: [{ rotate: "45deg" }],
    width: 44
  },
  rankSlot: {
    alignItems: "center",
    justifyContent: "center",
    width: 54
  },
  topThreeCharacter: {
    alignItems: "center",
    gap: 2,
    justifyContent: "center",
    width: 66
  },
  body: {
    flex: 1,
    minWidth: 0
  },
  nameRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    minWidth: 0
  },
  name: {
    color: "#ffffff",
    flex: 1,
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "900",
    lineHeight: 20,
    minWidth: 0
  },
  topThreeName: {
    fontSize: 16,
    lineHeight: 20
  },
  status: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 18,
    color: "#94fad1",
    flexShrink: 1,
    fontSize: 9,
    fontWeight: "900",
    maxWidth: 82,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  leaderStatus: {
    backgroundColor: "rgba(13,48,34,0.92)",
    color: "#ffd95e"
  },
  subMeta: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "800",
    marginTop: 1
  },
  lastCatchRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 7,
    marginTop: 6,
    minHeight: 42
  },
  lastCatchBug: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 18,
    borderWidth: 2,
    height: 38,
    justifyContent: "center",
    width: 38
  },
  lastCatchTextBlock: {
    flex: 1,
    justifyContent: "center",
    minWidth: 0
  },
  lastCatchTitle: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "900",
    lineHeight: 14
  },
  lastCatchMeta: {
    fontSize: 10,
    fontWeight: "900",
    lineHeight: 13,
    marginTop: 1
  },
  noCatchText: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 18,
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "900",
    paddingHorizontal: 7,
    paddingVertical: 4
  },
  scorePill: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 18,
    flexShrink: 0,
    width: 66,
    paddingHorizontal: 8,
    paddingVertical: 7
  },
  points: {
    color: "#9ef0d3",
    fontSize: 18,
    fontWeight: "900"
  },
  pointsLabel: {
    color: "#cfe6d6",
    fontSize: 10,
    fontWeight: "800",
    maxWidth: "100%"
  }
});
