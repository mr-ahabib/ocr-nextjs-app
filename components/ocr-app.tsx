"use client"

import { useState, useCallback } from "react"
import { Header } from "./header"
import { LanguageSelector } from "./language-selector"
import { FileUploader } from "./file-uploader"
import { ProcessingStatus } from "./processing-status"
import { ResultsViewer } from "./results-viewer"
import { useOCR } from "@/hooks/use-ocr"
import type { Language, OCRResult } from "@/lib/types"

export function OCRApp() {
  const [selectedLanguage, setSelectedLanguage] = useState<Language | null>(null)
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [results, setResults] = useState<OCRResult[]>([])

  const { processFile, isProcessing, progress, currentPage, totalPages, error, reset } = useOCR()

  const handleLanguageSelect = useCallback(
    (lang: Language) => {
      setSelectedLanguage(lang)
      setUploadedFile(null)
      setResults([])
      reset()
    },
    [reset],
  )

  const handleFileUpload = useCallback(
    async (file: File) => {
      if (!selectedLanguage) return

      setUploadedFile(file)
      setResults([])
      reset()

      const ocrResults = await processFile(file, selectedLanguage)
      if (ocrResults) {
        setResults(ocrResults)
      }
    },
    [selectedLanguage, processFile, reset],
  )

  const handleReset = useCallback(() => {
    setUploadedFile(null)
    setResults([])
    reset()
  }, [reset])

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <Header />

      <div className="mt-12 space-y-8">
        {/* Step 1: Language Selection */}
        <LanguageSelector selectedLanguage={selectedLanguage} onSelect={handleLanguageSelect} />

        {/* Step 2: File Upload - only show when language is selected */}
        {selectedLanguage && (
          <FileUploader
            onFileUpload={handleFileUpload}
            selectedLanguage={selectedLanguage}
            isProcessing={isProcessing}
            hasFile={!!uploadedFile}
            onReset={handleReset}
          />
        )}

        {/* Step 3: Processing Status */}
        {isProcessing && (
          <ProcessingStatus
            progress={progress}
            currentPage={currentPage}
            totalPages={totalPages}
            fileName={uploadedFile?.name || ""}
          />
        )}

        {/* Error Display */}
        {error && (
          <div className="bg-destructive/10 border border-destructive/20 rounded-xl p-6 text-center">
            <p className="text-destructive font-medium">{error}</p>
            <button
              onClick={handleReset}
              className="mt-4 text-sm text-muted-foreground hover:text-foreground underline"
            >
              Try again
            </button>
          </div>
        )}

        {/* Step 4: Results */}
        {results.length > 0 && !isProcessing && (
          <ResultsViewer results={results} language={selectedLanguage!} fileName={uploadedFile?.name || "document"} />
        )}
      </div>
    </div>
  )
}
