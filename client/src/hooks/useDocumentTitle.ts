import { useEffect } from "react";

export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} – Cyantra` : "Cyantra – Cyber Security Solutions";
  }, [title]);
}
