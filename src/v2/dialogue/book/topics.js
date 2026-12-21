// "Tell me about...": the answers. Every fact is what the game does (src/v2/talk/lore.js holds the same facts); a boast is about the boaster and never where a fact should be. `words` is how a topic is
// heard: a line anyone says that holds one makes it a thing you can ask about. `who` know it (roles, or null for everyone), the rest send you to `expert`. `trust`: only told to someone they have warmed to.

export const TOPICS = {
  yule: {
    ask: 'the Yule tree', words: /yule|\btree in the square/i, who: null, expert: 'inn',
    real: { file: 'src/v2/talk/yule.js', what: 'the tree quest and its three stages' },
    byWorld: (w) => w.tree,
    say: {
      none: { any: ["There isn't one. The square wants a tree, and none of us can haul one that far.", "We've a bare square and no tree. A small pine would do. It doesn't have to be a grand one."],
        gruff: ["There isn't one. Too heavy to haul."], shy: ["It's my favourite thing, all year. We haven't got one yet. I look at the square and imagine it."], jolly: ["We haven't one! It takes three people to stand one up, and so far there's me, and I've a bad back."] },
      bare: { any: ["It's up, and it's bare. Hang something on it. Anything that shines.", "Standing there with nothing on. Candles would help."], proud: ["It stands straight. It's also bare. In a better year there would be baubles."],
        jolly: ["It's up! It's naked! Hang a gem on it, for decency's sake!"] },
      grand: { any: ["Have you seen it at night, with the candles? I stood there until my feet went numb.", "I've walked past it four times today. I had no reason to, for three of them."], gruff: ["It's good. I looked at it twice."],
        shy: ["I go out late to look at it, when nobody's there. Last night everybody was there. We'd all had the same idea."], boastful: ["Finest tree on the island. I told it where to stand."], proud: ["It is the best tree this town has had. I wouldn't change it. I looked for something to change."] },
    },
    castle: { any: ["They put one up in {town}'s square, when somebody fetches it. Up here we get the draught.", "You want {town} for that. They have the square, and the people to sing at it."] },
  },
  wreaths: {
    ask: 'wreaths', words: /\bwreaths?\b/i, who: null, expert: 'wood',
    real: { file: 'src/v2/wreaths-door.js', what: 'wreaths twisted from pine boughs, and the town doors they hang on' },
    say: {
      any: [
        "A green ring to hang on your door. It does for a house what a good hat does for a bald head.",
        "It's pine that makes the smell. You get it as you go in, and again as you go out.",
        { when: (s) => s.world.doors === 'bare', say: "There isn't one in the whole town. I counted them. It didn't take long." },
        { when: (s) => s.world.doors === 'hung', say: "There's one up in town already! I went home the long way, to go past it." },
      ],
      gruff: ["Pine, in a ring. Goes on a door. I've nothing against them."], shy: ["I like them. You see one on a door, and it's as if you've been told you can come in."],
      proud: ["Pine, neatly bent, and hung straight. They never do hang straight. I have learned to live with it."], boastful: ["I could make one with my eyes shut. It would look like it, too."],
      kind: ["They're not for the person in the house, really. They're for whoever comes to the door."], jolly: ["I put my head through one once! I was a very good door! Three people knocked!"],
    },
    castle: { any: ["They hang them on the doors down in {town}. Up here the wind would have one off in a minute.", "Ask in {town}. For a castle door you'd have to bend a whole forest."] },
  },
  striders: {
    ask: 'striders', words: /strider/i, who: null, expert: 'trapper',
    real: { file: 'src/v2/render/wild-striders.js', what: 'striders charge from the front, go meek for a fish, bolt from crabs and spiders' },
    say: {
      any: ["Big birds, all leg and temper. Never walk straight up to a wild one. Hold out a fish, and stand still.", "There are some tied up at the rail. Give one a fish, and it'll let you ride. The wild ones will do the same, if you live that long."],
      gruff: ["Don't walk at its face. Fish in the hand. Stand still. That's all there is."], proud: ["They charge anyone who comes at them head-on. It isn't bad temper. It's good sense. Offer a fish, and it will respect you."],
      shy: ["I like them. From quite far off. They only charge if you walk right at them. I wouldn't like that, either."], boastful: ["I ride them. Feed it a fish first, that's the trick. And no crabs in your hand. They hate a crab. I found that out at great speed."],
      kind: ["They're gentle once you've fed them, poor things. A fish does it. But don't walk straight at one, will you? Promise me."], jolly: ["Imagine a hayloft on stilts, with opinions! Give it a fish, and it loves you. Show it a crab, and it leaves, with you on it!"],
    },
    castle: { any: ["Big birds, all leg and temper. Never walk straight up to a wild one. Hold out a fish, and stand still.", "They charge anyone who walks straight at them. Give one a fish, and it'll let you ride."] },
  },
  dragons: {
    ask: 'dragons', words: /dragon/i, who: null, expert: 'skald',
    real: { file: 'src/v2/render/roosts.js', what: 'roosts on the peaks, in pairs, with an egg, coins and gems' },
    say: {
      any: ["They nest up on the high peaks, two and two. One hunts, and the other minds the egg.", "If one comes down, run where everyone else is running. We've had practice."],
      gruff: ["Up on the peaks. Two to a nest. Leave them there."], shy: ["They live up on the peaks. I don't look up very much, because of that."], proud: ["There's an egg in every nest, with coins and gems about it. People go up for those. I notice when they don't come down."],
      boastful: ["We're practically family. They nest on the high peaks, an egg in each and treasure all round it. The family part is mine. The rest is true."], jolly: ["Big, hot and cross! They sit on the peaks, on a heap of gems and one egg. I'd be cross as well. It sounds very uncomfortable."],
    },
  },
  yetis: {
    ask: 'yetis', words: /yeti/i, who: ['trapper', 'farmer', 'inn', 'miner', 'skald', 'mage', 'guard', 'wood', 'hunter', 'thief', 'rover'], expert: 'trapper',
    real: { file: 'src/v2/render/snowmen.js', what: 'yetis taunt, throw snow and attack; one builds a sleigh for a gem' },
    say: {
      any: ["Up in the snow, taller than a door and twice as rude. They hoot and drum before they come at you. When you hear drums, turn round.", "They'll kill you if you go too close. But hold up a gem, and one will build you a sleigh. I don't make the rules."],
      gruff: ["Snowlands. They hoot, then they throw snow, then they hit you. Go at the hooting."], boastful: ["They hoot at everyone else. When they see me, it's more of a respectful cough. Truly, though: hear drums, go home."],
      kind: ["Please don't go near one. They throw snow, and it's funny, and then it isn't. If you must, take a gem to give it."], jolly: ["They hoot, they drum, they throw snow at you! It's all good fun until the end, when they kill you!"],
      proud: ["Large, white, and good with their hands. Show one a gem, and it builds you a sleigh. Show it nothing, and you'll see what else those hands do."],
    },
  },
  caves: {
    ask: 'caves', words: /\bcaves?\b/i, who: ['miner', 'smith', 'trapper', 'wood', 'potion', 'inn', 'skald', 'thief', 'hunter'], expert: 'miner',
    real: { file: 'src/v2/caves', what: 'forking caves, chalk, deep ore and gems, big harmless spiders' },
    say: {
      any: ["Dark, and they fork. Pick up some chalk in there, and mark the wall as you go. Otherwise you'll meet yourself coming back.", "Take a light, or don't bother. The good things are deep in, and so is getting lost."],
      gruff: ["Light. Chalk. A pickaxe. Go a hundred strides in before you start."], proud: ["I buy what comes out of them. I don't go in. People go in clever and come out muddy, or they don't come out."],
      jolly: ["I love a cave! Quiet, cool, and nobody asks you to help with the dishes! Mark the walls with chalk, though, or you'll be in there till spring.", "A cave's like an inn with no beds, no beer and no way out! Bring chalk, and mark your turnings!"],
      kind: ["Take a light, and chalk for the walls, and tell somebody you're going. Tell me. I'll worry, but I'll know."],
    },
  },
  bogiron: {
    ask: 'bog iron', words: /bog iron/i, who: ['smith', 'miner', 'trapper'], expert: 'miner',
    real: { file: 'src/v2/render/veins.js', what: 'veins low in cave walls, a hundred strides in; three hard strikes' },
    say: {
      any: ["It's in the cave walls, low down, about a hundred strides in. Three hard blows with a pickaxe, all on the one vein.", "First thing you'll find, once you're in deep enough. Look between your knee and just over your head, never at the roof."],
      gruff: ["Cave wall. Low. Hundred strides in. Three hard hits."], jolly: ["Lumps in the wall! Hit it three times, hard, as if it owes you money. It does. Five coins a lump, from {smith}!"],
    },
  },
  gems: {
    ask: 'gems', words: /\bgems?\b|\brub(y|ies)\b|diamond|sapphire|\bjade\b/i, who: ['miner', 'potion', 'trapper', 'inn', 'skald', 'smith', 'thief', 'lord'], expert: 'miner',
    real: { file: 'src/v2/talk/trade.js', what: 'where gems lie and what they fetch' },
    say: {
      any: ["Deep in caves, mostly. Jade near the front, diamonds a long way down. They only show when your light falls on them.", "Forty coins for jade, sixty for a ruby, seventy-five for a sapphire, a hundred for a diamond. Don't take less."],
      proud: ["I buy them. Jade, forty. Ruby, sixty. Sapphire, seventy-five. Diamond, a hundred. I can tell glass from across the room."], gruff: ["Deep caves. Middle of the stake mazes. Dragon nests. Pick how you'd like to die."],
      jolly: ["They hide in little hollows in the cave wall and wait for your light! It's the only game of hide and seek that pays!"], boastful: ["I've had one the size of my head. I gave it to a child who looked sad. Yours will be deep in a cave, in a hollow of the wall. Bring a light."],
    },
  },
  mushrooms: {
    ask: 'mushrooms', words: /mushroom|porcini|ink cap|chanterelle|parasol/i, who: ['herb', 'potion', 'healer'], expert: 'herb', trust: true,
    real: { file: 'src/v2/eating.js', what: 'what each mushroom does when eaten' },
    say: {
      any: ["An ink cap makes you small. A parasol makes you big again. Porcini toughens your skin for a minute. And never, ever a gold one.", "Never eat a chanterelle. The gold ones. Every beast near you will want you dead."],
      shy: ["All right. You were kind, so. The fly agaric, the red one with spots? Eat it, and you can see hidden things, far away, burning green. Don't tell everyone.", "Ink cap, small. Parasol, big. Porcini, tough. I say it as a rhyme when I'm walking, only it doesn't rhyme."],
      proud: ["Red with spots: you see what's hidden, burning green. Brown and fat: blows land half as hard. Gold: every beast hates you. Write that down. In that order."],
    },
  },
  leafkin: {
    ask: 'the leafkin', words: /leafkin/i, who: null, expert: 'herb',
    real: { file: 'src/v2/render/leafkin.js', what: 'leafkin villages in the hills, trades of baubles and metal for gems' },
    say: {
      any: ["Little leaf-people. They live inside the hills, behind doors no bigger than my boot. They make baubles, and they'll trade for gems.", "Shy little things. Bring them mushrooms, and they'll come out. They love a piece of jade better than their own mothers."],
      gruff: ["Small. Leafy. Good traders. They talk too much."], shy: ["Oh, I like them. They're shyer than me. We hide from each other. I bring them mushrooms, and leave them on a stone."],
      boastful: ["They've a word for me. I'm told it means 'loud'. In their tongue, that's a compliment. They'll trade a bauble for a gem, if you're small enough to get in."],
    },
  },
  flares: {
    ask: 'flares', words: /flare/i, who: ['potion', 'miner', 'trapper', 'skald'], expert: 'potion',
    real: { file: 'src/v2/render/flares.js', what: 'a flare hangs where it lands and burns on; charges from the alchemist' },
    say: {
      any: ["Fire one, and it hangs where it lands, burning. Leave one at every fork in a cave, and you can't get lost.", "{potion} sells the charges. Forty coins and a firestone, for a jar. Go to the shop."],
      proud: ["It hangs where it lands, and it does not go out. I sell the charges, in my shop, for forty coins and one firestone. I'm rather proud of them."], jolly: ["You shoot it, and it stays there and glows! I left a line of them in the deep cave. It looks like a party, only nobody comes!"],
    },
  },
  giants: {
    ask: 'green giants', words: /green giant/i, who: ['trapper', 'skald', 'inn', 'guard', 'mage', 'hunter', 'maiden'], expert: 'skald',
    real: { file: 'src/v2/render/giants.js', what: 'green giants guard the stake mazes and flee from a spider' },
    say: {
      any: ["They keep the stake mazes in the woods. Big as a house. And they're scared of spiders. The little ones. You can pick one up and hold it.", "If a green giant comes at you, hold up a spider. I know how that sounds."],
      gruff: ["Big. Green. Show it a spider. It runs."], boastful: ["I chased one a mile. All right, I had a spider in my hand, and that's the only reason. But it was a very long mile."],
    },
  },
  mazes: {
    ask: 'the stake mazes', words: /\bmaze/i, who: ['trapper', 'skald', 'guard', 'mage', 'miner', 'hunter', 'wood', 'thief', 'rover'], expert: 'trapper',
    real: { file: 'src/v2/render/palisades.js', what: 'mazes of stakes in the forest, a gem on an altar in the middle' },
    say: {
      any: ["Walls of sharpened stakes, off in the forest. There's an altar in the middle with a gem on it. Keep one hand on the wall and you'll get out.", "Easy to get into. One hand on the wall, all the way, and don't take it off. The gem's in the middle, and so's the giant."],
      gruff: ["Hand on the wall. Don't take it off. Gem's in the middle."],
    },
  },
  key: {
    ask: "the lord's dungeon key", words: /dungeon key/i, who: ['sentry', 'steward', 'maid', 'servant', 'lore', 'cook'], expert: 'steward',
    real: { file: 'src/v2/castles', what: "the dungeon key hidden in the lord's rooms" },
    say: { any: ["The lord hid it himself, for safety. It's been very safe. Nobody's seen it since. I'd look in {key}.", "It opens the dungeon, and there's a chest down there. {Key}, that's where I'd look for the key. But he says he's looked."] },
  },
  wards: {
    ask: 'the wards', words: /\bwards?\b/i, who: ['sentry', 'steward', 'lore', 'maid', 'servant', 'cook', 'mage'], expert: 'steward',
    real: { file: 'src/v2/castles/wards.js', what: 'three runes from a floating book open one ward' },
    say: {
      any: ["Glowing doors that won't let you by. Each has a gem beside it. Draw three runes there, out of one of the floating books.", "Any book opens any ward, and then it's spent. There are a few more books than doors, so you can waste one. Not three."],
      proud: ["Beautifully made. Three runes, drawn in order at the gem. The runes are in the floating books, mostly up towers. A book is good for one ward."],
    },
  },
  fox: {
    ask: 'the fox', words: null, who: null, expert: 'farmer',
    real: { file: 'src/v2/render/wildlife.js', what: "a fox at every farm's fence each evening, that takes fish from your hand" },
    say: {
      any: ["{owner}'s fox. He sits by the fence in the evening until he gets the nod, and then he takes a fish. He's better behaved than most of us.", "Go by the farm of an evening. There's a fox at the fence, waiting to be served. {owner} says 'good evening' to him."],
      gruff: ["Fox. {owner} feeds it. It's a good fox."], shy: ["Oh, he's lovely. He let me sit near him once. We didn't talk. It was the best conversation I had all week."], proud: ["{owner} believes that fox was trained. I've watched them. It's the other way about."],
      jolly: ["He's the only customer in {town} who waits his turn! I've offered him a seat by the fire!"],
    },
    self: { any: ["He came for the fish, and he stayed for... well, the fish. But he looks at me first, now.", "I hold out a fish, and he sits. It took all autumn. I've never been so proud of anyone."] },
  },
}

