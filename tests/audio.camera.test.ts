import { describe } from 'vitest';
import { wholeRace } from './audio.whole';

describe('a whole race with a camera that keeps moving', () => { wholeRace(42, 0, 25); });
