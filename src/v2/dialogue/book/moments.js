// What is said at the turns every talk goes through: greetings, refusals, anger, apologies, farewells. By temperament.

export const GREET = {
  new: {
    proud: ["Good day. You're new here, or I'd know your face.", "Yes? I can spare you a moment. Spend it well.", "A stranger. State your business."],
    gruff: ["What.", "Huh. New face. What is it?", "You want something. Go on."],
    shy: ["Oh! Hello. Sorry, I didn't... were you talking to me?", "Hm? Oh. Hello. I'm not in your way, am I?", "Hello. Um. I don't think we've met."],
    boastful: ["Ah, you've heard of me, then! No? Give it a day.", "You've picked the right person to talk to. Everyone does, in the end.", "A new face! And you came straight to me. Good instincts."],
    kind: ["Hey, stranger. How are you today?", "Hello there. You look as if you've come a long way.", "Good day to you. Are you warm enough?"],
    jolly: ["Hey, stranger! Which are you, lost or hungry? It's always one.", "A visitor! Quick, everyone, look normal.", "Hello! If you've come for the quiet life, you're forty steps too late."],
  },
  known: {
    proud: ["You again. What do you need?", "Good day. I remember you.", "Back so soon? Go on, then."],
    gruff: ["You. What now?", "Hm. You're back.", "Go on, then."],
    shy: ["Oh, it's you. Hello again.", "Hello. I was hoping it was someone I knew.", "You came back. That's... hello."],
    boastful: ["Back for more, are you? They always come back.", "There you are! I was just telling someone about me.", "You again! Sit, stand, whatever helps you listen."],
    kind: ["Hello again. Did you sleep all right?", "There you are. How's the road treating you?", "Good to see you. Did you eat today?"],
    jolly: ["You're back! And the smell's nearly worn off!", "Look who it is! I was nearly bored.", "You again! People will talk."],
  },
  warm: {
    proud: ["Ah, it's you. Someone worth stopping for.", "Good day. I have a moment, for you.", "You're welcome here. I don't say that often."],
    gruff: ["Oh. It's you. Good.", "Hm. You. You're all right.", "Come on, then. What do you need?"],
    shy: ["Oh, good, it's you. I don't mind when it's you.", "Hello! I mean, hello. How are you?", "I saw you coming, and I didn't hide. So that's something."],
    boastful: ["My favourite listener! You've the ears for it.", "You! Good. The rest of them don't laugh in the right places.", "Ah, a person of taste. What shall I tell you?"],
    kind: ["Oh, it's you! Come here, let me look at you. Are you well?", "I was hoping you'd come by.", "Hello, dear friend. What can I do for you?"],
    jolly: ["There's my favourite troublemaker!", "Oh good, it's you! The day was getting sensible.", "You! Come here and make me laugh, or stand there and I'll do it."],
  },
  friend: {
    proud: ["My friend. Whatever I was doing can wait.", "You. Good. I've been saving my conversation."],
    gruff: ["There you are. Took your time.", "Hah. Wondered when you'd turn up."],
    shy: ["You're here! I had three things to tell you and now I've lost two of them.", "Hello, you. I've been practising saying that without mumbling."],
    boastful: ["My friend! I tell everyone I know you. It helps my reputation.", "There you are! Nothing I do counts until you've heard about it."],
    kind: ["There you are, my dear. The day's better already.", "Oh, I'm glad. I worry, you know, when you're off in the hills."],
    jolly: ["You! Get over here! I've been saving the good jokes!", "At last! Everyone else here has heard my jokes and survived."],
  },
  cold: {
    proud: ["Oh. You. I'd hoped that was someone else.", "Make it brief. I haven't forgotten.", "You have some nerve, coming up to me."],
    gruff: ["No.", "You. Make it quick.", "Hmph. Thought I smelled something."],
    shy: ["Oh. It's you. I was just... going, actually.", "Please don't be horrible today.", "I'd rather not, if... oh. All right. What is it?"],
    boastful: ["Well, well. Come to learn some manners?", "You. I've been insulted by better people. Taller ones, too.", "I'd ask what you want, but I'm still composing my grievance."],
    kind: ["Oh. Hello. I'm trying to think well of you. Give me a moment.", "I'll be civil. I won't pretend you didn't hurt me.", "What is it? I'd rather hear something nice, if you have it."],
    jolly: ["Oh look, a raincloud with legs.", "You! I'd a joke about you, but it made people sad.", "Careful, everyone, here comes the charm."],
  },
}

