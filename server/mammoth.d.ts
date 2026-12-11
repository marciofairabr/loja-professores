declare module 'mammoth' {
  export interface ConvertResult {
    value: string;
    messages: unknown[];
  }
  export function convertToHtml(input: { path: string }): Promise<ConvertResult>;
  export function convertToHtml(input: { buffer: Buffer }): Promise<ConvertResult>;
}
