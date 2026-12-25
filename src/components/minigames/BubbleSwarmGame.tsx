import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, GestureResponderEvent, Image, LayoutChangeEvent, StyleSheet, View } from "react-native";
import { createArcadeSeed, loadArcadeHighScore, saveArcadeHighScore, seededNumber } from "../../services/arcadeResultService";
import { bubbleAimDirection, bubbleCellKey, bubbleCenter, bubbleColumns, bubbleDangerRow, bubbleFieldHeight, bubbleFieldWidth, bubbleNeighbors, bubblePathLength, bubbleRowHeight, bubbleShooter, connectedBubbles, sampleBubblePath, traceBubbleShot, type BubbleCell, type BubblePhase, type BubblePoint } from "../../services/bubbleField";
import { arcadeSquadAssistForUser } from "../../services/bugSquadGameBalance";
import { vibrate } from "../../services/feelPreferences";
import { useI18n } from "../../services/i18n";
import { playBugSound } from "../../services/soundService";
import { ArcadeRunResult, User } from "../../types";
import { Text } from "../AppText";
import { ArcadeSquadAssist } from "./ArcadeSquadAssist";
import { FloatingText, GameFrame, GameReady, GameResult, HudChip, Shake, Sparks, StepClock, gameArt, useGameLoop } from "./gameUi";

type Props = { onBack: () => void; onResult?: (result: ArcadeRunResult) => void; practice?: boolean; ranked?: boolean; seed?: string; user: User };
type GameState = "ready" | "result" | "running";
type BubbleKind = "bee" | "beetle" | "dragonfly" | "firefly" | "ladybug" | "moth";
type GridPower = "bomb" | "freeze";
type GridBubble = BubbleCell & { id: string; kind: BubbleKind; power?: GridPower };
type Shot = { cell: BubbleCell; kind: BubbleKind; path: BubblePoint[] };
type Leaving = { bubbles: Array<GridBubble & { dropped: boolean }>; id: number; phase: BubblePhase };

const stepMs = 50;
const maxDurationMs = 120000;
const shotSpeed = 26;
const freezeMs = 6000;
const background = require("../../../assets/garden/world_night.jpg");
const foreground = require("../../../assets/games/rand_nacht.webp");
const jar = require("../../../assets/garden/jar.png");
const bubbleImages: Record<BubbleKind, number> = {
  bee: require("../../../assets/games/bubbel_geel.webp"),
  beetle: require("../../../assets/games/bubbel_groen.webp"),
  dragonfly: require("../../../assets/games/bubbel_blauw.webp"),
  firefly: require("../../../assets/games/bubbel_roze.webp"),
  ladybug: require("../../../assets/games/bubbel_rood.webp"),
  moth: require("../../../assets/games/bubbel_paars.webp")
};
const bubbleColors: Record<BubbleKind, string> = { bee: "#ffc93a", beetle: "#5be36f", dragonfly: "#5da8ff", firefly: "#ff7fbf", ladybug: "#ff5a4d", moth: "#b27bff" };
const allKinds: BubbleKind[] = ["bee", "beetle", "dragonfly", "firefly", "ladybug", "moth"];

