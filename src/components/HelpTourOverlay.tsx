import React, { useEffect, useState } from "react";
import { Modal, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "./AppText";
import { MotionPressable as Pressable, PopIn } from "./motion";
import type { RouteName } from "../../App";
import { useI18n } from "../services/i18n";

type TourRoute = "home" | "realBugScan" | "duel" | "bugdex" | "leaderboard" | "settings";

type Step = {
  route: TourRoute;
  titleKey: string;
  bodyKey: string;
  target: "tab" | "settings";
};

type Props = {
  visible: boolean;
  onFinish: () => void;
  onNavigate: (route: TourRoute) => void;
};

const steps: Step[] = [
  { route: "home", titleKey: "tour.home", bodyKey: "tour.homeBody", target: "tab" },
  { route: "bugdex", titleKey: "tour.bugdex", bodyKey: "tour.bugdexBody", target: "tab" },
  { route: "duel", titleKey: "tour.arena", bodyKey: "tour.arenaBody", target: "tab" }
];

const tabRoutes: Array<Extract<RouteName, "home" | "realBugScan" | "duel" | "bugdex" | "leaderboard">> = ["home", "realBugScan", "duel", "bugdex", "leaderboard"];

export function HelpTourOverlay({ visible, onFinish, onNavigate }: Props) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const { width, height } = useWindowDimensions();
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const bottomNavLeft = 18;
  const bottomNavWidth = width - bottomNavLeft * 2;
  const tabWidth = bottomNavWidth / tabRoutes.length;
  const tabIndex = tabRoutes.indexOf(step.route as (typeof tabRoutes)[number]);
  const highlight =
    step.target === "settings"
      ? { height: 52, left: width - 66, top: 6, width: 52 }
      : {
          height: step.route === "duel" ? 92 : 76,
          left: bottomNavLeft + Math.max(0, tabIndex) * tabWidth + 2,
          top: height - (step.route === "duel" ? 104 : 90),
          width: tabWidth - 4
        };

  useEffect(() => {
    if (!visible) return;
    setIndex(0);
    onNavigate(steps[0].route);
  }, [visible]);

  function next() {
    if (isLast) {
      onFinish();
      return;
    }
    const nextIndex = index + 1;
    setIndex(nextIndex);
    onNavigate(steps[nextIndex].route);
  }

  if (!step) return null;

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onFinish}>
      <View style={styles.backdrop}>
        <View style={[styles.highlight, highlight]} />
        <PopIn key={index} style={[styles.card, step.target === "settings" ? styles.cardTop : styles.cardBottom]}>
          <Text style={styles.counter}>{index + 1}/{steps.length}</Text>
          <Text style={styles.title}>{t(step.titleKey)}</Text>
          <Text style={styles.body}>{t(step.bodyKey)}</Text>
          <View style={styles.actions}>
            <Pressable style={styles.skipButton} onPress={onFinish}>
              <Text style={styles.skipText}>{t("common.skip")}</Text>
            </Pressable>
            <Pressable style={styles.nextButton} onPress={next}>
              <Text style={styles.nextText}>{isLast ? t("common.done") : t("common.next")}</Text>
            </Pressable>
          </View>
        </PopIn>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(20,51,42,0.62)"
  },
  highlight: {
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 3,
    position: "absolute",
    shadowColor: "#f5c542",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 12
  },
  card: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    left: 18,
    padding: 16,
    position: "absolute",
    right: 18
  },
  cardBottom: {
    bottom: 124
  },
  cardTop: {
    top: 76
  },
  counter: {
    color: "#94fad1",
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 4
  },
  title: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "900"
  },
  body: {
    color: "#cfe6d6",
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 20,
    marginTop: 6
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "flex-end",
    marginTop: 16
  },
  skipButton: {
    alignItems: "center",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 14
  },
  skipText: {
    color: "#cfe6d6",
    fontWeight: "900"
  },
  nextButton: {
    alignItems: "center",
    backgroundColor: "#128255",
    borderRadius: 18,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 18
  },
  nextText: {
    color: "#ffffff",
    fontWeight: "900"
  }
});
