import { createContext, useContext, type ReactNode } from 'react'
import { useSettingValue } from '@/store/setting/hook'
import { densityFor } from './headerControl'

const Context = createContext(densityFor('compact'))

// A single settings subscription serves the whole navigation tree, including mounted offscreen tabs.
export const InterfaceDensityProvider = ({ children }: { children: ReactNode }) => {
  const mode = useSettingValue('common.interfaceDensity')
  return <Context.Provider value={densityFor(mode)}>{children}</Context.Provider>
}

export const useInterfaceDensity = () => useContext(Context)
