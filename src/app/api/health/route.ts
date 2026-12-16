import { NextResponse } from "next/server";
import { getConfig } from "@/infrastructure/config";
import { buildReport, realCheckers } from "@/infrastructure/health";
import { bindRequestContext } from "@/infrastructure/http-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  await bindRequestContext();
  const report = await buildReport(realCheckers(getConfig()));
  return NextResponse.json(report, { status: report.ok ? 200 : 503 });
}
