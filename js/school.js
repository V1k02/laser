/* Training: every level explains one skill, shows it being sailed, then hands over the boat.
 * The demonstration is a virtual player: it uses the same tiller, ropes and body weight as you do, on the same physics.
 */
(function () {
  'use strict';
  const P = window.Phys, { D, KN, clamp, wrap, smooth } = P, abs = Math.abs, sign = Math.sign;
  const pct = x => Math.round(x * 100) + '%', by = (v, a, b) => v <= a ? 3 : v <= b ? 2 : 1, over = (v, a, b) => v >= a ? 3 : v >= b ? 2 : 1;
  const inTime = (a, b) => r => [by(r.t, a, b), tr`Done in ${Math.round(r.t)} seconds.`];
  const turned = (kind, a, b) => r => { const k = r.mans.filter(m => m.kind === kind).slice(-2), v = k.reduce((s, m) => s + m.kept, 0) / (k.length || 1); return [over(v, a, b), kind === 'tack' ? tr`You kept ${pct(Math.min(v, 1))} of your speed through each tack.` : tr`You kept ${pct(Math.min(v, 1))} of your speed through each gybe.`]; };
  const upwind = r => r.A > 37 && r.A < 57 && r.kn > .75 * r.target;

  const LEVELS = [
    { group: tr`First steps`, id: 'find-the-wind', name: tr`Find the wind`, line: tr`The no-go zone and sailing close-hauled`, kn: 9, a: -90,
      why: tr`No boat can sail straight into the wind. Inside about 40° either side of it the sail only flaps: that is the no-go zone. The closest course that still works is called close-hauled.`,
      steps: [tr`Start across the wind, on a beam reach.`, tr`Turn slowly toward the wind.`, tr`When the front edge of the sail shakes, you are too close.`, tr`Turn away a few degrees until it fills again. That is close-hauled.`],
      goals: [{ t: tr`Turn toward the wind until the sail shakes`, ok: r => r.A < 36, tip: r => tr`The red zone on the dial is the no-go zone` }, { t: tr`Turn away until the sail fills, then hold that course`, hold: 5, ok: r => r.A > 37 && r.A < 57 && r.kn > .6 * r.target, tip: r => r.A <= 37 ? tr`Too close. Turn away from the wind` : r.A >= 57 ? tr`Too far off. Turn toward the wind` : tr`That is close-hauled. Keep it there` }],
      *demo(d) { d.step(0); yield* d.sail(-90, 3.5); d.step(1); yield* d.sail(-68, 2.5, .5); yield* d.sail(-48, 2.5, .5); yield* d.sail(-31, r => r.A < 34, .6); d.step(2); yield* d.sail(-31, 1.6); d.step(3); yield* d.sail(-49, r => r.done > 1, 1, 24); yield* d.sail(-47, 1.5); }, score: inTime(45, 75) },

    { group: tr`First steps`, id: 'stop-and-go', name: tr`Stop and go`, line: tr`Lying-to: the way to stop anywhere`, kn: 9, a: -60, manual: ['sheet'],
      why: tr`A dinghy has no brake. To stop, point it on a close reach and let the sheet go. The sail flaps, the power is gone and you drift quietly. Pull the sheet in and you are off again. This is called lying-to.`,
      steps: [tr`Sail a close reach: the wind about 60° off the bow.`, tr`Let the sheet right out. The sail flaps and the boat slows.`, tr`Keep the bow where it is. Turning into the wind would leave you stuck.`, tr`Pull the sheet in until the sail fills, and go.`],
      goals: [{ t: tr`Let the sheet right out and stop`, hold: 2, ok: r => r.kn < 1.1 && r.A > 38 && r.A < 88, tip: r => r.A < 42 ? tr`Turn away from the wind a little` : r.A > 80 ? tr`Turn toward the wind, back to a close reach` : r.c.sheet > .2 ? tr`Sheet right out` : tr`Now wait. Keep the bow steady` }, { t: tr`Sheet in and get going again`, ok: r => r.kn > 3 && r.A < 95, tip: r => r.A < 42 ? tr`Turn away from the wind a little` : tr`Pull in until the sail stops flapping` }],
      *demo(d) { d.step(0); yield* d.sail(-60, 3); d.step(1); d.set('sheet', 0); yield* d.sail(-60, 4); d.step(2); yield* d.sail(-60, r => r.done > 0); yield* d.sail(-60, 1.5); d.step(3); d.trim(); yield* d.sail(-60, r => r.kn > 3.4, 1, 14); }, score: inTime(35, 60) },

    { group: tr`First steps`, id: 'trim-the-sail', name: tr`Trim the sail`, line: tr`When in doubt, let it out`, kn: 10, a: -90, manual: ['sheet'], ctl: { sheet: .95 },
      why: tr`A sail pulled in too far looks full but is stalled, and the boat only leans and drags. Let it out until the front edge just shakes, then pull in until it just stops. Every time you change course, trim again.`,
      steps: [tr`The sheet is in too tight here. The boat is slow.`, tr`Ease until the front edge of the sail begins to shake.`, tr`Pull in slowly until the shaking just stops.`, tr`Turn away from the wind and the sail needs easing again.`],
      goals: [{ t: tr`Ease the sheet until the sail starts to shake`, ok: r => r.b.flap > .22 && r.A > 65, tip: r => tr`Let the sheet out` }, { t: tr`Pull in until it just stops shaking`, hold: 3, ok: r => r.trimmed && r.A > 65, tip: r => r.off > 0 ? tr`A little too tight. Ease` : tr`Still shaking. Pull in` }, { t: tr`Turn away to a broad reach and trim again`, hold: 4, ok: r => r.trimmed && r.A > 115 && r.A < 155, tip: r => r.A <= 115 ? tr`Turn away from the wind` : r.A >= 155 ? tr`Too far. Turn back toward the wind a little` : r.off > .1 ? tr`Ease the sheet` : r.off < -.1 ? tr`Pull in a little` : tr`Nicely trimmed` }],
      *demo(d) { d.step(0); yield* d.sail(-90, 3); d.step(1); d.set('sheet', 0, .22); yield* d.sail(-90, r => r.done > 0, 1, 9); yield* d.sail(-90, 1); d.step(2); d.trim(.2); yield* d.sail(-90, r => r.done > 1, 1, 9); d.step(3); d.trim(); yield* d.sail(-132, r => r.done > 2, .5, 16); }, score: inTime(40, 75) },

    { group: tr`First steps`, id: 'sail-downwind', name: tr`Sail downwind`, line: tr`Boom out, daggerboard up`, kn: 10, a: -95, manual: ['sheet', 'board'],
      why: tr`On a run the wind comes from behind and simply pushes. The boom goes right out so the sail catches as much as it can. The daggerboard is no longer needed to stop you sliding sideways, so lift it part way: less drag, and the boat trips over it less.`,
      steps: [tr`Turn away from the wind until it is almost behind you.`, tr`Ease the sheet as you turn, until the boom is right out.`, tr`Lift the daggerboard about half way.`, tr`Stay a little off dead downwind so the boom cannot swing across by surprise.`],
      goals: [{ t: tr`Turn onto a run`, ok: r => r.A > 150, tip: r => tr`Turn away from the wind and ease the sheet` }, { t: tr`Boom right out`, ok: r => r.c.sheet < .3, tip: r => tr`Let the sheet out` }, { t: tr`Lift the daggerboard half way`, ok: r => r.c.board < .62, tip: r => window.TOUCH_UI ? tr`Press Board, then slide it up` : tr`Hold N, or press Daggerboard and slide it up` }, { t: tr`Hold the run`, hold: 7, ok: r => r.A > 146 && r.A < 176 && r.c.sheet < .36, tip: r => r.A >= 176 ? tr`Too straight. The boom could swing across` : r.A <= 146 ? tr`Turn away from the wind` : tr`Steady` }],
      *demo(d) { d.step(0); yield* d.sail(-95, 2); d.trim(.45); d.step(1); yield* d.sail(-163, r => r.A > 152, .5); d.set('sheet', .14); yield* d.sail(-163, 2.5); d.step(2); d.set('board', .45, .3); yield* d.sail(-163, 3); d.step(3); yield* d.sail(-163, 8); }, score: inTime(40, 70) },

    { group: tr`Turning`, id: 'tack', name: tr`Tack#turn`, line: tr`Turn the bow through the wind`, kn: 10, a: -46,
      why: tr`To get upwind you zigzag, and a tack is the corner of the zigzag. The bow swings through the no-go zone and the sail fills on the other side. For a few seconds there is no power, so the boat has to coast through on its speed.`,
      steps: [tr`Sail close-hauled with good speed. A slow boat stops half way.`, tr`Check the water is clear, then turn into the wind and keep turning.`, tr`As the boom comes across, duck and cross to the new side, facing forward.`, tr`Stop turning when the sail fills, about 90° from your old course, and build speed.`],
      goals: [{ t: tr`Sail close-hauled at good speed`, hold: 2, ok: upwind, tip: r => r.A >= 57 ? tr`Turn toward the wind` : tr`Build speed` }, { t: tr`Tack: turn through the wind to the other side`, ok: r => r.count('tack') > 0, tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : tr`Hold the turn toward the wind` }, { t: tr`Get your speed back, then tack again`, ok: r => r.count('tack') > 1, tip: r => r.kn < .75 * r.target ? tr`Build speed first` : tr`Now tack back` }],
      *demo(d) { d.step(0); yield* d.sail(-46, r => r.done > 0, 1, 8); yield* d.sail(-46, 1); d.step(1); yield* d.turn(1, r => r.A < 8); d.step(2); yield* d.turn(1, r => r.s < 0 && r.A > 20); d.step(3); yield* d.settle(); yield* d.sail(46, 3); d.step(1); yield* d.turn(-1, r => r.A < 8); d.step(2); yield* d.turn(-1, r => r.s > 0 && r.A > 20); d.step(3); yield* d.settle(); yield* d.sail(-46, 2); }, score: turned('tack', .62, .5) },

    { group: tr`Turning`, id: 'gybe', name: tr`Gybe#turn`, line: tr`Turn the stern through the wind`, kn: 9, a: -140,
      why: tr`Downwind you change sides by turning the stern through the wind. The sail is powered the whole time, so the boom crosses fast. Go in with speed: the faster you sail downwind, the less wind is left in the sail. Keep the boat flat.`,
      steps: [tr`Turn away onto a broad reach and get up to speed.`, tr`Check behind you, then keep turning away from the wind, smoothly.`, tr`The boom flies across. Duck, and cross to the new side.`, tr`Straighten up straight away. Turning on too far is what tips boats in.`],
      goals: [{ t: tr`Get up to speed on a broad reach`, hold: 2, ok: r => r.A > 125 && r.kn > .75 * r.target, tip: r => r.A <= 125 ? tr`Turn away from the wind` : tr`Build speed` }, { t: tr`Gybe: turn away until the boom crosses`, ok: r => r.count('gybe') > 0, tip: r => r.turning ? tr`Boom across. Let go and straighten up` : tr`Keep turning away from the wind` }, { t: tr`Gybe back the other way`, ok: r => r.count('gybe') > 1, tip: r => r.kn < .7 * r.target ? tr`Build speed first` : tr`Turn away from the wind again` }],
      *demo(d) { d.step(0); yield* d.sail(-145, r => r.done > 0, 1, 9); yield* d.sail(-150, 1); d.step(1); yield* d.turn(-1, r => r.s < 0, .75); d.step(2); yield* d.turn(-1, r => r.flipped, .6, 3); d.step(3); yield* d.settle(); yield* d.sail(150, 4); d.step(1); yield* d.turn(1, r => r.s > 0, .75); d.step(2); yield* d.turn(1, r => r.flipped, .6, 3); d.step(3); yield* d.settle(); yield* d.sail(-150, 2); }, score: turned('gybe', .78, .62) },

    { group: tr`Turning`, id: 'get-out-of-irons', name: tr`Get out of irons`, line: tr`Stuck facing the wind? Sail backwards`, kn: 9, a: 3, u: 0, stuck: true, body: 'push', ctl: { sheet: .2 },
      why: tr`A tack that runs out of speed leaves you in irons: stopped, pointing at the wind, with a rudder that does nothing. So give it some water flow, backwards. Push the boom out against the wind and the boat slides astern. In reverse the rudder works the other way round.`,
      steps: [tr`You are stopped, head to wind. Turning does nothing.`, tr`Push the boom out by hand and hold it. The boat starts to move backwards.`, tr`Now steer, and the bow goes the other way: boom out to the right, steer left, and the bow swings right.`, tr`When the bow is well off the wind, let the boom go, straighten up and sail off.`],
      goals: [{ t: tr`Push the boom out and slide backwards`, ok: r => r.b.push && r.b.u < -.45, tip: r => window.TOUCH_UI ? tr`Hold the button to push the boom out` : tr`Hold X to push the boom out` }, { t: tr`Keep the boom out and back the bow off the wind`, ok: r => r.A > 42, tip: r => !r.b.push ? tr`Keep holding the boom out` : r.c.tiller * r.b.push > -.3 ? r.b.push > 0 ? tr`Steer left. The bow will swing right` : tr`Steer right. The bow will swing left` : tr`That is it. Going backwards, the rudder works in reverse` }, { t: tr`Let the boom go and sail away`, ok: r => !r.b.push && r.kn > 2.4 && r.b.u > 0, tip: r => r.b.push ? tr`Let go of the boom` : r.A < 45 ? tr`Turn away from the wind` : tr`Straighten up and wait for speed` }],
      *demo(d) { d.step(0); yield* d.turn(0, 2.5); d.step(1); d.body(true); yield* d.turn(0, r => r.done > 0, 0, 6); d.step(2); yield* d.turn(-1, r => r.A > 48, .9, 12); d.step(3); d.body(false); yield* d.sail(65, r => r.done > 2, .7, 12); yield* d.sail(65, 2); }, score: inTime(24, 45) },

    { group: tr`Turning`, id: 'right-a-capsize', name: tr`Right a capsize`, line: tr`Everybody swims sooner or later`, kn: 10, a: -80, over: true, manual: ['sheet', 'vang', 'board'], ctl: { sheet: .8, vang: .6, board: .35 },
      why: tr`First rule: stay with the boat. Free the ropes before you pull it up, or the sail fills at once and throws you straight back in. The daggerboard is your lever, so it has to be all the way out.`,
      steps: [tr`Let the mainsheet run free.`, tr`Let the vang off, so the boom can swing.`, tr`Push the daggerboard all the way down. It is what you stand on.`, tr`Climb on the board, lean back and hold the edge of the deck. Boats like this swing toward the wind as they come up.`, tr`Slide back in, sort yourself out, then sheet in and go.`],
      goals: [{ t: tr`Let the mainsheet out`, ok: r => r.c.sheet < .25, tip: r => tr`Sheet out first` }, { t: tr`Let the vang off`, ok: r => r.c.vang < .3, tip: r => window.TOUCH_UI ? tr`Press Vang, then slide it up` : tr`Hold F, or press Vang and slide it up` }, { t: tr`Daggerboard all the way down`, ok: r => r.c.board > .9, tip: r => window.TOUCH_UI ? tr`Press Board, then slide it down` : tr`Hold B, or press Daggerboard and slide it down` }, { t: tr`Climb on the daggerboard and right the boat`, ok: r => !r.b.capsized, tip: r => r.b.righting ? tr`Lean back. Here it comes` : window.TOUCH_UI ? tr`Press the red button` : tr`Press Space` }, { t: tr`Sheet in and sail away`, ok: r => r.kn > 2.4 && !r.b.capsized, tip: r => r.A < 45 ? tr`Turn away from the wind` : tr`Pull the sheet in until the sail fills` }],
      *demo(d) { d.step(0); yield* d.wait(1.2); d.set('sheet', .05); yield* d.wait(1.8); d.step(1); d.set('vang', .15); yield* d.wait(2); d.step(2); d.set('board', 1); yield* d.wait(2); d.step(3); d.right(); yield* d.wait(r => r.done > 3, 7); d.step(4); d.trim(.3); yield* d.sail(-75, r => r.done > 4, .8, 14); yield* d.sail(-75, 1.5); }, score: inTime(38, 70) },

    { group: tr`Around the buoys`, id: 'beat-to-a-buoy', name: tr`Beat to a buoy`, line: tr`Zigzag upwind and pick your last tack`, kn: 11, a: -46, at: [0, 0], marks: [[0, -105]], span: 125, mid: [0, -52],
      why: tr`A buoy straight upwind can only be reached by zigzagging. Every tack costs a little, so use few of them. The one that matters most is the last: tack when the buoy is square off your shoulder, just past 90° to the side, and you will reach it.`,
      steps: [tr`Sail close-hauled. The buoy is off to one side.`, tr`Keep going until the buoy is a little more than 90° to your side.`, tr`Tack. Now you point at it, or just above it.`, tr`If you still can’t reach it, do not pinch. Tack twice more instead.`],
      goals: [{ t: tr`Tack upwind and reach the buoy`, mark: 0, ok: r => r.dist(0) < 9, tip: r => { const g = abs(r.bearing(0)); return r.A > 60 ? tr`Turn back up to close-hauled` : g > 92 ? tr`The buoy is square to your side. Tack now` : g > 25 ? tr`Keep going. Tack when the buoy is just past 90° to the side` : tr`You are pointing at it. Hold this course`; } }],
      *demo(d) { d.step(0); yield* d.sail(-46, 6); d.step(1); yield* d.sail(-46, r => abs(r.bearing(0)) > 98, 1, 60); d.step(2); yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle(); d.step(3); yield* d.sail(r => Math.max(44, r.to(0)), r => r.done > 0, 1, 60); }, score: inTime(82, 120) },

    { group: tr`Around the buoys`, id: 'round-the-windward-buoy', name: tr`Round the windward buoy`, line: tr`From a beat to a run, buoy on your left`, kn: 10, a: -46, at: [36, 22], marks: [[0, 0]], span: 70, mid: [0, 4], manual: ['sheet', 'board'], lost: r => !r.i && r.b.x < -8 ? tr`You went past below the buoy. Press Restart and aim higher` : '',
      why: tr`At the top of the course you turn from close-hauled to a run. The boat only wants to turn away from the wind when it is flat and the sail is eased. If it heels with the sheet in tight, it fights you and heads back up.`,
      steps: [tr`Aim one boat length to the side of the buoy. Never pinch at it.`, tr`As the buoy comes level, ease the sheet and keep the boat flat.`, tr`Turn away smoothly, easing all the way round.`, tr`Once you are running, lift the daggerboard half way.`],
      goals: [{ t: tr`Pass above the buoy, leaving it on your left`, mark: 0, ok: r => r.passed(0, 'above'), tip: r => r.A > 60 ? tr`Turn back up toward the wind` : tr`Aim just to the right of the buoy` }, { t: tr`Ease the sheet and turn away around it`, mark: 0, ok: r => r.A > 135 && r.b.x < 0, tip: r => r.c.sheet > .5 ? tr`Ease the sheet as you turn` : tr`Keep turning away from the wind` }, { t: tr`Run past it with the boom out and the daggerboard half up`, ok: r => r.b.z > 8 && r.c.board < .65 && r.c.sheet < .45, tip: r => r.c.sheet >= .45 ? tr`Ease the sheet` : r.c.board >= .65 ? tr`Lift the daggerboard half way` : tr`Keep running` }],
      *demo(d) { d.step(0); d.trim(); yield* d.sail(r => Math.min(-45, r.to([3.6, -3.2])), r => r.b.x < 6 && r.b.z < 2, 1, 40); yield* d.sail(-46, r => r.done > 0, 1, 10); d.step(1); d.trim(.6); yield* d.sail(-90, .7, .8); d.step(2); yield* d.sail(-168, r => r.A > 150, .85, 9); d.step(3); d.set('board', .45, .4); yield* d.sail(-168, r => r.done > 2, 1, 14); yield* d.sail(-168, 1.5); }, score: r => { const n = r.near[0]; return r.touched ? [1, tr`You touched the buoy. In a race that costs a One-Turn Penalty.`] : [by(n, 7, 11), tr`Closest point ${num(n, 1)} m from the buoy, without touching it.`]; } },

    { group: tr`Around the buoys`, id: 'round-the-leeward-buoy', name: tr`Round the leeward buoy`, line: tr`Wide in, tight out`, kn: 10, a: 171, at: [-14, -42], marks: [[0, 0]], span: 70, mid: [0, -8], manual: ['sheet', 'board'], ctl: { board: .4, sheet: .15 }, lost: r => r.i < 3 && r.b.x > 2 && r.b.z < 0 && r.near[0] < 30 ? tr`You cut inside the buoy. Press Restart and go wider` : r.i < 3 && (r.b.z > 45 || r.b.x < -60) ? tr`Too far away now. Press Restart` : '',
      why: tr`Turning tightly right at the buoy leaves you far below it when you come out. So start wide and finish close: you leave the buoy already close-hauled, right beside it, and nobody can slip in between. Get your jobs done before the turn, not in it.`,
      steps: [tr`Daggerboard down well before the buoy.`, tr`Come in wide, two or three boat lengths to the side.`, tr`Turn gradually and pull the sheet in at the same rate as you turn.`, tr`Pass close to the buoy as you reach close-hauled, then hike and go.`],
      goals: [{ t: tr`Daggerboard down before you get there`, mark: 0, ok: r => r.c.board > .9, tip: r => window.TOUCH_UI ? tr`Press Board, then slide it down` : tr`Hold B` }, { t: tr`Go past wide, with the buoy on your left`, mark: 0, ok: r => r.b.z > -3 && r.b.x < -4, tip: r => r.b.x > -7 ? tr`Wider. Leave room to turn` : tr`Good line. Start turning as the buoy comes level` }, { t: tr`Turn left and sheet in, out close to the buoy`, mark: 0, ok: r => r.b.x > 0 && r.b.z > 0 && r.A < 66 && r.s < 0, tip: r => r.off < -.2 ? tr`Turn left and pull the sheet in` : tr`Keep turning, up to close-hauled` }, { t: tr`Hold close-hauled and leave the buoy behind`, hold: 2.5, ok: r => r.A > 36 && r.A < 66 && r.s < 0, tip: r => r.off < -.15 ? tr`Sheet in` : tr`Hike and go` }],
      *demo(d) { d.step(0); d.set('board', 1); yield* d.sail(172, 2.5); d.step(1); yield* d.sail(r => r.to([-8.5, -2]), r => r.b.z > -4.5, 1, 30); d.step(2); d.trim(.55); yield* d.sail(105, r => r.b.z > 1.5 || r.b.x > -3, .7, 8); yield* d.sail(50, r => r.A < 60, .7, 12); d.step(3); yield* d.sail(46, r => r.done > 3, 1, 12); yield* d.sail(46, 2); }, score: r => { const e = r.exit || 20; return r.touched ? [1, tr`You touched the buoy. In a race that costs a One-Turn Penalty.`] : [by(e, 6.5, 10), tr`You came out ${num(e, 1)} m from the buoy. One boat length is 4.2 m.`]; } },

    { group: tr`Around the buoys`, id: 'start-on-the-gun', name: tr`Start on the gun`, line: tr`Wait, then hit the line at full speed`, kn: 10, a: -58, at: [10, 21], line_: true, span: 95, mid: [0, 4], manual: ['sheet'], ctl: { sheet: 0 }, u: .3, count: 30,
      why: tr`You may not be over the line before the gun, and being late at full speed is no better than being early. So wait just below the line with the sail flapping, and leave yourself room to accelerate. A dinghy needs about eight seconds to get going.`,
      steps: [tr`Wait below the line, on a close reach with the sheet eased.`, tr`Creep forward with a little sheet if you slip too far back.`, tr`With about ten seconds left, sheet in and build speed.`, tr`Come up to close-hauled and cross just after the gun.`],
      goals: [{ t: tr`Cross the line just after the gun`, ok: r => r.crossed !== undefined, tip: r => r.clock < -11 ? (r.b.z < 9 ? tr`Very close to the line. Sheet right out` : r.b.z > 30 ? tr`Drifting back. A little sheet to creep forward` : tr`Hold here with the sail flapping`) : r.clock < 0 ? (r.b.z < 4 ? tr`Careful. Not over yet` : tr`Sheet in and go`) : r.b.z < 0 ? tr`Over early. Go back below the line and start again` : tr`Go, go` }],
      *demo(d) { d.step(0); const pace = r => window.targetSpeed(10, 47 * D, r.b.rig) / window.targetSpeed(10, 47 * D); yield* d.sail(-58, r => r.clock > -22 / pace(r)); d.step(1); yield* d.sail(-58, r => { d.set('sheet', r.b.z > 24 ? .4 : 0); const v = pace(r); return r.clock > -r.b.z / 1.55 / v - 5.4 / v - .5; }   /* a smaller sail needs a longer run */); d.step(2); d.trim(.5); yield* d.sail(-56, 3); d.step(3); yield* d.sail(-47, r => r.done > 0, 1, 20); yield* d.sail(-47, 2.5); }, score: r => { if (r.early) return [1, tr`You were over early and had to restart. Crossed ${num(r.crossed, 1)} seconds after the gun.`]; const s = Math.min(by(r.crossed, 2, 5), over(r.speed, .75, .55)); return [s, tr`Crossed ${num(r.crossed, 1)} seconds after the gun at ${pct(Math.min(1, r.speed))} of full speed.`]; } },

    { group: tr`Around the buoys`, id: 'penalty-turn', name: tr`Penalty turn`, line: tr`One tack and one gybe, same direction`, kn: 10, a: -46,
      why: tr`Touch a buoy and you owe a One-Turn Penalty: one tack and one gybe, turning the same way all through. Break a right-of-way rule and you owe two turns. Get clear of other boats first, then spin promptly.`,
      steps: [tr`Sail clear, with speed on.`, tr`Tack, and keep the helm over.`, tr`Turn on down away from the wind, straight into the gybe.`, tr`Keep turning until you are close-hauled again.`],
      goals: [{ t: tr`Turn a full circle without changing direction`, bar: r => abs(r.spin) / 325, ok: r => abs(r.spin) > 325 && r.count('any') > 1, tip: r => abs(r.spin) < 30 ? tr`Pick a side and hold the turn` : tr`Keep turning the same way` }, { t: tr`Back to close-hauled`, hold: 1.5, ok: r => r.A > 36 && r.A < 62, tip: r => r.A >= 62 ? tr`Turn toward the wind` : tr`Bear away a little` }],
      *demo(d) { d.step(0); yield* d.sail(-46, 3); d.step(1); yield* d.turn(1, r => r.s < 0 && r.A > 40); d.step(2); yield* d.turn(1, r => r.s > 0, .85); yield* d.turn(1, r => r.A < 100, .85, 9); d.step(3); yield* d.sail(-48, r => r.done > 1, .9, 14); yield* d.sail(-46, 1.5); }, score: inTime(32, 50) },

    { group: tr`Advanced`, id: 'handle-a-gust', name: tr`Handle a gust`, line: tr`Ease, hike, trim`, kn: 12, a: -46, manual: ['sheet', 'hike'], ctl: { hike: .55 }, gusts: true,
      why: tr`A gust shows as a dark patch on the water before it arrives. Heel is slow, so the aim is to turn the extra wind into speed instead. The order is always the same: ease, hike, trim. Ease as it hits, lean out hard, and pull back in as the boat takes off.`,
      steps: [tr`Watch the water. Dark ripples mean more wind is coming.`, tr`Ease the sheet the moment it hits.`, tr`Hike out hard to keep the boat flat.`, tr`As the boat speeds up, trim back in. When the gust goes, lean in again.`],
      goals: [1, 2, 3].map(n => ({ t: tr`Keep it flat through gust ${n} of 3`, bar: r => r.gustP, ok: r => r.gustN >= n, tip: r => r.gustSay })),
      *demo(d) { for (let n = 0; n < 3; n++) { d.step(0); d.set('hike', .5); d.trim(); yield* d.sail(-46, r => r.gustOn || r.done > n, 1, 14); d.step(1); d.set('sheet', .52, .75); yield* d.sail(-46, .7); d.step(2); d.set('hike', 1, .9); yield* d.sail(-46, 1.6); d.step(3); d.trim(.25); yield* d.sail(-46, r => r.done > n, 1, 12); } yield* d.sail(-46, 1.5); }, score: r => [by(r.worst, 13, 20), tr`Most heel in a gust: ${Math.round(r.worst)}°.`] },

    { group: tr`Advanced`, id: 'tame-a-strong-wind', name: tr`Tame a strong wind`, line: tr`Cunningham, vang and outhaul`, kn: 19, a: -48, manual: ['vang', 'cunningham', 'outhaul'], ctl: { vang: .3, cunningham: .05, outhaul: .25 },
      why: tr`When you can hike no harder, take power out of the sail. The cunningham pulls the depth forward and lets the top open. The vang bends the mast and holds the boom down when you ease. The outhaul flattens the foot.`,
      steps: [tr`The sail is set for light wind. The boat heels and staggers.`, tr`Pull the cunningham on hard.`, tr`Vang on hard, so easing the sheet spills wind without the boom flying up.`, tr`Outhaul tight, for a flat foot.`, tr`Now drive it: flat, fast, close-hauled.`],
      goals: [{ t: tr`Cunningham on`, ok: r => r.c.cunningham > .75, tip: r => window.TOUCH_UI ? tr`Press Cunn., then slide it down` : tr`Hold T, or press Cunningham` }, { t: tr`Vang on`, ok: r => r.c.vang > .7, tip: r => window.TOUCH_UI ? tr`Press Vang, then slide it down` : tr`Hold R, or press Vang` }, { t: tr`Outhaul tight`, ok: r => r.c.outhaul > .72, tip: r => window.TOUCH_UI ? tr`Press Outhaul, then slide it down` : tr`Hold Y, or press Outhaul` }, { t: tr`Sail flat and fast upwind`, hold: 7, ok: r => r.A > 36 && r.A < 60 && abs(r.lee) < 14 && r.kn > .75 * r.target, tip: r => r.A >= 60 ? tr`Turn toward the wind` : r.lee >= 14 ? tr`Turn up a touch to ease the pressure` : tr`Flat and fast. Hold it` }],
      *demo(d) { d.step(0); yield* d.sail(-48, 3); d.step(1); d.set('cunningham', .95); yield* d.sail(-47, 2.6); d.step(2); d.set('vang', .85); yield* d.sail(-47, 2.2); d.step(3); d.set('outhaul', .9); yield* d.sail(-47, 2.4); d.step(4); yield* d.sail(-47, r => r.done > 3, 1, 20); yield* d.sail(-47, 1.5); }, score: inTime(35, 60) },

    { group: tr`Advanced`, id: 'roll-tack', name: tr`Roll tack`, line: tr`Use your weight to swing the boat round`, kn: 6, a: -46, body: 'roll', slow: .6,
      why: tr`In light wind an ordinary tack nearly stops the boat. In a roll tack you pull it over on top of you as the bow passes the wind, wait for the boom, then cross and squeeze it flat. That last squeeze fans the sail and gives the speed back. Racing rules allow it as long as you come out no faster than you went in.`,
      steps: [tr`Sail close-hauled at full speed. Let the boat lean a touch away from the wind, so it heads up by itself.`, tr`Turn gently. Too much rudder is a brake.`, tr`As the bow reaches the wind, lean out hard on the old side and roll the boat over you.`, tr`Wait. Stay there until the boom has crossed.`, tr`Now cross, lean out on the new side and flatten the boat, sheeting in as it comes up.`],
      goals: [{ t: tr`Sail close-hauled at full speed`, hold: 2, ok: upwind, tip: r => r.A >= 57 ? tr`Turn toward the wind` : tr`Build speed` }, ...[1, 2].map(n => ({ t: n === 1 ? tr`Roll tack` : tr`And roll tack back again`, ok: r => r.rolls('tack') >= n, tip: r => r.b.body === 1 ? (r.crossedBoom ? tr`Boom is across. Let go now to flatten` : tr`Hold it. Wait for the boom`) : r.b.body === 2 ? tr`Across, and squeeze it flat` : r.last && !r.last.rolled && r.last.age < 6 ? tr`No roll that time. Try again` : r.last && r.last.rolled && r.last.age < 6 && r.man ? tr`Good roll. Let it settle` : r.turning ? tr`Roll now` : r.kn < .75 * r.target ? tr`Build speed first` : window.TOUCH_UI ? tr`Turn into the wind, then hold the roll button` : tr`Turn into the wind, then hold X` }))],
      *demo(d) { for (const s of [1, -1]) { d.step(0); yield* d.sail(-46 * s, r => r.kn > .82 * r.target && r.goal > 0, 1, 12); yield* d.sail(-46 * s, 1); d.step(1); yield* d.turn(s, r => r.A < 14, .75); d.step(2); d.body(true); yield* d.turn(s, r => r.A < 4 || r.flipped, .75); d.step(3); yield* d.turn(s, r => r.flipped && r.A > 17, .75, 5); d.step(4); d.body(false); yield* d.settle(); } yield* d.sail(-46, 2); }, score: turned('tack', .77, .68) },

    { group: tr`Advanced`, id: 'roll-gybe', name: tr`Roll gybe`, line: tr`The same trick with the wind behind`, kn: 7, a: -150, body: 'roll', slow: .6,
      why: tr`A light wind gybe can leave the boom hanging on the old side. Roll the boat over you, away from the sail, and it turns by itself with hardly any rudder. A tug on the sheet brings the boom over. Then cross and flatten it to shoot off on the new side.`,
      steps: [tr`Sail a broad reach with good speed.`, tr`Turn away. Lean out and roll the boat over you: the heel helps it turn.`, tr`As the stern passes the wind, a sharp tug on the sheet brings the boom across.`, tr`Cross once the boom is over, and flatten the boat. Straighten up at the same time.`],
      goals: [{ t: tr`Get up to speed on a broad reach`, hold: 2, ok: r => r.A > 130 && r.kn > .75 * r.target, tip: r => r.A <= 130 ? tr`Turn away from the wind` : tr`Build speed` }, ...[1, 2].map(n => ({ t: n === 1 ? tr`Roll gybe` : tr`And roll gybe back again`, ok: r => r.rolls('gybe') >= n, tip: r => r.b.body === 1 ? (r.crossedBoom ? tr`Boom is across. Let go now to flatten` : tr`Hold it and keep turning`) : r.b.body === 2 ? tr`Across, and squeeze it flat` : r.man && r.man.rolled ? tr`Good roll. Let it settle` : r.last && !r.last.rolled && r.last.age < 6 ? tr`No roll that time. Try again` : r.kn < .7 * r.target ? tr`Build speed first` : window.TOUCH_UI ? tr`Turn away from the wind and hold the roll button` : tr`Turn away from the wind and hold X` }))],
      *demo(d) { for (const s of [1, -1]) { d.step(0); yield* d.sail(-150 * s, r => r.kn > .8 * r.target && r.goal > 0, 1, 12); yield* d.sail(-152 * s, 1.5); d.step(1); d.body(true); yield* d.turn(-s, r => r.A > 172, .6); d.step(2); yield* d.turn(-s, r => r.flipped, .55, 5); d.step(3); yield* d.turn(0, .25); d.body(false); yield* d.settle(); } yield* d.sail(-150, 2); }, score: turned('gybe', .8, .72) },

    { group: tr`Advanced`, id: 'gybe-in-a-breeze', name: tr`Gybe in a breeze`, line: tr`Fast in, flat, and steer back under it`, kn: 17, a: -125, manual: ['board'], ctl: { board: .9 },
      why: tr`In strong wind the instinct is to slow down before gybing. Do the opposite. At full speed downwind you are running away from the wind, so the sail is light when it crosses. Steer an S: turn through, then steer back the moment the boom goes over, to keep the boat under the sail.`,
      steps: [tr`Lift the daggerboard half way, so the boat cannot trip over it.`, tr`Get to full speed on a broad reach, and keep the boat flat.`, tr`Turn through in one smooth movement at top speed.`, tr`As the boom crosses, steer back the other way for a moment. That is the S.`, tr`Balance the boat, then carry on.`],
      goals: [{ t: tr`Daggerboard half up`, ok: r => r.c.board < .65, tip: r => window.TOUCH_UI ? tr`Press Board, then slide it up` : tr`Hold N` }, { t: tr`Full speed on a broad reach`, hold: 1.5, ok: r => r.A > 125 && r.kn > .75 * r.target, tip: r => r.A <= 125 ? tr`Turn away from the wind` : tr`Build speed` }, ...[1, 2].map(n => ({ t: n === 1 ? tr`Gybe at full speed` : tr`And gybe back`, ok: r => r.count('gybe') >= n, tip: r => r.turning ? tr`Let go as the boom crosses and the boat steers back under the sail` : r.kn < .7 * r.target ? tr`Too slow. Build speed first` : tr`Turn away from the wind, smoothly` }))],
      *demo(d) { d.step(0); d.set('board', .45); yield* d.sail(-130, 2.2); for (const s of [1, -1]) { d.step(1); yield* d.sail(-148 * s, r => r.goal > (s > 0 ? 1 : 2) && r.kn > .8 * r.target, .8, 10); yield* d.sail(-150 * s, 1); d.step(2); yield* d.turn(-s, r => r.sgn === s, .6); yield* d.turn(-s, r => r.flipped, .5, 2.5); d.step(3); yield* d.settle(); d.step(4); } yield* d.sail(-148, 2); }, score: r => { const h = Math.max(...r.mans.filter(m => m.kind === 'gybe').slice(-2).map(m => m.heel)); return [by(h, 16, 26), tr`Most heel in the gybes: ${Math.round(h)}°.`]; } }
  ];
  LEVELS.forEach((L, i) => { L.n = i + 1; });

  /* ---------- one go at a level, by the player or by the demonstrator ---------- */
  class Run {
    constructor(game, L, show) { this.g = game; this.L = L; this.show = show; this.begin(); }
    begin() {
      const { g, L } = this, b = this.b = g.me, w = g.wind, c = this.c = b.ctl, at = L.at || [0, 0], man = L.manual || [];
      w.hit = 1; w.gust = L.gusts || L.count ? 0 : .25; g.keys = {}; g.pad = undefined; g.turn = undefined; g.course = undefined;
      b.reset(at[0], at[1], wrap(w.from + L.a * D)); const kn = L.kn, tg = window.targetSpeed(kn, L.a * D, b.rig) / KN;
      Object.assign(c, P.rigGuide(kn, L.a * D, b.rig), { tiller: 0, hike: .5 }); b.windFrom = w.from; b.twa = wrap(w.from - b.heading); b.tws = w.mean; b.settle(w.from); b.u = b.way = b.sog = L.u ?? tg * .8; if (Math.abs(L.a) > 30) { b.awa = b.twa * .8; b.aws = w.mean; c.sheet = b.idealSheet(); }
      for (const [id, f] of Object.entries(window.AUTO_LINES)) c[f] = !man.includes(id); Object.assign(c, L.ctl); if (L.stuck) b.stuck = 1;
      if (L.over) { b.u = 0; b.capsized = 5; b.heel = -94 * D * sign(b.twa || wrap(w.from - b.heading)); }
      Object.assign(this, { t: 0, i: 0, held: 0, mans: [], man: null, s: sign(wrap(w.from - b.heading)) || 1, sgn: 0, spin: 0, lastH: b.heading, buf: [], near: (L.marks || []).map(() => 99), touched: false, dunked: 0, finished: false, clock: L.count ? -L.count : 0, crossed: undefined, early: false, gustT: -6, gustN: 0, gustP: 0, gustOn: false, gustHeel: 0, worst: 0, gustSay: tr`Hold close-hauled. A gust is on its way`, stepN: 0, wants: {}, face: b.face, flipT: 9, trail: [], px: b.x, pz: b.z });
      this.sense(0); if (this.show) this.script = L.demo(this.hands());
    }
    get goal() { return this.i; } get done() { return this.i; }
    get last() { return this.man || this.mans[this.mans.length - 1]; }
    get turning() { return !!this.g.turn; }
    get flipped() { return this.flipT < 2.5; }
    get crossedBoom() { return this.b.face !== this.b.bodySide; }
    count(k) { return k === 'any' ? this.mans.length + (this.man ? 1 : 0) : this.mans.filter(m => m.kind === k).length; }
    rolls(k) { return this.mans.filter(m => m.kind === k && m.rolled).length; }
    pt(m) { return Array.isArray(m) ? m : this.L.marks[m]; }
    dist(m) { const p = this.pt(m); return Math.hypot(this.b.x - p[0], this.b.z - p[1]); }
    /** Degrees off the bow, positive to starboard. */
    bearing(m) { const p = this.pt(m); return wrap(Math.atan2(p[0] - this.b.x, -(p[1] - this.b.z)) - this.b.heading) / D; }
    /** Course to a point as an angle off the wind; positive is wind from port. */
    to(m) { const p = this.pt(m); return wrap(Math.atan2(p[0] - this.b.x, -(p[1] - this.b.z)) - this.b.windFrom) / D; }
    passed(m) { const p = this.pt(m); return this.px > p[0] && this.b.x <= p[0] && this.b.z < p[1] && this.b.z > p[1] - 20; }

    /** What the level's goals and tips look at. */
    sense(dt) {
      const b = this.b, L = this.L, twa = wrap((b.windFrom ?? this.g.wind.from) - b.heading);
      this.A = abs(twa) / D; this.kn = b.sog * KN; this.lee = -b.windward * b.heel / D; this.target = Math.max(.5, window.targetSpeed(this.g.wind.mean * KN, twa, b.rig));
      this.off = this.c.sheet - b.idealSheet(); this.trimmed = abs(this.off) < .13 && b.flap < .3;
      const dh = wrap(b.heading - this.lastH) / D; this.lastH = b.heading; this.spin = dh * this.spin < 0 && abs(dh) > .02 * dt * 60 ? this.spin * Math.max(0, 1 - dt * 3) + dh : this.spin + dh; if (abs(b.r) < .06) this.spin *= Math.max(0, 1 - dt * .6);
      this.flipT += dt; if (b.face !== this.face) { this.face = b.face; this.flipT = 0; }
      this.buf.push([this.t, b.sog, abs(b.heel) / D, b.body === 1]); while (this.buf.length && this.buf[0][0] < this.t - 5) this.buf.shift();
      const s = sign(twa);
      if (s !== this.s && this.A > 2 && this.A < 178) {                                            // through the wind
        this.s = s; const kind = this.A < 90 ? 'tack' : 'gybe', old = this.buf.filter(q => q[0] < this.t - 1.2), inn = Math.max(.4, ...old.map(q => q[1])), w = this.buf.filter(q => q[0] > this.t - 2.5);
        if (this.man && L.id === 'penalty-turn') this.mans.push(this.man);
        this.man = { kind, inn, sum: 0, n: 0, age: 0, ok: 0, heel: Math.max(0, ...w.map(q => q[2])), used: w.some(q => q[3]), rolled: false, kept: 0 };
      }
      this.sgn = -s; const m = this.man;                                                            // sgn: side the bow points, +1 starboard of the wind
      if (m) {
        m.age += dt; if (m.age < 5) { m.sum += b.sog * dt; m.n += dt; } m.heel = Math.max(m.heel, abs(b.heel) / D); if (b.body === 1) m.used = true; if (m.used && b.squeeze > .35) m.rolled = true;
        const set = b.capsized ? false : abs(b.r) < .16 && abs(b.heel) < 12 * D && !b.body && (m.kind === 'tack' ? this.A > 35 : this.A < 174); m.ok = set ? m.ok + dt : 0;
        if (m.ok > .5 && m.age > 2.5) { m.kept = m.sum / Math.max(.1, m.n) / m.inn; if (this.kn > .4) this.mans.push(m); this.man = null; } else if (b.capsized) this.man = null;
      }
      (L.marks || []).forEach((p, i) => { this.near[i] = Math.min(this.near[i], this.dist(i)); });
      if (b.capsized && !L.over && !this.wet) this.dunked++; this.wet = !!b.capsized;
    }
    /** Advance the level. Returns true when it is complete. */
    step(dt) {
      if (this.finished) return true; const { b, L, g } = this; this.t += dt; if (L.count) this.clock += dt; this.sense(dt);
      if (g.touched) { this.touched = true; g.touched = false; }
      if (L.gusts) this.gust(dt);
      if (L.count) {                                                                                // the start line runs along z = 0
        const p = window.COURSE, cross = this.pz >= 0 && b.z < 0 && b.x > p.pin[0] && b.x < p.boat[0];
        if (this.clock < 0 ? false : b.z < 0 && this.clock - dt < 0) this.early = true;
        if (cross && this.clock >= 0 && this.crossed === undefined) { this.crossed = this.clock; this.speed = this.kn / this.target; }
      }
      if (L.id === 'round-the-leeward-buoy' && this.i > 1 && this.exit === undefined && this.pz > -99 && b.x > 0 && b.z > -30 && this.A < 70) this.exit = this.dist(0);
      const G = L.goals[this.i], ok = !!G.ok(this); this.px = b.x; this.pz = b.z;
      this.held = ok ? this.held + dt : Math.max(0, this.held - dt * 2);
      if (ok && this.held >= (G.hold || 0)) { this.i++; this.held = 0; if (this.i >= L.goals.length) { this.finished = true; return true; } }
      if ((this.trailT = (this.trailT || 0) + dt) > .25) { this.trailT = 0; this.trail.push([b.x, b.z]); if (this.trail.length > 700) this.trail.shift(); }
      return false;
    }
    get progress() { const G = this.L.goals[Math.min(this.i, this.L.goals.length - 1)]; return clamp(G.bar ? G.bar(this) : G.hold ? this.held / G.hold : 0, 0, 1); }
    get tip() { const no = this.L.lost && this.L.lost(this); if (no) return no; const G = this.L.goals[this.i]; return G && G.tip ? G.tip(this) : ''; }
    /** Gusts by appointment: a warning, seven seconds of wind, then a rest. */
    gust(dt) {
      const w = this.g.wind; if (this.b.capsized) { this.gustT = -7; w.hit = 1; this.gustOn = false; return; }
      this.gustT += dt; const T = this.gustT, on = T >= 0 && T < 7.5; w.hit = 1 + .62 * smooth(0, .8, T) * (1 - smooth(6, 7.5, T));
      if (on && !this.gustOn) this.gustHeel = 0; this.gustOn = on; this.gustP = clamp(T / 7.5, 0, 1); if (on) this.gustHeel = Math.max(this.gustHeel, this.lee);
      this.gustSay = T < -3 ? tr`Hold close-hauled. A gust is on its way` : T < 0 ? tr`Gust in ${Math.ceil(-T)}` : T < 1.2 ? tr`Ease` : T < 3 ? tr`Hike hard` : T < 7.5 ? tr`Trim back in as the boat speeds up` : '';
      if (T >= 7.5) { if (this.gustHeel < 24 && this.A < 70) { this.gustN++; this.worst = Math.max(this.worst, this.gustHeel); this.missed = false; } else this.missed = true; this.gustT = -6; this.gustP = 0; }
      if (this.missed && T < -3) this.gustSay = this.A >= 70 ? tr`Come back up to close-hauled for the next one` : tr`Too much heel that time. Ease sooner. Here comes another`;
    }
    result() { const [s, text] = this.L.score(this); return this.dunked ? [1, tr`You got there, with a swim on the way. ` + text] : [s, text]; }

    /* ---------- the demonstrator's hands ---------- */
    hands() {
      const R = this, g = this.g, b = this.b, flip = () => g.assist.push ? -1 : 1, until = (u, max) => { let t = 0; const f = typeof u === 'function' ? u : () => t >= u; return () => { t += R.dt; return !f(R) && t < (max || (typeof u === 'function' ? 25 : 1e9)); }; };
      return {
        step(n) { R.stepN = n; }, body(on) { g.body(on); }, right() { b.rightUp(); },
        set(id, v, rate = .55) { R.wants[id] = { v, rate }; }, trim(rate = .5) { R.wants.sheet = { v: null, rate }; },
        *wait(u, max) { const more = until(u, max); do { g.pad = undefined; yield; } while (more()); },
        /** Steer to an angle off the wind; negative is starboard tack. */
        *sail(a, u, gain = 1, max) { const more = until(u, max); do { const A = typeof a === 'function' ? a(R) : a, e = wrap(b.windFrom + A * D - b.heading); g.pad = clamp((2.6 * e - 1.15 * b.r) * 2 / (clamp(b.u, .8, 5) + .6), -.8 * gain, .8 * gain) * flip(); yield; } while (more()); },
        *turn(dir, u, hard = .85, max) { const more = until(u, max); do { g.pad = dir ? dir * hard * flip() : 0; yield; } while (more()); },
        /** Let go of the helm and let the boat settle, as a player would. */
        *settle() { const more = until(r => !r.man && !g.turn, 9); do { g.pad = undefined; yield; } while (more()); }
      };
    }
    /** One frame of the demonstration. Returns true when it is over. */
    act(dt) {
      this.dt = dt; if (this.script.next().done) return true; const c = this.c;
      for (const id in this.wants) { const { v, rate } = this.wants[id], to = v === null ? this.b.idealSheet() : v; if (!this.b.capsized || v !== null) this.g.setCtl(id, c[id] + clamp(to - c[id], -rate * dt, rate * dt)); }
      return false;
    }
  }
  window.LEVELS = LEVELS; window.LevelRun = Run;
})();
