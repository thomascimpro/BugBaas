import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Animated, AppState, BackHandler, Easing, Image, ImageSourcePropType, Platform, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { feelPreferences } from "../../services/feelPreferences";
import { useI18n } from "../../services/i18n";
import { ArcadeRunResult } from "../../types";
import { Text } from "../AppText";
import { useGardenNight } from "../GardenWorld";
import { CountUp, LeafBurst, MotionPressable, Pop, PopIn } from "../motion";

// Everything the arena games share: one look, one clock and one way to win, lose and leave.
const gardenDay = require("../../../assets/garden/world_day.jpg");
const gardenNight = require("../../../assets/garden/world_night.jpg");

export const gameArt = {
  bliksem: require("../../../assets/games/bliksem.webp"),
  bom: require("../../../assets/games/bom.webp"),
  doorn: require("../../../assets/games/doorn.webp"),
  edelsteen: require("../../../assets/games/edelsteen.webp"),
  hart: require("../../../assets/games/hart.webp"),
  ijs: require("../../../assets/games/ijs.webp"),
  magneet: require("../../../assets/games/magneet.webp"),
  munt: require("../../../assets/games/munt.webp"),
  nectar: require("../../../assets/games/nectar.webp"),
  nest: require("../../../assets/games/nest.webp"),
  raket: require("../../../assets/games/raket.webp"),
  regen: require("../../../assets/games/regen.webp"),
  schild: require("../../../assets/games/schild.webp"),
  stuifmeel: require("../../../assets/games/stuifmeel.webp"),
  torenSnel: require("../../../assets/games/toren_snel.webp"),
  torenWeb: require("../../../assets/games/toren_web.webp"),
  torenZwaar: require("../../../assets/games/toren_zwaar.webp"),
  veer: require("../../../assets/games/veer.webp"),
  web: require("../../../assets/games/web.webp")
} as const;

const maxCatchUpSteps = 5;

/** Runs the rules in equal steps, however fast the phone draws. Pauses while the app is in the background. */
export function useGameLoop(stepMs: number, running: boolean, step: () => void, afterSteps?: () => void): void {
  const stepRef = useRef(step);
  const afterRef = useRef(afterSteps);
  stepRef.current = step;
  afterRef.current = afterSteps;
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = 0;
    let behind = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (last) behind += Math.min(now - last, stepMs * maxCatchUpSteps);
      last = now;
      let steps = 0;
      while (behind >= stepMs && steps < maxCatchUpSteps) {
        behind -= stepMs;
        steps += 1;
        stepRef.current();
      }
      if (steps) afterRef.current?.();
    };
    frame = requestAnimationFrame(draw);
    const subscription = AppState.addEventListener("change", () => { last = 0; });
    return () => {
      cancelAnimationFrame(frame);
      subscription.remove();
    };
  }, [running, stepMs]);
}

/** Game time that only moves while steps are played. */
export class StepClock {
  private time = 0;
  now(): number { return this.time; }
  restart(): number {
    this.time = 0;
    return 0;
  }
  tick(stepMs: number): number {
    this.time += stepMs;
    return this.time;
  }
}

/** Moves its children fluently to a new spot between two steps of the game. */
export function Glider({ children, ms, style, x, y }: { children?: React.ReactNode; ms: number; style?: StyleProp<ViewStyle>; x: number; y: number }) {
  const position = useRef(new Animated.ValueXY({ x, y })).current;
  useEffect(() => {
    const animation = Animated.timing(position, { duration: ms, easing: Easing.linear, isInteraction: false, toValue: { x, y }, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [ms, position, x, y]);
  return <Animated.View pointerEvents="none" style={[styles.glider, style, { transform: [{ translateX: position.x }, { translateY: position.y }] }]}>{children}</Animated.View>;
}

/** Endless background. `size` is the length of one tile, `durationMs` the time it takes to pass by. */
export function ScrollingTile({ direction, durationMs, height, size, source, style, width }: { direction: "down" | "left"; durationMs: number; height: number; size: number; source: ImageSourcePropType; style?: StyleProp<ViewStyle>; width: number }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!size) return;
    let active = true;
    let current: Animated.CompositeAnimation | null = null;
    const pass = (from: number) => {
      value.setValue(from);
      current = Animated.timing(value, { duration: durationMs * (1 - from), easing: Easing.linear, isInteraction: false, toValue: 1, useNativeDriver: true });
      current.start(({ finished }) => { if (finished && active) pass(0); });
    };
    value.stopAnimation((from) => { if (active) pass(from >= 1 ? 0 : from); });
    return () => {
      active = false;
      current?.stop();
    };
  }, [durationMs, size, value]);
  if (!size) return null;
  const count = Math.ceil((direction === "down" ? height : width) / size) + 1;
  const move = value.interpolate({ inputRange: [0, 1], outputRange: direction === "down" ? [-size, 0] : [0, -size] });
  return (
    <Animated.View pointerEvents="none" style={[styles.tiles, style, { transform: [direction === "down" ? { translateY: move } : { translateX: move }] }]}>
      {Array.from({ length: count }, (_, index) => (
        <Image key={index} fadeDuration={0} resizeMode="stretch" source={source} style={direction === "down" ? { height: size + 0.6, left: 0, position: "absolute", top: index * size, width } : { bottom: 0, height, left: index * size, position: "absolute", width: size + 0.6 }} />
      ))}
    </Animated.View>
  );
}

