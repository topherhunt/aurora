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
    proud: ["You're bleeding. Do it away from me, please, and tell me what you want.", "You appear to be injured. I'd see to that before you do anything else."],
    gruff: ["You're bleeding. Eat something.", "Something bit you. Eat. Then talk."],
    shy: ["Oh! You're hurt. You should... a carrot helps. Any food. Please eat something.", "Is that... is that blood? Is it yours? You should have something to eat. Please."],
    boastful: ["You call that a wound? Sorry. Habit. Eat something, you look dreadful.", "I've had worse from a hedge! But do eat something. You've gone a funny colour."],
    kind: ["You're hurt! Eat something, please, before you say another word.", "Oh, look at the state of you. Food first, dear, and then you can tell me."],
    jolly: ["You're leaking! Get some food in you before there's none of you left.", "What happened? Did you win? You don't look as if you won! Eat something!"],
  },
  rain: {
    proud: ["I am standing in the rain for you. Make it worth the wet.", "I don't mind the rain. I mind waiting in it. Yes?"],
    gruff: ["It's raining. Talk fast.", "Wet. What is it?"],
    shy: ["Hello. It's, um. It's very wet, isn't it?", "Oh, hello. I was only watching the rain. It's all right if you don't mind being wet."],
    boastful: ["Rain! It only started because I went outside. It does that.", "They all run in from a bit of rain. Not me. Look at me. Soaked."],
    kind: ["You're soaked through! Come and talk where it's drier, next time.", "Hello, dear. You'll catch your death out here. So will I, I suppose."],
    jolly: ["Lovely day for it! If you're a frog.", "I washed my shirt this morning, and now it's being washed again! While I'm in it!"],
  },
  snow: {
    proud: ["Snow on my shoulders and a stranger at my elbow. Yes?", "You've chosen the snow to come and talk in. Very well. I'm listening."],
    gruff: ["Cold. What is it?", "Snowing. Be quick."],
    shy: ["Hello. I like the snow. It's quiet. Sorry, you were going to say something.", "Hello. Everything sounds softer in the snow, doesn't it? Even me."],
    boastful: ["Cold? I hadn't noticed. I never do.", "Snow? This? I've sneezed harder than this."],
    kind: ["Look at you, all over snow. Are your hands warm?", "Stamp your feet, dear, that's it. Have you eaten something warm?"],
    jolly: ["Snow! At last, something to blame for my nose.", "I put my tongue out for a snowflake, and I got a beetle! In this weather! What are the odds?"],
  },
  night: {
    proud: ["At this hour? It had better be interesting.", "Decent people are in bed. So here we both are. What is it?"],
    gruff: ["It's night. Why are you like this.", "It's dark. Say it, and go to bed."],
    shy: ["Oh! You made me jump. It's so dark.", "Who's... oh, it's you. Good. I was hoping it was somebody."],
    boastful: ["Out after dark! Brave. I do it all the time.", "Can't sleep? Nor me. It's hard to switch all this off."],
    kind: ["It's late, dear. Is something wrong?", "Shouldn't you be in bed? Shouldn't I? Never mind. What is it, dear?"],
    jolly: ["Creeping about at night! Are you a thief, or only popular?", "Who goes there? I've always wanted to say that! What can I do for you?"],
  },
}

