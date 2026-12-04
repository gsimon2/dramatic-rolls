/**
 * Version-compatibility helpers.
 *
 * Foundry has been moving globals into namespaces (v12: foundry.dice.*,
 * v13: foundry.appv1.*, foundry.applications.apps.*, foundry.audio.*) and
 * deprecating the old globals. Resolve each API lazily, preferring the
 * namespaced version and falling back to the legacy global so the module keeps
 * working on older cores without triggering deprecation warnings on newer ones.
 */

export const getFormApplicationClass = () =>
   globalThis.foundry?.appv1?.api?.FormApplication ?? globalThis.FormApplication;

export const getFilePickerClass = () =>
   globalThis.foundry?.applications?.apps?.FilePicker?.implementation ??
   globalThis.FilePicker;

export const getAudioHelper = () =>
   globalThis.foundry?.audio?.AudioHelper ?? globalThis.AudioHelper;

export const getDieClass = () =>
   globalThis.foundry?.dice?.terms?.Die ?? globalThis.Die;

/** ChatMessage#author replaced ChatMessage#user in v12. */
export const getMessageAuthor = (msg) => msg.author ?? msg.user;

/** Core major version, e.g. 11, 12, 13, 14. */
export const getCoreGeneration = () =>
   game.release?.generation ?? Number.parseInt(game.version ?? "0", 10);

/** Accepts either a jQuery object (AppV1, v12-) or an HTMLElement (AppV2, v13+). */
export const toElement = (html) =>
   html instanceof HTMLElement ? html : html?.[0] ?? null;
