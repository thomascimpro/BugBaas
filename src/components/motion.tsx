import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, GestureResponderEvent, Pressable, PressableProps, StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle } from "react-native";
import type { RouteName } from "../../App";
import { OnGold } from "./AppText";
import { feelPreferences, useFeelPreferences } from "../services/feelPreferences";
import { type Season, seasonFor } from "../services/gardenTime";

// One motion language for the whole app: only transform and opacity, so it runs on the native driver.
// Small for what you do often, big for what is rare. Reduced motion turns movement into short fades.
const perspective = 900;
const staggerMs = 30;
const maxStaggeredItems = 6;
const reducedFadeMs = 120;
const largeSurfaceWidth = 250;
const easeOut = Easing.bezier(0.2, 0.8, 0.2, 1);

function useEnter(durationMs: number, index = 0, enabled = true): Animated.Value {
  const animate = enabled && index < maxStaggeredItems;
  const progress = useRef<Animated.Value | null>(null);
  if (!progress.current) progress.current = new Animated.Value(animate ? 0 : 1);
  const value = progress.current;
  useEffect(() => {
    if (!animate) return;
    const { reducedMotion } = feelPreferences();
    const animation = Animated.timing(value, {
      delay: reducedMotion ? 0 : index * staggerMs,
      duration: reducedMotion ? reducedFadeMs : durationMs,
      easing: easeOut,
      toValue: 1,
      useNativeDriver: true
    });
    animation.start();
    return () => animation.stop();
    // Entrances play once per mount.
  }, []);
  return value;
}

/** Ambient movement. Stops for calm garden, reduced motion and in the background. */
function useAmbient(createStep: (value: Animated.Value) => Animated.CompositeAnimation, iterations = -1): Animated.Value {
  const { calmGarden, foreground, reducedMotion } = useFeelPreferences();
  const still = calmGarden || reducedMotion;
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) {
      value.setValue(0);
      return;
    }
    if (!foreground) return;
    const loop = Animated.loop(createStep(value), { iterations });
    loop.start();
    return () => loop.stop();
  }, [foreground, still, value]);
  return value;
}

