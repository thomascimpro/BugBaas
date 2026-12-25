import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, GestureResponderEvent, Image, ImageSourcePropType, LayoutChangeEvent, Pressable, StyleSheet, View } from "react-native";
import { createArcadeSeed, loadArcadeHighScore, saveArcadeHighScore, seededNumber } from "../../services/arcadeResultService";
import { BugArtId } from "../../services/bugArt";
import { arcadeSquadAssistForUser } from "../../services/bugSquadGameBalance";
import { useI18n } from "../../services/i18n";
import { playBugSound } from "../../services/soundService";
import { ArcadeRunResult, User } from "../../types";
import { Text } from "../AppText";
import { BugArtImage } from "../BugArtImage";
import { MotionPressable } from "../motion";
import { ArcadeSquadAssist } from "./ArcadeSquadAssist";
import { FloatingText, GameFrame, GameReady, GameResult, Glider, HudChip, Shake, Sparks, StepClock, gameArt, useGameLoop } from "./gameUi";

type Props = { onBack: () => void; onResult?: (result: ArcadeRunResult) => void; practice?: boolean; ranked?: boolean; seed?: string; user: User };
type State = "ready" | "result" | "running";
type TowerKind = "heavy" | "rapid" | "slow";
type TapUpgradeKind = "damage" | "speed";
type EnemyKind = "armored" | "boss" | "fast" | "healer" | "normal" | "swarm" | "tank";
type Tower = { cooldownUntil: number; id: string; kind?: TowerKind; level: number; x: number; y: number };
type Enemy = { hp: number; id: string; kind: EnemyKind; maxHp: number; progress: number; slowUntil: number; speed: number };
type ManualImpact = { id: string; x: number; y: number };
type TowerShot = { color: string; from: { x: number; y: number }; id: string; to: { x: number; y: number } };
type Kill = { coins: number; id: string; x: number; y: number };
type SlowZone = { id: string; progress: number; until: number };

const durationMs = 150000;
const tickMs = 90;
const manualCooldownMs = 850;
const maxTapUpgradeLevel = 4;
const sprayCooldownMs = 12500;
const stickyCooldownMs = 13000;
const stickyDurationMs = 5600;
const healerAuraRange = 0.13;
const referenceFieldWidth = 360;
const maxFieldScale = 2;
const gameZoomScale = 0.82;
const fieldImage = require("../../../assets/games/nestveld.jpg");
const sprayImage = require("../../../assets/generated/bugspray-hd.png");
const towerCost: Record<TowerKind, number> = { rapid: 45, slow: 65, heavy: 80 };
const towerImage: Record<TowerKind, ImageSourcePropType> = {
  heavy: gameArt.torenZwaar,
  rapid: gameArt.torenSnel,
  slow: gameArt.torenWeb
};
const towerSlots: Tower[] = [
  { cooldownUntil: 0, id: "a", level: 0, x: 24, y: 24 },
  { cooldownUntil: 0, id: "b", level: 0, x: 68, y: 27 },
  { cooldownUntil: 0, id: "c", level: 0, x: 50, y: 48 },
  { cooldownUntil: 0, id: "d", level: 0, x: 24, y: 69 },
  { cooldownUntil: 0, id: "e", level: 0, x: 70, y: 75 }
];
const path = [
  { x: -8, y: 14 },
  { x: 34, y: 14 },
  { x: 34, y: 40 },
  { x: 78, y: 40 },
  { x: 78, y: 64 },
  { x: 40, y: 64 },
  { x: 40, y: 88 },
  { x: 104, y: 88 }
];

