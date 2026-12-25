import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import type { RouteName } from "../../App";
import { BugArtId } from "../services/bugArt";
import { useI18n } from "../services/i18n";
import { BugArtImage } from "./BugArtImage";
import { useFeelPreferences } from "../services/feelPreferences";
import { MotionPressable } from "./motion";

type NavRoute = "home" | "realBugScan" | "duel" | "bugdex" | "leaderboard";
type NavBadges = Partial<Record<NavRoute, number>>;

type Props = {
  activeRoute: RouteName;
  badges?: NavBadges;
  onNavigate: (route: NavRoute) => void;
};

const items: Array<{ route: NavRoute; labelKey: string; bugId: BugArtId }> = [
  { route: "home", labelKey: "nav.home", bugId: "zilvervisje" },
  { route: "realBugScan", labelKey: "nav.bugScan", bugId: "springspin" },
  { route: "duel", labelKey: "nav.arena", bugId: "neushoornkever" },
  { route: "bugdex", labelKey: "nav.bugdex", bugId: "lieveheersbeestje" },
  { route: "leaderboard", labelKey: "nav.rank", bugId: "goliathkever" }
];

// The raised arena button covers the leaf, and sub screens have no tab of their own.
function leafVisible(route: RouteName): boolean {
  return route !== "duel" && items.some((item) => item.route === route);
}

export function BottomNav({ activeRoute, badges = {}, onNavigate }: Props) {
  const { t } = useI18n();
  const { reducedMotion: reduced } = useFeelPreferences();
  const [slots, setSlots] = useState<Partial<Record<NavRoute, { width: number; x: number }>>>({});
  const leafX = useRef(new Animated.Value(0)).current;
  const leafOpacity = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const slot = slots[activeRoute as NavRoute];

  useEffect(() => {
    if (slot) {
      if (placed.current && !reduced) {
        Animated.spring(leafX, { friction: 12, overshootClamping: true, tension: 110, toValue: slot.x, useNativeDriver: true }).start();
      } else {
        leafX.setValue(slot.x);
      }
      placed.current = true;
    }
    Animated.timing(leafOpacity, { duration: reduced ? 0 : 180, toValue: slot && leafVisible(activeRoute) ? 1 : 0, useNativeDriver: true }).start();
  }, [activeRoute, leafOpacity, leafX, reduced, slot]);

  return (
    <View accessibilityRole="tablist" style={styles.wrap}>
      <Animated.View pointerEvents="none" style={[styles.leaf, { opacity: leafOpacity, transform: [{ translateX: leafX }], width: slots.home?.width ?? 0 }]}>
        <View style={styles.leafStem} />
      </Animated.View>
      {items.map((item) => {
        const active = activeRoute === item.route;
        const primary = item.route === "duel";
        const badgeCount = Math.max(0, Math.floor(badges[item.route] ?? 0));
        return (
          <View
            key={item.route}
            onLayout={(event) => {
              const { width, x } = event.nativeEvent.layout;
              setSlots((current) => current[item.route]?.x === x && current[item.route]?.width === width ? current : { ...current, [item.route]: { width, x } });
            }}
            style={styles.slot}
          >
            <MotionPressable accessibilityLabel={badgeCount > 0 ? `${t(item.labelKey)}, ${badgeCount}` : t(item.labelKey)} accessibilityRole="tab" accessibilityState={{ selected: active }} style={[styles.item, primary && styles.primaryItem, primary && active && styles.activePrimary]} onPress={() => onNavigate(item.route)}>
              <View style={styles.iconWrap}>
                <HoppingBug active={active} bugId={item.bugId} size={primary ? 40 : 28} />
                {badgeCount > 0 && <NavBadge count={badgeCount} primary={primary} />}
              </View>
              <Text style={[styles.label, primary && styles.primaryLabel, active && styles.activeLabel, primary && active && styles.activePrimaryLabel]}>{t(item.labelKey)}</Text>
            </MotionPressable>
          </View>
        );
      })}
    </View>
  );
}

/** The bug of the chosen tab jumps up. */
function HoppingBug({ active, bugId, size }: { active: boolean; bugId: BugArtId; size: number }) {
  const { reducedMotion: reduced } = useFeelPreferences();
  const lift = useRef(new Animated.Value(active ? 1 : 0)).current;
  const first = useRef(true);

  useEffect(() => {
    if (first.current || reduced) {
      first.current = false;
      lift.setValue(active ? 1 : 0);
      return;
    }
    Animated.spring(lift, { friction: 5, tension: 130, toValue: active ? 1 : 0, useNativeDriver: true }).start();
  }, [active, lift, reduced]);

  return (
    <Animated.View
      style={{
        transform: [
          { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) },
          { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.08] }) }
        ]
      }}
    >
      <BugArtImage bugId={bugId} size={size} />
    </Animated.View>
  );
}

function NavBadge({ count, primary }: { count: number; primary: boolean }) {
  const { reducedMotion: reduced } = useFeelPreferences();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) return;
    scale.setValue(0.4);
    Animated.spring(scale, { friction: 4, tension: 160, toValue: 1, useNativeDriver: true }).start();
  }, [count, reduced, scale]);
  return (
    <Animated.View style={[styles.badge, primary && styles.primaryBadge, { transform: [{ scale }] }]}>
      <Text style={styles.badgeText}>{count > 9 ? "9+" : count}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    backgroundColor: "#fdfefb",
    borderColor: "#c8d5ce",
    borderRadius: 8,
    borderWidth: 1,
    bottom: 0,
    elevation: 8,
    flexDirection: "row",
    gap: 4,
    justifyContent: "space-between",
    left: 0,
    marginBottom: 14,
    marginHorizontal: 18,
    padding: 7,
    position: "absolute",
    right: 0,
    shadowColor: "#102018",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    zIndex: 100
  },
  slot: {
    flex: 1
  },
  leaf: {
    backgroundColor: "#e6f2e7",
    borderRadius: 8,
    bottom: 7,
    left: 0,
    position: "absolute",
    top: 7
  },
  leafStem: {
    alignSelf: "center",
    backgroundColor: "#15724f",
    borderRadius: 2,
    height: 3,
    width: 26
  },
  item: {
    alignItems: "center",
    borderRadius: 8,
    gap: 2,
    minHeight: 64,
    justifyContent: "center",
    paddingVertical: 7
  },
  iconWrap: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    minWidth: 40
  },
  badge: {
    alignItems: "center",
    backgroundColor: "#c7352b",
    borderColor: "#fdfefb",
    borderRadius: 9,
    borderWidth: 2,
    height: 18,
    justifyContent: "center",
    minWidth: 18,
    paddingHorizontal: 5,
    position: "absolute",
    right: -7,
    top: -5
  },
  primaryBadge: {
    right: -5,
    top: -3
  },
  badgeText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "900",
    lineHeight: 12
  },
  primaryItem: {
    backgroundColor: "#102018",
    borderBottomColor: "#050d09",
    borderBottomWidth: 4,
    elevation: 6,
    marginTop: -18,
    minHeight: 78,
    shadowColor: "#102018",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 10
  },
  activePrimary: {
    backgroundColor: "#15724f",
    borderBottomColor: "#0c4a33"
  },
  label: {
    color: "#52665d",
    fontSize: 11,
    fontWeight: "800"
  },
  primaryLabel: {
    color: "#ffffff",
    fontSize: 11
  },
  activeLabel: {
    color: "#15724f"
  },
  activePrimaryLabel: {
    color: "#ffffff"
  }
});
