import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

const issueTypes = new Set(["Billing", "My account", "Technical", "Feedback", "Other"]);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const data = body as Record<string, unknown>;
  const name = typeof data.name === "string" ? data.name.trim() : "";
  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  const issueType = typeof data.issueType === "string" ? data.issueType : "";
  const message = typeof data.message === "string" ? data.message.trim() : "";

  if (!name || name.length > 120) return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  if (!emailPattern.test(email) || email.length > 320) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!issueTypes.has(issueType)) return NextResponse.json({ error: "Choose an issue type." }, { status: 400 });
  if (!message || message.length > 5000) return NextResponse.json({ error: "Enter a message under 5,000 characters." }, { status: 400 });

  await pool.query(
    "insert into contact_messages (name, email, issue_type, message) values ($1, $2, $3, $4)",
    [name, email, issueType, message],
  );

  return NextResponse.json({ ok: true });
}