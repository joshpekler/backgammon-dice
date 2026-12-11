const FACE_COUNT = 6;
const ACCEPT_BELOW = 252;

/** Draw a fresh ordered pair via unbiased rejection sampling of source bytes. */
export function createDice(source = globalThis.crypto) {
  if (typeof source?.getRandomValues !== 'function') {
    throw new Error('Randomness is unavailable in this browser.');
  }

  const bytes = new Uint8Array(128);
  let offset = bytes.length;

  function face() {
    for (;;) {
      if (offset === bytes.length) {
        source.getRandomValues(bytes);
        offset = 0;
      }
      const value = bytes[offset++];
      if (value < ACCEPT_BELOW) return 1 + (value % FACE_COUNT);
    }
  }

  return {
    roll() {
      return [face(), face()];
    },
  };
}

export function classifyRoll([first, second], mode) {
  if (mode === 'opening') {
    if (first === second) return { kind: 'tie', label: 'Tie. Roll again.', detail: 'Both players rolled the same number.' };
    const opener = first > second ? 1 : 2;
    return {
      kind: opener === 1 ? 'first' : 'second',
      label: `Player ${opener} opens`,
      detail: `Play ${first} and ${second} for the opening move.`,
    };
  }
  if (first === second) {
    return { kind: 'doubles', label: `Double ${first}s`, detail: `Play ${first} four times.` };
  }
  return { kind: 'turn', label: `${first} and ${second}`, detail: `Play a ${first} and a ${second}.` };
}
