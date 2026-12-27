/** Build-time only: classes and their level 1 choices for the character builder. */
import { entries } from "../data.ts";
import type { Entry } from "../types.ts";
import { parseAttributes } from "./attributes.ts";
import {
  CLASS_CASTING,
  CLASS_GROUPS,
  DEITY_CLASSES,
  type GroupRule,
  KEY_ATTRIBUTE_FIXES,
  SAVE_PATHS,
  SKILL_FIXES,
  SPELL_ATTRIBUTES,
} from "./class-rules.ts";
import { fact, factHtml, option, relatedFeats } from "./entry-options.ts";
import { gifts } from "./gifts.ts";
import { grantedSpells } from "./granted-spells.ts";
import { grantedSkills, linkedSkills, parseKeyAttribute, parseRank, parseTradition, rankMap, stripTags } from "./parse.ts";
import type { ChoiceGroup, ClassLevel, ClassOption, SkillDef } from "./types.ts";

function choiceGroup(rule: GroupRule, classId: string, features: Entry[], containers: Set<string>, skillNames: Map<string, string>): ChoiceGroup {
  const options = rule.options.flatMap((pattern) => {
    if (!pattern.endsWith("*")) return features.filter((f) => f.id === pattern);
    const prefix = pattern.slice(0, -1);
    return features.filter((f) => f.level === 1 && f.id.startsWith(prefix) && !containers.has(f.id) && (!f.traits.length || f.traits.includes(classId)));
  });
  return {
    id: rule.id,
    title: rule.title,
    pick: rule.pick ?? 1,
    options: options.map((e) => {
      const text = stripTags(e.description.value);
      const spells = CLASS_CASTING[classId] ? grantedSpells(e.description.value) : [];
      return {
        ...option(e, 200),
        ...grantedSkills(text, skillNames),
        ...gifts([e]),
        ...parseKeyAttribute(text),
        ...(CLASS_CASTING[classId]?.tradition === null && { tradition: parseTradition(text) }),
        ...(spells.length > 0 && { spells }),
      };
    }),
  };
}

/** The class table above level 1. Its generic steps are told apart by their link or label. */
function classLevels(e: Entry): ClassLevel[] {
  return (e.progression ?? [])
    .filter((p) => p.level > 1)
    .map(({ level, items }) => {
      const gives = (key: string) => items.some((i) => i.href === key || i.label === key);
      const features = items.filter((i) => i.preview);
      const ranks: ClassLevel["ranks"] = {};
      for (const f of features) for (const [key, rank] of Object.entries(f.ranks ?? {}) as [keyof typeof ranks, number][]) ranks[key] = Math.max(ranks[key] ?? 0, rank);
      return {
        level,
        features: features.map((f) => ({ name: f.label, path: f.preview })),
        classFeat: gives("#dons-de-classe"),
        ancestryFeat: gives("/dons-ancestraux/"),
        skillFeat: gives("/dons-de-competence/"),
        generalFeat: gives("/dons-generaux/"),
        skillIncrease: gives("Amélioration de compétence"),
        boosts: gives("Primes d'attributs"),
        saveRank: SAVE_PATHS[e.id]?.[level],
        ranks,
      };
    });
}

export function buildClasses(skills: SkillDef[]): ClassOption[] {
  const features = entries("classFeatures");
  const skillNames = new Map(skills.map((s) => [s.name, s.id]));
  return entries("classes").map((e) => {
    const attacks = rankMap(factHtml(e, "Attaques") ?? "");
    const defenses = rankMap(factHtml(e, "Défenses") ?? "");
    const saves = rankMap(factHtml(e, "Jets de sauvegarde") ?? "");
    const skillFact = factHtml(e, "Compétences") ?? "";
    const fixes = SKILL_FIXES[e.id];
    const first = e.progression?.find((p) => p.level === 1)?.items ?? [];
    const keyAttributes = KEY_ATTRIBUTE_FIXES[e.id] ?? parseAttributes(fact(e, "Caractéristique principale") ?? "");
    // "Ordre druidique" itself is a feature of the class, not one of the orders.
    const containers = new Set(first.flatMap((i) => i.href?.match(/^\/aptitudes\/(.+)\/$/)?.[1] ?? []));
    const hp = parseInt(fact(e, "Points de vie") ?? "0", 10);
    const own = first.flatMap((i) => features.find((f) => i.href === `/aptitudes/${f.id}/`) ?? []);
    return {
      ...option(e),
      ...gifts([e, ...own]),
      hp,
      keyAttributes,
      perception: parseRank(fact(e, "Perception")),
      saves: { fortitude: saves.get("vigueur") ?? 0, reflex: saves.get("réflexes") ?? 0, will: saves.get("volonté") ?? 0 },
      skills: [...linkedSkills(skillFact), ...(fixes?.fixed ?? [])],
      skillChoice: fixes?.choice,
      skillPicks: Number(/(\d+) compétences? supplémentaire/.exec(stripTags(skillFact))?.[1] ?? 0),
      attacks: {
        unarmed: attacks.get("attaques à mains nues") ?? 0,
        simple: attacks.get("armes simples") ?? 0,
        martial: attacks.get("armes de guerre") ?? 0,
        advanced: attacks.get("armes évoluées") ?? 0,
      },
      special: { firearm: attacks.get("armes à feu simples et de guerre") ?? 0, bomb: attacks.get("bombes alchimiques") ?? 0 },
      defenses: {
        unarmored: defenses.get("sans armure") ?? 0,
        light: defenses.get("armure légère") ?? 0,
        medium: defenses.get("armure intermédiaire") ?? 0,
        heavy: defenses.get("armure lourde") ?? 0,
      },
      hasClassDc: factHtml(e, "DD de classe") !== undefined,
      hasSpellDc: factHtml(e, "Sorts") !== undefined,
      spellAttribute: SPELL_ATTRIBUTES[e.id],
      needsDeity: DEITY_CLASSES.has(e.id),
      casting: CLASS_CASTING[e.id],
      features: first.flatMap((i) => (i.href?.startsWith("/aptitudes/") ? [{ name: i.label, path: i.href.replace(/^\/|\/$/g, "") }] : [])),
      groups: (CLASS_GROUPS[e.id] ?? []).map((rule) => choiceGroup(rule, e.id, features, containers, skillNames)),
      hasClassFeat: first.some((i) => i.href === "#dons-de-classe"),
      feats: relatedFeats(e),
      progress: classLevels(e),
      meta: `${fact(e, "Caractéristique principale") ?? "Intelligence ou Charisme"} · ${hp} PV`,
    };
  });
}
