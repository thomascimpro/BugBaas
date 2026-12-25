import React, { useEffect, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { Text } from "../components/AppText";
import { SkeletonList } from "../components/loading";
import { MotionPressable as Pressable, Chevron, Float3D } from "../components/motion";
import { BugArtImage } from "../components/BugArtImage";
import { CharacterAvatarImage } from "../components/CharacterAvatarImage";
import { LastCatchSummary, LeaderboardRow } from "../components/LeaderboardRow";
import { MedalIcon } from "../components/MedalIcon";
import { entryByBugId, latestBugDexItem } from "../services/bugDexService";
import { bugDexEntryName, useI18n } from "../services/i18n";
import { BugDexRarity } from "../services/pointsService";
import { defaultOrganizationId, organizationIdsForUser, organizationNamesForUser } from "../services/organizationService";
import { presenceLabel } from "../services/presenceService";
import { currentDuelSeasonId, duelSeasonEndLabel, duelSeasonRank, duelSeasonRewardForRank, effectiveDuelRating, getDuelSeasonSummary } from "../services/duelSeasonService";
import { visibleRankUsers } from "../services/leaderboardRank";
import { listLeaderboardUsers } from "../services/userService";
import { User } from "../types";
import { sharedStyles } from "./sharedStyles";

type Props = {
  currentUser: User;
  onBack: () => void;
  onSelectUser: (user: User) => void;
};

const podiumStyles = [
  { border: "#f5c542", background: "rgba(74,56,8,0.94)", shine: "#f4d76a", text: "#ffe48a", bugId: "doodshoofdvlinder" },
  { border: "#b9c1c8", background: "rgba(44,58,64,0.94)", shine: "#dfe5e8", text: "#eaf2f6", bugId: "boktor" },
  { border: "#b87842", background: "rgba(74,42,20,0.94)", shine: "#e2a56d", text: "#ffd0a3", bugId: "duizendpoot" }
];
type RankingMode = "score" | "duel";

const seasonRewardBadges = [
  { color: "#ffd88f", label: "#1 ★★★★" },
  { color: "#dea0ee", label: "#2 ★★★ ×2" },
  { color: "#dea0ee", label: "#3 ★★★" },
  { color: "#92cbfc", label: "#4 ★★" },
  { color: "#92cbfc", label: "#5 ★★" }
];

const seasonRewardVisuals = {
  Zeldzaam: { color: "#92cbfc", stars: "★★" },
  Episch: { color: "#dea0ee", stars: "★★★" },
  Legendarisch: { color: "#ffd88f", stars: "★★★★" }
};

const rarityVisuals: Record<BugDexRarity, { color: string; stars: string }> = {
  Gewoon: { color: "#a0eeaf", stars: "★" },
  Zeldzaam: { color: "#92cbfc", stars: "★★" },
  Episch: { color: "#dea0ee", stars: "★★★" },
  Legendarisch: { color: "#ffd88f", stars: "★★★★" },
  Mythisch: { color: "#ff8f8f", stars: "★★★★★" }
};

function duelRating(user: User): number {
  return effectiveDuelRating(user);
}

export function LeaderboardScreen({ currentUser, onBack: _onBack, onSelectUser }: Props) {
  const { t } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [lastCatches, setLastCatches] = useState<Record<string, LastCatchSummary>>({});
  const [loading, setLoading] = useState(true);
  const [lastSeasonWinner, setLastSeasonWinner] = useState("");
  const [organizationPickerOpen, setOrganizationPickerOpen] = useState(false);
  const [seasonOpen, setSeasonOpen] = useState(false);
  const [rankingMode, setRankingMode] = useState<RankingMode>("duel");
  const [selectedOrganizationId, setSelectedOrganizationId] = useState(defaultOrganizationId);
  const organizationIds = organizationIdsForUser(currentUser);
  const organizationNames = organizationNamesForUser(currentUser);
  const organizationOptions = [
    { id: defaultOrganizationId, name: t("leaderboard.globalRank") },
    ...organizationIds.map((id) => ({ id, name: organizationNames[id] ?? id }))
  ];
  const selectedOrganizationName = organizationOptions.find((item) => item.id === selectedOrganizationId)?.name ?? t("leaderboard.globalRank");
  const scopedUsers = visibleRankUsers(users, currentUser);
  const filteredUsers = selectedOrganizationId === defaultOrganizationId
    ? scopedUsers
    : scopedUsers.filter((item) => organizationIdsForUser(item).includes(selectedOrganizationId));
  const visibleUsers = [...filteredUsers].sort((a, b) => rankingMode === "duel" ? duelRating(b) - duelRating(a) : b.totalPoints - a.totalPoints);
  const ownDuelRank = duelSeasonRank(filteredUsers, currentUser.uid, currentDuelSeasonId());
  const ownSeasonReward = ownDuelRank ? duelSeasonRewardForRank(ownDuelRank) : null;
  const metricLabel = rankingMode === "duel" ? t("leader.duelRating") : t("leader.score");
  const metricValue = (user: User) => rankingMode === "duel" ? duelRating(user) : user.totalPoints;

  useEffect(() => {
    let active = true;
    async function load() {
      void getDuelSeasonSummary().then((previousSeason) => {
        if (active) setLastSeasonWinner(previousSeason?.top5[0]?.displayName ?? "");
      }).catch(() => undefined);
      const nextUsers = await listLeaderboardUsers({ complete: true, maxAgeMs: 60 * 1000 });
      if (!active) return;
      setUsers(nextUsers);
      setLoading(false);
      const catchPairs = await Promise.all(nextUsers.map(async (item) => [item.uid, await latestCatchForUser(item)] as const));
      if (!active) return;
      setLastCatches(Object.fromEntries(catchPairs.filter((item): item is readonly [string, LastCatchSummary] => Boolean(item[1]))));
    }
    void load().catch(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={sharedStyles.screen}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[sharedStyles.title, styles.headerTitle]}>{t("leaderboard.title")}</Text>
          <Text style={styles.headerSubtitle}>{t("leaderboard.subtitle")}</Text>
        </View>
        <View style={styles.headerBugWrap}>
          <BugArtImage bugId="atlaskever" size={76} />
        </View>
      </View>
      {organizationIds.length > 0 && (
        <View style={styles.filterCard}>
          <Pressable style={styles.filterHeader} onPress={() => setOrganizationPickerOpen((current) => !current)}>
            <View style={styles.filterTextBlock}>
              <Text style={styles.filterLabel}>{t("leaderboard.rankFilter")}</Text>
              <Text style={styles.filterValue} numberOfLines={1}>{selectedOrganizationName}</Text>
            </View>
            <Text style={styles.filterAction}>{organizationPickerOpen ? t("common.close") : t("common.open")}</Text>
          </Pressable>
          {organizationPickerOpen && (
            <View style={styles.filterOptions}>
              {organizationOptions.map((option) => {
                const active = option.id === selectedOrganizationId;
                return (
                  <Pressable
                    key={option.id}
                    style={[styles.filterOption, active && styles.filterOptionActive]}
                    onPress={() => {
                      setSelectedOrganizationId(option.id);
                      setOrganizationPickerOpen(false);
                    }}
                  >
                    <Text style={[styles.filterOptionText, active && styles.filterOptionTextActive]} numberOfLines={1}>{option.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}
      <View style={styles.seasonCard}>
        <Pressable style={styles.seasonHeaderRow} onPress={() => setSeasonOpen((current) => !current)}>
          <View style={styles.seasonHeaderText}>
            <Text style={styles.seasonTitle}>Duelseizoen van deze maand</Text>
            <Text style={styles.seasonMeta}>Eindigt: {duelSeasonEndLabel()} · jij {ownDuelRank ? `#${ownDuelRank}` : "-"}</Text>
          </View>
          <Chevron open={seasonOpen} />
        </Pressable>
        {seasonOpen && (
          <View style={styles.seasonDetails}>
            <Text style={styles.seasonRule}>Alleen ranked/random duels tellen mee. Na maandafsluiting reset iedereen naar 1000.</Text>
            <View style={styles.seasonRewardRow}>
              {seasonRewardBadges.map((reward) => (
                <View key={reward.label} style={[styles.seasonRewardChip, { borderColor: reward.color }]}>
                  <Text style={[styles.seasonRewardChipText, { color: reward.color }]}>{reward.label}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.seasonOwnReward}>
              Mogelijke reward: {ownSeasonReward ? `${seasonRewardVisuals[ownSeasonReward.rarity].stars}${ownSeasonReward.count > 1 ? ` ×${ownSeasonReward.count}` : ""}` : "geen top 5 reward"}
            </Text>
            {lastSeasonWinner ? <Text style={styles.seasonMeta}>Vorige winnaar: {lastSeasonWinner}</Text> : null}
          </View>
        )}
      </View>
      <View style={styles.rankModeRow}>
        {(["duel", "score"] as RankingMode[]).map((mode) => {
          const active = rankingMode === mode;
          return (
            <Pressable key={mode} style={[styles.rankModeButton, active && styles.rankModeButtonActive]} onPress={() => setRankingMode(mode)}>
              <Text style={[styles.rankModeText, active && styles.rankModeTextActive]}>{mode === "duel" ? t("leaderboard.duelRank") : t("leaderboard.scoreRank")}</Text>
            </Pressable>
          );
        })}
      </View>
      {loading ? <SkeletonList height={104} /> : (
        <FlatList
          data={visibleUsers.slice(3)}
          keyExtractor={(user) => user.uid}
          ListHeaderComponent={visibleUsers.length ? <Podium lastCatches={lastCatches} metricLabel={metricLabel} metricValue={metricValue} users={visibleUsers.slice(0, 3)} onSelectUser={onSelectUser} /> : null}
          ListEmptyComponent={visibleUsers.length ? null : <Text style={sharedStyles.subtitle}>{t("leaderboard.empty")}</Text>}
          renderItem={({ item, index }) => <LeaderboardRow metricLabel={metricLabel} metricValue={metricValue(item)} user={item} lastCatch={lastCatches[item.uid]} index={index + 3} onPress={() => onSelectUser(item)} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

async function latestCatchForUser(user: User): Promise<LastCatchSummary | null> {
  try {
    const latest = await latestBugDexItem(user);
    if (!latest) return null;
    const entry = entryByBugId(latest.bugId);
    return {
      bugId: latest.bugId,
      lastUnlockedAt: latest.lastUnlockedAt,
      rarity: entry?.rarity ?? "Gewoon"
    };
  } catch {
    return null;
  }
}

function Podium({ lastCatches, metricLabel, metricValue, users, onSelectUser }: { lastCatches: Record<string, LastCatchSummary>; metricLabel: string; metricValue: (user: User) => number; users: User[]; onSelectUser: (user: User) => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.podium}>
      {users.map((user, index) => {
        const medal = podiumStyles[index] ?? podiumStyles[0];
        const lastCatch = lastCatches[user.uid];
        const lastCatchEntry = lastCatch ? entryByBugId(lastCatch.bugId) : null;
        const rarityVisual = lastCatch ? rarityVisuals[lastCatch.rarity] : null;
        return (
          <Pressable key={user.uid} enterIndex={(2 - index) * 2} style={[styles.podiumCard, { backgroundColor: medal.background, borderColor: medal.border }, index === 0 && styles.podiumLeader]} onPress={() => onSelectUser(user)}>
            <View style={[styles.podiumShine, { backgroundColor: medal.shine }]} />
            <MedalIcon index={index} size={index === 0 ? 76 : 58} />
            <CharacterAvatarImage characterId={user.characterId} size={index === 0 ? 66 : 56} />
            <Float3D sway={false}><BugArtImage bugId={medal.bugId} size={index === 0 ? 42 : 34} /></Float3D>
            <Text style={[styles.podiumRank, { color: medal.text }]}>#{index + 1}</Text>
            <Text adjustsFontSizeToFit ellipsizeMode="tail" minimumFontScale={0.8} numberOfLines={1} style={[styles.podiumName, { color: medal.text }]}>{user.displayName}</Text>
            <Text adjustsFontSizeToFit minimumFontScale={0.78} numberOfLines={1} style={styles.podiumPoints}>{metricValue(user)} {metricLabel}</Text>
            <View style={styles.podiumFooter}>
              <Text ellipsizeMode="tail" numberOfLines={1} style={[styles.podiumPresence, { color: medal.text }]}>{presenceLabel(user, t)}</Text>
              {lastCatch && lastCatchEntry && rarityVisual ? (
                <View style={styles.podiumLastCatch}>
                  <View style={[styles.podiumLastCatchBug, { borderColor: rarityVisual.color }]}>
                    <BugArtImage bugId={lastCatch.bugId} size={22} />
                  </View>
                  <View style={styles.podiumLastCatchInfo}>
                    <Text ellipsizeMode="tail" numberOfLines={1} style={[styles.podiumLastCatchText, { color: medal.text }]}>{bugDexEntryName(lastCatchEntry, t)}</Text>
                    <Text numberOfLines={1} style={[styles.podiumRarityStars, { color: rarityVisual.color }]}>{rarityVisual.stars}</Text>
                  </View>
                </View>
              ) : (
                <Text ellipsizeMode="tail" numberOfLines={1} style={[styles.podiumLastCatchText, { color: medal.text }]}>{t("leader.noLastCatch")}</Text>
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 2,
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
    padding: 14
  },
  headerText: {
    flex: 1
  },
  headerTitle: {
    color: "#ffffff"
  },
  headerSubtitle: {
    color: "#dff0d8",
    fontSize: 13,
    fontWeight: "800"
  },
  headerBugWrap: {
    alignItems: "center",
    backgroundColor: "rgba(215,189,87,0.16)",
    borderColor: "rgba(215,189,87,0.45)",
    borderRadius: 18,
    borderWidth: 1,
    height: 86,
    justifyContent: "center",
    width: 86
  },
  filterCard: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    padding: 10
  },
  filterHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10
  },
  filterTextBlock: {
    flex: 1,
    minWidth: 0
  },
  filterLabel: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase"
  },
  filterValue: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
    marginTop: 2
  },
  filterAction: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    color: "#94fad1",
    flexShrink: 0,
    fontSize: 12,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  filterOptions: {
    gap: 8,
    marginTop: 10
  },
  filterOption: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9
  },
  filterOptionActive: {
    backgroundColor: "#128255",
    borderColor: "#128255"
  },
  filterOptionText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900"
  },
  filterOptionTextActive: {
    color: "#ffffff"
  },
  podium: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14
  },
  podiumCard: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 3,
    flex: 1,
    minHeight: 186,
    overflow: "hidden",
    padding: 10,
    shadowColor: "#14332a",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8
  },
  podiumLeader: {
    minHeight: 198
  },
  podiumShine: {
    height: 40,
    opacity: 0.52,
    position: "absolute",
    right: -20,
    top: -20,
    transform: [{ rotate: "45deg" }],
    width: 40
  },
  podiumRank: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
    marginTop: 4
  },
  podiumName: {
    color: "#ffffff",
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "900",
    lineHeight: 20,
    marginTop: 2,
    maxWidth: "100%",
    minWidth: 0,
    textAlign: "center"
  },
  podiumLeaderName: {
    fontSize: 16,
    lineHeight: 20
  },
  podiumPoints: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "900",
    marginTop: 3,
    maxWidth: "100%",
    textAlign: "center"
  },
  podiumFooter: {
    alignItems: "center",
    gap: 3,
    marginTop: 7,
    maxWidth: "100%"
  },
  podiumPresence: {
    fontSize: 9,
    fontWeight: "900",
    opacity: 0.86
  },
  podiumLastCatch: {
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
    maxWidth: "100%"
  },
  podiumLastCatchBug: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 12,
    borderWidth: 2,
    height: 28,
    justifyContent: "center",
    width: 28
  },
  podiumLastCatchInfo: {
    flexShrink: 1,
    minWidth: 0
  },
  podiumLastCatchText: {
    flexShrink: 1,
    fontSize: 9,
    fontWeight: "900",
    maxWidth: "100%",
    opacity: 0.88
  },
  podiumRarityStars: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: -1,
    lineHeight: 10
  },
  listContent: {
    paddingBottom: 120
  },
  seasonCard: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    gap: 7,
    marginBottom: 10,
    padding: 10
  },
  seasonHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10
  },
  seasonDetails: {
    gap: 7,
    paddingTop: 8
  },
  seasonDropdownIcon: {
    color: "#ffd95e",
    fontSize: 15,
    fontWeight: "900"
  },
  seasonHeaderText: {
    flex: 1,
    minWidth: 0
  },
  seasonMeta: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "800",
    lineHeight: 14
  },
  seasonOwnRankLabel: {
    color: "#cfe6d6",
    fontSize: 9,
    fontWeight: "900"
  },
  seasonOwnRankPill: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    minWidth: 54,
    paddingHorizontal: 8,
    paddingVertical: 5
  },
  seasonOwnRankValue: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900"
  },
  seasonOwnReward: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "900"
  },
  seasonRewardChip: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 3
  },
  seasonRewardChipText: {
    fontSize: 10,
    fontWeight: "900"
  },
  seasonRewardRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5
  },
  seasonRule: {
    color: "#cfe6d6",
    fontSize: 11,
    fontWeight: "800",
    lineHeight: 14
  },
  seasonTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900"
  },
  rankModeButton: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    paddingVertical: 9
  },
  rankModeButtonActive: {
    backgroundColor: "#ffc93a",
    borderColor: "rgba(255,208,80,0.6)"
  },
  rankModeRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12
  },
  rankModeText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  rankModeTextActive: {
    color: "#ffffff"
  }
});
