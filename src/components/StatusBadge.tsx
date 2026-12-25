import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { BugStatus } from "../types";
import { statusLabel, useI18n } from "../services/i18n";

const colors: Record<BugStatus, string> = {
  Nieuw: "#e9f3ff",
  Bevestigd: "#eaf7ee",
  "In behandeling": "#fff4d8",
  Gefixt: "#dff5e8",
  Afgekeurd: "#fde7e7",
  Dubbel: "#eceaf6"
};

export function StatusBadge({ status }: { status: BugStatus }) {
  const { t } = useI18n();
  return (
    <View style={[styles.badge, { backgroundColor: colors[status] }]}>
      <Text style={styles.text}>{statusLabel(status, t)}</Text>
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
