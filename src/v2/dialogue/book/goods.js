// Things you hand over, and what a shop sells. Prices are the game's (src/v2/talk/trade.js PRICE and SHOP).

export const ITEMS = {
  carrot: { name: 'a carrot', worth: 'common' },
  fish: { name: 'a fish', worth: 'common' },
  candle: { name: 'a beeswax candle', worth: 'common' },
  wreath: { name: 'a pine wreath', worth: 'common' },
  porcini: { name: 'a porcini', worth: 'common' },
  chanterelle: { name: 'a chanterelle', worth: 'odd' },
  spider: { name: 'a spider', worth: 'odd' },
  bogiron: { name: 'a lump of bog iron', worth: 'common', price: 5, buyers: ['smith', 'inn', 'skald', 'trapper', 'miner', 'thane', 'thief'] },
  firestone: { name: 'a firestone', worth: 'common', price: 30, buyers: ['smith', 'potion', 'inn', 'skald', 'trapper', 'miner', 'thane', 'thief'] },
  jade: { name: 'a piece of jade', worth: 'rare', price: 40, buyers: ['potion', 'inn', 'skald', 'trapper', 'miner', 'thane', 'thief'] },
  ruby: { name: 'a ruby', worth: 'rare', price: 60, buyers: ['potion', 'inn', 'skald', 'trapper', 'miner', 'thane', 'thief'] },
  sapphire: { name: 'a sapphire', worth: 'rare', price: 75, buyers: ['potion', 'inn', 'skald', 'trapper', 'miner', 'thane', 'thief'] },
  diamond: { name: 'a diamond', worth: 'rare', price: 100, buyers: ['potion', 'inn', 'skald', 'trapper', 'miner', 'thane', 'thief'] },
  lodestone: { name: 'a lodestone', worth: 'common', price: 25, buyers: ['smith', 'inn', 'skald', 'trapper', 'miner', 'thane', 'thief'] },
  rimesilver: { name: 'a lump of rimesilver', worth: 'rare', price: 200, buyers: ['smith', 'inn', 'skald', 'trapper', 'miner', 'thane', 'thief'] },
  egg: { name: "a dragon's egg", worth: 'rare', price: 150, buyers: ['thief'] },
  knife: { name: 'a small knife', worth: 'rare' },
}

export const WARES = {
  smith: [
    { id: 'sword', ask: 'Do you have any swords?', coins: 100, bogiron: 3 }, { id: 'shield', ask: 'Do you have any shields?', coins: 100, bogiron: 3 },
    { id: 'pickaxe', ask: 'Do you have any pickaxes?', coins: 50 }, { id: 'knife', ask: 'Do you have a small knife?', coins: 15 },
    { id: 'flint', ask: 'Do you have a flint and steel?', coins: 15 },
  ],
  potion: [{ id: 'flares', ask: 'Do you have any flare charges?', coins: 40, firestone: 1 }],
}

export const SHOP_SAY = {
  offer: {
    any: ["What do you need?", "Have a look. The prices are the prices."], gruff: ["What do you want?", "Swords, shields. Point at it."], proud: ["Everything here is what it says it is. What would you like?"],
    jolly: ["Come on, then! What'll it be?"], shy: ["Have a look. You don't have to buy anything. I mean, you can."], kind: ["What can I get you, dear?"], boastful: ["The finest on the island. Choose anything. You can't choose wrong."],
  },
  offerRude: { any: ["Pick something. Quickly.", "What. Buy it, and go."] },
  price: {
    any: ["I do. That's {price}.", "Yes. {Price}, and it's worth it."], gruff: ["{Price}.", "Yes. {Price}."], proud: ["I do, and it's as good as it looks. {Price}."],
    jolly: ["Do I! It's {price}, and I'll throw in the advice for nothing. Point it away from you!"], shy: ["I do. It's {price}. Is that all right?"], kind: ["Of course, dear. That's {price}."], boastful: ["The best you'll ever hold. {Price}, and people will ask where you got it."],
  },
  priceRude: { any: ["{Price}. For anyone else I'd have said it nicely.", "Yes. {Price}. Take it or stop breathing on it."] },
  sold: { any: ["Done. Look after it.", "Yours. Mind your fingers."], gruff: ["Done."], jolly: ["Sold! To the one with the muddy knees!"], proud: ["A good choice. Treat it better than you treat your boots."] },
  soldRude: { any: ["There. Now go.", "Done. Don't thank me. I mean it."] },
  short: { any: ["You're short. It's {price}.", "That's not enough. It costs {price}."], kind: ["Oh, dear. You haven't quite got it. It's {price}."], jolly: ["It's {price}! And you've pockets full of nothing!"] },
  full: { any: ["And where will you put it? Your bag is full. Make some room first.", "You can't carry it. Your bag is stuffed. Empty something out, then come back."] },
  nothing: { any: ["As you like.", "Another day, then."] },
}

