import { Platform } from "react-native";

/**
 * Reacts the moment a finger lands. In the browser a Pressable waits 50 ms first and then forgets shorter taps,
 * so quick players would miss what they clearly hit.
 */
export function touchDown<Event>(handler: (event: Event) => void): object {
  return Platform.OS === "web" ? { onPointerDown: handler } : { onPressIn: handler };
}
