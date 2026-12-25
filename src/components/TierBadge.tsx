import React, { useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { feelPreferences, vibrate } from "../services/feelPreferences";
import { useI18n } from "../services/i18n";
import { getTierForPoints, pointsUntilNextTier, userTiers } from "../services/pointsService";
import { playBugSound } from "../services/soundService";
import { BugArtImage } from "./BugArtImage";
import { CountUp, Float3D, ProgressFill } from "./motion";

type Props = {
  points: number;
  compact?: boolean;
  rank?: number;
};

export function TierBadge({ points, compact = false, rank }: Props) {
  const { t, tr } = useI18n();
  const tier = rank === 0 ? getTierForPoints(Number.MAX_SAFE_INTEGER) : getTierForPoints(points);
  const next = pointsUntilNextTier(points);
  const nextTier = userTiers.find((item) => item.minPoints > points);
  const progress = nextTier
    ? Math.min(100, Math.max(4, Math.round(((points - tier.minPoints) / Math.max(1, nextTier.minPoints - tier.minPoints)) * 100)))
    : 100;

  return (
    <View style={[styles.card, compact && styles.compact, { backgroundColor: "rgba(9,38,27,0.9)", borderColor: tier.frameColor }]}>
      <View style={[styles.frameGlow, { backgroundColor: tier.frameAccent }]} />
      <View style={[styles.innerFrame, { borderColor: tier.frameAccent }]}>
        <View style={[styles.circuitLine, styles.circuitTop, { backgroundColor: tier.frameColor }]} />
        <View style={[styles.circuitLine, styles.circuitBottom, { backgroundColor: tier.frameColor }]} />
        <View style={[styles.medal, { backgroundColor: tier.frameAccent, borderColor: tier.frameColor }]}>
          <Text style={[styles.star, { color: tier.frameColor }]}>★</Text>
        </View>
        <JumpingBug><BugArtImage bugId={tier.bugArtId} fallbackLevel={tier.evolutionLevel} fallbackVariant={tier.insect} size={compact ? Math.max(42, tier.bugSize * 0.68) : Math.max(64, tier.bugSize * 0.86)} /></JumpingBug>
      </View>
      <View style={styles.body}>
        <Text style={[styles.name, { color: tier.frameAccent }]}>{rank === 0 ? t("tier.super") : tr(tier.title)}</Text>
        <Text style={styles.meta}>{compact ? points : <CountUp id="tier-points" value={points} />} {t("common.pointsShort")}</Text>
        {!compact && (
          <>
            <View style={styles.progressTrack}>
              <ProgressFill percent={progress} style={[styles.progressFill, { backgroundColor: tier.frameColor }]} />
            </View>
            <Text style={styles.next}>{next ? t("tier.next", { points: next }) : t("tier.max")}</Text>
          </>
        )}
      </View>
    </View>
  );
}

/** Tap it and it jumps. No points, just fun. */
function JumpingBug({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const jump = useRef(new Animated.Value(0)).current;

  function hop() {
    playBugSound("bug_catch");
    vibrate("success");
    if (feelPreferences().reducedMotion) return;
    jump.setValue(0);
    Animated.timing(jump, { duration: 640, toValue: 1, useNativeDriver: true }).start();
  }

  return (
    <Pressable accessibilityLabel={t("a11y.tierBug")} accessibilityRole="button" hitSlop={10} onPress={hop}>
      <Animated.View
        style={{
          transform: [
            { perspective: 500 },
            { translateY: jump.interpolate({ inputRange: [0, 0.35, 0.75, 0.88, 1], outputRange: [0, -20, 0, -5, 0] }) },
            { rotateY: jump.interpolate({ inputRange: [0, 0.75, 1], outputRange: ["0deg", "360deg", "360deg"] }) }
          ]
        }}
      >
        <Float3D>{children}</Float3D>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 18,
    borderWidth: 3,
    flexDirection: "row",
    gap: 12,
    overflow: "hidden",
    padding: 12,
    shadowColor: "#14332a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6
  },
  compact: {
    borderWidth: 2,
    padding: 8
  },
  frameGlow: {
    bottom: 0,
    left: 0,
    opacity: 0.18,
    position: "absolute",
    right: 0,
    top: 0
  },
  innerFrame: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 18,
    borderWidth: 1,
    height: 92,
    justifyContent: "center",
    minWidth: 104,
    overflow: "visible"
  },
  circuitLine: {
    height: 2,
    opacity: 0.42,
    position: "absolute",
    right: 12,
    width: 34
  },
  circuitTop: {
    top: 14
  },
  circuitBottom: {
    bottom: 14,
    left: 12,
    right: undefined
  },
  medal: {
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 2,
    bottom: -12,
    height: 30,
    justifyContent: "center",
    position: "absolute",
    width: 42,
    zIndex: 3
  },
  star: {
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 20
  },
  body: {
    flex: 1
  },
  name: {
    fontSize: 15,
    fontWeight: "900"
  },
  meta: {
    color: "#cfe6d6",
    fontSize: 12,
    marginTop: 2
  },
  next: {
    color: "#cfe6d6",
    fontSize: 12,
    marginTop: 5
  },
  progressTrack: {
    backgroundColor: "rgba(20,51,42,0.13)",
    borderRadius: 18,
    height: 7,
    marginTop: 7,
    overflow: "hidden"
  },
  progressFill: {
    borderRadius: 18,
    height: "100%"
  }
});
