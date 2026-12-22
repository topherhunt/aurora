// What people say of an errand of yours: the message they'd send, the one you bring, how it went, and the child you found (talk/quests.js holds the errands themselves).
// Each record is raised as a lead is (leads.js), and the one for a message gets a reply for each way of saying it (Talk.errand). `ask` is the choice that brings it up on the open floor. {to} is who the message is for, {from} who sent it, {words} the message itself.
import { REGARD } from '../temper.js'

const MESSAGE = { file: 'src/v2/talk/quests.js', what: 'a message for someone who really lives in the next town over' }

export const ERRANDS = {
  askword: {
    title: 'Would you carry a message?',
    real: MESSAGE,
    ask: "I'll carry that message for you.",
    say: {
      any: [
        "Are you ever in {to.town}? I've word for {to}. {to.He}'s {bond}. It's only this: '{words}'",
        "You travel, and I don't. Would you take a message to {to}, in {to.town}? Just say: '{words}'",
      ],
      gruff: ["You go about. If you're in {to.town}, tell {to} this: '{words}' That's all of it.", "Message for {to}, in {to.town}. '{words}' Will you take it?"],
      shy: ["Sorry. If you're ever in {to.town}, could you tell {to} something? It's only: '{words}'", "Would you... no. Well. Would you tell {to} something for me, in {to.town}? '{words}'"],
      proud: ["I have a message that needs careful carrying. It's for {to}, in {to.town}. '{words}'", "You look able to remember four words together. Tell {to}, in {to.town}: '{words}'"],
      jolly: ["How's your memory? Mine's dreadful! Take this to {to} in {to.town} before I lose it: '{words}'", "You've got legs! Would they go to {to.town}? Tell {to} for me: '{words}'"],
    },
    replies: [
      { id: 'yes', say: "I'll tell {to}, word for word.", land: { any: 1 }, praise: 'helped', settles: true, good: ["Thank you. Word for word, mind. People always change something, and then there's trouble.", "You're good to do it. Say it just as I said it, and {to.he}'ll know it's from me."] },
      { id: 'way', say: "I'm not going that way.", land: { any: 0 }, flat: ["Then it'll keep. If you do end up there, come and ask me again.", "No matter. It has waited this long."] },
      { id: 'mean', say: 'What does it mean?', land: { any: 0, proud: -1, gruff: -1 }, flat: ["It means what it says. {to} will know.", "It's between me and {to}. It's nothing bad."], grudge: 'pried into a private message', bad: ["It means it's private.", "It means I'm asking you to carry it, not to read it."], sorry: "It was private. I shouldn't have asked." },
      { id: 'self', say: 'Carry your own messages.', land: { any: -1 }, grudge: 'told me to carry my own messages', gossip: 'refused', bad: ["I only asked. A no would have done.", "Well. I'll remember that when you want something."], sorry: 'You only asked a favour. I was rude.' },
    ],
  },

  bringword: {
    title: 'You bring a message',
    real: MESSAGE,
    ask: 'I have word for you from {from}.',
    say: {
      any: ["Word from {from}? I'd nearly given up on {from.him}. What did {from.he} say?", "From {from}, over in {from.town}? Go on, then. What is it?"],
      gruff: ["From {from}? Out with it.", "{from}. Well. What does {from.he} want?"],
      shy: ["Oh. From {from}? Is it bad? No, tell me. What did {from.he} say?", "For me? From {from}? What did {from.he} say?"],
    },
    good: ["That's {from}, all right. Thank you for carrying it so far, and for getting it right.", "Is that what {from.he} said? Good. That's good to know. Thank you.", "I've been waiting a long time to hear that. Thank you."],
    flat: ["That doesn't sound like {from}. Are you sure? Well, thank you for coming all this way.", "Really? That's not what I expected at all. I'll have to send back and ask.", "Hm. {from} must have been in an odd mood. Thank you, I suppose."],
  },

  ghostword: {
    title: 'You bring word from the dead',
    real: { file: 'src/v2/talk/ghost.js', what: 'a ghost in the old castle, who gives you a message for the last of its family' },
    ask: 'I have word for you from {from}.',
    say: { any: ["{from}? {from.He}'s been dead since long before I was born. You mean it, don't you? What did {from.he} say?", "That's a name from our family's old stories. You met {from.him}? In the castle? What did {from.he} say?"] },
    good: ["Nobody living could have told you to say that. Thank you. I mean it.", "Then {from.he} can rest. I think I can too. Thank you."],
    flat: ["I don't know what that means. But you went in there and came back to tell me. Thank you.", "Is that right? It doesn't sound like the stories. Thank you, all the same."],
  },

  wordback: {
    title: 'Your message arrived',
    real: MESSAGE,
    earns: REGARD.please, praise: 'helped',
    say: {
      any: ["{to} had my message, and you had it right to the word. Thank you.", "I've heard back from {to}. '{words}' You got every word of it there. Thank you."],
      gruff: ["{to} got my message. All of it, and in order. Good work."],
      jolly: ["You did it! {to} got it word for word! I've never once managed that myself!"],
    },
    replies: [
      { id: 'glad', say: 'I was glad to carry it.', land: { any: 1 }, good: ["I'll send you with all of them from now on. That's a compliment.", "Well, I'm glad I asked you."] },
      { id: 'hard', say: 'I said it over all the way there.', land: { any: 1, gruff: 0, proud: 0 }, good: ["All the way? Out loud? Oh, I like that.", "Did you? That's just what I'd have done."], flat: ["It worked, then.", "As one should."] },
      { id: 'owe', say: 'You owe me for that.', land: { any: -1, gruff: 0 }, flat: ["Fair. I do.", "I suppose I do. Don't make it a big one."], grudge: 'did me a favour and then held it over me', bad: ["I thought it was a favour. I see it was a bill.", "And there I was, thinking you'd done it to be kind."], sorry: "You owe me nothing. I'm sorry I said it." },
    ],
  },

  wordwrong: {
    title: 'Your message arrived, more or less',
    real: MESSAGE,
    say: {
      any: ["I heard from {to}. That's not what I asked you to say. I said: '{words}'", "{to} sent back to ask what on earth I meant. What I meant was: '{words}'"],
      gruff: ["You told {to} wrong. It was: '{words}'"],
      jolly: ["What did you say to {to}? {to.He}'s very confused! It was: '{words}'", "Well, that message grew legs on the way! It was: '{words}'"],
    },
    replies: [
      { id: 'sorry', say: 'I muddled it. I am sorry.', land: { any: 1 }, good: ["It's all right. I've put it straight. Thank you for owning up.", "It happens. No harm done. {to} and I had a laugh over it in the end."] },
      { id: 'long', say: "It's a long way to remember.", land: { any: 0, jolly: 1 }, good: ["It is! I'd have forgotten my own name halfway!", "Ha! It is, at that."], flat: ["I suppose it is. I've put it right now.", "That's true. I should have kept it shorter."] },
      { id: 'close', say: 'It was close enough.', land: { any: -1, jolly: 0 }, flat: ["Close enough to be funny, anyway.", "It had some of the same words in it. I'll say that for you."], grudge: 'got my message wrong and said it was close enough', gossip: 'wouldnt', bad: ["It was the wrong message. There's no close enough.", "If I'd wanted something close to it, I'd have said that instead."], sorry: "I got your message wrong. I'm sorry." },
    ],
  },

  childback: {
    title: 'You found the child',
    real: { file: 'src/v2/render/wisps.js', what: 'the child you found, who is home again' },
    earns: REGARD.rare, praise: 'brought',
    say: {
      any: ["{child}'s home! He told me you came for him. In the dark, all that way. I don't know how to thank you.", "You found him. You found my {child}. He's home, and he's eaten everything in the house. Thank you."],
      gruff: ["{child}'s home. That was you. Thank you. I don't say that much.", "You found my boy. I won't forget it."],
      proud: ["You brought {child} home. I asked for help once in my life, and you were who I asked. Thank you."],
      shy: ["He's home. {child}. You found him. I had a whole thing to say, and it's gone. Thank you."],
    },
    replies: [
      { id: 'brave', say: 'He was very brave.', land: { any: 1 }, good: ["Was he? He'll be unbearable about it. Good. Let him be.", "He said the same about you."] },
      { id: 'safe', say: "I'm just glad he's safe.", land: { any: 1 }, good: ["So am I. I keep looking round to check on him.", "You're a good person. He said so too, and he's hard to please."] },
      { id: 'watch', say: 'Keep a closer eye on him.', land: { any: -1, gruff: 0 }, flat: ["I will. You can be sure of it.", "Both eyes. And a bell on him, if he'll stand for it."], grudge: 'told me to keep a closer eye on my own boy', bad: ["Don't you think I've been telling myself that all day?", "I had that coming. It still hurt."], sorry: "You're a good parent. I spoke badly." },
    ],
  },
}
