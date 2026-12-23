// What people come up to you about. Each lead: `who` may bring it (parts, cast.js `is`, or null for anyone), `local` only of people of the town, at home in it, `where` (null: anywhere they can be), `when` it is true (a scene, talk.js), `real` what in the
// game it points at, with `build` for what must exist before it ships, `with` what a line may name besides who and what is here, and `replies`. A reply `land`s by temperament (1 pleases, 0 neither, -1 insults) and is
// answered from `good`, `flat` or `bad`; `then` are the follow-ups it opens, `sorry` its own convincing apology, `grudge` how they'd put it later ("You {grudge}"). `own`: theirs alone, and raised before other news until you have heard it. `needs`: words the opening must have held; `notFor`: roles it is not said to.
// `gossip` and `praise` are the tale others tell of you for it (chatter.js TALES), 'deed' or 'deed/what it was about'; an insult with none is 'rude'. Every lead keeps a reply that is safe for every temper (check-dialogue).

import { someKept, someReunited } from '../../castles/household.js'

export const LEADS = {
  fox: {
    title: 'The fox at the fence',
    who: ['farmer', 'shepherd'], where: ['street', 'work', 'inn'], when: (c) => c.cast.foxes[c.who] !== undefined && (c.hour === 'morning' || c.hour === 'day'),
    real: { file: 'src/v2/render/wildlife.js', what: "a fox at every farm's fence each evening, that takes a fish from your hand" },
    with: (c) => { const f = c.cast.foxes[c.who]; return { fox: f.name, mark: f.mark, markSmall: f.small, markRight: f.mark, markWrong: f.wrong } },
    say: {
      any: [
        "There's a fox that sits by my fence every evening. {mark}, terribly good manners. I call him {fox}. Have you seen him?",
        "You've come in off the hills. Did you pass a fox? {mark}. He's called {fox}, and his supper is all ready for him.",
      ],
      gruff: ["Fox. {mark}. Comes to my fence of an evening. Goes who knows where by day. Seen him?"],
      proud: ["I am looking for a fox. {mark}. I've spent all autumn teaching him manners, and I won't have it wasted. Have you seen him?"],
      jolly: ["You haven't seen a gentleman in a fur coat? {mark}, sits by my fence? He's a fox. I should have started with that."],
      shy: ["Um, sorry. This is silly. There's a fox who visits me. {mark}. You haven't... seen him, have you?"],
      boastful: ["You'll have heard of my fox. {mark}. Best-trained fox on the island, and I did it with one fish. Seen him about?"],
    },
    replies: [
      { id: 'heard', say: "I'll watch. {markRight}?", land: { any: 1 }, praise: 'offered/fox',
        good: ["That's him! Oh, thank you. If you hold out a fish, he'll come right up to you.", "Yes! You were listening. Nobody listens about the fox."], then: ['manners', 'fish'] },
      { id: 'misheard', say: "I'll watch for him. {markWrong}?", land: { jolly: 0, any: 0, proud: -1 }, grudge: "didn't listen to a word I said about my fox",
        flat: ["No, dear, {markSmall}. Not that it matters. You'd know him by the way he waits.", "{mark}. I did just say. Never mind, there's only the one who says please."],
        bad: ["{mark}. I said it plainly, not a breath ago. Was I speaking to you or to the fence?", "{mark}. Not a letter of that was hard. Shall I say it to the fence, and you can ask the fence?"], then: ['manners'],
        sorry: "You told me, and I wasn't listening." },
      { id: 'no', say: "I haven't seen a fox today.", land: { any: 0 }, flat: ["Ah, well. He'll turn up. He always does, when there's fish.", "No? He'll be along. He's never missed a supper yet."], then: ['fish'] },
      { id: 'manners', say: 'What makes a fox well mannered?', land: { any: 1, gruff: 0 },
        good: ["He waits to be asked! I hold out the fish, and he sits. The first week he took it and ran. Now he sits.", "He won't touch the fish until I nod. I've known people who can't manage that."],
        flat: ["Waits his turn. More than some do.", "Knows when to leave. I'm still hoping it catches on."], then: ['fish', 'pet'] },
      { id: 'chase', say: "It's a fox. You should chase it off.", land: { any: -1, gruff: 0 }, grudge: 'told me to chase off my fox', gossip: 'rude/fox',
        bad: ["Chase him off! He waits to be asked before he takes a fish. Do you?", "Off? He's better company than you are, and he's only said two things all year."],
        flat: ["Tried. He sat down and looked at me. So now he gets a fish.", "I shouted at him once. He waited till I'd finished. I felt rude."], sorry: "Then he has better manners than I do." },
    ],
    follow: {
      manners: { ask: 'How do you teach a fox to sit?', say: { any: ["You don't. You sit, with a fish, for a very long time, and he decides you're harmless.", "Hold the fish out and keep still. If you grab, he's gone. If you wait, he's yours."] }, then: ['pet'] },
      fish: { ask: 'Will he take a fish from anyone?', say: { any: ["Any fox will, if you hold it out and keep still. Feed one and it may follow you home.", "Fish, or a crab. Carrots, never. He looked at mine as if I'd handed him a boot."] }, then: ['pet'] },
      pet: { ask: 'So he belongs to you?', say: { any: ["Oh, no. I belong to him. I'm where the fish comes from.", "He belongs to whoever fed him last. I try to make sure that's me."] } },
    },
  },

  pumpkin: {
    title: 'A face in the pumpkin patch',
    who: ['farmer', 'shepherd'], where: ['street', 'work', 'inn'], when: (c) => c.world.carved,
    real: { file: 'src/v2/render/pumpkins.js', what: "a pumpkin somebody carved with the smith's knife and left lying in the town" },
    say: {
      any: ["Somebody has carved a face into one of my pumpkins. I wouldn't mind, but it looks like me.", "One of my pumpkins has a face. It hadn't when I grew it. That wasn't you, was it?"],
      gruff: ["Someone's cut a face in my pumpkin. Was it you?"],
      proud: ["Someone has carved a face into my best pumpkin. I could have done it better with a spoon. Do you know who did it?"],
      jolly: ["One of my pumpkins grew a face! It's grinning at me. I grinned back. I don't know how to stop."],
    },
    replies: [
      { id: 'knife', say: 'Who around here owns a small knife?', land: { any: 1 },
        good: ["Now that's a clever question. {smith} sells them, fifteen coins. So, anyone with fifteen coins and no respect.", "Ooh, you think like a guard! {smith} sells a little one. I'd better see who's been shopping.", { when: (c) => c.cast.who('smith') === null, say: "Now that's a clever question. Nobody. We've no smith in {town}. So somebody walked a long way to be rude to a pumpkin." }, { when: (c) => c.cast.who('smith') === null, say: "Nobody here! There's no smith in {town} to buy one from. It's a stranger's knife, then. I knew it. It had a stranger's grin." }], then: ['smithasked', 'keep'] },
      { id: 'handsome', say: "If it looks like you, it's handsome.", land: { any: 1, gruff: -1, proud: -1, shy: 1 }, grudge: 'told me I look like a pumpkin', gossip: 'laughed',
        good: ["Ha! Get away with you. It does have my chin.", "Oh, you! I'll put a hat on it, then, and send it to do the hoeing."],
        bad: ["You think I look like a pumpkin.", "I'm out there before the sun is up, and I'm a pumpkin, am I?"], sorry: "I meant that kindly. It came out wrong.", then: ['keep'] },
      { id: 'notme', say: "It wasn't me.", land: { any: 0 }, flat: ["No, I don't suppose it was. You've no pumpkin on your boots.", "Hm. That's what the pumpkin said."], then: ['smithasked'] },
      { id: 'crying', say: "It's a pumpkin. We have real problems.", land: { any: -1, gruff: 0 }, grudge: 'told me my pumpkins were not a real problem', gossip: 'wouldnt',
        bad: ["I grew it from a seed. What have you grown?", "It's what I have. I'm sorry it isn't a dragon."], flat: ["True. It's a daft thing to be cross about. I'm cross, though.", "Yes. And I'll think about those when I've finished being annoyed about this."],
        sorry: "You grew it from a seed. I'm sorry." },
    ],
    follow: {
      smithasked: { ask: "Has the smith sold anyone a knife?", when: (c) => c.cast.who('smith') !== null, say: { any: ["I did. He said 'people'. That's a long speech, for {smith}.", "Asked {smith.him} this morning. {smith.He} said he sells knives, not secrets."] } },
      keep: { ask: 'Will you throw it away?', say: { any: ["Certainly not. I mean to put a light in it. It'll be the best company I've had in weeks.", "Throw it out? With that face? It'd haunt me. No, I'll light it."] }, then: ['light'] },
      light: { ask: 'You can put a light in a pumpkin?', say: { any: ["Once it's hollow, yes. It burns all night. {trapper} on the road says there are things up in the snow that can't stand the sight of one.", "You can. Cut a face, put a candle in, and it'll glower at people all night. {trapper} on the road swears it scares off worse than people.", "A candle inside, and there it is, grinning at the dark. {trapper} on the road never crosses the snow without one. Ask why."] } },
    },
  },

  iron: {
    title: 'The smith wants bog iron',
    who: ['smith'], where: ['street', 'work', 'inn'],
    real: { file: 'src/v2/talk/trade.js', what: 'the smith buys bog iron at five coins a lump; veins start about a hundred strides into a cave' },
    say: {
      any: ["You. Do you go in caves? I need bog iron. Five coins a lump.", "You've got a caver's look. Bring me bog iron and I'll pay five coins a lump.", "I'm short of bog iron. Five coins for every lump, and no questions about your boots."],
      gruff: ["You. You go in caves? I want bog iron. Five coins a lump.", "Bog iron. You find it, I buy it. Five coins a lump. Interested?"],
      proud: ["You look as if you can swing a pickaxe. I pay five coins for a lump of bog iron, and I look at every lump. Interested?"],
      jolly: ["You there, with the arms! How would you like to hit a wall for money? Bog iron. Five coins a lump!"],
      kind: ["I hate to ask it of anyone, but do you go in caves? I need bog iron. I pay five coins a lump."],
      shy: ["Sorry to stop you. Do you, um, go in caves at all? I need bog iron. I can pay. Five coins a lump."],
      boastful: ["I make the finest swords on this island, and I need the iron to do it. Bog iron. Five coins a lump. You'd be part of history."],
    },
    replies: [
      { id: 'where', say: 'Where do I look for it?', land: { any: 0, gruff: 1, proud: 1 },
        good: ["{Cave.way}, there's a cave. Go a hundred strides in. Nothing before that but wet boots.", "Good. Straight to it. The cave's {cave.way}. A hundred strides in, low on the wall."],
        flat: ["There's a cave {cave.way}. Go a good hundred strides in before you start looking.", "Any cave, if you go deep enough. The nearest is {cave.way}. The good stuff is never by the door."], then: ['pickaxe', 'seven'] },
      { id: 'haggle', say: 'Seven coins a lump.', land: { any: 0, gruff: 1, jolly: 1, proud: -1 }, grudge: 'tried to squeeze me for two coins a lump', gossip: 'rude/money',
        good: ["Hah. No. Five. But I like that you tried.", "Five. Good try. Most don't try."], flat: ["Five. It's always been five. It'll be five when we're both dead.", "Five. My father paid five. He'd get up and shout if I paid seven."],
        bad: ["I named a fair price, and you spat on it. Go and sell to someone who can't count.", "Seven! For a lump of mud with ambitions? Five, or keep it for a doorstop."], sorry: "It was a fair price, and I knew it.", then: ['pickaxe'] },
      { id: 'strong', say: "You must be strong, to work iron.", land: { any: 0, gruff: -1, boastful: 1, jolly: 1 }, grudge: 'came at me with soft soap when I asked a plain question', gossip: 'rude',
        bad: ["I asked about iron. I got a pat on the head.", "Did I ask? No. I asked about iron."], good: ["I bent a horseshoe by looking at it once. Never mind what it was for.", "I am! And modest! Ask anyone, but ask them loudly."],
        flat: ["It's mostly the hammer. Now, about the iron.", "You hit it till it gives in. That's all it is. So. Iron."], sorry: "Right. Bog iron. I'll bring you some.", then: ['pickaxe'] },
      { id: 'later', say: "If I find any, I'll bring it.", land: { any: 0 }, flat: ["Do that. I'm at the smithy, days.", "Good. Bring it to the smithy, not my house."], then: ['pickaxe'] },
    ],
    follow: {
      pickaxe: { ask: 'What do I dig it out with?', say: { any: ["A pickaxe. I sell them. Fifty coins. Hit the one spot three times, hard, and it comes loose.", "Pickaxe. Fifty coins, at my smithy. Three hard blows on one vein. Not twenty soft ones."] }, then: ['use'] },
      seven: { ask: 'What will you make from it?', land: { any: 0, proud: 1 }, say: { any: ["Swords, shields. Three lumps go into each. That's why I need more than I can carry.", "A sword takes three lumps. A shield takes three. People want both. So do the sums."] } },
      use: { ask: 'Is it dangerous in there?', say: { any: ["Dark. Big spiders. They back off if you carry a light. Don't get lost.", "Only if you're stupid. Take a light. Mark the wall with chalk. The spiders won't start anything."] } },
    },
  },

  lovepotion: {
    title: 'Not a love potion shop',
    who: ['potion'], where: ['street', 'work', 'inn'],
    real: { file: 'src/v2/talk/trade.js', what: 'the alchemist sells flare charges for forty coins and a firestone, and buys gems and firestone' },
    say: {
      any: ["Before you ask: I do not make love potions. I make flare charges.", "You have the look of someone about to ask for a love potion. I make flare charges. Only flare charges."],
      proud: ["Before you ask, no, I do not make love potions. I make flare charges. They're far more reliable.", "Everyone who comes in wants a love potion. I make flare charges. Do try to surprise me."],
      jolly: ["No love potions! Everyone asks! I've flare charges, though. You can light up someone's face with those. From a distance!"],
      gruff: ["No love potions. Flare charges. That's it."],
      shy: ["Um. If it's a love potion you're after, I don't... I only make flare charges. People get so disappointed."],
      kind: ["I'm sorry, dear, I don't make love potions. Only flare charges. If it helps, you've a nice face."],
      boastful: ["No love potions. I made one once, and three towns proposed to me. Now I only make flare charges."],
    },
    replies: [
      { id: 'how', say: 'What goes into a flare charge?', land: { any: 0, proud: 1, boastful: 1, shy: 1, kind: 1 },
        good: ["Firestone. It wants to burn, and I persuade it to wait. That is the whole art, and it takes years.", "Nobody ever asks that. Firestone, ground very fine, by someone very calm."], flat: ["Firestone. The rest is patience and singed eyebrows.", "Firestone, a pinch of this, and a very long spoon."], then: ['firestone', 'hangs'] },
      { id: 'joke', say: "That's a shame. I had someone in mind.", land: { any: 0, proud: -1, jolly: 1, kind: 1, boastful: 0 }, grudge: 'asked me for a love potion', gossip: 'wouldnt',
        bad: ["I say one thing. One. And there it is.", "I grind firestone for a living, and I'm asked to help you flirt."], good: ["Ha! Who? No, don't tell me. Tell me. Is it {smith}?", "Oh, bless you. Then talk to them, dear. It's cheaper, and nothing explodes."],
        flat: ["They always do. Buy a flare. If it goes badly, you can signal for help.", "Try talking to them. It's cheaper, and it hardly ever explodes."], sorry: "Sorry. Would you tell me how it's done?", then: ['hangs'] },
      { id: 'buy', say: 'What does a flare charge cost?', land: { any: 0 }, flat: ["Forty coins and a firestone, for a jar. In my shop, not in the street.", "A jar is forty coins and one firestone. Come to the shop, by day."], then: ['firestone'] },
      { id: 'fireworks', say: 'So you make fireworks.', land: { any: 0, proud: -1 }, grudge: 'called my life\'s work fireworks', gossip: 'laughed/work',
        bad: ["Fireworks. Fireworks go off and are gone. Mine hang in the sky and burn day and night. Fireworks!", "A firework is a noise with a stick on it. I make daylight. In a bottle. Fireworks, they say!"], flat: ["A firework goes out. Mine hang there and burn, day and night. But yes. Fireworks, if you like.", "Much the same, maybe. A firework shows off and leaves. Mine stays, and lets you see where you're going."],
        sorry: "I didn't know. They're not fireworks.", then: ['hangs'] },
    ],
    follow: {
      firestone: { ask: 'Where does firestone come from?', say: { any: ["Out of cave walls. {miner} could tell you more. I buy it, if you find some to spare.", "Caves. Other people fetch it. I've a nice clean shop, and I mean to stay in it.", "Deep down, in the rock. It's warm in your hand. That's how you know, and that's when you run."] } },
      hangs: { ask: 'How long does a flare burn?', say: { any: ["Day and night. It hangs where it lands. Leave one at every fork in a cave, and you'll never be lost again.", "For ever, more or less. People fire one over the place they mean to come back to. The clever ones do."] } },
    },
  },

  boast: {
    title: "The skald's dragon",
    who: ['skald'], where: null,
    real: { file: 'src/v2/render/dragons.js', what: 'dragons, which roost on the high peaks; the boast itself is plainly absurd and tells no facts' },
    say: {
      any: ["I wrestled a dragon once. Twice, in fact. The second time, it asked for me by name.", "You'll want to stand back. I once stared at a dragon until it apologized, and I've not fully got my eyes back under control."],
      gruff: ["I fought a dragon once. It lost. That's the story."],
      shy: ["I, um. I once told a dragon a poem. It cried. I don't usually tell people that."],
      jolly: ["I arm-wrestled a dragon once! It won. Then it felt bad about it and gave me a lift home!"],
      proud: ["I once corrected a dragon's grammar. It thanked me. They're very sensitive about it."],
    },
    replies: [
      { id: 'then', say: 'What did you do?', land: { any: 1, gruff: 0 },
        good: ["What could I do? I bowed. It bowed. We knocked over a mountain between us. There used to be two over there.", "I said I was busy. It waited. That's respect, that is. It waited all winter."],
        flat: ["Hit it. What else would I do?", "Stood my ground. Mostly because my foot was stuck."], then: ['proof', 'real'] },
      { id: 'wonder', say: 'Were you not afraid?', land: { any: 1 },
        good: ["Afraid? I was terrified. For the dragon.", "Only at the start, the middle and the end. The rest of it I was magnificent."], then: ['proof', 'real'] },
      { id: 'doubt', say: 'That never happened.', land: { any: -1, jolly: 0, gruff: 0 }, grudge: 'called me a liar over my own dragon', gossip: 'accused',
        bad: ["Never happened? I have a scar! I won't show you where. You'd only doubt that as well.", "You weren't there. I was there. The dragon was there. That's two against one."],
        flat: ["No. But it nearly did, and it's a better story than the weather.", "Maybe not. But you listened to the end, didn't you?"], sorry: "I should have asked. How did it end?" },
      { id: 'outdo', say: 'I wrestled two dragons at once.', land: { any: 0, boastful: -1, jolly: 1, proud: -1 }, grudge: 'stole my dragon story and put a second dragon in it',
        bad: ["Two. You come here, to my own patch of ground, and say two.", "I see. So that's how it is. Everyone's a skald now."], good: ["Two! Did they take turns? No, no, tell me by the fire tonight, I want to sit down for it.", "Ha! Were they related?"],
        flat: ["Two. Hm. Were they small?", "Two at once. Did they know about each other?"], sorry: "I only wished I had a story that good." },
      { id: 'busy', say: "That's quite a story.", land: { any: 0 }, flat: ["It is, isn't it? And that's the short one.", "Quite a story! Hm. I've had warmer reviews."], then: ['real'] },
    ],
    follow: {
      proof: { ask: 'Do you have anything to show for it?', land: { any: 0, boastful: 0 }, say: { any: ["Only my good looks. The dragon got everything else.", "I had a tooth of its as long as my arm. I gave it back. It looked silly without it."] } },
      real: { ask: "But what do you know about dragons?", say: { any: ["Truly? They roost on the high peaks, two to a nest, with an egg and coins and gems. And I'd not go near one for a song.", "Straight, then. If one comes down near town, run where everyone else is running. That's all of my wisdom that's any use."] } },
    },
  },

  saga: {
    title: 'A saga about you',
    who: ['skald'], where: null,
    real: { file: 'src/v2/dialogue/talk.js', what: 'the skald repeats what you told him the next day, and some of the town have heard it' },
    say: {
      any: ["I need one true thing about you. I'm making a verse, and at the moment you're only 'a stranger with muddy boots'.", "Quick, tell me something you've done. I've a verse with a hole in it exactly your size."],
      gruff: ["I make verses. I need a fact about you. One. Go."],
      shy: ["I write little verses about people. Would you mind... could I have one true thing about you?"],
    },
    replies: [
      { id: 'lost', say: 'I got lost in a cave, and I cried.', land: { any: 1, proud: 1 }, verse: 'who wept in the dark and came out by the wall',
        good: ["Oh, that's good. That's very good. Nobody ever gives me the crying.", "And came out again! That's the verse. 'Who wept in the dark, and walked on.' You'll be famous for it."], then: ['hear'] },
      { id: 'nothing', say: "I've done nothing worth singing about.", land: { any: 0, kind: 1, shy: 1 }, verse: 'who has done nothing yet, and says so',
        good: ["'Yet.' I can do a great deal with a 'yet'.", "An honest one! Do you know how rare that is? I'll have to invent a rhyme for it."], flat: ["Nothing? Well, hurry up. I can hold the last line open until spring.", "Then I'll write 'she stood in the square, and it was Tuesday'. Give me something better."], then: ['hear'] },
      { id: 'spoon', say: 'I killed a yeti with a spoon.', land: { any: 0, jolly: 1, boastful: -1 }, grudge: 'fed me a tall tale when I asked for a true one', gossip: 'lied', verse: 'who says it was a spoon',
        good: ["A spoon! What sort? No, don't tell me, I'll say it was a ladle.", "Ha! I'll put it in exactly like that, and let them argue."], flat: ["I said a true thing. I'll put 'who says it was a spoon'.", "Was it a big spoon? No. Don't tell me. I'll make it a ladle."],
        bad: ["I asked for one true thing. The lies are my job. Do you see me coming round to do yours?", "A spoon. I've starved for my art, and you bring me cutlery."], sorry: "I was afraid you'd laugh at the truth." },
      { id: 'boots', say: 'What does it rhyme with, muddy boots?', land: { any: 1, gruff: 0, proud: 0 },
        good: ["'Stolen fruits', 'pointless pursuits', and 'nobody salutes'. You can choose.", "'Disputes'! You see? You're already in trouble by the second line."], flat: ["Plenty. That's the easy part.", "Roots. Flutes. Old recruits. I've had a slow winter."], then: ['hear'] },
    ],
    follow: {
      hear: { ask: 'When can I hear it?', say: { any: ["When it's finished, or when I'm drunk. Try the fire of an evening, and ask loudly.", "Come and find me tomorrow. It'll be better by then, or gone."] } },
    },
  },

  tree: {
    title: 'No Yule tree',
    who: ['inn', 'farmer', 'wood', 'miner', 'hunter', 'fisher', 'shepherd', 'healer', 'maiden', 'thane', 'guard'], where: ['street', 'work', 'inn'], local: true,
    when: (s) => s.world.tree === 'none',
    real: { file: 'src/v2/talk/yule.js', what: 'the whole tree quest: a small pine, a sleigh from a yeti, three people to raise it' },
    say: {
      any: ["It's Yule, and look at that square. Bare as a plate. We need a tree, and I can't lift one.", "Do you see that empty spot in the square? There ought to be a Yule tree in it."],
      jolly: ["See that empty spot in the square? That's our Yule tree. It's very small this year. It's so small it isn't there!", "It's Yule, and we've no tree! I stood in the square myself for a bit with my arms out. It didn't take."],
      gruff: ["Yule. No tree. Someone should fetch one. You've got legs."],
      proud: ["Every town with any self-respect has a Yule tree by now. We have a hole in the snow. Can you use an axe?"],
      shy: ["I keep looking at the square. There should be a tree there, for Yule. I thought maybe you... you look strong."],
      boastful: ["I'd fetch us a Yule tree myself, but last year I brought back the whole forest and we had to put it back. Could you do it?"],
    },
    replies: [
      { id: 'which', say: "I'll fetch one. How big?", land: { any: 1 }, praise: 'offered/tree',
        good: ["You will? A small pine! Small, mind. Somebody has to stand it up.", "Bless you! A small pine, no taller than a house door or two."], then: ['home', 'raise'] },
      { id: 'why', say: 'Why has nobody gone yet?', land: { any: 0, kind: 0, proud: 0, shy: -1 }, grudge: 'as good as called me lazy about the tree',
        flat: ["Because the hills are a long way off, and a tree is heavy. Then people remember they've soup on.", "We've all been waiting for somebody braver. And here you are, asking why."],
        bad: ["I... I would have. I'm not strong enough. I did say.", "I thought about it. I got as far as the door. Please don't look at me like that."], sorry: "I should have offered. Let me help.", then: ['home'] },
      { id: 'jump', say: 'Did anyone hang a bauble on you?', land: { any: 0, jolly: 1, kind: 1, proud: -1 }, grudge: "laughed at us for not having a tree", gossip: 'laughed/tree',
        good: ["Ha! One! It fell off when I sneezed. No, but really. Will you help us?", "Don't give them ideas! I'd be out there till spring. But will you think about the tree?"], flat: ["No. Very funny. We still need a tree.", "They tried. I moved. Now, about that tree."],
        bad: ["It matters to people here, and you make jokes about it.", "The little ones ask about it every morning. I haven't got a joke for them. Have you?"], sorry: "You're right. I'll look for a pine." },
      { id: 'fuss', say: "It's only a tree. You'll manage without.", land: { any: -1, gruff: 0 }, grudge: 'said Yule was only a tree', gossip: 'rude/tree',
        bad: ["Only a tree! It's the one week we all stand in the same place and nobody shouts.", "We've managed without a good deal this year. I'd have liked the tree."], flat: ["True. I'll be managing in a bad mood, though.", "We'll live. We'll live, and look at a bare square, and sigh."],
        sorry: "The one time you all meet. I'm sorry." },
    ],
    follow: {
      home: { ask: 'How do I get a tree home?', say: { any: ["Not on your back! You'd want a sleigh. I haven't got one. Nobody has, that's rather the trouble.", "I've thought about that. Dragging it is no good. It would have to ride on a sleigh."] }, then: ['sleigh', 'puller'] },
      sleigh: { ask: 'Where does anyone get a sleigh?', say: { any: ["From a yeti, if you can believe it. They build them, up in the snow. I've never met anyone who dared to ask for one.", "Ah. Well. It's the yetis who build them. I did say it was a trouble."] }, then: ['shiny', 'yeti'] },
      shiny: { ask: 'Why would a yeti build me one?', say: { any: ["They can't resist a gem. Nor can I, but I'd be no help to you.", "For something that sparkles, they say. A gem would do it."] } },
      yeti: { ask: 'Do yetis not kill people?', say: { any: ["Oh, very often! They can't stand a carved pumpkin with a light in it, though. Take one along.", "They do. So keep a lit pumpkin by you. It hates the face."] } },
      puller: { ask: 'What would pull a sleigh?', say: { any: ["There are stories about a deer with a red nose. I always hoped they were true.", "A deer, in all the old stories. One with a red nose. I've never got close enough to one to ask."] } },
      raise: { ask: 'Can I stand it up alone?', say: { any: ["No, it takes three. Start lifting, and people come. They like being asked.", "Three people at the least. Take hold of the top, and the rest of us will come and heave."] } },
    },
  },

  trimtree: {
    title: 'The bare Yule tree',
    who: ['inn', 'farmer', 'wood', 'miner', 'potion', 'herb', 'skald', 'hunter', 'fisher', 'shepherd', 'healer', 'maiden', 'thane', 'guard'], where: ['street', 'work', 'inn'], local: true,
    when: (s) => s.world.tree === 'bare',
    real: { file: 'src/v2/render/ornaments.js', what: 'hanging gems, beeswax candles and leafkin baubles on the tree' },
    say: {
      any: ["We have a tree! And there's nothing on it. It looks like it's waiting for its clothes.", "Have you seen the tree? It's lovely. It's also naked. Somebody ought to hang something on it."],
      gruff: ["Tree's up. Nothing on it. Looks daft."],
      proud: ["The tree is straight, I'll grant them that. But there's nothing on it, and I have to walk past it every day."],
      jolly: ["Have you seen our tree? Not a stitch on! I've had to look the other way!"],
      shy: ["The tree's up. I like it. It looks a bit cold, though, with nothing on. Is that silly?"],
      boastful: ["You see that tree? I'm the best-dressed thing in the square, and it isn't close. Somebody hang something on it."],
    },
    replies: [
      { id: 'what', say: 'What do people hang on it?', land: { any: 0, kind: 1, jolly: 1, shy: 1 },
        good: ["Candles! And baubles, if you ever see one. I saw one once, and I've never got over it.", "Anything that shines! Candles and baubles, best of all."],
        flat: ["Candles. Baubles. Anything that catches the light.", "Something shiny, something warm. No boots. We had to make a rule."], then: ['candles', 'baubles'] },
      { id: 'gem', say: 'I might have a gem I can spare.', land: { any: 1 }, praise: 'offered/tree',
        good: ["For the tree? You'd do that? {smith} would only sell it. Go on, hang it up high, where {smith.he} can't reach.", "A whole gem! Go and hang it before you come to your senses.", "Would you? It'd catch the light like a second moon. Go on, before I cry."], then: ['else'] },
      { id: 'cold', say: 'It does look a bit cold.', land: { any: 0, shy: 1, kind: 1, jolly: 1 }, good: ["It does, doesn't it? I nearly gave it my scarf.", "Poor thing. Straight off a hill, and everybody staring."], flat: ["It's a tree. But yes.", "It lives outdoors. It's a bit plain, though. I'll give you that."], then: ['else'] },
      { id: 'fine', say: 'Trees grow like that. Leave it alone.', land: { any: -1, gruff: 0, proud: 0 }, grudge: 'told me to leave the tree alone', gossip: 'rude/tree',
        bad: ["Trees grow on hills like that! In a square, at Yule, they get candles!", "Well. That's told me. I only wanted it to look nice."], flat: ["It'd save a lot of bother. But the others will sulk.", "I said the same. I was told I have no heart. So. Baubles."],
        sorry: "You're right. What should I bring?" },
    ],
    follow: {
      else: { ask: 'What else goes on a Yule tree?', say: { any: ["Candles, so you can find it in the dark. And baubles, if you ever see one.", "Baubles! And candles. Anything that shines, really."] }, then: ['candles', 'baubles'] },
      candles: { ask: 'How do I make a candle?', say: { any: ["You melt beeswax in a pot, over a fire. That's the easy half. The other half has bees in it.", "Beeswax, in a hot pot. Getting the wax is what puts people off."] }, then: ['wax'] },
      wax: { ask: 'How do I get wax from bees?', say: { any: ["Smoke! Hold a torch by the hive until they've all gone out. Then knock it down. Never the other way round.", "Wait until they're out. A smoking torch will see to that. Then give the hive a good knock."] } },
      baubles: { ask: 'How do I get a bauble?', say: { any: ["From the leafkin. Nobody else can make them, and people have tried. You should see what I made.", "Only the leafkin make them. They won't tell anybody how."] }, then: ['swap', 'door'] },
      swap: { ask: 'What would a leafkin want for one?', say: { any: ["A gem. One gem, one bauble. They're very fair, and they can't be talked down.", "They'll swap you one for a gem. They think they're robbing you."] } },
      door: { ask: 'How do I visit the leafkin?', say: { any: ["You'd have to be a lot smaller. Eat an ink cap. It wears off, they say.", "Their door comes up to my shin. People eat an ink cap, and then it's just the right size."] } },
    },
  },

  doors: {
    title: 'Bare doors at Yule',
    who: ['inn', 'farmer', 'wood', 'herb', 'potion', 'healer', 'maiden', 'shepherd', 'skald'], where: ['street', 'work', 'inn'], local: true,
    when: (s) => s.world.doors === 'bare',
    real: { file: 'src/v2/wreaths-door.js', what: 'three pine boughs cut with a knife twist into a wreath, which hangs on any town door' },
    say: {
      any: ["Look down the street. Yule, and not one door with a bit of green on it.", "There used to be something green on every door at Yule. I keep looking for it, and there's only door."],
      gruff: ["Yule. Not one green leaf on a door. Looks like any old week."],
      proud: ["It's Yule, and not one door in this town is dressed for it. I include my own, and it pains me."],
      jolly: ["I walked up to the wrong house today! With nothing hung on them, all the doors look the same! They gave me soup!"],
      shy: ["Does the street look sad to you? I think it's the doors. There's nothing on them, and it's Yule."],
      boastful: ["Mine's the best door in the street, and even mine looks bare this Yule. Think how the others feel."],
    },
    replies: [
      { id: 'what', say: 'What would you hang on a door?', land: { any: 0, kind: 1, jolly: 1, shy: 1 },
        good: ["A wreath! You can be cold and cross and late, and then there's a wreath on the door.", "A wreath. Just a green ring. I don't know why it works, but it works."],
        flat: ["A wreath. It's round, it's green, and it hangs there.", "Something green, in a ring. You'd call it a wreath. So would I."], then: ['made'] },
      { id: 'offer', say: 'I could make you something green.', land: { any: 1 }, praise: 'offered/wreath',
        good: ["Would you? One would do. One, on any door at all, and I'd stop minding the rest.", "You'd do that? Then I'll say no more about it. I'll only look at the doors now and then. Hopefully."], then: ['green'] },
      { id: 'plain', say: "There's nothing wrong with a plain door.", land: { any: 0, gruff: 1 },
        good: ["Hm. That's what I say. ...I'd still stop and look, if there was something on one.", "Plain's honest. You know where you are with plain. ...I suppose a bit of green wouldn't be a lie."], flat: ["No. It keeps the wind out. It just doesn't look as if it's pleased to see you.", "It's a good door. It's only that it looks like a wall that gave up."], then: ['green'] },
      { id: 'socks', say: 'Hang your old socks on it.', land: { any: -1, jolly: 1 }, grudge: 'told me to hang my old socks on the door', gossip: 'laughed/wreath',
        good: ["I did, one year! Somebody took them! I hope their feet are warm!", "Ha! Then nobody would ever knock again! I'm half in love with the idea!"], bad: ["My socks! On the front door! At Yule! And what would the neighbours hang?", "I tell you what I miss about Yule, and you talk about my socks."],
        sorry: "You miss it, and I made fun. I'm sorry.", then: ['green'] },
    ],
    follow: {
      green: { ask: 'What should be on the door, then?', say: { any: ["A wreath, of course. A green ring, about so big. You'd know one if you saw one, if there were one to see.", "A wreath! I can't make them. I've only ever stood in front of them and felt better."] }, then: ['made'] },
      made: { ask: 'What is a wreath made of?', say: { any: ["Pine. You don't need to climb for it. The low boughs do as well as the high ones.", "Pine boughs. That's why you can smell a wreath before you've even knocked."] }, then: ['cut', 'ring'] },
      cut: { ask: 'Can I just pull a bough off?', say: { any: ["You can pull. The tree will pull back. A small knife takes it off clean.", "Only if you like sticky hands. A knife is quicker, and the tree minds less."] }, then: ['blade'] },
      blade: { ask: 'Where do I get a small knife?', say: { any: ["{smith} sells them. Don't let {smith.him} talk you into a sword. It's a bough, not a dragon.", "Any smith sells them. Of all the blades they have, it's the cheapest.", "From a smith, at the smithy. Mind your thumb. Boughs fight back."] } },
      ring: { ask: 'How many boughs does it take?', say: { any: ["Three, if you bend them round each other. I tried it with two. It was a very sad circle.", "Three. One's a twig, and two are an argument."] } },
    },
  },

  riddle: {
    title: 'A riddle',
    who: ['inn', 'miner'], where: null,
    real: { file: 'src/v2/render/wildlife.js', what: 'about one deer in ten has a red nose that glows at night, and can pull a sleigh' },
    say: {
      any: ["Answer me this, and I'll like you. What has four legs and two horns, and never needs a lantern?", "Here's one. It walks in the dark and carries its own light, and it has never once burned its nose. What is it?", "Quick, before you think! Four legs, two horns, and it's its own lantern. What is it?"],
      jolly: ["Riddle! What has four legs, two antlers, and never once carried a lantern? You've one guess, and I'm watching your face.", "Nobody leaves without a riddle. Four legs, antlers, and it can read in bed at night without a candle. What is it?"],
      gruff: ["Riddle. Four legs, antlers, no lantern. What is it."],
      proud: ["Let us see if you're clever. Four legs, antlers, and it has never needed a lantern. Well?"],
    },
    replies: [
      { id: 'deer', say: 'A deer with a red nose.', land: { any: 1 }, good: ["Yes! You've seen one, haven't you? The nose glows. I thought I'd had one cup too many.", "Right! One in ten of them has it. You can see it coming down the hill at night like a little lost lamp."], then: ['find', 'sleighdeer'] },
      { id: 'table', say: 'A table with ambitions.', land: { any: 0, jolly: 1, kind: 1, boastful: 1, proud: -1, gruff: -1 }, grudge: 'gave my riddle a silly answer',
        good: ["Ha! That's better than the answer! I'm keeping that. It's a deer, by the way. With a red nose.", "Oh, that's very good. No. It's a red-nosed deer. But I'll never look at my own table the same way."],
        flat: ["No. It's a deer. The red-nosed kind. They glow.", "Close. Same number of legs. It's a deer with a red nose. It shines."], bad: ["I asked a proper riddle.", "It had an answer. A good one. You didn't even look for it."], sorry: "I didn't try. Does it carry a light?", then: ['find'] },
      { id: 'giveup', say: 'I give up. What is it?', land: { any: 0 }, flat: ["A red-nosed deer! The nose glows. Go out on the hills at night, and you'll see I'm not mad.", "It's a deer, with a red nose! It lights its own way. I've been waiting all day to tell somebody."], then: ['find', 'sleighdeer'] },
      { id: 'lecture', say: "Riddles are for children.", land: { any: -1, gruff: 0 }, grudge: 'said my riddles were for children',
        bad: ["For children! I've seen grown men weep over that one!", "Oh dear. Did it die in there, whatever used to laugh?"], flat: ["Fair. It's a deer with a red nose, if you care.", "So are snowballs, and I like those too. It was the red-nosed deer."], sorry: "All right. Ask me another one." },
    ],
    follow: {
      find: { ask: 'Where would I see one?', say: { any: ["Out on the hills at night. The nose gives it away. You'll see it before it sees you.", "Wherever the deer are, about one in ten. Go at night. In the daytime it only looks like it has a cold."] } },
      sleighdeer: { ask: 'What is it good for, a red nose?', say: { any: ["Pulling a sleigh, they say. It'll go where it's told, and you can see where you're going!", "It'll pull a sleigh, if it likes you. Try a carrot. I wouldn't pull a sleigh on an empty stomach either."] } },
    },
  },

  chanterelle: {
    title: 'That mushroom in your hand',
    who: ['herb', 'potion', 'healer'], where: null,
    when: (s) => s.carry.includes('chanterelle'),
    real: { file: 'src/v2/eating.js', what: 'a chanterelle turns every beast near you against you for five minutes' },
    say: {
      any: ["Is that a chanterelle? You're not going to eat it, are you?", "Stop. That gold thing you're carrying. Do you know what it is?", "Is that a chanterelle in your hand? Tell me it isn't supper."],
      shy: ["Um. Sorry. That mushroom. The gold one. You're not... you're not going to eat that, are you?", "Oh, no. Oh, please don't eat that one. Sorry. It's not my business. But please don't."],
      proud: ["That is a chanterelle. I'd like to know whether you know that."],
      gruff: ["Don't eat that."],
      kind: ["That gold mushroom, dear. Please tell me it isn't your lunch."],
    },
    replies: [
      { id: 'why', say: "I was thinking about it. Is it bad?", land: { any: 1 }, good: ["Every animal near you goes mad and comes for you. For five whole minutes. I counted. From up a tree.", "Beasts smell it on you and they attack. Striders are the worst. You'd have about as long as it takes to say 'oh'."], then: ['tree', 'others'] },
      { id: 'thanks', say: "I won't. Thank you for stopping me.", land: { any: 1 }, praise: 'kind/work', good: ["Oh. You're welcome. Most people say 'who asked you'.", "Good. That's good. I've seen what's left of the ones who don't listen. It's mostly boots."], then: ['tree', 'others'] },
      { id: 'edible', say: "It's a chanterelle. Everyone eats those.", land: { any: 0, proud: -1, shy: 0 }, grudge: 'told me what I know about mushrooms',
        flat: ["Not here, they don't. Not twice.", "I know that's what they say. It isn't true on this island. Please don't find out."], bad: ["Do they? Name one. Name one who is still walking about.", "Everyone! Everyone is in the ground, or up a tree with a bear under it."], sorry: "I don't know this island. Is it poison?", then: ['tree'] },
      { id: 'mind', say: "I'll eat what I like.", land: { any: -1, gruff: 0 }, grudge: 'told me to mind my own business when I was trying to help you', gossip: 'shouted/food',
        bad: ["I was only... all right. I hope you can climb.", "I was trying to help. I'll know better next time."], flat: ["Your funeral. Do it away from town.", "Then eat it a long way off. And point yourself at somebody I don't like."], sorry: "You were helping, and I snapped. Sorry." },
    ],
    follow: {
      tree: { ask: 'You were up a tree for five minutes?', land: { any: 0, shy: 0 }, say: { any: ["Longer. It wore off, but I'd lost my nerve. It was quite a nice tree.", "There was a strider under it. It wasn't in a talking mood."] } },
      others: { ask: 'Are there any good ones?', say: { any: ["Porcini. It makes your skin tough for a minute. Things hit you half as hard. They're brown and fat and nice.", "An ink cap makes you small. A parasol makes you big again. Porcini toughens you up. Those are the useful three."] } },
    },
  },

  hurt: {
    title: "You're hurt",
    who: ['herb', 'farmer', 'inn', 'wood', 'mage', 'hunter', 'fisher', 'shepherd', 'healer', 'maiden', 'thane', 'guard', 'cook', 'maid', 'steward', 'servant', 'sentry', 'yard', 'lore', 'lord', 'rover'], where: null,
    when: (s) => s.hurt,
    real: { file: 'src/v2/eating.js', what: 'any food you eat heals you a little' },
    say: {
      any: ["You're bleeding. Sit down before you fall down.", "What happened to you? You're all over blood."],
      shy: ["Oh. You're bleeding. Did you know? Sorry. Of course you know."],
      gruff: ["You're bleeding on my boots."],
      jolly: ["You've sprung a leak! What was it, a dragon or a doorway?"],
      proud: ["Someone has made a poor job of trying to kill you. What was it?"],
      boastful: ["Ha! I've had worse shaving. What did it?"],
    },
    replies: [
      { id: 'help', say: 'Is there anything that helps?', land: { any: 1 }, good: ["Food. Truly. A carrot, a fish, anything. Eat, and you'll feel it close up.", "Eat something! Nobody believes me, and then they do it, and they're better."], then: ['much'] },
      { id: 'honest', say: 'I ran, and it was faster than me.', land: { any: 1, gruff: 1 }, good: ["Well, you're here, and it isn't. I'd call that winning.", "Honest. Most of them say it had friends. Eat something, you'll mend."], then: ['much'] },
      { id: 'fine', say: "It's nothing.", land: { any: 0 }, flat: ["That's a lot of red for nothing. Eat something, at least.", "If you say so. A bite of anything will mend you, when you've finished being brave."], then: ['much'] },
      { id: 'fuss', say: "Stop fussing. I'm not a child.", land: { any: -1, gruff: 0, proud: -1 }, grudge: 'told me to stop fussing, while bleeding on the ground', gossip: 'rude',
        bad: ["I'll stop, then. Bleed how you like.", "A child would have said thank you."], flat: ["Good. I wasn't going to carry you.", "Right. Bleed quietly, then."], sorry: "You were kind, and I was proud. Sorry." },
    ],
    follow: { much: { ask: 'Does it matter what I eat?', say: { any: ["Not much. Carrot, fish. Only keep away from wild mushrooms. They bite back.", "Any food will do. Mushrooms, no, unless you're sure. Most of those take more than they give."] } } },
  },

  strider: {
    title: 'A wild strider on the road',
    who: ['trapper'], where: ['road'],
    when: (s) => s.world.strider,
    real: { file: 'src/v2/render/wild-striders.js', what: 'wild striders charge from the front, bolt from the side, and go meek for a fish' },
    say: {
      any: ["Hold up. There's a wild strider by the road ahead. Do you know what to do about those?", "Wait. There's a strider by the road up there, a wild one. Ever met one?", "Stop a moment. See the road ahead? A wild strider's got there first. What do you do?"],
      gruff: ["Stop. Wild strider, up ahead. You know striders?", "I'd not go that way yet. Wild strider by the road. Big one."],
      jolly: ["Ho there! There's a strider up the road in a filthy mood. I said good morning, and it took that personally."],
      boastful: ["Stop there! Wild strider ahead. I'd deal with it myself, but I've already dealt with four today. Do you know striders?"],
      shy: ["Sorry, um, wait. There's a wild strider up there. I've been standing here, hoping somebody would come."],
    },
    replies: [
      { id: 'fish', say: 'I hold out a fish and stand still.', land: { any: 1 }, good: ["That's it. It'll go soft as butter. You've done this before.", "Right. Fish, and no sudden moves. You'll do."], then: ['ride', 'coming'] },
      { id: 'charge', say: 'I walk straight up to it.', land: { any: 0, proud: -1 }, flat: ["Then I'll walk back a bit first. It'll charge you. Come at the front and it always does.", "You'd be flat. Never at the face. Hold out a fish, or go round, wide."],
        bad: ["Nobody told you anything, did they? At its face! It'll go through you like a door.", "Up to its face! And what shall we carve on the stone? 'Walked straight up to it'?"], grudge: "didn't listen about the strider", gossip: 'wouldnt/strider', sorry: "That was foolish. What should I do?", then: ['ride', 'coming'] },
      { id: 'dontknow', say: 'No. What should I do?', land: { any: 1, boastful: 1 }, good: ["Good. Someone who asks. Don't walk at its face, or it charges. Fish in your hand, stand still, and it comes to you.", "Honest answer. Hold out a fish. No fish? Go round, wide, and don't surprise it."], then: ['ride', 'coming'] },
      { id: 'scared', say: "A trapper, scared of a bird?", land: { any: -1, jolly: 1 }, grudge: 'called me a coward on the open road', gossip: 'laughed/strider',
        bad: ["I stopped to warn you. I could have watched.", "That bird is taller than a house, and I've got both my legs. Work out why."], good: ["Terrified! You should see its knees! They're up here!", "Of a bird that can kick a cart over? Yes! I'm scared, and I'm still here! That's how it works!"],
        sorry: "You stopped to warn me. I'm sorry." },
    ],
    follow: {
      ride: { ask: 'Can you ride one?', say: { any: ["Once it trusts you. Feed it, take the rein from the front, climb up. Then keep crabs and spiders out of your hands. It'll bolt.", "Feed it first. After that, it'll carry you anywhere. Show it a crab and it'll carry you there faster than you like."] } },
      coming: { ask: 'Where are you coming from?', say: { any: ["{next}, this week. I like the fire in {town} better. {inn} doesn't ask questions.", "Down from {next}. It's {next.way} from here, if you were wondering."] } },
    },
  },

  rubies: {
    title: 'A trapper who buys gems',
    who: ['trapper'], where: ['road', 'inn'],
    real: { file: 'src/v2/talk/trade.js', what: 'a trapper buys gems: sixty coins a ruby' },
    say: {
      any: ["You've been in caves. It's on your knees. Find any gems? I buy them.", "Cave dust. I'd know it anywhere. Got any gems under it? I'm buying.", "You look like someone who digs. If any of it sparkles, I pay coin for it."],
      gruff: ["Cave mud on your knees. Got any gems? I buy.", "You look like you dig. I pay sixty for a ruby."],
      jolly: ["Cave mud! Lovely! That's the smell of somebody with a ruby in their pocket. Am I right? I pay sixty."],
      proud: ["I buy gems, and I pay what they're worth. Sixty for a ruby. I tell you that so you needn't insult me by asking."],
    },
    replies: [
      { id: 'prices', say: 'What do you pay for the others?', land: { any: 0, gruff: 1, proud: 0 }, good: ["Jade, forty. Ruby, sixty. Sapphire, seventy-five. Diamond, a hundred. Same as anyone honest.", "Now you're talking. Forty for jade, sixty a ruby, seventy-five a sapphire, a hundred for a diamond."],
        flat: ["Jade's forty. Ruby's sixty, sapphire seventy-five, and a hundred for a diamond.", "Forty for jade, sixty for a ruby. Seventy-five for a sapphire. A diamond's a hundred, and I'll want to sit down."], then: ['deep', 'egg'] },
      { id: 'none', say: 'No gems. Only mud.', land: { any: 0, jolly: 1 }, flat: ["Shame. You didn't go deep enough, then.", "Mud's free. Go deeper next time."], good: ["Ha! I'll give you nothing for it, and that's a good price for mud!", "Mud! I've a whole road of it! Come back when it glitters!"], then: ['deep'] },
      { id: 'cheat', say: "How do I know you're not cheating me?", land: { any: -1, gruff: 0, jolly: 0 }, grudge: 'called me a cheat before I had named a price', gossip: 'accused/money',
        bad: ["Because I told you the price before you asked. Did you want me to wear a sign?", "I've traded on this road for years, and I'm called a cheat by a pair of muddy knees."],
        flat: ["Ask anyone in {town}. They'll all say sixty.", "You don't. But I walk this road every week, and people know where to find me."], sorry: "It was a fair price. I'm sorry.", then: ['deep'] },
      { id: 'later', say: "I'll remember you when I find one.", land: { any: 0 }, flat: ["Do. I'm about most days.", "Good. I'm not hard to find. Follow the smell."], then: ['deep', 'egg'] },
    ],
    follow: {
      deep: { ask: 'Where are the good ones?', say: { any: ["Deep. Jade near the front, diamonds far down. They sit in little hollows in the wall. Sweep a light over the rock.", "Far in. Everyone gives up at the jade. The good stones are where you start wishing you'd left."] } },
      egg: { ask: 'Do you buy dragon eggs?', land: { any: 0, proud: -1 }, say: { any: ["No. Nobody honest does. A thief would, for a hundred and fifty. Then you've a thief for a friend, and an angry dragon.", "I like my eyebrows. No. Only a thief buys those."] },
        bad: ["Do I look like a thief to you?", "An egg? With a dragon's mother attached to it? Ask somebody who sleeps with one eye open."], grudge: 'took me for a thief', gossip: 'accused', sorry: "No. You look honest. I'm sorry." },
    },
  },

  trespass: {
    title: "In the lord's rooms",
    who: ['sentry', 'steward'], where: ['castle'], when: (s) => s.world.trespass,
    real: { file: 'src/v2/castles/wards.js', what: "the lord's rooms, where the dungeon key is hidden, and the wards that shut people in" },
    say: {
      any: ["These are the lord's own rooms. Tell me why you're in them.", "You. These rooms are private. Explain yourself, and slowly."],
      gruff: ["Lord's rooms. You're not the lord. Talk."],
      jolly: ["Well, well! You're either lost, or you're the worst burglar I've ever seen. Which is it?"],
      shy: ["Oh. Um. You can't be in here. I'm supposed to shout now. Please don't make me shout."],
      boastful: ["Nobody gets past me. You got past me. So this never happened, and you're going to tell me why you're here."],
      kind: ["You shouldn't be in here, you know. I'd hate for it to be somebody meaner who found you."],
      proud: ["I know every face with leave to be in these rooms. Yours isn't one. Well?"],
    },
    replies: [
      { id: 'truth', say: "I'm looking for the dungeon key.", land: { any: 1, proud: 0 }, good: ["Huh. The truth. In here. Well, you and everyone else. He hid it, and then forgot where.", "Ha. At least you say so. If you find it, tell the lord. He's too proud to ask, and it's been days."],
        flat: ["So is he. I'd rather he found it. But I didn't see you.", "Aren't we all. If you find it, act surprised. So will I."], then: ['key', 'dungeon'] },
      { id: 'lost', say: "I opened a ward, and it led here.", land: { any: 0, gruff: 0, kind: 1 }, good: ["You opened one? Bless you. None of us could.", "You opened a ward? Then you can stand anywhere you like. I'll fetch you a chair."],
        flat: ["You opened a ward? Hm. Then you're more use than most of us. Don't touch anything.", "The wards. Right. Go on through, then. Hands where I can see them."], then: ['wards'] },
      { id: 'maid', say: "I'm the new chambermaid.", land: { any: 0, jolly: 1, proud: -1, gruff: -1 }, grudge: 'tried to tell me you were the chambermaid', gossip: 'lied',
        good: ["Ha! With those boots? Go on, get out, before I hand you a mop.", "Then you've missed a spot. It's the whole floor. Now, really. What are you after?"], flat: ["No, you're not. Out with it, or out with you.", "The chambermaid has a mop, and she's scared of me. Try again."],
        bad: ["Do I look stupid? Think before you answer that one.", "I know the chambermaids. They knock."], sorry: "That was stupid. I'm after the key.", then: ['key'] },
      { id: 'bully', say: 'Do you know who I am?', land: { any: -1, jolly: 0 }, grudge: 'asked me if I knew who you were', bad: ["Yes. You're the one who's leaving.", "No. And now I don't want to."], flat: ["No! Do you? Is that why you're wandering about?", "Not in the least! Should there have been trumpets?"], sorry: "I'm nobody. I'm sorry. I'll go." },
    ],
    follow: {
      key: { ask: 'Where would he have hidden it?', say: { any: ["{Key}, I'd say. He can't remember. He was very pleased with himself at the time.", "He told us it was a place nobody would think of. I'd think of {key}. But I didn't say so."] } },
      dungeon: { ask: "What's in the dungeon?", say: { any: ["A chest. And the dark. I don't go down there. I'm paid to stand up here.", "A locked chest, and stairs. Take a light. Don't ask me to hold it."] } },
      wards: { ask: 'How do the wards open?', say: { any: ["There are books floating about, with three signs in each. Draw those at the ward's gem. I had to have it explained to me twice.", "Three signs, from one of the floating books. Any book opens any ward, but only one. So don't waste them."] } },
    },
  },

  wards: {
    title: 'Shut in by the wards',
    who: ['steward', 'servant', 'maid', 'sentry', 'lore', 'yard', 'cook'], where: ['castle'], when: (s) => s.world.wards !== 'all',
    real: { file: 'src/v2/castles/wards.js', what: 'three-rune codes in floating books; each book opens any one ward, once' },
    say: {
      any: ["Every door in this castle has decided to be a wall. You've seen the wards? The glowing ones?", "You'll have seen the glowing doors. They used to be ordinary doors. We were very fond of them.", "It's the wards. Half the doors glow, and none of them open. I miss doors."],
      proud: ["You've noticed the wards. Good. Half of them here still think it's the draught. Have you opened any?", { when: (c) => someKept(c.world, c.who), say: "The wards on these doors are very fine work. I'd admire them more if I weren't on the wrong side of one." }],
      jolly: ["Mind the glowing doors! I walked into one. My nose is a different shape now. Have you opened any?"],
      gruff: ["Wards. On the doors. Have you opened one yet?"],
    },
    replies: [
      { id: 'how', say: 'How are they made?', land: { any: 0, proud: 1, boastful: 1 }, good: ["With three runes and a good deal of spite. And whoever made them wrote the answers down. I can't decide if that's vanity or mercy.", "At last, a proper question. Each is tied to a gem beside the door. Three runes, in order, and it lets go."],
        flat: ["Three runes, tied to a gem beside the door. That's all anyone needs to know.", "Somebody draws three runes, and a gem holds on to them. After that the door has opinions."], then: ['books', 'waste'] },
      { id: 'open', say: 'How do I open one?', land: { any: 0, gruff: 1 }, flat: ["Find one of the floating books. Read the three runes. Draw them at the gem beside the ward.", "There are books floating about, high up as a rule. Three runes in each. Draw those at the gem."], good: ["Find a floating book. Three runes. Draw them at the gem. Go.", "The runes are in a book. The book floats. Find it, and draw what it shows you by the gem."], then: ['waste', 'books'] },
      { id: 'cannot', say: "You live here. Can't you open them?", land: { any: 0, proud: -1, shy: -1, boastful: -1, jolly: 1 }, grudge: "asked why I couldn't open my own doors", gossip: 'laughed/door',
        bad: ["I live here. I didn't enchant the place. You can't frighten a door, either. I've tried.", "Thank you. I'd nearly gone an hour without thinking about that."], good: ["You'd think so! I shouted at one all morning. It's still shut, and I've no voice.", "I tried a bench! We need a new bench!"],
        flat: ["Not without the runes. Nobody can.", "I live here. That doesn't make the doors listen to me."], sorry: "I'm sorry. What should I look for?", then: ['books'] },
      { id: 'door', say: 'I thought it was the draught.', land: { any: 0, jolly: 1, proud: 0 }, good: ["Ha! You and the whole garrison!", "So did I! I put a rolled-up rug against it! It ate the rug!"], flat: ["Of course you did. It's a glowing draught. With a gem.", "Very droll. Now look for the books."], then: ['books'] },
    ],
    follow: {
      books: { ask: 'Where are the books?', say: { any: ["High places, dead ends. The tops of towers. Anywhere you'd have to be stubborn to reach.", "Look up, and look in the rooms that go nowhere. Whoever hid them likes a climb."] } },
      waste: { ask: 'Does each book fit one door?', say: { any: ["Any book opens any ward, but only once. There are a couple to spare. Don't spend one on a cupboard.", "No. Each is good for one ward, whichever you choose. So choose."] } },
    },
  },

  missing: {
    title: 'The child is missing',
    who: ['parent'], where: null, first: true, any: true,
    when: (s) => s.world.missing,
    real: { file: 'src/v2/talk/quests.js', what: "a child of this town, really gone, and really in the cave or castle he went to until you find him" },
    say: {
      any: [
        "Please, have you seen {child}? {child.He} went off toward {hide.place} this morning, and {child.he} isn't back.",
        "You came in from outside. Did you see a boy? {child}, he's called. He's mine. He's not come home.",
      ],
      gruff: ["My boy's gone. {child}. Went toward {hide.place}. You see him?"],
      boastful: ["I can track anything on this island, and I can't find my own boy. {child}. He went toward {hide.place}. Please."],
      jolly: ["I'm sorry, I've no jokes today. My {child} is gone. He went toward {hide.place}, and he hasn't come back."],
      proud: ["I don't ask for help. I'm asking. My {child} went toward {hide.place} this morning, and he hasn't come back."],
      shy: ["Please. I'm sorry. Please. {child}, my boy, he went to {hide.place}, and I don't... have you seen him?"],
    },
    replies: [
      { id: 'go', say: "I'll go and look for him now.", land: { any: 1 }, praise: 'offered/weeone', good: ["You'd do that? It's {hide.way}. Take a light. Call his name. He knows not to answer strangers, but he'll answer to that.", "Thank you. Oh, thank you. It's {hide.way}. He'll be frightened. He'll say he isn't."], then: ['light', 'like'] },
      { id: 'when', say: 'When did you last see him?', land: { any: 1 }, good: ["This morning. He said he was going to find a gem for Yule. I said 'be back by noon'. I didn't even look up.", "This morning. He was walking {hide.dir}, toward {hide.place}. I thought he was playing."], then: ['light', 'like'] },
      { id: 'no', say: "I haven't seen him. I'm sorry.", land: { any: 0 }, flat: ["No. No, of course. If you do. He's called {child}. Please.", "All right. Thank you. If you pass {hide.place}, call for him. {child}."], then: ['like'] },
      { id: 'boys', say: "He'll come home when he's hungry.", land: { any: -1 }, grudge: "told me my boy would come home when he was hungry", gossip: 'rude/weeone',
        bad: ["He has been gone since morning. He's hungry now. He's hungry in the dark.", "He's out there on his own. Don't tell me about boys."], sorry: "I made light of it. I'm sorry. I'll go." },
    ],
    follow: {
      light: { ask: 'What should I know about the place?', say: { any: [{ when: (c) => c.cast.hide === 'cave', say: "It forks. It's dark. Mark the wall with chalk so you can both get out again. The big spiders won't hurt him, but he doesn't know that." }, { when: (c) => c.cast.hide === 'cave', say: "Dark, and it goes on and on. Take a light, and chalk the walls as you go. Call for him. He'll answer, if he isn't sulking." }, { when: (c) => c.cast.hide === 'castle', say: "It's big, and it's easy to get turned round in. Take a light, and look in the corners. He hides when he's frightened." }, { when: (c) => c.cast.hide === 'castle', say: "Too many stairs, and too many corners. Take a light. Look low down. He's not very tall." }] } },
      like: { ask: 'How will I know him?', say: { any: ["He comes up to about here on me. He'll tell you he isn't lost. He's always telling people he isn't lost.", "Small, with his chin up. He walks as if he knows the way. He never knows the way.", "He'll have mud on both knees. Call his name first, or he'll think you're something with teeth."] } },
    },
  },

  dragon: {
    title: 'The dragon that came down',
    who: null, where: ['street', 'work', 'inn'], local: true, when: (s) => s.world.dragon,
    real: { file: 'src/v2/render/dragons.js', what: 'a dragon that really came down near town within the last day; folk run from it' },
    say: {
      any: ["Did you see it? The dragon? It came down just outside town, and I ran until I ran out of town.", "I haven't stopped shaking. A dragon, right there. Did you see it come down?"],
      gruff: ["Dragon came down. You see it?"],
      jolly: ["A dragon! Right outside! I've never run so fast! I beat {smith}, and {smith.he} had a head start!", "A dragon! Right outside! I've never run so fast! I overtook my own hat!"],
      boastful: ["You saw the dragon? I stood my ground. I stood it over there, behind the inn, very fast."],
      proud: ["I trust you saw the dragon. I left at a brisk walk. Others ran."],
      shy: ["Did you see it? I hid. I'm still a bit hidden, really. Is it gone?"],
      kind: ["Are you all right? Were you near it when it came down? I was so worried about everyone."],
    },
    replies: [
      { id: 'you', say: 'I saw it. Are you all right?', land: { any: 1, gruff: 0, proud: 0 }, good: ["I am now. Thank you for asking. Everybody else only wants to talk about how big it was.", "I think so. I've counted, and I have all my arms."], flat: ["Yes. Fine. Fire missed.", "Perfectly. I was never in any danger, once I was indoors."], then: ['back', 'fight'] },
      { id: 'ran', say: 'I ran too. I may have screamed.', land: { any: 1, gruff: 0, proud: 0 }, good: ["Ha! That was you? It was a fine scream. It got me moving.", "Oh, good. I thought it was only me."], flat: ["Everyone did. Don't be ashamed of it.", "You're here to say so. That's what running is for."], then: ['back', 'fight'] },
      { id: 'missed', say: 'I missed it. What happened?', land: { any: 0, boastful: 1, jolly: 1 }, flat: ["It came down, it looked at us, we ran. That was most of it.", "Out of the sky, and down. There's no more to it than that, but there was a lot of it."],
        good: ["Missed it! Sit down. No, stand, you'll need your arms. It came out of the sun, and it had a face like bad news.", "You missed the dragon! It was as long as the street! Or the street was as long as it! I was under a cart!"], then: ['back', 'fight'] },
      { id: 'coward', say: 'You ran? From one dragon?', land: { any: -1, jolly: 0, gruff: -1 }, grudge: 'laughed at me for running from a dragon', gossip: 'laughed/dragon',
        bad: ["From one dragon. How many do you wait for?", "It breathes fire. I'm made of meat. I did the sums."], flat: ["Like the wind! I'd do it again! I might do it now, only thinking about it!", "From one! Imagine how fast I'd be with two!"], sorry: "I'd have run too. I was frightened." },
    ],
    follow: {
      back: { ask: 'Will it come back?', say: { any: ["They nest up on the peaks, in twos. When they're hungry, they look down here. So, yes.", "Someday. If it does, run where everybody's running. Don't stop to be clever."] } },
      fight: { ask: 'Can anyone fight one?', say: { any: ["With a sword and a shield, and more stomach than I have. Any smith sells the first two.", "They say so. A hard swing, and a shield up in front of you. They say it leaves gems where it falls. I'd leave them there."] } },
    },
  },

  newcomer: {
    title: 'Sand in your boots',
    who: null, where: ['street', 'work', 'inn'], local: true,
    when: (s) => !s.mem.met,
    real: { file: 'src/v2/main.js', what: 'you start the game on a beach' },
    say: {
      any: ["You've sand in your boots. Nobody here has sand in their boots. Where did you come from?", "I don't know you. And I know everyone. Have you come far?"],
      gruff: ["You're not from here.", "Sand on your boots. You came up from the beach. Why?"],
      shy: ["Hello. Sorry. You're new. I promised myself I'd say hello to the next new person. So. Hello."],
      jolly: ["A new face! Let me look. Two eyes, one nose, all in order. Where did you wash up from?"],
      boastful: ["You're new, so you'll be wondering who's the most interesting person in {town}. Wonder no longer. And you are?"],
      proud: ["You have sand on your boots and no idea where you're going. Am I close?"],
      kind: ["You're new, aren't you? You've that look. Have you anywhere to sleep?"],
    },
    replies: [
      { id: 'beach', say: "I woke on the beach. That's all I know.", land: { any: 1, gruff: 0, proud: 0 },
        good: ["Nothing at all? Oh, you poor thing. Well, you're here now. That's {town}. You can start remembering from here.", "Nothing? What a gift! You could be anybody! Be somebody rich!"], flat: ["Hm. Could be worse. I remember everything.", "How careless. Well, this is {town}. Do try to hold on to that."], then: ['who', 'start'] },
      { id: 'you', say: "Far enough. Who should I know here?", land: { any: 0, boastful: 1, kind: 1, jolly: 1 },
        good: ["Me! After me, {smith} for iron, and {inn} for a bed. You can live a whole life on those three.", "You've met me, so you've done the hard part. {smith} sells you a sword. {inn} tells you why you need it.", "Me! After me, whoever's cooking. That's {inn}, most days.", "Everyone! But start with me, since I'm here, and I'm easily the nicest."],
        flat: ["{smith} sells iron. {inn} keeps the inn. The rest you'll trip over.", "{smith}, if you want a sword. {inn}, if you want a story. In that order.", "{inn} keeps the inn. Start there. The rest you'll trip over.", "Whoever sells what you need. After that, whoever makes you laugh."], then: ['start', 'who'], notFor: ['smith', 'inn'] },
      { id: 'quiet', say: "I'd rather not say.", land: { any: 0, jolly: 0, proud: 1, shy: 1, gruff: 1 }, good: ["Good. Keep it to yourself. I like that.", "That's all right. I never want to say, either."], flat: ["Ooh, a mystery! I'll make something up, then. It'll be worse.", "As you like. We'll only guess."], then: ['start'] },
      { id: 'dull', say: "It must be a small town, then.", land: { any: -1, gruff: 0, jolly: 0 }, grudge: 'looked down your nose at our town', gossip: 'rude',
        bad: ["It's big enough to have manners in it. Most days.", "It isn't big. It's ours. I'd have liked you to like it."], flat: ["It isn't. That's how I know you're not from it.", "Tiny! You've already met a tenth of it, and I'm the good tenth!"], sorry: "You came to welcome me. I'm sorry." },
      { id: 'talk', say: 'Do you ever stop talking?', land: { any: -1, gruff: 0 }, grudge: 'asked me if I ever stop talking', gossip: 'rude',
        bad: ["I'd only just started. I'd only said hello.", "I stop when I've nobody to talk to. Like now, it seems."], flat: ["I've said two things. That's my whole week.", "I was quiet all winter. This is what's left over."], sorry: "You said hello, and I bit you. Hello." },
      { id: 'tired', say: 'You look worn out, you poor thing.', land: { any: 0, kind: 1, shy: 1, gruff: -1, proud: -1 }, grudge: 'called me a poor thing', gossip: 'rude',
        good: ["Do I? It's been a long week. Nobody else noticed.", "I am, a bit. Thank you. Now you've made me want to sit down."], flat: ["Me? This is my good face!", "Worn out? I've not even begun!"],
        bad: ["Poor thing. Hm. Say that to my face. You did. Say it again, then.", "I came over to be civil. I didn't come over to be petted."], sorry: "I meant it well. I'm sorry." },
    ],
    follow: {
      start: { ask: "What should I do first?", land: { any: 0 }, say: { any: ["Get a light. It gets very dark, and the caves are darker. Then eat something. Then you can start being brave.", "Go and see the striders tied at the rail. Hold a fish out to one, and it'll carry you anywhere you like."] }, then: ['who'] },
      who: { ask: 'And who are you?', say: { any: ["I'm {self}. I'm the {self.trade}. If you forget, shout one or the other.", "{self}. The {self.trade}. There, now you know somebody."] } },
    },
  },

  egg: {
    title: 'Someone who buys dragon eggs',
    who: ['thief'], where: ['street', 'inn'],
    real: { file: 'src/v2/talk/trade.js', what: "a thief pays a hundred and fifty for a dragon's egg; the eggs lie in the roosts on the high peaks" },
    say: {
      any: ["You look like someone who climbs things. A dragon's egg is worth a hundred and fifty coins to me. I never said that.", "I might know a person who buys dragon eggs. A hundred and fifty coins. The person is me."],
      gruff: ["Dragon's egg. A hundred and fifty. If anyone asks, we talked about the weather."],
      jolly: ["Do you like eggs? Big ones? With an angry mother? I pay a hundred and fifty!"],
      proud: ["I deal in rare things. A dragon's egg, say. I pay a hundred and fifty coins, and I don't gossip."],
    },
    replies: [
      { id: 'where', say: 'Where would I find one?', land: { any: 1 }, good: ["The high peaks. They nest up there in twos. So wait until you've counted two of them leaving.", "Up. Then further up. It'll be lying in a nest with coins all round it, and a dragon all round that."], then: ['carry', 'asks'] },
      { id: 'no', say: "I'd rather keep my eyebrows.", land: { any: 0, jolly: 1 }, flat: ["Sensible. The offer stands.", "Most people say that. Then they think about the hundred and fifty."], good: ["You can draw new ones on! I do!", "Fair! I had two when I started, and look at me now!"], then: ['asks'] },
      { id: 'steal', say: "That's stealing.", land: { any: -1, gruff: 0, kind: 0 }, grudge: 'called me a thief over an egg', gossip: 'accused', bad: ["From a dragon. It has never once paid for its dinner, either.", "I buy what I'm offered. I don't ask it for its papers."], flat: ["It is. Dragons do it, too.", "It is, a bit. I try not to think of its mother."], sorry: "I'm not the one to judge. I'm sorry." },
    ],
    follow: {
      carry: { ask: 'How big is an egg?', say: { any: ["Big enough that you'll want both arms, and you'll wish you had them free.", "You won't get it in a pocket. Plan your running first."] } },
      asks: { ask: 'What do you do with an egg?', say: { any: ["I sell it to somebody who asks fewer questions.", "I keep it warm, and I keep moving. That's all I'll say."] } },
    },
  },

  business: {
    title: "What's your business here?",
    who: ['guard', 'maiden', 'thane'], where: ['street', 'work'], local: true,
    real: { file: 'src/v2/dialogue/talk.js', what: 'what the town thinks of you, which this person asks you about' },
    say: {
      any: ["A moment. I like to know who's in {town}. What brings you here?", "I keep an eye on who comes and goes. You've come. What for?"],
      gruff: ["You. What's your business in {town}?"],
      jolly: ["Halt! No, I'm only joking. I love saying it. What brings you to {town}?"],
      shy: ["Sorry. I'm supposed to ask people. What are you, um, here for?"],
      boastful: ["Nobody comes into {town} without my noticing. I noticed you a mile off. What's your business?"],
    },
    replies: [
      { id: 'trade', say: "I've come to buy and sell.", land: { any: 0, gruff: 1 }, good: ["Good. Clear. Go on, then.", "That's all anybody needs to say. I wish they'd all say it."], flat: ["Then you're welcome. The shops keep daylight hours.", "Trade's good for everyone. Mind the prices, they're the same for all."], then: ['trouble'] },
      { id: 'help', say: 'Does anyone here need help?', land: { any: 1, gruff: 0 }, good: ["Now there's a thing nobody's said to me in a while. Ask round. People here will tell you, if you let them finish.", "Always. Stand still in the square, and somebody will bring you a trouble. They'll have several."], flat: ["Everyone does. Ask them, not me.", "Always. They'll tell you if you stand still. Some will tell you anyway."], then: ['trouble'] },
      { id: 'mine', say: "That's my business, not yours.", land: { any: -1, shy: 0, jolly: 0 }, grudge: 'told me your business was none of mine', gossip: 'rude', bad: ["In this square, it's exactly mine.", "I ask politely, once. That was the once."], flat: ["Right. Yes. Sorry. I'll write 'would not say'.", "Oh, a secret! I'll tell everyone you have one!"], sorry: "You asked politely. I wasn't polite." },
      { id: 'toy', say: 'Do they let you play guard all day?', land: { any: -1, jolly: 1 }, grudge: 'said I was playing at guarding', gossip: 'laughed/work', good: ["All day! And they feed me! Don't tell them it's fun!", "They do! I've a hat for it! I'd have done it for the hat!"], bad: ["When the dragon comes, stand behind me, and ask me that again.", "Someone has to stand here, so that you can be funny there."], sorry: "You keep people safe. I'm sorry." },
    ],
    follow: {
      trouble: { ask: 'Do you get much trouble here?', say: { any: ["Dragons, some days. Everyone runs, and I count them after. That's the job.", "Not from people. The wild striders are worse. They've no respect for a gate."] } },
    },
  },

  striderfish: {
    title: 'A fish is as good as a ticket',
    who: ['fisher', 'hunter'], where: ['street', 'work', 'inn'],
    real: { file: 'src/v2/render/striders.js', what: 'a fish held out to a strider earns you a ride' },
    say: {
      any: ["You've walked here, haven't you? I can tell by your feet. You know a strider will carry you, for a fish?", "All that way on foot. One fish, that's all it costs to ride a strider."],
      gruff: ["You walked. Why? Striders take a fish."],
      jolly: ["Your boots are crying! Get a fish, give it to a strider, and let it do the walking!"],
      shy: ["Um. You walk a lot. I've seen you. You could ride, you know. They like fish."],
    },
    replies: [
      { id: 'how', say: 'How do I give it one?', land: { any: 1 }, good: ["Hold it out, and stand still. It leans down and takes it. Then climb on before it thinks of something else.", "Flat hand, and no sudden moves. The rest is the strider's idea."], then: ['wild', 'net'] },
      { id: 'walk', say: 'I like walking.', land: { any: 0, shy: 1 }, good: ["Me too. You hear more.", "So do I. Nobody falls off walking. Hardly anybody."], flat: ["You'll like it less by the next town.", "Somebody has to."], then: ['wild'] },
      { id: 'smelly', say: "I'm not carrying a fish about.", land: { any: -1, gruff: 0, jolly: 0 }, grudge: 'turned up your nose at a fish', gossip: 'wouldnt', bad: ["Then carry yourself. It's a long road.", "I tell you a good thing, and you pull a face at it."], flat: ["Suit yourself. They're your feet.", "Then you'll walk. A strider won't mind. It'll wave."], sorry: "It was good advice. I'm sorry." },
    ],
    follow: {
      wild: { ask: 'Does that work on a wild one?', say: { any: ["It does, if you never walk straight at it. Stand still, hold it out, and let it come to you.", "Yes. Only a wild one charges first, if you come at its face. So don't."] } },
      net: { ask: 'And how do I get a fish?', say: { any: ["With your hands. Wade in, go slowly, and be quick at the very end.", "They're in every lake. You can catch one by hand, once you stop splashing."] } },
    },
  },

  visitor: {
    title: 'A stranger in the castle',
    who: ['lord', 'steward', 'cook', 'maid', 'servant', 'sentry', 'lore', 'yard'], where: ['castle'], when: (s) => !s.mem.met,
    real: { file: 'src/v2/castles', what: 'a castle anyone can walk into' },
    say: {
      any: ["You're not from the castle. Did somebody let you in, or did you just walk?", "I don't know you, and I know everyone here. There aren't so many of us."],
      gruff: ["Who let you in?"],
      jolly: ["A visitor! We don't get many! It's the stairs, I think. What do you make of the place?"],
      shy: ["Oh. You're new. Nobody told me there'd be anybody new. Hello."],
      boastful: ["Welcome to the finest castle on the island. I hold most of it up myself. And you are?"],
      proud: ["Visitors are usually announced. You were not. Who are you?"],
      kind: ["You've come all the way up here on foot? You must be worn out. Who are you, dear?"],
    },
    replies: [
      { id: 'look', say: "I only wanted to see the castle.", land: { any: 1, gruff: 0, proud: 0 }, good: ["Then see it! Most people look at the gate and go home. The view from the highest tower is the best there is.", "Did you? That's nice. We forget to look at it, those of us who sweep it."], flat: ["Look, then. Don't touch.", "Then look. It repays looking."], then: ['tower', 'live'] },
      { id: 'help', say: 'I heard you had some trouble here.', land: { any: 0, kind: 1, shy: 1, gruff: 1 }, good: ["We have more trouble than chairs. It's good of you to ask.", "We do. Nobody ever comes about it. You came."], flat: ["You heard right. Ask anyone. We each have a favourite.", "Trouble! We've enough to export."], then: ['live'] },
      { id: 'open', say: 'The gate was open.', land: { any: 0, proud: -1, boastful: -1 }, grudge: 'walked in as if my castle were a barn', gossip: 'barged', flat: ["So it was. It usually is. It's a very heavy gate.", "Fair enough. That's what they're for."], bad: ["So is your mouth. I don't walk into that.", "An open gate is a courtesy. It isn't an invitation."], sorry: "I ought to have knocked. I'm sorry." },
      { id: 'dump', say: 'I expected something grander.', land: { any: -1 }, grudge: 'said you expected something grander', gossip: 'rude/house', bad: ["So did I, when I came. Then I stayed, and I swept it.", "And I expected somebody politer. There we are, then."], sorry: "I'm sorry. It must be hard to keep up." },
    ],
    follow: {
      tower: { ask: 'How do I get up the tower?', say: { any: ["Stairs, and then more stairs, and then you'll think you're there, and there are stairs.", "Keep going up until there's no more up. Nobody can miss it."] } },
      live: { ask: 'What is it like, living here?', say: { any: ["Cold feet, good soup. You get used to the one because of the other.", "Quiet. Then something bangs, and we all pretend we didn't hear it."] } },
    },
  },

  noises: {
    title: 'Something under the floor',
    who: ['maid', 'servant', 'cook'], where: ['castle'], when: (s) => !s.world.unlocked,
    real: { file: 'src/v2/render/castle-folk.js', what: "the locked dungeon under the castle, what walks in it, and the room its key lies in" },
    say: {
      any: ["Do you hear that? Under the floor. There's something behind the dungeon door, and it scratches.", "I shouldn't say. But there's a noise at night, behind the dungeon door. I'm not the only one who hears it."],
      gruff: ["Something's in the dungeon. It scratches. I don't like it."],
      jolly: ["We've a lodger in the dungeon! It scratches at the door, and it's never once paid rent!"],
      proud: ["I am not a person who hears things. I hear something behind the dungeon door."],
    },
    replies: [
      { id: 'what', say: 'What do you think it is?', land: { any: 1 }, good: ["I try not to. It drags something. I think about that part when I'm trying to sleep.", "Somebody who should be lying down, and isn't. That's all I'll say, with the candles this low."], then: ['door', 'key'] },
      { id: 'go', say: "I'll go down and have a look.", land: { any: 0, kind: 1, shy: 1 }, flat: ["You will? You'll want the key. And a sword. And a rest first.", "Better you than me. It's locked, mind."], good: ["Would you? Oh, take a light. And come back up, please. Promise you'll come back up.", "You're braver than all of us. Take a light, and shout if... no. Don't shout. It might shout back."], then: ['key', 'door'] },
      { id: 'wind', say: 'I expect it was the wind.', land: { any: 0, shy: -1, kind: -1, boastful: -1, proud: -1 }, grudge: 'told me it was only the wind', gossip: 'laughed/ghost', flat: ["The wind has fingernails, then.", "Maybe. I never heard the wind stop when I stopped."], bad: ["I know what wind sounds like. I've lived in a draught all my life.", "That's what they all say. They say it by day."], sorry: "I believe you. What was it like?" },
    ],
    follow: {
      door: { ask: 'Has nobody opened the door?', say: { any: ["Nobody can. It's locked, and nobody can find the key. I can't say I'm sorry.", "There's a chest down there, they say. It can stay down there."] } },
      key: { ask: 'Who has the dungeon key?', say: { any: ["The lord hid it. He says he can't think where. I say, look in {key}.", "He put it away himself. In {key}, if you ask me, and nobody asks me."] } },
    },
  },

  lordkey: {
    title: 'The lost dungeon key',
    who: ['lord', 'steward'], where: ['castle'], when: (s) => !s.world.unlocked,
    real: { file: 'src/v2/castles/furnish.js', what: 'the dungeon key, lying in the great hall, the treasury or the bedchamber, and the chest it leads to' },
    say: {
      any: ["You wouldn't have seen a key, would you? A big one. To the dungeon. It was put somewhere safe.", "We've lost a key. Nobody is to blame. It was hidden so well that it's still hidden."],
      gruff: ["Dungeon key. Lost. Seen it?"],
      jolly: ["Help me look for a key! It was hidden from thieves, and it turns out we're the thieves!"],
      proud: ["The dungeon key has been mislaid. I say mislaid. It was put in a place so secure that nobody can find it."],
    },
    replies: [
      { id: 'look', say: "I'll look for it.", land: { any: 1 }, praise: 'offered/key', good: ["Good. Try {key}. If you find it, there's a chest at the bottom of those stairs, and I shan't ask what's in it.", "Would you? It'll be in {key}, I'd put money on it. Look on top of things. Everyone looks under."], then: ['below', 'wards'] },
      { id: 'where', say: 'Where did you have it last?', land: { any: 0, gruff: 1, proud: -1 }, grudge: 'asked me where I had it last', gossip: 'rude/key', flat: ["If I knew that... no, it's a fair question. {Key}. I'm nearly sure.", "Oh, everyone asks that! Here! There! {Key}, perhaps!"], good: ["{Key}. That's the last place. Good. Go and look.", "{Key}. I keep saying it, and nobody ever goes. If you did, I'd be in your debt."], bad: ["If I knew where I had it last, it would not be lost, would it?", "You think I haven't asked myself that? I've asked myself all morning. I was no help."], sorry: "A foolish question. Let me look for it.", then: ['below'] },
      { id: 'careless', say: 'How do you lose a dungeon key?', land: { any: -1, jolly: 1 }, grudge: 'laughed at me for losing a key', gossip: 'laughed/key', good: ["It takes years of practice! And a very good hiding place!", "You put it somewhere safe! So safe that even you can't get at it!"], bad: ["One puts it somewhere safe. One is then interrupted, by people like you.", "Easily. How do you lose your manners?"], sorry: "It could happen to anyone. I'm sorry." },
    ],
    follow: {
      below: { ask: "What's down in the dungeon?", say: { any: ["A chest. And whatever makes that noise. I'd take a light, and I'd take somebody.", "Something that walks. It used to be somebody. Take a sword."] } },
      wards: { ask: 'Are any of the doors warded?', when: (c) => c.world.wards !== 'all', say: { any: [{ when: (c) => someKept(c.world), say: "Some of them are, and some of my people are behind them. If a door glows, it won't let you by." }, "The glowing ones, yes. Find a floating book, and it'll open one of them for you.", "If it glows, it's warded. The books that float about have the runes to undo it."] } },
    },
  },

  freed: {
    title: 'The wards are opening',
    who: ['lord', 'steward', 'cook', 'maid', 'servant', 'sentry', 'lore', 'yard'], where: ['castle'], when: (s) => s.world.wards !== 'shut' && someReunited(s.world),
    real: { file: 'src/v2/castles/household.js', what: 'wards really opened in this castle, and people they kept apart now walking to each other' },
    say: {
      any: ["Somebody's been opening the wards. I heard a door go, and then I heard people. Was that you?", "There are people on the stairs again. Somebody opened a ward. Do you know who?"],
      gruff: ["Someone opened a ward. You?"],
      jolly: ["A door opened that hasn't opened in ages, and people came tumbling out of it! Was that your doing?"],
      proud: ["One of the wards has been undone, and done properly. I'd like to know whom to thank."],
      kind: ["They're coming out, dear. The ones who were shut in. Did you have a hand in that?"],
    },
    replies: [
      { id: 'yes', say: "I drew the runes from a book.", land: { any: 1 }, praise: 'opened', good: ["You did? Come here. No, I'm not going to hug you. Yes, I am.", "Then there's soup for you in this castle for as long as there's soup."], then: ['others', 'who'] },
      { id: 'no', say: "It wasn't me.", land: { any: 0 }, flat: ["No? Well, if you meet them, say thank you from all of us.", "Then somebody's too modest to say so. That's a new one, here."], then: ['others', 'who'] },
      { id: 'pay', say: "What's it worth to you?", land: { any: -1, gruff: 0, jolly: 0 }, grudge: 'asked what my friends were worth to me', gossip: 'rude/money', bad: ["Worth? They're people. I ate breakfast with them.", "I was about to thank you. I've stopped."], flat: ["Soup. It's worth soup.", "All the soup you can carry! In your hands! We've lent out the bowls!"], sorry: "That was cheap. I'm glad they're out." },
    ],
    follow: {
      others: { ask: 'Are any doors still shut?', say: { any: [{ when: (c) => c.world.wards === 'all', say: "Not one. I went round and tried them all. Then I went round again, because it was nice." }, { when: (c) => c.world.wards === 'all', say: "None. I've walked through every door in the place today. Some of them twice, only because I could." }, { when: (c) => c.world.wards !== 'all' && someKept(c.world), say: "Yes. A few still glow. There are people behind them, so please don't stop now." }, { when: (c) => c.world.wards !== 'all' && someKept(c.world), say: "Some. You can hear people knocking, if you put your ear to them. Please go on." }, { when: (c) => c.world.wards !== 'all' && !someKept(c.world), say: "Yes. A few still glow. Nobody's behind them, but I'd like them open." }, { when: (c) => c.world.wards !== 'all' && !someKept(c.world), say: "One or two. There's nobody shut in, only rooms. I miss some of those rooms." }] } },
      who: { ask: 'Who was shut inside?', say: { any: ["Friends of ours. We talked to them through the doors. It isn't the same.", "People who only went to fetch something. That's all it was. They went to fetch something."] } },
    },
  },

  view: {
    title: 'Up for the view',
    who: ['rover', 'lore', 'yard'], where: ['castle'],
    real: { file: 'src/v2/castles/layout.js', what: "the lookout at the top of every castle, with the best view of the country round it" },
    say: {
      any: ["Have you been up to the top yet? You can see {next} from there, on a clear day.", "There's a lookout, right at the top. I always tell people. Nobody ever goes. They look at the stairs, and they remember something."],
      gruff: ["Go up to the top. Look out. It's worth it."],
      jolly: ["I went up to the lookout! I could see everything! I could see my own house, and I'd left the door open!"],
      shy: ["Have you seen the view? From the very top? I go when nobody's there. You could go. I wouldn't mind."],
    },
    replies: [
      { id: 'go', say: "I'll go up and see it.", land: { any: 1 }, good: ["Good! Go slowly, and don't look down until you've got hold of something.", "You'll like it. Everything's so small up there. Even your troubles."], then: ['chest', 'way'] },
      { id: 'heights', say: "I don't care for heights.", land: { any: 0, kind: 1, shy: 1 }, good: ["Oh, nor do I. I sit down for the last bit. There's no shame in sitting.", "Then don't. I'll describe it to you. It's big, and it's blue, and it's cold."], flat: ["Then hold on to the wall.", "Shut your eyes for the stairs, and open them at the top."], then: ['chest'] },
      { id: 'seenone', say: "Seen one view, seen them all.", land: { any: -1, gruff: 0 }, grudge: 'said one view was much like another', gossip: 'rude', bad: ["Then you've never seen one. You've only been pointed at them.", "I offer you the best thing we have, and you yawn at it."], flat: ["More room for me, then.", "That's what I said, my first day. Then I looked again."], sorry: "I'll go up and look. I'm sorry." },
    ],
    follow: {
      chest: { ask: 'Is there anything up there?', say: { any: ["A guard, a chest and a great deal of wind. The guard's friendly, if you say hello first.", "The top of the world. And a chest. People always ask about the chest."] } },
      way: { ask: 'Which way is it?', say: { any: ["Up. When in doubt, up. If a stair goes down, it's the wrong stair.", "Find a stair, and follow it until it gives in."] } },
    },
  },

  // The man at the castle well, who has noticed that he is always there. A running joke with the player: keep him in on it.
  well: {
    title: 'Always at the well',
    who: ['yard'], where: ['castle'], own: true, when: (s) => !someReunited(s.world, s.who),
    real: { file: 'src/v2/render/castle-folk.js', what: "the man whose post is the castle well, stooping for something that isn't there" },
    say: {
      any: ["Yes, it's me. At the well. I don't know why. I always seem to find myself at this well.", "Go on, say it. Every time you see me, I'm at the well. I've noticed it too."],
      jolly: ["You again! And me again! And the well again! One of us ought to try something new, and it won't be the well!", "Guess where I was yesterday! The well! Guess where I'll be tomorrow! I'll give you a hint, it's round and it's wet!"],
      kind: ["Hello, dear. Yes, still at the well. I couldn't tell you why. I set off for somewhere else, and it turns out to be the well.", "There you are, dear. And here I am. I always am. It's a bit odd, isn't it? I've decided not to think about it."],
      shy: ["Oh. You've noticed. That I'm always at the well. I was hoping it was only me who'd noticed.", "Um. Can I ask you something? Am I ever anywhere else, when you come? Only I can't remember being anywhere else."],
    },
    replies: [
      { id: 'why', say: 'Why are you always at the well?', land: { any: 1 }, good: ["I don't know! It's just the best place to be, you know? I've never looked into it. I've looked into the well.", "I've wondered. It's as if somebody put me down beside it one day and went off to see to something else.", "Some people have a calling. I have a well."], then: ['doing', 'leave'] },
      { id: 'metoo', say: 'I was starting to wonder about you.', land: { any: 1 }, good: ["So was I! It's a comfort that it's not only me.", "Everybody does, in the end. They walk past, they walk back, and there I am. I see them counting."], then: ['doing', 'gone'] },
      { id: 'nice', say: "It's a nice well.", land: { any: 1 }, good: ["Isn't it? Thank you. People look at the towers. Nobody ever says a word about the well.", "It's the best one here. It's the only one here. But it would be the best one."], then: ['gone', 'leave'] },
      { id: 'odd', say: "It's a bit strange, you know.", land: { any: 0, jolly: 1 }, good: ["It's very strange! I've had a lot of time to think about how strange it is! I had it at the well!", "You're telling me! I'm the one who's here when you're not! At least, I think I am!"], flat: ["It is. I try not to pull at it. I'm afraid of what would come loose.", "I know. But you keep coming back to look, so which of us is stranger?"], then: ['doing', 'gone'] },
    ],
    follow: {
      doing: { ask: 'What do you keep picking up?', say: { any: ["Nothing. I bend down, I pick it up, I look, and there's nothing there. So I bend down again. It might be there this time.", "I was hoping you could see it. No? No. Well, it keeps my hands busy.", "I've never found out. My back does it, and I go along."] } },
      leave: { ask: 'Have you tried standing somewhere else?', say: { any: ["Where would I go? People would come to the well, and there'd be nobody there. They'd be worried.", "I thought about the gate once. I thought about it for a whole day. At the well.", "I have. It didn't feel like me."] } },
      gone: { ask: "What do you do when I'm not here?", say: { any: ["Do you know, I've no idea. You go, and then you're back. I couldn't swear to anything in the middle.", "This, I suppose. It would be a lot of trouble to go to if nobody was looking."] } },
    },
  },

  wellfree: {
    title: 'Out and about, but the well is best',
    who: ['yard'], where: ['castle'], own: true, when: (s) => someReunited(s.world, s.who),
    real: { file: 'src/v2/castles/household.js', what: 'the man at the well, free since the wards opened to go in and call on people, and back at his well after each visit' },
    say: {
      any: ["I can get about the castle now, did you know? It's lovely. I went in, I saw everybody, and I went straight back to my well.", "The doors are open, and I can go wherever I like. It turns out that where I like is the well."],
      jolly: ["I've been indoors! They've got a roof in there! It's very good! It's no well, though!", "I'm a free man! I can stand anywhere in this castle! I've tried a few places, and I'll tell you a secret! The well's still the best!"],
      kind: ["I get to see my friends now, dear. In I go, and out I come. But I do sleep better knowing the well's been stood beside.", "It's a joy, going visiting again. They always ask me to stay. And I say, that's kind, but who's with the well?"],
      shy: ["I went inside. All on my own. It was nice. I did miss the well. Is that silly?", "I can go visiting now. I do, sometimes. They're very nice about it when I start talking about the well."],
    },
    replies: [
      { id: 'glad', say: "I'm glad you can get about at last.", land: { any: 1 }, good: ["So am I! All that time, I thought I only liked the well because I couldn't leave. No. I just like the well.", "Thank you. My legs were surprised. They'd thought they were for show."], then: ['inside', 'best'] },
      { id: 'thought', say: 'I thought you were stuck to that well.', land: { any: 1 }, good: ["So did I! I'd have put money on it. I lifted one foot, and it came right up.", "You and everybody else. The first time I walked in, the whole room went quiet. Somebody asked who was minding the well."], then: ['inside', 'visit'] },
      { id: 'miss', say: 'Did the well miss you?', land: { any: 1 }, good: ["It didn't say. But it looked deeper.", "I'd like to think so. It was right where I'd left it. That's loyalty."], then: ['best', 'visit'] },
    ],
    follow: {
      inside: { ask: 'What is it like inside?', say: { any: ["Warm. Full of people. Not a drop of water in the middle of any of it. I don't know how they manage.", "Very nice, if you like walls. I kept looking for where to stand, and there was nothing to stand beside."] } },
      best: { ask: "What's so good about the well?", say: { any: ["It's round, so you can't stand on the wrong side of it. You can't say that of a table.", "I don't know. I've been all over the castle now, so I've something to compare it with, and I still don't know. It's just the best place to be.", "You always know where you are with a well. And so does everybody else. That's how you found me."] } },
      visit: { ask: 'Do your friends come and see you?', say: { any: ["They do, now. They come out, they stand by the well, and they say, so this is it. And I say, yes, this is it.", "Now and then, now the doors are open. I show them the well. They've all been very polite."] } },
    },
  },

  yetiface: {
    title: 'A secret about yetis',
    who: null, where: null, friend: true,
    real: { file: 'src/v2/render/snowmen.js', what: 'a yeti runs from a lit carved pumpkin' },
    say: { any: ["Listen. You go up in the snow, so I'll tell you this. A yeti can't look at a carved pumpkin with a light in it. It runs.", "I want you to come back alive, so remember this. Carved pumpkin, light inside. Show it to a yeti, and it's gone."] },
    replies: [
      { id: 'thanks', say: "Thank you. I'll carry one.", land: { any: 1 }, good: ["Do. And hold it by the stalk. You'll look foolish, and you'll be alive.", "Good. I've got used to you."], then: ['knife'] },
      { id: 'how', say: 'How did anyone find that out?', land: { any: 1 }, good: ["{trapper}, on the road. Had one under his arm for company, and met a yeti. One of them screamed.", "By accident, like everything worth knowing.", "Somebody was carrying one home for soup. The yeti took one look, and went off the other way."], then: ['knife'] },
      { id: 'silly', say: 'I should fight a yeti with a vegetable?', land: { any: 0, proud: -1, jolly: 1 }, good: ["I said it was a secret. I didn't say it was dignified!", "Yes! And nobody will believe you! That's the best part!"], flat: ["Laugh now. Laugh later, too, when you're not dead.", "It isn't for hitting it with. It's the face. They can't bear it."], bad: ["I tell you something that will save your neck, and you make a joke of it.", "Fine. Go up there with your bare hands and your good joke. See which one it laughs at."], grudge: 'laughed at the best secret I had', gossip: 'laughed', sorry: "You didn't have to tell me. Thank you.", then: ['knife'] },
    ],
    follow: { knife: { ask: 'What do I carve it with?', say: { any: ["A little knife. Any smith sells one, for fifteen coins. The pumpkins are in any town's fields.", "A small knife. A smithy has them. Hollow it, give it a face, and light it."] } } },
  },

  rabbitway: {
    title: 'A secret about caves',
    who: null, where: null, friend: true,
    real: { file: 'src/v2/render/wildlife.js', what: 'a pet rabbit leads you out of a cave, and a pet fox leads you to gems' },
    say: { any: ["Do you want to know something about caves? If you've a pet rabbit, it always knows the way out. Follow it.", "I'll tell you how to never be lost in a cave again. Get a rabbit. Feed it carrots until it's yours, and take it in with you."] },
    replies: [
      { id: 'thanks', say: "That may save my life one day.", land: { any: 1 }, good: ["That's the idea. I'd miss you.", "Good. It would be dull here without you."], then: ['fox', 'tame'] },
      { id: 'joke', say: "And if the rabbit is lost too?", land: { any: 0, jolly: 1, kind: 1, proud: 0 }, good: ["Then you've someone to talk to! But it won't be. They always know.", "Then you'll share a carrot and think about your lives. But they never are."], flat: ["It won't be. They're never lost.", "Then you've a friend to be lost with. But a rabbit knows."], then: ['fox', 'tame'] },
      { id: 'fox', say: 'Does that work with a fox?', land: { any: 1 }, good: ["Clever! No. A fox leads you the wrong way entirely. It smells gems, and goes to them.", "Better, or worse. A fox takes you to the gems. The rabbit takes you home. Bring both, and argue."], then: ['tame'] },
    ],
    follow: {
      fox: { ask: 'What about other animals?', say: { any: ["A fox can smell gems. It'll lead you deeper in, not out. So know which one you're following.", "No, a fox is after gems. Follow one and you'll be rich, and further in.", "Foxes go down, rabbits go up. Remember that, and you'll live to forget it."] } },
      tame: { ask: 'How do I win over a rabbit?', say: { any: ["Carrots. Hold one out, and keep still. If you chase it, you'll only get exercise.", "Hold out a carrot, and be dull. They like dull. They don't get much of it.", "A carrot, and patience. Mostly the carrot."] } },
    },
  },
}