// Said instead of a greeting, some of the time, when the thing is true.
export const GREET_WHEN = {
  hurt: {
    proud: ["You're bleeding. Do it away from me, please, and tell me what you want."],
    gruff: ["You're bleeding. Eat something."],
    shy: ["Oh! You're hurt. You should... a carrot helps. Any food. Please eat something."],
    boastful: ["You call that a wound? Sorry. Habit. Eat something, you look dreadful."],
    kind: ["You're hurt! Eat something, please, before you say another word."],
    jolly: ["You're leaking! Get some food in you before there's none of you left."],
  },
  rain: {
    proud: ["I am standing in the rain for you. Make it worth the wet."],
    gruff: ["It's raining. Talk fast."],
    shy: ["Hello. It's, um. It's very wet, isn't it?"],
    boastful: ["Rain! It only started because I went outside. It does that."],
    kind: ["You're soaked through! Come and talk where it's drier, next time."],
    jolly: ["Lovely day for it! If you're a frog."],
  },
  snow: {
    proud: ["Snow on my shoulders and a stranger at my elbow. Yes?"],
    gruff: ["Cold. What is it?"],
    shy: ["Hello. I like the snow. It's quiet. Sorry, you were going to say something."],
    boastful: ["Cold? I hadn't noticed. I never do."],
    kind: ["Look at you, all over snow. Are your hands warm?"],
    jolly: ["Snow! At last, something to blame for my nose."],
  },
  night: {
    proud: ["At this hour? It had better be interesting."],
    gruff: ["It's night. Why are you like this."],
    shy: ["Oh! You made me jump. It's so dark."],
    boastful: ["Out after dark! Brave. I do it all the time."],
    kind: ["It's late, dear. Is something wrong?"],
    jolly: ["Creeping about at night! Are you a thief, or only popular?"],
  },
}

// You walk up to people you have just listened in on: `you` when it was about you.
export const OVERHEARD = {
  you: {
    proud: ["You heard that. Well. I'd have said it to your face."],
    gruff: ["Heard that, did you. Good. Saves time."],
    shy: ["Oh no. How long were you standing there?"],
    boastful: ["We were just talking about you! Not as much as we talk about me."],
    kind: ["Oh! You heard. I'm sorry. We shouldn't talk about people."],
    jolly: ["Speak of the traveller, and up they pop! We only said the true parts."],
  },
  other: {
    proud: ["That was a private conversation. In a public street, I grant you."],
    gruff: ["Listening, were you. What do you want?"],
    shy: ["Oh. Were we loud? Sorry."],
    boastful: ["Listening in? I don't blame you. I'd listen to me."],
    kind: ["Hello! Did you want to join in?"],
    jolly: ["Ears like that, you should be paid for them! What is it?"],
  },
}

// The skald, the next day, to someone who gave him a line. {verse} is what it was.
export const VERSE = { any: ["Here they are, the stranger {verse}! It's coming along. I only need four more lines and a tune.", "Ah! The one {verse}! I've sung it to a wall. The wall was moved."] }
// From the skald's neighbours, who have had it from {skald}.
export const HEARD = { any: ["You're the one {verse}! {skald} told me. {skald} tells everyone.", "Oh, it's you, the stranger {verse}. It's a good line. I've had it from {skald} twice.", "Aren't you the one {verse}? You're famous, at least as far as the well."] }

export const SHUT = {
  proud: ["I do not speak to you. Consider that the end of our correspondence.", "No. Whatever it is, no."],
  gruff: ["*(turns {self.his} back)*", "Get away from me."],
  shy: ["*(hurries off without looking at you)*", "No. No, I don't have to talk to you."],
  boastful: ["I have forgotten your name on purpose. Good day.", "There's nobody there. I hear a noise, but there's nobody there."],
  kind: ["I've nothing kind left to say to you, so I'll say nothing.", "Please go away. I don't like who I am when I talk to you."],
  jolly: ["You know, I've a joke for everyone in this town. Not for you.", "No. See? You broke it. I'm not even funny now."],
}

// A shopkeeper so insulted that trade is all that is left.
export const SHOP_ONLY = {
  proud: ["I will sell to you, because it is my trade. I will not talk to you, because it is my right.", "Coins on the table. Hands where I can see them. Not a word."],
  gruff: ["Buy or get out.", "I'll take your coins. Keep the rest of you over there."],
  shy: ["You can buy something. Just... put the coins there. And stand back. Please."],
  boastful: ["I'd sell to a mud puddle if it had coins. Today, apparently, I shall."],
  kind: ["I'll serve you. I'd serve anyone. Don't take it for forgiveness."],
  jolly: ["Shop's open. The jokes are not. What do you want?"],
}