function breathe(durationMs: number) {
  return (value: Animated.Value) => {
    const step = (toValue: number) => Animated.timing(value, { duration: durationMs, easing: Easing.inOut(Easing.sin), isInteraction: false, toValue, useNativeDriver: true });
    return Animated.sequence([step(1), step(0)]);
  };
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type MotionPressableProps = PressableProps & {
  /** Position in a list: the item rises into place shortly after the one before it. */
  enterIndex?: number;
};

// The main colour of a button. Everything you can press that has it becomes glossy gold.
const goldBackgrounds = new Set(["#128255", "#f5c542", "#ffc93a", "#f1d36b"]);
const goldColors = ["#fff0a8", "#ffd04a", "#ffb01f"] as const;

/** Drop-in Pressable that sinks and tilts towards the finger. Large cards move less than small buttons. */
export function MotionPressable({ children, enterIndex, onPressIn, onPressOut, style, ...props }: MotionPressableProps) {
  const { reducedMotion } = useFeelPreferences();
  const nodeRef = useRef<View | null>(null);
  const [pressed, setPressed] = useState(false);
  const values = useRef<{ press: Animated.Value; tiltX: Animated.Value; tiltY: Animated.Value } | null>(null);
  if (!values.current) values.current = { press: new Animated.Value(0), tiltX: new Animated.Value(0), tiltY: new Animated.Value(0) };
  const { press, tiltX, tiltY } = values.current;
  const enter = useEnter(240, enterIndex, enterIndex !== undefined);
  const holding = useRef(false);
  const functionStyle = typeof style === "function";
  const asked = StyleSheet.flatten(functionStyle ? style({ pressed }) : style) as ViewStyle | undefined;
  const gold = typeof asked?.backgroundColor === "string" && goldBackgrounds.has(asked.backgroundColor) && typeof children !== "function";
  const flat = gold ? { ...asked, backgroundColor: "#ffb01f", borderColor: "#ffe48a", borderBottomColor: "#b8700a" } as ViewStyle : asked;
  const ownTransform = Array.isArray(flat?.transform) ? flat.transform : [];
  const ownOpacity = typeof flat?.opacity === "number" ? flat.opacity : 1;

  function springTo(value: Animated.Value, toValue: number) {
    Animated.spring(value, { friction: 9, tension: 220, toValue, useNativeDriver: true }).start();
  }

  function handlePressIn(event: GestureResponderEvent) {
    if (functionStyle) setPressed(true);
    onPressIn?.(event);
    holding.current = true;
    if (reducedMotion) {
      press.setValue(1);
      return;
    }
    const { pageX, pageY } = event.nativeEvent;
    nodeRef.current?.measure((_x, _y, width, height, left, top) => {
      if (!holding.current || !width || !height) return;
      const strength = width > largeSurfaceWidth ? 0.4 : 1;
      springTo(press, strength);
      if (!Number.isFinite(pageX) || !Number.isFinite(pageY)) return;
      springTo(tiltX, strength * Math.max(-1, Math.min(1, ((pageY - top) / height) * 2 - 1)));
      springTo(tiltY, strength * Math.max(-1, Math.min(1, ((pageX - left) / width) * 2 - 1)));
    });
  }

  function handlePressOut(event: GestureResponderEvent) {
    if (functionStyle) setPressed(false);
    onPressOut?.(event);
    holding.current = false;
    if (reducedMotion) {
      press.setValue(0);
      return;
    }
    springTo(press, 0);
    springTo(tiltX, 0);
    springTo(tiltY, 0);
  }

  const enterOpacity = enter.interpolate({ inputRange: [0, 1], outputRange: [0, ownOpacity] });
  const still = [
    flat,
    { opacity: Animated.multiply(enterOpacity, press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.85] })) }
  ];
  const moving = [
    flat,
    enterIndex !== undefined && { opacity: enterOpacity },
    {
      transform: [
        { perspective },
        ...ownTransform,
        { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
        { rotateX: tiltX.interpolate({ inputRange: [-1, 1], outputRange: ["7deg", "-7deg"] }) },
        { rotateY: tiltY.interpolate({ inputRange: [-1, 1], outputRange: ["-7deg", "7deg"] }) },
        { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) }
      ] as ViewStyle["transform"]
    }
  ];

  return (
    <AnimatedPressable
      unstable_pressDelay={60}
      {...props}
      ref={nodeRef}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={reducedMotion ? still : moving}
    >
      {gold ? (
        <OnGold.Provider value>
          <LinearGradient colors={goldColors} locations={[0, 0.45, 1]} pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: Math.max(0, (Number(flat?.borderRadius) || 0) - 1) }]} />
          {children as React.ReactNode}
        </OnGold.Provider>
      ) : children}
    </AnimatedPressable>
  );
}

/** Lets a block tip up into place, like a card being laid on the table. */
function Rise({ children, index }: { children: React.ReactNode; index: number }) {
  const { reducedMotion } = useFeelPreferences();
  const enter = useEnter(260, index);
  return (
    <Animated.View
      needsOffscreenAlphaCompositing
      style={{
        opacity: enter,
        transform: reducedMotion ? [] : [
          { perspective },
          { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
          { rotateX: enter.interpolate({ inputRange: [0, 1], outputRange: ["-8deg", "0deg"] }) }
        ]
      }}
    >
      {children}
    </Animated.View>
  );
}

const introducedScreens = new Set<string>();
const firstBlocks = 7;

/** Grows a long list over a few frames, so the screen itself opens at once. */
export function useGrowingCount(total: number, first = 8, step = 16): number {
  const [count, setCount] = useState(first);
  useEffect(() => {
    if (count >= total) return;
    const frame = requestAnimationFrame(() => setCount((current) => current + step));
    return () => cancelAnimationFrame(frame);
  }, [count, step, total]);
  return Math.min(count, total);
}

/** Arrow that turns when its section opens. */
export function Chevron({ color = "#7fe0ae", open }: { color?: string; open: boolean }) {
  const value = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    if (feelPreferences().reducedMotion) value.setValue(open ? 1 : 0);
    else Animated.spring(value, { friction: 8, tension: 140, toValue: open ? 1 : 0, useNativeDriver: true }).start();
  }, [open, value]);
  return (
    <Animated.View style={[styles.chevron, { transform: [{ rotate: value.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }) }] }]}>
      <View style={[styles.chevronMark, { borderColor: color }]} />
    </Animated.View>
  );
}