export function BubbleSwarmGame({ onBack, onResult, practice = false, ranked = false, seed, user }: Props) {
  const { t } = useI18n();
  const squadAssist = useMemo(() => arcadeSquadAssistForUser(user), [user.activeBugSquad]);
  const [state, setState] = useState<GameState>("ready");
  const [best, setBest] = useState(0);
  const [result, setResult] = useState<ArcadeRunResult | null>(null);
  const [field, setField] = useState({ height: 0, width: 0 });
  const [aim, setAim] = useState<BubblePoint>({ x: 0, y: -1 });
  const [shot, setShot] = useState<Shot | null>(null);
  const [leaving, setLeaving] = useState<Leaving[]>([]);
  const [popup, setPopup] = useState<{ id: number; text: string; x: number; y: number } | null>(null);
  const [, redraw] = useState(0);
  const game = useRef(newGame("preview")).current;
  const clock = useRef(new StepClock()).current;
  const flight = useRef(new Animated.Value(0)).current;
  const serial = useRef(0);

  useEffect(() => {
    let active = true;
    void loadArcadeHighScore(user.uid, "bubble_swarm").then((value) => active && setBest(value));
    return () => { active = false; };
  }, [user.uid]);

  useEffect(() => {
    if (!shot) return;
    flight.setValue(0);
    const animation = Animated.timing(flight, { duration: Math.max(140, (bubblePathLength(shot.path) / shotSpeed) * 1000), easing: Easing.linear, isInteraction: false, toValue: 1, useNativeDriver: true });
    animation.start(({ finished }) => { if (finished) landShot(shot); });
    return () => animation.stop();
  }, [shot]);

  useGameLoop(stepMs, state === "running", () => {
    const now = clock.tick(stepMs);
    if (game.over) return;
    if (now >= maxDurationMs) finish();
    else if (now >= game.nextRowAt && !game.shooting) pushRow();
  }, () => {
    const second = Math.ceil((game.nextRowAt - clock.now()) / 1000);
    if (second !== game.shownSecond) {
      game.shownSecond = second;
      redraw((value) => value + 1);
    }
  });

  const unit = Math.min(field.width / bubbleFieldWidth, field.height / bubbleFieldHeight);
  const originX = (field.width - unit * bubbleFieldWidth) / 2;
  const originY = Math.max(0, (field.height - unit * bubbleFieldHeight) / 2);
  const frozenSeconds = Math.max(0, Math.ceil((game.freezeUntil - clock.now()) / 1000));
  const rowSeconds = Math.max(0, Math.ceil((game.nextRowAt - clock.now()) / 1000));
  const elapsed = clock.now();
  const preview = state === "running" && !shot ? traceBubbleShot(game.board, aim, game.phase) : null;

  function start() {
    const runSeed = seed ?? createArcadeSeed("bubble_swarm", `${user.uid}:${Date.now()}`);
    Object.assign(game, newGame(runSeed));
    clock.restart();
    setAim({ x: 0, y: -1 });
    setShot(null);
    setLeaving([]);
    setPopup(null);
    setResult(null);
    setState("running");
    playBugSound("arcade_start");
  }

  function pushRow() {
    const now = clock.now();
    const count = activeKindCount(now);
    const incoming: GridBubble[] = Array.from({ length: bubbleColumns }, (_, col) => {
      game.serial += 1;
      return { col, id: `row-${game.serial}`, kind: allKinds[Math.floor(seededNumber(game.seed, game.serial * 7) * count)], power: incomingPower(game.seed, game.serial), row: 0 };
    });
    game.phase = game.phase ? 0 : 1;
    game.board = [...incoming, ...game.board.map((bubble) => ({ ...bubble, row: bubble.row + 1 }))];
    game.misses = 0;
    game.combo = 0;
    game.pushes += 1;
    game.nextRowAt = now + rowDelay(now);
    playBugSound("arcade_hit");
    if (game.board.some((bubble) => bubble.row >= bubbleDangerRow)) finish();
    redraw((value) => value + 1);
  }

  function aimAt(event: GestureResponderEvent) {
    if (state !== "running" || !unit) return;
    const { locationX, locationY } = event.nativeEvent;
    setAim(bubbleAimDirection({ x: (locationX - originX) / unit, y: (locationY - originY) / unit }));
  }

  function shoot(event: GestureResponderEvent) {
    if (state !== "running" || game.shooting || game.over || !unit) return;
    const { locationX, locationY } = event.nativeEvent;
    const direction = bubbleAimDirection({ x: (locationX - originX) / unit, y: (locationY - originY) / unit });
    setAim(direction);
    game.shooting = true;
    setShot({ ...traceBubbleShot(game.board, direction, game.phase), kind: game.current });
    playBugSound("arcade_tap");
  }

  function landShot(landed: Shot) {
    if (game.over) return;
    const now = clock.now();
    game.serial += 1;
    const placed: GridBubble = { ...landed.cell, id: `shot-${game.serial}`, kind: landed.kind };
    const board = [...game.board, placed];
    const cluster = connectedBubbles(board, [placed], game.phase, (bubble) => bubble.kind === landed.kind);
    if (cluster.length >= 3) popCluster(board, cluster, placed);
    else {
      game.board = board;
      game.combo = 0;
      game.misses += 1;
      playBugSound("arcade_build");
    }
    game.shots += 1;
    game.current = game.next;
    game.next = shotKind(game.seed, game.shots + 1, now);
    game.shooting = false;
    setShot(null);
    if (game.board.some((bubble) => bubble.row >= bubbleDangerRow)) finish();
    else if (!game.board.length || game.misses >= missLimit(now)) pushRow();
    redraw((value) => value + 1);
  }

  function popCluster(board: GridBubble[], cluster: GridBubble[], placed: GridBubble) {
    const popped = new Set(cluster);
    const blasted = new Set(cluster.filter((bubble) => bubble.power === "bomb").flatMap((bubble) => bubbleNeighbors(bubble, game.phase).map(bubbleCellKey)));
    board.forEach((bubble) => { if (blasted.has(bubbleCellKey(bubble))) popped.add(bubble); });
    const left = board.filter((bubble) => !popped.has(bubble));
    const held = new Set(connectedBubbles(left, left.filter((bubble) => bubble.row === 0), game.phase));
    const dropped = left.filter((bubble) => !held.has(bubble));
    if ([...popped].some((bubble) => bubble.power === "freeze")) {
      game.freezeUntil = Math.max(game.freezeUntil, clock.now()) + freezeMs;
      game.nextRowAt = Math.max(game.nextRowAt, clock.now()) + freezeMs;
    }
    game.board = [...held];
    game.combo += 1;
    game.maxCombo = Math.max(game.maxCombo, game.combo);
    game.misses = Math.max(0, game.misses - 1);
    const gained = popped.size * 35 + dropped.length * 60 + (game.combo - 1) * 45;
    game.score += gained;
    game.cleared += popped.size + dropped.length;
    const id = serial.current += 1;
    const center = bubbleCenter(placed, game.phase);
    setLeaving((current) => [...current.slice(-2), { bubbles: [...[...popped].map((bubble) => ({ ...bubble, dropped: false })), ...dropped.map((bubble) => ({ ...bubble, dropped: true }))], id, phase: game.phase }]);
    setPopup({ id, text: game.combo > 1 ? `+${gained}  x${game.combo}` : `+${gained}`, x: originX + center.x * unit, y: originY + center.y * unit });
    setTimeout(() => setLeaving((current) => current.filter((group) => group.id !== id)), 720);
    vibrate("success");
    playBugSound(blasted.size ? "arcade_hit" : "arcade_pickup");
  }

  function finish() {
    if (game.over) return;
    game.over = true;
    const score = Math.min(50000, Math.max(1, Math.round(game.score + game.cleared * 4 + game.maxCombo * 30)));
    playBugSound("arcade_finish");
    void (practice ? Promise.resolve(best) : saveArcadeHighScore(user.uid, "bubble_swarm", score)).then((highScore) => {
      const nextResult: ArcadeRunResult = { combo: game.maxCombo, durationMs: Math.min(maxDurationMs, clock.now()), hits: game.shots, localHighScore: highScore, mode: "bubble_swarm", pickups: game.cleared, score, streak: game.maxCombo, timestamp: new Date().toISOString() };
      if (!practice) setBest(highScore);
      setResult(nextResult);
      setState("result");
      onResult?.(nextResult);
    });
  }

  const place = (point: BubblePoint) => ({ left: originX + (point.x - 0.5) * unit, top: originY + (point.y - 0.5) * unit });
  const lowest = game.board.reduce((row, bubble) => Math.max(row, bubble.row), 0);

  return (
    <GameFrame best={best} onBack={onBack} practice={practice} state={state} title={t("arcade.bubbleSwarm.title")}>
      {state === "ready" && (
        <GameReady
          background={background}
          hero={<View style={styles.heroRow}>{(["ladybug", "bee", "moth"] as BubbleKind[]).map((kind, index) => <Image key={kind} source={bubbleImages[kind]} style={[styles.heroBubble, index === 1 && styles.heroRaised]} />)}</View>}
          onStart={start}
          testID="bubble-swarm-start"
          tips={[{ icon: bubbleImages.ladybug, text: t("game.bubble.tip1") }, { icon: gameArt.bom, text: t("game.bubble.tip2") }, { icon: gameArt.ijs, text: t("game.bubble.tip3") }]}
          title={t("game.bubble.goal")}
        />
      )}
      {state === "running" && (
        <Shake hits={game.pushes} style={styles.game}>
          <Image fadeDuration={0} resizeMode="cover" source={background} style={styles.background} />
          <LinearGradient colors={["rgba(3,18,30,0.72)", "rgba(3,18,30,0.5)", "rgba(3,18,30,0.1)"]} style={StyleSheet.absoluteFill} />
          <View style={styles.hud}>
            <HudChip icon={gameArt.munt} label={String(game.score)} />
            <HudChip hot={game.combo > 1} label={game.combo > 1 ? t("game.chain", { count: game.combo }) : t("game.bubble.misses", { count: Math.max(0, missLimit(elapsed) - game.misses) })} />
            <HudChip hot={frozenSeconds > 0 || rowSeconds <= 3} icon={frozenSeconds > 0 ? gameArt.ijs : undefined} label={t("game.bubble.row", { seconds: rowSeconds })} />
          </View>
          <View
            accessibilityLabel={t("arcade.bubbleSwarm.title")}
            onLayout={(event: LayoutChangeEvent) => setField({ height: event.nativeEvent.layout.height, width: event.nativeEvent.layout.width })}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={aimAt}
            onResponderMove={aimAt}
            onResponderRelease={shoot}
            onResponderTerminationRequest={() => false}
            onStartShouldSetResponder={() => true}
            style={styles.field}
            testID="bubble-swarm-playfield"
          >
            {unit > 0 && (
              // Nothing inside may catch the finger, or the aim would jump to the coordinates of that child.
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <View style={[styles.danger, lowest >= bubbleDangerRow - 2 && styles.dangerNear, { top: originY + (bubbleDangerRow * bubbleRowHeight) * unit }]} />
                {preview && sampleBubblePath(preview.path, 0.55).map((point, index) => {
                  const size = Math.max(5, 11 - index * 0.35);
                  return <View key={index} style={[styles.aimDot, { backgroundColor: bubbleColors[game.current], borderRadius: size, height: size, left: originX + point.x * unit - size / 2, opacity: Math.max(0.35, 1 - index * 0.035), top: originY + point.y * unit - size / 2, width: size }]} />;
                })}
                {preview && <View style={[styles.ghost, place(bubbleCenter(preview.cell, game.phase)), { borderColor: bubbleColors[game.current], borderRadius: unit, height: unit, width: unit }]} />}
                {game.board.map((bubble) => <Bubble key={bubble.id} bubble={bubble} place={place(bubbleCenter(bubble, game.phase))} size={unit} />)}
                {leaving.flatMap((group) => group.bubbles.map((bubble, index) => <LeavingBubble key={`${group.id}-${bubble.id}`} bubble={bubble} delay={bubble.dropped ? 60 + index * 12 : index * 26} place={place(bubbleCenter(bubble, group.phase))} size={unit} />))}
                {leaving.slice(-1).map((group) => { const at = bubbleCenter(group.bubbles[0], group.phase); return <Sparks key={group.id} color={bubbleColors[group.bubbles[0].kind]} count={12} reach={unit * 1.9} x={originX + at.x * unit} y={originY + at.y * unit} />; })}
                {popup && <FloatingText key={popup.id} x={popup.x} y={popup.y}>{popup.text}</FloatingText>}
                <Image fadeDuration={0} resizeMode="stretch" source={foreground} style={[styles.foreground, { height: field.width * 0.377, width: field.width }]} />
                <Image source={jar} style={{ height: unit * 1.95, left: originX + (bubbleShooter.x - 0.84) * unit, position: "absolute", top: originY + (bubbleShooter.y - 0.95) * unit, width: unit * 1.68 }} />
                {!shot && <ReadyBubble key={`${game.shots}`} kind={game.current} place={place(bubbleShooter)} size={unit} />}
                <View style={[styles.next, { left: originX + unit * 0.35, top: originY + (bubbleShooter.y - 0.55) * unit }]}>
                  <Image source={bubbleImages[game.next]} style={{ height: unit * 0.8, width: unit * 0.8 }} />
                  <Text style={styles.nextText}>{t("game.next")}</Text>
                </View>
                {shot && <FlyingBubble flight={flight} kind={shot.kind} path={shot.path} place={place(bubbleShooter)} unit={unit} />}
              </View>
            )}
            <View pointerEvents="none" style={styles.squad}><ArcadeSquadAssist compact label={`${squadAssist.activeCount}/3`} user={user} /></View>
          </View>
        </Shake>
      )}
      {state === "result" && result && (
        <GameResult
          background={background}
          facts={[{ icon: bubbleImages.bee, text: t("game.bubble.cleared", { count: result.pickups }) }, { icon: gameArt.bliksem, text: t("game.chain", { count: result.combo }) }]}
          onBack={onBack}
          onRetry={start}
          ranked={ranked}
          result={result}
        />
      )}
    </GameFrame>
  );
}

