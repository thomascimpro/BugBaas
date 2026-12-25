export type WorldFrame = { height: number; left: number; top: number; width: number };

const pictureRatio = 1948 / 900;

/** The garden fills the screen without distortion. Both the picture and the signs on Home use this. */
export function coverWorld(size: { height: number; width: number }): WorldFrame {
  const width = Math.max(size.width, size.height / pictureRatio);
  const height = width * pictureRatio;
  // On short screens the empty tree tops disappear first.
  return { height, left: (size.width - width) / 2, top: (size.height - height) * 0.55, width };
}

export function pointInWorld(frame: WorldFrame, x: number, y: number): { x: number; y: number } {
  return { x: frame.left + x * frame.width, y: frame.top + y * frame.height };
}
