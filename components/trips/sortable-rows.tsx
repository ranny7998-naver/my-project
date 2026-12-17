'use client'

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { createContext, startTransition, useContext, useOptimistic, type ReactNode } from 'react'

import { reorderPlaces } from '@/app/trips/actions'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type TimetableRow = {
  key: string
  label: string
  over?: boolean
  // Only places can be dragged; meals and 숙소 stops are slotted by the clock.
  sortable: boolean
  content: ReactNode
}

type Handle = ReturnType<typeof useSortable>

const HandleContext = createContext<Pick<Handle, 'attributes' | 'listeners' | 'setActivatorNodeRef'> | null>(null)

// The grip a place row is dragged by. Rendered inside the row's content, so
// the buttons and fields beside it keep working.
export function DragHandle({ name }: { name: string }) {
  const handle = useContext(HandleContext)
  if (!handle) return null
  // dnd-kit's setActivatorNodeRef is a ref callback and listeners are event handlers,
  // so the refs-during-render rule flags them by mistake.
  /* eslint-disable react-hooks/refs */
  return (
    <Button
      ref={handle.setActivatorNodeRef}
      type="button"
      size="icon-sm"
      variant="ghost"
      className="cursor-grab touch-none active:cursor-grabbing"
      aria-label={`${name} 끌어서 순서 바꾸기`}
      {...handle.attributes}
      {...handle.listeners}
    >
      <GripVertical />
    </Button>
  )
  /* eslint-enable react-hooks/refs */
}

const ROW_CLASS = 'flex flex-col gap-3 py-4 data-[over=true]:opacity-60'

function SortableRow({ row }: { row: TimetableRow }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: row.key })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(ROW_CLASS, 'relative bg-background', isDragging && 'z-10 shadow-lg')}
      data-over={row.over || undefined}
      aria-label={row.label}
    >
      <HandleContext.Provider value={{ attributes, listeners, setActivatorNodeRef }}>{row.content}</HandleContext.Provider>
    </li>
  )
}

export function SortableRows({
  tripId,
  date,
  rows,
  start,
  end,
}: {
  tripId: string
  date: string
  rows: TimetableRow[]
  start: ReactNode
  end: ReactNode
}) {
  // Shows the dropped order at once; the saved timetable replaces it when the action returns.
  const [shown, showOrder] = useOptimistic(rows, (current: TimetableRow[], order: string[]) => {
    const byKey = new Map(current.map((r) => [r.key, r]))
    let next = 0
    return current.map((r) => (r.sortable ? byKey.get(order[next++])! : r))
  })
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const ids = shown.filter((r) => r.sortable).map((r) => r.key)

  function onDragEnd({ active, over }: DragEndEvent) {
    const from = ids.indexOf(String(active.id))
    const to = over ? ids.indexOf(String(over.id)) : -1
    if (from < 0 || to < 0 || from === to) return
    const order = arrayMove(ids, from, to)
    startTransition(async () => {
      showOrder(order)
      await reorderPlaces(tripId, date, order)
    })
  }

  return (
    <DndContext id={`timetable-${date}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="flex flex-col divide-y">
          {start}
          {shown.map((row) =>
            row.sortable ? (
              <SortableRow key={row.key} row={row} />
            ) : (
              <li key={row.key} className={ROW_CLASS} data-over={row.over || undefined} aria-label={row.label}>
                {row.content}
              </li>
            )
          )}
          {end}
        </ol>
      </SortableContext>
    </DndContext>
  )
}
