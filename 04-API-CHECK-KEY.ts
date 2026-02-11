// FILE: app/api/key/check/route.ts
// API endpoint to validate keys (for Roblox scripts)
// Place in: app/api/key/check/route.ts

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const scriptId = searchParams.get("script_id")
  const key = searchParams.get("key")

  if (!scriptId || !key) {
    return NextResponse.json(
      { error: "Missing script_id or key" },
      { status: 400 }
    )
  }

  const supabase = await createClient()

  const { data: keyRecord } = await supabase
    .from("generated_keys")
    .select("*")
    .eq("script_id", scriptId)
    .eq("key_value", key)
    .gt("expires_at", new Date().toISOString())
    .single()

  if (!keyRecord) {
    return NextResponse.json({
      valid: false,
      message: "Invalid or expired key",
    })
  }

  return NextResponse.json({
    valid: true,
    expires_at: keyRecord.expires_at,
    message: "Key is valid",
  })
}

export async function POST(request: Request) {
  try {
    const { script_id, key, hwid } = await request.json()

    if (!script_id || !key) {
      return NextResponse.json(
        { error: "Missing script_id or key" },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    const { data: keyRecord } = await supabase
      .from("generated_keys")
      .select("*")
      .eq("script_id", script_id)
      .eq("key_value", key)
      .gt("expires_at", new Date().toISOString())
      .single()

    if (!keyRecord) {
      return NextResponse.json({
        valid: false,
        message: "Invalid or expired key",
      })
    }

    if (hwid && !keyRecord.hwid) {
      await supabase
        .from("generated_keys")
        .update({ hwid })
        .eq("id", keyRecord.id)
    }

    return NextResponse.json({
      valid: true,
      expires_at: keyRecord.expires_at,
      message: "Key is valid",
    })
  } catch {
    return NextResponse.json(
      { error: "Invalid request" },
      { status: 400 }
    )
  }
}
