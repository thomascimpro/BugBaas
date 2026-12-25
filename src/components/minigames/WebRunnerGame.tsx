import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, LayoutChangeEvent, PanResponder, StyleSheet, View } from "react-native";
import { createArcadeSeed, loadArcadeHighScore, saveArcadeHighScore, seededLane } from "../../services/arcadeResultService";
import { arcadeSquadAssistForUser } from "../../services/bugSquadGameBalance";
import { vibrate } from "../../services/feelPreferences";
import { useI18n } from "../../services/i18n";
import { playBugSound } from "../../services/soundService";
import { touchDown } from "../../services/touchDown";
import { ArcadeRunResult, User } from "../../types";
import { Text } from "../AppText";
import { BugArtImage } from "../BugArtImage";
import { MotionPressable } from "../motion";
import { ArcadeSquadAssist } from "./ArcadeSquadAssist";
import { FloatingText, GameFrame, GameReady, GameResult, Glider, Hearts, HudChip, ScrollingTile, Shake, Sparks, StepClock, gameArt, useGameLoop } from "./gameUi";

type Props = { onBack: () => void; onResult?: (result: ArcadeRunResult) => void; practice?: boolean; ranked?: boolean; seed?: string; user: User };
type Flash = { color: string; id: number; text?: string; x: number; y: number };
type RunnerState = "ready" | "result" | "running";
type EntityKind = "boost" | "flyer" | "magnet" | "nectar" | "shield" | "web";
type RunnerEntity = { id: string; kind: EntityKind; lane: 0 | 1 | 2; y: number };
type RunnerStats = { combo: number; hitCount: number; maxCombo: number; pickups: number; scoreBonus: number; startAt: number };

const tickMs = 50;
const playerY = 84;
const maxHits = 3;
const maxEntities = 42;
const jumpDurationMs = 620;
const difficultyRampMs = 52000;
const ground = require("../../../assets/games/rennen.jpg");
const tileRatio = 2;
const entitySize = 88;
const powerArt = { boost: gameArt.bliksem, magnet: gameArt.magneet, shield: gameArt.schild } as const;

const emptyStats = (): RunnerStats => ({ combo: 0, hitCount: 0, maxCombo: 0, pickups: 0, scoreBonus: 0, startAt: 0 });

