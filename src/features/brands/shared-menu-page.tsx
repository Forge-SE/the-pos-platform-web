import { useState } from "react"
import { useQuery } from "@apollo/client/react"
import { Navigate } from "@tanstack/react-router"

import { EmptyState, ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { SectionPage } from "@/components/layout/section-page"
import { LoadingState } from "@/components/loading-state"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { formatMoney } from "@/features/menu/model"
import { fill } from "@/features/subscriptions/model"
import { MY_BRANCHES } from "./model"
import { ShareItemsDialog } from "./share-items-dialog"
import { SharedChoicesDialog } from "./shared-choices-dialog"
import { SharedItemDialog } from "./shared-item-dialog"
import { SHARED_MENU } from "./shared-menu-model"
import type { SharedItem } from "./shared-menu-model"

/** What branches do differently, in a few words. */
function differences(item: SharedItem, t: (english: string) => string) {
  if (!item.active) return []
  return item.branches.flatMap((branch) => {
    const name = branch.branchName
    if (!branch.linked) return [`${name}: ${t("own item")}`]
    if (branch.hidden) return [`${name}: ${t("not sold")}`]
    if (branch.ownPrice && branch.price !== null)
      return [`${name}: ${formatMoney(branch.price)}`]
    return []
  })
}

/** The menu every branch shares. For people who run the brand. */
export function SharedMenuPage() {
  const { t } = useLanguage()
  const mine = useQuery(MY_BRANCHES)
  const isAdmin = mine.data?.myBrand?.isAdmin ?? false
  const { data, error, refetch } = useQuery(SHARED_MENU, { skip: !isAdmin })
  const [sharing, setSharing] = useState(false)
  // The id being edited, or "new".
  const [itemId, setItemId] = useState<string | null>(null)
  const [groupId, setGroupId] = useState<string | null>(null)
  // A new number starts the open form again from what is saved.
  const [opened, setOpened] = useState(0)
  const startAgain = () => setOpened((count) => count + 1)

  if (mine.data && !isAdmin) return <Navigate to="/overview" replace />
  const failed = (error && !data) || (mine.error && !mine.data)
  const items = data?.brandMenu.items ?? []
  const groups = data?.brandMenu.groups ?? []
  const active = items.filter((item) => item.active)
  const removed = items.filter((item) => !item.active)
  const sections = [
    ...new Set(active.map(({ categoryName }) => categoryName)),
  ].map((title) => ({
    title,
    items: active.filter(({ categoryName }) => categoryName === title),
  }))
  if (removed.length > 0)
    sections.push({ title: t("Off the menu"), items: removed })

  return (
    <SectionPage
      title="Shared menu"
      description="One menu for every branch. Each branch can set its own price, or not sell an item."
    >
      {failed ? (
        <ErrorState
          className="mt-8"
          title="Could not load the shared menu."
          onRetry={() => Promise.all([mine.refetch(), isAdmin && refetch()])}
        />
      ) : !data ? (
        <LoadingState label="menu" />
      ) : (
        <>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={() => setSharing(true)}>
              {t("Share items from this branch")}
            </Button>
            <Button variant="outline" onClick={() => setItemId("new")}>
              {t("Add item")}
            </Button>
          </div>
          {items.length === 0 ? (
            <EmptyState
              className="mt-6"
              title={t("Nothing is shared yet")}
              description={t(
                "Start with items this branch already sells. Each branch's own menu stays as it is."
              )}
            />
          ) : (
            sections.map((section) => (
              <section key={section.title} className="mt-8">
                <h2 className="text-lg font-semibold tracking-[-0.025em]">
                  {section.title}
                </h2>
                <ul className="mt-2 divide-y divide-border/70">
                  {section.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-4 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">{item.name}</p>
                        <p className="text-muted-foreground">
                          {[
                            formatMoney(item.price),
                            ...differences(item, t),
                          ].join(" · ")}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {!item.active && (
                          <StatusBadge tone="neutral">
                            {t("Off the menu")}
                          </StatusBadge>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`${t("Edit")} ${item.name}`}
                          onClick={() => setItemId(item.id)}
                        >
                          {t("Edit")}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
          <section className="mt-10">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-semibold tracking-[-0.025em]">
                {t("Choices")}
              </h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setGroupId("new")}
              >
                {t("Add choices")}
              </Button>
            </div>
            <ul className="mt-2 divide-y divide-border/70">
              {groups.map((group) => (
                <li
                  key={group.id}
                  className="flex items-center justify-between gap-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{group.name}</p>
                    <p className="text-muted-foreground">
                      {group.options.map(({ name }) => name).join(", ")}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={fill(t("Edit {name}"), { name: group.name })}
                    onClick={() => setGroupId(group.id)}
                  >
                    {t("Edit")}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
          {sharing && <ShareItemsDialog onClose={() => setSharing(false)} />}
          {itemId && (
            <SharedItemDialog
              key={`${itemId}:${opened}`}
              onRefresh={() => refetch()}
              onUseLatest={startAgain}
              item={items.find(({ id }) => id === itemId) ?? null}
              categories={data.menuCategories}
              groups={groups}
              onClose={() => setItemId(null)}
            />
          )}
          {groupId && (
            <SharedChoicesDialog
              key={`${groupId}:${opened}`}
              onRefresh={() => refetch()}
              onUseLatest={startAgain}
              group={groups.find(({ id }) => id === groupId) ?? null}
              onClose={() => setGroupId(null)}
            />
          )}
        </>
      )}
    </SectionPage>
  )
}
