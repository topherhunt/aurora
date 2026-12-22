# Dialogue sampler

Written by `node scripts/dialogue-sampler.mjs` from the dialogue book, so rerun it rather than edit it. Rules and reasons: `design/51-dialogue.md`.

**How to read it.** Each scene is one person in a real town. Under each thing you can say is every line they might answer with, of which you hear one. The person's temperament picks the pool, so the same choice with a different neighbour gets different lines. *Pleases* and *insults* are how a choice lands on this person; the game never shows you that.

## Scenes

### The fox at the fence

Gunnhild, a shy farmer, in Mirevik. A kind stranger stops you about someone whose supper is ready.

- **They say one of 3:**
  - "Um, sorry. This is silly. There's a fox who visits me. Red as a rusty nail. You haven't... seen him, have you?"
  - "There's a fox that sits by my fence every evening. Red as a rusty nail, terribly good manners. I call him Bertil. Have you seen him?"
  - "You've come in off the hills. Did you pass a fox? Red as a rusty nail. He's called Bertil, and his supper is all ready for him."
- **You:** "I haven't seen a fox today."
  - **They say one of 2:**
    - "Ah, well. He'll turn up. He always does, when there's fish."
    - "No? He'll be along. He's never missed a supper yet."
  - **You:** "Will he take a fish from anyone?"
    - **They say one of 2:**
      - "Any fox will, if you hold it out and keep still. Feed one and it may follow you home."
      - "Fish, or a crab. Carrots, never. He looked at mine as if I'd handed him a boot."
  - **You:** "What do farmers worry about?" *(pleases)*
    - **They say one of 3:**
      - "Rain. Then no rain. Then whether I left the gate open."
      - "Frost, before anything's ready. I get up in the night and look at the sky, as if that helps."
      - "Whether anyone will want pumpkins. Then they do, and I worry there won't be enough."
  - Also open: "Where is...", "Tell me about...", "I have something for you...", "Goodbye."
- **You:** "It's a fox. You should chase it off." *(insults)*
  - **They say one of 2:**
    - "Chase him off! He waits to be asked before he takes a fish. Do you?"
    - "Off? He's better company than you are, and he's only said two things all year."
  - **They say one of 3:**
    - "I... I have to go. Don't follow me."
    - "I should never have come over. Goodbye."
    - "I knew it. I knew I shouldn't talk to people."
  - *(the talk is over: walked)*
- **You:** "I'll watch. Red as a rusty nail?" *(pleases)*
  - **They say one of 2:**
    - "That's him! Oh, thank you. If you hold out a fish, he'll come right up to you."
    - "Yes! You were listening. Nobody listens about the fox."
  - **You:** "How do you teach a fox to sit?"
    - **They say one of 2:**
      - "You don't. You sit, with a fish, for a very long time, and he decides you're harmless."
      - "Hold the fish out and keep still. If you grab, he's gone. If you wait, he's yours."
  - **You:** "Will he take a fish from anyone?"
    - **They say one of 2:**
      - "Any fox will, if you hold it out and keep still. Feed one and it may follow you home."
      - "Fish, or a crab. Carrots, never. He looked at mine as if I'd handed him a boot."
  - Also open: "Where is...", "Tell me about...", "I have something for you...", "Goodbye."
- **You:** "I'll watch for him. All white?"
  - **They say one of 2:**
    - "No, dear, red as a rusty nail. Not that it matters. You'd know him by the way he waits."
    - "Red as a rusty nail. I did just say. Never mind, there's only the one who says please."
  - **You:** "How do you teach a fox to sit?"
    - **They say one of 2:**
      - "You don't. You sit, with a fish, for a very long time, and he decides you're harmless."
      - "Hold the fish out and keep still. If you grab, he's gone. If you wait, he's yours."
  - **You:** "What do farmers worry about?" *(pleases)*
    - **They say one of 3:**
      - "Rain. Then no rain. Then whether I left the gate open."
      - "Frost, before anything's ready. I get up in the night and look at the sky, as if that helps."
      - "Whether anyone will want pumpkins. Then they do, and I worry there won't be enough."
  - Also open: "Where is...", "Tell me about...", "I have something for you...", "Goodbye."

