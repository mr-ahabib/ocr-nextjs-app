"use client"

import { cn } from "@/lib/utils"
import { Check } from "lucide-react"
import type { Language } from "@/lib/types"

interface LanguageSelectorProps {
  selectedLanguage: Language | null
  onSelect: (lang: Language) => void
}

const languages: { id: Language; name: string; nativeName: string; flag: string }[] = [
  { id: "eng", name: "English", nativeName: "English", flag: "🇺🇸" },
  { id: "ben", name: "Bangla", nativeName: "বাংলা", flag: "🇧🇩" },
]

export function LanguageSelector({ selectedLanguage, onSelect }: LanguageSelectorProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm font-bold">
          1
        </div>
        <h2 className="text-xl font-semibold">Select Language</h2>
        {!selectedLanguage && <span className="text-sm text-destructive font-medium">(Required)</span>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
        {languages.map((lang) => (
          <button
            key={lang.id}
            onClick={() => onSelect(lang.id)}
            className={cn(
              "relative p-6 rounded-xl border-2 transition-all duration-300 text-left",
              "hover:shadow-lg hover:shadow-primary/10 hover:border-primary/50",
              "focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2",
              selectedLanguage === lang.id
                ? "border-primary bg-primary/5 shadow-lg shadow-primary/10"
                : "border-border bg-card hover:bg-card/80",
            )}
          >
            {selectedLanguage === lang.id && (
              <div className="absolute top-3 right-3 p-1 rounded-full bg-primary">
                <Check className="w-4 h-4 text-primary-foreground" />
              </div>
            )}

            <span className="text-4xl mb-3 block">{lang.flag}</span>
            <h3 className="text-lg font-semibold">{lang.name}</h3>
            <p className="text-muted-foreground text-lg">{lang.nativeName}</p>
          </button>
        ))}
      </div>
    </div>
  )
}
