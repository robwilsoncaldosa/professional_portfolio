/** The one clock of the show: whatever the visitor's own says. */
export function now(ahead = 0) {
  const at = new Date(Date.now() + ahead * 60_000);
  const [hours, minutes, seconds] = [at.getHours(), at.getMinutes(), at.getSeconds()];
  const digits = String(hours).padStart(2, '0') + String(minutes).padStart(2, '0');
  return {
    /** Four of them, as on a digital clock. */
    digits,
    text: `${digits.slice(0, 2)}:${digits.slice(2)}`,
    /** The hands of a dial, turned from twelve: hour, minute, second. */
    hands: [((hours % 12) + minutes / 60) / 12, minutes / 60, seconds / 60].map((part) => part * Math.PI * 2) as [number, number, number],
  };
}