### A face in the pumpkin patch

Gunnhild, a shy farmer, in Mirevik. Somebody has been at the crop with a knife.

- **They say one of 2:**
  - "Somebody has carved a face into one of my pumpkins. I wouldn't mind, but it looks like me."
  - "One of my pumpkins has a face. It hadn't when I grew it. That wasn't you, was it?"
- **You:** "Who around here owns a small knife?" *(pleases)*
  - **They say one of 2:**
    - "Now that's a clever question. Nobody. We've no smith in Mirevik. So somebody walked a long way to be rude to a pumpkin."
    - "Nobody here! There's no smith in Mirevik to buy one from. It's a stranger's knife, then. I knew it. It had a stranger's grin."
  - **You:** "Will you throw it away?"
    - **They say one of 2:**
      - "Certainly not. I mean to put a light in it. It'll be the best company I've had in weeks."
      - "Throw it out? With that face? It'd haunt me. No, I'll light it."
  - **You:** "How are the pumpkins this year?" *(pleases)*
    - **They say one of 3:**
      - "Fat and orange and pleased with themselves. Thank you for asking. Nobody asks after the pumpkins."
      - "There's one I can't get my arms round. I've tried. I say good night to it."
      - "Better than last year. Last year we had one, and we took turns looking at it."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "It wasn't me."
  - **They say one of 2:**
    - "No, I don't suppose it was. You've no pumpkin on your boots."
    - "Hm. That's what the pumpkin said."
  - **You:** "What do farmers worry about?" *(pleases)*
    - **They say one of 3:**
      - "Rain. Then no rain. Then whether I left the gate open."
      - "Frost, before anything's ready. I get up in the night and look at the sky, as if that helps."
      - "Whether anyone will want pumpkins. Then they do, and I worry there won't be enough."
  - **You:** "How are the pumpkins this year?" *(pleases)*
    - **They say one of 3:**
      - "Fat and orange and pleased with themselves. Thank you for asking. Nobody asks after the pumpkins."
      - "There's one I can't get my arms round. I've tried. I say good night to it."
      - "Better than last year. Last year we had one, and we took turns looking at it."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "If it looks like you, it's handsome." *(pleases)*
  - **They say one of 2:**
    - "Ha! Get away with you. It does have my chin."
    - "Oh, you! I'll put a hat on it, then, and send it to do the hoeing."
  - **You:** "Will you throw it away?"
    - **They say one of 2:**
      - "Certainly not. I mean to put a light in it. It'll be the best company I've had in weeks."
      - "Throw it out? With that face? It'd haunt me. No, I'll light it."
  - **You:** "How are the pumpkins this year?" *(pleases)*
    - **They say one of 3:**
      - "Fat and orange and pleased with themselves. Thank you for asking. Nobody asks after the pumpkins."
      - "There's one I can't get my arms round. I've tried. I say good night to it."
      - "Better than last year. Last year we had one, and we took turns looking at it."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "It's a pumpkin. We have real problems." *(insults)*
  - **They say one of 2:**
    - "I grew it from a seed. What have you grown?"
    - "It's what I have. I'm sorry it isn't a dragon."
  - **They say one of 2:**
    - "Why would you say that?"
    - "That was... did you mean that?"
  - **You:** "I spoke before I thought. I'm sorry."
    - **They say one of 2:**
      - "Oh. Thank you. Most people don't bother."
      - "It's all right. I think. Yes."
  - **You:** "You grew it from a seed. I'm sorry."
    - **They say one of 2:**
      - "Oh. Thank you. Most people don't bother."
      - "It's all right. I think. Yes."
  - **You:** "I think you're making too much of it."
    - **They say one of 3:**
      - "I... I have to go. Don't follow me."
      - "I should never have come over. Goodbye."
      - "I knew it. I knew I shouldn't talk to people."
    - *(the talk is over: walked)*
  - **You:** "I take it back. I'm sorry."
    - **They say one of 2:**
      - "Oh. Thank you. Most people don't bother."
      - "It's all right. I think. Yes."