export function NestDefenseGame({ onBack, onResult, practice = false, ranked = false, seed, user }: Props) {
  const { t } = useI18n();
  const squadAssist = useMemo(() => arcadeSquadAssistForUser(user), [user.activeBugSquad]);
  const [state, setState] = useState<State>("ready");
  const [bestScore, setBestScore] = useState(0);
  const [result, setResult] = useState<ArcadeRunResult | null>(null);
  const [enemies, setEnemies] = useState<Enemy[]>([]);
  const [towers, setTowers] = useState<Tower[]>(towerSlots);
  const [selectedTower, setSelectedTower] = useState<TowerKind>("rapid");
  const [coins, setCoins] = useState(150);
  const [hp, setHp] = useState(16);
  const [score, setScore] = useState(0);
  const [remainingMs, setRemainingMs] = useState(durationMs);
  const [wave, setWave] = useState(1);
  const [manualCooldownUntil, setManualCooldownUntil] = useState(0);
  const [tapDamageLevel, setTapDamageLevel] = useState(1);
  const [tapSpeedLevel, setTapSpeedLevel] = useState(1);
  const [sprayCooldownUntil, setSprayCooldownUntil] = useState(0);
  const [stickyCooldownUntil, setStickyCooldownUntil] = useState(0);
  const [manualCombo, setManualCombo] = useState(0);
  const [impacts, setImpacts] = useState<ManualImpact[]>([]);
  const [slowZones, setSlowZones] = useState<SlowZone[]>([]);
  const [fieldScale, setFieldScale] = useState(1);
  const [field, setField] = useState({ height: 0, width: 0 });
  const [shots, setShots] = useState<TowerShot[]>([]);
  const [kills, setKills] = useState<Kill[]>([]);
  const [leaks, setLeaks] = useState(0);
  const shotsRef = useRef<Array<TowerShot & { until: number }>>([]);
  const killListRef = useRef<Array<Kill & { until: number }>>([]);
  const effectId = useRef(0);
  const enemiesRef = useRef<Enemy[]>([]);
  const towersRef = useRef<Tower[]>(towerSlots);
  const coinsRef = useRef(150);
  const hpRef = useRef(16);
  const scoreRef = useRef(0);
  const waveRef = useRef(1);
  const leakRef = useRef(0);
  const killsRef = useRef(0);
  const manualKillsRef = useRef(0);
  const manualComboRef = useRef(0);
  const maxManualComboRef = useRef(0);
  const lastManualKillAtRef = useRef(0);
  const manualCooldownUntilRef = useRef(0);
  const tapDamageLevelRef = useRef(1);
  const tapSpeedLevelRef = useRef(1);
  const sprayCooldownUntilRef = useRef(0);
  const stickyCooldownUntilRef = useRef(0);
  const slowZonesRef = useRef<SlowZone[]>([]);
  const spawnedBossWavesRef = useRef<Set<number>>(new Set());
  const fieldRef = useRef<View>(null);
  const lastLeakSoundAtRef = useRef(0);
  const clockRef = useRef(new StepClock());
  const seedRef = useRef(createArcadeSeed("nest_defense", user.uid));
  const statsRef = useRef({ startAt: 0 });
  const finishedRef = useRef(false);
  const impactIdRef = useRef(0);
  const lastControlTapAtRef = useRef(0);

  useEffect(() => {
    let active = true;
    void loadArcadeHighScore(user.uid, "nest_defense").then((value) => active && setBestScore(value));
    return () => { active = false; };
  }, [user.uid]);

  useGameLoop(tickMs, state === "running", tick);

  function start() {
    const startingHp = 13 + squadAssist.nestDefense.startingHpBonus;
    const startingCoins = 125 + squadAssist.nestDefense.extraCharges * 25;
    finishedRef.current = false;
    seedRef.current = seed ?? createArcadeSeed("nest_defense", `${user.uid}:${Date.now()}`);
    statsRef.current = { startAt: clockRef.current.restart() };
    enemiesRef.current = [];
    towersRef.current = towerSlots;
    coinsRef.current = startingCoins;
    hpRef.current = startingHp;
    scoreRef.current = 0;
    waveRef.current = 1;
    leakRef.current = 0;
    killsRef.current = 0;
    manualKillsRef.current = 0;
    manualComboRef.current = 0;
    maxManualComboRef.current = 0;
    lastManualKillAtRef.current = 0;
    // The clock starts at zero again, so a button press of the previous round may not block taps in this one.
    lastControlTapAtRef.current = -1000;
    manualCooldownUntilRef.current = 0;
    tapDamageLevelRef.current = 1;
    tapSpeedLevelRef.current = 1;
    sprayCooldownUntilRef.current = 0;
    stickyCooldownUntilRef.current = 0;
    slowZonesRef.current = [];
    spawnedBossWavesRef.current = new Set();
    lastLeakSoundAtRef.current = 0;
    setEnemies([]);
    setTowers(towerSlots);
    setCoins(startingCoins);
    setHp(startingHp);
    setScore(0);
    setWave(1);
    setManualCooldownUntil(0);
    setTapDamageLevel(1);
    setTapSpeedLevel(1);
    setSprayCooldownUntil(0);
    setStickyCooldownUntil(0);
    setManualCombo(0);
    setImpacts([]);
    setSlowZones([]);
    shotsRef.current = [];
    killListRef.current = [];
    setShots([]);
    setKills([]);
    setLeaks(0);
    setRemainingMs(durationMs);
    setResult(null);
    setState("running");
    playBugSound("arcade_start");
  }

  function updateFieldLayout(event: LayoutChangeEvent) {
    const { height, width } = event.nativeEvent.layout;
    setField({ height, width });
    const nextScale = gameZoomScale * Math.max(1, Math.min(maxFieldScale, width / referenceFieldWidth));
    setFieldScale((current) => Math.abs(current - nextScale) < 0.02 ? current : nextScale);
  }

  function tick() {
    if (finishedRef.current) return;
    const now = clockRef.current.tick(tickMs);
    const elapsed = now - statsRef.current.startAt;
    if (elapsed >= durationMs) return finish(true);
    setRemainingMs(durationMs - elapsed);
    waveRef.current = 1 + Math.floor(elapsed / 9000);
    setWave(waveRef.current);
    if (manualComboRef.current && now - lastManualKillAtRef.current >= 3200) {
      manualComboRef.current = 0;
      setManualCombo(0);
    }
    slowZonesRef.current = slowZonesRef.current.filter((zone) => zone.until > now);
    setSlowZones(slowZonesRef.current);
    let nextEnemies = moveEnemies(enemiesRef.current, now);
    nextEnemies = applyEnemyAuras(nextEnemies);
    nextEnemies = fireTowers(nextEnemies, now);
    nextEnemies = spawnEnemies(nextEnemies, elapsed);
    enemiesRef.current = nextEnemies;
    setEnemies(nextEnemies);
    setTowers([...towersRef.current]);
    shotsRef.current = shotsRef.current.filter((item) => item.until > now);
    killListRef.current = killListRef.current.filter((item) => item.until > now);
    setShots(shotsRef.current);
    setKills(killListRef.current);
    setLeaks(leakRef.current);
    setCoins(coinsRef.current);
    setHp(hpRef.current);
    setScore(scoreRef.current);
    if (hpRef.current <= 0) finish(false);
  }

  function moveEnemies(current: Enemy[], now: number) {
    const survivors: Enemy[] = [];
    for (const enemy of current) {
      const zoneSlow = slowZonesRef.current.some((zone) => Math.abs(zone.progress - enemy.progress) < 0.12) ? 0.44 : 1;
      const towerSlow = now < enemy.slowUntil ? 0.52 * squadAssist.nestDefense.slowMultiplier : 1;
      const next = { ...enemy, progress: enemy.progress + enemy.speed * zoneSlow * towerSlow };
      if (next.progress >= 1) {
        hpRef.current -= leakDamage(enemy.kind, waveRef.current);
        leakRef.current += 1;
        if (now - lastLeakSoundAtRef.current > 140) {
          lastLeakSoundAtRef.current = now;
          playBugSound("arcade_hit");
        }
      } else {
        survivors.push(next);
      }
    }
    return survivors;
  }

  function fireTowers(current: Enemy[], now: number) {
    let next = current;
    towersRef.current = towersRef.current.map((tower) => {
      if (!tower.kind || tower.cooldownUntil > now) return tower;
      const target = pickTarget(next, tower, now);
      if (!target) return tower;
      const spec = towerSpec(tower.kind, tower.level, target.kind, squadAssist.nestDefense.damageMultiplier, squadAssist.nestDefense.fireRateMultiplier);
      shotsRef.current.push({ color: tower.kind === "slow" ? "#8fe9ff" : tower.kind === "heavy" ? "#8ee04b" : "#ffd95e", from: { x: tower.x, y: tower.y - 4 }, id: `shot:${effectId.current += 1}`, to: pointOnPath(target.progress), until: now + 320 });
      next = damageEnemy(next, target.id, spec.damage, now, false, spec.slowMs, tower.kind);
      return { ...tower, cooldownUntil: now + spec.cooldownMs };
    });
    return next;
  }

  function applyEnemyAuras(current: Enemy[]) {
    const healers = current.filter((enemy) => enemy.kind === "healer");
    if (!healers.length) return current;
    const healAmount = 0.18 + waveRef.current * 0.015;
    return current.map((enemy) => {
      if (enemy.kind === "healer" || enemy.hp >= enemy.maxHp) return enemy;
      const protectedByHealer = healers.some((healer) => Math.abs(healer.progress - enemy.progress) <= healerAuraRange);
      return protectedByHealer ? { ...enemy, hp: Math.min(enemy.maxHp, enemy.hp + healAmount) } : enemy;
    });
  }

  function spawnEnemies(current: Enemy[], elapsed: number) {
    if (current.length > 38) return current;
    const wave = waveRef.current;
    const next = [...current];
    if (isBossWave(wave) && !spawnedBossWavesRef.current.has(wave)) {
      spawnedBossWavesRef.current.add(wave);
      const maxHp = bossHpForWave(wave);
      next.push({ hp: maxHp, id: `boss:${wave}:${elapsed}`, kind: "boss", maxHp, progress: 0, slowUntil: 0, speed: bossSpeedForWave(wave) });
    }
    const interval = Math.max(260, 900 - wave * 38);
    if (elapsed % interval >= tickMs) return next;
    const step = Math.floor(elapsed / interval);
    const roll = seededNumber(seedRef.current, step);
    const kind: EnemyKind = wave >= 7 && step % 13 === 0 ? "healer"
      : wave >= 5 && step % 7 === 0 ? "armored"
      : wave >= 6 && roll < 0.16 ? "swarm"
      : wave >= 4 && step % 5 === 0 ? "tank"
      : wave >= 2 && roll > 0.62 ? "fast"
      : "normal";
    const maxHp = kind === "healer" ? 8 + Math.floor(wave * 1.15)
      : kind === "armored" ? 11 + Math.floor(wave * 1.75)
      : kind === "tank" ? 10 + Math.floor(wave * 1.75)
      : kind === "swarm" ? 2 + Math.floor(wave * 0.28)
      : kind === "fast" ? 2 + Math.floor(wave * 0.42)
      : 3 + Math.floor(wave * 0.68);
    const speed = kind === "swarm" ? 0.0071 + wave * 0.00028
      : kind === "fast" ? 0.0064 + wave * 0.00025
      : kind === "healer" ? 0.0035 + wave * 0.00013
      : kind === "tank" || kind === "armored" ? 0.0029 + wave * 0.00012
      : 0.0045 + wave * 0.00019;
    return [...next, { hp: maxHp, id: `${elapsed}:${step}`, kind, maxHp, progress: 0, slowUntil: 0, speed }];
  }

  function buyOrUpgrade(slotId: string) {
    lastControlTapAtRef.current = clockRef.current.now();
    if (state !== "running") return;
    const nextTowers = towersRef.current.map((tower) => {
      if (tower.id !== slotId) return tower;
      if (!tower.kind) {
        const cost = towerCost[selectedTower];
        if (coinsRef.current < cost) return tower;
        coinsRef.current -= cost;
        playBugSound("arcade_build");
        return { ...tower, kind: selectedTower, level: 1 };
      }
      const cost = towerUpgradeCost(tower.kind, tower.level);
      if (tower.level >= 4 || coinsRef.current < cost) return tower;
      coinsRef.current -= cost;
      playBugSound("arcade_build");
      return { ...tower, level: tower.level + 1 };
    });
    towersRef.current = nextTowers;
    setTowers(nextTowers);
    setCoins(coinsRef.current);
  }

  function manualTapAttack(event: GestureResponderEvent) {
    if (state !== "running") return;
    const { locationX, locationY, pageX, pageY } = event.nativeEvent;
    fieldRef.current?.measure((_x, _y, width, height, fieldPageX, fieldPageY) => {
      const now = clockRef.current.now();
      if (now - lastControlTapAtRef.current < 120) return;
      if (now < manualCooldownUntilRef.current) return;
      const tapX = Number.isFinite(pageX) ? pageX - fieldPageX : locationX;
      const tapY = Number.isFinite(pageY) ? pageY - fieldPageY : locationY;
      const target = targetFromFieldPoint(tapX, tapY, width, height);
      if (!target) return;
      manualCooldownUntilRef.current = now + manualCooldownForLevel(tapSpeedLevelRef.current);
      setManualCooldownUntil(manualCooldownUntilRef.current);
      addImpact({ x: clamp((tapX / Math.max(1, width)) * 100, 0, 100), y: clamp((tapY / Math.max(1, height)) * 100, 0, 100) });
      enemiesRef.current = damageEnemy(enemiesRef.current, target.id, manualDamageForLevel(tapDamageLevelRef.current, waveRef.current), now, true, 0, "manual");
      setEnemies(enemiesRef.current);
      setScore(scoreRef.current);
      playBugSound("arcade_tap");
    });
  }

  function upgradeTap(kind: TapUpgradeKind) {
    lastControlTapAtRef.current = clockRef.current.now();
    if (state !== "running") return;
    const level = kind === "damage" ? tapDamageLevelRef.current : tapSpeedLevelRef.current;
    if (level >= maxTapUpgradeLevel) return;
    const cost = tapUpgradeCost(kind, level);
    if (coinsRef.current < cost) return;
    coinsRef.current -= cost;
    if (kind === "damage") {
      tapDamageLevelRef.current += 1;
      setTapDamageLevel(tapDamageLevelRef.current);
    } else {
      tapSpeedLevelRef.current += 1;
      setTapSpeedLevel(tapSpeedLevelRef.current);
    }
    setCoins(coinsRef.current);
    playBugSound("arcade_build");
  }

  function useBugSpray() {
    lastControlTapAtRef.current = clockRef.current.now();
    if (state !== "running") return;
    const now = clockRef.current.now();
    if (now < sprayCooldownUntilRef.current || !enemiesRef.current.length) return;
    sprayCooldownUntilRef.current = now + Math.round(sprayCooldownMs * squadAssist.nestDefense.rechargeMultiplier);
    setSprayCooldownUntil(sprayCooldownUntilRef.current);
    const center = densestEnemyProgress();
    let next = enemiesRef.current;
    enemiesRef.current
      .filter((enemy) => Math.abs(enemy.progress - center) < 0.18)
      .forEach((enemy) => {
        addImpact(pointOnPath(enemy.progress));
        next = damageEnemy(next, enemy.id, 3 + Math.floor(waveRef.current / 5), now, false, 0, "spray");
      });
    enemiesRef.current = next;
    setEnemies(next);
    setScore(scoreRef.current);
    playBugSound("spray_hit");
  }

  function useStickyWeb() {
    lastControlTapAtRef.current = clockRef.current.now();
    if (state !== "running") return;
    const now = clockRef.current.now();
    if (now < stickyCooldownUntilRef.current || !enemiesRef.current.length) return;
    stickyCooldownUntilRef.current = now + Math.round(stickyCooldownMs * squadAssist.nestDefense.rechargeMultiplier);
    setStickyCooldownUntil(stickyCooldownUntilRef.current);
    const zone = { id: `web:${now}`, progress: densestEnemyProgress(), until: now + stickyDurationMs };
    slowZonesRef.current = [...slowZonesRef.current.slice(-2), zone];
    setSlowZones(slowZonesRef.current);
    playBugSound("arcade_build");
  }

  function damageEnemy(current: Enemy[], enemyId: string, damage: number, now: number, manual: boolean, slowMs: number, source: TowerKind | "manual" | "spray") {
    return current.flatMap((enemy) => {
      if (enemy.id !== enemyId) return [enemy];
      const hpLeft = enemy.hp - effectiveDamageForSource(enemy.kind, damage, source);
      if (hpLeft <= 0) {
        scoreKill(enemy, manual, now);
        return [];
      }
      return [{ ...enemy, hp: hpLeft, slowUntil: slowMs ? Math.max(enemy.slowUntil, now + slowMs) : enemy.slowUntil }];
    });
  }

  function scoreKill(enemy: Enemy, manual: boolean, now: number) {
    killsRef.current += 1;
    killListRef.current.push({ coins: coinReward(enemy.kind), id: `kill:${effectId.current += 1}`, until: now + 900, ...pointOnPath(enemy.progress) });
    coinsRef.current += coinReward(enemy.kind);
    scoreRef.current += killScore(enemy.kind);
    if (manual) {
      manualKillsRef.current += 1;
      manualComboRef.current = now - lastManualKillAtRef.current < 3200 ? manualComboRef.current + 1 : 1;
      maxManualComboRef.current = Math.max(maxManualComboRef.current, manualComboRef.current);
      lastManualKillAtRef.current = now;
      scoreRef.current += 12 + Math.min(6, manualComboRef.current) * 5;
      setManualCombo(manualComboRef.current);
    }
  }

  function targetFromFieldPoint(x: number, y: number, width: number, height: number) {
    const hitRadius = Math.max(48, Math.min(72, 48 * gameZoomScale * Math.max(1, Math.min(maxFieldScale, width / referenceFieldWidth))));
    return enemiesRef.current
      .map((enemy) => {
        const pos = pointOnPath(enemy.progress);
        return { enemy, x: (pos.x / 100) * width, y: (pos.y / 100) * height };
      })
      .filter((target) => distance(target.x, target.y, x, y) <= hitRadius)
      .sort((a, b) => distance(a.x, a.y, x, y) - distance(b.x, b.y, x, y))[0]?.enemy ?? null;
  }

  function densestEnemyProgress() {
    return enemiesRef.current
      .map((enemy) => ({ enemy, count: enemiesRef.current.filter((item) => Math.abs(item.progress - enemy.progress) < 0.16).length }))
      .sort((a, b) => b.count - a.count || b.enemy.progress - a.enemy.progress)[0]?.enemy.progress ?? 0.5;
  }

  function addImpact(pos: { x: number; y: number }) {
    const id = `impact:${impactIdRef.current++}`;
    setImpacts((current) => [...current.slice(-5), { id, x: pos.x, y: pos.y }]);
    setTimeout(() => setImpacts((current) => current.filter((impact) => impact.id !== id)), 260);
  }

  function finish(won: boolean) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const elapsed = Math.min(durationMs, clockRef.current.now() - statsRef.current.startAt);
    const finalScore = Math.max(0, scoreRef.current + waveRef.current * 45 + hpRef.current * 55 + killsRef.current * 7 + manualKillsRef.current * 22 + maxManualComboRef.current * 28 - leakRef.current * 30 + (won ? 180 : 0));
    playBugSound("arcade_finish");
    const highScorePromise = practice ? Promise.resolve(bestScore) : saveArcadeHighScore(user.uid, "nest_defense", finalScore);
    void highScorePromise.then((highScore) => {
      if (!practice) setBestScore(highScore);
      const nextResult = { combo: waveRef.current, durationMs: elapsed, hits: leakRef.current, localHighScore: highScore, mode: "nest_defense" as const, pickups: killsRef.current, score: finalScore, streak: hpRef.current, timestamp: new Date().toISOString() };
      setResult(nextResult);
      onResult?.(nextResult);
      setState("result");
    });
  }

  const now = clockRef.current.now();
  const maxNestHp = 13 + squadAssist.nestDefense.startingHpBonus;
  const tapDamageCost = tapDamageLevel >= maxTapUpgradeLevel ? null : tapUpgradeCost("damage", tapDamageLevel);
  const tapSpeedCost = tapSpeedLevel >= maxTapUpgradeLevel ? null : tapUpgradeCost("speed", tapSpeedLevel);

  const px = field.width / 100;
  const py = field.height / 100;
  const cooldown = (until: number) => Math.max(0, Math.ceil((until - now) / 1000));

  return (
    <GameFrame best={bestScore} onBack={onBack} practice={practice} state={state} title={t("arcade.nestDefense.title")}>
      {state === "ready" && (
        <GameReady
          hero={<Image source={gameArt.nest} style={styles.heroNest} />}
          onStart={start}
          testID="nest-defense-start"
          tips={[{ icon: gameArt.torenSnel, text: t("game.nest.tip1") }, { icon: gameArt.torenZwaar, text: t("game.nest.tip2") }, { icon: gameArt.torenWeb, text: t("game.nest.tip3") }]}
          title={t("game.nest.goal")}
        />
      )}
      {state === "running" && (
        <Shake hits={leaks} style={styles.game}>
          <View style={styles.hud}>
            <HudChip icon={gameArt.munt} label={String(coins)} />
            <HudChip icon={gameArt.hart} label={`${Math.max(0, hp)}/${maxNestHp}`} />
            <HudChip hot={isBossWave(wave)} label={isBossWave(wave) ? t("game.nest.boss", { wave }) : t("game.nest.wave", { wave })} />
            <HudChip label={`${Math.ceil(remainingMs / 1000)}s`} />
          </View>
          <Pressable accessibilityLabel={t("game.nest.tap")} onLayout={updateFieldLayout} onPress={manualTapAttack} ref={fieldRef} style={styles.field} testID="nest-defense-tap-field">
            <Image fadeDuration={0} resizeMode="stretch" source={fieldImage} style={styles.fieldImage} />
            {field.height > 0 && (
              <>
                {slowZones.map((zone) => { const at = pointOnPath(zone.progress); return <Image key={zone.id} source={gameArt.web} style={[styles.zone, { left: at.x * px - 62, top: at.y * py - 62 }]} />; })}
                <View pointerEvents="none" style={[styles.nest, { left: field.width - 92, top: 88 * py - 66 }]}><Image source={gameArt.nest} style={styles.nestImage} /></View>
                {towers.map((tower) => <TowerSlot key={tower.id} coins={coins} left={tower.x * px} onPress={() => buyOrUpgrade(tower.id)} scale={fieldScale} selectedTower={selectedTower} top={tower.y * py} tower={tower} />)}
                {enemies.map((enemy) => { const at = pointOnPath(enemy.progress); return <Glider key={enemy.id} ms={tickMs} style={styles.above} x={at.x * px - 40} y={at.y * py - 48}><EnemyView angle={pathAngle(enemy.progress)} enemy={enemy} scale={fieldScale} slowed={now < enemy.slowUntil} /></Glider>; })}
                {shots.map((shot) => <ShotView key={shot.id} color={shot.color} from={{ x: shot.from.x * px, y: shot.from.y * py }} to={{ x: shot.to.x * px, y: shot.to.y * py }} />)}
                {impacts.map((impact) => <Sparks key={impact.id} x={impact.x * px} y={impact.y * py} />)}
                {kills.map((kill) => <FloatingText key={kill.id} x={Math.max(60, Math.min(field.width - 60, kill.x * px))} y={kill.y * py - 14}>{`+${kill.coins}`}</FloatingText>)}
                {manualCombo > 1 && <View pointerEvents="none" style={styles.combo}><HudChip hot label={t("game.chain", { count: manualCombo })} /></View>}
                <View pointerEvents="none" style={styles.squad}><ArcadeSquadAssist micro label={`${squadAssist.activeCount}/3`} user={user} /></View>
              </>
            )}
          </Pressable>
          <View style={styles.deck}>
            <View style={styles.row}>
              {(["rapid", "heavy", "slow"] as TowerKind[]).map((kind) => (
                <MotionPressable key={kind} accessibilityState={{ selected: selectedTower === kind }} onPress={() => setSelectedTower(kind)} style={[styles.choice, selectedTower === kind && styles.choiceOn]}>
                  <Image source={towerImage[kind]} style={styles.choiceImage} />
                  <View style={styles.choiceText}>
                    <Text numberOfLines={1} style={[styles.choiceName, selectedTower === kind && styles.dark]}>{t(`game.nest.${kind}`)}</Text>
                    <View style={styles.price}><Image source={gameArt.munt} style={styles.coin} /><Text style={[styles.choiceName, selectedTower === kind && styles.dark]}>{towerCost[kind]}</Text></View>
                  </View>
                </MotionPressable>
              ))}
            </View>
            <View style={styles.row}>
              <Action busy={cooldown(sprayCooldownUntil)} icon={sprayImage} label={t("game.nest.spray")} onPress={useBugSpray} />
              <Action busy={cooldown(stickyCooldownUntil)} icon={gameArt.web} label={t("game.nest.web")} onPress={useStickyWeb} />
              <Upgrade coins={coins} cost={tapDamageCost} label={t("game.nest.power")} level={tapDamageLevel} onPress={() => upgradeTap("damage")} />
              <Upgrade coins={coins} cost={tapSpeedCost} label={t("game.nest.speed")} level={tapSpeedLevel} onPress={() => upgradeTap("speed")} />
            </View>
          </View>
        </Shake>
      )}
      {state === "result" && result && (
        <GameResult
          facts={[{ icon: gameArt.nest, text: t("game.nest.wave", { wave: result.combo }) }, { icon: gameArt.munt, text: t("game.nest.stopped", { count: result.pickups }) }]}
          onBack={onBack}
          onRetry={start}
          ranked={ranked}
          result={result}
        />
      )}
    </GameFrame>
  );
}

