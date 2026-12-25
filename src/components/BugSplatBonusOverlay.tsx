import React, { useEffect, useMemo } from "react";
import { Animated, Easing, Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "./AppText";
import { PopIn } from "./motion";
import { allBugArtIds, BugArtId } from "../services/bugArt";
import { useFeelPreferences, vibrate } from "../services/feelPreferences";
import { useI18n } from "../services/i18n";
import { BugArtImage } from "./BugArtImage";

type BonusBug = {
  bugId: BugArtId;
  delay: number;
  duration: number;
  drift: number;
  lane: number;
  size: number;
  direction: "left" | "right";
};

type Props = {
  visible: boolean;
  onSkip: () => void;
};

const autoCloseMs = 2500;
const paradeSize = 10;

export function BugSplatBonusOverlay({ visible, onSkip }: Props) {
  const { t } = useI18n();
  const { height, width } = useWindowDimensions();
  const { reducedMotion } = useFeelPreferences();
  const tracks = useMemo(
    () =>
      allBugArtIds.slice(0, paradeSize).map((bugId, index) => ({
        bugId,
        delay: index * 70,
        direction: index % 2 === 0 ? "right" as const : "left" as const,
        drift: 22 + (index % 5) * 12,
        duration: 1400 + (index % 4) * 120,
        lane: 0.12 + ((index * 0.137) % 0.72),
        progress: new Animated.Value(0),
        size: 36 + (index % 6) * 5
      })),
    []
  );

  useEffect(() => {
    if (!visible) return;
    vibrate("success");
    if (reducedMotion) return;
    tracks.forEach((track) => track.progress.setValue(0));
    const parade = Animated.parallel(tracks.map((track) => Animated.timing(track.progress, {
      delay: track.delay,
      duration: track.duration,
      easing: Easing.inOut(Easing.quad),
      toValue: 1,
      useNativeDriver: true
    })));
    parade.start();
    return () => parade.stop();
  }, [reducedMotion, tracks, visible]);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(onSkip, autoCloseMs);
    return () => clearTimeout(timer);
  }, [onSkip, visible]);

  if (!visible) return null;

  return (
    <Modal transparent animationType="fade" visible={visible} statusBarTranslucent onRequestClose={onSkip}>
      <Pressable style={styles.backdrop} onPress={onSkip}>
        <PopIn style={styles.header}>
          <Text style={styles.title}>{t("splat.saved")}</Text>
          <Text style={styles.meta}>{t("splat.reward")}</Text>
        </PopIn>
        {!reducedMotion && tracks.map((track, index) => {
          const translateX = track.progress.interpolate({
            inputRange: [0, 1],
            outputRange: track.direction === "right" ? [-90, width + 90] : [width + 90, -90]
          });
          const translateY = track.progress.interpolate({
            inputRange: [0, 0.25, 0.5, 0.75, 1],
            outputRange: [0, track.drift, -track.drift * 0.75, track.drift * 0.55, 0]
          });
          const rotate = track.progress.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: track.direction === "right" ? ["72deg", "104deg", "82deg"] : ["-72deg", "-104deg", "-82deg"]
          });
          const scale = track.progress.interpolate({
            inputRange: [0, 0.18, 0.82, 1],
            outputRange: [0.72, 1, 1, 0.72]
          });
          const opacity = track.progress.interpolate({
            inputRange: [0, 0.08, 0.9, 1],
            outputRange: [0, 1, 1, 0]
          });
          return (
            <Animated.View
              key={`${track.bugId}-${index}`}
              style={[
                styles.bug,
                {
                  top: height * track.lane,
                  opacity,
                  transform: [{ translateX }, { translateY }, { rotate }, { scale }]
                }
              ]}
            >
              <View style={styles.hitbox}>
                <BugArtImage bugId={track.bugId} size={track.size} />
              </View>
            </Animated.View>
          );
        })}
        <View style={styles.skipButton}>
          <Text style={styles.skipText}>{t("splat.tap")}</Text>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(13,48,34,0.92)",
    overflow: "hidden"
  },
  header: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    left: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    position: "absolute",
    right: 18,
    top: 54,
    zIndex: 4
  },
  title: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900"
  },
  meta: {
    color: "#ffd95e",
    fontSize: 14,
    fontWeight: "900"
  },
  bug: {
    position: "absolute"
  },
  hitbox: {
    alignItems: "center",
    justifyContent: "center"
  },
  skipButton: {
    alignSelf: "center",
    backgroundColor: "rgba(20,51,42,0.78)",
    borderRadius: 18,
    bottom: 26,
    paddingHorizontal: 18,
    paddingVertical: 9,
    position: "absolute",
    zIndex: 5
  },
  skipText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  }
});
