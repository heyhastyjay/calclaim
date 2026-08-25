/** Gate-feeder programs shown as multiselect options. */
export const GATE_OPTIONS = [
  { id: "medi_cal", label: "Medi-Cal" },
  { id: "calfresh", label: "CalFresh" },
  { id: "ssi", label: "Supplemental Security Income (SSI)" },
  { id: "calworks", label: "CalWORKs" },
  { id: "capi", label: "Cash Assistance Program for Immigrants (CAPI)" },
  { id: "ga_gr", label: "General Assistance / General Relief (GA/GR)" },
  { id: "cmsp", label: "County Medical Services Program (CMSP)" },
  { id: "wic", label: "Women, Infants, and Children (WIC)" },
] as const;

/** Sentinel in `alreadyOn` while on the gate step: "none of these programs". */
export const GATE_NONE_ID = "none";

export const MULTISELECT_DONE_LABEL = "Done";