const Bubble = React.memo(function Bubble({ bubble, place, size }: { bubble: GridBubble; place: { left: number; top: number }; size: number }) {
  const position = useRef(new Animated.ValueXY({ x: place.left, y: bubble.id.startsWith("row") ? place.top - size : place.top })).current;
  const scale = useRef(new Animated.Value(bubble.id.startsWith("shot") ? 1.18 : 1)).current;
  useEffect(() => {
    Animated.spring(scale, { friction: 4, isInteraction: false, tension: 190, toValue: 1, useNativeDriver: true }).start();
  }, [scale]);
  useEffect(() => {
    const animation = Animated.timing(position, { duration: 240, easing: Easing.out(Easing.cubic), isInteraction: false, toValue: { x: place.left, y: place.top }, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [place.left, place.top, position]);
  return (
    <Animated.View style={[styles.bubble, { height: size, transform: [{ translateX: position.x }, { translateY: position.y }, { scale }], width: size }]}>
      <Image fadeDuration={0} source={bubbleImages[bubble.kind]} style={styles.fill} />
      {bubble.power && <Image source={bubble.power === "bomb" ? gameArt.bom : gameArt.ijs} style={[styles.power, { height: size * 0.6, width: size * 0.6 }]} />}
    </Animated.View>
  );
}, (before, after) => before.bubble.id === after.bubble.id && before.size === after.size && before.place.left === after.place.left && before.place.top === after.place.top);

/** Popped bubbles burst, loose ones fall out of the tree. */
function LeavingBubble({ bubble, delay, place, size }: { bubble: GridBubble & { dropped: boolean }; delay: number; place: { left: number; top: number }; size: number }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(value, { delay, duration: bubble.dropped ? 560 : 190, easing: bubble.dropped ? Easing.in(Easing.quad) : Easing.out(Easing.quad), isInteraction: false, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [bubble.dropped, delay, value]);
  return (
    <Animated.View
      style={[styles.bubble, {
        height: size,
        left: place.left,
        opacity: value.interpolate({ inputRange: [0, bubble.dropped ? 0.8 : 0.4, 1], outputRange: [1, 1, 0] }),
        top: place.top,
        transform: bubble.dropped
          ? [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, size * 7] }) }, { rotate: value.interpolate({ inputRange: [0, 1], outputRange: ["0deg", bubble.col % 2 ? "160deg" : "-160deg"] }) }]
          : [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
        width: size
      }]}
    >
      <Image fadeDuration={0} source={bubbleImages[bubble.kind]} style={styles.fill} />
    </Animated.View>
  );
}

function ReadyBubble({ kind, place, size }: { kind: BubbleKind; place: { left: number; top: number }; size: number }) {
  const value = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    Animated.spring(value, { friction: 5, isInteraction: false, tension: 170, toValue: 1, useNativeDriver: true }).start();
  }, [value]);
  return <Animated.Image fadeDuration={0} source={bubbleImages[kind]} style={[styles.bubble, place, { height: size, transform: [{ scale: value }], width: size }]} />;
}

