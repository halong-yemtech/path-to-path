import { useEffect, useRef } from 'react';
import { sound } from '../../audio';
import { useGame, useSettings } from '../common';
import { promptKind } from '../controls';
import { Prompt } from '../Prompts';
import { EncounterCard, ResultNote, WatchedTalk } from './Card';
import { Challenge, CombatBeat } from './Challenge';
import { Nearby, Pickups } from './Notices';

/** Lower middle of the screen: whatever needs an answer, most urgent first. */
export function Center() {
  const S = useGame('self', 'detail', 'ui', 'fast');
  const { ease } = useSettings(), kind = promptKind(S), card = S.self?.j?.card ?? null, mine = S.inControl;
  useEffect(() => { if (S.me !== null) S.send({ t: 'ease', mode: ease }); }, [S, ease]);
  // People announce themselves once, each in their own way.
  const met = useRef(-1);
  useEffect(() => { if (!card || card.quiet || !mine || card.id === met.current) return; met.current = card.id; sound.race?.meet(card.enc); }, [card, mine]);
  const watched = !mine ? (S.watching ? S.follow : S.me) : null;
  const inMeet = card !== null && card.pick !== null, busy = (S.latest[S.me ?? 0]?.[14] ?? -1) >= 0;
  return (
    <>
      <Pickups />
      <ResultNote />
      {watched !== null && S.phase === 'racing' && <WatchedTalk S={S} id={watched} />}
      <Challenge />
      {kind === 'combat' && <CombatBeat />}
      <Nearby />
      {mine && card && !card.quiet && kind !== 'combat' && !S.self?.building && !S.self?.obstacle && (!busy || inMeet) && !(inMeet && S.self?.j?.test) && <EncounterCard S={S} m={card} />}
      {/* A route can wait while a boulder cannot. */}
      {kind !== 'talk' && !inMeet && !(mine && kind === 'junction' && S.self?.j?.test && S.self.junction!.dist > 14) && <Prompt />}
    </>
  );
}
