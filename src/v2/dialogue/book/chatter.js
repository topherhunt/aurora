// People talking to each other. A scene is one subject: `open` (the first speaker), an `answer` by the other's temper, a `more` from the first, and a `last` word. Any opening goes with any answer and any detail
// of the same subject, so write each to stand after all of them. {a} and {b} are the two; {x} the neighbour a scene is about; {traveller} is you. `notWith` are roles a subject can't be raised by or to.

export const SUBJECTS = {
  you: {
    title: 'You, and what you did', needs: 'gossip', cues: [],
    real: { file: 'src/v2/dialogue/chatter.js', what: 'something you really said to somebody here' },
    open: ["You know that traveller? The one who {did}?", "Did you hear about the traveller? They {did}.", "So there's this traveller, and they {did}."],
    answer: {
      bad: { proud: ["And nobody said anything? I would have. In full sentences."], gruff: ["Did they. Hm. Tell them to come and say it to me."], shy: ["That's horrible. I'm going to stay indoors until they've gone."], boastful: ["They'd not try that with me. I'd have had an answer ready. I've several."], kind: ["Oh, no. Perhaps they were tired? People say things when they're tired."], jolly: ["They never! To {me}? Oh, that's terrible. Tell me again."] },
      good: { proud: ["Did they, now. I'd begun to think we only got the other sort."], gruff: ["Hm. Good for them."], shy: ["Oh. That's nice. Maybe I could talk to them. Maybe."], boastful: ["They remind me of me. When I was younger, and slightly less good."], kind: ["There, you see? There are still decent people on the road."], jolly: ["Well! Somebody buy that person a drink! Not me. Somebody."] },
    },
    more: {
      bad: ["{me} is still going on about it. I would be, too.", "{me} says one more word like that, and it's no good coming round with a sad face.", "I saw {me} after. You don't want to see {me} after."],
      good: ["{me} has told everyone. Twice, in my case.", "{me} was smiling. I had to look again to be sure.", "{me} says they can come back any time they like."],
    },
    last: { bad: ["If they want to put it right, they'd better go and say so.", "Well, they've had their one. We'll see."], good: ["I'll say good day to them, if I see them.", "Let's hope it lasts."] },
  },
  tree: {
    title: 'The Yule tree', of: 'town', real: { file: 'src/v2/talk/yule.js', what: 'the tree as it stands today' }, byWorld: (w) => w.tree,
    open: {
      none: ["Another day, and no Yule tree.", "I keep walking round the place where the tree should be."],
      bare: ["Well, we have a tree. We have a stick with needles on, anyway.", "Have you looked at the tree? There's nothing on it."],
      grand: ["I went to look at the tree again last night.", "Have you seen the tree with the candles lit?"],
    },
    answer: {
      none: { proud: ["We should have settled it weeks ago. I said so. I have it written down."], gruff: ["Someone needs to go and cut one."], shy: ["I miss it. It's strange. You wouldn't think you could miss a tree."], boastful: ["I'd carry one down on my shoulder. It's only my shoulder that's stopping me."], kind: ["I'd so hoped we'd have one this year."], jolly: ["We could all stand in a heap and hold candles!"] },
      bare: { proud: ["It lets us down. I can see it from my own door."], gruff: ["It's a tree. It's got what trees have."], shy: ["I think it's lovely anyway. A bit cold."], boastful: ["If I had a gem to spare, I'd hang it at the very top. I've the reach."], kind: ["Give people time. Everyone will bring something."], jolly: ["I hung my hat on it! Then I needed my hat."] },
      grand: { proud: ["I'll admit it. It's very well done."], gruff: ["Good tree."], shy: ["I cried a little. Don't tell anyone."], boastful: ["They'll be able to see it from {next}. They'll think we're on fire."], kind: ["Everyone's faces, all lit up. That's the part I like."], jolly: ["I sang to it! It didn't leave! That's better than I get by the fire!"] },
    },
    more: {
      none: ["It takes a sleigh to bring it home, and the yetis build those. You need a gem before one will so much as look at you.", "It takes three people to stand it up. Three! We couldn't get three people to agree on soup."],
      bare: ["The leafkin make baubles. For a gem, mind. Nobody here can make one that doesn't fall apart.", "Candles would do it. Beeswax. But you'd have to get the bees out first, and that takes a torch."],
      grand: ["Somebody hung a gem on it, and nobody's stolen it. That's Yule for you.", "And it hasn't burned down. I had a bet on that, and I'm glad I lost."],
    },
    last: { none: ["Somebody will do it.", "Let's hope somebody braver than us comes through town."], bare: ["I'll see what I've got at home.", "Somebody ought to start. Then everyone will."], grand: ["Best Yule we've had.", "I'm going past again tonight. See you there."] },
  },
  doors: {
    title: 'Wreaths, or none', of: 'town', when: (w) => w.doors !== 'none', byWorld: (w) => w.doors, real: { file: 'src/v2/wreaths-door.js', what: "the wreaths on the town's doors, or that there are none" },
    open: {
      bare: ["Does the street look plain to you? I think it's the doors.", "Yule, and not a wreath on a single door."],
      hung: ["Have you seen? There's a wreath up.", "Somebody's hung a wreath. A real one, all pine."],
    },
    answer: {
      bare: { proud: ["I've washed mine. It is now a very clean bare door."], gruff: ["Doors are for shutting."], shy: ["I used to like the smell, going past."], boastful: ["Mine carries it off. Most of them don't."], kind: ["It'd be nice for whoever comes home last."], jolly: ["I drew a wreath on mine, in chalk! Then it rained!"] },
      hung: { proud: ["I saw. It hangs a little crooked. I've decided to like it."], gruff: ["Saw it. Smells good."], shy: ["I walked past it twice. Slowly."], boastful: ["Very nice. I'd have made it bigger. I'd have needed a bigger door."], kind: ["It makes you want to knock, only to say so."], jolly: ["I knocked to say how nice it was! Then I'd nothing else to say! We just stood there!"] },
    },
    more: {
      bare: ["It only wants a few pine boughs. The low ones, that anybody could reach.", "I tried to pull a bough off a pine, and I'm still sticky. It wants a knife."],
      hung: ["You can smell the pine from right across the street.", "I'd like to see one on every door, all the way down."],
    },
    last: { bare: ["One would do it. One wreath, and it'd be Yule.", "I'd stop and look, if there was one."], hung: ["It feels like Yule now.", "I'm going home the long way, past it."] },
  },
  missing: {
    title: 'The missing child', of: 'town', when: (w) => w.missing, notWith: ['parent'], real: { file: 'src/v2/talk/quests.js', what: 'the child who is really gone, and where he was going' },
    open: ["{child} still isn't home.", "Have you heard? {parent}'s boy didn't come back."],
    answer: { proud: ["I've been out to look. I called until I had no voice. Nothing."], gruff: ["I know. I went out to look, until the light went."], shy: ["I keep thinking I hear him. Then it's only the wind."], boastful: ["I said I'd find him. I say a lot of things. I want this one to be true."], kind: ["Oh, that poor boy. And poor {parent}. Has anyone sat with {parent.him}?"], jolly: ["Don't. I can't make it funny. I've tried, and I can't."] },
    more: ["He was going to {hide.place}, {hide.dir} of here. He told {parent} he'd find a gem for Yule.", "He went off {hide.dir}, toward {hide.place}, all by himself."],
    last: ["Somebody has to go in there with a light.", { when: ({ cast }) => cast.hide === 'cave', say: "If anyone goes, they should take chalk. It forks." }, "I've left a lamp in my window. It's silly. But he might see it."],
  },
  dragon: {
    title: 'The dragon that came down', when: (w) => w.dragon, real: { file: 'src/v2/render/dragons.js', what: 'a dragon that really came down near town' },
    open: ["I'm still finding ash in my hair.", "Did you see where it landed? The dragon?"],
    answer: { proud: ["I saw it from indoors. It looked quite as large from there."], gruff: ["Saw it. Shut the door. It went away."], shy: ["I was under the bed. I might go back there."], boastful: ["I looked it right in the eye. Then I looked it in the other eye, from further off."], kind: ["Is everyone all right? I've been round to every door."], jolly: ["I've never seen {x} run like that! I was behind {x.him}! I was behind everyone!"] },
    more: ["They nest in twos. So if that was one, there's one still up there on the egg.", "{smith} says a sword would do it. I notice {smith.he} was indoors, with all the swords."],
    last: ["If it comes back, I'm running first.", "Keep your boots by the door, that's all I say."],
  },
  fox: {
    title: "A farm's fox", needs: 'fox', real: { file: 'src/v2/render/wildlife.js', what: "a fox at every farm's fence each evening" },
    open: ["{keeper} is feeding that fox again.", "I said good evening to a fox last night. {keeper}'s one. It seemed rude not to."],
    answer: { proud: ["He sat straighter than anyone at the fire. I noticed that."], gruff: ["It's a good fox."], shy: ["He let me sit next to him. I didn't breathe the whole time."], boastful: ["He bowed to me. They can tell."], kind: ["I'm glad {keeper} has him. And I'm glad he has {keeper}."], jolly: ["He's the only one in {town} who says grace!"] },
    more: ["{keeper} holds the fish out, and he waits for the nod. He waits! I've sat at table with worse.", "Anyone can do it, {keeper} says. Hold out a fish, keep still, and don't grab."],
    last: ["I'd like a fox.", "He'll be running for jarl next."],
  },  noises: {
    title: 'The noises below', of: 'castle', when: (w) => !w.unlocked, real: { file: 'src/v2/render/castle-folk.js', what: 'the dungeon under every castle, and what walks in it' },
    open: ["There it was again last night. Under the floor.", "Did you hear that, below? No? Listen."],
    answer: { proud: ["It is an old building. Old buildings... no. That was footsteps."], gruff: ["Heard it. Shut the door. Went to bed."], shy: ["Please don't. I have to go past that door."], boastful: ["I shouted down at it once. It shouted back. We've agreed not to do it again."], kind: ["I hope whatever it is isn't lonely."], jolly: ["Perhaps it wants feeding! Don't look at me, I'm all elbows!"] },
    more: ["The door's locked. And there's only the one key, and nobody can find it. I'd look in {key}, myself.", "Something was dragging down there. Dragging, and then stopping, as if it had heard me."],
    last: ["We'll leave the candle lit tonight, then.", "It's stayed down there so far. That's all I ask."],
  },
  wards: {
    title: 'The wards', of: 'castle', real: { file: 'src/v2/castles/wards.js', what: 'the sealed doors, and the people the wards caught inside' },
    byWorld: (w) => (w.wards === 'all' ? 'open' : 'shut'),
    open: {
      shut: ["I walked past the sealed door again. I put my ear to it.", "I keep counting us at supper. We always come up short."],
      open: ["Every door in the place opens now. I tried them all twice.", "It's loud at supper again. I'd forgotten loud."],
    },
    answer: {
      shut: { proud: ["There is a way to do it. There is always a way. We haven't found it."], gruff: ["They're alive in there. That's something."], shy: ["Sometimes I say good night to the wall. In case they can hear."], boastful: ["I pushed one with my shoulder. I nearly had it. It nearly had me."], kind: ["They must be so frightened. I talk to them through the door."], jolly: ["I'd tell them a joke through the wall, but I'd never hear them laugh."] },
      open: { proud: ["As it should be. It took long enough."], gruff: ["Good."], shy: ["Somebody hugged me. I didn't know what to do with my arms."], boastful: ["I always said it would be done. I may have said by whom."], kind: ["All of them home. I cried into the soup."], jolly: ["I opened a door just now for no reason at all! It was wonderful!"] },
    },
    more: { shut: ["Every sealed door has its sign over it. Somebody clever could make something of that.", "A door like that has to have a way of being opened. Nobody builds one that hasn't."], open: ["You can hear people on the stairs. I used to complain about that.", "I keep holding doors open for people. I like watching them come through."] },
    last: { shut: ["Somebody will come who can do it.", "Say good night to them from me."], open: ["Long may it stay that way.", "I'm going to go and slam one."] },
  },

  neighbour: {
    title: 'A neighbour', neighbour: true, real: { file: 'src/v2/dialogue/book/topics.js', what: "how that person really takes things, by their temperament" },
    // The opening and the detail are by {x}'s temper, so what is overheard is true and useful.
    open: {
      proud: ["Somebody told {x} {x.his} work was 'nice'. Just 'nice'.", "I made a joke about {x}'s work today. A small one."], gruff: ["I told {x} {x.he} was looking well. You'd have thought I'd stolen something.", "I said good morning to {x}. {x.He} said 'What for?'"],
      shy: ["I raised my voice near {x}. I wasn't even cross.", "Somebody teased {x} yesterday. I had to go and knock on the door."], boastful: ["{x} told me a story last night. I said 'that never happened'.", "Somebody told a better story than {x}'s. While {x.he} was in the room."],
      kind: ["Somebody told {x} that other people's troubles weren't {x.his} business.", "I told {x} I was fine. {x.He} knew I wasn't."], jolly: ["Somebody explained {x}'s joke. Out loud. To everyone.", "Somebody told {x} to be serious for once."],
    },
    answer: { proud: ["Well, that was foolish."], gruff: ["Your own fault."], shy: ["Oh no. Oh, I couldn't have watched."], boastful: ["I'd have handled it better. But go on."], kind: ["Oh dear. How did {x} take it?"], jolly: ["You're alive, though! That's something!"] },
    more: {
      proud: ["You have to be exact with {x}. Ask how it's done. Then you get a whole afternoon, and you learn something."], gruff: ["You just say what you want, with {x}. Nothing on top. Then {x.he}'s the best there is."], shy: ["You have to wait, with {x}. Don't push. It's worth it when {x.he} does talk."],
      boastful: ["All you say to {x} is 'and then what happened?' I don't know why I ever say anything else."], kind: ["Just tell {x} the truth. {x.He}'d rather have that than a present."], jolly: ["You have to join in, with {x}. It costs you nothing."],
    },
    last: ["I'll remember that.", "You'd think we'd have learned by now."],
  },
}
