// ---------------------------------------------------------------------------
// Starter roster for gen-creature.html. Each entry's `description` feeds
// creature-prompt.mjs; `rigType` picks both the prompt's pose clause and the
// skeleton Tripo is asked for, and `sizeM` is the creature's real longest
// dimension in metres (the scale the preview and the world both place it at).
//
// `rigType: 'none'` means the pipeline stops at a static mesh. That is a real
// answer, not a gap: a butterfly's wings want two textured planes and a hinge
// (gen-butterfly.html already does that better and cheaper than a rigged solid
// mesh would), and a frog is small enough that a hop is a whole-body transform.
//
// `texPx` is the side of the colour map a creature SHIPS with, and the bench
// previews it at that size. Absent means TEX_PX_DEFAULT, 256: a new creature
// starts there and earns TEX_PX_MAX only by designation; the small creatures
// that are a few pixels tall in the world are designated 128. The full-size
// original stays in the work dir either way, so a designation is one edit and
// a re-ship.
//
// `faceTurnDeg` is the yaw about +Y ship.mjs turns the picked mesh by so it
// faces +X, which is what the world assumes of every shipped creature. Tripo
// hands a mesh back facing wherever its source image looked from, so a pick
// generated off a three-quarter view stands 45 deg off until told otherwise;
// it is a fact about the pick, so a new pick means measuring it again.
//
// `headAtlas` corrects which triangles ship-skinned's head atlas counts as the
// head (tools/creatures/head-atlas.mjs): `joints` where the rig map's head chain
// stops at the neck, `maxY` (bind-pose y) to leave antlers above the skull to
// the body, which already gives them plenty. `paletteSnap` is the colour shift
// a TRELLIS pick's sealed tiers were given, which a fresh bake must repeat.
//
// Editable in the bench -- this is the starting point for judging whether a
// concept is worth spending art on, not a fixed list.
//
// The village NPCs are appended at the bottom, derived rather than written.
// ---------------------------------------------------------------------------

import { createRequire } from 'node:module'
import { describeNordicCharacter, professionsFor } from '../characters/nordic-roster.mjs'

// No generated asset enters the world with a colour map wider than this.
export const TEX_PX_MAX = 512
export const TEX_PX_DEFAULT = 256
export const TEX_PX_SMALL = 128

/** The side the creature's map ships at, from its roster entry (or bench-saved meta). Throws on one over the cap. */
export function shipTexPx(entry) {
  const px = entry.texPx ?? TEX_PX_DEFAULT
  if (!(px > 0 && px <= TEX_PX_MAX)) throw new Error(`${entry.id}: texPx ${px} is over the ${TEX_PX_MAX}px cap`)
  return px
}