export const REFUSE = {
  proud: ["Help you? After how you spoke to me? The impudence. No.", "I know the answer. I want you to know that I know it. Goodbye."],
  gruff: ["No. Ask someone who can stand you.", "I know. Not telling. Clear off."],
  shy: ["I do know. I just... don't want to tell you. Sorry. No, I'm not sorry.", "You weren't nice to me. So, no. I'm going now."],
  boastful: ["Nobody knows more about it than I do. Tragic, for you.", "My wisdom is for people with manners. You'll have to manage without."],
  kind: ["I'm sorry. I've no reason to trust you, and you gave me one not to.", "I don't think I will. It isn't nice to say no, but you weren't nice first."],
  jolly: ["Oh, I know that one! And I'm not telling! That's my favourite joke today.", "Let me think. Hm. No! Off I go!"],
}

// A thing they only tell people they have warmed to.
export const UNTRUSTED = {
  proud: ["That is not a thing I hand to strangers. Show me you're worth telling."],
  gruff: ["Don't know you well enough for that one."],
  shy: ["Oh. I do know, but... it's a bit much, for someone I've only just met. Maybe later."],
  boastful: ["Ah, now that is one of the good ones. I keep those for my friends."],
  kind: ["I'd rather know you a little better first, dear. People get hurt with that sort of thing."],
  jolly: ["Ooh, no. That one's for people who've laughed at three of my jokes. You're behind."],
}

export const DUNNO = {
  proud: ["That isn't my field. Ask {expert}, who may get it nearly right.", "I don't know, and I don't guess. Try {expert}."],
  gruff: ["Don't know. Ask {expert}.", "Not my business. {expert} would know."],
  shy: ["I don't know. Sorry. {expert} would, I think.", "Oh, I'm no use there. Maybe ask {expert}?"],
  boastful: ["The one thing I don't know! Write it down. Then ask {expert}.", "I leave that to {expert}. Everyone needs something to be good at."],
  kind: ["I don't know, I'm afraid. {expert} would. Say I sent you.", "I wish I could help. Do try {expert}."],
  jolly: ["Not a clue! I could make something up, but {expert} actually knows.", "Ha! No idea. {expert} is the one for that."],
}

export const ANGER = {
  // They walk off. `thrown` is for their own house.
  exit: {
    proud: ["We are finished here.", "I have work to do, and none of it is you.", "Good day. I don't mean the good part."],
    gruff: ["We're done.", "Right. That's me gone.", "Go boil your head."],
    shy: ["I... I have to go. Don't follow me.", "I should never have come over. Goodbye.", "I knew it. I knew I shouldn't talk to people."],
    boastful: ["You've just lost the finest company in {here}. Think about that tonight.", "I walk away from few fights. This one's beneath me.", "I'm leaving, and you'll notice how well I do it."],
    kind: ["I think I'd better go, before I say something I'd be sorry for.", "I'm going home. I hope someone's kinder to you than you were to me.", "No. I won't stand here for that."],
    jolly: ["Well, that's the fun gone out of it. Goodbye.", "I've laughed at worse, but not by much. I'm off.", "And there goes my good mood. I'd better go and catch it."],
  },
  thrown: {
    proud: ["Out. Through the door, and you may close it behind you."],
    gruff: ["OUT."],
    shy: ["Please get out of my house. Please. Now."],
    boastful: ["I've thrown bigger things than you through that door. Out!"],
    kind: ["You need to leave. I mean it. Out you go."],
    jolly: ["Door's behind you. I'd make a joke, but you'd stay for it. Out!"],
  },
  // They stay for one apology.
  wait: {
    proud: ["I'm waiting. I don't do it well.", "Would you care to try that again?"],
    gruff: ["Well?", "Say something better. Now."],
    shy: ["Why would you say that?", "That was... did you mean that?"],
    boastful: ["I'll give you one chance to take that back. I'm famous for it.", "Go on. I've time to be apologized to."],
    kind: ["I don't think you meant that. Did you?", "That hurt, you know."],
    jolly: ["Ouch. Are you going to fix that, or shall I limp?", "I've stopped smiling. Did you see? It takes a lot."],
  },
  calm: {
    proud: ["Hm. Accepted. Don't make me accept another.", "That was properly said. Very well. We'll go on."],
    gruff: ["Fine.", "Hm. All right. Forget it."],
    shy: ["Oh. Thank you. Most people don't bother.", "It's all right. I think. Yes."],
    boastful: ["Forgiven! I'm very good at forgiving. Possibly the best.", "There! Was that so hard? It would be, for some."],
    kind: ["Thank you. That can't have been easy to say.", "Oh, come here. It's forgotten."],
    jolly: ["Ha! All right, all right. You're forgiven. Don't get used to it.", "There, my face works again. Go on, then."],
  },
}

