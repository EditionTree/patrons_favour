// Shadow puppets: the figures cut into pieces with joints, and the little plays they act in. Plain data and arithmetic, shared by the engine, the Studio and the AI tools.
// Places in a figure are in thousandths of its height. Every figure faces left. puppet-art.js draws them.
import { ownOf } from './figures.js';
const cl = (x) => Math.min(1, Math.max(0, x)), ss = (t, a, b) => { const k = cl((t - a) / (b - a)); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, { sin, abs, PI } = Math;
/**
 * scale: how big it is, where 1 is 1000 units high on a wide frame. sunk: how far its feet are below the ground, for one that stands behind the hills.
 * parts: what is cut loose, first behind the body and then in front of it. cut is its outline and at is its joint. on: the part it hangs from. hold: how much of the picture round the joint stays on both sides, and also: more places, with how far round, that do.
 * swing: how far it turns with each step, and where in the step. wind and hit: how it turns to draw back, and to strike. idle: how much it stirs. flap: how much it beats.
 * under: what is solid behind a piece that lifts. gone: what is left out of the body.
 * flip: it faces right in its picture, and is turned round. rock, bob, lean: how the whole puppet tips with each step, bounces, and leans into a blow. rods: where its sticks are held. mouth: where fire comes from, and a second point along it.
 */
export const PUPPETS = {
  stranger: { scale: .56, rock: .035, bob: 10, lean: -.13, rods: [[170, 420]], parts: [{ id: 'head', cut: [[40, -10], [215, -10], [235, 150], [160, 192], [85, 185], [60, 160]], at: [150, 160], swing: [.03, 1], wind: .12, hit: -.16, idle: .03 }] },
  knight: { scale: .57, rock: .03, bob: 12, lean: -.12, rods: [[200, 330]], parts: [
    { id: 'legB', cut: [[205, 545], [310, 575], [310, 870], [365, 955], [365, 1000], [235, 1000], [235, 720], [195, 575]], at: [252, 585], swing: [.24, 0] }, { id: 'legA', behind: false, cut: [[85, 570], [185, 560], [178, 1000], [80, 1000], [100, 720]], at: [140, 590], swing: [.24, PI] },
    { id: 'armA', cut: [[-10, 440], [20, 260], [75, 195], [105, 215], [102, 290], [82, 330], [82, 440], [95, 500], [95, 600], [-10, 600]], at: [72, 240], swing: [.14, 0], wind: -.35, hit: 1.15, idle: .04 }, { id: 'armB', cut: [[300, 215], [340, 215], [410, 340], [410, 600], [305, 600], [305, 500], [318, 440], [308, 330], [300, 290]], at: [330, 245], swing: [.14, PI], hit: -.2, idle: .03 },
    { id: 'head', cut: [[110, -10], [250, -10], [250, 100], [222, 160], [165, 172], [130, 140]], at: [185, 155], wind: .1, hit: -.12, idle: .03 }] },
  keeper: { scale: .56, rock: .035, bob: 10, lean: -.13, rods: [[180, 430]], parts: [{ id: 'head', cut: [[125, -10], [325, -10], [320, 120], [275, 180], [180, 190], [130, 140]], at: [215, 168], swing: [.03, 1], wind: .12, hit: -.16, idle: .03 }] },
  traveller: { flip: true, scale: .57, rock: .035, bob: 11, lean: -.12, rods: [[230, 400]], parts: [{ id: 'head', cut: [[108, -10], [350, -10], [340, 60], [300, 150], [250, 178], [205, 172], [180, 130], [108, 125]], at: [235, 162], swing: [.03, 1], wind: -.1, hit: .14, idle: .03 }, { id: 'hand', behind: false, cut: [[330, 340], [400, 340], [520, 480], [520, 580], [400, 580], [345, 450]], at: [372, 395], swing: [.12, 0], wind: -.3, hit: -.7, idle: .04 }] },
  dragon: { scale: .92, sunk: 235, rock: .01, bob: 6, lean: -.03, fire: true, mouth: [[128, 134], [10, 158]], rods: [[330, 640]], parts: [
    { id: 'far', soft: .55, cut: 'wing', at: [310, 470], turn: .32, flap: .8 },
    { id: 'neck', behind: false, cut: [[30, 0], [430, 0], [430, 230], [405, 335], [330, 372], [215, 325], [255, 250], [250, 192], [232, 186], [212, 146], [140, 136], [105, 124], [30, 120]], at: [320, 330], hold: 92, also: [[246, 320, 28], [264, 336, 40]], wind: .22, hit: -.28, idle: .05 },
    { id: 'jaw', on: 'neck', behind: false, cut: [[30, 128], [105, 125], [140, 138], [215, 148], [234, 184], [246, 198], [85, 200], [30, 180]], at: [226, 152], turn: -.08, wind: -.24, hit: -.36, idle: .05 },
    { id: 'wing', behind: false, cut: [[285, 395], [360, 372], [430, 372], [520, 225], [665, 220], [700, 500], [640, 630], [580, 652], [520, 650], [470, 640], [420, 640], [370, 625], [320, 596], [285, 560], [268, 520]], at: [300, 480], flap: 1, wind: -.35, hit: -.15 }],
    under: [[[285, 400], [360, 376], [398, 376], [412, 470], [408, 580], [424, 612], [446, 640], [470, 668], [480, 700], [400, 690], [330, 640], [268, 562]]],
    gone: [[[0, 0], [430, 0], [430, 230], [255, 250], [246, 212], [0, 212]], [[400, 340], [440, 365], [415, 470], [405, 628], [470, 640], [500, 690], [560, 665], [700, 620], [760, 0], [400, 0]]] },
  rider: { scale: .62, base: 772, foot: [520, 770], rock: .055, bob: 26, lean: .36, gallop: true, rods: [[440, 500], [300, 240]], parts: [
    { id: 'h1', cut: [[405, 768], [405, 735], [435, 690], [425, 575], [425, 540], [482, 540], [482, 600], [462, 735], [452, 762]], at: [452, 555], swing: [.42, 0], hit: -.3 },
    { id: 'f1', cut: [[0, 695], [0, 640], [75, 500], [190, 488], [212, 522], [190, 547], [112, 536], [60, 695]], at: [196, 515], swing: [.36, 2.6], turn: -.05, hit: .4 }, { id: 'f1b', on: 'f1', cut: [[0, 695], [0, 640], [70, 520], [100, 505], [125, 540], [60, 695]], at: [98, 522], swing: [.5, 3.4], hit: .1 },
    { id: 'h2', behind: false, cut: [[556, 782], [556, 735], [530, 645], [485, 585], [480, 520], [548, 508], [552, 600], [592, 710], [606, 780]], at: [515, 540], swing: [.42, .8], hit: -.26 },
    { id: 'f2', behind: false, cut: [[150, 800], [155, 585], [230, 530], [300, 515], [325, 552], [290, 578], [222, 612], [215, 800]], at: [285, 548], swing: [.4, 3.3], hit: .5 }, { id: 'f2b', on: 'f2', behind: false, cut: [[150, 800], [160, 600], [185, 585], [222, 602], [215, 800]], at: [190, 597], swing: [.55, 4.2], hit: .45 },
    { id: 'arm', behind: false, cut: [[165, 260], [165, 182], [250, 192], [310, 245], [385, 192], [402, 215], [388, 242], [290, 308], [268, 300], [230, 255]], at: [388, 214], swing: [.1, 1], wind: .3, hit: .55, idle: .05 }],
    gone: [[[0, 790], [395, 790], [395, 745], [800, 745], [800, 1000], [0, 1000]]] },
  hydra: { scale: .74, sunk: 40, rock: .02, bob: 8, lean: -.1, rods: [[470, 620]], parts: [
    { id: 'left', behind: false, cut: [[-10, -20], [480, -20], [505, 100], [492, 140], [472, 178], [425, 206], [370, 215], [325, 270], [265, 345], [150, 330], [30, 370], [-10, 260]], at: [230, 330], hold: 60, also: [[190, 335, 42]], wind: .22, hit: -.3, idle: .06 },
    { id: 'right', behind: false, cut: [[425, 205], [500, 190], [505, 140], [580, 140], [590, 260], [630, 290], [630, 380], [440, 345], [415, 300], [385, 260]], at: [405, 275], wind: -.2, hit: -.55, idle: .09 }],
    under: [[[262, 350], [300, 262], [345, 225], [385, 212], [425, 205], [405, 245], [345, 290], [285, 345]]] },
  fiend: { scale: .56, rock: .03, bob: 14, lean: -.12, rods: [[700, 450]], parts: [
    { id: 'legF', cut: [[270, 780], [440, 690], [560, 690], [590, 760], [530, 950], [270, 1000]], at: [530, 700], swing: [.22, 0], hit: .3 }, { id: 'legB', cut: [[900, 1000], [900, 930], [1075, 880], [1075, 770], [1050, 700], [1130, 690], [1190, 780], [1170, 1010]], at: [1100, 745], swing: [.22, PI] },
    { id: 'heads', behind: false, cut: [[10, -20], [415, -20], [415, 95], [352, 100], [355, 290], [300, 350], [90, 280], [15, 230]], at: [300, 235], also: [[130, 290, 36], [200, 310, 46], [285, 322, 48]], wind: .2, hit: -.28, idle: .04 }] },
  griffin: { scale: .66, rock: .025, bob: 14, lean: .22, rods: [[640, 430]], parts: [
    { id: 'legB', cut: [[760, 660], [870, 600], [960, 690], [1000, 1000], [800, 1000], [800, 930], [875, 880], [875, 760]], at: [850, 640], swing: [.26, 0] }, { id: 'legF', behind: false, cut: [[230, 890], [390, 890], [405, 800], [375, 700], [350, 660], [430, 640], [450, 890], [530, 900], [530, 1000], [230, 1000]], at: [400, 655], swing: [.24, PI], hit: .3 },
    { id: 'legM', behind: false, cut: [[526, 1000], [524, 935], [660, 740], [660, 610], [760, 640], [770, 780], [640, 930], [620, 1000]], at: [712, 640], swing: [.26, 2.2] },
    { id: 'head', behind: false, cut: [[120, 90], [250, -10], [440, 0], [530, 100], [492, 176], [440, 205], [390, 236], [345, 250], [250, 240], [120, 230]], at: [340, 225], also: [[280, 235, 28], [350, 245, 38]], wind: .2, hit: -.3, idle: .04 }] },
};
for (const p of Object.values(PUPPETS)) for (const q of p.parts) { q.behind ??= true; if (typeof q.cut === 'string') q.cut = p.parts.find((x) => x.id === q.cut).cut; }

/** A GM's own character as a puppet. Its pieces are the loops they drew, and how each one turns depends on what it is and which way it points. */
const strung = new WeakMap(); function string(p) {
  const steps = { leg: 0, arm: 0 }, parts = (p.parts ?? []).map(({ kind, cut, at }, i) => {
    // An arm swings to point ahead, which is left, by the shorter way round.
    const [x, y] = cut.reduce(([a, b], c) => [a + c[0] / cut.length, b + c[1] / cut.length], [0, 0]), to = Math.atan2(sin(PI - Math.atan2(y - at[1], x - at[0])), Math.cos(PI - Math.atan2(y - at[1], x - at[0]))), hit = Math.sign(to || -1) * Math.min(1.15, Math.max(.4, abs(to)));
    const moves = { head: { swing: [.03, 1], wind: .1, hit: -.14, idle: .03 }, strike: { swing: [.08, 0], wind: -.55 * hit, hit, idle: .04 }, arm: { swing: [.13, steps.arm * PI + PI], hit: .3 * hit, idle: .035 }, leg: { swing: [.22, steps.leg * PI] }, sway: { swing: [.05, .5], idle: .07, flap: .12 } }[kind]; if (kind in steps) steps[kind]++;
    return { id: `part${i}`, cut, at, behind: kind === 'head' || (kind === 'leg' && steps.leg % 2 === 1), hold: 26, ...moves };
  }); return { scale: Math.min(p.beast ? .8 : .57, 860 / p.wide), rock: .03, bob: 11, lean: -.12, foot: [p.mid, 992], base: 992, rods: [[p.mid, 430]], parts };
}
/** Any puppet: one of ours, or a GM's own. */
export function puppetOf(id) { if (Object.hasOwn(PUPPETS, id)) return PUPPETS[id]; const p = ownOf(id); if (!p) return PUPPETS.stranger; if (!strung.has(p)) strung.set(p, string(p)); return strung.get(p); }

/** The plays, and how many puppets each one needs. */
export const PLAYS = {
  journey: { label: 'A journey', about: 'one puppet travels across the screen', two: false },
  meeting: { label: 'A meeting', about: 'two puppets come from either side and bow', two: true },
  attack: { label: 'An attack', about: 'the first puppet arrives and the second one strikes; a dragon breathes fire', two: true },
  fall: { label: 'A fall', about: 'one puppet arrives, falters and drops', two: false },
  wakes: { label: 'Something wakes', about: 'one puppet rises from behind the hills, very large', two: false },
};
export const LAND = { hills: { label: 'Hills' }, forest: { label: 'Forest' }, castle: { label: 'Castle' }, sea: { label: 'Sea' } };
export const LAMPS = { amber: { label: 'Lamplight' }, moon: { label: 'Moonlight' }, blood: { label: 'Blood red' } };
/** The least time a play needs. */
export const PLAYTIME = 6.5;
/**
 * Where the puppets are, u seconds into a play that lasts D: for each, x across the frame (0 to 1), how far it has risen (0 to 1), whether it faces right,
 * and how it moves. Also the fire, and how red the lamp turns.
 */
export function stage(play, D, u, lead, other) {
  const T = Math.max(D, 1), k = u / T, still = { up: 1, right: false, go: 0, wind: 0, hit: 0, beat: 0, fallen: 0, big: 1 }, out = { puppets: [], fire: 0, red: 0 };
  const walk = (from, to, a, b) => { const v = cl((k - a) / (b - a)); return { x: mix(from, to, v * (1.35 - .35 * v)), go: ss(k, a - .02, a + .03) * (1 - ss(k, b - .06, b)) }; };
  if (play === 'journey') { const v = cl(k); out.puppets.push({ ...still, who: lead, x: mix(1.08, .2, v), go: 1 }); }
  else if (play === 'meeting') { const bow = (a) => .55 * ss(k, a, a + .07) * (1 - ss(k, a + .1, a + .18)); out.puppets.push({ ...still, who: other, right: true, ...walk(-.14, .3, .08, .5), hit: bow(.66) }, { ...still, who: lead, ...walk(1.14, .7, .02, .44), hit: bow(.56) }); }
  else if (play === 'attack') {
    const beast = Boolean(puppetOf(other).sunk), wind = ss(k, .54, .62) * (1 - ss(k, .64, .67)), hit = ss(k, .64, .68) * (1 - ss(k, .84, .92)), fire = puppetOf(other).fire, come = beast ? { x: .27, up: ss(k, .3, .5) } : walk(-.2, .29, .16, .5);
    out.puppets.push({ ...still, who: other, right: true, ...come, x: come.x + (fire ? 0 : .13 * hit - .02 * wind), wind, hit, beat: ss(k, .46, .54) * (1 - .5 * hit) }); const w = walk(1.12, .66, .02, .42); out.puppets.push({ ...still, who: lead, ...w, x: w.x + .08 * ss(k, .66, .76), wind: .8 * ss(k, .56, .64) * (1 - ss(k, .7, .8)), hit: puppetOf(lead).gallop ? .9 * ss(k, .5, .6) * (1 - ss(k, .86, .95)) : 0 }); out.fire = fire ? hit : 0; out.red = .5 * hit;
  } else if (play === 'fall') { const w = walk(1.12, .5, .02, .46), sway = ss(k, .48, .54) * (1 - ss(k, .6, .64)), d = cl((k - .6) / .11); out.puppets.push({ ...still, who: lead, ...w, wind: sway * (.6 + .4 * sin(k * T * 5)), fallen: d < 1 ? d * d : 1 - .035 * sin(cl((k - .71) / .06) * PI) }); out.red = .8 * ss(k, .58, .74); }
  else { const hit = ss(k, .62, .68) * (1 - ss(k, .86, .96)); out.puppets.push({ ...still, who: lead, x: .5, up: ss(k, .06, .52), big: Math.min(1.45, (730 + (puppetOf(lead).sunk ?? 0)) / (1000 * puppetOf(lead).scale)), beat: ss(k, .4, .52), wind: ss(k, .5, .6) * (1 - ss(k, .62, .66)), hit: hit * .8 }); out.red = .45 * hit; }
  return out;
}
/** How far a part of a puppet is turned, in radians, t seconds in. m is one of the puppets from stage(). */
export function turned(part, m, t) {
  const step = t * PI * (puppetOf(m.who).gallop ? 3.1 : 2.2), [far, when] = part.swing ?? [0, 0], limp = m.fallen ?? 0;
  return (part.turn ?? 0) + far * sin(step + when) * m.go + (part.wind ?? 0) * m.wind + (part.hit ?? 0) * m.hit * (puppetOf(m.who).gallop && part.swing ? 1 + .3 * sin(t * 9 + when) : 1) + (part.idle ?? 0) * sin(t * 1.9 + part.at[0]) + (part.flap ?? 0) * (-.1 + .42 * sin(t * 4.3) * m.beat) + limp * .35 * sin(part.at[0]);
}
/** How the whole puppet is tipped and lifted. */
export function carried(m, t) { const p = puppetOf(m.who), step = t * PI * (p.gallop ? 3.1 : 2.2); return { tip: p.rock * sin(step + .6) * m.go + (p.lean ?? 0) * (p.flip ? -1 : 1) * m.hit - (p.lean < 0 ? p.lean * (p.flip ? -.5 : .5) : 0) * m.wind + .012 * sin(t * 1.4) + 1.5 * m.fallen, lift: abs(sin(step / 2 + .4)) * p.bob * m.go }; }
/** Turn a scene into a play, or change part of one. */
export function setPlay(x, { play = x.play ?? 'journey', lead = x.lead ?? 'traveller', other = x.other } = {}) { x.play = play; x.lead = lead; if (PLAYS[play].two) x.other = other ?? (lead === 'stranger' ? 'keeper' : 'stranger'); else delete x.other; }