/** Small explosion of light dots at one spot. Give it a new key for every hit. */
export function Sparks({ color = "#ffd95e", count = 9, reach = 46, x, y }: { color?: string; count?: number; reach?: number; x: number; y: number }) {
  const value = useRef(new Animated.Value(0)).current;
  const calm = feelPreferences().reducedMotion;
  useEffect(() => {
    const animation = Animated.timing(value, { duration: 460, easing: Easing.out(Easing.quad), isInteraction: false, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [value]);
  const opacity = value.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.9, 0] });
  return (
    <View pointerEvents="none" style={[styles.sparks, { left: x, top: y }]}>
      <Animated.View style={[styles.sparkRing, { borderColor: color, opacity, transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1.25] }) }] }]} />
      {!calm && Array.from({ length: count }, (_, index) => {
        const angle = (index / count) * Math.PI * 2 + (index % 2) * 0.3;
        const far = reach * (index % 3 ? 1 : 0.65);
        return <Animated.View key={index} style={[styles.spark, { backgroundColor: index % 3 ? color : "#ffffff", opacity, transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * far] }) }, { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * far] }) }, { scale: value.interpolate({ inputRange: [0, 1], outputRange: [1.3, 0.3] }) }] }]} />;
      })}
    </View>
  );
}

/** Text that jumps up and fades away: +35, Combo, Raak. */
export function FloatingText({ color = "#ffe27a", children, x, y }: { children: React.ReactNode; color?: string; x: number; y: number }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(value, { duration: 850, easing: Easing.out(Easing.cubic), isInteraction: false, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [value]);
  return (
    <Animated.View pointerEvents="none" style={[styles.floating, { left: x - 80, opacity: value.interpolate({ inputRange: [0, 0.65, 1], outputRange: [1, 1, 0] }), top: y - 20, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, -46] }) }, { scale: value.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.5, 1.15, 1] }) }] }]}>
      <Text style={[styles.floatingText, { color }]}>{children}</Text>
    </Animated.View>
  );
}

/** Shakes its children when `hits` goes up. */
export function Shake({ children, hits, style }: { children: React.ReactNode; hits: number; style?: StyleProp<ViewStyle> }) {
  const value = useRef(new Animated.Value(0)).current;
  const previous = useRef(hits);
  useEffect(() => {
    const more = hits > previous.current;
    previous.current = hits;
    if (!more || feelPreferences().reducedMotion) return;
    value.setValue(0);
    Animated.timing(value, { duration: 320, easing: Easing.linear, isInteraction: false, toValue: 1, useNativeDriver: true }).start();
  }, [hits, value]);
  return <Animated.View style={[style, { transform: [{ translateX: value.interpolate({ inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1], outputRange: [0, -9, 8, -6, 4, 0] }) }] }]}>{children}</Animated.View>;
}

export function Hearts({ current, max }: { current: number; max: number }) {
  return (
    <View accessibilityLabel={`${Math.max(0, current)}/${max}`} style={styles.hearts}>
      {Array.from({ length: max }, (_, index) => <Image key={index} source={gameArt.hart} style={[styles.heart, index >= current && styles.heartGone]} />)}
    </View>
  );
}

export function HudChip({ children, hot = false, icon, label }: { children?: React.ReactNode; hot?: boolean; icon?: ImageSourcePropType; label?: string }) {
  return (
    <View style={[styles.chip, hot && styles.chipHot]}>
      {icon ? <Image source={icon} style={styles.chipIcon} /> : null}
      {label ? <Text numberOfLines={1} style={[styles.chipText, hot && styles.chipTextHot]}>{label}</Text> : null}
      {children}
    </View>
  );
}

type FrameProps = { best: number; children: React.ReactNode; onBack: () => void; practice: boolean; state: "ready" | "result" | "running"; title: string };

