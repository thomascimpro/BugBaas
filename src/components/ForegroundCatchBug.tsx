import React, { useEffect, useRef, useState } from "react";
import { Animated, AppState, Easing, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "./AppText";
import { allBugArtIds, BugArtId } from "../services/bugArt";
import { bugDexEntries } from "../services/pointsService";
import { type CatchBounds, type CatchMove, type CatchPoint, clampToBounds, jumpMs, planMove, reactionToHit, spinMs } from "../services/catchMoves";
import { useFeelPreferences, vibrate } from "../services/feelPreferences";
import { useI18n } from "../services/i18n";
import { resolveForegroundCatchViewport } from "../services/foregroundCatchLayout";
import { foregroundCatchXpByRarity } from "../services/rewardBalanceService";
import { playBugSound } from "../services/soundService";
import { touchDown } from "../services/touchDown";
import { BugArtImage } from "./BugArtImage";
import { LeafBurst, Pop } from "./motion";
import { BugSwatterHit, playBugSwatterFeedback } from "./BugSwatterHit";

type SpawnRarity = "common" | "rare" | "epic" | "legendary" | "mythic";

type ActiveBug = {
  bugId: BugArtId;
  durationMs: number;
  forced: boolean;
  hitboxSize: number;
  id: number;
  rarity: SpawnRarity;
  requiredTaps: number;
  rewardXp: number;
  size: number;
  walkSpeed: number;
};

type Props = {
  catchAssist?: number;
  catchTimeBonus?: number;
  enabled: boolean;
  forcedBugIds?: BugArtId[];
  onCaught: (xp: number, bugId: BugArtId, rarity: SpawnRarity) => void;
  onForcedBugConsumed?: (bugId: BugArtId) => void;
  onForcedBugMissed?: (bugId: BugArtId) => void;
};

const catchDurationMs = 3 * 60 * 1000;
const tapDebounceMs = 140;

const raritySettings: Record<SpawnRarity, { requiredTaps: number; rewardXp: number; size: number; walkSpeed: number }> = {
  common: { requiredTaps: 3, rewardXp: foregroundCatchXpByRarity.common, size: 68, walkSpeed: 30 },
  rare: { requiredTaps: 5, rewardXp: foregroundCatchXpByRarity.rare, size: 74, walkSpeed: 36 },
  epic: { requiredTaps: 7, rewardXp: foregroundCatchXpByRarity.epic, size: 82, walkSpeed: 42 },
  legendary: { requiredTaps: 9, rewardXp: foregroundCatchXpByRarity.legendary, size: 90, walkSpeed: 48 },
  mythic: { requiredTaps: 11, rewardXp: foregroundCatchXpByRarity.mythic, size: 96, walkSpeed: 54 }
};

const rarityLabels: Record<SpawnRarity, "Gewoon" | "Zeldzaam" | "Episch" | "Legendarisch" | "Mythisch"> = {
  common: "Gewoon",
  rare: "Zeldzaam",
  epic: "Episch",
  legendary: "Legendarisch",
  mythic: "Mythisch"
};

const rarityByLabel = Object.fromEntries(
  (Object.keys(rarityLabels) as SpawnRarity[]).map((rarity) => [rarityLabels[rarity], rarity])
) as Record<"Gewoon" | "Zeldzaam" | "Episch" | "Legendarisch" | "Mythisch", SpawnRarity>;

const rarityByBugId = Object.fromEntries(
  bugDexEntries.map((entry) => [entry.id, rarityByLabel[entry.rarity]])
) as Record<string, SpawnRarity>;

const fallbackBugPools: Record<SpawnRarity, BugArtId[]> = {
  common: ["zilvervisje", "fruitvlieg", "bladluis", "mier", "mot", "boekluis"],
  rare: ["pissebed", "schildwants", "houtmier", "loopkever", "waterkever", "soldaatje"],
  epic: ["kakkerlak", "boktor", "duizendpoot", "tijgerkever", "bidsprinkhaan", "zebra-springspin"],
  legendary: ["schorpioen", "neushoornkever", "atlaskever", "pauwspin", "smaragdlibel", "goudwesp"],
  mythic: ["koningin-alexandravlinder", "zonsondergangsmot", "picasso-wants", "roze-esdoornmot", "giraffekevertje", "doornbloembidsprinkhaan", "lantaarndrager", "glorieuze-scarabee"]
};

const availableBugIds = new Set<string>(allBugArtIds);
const bugPools = (Object.keys(rarityLabels) as SpawnRarity[]).reduce((pools, rarity) => {
  const pool = bugDexEntries
    .filter((entry) => entry.rarity === rarityLabels[rarity] && availableBugIds.has(entry.id))
    .map((entry) => entry.id as BugArtId);
  pools[rarity] = pool.length > 0 ? pool : fallbackBugPools[rarity];
  return pools;
}, {} as Record<SpawnRarity, BugArtId[]>);

export function ForegroundCatchBug({ catchAssist = 0, catchTimeBonus = 0, enabled, forcedBugIds = [], onCaught, onForcedBugConsumed, onForcedBugMissed }: Props) {
  const { t } = useI18n();
  const { reducedMotion } = useFeelPreferences();
  const windowViewport = useWindowDimensions();
  const [measuredViewport, setMeasuredViewport] = useState({ height: 0, width: 0 });
  const { height, width } = resolveForegroundCatchViewport(windowViewport, measuredViewport, Platform.OS === "web");
  const [activeBug, setActiveBug] = useState<ActiveBug | null>(null);
  const [hits, setHits] = useState(0);
  const [caught, setCaught] = useState(false);
  const [move, setMove] = useState<CatchMove>("walk");
  const [facing, setFacing] = useState<1 | -1>(1);
  const [appActive, setAppActive] = useState(AppState.currentState === "active");
  const hitboxSize = activeBug?.hitboxSize ?? 92;

  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  const gait = useRef(new Animated.Value(0)).current;
  const trick = useRef(new Animated.Value(0)).current;
  const hitFeedback = useRef(new Animated.Value(0)).current;
  const poof = useRef(new Animated.Value(0)).current;
  const timerProgress = useRef(new Animated.Value(0)).current;

  const expireTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const caughtClearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef<ActiveBug | null>(null);
  const caughtRef = useRef(false);
  const hitsRef = useRef(0);
  const lastTapAtRef = useRef(0);
  // Where the bug is follows from the step it is on, so nothing has to listen to every frame.
  const stepRef = useRef({ durationMs: 0, from: { x: 0, y: 0 } as CatchPoint, startedAt: 0, to: { x: 0, y: 0 } as CatchPoint });
  const moveRunRef = useRef(0);
  const catchTimeRef = useRef({ startedAt: 0, usedMs: 0 });
  const boundsRef = useRef<CatchBounds>({ maxX: 0, maxY: 0, minX: 0, minY: 0 });
  boundsRef.current = {
    maxX: Math.max(10, width - hitboxSize - 10),
    maxY: Math.max(40, height - hitboxSize - 110),
    minX: 10,
    minY: 40
  };

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => setAppActive(nextState === "active"));
    return () => {
      subscription.remove();
      stopBug();
      if (caughtClearTimer.current) clearTimeout(caughtClearTimer.current);
    };
  }, []);

  useEffect(() => {
    if (enabled) return;
    if (activeRef.current?.forced && !caughtRef.current) stopBug();
    else clearActiveBug();
  }, [enabled]);

  useEffect(() => {
    if (!activeBug || caughtRef.current || !enabled || !appActive) return;
    startCatchTimer(activeBug);
    act("walk");
    return stopBug;
  }, [activeBug?.id, appActive, enabled, height, width]);

  useEffect(() => {
    if (!enabled || activeRef.current || forcedBugIds.length === 0) return;
    const [nextBugId] = forcedBugIds;
    spawnBug(nextBugId);
    onForcedBugConsumed?.(nextBugId);
  }, [enabled, forcedBugIds, onForcedBugConsumed]);

  useEffect(() => {
    if (!activeBug || caught || reducedMotion || !enabled || !appActive) return;
    gait.setValue(0);
    const step = (toValue: number) => Animated.timing(gait, { duration: move === "walk" ? 420 : 95, easing: Easing.inOut(Easing.quad), isInteraction: false, toValue, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [activeBug?.id, appActive, caught, enabled, gait, move, reducedMotion]);

  function currentPoint(): CatchPoint {
    const { durationMs, from, startedAt, to } = stepRef.current;
    const share = durationMs > 0 ? clamp((Date.now() - startedAt) / durationMs, 0, 1) : 1;
    return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
  }

  function standAt(point: CatchPoint) {
    stepRef.current = { durationMs: 0, from: point, startedAt: Date.now(), to: point };
  }

  function act(nextMove: CatchMove) {
    const bug = activeRef.current;
    if (!bug) return;
    const run = ++moveRunRef.current;
    const from = currentPoint();
    const legs = planMove(nextMove, from, boundsRef.current, bug.walkSpeed);
    if (reducedMotion) {
      // No chase: it sits still and is simply somewhere else after a tap.
      const point = nextMove === "walk" ? clampToBounds(from, boundsRef.current) : legs[legs.length - 1].to;
      x.setValue(point.x);
      y.setValue(point.y);
      standAt(point);
      return;
    }
    setMove(nextMove);
    trick.stopAnimation();
    trick.setValue(0);
    if (nextMove === "jump" || nextMove === "spin") {
      Animated.timing(trick, { duration: nextMove === "jump" ? jumpMs : spinMs, easing: Easing.linear, toValue: 1, useNativeDriver: true }).start();
    }
    const walkLeg = (index: number, start: CatchPoint) => {
      const { durationMs, to } = legs[index];
      stepRef.current = { durationMs, from: start, startedAt: Date.now(), to };
      if (Math.abs(to.x - start.x) > 4) setFacing(to.x > start.x ? 1 : -1);
      const slide = (value: Animated.Value, toValue: number) => Animated.timing(value, { duration: durationMs, easing: Easing.linear, isInteraction: false, toValue, useNativeDriver: true });
      Animated.parallel([slide(x, to.x), slide(y, to.y)]).start(({ finished }) => {
        if (!finished || run !== moveRunRef.current) return;
        if (index + 1 < legs.length) walkLeg(index + 1, to);
        else act(nextMove === "spin" ? "run" : "walk");
      });
    };
    walkLeg(0, from);
  }

  function spawnBug(forcedId?: BugArtId) {
    const rarity = forcedId ? rarityByBugId[forcedId] ?? "common" : pickRarity();
    const settings = raritySettings[rarity];
    const nextHitbox = Math.round(settings.size * (1.06 + clamp(catchAssist, 0, 0.22)));
    const fromLeft = Math.random() > 0.5;
    const bug: ActiveBug = {
      bugId: forcedId ?? pickBugId(rarity),
      durationMs: Math.round(catchDurationMs * (1 + clamp(catchTimeBonus, 0, 0.2))),
      forced: Boolean(forcedId),
      hitboxSize: nextHitbox,
      id: Date.now(),
      rarity,
      requiredTaps: settings.requiredTaps,
      rewardXp: settings.rewardXp,
      size: settings.size,
      walkSpeed: settings.walkSpeed
    };
    // It walks in from the side of the screen.
    const start = { x: fromLeft ? -nextHitbox * 0.6 : width - nextHitbox * 0.4, y: height * (0.25 + Math.random() * 0.45) };
    x.setValue(start.x);
    y.setValue(start.y);
    standAt(start);
    hitFeedback.setValue(0);
    poof.setValue(0);
    timerProgress.setValue(0);
    catchTimeRef.current = { startedAt: 0, usedMs: 0 };
    caughtRef.current = false;
    hitsRef.current = 0;
    lastTapAtRef.current = 0;
    activeRef.current = bug;
    setCaught(false);
    setHits(0);
    setMove("walk");
    setActiveBug(bug);
  }

  function clearActiveBug() {
    const missedBug = activeRef.current?.forced && !caughtRef.current ? activeRef.current.bugId : "";
    stopBug();
    if (caughtClearTimer.current) clearTimeout(caughtClearTimer.current);
    caughtClearTimer.current = null;
    activeRef.current = null;
    caughtRef.current = false;
    setActiveBug(null);
    setCaught(false);
    if (missedBug) onForcedBugMissed?.(missedBug);
  }

  function tapBug() {
    const bug = activeRef.current;
    const now = Date.now();
    if (!bug || caughtRef.current || now - lastTapAtRef.current < tapDebounceMs) return;
    lastTapAtRef.current = now;
    hitsRef.current = Math.min(hitsRef.current + 1, bug.requiredTaps);
    setHits(hitsRef.current);
    playBugSwatterFeedback(hitFeedback);
    if (hitsRef.current < bug.requiredTaps) {
      playBugSound("bug_hit");
      act(reactionToHit(hitsRef.current));
      return;
    }

    playBugSound("bug_catch");
    vibrate("success");
    caughtRef.current = true;
    setCaught(true);
    stopBug();
    onCaught(bug.rewardXp, bug.bugId, bug.rarity);
    Animated.spring(poof, { friction: 5, tension: 140, toValue: 1, useNativeDriver: true }).start();
    if (caughtClearTimer.current) clearTimeout(caughtClearTimer.current);
    caughtClearTimer.current = setTimeout(clearActiveBug, 760);
  }

  function stopBug() {
    moveRunRef.current += 1;
    const point = currentPoint();
    x.stopAnimation();
    y.stopAnimation();
    standAt(point);
    timerProgress.stopAnimation();
    if (expireTimer.current) clearTimeout(expireTimer.current);
    expireTimer.current = null;
    const clock = catchTimeRef.current;
    if (clock.startedAt) catchTimeRef.current = { startedAt: 0, usedMs: clock.usedMs + Date.now() - clock.startedAt };
  }

  function startCatchTimer(bug: ActiveBug) {
    const remainingMs = Math.max(0, bug.durationMs - catchTimeRef.current.usedMs);
    if (!remainingMs) {
      clearActiveBug();
      return;
    }
    catchTimeRef.current.startedAt = Date.now();
    Animated.timing(timerProgress, { duration: remainingMs, easing: Easing.linear, isInteraction: false, toValue: 1, useNativeDriver: true }).start();
    expireTimer.current = setTimeout(clearActiveBug, remainingMs);
  }

  if (!enabled || !activeBug) return null;
  const hurried = move !== "walk";
  const airborne = move === "jump";

  return (
    <View
      pointerEvents="box-none"
      style={styles.layer}
      onLayout={(event) => {
        if (Platform.OS !== "web") return;
        const { height: nextHeight, width: nextWidth } = event.nativeEvent.layout;
        setMeasuredViewport((current) => current.height === nextHeight && current.width === nextWidth
          ? current
          : { height: nextHeight, width: nextWidth });
      }}
    >
      <Animated.View style={[styles.bug, { transform: [{ translateX: x }, { translateY: y }] }]}>
        {/* The bug keeps moving under the finger, so the touch itself counts. */}
        <Pressable accessibilityLabel={t("a11y.catchBug")} accessibilityRole="button" hitSlop={12} {...touchDown(tapBug)} style={[styles.hitbox, { height: hitboxSize, width: hitboxSize }]}>
          {!caught && (
            <Animated.View
              pointerEvents="none"
              style={[styles.shadow, {
                opacity: airborne ? trick.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.2, 0.08, 0.2] }) : 0.2,
                top: hitboxSize * 0.8,
                transform: [{ scaleX: airborne ? trick.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.55, 1] }) : 1 }, { scaleY: 0.22 }],
                width: activeBug.size * 0.7,
                height: activeBug.size * 0.7,
                marginTop: -activeBug.size * 0.35
              }]}
            />
          )}
          {!caught && hurried && !airborne && [0, 1, 2].map((puff) => (
            <Animated.View
              key={puff}
              pointerEvents="none"
              style={[styles.dust, {
                bottom: 8 + puff * 5,
                height: 14 - puff * 3,
                opacity: gait.interpolate({ inputRange: [0, 1], outputRange: puff % 2 ? [0.6, 0.1] : [0.1, 0.6] }),
                transform: [{ translateX: -facing * (hitboxSize * 0.42 + puff * 13) }, { scale: gait.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.25] }) }],
                width: 14 - puff * 3
              }]}
            />
          ))}
          <BugSwatterHit bugSize={activeBug.size} feedback={hitFeedback} />
          {caught ? (
            <Animated.View style={[styles.poof, { transform: [{ scale: poof.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>
              <LeafBurst count={10} />
              <Text style={styles.poofText}>+{activeBug.rewardXp} XP</Text>
            </Animated.View>
          ) : (
            <>
              <Animated.View
                style={{
                  transform: [
                    { perspective: 500 },
                    { translateY: airborne ? trick.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -84, -112, -84, 0] }) : 0 },
                    { translateY: gait.interpolate({ inputRange: [0, 1], outputRange: [0, hurried ? -5 : -3] }) },
                    { rotate: gait.interpolate({ inputRange: [0, 1], outputRange: hurried ? ["-9deg", "9deg"] : ["-4deg", "4deg"] }) },
                    { rotateX: airborne ? trick.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) : "0deg" },
                    { rotateZ: move === "spin" ? trick.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "1080deg"] }) : "0deg" },
                    { scaleX: facing },
                    { scale: airborne ? trick.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.35, 1] }) : 1 }
                  ]
                }}
              >
                <BugArtImage bugId={activeBug.bugId} size={activeBug.size} />
              </Animated.View>
              {hurried && (
                <View pointerEvents="none" style={styles.shout}>
                  <Pop><Text style={styles.shoutText}>{t(`catch.${move}`)}</Text></Pop>
                </View>
              )}
              <View pointerEvents="none" style={[styles.hpBar, { width: Math.max(56, activeBug.size * 0.9) }]}>
                {Array.from({ length: activeBug.requiredTaps }).map((_, index) => (
                  <View key={index} style={[styles.hpSegment, index >= activeBug.requiredTaps - hits && styles.hpSegmentLost]} />
                ))}
              </View>
              <View pointerEvents="none" style={[styles.timerTrack, { width: Math.max(56, activeBug.size * 0.9) }]}>
                <Animated.View style={[styles.timerFill, { transform: [{ scaleX: timerProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }], transformOrigin: "left center" }]} />
              </View>
            </>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

