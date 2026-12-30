/** How a fight looks from its trial fights (useWastesThreat.ts), or that they still run. */
export const ThreatLines = ({ lines }: { lines: string[] | null }) => (
  <>
    {(lines ?? ['Weighing the odds…']).map((text) => (
      <p key={text} class="hint">
        {text}
      </p>
    ))}
  </>
);