function Action({ busy, icon, label, onPress }: { busy: number; icon: ImageSourcePropType; label: string; onPress: () => void }) {
  return (
    <MotionPressable accessibilityLabel={label} disabled={busy > 0} onPress={onPress} style={[styles.action, busy > 0 && styles.actionBusy]}>
      <Image resizeMode="contain" source={icon} style={styles.actionIcon} />
      <Text numberOfLines={1} style={styles.actionText}>{busy > 0 ? `${busy}s` : label}</Text>
    </MotionPressable>
  );
}

function Upgrade({ coins, cost, label, level, onPress }: { coins: number; cost: number | null; label: string; level: number; onPress: () => void }) {
  const off = !cost || coins < cost;
  return (
    <MotionPressable accessibilityLabel={`${label} ${level}`} disabled={off} onPress={onPress} style={[styles.action, off && styles.actionBusy]}>
      <View style={styles.pips}>{Array.from({ length: maxTapUpgradeLevel }, (_, index) => <View key={index} style={[styles.pip, index < level && styles.pipOn]} />)}</View>
      <Text numberOfLines={1} style={styles.actionText}>{label}</Text>
      {cost ? <View style={styles.price}><Image source={gameArt.munt} style={styles.coin} /><Text style={styles.actionText}>{cost}</Text></View> : <Text style={styles.actionText}>MAX</Text>}
    </MotionPressable>
  );
}

