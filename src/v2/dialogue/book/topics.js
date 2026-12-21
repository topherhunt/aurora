// "Tell me about...": the answers. Every fact is what the game does (src/v2/talk/lore.js holds the same facts); a boast is about the boaster and never where a fact should be. `words` is how a topic is
// heard: a line anyone says that holds one makes it a thing you can ask about. `who` know it (roles, or null for everyone), the rest send you to `expert`. `trust`: only told to someone they have warmed to.

export const TOPICS = {
  yule: {
    ask: 'the Yule tree', words: /yule|\btree in the square/i, who: null, expert: 'inn',
    real: { file: 'src/v2/talk/yule.js', what: 'the tree quest and its three stages' },
    byWorld: (w) => w.tree,
    say: {
      none: { any: ["There isn't one. It wants a small pine off the hills, a sleigh to drag it, and three of us to stand it up.", "We've a bare square and no tree. Somebody needs a sleigh first, and the yetis build those, for a gem."],
        gruff: ["Small pine. Sleigh. Three people to lift. That's a tree."], shy: ["It's my favourite thing, all year. We haven't got one yet. It takes a sleigh, and somebody braver than me."], jolly: ["We haven't one! You need a small pine, a sleigh, and three people who don't mind needles in their ears."] },
      bare: { any: ["It's up, and it's bare. Gems, candles, baubles, anything that shines. Hang it on.", "Standing there with nothing on. Candles would help. Beeswax ones."], proud: ["It stands straight. It's also bare. Gems, candles, and leafkin baubles, in that order of difficulty."],
        jolly: ["It's up! It's naked! Hang a gem on it, for decency's sake!"] },
      grand: { any: ["Have you seen it at night, with the candles? I stood there until my feet went numb.", "I've walked past it four times today. I had no reason to, for three of them."], gruff: ["It's good. I looked at it twice."],
        shy: ["I go out late to look at it, when nobody's there. Last night everybody was there. We'd all had the same idea."], boastful: ["Finest tree on the island. I told it where to stand."], proud: ["It is the best tree this town has had. I wouldn't change it. I looked for something to change."] },
    },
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
    ask: 'yetis', words: /yeti/i, who: ['trapper', 'farmer', 'inn', 'miner', 'skald', 'mage', 'guard', 'parent'], expert: 'trapper',
    real: { file: 'src/v2/render/snowmen.js', what: 'yetis taunt, throw snow and attack; one builds a sleigh for a gem' },
    say: {
      any: ["Up in the snow, taller than a door and twice as rude. They hoot and drum before they come at you. When you hear drums, turn round.", "They'll kill you if you go too close. But hold up a gem, and one will build you a sleigh. I don't make the rules."],
      gruff: ["Snowlands. They hoot, then they throw snow, then they hit you. Go at the hooting."], boastful: ["They hoot at everyone else. When they see me, it's more of a respectful cough. Truly, though: hear drums, go home."],
      kind: ["Please don't go near one. They throw snow, and it's funny, and then it isn't. If you must, take a gem to give it."], jolly: ["They hoot, they drum, they throw snow at you! It's all good fun until the end, when they kill you!"],
      proud: ["Large, white, and good with their hands. Show one a gem, and it builds you a sleigh. Show it nothing, and you'll see what else those hands do."],
    },
  },
  caves: {
    ask: 'caves', words: /\bcaves?\b/i, who: ['miner', 'smith', 'trapper', 'parent', 'potion', 'inn', 'skald'], expert: 'miner',
    real: { file: 'src/v2/caves', what: 'forking caves, chalk, deep ore and gems, big harmless spiders' },
    say: {
      any: ["Dark, and they fork. Pick up some chalk in there, and mark the wall as you go. Otherwise you'll meet yourself coming back.", "Take a light, or don't bother. The good things are deep in, and so is getting lost."],
      gruff: ["Light. Chalk. A pickaxe. Go a hundred strides in before you start. Listen for the roof."], proud: ["I buy what comes out of them. I don't go in. People go in clever and come out muddy, or they don't come out."],
      jolly: ["I love a cave! Quiet, cool, and nobody asks you to help with the dishes! Mark the walls with chalk, though, or you'll be in there till spring.", "A cave's like an inn with no beds, no beer and no way out! Bring chalk, mark your turnings, and listen for the roof!"],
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
    ask: 'gems', words: /\bgems?\b|\brub(y|ies)\b|diamond|sapphire|\bjade\b/i, who: ['miner', 'potion', 'trapper', 'inn', 'skald', 'smith'], expert: 'miner',
    real: { file: 'src/v2/talk/trade.js', what: 'where gems lie and what they fetch' },
    say: {
      any: ["Deep in caves, mostly. Jade near the front, diamonds a long way down. They only show when your light falls on them.", "Forty coins for jade, sixty for a ruby, seventy-five for a sapphire, a hundred for a diamond. Don't take less."],
      proud: ["I buy them. Jade, forty. Ruby, sixty. Sapphire, seventy-five. Diamond, a hundred. I can tell glass from across the room."], gruff: ["Deep caves. Middle of the stake mazes. Dragon nests. Pick how you'd like to die."],
      jolly: ["They hide in little hollows in the cave wall and wait for your light! It's the only game of hide and seek that pays!"], boastful: ["I've had one the size of my head. I gave it to a child who looked sad. Yours will be deep in a cave, in a hollow of the wall. Bring a light."],
    },
  },
  mushrooms: {
    ask: 'mushrooms', words: /mushroom|porcini|ink cap|chanterelle|parasol/i, who: ['herb', 'potion'], expert: 'herb', trust: true,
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
    ask: 'green giants', words: /green giant/i, who: ['trapper', 'skald', 'inn', 'guard', 'mage'], expert: 'skald',
    real: { file: 'src/v2/render/giants.js', what: 'green giants guard the stake mazes and flee from a spider' },
    say: {
      any: ["They keep the stake mazes in the woods. Big as a house. And they're scared of spiders. The little ones. You can pick one up and hold it.", "If a green giant comes at you, hold up a spider. I know how that sounds."],
      gruff: ["Big. Green. Show it a spider. It runs."], boastful: ["I chased one a mile. All right, I had a spider in my hand, and that's the only reason. But it was a very long mile."],
    },
  },
  mazes: {
    ask: 'the stake mazes', words: /\bmaze/i, who: ['trapper', 'skald', 'guard', 'mage', 'miner'], expert: 'trapper',
    real: { file: 'src/v2/render/palisades.js', what: 'mazes of stakes in the forest, a gem on an altar in the middle' },
    say: {
      any: ["Walls of sharpened stakes, off in the forest. There's an altar in the middle with a gem on it. Keep one hand on the wall and you'll get out.", "Easy to get into. One hand on the wall, all the way, and don't take it off. The gem's in the middle, and so's the giant."],
      gruff: ["Hand on the wall. Don't take it off. Gem's in the middle."],
    },
  },
  key: {
    ask: "the lord's dungeon key", words: /dungeon key/i, who: ['guard', 'mage'], expert: 'guard',
    real: { file: 'src/v2/castles', what: "the dungeon key hidden in the lord's rooms" },
    say: { any: ["The lord hid it somewhere in his own rooms, for safety. It's been very safe. Nobody's seen it since.", "It opens the dungeon, and there's a chest down there. The key's in his rooms, he says. He's looked. We've all looked."] },
  },
  wards: {
    ask: 'the wards', words: /\bwards?\b/i, who: ['guard', 'mage'], expert: 'mage',
    real: { file: 'src/v2/castles/wards.js', what: 'three runes from a floating book open one ward' },
    say: {
      any: ["Glowing doors that won't let you by. Each has a gem beside it. Draw three runes there, out of one of the floating books.", "Any book opens any ward, and then it's spent. There are a few more books than doors, so you can waste one. Not three."],
      proud: ["Beautifully made. Three runes, drawn in order at the gem. The runes are in the floating books, mostly up towers. A book is good for one ward."],
    },
  },
  fox: {
    ask: 'Bertil the fox', words: /Bertil/, who: null, expert: 'farmer',
    real: { file: 'src/v2/render/wildlife.js', what: 'red foxes take fish from your hand', build: 'one marked fox that comes to the farm fence each evening' },
    say: {
      any: ["{farmer}'s fox. He sits by her fence in the evening until she nods, and then he takes a fish. He's better behaved than the skald.", "Go by the farm of an evening. There's a fox at the fence, waiting to be served. {farmer} says 'good evening' to him."],
      gruff: ["Fox. {farmer} feeds it. It's a good fox."], shy: ["Oh, he's lovely. He let me sit near him once. We didn't talk. It was the best conversation I had all week."], proud: ["{farmer} believes she trained that fox. I've watched them. It's the other way about."],
      jolly: ["He's the only customer in {town} who waits his turn! I've offered him a seat at the inn!"],
    },
    self: { role: 'farmer', any: ["He came for the fish, and he stayed for... well, the fish. But he looks at me first, now.", "I hold out a fish, and he sits. It took all autumn. I've never been so proud of anyone."] },
  },
}

// "Tell me about {someone}": a fact by their trade, then how to handle them, by their temperament as it really is.
export const ABOUT_TRADE = {
  farmer: ["Farms the field on the east side. Carrots, and pumpkins on the last row."],
  smith: ["Sells swords, shields, pickaxes, and a small knife. Only at the smithy, mind."],
  potion: ["Sells flare charges, and buys gems and firestone. Keeps the potion shop."],
  inn: ["Keeps the inn. Buys gems too, if you find any."],
  herb: ["Lives out by the trees. Knows more about mushrooms than anyone alive, and that's why {who.he}'s alive."],
  parent: ["Cuts the wood for everyone. {child} is {who.his} boy."],
  miner: ["Digs. If you want to know about caves, start there."],
  skald: ["Sings at the inn of an evening. Makes verses about people, so mind what you do."],
  trapper: ["Walks the road between here and {next}. Buys gems, and pays fair."],
  guard: ["Stands guard at {castle}."],
  mage: ["Fights with fire, up at {castle}. Knows about the wards."],
}
export const ABOUT_TEMPER = {
  proud: ["Ask {who} how a thing is done, and {who.he}'ll talk all day. Make a joke of it, and that's you finished.", "Don't tell {who} {who.he}'s wonderful. Tell {who.him} which bit was good."],
  gruff: ["Don't flatter {who}. {who.He} thinks you want something. Say what you're after, and be done.", "{who.He} isn't angry. That's {who.his} face. Keep it short, and you'll get on."],
  shy: ["Go gently. If you push, {who.he}'ll bolt like a hare. If you wait, {who.he}'ll tell you wonderful things.", "Don't tease {who}. {who.He} takes it home and looks at it all night."],
  boastful: ["Just say 'and then what happened?' That's all {who} ever wants. And never, ever tell a better one.", "Half of it never happened. Don't say so. {who.He} knows."],
  kind: ["{who.He}'ll forgive you nearly anything. Not being cold about somebody else's trouble, though.", "Be honest with {who}. {who.He} can tell, and {who.he} doesn't mind bad news."],
  jolly: ["Play along with {who}. It doesn't have to be funny, it only has to be silly.", "Never correct {who}'s jokes. I've seen the light go out of {who.his} eyes."],
}
export const ABOUT_CHILD = {
  home: ["{who} is {parent}'s boy. You'll see him in the square. He'll tell you he's not lost.", "He's a good lad. He collects sticks. Nobody knows what for."],
  missing: ["He's {parent}'s boy, and he's missing. He went toward the cave this morning. If you're going that way, please look."],
  own: ["He's my boy, and he's in that cave. I can't talk about him as if he were in the next room. Please."],
}

// You start the talk, so there is no lead to follow: small talk by trade. Landed like a reply.
export const SMALL = {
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
    { id: 'eyebrows', ask: 'Did you always have only one eyebrow?', land: { any: -1, jolly: 1, gruff: 0, boastful: 0 }, grudge: 'mocked my eyebrows', gossip: 'asked {me} about {me.his} eyebrows', good: ["No! I had two! I traded one for knowledge! Worth it!"], flat: ["No. Firestone.", "I had several, once."], bad: ["I lost it to firestone, making the thing that will light your way home."], sorry: "You lost it doing dangerous work, and I laughed. I'm sorry. How do you stay safe?" },
  ],
  inn: [
    { id: 'news', ask: "What's the news?", land: { any: 0, jolly: 1, kind: 1 }, good: ["Nothing's on fire, and nobody's married! It's been a slow week. Ask me about somebody, and I'll tell you everything I shouldn't."], flat: ["Nothing much. Ask me about someone, I might know."] },
    { id: 'worst', ask: 'Who is your worst customer?', land: { any: 0, jolly: 1, proud: 0 }, good: ["{skald}! He pays in verses! I've eleven, and I can't put one of them in a soup!"], flat: ["I couldn't say. {skald}. But I couldn't say."] },
  ],
  herb: [
    { id: 'picking', ask: 'What have you picked today?', land: { any: 1, gruff: 0, boastful: 0 }, good: ["Porcini. Look, this one's got a hat like a little loaf. Sorry. I like them. You did ask."], flat: ["Porcini. Two."] },
    { id: 'louder', ask: "Speak up, I can't hear you.", land: { any: 0, shy: -1, proud: -1 }, grudge: 'told me to speak up', flat: ["I SAID GOOD DAY."], bad: ["I was speaking up.", "I... that was me being loud."], sorry: "That was sharp of me. Take your time. I'm listening, and I'm in no hurry." },
  ],
  parent: [
    { id: 'wood', ask: 'How do you know which tree to cut?', when: (w) => !w.missing, land: { any: 1, gruff: 0 }, good: ["You put your hand on it, and you ask yourself if you'd miss it. If you would, you walk on."], flat: ["The one that isn't holding anything up."] },
    { id: 'boy', ask: 'How is your boy?', when: (w) => !w.missing, land: { any: 1 }, good: ["{child}? He brought me a stick today, and said it was a sword. Yesterday the same stick was a fish.", "Growing out of everything. He's in the square. If he offers you a stick, take it. It's an honour."] },
  ],
  miner: [
    { id: 'deep', ask: 'How deep have you been?', land: { any: 1, gruff: 0 }, good: ["Down to the great cavern, where the rimesilver is! It's white as frost, and it's worth two hundred coins, and I dropped it on my foot!"], flat: ["Deep enough. Bring chalk."] },
    { id: 'fear', ask: 'Do the big spiders not bother you?', land: { any: 0, jolly: 1, shy: 1 }, good: ["I say good morning to them! They hiss! That's just how they say it back! They'd run from a candle, poor loves."], flat: ["They don't bite. They back away from a light."] },
  ],
  skald: [
    { id: 'verse', ask: 'Will you sing something?', land: { any: 1, shy: 0, gruff: 0 }, good: ["At last! 'Oh, {smith} the smith had a hammer and tongs, and nothing to say to a skald and his songs.' It's true, too. He hasn't.", "A short one. 'There once was a stranger with sand in both shoes...' I've not finished it. Do something, and I will."], flat: ["Not sober.", "Oh. Um. Not with you looking."] },
    { id: 'true', ask: 'Are any of your stories true?', land: { any: 0, boastful: -1, jolly: 1, proud: -1 }, grudge: 'asked me if any of my stories were true', gossip: 'asked {me} if any of {me.his} stories were true', good: ["One! And I'll never tell you which!"], flat: ["The parts with weather in them."], bad: ["Are any of them... every one of them is true, somewhere. I can't be blamed for where."], sorry: "I asked it badly. I meant that I'd love to know which one you like best." },
  ],
  trapper: [
    { id: 'road', ask: 'How is the road?', land: { any: 0, gruff: 1 }, good: ["Muddy to the bend. Dry after. Good question."], flat: ["Long. Muddy. It goes to {next}."] },
    { id: 'smell', ask: 'What is that smell?', land: { any: -1, jolly: 1, gruff: 0 }, grudge: 'told me I smell', gossip: 'told {me} {me.he} smells', good: ["That's me! It's a week of road! Stand upwind, that's what my friends do!"], flat: ["Fish. For the striders."], bad: ["That's fish. For the striders. So I don't get killed."], sorry: "You carry fish to stay alive out here. That's clever, and I was rude." },
  ],
  guard: [
    { id: 'quiet', ask: 'Is it always this quiet?', land: { any: 0, gruff: 1 }, good: ["Yes. That's how you know I'm good at it."], flat: ["It was. Then you came."] },
    { id: 'standing', ask: 'Do your feet hurt, standing all day?', land: { any: 0, kind: 1, gruff: -1, proud: -1 }, grudge: 'felt sorry for my feet', good: ["Oh, they do! You're the first person ever to ask."], flat: ["Only when I think about it. Thank you."], bad: ["I'm a guard. I'm not somebody's grandfather."], sorry: "It wasn't pity. I couldn't do it, that's all." },
  ],
  mage: [
    { id: 'fire', ask: 'How do you make the fire?', land: { any: 0, proud: 1, boastful: 1 }, good: ["You think of something you never said to someone, and you say it to your hands. There's more to it. But that's where it starts."], flat: ["Carefully."] },
    { id: 'trick', ask: 'Can you light a candle with your finger?', land: { any: 0, proud: -1, jolly: 1 }, grudge: 'asked me to light a candle like a market trick', gossip: 'asked {me} to light a candle with {me.his} finger', good: ["Yes! And a table! And my sleeve! I'm better at the big ones!"], flat: ["Yes."], bad: ["I have held a stair against bone-folk, alone. And you'd like a candle."], sorry: "You held a stair alone? I'd no idea who I was talking to. I'm sorry." },
  ],
}