function pickRarity(): SpawnRarity {
  const roll = Math.random();
  if (roll < 0.005) return "mythic";
  if (roll < 0.025) return "legendary";
  if (roll < 0.1) return "epic";
  if (roll < 0.35) return "rare";
  return "common";
}

function pickBugId(rarity: SpawnRarity): BugArtId {
  const pool = bugPools[rarity];
  return pool[Math.floor(Math.random() * pool.length)];
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    elevation: 40,
    overflow: "hidden",
    zIndex: 1400
  },
  bug: {
    position: "absolute"
  },
  hitbox: {
    alignItems: "center",
    justifyContent: "center"
  },
  shadow: {
    backgroundColor: "#14332a",
    borderRadius: 999,
    position: "absolute"
  },
  dust: {
    backgroundColor: "#c9b48a",
    borderRadius: 999,
    position: "absolute"
  },
  shout: {
    position: "absolute",
    top: -20
  },
  shoutText: {
    backgroundColor: "#fffefa",
    borderColor: "#f5c542",
    borderRadius: 14,
    borderWidth: 2,
    color: "#14332a",
    fontSize: 14,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 2
  },
  hpBar: {
    bottom: -4,
    flexDirection: "row",
    gap: 3,
    height: 8,
    position: "absolute"
  },
  hpSegment: {
    backgroundColor: "#e8503f",
    borderColor: "#ffffff",
    borderRadius: 999,
    borderWidth: 1,
    flex: 1
  },
  hpSegmentLost: {
    backgroundColor: "rgba(255,255,255,0.55)"
  },
  timerTrack: {
    backgroundColor: "rgba(20,51,42,0.18)",
    borderRadius: 999,
    bottom: -11,
    height: 4,
    overflow: "hidden",
    position: "absolute"
  },
  timerFill: {
    backgroundColor: "#f5c542",
    height: "100%",
    width: "100%"
  },
  poof: {
    alignItems: "center",
    backgroundColor: "#17402f",
    borderColor: "#f5c542",
    borderRadius: 999,
    borderWidth: 3,
    height: 84,
    justifyContent: "center",
    width: 84
  },
  poofText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900"
  }
});
