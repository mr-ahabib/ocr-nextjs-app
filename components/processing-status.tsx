"use client"

import { Progress } from "@/components/ui/progress"
import { Loader2, FileSearch } from "lucide-react"

interface ProcessingStatusProps {
  progress: number
  currentPage: number
  totalPages: number
  fileName: string
}

export function ProcessingStatus({ progress, currentPage, totalPages, fileName }: ProcessingStatusProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-accent text-accent-foreground text-sm font-bold">
          <Loader2 className="w-4 h-4 animate-spin" />
        </div>
        <h2 className="text-xl font-semibold">Processing</h2>
      </div>

      <div className="bg-card border border-border rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-primary/10 animate-pulse">
            <FileSearch className="w-8 h-8 text-primary" />
          </div>
          <div className="flex-1">
            <p className="font-medium truncate">{fileName}</p>
            <p className="text-sm text-muted-foreground">
              {totalPages > 1 ? `Processing page ${currentPage} of ${totalPages}` : "Extracting text..."}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Progress</span>
            <span className="font-medium">{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <div className="flex gap-1">
            <span className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "0ms" }} />
            <span className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "150ms" }} />
            <span className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "300ms" }} />
          </div>
          <span>This may take a moment for large files</span>
        </div>
      </div>
    </div>
  )
}