function FlyingBubble({ flight, kind, path, place, unit }: { flight: Animated.Value; kind: BubbleKind; path: BubblePoint[]; place: { left: number; top: number }; unit: number }) {
  const total = Math.max(0.001, bubblePathLength(path));
  let travelled = 0;
  const inputRange = path.map((point, index) => {
    if (index) travelled += Math.max(0.0001, Math.hypot(point.x - path[index - 1].x, point.y - path[index - 1].y));
    return travelled / total;
  });
  const along = (axis: "x" | "y") => flight.interpolate({ extrapolate: "clamp", inputRange, outputRange: path.map((point) => (point[axis] - path[0][axis]) * unit) });
  return <Animated.Image fadeDuration={0} source={bubbleImages[kind]} style={[styles.bubble, place, { height: unit, transform: [{ translateX: along("x") }, { translateY: along("y") }], width: unit }]} />;
}

function newGame(seed: string) {
  return {
    board: initialBoard(seed), cleared: 0, combo: 0, current: shotKind(seed, 0, 0), freezeUntil: 0, maxCombo: 0, misses: 0, next: shotKind(seed, 1, 0), nextRowAt: rowDelay(0),
    over: false, phase: 0 as BubblePhase, pushes: 0, score: 0, seed, serial: 100, shooting: false, shots: 0, shownSecond: 0
  };
}

