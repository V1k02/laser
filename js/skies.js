/* The sky over the water. A sailor reads the wind in it, so it goes with the wind: a settled day is hazy with high thin clouds, a sea breeze has heaps of cloud,
   a front is grey and low, and a dry wind off the mountains or a summer trade blows out of a deep blue sky. Late on a quiet day the light turns warm.
   Which one it is comes from a number, so everybody in an online race sees the same, and a race against one's own best looks as it did. */
(function () {
  'use strict';
  const { clamp, lerp, smooth } = window.Phys;
  /* haze: the horizon and whatever lies far off. zen: straight up. fall: how soon one turns into the other. glow: round the sun. cover, soft: how high the noise must be for a cloud, and how hard its edge is
     (more cover is fewer clouds). dark, lit: the clouds' shadow and light side. veil: high thin streaks. sun: height of the sun, as in the vector (-.62, sun, .60). grey: how far the sun is hidden. lamp, power: colour and strength of its light */
  const SKIES = {
    fair: { haze: [.56, .72, .85], zen: [.085, .25, .56], fall: 3, glow: [1, .80, .55], cover: .52, soft: .20, dark: [.47, .55, .64], lit: [1.06, 1.03, .98], veil: 0, sun: .50, grey: 0, lamp: [1, .871, .686], power: 3.3 },
    hazy: { haze: [.63, .755, .84], zen: [.13, .315, .60], fall: 2.5, glow: [1.3, 1.10, .84], cover: .66, soft: .16, dark: [.55, .62, .70], lit: [1.05, 1.03, 1], veil: .85, sun: .50, grey: .06, lamp: [1, .89, .73], power: 3.1 },
    late: { haze: [.90, .62, .39], zen: [.095, .215, .47], fall: 3.5, glow: [1.9, .86, .28], cover: .58, soft: .20, dark: [.42, .36, .45], lit: [1.22, .84, .56], veil: .55, sun: .25, grey: 0, lamp: [1, .62, .30], power: 4.4 },
    blue: { haze: [.50, .69, .855], zen: [.045, .185, .515], fall: 3.7, glow: [1, .84, .62], cover: .645, soft: .13, dark: [.50, .58, .68], lit: [1.10, 1.07, 1.02], veil: .22, sun: .56, grey: 0, lamp: [1, .885, .72], power: 3.5 },
    grey: { haze: [.50, .575, .625], zen: [.23, .30, .37], fall: 1.7, glow: [.40, .39, .36], cover: .27, soft: .34, dark: [.245, .295, .355], lit: [.755, .785, .81], veil: 0, sun: .50, grey: .94, lamp: [.90, .95, 1], power: 1.5 }
  };
  /* Places where a strong wind comes with a blue sky (the mistral, the Ora, the bora, a summer sea breeze or trade), and where it comes with a front. */
  const DRY = [
    'garda', 'hyeres', 'palma', 'portoroz', 'miami', 'enoshima', 'sydney', 'koper', 'pula', 'oeiras', 'portimao', 'murcia', 'arzachena', 'thessaloniki', 'bodrum'
  ], WET = ['kiel', 'nida', 'slnava', 'mara', 'hvar', 'neuchatel', 'nechranice', 'warnemunde', 'dziwnow', 'parnu', 'stockholm'];
  /** The sky for a wind in knots. n: a number from 0 to 1, 0 the usual sky. at: the place's id in js/places.js. */
  function pick(kn, n = 0, at = '') {
    if (n <= 0) return 'fair'; const blow = kn >= 14, dry = DRY.includes(at) ? .85 : WET.includes(at) ? .25 : .45;
    if (blow) return n < dry ? n < dry * .7 ? 'blue' : 'fair' : 'grey';
    if (kn >= 10) return n < .50 ? 'fair' : n < .72 ? 'blue' : n < .86 ? 'hazy' : 'late';
    return n < .28 ? 'fair' : n < .62 ? 'hazy' : 'late';
  }
  const tone = (a, b, k) => Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], k)) : lerp(a, b, k), mix = (A, B, k) => Object.fromEntries(Object.keys(A).map(q => [q, tone(A[q], B[q], k)]));
  /** Its numbers in that wind: the usual sky closes as the wind gets up. */
  function of(name, kn) {
    const S = SKIES[name] || SKIES.fair; if (S !== SKIES.fair) return S;
    const k = smooth(13, 24, kn) * .75; return { ...S, cover: lerp(.52, .30, k), grey: k, power: 3.3 - 2 * k };
  }
  /** A number from 0 to 1 out of a race's own number, never 0. */
  const dice = seed => { let t = Math.round(seed * 1000) + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return clamp(((t ^ t >>> 14) >>> 0) / 4294967296, .001, 1); };
  window.Skies = { SKIES, pick, of, mix, dice };
})();
