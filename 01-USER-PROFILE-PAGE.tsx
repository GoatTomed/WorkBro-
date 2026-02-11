// FILE: app/(public)/u/[username]/page.tsx
// This is the public profile page where users showcase their scripts
// Place in: app/(public)/u/[username]/page.tsx

import { createClient } from "@/lib/supabase/server"
import { notFound } from "next/navigation"
import { Shield } from "lucide-react"
import Link from "next/link"
import { KeySystemFlow } from "@/components/key-system-flow"

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const supabase = await createClient()

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, username")
    .eq("username", username)
    .single()

  return {
    title: profile ? `${profile.display_name}'s Scripts - KeyGuardius` : "User Not Found",
    description: `Access scripts and key systems from ${profile?.display_name || username}`,
  }
}

export default async function UserProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>
  searchParams: Promise<{ script?: string }>
}) {
  const { username } = await params
  const { script: scriptId } = await searchParams

  const supabase = await createClient()

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name")
    .eq("username", username)
    .single()

  if (!profile) {
    notFound()
  }

  const { data: scripts } = await supabase
    .from("scripts")
    .select("*")
    .eq("user_id", profile.id)
    .eq("is_public", true)
    .order("created_at", { ascending: false })

  const selectedScriptId = scriptId || scripts?.[0]?.id
  let selectedScript = null
  let checkpoints = null

  if (selectedScriptId) {
    const { data: scriptData } = await supabase
      .from("scripts")
      .select("*")
      .eq("id", selectedScriptId)
      .eq("user_id", profile.id)
      .eq("is_public", true)
      .single()

    selectedScript = scriptData

    if (selectedScript) {
      const { data: checkpointsData } = await supabase
        .from("checkpoints")
        .select("*")
        .eq("script_id", selectedScript.id)
        .order("step_order", { ascending: true })

      checkpoints = checkpointsData
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB2aWV3Qm94PScwIDAgNDAwIDQwMCcgeG1sbnM9J2h0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnJz48ZmlsdGVyIGlkPSdub2lzZUZpbHRlcic+PGZlVHVyYnVsZW5jZSB0eXBlPSdmcmFjdGFsTm9pc2UnIGJhc2VGcmVxdWVuY3k9JzAuOScgbnVtT2N0YXZlcz0nMycgc3RpdGNoVGlsZXM9J3N0aXRjaCcvPjwvZmlsdGVyPjxyZWN0IHdpZHRoPScxMDAlJyBoZWlnaHQ9JzEwMCUnIGZpbHRlcj0ndXJsKCNub2lzZUZpbHRlciknLz48L3N2Zz4=')] opacity-[0.03]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:20px_20px]" />
      </div>

      <nav className="relative border-b border-white/[0.08] backdrop-blur-xl bg-black/40 z-10">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <Shield className="h-6 w-6 text-primary" />
            <span className="font-semibold text-[15px]">KeyGuardius</span>
          </Link>
          <div className="flex items-center gap-6">
            <Link href="/" className="text-sm text-muted-foreground hover:text-primary transition-colors">
              Home
            </Link>
            <Link href="/auth/sign-up" className="text-sm px-4 py-2 bg-primary hover:bg-primary/90 rounded-lg text-primary-foreground font-semibold transition-all">
              Create Your Own
            </Link>
          </div>
        </div>
      </nav>

      <div className="relative max-w-7xl mx-auto px-6 py-12 z-10">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">{profile.display_name}'s Scripts</h1>
          <p className="text-muted-foreground">
            by <span className="text-primary">@{profile.username}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1">
            <div className="border border-white/[0.08] rounded-2xl p-6 bg-white/[0.02] sticky top-24">
              <h2 className="text-lg font-semibold mb-4">Available Scripts</h2>
              {scripts && scripts.length > 0 ? (
                <div className="space-y-2">
                  {scripts.map((script) => (
                    <Link
                      key={script.id}
                      href={`/u/${username}?script=${script.id}`}
                      className={`block p-4 rounded-xl border transition-all ${
                        script.id === selectedScriptId
                          ? "border-primary/30 bg-primary/5"
                          : "border-white/[0.08] hover:border-primary/20 hover:bg-white/[0.02]"
                      }`}
                    >
                      <h3 className="font-semibold mb-1">{script.title}</h3>
                      {script.game_name && (
                        <span className="inline-block text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                          {script.game_name}
                        </span>
                      )}
                      {script.description && (
                        <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
                          {script.description}
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-sm text-muted-foreground">No public scripts yet</p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-2">
            {selectedScript && checkpoints ? (
              <KeySystemFlow
                scriptId={selectedScript.id}
                scriptTitle={selectedScript.title}
                checkpoints={checkpoints}
                creatorUsername={profile.username}
              />
            ) : (
              <div className="border border-white/[0.08] rounded-2xl p-12 bg-white/[0.02] text-center">
                <p className="text-muted-foreground">
                  {scripts && scripts.length > 0
                    ? "Select a script to view its key system"
                    : "No scripts available"}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <footer className="relative border-t border-white/[0.08] mt-20">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>KeyGuardius</span>
            <span>Powered by {profile.display_name}</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
