import constants from "../constants.js";
import { handleEffects } from "./main.js";
import { getCoreGeneration, getMessageAuthor } from "./compat.js";

/**
 * Pending Rolls Map
 *  Key = msgId
 *  Value = {
 *    rolls: [Roll]
 *    isPublicRoll: boolean
 *  }
 */
let pendingRolls = new Map();
let diceSoNiceActive = false;

export const initRollCollection = () => {
   Hooks.on("createChatMessage", (msg) => {
      let rolls = msg.rolls;

      // Check for and parse inline rolls
      if (msg.content.indexOf("inline-roll") !== -1) {
         const inlineRolls = parseInlineRoll(msg);
         if (inlineRolls.length) {
            rolls = rolls.concat(inlineRolls);
         }
      }

      const isRoller = getMessageAuthor(msg)?.id == game.userId;
      const isPublicRoll = rolls.length && !msg.whisper.length;

      if (!!rolls.length && isRoller && !disableDueToNPC(msg.speaker)) {
         pendingRolls.set(msg.id, { rolls, isPublicRoll });
      }
   });

   // renderChatMessage was deprecated in v13 in favor of renderChatMessageHTML
   // (and is slated for removal). Only the message argument is used, so the
   // same handler works for both hooks.
   const renderHook =
      getCoreGeneration() >= 13 ? "renderChatMessageHTML" : "renderChatMessage";
   Hooks.on(renderHook, (msg) => {
      const storedInfo = pendingRolls.get(msg.id);

      if (!storedInfo) {
         return;
      }

      // Check for and parse inline rolls
      let rolls = msg.rolls;
      if (msg.content.indexOf("inline-roll") !== -1) {
         const inlineRolls = parseInlineRoll(msg);
         if (inlineRolls.length) {
            rolls = rolls.concat(inlineRolls);
         }
      }

      // Update the stored rolls with the determined results but delay handling effects until the
      // diceSoNice rolling animation is complete
      if (diceSoNiceActive) {
         pendingRolls.set(msg.id, {
            rolls: rolls,
            isPublicRoll: storedInfo.isPublicRoll,
         });
         return;
      }

      if (rolls) {
         handleEffects(rolls, storedInfo.isPublicRoll);
         pendingRolls.delete(msg.id);
      }
   });

   if (game.modules.get("dice-so-nice")?.active) {
      diceSoNiceActive = true;

      Hooks.on("diceSoNiceRollComplete", (msgId) => {
         const storedInfo = pendingRolls.get(msgId);

         if (storedInfo?.rolls) {
            handleEffects(storedInfo.rolls, storedInfo.isPublicRoll);
            pendingRolls.delete(msgId);
         }
      });
   }

   if (game.modules.get("midi-qol")?.active) {
      // Handles the midi-qol merge rolls onto one card setting
      Hooks.on("midi-qol.AttackRollComplete", (workflow) => {
         const rolls = [workflow.attackRoll];
         const isPublic = workflow.attackRoll.options.rollMode === "roll";
         !disableDueToNPC(workflow.speaker) && handleEffects(rolls, isPublic);
      });
   }
};

const disableDueToNPC = (speaker) => {
   const settingEnabled = game.settings.get(
      constants.modName,
      "disable-npc-rolls"
   );
   const actor = ChatMessage.getSpeakerActor(speaker);
   const actorHasPlayerOwner = actor ? actor.hasPlayerOwner : false;
   const isGM = game.users.get(game.userId).isGM;

   return settingEnabled && !actorHasPlayerOwner && isGM;
};

const parseInlineRoll = (msg) => {
   // Parse into an inert document so nothing in the message (images,
   // handlers) loads or runs. Search all descendants: v14's rich-text chat
   // input wraps content in <p>, so inline rolls are no longer top-level
   // nodes (a top-level-only jQuery .filter() misses them).
   const doc = new DOMParser().parseFromString(msg.content ?? "", "text/html");
   const elements = doc.querySelectorAll(".inline-roll.inline-result[data-roll]");

   const inlineRollList = [];
   elements.forEach((el) => {
      try {
         inlineRollList.push(Roll.fromJSON(decodeURIComponent(el.dataset.roll)));
      } catch (err) {
         if (constants.debugMode) {
            console.warn("dramatic-rolls | could not parse inline roll", err);
         }
      }
   });

   return inlineRollList;
};
