// FILE: app/api/key/get/route.ts
// API endpoint to generate keys after checkpoint completion
// Place in: app/api/key/get/route.ts

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const { script_id, session_token } = await request.json()

    if (!script_id || !session_token) {
      return NextResponse.json(
        { error: "Missing script_id or session_token" },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    const { data: script } = await supabase
      .from("scripts")
      .select("id, user_id")
      .eq("id", script_id)
      .single()

    if (!script) {
      return NextResponse.json({ error: "Script not found" }, { status: 404 })
    }

    const { data: checkpoints } = await supabase
      .from("checkpoints")
      .select("id")
      .eq("script_id", script_id)
      .order("step_order", { ascending: true })

    if (!checkpoints || checkpoints.length === 0) {
      return NextResponse.json(
        { error: "No checkpoints configured for this script" },
        { status: 400 }
      )
    }

    const { data: completions, count } = await supabase
      .from("checkpoint_completions")
      .select("id", { count: "exact" })
      .eq("session_token", session_token)
      .in("checkpoint_id", checkpoints.map((c) => c.id))

    if (count !== checkpoints.length) {
      return NextResponse.json(
        {
          error: "Not all checkpoints completed",
          completed: count,
          required: checkpoints.length,
        },
        { status: 403 }
      )
    }

    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    let key = ""
    for (let i = 0; i < 16; i++) {
      if (i > 0 && i % 4 === 0) key += "-"
      key += chars[Math.floor(Math.random() * chars.length)]
    }

    const expiryTime = new Date(Date.now() + 24 * 60 * 60 * 1000)

    const { data: keyRecord, error: keyError } = await supabase
      .from("generated_keys")
      .insert({
        script_id,
        key_value: key,
        session_token,
        expires_at: expiryTime.toISOString(),
      })
      .select()
      .single()

    if (keyError) {
      const { data: existingKey } = await supabase
        .from("generated_keys")
        .select("*")
        .eq("script_id", script_id)
        .eq("session_token", session_token)
        .gt("expires_at", new Date().toISOString())
        .single()

      if (existingKey) {
        return NextResponse.json({
          key: existingKey.key_value,
          expires_at: existingKey.expires_at,
          message: "Existing key returned",
        })
      }

      return NextResponse.json(
        { error: "Failed to generate key" },
        { status: 500 }
      )
    }

    return NextResponse.json({
      key: keyRecord.key_value,
      expires_at: keyRecord.expires_at,
      message: "Key generated successfully",
    })
  } catch (error) {
    console.error("Key generation error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
