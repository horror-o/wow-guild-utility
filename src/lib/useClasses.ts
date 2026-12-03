import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { WowClass } from './types'

/** The class list officers manage in the wow_classes table. */
export function useClasses(): WowClass[] {
  const [classes, setClasses] = useState<WowClass[]>([])
  useEffect(() => {
    supabase
      .from('wow_classes')
      .select('*')
      .order('sort_order')
      .then(({ data }) => setClasses((data ?? []) as WowClass[]))
  }, [])
  return classes
}
