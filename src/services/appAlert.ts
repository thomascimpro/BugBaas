import { Alert, AlertButton, Platform } from "react-native";

// react-native-web ships an empty Alert, so on the web the browser dialogs are used instead.
export function showAlert(title: string, body: string, buttons?: AlertButton[]): void {
  if (Platform.OS !== "web") {
    Alert.alert(title, body, buttons);
    return;
  }
  const message = `${title}\n\n${body}`;
  const action = buttons?.find((button) => button.style !== "cancel");
  if (!action || buttons?.length === 1) {
    window.alert(message);
    action?.onPress?.();
    return;
  }
  if (window.confirm(message)) action.onPress?.();
  else buttons?.find((button) => button.style === "cancel")?.onPress?.();
}
