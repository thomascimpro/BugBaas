import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, GestureResponderEvent, Image, LayoutChangeEvent, Platform, StyleSheet, View } from "react-native";
import { createArcadeSeed, loadArcadeHighScore, saveArcadeHighScore } from "../../services/arcadeResultService";
import { arcadeSquadAssistForUser } from "../../services/bugSquadGameBalance";
import { createTowerGame, pressTower, releaseTower, stepTower, towerChainLeft, towerCharge, towerDurationMs, towerFinalScore, towerPlayerHalfHeight, towerStepMs, type TowerDirection, type TowerEvent, type TowerGame, type TowerPickup, type TowerPlatform } from "../../services/bugTowerEngine";
import { vibrate } from "../../services/feelPreferences";
import { useI18n } from "../../services/i18n";
import { playBugSound } from "../../services/soundService";
import { ArcadeRunResult, User } from "../../types";
import { Text } from "../AppText";
import { ArcadeSquadAssist } from "./ArcadeSquadAssist";
import { FloatingText, GameFrame, GameReady, GameResult, HudChip, Sparks, gameArt, useGameLoop } from "./gameUi";

type Props = { onBack: () => void; onResult?: (result: ArcadeRunResult) => void; practice?: boolean; ranked?: boolean; seed?: string; user: User };
type GameState = "ready" | "result" | "running";
type Flash = { color: string; id: number; text?: string; x: number; y: number };

const beetleSheet = require("../../../assets/minigames/bug-tower/bug-tower-beetle.png");
const farGarden = require("../../../assets/garden/world_day_soft.jpg");
const floorsPerWorld = 100;
const worlds = [
  { image: require("../../../assets/games/klim_dag.webp"), key: "game.tower.world1", planks: [require("../../../assets/games/plank_hout_kort.webp"), require("../../../assets/games/plank_hout_midden.webp"), require("../../../assets/games/plank_hout_lang.webp")], sky: ["#58b9ee", "#c4ebf5", "#e8f3b8"] },
  { image: require("../../../assets/games/klim_gloed.webp"), key: "game.tower.world2", planks: [require("../../../assets/games/plank_zwam_kort.webp"), require("../../../assets/games/plank_zwam_midden.webp"), require("../../../assets/games/plank_zwam_lang.webp")], sky: ["#5a2a6b", "#e8623d", "#ffc05c"] },
  { image: require("../../../assets/games/klim_nacht.webp"), key: "game.tower.world3", planks: [require("../../../assets/games/plank_honing_kort.webp"), require("../../../assets/games/plank_honing_midden.webp"), require("../../../assets/games/plank_honing_lang.webp")], sky: ["#07132e", "#12345a", "#1f5b5b"] },
  { image: require("../../../assets/games/klim_wolk.webp"), key: "game.tower.world4", planks: [require("../../../assets/games/plank_wolk_kort.webp"), require("../../../assets/games/plank_wolk_midden.webp"), require("../../../assets/games/plank_wolk_lang.webp")], sky: ["#2f86df", "#7cc4f7", "#d9f0ff"] },
  { image: require("../../../assets/games/klim_ster.webp"), key: "game.tower.world5", planks: [require("../../../assets/games/plank_ster_kort.webp"), require("../../../assets/games/plank_ster_midden.webp"), require("../../../assets/games/plank_ster_lang.webp")], sky: ["#0b0630", "#3a1173", "#a13c9a"] }
] as const;
const pickupArt: Record<TowerPickup["kind"], number> = { coin: gameArt.munt, rocket: gameArt.raket, spring: gameArt.veer };
const eventSounds: Partial<Record<TowerEvent, Parameters<typeof playBugSound>[0]>> = { chain: "arcade_pickup", coin: "arcade_pickup", jump: "arcade_tap", newFloor: "arcade_build", over: "arcade_finish", rocket: "arcade_build", skip: "arcade_pickup", spring: "arcade_pickup" };
// The values are set every frame; on the phone they go straight to the screen without a new render.
const frameValue = (value: number) => new Animated.Value(value, { useNativeDriver: Platform.OS !== "web" });
const worldFor = (floor: number) => worlds[Math.floor(floor / floorsPerWorld) % worlds.length];
const holdStyle = Platform.OS === "web" ? ({ cursor: "pointer", touchAction: "none", userSelect: "none" } as object) : undefined;