/** Title bar and way out. A run that counts cannot be left halfway. */
export function GameFrame({ best, children, onBack, practice, state, title }: FrameProps) {
  const { t } = useI18n();
  const canLeave = practice || state === "result";
  const leave = useRef(() => undefined as void);
  leave.current = () => {
    if (!canLeave) return;
    if (state !== "running" || Platform.OS === "web") {
      onBack();
      return;
    }
    Alert.alert(t("arcade.exitTitle"), t("arcade.exitBody"), [{ style: "cancel", text: t("common.cancel") }, { onPress: onBack, style: "destructive", text: t("game.leave") }]);
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      leave.current();
      return true;
    });
    return () => subscription.remove();
  }, []);
  return (
    <View style={styles.frame}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text numberOfLines={1} style={styles.title}>{title}</Text>
          <Text style={styles.best}>{t("game.best", { score: best })}</Text>
        </View>
        {canLeave && (
          <MotionPressable accessibilityLabel={t("common.close")} hitSlop={8} onPress={() => leave.current()} style={styles.close}>
            <View style={[styles.closeBar, { transform: [{ rotate: "45deg" }] }]} />
            <View style={[styles.closeBar, styles.closeBarOver, { transform: [{ rotate: "-45deg" }] }]} />
          </MotionPressable>
        )}
      </View>
      {children}
    </View>
  );
}

export type GameTip = { icon: ImageSourcePropType; text: string };

export function GameReady({ background, hero, onStart, testID, tips, title }: { background?: ImageSourcePropType; hero: React.ReactNode; onStart: () => void; testID?: string; tips: GameTip[]; title: string }) {
  const garden = useGardenNight() ? gardenNight : gardenDay;
  const { t } = useI18n();
  return (
    <View style={styles.stage}>
      <Image fadeDuration={0} resizeMode="cover" source={background ?? garden} style={styles.cover} />
      <LinearGradient colors={["rgba(4,26,17,0.15)", "rgba(4,26,17,0.75)"]} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={styles.stageContent} showsVerticalScrollIndicator={false}>
        <View style={styles.heroSlot}>{hero}</View>
        <PopIn style={styles.panel}>
          <Text style={styles.panelTitle}>{title}</Text>
          {tips.map((tip) => (
            <View key={tip.text} style={styles.tip}>
              <Image source={tip.icon} style={styles.tipIcon} />
              <Text style={styles.tipText}>{tip.text}</Text>
            </View>
          ))}
          <MotionPressable accessibilityRole="button" onPress={onStart} style={styles.primary} testID={testID}>
            <Text style={styles.primaryText}>{t("game.start")}</Text>
          </MotionPressable>
        </PopIn>
      </ScrollView>
    </View>
  );
}

export function GameResult({ background, facts, onBack, onRetry, ranked, result }: { background?: ImageSourcePropType; facts: GameTip[]; onBack: () => void; onRetry: () => void; ranked: boolean; result: ArcadeRunResult }) {
  const garden = useGardenNight() ? gardenNight : gardenDay;
  const { t } = useI18n();
  const record = result.score > 0 && result.score === result.localHighScore;
  return (
    <View style={styles.stage}>
      <Image fadeDuration={0} resizeMode="cover" source={background ?? garden} style={styles.cover} />
      <LinearGradient colors={["rgba(4,26,17,0.35)", "rgba(4,26,17,0.8)"]} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={[styles.stageContent, styles.resultContent]} showsVerticalScrollIndicator={false}>
        <PopIn style={styles.panel}>
          <View style={styles.burst}><LeafBurst colors={["#ffd23f", "#ff6a3d", "#ffffff", "#3ddc84", "#5da8ff"]} count={record ? 30 : 16} /></View>
          <Text style={styles.resultLabel}>{record ? t("game.record") : t("game.done")}</Text>
          <FreshCount value={result.score} />
          <Text style={[styles.best, styles.bestResult]}>{t("game.best", { score: result.localHighScore })}</Text>
          <View style={styles.facts}>
            {facts.map((fact, index) => (
              <Pop key={fact.text} delay={300 + index * 120}>
                <View style={styles.fact}><Image source={fact.icon} style={styles.factIcon} /><Text style={styles.factText}>{fact.text}</Text></View>
              </Pop>
            ))}
          </View>
          {!ranked && <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.primary}><Text style={styles.primaryText}>{t("game.again")}</Text></MotionPressable>}
          <MotionPressable accessibilityRole="button" onPress={onBack} style={ranked ? styles.primary : styles.secondary}><Text style={ranked ? styles.primaryText : styles.secondaryText}>{t("arcade.backToArcade")}</Text></MotionPressable>
        </PopIn>
      </ScrollView>
    </View>
  );
}

let countSerial = 0;