### The skald's dragon

Sten, a boastful skald, in Mirevik. He is boasting, he knows it, and he is watching your face.

- **They say one of 2:**
  - "I wrestled a dragon once. Twice, in fact. The second time, it asked for me by name."
  - "You'll want to stand back. I once stared at a dragon until it apologized, and I've not fully got my eyes back under control."
- **You:** "That's quite a story."
  - **They say one of 2:**
    - "It is, isn't it? And that's the short one."
    - "Quite a story! Hm. I've had warmer reviews."
  - **You:** "But what do you know about dragons?"
    - **They say one of 2:**
      - "Truly? They roost on the high peaks, two to a nest, with an egg and coins and gems. And I'd not go near one for a song."
      - "Straight, then. If one comes down near town, run where everyone else is running. That's all of my wisdom that's any use."
  - **You:** "How do you remember them all?" *(pleases)*
    - **They say one of 3:**
      - "I walk while I learn them. There's a verse for every bend in the road. If they move the road, I'm finished."
      - "The tune remembers. I just hold on to it."
      - "I don't. I remember the start and the end, and I run between them very fast."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "That never happened." *(insults)*
  - **They say one of 2:**
    - "Never happened? I have a scar! I won't show you where. You'd only doubt that as well."
    - "You weren't there. I was there. The dragon was there. That's two against one."
  - **They say one of 2:**
    - "I'll give you one chance to take that back. I'm famous for it."
    - "Go on. I've time to be apologized to."
  - **You:** "I should have asked. How did it end?"
    - **They say one of 2:**
      - "Forgiven! I'm very good at forgiving. Possibly the best."
      - "There! Was that so hard? It would be, for some."
  - **You:** "You've a right to be angry. I was wrong."
    - **They say one of 2:**
      - "Forgiven! I'm very good at forgiving. Possibly the best."
      - "There! Was that so hard? It would be, for some."
  - **You:** "I think you're making too much of it."
    - **They say one of 3:**
      - "You've just lost the finest company in Mirevik. Think about that tonight."
      - "I walk away from few fights. This one's beneath me."
      - "I'm leaving, and you'll notice how well I do it."
    - *(the talk is over: walked)*
  - **You:** "I was dropped on my head as a baby."
    - **They say one of 3:**
      - "You've just lost the finest company in Mirevik. Think about that tonight."
      - "I walk away from few fights. This one's beneath me."
      - "I'm leaving, and you'll notice how well I do it."
    - *(the talk is over: walked)*
- **You:** "What did you do?" *(pleases)*
  - **They say one of 2:**
    - "What could I do? I bowed. It bowed. We knocked over a mountain between us. There used to be two over there."
    - "I said I was busy. It waited. That's respect, that is. It waited all winter."
  - **You:** "Do you have anything to show for it?"
    - **They say one of 2:**
      - "Only my good looks. The dragon got everything else."
      - "I had a tooth of its as long as my arm. I gave it back. It looked silly without it."
  - **You:** "But what do you know about dragons?"
    - **They say one of 2:**
      - "Truly? They roost on the high peaks, two to a nest, with an egg and coins and gems. And I'd not go near one for a song."
      - "Straight, then. If one comes down near town, run where everyone else is running. That's all of my wisdom that's any use."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "Were you not afraid?" *(pleases)*
  - **They say one of 2:**
    - "Afraid? I was terrified. For the dragon."
    - "Only at the start, the middle and the end. The rest of it I was magnificent."
  - **You:** "Do you have anything to show for it?"
    - **They say one of 2:**
      - "Only my good looks. The dragon got everything else."
      - "I had a tooth of its as long as my arm. I gave it back. It looked silly without it."
  - **You:** "But what do you know about dragons?"
    - **They say one of 2:**
      - "Truly? They roost on the high peaks, two to a nest, with an egg and coins and gems. And I'd not go near one for a song."
      - "Straight, then. If one comes down near town, run where everyone else is running. That's all of my wisdom that's any use."
  - Also open: "Where is...", "Tell me about...", "Goodbye."