function initialBoard(seed: string): GridBubble[] {
  return Array.from({ length: 4 * bubbleColumns }, (_, index) => {
    const row = Math.floor(index / bubbleColumns);
    const col = index % bubbleColumns;
    const kind = allKinds[(col + row * 2 + Math.floor(seededNumber(seed, index) * 2)) % 4];
    const power: GridPower | undefined = row === 2 && col === Math.floor(seededNumber(seed, 810) * bubbleColumns) ? "bomb" : row === 3 && col === Math.floor(seededNumber(seed, 820) * bubbleColumns) ? "freeze" : undefined;
    return { col, id: `initial-${row}-${col}`, kind, power, row };
  });
}

function shotKind(seed: string, shot: number, elapsed: number): BubbleKind {
  return allKinds[Math.floor(seededNumber(seed, 500 + shot * 11) * activeKindCount(elapsed))];
}

function incomingPower(seed: string, serial: number): GridPower | undefined {
  const roll = seededNumber(seed, 1100 + serial * 13);
  return roll > 0.965 ? "bomb" : roll > 0.93 ? "freeze" : undefined;
}

function activeKindCount(elapsed: number): number {
  return elapsed >= 55000 ? 6 : elapsed >= 28000 ? 5 : 4;
}

function rowDelay(elapsed: number): number {
  return Math.max(4500, 8000 - Math.floor(elapsed / 20000) * 700);
}

