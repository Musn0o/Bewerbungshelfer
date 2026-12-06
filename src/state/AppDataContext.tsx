import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AppData, emptyData } from '../lib/types'
import { clearData, isStorageAvailable, loadData, saveData } from '../lib/storage'

interface AppDataContextValue {
  data: AppData
  setData: React.Dispatch<React.SetStateAction<AppData>>
  update: (patch: Partial<AppData>) => void
  resetAll: () => void
  storageAvailable: boolean
}

const AppDataContext = createContext<AppDataContextValue | null>(null)

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => loadData())
  const [storageAvailable, setStorageAvailable] = useState<boolean>(() => isStorageAvailable())
  const firstRun = useRef(true)

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    const ok = saveData(data)
    setStorageAvailable(ok)
  }, [data])

  const update = useCallback((patch: Partial<AppData>) => {
    setData((current) => ({ ...current, ...patch }))
  }, [])

  const resetAll = useCallback(() => {
    clearData()
    setData(emptyData())
  }, [])

  const value = useMemo(
    () => ({ data, setData, update, resetAll, storageAvailable }),
    [data, update, resetAll, storageAvailable],
  )

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}

export function useAppData(): AppDataContextValue {
  const context = useContext(AppDataContext)
  if (!context) throw new Error('useAppData must be used within AppDataProvider')
  return context
}
