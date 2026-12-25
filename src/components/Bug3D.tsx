import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Image, PanResponder, StyleSheet, View, ViewStyle } from "react-native";
import { getBugArtSource } from "../services/bugArt";
import { feelPreferences } from "../services/feelPreferences";
import { BugArtImage } from "./BugArtImage";

const maxYaw = 35;
const maxPitch = 12;
const layers = [3, 2, 1, 0];
// Share of the size, so thin legs stay one leg in a small picture.
const layerDepth = 0.011;

/** A bug you can pick up and turn. Dark copies behind the picture shift along and give it thickness. */
export function Bug3D({ bugId, size }: { bugId: string; size: number }) {
  const source = getBugArtSource(bugId);
  const turn = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  function settle() {
    Animated.spring(turn, { friction: 5, tension: 60, toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
  }

  useEffect(() => {
    if (feelPreferences().reducedMotion) return;
    // Opens half turned, which shows that the bug can be turned.
    turn.setValue({ x: -1, y: 0.3 });
    settle();
    return () => turn.stopAnimation();
  }, [bugId]);

  const turning = useRef(false);
  const pan = useMemo(() => PanResponder.create({
    // Claim the touch at once: the modal around the sheet does the same and would keep every later move for itself.
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { turning.current = false; },
    onPanResponderMove: (_event, { dx, dy }) => {
      // Only a clearly sideways drag turns the bug.
      if (!turning.current && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.5) turning.current = true;
      if (!turning.current) return;
      turn.setValue({
        x: Math.max(-1, Math.min(1, dx / size)),
        y: Math.max(-1, Math.min(1, dy / size))
      });
    },
    onPanResponderRelease: settle,
    onPanResponderTerminate: settle,
    // An up or down drag still scrolls the sheet.
    onShouldBlockNativeResponder: () => false
  }), [size]);

  if (!source) return <BugArtImage bugId={bugId} size={size} />;

  return (
    <View {...pan.panHandlers} style={[styles.stage, { height: size, width: size }, { touchAction: "pan-y" } as ViewStyle]}>
      <Animated.View
        style={[
          styles.shadow,
          {
            height: size * 0.62,
            top: size * 0.6,
            transform: [
              { translateX: turn.x.interpolate({ inputRange: [-1, 1], outputRange: [size * 0.12, -size * 0.12] }) },
              { scaleY: 0.16 },
              { scaleX: turn.x.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.8, 1, 0.8] }) }
            ],
            width: size * 0.62
          }
        ]}
      />
      {layers.map((depth) => (
        <Animated.Image
          key={depth}
          accessible={false}
          resizeMode="contain"
          source={source}
          style={[
            styles.layer,
            depth > 0 && { opacity: 0.9, tintColor: "#1c140d" },
            {
              height: size,
              transform: [
                { perspective: 500 },
                { translateX: turn.x.interpolate({ inputRange: [-1, 1], outputRange: [depth * size * layerDepth, -depth * size * layerDepth] }) },
                { translateY: turn.y.interpolate({ inputRange: [-1, 1], outputRange: [depth * size * 0.006, -depth * size * 0.006] }) },
                { rotateY: turn.x.interpolate({ inputRange: [-1, 1], outputRange: [`${-maxYaw}deg`, `${maxYaw}deg`] }) },
                { rotateX: turn.y.interpolate({ inputRange: [-1, 1], outputRange: [`${maxPitch}deg`, `${-maxPitch}deg`] }) }
              ],
              width: size
            }
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    left: 0,
    position: "absolute",
    top: 0
  },
  shadow: {
    alignSelf: "center",
    backgroundColor: "rgba(16,32,24,0.16)",
    borderRadius: 999,
    position: "absolute"
  },
  stage: {
    alignItems: "center"
  }
});
