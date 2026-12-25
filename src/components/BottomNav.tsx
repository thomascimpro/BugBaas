import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import type { RouteName } from "../../App";
import { useFeelPreferences } from "../services/feelPreferences";
import { useI18n } from "../services/i18n";
import { Text } from "./AppText";
import { gardenIcons } from "./GardenWorld";
import { MotionPressable } from "./motion";

type NavRoute = "home" | "realBugScan" | "duel" | "bugdex" | "leaderboard";
type NavBadges = Partial<Record<NavRoute, number>>;

type Props = {
  activeRoute: RouteName;
  badges?: NavBadges;
  onNavigate: (route: NavRoute) => void;
};

const items: Array<{ icon: number; labelKey: string; route: NavRoute }> = [
  { icon: gardenIcons.home, labelKey: "nav.home", route: "home" },
  { icon: gardenIcons.scan, labelKey: "nav.bugScan", route: "realBugScan" },
  { icon: gardenIcons.arena, labelKey: "nav.arena", route: "duel" },
  { icon: gardenIcons.bugdex, labelKey: "nav.bugdex", route: "bugdex" },
  { icon: gardenIcons.top, labelKey: "nav.rank", route: "leaderboard" }
];

export function BottomNav({ activeRoute, badges = {}, onNavigate }: Props) {
  const { t } = useI18n();
  const { reducedMotion } = useFeelPreferences();
  const [chosen, setChosen] = useState<RouteName>(activeRoute);
  useEffect(() => setChosen(activeRoute), [activeRoute]);
  const [width, setWidth] = useState(0);
  const spotX = useRef(new Animated.Value(0)).current;
  const spotOpacity = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const index = items.findIndex((item) => item.route === chosen);
  const slot = width / items.length;

  useEffect(() => {
    if (!width) return;
    if (index >= 0) {
      const toValue = index * slot + slot / 2 - 32;
      if (placed.current && !reducedMotion) Animated.spring(spotX, { friction: 8, tension: 95, toValue, useNativeDriver: true }).start();
      else spotX.setValue(toValue);
      placed.current = true;
    }
    // Screens below a tab have no place of their own in the bar.
    Animated.timing(spotOpacity, { duration: reducedMotion ? 0 : 180, toValue: index >= 0 ? 1 : 0, useNativeDriver: true }).start();
  }, [index, reducedMotion, slot, spotOpacity, spotX, width]);

  function choose(route: NavRoute) {
    setChosen(route);
    requestAnimationFrame(() => onNavigate(route));
  }

  return (
    <View accessibilityRole="tablist" pointerEvents="box-none" style={styles.wrap}>
      <LinearGradient colors={["rgba(24,78,55,0.96)", "rgba(8,34,24,0.98)"]} pointerEvents="none" style={styles.bar} />
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.items}>
        <Animated.View pointerEvents="none" style={[styles.spot, { opacity: spotOpacity, transform: [{ translateX: spotX }] }]}>
          <LinearGradient colors={["#fff0a8", "#ffc93a", "#f09a12"]} style={styles.spotFill} />
        </Animated.View>
        {items.map((item) => {
          const active = chosen === item.route;
          const count = Math.max(0, Math.floor(badges[item.route] ?? 0));
          return (
            <MotionPressable key={item.route} accessibilityLabel={count > 0 ? `${t(item.labelKey)}, ${count}` : t(item.labelKey)} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => choose(item.route)} style={styles.item}>
              <SpringIcon active={active} icon={item.icon} />
              {count > 0 && <NavBadge count={count} />}
              <Text numberOfLines={1} style={[styles.label, active && styles.activeLabel]}>{t(item.labelKey)}</Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

/** The chosen icon jumps out of the bar and lands on the gold spot. */
function SpringIcon({ active, icon }: { active: boolean; icon: number }) {
  const { reducedMotion } = useFeelPreferences();
  const lift = useRef(new Animated.Value(active ? 1 : 0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current || reducedMotion) {
      first.current = false;
      lift.setValue(active ? 1 : 0);
      return;
    }
    const animation = Animated.spring(lift, { friction: active ? 4.5 : 8, tension: 120, toValue: active ? 1 : 0, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [active, lift, reducedMotion]);
  return (
    <Animated.View style={{ transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -20] }) }, { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1.16] }) }] }}>
      <Image fadeDuration={0} source={icon} style={styles.icon} />
    </Animated.View>
  );
}

function NavBadge({ count }: { count: number }) {
  const { reducedMotion } = useFeelPreferences();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reducedMotion) return;
    scale.setValue(0.4);
    Animated.spring(scale, { friction: 4, tension: 160, toValue: 1, useNativeDriver: true }).start();
  }, [count, reducedMotion, scale]);
  return (
    <Animated.View style={[styles.badge, { transform: [{ scale }] }]}>
      <Text style={styles.badgeText}>{count > 9 ? "9+" : count}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  activeLabel: { color: "#ffd95e" },
  badge: { alignItems: "center", backgroundColor: "#e5402f", borderColor: "#ffffff", borderRadius: 11, borderWidth: 2, height: 22, justifyContent: "center", minWidth: 22, paddingHorizontal: 4, position: "absolute", right: 6, top: -4, zIndex: 3 },
  badgeText: { color: "#ffffff", fontSize: 11, fontWeight: "900", lineHeight: 14 },
  bar: { ...StyleSheet.absoluteFillObject, borderColor: "rgba(255,255,255,0.24)", borderRadius: 30, borderWidth: 1 },
  icon: { height: 44, width: 44 },
  item: { alignItems: "center", flex: 1, justifyContent: "flex-end", minHeight: 62 },
  items: { flex: 1, flexDirection: "row" },
  label: { color: "#e4f2e8", fontSize: 12, fontWeight: "900" },
  spot: { height: 64, left: 0, position: "absolute", top: -22, width: 64 },
  spotFill: { borderColor: "rgba(255,255,255,0.85)", borderRadius: 32, borderWidth: 3, flex: 1 },
  wrap: { bottom: 0, height: 76, left: 0, marginBottom: 14, marginHorizontal: 14, padding: 7, position: "absolute", right: 0, zIndex: 100 }
});