function FreshCount({ value }: { value: number }) {
  const id = useRef(`game-result-${countSerial += 1}`).current;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setShown(value), 250);
    return () => clearTimeout(timer);
  }, [value]);
  return <Text style={styles.score}><CountUp id={id} value={shown} /></Text>;
}

const styles = StyleSheet.create({
  bestResult: { fontSize: 15, textAlign: "center" },
  best: { color: "#cfe6d6", fontSize: 13, fontWeight: "800" },
  burst: { alignItems: "center", alignSelf: "center", height: 1, justifyContent: "center", width: 1 },
  chip: { alignItems: "center", backgroundColor: "rgba(10,42,30,0.86)", borderColor: "rgba(255,255,255,0.22)", borderRadius: 18, borderWidth: 1, flexDirection: "row", flexShrink: 1, gap: 5, minHeight: 36, paddingHorizontal: 10 },
  chipHot: { backgroundColor: "#ffc93a", borderColor: "#fff1b0" },
  chipIcon: { height: 22, width: 22 },
  chipText: { color: "#ffffff", fontSize: 15, fontWeight: "900" },
  chipTextHot: { color: "#3b2300" },
  close: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.14)", borderColor: "rgba(255,255,255,0.3)", borderRadius: 22, borderWidth: 1, height: 44, justifyContent: "center", width: 44 },
  closeBar: { backgroundColor: "#ffffff", borderRadius: 2, height: 4, width: 20 },
  closeBarOver: { marginTop: -4 },
  cover: { ...StyleSheet.absoluteFillObject, height: "100%", width: "100%" },
  fact: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 18, gap: 2, minWidth: 86, padding: 10 },
  factIcon: { height: 34, width: 34 },
  factText: { color: "#ffffff", fontSize: 13, fontWeight: "800", textAlign: "center" },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center", marginVertical: 14 },
  floating: { alignItems: "center", position: "absolute", width: 160, zIndex: 30 },
  floatingText: { fontSize: 26, fontWeight: "900", textShadowColor: "rgba(0,24,12,0.75)", textShadowOffset: { height: 2, width: 0 }, textShadowRadius: 5 },
  frame: { backgroundColor: "#0b2c1f", flex: 1 },
  glider: { left: 0, position: "absolute", top: 0 },
  header: { alignItems: "center", backgroundColor: "#0b2c1f", flexDirection: "row", gap: 10, justifyContent: "space-between", minHeight: 62, paddingHorizontal: 16, paddingVertical: 8 },
  headerText: { flex: 1 },
  heart: { height: 20, width: 20 },
  heartGone: { opacity: 0.22 },
  hearts: { flexDirection: "row", gap: 2 },
  heroSlot: { alignItems: "center", justifyContent: "center", minHeight: 150, paddingBottom: 10 },
  panel: { backgroundColor: "rgba(12,46,33,0.95)", borderColor: "rgba(255,255,255,0.24)", borderRadius: 30, borderWidth: 1, padding: 18 },
  panelTitle: { color: "#ffffff", fontSize: 28, fontWeight: "900", marginBottom: 10, textAlign: "center" },
  primary: { alignItems: "center", backgroundColor: "#ffc93a", borderRadius: 26, justifyContent: "center", marginTop: 14, minHeight: 58, paddingHorizontal: 18 },
  primaryText: { color: "#3b2300", fontSize: 21, fontWeight: "900" },
  resultContent: { justifyContent: "center" },
  resultLabel: { color: "#ffe27a", fontSize: 22, fontWeight: "900", textAlign: "center" },
  score: { color: "#ffffff", fontSize: 64, fontWeight: "900", textAlign: "center" },
  secondary: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.14)", borderRadius: 24, justifyContent: "center", marginTop: 10, minHeight: 52 },
  secondaryText: { color: "#ffffff", fontSize: 17, fontWeight: "900" },
  spark: { borderRadius: 5, height: 10, marginLeft: -5, marginTop: -5, position: "absolute", width: 10 },
  sparkRing: { borderRadius: 40, borderWidth: 4, height: 80, marginLeft: -40, marginTop: -40, position: "absolute", width: 80 },
  sparks: { height: 0, position: "absolute", width: 0, zIndex: 20 },
  stage: { flex: 1, overflow: "hidden" },
  stageContent: { flexGrow: 1, justifyContent: "flex-end", padding: 16, paddingBottom: 26 },
  tiles: { ...StyleSheet.absoluteFillObject },
  tip: { alignItems: "center", flexDirection: "row", gap: 12, paddingVertical: 5 },
  tipIcon: { height: 38, width: 38 },
  tipText: { color: "#ffffff", flex: 1, fontSize: 15, fontWeight: "700", lineHeight: 20 },
  title: { color: "#ffffff", fontSize: 25, fontWeight: "900" }
});