### The dragon came down

Eirik, a shy miner, in Mirevik. Nobody is quite themselves yet.

- **They say one of 3:**
  - "Did you see it? I hid. I'm still a bit hidden, really. Is it gone?"
  - "Did you see it? The dragon? It came down just outside town, and I ran until I ran out of town."
  - "I haven't stopped shaking. A dragon, right there. Did you see it come down?"
- **You:** "I saw it. Are you all right?" *(pleases)*
  - **They say one of 2:**
    - "I am now. Thank you for asking. Everybody else only wants to talk about how big it was."
    - "I think so. I've counted, and I have all my arms."
  - **You:** "Will it come back?"
    - **They say one of 2:**
      - "They nest up on the peaks, in twos. When they're hungry, they look down here. So, yes."
      - "Someday. If it does, run where everybody's running. Don't stop to be clever."
  - **You:** "Can anyone fight one?"
    - **They say one of 2:**
      - "With a sword and a shield, and more stomach than I have. Any smith sells the first two."
      - "They say so. A hard swing, and a shield up in front of you. They say it leaves gems where it falls. I'd leave them there."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "I missed it. What happened?"
  - **They say one of 2:**
    - "It came down, it looked at us, we ran. That was most of it."
    - "Out of the sky, and down. There's no more to it than that, but there was a lot of it."
  - **You:** "Will it come back?"
    - **They say one of 2:**
      - "They nest up on the peaks, in twos. When they're hungry, they look down here. So, yes."
      - "Someday. If it does, run where everybody's running. Don't stop to be clever."
  - **You:** "Can anyone fight one?"
    - **They say one of 2:**
      - "With a sword and a shield, and more stomach than I have. Any smith sells the first two."
      - "They say so. A hard swing, and a shield up in front of you. They say it leaves gems where it falls. I'd leave them there."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "I ran too. I may have screamed." *(pleases)*
  - **They say one of 2:**
    - "Ha! That was you? It was a fine scream. It got me moving."
    - "Oh, good. I thought it was only me."
  - **You:** "Will it come back?"
    - **They say one of 2:**
      - "They nest up on the peaks, in twos. When they're hungry, they look down here. So, yes."
      - "Someday. If it does, run where everybody's running. Don't stop to be clever."
  - **You:** "Can anyone fight one?"
    - **They say one of 2:**
      - "With a sword and a shield, and more stomach than I have. Any smith sells the first two."
      - "They say so. A hard swing, and a shield up in front of you. They say it leaves gems where it falls. I'd leave them there."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "You ran? From one dragon?" *(insults)*
  - **They say one of 2:**
    - "From one dragon. How many do you wait for?"
    - "It breathes fire. I'm made of meat. I did the sums."
  - **They say one of 2:**
    - "Why would you say that?"
    - "That was... did you mean that?"
  - **You:** "I spoke before I thought. I'm sorry."
    - **They say one of 2:**
      - "Oh. Thank you. Most people don't bother."
      - "It's all right. I think. Yes."
  - **You:** "I'd have run too. I was frightened."
    - **They say one of 2:**
      - "Oh. Thank you. Most people don't bother."
      - "It's all right. I think. Yes."
  - **You:** "I think you're making too much of it."
    - **They say one of 3:**
      - "I... I have to go. Don't follow me."
      - "I should never have come over. Goodbye."
      - "I knew it. I knew I shouldn't talk to people."
    - *(the talk is over: walked)*
  - **You:** "I take it back. I'm sorry."
    - **They say one of 2:**
      - "Oh. Thank you. Most people don't bother."
      - "It's all right. I think. Yes."

