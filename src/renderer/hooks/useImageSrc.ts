import { useState, useEffect } from 'react'

const imageCache = new Map<string, string>()
const failedImageCache = new Set<string>()

export function useImageSrc(filePath: string | undefined): string | null {
  const [src, setSrc] = useState<string | null>(() => filePath ? imageCache.get(filePath) || null : null)

  useEffect(() => {
    if (!filePath) {
      setSrc(null)
      return
    }

    if (imageCache.has(filePath)) {
      setSrc(imageCache.get(filePath)!)
      return
    }

    if (failedImageCache.has(filePath)) {
      setSrc(null)
      return
    }

    window.electronAPI.readFileAsBase64(filePath)
      .then(base64 => {
        imageCache.set(filePath, base64)
        failedImageCache.delete(filePath)
        setSrc(base64)
      })
      .catch(err => {
        console.error('Failed to load image:', err)
        failedImageCache.add(filePath)
        setSrc(null)
      })
  }, [filePath])

  return src
}

export function useImageSrcMap(paths: string[]): Map<string, string | null> {
  const [srcMap, setSrcMap] = useState<Map<string, string | null>>(() => {
    const map = new Map<string, string | null>()
    for (const p of paths) {
      map.set(p, imageCache.get(p) || null)
    }
    return map
  })

  useEffect(() => {
    const uniquePaths = Array.from(new Set(paths.filter(Boolean)))
    const missing = uniquePaths.filter(p => !imageCache.has(p) && !failedImageCache.has(p))
    
    setSrcMap(prev => {
      const next = new Map<string, string | null>()
      for (const p of uniquePaths) {
        next.set(p, imageCache.get(p) || prev.get(p) || null)
      }
      return next
    })

    if (missing.length === 0) {
      return
    }

    Promise.all(missing.map(async (p) => {
      try {
        const base64 = await window.electronAPI.readFileAsBase64(p)
        imageCache.set(p, base64)
        failedImageCache.delete(p)
        return { path: p, src: base64 }
      } catch (err) {
        console.error('Failed to load image:', p, err)
        failedImageCache.add(p)
        return { path: p, src: null }
      }
    })).then(results => {
      setSrcMap(prev => {
        const next = new Map(prev)
        for (const { path, src } of results) {
          next.set(path, src)
        }
        return next
      })
    })
  }, [paths.join(',')])

  return srcMap
}
