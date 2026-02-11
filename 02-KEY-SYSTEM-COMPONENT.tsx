// FILE: components/key-system-flow.tsx
// Enhanced key system component with the exact UI from HTML
// Place in: components/key-system-flow.tsx

"use client"

import { useState, useEffect } from "react"
import { ExternalLink, CheckCircle2, Lock, Key, Copy, Check } from "lucide-react"

const PROVIDER_STYLES: Record<string, { color: string; bgColor: string; borderColor: string; progressColor: string }> = {
  lootlabs: {
    color: "text-emerald-400",
    bgColor: "bg-emerald-500/10",
    borderColor: "border-emerald-500/20",
    progressColor: "bg-emerald-500"
  },
  linkvertise: {
    color: "text-blue-400",
    bgColor: "bg-blue-500/10",
    borderColor: "border-blue-500/20",
    progressColor: "bg-blue-500"
  },
  workink: {
    color: "text-orange-400",
    bgColor: "bg-orange-500/10",
    borderColor: "border-orange-500/20",
    progressColor: "bg-orange-500"
  },
}

const PROVIDER_NAMES: Record<string, string> = {
  lootlabs: "Lootlabs",
  linkvertise: "Linkvertise",
  workink: "Work.ink",
}

interface Checkpoint {
  id: string
  script_id: string
  step_order: number
  provider: string
  destination_url: string
  label: string
}

