import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, GestureResponderEvent, Image, LayoutChangeEvent, Pressable, StyleSheet, View } from "react-native";
import { createArcadeSeed, loadArcadeHighScore, saveArcadeHighScore, seededNumber } from "../../services/arcadeResultService";
import { arcadeSquadAssistForUser } from "../../services/bugSquadGameBalance";
import { vibrate } from "../../services/feelPreferences";
import { dayPartFor } from "../../services/gardenTime";
import { useI18n } from "../../services/i18n";
import { playBugSound } from "../../services/soundService";
import { touchDown } from "../../services/touchDown";
import { ArcadeRunResult, User } from "../../types";
import { BugArtImage } from "../BugArtImage";
import { ArcadeSquadAssist } from "./ArcadeSquadAssist";
import { FloatingText, GameFrame, GameReady, GameResult, Glider, Hearts, HudChip, ScrollingTile, Shake, Sparks, StepClock, gameArt, useGameLoop } from "./gameUi";

type Props = { onBack: () => void; onResult?: (result: ArcadeRunResult) => void; practice?: boolean; ranked?: boolean; seed?: string; user: User };
type Flash = { color: string; id: number; text?: string; x: number; y: number };
type State = "ready" | "result" | "running";
type EntityKind = "bird" | "heart" | "nectar" | "pollen" | "rain" | "shield" | "thorn" | "wind";
type Entity = { expiresAt?: number; id: string; kind: EntityKind; stationary?: boolean; x: number; y: number; vy: number };
type TapPulse = { id: string; x: number; y: number };
type BeeDirection = "down" | "right" | "up";

const tickMs = 50;
const gravity = 0.34;
const liftImpulse = -3.85;
const horizontalImpulse = 1.35;
const maxPlayerX = 68;
const maxPickupX = 64;
const previewZoneStartX = 72;
const tailwindScoreBoostMs = 4200;
const maxHorizontalSpeed = 2.35;
const maxVerticalSpeed = 5.15;
const playerHitboxPx = 66;
const playerVisualPx = 78;
const leftControlStripWidth = 32;
const referenceSkyWidth = 390;
const phoneSkyWidthCutoff = 410;
const phoneGameScale = 0.68;
const minGameScale = 0.68;
const maxGameScale = 1.28;
const beeBody = require("../../../assets/games/bij_lijf.webp");
const beeWing = require("../../../assets/games/bij_vleugel.webp");
const farTrees = require("../../../assets/games/vlieg_ver.webp");
const nearGrass = require("../../../assets/games/vlieg_voor.webp");
const clouds = [require("../../../assets/games/wolk_1.webp"), require("../../../assets/games/wolk_2.webp")] as const;
const thingArt: Record<Exclude<EntityKind, "bird">, number> = { heart: gameArt.hart, nectar: gameArt.nectar, pollen: gameArt.stuifmeel, rain: gameArt.regen, shield: gameArt.schild, thorn: gameArt.doorn, wind: gameArt.bliksem };

