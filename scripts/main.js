import {
   registerSettings,
   handleMigrationSettings,
} from "./settings/settings.js";
import constants from "../constants.js";
import { initRollCollection } from "./rollCollector.js";
import { parseFromGurpsRoll } from "./utils.js";
import animationController from "./controllers/animationController.js";
import { getDieClass } from "./compat.js";

Hooks.on("init", () => {
   registerSettings();

   if (constants.debugMode) {
      CONFIG.debug.hooks = true;
      CONFIG.debug.audio = true;
      CONFIG.debug.dice = true;
      CONFIG.debug.rollParsing = true;
   }
});

Hooks.on("ready", () => {
   handleMigrationSettings();
   initRollCollection();
});

export const handleEffects = (rolls, isPublic = true) => {
   const shouldPlay =
      isPublic ||
      !game.settings.get(constants.modName, "trigger-on-public-only");
   const shouldBroadcastToOtherPlayers = isPublic;
   const summarizedDieRolls = getSummarizedDieRolls(rolls);
   const systemResults = rolls.map(getSystemCritState);
   const { isCrit, isOverrideCrit } = determineIfCrit(
      summarizedDieRolls,
      systemResults
   );
   const { isFumble, isOverrideFumble } = determineIfFumble(
      summarizedDieRolls,
      systemResults
   );

   if (constants.debugMode) {
      console.log("dramatic-rolls | handleEffects", {
         rolls,
         summarizedDieRolls,
         systemResults,
         isCrit,
         isOverrideCrit,
         isFumble,
         isOverrideFumble,
      });
   }

   if (shouldPlay && isCrit) {
      animationController.playCriticalAnimation(
         isOverrideCrit ? "Crit!" : 20,
         shouldBroadcastToOtherPlayers
      );
   }

   if (shouldPlay && isFumble) {
      animationController.playFumbleAnimation(
         isOverrideFumble ? "Fumble!" : 1,
         shouldBroadcastToOtherPlayers
      );
   }
};

const getSettingSafe = (key) => {
   try {
      return game.settings.get(constants.modName, key);
   } catch {
      // Setting is only registered for its matching system.
      return false;
   }
};

/**
 * Crit/fumble as decided by the game system itself, independent of whether
 * a d20 showed a natural 20 or 1. Evaluated per roll, not per die, so it
 * still works when a system's roll has no plain Die terms.
 */
const getSystemCritState = (roll) => {
   const none = { isCrit: false, isFumble: false };
   if (!roll) return none;

   switch (game.system.id) {
      case "pf2e": {
         if (!getSettingSafe("pf2e-trigger-on-degree-of-success")) return none;
         const dos = roll.options?.degreeOfSuccess ?? roll.degreeOfSuccess;
         return { isCrit: dos === 3, isFumble: dos === 0 };
      }
      case "dnd5e": {
         if (!getSettingSafe("dnd5e-trigger-on-system-critical")) return none;
         // Only d20 tests. Damage rolls also expose isCritical (for crit
         // damage), which must not re-trigger the effect.
         const D20Roll = CONFIG.Dice?.D20Roll;
         if (!D20Roll || !(roll instanceof D20Roll)) return none;
         return { isCrit: roll.isCritical === true, isFumble: roll.isFumble === true };
      }
      case "gurps": {
         try {
            const { isCritSuccess, isCritFailure } = parseFromGurpsRoll(roll);
            return { isCrit: !!isCritSuccess, isFumble: !!isCritFailure };
         } catch (err) {
            if (constants.debugMode) console.warn("dramatic-rolls | GURPS parse failed", err);
            return none;
         }
      }
      default:
         return none;
   }
};

const getSummarizedDieRolls = (rolls) => {
   const Die = getDieClass();
   return rolls.flatMap((roll) =>
      (roll?.terms ?? [])
         .filter((term) => term instanceof Die)
         .flatMap((term) => {
            // Read straight off the term (no object spread), so this works
            // whether faces/results are own properties or accessors.
            const faces = term.faces ?? term._faces;
            return (term.results ?? [])
               .filter((r) => r.active)
               .map((r) => ({ faces, result: r.result }));
         })
   );
};

const hasNatural = (summarizedDieRolls, value) =>
   summarizedDieRolls.some((r) => r.faces === 20 && r.result === value);

const determineIfCrit = (summarizedDieRolls, systemResults) => {
   const natural = hasNatural(summarizedDieRolls, 20);
   const system = systemResults.some((r) => r.isCrit);
   return {
      isCrit: natural || system || !!constants.overrideCrit,
      isOverrideCrit: !natural && system,
   };
};

const determineIfFumble = (summarizedDieRolls, systemResults) => {
   const natural = hasNatural(summarizedDieRolls, 1);
   const system = systemResults.some((r) => r.isFumble);
   return {
      isFumble: natural || system || !!constants.overrideFumble,
      isOverrideFumble: !natural && system,
   };
};
