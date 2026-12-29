/** Opens a character of this browser and stores it again after each change. */
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { emptyDraft } from "../../lib/builder/draft";
import { isCharacterId, migrateLegacyDraft, newId, readCharacter, type SavedCharacter, writeCharacter } from "../../lib/builder/portfolio";
import type { Draft } from "../../lib/builder/types";

export interface Opened {
  id: string;
  draft: Draft;
  /** Date of the last save, null for a character not stored yet. */
  savedAt: string | null;
  /** Why the requested character could not be opened. */
  notice?: string;
}

/** The character named in the address (?id=…), or a new one. */
export function openCharacter(): Opened {
  const blank = (notice?: string): Opened => ({ id: newId(), draft: emptyDraft(), savedAt: null, notice });
  const id = new URLSearchParams(location.search).get("id");
  try {
    migrateLegacyDraft(localStorage);
    if (id === null) return blank();
    const saved = isCharacterId(id) ? readCharacter(localStorage, id) : null;
    if (saved === null) return blank("Ce personnage n'est pas dans ce navigateur : vous partez d'une feuille vierge.");
    if (saved === "unreadable") return blank("L'enregistrement de ce personnage est illisible : vous partez d'une feuille vierge.");
    return { id, draft: saved.draft, savedAt: saved.updatedAt };
  } catch {
    return blank();
  }
}

export interface SaveState {
  savedAt: string | null;
  /** The browser refused to store: private browsing or full storage. */
  failed: boolean;
}

export function useSavedCharacter(opened: Opened, draft: Draft) {
  const [state, setState] = useState<SaveState>({ savedAt: opened.savedAt, failed: false });
  const changed = useRef(false);

  const current = (): SavedCharacter => ({ id: opened.id, updatedAt: new Date().toISOString(), draft });

  const save = (): boolean => {
    const character = current();
    try {
      writeCharacter(localStorage, character);
      const address = `?id=${opened.id}`;
      if (location.search !== address) history.replaceState(history.state, "", address);
      setState({ savedAt: character.updatedAt, failed: false });
      return true;
    } catch {
      // The builder still works, and says that nothing is kept.
      setState((s) => ({ ...s, failed: true }));
      return false;
    }
  };

  // Right after rendering, not after painting: leaving the page at once loses nothing.
  useLayoutEffect(() => {
    // Opening a character is not a change: nothing is stored until the player does something.
    if (changed.current) save();
  }, [draft]);

  return {
    state,
    save,
    current,
    markChanged: () => {
      changed.current = true;
    },
  };
}
