/* Names, clubs and other words that every player can see. Children play too, so the rude ones in English, Slovak, Czech and German, and the commonest of
 * the neighbours', do not get through: not into the register or an online room, and not onto the screen when somebody else's game let them pass.
 * It is a coarse sieve, on purpose: it leaves real names and places alone, and the button "Report" on a player's page is there for the rest. */
(function () {
  'use strict';
  /* The list is written in ROT13, so that nobody has to read it who does not want to. */
  const plain = t => t.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)), list = t => t.trim().split(' ').map(plain);
  /** Bad wherever they stand, also in the middle of a longer word or with dots in between. */
  const PART = list(
    'nefrubyr nffubyr oybjwbo ohyyfuvg ohmrenag puvyqcbea puhwbi pbpxfhpx phenx qvpxurnq qbwro qbcvpr qbcvpv qbcvmq qbfeng ' +
    'snttbg shpx tnfpunzore unwmry unaqwbo urvyuvgyre ubiane ubiabp wronp wrony wronan wronar wronal wrong wrorz wroah wroahg ' +
    'xvyyhefrys xvyylbhefrys xbxbg xbxbgv xergrafxn xheinsvk zbgureshx zeqnp zeqng zeqxn anwro anfeng avttn avttre bqwro ' +
    'bzeqna crqbsvy cvpbiva cvphf cvmqn cvmqh cbwro cbeauho cbfena cevwro ebmwro fvrturvy fxheira fxheilp fxheilf ' +
    'fcvreqny hwro ilwro ilzeq ilfeng ilfhxnz jnaxre juvgrcbjre jlcvreqny mnwro mnfena mwro mxheira mxheilf ' +
    'nefpuybpu uherafbua jvpufre fpujnamyhgfpu fpujhpugry zvfftroheg whqrafnh fpurvff irecvff ');
  /** Bad only as a word of its own, because harmless names have them inside. */
  const WHOLE = new Set(list(
    'nefpu ovgpu ovgpurf oylnq oylng ohmvx ohman ohmal ohmb puhw pvtbf pbpx pbpxf pbaaneq phag phagf plxn qrovy qrovyxb qvyqb ' +
    'snt sntf spx sbgmr shpx shpxrq shpxre shpxvat shx uvgyre ubian ubiab uhw uher vfvf wro wronx wror wroxb wrob xxx xxg ' +
    'xevcry xhaqn xhaql xhein xheivpxn xheib xheil xhejn znzeq zreqr zvreqn anmv anmvf artre arte artev ahggr cpxn craqrwb ' +
    'cravf cvpn cvpr cvpv cvpbivan cvph cvqbe cbea cbeab chffl chgn chgnva chgb encr encvfg ergneq fnybcr fpurvffr fpuynzcr frk frkl ' +
    'fuvg fuvggl fyhg fyhgf fenp fenpxn fenpxl gvgf intvan juber juberf ' +
    'nefpu svpx svpxra svpxg trsvpxg sbgmr sbgmra uher uhera ahggr ahggra xnanxr xnanxra fcnfg gvggra '));

  /** Real names that have a bad part inside. */
  const FINE = /kokotov(ic|a|ci|cova)?\b|jebav[yae]\w*|scunthorpe/g;

  const LOOKS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '€': 'e', '|': 'i', '(': 'c' };
  /** Letters of other alphabets that look like ours. */
  const TWIN = {
    а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ј: 'j', ı: 'i', ø: 'o', ł: 'l',
    đ: 'd', ß: 'ss'
  };
  const bare = t => String(t ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x00-\x7f]/g, c => TWIN[c] ?? c);
  const once = t => t.replace(/(.)\1+/g, '$1'), twice = t => t.replace(/(.)\1{2,}/g, '$1$1');                      // "kuuurva" is still what it was

  /** Is there a rude word in it? */
  function rude(text) {
    const t = bare(text).replace(FINE, ' '); if (!t.trim()) return false;
    const read = t.replace(/[0134578@$!€|(]/g, c => LOOKS[c] ?? c);
    for (const v of [t, read]) {
      const words = v.split(/[^a-z]+/).filter(Boolean); if (words.some(w => WHOLE.has(w) || WHOLE.has(twice(w)) || WHOLE.has(once(w)))) return true;
      /* spelled out, "k u r v a" or "k.u.r.v.a": single letters in a row are read as one word */
      const spelled = words.map(w => w.length === 1 ? w : ` ${w} `).join('').split(' ').filter(w => w.length > 2);
      if (spelled.some(w => WHOLE.has(w) || WHOLE.has(twice(w)) || WHOLE.has(once(w)))) return true;
      const all = twice(words.join('')), short = once(all); if (PART.some(p => all.includes(p) || once(p) === p && short.includes(p))) return true;
    }
    return false;
  }
  /** Somebody else's words: as they are, or `or` in place of rude ones. */
  const clean = (text, or = '') => rude(text) ? or : text;

  window.Words = { rude, clean };
})();