export function BugTowerGame({ onBack, onResult, practice = false, ranked = false, seed, user }: Props) {
  const { t } = useI18n();
  const squadAssist = useMemo(() => arcadeSquadAssistForUser(user), [user.activeBugSquad]);
  const [state, setState] = useState<GameState>("ready");
  const [best, setBest] = useState(0);
  const [result, setResult] = useState<ArcadeRunResult | null>(null);
  const [field, setField] = useState({ height: 0, width: 0 });
  const [held, setHeld] = useState<TowerDirection>(0);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [, redraw] = useState(0);
  const gameRef = useRef<TowerGame>(createTowerGame("preview"));
  const shownRef = useRef("");
  const flashId = useRef(0);
  const drift = useRef(new Map<string, Animated.Value>()).current;
  const values = useRef({ camera: frameValue(0), charge: frameValue(0), far: frameValue(0), spin: frameValue(0), trees: frameValue(0), x: frameValue(0), y: frameValue(0) }).current;
  const spriteScale = Math.min(1.35, Math.max(0.85, field.width / 390));

  useEffect(() => {
    let active = true;
    void loadArcadeHighScore(user.uid, "bug_tower").then((value) => active && setBest(value));
    return () => { active = false; };
  }, [user.uid]);

  useEffect(() => {
    if (Platform.OS !== "web" || state !== "running") return;
    const direction = (event: KeyboardEvent) => event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    const down = (event: KeyboardEvent) => { if (!event.repeat) hold(direction(event)); };
    const up = (event: KeyboardEvent) => { if (direction(event) === gameRef.current.input) hold(0); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [state]);

  useGameLoop(towerStepMs, state === "running" && field.height > 0, () => stepTower(gameRef.current), draw);

  function start() {
    gameRef.current = createTowerGame(seed ?? createArcadeSeed("bug_tower", `${user.uid}:${Date.now()}`));
    drift.clear();
    shownRef.current = "";
    setHeld(0);
    setFlash(null);
    setResult(null);
    setState("running");
    playBugSound("arcade_start");
  }

  function draw() {
    const game = gameRef.current;
    const px = field.width / 100;
    const py = field.height / 100;
    const treeSize = field.width * 2;
    values.camera.setValue(game.camera * py);
    values.trees.setValue((game.camera * py * 0.7) % treeSize);
    values.far.setValue(Math.min(field.height * 0.35, game.camera * py * 0.02));
    values.x.setValue(game.player.x * px);
    values.y.setValue((game.player.y + towerPlayerHalfHeight) * py);
    values.spin.setValue(game.player.spinAngle);
    values.charge.setValue(Math.max(0.001, towerCharge(game)));
    for (const platform of game.platforms) if (platform.drift) driftValue(platform).setValue(platform.x * px);
    for (const event of game.events.splice(0)) handle(event, game);
    const shown = `${game.platforms[0]?.id}|${game.nextFloor}|${game.pickups.length}|${game.floor}|${game.combo}|${Math.floor(game.score / 5)}|${game.springReady}|${playerFrame(game)}|${game.rocketUntil > game.time}|${towerChainLeft(game) > 0}|${Math.ceil((towerDurationMs - game.time) / 1000)}`;
    if (shown !== shownRef.current) {
      shownRef.current = shown;
      redraw((value) => value + 1);
    }
  }

  function driftValue(platform: TowerPlatform): Animated.Value {
    let value = drift.get(platform.id);
    if (!value) {
      value = frameValue((platform.x * field.width) / 100);
      drift.set(platform.id, value);
    }
    return value;
  }

  function handle(event: TowerEvent, game: TowerGame) {
    const sound = eventSounds[event];
    if (sound) playBugSound(sound);
    if (event === "over") {
      finish(game);
      return;
    }
    const at = { x: (game.player.x * field.width) / 100, y: ((game.player.y + 2) * field.height) / 100 };
    const show = (color: string, text?: string) => setFlash({ color, id: flashId.current += 1, text, ...at });
    if (event === "coin") show("#ffd95e", "+45");
    if (event === "spring") show("#ff7a5c", "+100");
    if (event === "rocket") show("#ffffff", t("game.tower.rocket"));
    if (event === "chain") show("#7fe0ae", t("game.tower.flip"));
    if (event === "skip") {
      show("#ffd95e", `x${game.combo}`);
      vibrate("success");
    }
  }

  function hold(direction: TowerDirection) {
    if (state !== "running" || gameRef.current.input === direction) return;
    if (direction) pressTower(gameRef.current, direction);
    else releaseTower(gameRef.current);
    setHeld(direction);
  }

  // One layer follows the finger, so sliding a little never counts as letting go.
  const follow = (event: GestureResponderEvent) => hold(event.nativeEvent.locationX < field.width / 2 ? -1 : 1);

  function finish(game: TowerGame) {
    const score = towerFinalScore(game);
    void (practice ? Promise.resolve(best) : saveArcadeHighScore(user.uid, "bug_tower", score)).then((highScore) => {
      const nextResult: ArcadeRunResult = { combo: game.maxCombo, durationMs: game.time, hits: 1, localHighScore: highScore, mode: "bug_tower", pickups: game.coins, score, streak: game.floor, timestamp: new Date().toISOString() };
      if (!practice) setBest(highScore);
      setResult(nextResult);
      setState("result");
      onResult?.(nextResult);
    });
  }

  const game = gameRef.current;
  const world = worldFor(game.floor);
  const chainOpen = towerChainLeft(game) > 0;
  const rocket = game.rocketUntil > game.time;
  const treeSize = field.width * 2;

  return (
    <GameFrame best={best} onBack={onBack} practice={practice} state={state} title={t("arcade.bugTower.title")}>
      {state === "ready" && (
        <GameReady
          hero={<Beetle frame={3} scale={2} />}
          onStart={start}
          testID="bug-tower-start"
          tips={[{ icon: gameArt.bliksem, text: t("game.tower.tip1") }, { icon: gameArt.veer, text: t("game.tower.tip2") }, { icon: gameArt.raket, text: t("game.tower.tip3") }]}
          title={t("game.tower.goal")}
        />
      )}
      {state === "running" && (
        <View style={styles.game}>
          <LinearGradient colors={[...world.sky]} style={StyleSheet.absoluteFill} />
          {field.width > 0 && (
            <>
              {world === worlds[0] && <Animated.Image fadeDuration={0} source={farGarden} style={[styles.far, { height: field.height * 1.25, transform: [{ translateY: values.far }], width: field.width }]} />}
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: values.trees }] }]}>
                {Array.from({ length: Math.ceil(field.height / treeSize) + 1 }, (_, index) => <Image key={index} fadeDuration={0} source={world.image} style={{ height: treeSize + 0.6, left: 0, position: "absolute", top: (index - 1) * treeSize, width: field.width }} />)}
              </Animated.View>
            </>
          )}
          <View style={styles.hud}>
            <HudChip icon={gameArt.munt} label={String(Math.floor(game.score))} />
            <HudChip hot={game.combo > 0} label={game.combo > 0 ? t("game.chain", { count: game.combo }) : t(world.key)} />
            <HudChip label={t("game.tower.floor", { floor: game.floor })} />
          </View>
          <View onLayout={(event: LayoutChangeEvent) => setField({ height: event.nativeEvent.layout.height, width: event.nativeEvent.layout.width })} style={styles.field}>
            {field.height > 0 && (
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: values.camera }] }]}>
                  {game.platforms.map((platform) => <Plank key={platform.id} height={field.height} left={platform.drift || drift.has(platform.id) ? driftValue(platform) : null} platform={platform} top={platform.y - game.camera} width={field.width} />)}
                  {game.pickups.map((pickup) => <Pickup key={pickup.id} kind={pickup.kind} left={(pickup.x * field.width) / 100} top={((pickup.y - game.camera) * field.height) / 100} />)}
                </Animated.View>
                <Animated.View style={[styles.player, { transform: [{ translateX: values.x }, { translateY: values.y }] }]}>
                  <Animated.View style={{ bottom: -4, position: "absolute", transform: [{ rotate: values.spin.interpolate({ inputRange: [-36000, 36000], outputRange: ["-36000deg", "36000deg"] }) }] }}>
                    <Beetle frame={playerFrame(game)} scale={spriteScale} />
                  </Animated.View>
                  {rocket && <Image source={gameArt.raket} style={styles.rocket} />}
                  {chainOpen && <View style={styles.chain}><Text style={styles.chainText}>{t("game.tower.tapNow")}</Text></View>}
                </Animated.View>
                {flash && <Sparks key={flash.id} color={flash.color} x={flash.x} y={flash.y} />}
                {flash?.text ? <FloatingText key={`t${flash.id}`} color={flash.color} x={Math.min(field.width - 70, Math.max(70, flash.x))} y={flash.y - 40}>{flash.text}</FloatingText> : null}
              </View>
            )}
            <View pointerEvents="none" style={styles.squad}><ArcadeSquadAssist compact label={`${squadAssist.activeCount}/3`} user={user} /></View>
            <View pointerEvents="none" style={styles.controls}>
              <Arrow held={held === -1} side={-1} />
              <View style={[styles.meter, game.springReady && styles.meterReady]}>
                <Text style={styles.meterText}>{game.springReady ? t("game.tower.mega") : t("game.tower.power")}</Text>
                <View style={styles.track}><Animated.View style={[styles.fill, { transform: [{ scaleX: values.charge }], transformOrigin: "left center" }]} /></View>
              </View>
              <Arrow held={held === 1} side={1} />
            </View>
            <View
              accessibilityLabel={t("game.tower.tip1")}
              onMoveShouldSetResponder={() => true}
              onResponderGrant={follow}
              onResponderMove={follow}
              onResponderRelease={() => hold(0)}
              onResponderTerminate={() => hold(0)}
              onResponderTerminationRequest={() => false}
              onStartShouldSetResponder={() => true}
              style={[StyleSheet.absoluteFill, holdStyle]}
              testID="bug-tower-control"
            />
          </View>
        </View>
      )}
      {state === "result" && result && (
        <GameResult
          facts={[{ icon: gameArt.veer, text: t("game.tower.floor", { floor: result.streak }) }, { icon: gameArt.munt, text: t("game.coins", { count: result.pickups }) }, { icon: gameArt.bliksem, text: t("game.chain", { count: result.combo }) }]}
          onBack={onBack}
          onRetry={start}
          ranked={ranked}
          result={result}
        />
      )}
    </GameFrame>
  );
}