/** Staggers the blocks of a screen, but only the first time it is opened after starting the app. */
export function Stagger({ children, screen, skip = 0 }: { children: React.ReactNode; screen: string; skip?: number }) {
  const introduce = useRef(!introducedScreens.has(screen)).current;
  const [complete, setComplete] = useState(false);
  useEffect(() => {
    introducedScreens.add(screen);
    const frame = requestAnimationFrame(() => setComplete(true));
    return () => cancelAnimationFrame(frame);
  }, [screen]);
  let position = 0;
  return (
    <>
      {React.Children.map(children, (child) => {
        if (!React.isValidElement(child)) return child;
        const index = position++;
        if (!complete && index >= firstBlocks) return null;
        return index < skip || !introduce ? child : <Rise index={index - skip}>{child}</Rise>;
      })}
    </>
  );
}

/** Card inside a modal: springs forward out of the screen. */
export function PopIn({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { reducedMotion } = useFeelPreferences();
  const value = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.spring(value, { friction: 9, tension: 95, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [value]);
  return (
    <Animated.View
      style={[
        style,
        {
          transform: [
            { perspective },
            { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
            { rotateX: value.interpolate({ inputRange: [0, 1], outputRange: ["-14deg", "0deg"] }) },
            { scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.93, 1] }) }
          ]
        }
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Turns once around its axis. With `sway` it then floats for two breaths and comes to rest. */
export function Float3D({ children, sway = true, style }: { children: React.ReactNode; sway?: boolean; style?: StyleProp<ViewStyle> }) {
  const { reducedMotion } = useFeelPreferences();
  const breath = useAmbient(breathe(2400), sway ? 2 : 0);
  const turn = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.timing(turn, { duration: 800, easing: easeOut, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [turn]);
  return (
    <Animated.View
      style={[
        style,
        {
          transform: [
            { perspective: 500 },
            { translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
            { rotateY: turn.interpolate({ inputRange: [0, 1], outputRange: ["-360deg", "0deg"] }) },
            { rotateY: breath.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "20deg"] }) }
          ]
        }
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Progress bar fill that grows to its new value. Drop-in for a View with a percentage width. */
export function ProgressFill({ percent, style }: { percent: number; style?: StyleProp<ViewStyle> }) {
  const target = Math.max(0, Math.min(100, percent));
  const previous = useRef(0);
  const scale = useRef(new Animated.Value(feelPreferences().reducedMotion ? 1 : 0)).current;
  useLayoutEffect(() => {
    if (!target || feelPreferences().reducedMotion) {
      scale.setValue(1);
      previous.current = target;
      return;
    }
    scale.setValue(previous.current / target);
    previous.current = target;
    const animation = Animated.timing(scale, { delay: 100, duration: 600, easing: easeOut, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [scale, target]);
  const fill = StyleSheet.flatten(style)?.backgroundColor === "#128255" ? { backgroundColor: "#57dd86" } : null;
  return <Animated.View style={[style, fill, { transform: [{ scaleX: scale }], transformOrigin: "left center", width: `${target}%` }]} />;
}

const lastCounted = new Map<string, number>();

/** Counts from the value last shown in this session to the new one. Use inside a Text. */
export function CountUp({ id, value }: { id: string; value: number }) {
  const [shown, setShown] = useState(() => feelPreferences().reducedMotion ? value : lastCounted.get(id) ?? value);
  const current = useRef(shown);
  useEffect(() => {
    lastCounted.set(id, value);
    const from = current.current;
    if (from === value || feelPreferences().reducedMotion) {
      current.current = value;
      setShown(value);
      return;
    }
    const startedAt = Date.now();
    let frame = 0;
    const step = () => {
      const progress = Math.min(1, (Date.now() - startedAt) / 600);
      current.current = Math.round(from + (value - from) * (1 - (1 - progress) ** 3));
      setShown(current.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [id, value]);
  return <>{shown}</>;
}

/** Nudges a button that is ready to be claimed. Once, then it stays quiet. */
export function WiggleOnce({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (feelPreferences().reducedMotion) return;
    const animation = Animated.timing(value, { delay: 700, duration: 520, easing: Easing.linear, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [value]);
  return (
    <Animated.View style={[style, { transform: [{ rotate: value.interpolate({ inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1], outputRange: ["0deg", "-3deg", "3deg", "-2deg", "2deg", "0deg"] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Pops into place after a delay. Used for the rarity stars. */
export function Pop({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const { reducedMotion } = useFeelPreferences();
  const value = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.spring(value, { delay, friction: 5, tension: 160, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [delay, value]);
  return <Animated.View style={{ transform: [{ scale: value }] }}>{children}</Animated.View>;
}

/** One gleam that crosses its parent. The parent decides the size. */
export function Gleam() {
  const value = useRef(new Animated.Value(0)).current;
  const { reducedMotion } = useFeelPreferences();
  useEffect(() => {
    if (reducedMotion) return;
    const animation = Animated.timing(value, { delay: 500, duration: 800, easing: Easing.inOut(Easing.quad), toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [reducedMotion, value]);
  if (reducedMotion) return null;
  return (
    <View pointerEvents="none" style={styles.gleamFrame}>
      <Animated.View style={[styles.gleam, { transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [-90, 230] }) }, { rotate: "18deg" }] }]} />
    </View>
  );
}

/** Switch whose knob slides over. The surrounding row handles the press. */
export function SlideSwitch({ on }: { on: boolean }) {
  const value = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (feelPreferences().reducedMotion) value.setValue(on ? 1 : 0);
    else Animated.spring(value, { friction: 9, overshootClamping: true, tension: 160, toValue: on ? 1 : 0, useNativeDriver: true }).start();
  }, [on, value]);
  return (
    <View style={[styles.switch, on && styles.switchOn]}>
      <Animated.View style={[styles.knob, { transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) }] }]} />
    </View>
  );
}

/** Keeps a toast mounted while it slides away again. */
export function SlideToast<T>({ children, item, style }: { children: (item: T) => React.ReactNode; item: T | null; style?: StyleProp<ViewStyle> }) {
  const { reducedMotion } = useFeelPreferences();
  const [shown, setShown] = useState<T | null>(item);
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (item) setShown(item);
    const animation = item && !reducedMotion
      ? Animated.spring(value, { friction: 9, tension: 90, toValue: 1, useNativeDriver: true })
      : Animated.timing(value, { duration: reducedMotion ? reducedFadeMs : 180, easing: Easing.in(Easing.quad), toValue: item ? 1 : 0, useNativeDriver: true });
    animation.start(({ finished }) => {
      if (finished && !item) setShown(null);
    });
    return () => animation.stop();
  }, [item, reducedMotion, value]);
  const visible = item ?? shown;
  if (!visible) return null;
  return (
    <Animated.View
      pointerEvents={item ? "box-none" : "none"}
      style={[
        style,
        {
          opacity: value.interpolate({ extrapolate: "clamp", inputRange: [0, 1], outputRange: [0, 1] }),
          transform: [{ translateY: reducedMotion ? 0 : value.interpolate({ inputRange: [0, 1], outputRange: [-70, 0] }) }]
        }
      ]}
    >
      {children(visible)}
    </Animated.View>
  );
}

const partyColors = ["#f5c542", "#128255", "#7cc46a", "#e8713c"];

/** One burst of tumbling leaves behind a reward. Place inside a centred container. */
export function LeafBurst({ colors = partyColors, count = 18 }: { colors?: string[]; count?: number }) {
  const { reducedMotion } = useFeelPreferences();
  const [done, setDone] = useState(false);
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducedMotion) return;
    const animation = Animated.timing(value, { delay: 120, duration: 1400, easing: Easing.out(Easing.cubic), toValue: 1, useNativeDriver: true });
    animation.start(({ finished }) => { if (finished) setDone(true); });
    return () => animation.stop();
  }, [reducedMotion, value]);
  if (reducedMotion || done) return null;
  return (
    <View pointerEvents="none" style={styles.burst}>
      {Array.from({ length: count }, (_, index) => {
        const angle = (index / count) * Math.PI * 2 + (index % 3) * 0.16;
        const distance = 100 + (index % 4) * 32;
        const y = Math.sin(angle) * distance;
        const spin = `${index % 2 ? 540 : -480}deg`;
        return (
          <Animated.View
            key={index}
            style={[
              styles.leaf,
              {
                backgroundColor: colors[index % colors.length],
                height: index % 2 ? 14 : 9,
                opacity: value.interpolate({ inputRange: [0, 0.06, 0.7, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  { perspective: 500 },
                  { translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * distance] }) },
                  { translateY: value.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, y, y + 60 + (index % 5) * 14] }) },
                  { rotateX: value.interpolate({ inputRange: [0, 1], outputRange: ["0deg", spin] }) },
                  { rotateZ: value.interpolate({ inputRange: [0, 1], outputRange: ["0deg", spin] }) }
                ]
              }
            ]}
          />
        );
      })}
    </View>
  );
}

const seasonLook: Record<Season, { color: string; leaf: boolean; stretch: number }> = {
  autumn: { color: "#cf7a33", leaf: true, stretch: 1.4 },
  spring: { color: "#eab0c4", leaf: true, stretch: 1.2 },
  summer: { color: "#dcbf55", leaf: false, stretch: 1 },
  winter: { color: "#a8c6d8", leaf: false, stretch: 1 }
};

// Closer pieces are larger, faster and swing wider, which gives the garden depth.
const airPieces = [
  { delay: 0, duration: 15000, left: "3%", size: 6, swing: 10 },
  { delay: 4200, duration: 11000, left: "95%", size: 9, swing: 16 },
  { delay: 1800, duration: 13000, left: "34%", size: 7, swing: 24 },
  { delay: 6600, duration: 9500, left: "67%", size: 11, swing: 34 },
  { delay: 3000, duration: 17000, left: "97%", size: 5, swing: 8 }
] as const;

/** What falls through the garden this time of year: snow, blossom, pollen or leaves. */
export function SeasonAir() {
  const { height } = useWindowDimensions();
  const look = seasonLook[seasonFor(new Date())];
  return (
    <View pointerEvents="none" style={styles.air}>
      {airPieces.map((piece, index) => <AirPiece key={index} height={height} look={look} piece={piece} />)}
    </View>
  );
}

function AirPiece({ height, look, piece }: { height: number; look: (typeof seasonLook)[Season]; piece: (typeof airPieces)[number] }) {
  const value = useAmbient((progress) => Animated.sequence([
    Animated.delay(piece.delay),
    Animated.timing(progress, { duration: piece.duration, easing: Easing.linear, isInteraction: false, toValue: 1, useNativeDriver: true }),
    // On Android a finished native animation keeps its end value, so the way back has to be part of the loop.
    Animated.timing(progress, { duration: 0, isInteraction: false, toValue: 0, useNativeDriver: true })
  ]));
  return (
    <Animated.View
      style={{
        backgroundColor: look.color,
        borderBottomRightRadius: piece.size,
        borderTopLeftRadius: piece.size,
        borderBottomLeftRadius: look.leaf ? 1 : piece.size,
        borderTopRightRadius: look.leaf ? 1 : piece.size,
        height: piece.size * look.stretch,
        left: piece.left,
        opacity: 0.75,
        position: "absolute",
        top: -20,
        transform: [
          { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, height + 40] }) },
          { translateX: value.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -piece.swing, 0, -piece.swing, 0] }) },
          { rotate: value.interpolate({ inputRange: [0, 1], outputRange: ["0deg", look.leaf ? "720deg" : "0deg"] }) }
        ],
        width: piece.size
      }}
    />
  );
}

/** A handful of lights that share one breath: stars in winter, fireflies in summer. */
export function TwinklingLights({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const value = useAmbient(breathe(1900));
  return (
    <Animated.View style={[style, { opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0.35] }), transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }]}>
      {children}
    </Animated.View>
  );
}

const tabOrder: RouteName[] = ["home", "realBugScan", "duel", "bugdex", "leaderboard"];
const routeDepth: Partial<Record<RouteName, number>> = { bugs: 1, detail: 2, new: 2, profile: 1, settings: 1, userProfile: 1 };

type Entrance = { degrees: number; distance: number; durationMs: number };
const tabEntrance: Entrance = { degrees: 4, distance: 18, durationMs: 210 };
const deeperEntrance: Entrance = { degrees: 9, distance: 34, durationMs: 270 };

function routeEntrance(from: RouteName, to: RouteName): Entrance {
  const depthChange = (routeDepth[to] ?? 0) - (routeDepth[from] ?? 0);
  const direction = (depthChange || tabOrder.indexOf(to) - tabOrder.indexOf(from)) >= 0 ? 1 : -1;
  const entrance = depthChange ? deeperEntrance : tabEntrance;
  return { ...entrance, degrees: entrance.degrees * -direction, distance: entrance.distance * direction };
}

/** Swings the next screen in from the side it lives on: tabs follow the bar, "back" comes from the left. */
export function ScreenTransition({ children, route }: { children: React.ReactNode; route: RouteName }) {
  const current = useRef(route);
  const entrance = useRef(tabEntrance);
  if (current.current !== route) {
    entrance.current = routeEntrance(current.current, route);
    current.current = route;
  }
  // The arena measures its playing field on screen, so it only fades.
  return <EnteringScreen key={route} entrance={entrance.current} flat={route === "duel"}>{children}</EnteringScreen>;
}

function EnteringScreen({ children, entrance, flat }: { children: React.ReactNode; entrance: Entrance; flat: boolean }) {
  const { reducedMotion } = useFeelPreferences();
  const { degrees, distance, durationMs } = useRef(entrance).current;
  const enter = useEnter(durationMs);
  return (
    <Animated.View
      needsOffscreenAlphaCompositing
      style={[
        styles.screen,
        { opacity: enter },
        !flat && !reducedMotion && {
          transform: [
            { perspective },
            { translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) },
            { rotateY: enter.interpolate({ inputRange: [0, 1], outputRange: [`${degrees}deg`, "0deg"] }) }
          ]
        }
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  air: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden"
  },
  burst: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center"
  },
  chevron: {
    alignItems: "center",
    height: 24,
    justifyContent: "center",
    width: 24
  },
  chevronMark: {
    borderBottomWidth: 3,
    borderRadius: 1,
    borderRightWidth: 3,
    height: 11,
    marginTop: -5,
    transform: [{ rotate: "45deg" }],
    width: 11
  },
  gleam: {
    backgroundColor: "rgba(255,255,255,0.62)",
    bottom: -40,
    left: 0,
    position: "absolute",
    top: -40,
    width: 34
  },
  gleamFrame: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 12,
    overflow: "hidden"
  },
  knob: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    height: 24,
    width: 24
  },
  leaf: {
    borderBottomRightRadius: 8,
    borderTopLeftRadius: 8,
    position: "absolute",
    width: 9
  },
  screen: {
    flex: 1,
    minHeight: 0
  },
  switch: {
    backgroundColor: "#cfe3c8",
    borderRadius: 18,
    height: 30,
    justifyContent: "center",
    paddingHorizontal: 3,
    width: 54
  },
  switchOn: {
    backgroundColor: "#128255"
  }
});