export function WebRunnerGame({ onBack, onResult, practice = false, ranked = false, seed, user }: Props) {
  const { t } = useI18n();
  const squadAssist = useMemo(() => arcadeSquadAssistForUser(user), [user.activeBugSquad]);
  const [state, setState] = useState<RunnerState>("ready");
  const [bestScore, setBestScore] = useState(0);
  const [result, setResult] = useState<ArcadeRunResult | null>(null);
  const [lane, setLane] = useState<0 | 1 | 2>(1);
  const [entities, setEntities] = useState<RunnerEntity[]>([]);
  const [score, setScore] = useState(0);
  const [hits, setHits] = useState(0);
  const [combo, setCombo] = useState(0);
  const [jumpUntil, setJumpUntil] = useState(0);
  const [shield, setShield] = useState(false);
  const [magnetUntil, setMagnetUntil] = useState(0);
  const [boostUntil, setBoostUntil] = useState(0);
  const [field, setField] = useState({ height: 0, width: 0 });
  const [flash, setFlash] = useState<Flash | null>(null);
  const entitiesRef = useRef<RunnerEntity[]>([]);
  const flashId = useRef(0);
  const finishingRef = useRef(false);
  const laneRef = useRef<0 | 1 | 2>(1);
  const jumpUntilRef = useRef(0);
  const shieldRef = useRef(false);
  const magnetUntilRef = useRef(0);
  const boostUntilRef = useRef(0);
  const clockRef = useRef(new StepClock());
  const seedRef = useRef(createArcadeSeed("web_runner", user.uid));
  const statsRef = useRef<RunnerStats>(emptyStats());

  useEffect(() => {
    let active = true;
    void loadArcadeHighScore(user.uid, "web_runner").then((value) => active && setBestScore(value));
    return () => { active = false; };
  }, [user.uid]);

  useGameLoop(tickMs, state === "running", tick);

  // The responder is created once, so it needs the jump of the latest render.
  const jumpRef = useRef(jump);
  jumpRef.current = jump;

  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onStartShouldSetPanResponder: () => true,
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy < -24 && Math.abs(gesture.dy) > Math.abs(gesture.dx)) {
        jumpRef.current();
        return;
      }
      if (gesture.dx > 20) moveLane(1);
      else if (gesture.dx < -20) moveLane(-1);
      else jumpRef.current();
    }
  }), []);

  function startRun() {
    finishingRef.current = false;
    seedRef.current = seed ?? createArcadeSeed("web_runner", `${user.uid}:${Date.now()}`);
    statsRef.current = { ...emptyStats(), startAt: clockRef.current.restart() };
    laneRef.current = 1;
    jumpUntilRef.current = 0;
    shieldRef.current = squadAssist.webRunner.startShield;
    magnetUntilRef.current = 0;
    boostUntilRef.current = 0;
    setLane(1);
    entitiesRef.current = [];
    setEntities([]);
    setFlash(null);
    setScore(0);
    setHits(0);
    setCombo(0);
    setJumpUntil(0);
    setShield(squadAssist.webRunner.startShield);
    setMagnetUntil(0);
    setBoostUntil(0);
    setResult(null);
    setState("running");
    playBugSound("arcade_start");
  }

  function tick() {
    if (finishingRef.current) return;
    const now = clockRef.current.tick(tickMs);
    const elapsed = now - statsRef.current.startAt;
    const speed = runnerDifficulty(elapsed).speed + (now < boostUntilRef.current ? 0.18 : 0);
    const moved = entitiesRef.current.map((item) => ({ ...item, y: item.y + speed })).filter((item) => item.y < 112);
    const collisionWindow = 5 + squadAssist.webRunner.collisionWindowBonus;
    entitiesRef.current = spawnPattern(moved, elapsed).filter((entity) => {
      const pulled = isPickup(entity.kind) && now < magnetUntilRef.current && Math.abs(entity.lane - laneRef.current) <= 1 && Math.abs(entity.y - playerY) < 18;
      if (!pulled && (entity.lane !== laneRef.current || Math.abs(entity.y - playerY) > collisionWindow)) return true;
      handleCollision(entity, now);
      return false;
    });
    setEntities(entitiesRef.current);
    setScore(liveScore(elapsed, statsRef.current));
  }

  function flashAt(entity: RunnerEntity, color: string, text?: string) {
    setFlash({ color, id: flashId.current += 1, text, x: (field.width * (entity.lane + 0.5)) / 3, y: (field.height * playerY) / 100 });
  }

  function spawnPattern(items: RunnerEntity[], elapsed: number): RunnerEntity[] {
    if (items.length >= maxEntities) return items;
    const lastY = Math.min(...items.map((item) => item.y), 100);
    const difficulty = runnerDifficulty(elapsed);
    if (lastY < difficulty.gap) return items;
    const step = Math.floor(elapsed / difficulty.spawnMs);
    const seedLane = seededLane(seedRef.current, step);
    const next: RunnerEntity[] = [];
    const lanes: Array<0 | 1 | 2> = [0, 1, 2];
    const pickupLane = lanes[(step + seedLane) % lanes.length];
    const safeLane = pickupLane;
    const pickupKind: EntityKind = step % 13 === 0 ? "shield" : step % 9 === 0 ? "magnet" : step % 7 === 0 ? "boost" : "nectar";
    next.push({ id: `${elapsed}:pickup`, kind: pickupKind, lane: pickupLane, y: -30 });
    lanes.filter((item) => item !== safeLane).forEach((obstacleLane, index) => {
      next.push({ id: `${elapsed}:hazard:${obstacleLane}`, kind: (step + index) % 3 === 0 ? "flyer" : "web", lane: obstacleLane, y: -8 - index * 12 });
    });
    if (difficulty.tier >= 1 && step % 4 === 0) next.push({ id: `${elapsed}:tier1-web`, kind: "web", lane: safeLane, y: -34 });
    if (difficulty.tier >= 2 && step % 5 === 0) next.push({ id: `${elapsed}:tier2-flyer`, kind: "flyer", lane: lanes[(safeLane + 1 + (step % 2)) % 3], y: -44 });
    if (difficulty.tier >= 3 && step % 6 === 0) next.push({ id: `${elapsed}:tier3-chain`, kind: "web", lane: lanes[(safeLane + 2) % 3], y: -56 });
    if (difficulty.tier >= 4 && step % 9 === 0) next.push({ id: `${elapsed}:tier4-pressure`, kind: "flyer", lane: lanes[(safeLane + step) % 3], y: -70 });
    if (difficulty.tier >= 5 && step % 3 === 0) next.push({ id: `${elapsed}:tier5-web`, kind: "web", lane: lanes[(safeLane + 1) % 3], y: -82 });
    if (difficulty.tier >= 6 && step % 4 === 0) next.push({ id: `${elapsed}:tier6-flyer`, kind: "flyer", lane: lanes[(safeLane + 2) % 3], y: -96 });
    if (difficulty.tier >= 7 && step % 5 === 0) next.push({ id: `${elapsed}:tier7-blocker`, kind: step % 2 === 0 ? "web" : "flyer", lane: safeLane, y: -110 });
    return [...items, ...next].slice(0, maxEntities);
  }

  function handleCollision(entity: RunnerEntity, now: number) {
    if (isPickup(entity.kind)) {
      playBugSound("arcade_pickup");
      statsRef.current.pickups += 1;
      statsRef.current.combo += 1;
      statsRef.current.maxCombo = Math.max(statsRef.current.maxCombo, statsRef.current.combo);
      statsRef.current.scoreBonus += entity.kind === "nectar" ? 12 : 18;
      if (entity.kind === "shield") {
        shieldRef.current = true;
        setShield(true);
      }
      if (entity.kind === "magnet") {
        magnetUntilRef.current = now + 5200 + squadAssist.webRunner.magnetBonusMs;
        setMagnetUntil(magnetUntilRef.current);
      }
      if (entity.kind === "boost") {
        boostUntilRef.current = now + 4200;
        setBoostUntil(boostUntilRef.current);
      }
      setCombo(statsRef.current.combo);
      flashAt(entity, entity.kind === "nectar" ? "#ffb648" : "#8fe9ff", entity.kind === "nectar" ? "+12" : t(`game.power.${entity.kind}`));
      return;
    }
    const jumping = now < jumpUntilRef.current;
    if ((entity.kind === "web" || entity.kind === "flyer") && jumping) {
      statsRef.current.combo += 1;
      statsRef.current.maxCombo = Math.max(statsRef.current.maxCombo, statsRef.current.combo);
      statsRef.current.scoreBonus += entity.kind === "flyer" ? 9 : 6;
      setCombo(statsRef.current.combo);
      return;
    }
    if (shieldRef.current) {
      playBugSound("arcade_hit");
      shieldRef.current = false;
      setShield(false);
      flashAt(entity, "#7fe0ae");
      statsRef.current.combo = 0;
      setCombo(0);
      return;
    }
    statsRef.current.hitCount += 1;
    flashAt(entity, "#ff6a55");
    vibrate("success");
    playBugSound("arcade_hit");
    statsRef.current.combo = 0;
    setHits(statsRef.current.hitCount);
    setCombo(0);
    if (statsRef.current.hitCount >= maxHits) finishRun();
  }

  function moveLane(delta: -1 | 1) {
    setLane((current) => {
      const next = Math.max(0, Math.min(2, current + delta)) as 0 | 1 | 2;
      laneRef.current = next;
      return next;
    });
  }

  function jump() {
    if (state !== "running") return;
    const now = clockRef.current.now();
    if (now < jumpUntilRef.current) return;
    jumpUntilRef.current = now + jumpDurationMs;
    setJumpUntil(jumpUntilRef.current);
  }

  function finishRun() {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const elapsed = Math.max(0, clockRef.current.now() - statsRef.current.startAt);
    const resultDurationMs = Math.min(90000, elapsed);
    const finalScore = liveScore(elapsed, statsRef.current);
    playBugSound("arcade_finish");
    const highScorePromise = practice ? Promise.resolve(bestScore) : saveArcadeHighScore(user.uid, "web_runner", finalScore);
    void highScorePromise.then((highScore) => {
      if (!practice) setBestScore(highScore);
      const nextResult: ArcadeRunResult = { combo: statsRef.current.maxCombo, durationMs: resultDurationMs, hits: statsRef.current.hitCount, localHighScore: highScore, mode: "web_runner", pickups: statsRef.current.pickups, score: finalScore, streak: statsRef.current.maxCombo, timestamp: new Date().toISOString() };
      setResult(nextResult);
      onResult?.(nextResult);
      setState("result");
    });
  }

  const now = clockRef.current.now();
  const jumping = now < jumpUntil;

  const laneX = (item: number) => (field.width * (item + 0.5)) / 3;
  const difficulty = runnerDifficulty(now - statsRef.current.startAt);
  const tile = field.width * tileRatio;
  // The ground passes under the player exactly as fast as everything lying on it.
  const groundSpeed = Math.round((difficulty.speed + (now < boostUntil ? 0.18 : 0)) * 5) / 5;
  const passMs = field.height ? (tile / ((groundSpeed * field.height) / 100)) * tickMs : 6000;
  const power = shield ? "shield" : now < magnetUntil ? "magnet" : now < boostUntil ? "boost" : null;

  return (
    <GameFrame best={bestScore} onBack={onBack} practice={practice} state={state} title={t("arcade.webRunner.title")}>
      {state === "ready" && (
        <GameReady
          background={ground}
          hero={<Runner jumping={false} shield={false} size={132} />}
          onStart={startRun}
          testID="web-runner-start"
          tips={[{ icon: gameArt.web, text: t("game.runner.tip1") }, { icon: gameArt.nectar, text: t("game.runner.tip2") }, { icon: gameArt.schild, text: t("game.runner.tip3") }]}
          title={t("game.runner.goal")}
        />
      )}
      {state === "running" && (
        <Shake hits={hits} style={styles.game}>
          <View accessibilityLabel={t("game.runner.tip1")} onLayout={(event: LayoutChangeEvent) => setField({ height: event.nativeEvent.layout.height, width: event.nativeEvent.layout.width })} style={styles.playfield} testID="web-runner-field" {...panResponder.panHandlers}>
            <ScrollingTile direction="down" durationMs={passMs} height={field.height} size={tile} source={ground} width={field.width} />
            <LinearGradient colors={["rgba(3,14,24,0.7)", "rgba(3,14,24,0)", "rgba(3,14,24,0)", "rgba(3,14,24,0.45)"]} locations={[0, 0.3, 0.75, 1]} pointerEvents="none" style={StyleSheet.absoluteFill} />
            {field.height > 0 && (
              <>
                {entities.map((entity) => <Glider key={entity.id} ms={tickMs} x={laneX(entity.lane) - entitySize / 2} y={(entity.y * field.height) / 100 - entitySize / 2}><RunnerThing kind={entity.kind} /></Glider>)}
                <Glider ms={110} x={laneX(lane) - 48} y={(playerY * field.height) / 100 - 48}><Runner jumping={jumping} shield={shield} size={96} /></Glider>
                {flash && <Sparks key={flash.id} color={flash.color} x={flash.x} y={flash.y} />}
                {flash?.text ? <FloatingText key={`t${flash.id}`} color={flash.color} x={flash.x} y={flash.y - 50}>{flash.text}</FloatingText> : null}
              </>
            )}
            <View pointerEvents="none" style={styles.hud}>
              <HudChip icon={gameArt.munt} label={String(score)} />
              {power ? <HudChip hot icon={powerArt[power]} label={t(`game.power.${power}`)} /> : combo > 1 ? <HudChip hot={combo > 2} label={t("game.chain", { count: combo })} /> : <View />}
              <HudChip><Hearts current={maxHits - hits} max={maxHits} /></HudChip>
            </View>
            <View pointerEvents="none" style={styles.squad}><ArcadeSquadAssist compact label={`${squadAssist.activeCount}/3`} user={user} /></View>
          </View>
          <View style={styles.controls}>
            <Control label={t("game.left")} onPress={() => moveLane(-1)} turn="135deg" />
            <MotionPressable accessibilityLabel={t("game.jump")} disabled={jumping} {...touchDown(jump)} style={[styles.jump, jumping && styles.jumpBusy]}><Text style={styles.jumpText}>{t("game.jump")}</Text></MotionPressable>
            <Control label={t("game.right")} onPress={() => moveLane(1)} turn="-45deg" />
          </View>
        </Shake>
      )}
      {state === "result" && result && (
        <GameResult
          background={ground}
          facts={[{ icon: gameArt.nectar, text: t("game.collected", { count: result.pickups }) }, { icon: gameArt.bliksem, text: t("game.chain", { count: result.combo }) }]}
          onBack={onBack}
          onRetry={startRun}
          ranked={ranked}
          result={result}
        />
      )}
    </GameFrame>
  );
}

