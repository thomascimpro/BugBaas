import React from "react";
import { Image, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { BugDexRarity } from "../services/pointsService";
import { Text } from "./AppText";
import { BugArtImage } from "./BugArtImage";
import { MythicRarityFrame } from "./MythicRarityFrame";

type Props = {
  bugId?: string;
  rarity?: BugDexRarity;
  size?: number;
  style?: StyleProp<ViewStyle>;
  unlocked?: boolean;
};

const jarImage = require("../../assets/garden/jar.png");

const rarityColors: Record<BugDexRarity, string> = {
  Gewoon: "#2f9e44",
  Zeldzaam: "#228be6",
  Episch: "#9c36b5",
  Legendarisch: "#f59f00",
  Mythisch: "#ef4444"
};

export function BugJarArt({ bugId, rarity = "Gewoon", size = 88, style, unlocked = true }: Props) {
  const color = rarityColors[rarity];
  const filled = unlocked && Boolean(bugId);
  return (
    <View style={[styles.wrap, { height: size, width: size }, style]}>
      {filled && <View style={[styles.glow, { backgroundColor: `${color}66`, borderRadius: size, height: size * 0.62, top: size * 0.32, width: size * 0.62 }]} />}
      {filled && rarity === "Mythisch" && <MythicRarityFrame size={Math.round(size * 0.8)} style={styles.mythicFrame} />}
      {filled && bugId
        ? <BugArtImage bugId={bugId} size={Math.round(size * 0.52)} style={{ marginTop: size * 0.18 }} />
        : <Text style={[styles.empty, { fontSize: Math.max(12, size * 0.34), marginTop: size * 0.18 }]}>+</Text>}
      <Image fadeDuration={0} resizeMode="contain" source={jarImage} style={styles.jar} />
      {filled && <View style={[styles.rarity, { backgroundColor: color }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { color: "#d7efe0", fontWeight: "900" },
  glow: { position: "absolute" },
  jar: { ...StyleSheet.absoluteFillObject, height: "100%", width: "100%" },
  mythicFrame: { position: "absolute", top: "12%" },
  rarity: { borderColor: "#ffffff", borderRadius: 4, borderWidth: 1, bottom: 1, height: 7, position: "absolute", width: "34%" },
  wrap: { alignItems: "center", justifyContent: "center" }
});