const Plank = React.memo(function Plank({ height, left, platform, top, width }: { height: number; left: Animated.Value | null; platform: TowerPlatform; top: number; width: number }) {
  const wide = (platform.width * width) / 100;
  const planks = worldFor(platform.floor).planks;
  const image = planks[wide > 175 ? 2 : wide > 92 ? 1 : 0];
  const thick = wide > 175 ? 30 : wide > 92 ? 32 : 34;
  return (
    <Animated.View style={[styles.plank, { top: (top * height) / 100 - 5, transform: [{ translateX: left ?? (platform.x * width) / 100 }], width: wide }]}>
      <Image fadeDuration={0} resizeMode="stretch" source={image} style={{ height: thick, width: wide }} />
      {platform.floor > 0 && platform.floor % 10 === 0 && <View style={styles.sign}><Text style={styles.signText}>{platform.floor}</Text></View>}
    </Animated.View>
  );
}, (before, after) => before.platform.id === after.platform.id && before.left === after.left && before.width === after.width && before.height === after.height && Math.abs(before.top - after.top) < 0.01);

function Pickup({ kind, left, top }: { kind: TowerPickup["kind"]; left: number; top: number }) {
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const step = (toValue: number) => Animated.timing(float, { duration: 700, isInteraction: false, toValue, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [float]);
  const size = kind === "coin" ? 34 : 48;
  return <Animated.Image source={pickupArt[kind]} style={{ height: size, left: left - size / 2, position: "absolute", top: top - size / 2, transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [3, -5] }) }], width: size }} />;
}

