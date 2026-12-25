import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { BugSeverity } from "../types";
import { severityLabel, useI18n } from "../services/i18n";

const colors: Record<BugSeverity, string> = {
  Laag: "#edf7ed",
  Normaal: "#eef2ff",
  Hoog: "#fff0d9",
  Kritiek: "#ffe1dc"
};

export function SeverityBadge({ severity }: { severity: BugSeverity }) {
  const { t } = useI18n();
  return (
    <View style={[styles.badge, { backgroundColor: colors[severity] }]}>
      <Text style={styles.text}>{severityLabel(severity, t)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: "flex-start"
  },
  text: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700"
  }
});