export function BugGlideGame({ onBack, onResult, practice = false, ranked = false, seed, user }: Props) {
  const { t } = useI18n();
  const squadAssist = useMemo(() => arcadeSquadAssistForUser(user), [user.activeBugSquad]);
  const [state, setState] = useState<State>("ready");
  const [bestScore, setBestScore] = useState(0);
  const [result, setResult] = useState<ArcadeRunResult | null>(null);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [x, setX] = useState(18);
  const [y, setY] = useState(48);
  const [hearts, setHearts] = useState(3);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [shield, setShield] = useState(false);
  const [tailwind, setTailwind] = useState(false);
  const [tapPulses, setTapPulses] = useState<TapPulse[]>([]);
  const [beeDirection, setBeeDirection] = useState<BeeDirection>("right");
  const [gameScale, setGameScale] = useState(1);
  const [field, setField] = useState({ height: 0, width: 0 });
  const [flash, setFlash] = useState<Flash | null>(null);
  const [hitCount, setHitCount] = useState(0);
  const flashId = useRef(0);
  const entitiesRef = useRef<Entity[]>([]);
  const heartsRef = useRef(3);
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const maxStreakRef = useRef(0);
  const xRef = useRef(18);
  const yRef = useRef(48);
  const vxRef = useRef(0);
  const vyRef = useRef(0);
  const skySizeRef = useRef({ height: 1, width: 1 });
  const skyOriginRef = useRef({ measured: false, x: 0, y: 0 });
  const skyRef = useRef<View>(null);
  const gameScaleRef = useRef(1);
  const shieldUntilRef = useRef(0);
  const windUntilRef = useRef(0);
  const tapPulseIdRef = useRef(0);
  const lastTapSoundAtRef = useRef(0);
  const clockRef = useRef(new StepClock());
  const seedRef = useRef(createArcadeSeed("bug_glide", user.uid));
  const statsRef = useRef({ hits: 0, pickups: 0, startAt: 0 });
  const finishedRef = useRef(false);

  useEffect(() => {
    let active = true;
    void loadArcadeHighScore(user.uid, "bug_glide").then((value) => active && setBestScore(value));
    return () => { active = false; };
  }, [user.uid]);

  useGameLoop(tickMs, state === "running", tick);

  function start() {
    const startingHearts = 3 + squadAssist.bugGlide.extraHeart;
    finishedRef.current = false;
    seedRef.current = seed ?? createArcadeSeed("bug_glide", `${user.uid}:${Date.now()}`);
    statsRef.current = { hits: 0, pickups: 0, startAt: clockRef.current.restart() };
    entitiesRef.current = [];
    heartsRef.current = startingHearts;
    scoreRef.current = 0;
    streakRef.current = 0;
    maxStreakRef.current = 0;
    xRef.current = 18;
    yRef.current = 48;
    vxRef.current = 0;
    vyRef.current = 0;
    shieldUntilRef.current = 0;
    windUntilRef.current = 0;
    lastTapSoundAtRef.current = 0;
    setEntities([]);
    setX(18);
    setY(48);
    setHearts(startingHearts);
    setScore(0);
    setStreak(0);
    setShield(false);
    setTailwind(false);
    setTapPulses([]);
    setFlash(null);
    setHitCount(0);
    setBeeDirection("right");
    setResult(null);
    setState("running");
    playBugSound("arcade_start");
  }

  function tick() {
    if (finishedRef.current) return;
    const now = clockRef.current.tick(tickMs);
    const elapsed = now - statsRef.current.startAt;
    if (shieldUntilRef.current > 0 && now >= shieldUntilRef.current) {
      shieldUntilRef.current = 0;
      setShield(false);
    }
    const windActive = now < windUntilRef.current;
    if (tailwind !== windActive) setTailwind(windActive);
    movePlayer(now);
    setBeeDirection(vyRef.current < -0.45 ? "up" : vyRef.current > 1.25 ? "down" : "right");
    const moved = moveEntities(entitiesRef.current, elapsed);
    const collided = resolveCollisions(moved, now);
    entitiesRef.current = spawnEntities(collided, elapsed);
    const tailwindBoost = now < windUntilRef.current ? 0.35 : 0;
    const edgeBonus = xRef.current > 58 ? 0.16 : 0;
    scoreRef.current += 0.2 + tailwindBoost + edgeBonus;
    setEntities(entitiesRef.current);
    setScore(Math.floor(scoreRef.current));
    if (heartsRef.current <= 0) finish();
  }

  function movePlayer(now: number) {
    vxRef.current = clamp(vxRef.current * 0.91, -maxHorizontalSpeed, maxHorizontalSpeed);
    vyRef.current = clamp(vyRef.current * 0.94 + gravity, -maxVerticalSpeed, maxVerticalSpeed);
    const skyWidth = skySizeRef.current.width > 1 ? skySizeRef.current.width : referenceSkyWidth;
    const leftCharacterBoundary = ((leftControlStripWidth + (playerVisualPx * gameScaleRef.current) / 2) / skyWidth) * 100;
    xRef.current = Math.max(leftCharacterBoundary, Math.min(maxPlayerX, xRef.current + vxRef.current));
    yRef.current = Math.max(10, Math.min(82, yRef.current + vyRef.current));
    if (xRef.current <= leftCharacterBoundary || xRef.current >= maxPlayerX) vxRef.current *= -0.3;
    if (yRef.current <= 10) vyRef.current = Math.max(0.8, vyRef.current * -0.2);
    if (yRef.current >= 82) vyRef.current = Math.min(0, vyRef.current * -0.35);
    setX(xRef.current);
    setY(yRef.current);
  }

  function updateSkyLayout(event: LayoutChangeEvent) {
    const { height, width } = event.nativeEvent.layout;
    skySizeRef.current = { height, width };
    setField({ height, width });
    const nextScale = gameScaleForSkyWidth(width);
    gameScaleRef.current = nextScale;
    setGameScale((current) => Math.abs(current - nextScale) < 0.01 ? current : nextScale);
    skyRef.current?.measure((_x, _y, _width, _height, pageX, pageY) => {
      skyOriginRef.current = { measured: true, x: pageX, y: pageY };
    });
  }

  function tapSky(event: GestureResponderEvent) {
    if (state !== "running") return;
    const pointerButton = (event.nativeEvent as GestureResponderEvent["nativeEvent"] & { button?: number }).button;
    if (pointerButton !== undefined && pointerButton !== 0) return;
    const { height, width } = skySizeRef.current;
    const origin = skyOriginRef.current;
    const localX = origin.measured ? event.nativeEvent.pageX - origin.x : event.nativeEvent.locationX;
    const localY = origin.measured ? event.nativeEvent.pageY - origin.y : event.nativeEvent.locationY;
    const tapX = (localX / Math.max(1, width)) * 100;
    const tapY = (localY / Math.max(1, height)) * 100;
    const distanceFromBug = clamp((xRef.current - tapX) / 62, -1, 1);
    const lift = liftImpulse - squadAssist.bugGlide.liftAssist * 0.85;
    vxRef.current = clamp(vxRef.current + distanceFromBug * horizontalImpulse, -maxHorizontalSpeed, maxHorizontalSpeed);
    vyRef.current = clamp(Math.min(vyRef.current, 0) + lift, -maxVerticalSpeed, maxVerticalSpeed);
    const id = `tap-${tapPulseIdRef.current++}`;
    const now = clockRef.current.now();
    if (now - lastTapSoundAtRef.current > 90) {
      lastTapSoundAtRef.current = now;
      playBugSound("arcade_tap");
    }
    setTapPulses((current) => [...current.slice(-4), { id, x: tapX, y: tapY }]);
    setTimeout(() => setTapPulses((current) => current.filter((pulse) => pulse.id !== id)), 260);
  }

  function moveEntities(current: Entity[], elapsed: number) {
    const difficulty = glideDifficulty(elapsed);
    const speed = Math.min(5.35, 2.02 + difficulty.speedLevel * 0.34);
    return current
      .map((item) => item.stationary ? item : { ...item, x: item.x - speed, y: item.y + item.vy })
      .filter((item) => (item.expiresAt === undefined || elapsed < item.expiresAt) && item.x > -12 && item.y > 2 && item.y < 96);
  }

  function spawnEntities(current: Entity[], elapsed: number) {
    const difficulty = glideDifficulty(elapsed);
    const maxEntities = 22 + difficulty.densityLevel * 2;
    if (current.length > maxEntities) return current;
    const interval = Math.max(155, 640 - difficulty.densityLevel * 58);
    if (elapsed % interval >= tickMs) return current;
    const step = Math.floor(elapsed / interval);
    const roll = seededNumber(seedRef.current, step);
    const bonusCrowded = current.filter((item) => isPickup(item.kind) && item.x > 78).length >= 3;
    const kind: EntityKind = bonusCrowded
      ? (roll > 0.5 ? "bird" : "rain")
      : step % 17 === 0 ? "heart" : step % 13 === 0 ? "shield" : step % 9 === 0 ? "wind" : step % 5 === 0 ? "nectar" : step % 7 === 0 ? "thorn" : roll > 0.64 ? "pollen" : roll > 0.44 ? "rain" : "bird";
    const baseY = 12 + Math.round(seededNumber(seedRef.current, step + 3) * 68);
    const stationary = kind === "heart" || kind === "shield";
    const x = stationary ? 14 + Math.round(seededNumber(seedRef.current, step + 5) * (maxPickupX - 14)) : 104;
    const y = isPickup(kind) ? spreadPickupY(current, baseY, x, step) : baseY;
    const expiresAt = stationary ? elapsed + 7000 : undefined;
    const vy = kind === "rain" ? 0.9 : kind === "pollen" ? Math.sin(step) * 0.35 : 0;
    const next = [...current, { expiresAt, id: `${elapsed}:${step}`, kind, stationary, x, y, vy }];
    if (difficulty.mode === "density") {
      if (elapsed > 15000 && step % 4 === 0) next.push({ id: `${elapsed}:${step}:pair`, kind: "thorn", x: 112, y: Math.max(12, Math.min(80, y + (step % 2 === 0 ? 18 : -18))), vy: 0 });
      if (elapsed > 30000 && step % 5 === 0) next.push({ id: `${elapsed}:${step}:rainline`, kind: "rain", x: 118, y: Math.max(12, Math.min(80, y - 12)), vy: 0.6 });
      if (elapsed > 46000 && step % 6 === 0) next.push({ id: `${elapsed}:${step}:birdline`, kind: "bird", x: 124, y: Math.max(12, Math.min(80, y + 12)), vy: 0 });
      if (elapsed > 60000 && step % 3 === 0) next.push({ id: `${elapsed}:${step}:endgame`, kind: step % 2 === 0 ? "thorn" : "bird", x: 132, y: Math.max(12, Math.min(80, y + (step % 2 === 0 ? -24 : 24))), vy: 0 });
      if (elapsed > 78000 && step % 4 === 0) next.push({ id: `${elapsed}:${step}:endrain`, kind: "rain", x: 140, y: Math.max(12, Math.min(80, y + 10)), vy: 0.8 });
    }
    return next;
  }

  function glideDifficulty(elapsed: number) {
    const stage = Math.max(0, Math.floor(elapsed / 12000));
    const pressure = Math.min(7, stage);
    const mode: "density" | "speed" = stage % 2 === 0 ? "density" : "speed";
    return {
      densityLevel: mode === "density" ? pressure : Math.max(0, pressure - 1),
      mode,
      speedLevel: mode === "speed" ? pressure : Math.max(0, pressure - 1)
    };
  }

  function spreadPickupY(current: Entity[], baseY: number, x: number, step: number) {
    let y = baseY;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const crowded = current.some((item) => isPickup(item.kind) && Math.abs(item.x - x) < 22 && Math.abs(item.y - y) < 16);
      if (!crowded) return y;
      const direction = (step + attempt) % 2 === 0 ? 1 : -1;
      y = Math.max(12, Math.min(80, y + direction * (18 + attempt * 6)));
    }
    return y;
  }

  function resolveCollisions(current: Entity[], now: number) {
    const survivors: Entity[] = [];
    for (const entity of current) {
      const hit = squareHit(entity);
      if (!hit) {
        survivors.push(entity);
        continue;
      }
      if (isPickup(entity.kind)) collect(entity, now);
      else {
        flashAt(entity, "#ff6a55");
        takeHit(now);
      }
    }
    return survivors;
  }

  function squareHit(entity: Entity) {
    const { height, width } = skySizeRef.current;
    const playerHalfX = ((playerHitboxPx * gameScaleRef.current) / Math.max(1, width)) * 50;
    const playerHalfY = ((playerHitboxPx * gameScaleRef.current) / Math.max(1, height)) * 50;
    const entitySize = entityHitboxPx(entity.kind) * gameScaleRef.current;
    const entityHalfX = (entitySize / Math.max(1, width)) * 50;
    const entityHalfY = (entitySize / Math.max(1, height)) * 50;
    return Math.abs(entity.x - xRef.current) <= playerHalfX + entityHalfX && Math.abs(entity.y - yRef.current) <= playerHalfY + entityHalfY;
  }

  function collect(entity: Entity, now: number) {
    statsRef.current.pickups += 1;
    playBugSound("arcade_pickup");
    streakRef.current += 1;
    maxStreakRef.current = Math.max(maxStreakRef.current, streakRef.current);
    scoreRef.current += entity.kind === "nectar" ? 65 : entity.kind === "pollen" ? 32 : entity.kind === "heart" ? 20 : entity.kind === "wind" ? 55 : 45;
    if (entity.kind === "heart") {
      const maxHearts = 3 + squadAssist.bugGlide.extraHeart;
      heartsRef.current = Math.min(maxHearts, heartsRef.current + 1);
      setHearts(heartsRef.current);
    }
    if (entity.kind === "shield") {
      shieldUntilRef.current = now + 6000 + squadAssist.bugGlide.shieldBonusMs;
      setShield(true);
    }
    if (entity.kind === "wind") {
      windUntilRef.current = now + tailwindScoreBoostMs;
      setTailwind(true);
    }
    setStreak(streakRef.current);
    flashAt(entity, entity.kind === "heart" ? "#ff7a8a" : "#ffd95e", entity.kind === "nectar" ? "+65" : entity.kind === "pollen" ? "+32" : t(`game.power.${entity.kind}`));
  }

  function flashAt(entity: Entity, color: string, text?: string) {
    const { height, width } = skySizeRef.current;
    setFlash({ color, id: flashId.current += 1, text, x: (entity.x * width) / 100, y: (entity.y * height) / 100 });
  }

  function takeHit(now: number) {
    if (now < shieldUntilRef.current) {
      playBugSound("arcade_hit");
      shieldUntilRef.current = 0;
      setShield(false);
      return;
    }
    statsRef.current.hits += 1;
    setHitCount(statsRef.current.hits);
    vibrate("success");
    playBugSound("arcade_hit");
    streakRef.current = 0;
    heartsRef.current -= 1;
    setStreak(0);
    setHearts(heartsRef.current);
  }

  function finish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const elapsed = Math.max(0, clockRef.current.now() - statsRef.current.startAt);
    const resultDurationMs = Math.min(90000, elapsed);
    const finalScore = Math.max(0, Math.round(scoreRef.current) + Math.round(elapsed / 1000) * 2 + statsRef.current.pickups * 18 + maxStreakRef.current * 9 + heartsRef.current * 35 - statsRef.current.hits * 45);
    playBugSound("arcade_finish");
    const highScorePromise = practice ? Promise.resolve(bestScore) : saveArcadeHighScore(user.uid, "bug_glide", finalScore);
    void highScorePromise.then((highScore) => {
      if (!practice) setBestScore(highScore);
      const nextResult: ArcadeRunResult = { combo: maxStreakRef.current, durationMs: resultDurationMs, hits: statsRef.current.hits, localHighScore: highScore, mode: "bug_glide", pickups: statsRef.current.pickups, score: finalScore, streak: heartsRef.current, timestamp: new Date().toISOString() };
      setResult(nextResult);
      onResult?.(nextResult);
      setState("result");
    });
  }

  const maxHearts = 3 + squadAssist.bugGlide.extraHeart;

  const px = field.width / 100;
  const py = field.height / 100;
  const evening = dayPartFor(new Date()) === "evening" || dayPartFor(new Date()) === "night";
  const size = 78 * gameScale;

  return (
    <GameFrame best={bestScore} onBack={onBack} practice={practice} state={state} title={t("arcade.bugGlide.title")}>
      {state === "ready" && (
        <GameReady
          hero={<Bee size={210} />}
          onStart={start}
          testID="bug-glide-start"
          tips={[{ icon: gameArt.bliksem, text: t("game.glide.tip1") }, { icon: gameArt.nectar, text: t("game.glide.tip2") }, { icon: gameArt.doorn, text: t("game.glide.tip3") }]}
          title={t("game.glide.goal")}
        />
      )}
      {state === "running" && (
        <Shake hits={hitCount} style={styles.game}>
          <View onLayout={updateSkyLayout} ref={skyRef} style={styles.sky}>
            <LinearGradient colors={evening ? ["#0a1740", "#3a2f7a", "#f08a5d"] : ["#4aa9e8", "#a6ddf5", "#fff0c2"]} style={StyleSheet.absoluteFill} />
            <View style={[styles.sun, evening && styles.moon]} />
            {field.height > 0 && (
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Cloud durationMs={26000} image={clouds[0]} top={field.height * 0.16} width={field.width * 0.62} wide={field.width} />
                <Cloud delay={0.55} durationMs={19000} image={clouds[1]} top={field.height * 0.36} width={field.width * 0.46} wide={field.width} />
                <View style={[styles.layer, { bottom: field.height * 0.05, height: field.height * 0.36 }]}><ScrollingTile direction="left" durationMs={tailwind ? 15000 : 24000} height={field.height * 0.36} size={field.height * 0.36 * 3.5} source={farTrees} width={field.width} /></View>
                <View style={[styles.layer, { bottom: -14, height: field.height * 0.2 }]}><ScrollingTile direction="left" durationMs={tailwind ? 3600 : 6400} height={field.height * 0.2} size={field.height * 0.2 * 3.636} source={nearGrass} width={field.width} /></View>
                {entities.map((entity) => <Glider key={entity.id} ms={tickMs} x={entity.x * px - 36} y={entity.y * py - 36}><GlideThing kind={entity.kind} scale={gameScale} /></Glider>)}
                {tapPulses.map((pulse) => <Sparks key={pulse.id} color="#ffffff" count={5} reach={26} x={pulse.x * px} y={pulse.y * py} />)}
                <Glider ms={tickMs} x={x * px - 52} y={y * py - 52}>
                  <View style={{ transform: [{ scale: gameScale }, { rotate: beeDirection === "up" ? "-12deg" : beeDirection === "down" ? "12deg" : "0deg" }] }}><Bee size={104} /></View>
                  {shield && <Image source={gameArt.schild} style={[styles.shield, { height: size * 0.6, width: size * 0.6 }]} />}
                </Glider>
                {flash && <Sparks key={`f${flash.id}`} color={flash.color} x={flash.x} y={flash.y} />}
                {flash?.text ? <FloatingText key={`t${flash.id}`} color={flash.color} x={Math.max(80, Math.min(field.width - 80, flash.x))} y={flash.y - 30}>{flash.text}</FloatingText> : null}
              </View>
            )}
            <Pressable accessibilityLabel={t("game.glide.tip1")} {...touchDown(tapSky)} style={styles.touch} testID="bug-glide-sky-control" />
            <View pointerEvents="none" style={styles.hud}>
              <HudChip icon={gameArt.munt} label={String(score)} />
              {tailwind || streak > 1 ? <HudChip hot={tailwind || streak > 2} icon={tailwind ? gameArt.bliksem : undefined} label={tailwind ? t("game.power.wind") : t("game.chain", { count: streak })} /> : <View />}
              <HudChip><Hearts current={hearts} max={maxHearts} /></HudChip>
            </View>
            <View pointerEvents="none" style={styles.squad}><ArcadeSquadAssist compact label={`${squadAssist.activeCount}/3`} user={user} /></View>
          </View>
        </Shake>
      )}
      {state === "result" && result && (
        <GameResult
          facts={[{ icon: gameArt.nectar, text: t("game.collected", { count: result.pickups }) }, { icon: gameArt.bliksem, text: t("game.chain", { count: result.combo }) }]}
          onBack={onBack}
          onRetry={start}
          ranked={ranked}
          result={result}
        />
      )}
    </GameFrame>
  );
}

