// Paying hired guards (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.2.2 daily wages), with
// Sam's call in docs/rules-adaptation.md (Chrome Wastes: Hired guards) on who leaves unpaid.

/**
 * Who stays for what the crew can pay today, and who leaves: the dearest first, and of two at the
 * same wage the one hired last, until the rest can be paid.
 */
export function payroll<T extends { wage: number }>(
  guards: readonly T[],
  dollars: number,
): { stay: T[]; leave: T[] } {
  const stay = [...guards];
  const leave: T[] = [];
  let due = stay.reduce((sum, g) => sum + g.wage, 0);
  while (due > dollars) {
    const top = Math.max(...stay.map((g) => g.wage));
    leave.push(...stay.splice(stay.map((g) => g.wage).lastIndexOf(top), 1));
    due -= top;
  }
  return { stay, leave };
}