function TowerSlot({ coins, left, onPress, scale, selectedTower, top, tower }: { coins: number; left: number; onPress: () => void; scale: number; selectedTower: TowerKind; top: number; tower: Tower }) {
  const cost = tower.kind ? tower.level >= 4 ? null : towerUpgradeCost(tower.kind, tower.level) : towerCost[selectedTower];
  const affordable = cost !== null && coins >= cost;
  const bounce = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!tower.level) return;
    bounce.setValue(0.55);
    Animated.spring(bounce, { friction: 4, isInteraction: false, tension: 150, toValue: 1, useNativeDriver: true }).start();
  }, [bounce, tower.level]);
  return (
    <Pressable onPress={onPress} style={[styles.slot, { left: left - 40, top: top - 56 }]}>
      {tower.kind
        ? <Animated.Image source={towerImage[tower.kind]} style={{ height: 78, transform: [{ scale: bounce }, { scale: scale + (tower.level - 1) * 0.07 }], width: 78 }} />
        : <View style={[styles.empty, affordable && styles.emptyReady]}><View style={styles.plusBar} /><View style={[styles.plusBar, styles.plusUp]} /></View>}
      <View style={[styles.tag, affordable && styles.tagReady]}>
        {tower.kind ? <View style={styles.pips}>{Array.from({ length: 4 }, (_, index) => <View key={index} style={[styles.pip, index < tower.level && styles.pipOn, affordable && index < tower.level && styles.pipDark]} />)}</View> : null}
        <Text style={[styles.tagText, affordable && styles.dark]}>{cost ?? "MAX"}</Text>
      </View>
    </Pressable>
  );
}

