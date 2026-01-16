"use client"

import { useState, useCallback, useRef } from "react"
import type { Language, OCRResult } from "@/lib/types"
import Tesseract from "tesseract.js"

interface UseOCRReturn {
  processFile: (file: File, language: Language) => Promise<OCRResult[] | null>
  isProcessing: boolean
  progress: number
  currentPage: number
  totalPages: number
  error: string | null
  reset: () => void
}

const LANGUAGE_CONFIG: Record<
  Language,
  {
    langCode: string
    oem: number
    psm: Tesseract.PSM
    extraParams: Record<string, string>
  }
> = {
  eng: {
    langCode: "eng",
    oem: 1, // LSTM only - best accuracy
    psm: Tesseract.PSM.AUTO,
    extraParams: {
      preserve_interword_spaces: "1",
      tessedit_char_blacklist: "§¶†‡",
      tessedit_do_invert: "0",
      textord_heavy_nr: "1",
      edges_max_children_per_outline: "40",
    },
  },
  ben: {
    langCode: "ben",
    oem: 1, // LSTM only - critical for Bangla
    psm: Tesseract.PSM.SINGLE_BLOCK,
    extraParams: {
      preserve_interword_spaces: "1",
      textord_force_make_prop_words: "0",
      tessedit_enable_dict_correction: "1",
      tessedit_do_invert: "0",
      textord_heavy_nr: "1",
      edges_max_children_per_outline: "60", // More for complex Bangla scripts
      segment_penalty_dict_nonword: "1.0",
      segment_penalty_garbage: "1.5",
      chop_enable: "1",
      wordrec_enable_assoc: "1",
      textord_min_linesize: "2.0",
    },
  },
}

