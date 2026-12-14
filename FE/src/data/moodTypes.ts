import type { ContentMetadata } from "./contentMetadata";
import checkInCatalog from "../../../shared/checkin-catalog.json";

export type MoodKey = (typeof checkInCatalog.moods)[number]["label"];
export const MOOD_CONTEXTS = checkInCatalog.contexts;
export type MoodContextKey = (typeof MOOD_CONTEXTS)[number]["key"];

export interface SignalData {
  resultToken?: string;
  id: string;
  contextKey?: MoodContextKey;
  metadata: ContentMetadata;
  aiExplanation?: {
    provider: string;
    reflection: string;
    action: { title: string; description: string };
  };
  mood: MoodKey;
  moodDesc: string;
  badge: string;
  poem: { line1: string; line2: string; subtext: string };
  research: { title: string; source: string; region: string; note: string };
  reflection: {
    title: string;
    highlightWord: string;
    content: string;
    advice: string;
    signalNumber: string;
  };
  action: {
    title: string;
    duration: string;
    description: string;
    buttonLabel: string;
    tag: string;
  };
  artwork: { tag: string; image: string; caption: string };
  loadingFacts: {
    breathingText: string;
    thoughtTitle: string;
    thoughtContent: string;
    originTitle: string;
    originContent: string;
    stepText: string;
  };
  guestPreview: { title: string; message: string };
}
