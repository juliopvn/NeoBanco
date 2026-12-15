import { NextResponse } from "next/server";
import { getConfig } from "@/infrastructure/config";
import { buildReport, realCheckers } from "@/infrastructure/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const report = await buildReport(realCheckers(getConfig()));
  return NextResponse.json(report, { status: report.ok ? 200 : 503 });
}