// "Tell me about {someone}": a fact by their trade, then how to handle them, by their temperament as it really is.
export const ABOUT_TRADE = {
  farmer: ["Keeps the farm. Carrots, mostly, and pumpkins."],
  smith: ["Sells swords, shields, pickaxes, small knives, and flint and steel. Only at the smithy, mind."],
  potion: ["Sells flare charges, and buys gems and firestone. Keeps the potion shop."],
  inn: ["Keeps the inn. Buys gems too, if you find any."],
  herb: ["Knows more about mushrooms than anyone alive, and that's why {who.he}'s alive."],
  wood: ["Cuts the wood for everyone."],
  miner: ["Digs. If you want to know about caves, start there."],
  skald: ["Makes verses about people, so mind what you do."],
  trapper: ["Walks the road between here and {next}. Buys gems, and pays fair."],
  guard: ["Keeps an eye on the square, and on strangers."],
  mage: ["Fights with fire. Knows about the wards up at the castle."],
  fisher: ["Fishes. If you want a fish for a strider, that's who to talk to."],
  hunter: ["Knows the hills, and what lives in them."],
  shepherd: ["Works the other farm. Up before the rest of us."],
  thief: ["Comes and goes. Buys things without asking where you got them. Even a dragon's egg."],
  healer: ["Patches us up. Mostly by telling us to eat something."],
  maiden: ["Carries a shield, and knows what it's for."],
  thane: ["The jarl's man. Buys gems, and tells you about the jarl."],
  lord: ["This is {who.his} castle, whatever the doors think."],
  steward: ["Runs the castle. Ask {who.him} where anything is."],
  cook: ["Cooks for the whole castle. Don't touch the spoon."],
  maid: ["Hears everything that goes on at night. Everything."],
  servant: ["Carries, cleans, and knows every stair in the place."],
  sentry: ["Keeps watch, so we needn't."],
  lore: ["The oldest guard here. Has a story for every stone."],
  yard: ["Does what needs doing in the yard."],
  rover: ["Passing through, like you."],
}
export const ABOUT_PARENT = ["{child} is {who.his} boy."]
export const ABOUT_TEMPER = {
  proud: ["Ask {who} how a thing is done, and {who.he}'ll talk all day. Make a joke of it, and that's you finished.", "Don't tell {who} {who.he}'s wonderful. Tell {who.him} which bit was good."],
  gruff: ["Don't flatter {who}. {who.He} thinks you want something. Say what you're after, and be done.", "{who.He} isn't angry. That's {who.his} face. Keep it short, and you'll get on."],
  shy: ["Go gently. If you push, {who.he}'ll bolt like a hare. If you wait, {who.he}'ll tell you wonderful things.", "Don't tease {who}. {who.He} takes it home and looks at it all night."],
  boastful: ["Just say 'and then what happened?' That's all {who} ever wants. And never, ever tell a better one.", "Half of it never happened. Don't say so. {who.He} knows."],
  kind: ["{who.He}'ll forgive you nearly anything. Not being cold about somebody else's trouble, though.", "Be honest with {who}. {who.He} can tell, and {who.he} doesn't mind bad news."],
  jolly: ["Play along with {who}. It doesn't have to be funny, it only has to be silly.", "Never correct {who}'s jokes. I've seen the light go out of {who.his} eyes."],
}
export const ABOUT_CHILD = {
  home: ["{who} is {parent}'s boy. You'll see him in the square. He'll tell you he's not lost.", "He's a good lad. He asks more questions than the rest of us put together."],
  missing: ["He's {parent}'s boy, and he's missing. He went toward {hide.place} this morning. If you're going that way, please look."],
  own: ["He's my boy, and he's out there. I can't talk about him as if he were in the next room. Please."],
}

