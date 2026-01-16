"use client"

import { useCallback, useState } from "react"
import { useDropzone } from "react-dropzone"
import { cn } from "@/lib/utils"
import { Upload, FileImage, FileText, X, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Language } from "@/lib/types"

interface FileUploaderProps {
  onFileUpload: (file: File) => void
  selectedLanguage: Language
  isProcessing: boolean
  hasFile: boolean
  onReset: () => void
}

const ACCEPTED_TYPES = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
  "image/bmp": [".bmp"],
  "image/tiff": [".tiff", ".tif"],
  "application/pdf": [".pdf"],
}

const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50MB

export function FileUploader({ onFileUpload, selectedLanguage, isProcessing, hasFile, onReset }: FileUploaderProps) {
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ name: string; type: string; size: number } | null>(null)

  const onDrop = useCallback(
    (acceptedFiles: File[], rejectedFiles: unknown[]) => {
      setError(null)

      if (rejectedFiles.length > 0) {
        setError("Invalid file type or size. Please upload a valid image or PDF (max 50MB).")
        return
      }

      const file = acceptedFiles[0]
      if (!file) return

      // Validate file size
      if (file.size > MAX_FILE_SIZE) {
        setError("File size exceeds 50MB limit.")
        return
      }

      // Validate file type
      const isValidType = Object.keys(ACCEPTED_TYPES).includes(file.type)
      if (!isValidType) {
        setError("Invalid file type. Please upload PNG, JPG, WebP, BMP, TIFF, or PDF.")
        return
      }

      setPreview({ name: file.name, type: file.type, size: file.size })
      onFileUpload(file)
    },
    [onFileUpload],
  )

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_TYPES,
    maxFiles: 1,
    maxSize: MAX_FILE_SIZE,
    disabled: isProcessing,
  })

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const getLanguageName = (lang: Language) => {
    const names = { eng: "English", ara: "Arabic", ben: "Bangla" }
    return names[lang]
  }

  if (hasFile && preview && !isProcessing) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm font-bold">
            2
          </div>
          <h2 className="text-xl font-semibold">File Uploaded</h2>
        </div>

        <div className="bg-card border border-border rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {preview.type === "application/pdf" ? (
                <div className="p-3 rounded-xl bg-destructive/10">
                  <FileText className="w-8 h-8 text-destructive" />
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-accent/10">
                  <FileImage className="w-8 h-8 text-accent" />
                </div>
              )}
              <div>
                <p className="font-medium truncate max-w-[300px]">{preview.name}</p>
                <p className="text-sm text-muted-foreground">
                  {formatFileSize(preview.size)} • {preview.type === "application/pdf" ? "PDF Document" : "Image"}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={onReset}>
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm font-bold">
          2
        </div>
        <h2 className="text-xl font-semibold">Upload File</h2>
      </div>

      <div
        {...getRootProps()}
        className={cn(
          "relative border-2 border-dashed rounded-xl p-12 transition-all duration-300 cursor-pointer",
          "hover:border-primary/50 hover:bg-primary/5",
          isDragActive && "border-primary bg-primary/10 scale-[1.02]",
          isProcessing && "opacity-50 cursor-not-allowed",
          error && "border-destructive/50 bg-destructive/5",
        )}
      >
        <input {...getInputProps()} />

        <div className="flex flex-col items-center gap-4 text-center">
          <div className={cn("p-4 rounded-2xl transition-colors", isDragActive ? "bg-primary/20" : "bg-muted")}>
            <Upload
              className={cn("w-10 h-10 transition-colors", isDragActive ? "text-primary" : "text-muted-foreground")}
            />
          </div>

          {isDragActive ? (
            <p className="text-lg font-medium text-primary">Drop your file here</p>
          ) : (
            <>
              <div>
                <p className="text-lg font-medium">Drag & drop your file here</p>
                <p className="text-muted-foreground">or click to browse</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
                <span className="px-2 py-1 rounded-md bg-muted">PNG</span>
                <span className="px-2 py-1 rounded-md bg-muted">JPG</span>
                <span className="px-2 py-1 rounded-md bg-muted">WebP</span>
                <span className="px-2 py-1 rounded-md bg-muted">BMP</span>
                <span className="px-2 py-1 rounded-md bg-muted">TIFF</span>
                <span className="px-2 py-1 rounded-md bg-muted">PDF</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Maximum file size: 50MB • Processing in {getLanguageName(selectedLanguage)}
              </p>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-4 rounded-lg bg-destructive/10 border border-destructive/20">
          <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0" />
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}
    </div>
  )
}
