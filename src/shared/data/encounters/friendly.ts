import type { Encounter } from '../journey';

export const FRIENDLY: Encounter[] = [
  { id: 'groceries', name: 'Two bags too many', group: 'friendly', npc: 'grocer', prop: 'basket', sound: 'talk', regions: ['village', 'city', 'farmland', 'coast', 'valley'], when: { foot: true },
    desc: 'An elderly shopper, three bags, two hands.', say: ['Young person! You have arms. I have potatoes. Shall we?'],
    choices: [
      { id: 'carry', label: 'Carry the bags to her door', time: [16, 9], energy: 5, act: 'helping', check: { attr: 'stamina', diff: 26 }, gain: 'Something home-made', tags: ['kind'], out: [
        { w: 3, say: '{npc} presses a warm parcel into your hands. It is enough for two. You eat for two.', fx: { restore: { energy: 18, hunger: 30, morale: 8 }, rel: 30, trait: { kindness: 8 }, rep: 4, xp: 14, later: { in: [220, 380], enc: 'grocer_again' } } },
        { w: 2, say: '"My late husband raced," she says, and opens a drawer nobody opened for years.', fx: { loot: 0.5, rel: 35, trait: { kindness: 8 }, rep: 4, xp: 14, later: { in: [220, 380], enc: 'grocer_again' } } }],
        bad: [{ say: 'A bag tears. Potatoes discover gravity. You collect them all, one by one.', fx: { delay: [3, 5], rel: 18, trait: { kindness: 6 }, rep: 2, xp: 8 } }] },
      { id: 'buy', label: 'Buy an apple from her', time: 3, cost: 8, act: 'shopping', gain: 'An apple', tags: ['social'], out: [{ say: '"That was for the cake," she sighs, and gives you two.', fx: { item: 'fruit', rel: 8, trait: { generosity: 3 } } }] },
      { id: 'go', label: 'Wave and run on', pass: true, tags: ['careful'], out: [{ say: '"Arms!" she calls after you. "They have arms!"', fx: { rel: -6 } }] }] },
  { id: 'fence', name: 'A hole in the fence', group: 'friendly', npc: 'farmer', prop: 'fence', pose: 'work', sound: 'animal', regions: ['farmland', 'plains', 'valley', 'village'], when: { foot: true }, shared: 'The fence is whole again. The cows look disappointed.',
    desc: 'A broken fence and forty curious cows.', say: ['Hold this post for me? The cows have plans.'],
    choices: [
      { id: 'fix', label: 'Repair the fence', time: [18, 9], energy: 6, act: 'repairing', check: { attr: 'mechanical', diff: 32, tag: 'tool' }, gain: 'Food and coins', tags: ['kind', 'clever'], out: [{ say: 'Three nails, one swear word, done. The cows disperse in protest.', fx: { money: [30, 55], item: ['honey', 'fruit', 'sandwich'], rel: 28, trait: { reliability: 8, kindness: 4 }, rep: 4, xp: 16 } }], bad: [{ say: 'The post stands. The rest leans on it, hoping.', fx: { item: 'fruit', rel: 12, trait: { kindness: 4 }, xp: 8 } }] },
      { id: 'herd', label: 'Shoo the cows back', time: 6, act: 'clearing', test: 'reflex', gain: 'A quick favour', tags: ['sport', 'risky'], out: [{ say: 'Left, right, a small jump. Forty cows walk home as if it had been their idea.', fx: { money: [20, 40], rel: 22, trait: { courage: 5 }, xp: 14 } }], bad: [{ say: 'A cow sits down on the problem. The problem was your foot.', fx: { stumble: 3, rel: 8, xp: 6 } }] },
      { id: 'go', label: 'Continue the race', pass: true }] },
  { id: 'tourist', name: 'The lost tourist', group: 'friendly', npc: 'tourist', sound: 'talk', regions: ['village', 'city', 'coast', 'mountain', 'forest', 'desert', 'jungle', 'highway'],
    desc: 'The map is upside down. So is the hat.', say: ['Excuse me, is this the way to the lighthouse, or is this the lighthouse?'],
    choices: [
      { id: 'guide', label: 'Explain the way', time: [8, 4], act: 'talking', check: { attr: 'intelligence', diff: 34 }, gain: 'A thankful stranger', tags: ['kind', 'clever'], out: [
        { w: 3, say: 'It clicks. {npc} is so relieved that they give you the whole emergency chocolate.', fx: { item: ['chocolate', 'mealticket', 'energydrink'], rel: 20, trait: { kindness: 6, reliability: 4 }, rep: 3, xp: 12 } },
        { w: 1, say: 'Turns out {npc} walked here through a path that is on no map. "Is that unusual?"', fx: { trail: true, rel: 20, trait: { kindness: 6 }, rep: 3, xp: 14, news: '{me} has uncovered a hidden shortcut.' } }],
        bad: [{ say: 'After your explanation there are two lost people here.', fx: { delay: [2, 4], rel: 4, xp: 4 } }] },
      { id: 'map', label: 'Give them your map', time: 2, act: 'talking', need: { item: 'map' }, gain: 'A generous reward?', tags: ['kind'], out: [{ say: '{npc} pays in the wrong currency, which turns out to be worth rather more.', fx: { take: 'map', money: [60, 110], rel: 35, trait: { generosity: 12 }, rep: 6, xp: 12 } }] },
      { id: 'photo', label: 'Take a photo together', time: 5, act: 'talking', gain: 'Good mood', tags: ['social'], out: [{ say: 'Your eyes are closed. {npc} loves it.', fx: { restore: { morale: 14 }, rep: 3, rel: 14 } }] },
      { id: 'lie', label: 'Point somewhere at random', time: 1, act: 'talking', tags: ['mean'], risk: 'That is not nice', out: [{ say: 'They thank you warmly and walk toward the desert.', fx: { rel: -30, trait: { honesty: -10, kindness: -5 }, rep: -4, later: { in: [200, 360], enc: 'tourist_angry' } } }] },
      { id: 'go', label: 'Keep running', pass: true }] },
  { id: 'chef', name: 'The experimental kitchen', group: 'friendly', npc: 'chef', prop: 'pot', sound: 'laugh', pose: 'work', regions: ['village', 'city', 'coast', 'farmland', 'highway', 'valley', 'jungle'],
    desc: 'The pot is blue. The soup is bluer.', say: ['Taste! Do not ask. Tasting first, asking later, that is science!'],
    choices: [
      { id: 'taste', label: 'Taste it', time: 5, act: 'eating', gain: 'Energy, probably', risk: 'It is very blue', tags: ['risky', 'social'], out: [
        { w: 4, say: 'It tastes of lemon, thunder and victory.', fx: { restore: { energy: 26, hunger: 35 }, mod: { key: 'mul:run', value: 1.08, dur: 60 }, label: 'Thunder soup', rel: 16, xp: 10 } },
        { w: 2, say: 'You are fine. Your tongue is blue. It will stay blue.', fx: { restore: { energy: 18, hunger: 30, morale: 6 }, rel: 12, news: '{me} has a blue tongue now and will not talk about it.' } },
        { w: 2, say: 'Your stomach asks for a lawyer.', fx: { mod: { key: 'mul:all', value: 0.9, dur: 50 }, label: 'Blue soup', restore: { hunger: 20 }, rel: 8 } }] },
      { id: 'advise', label: 'Suggest an ingredient', time: [9, 5], act: 'researching', check: { attr: 'intelligence', diff: 44 }, gain: 'A dish named after you', tags: ['clever'], out: [{ say: '"Salt! Of course!" The soup turns green, then golden. You get the first bowl and the recipe money.', fx: { item: 'superfood', money: [25, 45], rel: 28, xp: 16 } }], bad: [{ say: 'The pot sneezes. Everybody steps back.', fx: { restore: { morale: 4 }, rel: 5, xp: 6 } }] },
      { id: 'go', label: 'You already ate. In March', pass: true }] },
  { id: 'photographer', name: 'The perfect shot', group: 'friendly', npc: 'photographer', prop: 'camera', sound: 'talk', regions: ['coast', 'mountain', 'valley', 'canyon', 'snow', 'city', 'desert', 'forest'],
    desc: 'A camera on three legs and an artist on two.', say: ['Do not move! No, do move! Move as if you were not moving!'],
    choices: [
      { id: 'pose', label: 'Pose heroically', time: 6, act: 'talking', gain: 'Fame and a small fee', tags: ['social'], out: [
        { w: 3, say: 'Wind in the hair, chin up. That one goes on a poster.', fx: { money: [25, 50], rep: 6, restore: { morale: 12 }, rel: 14, xp: 8 } },
        { w: 1, say: 'Behind you in the picture: a door in the cliff nobody ever noticed.', fx: { stash: 0.65, rep: 4, rel: 16, xp: 12, news: '{me} spotted something strange in a photograph.' } }] },
      { id: 'jump', label: 'Offer an action shot', time: 4, act: 'training', test: 'leap', gain: 'A better fee', tags: ['sport', 'risky'], out: [{ say: 'Click! Mid-air, laughing, and one shoe untied. Magnificent.', fx: { money: [50, 85], rep: 8, attr: ['agility', 1], rel: 18, xp: 14 } }], bad: [{ say: 'Click! Also magnificent, but not for you.', fx: { stumble: 2.5, rep: 2, restore: { morale: -3 } } }] },
      { id: 'go', label: 'No autographs, no photos', pass: true }] },
  { id: 'mechanic', name: 'Repairs at half price', group: 'friendly', npc: 'mechanic', prop: 'van', pose: 'work', sound: 'coins', regions: ['highway', 'city', 'desert', 'plains', 'village', 'farmland'], when: { veh: true }, weight: 2,
    desc: 'A van full of spare parts and good humour.', say: ['That noise? I can make that noise go away. Or louder, your choice.'],
    choices: [
      { id: 'pay', label: 'Have it repaired', time: 9, cost: 35, act: 'repairing', gain: 'Vehicle in top shape', tags: ['vehicle'], out: [{ say: '{npc} hits it exactly once, in exactly the right place.', fx: { repair: true, rel: 12, xp: 6 } }] },
      { id: 'tune', label: 'Pay for a proper tune', time: 14, cost: 80, act: 'repairing', gain: 'More speed', tags: ['vehicle', 'greedy'], out: [{ say: 'It purrs. It never purred before. It is a truck, or was.', fx: { repair: true, tune: true, rel: 16, xp: 10 } }] },
      { id: 'self', label: 'Borrow the tools and do it yourself', time: 10, act: 'repairing', test: 'fix', gain: 'Repair and practice', tags: ['clever', 'vehicle'], out: [{ say: '"Not bad," says {npc}, and lets you keep the tape.', fx: { repair: true, attr: ['mechanical', 3], item: 'ducttape', rel: 18, xp: 18 } }], bad: [{ say: 'There is one screw left over. There should not be one screw left over.', fx: { attr: ['mechanical', 1], xp: 8, rel: 4 } }] },
      { id: 'go', label: 'It drives, does it not?', pass: true }] },
  { id: 'fisherman', name: 'The patient fisherman', group: 'friendly', npc: 'fisher', prop: 'boat', pose: 'rest', sound: 'mystery', regions: ['valley', 'coast', 'swamp'], when: { foot: true },
    desc: 'He has not moved since Tuesday.', say: ['Psst. You are scaring the fish. And the fish are scaring me.'],
    choices: [
      { id: 'sit', label: 'Sit down and listen', time: 9, act: 'fishing', gain: 'River knowledge', tags: ['social', 'clever'], out: [{ say: '"The river lies," whispers {npc}. "But only on the left side." He shows you where the water carries you.', fx: { trail: true, reveal: 1, mod: { key: 'mul:swim', value: 1.2, dur: 600 }, label: 'Knows the current', rel: 22, xp: 14 } }] },
      { id: 'bait', label: 'Give him your bait', time: 2, act: 'talking', need: { tag: 'bait' }, gain: 'Whatever he caught', tags: ['kind'], out: [{ say: 'One throw, and up comes an old iron box. "Never liked boxes," he says. "Take it."', fx: { take: 'bait', loot: 0.75, rel: 32, trait: { generosity: 8 }, xp: 14 } }] },
      { id: 'race', label: 'Challenge him: first fish wins', time: 7, act: 'fishing', test: 'reflex', gain: 'Fish', tags: ['sport'], out: [{ say: 'Yours is bigger. He will tell the story differently.', fx: { item: 'fish', restore: { hunger: 20, energy: 10 }, rel: 10, xp: 12 } }], bad: [{ say: 'The fish steals your hook.', fx: { restore: { morale: -2 }, xp: 5 } }] },
      { id: 'go', label: 'Tiptoe past', pass: true }] },
  { id: 'traveler', name: 'A traveller with maps', group: 'friendly', npc: 'traveler', prop: 'maps', sound: 'talk', regions: ['forest', 'mountain', 'desert', 'plains', 'jungle', 'swamp', 'canyon', 'snow', 'farmland'],
    desc: 'More maps than pockets.', say: ['I have walked every road on this island. Some of them twice, by accident.'],
    choices: [
      { id: 'buy', label: 'Buy the hidden route map', time: 3, cost: 45, act: 'shopping', gain: 'A shortcut', tags: ['clever', 'greedy'], out: [{ say: '"Fold it the other way. No, the other other way."', fx: { trail: true, reveal: 2, rel: 10, xp: 8, news: '{me} has uncovered a hidden shortcut.' } }] },
      { id: 'swap', label: 'Trade stories for a map', time: [11, 7], act: 'talking', check: { attr: 'negotiation', diff: 40 }, gain: 'A map for free', tags: ['social'], out: [{ say: 'Your story about the goat wins. The map is yours.', fx: { item: ['map', 'trailmap', 'compass'], reveal: 1, rel: 20, xp: 14 } }], bad: [{ say: '{npc} knows the goat story. {npc} was there.', fx: { reveal: 1, rel: 8, xp: 6 } }] },
      { id: 'food', label: 'Share your food', time: 4, act: 'eating', need: { item: 'sandwich' }, gain: 'A friend on the road', tags: ['kind'], out: [{ say: 'Half a sandwich, whole friendship. {npc} gives you the good compass.', fx: { take: 'sandwich', item: 'compass', reveal: 3, rel: 35, trait: { generosity: 8 }, rep: 3, xp: 14, later: { in: [240, 400], enc: 'traveler_again' } } }] },
      { id: 'go', label: 'You know where you are going', pass: true }] },
  { id: 'musician', name: 'The beat goes on', group: 'friendly', npc: 'musician', prop: 'drum', sound: 'cheer', pose: 'cheer', regions: ['village', 'city', 'coast', 'highway', 'farmland', 'valley'],
    desc: 'One drum, two hands, no audience.', say: ['Hey, running shoes! You already have the rhythm. Come here and prove it!'],
    choices: [
      { id: 'play', label: 'Take up the rhythm challenge', time: 9, act: 'dancing', test: 'rhythm', gain: 'Coins and a tune in your legs', tags: ['social', 'sport'], out: [{ say: 'People stop. People clap. Somebody throws a coin, then everybody does.', fx: { money: [35, 65], mod: { key: 'drain', value: 0.8, dur: 150 }, label: 'A tune in your legs', restore: { morale: 14 }, rel: 20, rep: 3, xp: 14 } }], bad: [{ say: 'Jazz, somebody says kindly.', fx: { restore: { morale: 6 }, rel: 8, xp: 6 } }] },
      { id: 'coin', label: 'Drop some coins in the hat', time: 1, cost: 15, act: 'talking', gain: 'A song about you', tags: ['kind', 'social'], out: [{ say: 'By the next village they are humming your name.', fx: { rel: 16, trait: { generosity: 6 }, rep: 6, restore: { morale: 6 } } }] },
      { id: 'go', label: 'Run on, in time', pass: true, out: [{ say: 'You run the next hundred metres in three-four time.', fx: {} }] }] },
  { id: 'sponsor', name: 'A wealthy sponsor', group: 'friendly', npc: 'sponsor', prop: 'limo', sound: 'coins', weight: 0.8, rare: true, regions: ['city', 'highway', 'coast', 'village', 'plains'], when: { from: 0.15 },
    desc: 'The umbrella holder has an umbrella holder.', say: ['I am looking for a winner. Or somebody who looks good losing. Convince me.'],
    choices: [
      { id: 'pitch', label: 'Convince them with words', time: [12, 7], act: 'negotiating', check: { attr: 'negotiation', diff: 52 }, gain: 'A serious amount of money', tags: ['greedy', 'clever', 'social'], out: [{ say: '"Marvellous. Terrible grammar, marvellous spirit." A cheque changes hands.', fx: { money: [120, 220], rel: 30, rep: 5, xp: 18, news: '{me} has found a wealthy sponsor.', later: { in: [260, 420], enc: 'sponsor_check' } } }], bad: [{ say: '"No," says the sponsor. "No," adds the umbrella holder.', fx: { rel: -4, xp: 8 } }] },
      { id: 'show', label: 'Convince them with a sprint', time: 7, energy: 6, act: 'sprinting', test: 'dash', gain: 'Equipment', tags: ['sport'], out: [{ say: 'The stopwatch smokes. A servant opens a trunk: "Take one, please."', fx: { item: ['runshoes', 'springsoles', 'turboshoes', 'featherboots', 'windcape'], rel: 26, xp: 18, later: { in: [260, 420], enc: 'sponsor_check' } } }], bad: [{ say: '"Charming," says the sponsor, looking at the clouds.', fx: { rel: -2, xp: 8 } }] },
      { id: 'sell', label: 'Sell them something of yours', time: 4, act: 'shopping', need: { pack: true }, gain: 'A silly price', tags: ['greedy'], out: [{ say: '"Is it authentic? Does it smell? Splendid!"', fx: { take: 'item', money: [90, 160], rel: 10 } }] },
      { id: 'go', label: 'You run for yourself', pass: true, out: [{ say: '"Principles," sighs the sponsor. "How refreshing."', fx: { rep: 2 } }] }] },
];
