const modules = import.meta.glob('./*.json', { eager: true });

export const CONSORTIA = Object.values(modules)
  .map((mod) => mod.default)
  .filter((c) => c && c.id && Array.isArray(c.members))
  .sort((a, b) => a.displayName.localeCompare(b.displayName));

export function getConsortium(id) {
  return CONSORTIA.find((c) => c.id === id) || null;
}

/** Format agreement meta for UI: "hybrid, capped" | "hybrid+OA, no-cap" */
export function formatAgreementLabel(consortium) {
  if (!consortium) return null;
  const ta = consortium.taType || null;
  const capped =
    consortium.capped === 'yes' ? 'capped'
      : consortium.capped === 'no' ? 'no-cap'
        : null;
  if (ta && capped) return `${ta}, ${capped}`;
  return ta || capped || null;
}