// They find you in their house, and you were not asked in. By temper, with replies that are the same for all.
export const CAUGHT = {
  title: 'In their house, uninvited',
  real: { file: 'src/v2/render/town-interior.js', what: 'you can walk into any house in town', build: 'the owner noticing' },
  say: {
    proud: ["This is my home. I don't recall inviting you into it.", "You are standing in my house. I should very much like to hear why."],
    gruff: ["This is my house.", "Wrong door. Or it had better be."],
    shy: ["Oh! There's... why are you in my house? Who let you in?", "Um. This is my house. I think. Is it? It is. Why are you in it?"],
    boastful: ["Come to see where I live? They all want to. They usually knock.", "Ah, a visitor! In my house! Through my door! That I don't remember opening!"],
    kind: ["Oh! You gave me a fright. What are you doing in my house, dear?", "Are you lost, dear? You must be. This is my house."],
    jolly: ["Hello! I don't remember buying one of you. What are you doing in my house?", "Oh! A stranger in my house! I'd have swept! What are you doing here?"],
  },
  replies: [
    { id: 'sorry', say: "I'm sorry. The door was open. I'll go.", land: { any: 0 }, flat: ["Well. Thank you for saying so. Knock, next time.", "Doors do that. Off you go, then."], leave: true },
    { id: 'look', say: 'You have a lovely home.', land: { any: -1, kind: 1, jolly: 1, boastful: 1, proud: -1 }, grudge: 'walked into my house and looked around as if it were for sale', gossip: 'barged',
      good: ["Do I? Oh. Well, sit a moment, now you're here. But knock next time!", "I do, don't I? Come in, then. You're already in."], bad: ["It was lovelier before you were in it.", "I know what it looks like. I want to know why you're looking at it."], sorry: "I should never have walked in. Sorry." },
    { id: 'lookfor', say: "I was looking for you.", land: { any: 0, shy: -1, proud: 0 }, flat: ["Then you've found me. In future, find me outdoors.", "And you couldn't knock? Well, what is it?"], bad: ["That's worse. Why is that worse?", "Here? In here? You could have looked for me in the street, where I'd have had a run-up."], grudge: 'came looking for me inside my own house', gossip: 'barged', sorry: "I didn't mean to scare you. I'm sorry." },
    { id: 'food', say: 'Do you have anything to eat?', land: { any: -1, jolly: 1, kind: 0 }, grudge: 'broke into my house and asked for supper', gossip: 'barged',
      good: ["Ha! In my house, uninvited, and hungry! I almost admire it.", "You broke in for supper! That's the nicest thing anyone's done about my cooking!"], flat: ["If you're that hungry, I... no. Ask at the door, like people do. Then I'd have given you something.", "There's an inn for that. It has a door you're allowed through."], bad: ["You've walked into my house, and you want supper.", "Shall I lay you a place? No. I shall not."], sorry: "Shameless of me. Next time, I'll knock." },
  ],
}

