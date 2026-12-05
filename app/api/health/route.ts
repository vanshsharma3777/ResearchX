import { db } from "@/db";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";

export async function GET() {
  const result = await db.execute(sql`select 1 as ok`);
  return Response.json({ dbResponse: result.rows[0] }, {status:200});
}
