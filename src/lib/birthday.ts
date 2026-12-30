/** Any year with a 29 February. */
export const LEAP_YEAR = 2024

/** "05-01" as "1 May". */
export function birthdayLabel(birthday: string, locale = "en-GH") {
  const [month, day] = birthday.split("-").map(Number)
  return new Date(LEAP_YEAR, month - 1, day).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
  })
}

/** Both parts are chosen, or neither is. */
export const isWholeBirthday = (value: string) =>
  value === "" || /^\d{2}-\d{2}$/.test(value)
