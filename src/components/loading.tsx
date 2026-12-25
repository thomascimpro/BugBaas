import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleProp, StyleSheet, TextStyle, View, ViewStyle } from "react-native";
import { useFeelPreferences } from "../services/feelPreferences";
import { Text } from "./AppText";
import { BugArtImage } from "./BugArtImage";

function useLoop(durationMs: number, pingPong: boolean): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const step = (toValue: number, duration: number) => Animated.timing(value, { duration, easing: pingPong ? Easing.inOut(Easing.quad) : Easing.linear, isInteraction: false, toValue, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1, durationMs), step(0, pingPong ? durationMs : 0)]));
    loop.start();
    return () => loop.stop();
  }, [durationMs, pingPong, value]);
  return value;
}

/** Appears a moment later, so quick answers never flash a loader. */
function Late({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(value, { delay: 160, duration: 200, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [value]);
  return <Animated.View style={[style, { opacity: value }]}>{children}</Animated.View>;
}

/** A ladybird walks round a leaf while something loads. */
export function BugLoader({ label, size = 96 }: { label?: string; size?: number }) {
  const { reducedMotion } = useFeelPreferences();
  const walk = useLoop(1900, false);
  const step = useLoop(150, true);
  const breath = useLoop(900, true);
  const bugSize = size * 0.36;
  return (
    <Late style={styles.loader}>
      <View accessibilityLabel={label} accessibilityRole="progressbar" style={{ height: size, width: size }}>
        <Animated.View style={[styles.leaf, { height: size * 0.42, left: size * 0.29, top: size * 0.29, transform: [{ rotate: "45deg" }, { scale: breath.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.06] }) }], width: size * 0.42 }]}>
          <View style={styles.leafVein} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: reducedMotion ? "0deg" : walk.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }]}>
          <Animated.View style={{ alignSelf: "center", transform: [{ rotate: reducedMotion ? "90deg" : step.interpolate({ inputRange: [0, 1], outputRange: ["82deg", "98deg"] }) }] }}>
            <BugArtImage bugId="lieveheersbeestje" size={bugSize} />
          </Animated.View>
        </Animated.View>
      </View>
      {!!label && <Text style={styles.label}>{label}</Text>}
    </Late>
  );
}

/** Three hopping dots for inside a button. */
export function BusyDots({ color = "#ffffff" }: { color?: string }) {
  return (
    <View accessibilityRole="progressbar" style={styles.dots}>
      {[0, 1, 2].map((index) => <Dot key={index} color={color} delayMs={index * 130} />)}
    </View>
  );
}

function Dot({ color, delayMs }: { color: string; delayMs: number }) {
  const { reducedMotion } = useFeelPreferences();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const step = (toValue: number) => Animated.timing(value, { duration: 260, easing: Easing.inOut(Easing.quad), isInteraction: false, toValue, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0), Animated.delay(180)]));
    const timer = setTimeout(() => loop.start(), delayMs);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [delayMs, value]);
  return <Animated.View style={[styles.dot, { backgroundColor: color, opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }), transform: [{ translateY: reducedMotion ? 0 : value.interpolate({ inputRange: [0, 1], outputRange: [2, -5] }) }] }]} />;
}

/** Button text that turns into hopping dots without changing the size of the button. */
export function BusyText({ busy, children, style }: { busy: boolean; children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const color = StyleSheet.flatten(style)?.color;
  return (
    <View>
      <Text style={[style, busy && styles.hidden]}>{children}</Text>
      {busy && <View style={styles.over}><BusyDots color={typeof color === "string" ? color : undefined} /></View>}
    </View>
  );
}

/** Grey shapes of what is coming, so the screen does not jump when it arrives. */
export function SkeletonList({ height = 92, rows = 5 }: { height?: number; rows?: number }) {
  const pulse = useLoop(800, true);
  return (
    <Late style={styles.skeletons}>
      {Array.from({ length: rows }, (_, index) => (
        <Animated.View key={index} style={[styles.skeleton, { height, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: index % 2 ? [0.95, 0.55] : [0.55, 0.95] }) }]}>
          <View style={styles.skeletonArt} />
          <View style={styles.skeletonLines}>
            <View style={[styles.skeletonLine, { width: `${72 - (index % 3) * 12}%` }]} />
            <View style={[styles.skeletonLine, styles.skeletonLineSmall, { width: `${48 - (index % 2) * 14}%` }]} />
          </View>
        </Animated.View>
      ))}
    </Late>
  );
}

const styles = StyleSheet.create({
  dot: {
    borderRadius: 4,
    height: 8,
    width: 8
  },
  dots: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 6,
    height: 20,
    justifyContent: "center"
  },
  hidden: {
    opacity: 0
  },
  label: {
    color: "#3f5a4c",
    fontSize: 16,
    fontWeight: "800",
    marginTop: 14,
    textAlign: "center"
  },
  leaf: {
    alignItems: "center",
    backgroundColor: "#7cc46a",
    borderBottomRightRadius: 40,
    borderTopLeftRadius: 40,
    justifyContent: "center",
    position: "absolute"
  },
  leafVein: {
    backgroundColor: "#4f9c45",
    borderRadius: 2,
    height: 2,
    transform: [{ rotate: "45deg" }],
    width: "104%"
  },
  loader: {
    alignItems: "center",
    alignSelf: "center",
    justifyContent: "center",
    paddingVertical: 18
  },
  over: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center"
  },
  skeleton: {
    alignItems: "center",
    backgroundColor: "#fffefa",
    borderRadius: 18,
    flexDirection: "row",
    gap: 14,
    paddingHorizontal: 14
  },
  skeletonArt: {
    backgroundColor: "#d8ebcf",
    borderRadius: 16,
    height: 56,
    width: 56
  },
  skeletonLine: {
    backgroundColor: "#d8ebcf",
    borderRadius: 7,
    height: 14
  },
  skeletonLineSmall: {
    height: 10
  },
  skeletonLines: {
    flex: 1,
    gap: 10
  },
  skeletons: {
    gap: 10
  }
});