function Control({ label, onPress, turn }: { label: string; onPress: () => void; turn: string }) {
  return (
    <MotionPressable accessibilityLabel={label} {...touchDown(onPress)} style={styles.control}>
      <View style={[styles.controlMark, { marginLeft: turn === "135deg" ? 8 : -8, transform: [{ rotate: turn }] }]} />
    </MotionPressable>
  );
}

function Runner({ jumping, shield, size }: { jumping: boolean; shield: boolean; size: number }) {
  const wiggle = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const step = (toValue: number) => Animated.timing(wiggle, { duration: 110, easing: Easing.inOut(Easing.quad), isInteraction: false, toValue, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [wiggle]);
  useEffect(() => {
    if (!jumping) return;
    const animation = Animated.sequence([
      Animated.timing(lift, { duration: jumpDurationMs * 0.48, easing: Easing.out(Easing.quad), isInteraction: false, toValue: 1, useNativeDriver: true }),
      Animated.timing(lift, { duration: jumpDurationMs * 0.48, easing: Easing.in(Easing.quad), isInteraction: false, toValue: 0, useNativeDriver: true })
    ]);
    animation.start();
    return () => animation.stop();
  }, [jumping, lift]);
  return (
    <View style={[styles.runner, { height: size, width: size }]}>
      <Animated.View style={[styles.shadow, { height: size * 0.62, opacity: lift.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.25] }), transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [6, 30] }) }, { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0.7] }) }], width: size * 0.62 }]} />
      <Animated.View style={{ transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -34] }) }, { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.42] }) }, { rotate: wiggle.interpolate({ inputRange: [0, 1], outputRange: ["-6deg", "6deg"] }) }] }}>
        <BugArtImage bugId="lieveheersbeestje" size={size} />
      </Animated.View>
      {shield && <Image source={gameArt.schild} style={[styles.runnerShield, { height: size * 0.46, width: size * 0.46 }]} />}
    </View>
  );
}

