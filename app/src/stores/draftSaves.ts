/**
 * Stage 31: the open composer and quick reply save a few seconds after the last key. When the
 * window closes or the app quits, the shell asks the page to save now (`useDraftSaves`); each
 * writing surface registers here how it does that. No state of the interface, so no store.
 */
type Save = () => Promise<unknown>;

const saves = new Set<Save>();

/** `save` runs when the page has to go; the answer takes it out again. */
export function registerDraftSave(save: Save): () => void {
  saves.add(save);
  return () => {
    saves.delete(save);
  };
}

/** Saves everything that was typed; false when a part of it could not be saved. */
export async function saveOpenDrafts(): Promise<boolean> {
  // Leaving the field turns a recipient that is still being typed into an address of the draft.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  const results = await Promise.allSettled([...saves].map((save) => save()));
  return results.every((result) => result.status === "fulfilled");
}
