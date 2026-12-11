export const questionLimit = 600;

export type TextPreviewState = {
  status:
    | "idle"
    | "invalid"
    | "missing"
    | "unconfigured"
    | "limited"
    | "unavailable"
    | "handoff"
    | "answer";
  history: string[];
  text?: string;
  sourceTitle?: string;
};
