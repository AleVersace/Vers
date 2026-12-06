import { sheetPreflight, sheetRequest } from "@/lib/vers/sheet-api";
import { sheetApiDependencies } from "@/lib/vers/sheet-api-server";

export const runtime = "nodejs";

// Connected character sheets only: closed (404) unless the operator registered
// the requesting origin. See docs/SHEET-APPS.md.
export function OPTIONS(request: Request) {
  return sheetPreflight(request, sheetApiDependencies);
}

export function GET(request: Request) {
  return sheetRequest(request, "link", sheetApiDependencies);
}
