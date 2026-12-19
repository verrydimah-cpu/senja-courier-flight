// shots.js — deterministic screenshot poses (?shot=cover|rings|briefing|landing).
// Each pose parks the courier plane in a composed scene with a fixed clock,
// so the four dossier screenshots are real renders of the game's own code.

export const SHOT_NAMES = ['cover', 'rings', 'briefing', 'landing'];

// Returns a scene description main.js applies verbatim: mission, screen state,
// aircraft pose, ring progress and an optional toast line.
export function poseForShot(name) {
  switch (name) {
    case 'cover':
      // Golden hour over the channel: banked toward the next gold ring,
      // Pulau Kecil and its strip ahead, instruments lit.
      return {
        missionIndex: 0,
        screen: 'flying',
        ringIndex: 2,
        time: 12.3,
        toast: '',
        plane: {
          x: 1465, y: 238, z: 2115,
          heading: 0.72, pitch: 0.07, roll: -0.20,
          speed: 52, throttle: 0.74, fuel: 81, hull: 100,
        },
      };
    case 'rings':
      // Lantern rescue at deep dusk: steep bank through gusty air,
      // the next lantern ring centred ahead.
      return {
        missionIndex: 2,
        screen: 'flying',
        ringIndex: 2,
        time: 31.7,
        toast: '',
        plane: {
          x: 1080, y: 410, z: 4420,
          heading: -0.62, pitch: 0.03, roll: 0.42,
          speed: 55, throttle: 0.82, fuel: 54, hull: 92,
        },
      };
    case 'briefing':
      // Parked on Kecil Strip under the Mission 2 briefing card.
      return {
        missionIndex: 1,
        screen: 'briefing',
        ringIndex: 0,
        time: 4.0,
        toast: '',
        plane: null, // main.js parks her at the start strip
      };
    case 'landing':
      // Short final for Kecil Strip: low, slow, lined up on the lamps.
      return {
        missionIndex: 0,
        screen: 'flying',
        ringIndex: 4,
        time: 18.9,
        toast: 'Final approach — Kecil Strip',
        plane: {
          x: 2565, y: 118, z: 2620,
          heading: -0.35, pitch: -0.05, roll: 0.05,
          speed: 35, throttle: 0.34, fuel: 63, hull: 100,
        },
      };
    default:
      return null;
  }
}

export function shotNameFromUrl(search) {
  const params = new URLSearchParams(search);
  const name = params.get('shot');
  return SHOT_NAMES.includes(name) ? name : null;
}
