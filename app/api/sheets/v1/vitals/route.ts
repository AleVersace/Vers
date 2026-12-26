import { sheetPreflight, sheetRequest } from "@/lib/vers/sheet-api";
import { sheetApiDependencies } from "@/lib/vers/sheet-api-server";

export const runtime = "nodejs";

export function OPTIONS(request: Request) {
  return sheetPreflight(request, sheetApiDependencies);
}

export function POST(request: Request) {
  return sheetRequest(request, "vitals", sheetApiDependencies);
}
