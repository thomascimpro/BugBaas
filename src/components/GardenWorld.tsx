import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Animated, AppState, Easing, Image, StyleSheet, View } from "react-native";
import type { RouteName } from "../../App";
import { useFeelPreferences } from "../services/feelPreferences";
import { dayPartFor } from "../services/gardenTime";
import { coverWorld, type WorldFrame } from "../services/gardenWorldLayout";

// One 3D garden lies behind the whole app. Changing tabs is flying to another place in that garden.
const pictures = {
  day: { sharp: require("../../assets/garden/world_day.jpg"), soft: require("../../assets/garden/world_day_soft.jpg"), stage: require("../../assets/garden/stage_day.jpg") },
  night: { sharp: require("../../assets/garden/world_night.jpg"), soft: require("../../assets/garden/world_night_soft.jpg"), stage: require("../../assets/garden/stage_night.jpg") }
} as const;

type Place = { dim: number; soft: number; stage?: "clock" | "night"; x: number; y: number; zoom: number };

const overview: Place = { dim: 0, soft: 0, x: 0.5, y: 0.5, zoom: 1 };
const places: Record<RouteName | "login", Place> = {
  bugdex: { dim: 0.32, soft: 0.85, x: 0.2, y: 0.52, zoom: 2.5 },
  bugs: { dim: 0.3, soft: 0.8, x: 0.12, y: 0.64, zoom: 2.2 },
  detail: { dim: 0.36, soft: 0.95, x: 0.12, y: 0.64, zoom: 2.8 },
  duel: { dim: 0.12, soft: 0, stage: "night", x: 0.74, y: 0.38, zoom: 2.6 },
  home: overview,
  leaderboard: { dim: 0.22, soft: 0.8, x: 0.2, y: 0.71, zoom: 2.3 },
  login: { dim: 0.1, soft: 0.25, x: 0.5, y: 0.52, zoom: 1.12 },
  new: { dim: 0.36, soft: 0.95, x: 0.5, y: 0.8, zoom: 2.2 },
  profile: { dim: 0.08, soft: 0, stage: "clock", x: 0.5, y: 0.4, zoom: 1.6 },
  realBugScan: { dim: 0.24, soft: 0.7, x: 0.83, y: 0.645, zoom: 2.4 },
  settings: { dim: 0.34, soft: 0.9, x: 0.74, y: 0.4, zoom: 2.3 },
  userProfile: { dim: 0.08, soft: 0, stage: "clock", x: 0.5, y: 0.4, zoom: 1.6 }
};

const flightMs = 760;

export const gardenIcons = {
  arena: require("../../assets/garden/icon_arena.png"),
  bugdex: require("../../assets/garden/icon_bugdex.png"),
  home: require("../../assets/garden/icon_home.png"),
  scan: require("../../assets/garden/icon_scan.png"),
  top: require("../../assets/garden/icon_top.png")
} as const;

type GardenSize = { height: number; width: number };
let gardenSize: GardenSize = { height: 0, width: 0 };
const sizeListeners = new Set<(size: GardenSize) => void>();

/** Size of the garden behind the app, so signs can stand on the buildings. */
export function useGardenSize(): GardenSize {
  const [size, setSize] = useState(gardenSize);
  useEffect(() => {
    setSize(gardenSize);
    sizeListeners.add(setSize);
    return () => { sizeListeners.delete(setSize); };
  }, []);
  return size;
}

/** Position of the scroll on Home; the garden drifts along and blurs behind the cards. */
export const homeScroll = new Animated.Value(0);

export function isGardenNight(date = new Date()): boolean {
  const part = dayPartFor(date);
  return part === "evening" || part === "night";
}