### In the lord's rooms

Guard Wulf, a gruff sentry, in Hawry. You are somewhere you should not be.

- **They say one of 3:**
  - "Lord's rooms. You're not the lord. Talk."
  - "These are the lord's own rooms. Tell me why you're in them."
  - "You. These rooms are private. Explain yourself, and slowly."
- **You:** "I'm looking for the dungeon key." *(pleases)*
  - **They say one of 2:**
    - "Huh. The truth. In here. Well, you and everyone else. He hid it, and then forgot where."
    - "Ha. At least you say so. If you find it, tell the lord. He's too proud to ask, and it's been days."
  - **You:** "Where would he have hidden it?"
    - **They say one of 2:**
      - "The great hall, I'd say. He can't remember. He was very pleased with himself at the time."
      - "He told us it was a place nobody would think of. I'd think of the great hall. But I didn't say so."
  - **You:** "What's in the dungeon?"
    - **They say one of 2:**
      - "A chest. And the dark. I don't go down there. I'm paid to stand up here."
      - "A locked chest, and stairs. Take a light. Don't ask me to hold it."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "I'm the new chambermaid." *(insults)*
  - **They say one of 2:**
    - "Do I look stupid? Think before you answer that one."
    - "I know the chambermaids. They knock."
  - **They say one of 3:**
    - "We're done."
    - "Right. That's me gone."
    - "Go boil your head."
  - *(the talk is over: walked)*
- **You:** "I opened a ward, and it led here."
  - **They say one of 2:**
    - "You opened a ward? Hm. Then you're more use than most of us. Don't touch anything."
    - "The wards. Right. Go on through, then. Hands where I can see them."
  - **You:** "How do the wards open?"
    - **They say one of 2:**
      - "There are books floating about, with three signs in each. Draw those at the ward's gem. I had to have it explained to me twice."
      - "Three signs, from one of the floating books. Any book opens any ward, but only one. So don't waste them."
  - **You:** "When does your watch end?" *(pleases)*
    - **They say one of 3:**
      - "When the next one comes. He's always a bit late, and he always says that it's the stairs."
      - "Soon. It's been 'soon' for some time."
      - "At the bell. Then I'll go in, take off my boots, and not stand anywhere."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "Do you know who I am?" *(insults)*
  - **They say one of 2:**
    - "Yes. You're the one who's leaving."
    - "No. And now I don't want to."
  - **They say one of 3:**
    - "We're done."
    - "Right. That's me gone."
    - "Go boil your head."
  - *(the talk is over: walked)*

### Something under the floor

Maid Wenna, a kind maid, in Hawry. She has not slept, and it is not the draught.

- **They say one of 2:**
  - "Do you hear that? Under the floor. There's something behind the dungeon door, and it scratches."
  - "I shouldn't say. But there's a noise at night, behind the dungeon door. I'm not the only one who hears it."
- **You:** "I expect it was the wind." *(insults)*
  - **They say one of 2:**
    - "I know what wind sounds like. I've lived in a draught all my life."
    - "That's what they all say. They say it by day."
  - **They say one of 2:**
    - "I don't think you meant that. Did you?"
    - "That hurt, you know."
  - **You:** "I'm sorry. I got that wrong."
    - **They say one of 2:**
      - "Thank you. That can't have been easy to say."
      - "Oh, come here. It's forgotten."
  - **You:** "I spoke before I thought. I'm sorry."
    - **They say one of 2:**
      - "Thank you. That can't have been easy to say."
      - "Oh, come here. It's forgotten."
  - **You:** "It was only a joke. Don't be like that."
    - **They say one of 3:**
      - "I think I'd better go, before I say something I'd be sorry for."
      - "I'm going home. I hope someone's kinder to you than you were to me."
      - "No. I won't stand here for that."
    - *(the talk is over: walked)*
  - **You:** "I believe you. What was it like?"
    - **They say one of 2:**
      - "Thank you. That can't have been easy to say."
      - "Oh, come here. It's forgotten."
