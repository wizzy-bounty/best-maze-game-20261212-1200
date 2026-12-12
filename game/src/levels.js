// The five gardens of one night. Each is harder for a named reason: a bigger
// hedge, more moon-seeds to detour for, thorned dead ends that sting, moths
// that hunt the lantern light, and a par time that stops forgiving.

export const GARDENS = [
  {
    name: "Garden I · First Hedge",
    cols: 15, rows: 11, seeds: 2, thorns: 3, moths: 0,
    braid: 0.10, parSeconds: 75, chalk: 14, pulses: 3,
    note: "Learn the lantern. Two moon-seeds wake the gate.",
    palette: { hedge: "#1d5c3a", hedgeLight: "#3f9e5f", floor: "#20343a", floorAlt: "#263e42", accent: "#ffd98a" },
  },
  {
    name: "Garden II · The Long Rows",
    cols: 19, rows: 13, seeds: 3, thorns: 6, moths: 0,
    braid: 0.08, parSeconds: 105, chalk: 12, pulses: 3,
    note: "Longer rows, and thorns in the dead ends. Mark your turns.",
    palette: { hedge: "#17503c", hedgeLight: "#35a06b", floor: "#1d3038", floorAlt: "#243b40", accent: "#ffe3a1" },
  },
  {
    name: "Garden III · Moth Weather",
    cols: 21, rows: 15, seeds: 3, thorns: 8, moths: 2,
    braid: 0.07, parSeconds: 130, chalk: 12, pulses: 2,
    note: "Moths hunt lantern light. A touch costs five seconds.",
    palette: { hedge: "#14452f", hedgeLight: "#2f9160", floor: "#1a2c36", floorAlt: "#21363e", accent: "#ffd98a" },
  },
  {
    name: "Garden IV · Thorn Chapel",
    cols: 25, rows: 17, seeds: 4, thorns: 13, moths: 3,
    braid: 0.05, parSeconds: 165, chalk: 10, pulses: 2,
    note: "Four seeds, few loops. Every wrong turn is a walk back.",
    palette: { hedge: "#0f3d2c", hedgeLight: "#278257", floor: "#172832", floorAlt: "#1e323a", accent: "#ffcf7d" },
  },
  {
    name: "Garden V · The Night Gardener",
    cols: 29, rows: 19, seeds: 4, thorns: 17, moths: 4,
    braid: 0.04, parSeconds: 205, chalk: 10, pulses: 2,
    note: "The whole hedge, awake. Bring the dawn home.",
    palette: { hedge: "#0c3527", hedgeLight: "#22754f", floor: "#14242f", floorAlt: "#1a2e37", accent: "#ffe9b0" },
  },
];

export const TOOL_RULES = {
  chalkKey: "C",
  pulseKey: "Space",
  pulsePenaltySeconds: 5,
  thornPenaltySeconds: 2,
  mothPenaltySeconds: 5,
  seedScore: 250,
  gateScore: 500,
};

export function starsForRun(seconds, parSeconds, steps, solutionSteps) {
  let stars = 1;
  if (seconds <= parSeconds) stars++;
  if (steps <= Math.ceil(solutionSteps * 1.55)) stars++;
  return stars;
}

export function scoreForRun({ seconds, parSeconds, steps, solutionSteps, seeds }) {
  const timeBonus = Math.max(0, Math.round((parSeconds - seconds) * 8));
  const routeBonus = Math.max(0, Math.round((solutionSteps * 1.8 - steps) * 3));
  return TOOL_RULES.gateScore + seeds * TOOL_RULES.seedScore + timeBonus + routeBonus;
}
