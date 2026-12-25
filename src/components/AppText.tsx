import React, { createContext, useContext } from "react";
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput, TextInputProps, TextProps, TextStyle } from "react-native";

// Drop-in Text and TextInput with the app's own letters: Baloo 2 for titles, Nunito for everything else.
// Custom fonts need one family per weight, so the weight in a style picks the family.
export const appFonts = {
  Baloo2_800: require("../../assets/fonts/Baloo2_800ExtraBold.ttf"),
  Nunito_600: require("../../assets/fonts/Nunito_600SemiBold.ttf"),
  Nunito_700: require("../../assets/fonts/Nunito_700Bold.ttf"),
  Nunito_800: require("../../assets/fonts/Nunito_800ExtraBold.ttf"),
  Nunito_900: require("../../assets/fonts/Nunito_900Black.ttf")
};

const titleSize = 20;
const InsideText = createContext(false);
/** Letters on a gold button are dark, whatever the style of the button says. */
export const OnGold = createContext(false);
const goldInk = { color: "#3b2300" };
const goldLabels = new Set(["#f5c542", "#ffc93a"]);

function weightOf(style: TextStyle): number {
  if (style.fontWeight === "bold") return 700;
  return Number(style.fontWeight) || 400;
}

function fontFor(style: TextStyle): TextStyle {
  const weight = weightOf(style);
  if (weight >= 800 && (style.fontSize ?? 14) >= titleSize) return { fontFamily: "Baloo2_800", fontWeight: "normal", lineHeight: style.lineHeight ?? Math.round((style.fontSize ?? titleSize) * 1.2) };
  return { fontFamily: `Nunito_${weight >= 900 ? 900 : weight >= 800 ? 800 : weight >= 700 ? 700 : 600}`, fontWeight: "normal" };
}

export function Text({ style, ...props }: TextProps) {
  const nested = useContext(InsideText);
  const onGold = useContext(OnGold);
  const flat = StyleSheet.flatten(style) ?? {};
  const font = nested && flat.fontWeight === undefined && flat.fontSize === undefined ? null : fontFor(flat);
  return (
    <InsideText.Provider value>
      <NativeText {...props} style={[styles.text, flat, font, (onGold || goldLabels.has(String(flat.backgroundColor))) && goldInk]} />
    </InsideText.Provider>
  );
}

export function TextInput({ style, ...props }: TextInputProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  return <NativeTextInput placeholderTextColor="#a9c6b4" {...props} style={[flat, fontFor({ ...flat, fontSize: undefined, fontWeight: flat.fontWeight ?? "700" })]} />;
}

const styles = StyleSheet.create({
  text: {
    includeFontPadding: false
  }
});