// Ways to say sorry, by how each temper takes it: 1 accepts, 0 may, -1 leaves. The insult's own apology comes first when it has one.
export const SORRY = {
  own: { land: { any: 1 } },
  plain: { say: ["I'm sorry. I got that wrong.", "I take it back. I'm sorry."], land: { kind: 1, gruff: 1, shy: 1, jolly: 1, any: 0 } },
  earnest: { say: ["I spoke before I thought. I'm sorry.", "You've a right to be angry. I was wrong."], land: { proud: 1, kind: 1, shy: 1, gruff: 0, boastful: 1, jolly: 0 } },
  flatter: { say: ["Forgive me. You're so impressive.", "I lose my head around great people."], land: { boastful: 1, kind: 0, jolly: 0, any: -1 } },
  joke: { say: ["My mouth got here before I did.", "I was dropped on my head as a baby."], land: { jolly: 1, kind: 0, any: -1 } },
  excuse: { say: ["It was only a joke. Don't be like that.", "I think you're making too much of it."], land: { any: -1 } },
}

export const LATE_SORRY = {
  proud: ["You came back to say that? That took some spine. Very well."],
  gruff: ["Hm. Right. Said and done."],
  shy: ["You remembered? I thought I was the only one still thinking about it."],
  boastful: ["An apology, delivered in person! I shall tell people. Kindly."],
  kind: ["Thank you. I'd been hoping you were better than that."],
  jolly: ["Look at that, it can say sorry! Come on, then, clean slate. Cleanish."],
}
export const LATE_SORRY_NO = {
  proud: ["Pretty words. I'll wait and see if there's anything behind them."],
  gruff: ["Words. Show me."],
  shy: ["I heard you. I just need a bit longer."],
  boastful: ["I've had better apologies from doors. Go away and practise."],
  kind: ["I hear you, and I'll try. I'm not there yet."],
  jolly: ["Hm. Seven out of ten. Come back with a better one."],
}

// A father whose boy is missing has no room for anything else.
export const WORRIED = ["I can't think about that now. I'm sorry. He's out there on his own.", "Ask me when he's home. Ask me anything, when he's home.", "What? I didn't hear you. I was listening for him."]

export const WARN = {
  proud: ["One more question. Then I have work to do."],
  gruff: ["One more. Then I'm off."],
  shy: ["I should get on, soon. Um. One more is all right."],
  boastful: ["One more, then I must go. People will be wondering where I am."],
  kind: ["I'll have to get on in a moment, dear. Was there one last thing?"],
  jolly: ["One more, then I must be off before my feet take root!"],
}
export const LEAVE = {
  proud: ["That was the one. Good day to you."],
  gruff: ["Right. Work."],
  shy: ["I'd better go. This was nice, though."],
  boastful: ["Duty calls! It calls me by name. Come and find me again."],
  kind: ["I must get on. Come and find me later, if you like."],
  jolly: ["And that's me! Come back and bother me later."],
}

export const BYE = {
  cold: {
    proud: ["Finally."], gruff: ["Good."], shy: ["Oh, good. I mean... goodbye."],
    boastful: ["Leaving? Best thing you've said yet."], kind: ["Goodbye. Think about what I said."], jolly: ["Mind the door. And the step. And your tongue."],
  },
  ok: {
    proud: ["Good day.", "Mind how you go. Some of us would have to sweep you up."],
    gruff: ["Right.", "Off you go, then."],
    shy: ["Bye! That... wasn't so bad.", "Goodbye. Sorry if I was odd."],
    boastful: ["Tell them you met me!", "Off already? You'll want the rest of it one day."],
    kind: ["Safe travels. Keep warm.", "Goodbye, and eat something!"],
    jolly: ["Don't do anything I'd sing about!", "Off you pop. Try not to fall in anything."],
  },
  warm: {
    proud: ["Come again. I'd be glad of it.", "Good day, my friend."],
    gruff: ["Mind yourself out there.", "Come back in one piece."],
    shy: ["Come back soon? If you want to.", "Bye. I'm glad you came over."],
    boastful: ["Come back alive! I need the audience.", "Until next time. I'll have done something by then."],
    kind: ["Look after yourself, please. For me.", "Goodbye, dear. My door's open."],
    jolly: ["Come back soon, it's all sensible people here!", "Go on, get out, before I start on the songs."],
  },
}

