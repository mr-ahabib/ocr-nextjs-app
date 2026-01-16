export type Language = "eng" | "ben"

export interface OCRResult {
  pageNumber: number
  text: string
  confidence: number
}

export interface ProcessingState {
  isProcessing: boolean
  progress: number
  currentPage: number
  totalPages: number
  error: string | null
}
