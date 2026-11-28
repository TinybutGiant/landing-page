export type GuideFormGateInput = {
    authLoading: boolean;
    hasUser: boolean;
    isStatePending: boolean;
    isStateFetching: boolean;
    isLeavingGuideForm: boolean;
  };
  
  /**
   * Whether BecomeGuidePage should render nothing instead of GuideForm.
   *
   * Only the first load of the application state may hold the form. A background
   * refetch (e.g. after the network reconnects) must not, otherwise GuideForm
   * unmounts and unsaved input is lost. The redirect effect still runs once the
   * refetch settles, so a submitted application still leaves the form.
   */
export function shouldHoldGuideForm(input: GuideFormGateInput): boolean {
    if (input.authLoading) return true;
    if (input.isLeavingGuideForm) return true;
    return input.hasUser && input.isStatePending;
}

/** The parts of a browser-stored anonymous Guide draft that decide whether it still needs this site. */
export type LocalGuideDraftSnapshot = {
  migrationStatus: string;
  lastCompletedStep: number;
  authCheckpointReached: boolean;
  formData?: { name?: unknown; occupation?: unknown; residenceInfo?: unknown };
} | null;

const hasText = (value: unknown) => typeof value === "string" && value.trim() !== "";

/**
 * True when this browser holds a draft that was never handed off to an account.
 * Such a draft lives only in this site's storage (the main site cannot read it),
 * so the applicant must finish the handoff here or the draft would be stranded.
 */
export function hasUnsentLocalGuideDraft(draft: LocalGuideDraftSnapshot): boolean {
  if (!draft) return false;
  if (draft.migrationStatus === "migrated" || draft.migrationStatus === "superseded") return false;
  return (
    draft.lastCompletedStep >= 1 ||
    draft.authCheckpointReached ||
    hasText(draft.formData?.name) ||
    hasText(draft.formData?.occupation) ||
    hasText(draft.formData?.residenceInfo)
  );
}

/**
 * The Guide application lives on the main site. This site keeps its own form only
 * for an applicant whose unsent browser draft would otherwise be stranded. A
 * signed-in applicant who already has a server application goes to the main site
 * either way: the server copy is authoritative there and a local draft could not
 * be handed off over it.
 */
export function shouldKeepLandingGuideForm(input: {
  hasUser: boolean;
  hasServerApplication: boolean;
  localDraft: LocalGuideDraftSnapshot;
}): boolean {
  if (input.hasUser && input.hasServerApplication) return false;
  return hasUnsentLocalGuideDraft(input.localDraft);
}

/** Main-site path for the application, keeping attribution, resume/preview intent and language. */
export function mainSiteApplicationPath(search: string, locale: string): string {
  const current = new URLSearchParams(search);
  const next = new URLSearchParams();
  for (const key of ["from", "resume", "step"]) {
    const value = current.get(key);
    if (value) next.set(key, value);
  }
  if (!next.has("from")) next.set("from", "guide-landing");
  next.set("locale", locale);
  return `/become-guide?${next.toString()}`;
}
