import { buildStudy } from './study';
import type { Toy } from './toy';
import { buildWarrior } from './warrior';
import { buildWebsite } from './website';

/** What he does when he is home: he builds websites, he studies, and he makes games. */
export const buildToys = (): readonly Toy[] => [buildWebsite(), buildStudy(), buildWarrior()];