/** Follows the real clock, also when the app was in the background for hours. */
export function useGardenNight(): boolean {
  const [night, setNight] = useState(isGardenNight);
  useEffect(() => {
    const check = () => setNight(isGardenNight());
    const timer = setInterval(check, 60000);
    const subscription = AppState.addEventListener("change", check);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  return night;
}

export function GardenWorld({ route }: { route: RouteName | "login" }) {
  const night = useGardenNight();
  const { reducedMotion } = useFeelPreferences();
  const [size, setSize] = useState({ height: 0, width: 0 });
  const place = places[route];
  const values = useRef({ dim: new Animated.Value(place.dim), soft: new Animated.Value(place.soft), stage: new Animated.Value(place.stage ? 1 : 0), x: new Animated.Value(0), y: new Animated.Value(0), zoom: new Animated.Value(place.zoom) }).current;
  const placed = useRef(false);
  const frame = coverWorld(size);
  const camera = cameraFor(place, frame, size);

  useEffect(() => {
    if (!size.width) return;
    const targets = { dim: place.dim, soft: place.soft, stage: place.stage ? 1 : 0, x: camera.x, y: camera.y, zoom: place.zoom };
    const keys = Object.keys(targets) as Array<keyof typeof targets>;
    if (!placed.current || reducedMotion) {
      placed.current = true;
      keys.forEach((key) => values[key].setValue(targets[key]));
      return;
    }
    const flight = Animated.parallel(keys.map((key) => Animated.timing(values[key], { duration: key === "stage" ? 420 : flightMs, easing: Easing.bezier(0.5, 0, 0.12, 1), isInteraction: false, toValue: targets[key], useNativeDriver: true })));
    flight.start();
    return () => flight.stop();
  }, [camera.x, camera.y, place, reducedMotion, size.width, values]);

  function measured(next: GardenSize) {
    gardenSize = next;
    setSize(next);
    sizeListeners.forEach((listener) => listener(next));
  }

  const picture = night ? pictures.night : pictures.day;
  const scrolled = route === "home";
  const drift = homeScroll.interpolate({ extrapolate: "clamp", inputRange: [0, 600], outputRange: [1, 1.14] });
  const scrollSoft = homeScroll.interpolate({ extrapolate: "clamp", inputRange: [40, 420], outputRange: [0, 0.9] });
  const scrollDim = homeScroll.interpolate({ extrapolate: "clamp", inputRange: [40, 420], outputRange: [0, 0.3] });
  const world = { height: frame.height, left: 0, position: "absolute" as const, top: 0, width: frame.width };

  return (
    <View onLayout={(event) => measured({ height: event.nativeEvent.layout.height, width: event.nativeEvent.layout.width })} pointerEvents="none" style={styles.fill}>
      {size.width > 0 && (
        <Animated.View style={[StyleSheet.absoluteFill, scrolled && { transform: [{ scale: drift }] }]}>
          <Animated.View style={{ ...world, transform: [{ translateX: values.x }, { translateY: values.y }, { scale: values.zoom }], transformOrigin: "left top" }}>
            <Image fadeDuration={0} source={picture.sharp} style={world} />
            <Animated.Image fadeDuration={0} source={picture.soft} style={[world, { opacity: values.soft }]} />
            {scrolled && <Animated.Image fadeDuration={0} source={picture.soft} style={[world, { opacity: scrollSoft }]} />}
          </Animated.View>
        </Animated.View>
      )}
      <Animated.View style={[styles.fill, { opacity: values.stage, transform: [{ scale: values.stage.interpolate({ inputRange: [0, 1], outputRange: [1.3, 1] }) }] }]}>
        <Image fadeDuration={0} resizeMode="cover" source={places[route].stage === "night" ? pictures.night.stage : picture.stage} style={styles.cover} />
      </Animated.View>
      <Animated.View style={[styles.fill, styles.shade, { opacity: values.dim }]} />
      {scrolled && <Animated.View style={[styles.fill, styles.shade, { opacity: scrollDim }]} />}
      <LinearGradient colors={["rgba(3,26,16,0.62)", "rgba(3,26,16,0)", "rgba(3,26,16,0)", "rgba(3,26,16,0.7)"]} locations={[0, 0.22, 0.66, 1]} style={styles.fill} />
      <Motes night={night} />
    </View>
  );
}

function cameraFor(place: Place, frame: WorldFrame, size: { height: number; width: number }) {
  const hold = (value: number, room: number) => Math.min(0, Math.max(-Math.max(0, room), value));
  if (place.zoom === 1) return { x: frame.left, y: frame.top };
  return {
    x: hold(size.width / 2 - place.x * frame.width * place.zoom, frame.width * place.zoom - size.width),
    y: hold(size.height * 0.45 - place.y * frame.height * place.zoom, frame.height * place.zoom - size.height)
  };
}

const motes = [
  { delay: 0, left: "12%", ms: 6200, size: 4, top: "62%" }, { delay: 1400, left: "78%", ms: 7400, size: 5, top: "70%" }, { delay: 2600, left: "46%", ms: 5600, size: 3, top: "52%" },
  { delay: 600, left: "90%", ms: 8200, size: 4, top: "44%" }, { delay: 3400, left: "28%", ms: 6800, size: 5, top: "80%" }, { delay: 2000, left: "62%", ms: 7800, size: 3, top: "86%" }
] as const;

/** Pollen by day, fireflies at night. */
function Motes({ night }: { night: boolean }) {
  const { calmGarden, foreground, reducedMotion } = useFeelPreferences();
  if (calmGarden || reducedMotion || !foreground) return null;
  return <>{motes.map((mote) => <Mote key={mote.left} mote={mote} night={night} />)}</>;
}

function Mote({ mote, night }: { mote: (typeof motes)[number]; night: boolean }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(mote.delay),
      Animated.timing(value, { duration: mote.ms, easing: Easing.inOut(Easing.sin), isInteraction: false, toValue: 1, useNativeDriver: true }),
      Animated.timing(value, { duration: 0, isInteraction: false, toValue: 0, useNativeDriver: true })
    ]));
    loop.start();
    return () => loop.stop();
  }, [mote, value]);
  const size = mote.size + (night ? 2 : 0);
  return (
    <Animated.View style={[styles.mote, { borderRadius: size, height: size, left: mote.left, opacity: value.interpolate({ inputRange: [0, 0.2, 0.7, 1], outputRange: [0, 0.95, 0.8, 0] }), top: mote.top, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, -150] }) }, { translateX: value.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 24, -8] }) }], width: size }]} />
  );
}

/** Same stage as the arena and the profile, for windows that show one bug. */
export function StagePicture({ night }: { night?: boolean }) {
  const clock = useGardenNight();
  return <Image fadeDuration={0} resizeMode="cover" source={night ?? clock ? pictures.night.stage : pictures.day.stage} style={styles.cover} />;
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFillObject, height: "100%", width: "100%" },
  fill: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  mote: { backgroundColor: "#fff3b0", elevation: 0, position: "absolute", shadowColor: "#ffdc5a", shadowOffset: { height: 0, width: 0 }, shadowOpacity: 1, shadowRadius: 6 },
  shade: { backgroundColor: "#06231a" }
});