const RunnerThing = React.memo(function RunnerThing({ kind }: { kind: EntityKind }) {
  if (kind === "web") return <Image fadeDuration={0} source={gameArt.web} style={styles.web} />;
  if (kind === "flyer") return <View style={styles.flyer}><BugArtImage bugId="hoornaar" fallbackVariant="dragonfly" size={76} /></View>;
  return <View style={styles.pickup}><View style={styles.pickupGlow} /><Image fadeDuration={0} source={kind === "nectar" ? gameArt.nectar : powerArt[kind]} style={styles.pickupArt} /></View>;
});

function isPickup(kind: EntityKind) {
  return kind === "boost" || kind === "magnet" || kind === "nectar" || kind === "shield";
}

function runnerDifficulty(elapsedMs: number) {
  const progress = Math.min(1, elapsedMs / difficultyRampMs);
  const endgameTicks = elapsedMs > 60000 ? Math.floor((elapsedMs - 60000) / 7000) : 0;
  const tier = Math.min(10, Math.floor(elapsedMs / 14000) + endgameTicks);
  return {
    gap: Math.max(3, 21 - progress * 10 - endgameTicks * 1.8),
    spawnMs: Math.max(110, 720 - progress * 320 - endgameTicks * 55),
    speed: Math.min(7.4, 1.22 + progress * 1.25 + endgameTicks * 0.58),
    tier,
  };
}