// "Where is ...": {what} the place or person, {at} where a person is, {way} the way there, {look} how to know it.
export const WHERE = {
  place: {
    any: ["{What}? {Way}. Look for {look}."],
    proud: ["{What} is {way}. You want {look}. You can't miss it, though people do."],
    gruff: ["{Way}. {Look}."],
    shy: ["{What}? It's {way}, I think. No, it is. Look for {look}."],
    boastful: ["{Way}. I could find {what} with a sack on my head. You should look for {look}."],
    kind: ["{What}? It's {way}, dear. You'll see {look}."],
    jolly: ["{What}! {Way}. Walk until you see {look}, then stop walking. That's the hard part."],
  },
  person: {
    any: ["{Who} will be at {at} now, {way}."],
    proud: ["At this hour? {Who} is at {at}, {way}."],
    gruff: ["{At}. {Way}."],
    shy: ["{Who}? At {at}, I should think. That's {way}."],
    boastful: ["{Who}! At {at}, {way}. Say you know me. It can't hurt."],
    kind: ["You'll find {who} at {at}, {way}. Say hello from me."],
    jolly: ["{Who} is at {at}, {way}. Tell {who.him} I said something rude."],
  },
  road: { any: ["{Who}? Out on the road between here and {next}. That's {next.way}. Try the fire, of an evening."] },
  here: { any: ["{Who}? Look around you. {who.He}'s somewhere right here."] },
  out: { any: ["{Who}? {Way}, out in the open. I saw {who.him} just now.", "{Who} is about. {Way}, last I looked."], gruff: ["{Way}. Walking about."] },
  // In a castle (castle-ways.js): {room} is where someone stands, "in the chapel, one floor up, in the keep", and {way} a route, "up two floors by the keep stair, then north through the keep".
  room: { any: ["You're {room}."], gruff: ["You're {room}. Anything else?"], shy: ["We're {room}. I had to learn it too."], jolly: ["You're {room}. I know, because I was here first."] },
  route: { any: ["{What}? Go {way}."], gruff: ["{Way}."], kind: ["Go {way}, dear."] },
  inside: { any: ["{What}? You're there already. Look around you."], gruff: ["You're in it."] },
  near: { any: ["{What}? It's on this floor, only a door or two away."], gruff: ["This floor. Next door or so."] },
  shut: { any: ["{What}? You can't get there yet. There's a ward shut across the way, by {ward}.", "Not until somebody opens the ward by {ward}. You can't get round it."], gruff: ["Can't. There's a ward shut by {ward}."] },
  post: { any: ["{Who}? You'll find {who.him} {room}."], gruff: ["{Who}'s {room}."] },
  lost: {
    any: ["Nobody knows. That's the trouble. {Who} went off toward {hide.place}, {hide.way}, and hasn't come back."],
    parent: ["If I knew that, I wouldn't be standing here. {who.He} went toward {hide.place}, {hide.way}. That's all I have."],
  },
}

// Nobody in this town or castle knows.
export const NOBODY = {
  any: ["I don't know, and I can't think who here would."], gruff: ["Don't know. Nobody here does."], proud: ["I don't know. Neither does anyone here, whatever they tell you."], shy: ["I don't know. I don't think anyone here does. Sorry."],
  boastful: ["Ask me anything else! Nobody here knows that one."], kind: ["I'm sorry, dear. I don't think any of us knows."], jolly: ["Not a clue! And I'm the clever one here, so that's all of us!"],
}

// Your sword is out.
export const SWORD = {
  proud: ["You will put that away before you address me."],
  gruff: ["Sword. Away. Then talk."],
  shy: ["Is that... could you put that away? Please? It's very pointy."],
  boastful: ["Put it away, friend. I'd hate to have to show you how it's used."],
  kind: ["Oh, please put that away. Nobody's going to hurt you here."],
  jolly: ["Lovely sword! Put it away, or I'll have to be brave, and I'm awful at it."],
}
export const SWORD_KEPT = {
  proud: ["Then we have nothing to say to each other."],
  gruff: ["Your choice."],
  shy: ["Then I'm going. I'm going now."],
  boastful: ["You're lucky I left mine at home. Goodbye!"],
  kind: ["Then I can't talk to you. I'm sorry."],
  jolly: ["Fair enough! I'll be over there. Far over there. Behind someone."],
}
