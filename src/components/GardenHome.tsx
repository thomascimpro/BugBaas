import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { useFeelPreferences } from "../services/feelPreferences";
import { coverWorld, pointInWorld } from "../services/gardenWorldLayout";
import { Text } from "./AppText";
import { useGardenSize } from "./GardenWorld";
import { MotionPressable } from "./motion";

export type GardenSpot = { id: string; label: string; onPress: () => void; value?: string; x: number; y: number };

const signWidth = 124;

/** Open window on the garden. The signs stand exactly on the buildings in the picture behind it. */
export function GardenHome({ children, reserved, spots, top }: { children?: React.ReactNode; reserved: number; spots: GardenSpot[]; top: number }) {
  const garden = useGardenSize();
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  const height = Math.max(300, garden.height - reserved);
  const frame = coverWorld(garden);
  return (
    <View onLayout={(event) => setOffset({ x: event.nativeEvent.layout.x, y: event.nativeEvent.layout.y })} style={{ height }}>
      {garden.width > 0 && offset && spots.map((spot, index) => {
        const at = pointInWorld(frame, spot.x, spot.y);
        const left = Math.max(-10, Math.min(garden.width - 26 - signWidth, at.x - 18 - signWidth / 2));
        const signTop = Math.max(0, Math.min(height - 54, at.y - top - offset.y - 46));
        return <Sign key={spot.id} index={index} left={left} spot={spot} top={signTop} />;
      })}
      {children}
    </View>
  );
}

function Sign({ index, left, spot, top }: { index: number; left: number; spot: GardenSpot; top: number }) {
  const { calmGarden, foreground, reducedMotion } = useFeelPreferences();
  const bob = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) return;
    const animation = Animated.spring(enter, { delay: 160 + index * 80, friction: 6, tension: 90, toValue: 1, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [enter, index, reducedMotion]);
  useEffect(() => {
    if (calmGarden || reducedMotion || !foreground) return;
    const step = (toValue: number) => Animated.timing(bob, { duration: 1500 + index * 170, easing: Easing.inOut(Easing.sin), isInteraction: false, toValue, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [bob, calmGarden, foreground, index, reducedMotion]);
  return (
    <Animated.View style={[styles.sign, { left, opacity: enter.interpolate({ extrapolate: "clamp", inputRange: [0, 0.5], outputRange: [0, 1] }), top, transform: [{ scale: enter }, { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [2, -5] }) }] }]}>
      <MotionPressable accessibilityLabel={spot.label} accessibilityRole="button" hitSlop={6} onPress={spot.onPress} style={styles.press}>
        <View style={styles.plate}>
          <Text numberOfLines={1} style={styles.label}>{spot.label}</Text>
          {spot.value ? <Text numberOfLines={1} style={styles.value}>{spot.value}</Text> : null}
        </View>
        <View style={styles.tip} />
      </MotionPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  label: { color: "#ffffff", fontSize: 14, fontWeight: "900" },
  plate: { alignItems: "center", backgroundColor: "rgba(9,38,27,0.86)", borderColor: "#ffc93a", borderRadius: 18, borderWidth: 2, flexDirection: "row", gap: 6, minHeight: 36, paddingHorizontal: 12, paddingVertical: 4 },
  press: { alignItems: "center" },
  sign: { alignItems: "center", position: "absolute", width: signWidth, zIndex: 3 },
  tip: { borderLeftColor: "transparent", borderLeftWidth: 8, borderRightColor: "transparent", borderRightWidth: 8, borderTopColor: "#ffc93a", borderTopWidth: 10, height: 0, marginTop: -1, width: 0 },
  value: { color: "#ffd95e", fontSize: 13, fontWeight: "900" }
});