export const DEAL = {
  offer: { any: ["I'd give you {price} for that.", "{Price}. That's the right price, and you can ask anyone."], gruff: ["{Price}.", "{Price}. Well?"], proud: ["{Price}. I don't haggle, and I don't cheat."], jolly: ["Ooh! {Price}, before I fall in love with it!"], kind: ["{Price}? That's what it's worth. I wouldn't want to do you down."], shy: ["I could give you {price}. If that's all right."], boastful: ["{Price}! Nobody else would pay it. Everybody else would, but let me have this."] },
  rude: { any: ["{Price}. Coins are coins, whoever's holding them.", "{Price}. And then you leave."] },
  done: { any: ["Done, then.", "Good. There's your coin."], gruff: ["Good."], jolly: ["Done! I'd shake your hand, but I've seen your hand!"] },
  // The smith and the alchemist buy only in their own shops.
  later: { any: ["Bring it to my shop, and I'll give you {price} for it. Not here."], gruff: ["{Price}. At my shop. Not here."] },
  no: { any: ["As you like. It's yours.", "Fair enough. I'll be here."], gruff: ["Suit yourself."] },
  replies: { deal: "Deal.", gift: "Keep it. It's a gift.", no: "On second thought, no." },
}

export const GIFT = {
  rare: {
    proud: ["For me? This is... no, it's a fine piece. Truly. I don't know what to say, and I always know."], gruff: ["That's worth money. You're giving it to me. Why? ...Hm. Thank you."],
    shy: ["For me? But that's... are you sure? I'll keep it by the bed. I'll look at it every day."], boastful: ["For me! I'll tell everybody I won it from you. In a fight. You did very well in it."],
    kind: ["Oh, you mustn't! It's too much! Oh, look at it, though."], jolly: ["For me? What have you done? What did you break? Come on! No? Then I love it!"],
  },
  common: {
    proud: ["How thoughtful. It's a good one, too. You chose it."], gruff: ["Hm. All right. Thanks."], shy: ["Oh! Thank you. Nobody brings me things."],
    boastful: ["A gift! Word gets about. I accept."], kind: ["That's so kind of you. Have you kept some for yourself?"], jolly: ["For me? I'll treasure it! For about an hour, and then I'll eat it! Unless it isn't food!"],
  },
  // Handed another thing in the same talk.
  again: { any: ["Another? You'll spoil me. Thank you.", "More! You don't have to buy me, you know. But thank you."], gruff: ["You already did this. Fine. Thanks."] },
  // From someone they are still cross with.
  cold: { any: ["Hm. I see what you're doing. ...Thank you.", "I'm still cross. I'll be cross with this in my hand."], gruff: ["Doesn't fix it. Helps."], shy: ["Oh. That's... all right. Thank you. I didn't expect that."] },
  // By thing: a line to anyone, or to one role.
  things: {
    spider: { any: ["That's a spider. You've given me a spider. It's looking at me."], jolly: ["A spider! I'll call it Tiny! No, it's walking up my sleeve, I'll call it GET OFF!"], shy: ["Oh, hello. No, I don't mind them. They're quiet. Thank you."], boastful: ["A spider! Do you know what a green giant would do if it saw this? Run. I'll keep it on my hat."] },
    chanterelle: { any: ["That's a chanterelle. Are you trying to kill me? Every beast on the island would be after me."], herb: ["Oh. A gold one. Thank you. I'll bury it, deep. You did right to bring it to me."], potion: ["You carried that through town in your bare hand. Give it here, and wash."] },
    fish: { farmer: ["A fish! Do you know who'll be pleased? He'll be at the fence by evening. I'll tell him it's from you."], shepherd: ["For my fox? He'll sit up very straight for that. Come by at evening, and you can hand it to him yourself."], trapper: ["Fish. That's my road paid for. Good thinking."] },
    porcini: { herb: ["A porcini! And you didn't squash it. Do you know how few people don't squash it?"] },
    bogiron: { smith: ["Iron, for nothing? Hm. You're all right."] },
    wreath: {
      any: [{ when: (s) => s.hung, say: "A wreath! It smells like the whole hill. It's going on my door, this minute." }, { when: (s) => !s.hung, say: "A wreath! It smells like the whole hill. I'll hang it by my bed, and wake up in a wood." }],
      gruff: [{ when: (s) => s.hung, say: "Wreath. That's going on my door. ...It's a good wreath." }, { when: (s) => !s.hung, say: "Wreath. Smells of pine. ...It's a good wreath." }],
    },
    candle: { any: [{ when: (s) => s.world.tree !== 'none', say: "Beeswax! Smell that. You fought bees for this. It's going on the tree." }, { when: (s) => s.world.tree === 'none', say: "Beeswax! Smell that. You fought bees for this. I'll keep it for the tree, if we ever get one." }] },
    carrot: { miner: ["A carrot! I know a rabbit who'll think I'm a god!"] },
  },
}
