"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Download, Copy, Check, FileText, ChevronLeft, ChevronRight, Maximize2, LayoutGrid } from "lucide-react"
import { toast } from "sonner"
import type { Language, OCRResult } from "@/lib/types"

interface ResultsViewerProps {
  results: OCRResult[]
  language: Language
  fileName: string
}

export function ResultsViewer({ results, language, fileName }: ResultsViewerProps) {
  const [currentPage, setCurrentPage] = useState(0)
  const [viewMode, setViewMode] = useState<"single" | "all">("single")
  const [copiedPage, setCopiedPage] = useState<number | null>(null)

  const totalPages = results.length

  const avgConfidence =
    results.length > 0 ? Math.round(results.reduce((acc, r) => acc + r.confidence, 0) / results.length) : 0

  const copyToClipboard = async (text: string, pageIndex?: number) => {
    try {
      await navigator.clipboard.writeText(text)
      if (pageIndex !== undefined) {
        setCopiedPage(pageIndex)
        setTimeout(() => setCopiedPage(null), 2000)
      }
      toast.success("Copied to clipboard!")
    } catch {
      toast.error("Failed to copy text")
    }
  }

  const copyAllText = () => {
    const allText = results.map((r, i) => (totalPages > 1 ? `--- Page ${i + 1} ---\n\n${r.text}` : r.text)).join("\n\n")
    copyToClipboard(allText)
  }

  const downloadAsDoc = () => {
    let htmlContent = `
      <!DOCTYPE html>
      <html lang="${language === "ben" ? "bn" : "en"}">
      <head>
        <meta charset="UTF-8">
        <title>OCR Results - ${fileName}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600&family=Inter:wght@400;500;600&display=swap');
          
          body {
            font-family: ${
              language === "ben"
                ? "'Noto Sans Bengali', 'Kalpurush', 'SolaimanLipi', sans-serif"
                : "'Inter', 'Arial', sans-serif"
            };
            font-size: 14pt;
            line-height: 2;
            padding: 40px;
            max-width: 800px;
            margin: 0 auto;
          }
          .page {
            page-break-after: always;
            margin-bottom: 40px;
            padding-bottom: 20px;
            border-bottom: 1px solid #ccc;
          }
          .page:last-child {
            page-break-after: avoid;
            border-bottom: none;
          }
          .page-header {
            font-weight: bold;
            color: #333;
            margin-bottom: 20px;
            padding-bottom: 10px;
            border-bottom: 2px solid #007bff;
          }
          .content {
            white-space: pre-wrap;
            word-wrap: break-word;
            letter-spacing: ${language === "ben" ? "0.02em" : "normal"};
          }
          .confidence {
            font-size: 10pt;
            color: #666;
            margin-top: 10px;
          }
          .font-bengali {
            font-family: 'Noto Sans Bengali', 'Kalpurush', 'SolaimanLipi', sans-serif;
            letter-spacing: 0.02em;
          }
        </style>
      </head>
      <body>
    `

    results.forEach((result, index) => {
      htmlContent += `
        <div class="page">
          ${totalPages > 1 ? `<div class="page-header">Page ${index + 1} of ${totalPages}</div>` : ""}
          <div class="content ${language === "ben" ? "font-bengali" : ""}">${escapeHtml(result.text)}</div>
          <div class="confidence">Confidence: ${result.confidence}%</div>
        </div>
      `
    })

    htmlContent += `
      </body>
      </html>
    `

    const blob = new Blob([htmlContent], { type: "application/msword" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `${fileName.replace(/\.[^/.]+$/, "")}_ocr_results.doc`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)

    toast.success("Document downloaded successfully!")
  }

  const escapeHtml = (text: string) => {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;")
  }

  const getWordCount = (text: string) => {
    return text.trim().split(/\s+/).filter(Boolean).length
  }

  const getCharCount = (text: string) => {
    return text.length
  }

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 85) return "text-green-600"
    if (confidence >= 70) return "text-yellow-600"
    return "text-red-600"
  }

  const getTextClasses = () => {
    const base = "min-h-[300px] max-h-[500px] overflow-auto p-4 rounded-lg bg-muted/30 whitespace-pre-wrap break-words"

    if (language === "ben") {
      return cn(base, "font-bengali leading-loose")
    }
    return cn(base, "leading-relaxed")
  }

  const totalWords = results.reduce((acc, r) => acc + getWordCount(r.text), 0)
  const totalChars = results.reduce((acc, r) => acc + getCharCount(r.text), 0)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-green-600 text-white text-sm font-bold">
            <Check className="w-4 h-4" />
          </div>
          <h2 className="text-xl font-semibold">Extracted Text</h2>
        </div>

        <div className="flex items-center gap-2">
          {totalPages > 1 && (
            <div className="flex items-center gap-1 mr-2">
              <Button
                variant={viewMode === "single" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("single")}
              >
                <Maximize2 className="w-4 h-4" />
              </Button>
              <Button variant={viewMode === "all" ? "default" : "outline"} size="sm" onClick={() => setViewMode("all")}>
                <LayoutGrid className="w-4 h-4" />
              </Button>
            </div>
          )}
          <Button variant="outline" size="sm" onClick={copyAllText}>
            <Copy className="w-4 h-4 mr-2" />
            Copy All
          </Button>
          <Button size="sm" onClick={downloadAsDoc}>
            <Download className="w-4 h-4 mr-2" />
            Download DOC
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-lg p-4 text-center">
          <p className="text-2xl font-bold text-primary">{totalPages}</p>
          <p className="text-sm text-muted-foreground">Page{totalPages > 1 ? "s" : ""}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4 text-center">
          <p className="text-2xl font-bold text-accent-foreground">{totalWords.toLocaleString()}</p>
          <p className="text-sm text-muted-foreground">Words</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4 text-center">
          <p className="text-2xl font-bold text-foreground">{totalChars.toLocaleString()}</p>
          <p className="text-sm text-muted-foreground">Characters</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4 text-center">
          <p className={cn("text-2xl font-bold", getConfidenceColor(avgConfidence))}>{avgConfidence}%</p>
          <p className="text-sm text-muted-foreground">Confidence</p>
        </div>
      </div>

      {/* Content */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        {totalPages > 1 && viewMode === "single" ? (
          <>
            {/* Page Navigation */}
            <div className="flex items-center justify-between p-4 border-b border-border bg-muted/50">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                disabled={currentPage === 0}
              >
                <ChevronLeft className="w-4 h-4 mr-1" />
                Previous
              </Button>
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium">
                  Page {currentPage + 1} of {totalPages}
                </span>
                <span className={cn("text-xs ml-2", getConfidenceColor(results[currentPage].confidence))}>
                  ({results[currentPage].confidence}% confidence)
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={currentPage === totalPages - 1}
              >
                Next
                <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>

            {/* Single Page View */}
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="text-sm text-muted-foreground">
                  {getWordCount(results[currentPage].text)} words • {getCharCount(results[currentPage].text)} characters
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(results[currentPage].text, currentPage)}
                >
                  {copiedPage === currentPage ? (
                    <Check className="w-4 h-4 mr-1 text-green-600" />
                  ) : (
                    <Copy className="w-4 h-4 mr-1" />
                  )}
                  Copy
                </Button>
              </div>
              <div className={getTextClasses()}>
                {results[currentPage].text || (
                  <span className="text-muted-foreground italic">No text detected on this page</span>
                )}
              </div>
            </div>
          </>
        ) : totalPages > 1 && viewMode === "all" ? (
          /* All Pages View */
          <Tabs defaultValue="0" className="w-full">
            <div className="border-b border-border bg-muted/50 px-4 overflow-x-auto">
              <TabsList className="bg-transparent h-auto p-0 gap-1">
                {results.map((result, index) => (
                  <TabsTrigger
                    key={index}
                    value={index.toString()}
                    className="data-[state=active]:bg-background rounded-b-none border-b-2 border-transparent data-[state=active]:border-primary"
                  >
                    <span>Page {index + 1}</span>
                    <span className={cn("text-xs ml-1", getConfidenceColor(result.confidence))}>
                      ({result.confidence}%)
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            {results.map((result, index) => (
              <TabsContent key={index} value={index.toString()} className="p-6 m-0">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-sm text-muted-foreground">
                    {getWordCount(result.text)} words • {getCharCount(result.text)} characters
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => copyToClipboard(result.text, index)}>
                    {copiedPage === index ? (
                      <Check className="w-4 h-4 mr-1 text-green-600" />
                    ) : (
                      <Copy className="w-4 h-4 mr-1" />
                    )}
                    Copy
                  </Button>
                </div>
                <div className={getTextClasses()}>
                  {result.text || <span className="text-muted-foreground italic">No text detected on this page</span>}
                </div>
              </TabsContent>
            ))}
          </Tabs>
        ) : (
          /* Single Image/Page View */
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="text-sm text-muted-foreground">
                {getWordCount(results[0].text)} words • {getCharCount(results[0].text)} characters
                <span className={cn("ml-2", getConfidenceColor(results[0].confidence))}>
                  • {results[0].confidence}% confidence
                </span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => copyToClipboard(results[0].text, 0)}>
                {copiedPage === 0 ? (
                  <Check className="w-4 h-4 mr-1 text-green-600" />
                ) : (
                  <Copy className="w-4 h-4 mr-1" />
                )}
                Copy
              </Button>
            </div>
            <div className={getTextClasses()}>
              {results[0].text || <span className="text-muted-foreground italic">No text detected</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
