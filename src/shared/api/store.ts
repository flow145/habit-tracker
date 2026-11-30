import * as UiReact from 'tinybase/ui-react/with-schemas'
import { createIndexes, createMergeableStore, type NoValuesSchema } from 'tinybase/with-schemas'

import { type TablesSchema, tablesSchema } from './schema'

export const ENTRIES_BY_HABIT_ID = 'entriesByHabitId'

export const createHabitStore = () => {
  const store = createMergeableStore().setTablesSchema(tablesSchema)
  const indexes = createIndexes(store).setIndexDefinition(ENTRIES_BY_HABIT_ID, 'entries', 'habitId')
  return { store, indexes }
}

export type HabitStore = ReturnType<typeof createHabitStore>['store']
export type HabitIndexes = ReturnType<typeof createHabitStore>['indexes']

export const { store, indexes } = createHabitStore()

export const { useRow, useTable, useSliceRowIds } = UiReact as UiReact.WithSchemas<
  [TablesSchema, NoValuesSchema]
>
