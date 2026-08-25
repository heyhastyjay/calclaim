/**
 * Immigration-status answers stay in process memory only – never written to
 * the session DB, session logs, or analytics. Cleared on finish / erase / restart.
 * That answer is not stored in the session or QC logs.
 */

export type ImmigrationAnswer = "eligible" | "ineligible" | "declined";

/** Program fields the immigration gate reads. */
export type ImmigrationGatedProgram = {
  requiresCitizenOrEligibleImmigrant?: boolean;
  requiresIneligibleImmigrantStatus?: boolean;
};

/**
 * Citizen-gated programs (CalFresh, SSI, …) unlock only on Yes.
 * Non-citizen programs (CAPI, CFAP) unlock on No *or* Prefer not to say –
 * decline shows those offerings without treating the household as ineligible.
 */
export function passesImmigrationGate(
  program: ImmigrationGatedProgram,
  status: ImmigrationAnswer | null,
): boolean {
  if (program.requiresCitizenOrEligibleImmigrant) {
    return status === "eligible";
  }
  if (program.requiresIneligibleImmigrantStatus) {
    return status === "ineligible" || status === "declined";
  }
  return true;
}

const answers = new Map<string, ImmigrationAnswer>();
/** Users currently on the immigration-status prompt – text replies are not logged. */
const awaitingPrompt = new Set<string>();

export function getImmigrationAnswer(
  userId: string,
): ImmigrationAnswer | null {
  return answers.get(userId) ?? null;
}

export function setImmigrationAnswer(
  userId: string,
  answer: ImmigrationAnswer,
): void {
  answers.set(userId, answer);
  awaitingPrompt.delete(userId);
}

export function clearImmigrationAnswer(userId: string): void {
  answers.delete(userId);
  awaitingPrompt.delete(userId);
}

export function markAwaitingImmigrationPrompt(userId: string): void {
  awaitingPrompt.add(userId);
}

/** True while the immigration-status question is on screen (answer not yet chosen). */
export function isAwaitingImmigrationPrompt(userId: string): boolean {
  return awaitingPrompt.has(userId);
}
