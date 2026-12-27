import { describe, expect, it } from 'vitest';
import * as actions from '../src/shared/sim/actions';
import { MAX_FIGHT, ROUND, startContest, startNpcFight } from '../src/shared/sim/combat';
import { combatScore } from '../src/shared/sim/formulas';
import { place, quietRace, run } from './helpers';

describe('combat', () => {
  it('uses the published score, with strength separate from combat power', () => {
    const sim = quietRace();
    const [marcus, ethan] = [sim.racers[2], sim.racers[10]];
    expect(marcus.base.strength).toBeGreaterThan(ethan.base.strength);
    expect(combatScore(ethan)).toBeGreaterThan(combatScore(marcus));
    const b = ethan.base;
    ethan.fatigue = 0;
    expect(combatScore(ethan)).toBeCloseTo(b.combat * 0.45 + b.strength * 0.2 + b.agility * 0.15 + b.intelligence * 0.1 + b.stamina * 0.1, 5);
  });
  it('ends within the time limit and never eliminates anybody', () => {
    const times: number[] = [];
    let strong = 0;
    for (let k = 0; k < 120; k++) {
      const sim = quietRace(11, k + 1);
      const [a, b] = [sim.racers[10], sim.racers[14]];
      a.ai = b.ai = true;
      place(a, a.edge, 60); place(b, b.edge, 61);
      startContest(sim, a, b, { k: 'none' });
      const t0 = sim.t;
      while (sim.combats.length && sim.t - t0 < 40) sim.step(0.05);
      times.push(sim.t - t0);
      if (a.stats.combatWins) strong++;
      expect(a.combat).toBeNull(); expect(b.combat).toBeNull();
      run(sim, 8);
      for (const r of [a, b]) { expect(r.energy).toBeGreaterThan(0); expect(r.finishTime).toBeNull(); expect(r.balance).toBeGreaterThan(0); }
      expect(b.s + a.s).toBeGreaterThan(121);
    }
    expect(Math.max(...times)).toBeLessThanOrEqual(MAX_FIGHT + ROUND + 0.2);
    const avg = times.reduce((x, y) => x + y, 0) / times.length;
    expect(avg).toBeGreaterThan(4); expect(avg).toBeLessThan(15);
    // The specialist is favoured but not certain to win.
    expect(strong).toBeGreaterThan(72); expect(strong).toBeLessThan(116);
  });
  it('protects the loser from being challenged again straight away', () => {
    const sim = quietRace();
    const [a, b] = [sim.racers[10], sim.racers[1]];
    place(a, a.edge, 60); place(b, b.edge, 61);
    b.money = 200;
    startContest(sim, a, b, { k: 'money', amount: 50 });
    while (sim.combats.length) sim.step(0.1);
    run(sim, 6);
    a.challengeAt = 0;
    place(a, b.edge, b.s);
    if (b.stats.combatLosses) expect(sim.command(10, { t: 'challenge', target: 1, stake: { k: 'money', amount: 50 } })).toBe(false);
    expect(Math.max(a.protectedUntil, b.protectedUntil)).toBeGreaterThan(sim.t + 20);
  });
  it('always allows giving up the resource and racing on', () => {
    const sim = quietRace();
    const [a, b] = [sim.racers[10], sim.racers[4]];
    place(a, a.edge, 60); place(b, b.edge, 61);
    b.money = 100; a.money = 0;
    expect(sim.command(10, { t: 'challenge', target: 4, stake: { k: 'money', amount: 35 } })).toBe(true);
    const o = sim.offers.find((q) => q.kind === 'challenge')!;
    expect(sim.command(4, { t: 'offer', id: o.id, accept: true })).toBe(true);
    expect(sim.combats.length).toBe(0);
    expect(a.money).toBe(35);
    // And surrender or escape is possible from inside a fight.
    startContest(sim, a, b, { k: 'none' });
    sim.command(4, { t: 'combat', act: 'surrender' });
    run(sim, 2);
    expect(b.combat).toBeNull();
    expect(b.task).toBeNull();
  });
  it('is easier against bandits as a team', () => {
    const rate = (team: boolean) => {
      let w = 0;
      for (let k = 0; k < 140; k++) {
        const sim = quietRace(11, k + 7);
        const o = sim.addObstacle(sim.racers[0].edge, 60, 'bandits', 68, true);
        const [a, b] = [sim.racers[1], sim.racers[14]];
        for (const r of [a, b]) { r.ai = true; place(r, o.edge, 60); actions.meetObstacle(sim, r, o); }
        startNpcFight(sim, a, team ? [b] : [], o);
        while (sim.combats.length) sim.step(0.1);
        if (o.cleared) w++;
      }
      return w / 140;
    };
    expect(rate(true)).toBeGreaterThan(rate(false) + 0.15);
  });
});

describe('alliances and memory', () => {
  it('form, share scouting and remember betrayal', () => {
    const sim = quietRace();
    const [a, b] = [sim.racers[7], sim.racers[13]];
    place(a, a.edge, 60); place(b, b.edge, 61);
    a.known.add(999);
    expect(sim.command(7, { t: 'ally', target: 13 })).toBe(true);
    sim.command(13, { t: 'offer', id: sim.offers[0].id, accept: true });
    expect(sim.allied(a, b)).toBe(true);
    expect(b.known.has(999)).toBe(true);
    b.money = 100;
    const before = b.rel[7];
    expect(sim.command(7, { t: 'challenge', target: 13, stake: { k: 'money', amount: 35 } })).toBe(true);
    expect(sim.allied(a, b)).toBe(false);
    expect(b.rel[7]).toBeLessThan(before - 40);
    expect(b.memory.some((m) => m.kind === 'betrayed' && m.who === 7)).toBe(true);
  });
  it('let racers rescue each other, share vehicles and trade', () => {
    const sim = quietRace();
    const [doc, jack] = [sim.racers[13], sim.racers[4]];
    place(doc, doc.edge, 60); place(jack, jack.edge, 61);
    jack.energy = 4;
    expect(sim.command(13, { t: 'aid', target: 4 })).toBe(true);
    run(sim, 6);
    expect(jack.energy).toBeGreaterThan(24);
    expect(jack.rel[13]).toBeGreaterThan(20);

    const car = sim.addVehicle('car', -1, jack.edge, jack.s);
    actions.board(sim, jack, car, 'test');
    place(doc, jack.edge, jack.s + 2);
    expect(sim.command(13, { t: 'ride', target: 4 })).toBe(true);
    sim.command(4, { t: 'offer', id: sim.offers[0].id, accept: true });
    expect(doc.ride).toBe(4);
    run(sim, 3);
    expect(doc.s).toBeCloseTo(jack.s, 3);
    sim.command(13, { t: 'exit' });
    expect(doc.ride).toBeNull();

    actions.addItem(sim, doc, 'rope', 1);
    place(doc, jack.edge, jack.s);
    expect(sim.command(13, { t: 'trade', target: 4, give: { item: 'rope' }, want: { money: 30 } })).toBe(true);
    const m = doc.money;
    sim.command(4, { t: 'offer', id: sim.offers[0].id, accept: true });
    expect(jack.inv.some((s) => s.item === 'rope')).toBe(true);
    expect(doc.money).toBe(m + 30);
  });
});