function Cloud({ delay = 0, durationMs, image, top, wide, width }: { delay?: number; durationMs: number; image: number; top: number; wide: number; width: number }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let active = true;
    const drift = (from: number) => {
      value.setValue(from);
      Animated.timing(value, { duration: durationMs * (1 - from), easing: Easing.linear, isInteraction: false, toValue: 1, useNativeDriver: true }).start(({ finished }) => { if (finished && active) drift(0); });
    };
    drift(delay);
    return () => {
      active = false;
      value.stopAnimation();
    };
  }, [delay, durationMs, value]);
  return <Animated.Image fadeDuration={0} resizeMode="contain" source={image} style={{ height: width * 0.5, left: 0, opacity: 0.92, position: "absolute", top, transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [wide, -width] }) }], width }} />;
}

const Bee = React.memo(function Bee({ size }: { size: number }) {
  const flap = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const step = (toValue: number) => Animated.timing(flap, { duration: 70, easing: Easing.linear, isInteraction: false, toValue, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [flap]);
  const fill = { height: size, left: 0, position: "absolute" as const, top: 0, width: size };
  return (
    <View style={{ height: size, width: size }}>
      <Image fadeDuration={0} source={beeBody} style={fill} />
      <Animated.Image fadeDuration={0} source={beeWing} style={[fill, { transform: [{ rotate: flap.interpolate({ inputRange: [0, 1], outputRange: ["-16deg", "12deg"] }) }, { scaleY: flap.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }) }], transformOrigin: "36% 38%" }]} />
    </View>
  );
});