function ShotView({ color, from, to }: { color: string; from: { x: number; y: number }; to: { x: number; y: number } }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(value, { duration: 170, easing: Easing.linear, isInteraction: false, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [value]);
  return <Animated.View pointerEvents="none" style={[styles.shot, { backgroundColor: color, opacity: value.interpolate({ inputRange: [0, 0.9, 1], outputRange: [1, 1, 0] }), shadowColor: color, transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [from.x, to.x] }) }, { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [from.y, to.y] }) }] }]} />;
}

const enemyBugs: Record<Exclude<EnemyKind, "boss">, { bugId: BugArtId; size: number }> = {
  armored: { bugId: "atlaskever", size: 62 },
  fast: { bugId: "hoornaar", size: 50 },
  healer: { bugId: "lieveheersbeestje", size: 50 },
  normal: { bugId: "houtmier", size: 50 },
  swarm: { bugId: "mug", size: 38 },
  tank: { bugId: "neushoornkever", size: 60 }
};

function EnemyView({ angle, enemy, scale, slowed }: { angle: number; enemy: Enemy; scale: number; slowed: boolean }) {
  const boss = enemy.kind === "boss";
  const { bugId, size } = enemy.kind === "boss" ? { bugId: bossBugArtId(enemy.id) as BugArtId, size: 80 } : enemyBugs[enemy.kind];
  // Side-view drawings stay upright, top-view drawings turn with the path.
  const side = bugId === "neushoornkever";
  return (
    <View style={[styles.enemy, { transform: [{ scale }] }]}>
      <View style={[styles.hpTrack, boss && styles.hpBoss]}><View style={[styles.hpFill, { transform: [{ scaleX: Math.max(0.03, enemy.hp / enemy.maxHp) }] }, boss && styles.hpFillBoss]} /></View>
      <View style={{ transform: side ? [{ scaleX: angle === 180 ? 1 : -1 }] : [{ rotate: `${angle + 90}deg` }] }}><BugArtImage bugId={bugId} fallbackVariant="beetle" size={size} /></View>
      {slowed && <Image source={gameArt.web} style={styles.stuck} />}
      {enemy.kind === "healer" && <Image source={gameArt.hart} style={styles.badge} />}
      {enemy.kind === "armored" && <Image source={gameArt.schild} style={styles.badge} />}
    </View>
  );
}