function missLimit(elapsed: number): number {
  return elapsed >= 80000 ? 3 : elapsed >= 45000 ? 4 : 5;
}

const styles = StyleSheet.create({
  aimDot: { position: "absolute" },
  background: { ...StyleSheet.absoluteFillObject, height: "100%", width: "100%" },
  bubble: { left: 0, position: "absolute", top: 0 },
  danger: { borderColor: "rgba(255,120,100,0.55)", borderStyle: "dashed", borderTopWidth: 3, height: 0, left: 14, position: "absolute", right: 14 },
  dangerNear: { borderColor: "#ff5a4d" },
  field: { flex: 1, overflow: "hidden" },
  fill: { height: "100%", width: "100%" },
  foreground: { bottom: 0, left: 0, position: "absolute" },
  game: { flex: 1, overflow: "hidden" },
  ghost: { backgroundColor: "rgba(255,255,255,0.12)", borderWidth: 3, position: "absolute" },
  heroBubble: { height: 92, width: 92 },
  heroRaised: { marginTop: -26 },
  heroRow: { flexDirection: "row", gap: 6 },
  hud: { flexDirection: "row", gap: 7, justifyContent: "space-between", padding: 10, zIndex: 5 },
  next: { alignItems: "center", backgroundColor: "rgba(10,42,30,0.86)", borderColor: "rgba(255,255,255,0.22)", borderRadius: 18, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 5, position: "absolute" },
  nextText: { color: "#ffffff", fontSize: 12, fontWeight: "900" },
  power: { alignSelf: "center", position: "absolute", top: "20%" },
  squad: { bottom: 8, position: "absolute", right: 8 }
});
