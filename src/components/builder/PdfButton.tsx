/** Downloads a sheet already computed, as a PDF. */
import { useState } from "preact/hooks";
import type { Sheet } from "../../lib/builder/sheet";
import { downloadPdf } from "./download";

export default function PdfButton({ sheet }: { sheet: Sheet }) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const download = () => {
    setState("busy");
    downloadPdf(sheet).then(
      () => setState("idle"),
      () => setState("failed"),
    );
  };
  return (
    <>
      <button type="button" class="builder-button primary" disabled={state === "busy"} onClick={download}>
        {state === "busy" ? "Création du PDF…" : "Télécharger le PDF"}
      </button>
      {state === "failed" && (
        <p class="builder-note" role="alert">
          Le PDF n'a pas pu être créé. Réessayez.
        </p>
      )}
    </>
  );
}