const GlideThing = React.memo(function GlideThing({ kind, scale }: { kind: EntityKind; scale: number }) {
  const good = isPickup(kind);
  return (
    <View style={[styles.thing, { transform: [{ scale: scale * 1.3 }] }]}>
      {good && <View style={styles.glow} />}
      {kind === "bird"
        ? <View style={styles.wasp}><BugArtImage bugId="hoornaar" fallbackVariant="dragonfly" size={58} /></View>
        : <Image fadeDuration={0} source={thingArt[kind]} style={styles.thingArt} />}
    </View>
  );
});

function isPickup(kind: EntityKind) {
  return kind === "heart" || kind === "nectar" || kind === "pollen" || kind === "shield" || kind === "wind";
}

function entityHitboxPx(kind: EntityKind) {
  if (kind === "bird") return 48;
  if (kind === "heart") return 44;
  return 52;
}

function gameScaleForSkyWidth(width: number) {
  if (width >= phoneSkyWidthCutoff) return clamp(width / referenceSkyWidth, minGameScale, maxGameScale);
  return clamp(Math.min(phoneGameScale, width / phoneSkyWidthCutoff), minGameScale, 1);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

const styles = StyleSheet.create({
  game: { flex: 1 },
  glow: { backgroundColor: "rgba(255,232,130,0.42)", borderRadius: 34, height: 68, position: "absolute", width: 68 },
  hud: { flexDirection: "row", gap: 7, justifyContent: "space-between", left: 10, position: "absolute", right: 10, top: 10 },
  layer: { left: 0, overflow: "hidden", position: "absolute", right: 0 },
  moon: { backgroundColor: "#f4f0d6", height: 58, width: 58 },
  shield: { bottom: 0, position: "absolute", right: -6 },
  sky: { flex: 1, overflow: "hidden" },
  squad: { left: 8, position: "absolute", top: 58 },
  sun: { backgroundColor: "#ffe27a", borderRadius: 60, height: 92, position: "absolute", right: 34, shadowColor: "#ffd95e", shadowOffset: { height: 0, width: 0 }, shadowOpacity: 0.9, shadowRadius: 40, top: 74, width: 92 },
  thing: { alignItems: "center", height: 72, justifyContent: "center", width: 72 },
  thingArt: { height: 54, width: 54 },
  touch: { ...StyleSheet.absoluteFillObject },
  wasp: { transform: [{ rotate: "-90deg" }] }
});