- **You:** "What do you think it is?" *(pleases)*
  - **They say one of 2:**
    - "I try not to. It drags something. I think about that part when I'm trying to sleep."
    - "Somebody who should be lying down, and isn't. That's all I'll say, with the candles this low."
  - **You:** "Has nobody opened the door?"
    - **They say one of 2:**
      - "Nobody can. It's locked, and nobody can find the key. I can't say I'm sorry."
      - "There's a chest down there, they say. It can stay down there."
  - **You:** "Who has the dungeon key?"
    - **They say one of 2:**
      - "The lord hid it. He says he can't think where. I say, look in the great hall."
      - "He put it away himself. In the great hall, if you ask me, and nobody asks me."
  - Also open: "Where is...", "Tell me about...", "Goodbye."
- **You:** "I'll go down and have a look." *(pleases)*
  - **They say one of 2:**
    - "Would you? Oh, take a light. And come back up, please. Promise you'll come back up."
    - "You're braver than all of us. Take a light, and shout if... no. Don't shout. It might shout back."
  - **You:** "Who has the dungeon key?"
    - **They say one of 2:**
      - "The lord hid it. He says he can't think where. I say, look in the great hall."
      - "He put it away himself. In the great hall, if you ask me, and nobody asks me."
  - **You:** "Has nobody opened the door?"
    - **They say one of 2:**
      - "Nobody can. It's locked, and nobody can find the key. I can't say I'm sorry."
      - "There's a chest down there, they say. It can stay down there."
  - Also open: "Where is...", "Tell me about...", "Goodbye."

### In her house

Gunnhild, a shy farmer, in Mirevik. The door was open. She has just come home.

- **They say one of 2:**
  - "Oh! There's... why are you in my house? Who let you in?"
  - "Um. This is my house. I think. Is it? It is. Why are you in it?"
- **You:** "I'm sorry. The door was open. I'll go."
  - **They say one of 2:**
    - "Well. Thank you for saying so. Knock, next time."
    - "Doors do that. Off you go, then."
  - *(the talk is over: left)*
- **You:** "I was looking for you." *(insults)*
  - **They say one of 2:**
    - "That's worse. Why is that worse?"
    - "Here? In here? You could have looked for me in the street, where I'd have had a run-up."
  - **They say one of 2:**
    - "Please get out of my house. Please. Now."
    - "No. No, this is my house. You have to go. I'm sorry. No, I'm not sorry. Go."
  - *(the talk is over: thrown)*
- **You:** "You have a lovely home." *(insults)*
  - **They say one of 2:**
    - "It was lovelier before you were in it."
    - "I know what it looks like. I want to know why you're looking at it."
  - **They say one of 2:**
    - "Please get out of my house. Please. Now."
    - "No. No, this is my house. You have to go. I'm sorry. No, I'm not sorry. Go."
  - *(the talk is over: thrown)*
- **You:** "Do you have anything to eat?" *(insults)*
  - **They say one of 2:**
    - "You've walked into my house, and you want supper."
    - "Shall I lay you a place? No. I shall not."
  - **They say one of 2:**
    - "Please get out of my house. Please. Now."
    - "No. No, this is my house. You have to go. I'm sorry. No, I'm not sorry. Go."
  - *(the talk is over: thrown)*

## What you can ask, by trade

When you walk up to someone, two of their questions are offered, the ones you have never asked that person first. Here are all of them for two trades, with every answer. Every other trade has a list of the same length.

### Guard

- **"Is it always this quiet?"**
  - *if it pleases them (gruff)*
    - "Yes. That's how you know I'm good at it."
    - "If I do it right. You're the first to see it."
  - *if it is all one to them (proud, shy, boastful, kind, jolly)*
    - "It was. Then you came."
    - "Don't say that word. It hears you."
    - "You should see it at night. There's even less."
    - "I've had one loud day. I'd rather have this."