function pathAngle(progress: number): number {
  const index = Math.min(path.length - 2, Math.floor(Math.max(0, Math.min(0.999, progress)) * (path.length - 1)));
  const from = path[index];
  const to = path[index + 1];
  return to.x > from.x ? 0 : to.x < from.x ? 180 : 90;
}

function towerSpec(kind: TowerKind, level: number, enemyKind: EnemyKind, damageMultiplier = 1, fireRateMultiplier = 1) {
  if (kind === "rapid") return { cooldownMs: Math.max(230, Math.round((540 - level * 48) * fireRateMultiplier)), damage: Math.ceil(((enemyKind === "fast" || enemyKind === "swarm" ? 2 : 1) + Math.floor(level * 0.72)) * damageMultiplier), range: 21 + level * 3, slowMs: 0 };
  if (kind === "heavy") return { cooldownMs: Math.max(780, Math.round((1350 - level * 86) * fireRateMultiplier)), damage: Math.ceil(((enemyKind === "tank" || enemyKind === "boss" || enemyKind === "armored" ? 5 : 2) + level * 2) * damageMultiplier), range: 26 + level * 4, slowMs: 0 };
  return { cooldownMs: Math.max(820, Math.round((1180 - level * 66) * fireRateMultiplier)), damage: Math.ceil((1 + Math.floor(level / 2)) * damageMultiplier), range: 30 + level * 3, slowMs: enemyKind === "boss" ? 900 + level * 160 : 1400 + level * 300 };
}

