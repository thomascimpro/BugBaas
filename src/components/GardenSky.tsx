import React from "react";
import { StyleSheet, View } from "react-native";
import { type DayPart, dayPartFor, seasonFor } from "../services/gardenTime";
import { TwinklingLights } from "./motion";

// Everything stays dim on the dark header, so the white name keeps its contrast wherever it ends.
const looks: Record<DayPart, { glow: string; light: string; lightTop: number }> = {
  morning: { glow: "rgba(232,140,84,0.26)", light: "rgba(246,193,110,0.42)", lightTop: 34 },
  day: { glow: "rgba(110,178,140,0.22)", light: "rgba(246,216,120,0.42)", lightTop: 8 },
  evening: { glow: "rgba(214,98,52,0.28)", light: "rgba(238,140,72,0.42)", lightTop: 38 },
  night: { glow: "rgba(70,100,150,0.24)", light: "rgba(214,226,246,0.42)", lightTop: 10 }
};

const lights = [
  { left: "38%", top: 12 },
  { left: "47%", top: 30 },
  { left: "30%", top: 44 },
  { left: "57%", top: 48 }
] as const;

/** Small landscape behind the name on Home that follows the time of day. */
export function GardenSky() {
  const now = new Date();
  const part = dayPartFor(now);
  const look = looks[part];
  const fireflies = seasonFor(now) === "summer";
  return (
    <View pointerEvents="none" style={styles.sky}>
      <View style={[styles.glow, { backgroundColor: look.glow }]} />
      <View style={[styles.light, { backgroundColor: look.light, top: look.lightTop }]} />
      {part === "night" && (
        <TwinklingLights style={StyleSheet.absoluteFill}>
          {lights.map((light) => <View key={light.left} style={[styles.spark, light, fireflies && styles.firefly]} />)}
        </TwinklingLights>
      )}
      <View style={[styles.hill, styles.hillBack]} />
      <View style={[styles.hill, styles.hillFront]} />
    </View>
  );
}

const styles = StyleSheet.create({
  firefly: {
    backgroundColor: "#e6e36a",
    borderRadius: 3,
    height: 5,
    width: 5
  },
  glow: {
    borderRadius: 200,
    bottom: -70,
    height: 130,
    position: "absolute",
    right: 40,
    width: 300
  },
  hill: {
    borderRadius: 200,
    position: "absolute"
  },
  hillBack: {
    backgroundColor: "#173527",
    bottom: -62,
    height: 86,
    left: "34%",
    width: "80%"
  },
  hillFront: {
    backgroundColor: "#1d4431",
    bottom: -72,
    height: 88,
    left: "-14%",
    width: "78%"
  },
  light: {
    borderRadius: 14,
    height: 28,
    position: "absolute",
    right: 160,
    width: 28
  },
  sky: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 7,
    overflow: "hidden"
  },
  spark: {
    backgroundColor: "#dfe9ff",
    borderRadius: 2,
    height: 3,
    position: "absolute",
    width: 3
  }
});