const ANIMALS = [
  {
    id: 'red-fox',
    label: 'Red Fox',
    rigType: 'quadruped',
    sizeM: 0.7,
    texPx: TEX_PX_MAX,
    description:
      'a red fox with a slender agile body, rich rust-orange fur over the back and flanks fading to cream on the ' +
      'throat and belly, black stockings on all four legs, a long thick brush tail tipped in white, large pointed ' +
      'ears with dark backs, a narrow pointed muzzle and sharp amber eyes',
  },
  {
    id: 'snow-hare',
    label: 'Snow Hare',
    rigType: 'quadruped',
    sizeM: 0.5,
    texPx: TEX_PX_MAX,
    description:
      'a mountain hare in winter coat, dense pure-white fur with a faint blue-grey shadow tone, very long ears with ' +
      'black tips, powerful oversized hind legs built for bounding, large dark liquid eyes set wide on the skull, ' +
      'a short round tail',
  },
  {
    id: 'moor-stag',
    label: 'Moor Stag',
    rigType: 'quadruped',
    sizeM: 2.0,
    texPx: TEX_PX_MAX,
    headAtlas: { joints: ['Head'], maxY: 0.8 },
    description:
      'a large red deer stag with a heavy muscular chest, coarse red-brown summer coat darkening along the spine, a ' +
      'shaggy mane at the throat, tall many-branched antlers rising in a wide sweep, long straight legs and dark ' +
      'polished hooves, alert and standing at full height',
  },
  {
    id: 'fen-dragon',
    label: 'Fen Dragon',
    rigType: 'quadruped',
    // Body length, nose to tail: the bind pose's X extent is drawn at sizeM.
    sizeM: 9,
    texPx: TEX_PX_MAX,
    // Wings, but rigType stays quadruped: Tripo's RIG_TYPES has no draconic
    // skeleton, so the preset rigs the four legs and the wings ride along as
    // unweighted geometry until they get a hand-built hinge.
    //
    // Two things are deliberately absent, both of which produced a reared dragon.
    // "Heraldic" NAMES the rampant pose -- every picture captioned with it is up
    // on its hind legs. And spread wings cannot be shown from side-on, so asking
    // for them rotates the animal front-on, where a quadruped resolves as an
    // upright torso with dangling forelimbs; folded wings cost nothing, since
    // Tripo's quadruped preset never weights them anyway.
    //
    // No real animal is named. Naming one held the stance but dragged the whole
    // surface along with it, so what carries the pose now is repeated positive
    // geometry: weight down, feet flat, body horizontal, head no higher than the
    // shoulders, tail along the ground. That leaves the hide, skull and eyes free
    // to go strange. "One" tail is load-bearing too -- the generator grows a
    // second one otherwise.
    //
    // The build is held between two failures that are both one adjective away:
    // "slender" comes back lanky and dog-legged, "heavy" comes back fat. So the
    // bulk is described as muscle definition rather than as mass, and the legs
    // are kept short by what they are FOR (holding the body low and level) rather
    // than by calling them stout.
    description:
      'a large four-legged dragon at rest, standing four-square and settled with its whole weight down on all four ' +
      'feet, each foot planted flat, the long body carried horizontal and low. Lean and hard-muscled rather than ' +
      'bulky: a deep but narrow chest, long ropes of muscle across the shoulders and haunches, the flanks drawn in ' +
      'tight so the ribs and hip bones show through the hide, four powerful legs short enough to hold the body level ' +
      'and low, ending in long grasping talons, and one long heavy tapering tail lying straight out along the ground ' +
      'behind it. The hide is a close armour of small interlocking plates in matte peat-brown and bog-green under a faint ' +
      'oil-slick iridescence, crusted with pale grey lichen along the spine and shoulders and going soft and cream ' +
      'down the underbelly. A narrow elongated skull carried level on a short thick neck, no higher than the ' +
      'shoulders, crowned with a swept-back fan of thin ridged horns, a fringe of drooping barbels hanging beneath ' +
      'the jaw, no visible ears, and small pale eyes that glow faintly and show no pupil. A crest of dark quill-like ' +
      'spines runs from the back of the skull to the tail tip. A pair of large ribbed membrane wings folded shut ' +
      'along its back like a resting bat, the folded wing arms peaking above the shoulders and the membranes ' +
      'gathered in against the back, well clear of the legs',
  },
  {
    id: 'fjord-raven',
    label: 'Fjord Raven',
    rigType: 'avian',
    sizeM: 0.6,
    description:
      'a large raven with glossy blue-black plumage catching an oil-slick iridescence, a heavy wedge-shaped beak, ' +
      'shaggy throat hackles, broad fingered wingtips and strong scaled feet with dark curved talons, ' +
      'an intelligent pale eye',
  },
  {
    id: 'hedge-songbird',
    label: 'Hedge Songbird',
    rigType: 'avian',
    sizeM: 0.14,
    description:
      'a small round-bodied songbird, soft grey-brown plumage over the back and wings, a warm rust-orange ' +
      'breast fading to a pale cream belly, a fine pointed dark beak, a short square tail, thin scaled legs with ' +
      'delicate gripping toes, a bright dark eye ringed in pale feathers',
  },
  {
    id: 'greylag-goose',
    label: 'Greylag Goose',
    rigType: 'avian',
    sizeM: 0.85,
    description:
      'a heavy greylag goose with a thick barrel body, grey-brown barred plumage across the back and wings ' +
      'paling to off-white on the belly, a long thick neck, a stout wedge-shaped orange bill, broad webbed pink ' +
      'feet, dark eyes set high on a rounded head',
  },
  {
    id: 'ironscale-bass',
    label: 'Ironscale Bass',
    rigType: 'aquatic',
    sizeM: 0.35,
    texPx: TEX_PX_SMALL,
    description:
      'a sturdy freshwater bass with a deep round-bodied profile, thick overlapping scales in dull bronze-olive ' +
      'darkening to iron-grey along the back, a spiny dorsal fin held stiffly upright, a blunt underslung jaw ' +
      'and small dark eyes',
  },
  {
    id: 'reed-pike',
    label: 'Reed Pike',
    rigType: 'aquatic',
    sizeM: 0.8,
    texPx: TEX_PX_SMALL,
    description:
      'a long torpedo-shaped predatory fish, narrow and muscular, with a flattened duck-billed snout and a wide jaw ' +
      'lined with fine needle teeth, olive-green flanks broken by pale creamy bars and gold speckling over a white ' +
      'belly, dorsal and anal fins set far back near a broad forked tail, a hard staring eye',
  },
  {
    id: 'glimmerfin',
    label: 'Glimmerfin',
    rigType: 'aquatic',
    sizeM: 0.12,
    texPx: TEX_PX_SMALL,
    description:
      'a small plump endearing fish with rounded jewel-toned scales that catch the light like cut gemstones, facets ' +
      'of amethyst purple and sapphire blue over a softly glowing core, large round curious eyes, delicate ' +
      'translucent fins edged in gold like stained glass',
  },
  {
    id: 'marsh-frog',
    label: 'Marsh Frog',
    rigType: 'none',
    sizeM: 0.09,
    texPx: TEX_PX_SMALL,
    faceTurnDeg: -48,
    description:
      'a plump marsh frog crouched low, damp mottled green and olive skin with darker blotches and a pale cream ' +
      'throat, a bright ridge line down each side of the back, long folded hind legs, splayed webbed feet, ' +
      'large round gold-flecked eyes bulging above a wide mouth',
  },
  {
    id: 'meadow-butterfly',
    label: 'Meadow Butterfly',
    rigType: 'none',
    sizeM: 0.06,
    texPx: TEX_PX_SMALL,
    description:
      'a butterfly with wings spread flat and fully open, upper wings patterned in warm amber and chalk-white with ' +
      'a dark scalloped border and small eye spots, delicate dark veining across translucent wing membrane, ' +
      'a slender furred body and long thin antennae',
  },
  {
    id: 'meadow-grasshopper',
    label: 'Meadow Grasshopper',
    // Static, like the frog: the world hops it as one body
    // (src/v2/render/grasshoppers.js), so there is nothing for a hexapod rig
    // to move. Wide side-on silhouette, hence the 16:9 the `none` default
    // would not give it.
    rigType: 'none',
    aspectRatio: '16:9',
    sizeM: 0.08,
    texPx: TEX_PX_SMALL,
    faceTurnDeg: 50,
    // Meant for a mesh of a couple of hundred triangles, where anything thin
    // is the first thing lost: the legs are asked for thick and set apart,
    // and the antennae short and stout rather than hair-fine.
    description:
      'a meadow grasshopper standing on all six legs on bare ground, seen from the side, every leg thick, ' +
      'sturdy and clearly separated from the body and from each other, the two hind legs very large and ' +
      'folded high in a sharp inverted V above the back with heavy muscular thighs, the four front legs short ' +
      'and stout, a long narrow body in olive-green and warm tan with a pale straw-coloured belly, hard ' +
      'saddle-shaped pronotum behind the head, wings folded flat along the back in a long tapering line, a ' +
      'large blunt head with big oval compound eyes, short thick antennae',
  },
  {
    id: 'birch-spider',
    label: 'Birch Spider',
    rigType: 'octopod',
    sizeM: 0.2,
    texPx: TEX_PX_SMALL,
    description:
      'an orb-weaving spider with a rounded bulbous abdomen patterned in cream and grey-brown with a pale cross ' +
      'marking, a small dark cephalothorax, eight long banded legs tapering to fine points, short dense bristles ' +
      'along every joint, a cluster of small glossy black eyes',
  },
  {
    id: 'shore-crab',
    label: 'Shore Crab',
    rigType: 'octopod',
    sizeM: 0.12,
    texPx: TEX_PX_SMALL,
    description:
      'a shore crab with a broad flattened carapace mottled in dark green and mud-brown with paler speckling and a ' +
      'scalloped notched front edge, two heavy asymmetric claws carried forward, eight jointed walking legs tipped ' +
      'in dark points, two small eyes on short stalks raised above the shell',
  },
  {
    id: 'wandering-trader',
    label: 'Wandering Trader',
    rigType: 'biped',
    sizeM: 1.75,
    texPx: TEX_PX_MAX,
    description:
      'a weathered middle-aged Nordic trader from the medieval era, broad-shouldered and stocky, dressed in ' +
      'authentic early-medieval Norse clothing: a knee-length belted wool tunic with a plain round neckline over an ' +
      'undyed linen undershirt, a heavy fur-trimmed wool cloak fastened at one shoulder with a round bronze brooch, ' +
      'a wide leather belt with hanging drawstring pouches, wool trousers bound from knee to ankle with wrapped ' +
      'leg cloths, soft leather turnshoes, a short greying beard and a fur-lined hood pushed back off the head. ' +
      'No lapels, no buttons, no zips, no sewn pockets, no modern overcoat, no laced shoes',
  },
  {
    id: 'abominable-snowman',
    label: 'Abominable Snowman',
    rigType: 'biped',
    sizeM: 2.6,
    texPx: TEX_PX_MAX,
    // The wrongness lives in the face, the hands and the shoulders, never in the
    // limb count or their symmetry: the biped auto-rig wants two arms and two
    // legs it can tell apart from the torso, and a third arm or one leg twice
    // the length of the other is a bad skeleton, not a scarier monster.
    description:
      'a towering nightmarish humanoid covered head to foot in long matted dirty-white hair hanging in frozen ' +
      'clumps, its body wrong in every proportion: a hunched barrel torso with one shoulder carried much higher ' +
      'than the other, arms so long the huge hands hang below the knees, each hand with long crooked fingers of ' +
      'too many joints ending in black cracked nails, thick short bowed legs and broad flat splayed feet. The face ' +
      'is bare of hair and the skin there is smooth, waxy and blue-grey like a drowned thing, and it sits too small ' +
      'and too low on a wide skull so that a blank stretch of forehead runs on far above it. Two eyes set at ' +
      'different heights, the left large, round and milk-white with no pupil, the right small, sunken and black ' +
      'and fixed on the viewer; no nose, only two narrow slits in the flat centre of the face; a wide lipless ' +
      'mouth that runs past where the cheeks should end, hanging slightly open on a double row of small flat ' +
      'even human teeth, far too many of them',
  },
  {
    id: 'leafkin',
    label: 'Leafkin',
    rigType: 'biped',
    sizeM: 1.0,
    texPx: TEX_PX_MAX,
    // The body is named as MATERIAL, not as a costume over a body: a gremlin
    // "dressed in" leaves and twigs came back a pale-skinned elf wearing them,
    // so the prompt says what the being is made of, and the one garment is
    // a leaf. The insect head, pincers and proboscis are what this landed on
    // in the bench; the pose clause owns the stance, so no "crouching" or
    // "hunched".
    description:
      'a small woodland fey, a one-metre-tall upright humanoid whose entire body is made of animated warped wood ' +
      'littered with acorns, oak leaves, damp moss, and other forest scraps, clothed in a green leaf tunic. Each ' +
      'hand is an insectoid two-pronged pincer, and the feet end in wide knotted roots that stand flat. The head ' +
      'is an insect\'s head of gnarled bark with glowing bright-green eye-holes and a short insect-like proboscis. ' +
      'Playful and mischievous, with something wild and faintly sinister in the carved wooden expression and the ' +
      'hollow eyes',
  },
  {
    id: 'hob-weevil',
    label: 'Hob Weevil',
    rigType: 'hexapod',
    // The adult. Babies are the same mesh at about a third of this.
    sizeM: 0.45,
    texPx: TEX_PX_MAX,
    // The pale fuzz is for the runtime tint, a per-channel multiply on the map:
    // a dark or saturated base leaves it nothing to move. Legs and antennae are
    // asked for thick, as the grasshopper's are, since thin parts are the first
    // thing the decimator loses. "Pet" or "domesticated" are left out: they
    // invite a collar or a harness.
    description:
      'a plump round forest weevil, soft and loaf-shaped, on six short thick stubby legs set wide apart and ' +
      'clearly separated from the body. The whole body is covered in a dense short pile of pale ash-grey fuzz ' +
      'like a moth\'s, fading to cream on the underside, over a high domed back of two smooth fused wing-cases ' +
      'with a darker seam down the middle and faint bark-like ridges. The head is large for the body and carried ' +
      'low, drawn out into a long gently down-curving snout for rooting in moss and leaf litter, tipped with ' +
      'small blunt mandibles. Two short stout elbowed antennae with round clubbed tips sprout from halfway along ' +
      'the snout. Two big round glossy black compound eyes with no pupils and a faint green glow deep inside ' +
      'them. Gentle, stubby and endearing, with something quietly eerie in the blank staring eyes',
  },
  {
    id: 'frost-strider',
    label: 'Frost Strider',
    rigType: 'avian',
    // Beak to tail. The saddle sits about 1.1 m up so a rider's eye clears
    // standing height by only half a metre, under the low branches.
    sizeM: 2.2,
    texPx: TEX_PX_MAX,
    // A riding bird: the harness is wanted here, unlike the weevil. The build is
    // carried by the legs and the stance, not by naming a species, so the
    // colours and the skull stay free.
    description:
      'a domesticated flightless riding bird of the far north, a compact prehistoric predator bird about the ' +
      'height of a pony at the back, its heavy body carried level and horizontal over two long powerful legs ' +
      'set well apart, thick scaled shins feathered down to the ankle like a ptarmigan and broad three-toed ' +
      'feet with blunt dark claws planted flat. Dense shaggy cold-weather plumage, slate-grey and smoke-brown ' +
      'over the back fading to frost-white on the throat and belly, with faint darker barring on the flanks ' +
      'and a short stiff fan of tail feathers held out level behind it. Small stubby vestigial wings held ' +
      'slightly out from the body. A large head on a short muscular neck, a deep hooked beak of dark ' +
      'horn-grey, a low ruff of feathers at the nape, and calm alert amber eyes. On its back just behind the ' +
      'wings sits a low worn leather riding saddle over a folded wool saddle blanket dyed faded madder-red with ' +
      'a woven Norse knotwork border, fastened by a girth strap around the chest, and a simple rope halter ' +
      'around the base of the beak with slack reins looped back to the saddle. Sturdy, patient and tame, with ' +
      'the lean menace of a hunter still in the hooked beak. No rider',
  },
  {
    id: 'bone-friend',
    label: 'Bone Friend',
    rigType: 'biped',
    sizeM: 1.0,
    texPx: 256,
    // Rigged by hand (rig-skeleton.mjs): the mesh is one island a bone, bound rigidly.
    description:
      'a small friendly cartoon skeleton about one metre tall, a cute storybook character rather than anything scary. ' +
      'Chunky, rounded, slightly oversized ivory-cream bones with soft bevelled edges, like a well-loved toy: a big ' +
      'round skull a little too large for the body with two big round dark eye sockets, a small triangle nose hole and ' +
      'a wide gentle toothy grin, a sturdy rounded ribcage with thick ribs, a short spine, a wide pelvis, thick upper ' +
      'arm and forearm bones, mitten-like bony hands with stubby fingers, thick thigh and shin bones and big flat ' +
      'rounded feet. Matte ivory bone with faint warm grey in the joints, no clothes, no hair, no flesh, no blood, no cracks',
  },
  {
    id: 'lithian',
    label: 'Lithian',
    rigType: 'quadruped',
    // The mid size: the world draws each one at 3 to 10 m (render/lithians.js).
    sizeM: 6,
    texPx: TEX_PX_MAX,
    // Meshed by TRELLIS.2 and rigged by hand (rig-lithian.mjs); design/48-cave-creatures.md.
    description:
      'a low-slung sprawling monitor-like dinosaur on splayed legs with a long heavy tail, its craggy hide built from ' +
      'chunky angular blocks and jagged shards of granite, reading as rock first and animal second, with one small sleepy eye',
  },
  {
    id: 'chimeskink',
    label: 'Chimeskink',
    rigType: 'quadruped',
    // Nose to tail tip: a cat-sized body on a fat tail.
    sizeM: 0.6,
    texPx: 512,
    // Meshed by TRELLIS.2 and rigged by hand (rig-chimeskink.mjs); design/48-cave-creatures.md.
    description:
      'a cat-sized lizard of faceted ice-blue crystal, a back of crystal spines, a fat tail and tiny quick legs, glowing softly',
  },
  {
    id: 'rumpus',
    label: 'Rumpus',
    rigType: 'quadruped',
    // Nose to tail fan: a dog-sized sprawl.
    sizeM: 1.1,
    texPx: TEX_PX_MAX,
    // Meshed by TRELLIS.2 and rigged by hand (rig-rumpus.mjs); design/48-cave-creatures.md.
    // TRELLIS bakes it dark: its sealed tiers' textures went through tools/mesh/palette-snap.mjs with these,
    // and the head atlas's bake from the dense mesh does too.
    paletteSnap: { pairs: '7A1610=D85A45,7C2D23=D85A45,5B231C=2FA090,353932=2FA090,824938=F0C440,926253=F0C440,927869=EEDCB4,CE9385=EEDCB4,151515=2A1A14', strength: 0.5 },
    description:
      'a dog-sized sprawling salamander in sunset red-orange with teal spots, a wide grinning maw, a huge tropical-bird crest and a feathered tail fan',
  },
  {
    id: 'bone-drake',
    label: 'Bone Drake',
    rigType: 'quadruped',
    sizeM: 4,
    texPx: 256,
    // Meshed by TRELLIS.2 (candidate 5) and rigged by hand (rig-bone-drake.mjs).
    description:
      'the walking skeleton of a wingless four-legged dragon, bare thick ivory bones, a long horned skull, a deep ribcage and a long tapering tail',
  },
]

