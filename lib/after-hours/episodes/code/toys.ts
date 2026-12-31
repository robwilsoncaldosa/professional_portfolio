import { buildGame } from './game';
import { buildStudy } from './study';
import type { Toy } from './toy';
import { buildWebsite } from './website';

/** What the keys turn into after work: a website, a notebook, and a game. */
export const buildToys = (): readonly Toy[] => [buildWebsite(), buildStudy(), buildGame()];
