import React, { useEffect, useRef } from "react";
import { Animated, Image, ImageSourcePropType, Modal, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { StagePicture } from "./GardenWorld";
import { BusyText } from "./loading";
import { MotionPressable as Pressable, Float3D, LeafBurst, Pop } from "./motion";
import { BugDexDropResult } from "../services/bugDexService";
import { useFeelPreferences, vibrate } from "../services/feelPreferences";
import { bugDexEntryFact, bugDexEntryName, useI18n } from "../services/i18n";
import { BugDexRarity } from "../services/pointsService";
import { playBugSound } from "../services/soundService";
import { BugArtImage } from "./BugArtImage";
import { MythicRarityFrame } from "./MythicRarityFrame";

type Props = {
  busy?: boolean;
  drop: BugDexDropResult | null;
  onClose: () => void;
};

const rarityColors: Record<BugDexRarity, string> = {
  Gewoon: "#2f9e44",
  Zeldzaam: "#228be6",
  Episch: "#9c36b5",
  Legendarisch: "#f59f00",
  Mythisch: "#ef4444"
};

const rarityStarColors: Record<BugDexRarity, string> = {
  Gewoon: "#2f9e44",
  Zeldzaam: "#228be6",
  Episch: "#9c36b5",
  Legendarisch: "#f59f00",
  Mythisch: "#ef4444"
};

const rarityStars: Record<BugDexRarity, number> = {
  Gewoon: 1,
  Zeldzaam: 2,
  Episch: 3,
  Legendarisch: 4,
  Mythisch: 5
};

const premiumRarityStyles: Record<"Episch" | "Legendarisch" | "Mythisch", {
  accent: string;
  auraSource: ImageSourcePropType;
  background: string;
  border: string;
  glow: string;
  label: string;
  text: string;
}> = {
  Episch: {
    accent: "#47b7d0",
    auraSource: require("../../assets/generated/bugdex_popup_aura_epic.png"),
    background: "#0c3340",
    border: "#1d839b",
    glow: "#78e7ff",
    label: "EPISCHE VONDST",
    text: "#c4f3ff"
  },
  Legendarisch: {
    accent: "#f5b84b",
    auraSource: require("../../assets/generated/bugdex_popup_aura_legendary.png"),
    background: "#43230e",
    border: "#d84b35",
    glow: "#ffd66b",
    label: "LEGENDARISCH",
    text: "#ffe1a3"
  },
  Mythisch: {
    accent: "#b78cff",
    auraSource: require("../../assets/generated/bugdex_popup_aura_legendary.png"),
    background: "#2b1650",
    border: "#7c3aed",
    glow: "#d8b4fe",
    label: "MYTHISCH",
    text: "#e8d5ff"
  }
};

const leavesByRarity = { Gewoon: 8, Zeldzaam: 12, Episch: 18, Legendarisch: 26, Mythisch: 34 };
const accidentalTapMs = 250;

export function BugDexUnlockModal({ busy = false, drop, onClose }: Props) {
  const { t } = useI18n();
  const { reducedMotion } = useFeelPreferences();
  // The next reward replaces this one without closing: count along, so each gets its own show and only the first the long one.
  const reveal = useRef({ drop: null as BugDexDropResult | null, id: 0, position: 0, shownAt: 0 }).current;
  if (reveal.drop !== drop) {
    reveal.position = reveal.drop && drop ? reveal.position + 1 : 0;
    reveal.id += 1;
    reveal.shownAt = Date.now();
  }
  reveal.drop = drop;
  const revealId = reveal.id;
  const quick = reveal.position > 0;
  const scale = useRef(new Animated.Value(0.82)).current;
  const glow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!drop) return;
    playBugSound(drop.rewardType === "bug" && (drop.entry.rarity === "Episch" || drop.entry.rarity === "Legendarisch" || drop.entry.rarity === "Mythisch") ? "bug_rare_unlock" : "bug_unlock");
    vibrate(drop.rewardType === "bug" && drop.isNew && premiumRarityStyles[drop.entry.rarity as keyof typeof premiumRarityStyles] ? "party" : "success");
    scale.setValue(reducedMotion ? 1 : 0.82);
    glow.setValue(0);
    if (reducedMotion) return;
    Animated.parallel([
      Animated.spring(scale, {
        friction: quick ? 12 : 9,
        tension: quick ? 180 : 95,
        toValue: 1,
        useNativeDriver: true
      }),
      Animated.loop(
        Animated.sequence([
          Animated.timing(glow, { duration: 760, toValue: 1, useNativeDriver: true }),
          Animated.timing(glow, { duration: 760, toValue: 0, useNativeDriver: true })
        ]),
        { iterations: 2 }
      )
    ]).start();
  }, [glow, reducedMotion, revealId, scale]);

  // A tap that was meant to catch the bug must not wave its reward away.
  function closeDeliberately() {
    if (Date.now() - reveal.shownAt >= accidentalTapMs) onClose();
  }

  if (!drop) return null;
  const isPointsReward = drop.rewardType === "points";
  const isDailyReward = drop.source === "daily_login";
  const rarityColor = isPointsReward ? "#f5c542" : rarityColors[drop.entry.rarity];
  const premiumStyle = !isPointsReward && (drop.entry.rarity === "Episch" || drop.entry.rarity === "Legendarisch" || drop.entry.rarity === "Mythisch")
    ? premiumRarityStyles[drop.entry.rarity]
    : null;
  const isMythicBugReward = !isPointsReward && drop.entry.rarity === "Mythisch";
  const premiumLabel = premiumStyle && !isPointsReward
    ? drop.entry.rarity === "Episch"
      ? t("bugdex.epicFind")
      : drop.entry.rarity === "Legendarisch"
        ? t("bugdex.legendary")
        : t("bugdex.mythic")
    : "";
  const starColor = isPointsReward ? "#f5c542" : rarityStarColors[drop.entry.rarity];
  const starCount = isPointsReward ? 0 : rarityStars[drop.entry.rarity];
  const bugFact = isPointsReward ? t("bugdex.dailyLogin") : bugDexEntryFact(drop.entry, t);
  const title = isDailyReward ? t("bugdex.daily") : drop.source === "combine" ? t("bugdex.combineDone") : drop.isNew ? t("bugdex.unlocked") : t("bugdex.duplicate");
  const subtitle = isPointsReward
    ? `+${drop.points} ${t("profile.points").toLowerCase()}`
    : drop.source === "combine" && drop.isNew
      ? t("bugdex.newMade")
      : drop.isNew
        ? t("bugdex.newInDex")
        : t("bugdex.extraCopy");
  const streakText = isDailyReward && drop.streakDay
    ? t("bugdex.streak", { day: drop.streakDay, days: drop.daysUntilBetterReward ?? 0 })
    : "";
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [1, premiumStyle ? 1.24 : 1.12] });
  const ringScale = glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, premiumStyle ? 1.38 : 1.16] });
  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [premiumStyle ? 0.42 : 0.35, premiumStyle ? 0.9 : 0.75] });
  const ringOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.28, premiumStyle ? 0.72 : 0.35] });

  return (
    <Modal transparent animationType="fade" visible={Boolean(drop)} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Animated.View style={[
          styles.card,
          premiumStyle && styles.premiumCard,
          premiumStyle && { backgroundColor: premiumStyle.background, borderColor: premiumStyle.border },
          !premiumStyle && { borderColor: rarityColor },
          { transform: [{ perspective: 900 }, { rotateY: scale.interpolate({ inputRange: [0.82, 1], outputRange: ["-40deg", "0deg"] }) }, { scale }] }
        ]}>
          {premiumStyle && <View style={[styles.premiumTopBar, { backgroundColor: premiumStyle.accent }]} />}
          {premiumStyle && (
            <View style={[styles.rarityBadge, { backgroundColor: premiumStyle.border }]}>
              <Text style={styles.rarityBadgeText}>{premiumLabel}</Text>
            </View>
          )}
          <Text style={[styles.kicker, premiumStyle && { color: premiumStyle.text }]}>{title}</Text>
          <Text style={[styles.subtitle, premiumStyle && { color: premiumStyle.text }]}>{subtitle}</Text>
          <View style={styles.artStage}>
            <View style={styles.stagePicture}><StagePicture night /></View>
            {!isPointsReward && drop.isNew && !quick && <LeafBurst key={revealId} colors={[rarityColor, starColor, premiumStyle?.accent ?? "#7cc46a"]} count={leavesByRarity[drop.entry.rarity]} />}
            {premiumStyle && (
              <>
                <Image accessibilityIgnoresInvertColors source={premiumStyle.auraSource} style={styles.premiumAuraImage} />
                <Animated.View style={[styles.burstRing, { borderColor: premiumStyle.border, opacity: ringOpacity, transform: [{ scale: ringScale }] }]} />
                <Animated.View style={[styles.burstRingAlt, { borderColor: premiumStyle.accent, opacity: ringOpacity, transform: [{ scale: glowScale }] }]} />
              </>
            )}
            <Animated.View style={[styles.glow, { backgroundColor: premiumStyle?.glow ?? rarityColor, opacity: glowOpacity, transform: [{ scale: glowScale }] }]} />
            {isMythicBugReward && <MythicRarityFrame size={194} style={styles.mythicUnlockFrame} />}
            {isPointsReward ? <Text style={styles.pointsReward}>+{drop.points}</Text> : quick ? <BugArtImage bugId={drop.entry.id} size={138} style={isMythicBugReward && styles.mythicBugArt} /> : <Float3D key={revealId}><BugArtImage bugId={drop.entry.id} size={138} style={isMythicBugReward && styles.mythicBugArt} /></Float3D>}
          </View>
          <Text style={[styles.name, premiumStyle && { color: premiumStyle.text }]}>{isPointsReward ? t("bugdex.pointsFound") : bugDexEntryName(drop.entry, t)}</Text>
          {!isPointsReward && (
            <View style={styles.rarityStarsRow}>
              {Array.from({ length: starCount }).map((_, index) => (
                <Pop key={`${revealId}-${index}`} delay={quick ? 0 : 260 + index * 110}>
                  <Text style={[styles.rarityStar, { color: starColor }]}>★</Text>
                </Pop>
              ))}
            </View>
          )}
          <Text style={[styles.meta, premiumStyle && { color: premiumStyle.text }]}>{bugFact}</Text>
          {!!streakText && <Text style={styles.streak}>{streakText}</Text>}
          <Pressable disabled={busy} style={[styles.button, busy && styles.buttonDisabled, premiumStyle && { backgroundColor: premiumStyle.border }]} onPress={closeDeliberately}>
            <BusyText busy={Boolean(busy)} style={styles.buttonText}>{t("bugdex.nice")}</BusyText>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  stagePicture: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 26,
    overflow: "hidden"
  },
  backdrop: {
    alignItems: "center",
    backgroundColor: "rgba(20,51,42,0.58)",
    flex: 1,
    justifyContent: "center",
    padding: 24
  },
  card: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 2,
    padding: 22,
    width: "100%"
  },
  premiumCard: {
    borderWidth: 4,
    elevation: 10,
    paddingTop: 24,
    shadowColor: "#14332a",
    shadowOffset: { height: 10, width: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 18
  },
  premiumTopBar: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    height: 8,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  kicker: {
    color: "#94fad1",
    fontSize: 16,
    fontWeight: "900",
    marginBottom: 4,
    textTransform: "uppercase"
  },
  rarityBadge: {
    borderRadius: 999,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 7
  },
  rarityBadgeText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  subtitle: {
    color: "#cfe6d6",
    fontSize: 13,
    fontWeight: "900",
    marginBottom: 10
  },
  artStage: {
    alignItems: "center",
    height: 214,
    justifyContent: "center",
    width: "100%"
  },
  glow: {
    backgroundColor: "#f5c542",
    borderRadius: 78,
    height: 156,
    position: "absolute",
    width: 156
  },
  premiumAuraImage: {
    height: 192,
    position: "absolute",
    width: 192
  },
  burstRing: {
    borderRadius: 88,
    borderWidth: 4,
    height: 176,
    position: "absolute",
    width: 176
  },
  burstRingAlt: {
    borderRadius: 72,
    borderWidth: 3,
    height: 144,
    position: "absolute",
    width: 144
  },
  mythicUnlockFrame: {
    zIndex: 3
  },
  mythicBugArt: {
    zIndex: 4
  },
  name: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "900",
    marginTop: 8,
    textAlign: "center"
  },
  rarityStarsRow: {
    flexDirection: "row",
    gap: 3,
    marginTop: 4
  },
  rarityStar: {
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 22,
    textShadowColor: "rgba(20,51,42,0.18)",
    textShadowOffset: { height: 1, width: 0 },
    textShadowRadius: 2
  },
  meta: {
    color: "#cfe6d6",
    fontSize: 15,
    fontWeight: "900",
    marginTop: 4
  },
  pointsReward: {
    color: "#ffffff",
    fontSize: 54,
    fontWeight: "900"
  },
  streak: {
    color: "#94fad1",
    fontSize: 13,
    fontWeight: "900",
    marginTop: 8,
    textAlign: "center"
  },
  button: {
    alignItems: "center",
    backgroundColor: "#128255",
    borderRadius: 18,
    marginTop: 18,
    paddingHorizontal: 28,
    paddingVertical: 14
  },
  buttonDisabled: {
    opacity: 0.64
  },
  buttonText: {
    color: "#ffffff",
    fontWeight: "900"
  }
});