function liveScore(elapsedMs: number, run: RunnerStats) {
  return Math.max(0, Math.round(elapsedMs / 1000) * 9 + run.pickups * 12 + run.maxCombo * 7 + run.scoreBonus - run.hitCount * 45);
}

const styles = StyleSheet.create({
  control: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.14)", borderColor: "rgba(255,255,255,0.3)", borderRadius: 26, borderWidth: 1, height: 64, justifyContent: "center", width: 84 },
  controlMark: { borderBottomWidth: 6, borderColor: "#ffffff", borderRadius: 3, borderRightWidth: 6, height: 22, width: 22 },
  controls: { backgroundColor: "#0b2c1f", flexDirection: "row", gap: 10, padding: 12 },
  flyer: { alignItems: "center", height: entitySize, justifyContent: "center", transform: [{ rotate: "180deg" }], width: entitySize },
  game: { flex: 1 },
  hud: { flexDirection: "row", gap: 7, justifyContent: "space-between", left: 10, position: "absolute", right: 10, top: 10 },
  jump: { alignItems: "center", backgroundColor: "#ffc93a", borderRadius: 26, flex: 1, height: 64, justifyContent: "center" },
  jumpBusy: { opacity: 0.55 },
  jumpText: { color: "#3b2300", fontSize: 22, fontWeight: "900" },
  pickup: { alignItems: "center", height: entitySize, justifyContent: "center", width: entitySize },
  pickupArt: { height: 58, width: 58 },
  pickupGlow: { backgroundColor: "rgba(255,217,94,0.28)", borderRadius: 38, height: 76, position: "absolute", width: 76 },
  playfield: { flex: 1, overflow: "hidden" },
  runner: { alignItems: "center", justifyContent: "center" },
  runnerShield: { bottom: -4, position: "absolute", right: -4 },
  shadow: { backgroundColor: "#04140c", borderRadius: 60, position: "absolute" },
  squad: { left: 8, position: "absolute", top: 58 },
  web: { height: entitySize, width: entitySize }
});