// You walk up to people you have just listened in on: `you` when it was about you.
export const OVERHEARD = {
  you: {
    proud: ["You heard that. Well. I'd have said it to your face.", "Yes, it was about you. You may take it as a compliment that we bothered."],
    gruff: ["Heard that, did you. Good. Saves time.", "It was about you. Now you know."],
    shy: ["Oh no. How long were you standing there?", "You heard? All of it? Some of it was nice. Did you hear the nice part?"],
    boastful: ["We were just talking about you! Not as much as we talk about me.", "You're famous! I'd know. It's tiring, isn't it?"],
    kind: ["Oh! You heard. I'm sorry. We shouldn't talk about people.", "We were only talking about you, dear. I should have said it to you instead."],
    jolly: ["Speak of the traveller, and up they pop! We only said the true parts.", "Ah! It's you! We were just getting to the good part, and now we can't!"],
  },
  other: {
    proud: ["That was a private conversation. In a public street, I grant you.", "We were speaking. You were standing there. I suppose you may as well join us."],
    gruff: ["Listening, were you. What do you want?", "Heard enough? Good. What?"],
    shy: ["Oh. Were we loud? Sorry.", "Oh! I didn't see you. It wasn't anything. We were only talking."],
    boastful: ["Listening in? I don't blame you. I'd listen to me.", "You came for the story! Everybody does. You've missed the best of it."],
    kind: ["Hello! Did you want to join in?", "Come closer, dear, you'll hear better. What is it?"],
    jolly: ["Ears like that, you should be paid for them! What is it?", "Don't mind us! We're only putting the world right. We'd got as far as breakfast."],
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
  shy: ["You can buy something. Just... put the coins there. And stand back. Please.", "I'll sell you things. I have to. But I'm going to look at the wall while I do it."],
  boastful: ["I'd sell to a mud puddle if it had coins. Today, apparently, I shall.", "You may buy from the best. You may not chat with the best."],
  kind: ["I'll serve you. I'd serve anyone. Don't take it for forgiveness.", "You need things, and I sell them. Let's leave it at that today."],
  jolly: ["Shop's open. The jokes are not. What do you want?", "Coins there, goods here, and not one funny word from me. That's how cross I am."],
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
  proud: ["That is not a thing I hand to strangers. Show me you're worth telling.", "I know the answer. I do not yet know you."],
  gruff: ["Don't know you well enough for that one.", "I know. Not telling. Not yet."],
  shy: ["Oh. I do know, but... it's a bit much, for someone I've only just met. Maybe later.", "I... I'd get in trouble, I think. If you came by more often, maybe I'd feel braver."],
  boastful: ["Ah, now that is one of the good ones. I keep those for my friends.", "I could tell you. I could. But then you'd know it, and where would that leave me?"],
  kind: ["I'd rather know you a little better first, dear. People get hurt with that sort of thing.", "That's one for friends, dear. We're nearly there. Come and talk to me again."],
  jolly: ["Ooh, no. That one's for people who've laughed at three of my jokes. You're behind.", "Ha! No! You'll have to butter me up a good deal more than that!"],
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
    proud: ["Out. Through the door, and you may close it behind you.", "You will leave my house. I shall not say it a second time."],
    gruff: ["OUT.", "Door. Now."],
    shy: ["Please get out of my house. Please. Now.", "No. No, this is my house. You have to go. I'm sorry. No, I'm not sorry. Go."],
    boastful: ["I've thrown bigger things than you through that door. Out!", "Out! I've a door, and I know how to use it!"],
    kind: ["You need to leave. I mean it. Out you go.", "Not in my house. Go home, and come back when you're kinder."],
    jolly: ["Door's behind you. I'd make a joke, but you'd stay for it. Out!", "Out you go! Take the smell with you!"],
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
  proud: ["You came back to say that? That took some spine. Very well.", "I did not expect that. I find I'm glad of it. We'll say no more."],
  gruff: ["Hm. Right. Said and done.", "Took you long enough. Fine."],
  shy: ["You remembered? I thought I was the only one still thinking about it.", "Oh. Thank you. I'd rather not be cross. I'm no good at it."],
  boastful: ["An apology, delivered in person! I shall tell people. Kindly.", "Forgiven! I'm very good at forgiving. Ask anybody I've had to."],
  kind: ["Thank you. I'd been hoping you were better than that.", "That can't have been easy to say. Come here. It's done with."],
  jolly: ["Look at that, it can say sorry! Come on, then, clean slate. Cleanish.", "Sorry? You? Quick, somebody write it down! All right. We're friends again."],
}
export const LATE_SORRY_NO = {
  proud: ["Pretty words. I'll wait and see if there's anything behind them.", "I heard you. I am not finished being angry. I'll let you know."],
  gruff: ["Words. Show me.", "Not yet."],
  shy: ["I heard you. I just need a bit longer.", "That's... thank you. It still hurts, though. Is that all right?"],
  boastful: ["I've had better apologies from doors. Go away and practise.", "Is that it? I'd put more into it than that. I'd have knelt."],
  kind: ["I hear you, and I'll try. I'm not there yet.", "I'm glad you said it. Give me a day or two to believe it."],
  jolly: ["Hm. Seven out of ten. Come back with a better one.", "Nearly! Nearly had me! Give it another go tomorrow."],
}

// A father whose boy is missing has no room for anything else.
export const WORRIED = ["I can't think about that now. I'm sorry. He's out there on his own.", "Ask me when he's home. Ask me anything, when he's home.", "What? I didn't hear you. I was listening for him."]

export const WARN = {
  proud: ["One more question. Then I have work to do.", "You may ask one thing more. Choose it well."],
  gruff: ["One more. Then I'm off.", "Last one. Go."],
  shy: ["I should get on, soon. Um. One more is all right.", "I think I've got about one more answer in me. Is that all right?"],
  boastful: ["One more, then I must go. People will be wondering where I am.", "Time for one more! Make it about me, if you're stuck."],
  kind: ["I'll have to get on in a moment, dear. Was there one last thing?", "I mustn't be much longer, dear. What else did you want to ask?"],
  jolly: ["One more, then I must be off before my feet take root!", "One more! And make it a good one, I've got to live on it all day!"],
}
export const LEAVE = {
  proud: ["That was the one. Good day to you.", "I have given you a good deal of my day. Use it well."],
  gruff: ["Right. Work.", "Done talking. Bye."],
  shy: ["I'd better go. This was nice, though.", "I think I've run out of words for today. Sorry. Bye."],
  boastful: ["Duty calls! It calls me by name. Come and find me again.", "That's all you get for nothing! More tomorrow!"],
  kind: ["I must get on. Come and find me later, if you like.", "Look at the time. Take care of yourself, won't you?"],
  jolly: ["And that's me! Come back and bother me later.", "Off I go, before I say something clever and ruin it!"],
}

export const BYE = {
  cold: {
    proud: ["Finally.", "You may go. I had already stopped listening."], gruff: ["Good.", "Go, then."], shy: ["Oh, good. I mean... goodbye.", "All right. Bye. Um. You needn't hurry back."],
    boastful: ["Leaving? Best thing you've said yet.", "Off you go! I'll manage! I always do!"], kind: ["Goodbye. Think about what I said.", "Go on, then. I hope tomorrow's a better one for both of us."], jolly: ["Mind the door. And the step. And your tongue.", "Bye! I'd wave, but I'd have to mean it!"],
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
    any: ["{What}? {Way}. Look for {look}.", "{Way}. You'll see {look}, and that's {what}."],
    proud: ["{What} is {way}. You want {look}. You can't miss it, though people do."],
    gruff: ["{Way}. {Look}."],
    shy: ["{What}? It's {way}, I think. No, it is. Look for {look}."],
    boastful: ["{Way}. I could find {what} with a sack on my head. You should look for {look}."],
    kind: ["{What}? It's {way}, dear. You'll see {look}."],
    jolly: ["{What}! {Way}. Walk until you see {look}, then stop walking. That's the hard part."],
  },
  person: {
    any: ["{Who} will be at {at} now, {way}.", "{Who}? Try {at}, {way}."],
    proud: ["At this hour? {Who} is at {at}, {way}."],
    gruff: ["{At}. {Way}."],
    shy: ["{Who}? At {at}, I should think. That's {way}."],
    boastful: ["{Who}! At {at}, {way}. Say you know me. It can't hurt."],
    kind: ["You'll find {who} at {at}, {way}. Say hello from me."],
    jolly: ["{Who} is at {at}, {way}. Tell {who.him} I said something rude."],
  },
  road: { any: ["{Who}? Out on the road between here and {next}. That's {next.way}. Try the fire, of an evening.", "{Who} walks the road from here to {next}. That's {next.way}. By evening there's a fire, and that's where you'll find {who.him}."] },
  here: { any: ["{Who}? Look around you. {who.He}'s somewhere right here.", "{Who}'s right here with us. Turn round slowly.", "You're looking for {who}? {who.He}'s here. Try behind you."] },
  out: { any: ["{Who}? {Way}, out in the open. I saw {who.him} just now.", "{Who} is about. {Way}, last I looked."], gruff: ["{Way}. Walking about."] },
  // In a castle (castle-ways.js): {room} is where someone stands, "in the chapel, one floor up, in the keep", and {way} a route, "up two floors by the keep stair, then north through the keep".
  room: { any: ["You're {room}.", "This? You're {room}."], gruff: ["You're {room}. Anything else?"], shy: ["We're {room}. I had to learn it too."], jolly: ["You're {room}. I know, because I was here first."] },
  route: { any: ["{What}? Go {way}.", "For {what}, go {way}."], gruff: ["{Way}."], kind: ["Go {way}, dear."] },
  inside: { any: ["{What}? You're there already. Look around you.", "You're standing in it. This is {what}."], gruff: ["You're in it."] },
  near: { any: ["{What}? It's on this floor, only a door or two away.", "You're nearly there. {What} is on this same floor, a door or so along."], gruff: ["This floor. Next door or so."] },
  shut: { any: ["{What}? You can't get there yet. There's a ward shut across the way, by {ward}.", "Not until somebody opens the ward by {ward}. You can't get round it."], gruff: ["Can't. There's a ward shut by {ward}."] },
  // A runebook she can get to now (castle-ways.js bookHint): {where} is "on top of the south tower, five floors up", out of doors, or "in the keep, one floor up from the court".
  book: {
    roof: {
      any: ["There's one you can get to, {where}. It's outside, with nothing over it but sky.", "Go up and out. There's one floating {where}."],
      proud: ["One floats {where}, out in the open. I'm told the view is good too."],
      gruff: ["{Where}. Outside. Windy."],
      shy: ["There's one {where}. Outside, I mean. Do mind the edge."],
      boastful: ["{Where}, out under the sky. I'd fetch it myself, but I'd only make it look easy."],
      kind: ["There's one {where}, dear. It's out in the wind, so hold on to something."],
      jolly: ["{Where}! Nothing up there but a book and a great deal of weather."],
    },
    room: {
      any: ["There's one you can get to, {where}. It's indoors. I couldn't tell you which room.", "Look indoors, {where}. One of the rooms there has a book floating in it."],
      proud: ["There is one {where}. It's indoors, and quite dry."],
      gruff: ["Indoors. {Where}."],
      shy: ["I think there's one {where}. No, there is. It's inside, in one of the rooms."],
      boastful: ["{Where}, indoors. I could find it with my eyes shut. You should keep yours open."],
      kind: ["There's one {where}, dear. It's indoors, so you'll keep dry."],
      jolly: ["{Where}! It's indoors. A book with a roof over it, the lucky thing."],
    },
    near: { any: ["There's one very close by, {where}. You're on the right floor. Look for the glow.", "You're nearly on top of one. It's {where}, on this same floor."], gruff: ["This floor. {Where}. Look round."] },
  },
  post: { any: ["{Who}? You'll find {who.him} {room}.", "{Who} is {room}, this time of day."], gruff: ["{Who}'s {room}."] },
  lost: {
    any: ["Nobody knows. That's the trouble. {Who} went off toward {hide.place}, {hide.way}, and hasn't come back.", "If we knew, we'd have him home. {Who} was heading for {hide.place}, {hide.way}."],
    parent: ["If I knew that, I wouldn't be standing here. {who.He} went toward {hide.place}, {hide.way}. That's all I have.", "{who.He} was going toward {hide.place}, {hide.way}. That's the last anyone saw. Please, just look."],
  },
}

// Nobody in this town or castle knows.
export const NOBODY = {
  any: ["I don't know, and I can't think who here would.", "That's a good question. I hope somebody has a good answer. I haven't.", "You've got me there. I don't know who you'd ask."], gruff: ["Don't know. Nobody here does."], proud: ["I don't know. Neither does anyone here, whatever they tell you."], shy: ["I don't know. I don't think anyone here does. Sorry."],
  boastful: ["Ask me anything else! Nobody here knows that one."], kind: ["I'm sorry, dear. I don't think any of us knows."], jolly: ["Not a clue! And I'm the clever one here, so that's all of us!"],
}

// Your sword is out.
export const SWORD = {
  proud: ["You will put that away before you address me.", "I do not converse with blades. Sheathe it."],
  gruff: ["Sword. Away. Then talk.", "Put it down. I'm not a log."],
  shy: ["Is that... could you put that away? Please? It's very pointy.", "Please don't point that at... at anything. Could you put it away?"],
  boastful: ["Put it away, friend. I'd hate to have to show you how it's used.", "A sword! Is that for me? Put it away. You'd only embarrass yourself."],
  kind: ["Oh, please put that away. Nobody's going to hurt you here.", "You don't need that with me, dear. Put it away, and we'll talk."],
  jolly: ["Lovely sword! Put it away, or I'll have to be brave, and I'm awful at it.", "Is that a sword, or are you very pleased with yourself? Away with it!"],
}
export const SWORD_KEPT = {
  proud: ["Then we have nothing to say to each other.", "Then keep it, and keep your distance."],
  gruff: ["Your choice.", "No, then."],
  shy: ["Then I'm going. I'm going now.", "I can't. Not with that out. Bye."],
  boastful: ["You're lucky I left mine at home. Goodbye!", "I could have you on your back in a blink. I'm choosing not to. I'm leaving, very bravely."],
  kind: ["Then I can't talk to you. I'm sorry.", "I don't talk to swords, dear. Come back without it."],
  jolly: ["Fair enough! I'll be over there. Far over there. Behind someone.", "You keep the sword, and I'll keep my insides! Bye!"],
}
