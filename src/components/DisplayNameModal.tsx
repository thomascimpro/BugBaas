import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, StyleSheet, View } from "react-native";
import { Text, TextInput } from "./AppText";
import { BusyDots } from "./loading";
import { MotionPressable as Pressable, PopIn } from "./motion";
import { useI18n } from "../services/i18n";
import { User } from "../types";

type Props = {
  user: User | null;
  visible: boolean;
  onSave: (displayName: string) => Promise<void>;
  onCancel?: () => void;
};

export function DisplayNameModal({ user, visible, onSave, onCancel }: Props) {
  const { t, tr } = useI18n();
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    setDisplayName(user?.displayName ?? "");
    setError("");
  }, [user?.displayName, visible]);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await onSave(displayName);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : t("modal.nameSaveFailed"));
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    setDisplayName("");
    setError("");
    onCancel?.();
  }

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onCancel ? cancel : (() => undefined)}>
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <PopIn style={styles.card}>
          <Text style={styles.title}>{t("modal.nameTitle")}</Text>
          <Text style={styles.subtitle}>{t("modal.nameSubtitle")}</Text>
          <TextInput
            autoCapitalize="words"
            maxLength={32}
            placeholder={user?.displayName || t("modal.namePlaceholder")}
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
          />
          <Pressable style={styles.button} disabled={busy} onPress={submit}>
            {busy ? <BusyDots color="#ffffff" /> : <Text style={styles.buttonText}>{t("common.save")}</Text>}
          </Pressable>
          {onCancel && (
            <Pressable style={styles.cancelButton} disabled={busy} onPress={cancel}>
              <Text style={styles.cancelButtonText}>{t("common.cancel")}</Text>
            </Pressable>
          )}
          {!!error && <Text style={styles.error}>{tr(error)}</Text>}
        </PopIn>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    alignItems: "center",
    backgroundColor: "rgba(20,51,42,0.58)",
    flex: 1,
    justifyContent: "center",
    padding: 24
  },
  card: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    width: "100%"
  },
  title: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "900"
  },
  subtitle: {
    color: "#cfe6d6",
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 14,
    marginTop: 4
  },
  input: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    color: "#ffffff",
    fontSize: 16,
    marginBottom: 12,
    padding: 14
  },
  button: {
    alignItems: "center",
    backgroundColor: "#128255",
    borderRadius: 18,
    minHeight: 52,
    justifyContent: "center"
  },
  buttonText: {
    color: "#ffffff",
    fontWeight: "900"
  },
  cancelButton: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: 10,
    minHeight: 48
  },
  cancelButtonText: {
    color: "#ffffff",
    fontWeight: "900"
  },
  error: {
    color: "#f2a49c",
    fontWeight: "800",
    marginTop: 10
  }
});
