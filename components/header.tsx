"use client"

import { Languages, Sparkles } from "lucide-react"

export function Header() {
  return (
    <header className="text-center space-y-4">
      <div className="flex items-center justify-center gap-3">
        <div className="p-3 rounded-2xl bg-gradient-to-br from-primary to-accent shadow-lg shadow-primary/20">
          <Languages className="w-8 h-8 text-primary-foreground" />
        </div>
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-balance">
          <span className="bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent">
            TextLens
          </span>
        </h1>
      </div>

      <p className="text-lg text-muted-foreground max-w-2xl mx-auto text-pretty leading-relaxed">
        Extract text from images and PDFs with high accuracy. Supporting{" "}
        <span className="font-semibold text-foreground">English</span>,{" "}
        <span className="font-semibold text-foreground">العربية</span>, and{" "}
        <span className="font-semibold text-foreground">বাংলা</span>.
      </p>

      <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Sparkles className="w-4 h-4 text-accent" />
        <span>Powered by advanced OCR technology</span>
      </div>
    </header>
  )
}
