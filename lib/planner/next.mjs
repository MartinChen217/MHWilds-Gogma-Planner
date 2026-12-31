// The next roll of each sequence, and what becomes of the settings once it has been got (「抽到了」). Pure and without imports: the
// page uses it too (served as /planner/next.mjs).

const STAGES = ['forge', 'reset', 'skill'];

// The types of weapon in the list, in its order: each has a sequence of forging.
export const forgeLanes = planner => [...new Set(planner.targets.map(t => t.weapon))];

// One step per sequence that has one: forging of each weapon type, then reinforcement and skills, which all weapons share.
// planner: the settings, plan: planRoutes() of them. -> [{stage, index, target, roll}]
export function nextSteps(planner, plan) {
  const lanes = STAGES.flatMap(stage => stage === 'forge' ? forgeLanes(planner).map(weapon => ({ stage, weapon })) : [{ stage }]);
  return lanes.map(({ stage, weapon }) => {
    const index = planner.targets.findIndex((t, i) => plan.rows[i]?.[stage]?.rank === 1 && (!weapon || t.weapon === weapon));
    return index < 0 ? null : { stage, index, target: planner.targets[index], roll: plan.rows[index][stage] };
  }).filter(Boolean);
}

// What comes by before such a step and suits a weapon that is put away (plan.way): [{stage, next: the place of the weapon the step is for,
// steps: [the same as above, for the weapons put away]}]
export function waySteps(planner, plan) {
  const at = id => planner.targets.findIndex(t => t.id === id);
  return (plan.way ?? []).map(({ stage, next, rolls }) => ({ stage, next: at(next), steps: rolls.map(({ id, ...roll }) => ({ stage, index: at(id), target: planner.targets[at(id)], roll })) }));
}

// The five categories a weapon has after a roll, in order; null: the roll does not touch them (skills).
const fiveAfter = (roll, categoryOf) => roll.cats ? [...roll.cats] : roll.ids ? roll.ids.map(categoryOf) : null;
// The counter of a sequence; t: a weapon, or {weapon}, for the type that is forged.
export const counterOf = (planner, stage, t) => (stage === 'forge' ? planner.counters.forge[t.weapon] : planner.counters[stage]) ?? null;
export const setCounter = (planner, stage, t, value) => { if (stage === 'forge') planner.counters.forge[t.weapon] = value; else planner.counters[stage] = value; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Records a step as got, in the settings given: its stage is finished, the counter stands at the roll, and 「現有五格」 are the five
// the weapon has now (what a later 保留加成 goes by). categoryOf: bonus id -> category. Returns what takeBack needs, null when the
// weapon is not in the settings any more.
export function recordRoll(planner, { stage, target, roll }, categoryOf) {
  const t = planner.targets.find(x => x.id === target.id); if (!t) return null;
  const five = fiveAfter(roll, categoryOf), was = { stage, id: t.id, counter: counterOf(planner, stage, t), after: roll.after, source: t.source, five };
  t.done[stage] = true;
  setCounter(planner, stage, t, roll.after);
  if (five) t.source = [...five];
  return was;
}

// Takes it back. What was changed by hand since then stays.
export function takeBack(planner, was) {
  const t = planner.targets.find(x => x.id === was.id); if (!t) return;
  t.done[was.stage] = false;
  if (counterOf(planner, was.stage, t) === was.after) setCounter(planner, was.stage, t, was.counter);
  if (was.five && same(t.source, was.five)) t.source = was.source;
}