function Arrow({ held, side }: { held: boolean; side: -1 | 1 }) {
  return (
    <View style={[styles.arrow, held && styles.arrowHeld]}>
      <View style={[styles.arrowMark, held && styles.arrowMarkHeld, { transform: [{ rotate: side < 0 ? "135deg" : "-45deg" }], marginLeft: side < 0 ? 8 : -8 }]} />
    </View>
  );
}

function Beetle({ frame, scale }: { frame: number; scale: number }) {
  const width = 64 * scale;
  const row = Math.floor(frame / 3);
  return (
    <View style={{ height: 72 * scale, overflow: "hidden", width }}>
      <Image fadeDuration={0} source={beetleSheet} style={{ height: width * 3, left: -(frame % 3) * width, position: "absolute", top: -row * width * 1.5 - (frame === 5 ? 4 : 10) * scale, width: width * 3 }} />
    </View>
  );
}

function playerFrame({ player }: TowerGame): number {
  if (!player.grounded) return player.vy < 0 ? 3 : 4;
  if (Math.abs(player.vx) > 0.12) return player.vx < 0 ? 1 : 2;
  return 0;
}

const styles = StyleSheet.create({
  arrow: { alignItems: "center", backgroundColor: "rgba(10,42,30,0.62)", borderColor: "rgba(255,255,255,0.35)", borderRadius: 36, borderWidth: 2, height: 72, justifyContent: "center", width: 72 },
  arrowHeld: { backgroundColor: "#ffc93a", borderColor: "#fff1b0", transform: [{ scale: 0.92 }] },
  arrowMark: { borderBottomWidth: 6, borderColor: "#ffffff", borderRadius: 3, borderRightWidth: 6, height: 24, width: 24 },
  arrowMarkHeld: { borderColor: "#3b2300" },
  chain: { alignItems: "center", backgroundColor: "#ffc93a", borderColor: "#ffffff", borderRadius: 18, borderWidth: 3, bottom: 78, left: -50, paddingVertical: 5, position: "absolute", width: 100 },
  chainText: { color: "#3b2300", fontSize: 18, fontWeight: "900" },
  controls: { alignItems: "center", bottom: 14, flexDirection: "row", justifyContent: "space-between", left: 14, position: "absolute", right: 14 },
  far: { left: 0, opacity: 0.55, position: "absolute", top: -40 },
  field: { flex: 1, overflow: "hidden" },
  fill: { backgroundColor: "#ffc93a", borderRadius: 7, height: 12, width: "100%" },
  game: { flex: 1, overflow: "hidden" },
  hud: { flexDirection: "row", gap: 7, justifyContent: "space-between", padding: 10, zIndex: 5 },
  meter: { backgroundColor: "rgba(10,42,30,0.8)", borderColor: "rgba(255,255,255,0.3)", borderRadius: 20, borderWidth: 1, flex: 1, gap: 5, marginHorizontal: 12, padding: 10 },
  meterReady: { borderColor: "#ffc93a", borderWidth: 3 },
  meterText: { color: "#ffffff", fontSize: 13, fontWeight: "900", textAlign: "center" },
  plank: { left: 0, position: "absolute" },
  player: { alignItems: "center", height: 0, left: 0, position: "absolute", top: 0, width: 0 },
  rocket: { bottom: 26, height: 64, left: -56, position: "absolute", width: 64 },
  sign: { alignSelf: "center", backgroundColor: "rgba(10,42,30,0.86)", borderRadius: 10, marginTop: -8, minWidth: 40, paddingHorizontal: 8, paddingVertical: 2 },
  signText: { color: "#ffe27a", fontSize: 13, fontWeight: "900", textAlign: "center" },
  squad: { position: "absolute", right: 8, top: 4 },
  track: { backgroundColor: "rgba(0,0,0,0.4)", borderRadius: 7, height: 12, overflow: "hidden" }
});
