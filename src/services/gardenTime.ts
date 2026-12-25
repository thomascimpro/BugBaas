export type Season = "winter" | "spring" | "summer" | "autumn";
export type DayPart = "morning" | "day" | "evening" | "night";

export function seasonFor(date: Date): Season {
  const month = date.getMonth();
  if (month === 11 || month <= 1) return "winter";
  if (month <= 4) return "spring";
  if (month <= 7) return "summer";
  return "autumn";
}

export function dayPartFor(date: Date): DayPart {
  const hour = date.getHours();
  if (hour >= 6 && hour < 10) return "morning";
  if (hour >= 10 && hour < 18) return "day";
  if (hour >= 18 && hour < 22) return "evening";
  return "night";
}