- **"Do your feet hurt, standing all day?"**
  - *if it pleases them (kind)*
    - "Oh, they do! You're the first person ever to ask."
    - "The left one. It's nice of you. The right one just gets on with it."
  - *if it is all one to them (shy, boastful, jolly)*
    - "Only when I think about it. Thank you."
    - "I stopped feeling them some time ago."
    - "I lean, when nobody's looking. You didn't hear that."
  - *if it insults them (proud, gruff)*
    - "I'm a guard. I'm not somebody's grandfather."
    - "My feet are on duty. So is the rest of me."
- **"Do I look like trouble to you?"**
  - *if it pleases them (kind, jolly)*
    - "Dreadful trouble! I'd arrest you, but then I'd have to walk you somewhere!"
    - "You look as if you need a hot meal. That's a different sort of trouble."
  - *if it is all one to them (proud, gruff, shy, boastful)*
    - "Everyone does, from here. It saves time."
    - "Not yet. I'll let you know."
    - "Trouble doesn't usually ask."
    - "I've had my eye on you. It's nothing personal. I've only the two, and they have to go somewhere."
- **"What do you do if a dragon comes?"**
  - *if it pleases them (proud, shy, boastful, kind, jolly)*
    - "I shout, and I point at the doors, and I go last. The going last is the part they pay me for."
    - "Get everybody indoors. Then I count them. Then I get indoors. I've thought about it a lot."
    - "I've a plan. The first part is 'don't look up'. I always look up."
    - "You stand very still and look like a guard. It turns out that dragons don't know what one is."
  - *if it is all one to them (gruff)*
    - "Shout. Then run."
    - "Get people in. Shut doors."
- **"What made you become a guard?"**
  - *if it pleases them (proud, shy, boastful, kind, jolly)*
    - "Somebody shouted for help once, and everyone looked round for somebody. I didn't like that. So now I'm somebody."
    - "I was told there'd be a hat. It's a good hat, but it isn't enough."
    - "My father did it. He stood just there. I used to bring him his dinner."
    - "I'm no good at sitting down. There aren't many trades for that."
  - *if it is all one to them (gruff)*
    - "Somebody had to."
    - "It came with boots."
- **"How do you stay awake on watch?"**
  - *if it pleases them (proud, gruff, shy, boastful, kind, jolly)*
    - "I count windows. When there's one more than there was, I wake up very fast."
    - "I think of everything I ought to have said to people. That'll keep you up till morning."
    - "Cold helps. So does a stone in your boot. Not a big one. You want to choose it."
    - "I name the stars. Not their real names. There's one called {inn}, because it's always up late."
- **"Have you ever caught a thief?"**
  - *if it pleases them (proud, boastful, jolly)*
    - "Three at once. With one hand. The other was holding a pie, and I never dropped it."
    - "I caught one! He gave it all back, and I helped him carry it! Nice man!"
    - "One. I'd watched the same window for nine nights. It isn't the running. It's the waiting."
  - *if it is all one to them (gruff, shy, kind)*
    - "Once. It was a fox."
    - "They hear me coming. It's the boots."
    - "If I'm standing here, they go somewhere else. That's cheaper."

### Farmer

- **"How are the pumpkins this year?"**
  - *if it pleases them (proud, shy, boastful, kind, jolly)*
    - "Fat and orange and pleased with themselves. Thank you for asking. Nobody asks after the pumpkins."
    - "There's one I can't get my arms round. I've tried. I say good night to it."
    - "Better than last year. Last year we had one, and we took turns looking at it."
  - *if it is all one to them (gruff)*
    - "Round. Orange."
    - "Heavy. Ask my back."
- **"May I pull a carrot?"**
  - *if it pleases them (kind, jolly)*
    - "Help yourself, dear. You look as if you need it. Take two, one's for the rabbit you'll meet."
    - "Pull away! If it won't come, sing to it! If it still won't, it's a stone!"
  - *if it is all one to them (proud, gruff, shy, boastful)*
    - "One. I count them."
    - "Mind the ones on either side. They're not ready."
    - "If you must. Pull straight up. Don't wiggle it."