// --- the village -------------------------------------------------------------
//
// The 24 human NPCs are DERIVED from the character pipeline, not retyped into
// it: tools/characters/characters.json is the cast list and nordic-roster.mjs
// writes the bios, and both already drive gen-sheet.html. A second copy of those
// descriptions here would drift from the original the first time a profession's
// gear changes, and the ids match public/characters/<id>/ so the two pipelines
// stay pointed at the same person.
//
// They come in as `biped`, which is what gives them the A-pose clause and the
// 9:16 frame -- the one silhouette in FRAME_BY_RIG that is genuinely tall.

const require = createRequire(import.meta.url)
const { characters } = require('../characters/characters.json')

const NPCS = characters.map(({ id, role, gender, age, professionId, heightM }) => {
  const prof = professionId ? professionsFor(age).find((p) => p.id === professionId) : null
  return {
    id,
    // A child has no trade, so its id is the only name it has: "child-villager-1"
    // becomes "Child Villager 1".
    label: prof ? prof.label : id.replace(/-/g, ' ').replace(/\b[a-z]/g, (ch) => ch.toUpperCase()),
    rigType: 'biped',
    sizeM: heightM,
    texPx: TEX_PX_MAX,
    // Trailing period stripped: buildCreaturePrompt punctuates the description
    // itself, and gen-sheet's bios end in one where the animal entries do not.
    description: describeNordicCharacter({ role, gender, age, professionId }).description.replace(/\.$/, ''),
  }
})

// The two bodies every person in the world is drawn on (TRADES.bodies wear skins over them): their trade is a skin, not a mesh.
const HUMANS = [
  { id: 'human-male-a', label: 'Man', rigType: 'biped', sizeM: 1.75, texPx: TEX_PX_DEFAULT, description: 'a grown Norse man of middling build in plain wool clothes, the mesh every male trade wears as a skin' },
  { id: 'human-female-a', label: 'Woman', rigType: 'biped', sizeM: 1.65, texPx: TEX_PX_DEFAULT, description: 'a grown Norse woman of middling build in plain wool clothes, the mesh every female trade wears as a skin' },
]

export const CREATURES = [...ANIMALS, ...NPCS, ...HUMANS]
