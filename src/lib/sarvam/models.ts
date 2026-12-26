export const SARVAM_BASE_URL = "https://api.sarvam.ai";

export const SARVAM_ENDPOINTS = {
  speechToText: "https://api.sarvam.ai/speech-to-text",
  textToSpeech: "https://api.sarvam.ai/text-to-speech",
  translate: "https://api.sarvam.ai/translate",
  decisions: "https://api.sarvam.ai/v2/systemone",
  chatCompletions: "https://api.sarvam.ai/v2/chat/completions",
  docAiExtract: "https://api.sarvam.ai/doc-ai/v1/job/extract",
  docAiParse: "https://api.sarvam.ai/doc-ai/v1/job/parse",
  docAiJobBase: "https://api.sarvam.ai/doc-ai/v1/job",
} as const;

export const SARVAM_MODELS = {
  stt: "saaras:v4",
  tts: "bulbul:v4-flash",
  translate: "mayura:v1",
  prism: "sarvam-prism",
  llm: "sarvam-105b",
  docAi: "sarvam-vision-v1",
} as const;

export type SarvamEndpointKey = keyof typeof SARVAM_ENDPOINTS;
export type SarvamModelKey = keyof typeof SARVAM_MODELS;
