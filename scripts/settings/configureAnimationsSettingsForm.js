import constants from "../../constants.js";
import { getFormApplicationClass } from "../compat.js";
import { defaultSettings } from "./settings.js";
import animationController from "../controllers/animationController.js";

const ANIMATION_LISTS = ["criticalAnimations", "fumbleAnimations"];

// Merge the stored enabled flags onto the full list of known animations, so
// newly added animations appear (enabled) and removed ones are dropped.
const toStoredList = (known, stored) =>
   known.map((animation) => ({
      id: animation.id,
      enabled: stored?.find((a) => a.id === animation.id)?.enabled ?? true,
   }));

export class ConfigureAnimationSettingsForm extends getFormApplicationClass() {
   static get defaultOptions() {
      return foundry.utils.mergeObject(super.defaultOptions, {
         title: game.i18n.localize(
            `${constants.modName}.configure-animations-settings-form.title`
         ),
         id: `${constants.modName}-configure-animations-settings-form`,
         template: `modules/${constants.modName}/templates/animation-settings-form.handlebars`,
         width: 500,
         closeOnSubmit: true,
         scrollY: ["#crit-animations-list", "#fumble-animations-list"],
      });
   }

   /** Working copy edited by the form until saved; see the sound form. */
   storedSettings = null;

   loadStoredSettings(source) {
      this.storedSettings = {
         criticalAnimations: toStoredList(
            animationController.criticalAnimations,
            source?.criticalAnimations
         ),
         fumbleAnimations: toStoredList(
            animationController.fumbleAnimations,
            source?.fumbleAnimations
         ),
      };
   }

   getData(options) {
      if (!this.storedSettings) {
         this.loadStoredSettings(
            game.settings.get(constants.modName, "settings")
         );
      }

      const withNames = (known, stored) =>
         known.map((animation, index) => ({
            id: animation.id,
            name: animation.name,
            enabled: stored[index].enabled,
         }));

      return {
         criticalAnimations: withNames(
            animationController.criticalAnimations,
            this.storedSettings.criticalAnimations
         ),
         fumbleAnimations: withNames(
            animationController.fumbleAnimations,
            this.storedSettings.fumbleAnimations
         ),
      };
   }

   activateListeners(html) {
      super.activateListeners(html);
      const root = html instanceof HTMLElement ? html : html[0];

      root
         .querySelector('button[name="reset"]')
         ?.addEventListener("click", (e) => this.onReset(e));

      root.querySelectorAll("[data-animation-action]").forEach((el) => {
         const list = el.dataset.animationList;
         const index = Number(el.dataset.animationIndex);
         if (!ANIMATION_LISTS.includes(list) || Number.isNaN(index)) return;

         if (el.dataset.animationAction === "toggle") {
            el.addEventListener("change", (e) =>
               this.onEnableToggle(e, list, index)
            );
         } else if (el.dataset.animationAction === "play") {
            el.addEventListener("click", (e) =>
               this.onPlayAnimation(e, list, index)
            );
         }
      });
   }

   onReset(e) {
      e?.preventDefault();
      this.loadStoredSettings(defaultSettings);
      this.render();
   }

   onPlayAnimation(e, list, index) {
      e.preventDefault();
      e.stopPropagation();
      const id = this.storedSettings[list][index]?.id;
      if (!id) return;
      animationController.playById(id, list === "criticalAnimations" ? 20 : 1);
   }

   onEnableToggle(e, list, index) {
      const animation = this.storedSettings[list][index];
      if (!animation) return;
      animation.enabled = !!e.currentTarget.checked;
   }

   async _updateObject(event, formData) {
      const updatedSettings = {
         ...game.settings.get(constants.modName, "settings"),
         criticalAnimations: this.storedSettings.criticalAnimations.map(
            ({ id, enabled }) => ({ id, enabled })
         ),
         fumbleAnimations: this.storedSettings.fumbleAnimations.map(
            ({ id, enabled }) => ({ id, enabled })
         ),
      };

      await game.settings.set(constants.modName, "settings", updatedSettings);
   }
}