// You start the talk, so there is no lead to follow: small talk by trade. Landed like a reply.
// What whoever has a child is asked besides (`parent`), and what each trade is asked.
export const SMALL = {
  // What pleases each temper in anyone, whatever they do for a living.
  any: [
    { id: 'brief', ask: "I'll be quick. I know you're busy.", when: (c) => c.temper === 'gruff', land: { any: 1 }, good: ["Quick's good. Go on.", "Then we'll get on. What?"] },
    { id: 'skill', ask: "You seem to know what you're doing.", when: (c) => c.temper === 'proud', land: { any: 1 }, good: ["I do. It's good of you to notice. Most people only notice afterwards."] },
    { id: 'hush', ask: "There's no hurry. I like the quiet.", when: (c) => c.temper === 'shy', land: { any: 1 }, good: ["Oh. So do I. Most people talk until it goes away."] },
    { id: 'fame', ask: "I've heard people talk about you.", when: (c) => c.temper === 'boastful', land: { any: 1 }, good: ["Have you? Which time? No, don't tell me. I was very good at it, whichever it was."] },
    { id: 'face', ask: "You've a kind face, you know.", when: (c) => c.temper === 'kind', land: { any: 1 }, good: ["Have I? Well. That's my whole day made. Come here and be looked at properly."] },
    { id: 'cheer', ask: 'You look as if you like it here.', when: (c) => c.temper === 'jolly', land: { any: 1 }, good: ["I do! Somebody has to! I'm doing your share as well, until you catch up!"] },
  ],
  farmer: [
    { id: 'grow', ask: 'How are the pumpkins this year?', land: { any: 1, gruff: 0, proud: 1 }, good: ["Fat and orange and pleased with themselves. Thank you for asking. Nobody asks after the pumpkins."], flat: ["Round. Orange."] },
    { id: 'help', ask: 'May I pull a carrot?', land: { any: 0, kind: 1, jolly: 1 }, good: ["Help yourself, dear. You look as if you need it. Take two, one's for the rabbit you'll meet."], flat: ["One. I count them."] },
  ],
  smith: [
    { id: 'make', ask: 'What are you making?', land: { any: 0, proud: 1, gruff: 0 }, good: ["A sword. The iron has to be folded, and it doesn't want to be. You can hear it arguing. Listen."], flat: ["Sword.", "Pickaxe. For hitting rocks."] },
    { id: 'arms', ask: "That's beautiful work.", land: { any: 1, gruff: 0, proud: 0, boastful: 1 }, good: ["It is, isn't it? You should see the ones I don't let anyone see."], flat: ["It's a pickaxe.", "Which part? No, go on. Which part is beautiful?"] },
    { id: 'quick', ask: "I need a sword. What do you want for it?", land: { any: 0, gruff: 1 }, good: ["Hundred coins, three lumps of bog iron. Good. I like a person who knows what they came for."], flat: ["A hundred coins, and three lumps of bog iron. In the smithy, by day."] },
  ],
  potion: [
    { id: 'jars', ask: "What's in all the jars?", land: { any: 0, proud: 1, shy: 1 }, good: ["Finally, somebody who looks up. Ground firestone, in the main. The labels aren't for decoration. Please don't lick anything."], flat: ["Firestone, ground. Don't touch it."] },
    { id: 'eyebrows', ask: 'Did you always have only one eyebrow?', land: { any: -1, jolly: 1, gruff: 0, boastful: 0 }, grudge: 'mocked my eyebrows', gossip: 'asked {me} about {me.his} eyebrows', good: ["No! I had two! I traded one for knowledge! Worth it!"], flat: ["No. Firestone.", "I had several, once."], bad: ["I lost it to firestone, making the thing that will light your way home."], sorry: "I shouldn't have laughed. I'm sorry." },
  ],
  inn: [
    { id: 'news', ask: "What's the news?", land: { any: 0, jolly: 1, kind: 1 }, good: ["Nothing's on fire, and nobody's married! It's been a slow week. Ask me about somebody, and I'll tell you everything I shouldn't."], flat: ["Nothing much. Ask me about someone, I might know."] },
    { id: 'worst', ask: 'Who is your worst customer?', land: { any: 0, jolly: 1, proud: 0 }, good: ["{skald}! He pays in verses! I've eleven, and I can't put one of them in a soup!"], flat: ["I couldn't say. {skald}. But I couldn't say."] },
  ],
  herb: [
    { id: 'picking', ask: 'What have you picked today?', land: { any: 1, gruff: 0, boastful: 0 }, good: ["Porcini. Look, this one's got a hat like a little loaf. Sorry. I like them. You did ask."], flat: ["Porcini. Two."] },
    { id: 'louder', ask: "Speak up, I can't hear you.", land: { any: 0, shy: -1, proud: -1 }, grudge: 'told me to speak up', flat: ["I SAID GOOD DAY."], bad: ["I was speaking up.", "I... that was me being loud."], sorry: "That was sharp of me. I'm listening." },
  ],
  parent: [
    { id: 'boy', ask: 'How is your boy?', when: (c) => !c.world.missing, land: { any: 1 }, good: ["{child}? He asked me this morning where the snow goes in summer. I've been thinking about it all day.", "Growing out of everything he owns. I've stopped counting the shirts."] },
  ],
  miner: [
    { id: 'deep', ask: 'How deep have you been?', land: { any: 1, gruff: 0 }, good: ["Down to the great cavern, where the rimesilver is! It's white as frost, and it's worth two hundred coins, and I dropped it on my foot!"], flat: ["Deep enough. Bring chalk."] },
    { id: 'fear', ask: 'Do the big spiders not bother you?', land: { any: 0, jolly: 1, shy: 1 }, good: ["I say good morning to them! They hiss! That's just how they say it back! They'd run from a candle, poor loves."], flat: ["They don't bite. They back away from a light."] },
  ],
  skald: [
    { id: 'verse', ask: 'Will you sing something?', land: { any: 1, shy: 0, gruff: 0 }, good: ["At last! 'Oh, {smith} the smith had a hammer and tongs, and nothing to say to a skald and his songs.' It's true, too. He hasn't.", "A short one. 'There once was a stranger with sand in both shoes...' I've not finished it. Do something, and I will."], flat: ["Not sober.", "Oh. Um. Not with you looking."] },
    { id: 'true', ask: 'Are any of your stories true?', land: { any: 0, boastful: -1, jolly: 1, proud: -1 }, grudge: 'asked me if any of my stories were true', gossip: 'asked {me} if any of {me.his} stories were true', good: ["One! And I'll never tell you which!"], flat: ["The parts with weather in them."], bad: ["Are any of them... every one of them is true, somewhere. I can't be blamed for where."], sorry: "I asked that badly. I'm sorry." },
  ],
  trapper: [
    { id: 'road', ask: 'How is the road?', land: { any: 0, gruff: 1 }, good: ["Muddy to the bend. Dry after. Good question."], flat: ["Long. Muddy. It goes to {next}."] },
    { id: 'smell', ask: 'What is that smell?', land: { any: -1, jolly: 1, gruff: 0 }, grudge: 'told me I smell', gossip: 'told {me} {me.he} smells', good: ["That's me! It's a week of road! Stand upwind, that's what my friends do!"], flat: ["Fish. For the striders."], bad: ["That's fish. For the striders. So I don't get killed."], sorry: "It keeps you alive out here. I'm sorry." },
  ],
  guard: [
    { id: 'quiet', ask: 'Is it always this quiet?', land: { any: 0, gruff: 1 }, good: ["Yes. That's how you know I'm good at it."], flat: ["It was. Then you came."] },
    { id: 'standing', ask: 'Do your feet hurt, standing all day?', land: { any: 0, kind: 1, gruff: -1, proud: -1 }, grudge: 'felt sorry for my feet', good: ["Oh, they do! You're the first person ever to ask."], flat: ["Only when I think about it. Thank you."], bad: ["I'm a guard. I'm not somebody's grandfather."], sorry: "It wasn't pity. I couldn't do it." },
  ],
  mage: [
    { id: 'fire', ask: 'How do you make the fire?', land: { any: 0, proud: 1, boastful: 1 }, good: ["You think of something you never said to someone, and you say it to your hands. There's more to it. But that's where it starts."], flat: ["Carefully."] },
    { id: 'trick', ask: 'Can you light a candle with your finger?', land: { any: 0, proud: -1, jolly: 1 }, grudge: 'asked me to light a candle like a market trick', gossip: 'asked {me} to light a candle with {me.his} finger', good: ["Yes! And a table! And my sleeve! I'm better at the big ones!"], flat: ["Yes."], bad: ["I have thrown fire at things that would eat this town. And you'd like a candle."], sorry: "I'd no idea who I was talking to. Sorry." },
  ],
  wood: [
    { id: 'wood', ask: 'How do you know which tree to cut?', land: { any: 1, gruff: 0 }, good: ["You put your hand on it, and you ask yourself if you'd miss it. If you would, you walk on."], flat: ["The one that isn't holding anything up."] },
    { id: 'chair', ask: "Couldn't anybody do that?", land: { any: -1, jolly: 1, gruff: 0 }, grudge: 'said anybody could cut wood', gossip: "said anybody could do {me}'s work", good: ["Anybody could! Once! Then they'd want their arms back!"], flat: ["Yes. Nobody does."], bad: ["Anybody can sit by a fire. Somebody has to bring it."], sorry: "I was warm last night because of you." },
  ],
  fisher: [
    { id: 'catch', ask: 'What did you catch today?', land: { any: 1, gruff: 0 }, good: ["Two fish and a cold! One of the fish was that big. The cold is bigger."], flat: ["Fish."] },
    { id: 'smellfish', ask: 'Do you ever stop smelling of fish?', land: { any: -1, jolly: 1, gruff: 0 }, grudge: 'said I smell of fish', gossip: 'said {me} smells of fish', good: ["Never! Foxes follow me home!"], flat: ["No."], bad: ["That smell feeds people."], sorry: "That was rude. I like fish." },
  ],
  hunter: [
    { id: 'track', ask: 'How do you track something?', land: { any: 1, gruff: 0 }, good: ["Slowly. Everyone looks for feet. Look for where it stopped to look at you."], flat: ["Slowly."] },
    { id: 'poorthing', ask: 'Do you not feel sorry for them?', land: { any: -1, kind: 1, shy: 1, jolly: 0 }, grudge: 'asked me if I feel sorry for what I hunt', good: ["Every time. I say thank you. Nobody's ever asked me that before."], flat: ["Sometimes. Then I'm hungry again."], bad: ["I feed people. Do you ask the soup if it's sorry?"], sorry: "You feed people. I spoke too fast." },
  ],
  shepherd: [
    { id: 'hills', ask: 'What is it like, out at your farm?', land: { any: 1, gruff: 0 }, good: ["Quiet, and then windy, and then quiet. A rabbit came right up to me once, for a carrot. I think about that a lot."], flat: ["Windy."] },
    { id: 'lonely', ask: 'Is it not a dull life?', land: { any: -1, jolly: 1, gruff: 0 }, grudge: 'called my life dull', gossip: "called {me}'s life dull", good: ["Dreadfully! That's why I talk to the pumpkins!"], flat: ["Yes. That's the good part."], bad: ["It's a life. It doesn't have to be a song."], sorry: "It isn't dull. I'm just restless." },
  ],
  thief: [
    { id: 'hands', ask: 'What do you buy?', land: { any: 0, gruff: 1, jolly: 1 }, good: ["Gems. Ore. An egg, if it's a big egg, off a high peak. A hundred and fifty for one of those. We never spoke."], flat: ["Gems, ore, a dragon's egg. I don't ask where they came from."] },
    { id: 'honest', ask: 'Are you a thief?', land: { any: -1, jolly: 1, boastful: 1, gruff: 0 }, grudge: 'called me a thief to my face', gossip: 'called {me} a thief', good: ["What a word! I find things. Early."], flat: ["Traveller."], bad: ["I travel. I buy things. Count your pockets, if it helps."], sorry: "I'd no right to ask that." },
    { id: 'far', ask: 'Where have you travelled?', land: { any: 1 }, good: ["Everywhere with a road, and two places without."] },
  ],
  healer: [
    { id: 'cure', ask: 'What helps, if I get hurt?', land: { any: 1 }, good: ["Food. Any food. A carrot, a fish. I wish it were cleverer than that. Eat, and you'll mend."] },
    { id: 'quack', ask: 'So you just tell people to eat?', land: { any: -1, jolly: 1, gruff: 0 }, grudge: 'said all I do is tell people to eat', gossip: 'said all {me} does is tell people to eat', good: ["And I look very worried while I do it! That's the skill!"], flat: ["Works, doesn't it."], bad: ["They walk away afterwards. That's rather the point."], sorry: "They walk away well. That's what counts." },
  ],
  maiden: [
    { id: 'shield', ask: 'How do you use a shield?', land: { any: 1 }, good: ["Hold it up, and keep it between you and the teeth. It turns most of a bite. Most people drop it to run. Don't."] },
    { id: 'heavy', ask: "Isn't that a bit heavy for you?", land: { any: -1, jolly: 0 }, grudge: 'asked if my shield was too heavy for me', gossip: 'asked if {me} could lift {me.his} own shield', flat: ["Yes! It's a shield! Heavy is the idea!"], bad: ["Hold this a moment. No? Then don't ask."], sorry: "You carry it better than I would." },
  ],
  thane: [
    { id: 'jarl', ask: "What does a jarl's man do?", land: { any: 1, gruff: 0 }, good: ["I stand about looking as if the jarl were behind me. It works on nearly everyone. You're the first to ask."], flat: ["What the jarl says."] },
    { id: 'errands', ask: 'So you run errands for the jarl.', land: { any: -1, jolly: 1, gruff: 0 }, grudge: 'called me an errand boy', gossip: 'called {me} an errand boy', good: ["I do! In very good boots!"], flat: ["Yes."], bad: ["I speak for the jarl. Errands are what I give to people like you."], sorry: "I spoke out of turn. I'm sorry." },
  ],
  lord: [
    { id: 'castle', ask: 'How old is this castle?', land: { any: 1 }, good: ["Older than my family, and my family is mostly old. I'm told the walls will last. Nobody has told me about the roof."] },
    { id: 'draughty', ask: "It's a bit draughty, isn't it?", land: { any: -1, jolly: 1, kind: 0 }, grudge: 'called my hall draughty', gossip: "called {me}'s hall draughty", good: ["Dreadfully! I wear two pairs of socks to look this noble!"], flat: ["It is. Stand nearer to the fire, do."], bad: ["It is a castle. If you want it snug, try a barrel."], sorry: "It's a grand hall. I forgot myself." },
  ],
  steward: [
    { id: 'run', ask: 'How do you keep it all running?', land: { any: 1 }, good: ["Lists. I have a list of the lists. You're the first person to ask, so I'm putting you on one."] },
    { id: 'boss', ask: 'Who is really in charge here?', land: { any: 0, jolly: 1, proud: -1 }, grudge: 'asked me who was really in charge', good: ["The cook! Never tell the lord!"], flat: ["The lord. I only decide things."], bad: ["The lord is. I'll thank you not to ask that near a door."], sorry: "I only meant that you work hard." },
  ],
  cook: [
    { id: 'cooking', ask: 'What are you cooking?', land: { any: 1, gruff: 0 }, good: ["Soup. It was going to be a stew, and then more people came. It's always soup by evening."], flat: ["Soup."] },
    { id: 'salt', ask: 'Does it need more salt?', land: { any: -1, jolly: 1 }, grudge: 'said my soup needed salt', gossip: "said {me}'s soup needed salt", good: ["It needs a miracle! But go on, a pinch!"], bad: ["Out of my soup. It has had salt. It has had plenty of salt."], sorry: "It smells perfect as it is." },
  ],
  maid: [
    { id: 'night', ask: 'What do you hear at night?', land: { any: 1 }, good: ["Scratching. Behind the dungeon door. I hum, so I can't hear it, and then I think it hums back."] },
    { id: 'mice', ask: "It's probably only mice.", land: { any: -1, jolly: 1, gruff: 0 }, grudge: 'said it was only mice', good: ["Then they're mice with boots on!"], flat: ["Go down and tell them that."], bad: ["Mice. You sleep above it, then."], sorry: "I'd be frightened, too. I'm sorry." },
  ],
  servant: [
    { id: 'stairs', ask: 'How many stairs are there?', land: { any: 1, gruff: 0 }, good: ["I counted once. I got to four hundred, and somebody rang for tea. So, at least four hundred."], flat: ["Too many."] },
    { id: 'boots', ask: 'You missed a spot.', land: { any: -1, jolly: 1 }, grudge: 'told me I missed a spot', gossip: 'told {me} {me.he} missed a spot', good: ["I missed several! I'm saving them for tomorrow!"], bad: ["That's your boot print. That's you. You're the spot."], sorry: "Those were my boots. I'm sorry." },
  ],
  sentry: [
    { id: 'sentryquiet', ask: 'Does anything ever happen here?', land: { any: 0, gruff: 1 }, good: ["No. That's how you know I'm good at it."], flat: ["It did. Then you came, and it's happening again."] },
    { id: 'sentryfeet', ask: 'Do your feet hurt, standing all day?', land: { any: 0, kind: 1, gruff: -1, proud: -1 }, grudge: 'felt sorry for my feet', good: ["Oh, they do! You're the first person ever to ask."], flat: ["Only when I think about it. Thank you."], bad: ["I'm a guard. I'm not somebody's grandfather."], sorry: "It wasn't pity. I couldn't do it." },
  ],
  lore: [
    { id: 'oldest', ask: 'How long have you been here?', land: { any: 1 }, good: ["Since the stairs had corners. Ask me about any stone you like. I was probably standing on it."] },
    { id: 'retire', ask: "Aren't you too old for this?", land: { any: -1, jolly: 1 }, grudge: 'said I was too old for this', gossip: 'said {me} was too old for the job', good: ["Far too old! I've told my knees that. They won't listen either!"], bad: ["Too old? I'm still here. Ask the ones who weren't too old."], sorry: "You've outlasted everyone. I'm sorry." },
  ],
  yard: [
    { id: 'busy', ask: 'Can I help with anything?', land: { any: 1 }, good: ["You're the first person to ask that since I got here. No. But I'll remember it."] },
    { id: 'idle', ask: 'Is standing about your job?', land: { any: -1, jolly: 1 }, grudge: 'said I was standing about', good: ["I'm very good at it! It took years!"], bad: ["I've carried half this yard to the other half today."], sorry: "You've earned a rest. I'm sorry." },
  ],
  rover: [
    { id: 'whither', ask: 'Where are you headed?', land: { any: 1, gruff: 0 }, good: ["{town}, when my feet forgive me. Then the next one. I like the bit in between."], flat: ["{town}."] },
    { id: 'lostrover', ask: 'You look lost.', land: { any: -1, jolly: 1 }, grudge: 'told me I looked lost', good: ["I am! It's the best way to see things!"], bad: ["I know precisely where I am. I'm somewhere with you in it."], sorry: "I'm the lost one. I'm sorry." },
  ],
}