// They come to you with a bone to pick. {grudge} is what you said.
export const GRUDGE = {
  title: 'They have a bone to pick',
  real: { file: 'src/v2/dialogue/talk.js', what: 'they are holding what you really said to them' },
  say: {
    proud: ["There you are. You {grudge}. I've been thinking of what to say about it, and I have quite a lot.", "Before you say a word: you {grudge}. I have not mislaid it."],
    gruff: ["You. You {grudge}. Got anything to say?", "Hm. You {grudge}. I don't forget."],
    shy: ["I wasn't going to say anything. But you {grudge}, and I've thought about it all day.", "It's you. You {grudge}. I practised saying that. It sounded braver at home."],
    boastful: ["Ah! The one who {grudge}. I've told everyone. You come out of it badly.", "You {grudge}! Me! Of all the people to pick!"],
    kind: ["I need to say this, or I'll go on thinking it. You {grudge}. It hurt.", "I'd like to be glad to see you. But you {grudge}, and I'm not, yet."],
    jolly: ["You! You {grudge}! I tried to make it funny, and I couldn't, and I can make anything funny!", "Oh, it's you. You {grudge}. I'd laugh, but it was me it happened to."],
  },
  replies: [
    { id: 'own', say: "I did, and I was wrong. I'm sorry.", land: { any: 1 }, sorry: true },
    { id: 'plain', say: 'I spoke before I thought.', land: { any: 1, proud: 0, boastful: 0 }, sorry: true },
    { id: 'forgot', say: 'Did I? I had forgotten all about it.', land: { any: -1, gruff: 0 }, flat: ["Well, I hadn't.", "That's the difference between us, then."], bad: ["You forgot. I didn't have that luxury.", "Of course you did. It didn't happen to you."] },
    { id: 'again', say: "I'd say it again.", land: { any: -1 }, bad: ["Then I've nothing left to say to you.", "I thought you might be sorry. That's my mistake."] },
  ],
}