function towerUpgradeCost(kind: TowerKind, level: number) {
  const base = kind === "rapid" ? 82 : kind === "slow" ? 94 : 112;
  return base + level * 72 + level * level * 16;
}

function tapUpgradeCost(kind: TapUpgradeKind, level: number) {
  return (kind === "damage" ? 58 : 46) + level * 54 + level * level * 12;
}

function manualCooldownForLevel(level: number) {
  return Math.max(360, manualCooldownMs - (level - 1) * 135);
}

function manualDamageForLevel(level: number, wave: number) {
  return 1 + Math.floor(wave / 7) + (level - 1);
}

function pickTarget(enemies: Enemy[], tower: Tower, now: number) {
  if (!tower.kind) return null;
  return enemies
    .map((enemy) => ({ enemy, pos: pointOnPath(enemy.progress), spec: towerSpec(tower.kind as TowerKind, tower.level, enemy.kind) }))
    .filter(({ pos, spec }) => distance(pos.x, pos.y, tower.x, tower.y) <= spec.range)
    .sort((a, b) => targetPriority(b.enemy, tower.kind as TowerKind, now) - targetPriority(a.enemy, tower.kind as TowerKind, now) || b.enemy.progress - a.enemy.progress)[0]?.enemy ?? null;
}

function targetPriority(enemy: Enemy, towerKind: TowerKind, now: number) {
  if (enemy.kind === "healer") return towerKind === "heavy" ? 24 : 18;
  if (towerKind === "rapid" && (enemy.kind === "fast" || enemy.kind === "swarm")) return 22;
  if (towerKind === "heavy" && (enemy.kind === "tank" || enemy.kind === "boss" || enemy.kind === "armored")) return 22;
  if (towerKind === "slow" && enemy.slowUntil <= now) return enemy.kind === "swarm" ? 20 : 14;
  return enemy.kind === "boss" ? 12 : enemy.kind === "armored" ? 10 : enemy.kind === "tank" ? 9 : enemy.kind === "fast" ? 7 : enemy.kind === "swarm" ? 6 : 4;
}

function bossBugArtId(enemyId: string) {
  const wave = Number(enemyId.split(":")[1] ?? 0);
  const bossBugIds = ["atlaskever", "herculeskever", "goliathkever", "titanus-kever", "olifantskever", "vliegend-hert"];
  return bossBugIds[Math.max(0, Math.floor((wave - 6) / 5)) % bossBugIds.length];
}

function isBossWave(wave: number) {
  return wave >= 6 && (wave - 6) % 5 === 0;
}

function bossHpForWave(wave: number) {
  const lateRamp = Math.max(0, wave - 11);
  return 46 + wave * 7 + lateRamp * 5;
}

function bossSpeedForWave(wave: number) {
  return 0.00255 + Math.min(16, wave) * 0.000075;
}

function leakDamage(kind: EnemyKind, wave: number) {
  if (kind === "boss") return wave >= 21 ? 6 : wave >= 16 ? 5 : wave >= 11 ? 4 : 3;
  if (kind === "tank" || kind === "armored") return 2;
  return 1;
}

