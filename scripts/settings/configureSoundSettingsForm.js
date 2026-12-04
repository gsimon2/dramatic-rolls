import constants from "../../constants.js";
import { getFormApplicationClass, getFilePickerClass } from "../compat.js";
import soundEffectController from "../controllers/soundEffectController.js";
import { defaultSettings } from "./settings.js";

const SOUND_LISTS = ["critSounds", "fumbleSounds"];

const deepClone = (obj) => JSON.parse(JSON.stringify(obj));

export class ConfigureSoundSettingsForm extends getFormApplicationClass() {
   static get defaultOptions() {
      return foundry.utils.mergeObject(super.defaultOptions, {
         title: game.i18n.localize(`${constants.modName}.configure-sounds-settings-form.title`),
         id: `${constants.modName}-configure-sounds-settings-form`,
         template: `modules/${constants.modName}/templates/sound-settings-form.handlebars`,
         width: 500,
         closeOnSubmit: true,
         scrollY: ["#crit-sounds-list", "#fumble-sounds-list"],
      });
   }

   /**
    * Working copy of the sound lists that the form edits until it is saved.
    *
    * All UI handlers read from and write to this object by list name and
    * index. Nothing relies on getData() returning the same array references
    * (which older cores happened to do via mergeObject, but newer cores do
    * not guarantee), and the cached world setting is never mutated directly.
    */
   storedSettings = null;

   getData(options) {
      if (!this.storedSettings) {
         const settings = game.settings.get(constants.modName, "settings");
         this.storedSettings = {
            critSounds: deepClone(settings?.critSounds ?? defaultSettings.critSounds),
            fumbleSounds: deepClone(settings?.fumbleSounds ?? defaultSettings.fumbleSounds),
         };
      }

      return {
         acceptedSoundFormats:
            "audio/mpeg,audio/ogg,audio/x-flac,audio/flac,audio/wav,audio/webm",
         critSounds: deepClone(this.storedSettings.critSounds),
         fumbleSounds: deepClone(this.storedSettings.fumbleSounds),
      };
   }

   activateListeners(html) {
      super.activateListeners(html);
      const root = html instanceof HTMLElement ? html : html[0];

      root
         .querySelector('button[name="reset"]')
         ?.addEventListener("click", (e) => this.onReset(e));
      root
         .querySelector("#add-crit-sound-button")
         ?.addEventListener("click", (e) => this.openFilePicker(e, "critSounds"));
      root
         .querySelector("#add-fumble-sound-button")
         ?.addEventListener("click", (e) => this.openFilePicker(e, "fumbleSounds"));

      root.querySelectorAll("[data-sound-action]").forEach((el) => {
         const list = el.dataset.soundList;
         const index = Number(el.dataset.soundIndex);
         if (!SOUND_LISTS.includes(list) || Number.isNaN(index)) return;

         switch (el.dataset.soundAction) {
            case "toggle":
               el.addEventListener("change", (e) =>
                  this.onEnableToggle(e, list, index)
               );
               break;
            case "volume":
               el.addEventListener("input", (e) =>
                  this.onVolumeInput(e, list, index)
               );
               el.addEventListener("change", (e) =>
                  this.onVolumeInput(e, list, index)
               );
               break;
            case "play":
               el.addEventListener("click", (e) =>
                  this.onPlaySound(e, list, index)
               );
               break;
            case "remove":
               el.addEventListener("click", (e) =>
                  this.onRemoveSound(e, list, index)
               );
               break;
         }
      });
   }

   getSound(list, index) {
      return this.storedSettings?.[list]?.[index];
   }

   openFilePicker(e, list) {
      e.preventDefault();
      e.stopPropagation();
      const FilePickerClass = getFilePickerClass();
      new FilePickerClass({
         type: "audio",
         displayMode: "list",
         canUpload: true,
         callback: (path) => this.onAddSound(list, path),
      }).render(true);
   }

   onAddSound(list, newFilePath) {
      this.storedSettings[list].push({
         enabled: true,
         path: newFilePath,
         isUserAddedSound: true,
         volume: 0.8,
      });
      this.render();
      this.scrollToBottom(list === "critSounds" ? "#crit-sounds-list" : "#fumble-sounds-list");
   }

   onRemoveSound(e, list, index) {
      e.preventDefault();
      e.stopPropagation();
      const sound = this.getSound(list, index);
      if (!sound?.isUserAddedSound) return;
      this.storedSettings[list].splice(index, 1);
      this.render();
   }

   onReset(e) {
      e?.preventDefault();
      this.storedSettings = {
         critSounds: deepClone(defaultSettings.critSounds),
         fumbleSounds: deepClone(defaultSettings.fumbleSounds),
      };
      this.render();
   }

   scrollToBottom(selector) {
      setTimeout(() => {
         const el = this.element?.[0]?.querySelector?.(selector) ??
            document.querySelector(selector);
         if (el) el.scrollTop = el.scrollHeight;
      }, 100);
   }

   onPlaySound(e, list, index) {
      e.preventDefault();
      e.stopPropagation();
      const sound = this.getSound(list, index);
      if (!sound) return;
      soundEffectController.playSound(
         {
            src: sound.path,
            volume: sound.volume,
            autoplay: true,
            loop: false,
         },
         false
      );
   }

   // Update state and the numeric read-out in place. No re-render is needed,
   // which also keeps the list's scroll position while dragging.
   onVolumeInput(e, list, index) {
      const sound = this.getSound(list, index);
      const value = Number(e.currentTarget.value);
      if (!sound || Number.isNaN(value)) return;
      sound.volume = value;
      const display = e.currentTarget
         .closest(".group-line")
         ?.querySelector(".volume-display");
      if (display) display.value = value;
   }

   // Read the checkbox's real state rather than toggling, so the stored value
   // can never drift from what the user sees.
   onEnableToggle(e, list, index) {
      const sound = this.getSound(list, index);
      if (!sound) return;
      sound.enabled = !!e.currentTarget.checked;
   }

   async _updateObject(event, formData) {
      const updatedSettings = {
         ...game.settings.get(constants.modName, "settings"),
         critSounds: deepClone(this.storedSettings.critSounds),
         fumbleSounds: deepClone(this.storedSettings.fumbleSounds),
      };

      await game.settings.set(constants.modName, "settings", updatedSettings);
   }
}
