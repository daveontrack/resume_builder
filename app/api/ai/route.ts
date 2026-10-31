import { aiHandler } from "@/lib/ai-handler";

export async function POST(request: Request) {
  return aiHandler(request);
}