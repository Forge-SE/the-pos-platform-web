import { LEAP_YEAR } from "@/lib/birthday"

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1)

const two = (value: number) => String(value).padStart(2, "0")

/** A day and a month, without the year. Gives MM-DD once both are chosen, or "". */
export function BirthdayFields({
  value,
  onChange,
  locale = "en-GH",
  labels = { day: "Day", month: "Month" },
  className,
}: {
  /** MM-DD, or with a part missing while it is being chosen. */
  value: string
  onChange: (value: string) => void
  locale?: string
  labels?: { day: string; month: string }
  className?: string
}) {
  const [month = "", day = ""] = value.split("-")
  const days = new Date(LEAP_YEAR, Number(month) || 1, 0).getDate()
  const change = (nextMonth: string, nextDay: string) => {
    const most = new Date(LEAP_YEAR, Number(nextMonth) || 1, 0).getDate()
    const kept = Number(nextDay) > most ? "" : nextDay
    onChange(nextMonth || kept ? `${nextMonth}-${kept}` : "")
  }
  return (
    <div className="flex gap-2">
      <select
        aria-label={labels.day}
        value={day}
        onChange={(event) => change(month, event.target.value)}
        className={className}
      >
        <option value="">{labels.day}</option>
        {Array.from({ length: days }, (_, index) => two(index + 1)).map(
          (option) => (
            <option key={option} value={option}>
              {Number(option)}
            </option>
          )
        )}
      </select>
      <select
        aria-label={labels.month}
        value={month}
        onChange={(event) => change(event.target.value, day)}
        className={className}
      >
        <option value="">{labels.month}</option>
        {MONTHS.map((option) => (
          <option key={option} value={two(option)}>
            {new Date(LEAP_YEAR, option - 1, 1).toLocaleDateString(locale, {
              month: "long",
            })}
          </option>
        ))}
      </select>
    </div>
  )
}