function effectiveDamageForSource(enemyKind: EnemyKind, damage: number, source: TowerKind | "manual" | "spray") {
  if (enemyKind === "armored" && source !== "heavy") return Math.max(1, Math.floor(damage * 0.42));
  if (enemyKind === "swarm" && source === "heavy") return Math.max(1, Math.floor(damage * 0.55));
  if (enemyKind === "healer" && source === "slow") return Math.max(1, Math.floor(damage * 0.5));
  if (enemyKind === "boss" && source === "manual") return Math.max(1, Math.floor(damage * 0.55));
  return damage;
}

function coinReward(kind: EnemyKind) {
  return kind === "boss" ? 72 : kind === "tank" ? 26 : kind === "armored" ? 28 : kind === "healer" ? 24 : kind === "fast" ? 16 : kind === "swarm" ? 9 : 12;
}

function killScore(kind: EnemyKind) {
  return kind === "boss" ? 155 : kind === "tank" ? 50 : kind === "armored" ? 56 : kind === "healer" ? 52 : kind === "fast" ? 34 : kind === "swarm" ? 18 : 25;
}

function pointOnPath(progress: number) {
  const safe = Math.max(0, Math.min(0.999, progress));
  const total = path.length - 1;
  const scaled = safe * total;
  const index = Math.floor(scaled);
  const mix = scaled - index;
  const from = path[index];
  const to = path[index + 1];
  return { x: from.x + (to.x - from.x) * mix, y: from.y + (to.y - from.y) * mix };
}

function distance(ax: number, ay: number, bx: number, by: number) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

const styles = StyleSheet.create({
  above: { zIndex: 5 },
  action: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.13)", borderColor: "rgba(255,255,255,0.22)", borderRadius: 18, borderWidth: 1, flex: 1, gap: 2, justifyContent: "center", minHeight: 62, padding: 5 },
  actionBusy: { opacity: 0.5 },
  actionIcon: { height: 28, width: 28 },
  actionText: { color: "#ffffff", fontSize: 13, fontWeight: "900" },
  badge: { bottom: 2, height: 24, position: "absolute", right: 6, width: 24 },
  choice: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.13)", borderColor: "rgba(255,255,255,0.22)", borderRadius: 20, borderWidth: 1, flex: 1, flexDirection: "row", minHeight: 60, paddingRight: 6 },
  choiceImage: { height: 54, width: 50 },
  choiceName: { color: "#ffffff", fontSize: 13, fontWeight: "900" },
  choiceOn: { backgroundColor: "#ffc93a", borderColor: "#fff1b0" },
  choiceText: { flex: 1, minWidth: 0 },
  coin: { height: 15, width: 15 },
  combo: { alignSelf: "center", position: "absolute", top: 8, zIndex: 9 },
  dark: { color: "#3b2300" },
  deck: { backgroundColor: "#0b2c1f", gap: 7, padding: 9 },
  empty: { alignItems: "center", backgroundColor: "rgba(10,42,30,0.55)", borderColor: "rgba(255,255,255,0.65)", borderRadius: 22, borderStyle: "dashed", borderWidth: 2, height: 44, justifyContent: "center", marginBottom: 6, marginTop: 28, width: 44 },
  emptyReady: { backgroundColor: "rgba(255,201,58,0.55)", borderColor: "#fff1b0" },
  enemy: { alignItems: "center", height: 96, justifyContent: "center", width: 80 },
  field: { flex: 1, minHeight: 0, overflow: "hidden" },
  fieldImage: { ...StyleSheet.absoluteFillObject, height: "100%", width: "100%" },
  game: { flex: 1 },
  heroNest: { height: 170, width: 170 },
  hpBoss: { height: 9, width: 62 },
  hpFill: { backgroundColor: "#5be36f", borderRadius: 4, height: "100%", transformOrigin: "left center", width: "100%" },
  hpFillBoss: { backgroundColor: "#ff6a55" },
  hpTrack: { backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 5, height: 7, overflow: "hidden", padding: 1, width: 42 },
  hud: { flexDirection: "row", gap: 6, justifyContent: "space-between", padding: 9 },
  nest: { position: "absolute", zIndex: 4 },
  nestImage: { height: 104, width: 104 },
  pip: { backgroundColor: "rgba(255,255,255,0.3)", borderRadius: 4, height: 7, width: 7 },
  pipDark: { backgroundColor: "#3b2300" },
  pipOn: { backgroundColor: "#ffd95e" },
  pips: { flexDirection: "row", gap: 3 },
  plusBar: { backgroundColor: "#ffffff", borderRadius: 2, height: 4, width: 18 },
  plusUp: { marginTop: -4, transform: [{ rotate: "90deg" }] },
  price: { alignItems: "center", flexDirection: "row", gap: 3 },
  row: { flexDirection: "row", gap: 7 },
  shot: { borderRadius: 7, height: 13, left: -6, position: "absolute", shadowOffset: { height: 0, width: 0 }, shadowOpacity: 1, shadowRadius: 8, top: -6, width: 13, zIndex: 8 },
  slot: { alignItems: "center", position: "absolute", width: 80, zIndex: 3 },
  squad: { left: 6, position: "absolute", top: 6 },
  stuck: { height: 54, opacity: 0.85, position: "absolute", top: 26, width: 54 },
  tag: { alignItems: "center", backgroundColor: "rgba(10,42,30,0.86)", borderRadius: 12, flexDirection: "row", gap: 5, marginTop: -8, paddingHorizontal: 8, paddingVertical: 2 },
  tagReady: { backgroundColor: "#ffc93a" },
  tagText: { color: "#ffffff", fontSize: 13, fontWeight: "900" },
  zone: { height: 124, opacity: 0.8, position: "absolute", width: 124 }
});