export function useOCR(): UseOCRReturn {
  const [isProcessing, setIsProcessing] = useState(false)
  const [progress, setProgress] = useState(0)
  const [currentPage, setCurrentPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const workerRef = useRef<Tesseract.Worker | null>(null)

  const reset = useCallback(() => {
    setIsProcessing(false)
    setProgress(0)
    setCurrentPage(0)
    setTotalPages(0)
    setError(null)
  }, [])

  const createWorker = async (language: Language): Promise<Tesseract.Worker> => {
    const config = LANGUAGE_CONFIG[language]

    const worker = await Tesseract.createWorker(config.langCode, config.oem, {
      logger: () => {},
      cacheMethod: "refresh", // Always get fresh language data
    })

    await worker.setParameters({
      tessedit_pageseg_mode: config.psm,
      ...config.extraParams,
    })

    return worker
  }

  const deskewImage = (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): number => {
    const width = canvas.width
    const height = canvas.height

    if (width < 100 || height < 100) return 0

    const imageData = ctx.getImageData(0, 0, width, height)
    const data = imageData.data

    // Convert to binary
    const binary = new Uint8Array(width * height)
    let textPixelCount = 0
    for (let i = 0; i < data.length; i += 4) {
      const gray = (data[i] + data[i + 1] + data[i + 2]) / 3
      const isText = gray < 128 ? 1 : 0
      binary[i / 4] = isText
      textPixelCount += isText
    }

    if (textPixelCount < 50) return 0

    // Find best angle using projection profile analysis
    const angleRange = 15
    const angleStep = 0.5
    let bestAngle = 0
    let maxVariance = 0

    for (let angle = -angleRange; angle <= angleRange; angle += angleStep) {
      const radians = (angle * Math.PI) / 180
      const cos = Math.cos(radians)
      const sin = Math.sin(radians)

      const projection = new Array(height).fill(0)
      const centerX = width / 2
      const centerY = height / 2

      for (let y = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2) {
          if (binary[y * width + x] === 1) {
            const newY = Math.round((x - centerX) * sin + (y - centerY) * cos + centerY)
            if (newY >= 0 && newY < height) {
              projection[newY]++
            }
          }
        }
      }

      const validProjections = projection.filter((v) => v > 0)
      if (validProjections.length < 10) continue

      const mean = projection.reduce((a, b) => a + b, 0) / height
      if (mean === 0) continue

      const variance = projection.reduce((acc, val) => acc + (val - mean) ** 2, 0) / height

      if (variance > maxVariance) {
        maxVariance = variance
        bestAngle = angle
      }
    }

    if (Math.abs(bestAngle) < 0.5) return 0

    // Apply rotation
    const tempCanvas = document.createElement("canvas")
    tempCanvas.width = width
    tempCanvas.height = height
    const tempCtx = tempCanvas.getContext("2d")!
    tempCtx.putImageData(imageData, 0, 0)

    ctx.fillStyle = "white"
    ctx.fillRect(0, 0, width, height)
    ctx.save()
    ctx.translate(width / 2, height / 2)
    ctx.rotate((-bestAngle * Math.PI) / 180)
    ctx.translate(-width / 2, -height / 2)
    ctx.drawImage(tempCanvas, 0, 0)
    ctx.restore()

    return bestAngle
  }

  const sauvolaThreshold = (
    grayscale: Uint8Array,
    width: number,
    height: number,
    windowSize: number,
    k: number,
    R: number,
  ): Uint8Array => {
    const halfWindow = Math.floor(windowSize / 2)
    const output = new Uint8Array(width * height)

    // Compute integral images
    const integral = new Float64Array((width + 1) * (height + 1))
    const integralSq = new Float64Array((width + 1) * (height + 1))

    for (let y = 0; y < height; y++) {
      let rowSum = 0
      let rowSumSq = 0
      for (let x = 0; x < width; x++) {
        const val = grayscale[y * width + x]
        rowSum += val
        rowSumSq += val * val
        integral[(y + 1) * (width + 1) + (x + 1)] = rowSum + integral[y * (width + 1) + (x + 1)]
        integralSq[(y + 1) * (width + 1) + (x + 1)] = rowSumSq + integralSq[y * (width + 1) + (x + 1)]
      }
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const x1 = Math.max(0, x - halfWindow)
        const y1 = Math.max(0, y - halfWindow)
        const x2 = Math.min(width - 1, x + halfWindow)
        const y2 = Math.min(height - 1, y + halfWindow)

        const area = (x2 - x1 + 1) * (y2 - y1 + 1)

        if (area <= 0) {
          output[y * width + x] = grayscale[y * width + x] < 128 ? 0 : 255
          continue
        }

        const sum =
          integral[(y2 + 1) * (width + 1) + (x2 + 1)] -
          integral[(y2 + 1) * (width + 1) + x1] -
          integral[y1 * (width + 1) + (x2 + 1)] +
          integral[y1 * (width + 1) + x1]

        const sumSq =
          integralSq[(y2 + 1) * (width + 1) + (x2 + 1)] -
          integralSq[(y2 + 1) * (width + 1) + x1] -
          integralSq[y1 * (width + 1) + (x2 + 1)] +
          integralSq[y1 * (width + 1) + x1]

        const mean = sum / area
        const variance = Math.max(0, sumSq / area - mean * mean)
        const std = Math.sqrt(variance)

        const threshold = mean * (1 + k * (std / R - 1))

        output[y * width + x] = grayscale[y * width + x] <= threshold ? 0 : 255
      }
    }

    return output
  }

  const preprocessImage = (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, language: Language): void => {
    const width = canvas.width
    const height = canvas.height
    const imageData = ctx.getImageData(0, 0, width, height)
    const data = imageData.data

    // Convert to grayscale using luminance formula
    const grayscale = new Uint8Array(width * height)
    for (let i = 0; i < data.length; i += 4) {
      grayscale[i / 4] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
    }

    // Apply contrast stretching
    let min = 255,
      max = 0
    for (let i = 0; i < grayscale.length; i++) {
      if (grayscale[i] < min) min = grayscale[i]
      if (grayscale[i] > max) max = grayscale[i]
    }

    const range = max - min
    if (range > 20) {
      // Stretch with clipping for better contrast
      const clipLow = min + range * 0.02
      const clipHigh = max - range * 0.02
      const newRange = clipHigh - clipLow
      if (newRange > 0) {
        for (let i = 0; i < grayscale.length; i++) {
          const val = grayscale[i]
          if (val <= clipLow) {
            grayscale[i] = 0
          } else if (val >= clipHigh) {
            grayscale[i] = 255
          } else {
            grayscale[i] = Math.round(((val - clipLow) / newRange) * 255)
          }
        }
      }
    }

    // Apply unsharp masking for sharper text edges
    const blurred = applyGaussianBlur(grayscale, width, height, 1)
    const sharpened = new Uint8Array(width * height)
    const sharpenAmount = language === "ben" ? 0.5 : 0.3

    for (let i = 0; i < grayscale.length; i++) {
      const diff = grayscale[i] - blurred[i]
      const val = Math.round(grayscale[i] + sharpenAmount * diff)
      sharpened[i] = Math.max(0, Math.min(255, val))
    }

    // Apply Sauvola thresholding with language-specific parameters
    const windowSize = language === "ben" ? 31 : 21
    const k = language === "ben" ? 0.15 : 0.25
    const R = 128

    let binarized = sauvolaThreshold(sharpened, width, height, windowSize, k, R)

    // Apply noise removal
    binarized = removeNoise(binarized, width, height)

    // Apply morphological operations for Bangla
    if (language === "ben") {
      binarized = applyMorphologicalClosing(binarized, width, height)
    }

    // Write back to canvas
    for (let i = 0; i < binarized.length; i++) {
      const idx = i * 4
      data[idx] = binarized[i]
      data[idx + 1] = binarized[i]
      data[idx + 2] = binarized[i]
    }

    ctx.putImageData(imageData, 0, 0)
  }

  const applyGaussianBlur = (data: Uint8Array, width: number, height: number, radius: number): Uint8Array => {
    const output = new Uint8Array(data.length)
    const kernel = generateGaussianKernel(radius)
    const size = radius * 2 + 1

    // Horizontal pass
    const temp = new Uint8Array(data.length)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0
        let weightSum = 0
        for (let k = 0; k < size; k++) {
          const nx = x + k - radius
          if (nx >= 0 && nx < width) {
            sum += data[y * width + nx] * kernel[k]
            weightSum += kernel[k]
          }
        }
        temp[y * width + x] = Math.round(sum / weightSum)
      }
    }

    // Vertical pass
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0
        let weightSum = 0
        for (let k = 0; k < size; k++) {
          const ny = y + k - radius
          if (ny >= 0 && ny < height) {
            sum += temp[ny * width + x] * kernel[k]
            weightSum += kernel[k]
          }
        }
        output[y * width + x] = Math.round(sum / weightSum)
      }
    }

    return output
  }

  const generateGaussianKernel = (radius: number): number[] => {
    const sigma = radius / 2
    const kernel: number[] = []
    for (let i = -radius; i <= radius; i++) {
      kernel.push(Math.exp(-(i * i) / (2 * sigma * sigma)))
    }
    return kernel
  }

  const removeNoise = (data: Uint8Array, width: number, height: number): Uint8Array => {
    const output = new Uint8Array(data)

    // Remove isolated pixels (noise)
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x
        const pixel = data[idx]

        let sameCount = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue
            const nidx = (y + dy) * width + (x + dx)
            if (data[nidx] === pixel) sameCount++
          }
        }

        // If pixel is isolated, flip it
        if (sameCount <= 1) {
          output[idx] = pixel === 0 ? 255 : 0
        }
      }
    }

    return output
  }

  const applyMorphologicalClosing = (data: Uint8Array, width: number, height: number): Uint8Array => {
    // Dilation
    const dilated = new Uint8Array(data.length)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let minVal = 255
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const ny = Math.max(0, Math.min(height - 1, y + ky))
            const nx = Math.max(0, Math.min(width - 1, x + kx))
            minVal = Math.min(minVal, data[ny * width + nx])
          }
        }
        dilated[y * width + x] = minVal
      }
    }

    // Erosion
    const closed = new Uint8Array(data.length)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let maxVal = 0
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const ny = Math.max(0, Math.min(height - 1, y + ky))
            const nx = Math.max(0, Math.min(width - 1, x + kx))
            maxVal = Math.max(maxVal, dilated[ny * width + nx])
          }
        }
        closed[y * width + x] = maxVal
      }
    }

    return closed
  }

  const enhanceForOCR = (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, language: Language): void => {
    deskewImage(canvas, ctx)
    preprocessImage(canvas, ctx, language)
  }

  const upscaleImage = (canvas: HTMLCanvasElement, scale = 2): HTMLCanvasElement => {
    const newCanvas = document.createElement("canvas")
    newCanvas.width = canvas.width * scale
    newCanvas.height = canvas.height * scale
    const newContext = newCanvas.getContext("2d", { willReadFrequently: true })!

    newContext.imageSmoothingEnabled = true
    newContext.imageSmoothingQuality = "high"
    newContext.drawImage(canvas, 0, 0, newCanvas.width, newCanvas.height)

    return newCanvas
  }

  const processPDF = async (file: File, language: Language): Promise<OCRResult[]> => {
    const results: OCRResult[] = []

    const pdfjsLib = await import("pdfjs-dist")
    const version = pdfjsLib.version
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`

    const arrayBuffer = await file.arrayBuffer()

    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      useSystemFonts: true,
      verbosity: 0,
    })

    const pdf = await loadingTask.promise
    const numPages = pdf.numPages

    setTotalPages(numPages)

    const worker = await createWorker(language)
    workerRef.current = worker

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      setCurrentPage(pageNum)

      try {
        const page = await pdf.getPage(pageNum)

        const scale = language === "ben" ? 4.0 : 3.0
        const viewport = page.getViewport({ scale })

        const canvas = document.createElement("canvas")
        const ctx = canvas.getContext("2d", {
          willReadFrequently: true,
          alpha: false,
        })!

        canvas.width = Math.floor(viewport.width)
        canvas.height = Math.floor(viewport.height)

        ctx.fillStyle = "white"
        ctx.fillRect(0, 0, canvas.width, canvas.height)

        await page.render({
          canvasContext: ctx,
          viewport: viewport,
          background: "white",
        }).promise

        enhanceForOCR(canvas, ctx, language)

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => {
              if (b) resolve(b)
              else reject(new Error(`Failed to create blob for page ${pageNum}`))
            },
            "image/png",
            1.0,
          )
        })

        const result = await worker.recognize(blob)
        const cleanedText = postProcessText(result.data.text, language)

        results.push({
          pageNumber: pageNum,
          text: cleanedText.trim() || "[No text detected on this page]",
          confidence: Math.round(result.data.confidence),
        })

        const progressPercent = Math.round((pageNum / numPages) * 100)
        setProgress(progressPercent)

        page.cleanup()
        canvas.width = 0
        canvas.height = 0
      } catch (pageError) {
        results.push({
          pageNumber: pageNum,
          text: `[Error processing page ${pageNum}: ${pageError instanceof Error ? pageError.message : "Unknown error"}]`,
          confidence: 0,
        })
      }
    }

    await worker.terminate()
    workerRef.current = null
    await pdf.destroy()

    return results
  }

  const processImageFile = async (file: File, language: Language): Promise<OCRResult[]> => {
    setTotalPages(1)
    setCurrentPage(1)

    const worker = await createWorker(language)
    workerRef.current = worker

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = reject
      reader.readAsDataURL(file)
    })

    const img = new Image()
    img.crossOrigin = "anonymous"
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = reject
      img.src = dataUrl
    })

    let canvas = document.createElement("canvas")
    let ctx = canvas.getContext("2d", { willReadFrequently: true })!
    canvas.width = img.width
    canvas.height = img.height

    ctx.fillStyle = "white"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0)

    const minDimension = language === "ben" ? 2500 : 2000
    if (canvas.width < minDimension || canvas.height < minDimension) {
      const scale = language === "ben" ? 4 : 3
      canvas = upscaleImage(canvas, scale)
      ctx = canvas.getContext("2d", { willReadFrequently: true })!
    }

    enhanceForOCR(canvas, ctx, language)

    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b!), "image/png", 1.0)
    })

    const result = await worker.recognize(blob)
    const cleanedText = postProcessText(result.data.text, language)

    await worker.terminate()
    workerRef.current = null

    setProgress(100)

    return [
      {
        pageNumber: 1,
        text: cleanedText.trim() || "[No text detected]",
        confidence: Math.round(result.data.confidence),
      },
    ]
  }

  const postProcessText = (text: string, language: Language): string => {
    let processed = text

    // Basic cleanup
    processed = processed.replace(/[ \t]+/g, " ")
    processed = processed.replace(/\n{3,}/g, "\n\n")

    if (language === "ben") {
      // Fix broken hasanta (virama) connections - core of compound letters
      processed = processed.replace(/([ক-হ])\s*্\s*([ক-হ])/g, "$1্$2")

      // Common compound letters (যুক্তাক্ষর)
      const compounds = [
        // ক-বর্গ
        ["ক", "ক", "ক্ক"],
        ["ক", "ট", "ক্ট"],
        ["ক", "ত", "ক্ত"],
        ["ক", "ম", "ক্ম"],
        ["ক", "ষ", "ক্ষ"],
        ["ক", "স", "ক্স"],
        // খ-বর্গ
        ["খ", "র", "খ্র"],
        // গ-বর্গ
        ["গ", "ধ", "গ্ধ"],
        ["গ", "ন", "গ্ন"],
        ["গ", "ম", "গ্ম"],
        ["গ", "র", "গ্র"],
        ["গ", "ল", "গ্ল"],
        // ঘ-বর্গ
        ["ঘ", "ন", "ঘ্ন"],
        ["ঘ", "র", "ঘ্র"],
        // ঙ-বর্গ
        ["ঙ", "ক", "ঙ্ক"],
        ["ঙ", "খ", "ঙ্খ"],
        ["ঙ", "গ", "ঙ্গ"],
        ["ঙ", "ঘ", "ঙ্ঘ"],
        ["ঙ", "ম", "ঙ্ম"],
        // চ-বর্গ
        ["চ", "চ", "চ্চ"],
        ["চ", "ছ", "চ্ছ"],
        ["চ", "ঞ", "চ্ঞ"],
        // ছ-বর্গ
        ["ছ", "র", "ছ্র"],
        // জ-বর্গ
        ["জ", "জ", "জ্জ"],
        ["জ", "ঝ", "জ্ঝ"],
        ["জ", "ঞ", "জ্ঞ"],
        ["জ", "র", "জ্র"],
        // ঞ-বর্গ
        ["ঞ", "চ", "ঞ্চ"],
        ["ঞ", "ছ", "ঞ্ছ"],
        ["ঞ", "জ", "ঞ্জ"],
        ["ঞ", "ঝ", "ঞ্ঝ"],
        // ট-বর্গ
        ["ট", "ট", "ট্ট"],
        ["ট", "ম", "ট্ম"],
        ["ট", "র", "ট্র"],
        // ঠ-বর্গ
        ["ঠ", "র", "ঠ্র"],
        // ড-বর্গ
        ["ড", "ড", "ড্ড"],
        ["ড", "র", "ড্র"],
        // ঢ-বর্গ
        ["ঢ", "র", "ঢ্র"],
        // ণ-বর্গ
        ["ণ", "ট", "ণ্ট"],
        ["ণ", "ঠ", "ণ্ঠ"],
        ["ণ", "ড", "ণ্ড"],
        ["ণ", "ঢ", "ণ্ঢ"],
        ["ণ", "ণ", "ণ্ণ"],
        ["ণ", "ম", "ণ্ম"],
        // ত-বর্গ
        ["ত", "ত", "ত্ত"],
        ["ত", "থ", "ত্থ"],
        ["ত", "ন", "ত্ন"],
        ["ত", "ম", "ত্ম"],
        ["ত", "র", "ত্র"],
        // থ-বর্গ
        ["থ", "র", "থ্র"],
        // দ-বর্গ
        ["দ", "গ", "দ্গ"],
        ["দ", "ঘ", "দ্ঘ"],
        ["দ", "দ", "দ্দ"],
        ["দ", "ধ", "দ্ধ"],
        ["দ", "ব", "দ্ব"],
        ["দ", "ভ", "দ্ভ"],
        ["দ", "ম", "দ্ম"],
        ["দ", "র", "দ্র"],
        // ধ-বর্গ
        ["ধ", "ন", "ধ্ন"],
        ["ধ", "ম", "ধ্ম"],
        ["ধ", "র", "ধ্র"],
        // ন-বর্গ
        ["ন", "ট", "ন্ট"],
        ["ন", "ঠ", "ন্ঠ"],
        ["ন", "ড", "ন্ড"],
        ["ন", "ত", "ন্ত"],
        ["ন", "থ", "ন্থ"],
        ["ন", "দ", "ন্দ"],
        ["ন", "ধ", "ন্ধ"],
        ["ন", "ন", "ন্ন"],
        ["ন", "ম", "ন্ম"],
        ["ন", "স", "ন্স"],
        // প-বর্গ
        ["প", "ট", "প্ট"],
        ["প", "ত", "প্ত"],
        ["প", "ন", "প্ন"],
        ["প", "প", "প্প"],
        ["প", "র", "প্র"],
        ["প", "ল", "প্ল"],
        ["প", "স", "প্স"],
        // ফ-বর্গ
        ["ফ", "র", "ফ্র"],
        ["ফ", "ল", "ফ্ল"],
        // ব-বর্গ
        ["ব", "জ", "ব্জ"],
        ["ব", "দ", "ব্দ"],
        ["ব", "ধ", "ব্ধ"],
        ["ব", "ব", "ব্ব"],
        ["ব", "র", "ব্র"],
        ["ব", "ল", "ব্ল"],
        // ভ-বর্গ
        ["ভ", "র", "ভ্র"],
        // ম-বর্গ
        ["ম", "ন", "ম্ন"],
        ["ম", "প", "ম্প"],
        ["ম", "ফ", "ম্ফ"],
        ["ম", "ব", "ম্ব"],
        ["ম", "ভ", "ম্ভ"],
        ["ম", "ম", "ম্ম"],
        ["ম", "র", "ম্র"],
        ["ম", "ল", "ম্ল"],
        // ল-বর্গ
        ["ল", "ক", "ল্ক"],
        ["ল", "গ", "ল্গ"],
        ["ল", "ট", "ল্ট"],
        ["ল", "ড", "ল্ড"],
        ["ল", "প", "ল্প"],
        ["ল", "ফ", "ল্ফ"],
        ["ল", "ব", "ল্ব"],
        ["ল", "ম", "ল্ম"],
        ["ল", "ল", "ল্ল"],
        // শ-বর্গ
        ["শ", "চ", "শ্চ"],
        ["শ", "ছ", "শ্ছ"],
        ["শ", "ন", "শ্ন"],
        ["শ", "ম", "শ্ম"],
        ["শ", "র", "শ্র"],
        ["শ", "ল", "শ্ল"],
        // ষ-বর্গ
        ["ষ", "ক", "ষ্ক"],
        ["ষ", "ট", "ষ্ট"],
        ["ষ", "ঠ", "ষ্ঠ"],
        ["ষ", "ণ", "ষ্ণ"],
        ["ষ", "প", "ষ্প"],
        ["ষ", "ফ", "ষ্ফ"],
        ["ষ", "ম", "ষ্ম"],
        // স-বর্গ
        ["স", "ক", "স্ক"],
        ["স", "খ", "স্খ"],
        ["স", "ট", "স্ট"],
        ["স", "ত", "স্ত"],
        ["স", "থ", "স্থ"],
        ["স", "ন", "স্ন"],
        ["স", "প", "স্প"],
        ["স", "ফ", "স্ফ"],
        ["স", "ব", "স্ব"],
        ["স", "ম", "স্ম"],
        ["স", "র", "স্র"],
        ["স", "ল", "স্ল"],
        // হ-বর্গ
        ["হ", "ণ", "হ্ণ"],
        ["হ", "ন", "হ্ন"],
        ["হ", "ম", "হ্ম"],
        ["হ", "র", "হ্র"],
        ["হ", "ল", "হ্ল"],
      ]

      // Apply compound fixes
      for (const [first, second, compound] of compounds) {
        const pattern = new RegExp(`${first}\\s*্\\s*${second}`, "g")
        processed = processed.replace(pattern, compound)
      }

      // Fix ref (র্ + consonant) - reph at beginning
      processed = processed.replace(/র\s*্\s*([ক-হ])/g, "র্$1")

      // Fix ya-phala (্য)
      processed = processed.replace(/([ক-হ])\s*্\s*য/g, "$1্য")

      // Fix ba-phala (্ব)
      processed = processed.replace(/([ক-হ])\s*্\s*ব/g, "$1্ব")

      // Fix ra-phala (্র)
      processed = processed.replace(/([ক-হ])\s*্\s*র/g, "$1্র")

      // Fix la-phala (্ল)
      processed = processed.replace(/([ক-হ])\s*্\s*ল/g, "$1্ল")

      // Fix chandrabindu (ঁ)
      processed = processed.replace(/\s*([ঁ])/g, "$1")

      // Fix nukta (়)
      processed = processed.replace(/\s+়/g, "়")

      // Fix vowel signs (matras)
      processed = processed.replace(/\s*([া-ৌ])/g, "$1")

      // Fix anusvara (ং)
      processed = processed.replace(/\s*ং\s*/g, "ং")

      // Fix visarga (ঃ)
      processed = processed.replace(/\s*ঃ\s*/g, "ঃ ")

      // Fix common misrecognitions
      processed = processed.replace(/0/g, "০")
      processed = processed.replace(/1/g, "১")
      processed = processed.replace(/2/g, "২")
      processed = processed.replace(/3/g, "৩")
      processed = processed.replace(/4/g, "৪")
      processed = processed.replace(/5/g, "৫")
      processed = processed.replace(/6/g, "৬")
      processed = processed.replace(/7/g, "৭")
      processed = processed.replace(/8/g, "৮")
      processed = processed.replace(/9/g, "৯")

      // Fix danda
      processed = processed.replace(/\|/g, "।")
    }

    if (language === "eng") {
      // Fix common English OCR errors
      processed = processed.replace(/l\s+l/g, "ll")
      processed = processed.replace(/\s+'/g, "'")
      processed = processed.replace(/'\s+/g, "'")
      processed = processed.replace(/rn/g, "m") // Common OCR mistake
      processed = processed.replace(/vv/g, "w") // Common OCR mistake
    }

    // Fix punctuation spacing
    processed = processed.replace(/\s+([।॥,.!?;:)])/g, "$1")
    processed = processed.replace(/([([])\s+/g, "$1")

    return processed.trim()
  }

  const processFile = useCallback(async (file: File, language: Language): Promise<OCRResult[] | null> => {
    setIsProcessing(true)
    setProgress(0)
    setError(null)

    try {
      let results: OCRResult[]

      if (file.type === "application/pdf") {
        results = await processPDF(file, language)
      } else {
        results = await processImageFile(file, language)
      }

      setProgress(100)
      return results
    } catch (err) {
      setError(
        err instanceof Error ? `Processing failed: ${err.message}` : "An unexpected error occurred during processing",
      )
      return null
    } finally {
      setIsProcessing(false)
    }
  }, [])

  return {
    processFile,
    isProcessing,
    progress,
    currentPage,
    totalPages,
    error,
    reset,
  }
}