export function KeySystemFlow({
  scriptId,
  scriptTitle,
  checkpoints,
  creatorUsername,
}: {
  scriptId: string
  scriptTitle: string
  checkpoints: Checkpoint[]
  creatorUsername: string
}) {
  const [completedSteps, setCompletedSteps] = useState<Set<string>>(new Set())
  const [deviceId] = useState(() => {
    if (typeof window === 'undefined') return ''
    let id = localStorage.getItem('device_id')
    if (!id) {
      id = Array(16).fill(0).map(() => Math.floor(Math.random() * 16).toString(16).toUpperCase()).join('')
      localStorage.setItem('device_id', id)
    }
    return id
  })
  const [generatedKey, setGeneratedKey] = useState<string | null>(null)
  const [keyExpiry, setKeyExpiry] = useState<number | null>(null)
  const [countdown, setCountdown] = useState<string>("00:00:00")
  const [loadingKey, setLoadingKey] = useState(false)
  const [copied, setCopied] = useState(false)

  const primaryProvider = checkpoints[0]?.provider || 'workink'
  const themeColor = primaryProvider === 'lootlabs' ? 'emerald' : primaryProvider === 'linkvertise' ? 'blue' : 'orange'

  useEffect(() => {
    if (!deviceId) return

    const storageKey = `kg_data_${creatorUsername}`
    const stored = localStorage.getItem(storageKey)
    
    if (stored) {
      try {
        const userData = JSON.parse(stored)
        const sessionTokens = userData.sessionTokens || {}
        const completed = new Set<string>()

        checkpoints.forEach(cp => {
          const sessionKey = `${scriptId}-${cp.step_order}-${deviceId}`
          if (sessionTokens[sessionKey]?.verified) {
            completed.add(cp.id)
          }
        })

        setCompletedSteps(completed)
      } catch {}
    }

    const keyStorageKey = `kg_key_${scriptId}_${deviceId}`
    const keyData = localStorage.getItem(keyStorageKey)
    
    if (keyData) {
      try {
        const parsed = JSON.parse(keyData)
        const now = Date.now()
        
        if (parsed.expiryTime > now) {
          setGeneratedKey(parsed.key)
          setKeyExpiry(parsed.expiryTime)
        } else {
          localStorage.removeItem(keyStorageKey)
          const userData = JSON.parse(localStorage.getItem(storageKey) || '{}')
          const sessionTokens = userData.sessionTokens || {}
          
          checkpoints.forEach(cp => {
            const sessionKey = `${scriptId}-${cp.step_order}-${deviceId}`
            delete sessionTokens[sessionKey]
          })
          
          userData.sessionTokens = sessionTokens
          localStorage.setItem(storageKey, JSON.stringify(userData))
          setCompletedSteps(new Set())
        }
      } catch {}
    }
  }, [deviceId, scriptId, creatorUsername, checkpoints])

  useEffect(() => {
    if (!keyExpiry) return

    const updateCountdown = () => {
      const now = Date.now()
      const remaining = keyExpiry - now

      if (remaining <= 0) {
        setCountdown("00:00:00")
        setGeneratedKey(null)
        setKeyExpiry(null)
        
        const keyStorageKey = `kg_key_${scriptId}_${deviceId}`
        localStorage.removeItem(keyStorageKey)
        
        const storageKey = `kg_data_${creatorUsername}`
        const userData = JSON.parse(localStorage.getItem(storageKey) || '{}')
        const sessionTokens = userData.sessionTokens || {}
        
        checkpoints.forEach(cp => {
          const sessionKey = `${scriptId}-${cp.step_order}-${deviceId}`
          delete sessionTokens[sessionKey]
        })
        
        userData.sessionTokens = sessionTokens
        localStorage.setItem(storageKey, JSON.stringify(userData))
        setCompletedSteps(new Set())
        return
      }

      const hours = Math.floor(remaining / 3600000)
      const minutes = Math.floor((remaining % 3600000) / 60000)
      const seconds = Math.floor((remaining % 60000) / 1000)
      
      setCountdown(`${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`)
    }

    updateCountdown()
    const interval = setInterval(updateCountdown, 1000)
    return () => clearInterval(interval)
  }, [keyExpiry, scriptId, deviceId, creatorUsername, checkpoints])

  const allComplete = checkpoints.length > 0 && checkpoints.every((cp) => completedSteps.has(cp.id))
  const progress = checkpoints.length === 0 ? 0 : (completedSteps.size / checkpoints.length) * 100

  function handleCheckpointClick(checkpoint: Checkpoint) {
    window.open(checkpoint.destination_url, "_blank")

    setTimeout(async () => {
      try {
        await fetch("/api/checkpoint/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            checkpoint_id: checkpoint.id,
            session_token: deviceId,
          }),
        })
      } catch {}

      const storageKey = `kg_data_${creatorUsername}`
      const userData = JSON.parse(localStorage.getItem(storageKey) || '{}')
      const sessionTokens = userData.sessionTokens || {}
      
      const sessionKey = `${scriptId}-${checkpoint.step_order}-${deviceId}`
      sessionTokens[sessionKey] = {
        verified: true,
        timestamp: Date.now()
      }
      
      userData.sessionTokens = sessionTokens
      localStorage.setItem(storageKey, JSON.stringify(userData))

      setCompletedSteps((prev) => new Set([...prev, checkpoint.id]))
    }, 3000)
  }

  async function handleGetKey() {
    if (!allComplete) return

    setLoadingKey(true)

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    let key = ''
    for (let i = 0; i < 16; i++) {
      if (i > 0 && i % 4 === 0) key += '-'
      key += chars[Math.floor(Math.random() * chars.length)]
    }

    const now = Date.now()
    const expiryTime = now + (24 * 60 * 60 * 1000)

    const keyData = {
      key,
      expiryTime,
      deviceId,
      scriptId
    }

    const keyStorageKey = `kg_key_${scriptId}_${deviceId}`
    localStorage.setItem(keyStorageKey, JSON.stringify(keyData))

    setGeneratedKey(key)
    setKeyExpiry(expiryTime)
    setLoadingKey(false)
  }

  function copyKey() {
    if (generatedKey) {
      navigator.clipboard.writeText(generatedKey)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div>
      <div className="mb-8 border border-white/[0.08] rounded-2xl p-8 bg-white/[0.02]">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h1 className="text-4xl font-bold mb-2">{scriptTitle}</h1>
            <p className="text-muted-foreground">
              by <span className={`text-${themeColor}-400`}>{creatorUsername}</span>
              {checkpoints.length > 0 && ` • Using ${PROVIDER_NAMES[checkpoints[0].provider]} verification`}
            </p>
          </div>
          <div className="text-right">
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 bg-${themeColor}-500/10 border border-${themeColor}-500/20 rounded-lg`}>
              <div className={`h-2 w-2 rounded-full bg-${themeColor}-500`}></div>
              <span className={`text-sm font-medium text-${themeColor}-400`}>
                {completedSteps.size}/{checkpoints.length} Complete
              </span>
            </div>
          </div>
        </div>

        <div className="relative h-3 overflow-hidden rounded-full bg-white/[0.03] border border-white/[0.05]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${PROVIDER_STYLES[primaryProvider]?.progressColor || 'bg-primary'} relative overflow-hidden`}
            style={{ width: `${progress}%` }}
          >
            <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent_0px,transparent_4px,rgba(255,255,255,0.25)_4px,rgba(255,255,255,0.25)_8px)] [background-size:14px_14px] animate-[diagonal-move_1s_linear_infinite]" />
          </div>
        </div>
      </div>

      <div className="border border-white/[0.08] rounded-2xl p-8 bg-white/[0.02]">
        {!generatedKey ? (
          <>
            <div className="text-center mb-8">
              <div className={`inline-flex items-center gap-2 px-4 py-2 bg-${themeColor}-500/10 border border-${themeColor}-500/20 rounded-lg mb-4`}>
                <Key className={`w-5 h-5 text-${themeColor}-400`} />
                <span className={`text-${themeColor}-400 font-semibold text-sm uppercase tracking-wide`}>GET KEY</span>
              </div>
              <h2 className="text-3xl font-bold mb-2">Complete Verification</h2>
              <p className="text-muted-foreground">
                Complete {checkpoints.length} quick verification step{checkpoints.length !== 1 ? 's' : ''} to get your key
              </p>
            </div>

            <div className="mb-8">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-muted-foreground">Progress</span>
                <span className={`text-sm font-semibold text-${themeColor}-400`}>{Math.round(progress)}%</span>
              </div>
              <div className="relative h-3 overflow-hidden rounded-full bg-white/[0.03] border border-white/[0.05]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${PROVIDER_STYLES[primaryProvider]?.progressColor || 'bg-primary'} relative overflow-hidden`}
                  style={{ width: `${progress}%` }}
                >
                  <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent_0px,transparent_4px,rgba(255,255,255,0.25)_4px,rgba(255,255,255,0.25)_8px)] [background-size:14px_14px] animate-[diagonal-move_1s_linear_infinite]" />
                </div>
              </div>
            </div>

            <div className="mb-6">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                  Checkpoints ({completedSteps.size}/{checkpoints.length})
                </span>
              </div>

              <div className="space-y-3">
                {checkpoints.map((cp, index) => {
                  const isComplete = completedSteps.has(cp.id)
                  const isNext = !isComplete && completedSteps.size === index
                  const style = PROVIDER_STYLES[cp.provider] || {
                    color: "text-foreground",
                    bgColor: "bg-secondary",
                    borderColor: "border-border"
                  }

                  return (
                    <div
                      key={cp.id}
                      className={`bg-black/40 border rounded-xl p-5 flex items-center justify-between transition-all ${
                        isComplete ? "border-emerald-500/20 opacity-60" : isNext ? `${style.borderColor} hover:border-opacity-40` : "border-white/[0.08] opacity-40"
                      }`}
                    >
                      <div className="flex items-center gap-4 flex-1">
                        <div className={`flex-shrink-0 w-10 h-10 rounded-lg border flex items-center justify-center ${
                          isComplete ? "bg-green-500/10 border-green-500/20" : `${style.bgColor} ${style.borderColor}`
                        }`}>
                          {isComplete ? (
                            <CheckCircle2 className="w-5 h-5 text-green-500" />
                          ) : (
                            <span className={`${style.color} font-bold`}>{index + 1}</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-base font-semibold mb-0.5">{cp.label}</h3>
                          <p className="text-xs text-muted-foreground">via {PROVIDER_NAMES[cp.provider]}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {isComplete ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-green-500/10 border border-green-500/20 rounded-md">
                            <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                            <span className="text-xs font-semibold text-green-400">Verified</span>
                          </div>
                        ) : isNext ? (
                          <button
                            onClick={() => handleCheckpointClick(cp)}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-semibold text-sm transition-all"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                            </svg>
                            <span>Start</span>
                          </button>
                        ) : (
                          <Lock className="w-5 h-5 text-muted-foreground" />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {allComplete && (
              <button
                onClick={handleGetKey}
                disabled={loadingKey}
                className="w-full rounded-xl bg-primary py-3.5 text-center text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {loadingKey ? "Generating Key..." : "Generate Key"}
              </button>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Your Keys (1/1)</span>
              <div className="flex items-center gap-6 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Time Left</span>
                  <span className="font-mono font-bold text-foreground">{countdown}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Status</span>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-green-500/10 border border-green-500/20 rounded-md">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                    <span className="text-xs font-semibold text-green-400">Active</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-primary/5 via-transparent to-purple-500/5 border border-white/[0.08] rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                    <Key className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Access Key</h3>
                    <p className="text-xs text-muted-foreground">Valid for 24 hours</p>
                  </div>
                </div>
                <button
                  onClick={copyKey}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-semibold text-sm transition-all"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? "Copied!" : "Copy Key"}
                </button>
              </div>
              <div className="bg-black/40 border border-white/[0.08] rounded-lg p-4">
                <code className="font-mono text-sm text-primary">{generatedKey}</code>
              </div>
            </div>
          </>
        )}
      </div>

      <style jsx>{`
        @keyframes diagonal-move {
          0% { background-position: 0 0; }
          100% { background-position: 14px 14px; }
        }
      `}</style>
    </div>
  )
}
