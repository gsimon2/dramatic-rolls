import constants from "../../constants.js";
import soundEffectController from "../controllers/soundEffectController.js";
import { toElement } from "../compat.js";

const SETTING_NAME = "sound-volume-multiplier";
const PREVIEW_DELAY_MS = 500;
const MAX_LOOKUP_ATTEMPTS = 20; // ~2 seconds at 100ms

/**
 * Find the player volume control in the Settings window.
 *
 * The markup differs by core version: v11/v12 render a plain
 * <input type="range" id="settings-config-...">, while v13+ (ApplicationV2)
 * render a <range-picker name="..."> custom element whose id may differ. The
 * name attribute is the stable hook across versions.
 */
const findSlider = (root) => {
   const name = `${constants.modName}.${SETTING_NAME}`;
   const scope = root ?? document;
   return (
      scope.querySelector(`[name="${name}"]`) ??
      document.getElementById(`settings-config-${name}`)
   );
};

const playPreview = (volume) => {
   const settings = game.settings.get(constants.modName, "settings");
   const allEnabledSounds = [
      ...(settings?.critSounds ?? []).filter((s) => s.enabled),
      ...(settings?.fumbleSounds ?? []).filter((s) => s.enabled),
   ];
   if (allEnabledSounds.length === 0) return;

   const randomSound =
      allEnabledSounds[Math.floor(Math.random() * allEnabledSounds.length)];
   soundEffectController.playSound(
      {
         src: randomSound.path,
         volume: randomSound.volume,
         autoplay: true,
         loop: false,
      },
      false,
      volume
   );
};

const attachListener = (root) => {
   const slider = findSlider(root);
   if (!slider) return false;
   if (slider.dataset.volumeListenerAttached) return true;
   slider.dataset.volumeListenerAttached = "true";

   let debounceTimeout = null;
   const onChange = (event) => {
      // range-picker (v13+) exposes .value on itself; read the event target
      // first and fall back to the control.
      const value = Number.parseFloat(event.target?.value ?? slider.value);
      if (Number.isNaN(value)) return;

      clearTimeout(debounceTimeout);
      debounceTimeout = setTimeout(() => {
         debounceTimeout = null;
         playPreview(value);
      }, PREVIEW_DELAY_MS);
   };

   // "input" fires while dragging; "change" covers controls that only emit
   // on release. The debounce collapses both into a single preview.
   slider.addEventListener("input", onChange);
   slider.addEventListener("change", onChange);
   return true;
};

export const registerSoundMultiplierSettingHelper = () => {
   const onRender = (app, html) => {
      const root = toElement(html);
      if (attachListener(root)) return;

      // The settings window may render tabs lazily; retry briefly, but never
      // poll forever if the control is not on the page.
      let attempts = 0;
      const checkInterval = setInterval(() => {
         attempts += 1;
         if (attachListener(root) || attempts >= MAX_LOOKUP_ATTEMPTS) {
            clearInterval(checkInterval);
         }
      }, 100);
   };

   Hooks.on("renderSettingsConfig", onRender);
};