- **"What time do you get up?"**
  - *if it pleases them (proud, kind)*
    - "Before the light does. Somebody should be there when it comes in."
    - "Early enough to have the frost to myself. It's the best of the day, and I've earned it."
  - *if it is all one to them (gruff, shy, boastful, jolly)*
    - "Too early. Then I do it again the next day."
    - "When the ground does."
    - "I've never looked. It's always dark."
- **"Do the rabbits steal from you?"**
  - *if it pleases them (proud, shy, boastful, kind, jolly)*
    - "Every one of them. They leave me the tops, so that I'll know."
    - "I plant one row for us and one row for them. They eat ours. They've manners, though. They start at the end."
    - "One looked straight at me, chewing. I said sorry. I don't know why."
  - *if it is all one to them (gruff)*
    - "Yes."
    - "Less than people do."
- **"What's the secret of a good carrot?"**
  - *if it pleases them (proud, gruff, shy, boastful, kind, jolly)*
    - "Loose soil, and leaving it alone. Most people can't do the second part."
    - "A bit of frost. It frightens them sweet."
    - "You pull it a week after you want to. That's all farming is, really."
- **"What do farmers worry about?"**
  - *if it pleases them (proud, shy, kind, jolly)*
    - "Rain. Then no rain. Then whether I left the gate open."
    - "Frost, before anything's ready. I get up in the night and look at the sky, as if that helps."
    - "Whether anyone will want pumpkins. Then they do, and I worry there won't be enough."
  - *if it is all one to them (gruff, boastful)*
    - "Nothing. The carrots worry about me."
    - "Weather."

## The same thing, again and again

One player, one memory. Each walks up to somebody, asks the first question offered, and leaves.

### Two guards

- Esben (proud), visit 1
  - Esben: "Good day. You're new here, or I'd know your face."
  - You: "Is it always this quiet?"
  - Esben: "You should see it at night. There's even less."
- Esben (proud), visit 2
  - Esben: "Good day. I remember you."
  - You: "What do you do if a dragon comes?"
  - Esben: "I've a plan. The first part is 'don't look up'. I always look up."
- Esben (proud), visit 3
  - Esben: "Ah, it's you. Someone worth stopping for."
  - You: "Do your feet hurt, standing all day?"
  - Esben: "My feet are on duty. So is the rest of me."
  - Esben: "We are finished here."
- Torvald (gruff), visit 1
  - Torvald: "What."
  - You: "Is it always this quiet?"
  - Torvald: "If I do it right. You're the first to see it."
- Torvald (gruff), visit 2
  - Torvald: "Hm. You. You're all right."
  - You: "I'll be quick. I know you're busy."
  - Torvald: "Quick's good. Go on."

### Two farmers

- Gunnhild (shy), visit 1
  - Gunnhild: "Oh! Hello. Sorry, I didn't... were you talking to me?"
  - You: "May I pull a carrot?"
  - Gunnhild: "One. I count them."
- Gunnhild (shy), visit 2
  - Gunnhild: "Hello. I was hoping it was someone I knew."
  - You: "There's no hurry. I like the quiet."
  - Gunnhild: "That's... thank you. I think better when nobody's waiting."
- Gunnhild (shy), visit 3
  - Gunnhild: "Oh, good, it's you. I don't mind when it's you."
  - You: "What's the secret of a good carrot?"
  - Gunnhild: "You pull it a week after you want to. That's all farming is, really."
- Kelda (boastful), visit 1
  - Kelda: "Ah, you've heard of me, then! No? Give it a day."
  - You: "May I pull a carrot?"
  - Kelda: "Mind the ones on either side. They're not ready."
- Kelda (boastful), visit 2
  - Kelda: "There you are! I was just telling someone about me."
  - You: "I've heard people talk about you."
  - Kelda: "Only talk? There ought to be a song by now."

