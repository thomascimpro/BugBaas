import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { MotionPressable as Pressable, SlideToast } from "./motion";
import { useI18n } from "../services/i18n";
import { AppNotification } from "../types";

type Props = {
  notification: AppNotification | null;
  onClose: () => void;
  onOpen?: (notification: AppNotification) => void;
};

export function InAppNotificationToast({ notification, onClose, onOpen }: Props) {
  const { t, tr } = useI18n();
  return (
    <SlideToast item={notification} style={styles.wrap}>
      {(shown) => (
      <Pressable style={styles.card} onPress={() => onOpen?.(shown)}>
        <View style={styles.textWrap}>
          <Text style={styles.title}>{tr(shown.title)}</Text>
          <Text numberOfLines={2} style={styles.body}>
            {tr(shown.body)}
          </Text>
        </View>
        <Pressable accessibilityLabel={t("a11y.closeNotification")} style={styles.closeButton} onPress={onClose}>
          <Text style={styles.closeText}>X</Text>
        </Pressable>
      </Pressable>
      )}
    </SlideToast>
  );
}

const styles = StyleSheet.create({
  wrap: {
    left: 14,
    position: "absolute",
    right: 14,
    top: 54,
    zIndex: 20
  },
  card: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: "#000000",
    shadowOpacity: 0.18,
    shadowRadius: 12
  },
  textWrap: {
    flex: 1,
    minWidth: 0
  },
  title: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900"
  },
  body: {
    color: "#dfe9e2",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2
  },
  closeButton: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderRadius: 18,
    height: 32,
    justifyContent: "center",
    width: 32
  },
  closeText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900"
  }
});
