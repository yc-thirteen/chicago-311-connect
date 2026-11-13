import "@lovable.dev/ai-gateway";

/* MIT License

Copyright (c) [year] [fullname]

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
 */
declare namespace ModelContract_b0fe36aded90d454 {
export type paths = Record<string, never>;
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        Output_Answer: components["schemas"]["Output_NoulAnswer"] | components["schemas"]["Output_ScoreAnswer"] | components["schemas"]["Output_ChoiceAnswer"];
        Output_ChoiceAnswer: {
            choice: string;
            confidence: number;
            probabilities: {
                [key: string]: number;
            };
            
            type: "choice";
        };
        Output_NoulAnswer: {
            noul: number;
            
            type: "noul";
        };
        Output_ScoreAnswer: {
            confidence: number;
            legend: {
                [key: string]: string | {
                    [key: string]: unknown;
                } | unknown[] | null;
            };
            probabilities: {
                [key: string]: number;
            };
            score: number;
            
            type: "score";
        };
        Output_Usage: {
            input_tokens: number;
            output_tokens: number;
        };
        Request_ChoiceQuestion: {
            criteria: {
                [key: string]: string | {
                    [key: string]: unknown;
                } | unknown[] | null;
            };
            instructions: string | {
                [key: string]: unknown;
            } | unknown[] | null;
            
            type: "choice";
        };
        Request_NoulCriteria: {
            false?: string | {
                [key: string]: unknown;
            } | unknown[] | null;
            true?: string | {
                [key: string]: unknown;
            } | unknown[] | null;
        };
        Request_NoulQuestion: {
            criteria?: components["schemas"]["Request_NoulCriteria"] | null;
            instructions: string | {
                [key: string]: unknown;
            } | unknown[] | null;
            
            type: "noul";
        };
        Request_Question: components["schemas"]["Request_NoulQuestion"] | components["schemas"]["Request_ChoiceQuestion"] | components["schemas"]["Request_ScoreQuestion"];
        Request_ScoreQuestion: {
            criteria: (string | {
                [key: string]: unknown;
            } | unknown[] | null)[];
            instructions: string | {
                [key: string]: unknown;
            } | unknown[] | null;
            
            type: "score";
        };
        SystemOneRequest: {
            
            model: "typesafe/jev-1.13";
            questions: {
                [key: string]: components["schemas"]["Request_Question"];
            };
            state: string | {
                [key: string]: unknown;
            } | unknown[];
        };
        SystemOneResponse: {
            answers: {
                [key: string]: components["schemas"]["Output_Answer"];
            };
            model: string;
            usage: components["schemas"]["Output_Usage"];
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;

}
declare module "@lovable.dev/ai-gateway" {
  interface GeneratedModelsBySurface {
    "chat-completions": "google/gemini-2.5-flash" | "google/gemini-2.5-flash-image" | "google/gemini-2.5-flash-lite" | "google/gemini-2.5-pro" | "google/gemini-3-flash-preview" | "google/gemini-3-pro-image" | "google/gemini-3.1-flash-image" | "google/gemini-3.1-flash-lite" | "google/gemini-3.1-pro-preview" | "google/gemini-3.5-flash" | "google/gemini-3.6-flash" | "google/gemini-3.7-flash" | "google/gemini-3.8-flash" | "openai/chat-latest" | "openai/gpt-5" | "openai/gpt-5-mini" | "openai/gpt-5-nano" | "openai/gpt-5.2" | "openai/gpt-5.4" | "openai/gpt-5.4-mini" | "openai/gpt-5.4-nano" | "openai/gpt-5.5" | "openai/gpt-5.6-luna" | "openai/gpt-5.6-sol" | "openai/gpt-5.6-terra" | "openai/gpt-6-astra";
    "responses": "openai/chat-latest" | "openai/gpt-5" | "openai/gpt-5-mini" | "openai/gpt-5-nano" | "openai/gpt-5.2" | "openai/gpt-5.4" | "openai/gpt-5.4-mini" | "openai/gpt-5.4-nano" | "openai/gpt-5.4-pro" | "openai/gpt-5.5" | "openai/gpt-5.5-pro" | "openai/gpt-5.6-luna" | "openai/gpt-5.6-sol" | "openai/gpt-5.6-terra" | "openai/gpt-6-astra";
    "messages": never;
    "interactions": never;
    "image-generation": "google/gemini-2.5-flash-image" | "google/gemini-3-pro-image" | "google/gemini-3.1-flash-image" | "google/gemini-3.1-flash-lite-image" | "openai/gpt-image-1-mini" | "openai/gpt-image-2";
    "image-edit": "openai/gpt-image-1-mini" | "openai/gpt-image-2";
    "embeddings": "google/gemini-embedding-001" | "google/gemini-embedding-2" | "openai/text-embedding-3-large" | "openai/text-embedding-3-small";
    "speech": "google/gemini-2.5-flash-lite-preview-tts" | "google/gemini-2.5-flash-tts" | "google/gemini-2.5-pro-tts" | "google/gemini-3.1-flash-tts-preview" | "openai/gpt-4o-mini-tts";
    "transcription": "google/gemini-3.5-transcribe" | "openai/gpt-4o-mini-transcribe" | "openai/gpt-4o-transcribe";
    "music": never;
    "videos": "google/gemini-omni-1.1-flash" | "google/veo-3.1" | "google/veo-3.1-fast" | "google/veo-3.1-lite";
    "systemone": "typesafe/jev-1.13";
    "live": never;
  }
  interface SystemOneFieldsByModel {
    "typesafe/jev-1.13": ModelContract_b0fe36aded90d454.components["schemas"]["SystemOneRequest"];
  }
  interface SystemOneResponseByModel {
    "typesafe/jev-1.13": ModelContract_b0fe36aded90d454.components["schemas"]["SystemOneResponse"];
  }
}
